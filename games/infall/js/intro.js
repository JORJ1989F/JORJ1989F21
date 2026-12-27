// INFALL. Produced by Jack Orville Rose Jr.
// Deep space, the fall, and the throat between universes. The black hole is traced ray by ray:
// every pixel follows light along its curved path, so the disc bends over the top the way it really would.
import * as THREE from 'three';
import { V3, clamp, lerp, sat, smooth, damp, rng, TAU } from './util.js';
import { U } from './engine.js';
import { NOISE, HEAT, HOLE } from './glsl.js';
import { Ship } from './ship.js';
import { rockGeo, rockMat, metalMat } from './props.js';
import { Sparks } from './fx.js';

const HOLE_FS = `precision highp float;varying vec2 vUv;uniform vec3 uPos,uR,uU,uF;uniform vec2 uTan;uniform samplerCube uSky;uniform float uGain;${NOISE}${HEAT}${HOLE}
void main(){vec2 p=vUv*2.-1.;vec3 v=normalize(uF+uR*p.x*uTan.x+uU*p.y*uTan.y);vec3 c;float a;vec3 q=uPos;float j=h21(gl_FragCoord.xy);
  float b0=dot(q,v);float h2=dot(q,q)-b0*b0;if(b0<0.&&h2>1600.){gl_FragColor=vec4(textureLod(uSky,v,0.).rgb,1.);return;}
  bool ate=bend(q,v,c,a,STEPS);vec3 s=ate?vec3(0):textureLod(uSky,v,0.).rgb;gl_FragColor=vec4(min(s*(1.-a)+c*uGain,vec3(60.)),1.);}`;
const THROAT_FS = `precision highp float;varying vec2 vUv;uniform vec3 uR,uU,uF;uniform vec2 uTan,uOff;uniform float uZ,uK,uTime;${NOISE}${HEAT}
vec2 ctr(float z){return vec2(sin(z*.21)*1.5+sin(z*.083+1.)*1.9,cos(z*.17)*1.2+sin(z*.061)*1.7);}
void main(){vec2 p=vUv*2.-1.;vec3 v=normalize(uF+uR*p.x*uTan.x+uU*p.y*uTan.y);vec3 ro=vec3(ctr(uZ)+uOff,uZ),c=vec3(0);float t=.02+.05*h21(gl_FragCoord.xy+fract(uTime)*37.),T=1.;
  for(int i=uZero;i<64;i++){vec3 q=ro+v*t;vec2 d=q.xy-ctr(q.z);float r=length(d);if(r>1.42||t>46.)break;float an=atan(d.y,d.x)+q.z*.10;
    vec3 w=vec3(cos(an)*2.2,sin(an)*2.2,q.z*.42);float n=ridged(w+vec3(0,0,-uTime*.6),5),m=fbm(w*2.7+vec3(0,0,uTime*1.1),4);float wall=smoothstep(.62,1.12,r);
    float fil=pow(n*1.42,8.)*wall;float den=wall*(.03+m*m*m*1.9);float far=exp(-t*.055);vec3 A=mix(vec3(.05,.16,.55),vec3(.95,.38,.10),smoothstep(.3,.75,vn(vec3(an*.6+3.,q.z*.07,1.))));A=mix(A,vec3(.75,.9,1.),smoothstep(.5,2.6,fil)*.8);
    float dt=clamp((1.18-r)*.42,.055,1.1);c+=T*(A*(fil*2.1+den*.34))*dt*far;T*=exp(-(den*1.3+fil*.6)*dt);t+=dt;if(T<.03)break;}
  vec2 e=ctr(uZ+30.)-ro.xy;vec3 x=normalize(vec3(e,30.));float g=max(dot(v,x),0.);c+=vec3(1.,.95,.88)*(pow(g,mix(900.,26.,uK))*mix(.8,16.,uK*uK)+pow(g,mix(90.,5.,uK))*uK*uK*2.2);
  gl_FragColor=vec4(min(c,vec3(60.)),1.);}`;

