// INFALL. Produced by Jack Orville Rose Jr.
// Renderer, shared uniforms, material patching, and the HDR post pipeline:
// multisampled HDR scene, camera motion blur, bloom, light shafts, film tone curve, FXAA with sharpening.
import * as THREE from 'three';
import { FOG, NOISE } from './glsl.js';

export const GLOWS = 6;
export const U = {
  uTime: { value: 0 },
  uZero: { value: 0 },
  uFogCube: { value: null },
  uFogP: { value: new THREE.Vector4(0, 0.01, 0, 0.02) }, // density, height falloff, base height, minimum look-up
  uFogGain: { value: 1 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunCol: { value: new THREE.Color(1, 1, 1) },
  uGlowP: { value: Array.from({ length: GLOWS }, () => new THREE.Vector4(0, -9999, 0, 0)) },
  uGlowD: { value: Array.from({ length: GLOWS }, () => new THREE.Vector3(0, 0, 1)) },
  uGlowC: { value: Array.from({ length: GLOWS }, () => new THREE.Color(1, 0.5, 0.2)) },
  uAccent: { value: new THREE.Color(1, 1, 1) },
  uAccent2: { value: new THREE.Color(1, 1, 1) },
  uHole: { value: 0 },
};

// Replace the stock fog with the shared height fog in every built-in material.
const C = THREE.ShaderChunk;
C.fog_pars_vertex = `#ifdef USE_FOG
varying vec3 vFogV;
#endif`;
C.fog_vertex = `#ifdef USE_FOG
vFogV=mvPosition.xyz;
#endif`;
C.fog_pars_fragment = `#ifdef USE_FOG
varying vec3 vFogV;
${FOG}
#endif`;
C.fog_fragment = `#ifdef USE_FOG
{vec3 fw=(vec4(vFogV,0.)*viewMatrix).xyz;float fd=length(fw);fw/=max(fd,1e-4);
float fa=fogAmt(fw,fd,cameraPosition.y);
gl_FragColor.rgb=mix(gl_FragColor.rgb,fogCol(fw),fa);}
#endif`;

let keyId = 0;
// Give a built-in material the shared uniforms, plus optional shader edits.
// opts.ship: writes 0 alpha so motion blur leaves it sharp.
export function patch(mat, mod, opts = {}) {
  const id = 'p' + keyId++;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, opts.uniforms || {});
    if (mod) mod(sh);
    if (opts.ship) sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a=0.;');
  };
  mat.customProgramCacheKey = () => opts.key || id;
  return mat;
}

// Additive glow that leaves the alpha mask alone.
export const GLOW_BLEND = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
};

