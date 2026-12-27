// INFALL. Produced by Jack Orville Rose Jr.
// Everything beside the road: rock, ice, wreckage, a rain-soaked city, support pylons, gates and tunnels.
import * as THREE from 'three';
import { TAU, V3, clamp, lerp, rng, smooth, mergeGeos, Noise } from './util.js';
import { U, patch, GLOW_BLEND } from './engine.js';
import { HALF_W, TAG, Track } from './track.js';
import { NOISE, FOG, FOG_V } from './glsl.js';

// ---- rock shapes ----
function hash3(x, y, z, s) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vn3(x, y, z, s) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = t => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z), h = (a, b, c) => hash3(X + a, Y + b, Z + c, s);
  return lerp(lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v), lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v), w);
}
export const fb3 = (x, y, z, s, o) => { let a = 0.5, r = 0; for (let i = 0; i < o; i++) { r += a * vn3(x, y, z, s + i); x = x * 2.03 + 5.1; y = y * 2.03 + 1.7; z = z * 2.03 + 9.2; a *= 0.5; } return r; };
export function indexSphere(d) { // icosphere with shared vertices
  const g = new THREE.IcosahedronGeometry(1, d), p = g.attributes.position, m = new Map(), pos = [], idx = [];
  for (let i = 0; i < p.count; i++) { const k = p.getX(i).toFixed(4) + ',' + p.getY(i).toFixed(4) + ',' + p.getZ(i).toFixed(4); let q = m.get(k); if (q == null) { q = pos.length / 3; m.set(k, q); pos.push(p.getX(i), p.getY(i), p.getZ(i)); } idx.push(q); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(idx); return o;
}
export function rockGeo(seed, detail, kind = 'boulder') {
  const g = indexSphere(detail), p = g.attributes.position, v = V3(), r = rng(seed * 77 + 1), cuts = [];
  const nc = kind === 'asteroid' ? 5 : 11; for (let i = 0; i < nc; i++) { const n = V3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize(); cuts.push([n, 0.52 + r() * 0.3]); }
  const pits = []; if (kind === 'asteroid') for (let i = 0; i < 14; i++) pits.push([V3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize(), 0.12 + r() * r() * 0.42]);
  const st = kind === 'asteroid' ? [1, 0.62 + r() * 0.3, 0.7 + r() * 0.3] : [1, 0.6 + r() * 0.5, 0.8 + r() * 0.3];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const n = v.clone(); let R = 0.72 + 0.62 * fb3(v.x * 1.4 + seed, v.y * 1.4, v.z * 1.4, seed, 5);
    v.multiplyScalar(R); for (const [c, d] of cuts) { const e = v.dot(c) - d; if (e > 0) v.addScaledVector(c, -e * 0.88); }
    for (const [c, a] of pits) { const d = Math.acos(clamp(n.dot(c), -1, 1)) / a; if (d < 1.35) v.addScaledVector(n, (d < 1 ? -0.34 * (1 - d * d) : 0) * a + 0.05 * a * Math.exp(-Math.pow((d - 1.05) * 6, 2))); }
    v.addScaledVector(n, (fb3(n.x * 6 + 3, n.y * 6, n.z * 6, seed + 9, 4) - 0.5) * 0.13);
    p.setXYZ(i, v.x * st[0], v.y * st[1], v.z * st[2]);
  }
  g.computeVertexNormals(); return g;
}
function crystalGeo(seed) {
  const r = rng(seed * 31 + 5), parts = [];
  for (let i = 0; i < 5; i++) { const h = (i ? 0.35 + r() * 0.6 : 1.25), w = 0.13 + r() * 0.13, g = new THREE.CylinderGeometry(w * 0.72, w, h, 6, 1).toNonIndexed(), tip = new THREE.ConeGeometry(w * 0.72, w * (1 + r()), 6, 1).toNonIndexed(); tip.translate(0, h / 2 + w * 0.5 * (1.5), 0); const m = mergeGeos([g, tip]); m.translate(0, h / 2, 0); m.rotateY(r() * 6); m.rotateZ((i ? 0.25 + r() * 0.5 : 0.08)); m.rotateY(i / 5 * TAU + r()); m.translate((r() - .5) * .3, -0.12, (r() - .5) * .3); parts.push(m); }
  const g = mergeGeos(parts); g.computeVertexNormals(); return g;
}