export const SPACE_SKY = { stars: 1.5, nebula: 1.25, nebA: [.09, .17, .36], nebB: [.42, .17, .10], sun: [.8, .3, .5], sunCol: [.0001, .0001, .0001], sunSize: .0001 };
export const LINES = [[1.2, 'Long-range survey, day 211. Nothing out here but me.'], [7.2, 'Wait. The stars ahead are bending.'], [13, 'Full reverse. The numbers still say falling.'], [19.5, 'Wreckage in the stream. Steer through it.'], [28, 'I can see the back of my own head.'], [33.6, '']];
export const FALL = 37, THROAT = 15;

export class Intro {
  constructor(engine, sky, tex, audio, input, q) {
    Object.assign(this, { e: engine, sky, audio, input }); const s = this.scene = new THREE.Scene(); s.environment = sky.env.texture; s.environmentIntensity = 1.4; s.fog = new THREE.FogExp2(0, 1e-7);
    this.cam = new THREE.PerspectiveCamera(58, 16 / 9, .1, 5000); this.scale = q.level > 2 ? .66 : q.level > 1 ? .55 : q.level > 0 ? .46 : .36;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const cu = { uR: { value: V3() }, uU: { value: V3() }, uF: { value: V3() }, uTan: { value: new THREE.Vector2() } };
    this.hole = engine.shader(HOLE_FS, { ...cu, uPos: { value: V3() }, uSky: { value: sky.cube.texture }, uGain: { value: 1.15 }, uDiskT: { value: 0 } }, { STEPS: q.level > 0 ? 190 : 120 });
    this.throat = engine.shader(THROAT_FS, { ...cu, uOff: { value: new THREE.Vector2() }, uZ: { value: 0 }, uK: { value: 0 }, uTime: U.uTime });
    const bg = this.bg = new THREE.Mesh(engine.quad.geometry, new THREE.ShaderMaterial({ uniforms: { t: { value: this.rt.texture } }, vertexShader: 'varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,1.,1.);}', fragmentShader: 'varying vec2 u;uniform sampler2D t;void main(){gl_FragColor=vec4(texture2D(t,u).rgb,1.);}', depthTest: false, depthWrite: false })); bg.frustumCulled = false; bg.renderOrder = -100; s.add(bg);
    this.key = new THREE.DirectionalLight(0xffffff, 4); s.add(this.key, this.key.target); this.rim = new THREE.DirectionalLight(new THREE.Color(.4, .6, 1), .7); s.add(this.rim, this.rim.target);
    const mat = rockMat(tex, { a: [.10, .095, .09], b: [.36, .33, .30], scale: 3.2, bump: 1 }), wm = metalMat(tex, { scale: 4, side: THREE.DoubleSide, a: [.2, .19, .18], b: [.42, .41, .4] }), r = rng(8);
    const geos = [0, 1, 2, 3].map(i => rockGeo(i + 71, q.level > 0 ? 4 : 3, 'asteroid')), bx = new THREE.BoxGeometry(1.6, .5, 3.6), dish = new THREE.CylinderGeometry(1.4, 1.1, .4, 18, 1, true);
    this.junk = Array.from({ length: 46 }, (_, i) => { const m = new THREE.Mesh(i % 5 === 4 ? (i % 2 ? bx : dish) : geos[i % 4], i % 5 === 4 ? wm : mat); m.visible = false; m.userData = { x: 0, y: 0, z: 0, s: 1, ax: V3(r() - .5, r() - .5, r() - .5).normalize(), w: r() * 2 }; s.add(m); return m; });
    this.sparks = new Sparks(300); s.add(this.sparks.mesh); this.r = r; this.mode = 'title'; this.t = 0; this.x = this.y = this.vx = this.vy = 0; this.roll = 0; this.shake = 0; this.dmg = 0;
  }
  async ready() { await this.e.ready(this.hole, this.throat); await this.e.compile(this.scene, this.cam); }
  setShip(id, paint, tex) { if (this.ship) { this.scene.remove(this.ship.obj); this.ship.dispose(); } this.ship = new Ship(id, paint, 1, tex); this.scene.add(this.ship.obj); this.ship.core.uniforms.uC.value.setRGB(.55, .8, 1); }
  begin(mode) { this.mode = mode; this.t = 0; this.x = this.y = this.vx = this.vy = 0; this.shake = 0; this.dmg = 0; this.spawn = 0; this.junk.forEach(j => (j.visible = false)); this.e.cut(); if (mode === 'fall') this.off = V3(); }
  apply() { const p = this.e.post; U.uFogP.value.set(0, .001, 0, 0); U.uFogCube.value = this.sky.fog.texture; U.uAccent.value.setRGB(1, .6, .3); U.uAccent2.value.setRGB(.55, .8, 1); U.uSunDir.value.set(0, 1, 0); Object.assign(p, { exposure: 1, sat: 1.05, contrast: 1.05, shaft: 0, vig: .34, bloom: .075, aberr: 0, warp: 0, flash: 0, dark: 0 }); p.tint.set(1, 1, 1); for (const g of U.uGlowP.value) g.set(0, -9999, 0, 0); }