const VS = `varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;

export class Engine {
  constructor(canvas, power) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: power });
    r.debug.checkShaderErrors = false; // checking would stall the graphics process while it compiles
    r.autoClear = false;
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.info.autoReset = false;
    this.maxAniso = r.capabilities.getMaxAnisotropy();
    this.canvas = canvas;
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)));
    this.quad.frustumCulled = false;
    this.qScene = new THREE.Scene(); this.qScene.add(this.quad);
    this.qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scale = 1; this.w = this.h = 0;
    this.q = { samples: 4, blur: 10, shafts: true, shadow: 2048, level: 2 };
    this.post = { exposure: 1, bloom: 0.055, blur: 1, aberr: 0, vig: 0.32, sat: 1, tint: new THREE.Vector3(1, 1, 1), lift: new THREE.Vector3(0, 0, 0), flash: 0, dark: 0, shaft: 0.5, warp: 0, contrast: 1 };
    this.prevVP = new THREE.Matrix4(); this.curVP = new THREE.Matrix4(); this.invVP = new THREE.Matrix4();
    this.sunScreen = new THREE.Vector3();
    this.first = true;
    this.mats();
  }

  shader(fs, uniforms, defines) {
    return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: { uZero: U.uZero, ...uniforms }, defines: defines ?? {}, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  }
  // Wait until the graphics card has finished what it was given.
  async sync() {
    const g = this.renderer.getContext(), s = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush();
    for (let i = 0; s && i < 2500; i++) { if (g.isContextLost()) throw new Error('the graphics card stopped responding'); if (g.clientWaitSync(s, 0, 0) !== g.TIMEOUT_EXPIRED) break; await new Promise(r => setTimeout(r, i < 8 ? 0 : 4)); }
    if (s) g.deleteSync(s);
  }
  // Compile in the background and wait, instead of stalling on first use.
  async ready(...mats) {
    const sc = new THREE.Scene(); for (const m of mats) { const q = new THREE.Mesh(this.quad.geometry, m); q.frustumCulled = false; sc.add(q); }
    await this.compile(sc, this.qCam);
  }
  async compile(scene, cam) {
    await this.renderer.compileAsync(scene, cam);
    const g = this.renderer.getContext(); this.seen ??= new WeakSet();
    for (const p of this.renderer.info.programs) { if (this.seen.has(p)) continue; this.seen.add(p); if (!g.getProgramParameter(p.program, g.LINK_STATUS) && !g.isContextLost()) throw new Error('shader ' + p.name + ': ' + (g.getProgramInfoLog(p.program) || '').slice(0, 200) + ' ' + [p.vertexShader, p.fragmentShader].map(x => (g.getShaderInfoLog(x) || '').slice(0, 300)).join(' ')); }
  }
  async readyPost() { await this.ready(this.mDown, this.mUp, this.mShaft, this.mComp, this.mFxaa); }
  pass(mat, target) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.qScene, this.qCam);
  }

  mats() {
    this.mDown = this.shader(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float first;
      vec3 g(vec2 o){vec3 c=texture2D(t,vUv+o*px).rgb;if(!(c.r+c.g+c.b<1e6))c=vec3(0);c=min(c,vec3(60.));return first>.5?c/(1.+max(c.r,max(c.g,c.b))*.35):c;}
      void main(){
        vec3 a=g(vec2(-2,2)),b=g(vec2(0,2)),c=g(vec2(2,2)),d=g(vec2(-2,0)),e=g(vec2(0)),f=g(vec2(2,0)),h=g(vec2(-2,-2)),i=g(vec2(0,-2)),j=g(vec2(2,-2));
        vec3 k=g(vec2(-1,1)),l=g(vec2(1,1)),m=g(vec2(-1,-1)),n=g(vec2(1,-1));
        vec3 s=e*.125+(a+c+h+j)*.03125+(b+d+f+i)*.0625+(k+l+m+n)*.125;
        gl_FragColor=vec4(max(s,vec3(0)),1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.mUp = this.shader(`varying vec2 vUv;uniform sampler2D t,b;uniform vec2 px;uniform float k;
      void main(){vec3 s=texture2D(t,vUv).rgb*4.;
        s+=(texture2D(t,vUv+vec2(-1,0)*px).rgb+texture2D(t,vUv+vec2(1,0)*px).rgb+texture2D(t,vUv+vec2(0,-1)*px).rgb+texture2D(t,vUv+vec2(0,1)*px).rgb)*2.;
        s+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+px*vec2(1,-1)).rgb+texture2D(t,vUv+px*vec2(-1,1)).rgb;
        gl_FragColor=vec4(texture2D(b,vUv).rgb+s/16.*k,1.);}`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } });
    this.mShaft = this.shader(`varying vec2 vUv;uniform int uZero;uniform sampler2D t,d;uniform vec2 sun;uniform float asp;
      void main(){vec2 dv=(sun-vUv)/36.;vec2 u=vUv;vec3 s=vec3(0);float w=1.;
        float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));u+=dv*j;
        for(int i=uZero;i<36;i++){float z=textureLod(d,u,0.).r;vec2 q=(u-sun)*vec2(asp,1.);
          float m=step(.99999,z)*exp(-dot(q,q)*9.);s+=min(textureLod(t,u,0.).rgb,vec3(14.))*m*w;w*=.955;u+=dv;}
        gl_FragColor=vec4(s/36.,1.);}`, { t: { value: null }, d: { value: null }, sun: { value: new THREE.Vector2() }, asp: { value: 1 } });
    this.mComp = this.shader(`
      varying vec2 vUv;uniform sampler2D t,d,bl,sh;uniform mat4 inv,prev;uniform float uTime,expo,bloom,mb,aberr,vig,satu,flash,dark,shaft,warp,contrast,asp;uniform vec3 tint,lift;
      ${NOISE}
      vec3 aces(vec3 x){
        x=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*x;
        vec3 a=x*(x+.0245786)-.000090537,b=x*(.983729*x+.4329510)+.238081;x=a/b;
        x=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x;return clamp(x,0.,1.);}
      void main(){
        vec2 uv=vUv,c=uv-.5;
        if(warp>0.){float r=length(c*vec2(asp,1.));uv=.5+c*(1.-warp*.35*exp(-r*2.5));}
        float z=texture2D(d,uv).r;
        vec4 base=texture2D(t,uv);
        vec3 col=base.rgb;if(!(col.r+col.g+col.b<1e6))col=vec3(0);
        #if BLUR>0
        if(mb>0.&&base.a>.35){
          vec4 w=inv*vec4(uv*2.-1.,z*2.-1.,1.);w/=w.w;vec4 p=prev*w;vec2 pu=p.xy/p.w*.5+.5;
          vec2 vel=(uv-pu)*mb;float l=length(vel);if(p.w<=0.)vel=vec2(0);vel*=min(1.,.055/max(l,1e-5));
          float j=h21(gl_FragCoord.xy+fract(uTime)*61.)-.5;vec3 s=col;float n=1.;
          for(int i=uZero;i<BLUR;i++){float f=(float(i)+.5+j)/float(BLUR)-.5;vec4 q=textureLod(t,uv+vel*f,0.);float k=step(.35,q.a);s+=min(q.rgb,vec3(40.))*k;n+=k;}
          col=s/n;}
        #endif
        if(aberr>0.){vec2 o=c*dot(c,c)*aberr;col.r=mix(col.r,texture2D(t,uv+o).r,.85);col.b=mix(col.b,texture2D(t,uv-o).b,.85);}
        vec3 bm=texture2D(bl,uv).rgb;
        col=mix(col,bm,bloom)+bm*bloom*.35;
        col+=texture2D(sh,uv).rgb*shaft;
        col*=expo*tint;
        float v=dot(c*vec2(1.,.82),c*vec2(1.,.82));col*=1.-vig*smoothstep(.08,.62,v)*1.3;
        col=max(col+lift,0.);
        col=aces(col*1.05);
        float y=dot(col,vec3(.2126,.7152,.0722));col=max(mix(vec3(y),col,satu),0.);
        col=pow(col,vec3(contrast));
        col=mix(col,vec3(1.),flash);col*=1.-dark;
        col=mix(col*12.92,1.055*pow(max(col,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,col));
        col+=(h21(gl_FragCoord.xy*.73+fract(uTime*7.13)*113.)-.5)*.02*(1.-y*.7);
        gl_FragColor=vec4(col,1.);}`, {
      t: { value: null }, d: { value: null }, bl: { value: null }, sh: { value: null }, inv: { value: this.invVP }, prev: { value: this.prevVP },
      uTime: U.uTime, expo: { value: 1 }, bloom: { value: 0 }, mb: { value: 1 }, aberr: { value: 0 }, vig: { value: 0 }, satu: { value: 1 }, flash: { value: 0 }, dark: { value: 0 },
      shaft: { value: 0 }, warp: { value: 0 }, contrast: { value: 1 }, asp: { value: 1 }, tint: { value: this.post.tint }, lift: { value: this.post.lift },
    }, { BLUR: 10 });
    this.mFxaa = this.shader(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float sharp;
      float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
      void main(){
        vec3 m=texture2D(t,vUv).rgb,a=texture2D(t,vUv+px*vec2(-1,-1)).rgb,b=texture2D(t,vUv+px*vec2(1,-1)).rgb,c=texture2D(t,vUv+px*vec2(-1,1)).rgb,d=texture2D(t,vUv+px).rgb;
        float lm=L(m),la=L(a),lb=L(b),lc=L(c),ld=L(d),mn=min(lm,min(min(la,lb),min(lc,ld))),mx=max(lm,max(max(la,lb),max(lc,ld)));
        vec3 o=m;
        if(mx-mn>max(.045,mx*.11)){
          vec2 dir=vec2(-((la+lb)-(lc+ld)),((la+lc)-(lb+ld)));
          float rd=max((la+lb+lc+ld)*.03125,.0078);float r=1./(min(abs(dir.x),abs(dir.y))+rd);
          dir=clamp(dir*r,-8.,8.)*px;
          vec3 A=.5*(texture2D(t,vUv+dir*(1./3.-.5)).rgb+texture2D(t,vUv+dir*(2./3.-.5)).rgb);
          vec3 B=A*.5+.25*(texture2D(t,vUv-dir*.5).rgb+texture2D(t,vUv+dir*.5).rgb);float lB=L(B);
          o=(lB<mn||lB>mx)?A:B;
        }else{vec3 av=(a+b+c+d)*.25;o=clamp(m+(m-av)*sharp,min(m,min(min(a,b),min(c,d))),max(m,max(max(a,b),max(c,d))));}
        gl_FragColor=vec4(o,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, sharp: { value: 0.45 } });
  }

  // Size the internal buffers. w and h are real rendered pixels.
  resize(w, h, cssW, cssH) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
    if (w === this.w && h === this.h && this.rt) return;
    this.w = w; this.h = h;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.freeTargets();
    const hf = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(w, h, { ...hf, depthBuffer: true, samples: w * h > 5e6 ? Math.min(2, this.q.samples) : this.q.samples });
    this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.rt.depthTexture.minFilter = this.rt.depthTexture.magFilter = THREE.NearestFilter;
    this.ldr = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    this.mips = []; this.ups = [];
    let mw = w, mh = h;
    for (let i = 0; i < 7; i++) {
      mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1);
      this.mips.push(new THREE.WebGLRenderTarget(mw, mh, hf));
      if (i < 6) this.ups.push(new THREE.WebGLRenderTarget(mw, mh, hf));
      if (Math.min(mw, mh) <= 6) break;
    }
    this.shaftRT = new THREE.WebGLRenderTarget(Math.max(2, w >> 2), Math.max(2, h >> 2), hf);
    this.first = true;
  }
  freeTargets() {
    for (const t of [this.rt, this.ldr, this.shaftRT, ...(this.mips || []), ...(this.ups || [])]) t?.dispose();
    this.rt?.depthTexture?.dispose();
  }
  setQuality(q) {
    const s = this.q.samples; Object.assign(this.q, q);
    this.mComp.defines.BLUR = this.q.blur; this.mComp.needsUpdate = true;
    if (s !== this.q.samples && this.rt) { const w = this.w, h = this.h; this.w = 0; this.resize(w, h); }
  }

  // prePass: optional function that draws a full-screen background into the HDR target first.
  render(scene, camera, prePass) {
    const r = this.renderer, p = this.post;
    r.info.reset();
    camera.updateMatrixWorld();
    this.curVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.invVP.copy(this.curVP).invert();
    if (this.first) { this.prevVP.copy(this.curVP); this.first = false; }
    if (prePass) prePass(r);
    r.setRenderTarget(this.rt);
    r.setClearColor(0, 1); r.clear();
    r.render(scene, camera);

    // Bloom
    let src = this.rt.texture, sw = this.w, sh = this.h;
    const n = this.mips.length;
    for (let i = 0; i < n; i++) {
      const u = this.mDown.uniforms; u.t.value = src; u.px.value.set(1 / sw, 1 / sh); u.first.value = i ? 0 : 1;
      this.pass(this.mDown, this.mips[i]); src = this.mips[i].texture; sw = this.mips[i].width; sh = this.mips[i].height;
    }
    let up = this.mips[n - 1];
    for (let i = n - 2; i >= 0; i--) {
      const u = this.mUp.uniforms; u.t.value = up.texture; u.b.value = this.mips[i].texture; u.px.value.set(1 / up.width, 1 / up.height); u.k.value = 0.86;
      this.pass(this.mUp, this.ups[i]); up = this.ups[i];
    }

    // Light shafts from the sun when it is on screen
    const s = this.sunScreen.copy(U.uSunDir.value).multiplyScalar(1e5).add(camera.position).project(camera);
    const facing = U.uSunDir.value.dot(camera.getWorldDirection(this._d || (this._d = new THREE.Vector3())));
    let k = this.q.shafts && facing > 0 ? p.shaft : 0;
    k *= Math.max(0, 1 - Math.max(0, Math.max(Math.abs(s.x), Math.abs(s.y)) - 0.9) / 0.6);
    if (k > 0.002) {
      const u = this.mShaft.uniforms; u.t.value = this.mips[1].texture; u.d.value = this.rt.depthTexture; u.sun.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5); u.asp.value = this.w / this.h;
      this.pass(this.mShaft, this.shaftRT);
    }

    const c = this.mComp.uniforms;
    c.t.value = this.rt.texture; c.d.value = this.rt.depthTexture; c.bl.value = up.texture; c.sh.value = this.shaftRT.texture;
    c.expo.value = p.exposure; c.bloom.value = p.bloom; c.mb.value = p.blur; c.aberr.value = p.aberr; c.vig.value = p.vig; c.satu.value = p.sat;
    c.flash.value = p.flash; c.dark.value = p.dark; c.shaft.value = k; c.warp.value = p.warp; c.contrast.value = p.contrast; c.asp.value = this.w / this.h;
    this.pass(this.mComp, this.ldr);
    this.mFxaa.uniforms.t.value = this.ldr.texture; this.mFxaa.uniforms.px.value.set(1 / this.w, 1 / this.h);
    this.pass(this.mFxaa, null);
    this.prevVP.copy(this.curVP);
  }
  cut() { this.first = true; } // call when the camera jumps, so motion blur does not smear
}

// Free everything a scene holds on the graphics card.
export function disposeTree(root) {
  root.traverse(o => {
    o.geometry?.dispose?.();
    const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => { if (!x.userData.shared) x.dispose(); });
    if (o.isInstancedMesh) o.dispose();
  });
}