// ---- materials ----
const INST_VS = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;varying vec3 vWn;varying float vId;')
  .replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
  mat4 wm=modelMatrix*instanceMatrix;vId=fract(dot(instanceMatrix[3].xyz,vec3(.0131,.0277,.0193)));
  #else
  mat4 wm=modelMatrix;vId=.5;
  #endif
  vWp=(wm*vec4(position,1.)).xyz;mat3 w3=mat3(wm);vec3 sc2=vec3(dot(w3[0],w3[0]),dot(w3[1],w3[1]),dot(w3[2],w3[2]));vWn=normalize(w3*(normal/sc2));`); };
const TRI = `vec4 triP(sampler2D t,vec3 p,vec3 w,out vec3 dn){vec4 X=texture2D(t,p.zy),Y=texture2D(t,p.xz),Z=texture2D(t,p.xy);dn=(vec3(0.,X.y,X.x)*2.-vec3(0.,1.,1.))*w.x+(vec3(Y.x,0.,Y.y)*2.-vec3(1.,0.,1.))*w.y+(vec3(Z.x,Z.y,0.)*2.-vec3(1.,1.,0.))*w.z;return X*w.x+Y*w.y+Z*w.z;}`;
export function rockMat(tex, o) {
  const C = a => ({ value: new THREE.Color(...a) });
  return patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: !!o.flat }), sh => {
    INST_VS(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;varying vec3 vWn;varying float vId;uniform sampler2D tRock;uniform vec3 rA,rB,rT,rS,uSunDir;uniform vec4 rP;${TRI}${NOISE}float rR;vec3 rN;float rO;`)
      .replace('#include <map_fragment>', `vec3 Ng=normalize(vWn);${o.flat ? 'Ng=normalize(cross(dFdx(vWp),dFdy(vWp)));' : ''}vec3 w=pow(abs(Ng),vec3(5.));w/=w.x+w.y+w.z;vec3 d1,d2;vec4 a=triP(tRock,vWp/rP.x+vId*3.,w,d1),b=triP(tRock,vWp/(rP.x*.21)+vId*7.,w,d2);
        float nf=smoothstep(rP.x*22.,rP.x*2.,length(vWp-cameraPosition));float s=a.w*(.55+.9*mix(.5,b.w,nf));vec3 c=mix(rA,rB,smoothstep(.2,.95,s*.8+vId*.35))*(.5+.9*s);
        float top=rP.y*smoothstep(.45,.8,Ng.y+(a.w-.5)*.5);c=mix(c,rT*(.8+.3*s),top);rN=normalize(Ng+d1*rP.w+d2*rP.w*.6*nf);rR=mix(rP.z+(a.z-.8)*.6,.6,top);rO=.5+.6*a.w;diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(rR,.05,1.);').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(rN,0.)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=rS*(.35+.65*pow(clamp(1.-abs(dot(rN,normalize(cameraPosition-vWp))),0.,1.),2.))*(.4+.6*s);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=clamp(rO*(.62+.38*Ng.y),.2,1.);reflectedLight.indirectSpecular*=clamp(rO,0.,1.);');
  }, { uniforms: { tRock: { value: tex.rock }, rA: C(o.a), rB: C(o.b), rT: C(o.top ?? [1, 1, 1]), rS: C(o.sss ?? [0, 0, 0]), rP: { value: new THREE.Vector4(o.scale ?? 14, o.dust ?? 0, o.rough ?? 0.88, o.bump ?? 0.9) } } });
}
export function metalMat(tex, o = {}) {
  return patch(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: o.metal ?? 0.7, roughness: 0.5, side: o.side ?? THREE.FrontSide }), sh => {
    INST_VS(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;varying vec3 vWn;varying float vId;uniform sampler2D tMetal;uniform vec3 mA,mB;uniform float mS,uTime;uniform vec3 uAccent,uAccent2;${TRI}${NOISE}float rR;vec3 rN;float rO;`)
      .replace('#include <map_fragment>', `vec3 Ng=normalize(vWn)*(gl_FrontFacing?1.:-1.);vec3 w=pow(abs(Ng),vec3(6.));w/=w.x+w.y+w.z;vec3 d1,d2;vec4 a=triP(tMetal,vWp/mS,w,d1),b=triP(tMetal,vWp/(mS*.23)+.3,w,d2);
        float rust=smoothstep(.48,.68,fbm(vWp*.09,5));vec3 c=mix(mA,mB,a.w)*a.w;c=mix(c,vec3(.13,.065,.035)*(.5+a.w),rust*.6);rN=normalize(Ng+d1*.6+d2*.25);rR=a.z+.12+.3*rust;rO=a.w;diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(rR,.05,1.);').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(rN,0.)).xyz);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=rO;');
  }, { uniforms: { tMetal: { value: tex.metal }, mA: { value: new THREE.Color(...(o.a ?? [.16, .165, .175])) }, mB: { value: new THREE.Color(...(o.b ?? [.34, .345, .355])) }, mS: { value: o.scale ?? 9 } } });
}
const FADE = `float fogT(){vec3 d=vWp-cameraPosition;float l=length(d);return 1.-fogAmt(d/l,l,cameraPosition.y);}`;
export function lampMat(which = 'uAccent', gain = 9) {
  return new THREE.ShaderMaterial({ uniforms: { ...U }, vertexShader: `varying vec3 vWp;void main(){
      #ifdef USE_INSTANCING
      mat4 m=modelMatrix*instanceMatrix;
      #else
      mat4 m=modelMatrix;
      #endif
      vWp=(m*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWp,1.);}`, fragmentShader: `varying vec3 vWp;uniform vec3 ${which};${FOG}${FADE}void main(){vec3 d=vWp-cameraPosition;float l=length(d);d/=l;gl_FragColor=vec4(mix(${which}*${gain.toFixed(1)}+.05,fogCol(d),fogAmt(d,l,cameraPosition.y)),1.);}` });
}

// Break big instance sets into tiles so off-screen ones are skipped.
export function scatter(geo, mat, mats4, o = {}) {
  const grp = new THREE.Group(), T = o.tile ?? 900, m = new Map(), p = V3();
  for (const M of mats4) { p.setFromMatrixPosition(M); const k = Math.floor(p.x / T) + ',' + Math.floor(p.z / T); (m.get(k) ?? m.set(k, []).get(k)).push(M); }
  for (const list of m.values()) { const x = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((M, i) => x.setMatrixAt(i, M)); x.castShadow = !!o.cast; x.receiveShadow = !!o.recv; x.computeBoundingSphere(); grp.add(x); }
  return grp;
}
export const M4 = (p, q, s) => new THREE.Matrix4().compose(p, q, typeof s === 'number' ? V3(s, s, s) : s);
export const rq = r => new THREE.Quaternion(r() - .5, r() - .5, r() - .5, r() - .5).normalize();
export const basis = f => new THREE.Matrix4().makeBasis(f.r.clone().negate(), f.u, f.t).setPosition(f.p);

// ---- track furniture shared by every stage ----
export function archGeo(w, h, thick, deep, seg = 26) { // rounded gate in the plane across the road
  const pos = [], idx = [], pts = []; for (let i = 0; i <= seg; i++) { const a = Math.PI * i / seg, c = Math.cos(a), s = Math.max(0, Math.sin(a)), e = 2 / 3.4; pts.push([Math.sign(c) * Math.pow(Math.abs(c), e) * w, -3 + Math.pow(s, e) * (h + 3)]); }
  for (let i = 0; i <= seg; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(seg, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * -1, ny = (b[0] - a[0]) / l * -1, [x, y] = pts[i], f = 1 + 0.35 * Math.abs(Math.cos(i / seg * Math.PI));
    for (const [o, z] of [[0, -deep], [thick * f, -deep * .72], [thick * f, deep * .72], [0, deep]]) pos.push(x + nx * o, y + ny * o, z); }
  for (let i = 0; i < seg; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k, b = i * 4 + (k + 1) % 4; idx.push(a, b, a + 4, b, b + 4, a + 4); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g = g.toNonIndexed(); g.computeVertexNormals(); return g;
}
const stripArch = (w, h, z, wd) => { const g = archGeo(w, h, 0.10, wd); g.translate(0, 0, z); return g; };

function sign(lines, col) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 160; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 1024, 160); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '700 104px "Saira Condensed","Arial Narrow",sans-serif'; x.fillText(lines, 512, 86, 980); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

export function furnish(track, tex, stage, q) {
  const g = new THREE.Group(), f = Track.frame(), metal = metalMat(tex, { side: THREE.DoubleSide }), lampA = lampMat('uAccent', 8), lampB = lampMat('uAccent2', 7);
  const ok = s => !(track.tagAt(s) & (TAG.TUNNEL | TAG.GAP)), arches = [], ribs = [], posts = [];
  const straightUp = s => { track.at(s, f); return f.u.y > 0.35; };
  for (let s = 260; s < track.length - 200; s += 430) if (ok(s) && ok(s + 20) && !(track.tagAt(s) & TAG.LOOP)) { track.at(s, f); arches.push(basis(f)); }
  for (const [a, b] of track.runs(TAG.LOOP)) for (let s = a + 60; s < b; s += 95) { track.at(s, f); arches.push(basis(f)); }
  for (let s = 0; s < track.length; s += 26) if (!(track.tagAt(s) & TAG.GAP)) { track.at(s, f); ribs.push(basis(f)); }
  for (let s = 13; s < track.length; s += 52) if (ok(s)) { track.at(s, f); posts.push(basis(f)); }
  const W = HALF_W, sides = fn => [fn(1), fn(-1)];
  if (arches.length) { g.add(scatter(archGeo(W + 4.6, 13.5, 1.5, 1.7), metal, arches, { cast: true, recv: true })); g.add(scatter(mergeGeos([stripArch(W + 4.55, 13.45, -.9, .13), stripArch(W + 4.55, 13.45, .9, .13)]), lampA, arches)); }
  const bx = (x, y, z, w, h, d, rz = 0) => { const b = new THREE.BoxGeometry(w, h, d); b.rotateZ(rz); b.translate(x, y, z); return b; };
  g.add(scatter(mergeGeos([...sides(s => bx(s * (W + 3.05), .1, 0, .5, 1.9, 1.5)), ...sides(s => bx(s * 11.5, -3.0, 0, 14, .7, 1.1, s * .12)), bx(0, -4.1, 0, 5.2, .9, 1.5)]), metal, ribs, { cast: q.level > 1 }));
  g.add(scatter(mergeGeos(sides(s => mergeGeos([bx(s * (W + 2.5), 3.3, 0, .20, 4.6, .34, s * .10), bx(s * (W + 1.5), 5.75, 0, 2.2, .16, .28, s * -.22)]))), metal, posts, { cast: q.level > 1 }));
  g.add(scatter(mergeGeos(sides(s => bx(s * (W + 1.0), 5.72, 0, 1.3, .07, .16, s * -.22))), lampA, posts));

  // Start gantry
  track.at(0, f); const st = new THREE.Group(); st.applyMatrix4(basis(f));
  const gm = mergeGeos([...sides(s => bx(s * (W + 5.4), 8, 0, 2.4, 24, 3.6, s * .05)), bx(0, 19.2, 0, 46, 3.4, 3.0), bx(0, 21.6, 0, 40, .5, 4.2), ...sides(s => bx(s * 12, 16.9, -.6, 5.5, 1.4, .8))]);
  const gt = new THREE.Mesh(gm, metal); gt.castShadow = true; st.add(gt);
  const tx = sign('INFALL     ' + stage.name.toUpperCase());
  const sm = new THREE.ShaderMaterial({ uniforms: { ...U, t: { value: tx } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 vUv;uniform sampler2D t;uniform vec3 uAccent;uniform float uTime;void main(){float k=texture2D(t,vUv).r;vec2 c=abs(fract(vUv*vec2(360.,56.))-.5);float w=fwidth(vUv.x*360.);float px=mix(smoothstep(.5,.3,max(c.x,c.y)),.6,smoothstep(.25,.8,w));gl_FragColor=vec4((mix(uAccent,vec3(1.),.35)*k*5.5+uAccent*.05)*px,1.);}` });
  const sp = new THREE.Mesh(new THREE.PlaneGeometry(30, 3.0 * 30 / 30), sm); sp.position.set(0, 19.2, -1.56); sp.rotation.y = Math.PI; st.add(sp);
  const lampsM = [0, 1, 2].map(() => new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(.05, .01, .01) } }, vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;void main(){gl_FragColor=vec4(c,1.);}' }));
  lampsM.forEach((m, i) => { for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.CircleGeometry(.52, 24), m); l.position.set(s * 12 + (i - 1) * 1.6 * -1, 16.9, -1.02); l.rotation.y = Math.PI; st.add(l); } });
  g.add(st); g.userData.lamps = lampsM; g.userData.tx = tx;

  // Tunnels: a ribbed shell with light bars
  for (const [a, b] of track.runs(TAG.TUNNEL)) {
    const i0 = Math.ceil(a / track.ds) + 1, i1 = Math.floor(b / track.ds) - 1, prof = []; for (let i = 0; i <= 14; i++) { const t = Math.PI * i / 14, e = 2 / 3; prof.push([-Math.cos(t) === 0 ? 0 : Math.sign(Math.cos(t)) * Math.pow(Math.abs(Math.cos(t)), e) * (W + 3.6), .8 + Math.pow(Math.max(0, Math.sin(t)), e) * 11.5]); }
    const CH = 60; for (let i = i0; i < i1; i += CH) { const m = new THREE.Mesh(track.sweep(prof, i, Math.min(i1, i + CH), 2, 1 / 9), tunnelMat(tex, a, b)); m.castShadow = true; g.add(m); }
    const rr = []; for (let s = a; s <= b; s += 15) { track.at(s, f); rr.push(basis(f)); }
    g.add(scatter(archGeo(W + 3.7, 12.0, .9, .55), metal, rr)); g.add(scatter(stripArch(W + 3.62, 11.9, .62, .09), lampA, rr.filter((_, i) => i % 2 === 0)));
    const lip = [a - 1, b + 1].map(s => { track.at(s, f); return basis(f); }); g.add(scatter(archGeo(W + 3.4, 11.8, 7, 3.2), metal, lip, { cast: true })); g.add(scatter(stripArch(W + 3.3, 11.7, 3.3, .22), lampB, lip)); g.add(scatter(stripArch(W + 3.3, 11.7, -3.3, .22), lampB, lip));
  }
  return g;
}
function tunnelMat(tex, a, b) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, tM: { value: tex.metal }, ab: { value: new THREE.Vector2(a, b) } }, vertexShader: `attribute vec2 aTr;attribute vec3 aTan;varying vec2 vS,vTr;varying vec3 vWp,vN,vT;void main(){vS=uv;vTr=aTr;vWp=position;vN=normal;vT=aTan;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vS,vTr;varying vec3 vWp,vN,vT;uniform sampler2D tM;uniform vec3 uAccent,uAccent2;uniform vec2 ab;uniform float uTime;uniform vec4 uGlowP[6];uniform vec3 uGlowC[6];${NOISE}${FOG}
    void main(){float s=vS.y*9.;vec4 m=texture2D(tM,vS);vec4 m2=texture2D(tM,vS*4.1);vec3 N=normalize(vN);if(dot(N,cameraPosition-vWp)<0.)N=-N;vec3 T=normalize(vT),R=cross(T,N);vec3 n=normalize(N+(R*(m.x*2.-1.)+T*(m.y*2.-1.))*.7+(R*(m2.x*2.-1.)+T*(m2.y*2.-1.))*.25);
      vec3 V=normalize(cameraPosition-vWp);vec3 alb=vec3(.16,.165,.175)*m.w*(.6+.6*m2.w);vec3 c=alb*.10;
      for(int k=-1;k<=1;k++){float z=(floor(s/30.)+.5+float(k))*30.-s;vec3 L=normalize(T*z+N*5.);float d2=(z*z+36.);vec3 H=normalize(L+V);c+=(uAccent*.6+.4)*(alb*max(dot(n,L),0.)+pow(max(dot(n,H),0.),40.)*.35*(1.-m.z))*34./d2;}
      float side=smoothstep(3.4,3.3,abs(vTr.y-3.9)*4.)*step(vTr.y,8.);c+=(uAccent*.7+.3)*side*step(.25,fract(s/15.))*step(fract(s/15.),.8)*2.6*step(15.,abs(vTr.x));
      float roof=smoothstep(.55,.45,abs(abs(vTr.x)-5.))*step(8.,vTr.y);c+=(uAccent*.5+.6)*roof*step(.12,fract(s/7.5))*5.;
      for(int i=0;i<6;i++){vec3 d=vWp-uGlowP[i].xyz;c+=uGlowC[i]*uGlowP[i].w*alb*5./(8.+dot(d,d));}
      float o=min(s-ab.x,ab.y-s);c+=alb*fogCol(N)*exp(-max(o,0.)*.05)*.9;
      vec3 d=vWp-cameraPosition;float l=length(d);d/=l;gl_FragColor=vec4(mix(c,fogCol(d),fogAmt(d,l,cameraPosition.y)),1.);}` });
}

