// INFALL. Produced by Jack Orville Rose Jr.
// Weather streaks, engine trails, sparks, smoke and explosions.
import * as THREE from 'three';
import { TAU, V3, rng, clamp } from './util.js';
import { U, GLOW_BLEND } from './engine.js';
import { NOISE, FOG_V } from './glsl.js';

const QUAD = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
const quadGeo = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(QUAD, 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

export class Weather {
  constructor(c, dens) {
    const n = Math.round(c.n * dens), g = quadGeo(), r = rng(4), a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = r();
    g.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.u = { ...U, uBox: { value: c.type === 'rain' ? 90 : 130 }, uVel: { value: V3() }, uWind: { value: V3(c.wind?.[0] ?? 0, (c.wind?.[1] ?? 0) + (c.fall ?? 0), c.wind?.[2] ?? 0) }, uC: { value: new THREE.Color(...c.col) }, uS: { value: c.size }, uA: { value: c.a }, uShut: { value: c.type === 'rain' ? .032 : .013 }, uK: { value: c.type === 'ember' ? 1 : 0 }, uOff: { value: V3() } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: `attribute vec4 a;varying vec2 q;varying float vA;varying float vR;uniform float uBox,uS,uShut,uTime,uK;uniform vec3 uVel,uWind,uOff;
      void main(){vec3 b=a.xyz*uBox+uOff*(.6+.8*a.w);b+=uK*vec3(sin(uTime*1.7+a.w*40.),cos(uTime*1.3+a.x*30.),sin(uTime*1.1+a.y*50.))*2.;vec3 p=mod(b-cameraPosition,uBox)-uBox*.5+cameraPosition;
        vec3 rv=(uWind*(.6+.8*a.w)-uVel)*uShut;vec4 c=viewMatrix*vec4(p,1.),e=viewMatrix*vec4(p-rv,1.);if(c.z>-.6||e.z>-.6){gl_Position=vec4(0,0,-9,1);return;}
        vec2 s0=c.xy/-c.z,s1=e.xy/-e.z;vec2 ax=s1-s0;float l=length(ax);ax=l>1e-5?ax/l:vec2(0,1);float sz=uS*(.5+a.w);float w=max(sz,-c.z*.0009);vec4 o=mix(c,e,position.y*.5+.5);o.xy+=vec2(-ax.y,ax.x)*position.x*w+ax*position.y*w;
        q=position.xy;vR=a.w;float d=-c.z;vA=smoothstep(uBox*.5,uBox*.28,d)*smoothstep(1.,5.,d)*(sz/w)*clamp(.05/(l+.02)*2.2+.16,0.,1.);gl_Position=projectionMatrix*o;}`,
      fragmentShader: `varying vec2 q;varying float vA,vR;uniform vec3 uC;uniform float uA,uTime,uK;void main(){float k=exp(-q.x*q.x*3.5)*smoothstep(1.,.3,abs(q.y));float f=mix(1.,(.4+1.6*pow(.5+.5*sin(uTime*(5.+9.*vR)+vR*90.),2.))*2.6,uK);gl_FragColor=vec4(uC*k*vA*uA*f,1.);}`, ...GLOW_BLEND }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 8;
  }
  update(dt, vel) { this.u.uVel.value.copy(vel); this.u.uOff.value.addScaledVector(this.u.uWind.value, dt); }
}

export class Trails { // two glowing ribbons per ship, drawn in one call
  constructor(max, len = 20) {
    this.max = max; this.len = len; const n = max * 2, v = n * len * 2, g = this.g = new THREE.BufferGeometry();
    this.pos = new Float32Array(v * 3); this.dir = new Float32Array(v * 3); this.dat = new Float32Array(v * 3); this.col = new Float32Array(v * 3); const idx = [];
    for (let r = 0; r < n; r++) for (let i = 0; i < len; i++) { const o = (r * len + i) * 2; this.dat.set([-1, i / (len - 1), 0, 1, i / (len - 1), 0], o * 3); if (i < len - 1) idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    for (const [k, a, s] of [['position', this.pos, 3], ['aD', this.dir, 3], ['aS', this.dat, 3], ['aC', this.col, 3]]) { const b = new THREE.BufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); } g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U }, vertexShader: `attribute vec3 aD,aS,aC;varying vec2 q;varying vec3 vC;varying float vF,vN;${FOG_V}void main(){vec3 v=position-cameraPosition;float l=length(v);vec3 s=normalize(cross(aD+vec3(1e-5),v));float w=max((.13+.22*aS.y),l*.0011);gl_Position=projectionMatrix*viewMatrix*vec4(position+s*aS.x*w,1.);q=aS.xy;vC=aC*aS.z;vF=1.-fogAmt(v/l,l,cameraPosition.y);vN=smoothstep(4.,16.,l);}`,
      fragmentShader: `varying vec2 q;varying vec3 vC;varying float vF,vN;void main(){float k=exp(-q.x*q.x*4.5)*pow(clamp(1.-q.y,0.,1.),1.8);gl_FragColor=vec4(vC*k*1.7*vF*vN,1.);}`, ...GLOW_BLEND, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.t = 0;
  }
  // heads: [{a:Vector3,b:Vector3,color,power}]
  update(heads, dt) {
    this.t += dt; const step = this.t > 1 / 70; if (step) this.t = 0; const { pos, dir, dat, col, len } = this;
    for (let s = 0; s < this.max; s++) { const h = heads[s];
      for (let k = 0; k < 2; k++) { const r = (s * 2 + k) * len * 2; if (!h) { for (let i = 0; i < len * 2; i++) dat[(r + i) * 3 + 2] = 0; continue; }
        const p = k ? h.b : h.a; if (h.reset) for (let i = 0; i < len * 2; i++) { pos[(r + i) * 3] = p.x; pos[(r + i) * 3 + 1] = p.y; pos[(r + i) * 3 + 2] = p.z; dat[(r + i) * 3 + 2] = 0; }
        if (step) { pos.copyWithin((r + 2) * 3, r * 3, (r + len * 2 - 2) * 3); col.copyWithin((r + 2) * 3, r * 3, (r + len * 2 - 2) * 3); for (let i = len - 1; i > 0; i--) { const z = dat[(r + i * 2 - 2) * 3 + 2]; dat[(r + i * 2) * 3 + 2] = z; dat[(r + i * 2 + 1) * 3 + 2] = z; } }
        for (let e = 0; e < 2; e++) { const o = (r + e) * 3; pos[o] = p.x; pos[o + 1] = p.y; pos[o + 2] = p.z; col[o] = h.color.r; col[o + 1] = h.color.g; col[o + 2] = h.color.b; dat[o + 2] = h.power; }
        for (let i = 0; i < len; i++) { const a = r + Math.max(0, i - 1) * 2, b = r + Math.min(len - 1, i + 1) * 2; for (let e = 0; e < 2; e++) for (let c = 0; c < 3; c++) dir[(r + i * 2 + e) * 3 + c] = pos[a * 3 + c] - pos[b * 3 + c]; } }
      if (h) h.reset = false; }
    for (const k of ['position', 'aD', 'aS', 'aC']) this.g.attributes[k].needsUpdate = true;
  }
}

