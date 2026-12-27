// INFALL. Produced by Jack Orville Rose Jr.
// Paints each world's whole sky into a cube map once at load: stars, dust lanes, planets with rings,
// lit clouds, aurora, and the Horizon (a ray-bent black hole) hanging over every stage.
import * as THREE from 'three';
import { U } from './engine.js';
import { NOISE, HEAT, STARS, HOLE } from './glsl.js';

const FS = /* glsl */`
precision highp float;precision highp int;
varying vec3 vDir;
uniform float uPx,uStar,uNeb,uCloud,uCover,uAur,uSunSize,uHaze,uHoleSize,uP1R,uP2R,uFog,uCloudH;
uniform vec3 uZen,uHor,uGnd,uSunDir,uSunCol,uNebA,uNebB,uCloudCol,uCloudDark,uAurA,uAurB,uHoleDir,uHoleN,uP1D,uP2D,uP1A,uP1B,uP1C,uP2A,uP2B,uP1N,uGlowCol;
uniform float uP1Ring,uP1Type,uP2Type,uGlow,uHoleGain;
${NOISE}${HEAT}${STARS}${HOLE}
vec2 sph(vec3 ro,vec3 rd,float r){float b=dot(ro,rd),c=dot(ro,ro)-r*r,h=b*b-c;if(h<0.)return vec2(-1);h=sqrt(h);return vec2(-b-h,-b+h);}

vec3 deepSpace(vec3 rd){
  vec3 c=vec3(0);
  if(uStar>0.){
    c+=starLayer(rd,62.,.050,uPx*.72,1.)*1.1;
    c+=starLayer(rd,150.,.055,uPx*.52,5.)*.26;
    c+=starLayer(rd,330.,.06,uPx*.42,9.)*.085;
    c*=uStar;
  }
  #ifdef NEBULA
  {
    vec3 bn=normalize(vec3(.35,.82,-.45));float band=exp(-pow(dot(rd,bn)*2.6,2.));
    vec3 q=rd*2.3+vec3(3.1,1.7,.4);vec3 w=vec3(fbm(q,5),fbm(q+4.,5),fbm(q+9.,5));
    float a=fbm(q+w*1.9,7),b=fbm(q*1.8+w.zxy*2.4+3.,7),dust=ridged(q*1.5+w*1.2,6);
    float den=smoothstep(.42,.86,a)*(.35+band);
    vec3 n=mix(uNebA,uNebB,smoothstep(.35,.7,b))*den*(.5+1.6*b);
    n+=band*vec3(.05,.045,.05)*(.4+a);
    n*=1.-.86*smoothstep(.42,.72,dust*(.55+.6*band));
    c=c*(1.-.7*smoothstep(.42,.72,dust)*band)+n*uNeb;
  }
  #endif
  return c;
}

// type 0 gas giant with bands and storms, 1 rock and ice with craters, 2 ocean world with clouds
#if defined(PL1)||defined(PL2)
vec3 planetSkin(vec3 n,float ty,vec3 A,vec3 B,vec3 Cc,out float bump){
  bump=0.;
  if(ty<.5){
    float y=n.y;vec3 q=n*2.;float w=fbm(vec3(n.x*3.,y*9.,n.z*3.),6)-.5;float w2=fbm(vec3(n.x*9.+w*5.,y*34.,n.z*9.),6)-.5;
    float b=sin(y*19.+w*4.2)*.5+.5,b2=sin(y*47.+w*7.+w2*3.)*.5+.5;
    vec3 c=mix(A,B,smoothstep(.15,.85,b));c=mix(c,Cc,smoothstep(.55,.95,b2)*.55);
    c*=.78+.5*(w2+.5);
    vec3 st=normalize(vec3(.35,-.32,.88));float sd=length((n-st)*vec3(1.,2.1,1.));float sw=fbm(vec3(atan(n.y-st.y,n.x-st.x)*1.2+sd*22.,sd*20.,1.),4);
    c=mix(c,mix(Cc,A*.8,sw),smoothstep(.20,.12,sd)*.85);
    return c;
  }
  if(ty<1.5){
    float a=fbm(n*3.2,8),r=ridged(n*5.,7);float cr=0.;
    for(int i=uZero;i<3;i++){float s=5.*pow(2.1,float(i));vec3 p=n*s,ip=floor(p);vec3 o=h33(ip+float(i)*9.);float d=length(fract(p)-.3-.4*o);float R=.12+.2*o.x;cr+=(smoothstep(R,R*.82,d)*-.5+smoothstep(R*1.25,R,d)*.45)/float(i+1);}
    bump=a*.8+r*.4+cr*.45;return mix(A,B,smoothstep(.35,.65,a+.25*cr))*(.65+.5*r)+Cc*max(cr,0.)*.1;
  }
  float l=fbm(n*2.1+4.,9);float cl=fbm(n*3.+vec3(fbm(n*4.,5))*1.8,8);
  vec3 c=mix(A,B,smoothstep(.49,.53,l));c=mix(c,vec3(.9),smoothstep(.78,.92,abs(n.y)+.2*(l-.5)));bump=max(l-.5,0.);
  return mix(c,vec3(.93,.95,1.),smoothstep(.48,.74,cl)*.95);
}
vec4 planet(vec3 rd,vec3 dir,float R,float ty,vec3 A,vec3 B,vec3 Cc,vec3 ax,float ring){
  // unit sphere seen from the distance that gives it angular radius R
  float D=1./sin(R);vec3 ro=-dir*D;vec4 o=vec4(0);
  vec2 h=sph(ro,rd,1.);
  vec3 up=normalize(ax),rx=normalize(cross(up,vec3(.2,.1,1.))),rz=cross(rx,up);
  float tr=-dot(ro,up)/dot(rd,up);vec3 rp=ro+rd*tr;float rr=length(rp);
  vec4 rc=vec4(0);
  if(ring>0.&&tr>0.&&rr>1.28&&rr<2.55){
    float b=vn(vec3(rr*46.,1.,1.))*.5+vn(vec3(rr*140.,4.,1.))*.35+vn(vec3(rr*13.,9.,1.))*.5;
    float a=smoothstep(1.28,1.42,rr)*smoothstep(2.55,2.4,rr)*(.25+.75*smoothstep(.35,.85,b));
    a*=1.-.92*smoothstep(.035,.02,abs(rr-2.06));
    vec2 sh=sph(rp,uSunDir,1.);float lit=(sh.x>0.)?.03:1.;
    float ph=pow(max(dot(rd,uSunDir),0.),6.)*2.;
    rc=vec4(mix(B*.7,Cc,b)*uSunCol*lit*(.07+.17*b+ph*.5),a*ring);
  }
  if(h.x>0.){
    vec3 p=ro+rd*h.x;vec3 n=vec3(dot(p,rx),dot(p,up),dot(p,rz));float bp;vec3 c=planetSkin(n,ty,A,B,Cc,bp);
    vec3 nn=p;
    if(ty>.5){vec3 e=vec3(.004,0,0);float bx,by;vec3 t1=normalize(cross(p,vec3(.1,1.,.2))),t2=cross(p,t1);
      vec3 q1=normalize(p+t1*.004),q2=normalize(p+t2*.004);planetSkin(vec3(dot(q1,rx),dot(q1,up),dot(q1,rz)),ty,A,B,Cc,bx);planetSkin(vec3(dot(q2,rx),dot(q2,up),dot(q2,rz)),ty,A,B,Cc,by);
      nn=normalize(p-(t1*(bx-bp)+t2*(by-bp))*22.*(ty>1.5?.3:1.));}
    float l=dot(nn,uSunDir),l0=dot(p,uSunDir);float d=smoothstep(-.06,.25,l0)*max(l,0.)+.02*smoothstep(-.3,.2,l0);
    if(ring>0.){float ts=-dot(p,up)/dot(uSunDir,up);if(ts>0.){float q=length(p+uSunDir*ts);float b=vn(vec3(q*46.,1.,1.))*.5+vn(vec3(q*13.,9.,1.))*.5;d*=1.-.75*smoothstep(1.28,1.42,q)*smoothstep(2.55,2.4,q)*smoothstep(.2,.7,b);}}
    float fr=pow(1.-max(dot(p,-rd),0.),3.);
    vec3 lc=c*uSunCol*d*(ty<.5?.40:.8);lc+=mix(B,vec3(.5,.7,1.),.6)*uSunCol*fr*smoothstep(-.25,.4,l0)*(ty>.5&&ty<1.5?.12:.55);
    lc+=vec3(1.,.35,.12)*uSunCol*exp(-pow((l0-.02)*11.,2.))*.05;
    o=vec4(lc,1.);
    if(tr>0.&&tr<h.x){o.rgb=mix(o.rgb,rc.rgb,rc.a);}
  }else{
    float b=dot(ro,rd);vec3 cp=ro-rd*b;float dd=length(cp)-1.;float l0=dot(normalize(cp),uSunDir);
    if(b<0.)o.rgb+=mix(B,vec3(.5,.7,1.),.6)*uSunCol*exp(-dd*34.)*smoothstep(-.3,.5,l0)*(ty>.5&&ty<1.5?.05:.5);
    o.rgb=mix(o.rgb,rc.rgb,rc.a);o.a=rc.a;
  }
  return o;
}
#endif
#ifdef AURORA
vec3 aurora(vec3 rd){
  if(rd.y<.03)return vec3(0);
  vec3 c=vec3(0);float j=h21(rd.xy*917.+rd.z*77.);
  for(int i=uZero;i<44;i++){
    float f=(float(i)+j)/44.,h=1.+f*1.5;vec2 p=rd.xz/(rd.y+.06)*h*.62;
    vec2 w=vec2(fbm(vec3(p*.7,1.),4),fbm(vec3(p*.7,8.),4))*2.4;
    float a=1.-abs(vn(vec3(p*.62+w,2.))*2.-1.);a=pow(a,9.);
    float ray=.45+.75*vn(vec3((p+w*.6)*11.,3.));
    float fall=exp(-f*3.4)*smoothstep(0.,.06,f);
    c+=mix(uAurA,uAurB,smoothstep(.05,.75,f))*a*ray*fall;
  }
  return c*.16*uAur*smoothstep(.03,.22,rd.y);
}
#endif
#ifdef CLOUDS
vec4 clouds(vec3 rd,vec3 behind){
  if(rd.y<.012)return vec4(0,0,0,1);
  vec3 L=vec3(0);float T=1.;const int N=26;
  float t0=uCloudH/(rd.y+.02),t1=(uCloudH*1.55)/(rd.y+.02);float dt=(t1-t0)/float(N);
  float j=h21(rd.xz*733.+rd.y*51.);
  float mu=dot(rd,uSunDir);float ph=.35+1.9*pow(max(mu,0.),10.)+.7*pow(max(mu,0.),3.);
  for(int i=uZero;i<N;i++){
    float t=t0+dt*(float(i)+j);vec3 p=rd*t;float hf=float(i)/float(N);
    vec3 q=p*.42;float d=fbm(q+vec3(0.,0.,1.7)+1.3*vec3(vn(q*.7),0.,vn(q*.7+5.)),7)-(1.-uCover);
    d-=.18*abs(hf*2.-.8);
    if(d>0.){
      d=min(d*5.,1.2);
      vec3 q2=(p+uSunDir*.55)*.42;float s=max(fbm(q2+vec3(0.,0.,1.7)+1.3*vec3(vn(q2*.7),0.,vn(q2*.7+5.)),5)-(1.-uCover),0.);
      float sh=exp(-s*9.);
      vec3 c=uCloudCol*uSunCol*sh*ph+uCloudDark*(.55+.6*hf)+uGlowCol*uGlow*exp(-hf*3.)*.6;
      float a=1.-exp(-d*dt*1.25);L+=c*a*T;T*=1.-a;if(T<.02)break;
    }
  }
  float fade=smoothstep(.012,.10,rd.y);
  return vec4(L*fade,mix(1.,T,fade));
}
#endif
vec3 world(vec3 rd){
  vec3 c=deepSpace(rd);
  #ifdef PL2
  {vec4 p=planet(rd,uP2D,uP2R,PL2,uP2A,uP2B,vec3(.6),vec3(.1,1.,.2),0.);c=c*(1.-p.a)+p.rgb;}
  #endif
  #ifdef PL1
  {vec4 p=planet(rd,uP1D,uP1R,PL1,uP1A,uP1B,uP1C,uP1N,uP1Ring);c=c*(1.-p.a)+p.rgb;}
  #endif
  return c;
}

void main(){
  vec3 rd=normalize(vDir);
  vec3 c=vec3(0);float hidden=0.;vec3 disc=vec3(0);bool ate=false;
  vec3 v=rd;
  float mu=dot(rd,uSunDir);
  #ifdef HOLED
  {
    float ang=acos(clamp(dot(rd,uHoleDir),-1.,1.));
    if(ang<uHoleSize*7.){
      vec3 n=uHoleN,x=normalize(cross(n,uHoleDir)),z=cross(x,n);
      float D=2.6/sin(uHoleSize);
      vec3 ro=-uHoleDir*D;vec3 r0=ro+rd*max(D-34.,0.);
      vec3 p=vec3(dot(r0,x),dot(r0,n),dot(r0,z)),w=vec3(dot(rd,x),dot(rd,n),dot(rd,z));
      ate=bend(p,w,disc,hidden,260);
      vec3 b=normalize(x*w.x+n*w.y+z*w.z);v=normalize(mix(b,rd,smoothstep(uHoleSize*4.5,uHoleSize*7.,ang)));
      disc*=smoothstep(uHoleSize*7.,uHoleSize*6.,ang);
    }
  }
  #endif
  c=ate?vec3(0):world(v);
  c=c*(1.-hidden)+disc*uHoleGain;
  // air
  float y=rd.y;
  if(uHaze>0.){
    float hz=exp(-max(y,0.)*uHaze);
    vec3 air=mix(uZen,uHor,hz);
    float g=max(mu,0.);
    air+=uSunCol*(pow(g,5.)*.05+pow(g,28.)*.16+pow(g,180.)*.5)*uFog*(.35+hz);
    float vis=exp(-dot(air,vec3(.5)))*(1.-.75*hz);
    c=c*vis+air;
  }
  float sd=acos(clamp(mu,-1.,1.));
  vec3 sun=uSunCol*(smoothstep(uSunSize*1.08,uSunSize*.92,sd)*60.+exp(-sd/uSunSize*1.4)*2.2);
  if(!ate)c+=sun*(1.-hidden);
  #ifdef AURORA
  c+=aurora(rd)*(ate?.08:1.)*(1.-.7*hidden);
  #endif
  #ifdef CLOUDS
  {vec4 k=clouds(rd,c);c=c*mix(1.,k.a,uCloud)+k.rgb*uCloud;}
  #endif
  if(uHaze>0.){float hz=exp(-max(y,0.)*uHaze*2.2);c=mix(c,uHor+uSunCol*pow(max(mu,0.),6.)*.12*uFog,hz*.72);}
  c+=uGlowCol*uGlow*exp(-abs(y)*7.)*.35;
  if(y<0.)c=mix(c,uGnd,smoothstep(0.,.16,-y)*step(.0001,uHaze));
  gl_FragColor=vec4(clamp(c,0.,400.),1.);
}`;
const VS = `varying vec3 vDir;uniform mat3 uFace;void main(){vDir=uFace*vec3(position.xy,1.);gl_Position=vec4(position.xy,0.,1.);}`;