// Pylons from the road down to the ground
export function pylons(track, tex, ground, every = 120, minH = 12) {
  const g = new THREE.Group(), f = Track.frame(), legs = [], caps = [], df = track.distField();
  for (let s = 60; s < track.length; s += every) {
    if (track.tagAt(s) & (TAG.GAP | TAG.LOOP)) continue; track.at(s, f); if (f.u.y < 0.55) continue;
    const top = f.p.clone().addScaledVector(f.u, -3.6), y = ground(top.x, top.z), h = top.y - y; if (h < minH || h > 620) continue;
    // skip where another part of the road passes underneath
    let hit = false; for (let k = 0; k < track.n; k += 6) { const dx = track.P[k * 3] - top.x, dz = track.P[k * 3 + 2] - top.z; if (dx * dx + dz * dz < 900 && track.P[k * 3 + 1] < top.y - 14) { hit = true; break; } } if (hit) continue;
    const q = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), Math.atan2(f.t.x, f.t.z)); legs.push(M4(V3(top.x, y - 6 + (h + 6) / 2, top.z), q, V3(1, h + 6, 1))); caps.push(M4(top, q, 1));
  }
  const b = new THREE.CylinderGeometry(1.9, 3.1, 1, 10, 1), b2 = new THREE.BoxGeometry(1.4, 1, 6.4), leg = mergeGeos([b, b2]);
  const cap = new THREE.CylinderGeometry(9, 1.9, 7, 4, 1); cap.rotateY(Math.PI / 4); cap.scale(1.15, 1, .5); cap.translate(0, -2.6, 0);
  const m = metalMat(tex, { a: [.15, .15, .155], b: [.30, .30, .305], metal: .35, scale: 12 }); if (legs.length) { g.add(scatter(leg, m, legs, { cast: true, recv: true })); g.add(scatter(cap, m, caps, { cast: true })); }
  return g;
}