export class Sparks { // hot metal streaks and soft smoke
  constructor(n = 700) {
    this.n = n; this.i = 0; const g = quadGeo(); this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.d = new Float32Array(n * 4); // life, max, size, kind
    this.c = new Float32Array(n * 3); for (const [k, a, s] of [['iP', this.p, 3], ['iV', this.v, 3], ['iD', this.d, 4], ['iC', this.c, 3]]) { const b = new THREE.InstancedBufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); } g.instanceCount = n; this.g = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U }, vertexShader: `attribute vec3 iP,iV,iC;attribute vec4 iD;varying vec2 q;varying vec3 vC;varying float vK,vL;void main(){float l=iD.x/iD.y;if(iD.x<=0.){gl_Position=vec4(0,0,-9,1);return;}vK=iD.w;vL=l;q=position.xy;vC=iC;vec4 c=viewMatrix*vec4(iP,1.);
      if(iD.w>.5){float s=iD.z*(1.+3.*(1.-l));c.xy+=position.xy*s;gl_Position=projectionMatrix*c;return;}vec4 e=viewMatrix*vec4(iP-iV*.022,1.);vec2 ax=normalize(e.xy-c.xy+vec2(1e-5));float w=max(iD.z,-c.z*.0009);vec4 o=mix(c,e,position.y*.5+.5);o.xy+=vec2(-ax.y,ax.x)*position.x*w;gl_Position=projectionMatrix*o;}`,
      fragmentShader: `varying vec2 q;varying vec3 vC;varying float vK,vL;${NOISE}void main(){if(vK>.5){float r=length(q);float n=fbm(vec3(q*2.2,vL*2.+vK*7.),4);float k=smoothstep(1.,.1,r+.5*(n-.5))*vL*vL;gl_FragColor=vec4(vC*k*(.3+n),1.);}else{float k=exp(-q.x*q.x*3.)*smoothstep(1.,.2,abs(q.y));gl_FragColor=vec4(mix(vec3(1.,.22,.04),vC,vL)*k*vL*9.,1.);}}`, ...GLOW_BLEND }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 9;
  }
  add(p, v, life, size, kind, r, g, b) { const i = this.i = (this.i + 1) % this.n; this.p.set([p.x, p.y, p.z], i * 3); this.v.set([v.x, v.y, v.z], i * 3); this.d.set([life, life, size, kind], i * 4); this.c.set([r, g, b], i * 3); }
  burst(p, base, n, spread, up) { const v = V3(); for (let i = 0; i < n; i++) { v.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(spread).add(base); if (up) v.addScaledVector(up, Math.random() * spread * .5); this.add(p, v, .18 + Math.random() * .55, .022 + Math.random() * .03, 0, 1, .82, .5); } }
  boom(p, base) { const v = V3(); this.burst(p, base, 130, 95); for (let i = 0; i < 26; i++) { v.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(34).addScaledVector(base, .8); this.add(p, v, .5 + Math.random() * .8, 1.6 + Math.random() * 2.4, 1 + Math.random(), 5 + Math.random() * 6, 1.6 + Math.random() * 1.4, .35); } }
  update(dt, g) { const { p, v, d } = this, k = Math.exp(-1.6 * dt); for (let i = 0; i < this.n; i++) { const o = i * 4; if (d[o] <= 0) continue; d[o] -= dt; const j = i * 3; v[j] = v[j] * k + g.x * dt; v[j + 1] = v[j + 1] * k + g.y * dt; v[j + 2] = v[j + 2] * k + g.z * dt; p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt; }
    for (const a of ['iP', 'iV', 'iD', 'iC']) this.g.attributes[a].needsUpdate = true; }
}