// Cube faces as three.js orders them: direction = right*x + up*y + forward.
const FACES = [
  [[0, 0, -1], [0, -1, 0], [1, 0, 0]], [[0, 0, 1], [0, -1, 0], [-1, 0, 0]],
  [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, -1, 0]],
  [[1, 0, 0], [0, -1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, -1]],
];
const col = (a = [0, 0, 0]) => new THREE.Vector3(...a);
const dir = (a = [0, 1, 0]) => new THREE.Vector3(...a).normalize();

export class SkyBaker {
  constructor(engine) {
    this.e = engine;
    const u = this.u = { uZero: U.uZero, uFace: { value: new THREE.Matrix3() }, uDiskT: { value: 40 } };
    for (const k of 'uPx uStar uNeb uCloud uCover uAur uSunSize uHaze uHoleSize uP1R uP2R uFog uCloudH uP1Ring uP1Type uP2Type uGlow uHoleGain'.split(' ')) u[k] = { value: 0 };
    for (const k of 'uZen uHor uGnd uSunDir uSunCol uNebA uNebB uCloudCol uCloudDark uAurA uAurB uHoleDir uHoleN uP1D uP2D uP1A uP1B uP1C uP2A uP2B uP1N uGlowCol'.split(' ')) u[k] = { value: new THREE.Vector3() };
    this.pm = new THREE.PMREMGenerator(engine.renderer);
  }
  set(s) {
    const u = this.u, v = (k, x) => (u[k].value = x), c = (k, a) => u[k].value.copy(col(a)), d = (k, a) => u[k].value.copy(dir(a));
    v('uStar', s.stars ?? 1); v('uNeb', s.nebula ?? 0); v('uCloud', s.clouds ?? 0); v('uCover', s.cover ?? 0.5); v('uCloudH', s.cloudH ?? 1.4);
    v('uAur', s.aurora ?? 0); v('uSunSize', s.sunSize ?? 0.012); v('uHaze', s.haze ?? 0); v('uFog', s.mie ?? 1);
    v('uHoleSize', s.hole ?? 0); v('uHoleGain', s.holeGain ?? 1); v('uP1R', s.p1?.r ?? 0); v('uP2R', s.p2?.r ?? 0); v('uP1Ring', s.p1?.ring ?? 0); v('uP1Type', s.p1?.type ?? 0); v('uP2Type', s.p2?.type ?? 1);
    v('uGlow', s.glow ?? 0);
    c('uZen', s.zenith); c('uHor', s.horizon); c('uGnd', s.ground); c('uSunCol', s.sunCol); c('uNebA', s.nebA); c('uNebB', s.nebB);
    c('uCloudCol', s.cloudCol); c('uCloudDark', s.cloudDark); c('uAurA', s.aurA); c('uAurB', s.aurB); c('uGlowCol', s.glowCol);
    d('uSunDir', s.sun); d('uHoleDir', s.holeDir); d('uHoleN', s.holeN ?? [0.25, 1, 0.1]);
    if (s.p1) { d('uP1D', s.p1.dir); c('uP1A', s.p1.a); c('uP1B', s.p1.b); c('uP1C', s.p1.c); d('uP1N', s.p1.axis ?? [0.3, 1, 0.2]); }
    if (s.p2) { d('uP2D', s.p2.dir); c('uP2A', s.p2.a); c('uP2B', s.p2.b); }
    v('uDiskT', s.diskT ?? 40);
    const D = {}, f = n => (+n).toFixed(1); if (s.nebula) D.NEBULA = 1; if (s.clouds) D.CLOUDS = 1; if (s.aurora) D.AURORA = 1; if (s.hole) D.HOLED = 1; if (s.p1) D.PL1 = f(s.p1.type ?? 0); if (s.p2) D.PL2 = f(s.p2.type ?? 1);
    this.mat?.dispose(); this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: u, defines: D, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  }
  // Paint one face in tiles. Each tile is waited for and timed, so a slow graphics card is given smaller ones.
  async face(rt, f, size, step) {
    const m = FACES[f], r = this.e.renderer; this.u.uFace.value.set(m[0][0], m[1][0], m[2][0], m[0][1], m[1][1], m[2][1], m[0][2], m[1][2], m[2][2]);
    for (let y = 0; y < size;) {
      const st = Math.min(this.tile, size), h = Math.min(st, size - y); let worst = 0;
      for (let x = 0; x < size; x += st) {
        this.e.quad.material = this.mat; rt.scissorTest = true; rt.scissor.set(x, y, Math.min(st, size - x), h); rt.viewport.set(0, 0, size, size);
        const t = performance.now(); r.setRenderTarget(rt, f); r.render(this.e.qScene, this.e.qCam); await this.e.sync(); worst = Math.max(worst, performance.now() - t);
      }
      y += h; if (worst > 45) this.tile = Math.max(32, this.tile >> 1); else if (worst < 14) this.tile = Math.min(512, this.tile << 1);
      if (step) await step((f + y / size) / 6);
    }
    rt.scissorTest = false;
  }
  // Async: returns { cube, env, fog }.
  async bake(cfg, size, step) {
    this.set(cfg);
    const mk = (s, mip) => new THREE.WebGLCubeRenderTarget(s, { type: THREE.HalfFloatType, generateMipmaps: mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    const cube = mk(size, false);
    this.u.uPx.value = Math.max(1.45 / size, 0.0008);
    this.tile = 64; await this.e.ready(this.mat);
    for (let f = 0; f < 6; f++) await this.face(cube, f, size, step);
    // small soft copy for fog, without the sun's disc or stars
    const keep = [this.u.uSunSize.value, this.u.uStar.value]; this.u.uSunSize.value = 0.0001; this.u.uStar.value = 0; this.u.uPx.value = 0.02;
    const fog = mk(16, false);
    for (let f = 0; f < 6; f++) await this.face(fog, f, 16);
    [this.u.uSunSize.value, this.u.uStar.value] = keep;
    const env = this.pm.fromCubemap(cube.texture);
    this.e.renderer.setRenderTarget(null);
    return { cube, fog, env, dispose() { cube.dispose(); fog.dispose(); env.dispose(); } };
  }
}