// ---- stage scenery ----
export function scenery(stage, track, terrain, tex, q) {
  const g = new THREE.Group(), r = rng(stage.track.seed * 101), df = track.distField(), k = stage.props, dens = q.level > 1 ? 1 : q.level > 0 ? 0.65 : 0.35, bx0 = track.min.x - 850, bz0 = track.min.z - 850, bw = track.max.x - track.min.x + 1700, bd = track.max.z - track.min.z + 1700;
  const spots = (n, a, b, fn) => { const o = []; let t = 0; while (o.length < n && t++ < n * 40) { const x = bx0 + r() * bw, z = bz0 + r() * bd, d = df(x, z); if (d < a || d > b) continue; const e = fn(x, z, d); if (e) o.push(e); } return o; };
  const variants = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
  const split = (list, geos, mat, o) => geos.forEach((ge, i) => { const L = list.filter((_, j) => j % geos.length === i); if (L.length) g.add(scatter(ge, mat, L, o)); });
  const D = q.level > 0 ? 1 : 0;

  if (stage.build) return g; // the free universes bring their own scenery
  if (terrain) g.add(pylons(track, tex, (x, z) => terrain.height(x, z)));
  if (k === 'desert' || k === 'volcano' || k === 'ice') {
    const pal = { desert: { a: [.24, .080, .035], b: [.52, .23, .11], top: [.55, .31, .17], dust: .7, scale: 15 }, volcano: { a: [.018, .016, .016], b: [.080, .066, .060], scale: 13 }, ice: { a: [.05, .06, .08], b: [.20, .24, .30], top: [.84, .88, .94], dust: 1, scale: 14 } }[k];
    const mat = rockMat(tex, pal), put = (s0, s1, sink) => (x, z, d) => { const s = s0 * Math.pow(s1 / s0, r() * r()), y = terrain.height(x, z); if (d < 26 + s * 1.3) return null; return M4(V3(x, y - s * sink, z), rq(r), V3(s, s * (.7 + r() * .6), s)); };
    split(spots(900 * dens, 30, 260, put(1.2, 13, .25)), variants(4, i => rockGeo(i + 3, 2 + D)), mat, { cast: true, recv: true });
    split(spots(260 * dens, 60, 600, put(12, 46, .32)), variants(3, i => rockGeo(i + 13, 3 + D)), mat, { cast: true, recv: true });
    if (k === 'desert') { // stone spires and natural pillars
      const sp = variants(3, i => { const ge = rockGeo(i + 31, 3 + D), p = ge.attributes.position; for (let j = 0; j < p.count; j++) { const y = p.getY(j), t = (y + 1) / 2, w = .62 - .30 * t + .10 * Math.sin(y * 9 + i) + .22 * smooth(.72, .92, t); p.setXYZ(j, p.getX(j) * w, y * 2.6 + 2.2, p.getZ(j) * w); } ge.computeVertexNormals(); return ge; });
      split(spots(120 * dens, 55, 420, (x, z, d) => { const s = 9 + r() * r() * 26; if (d < 34 + s * .8 || terrain.slope(x, z) > .7) return null; return M4(V3(x, terrain.height(x, z) - s * .3, z), new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), r() * TAU), V3(s, s * (.8 + r() * .5), s)); }), sp, mat, { cast: true, recv: true });
    }
    if (k === 'ice') {
      const im = rockMat(tex, { a: [.10, .26, .38], b: [.42, .66, .80], top: [.86, .90, .95], dust: .35, scale: 9, rough: .24, bump: .35, sss: [.010, .050, .075] });
      split(spots(420 * dens, 30, 340, (x, z, d) => { const s = 5 + r() * r() * 34; if (d < 28 + s * .7) return null; const qn = new THREE.Quaternion().setFromAxisAngle(V3(r() - .5, 0, r() - .5).normalize(), r() * .35); return M4(V3(x, terrain.height(x, z) - s * .1, z), qn.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), r() * TAU)), s); }), variants(4, i => crystalGeo(i + 1)), im, { cast: true, recv: true });
    }
  }
  if (k === 'ring' || k === 'rim') {
    const mat = rockMat(tex, k === 'ring' ? { a: [.12, .11, .10], b: [.42, .40, .37], scale: 22, bump: 1.1 } : { a: [.030, .026, .024], b: [.13, .11, .10], scale: 22, bump: 1.1 });
    const near = spots(1500 * dens, 34, 330, (x, z, d) => { const s = 1.2 * Math.pow(18, r() * r()), y = lerp(track.min.y, track.max.y, r()) + (r() - .5) * 130; if (d < 34 + s * 1.5) return null; return M4(V3(x, y, z), rq(r), s); });
    const mid = spots(420 * dens, 110, 820, (x, z, d) => { const s = 16 * Math.pow(9, r() * r()), y = track.center.y + (r() - .5) * 620; if (d < 60 + s * 1.5) return null; return M4(V3(x, y, z), rq(r), s); });
    split(near, variants(4, i => rockGeo(i + 41, 2 + D, 'asteroid')), mat, { cast: true, recv: true });
    split(mid, variants(4, i => rockGeo(i + 51, 4 + D, 'asteroid')), mat, { cast: true, recv: true });
    // distant belt
    const far = []; for (let i = 0; i < 2600 * dens; i++) { const a = r() * TAU, d = 2600 + r() * 9000, s = 14 + r() * r() * 170; far.push(M4(V3(track.center.x + Math.cos(a) * d, -240 + (r() - .5) * (260 + d * .05), track.center.z + Math.sin(a) * d), rq(r), s)); }
    split(far, variants(3, i => rockGeo(i + 61, 2, 'asteroid')), mat, { tile: 5000 });
    // wrecks: broken habitat wheels, spars and containers
    const wm = metalMat(tex, { scale: 26, side: THREE.DoubleSide, a: [.17, .165, .16], b: [.40, .39, .37] }), wh = variants(3, i => { const parts = [], n = 5 + i; for (let j = 0; j < n; j++) { const t = new THREE.TorusGeometry(100, 9 - i, 10, 18, TAU / n * (.55 + r() * .4)); t.rotateZ(TAU * j / n); if (r() > .25) parts.push(t); const sp = new THREE.CylinderGeometry(2.2, 2.2, 96, 8); sp.translate(0, 48, 0); sp.rotateZ(TAU * j / n); if (r() > .35) parts.push(sp); } const h = new THREE.CylinderGeometry(15, 15, 46, 20); h.rotateX(Math.PI / 2); parts.push(h); return mergeGeos(parts); });
    split(spots(k === 'ring' ? 16 : 11, 210, 820, (x, z, d) => { const s = .5 + r() * 1.7; if (d < 60 + 112 * s) return null; return M4(V3(x, track.center.y + (r() - .5) * 420, z), rq(r), s); }), wh, wm, { cast: true, recv: true });
    const boxes = mergeGeos([new THREE.BoxGeometry(6, 6, 22), new THREE.BoxGeometry(6.5, 6.5, 1).translate(0, 0, 9), new THREE.BoxGeometry(6.5, 6.5, 1).translate(0, 0, -9)]);
    g.add(scatter(boxes, wm, spots(240 * dens, 36, 420, (x, z, d) => M4(V3(x, lerp(track.min.y, track.max.y, r()) + (r() - .5) * 160, z), rq(r), .5 + r() * 1.3)).filter(Boolean), { cast: true, recv: true }));
  }
  if (k === 'city') g.add(city(track, tex, r, df, spots, dens, q));
  return g;
}