  update(dt) {
    this.t += dt; const t = this.t, cam = this.cam, u = this.hole.uniforms, S = this.ship.obj, P = u.uPos.value, post = this.e.post; u.uDiskT.value += dt * (this.mode === 'fall' ? 1.7 : 1.2); this.sparks.update(dt, V3(0, 0, 0));
    if (this.mode === 'title' || this.mode === 'hangar') {
      const h = this.hk = damp(this.hk ?? 0, this.mode === 'hangar' ? 1 : 0, 3, dt), a = .6 + t * .006; P.set(Math.cos(a) * 25, 3.5 + Math.sin(t * .07) * .5, Math.sin(a) * 25); const F = P.clone().multiplyScalar(-1).normalize(), port = cam.aspect < 1;
      cam.fov = port ? 78 : 50; cam.position.set(0, 0, 0); cam.up.set(.10, 1, .03).normalize(); const R = V3().crossVectors(F, cam.up).normalize(), Up = V3().crossVectors(R, F); cam.lookAt(F.clone().addScaledVector(R, lerp(port ? 0 : -.30, port ? 0 : -.16, h)).addScaledVector(Up, port ? lerp(-.22, .16, h) : .02)); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      const L = V3(lerp(port ? 1.2 : 4.4, port ? 0 : 2.4, h), lerp(port ? -4.6 : -2.55, port ? 1.6 : -.5, h) + Math.sin(t * .6) * .10, lerp(-17, port ? -21 : -13.5, h)).applyMatrix4(cam.matrixWorld); S.position.copy(L);
      const B = new THREE.Matrix4().makeBasis(V3().crossVectors(Up, F).normalize(), Up, F); S.quaternion.setFromRotationMatrix(B); S.rotateY(lerp(.42, .42 + t * .35, h)); S.rotateX(lerp(-.05, .28, h)); S.rotateZ(Math.sin(t * .4) * .05 - .16 * (1 - h)); S.scale.set(1, 1, 1);
      this.key.position.copy(S.position).addScaledVector(F, 10).addScaledVector(R, -7).addScaledVector(Up, 5); this.key.target.position.copy(S.position); this.key.color.setRGB(1, .80, .58); this.key.intensity = lerp(7, 5, h); this.rim.position.copy(S.position).addScaledVector(F, -8).addScaledVector(Up, 7).addScaledVector(R, 6); this.rim.target.position.copy(S.position); this.rim.intensity = lerp(.55, 2.6, h);
      this.ship.thrust(.35, 0, dt); post.aberr = 0; return true;
    }
    const I = this.input;
    if (this.mode === 'fall') {
      const q = sat(t / FALL), r = 1.22 + 42 * Math.pow(1 - q, 1.55), a = .3 + .55 * q + 2.2 * Math.pow(q, 5), el = .15 + .05 * Math.sin(q * 5); P.set(Math.cos(a) * r * Math.cos(el), r * Math.sin(el), Math.sin(a) * r * Math.cos(el));
      const F = P.clone().multiplyScalar(-1).normalize(), side = V3().crossVectors(F, V3(0, 1, 0)).normalize(); F.addScaledVector(side, lerp(.34, 0, smooth(.05, .6, q))).normalize();
      const pull = smooth(.25, .95, q), ctl = lerp(1, .5, pull); this.vx = damp(this.vx, I.steer * 15 * ctl + I.strafe * 9 * ctl, 3.2, dt); this.vy = damp(this.vy, I.vert * 10 * ctl, 3.2, dt); this.x = clamp(this.x + this.vx * dt, -11, 11); this.y = clamp(this.y + this.vy * dt, -6, 6); this.x *= Math.exp(-.18 * dt); this.y *= Math.exp(-.18 * dt);
      const tw = Math.sin(t * .31) * .05 + pull * Math.sin(t * .8) * .10, Up0 = V3(0, 1, 0).applyAxisAngle(F, tw), R = V3().crossVectors(F, Up0).normalize(), Up = V3().crossVectors(R, F);
      this.roll = damp(this.roll, this.vx * .045, 4, dt); this.shake = Math.max(this.shake - dt * 1.6, 0); const sh = this.shake * .5 + Math.pow(pull, 3) * .16; const J = () => (Math.random() - .5) * sh;
      cam.position.copy(R).multiplyScalar(this.x * .62 + J()).addScaledVector(Up, this.y * .62 + 2.9 + J()).addScaledVector(F, -12.4 - pull * 2.4); cam.up.copy(Up).applyAxisAngle(F, this.roll * .10); cam.lookAt(V3().addScaledVector(R, this.x * .74).addScaledVector(Up, this.y * .70 + 1.1).addScaledVector(F, 24)); cam.fov = 60 + 34 * Math.pow(q, 2.2) + (cam.aspect < 1 ? 16 : 0); cam.updateProjectionMatrix();
      S.position.copy(R).multiplyScalar(this.x).addScaledVector(Up, this.y); S.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3().crossVectors(Up, F).normalize(), Up, F)); S.rotateZ(this.roll); S.rotateX(-this.vy * .025); S.rotateY(-this.vx * .018); const st = 1 + 1.5 * Math.pow(smooth(.72, 1, q), 2); S.scale.set(1 / Math.sqrt(st), 1 / Math.sqrt(st), st);
      this.junkRun(dt, q, R, Up, F, 130 + 420 * q); const lit = smooth(44, 8, r); this.key.position.copy(S.position).addScaledVector(F, 12).addScaledVector(Up, -3 + 5 * (1 - lit)).addScaledVector(R, -5); this.key.target.position.copy(S.position); this.key.color.setRGB(1, .72, .46); this.key.intensity = (1.6 + 9 * lit) * (1 - smooth(.90, .99, q)); this.rim.position.copy(S.position).addScaledVector(F, -9).addScaledVector(Up, 8); this.rim.target.position.copy(S.position); this.rim.intensity = 1.1 * (1 - q);
      this.ship.thrust(.55 + .45 * pull, pull > .4 ? .8 : 0, dt); this.audio.engine(.35 + q * .9, .6 + .4 * pull, pull * .6); this.audio.gravity(pull); post.aberr = .010 + .10 * pull * pull; post.warp = pull * pull * .7; post.dark = smooth(.955, 1, q); post.bloom = .075 + .05 * pull; post.vig = .34 + .2 * pull; this.pull = pull; this.range = r;
      return q < 1;
    }
    // the throat
    const q = sat(t / THROAT), F = V3(0, 0, 1), g = this.throat.uniforms; g.uZ.value = 4 + t * (6 + 15 * q); g.uK.value = Math.pow(q, 2.4); this.vx = damp(this.vx, I.steer * 1.0 + I.strafe * .7, 4, dt); this.vy = damp(this.vy, I.vert * .75, 4, dt);
    const drift = .28; this.x = this.x + (this.vx - Math.cos(t * .9) * drift) * dt; this.y = this.y + (this.vy + Math.sin(t * .7) * drift) * dt; const rr = Math.hypot(this.x, this.y); if (rr > .60) { this.x *= .60 / rr; this.y *= .60 / rr; this.vx *= -.4; this.vy *= -.4; if (this.shake < .4) { this.shake = 1; this.audio.hit(.5); this.dmg += .05; I.rumble(.6, .5, 160); this.sparks.burst(S.position, V3(0, 0, -120), 40, 60); } } this.shake = Math.max(0, this.shake - dt * 1.8);
    const z = g.uZ.value, c = zz => [Math.sin(zz * .21) * 1.5 + Math.sin(zz * .083 + 1) * 1.9, Math.cos(zz * .17) * 1.2 + Math.sin(zz * .061) * 1.7], c0 = c(z), c1 = c(z + 3.2); F.set(c1[0] - c0[0] + this.x * .4, c1[1] - c0[1] - this.y * .4, 3.2).normalize(); g.uOff.value.set(-this.x * .8, this.y * .8 + .06);
    const R = V3().crossVectors(F, V3(0, 1, 0)).normalize(), Up = V3().crossVectors(R, F), sh = this.shake * .3 + .05 + q * .10; this.roll = damp(this.roll, this.vx * .8 + (c1[0] - c0[0]) * .3, 4, dt); cam.position.set((Math.random() - .5) * sh, 2.6 + (Math.random() - .5) * sh, 0).applyMatrix4(new THREE.Matrix4().makeBasis(R, Up, F)).addScaledVector(F, -12); cam.up.copy(Up).applyAxisAngle(F, this.roll * .3 + t * .05); cam.lookAt(F.clone().multiplyScalar(30).addScaledVector(Up, 1)); cam.fov = 86 + 22 * q; cam.updateProjectionMatrix();
    S.position.copy(R).multiplyScalar(this.x * 4.2).addScaledVector(Up, this.y * 3.2); S.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3().crossVectors(Up, F).normalize(), Up, F)); S.rotateZ(this.roll); S.rotateX(-this.vy * .2); const st = 1 + .8 * Math.exp(-t * 1.2); S.scale.set(1 / Math.sqrt(st), 1 / Math.sqrt(st), st);
    this.junk.forEach(j => (j.visible = false)); this.key.position.copy(S.position).addScaledVector(F, 14).addScaledVector(Up, 4); this.key.target.position.copy(S.position); this.key.color.setRGB(.8, .88, 1); this.key.intensity = 3 + 14 * q * q; this.rim.position.copy(S.position).addScaledVector(R, 9).addScaledVector(Up, 2); this.rim.target.position.copy(S.position); this.rim.intensity = 2 + Math.sin(t * 9);
    this.ship.thrust(1, 1, dt); this.audio.engine(1.2, 1, .8); this.audio.gravity(.7 * (1 - q)); post.aberr = .12; post.warp = 0; post.dark = 1 - smooth(0, .07, q); post.flash = Math.pow(smooth(.86, 1, q), 1.5); post.bloom = .11; post.vig = .4 * (1 - q); return q < 1;
  }
  junkRun(dt, q, R, Up, F, speed) {
    this.spawn -= dt; if (this.spawn < 0 && q > .04 && q < .93) { const j = this.junk.find(k => !k.visible); if (j) { const near = this.r() < smooth(.30, .55, q) * .62, a = this.r() * TAU, d = near ? this.r() * 7 : 17 + this.r() * 80; Object.assign(j.userData, { x: (near ? this.x * .5 : 0) + Math.cos(a) * d, y: (near ? this.y * .5 : 0) + Math.sin(a) * d * .7, z: 760, s: near ? 1.0 + this.r() * 2.1 : 1.5 + this.r() * this.r() * 15, near, hit: false }); j.visible = true; j.scale.setScalar(j.userData.s); } this.spawn = lerp(.42, .10, q); }
    for (const j of this.junk) if (j.visible) { const u = j.userData; u.z -= speed * dt; if (u.z < -40) { j.visible = false; continue; } j.position.copy(R).multiplyScalar(u.x).addScaledVector(Up, u.y).addScaledVector(F, u.z); j.rotateOnAxis(u.ax, u.w * dt); if (!u.hit && Math.abs(u.z) < 5 + u.s + speed * dt && Math.hypot(u.x - this.x, (u.y - this.y) * 1.4) < u.s * .8 + 1.7) { u.hit = true; this.shake = 1.5; this.dmg += .08; this.audio.hit(.9); this.input.rumble(1, .6, 250); this.sparks.burst(this.ship.obj.position, F.clone().multiplyScalar(-speed * .5), 80, 60); } }
  }
  prePass(r) {
    const e = this.e, w = Math.max(4, Math.round(e.w * this.scale)), h = Math.max(4, Math.round(e.h * this.scale)); if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    const m = this.mode === 'throat' ? this.throat : this.hole, u = m.uniforms, M = this.cam.matrixWorld.elements, ty = Math.tan(this.cam.fov * Math.PI / 360); u.uR.value.set(M[0], M[1], M[2]); u.uU.value.set(M[4], M[5], M[6]); u.uF.value.set(-M[8], -M[9], -M[10]); u.uTan.value.set(ty * this.cam.aspect, ty); e.pass(m, this.rt);
  }
  render() { this.e.render(this.scene, this.cam, r => this.prePass(r)); }
}