function city(track, tex, r, df, spots, dens, q) {
  const g = new THREE.Group(), bm = buildingMat(tex), GY = -140;
  const unit = [];
  { const b = (w, h, d, x, y, z) => { const e = new THREE.BoxGeometry(w, h, d); e.translate(x, y + h / 2, z); return e; };
    unit.push(mergeGeos([b(1, 1, 1, 0, 0, 0), b(.5, .04, .5, 0, 1, 0), b(.05, .12, .05, .1, 1, .1)]));
    unit.push(mergeGeos([b(1, .62, 1, 0, 0, 0), b(.78, .24, .78, 0, .62, 0), b(.5, .14, .5, 0, .86, 0), b(.04, .16, .04, 0, 1, 0)]));
    unit.push(mergeGeos([b(1, .9, .42, 0, 0, .29), b(1, 1, .42, 0, 0, -.29), b(.5, .8, .2, 0, 0, 0), b(.3, .05, .2, .2, 1, -.29)]));
    unit.push(mergeGeos([b(.8, 1, .8, 0, 0, 0), b(1, .97, .22, 0, 0, 0), b(.22, .97, 1, 0, 0, 0), b(.4, .03, .4, 0, 1, 0)]));
    const c = new THREE.CylinderGeometry(.5, .5, 1, 28).translate(0, .5, 0); unit.push(mergeGeos([c, new THREE.CylinderGeometry(.3, .42, .06, 28).translate(0, 1.03, 0), b(.03, .14, .03, 0, 1.05, 0)])); }
  const lists = unit.map(() => []), used = [], put = (x, z, w, d2, h, v) => lists[v].push(M4(V3(x, GY, z), new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), (r() < .85 ? Math.round(r() * 4) * Math.PI / 2 : r() * TAU)), V3(w, h, d2)));
  const x0 = track.min.x - 1500, z0 = track.min.z - 1500, x1 = track.max.x + 1500, z1 = track.max.z + 1500, cell = q.level > 0 ? 84 : 112;
  for (let x = x0; x < x1; x += cell) for (let z = z0; z < z1; z += cell) {
    const px = x + (r() - .5) * 26, pz = z + (r() - .5) * 26, d = df(px, pz), w = 34 + r() * 34, w2 = 34 + r() * 34, need = 27 + Math.max(w, w2) * .72; if (d < need || r() < .07) continue;
    const tall = Math.pow(r(), 2.2), core = Math.exp(-Math.hypot(px, pz) / 2600); let h = 150 + 250 * r() + 560 * tall * (.4 + core); if (d < 120) h = Math.max(h, 300 + r() * 260); put(px, pz, w, w2, h, (r() * 5) | 0);
  }
  for (let i = 0; i < 700 * dens; i++) { const a = r() * TAU, d = 2900 + r() * 6500, w = 60 + r() * 150; put(track.center.x + Math.cos(a) * d, track.center.z + Math.sin(a) * d, w, w * (.6 + r() * .7), 260 + r() * 500 + 900 * Math.pow(r(), 4), (r() * 5) | 0); }
  unit.forEach((u, i) => g.add(scatter(u, bm, lists[i], { tile: 1100 })));
  // roof beacons, holographic banners, sky lanes of traffic
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { ...U }, vertexShader: 'varying vec3 vWp;void main(){vWp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWp,1.);}', fragmentShader: `varying vec3 vWp;uniform float uTime;${NOISE}${FOG}
    void main(){vec2 p=vWp.xz/84.;vec2 f=abs(fract(p)-.5),i=floor(p);float road=smoothstep(.40,.47,max(f.x,f.y));float n=fbm(vec3(p*3.,1.),5);vec3 c=vec3(1.,.55,.22)*road*(.5+n)*1.6+vec3(.3,.5,.9)*pow(n,6.)*14.*(1.-road);
    float q=f.x>f.y?p.y:p.x;c+=vec3(1.,.9,.75)*road*pow(max(vn(vec3(q*46.+uTime*3.*(f.x>f.y?1.:-1.),i*7.)),0.),14.)*26.;vec3 d=vWp-cameraPosition;float l=length(d);d/=l;gl_FragColor=vec4(mix(c,fogCol(d)*1.1,fogAmt(d,l,cameraPosition.y)),1.);}` }));
  ground.position.y = GY; ground.frustumCulled = false; g.add(ground);
  g.add(pylons(track, tex, () => GY, 150));
  g.add(traffic(track, r, df, 2600 * dens)); g.add(banners(track, r, df));
  return g;
}
export function buildingMat(tex) {
  return patch(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.4, roughness: 0.4 }), sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp,vWn,vLp,vLn;varying float vId;varying float vH;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      mat4 wm=modelMatrix*instanceMatrix;vec3 sc=vec3(length(wm[0].xyz),length(wm[1].xyz),length(wm[2].xyz));vId=fract(dot(wm[3].xyz,vec3(.0131,.0277,.0193)));vLp=position*sc;vLn=normal;vH=sc.y;vWp=(wm*vec4(position,1.)).xyz;vWn=normalize(mat3(wm)*(normal/(sc*sc)));
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp,vWn,vLp,vLn;varying float vId;varying float vH;uniform float uTime;uniform sampler2D tMetal;uniform vec3 uAccent,uAccent2;${NOISE}vec3 bE=vec3(0);float bR;`)
      .replace('#include <map_fragment>', `
        vec3 n=abs(vLn);vec2 u=n.x>.6?vLp.zy:vLp.xy;if(n.x<=.6&&n.z<=.6&&n.y<.5)u=vec2(atan(vLp.z,vLp.x)*22.,vLp.y);float roof=step(.5,n.y);
        float st=floor(vId*4.);vec2 cs=st<1.?vec2(2.1,3.7):st<2.?vec2(6.5,3.7):st<3.?vec2(3.2,7.4):vec2(1.5,3.7);
        vec2 c=u/cs,i=floor(c),f=fract(c);vec2 aa=fwidth(c)+1e-4;float far=smoothstep(.35,1.1,max(aa.x,aa.y));
        vec2 e=smoothstep(vec2(.5),vec2(.5)-aa*1.2,abs(f-.5)+vec2(.10,.16));float win=mix(e.x*e.y,.55,far);
        float fl=h21(vec2(i.y,vId*91.)),h=h21(i+vId*57.);float occ=.16+.26*h11(vId*13.7);
        float zone=smoothstep(.45,.62,vn(vec3(floor(i/vec2(5.,7.)),vId*40.)));float lit=max(step(1.-occ*(.35+1.1*zone),h),step(.94,fl)*.85);lit=mix(lit,occ*(.4+zone),far);
        float k=h21(i*1.7+vId*11.);vec3 warm=mix(vec3(1.,.62,.30),vec3(.80,.90,1.),smoothstep(.45,.75,k));warm=mix(warm,mix(uAccent,uAccent2,step(.5,k)),step(.965,k)*(1.-far));
        float inn=.55+.45*vn(vec3(c*vec2(7.,5.),vId*9.));
        bE=warm*lit*win*inn*(.55+1.6*k*k)*1.5*(1.-roof);
        float pod=smoothstep(60.,0.,vLp.y);bE+=mix(uAccent2,vec3(1.,.6,.3),vId)*pod*.12*(1.-roof);
        // vertical light blades and crown bands on some towers
        float bl=step(.62,h11(vId*31.))*smoothstep(.5,.3,abs(fract(u.x/17.)-.5)*17.)*(1.-roof);bE+=mix(uAccent,uAccent2,step(.5,h11(vId*77.)))*bl*2.6*step(.25*vH,vLp.y);
        float cr=step(.55,h11(vId*19.))*smoothstep(1.4,1.,abs(vLp.y-vH*.965));bE+=mix(vec3(1.),uAccent2,h11(vId*5.))*cr*3.2*(1.-roof);
        float bea=step(1.02*vH,vLp.y)*step(.0,sin(uTime*2.+vId*40.));bE+=vec3(1.,.06,.03)*bea*9.;
        vec4 m=texture2D(tMetal,u/21.);vec3 wall=mix(vec3(.05,.052,.058),vec3(.12,.115,.11),vId)*m.w;diffuseColor.rgb=mix(wall,vec3(.018,.022,.028),win*(1.-roof));bR=mix(.55,.09,win*(1.-roof)*(1.-far*.5));`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=bR;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=bE;');
  }, { uniforms: { tMetal: { value: tex.metal } } });
}
function traffic(track, r, df, n) { // streams of lights threading the towers
  n = Math.round(n);
  const lanes = []; for (let i = 0; i < 34; i++) { const h = 40 + r() * 460, a = Math.round(r() * 4) * Math.PI / 2, o = (r() - .5) * 5200; lanes.push([a, o, h, r() < .5 ? 1 : -1]); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new Float32Array(n * 4), B = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const L = lanes[(r() * lanes.length) | 0]; A.set([L[0], L[1] + (r() - .5) * 9, L[2] + (r() - .5) * 7, r() * 9000], i * 4); B.set([L[3], r()], i * 2); }
  g.setAttribute('a', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('b', new THREE.InstancedBufferAttribute(B, 2)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ uniforms: { ...U, uC: { value: new THREE.Vector2(track.center.x, track.center.z) } }, vertexShader: `attribute vec4 a;attribute vec2 b;varying vec2 q;varying vec3 vC;varying float vF;uniform vec2 uC;uniform float uTime;${FOG_V}void main(){float s=mod(a.w+uTime*52.*b.x,9000.)-4500.;vec3 d=vec3(cos(a.x),0.,sin(a.x)),n=vec3(-d.z,0.,d.x);vec3 p=d*s+n*a.y+vec3(uC.x,a.z,uC.y);
    vec4 c=viewMatrix*vec4(p,1.),e=viewMatrix*vec4(p+d*b.x*7.,1.);vec2 ax=normalize(e.xy-c.xy+vec2(1e-4,0.));float w=max(.55,-c.z*.0011);vec4 o=mix(c,e,position.y*.5+.5);o.xy+=vec2(-ax.y,ax.x)*position.x*w+ax*position.y*w;q=position.xy;
    float tow=step(0.,dot(d*b.x,cameraPosition-p));vC=mix(vec3(1.,.10,.05),vec3(1.,.93,.80),tow)*(1.+b.y);vec3 v=p-cameraPosition;float l=length(v);vF=1.-fogAmt(v/l,l,cameraPosition.y);gl_Position=projectionMatrix*o;}`,
    fragmentShader: `varying vec2 q;varying vec3 vC;varying float vF;void main(){float k=exp(-q.x*q.x*4.)*smoothstep(1.,.5,abs(q.y));gl_FragColor=vec4(vC*k*3.2*vF,1.);}`, ...GLOW_BLEND });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o;
}
function banners(track, r, df) {
  const g = new THREE.Group(), words = ['HOLD YOUR LINE', 'LAST TWO FALL', 'NORTH SPIRE', 'NIGHT MARKET', 'ORBIT TEA', 'SLEEP IS CHEAP', 'WINDOWS CLEANED'], f = Track.frame();
  for (let i = 0; i < 16; i++) { const s = track.length * (i + .5) / 16; track.at(s, f); const sd = i & 1 ? 1 : -1, p = f.p.clone().addScaledVector(f.r, sd * (52 + r() * 20)); if (df(p.x, p.z) < 44) continue;
    const c = document.createElement('canvas'); c.width = 128; c.height = 1024; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 128, 1024); x.fillStyle = '#fff'; x.translate(64, 512); x.rotate(Math.PI / 2); x.font = '700 96px "Saira Condensed","Arial Narrow",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(words[i % words.length], 0, 4, 980);
    const m = new THREE.ShaderMaterial({ uniforms: { ...U, t: { value: new THREE.CanvasTexture(c) }, k: { value: i % 3 } }, vertexShader: 'varying vec2 vUv;varying vec3 vWp;void main(){vUv=uv;vWp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWp,1.);}', fragmentShader: `varying vec2 vUv;varying vec3 vWp;uniform sampler2D t;uniform vec3 uAccent,uAccent2;uniform float uTime,k;${NOISE}${FOG}${FADE}void main(){float a=texture2D(t,vUv).r;vec2 e=abs(vUv-.5);float b=step(.47,max(e.x,e.y*1.0))*.8;float sc=.75+.25*sin(vUv.y*900.);float fl=.9+.1*sin(uTime*31.+k*9.);vec3 c=k<.5?uAccent:k<1.5?uAccent2:vec3(1.,.85,.6);gl_FragColor=vec4(c*((a*2.6+b)*sc+.10)*fl*fogT(),1.);}`, ...GLOW_BLEND, side: THREE.DoubleSide });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(11, 88), m); o.position.copy(p).add(V3(0, 26, 0)); o.lookAt(f.p.clone().addScaledVector(f.t, -190).add(V3(0, 26, 0))); g.add(o); }
  return g;
}
