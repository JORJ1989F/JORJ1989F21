// INFALL. Produced by Jack Orville Rose Jr.
// Tools for building things too big to take in: limbs, bones, chains, armour, planets, eyes,
// with moving parts, birds and lit windows for scale, and thuds you feel before you see why.
import * as THREE from 'three';
import { TAU, V3, clamp, lerp, sat, smooth, rng, mergeGeos, Noise } from '../util.js';
import { U, patch, GLOW_BLEND } from '../engine.js';
import { NOISE, FOG, FOG_V } from '../glsl.js';
import { Track, TAG } from '../track.js';
import { fb3, indexSphere, rockGeo, rockMat, scatter, pylons, buildingMat, basis } from '../props.js';

export { V3, clamp, lerp, sat, smooth, TAU, THREE };
const N = new Noise(77);

// ---- shapes ----
export function put(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) { if (s !== 1) Array.isArray(s) ? g.scale(...s) : g.scale(s, s, s); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; }
export const box = (w, h, d, ...p) => put(new THREE.BoxGeometry(w, h, d), ...p);
export const cyl = (r1, r0, h, seg = 28, ...p) => put(new THREE.CylinderGeometry(r1, r0, h, seg), ...p);
export const tor = (R, r, arc = TAU, seg = 64, ...p) => put(new THREE.TorusGeometry(R, r, 16, seg, arc), ...p);
export const lathe = (pts, seg = 48, ...p) => put(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q[0], q[1])), seg), ...p);
export const merge = mergeGeos;
export function blob(rx, ry, rz, det = 4, amp = .12, seed = 1, f = 1.5) {
  const g = indexSphere(det), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + amp * 2 * (fb3(x * f + 9 + seed, y * f + 9, z * f + 9, seed, 5) - .48); p.setXYZ(i, x * k * rx, y * k * ry, z * k * rz); } g.computeVertexNormals(); return g;
}
// A tube through points with its own thickness at each: fingers, ropes, bones, tentacles, blades.
export function limb(pts, rad, o = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => (p.isVector3 ? p : V3(...p))), false, 'centripetal'), n = o.n ?? pts.length * 7, seg = o.seg ?? 20, pos = [], idx = [], t = V3(), u = V3(), s = V3(), last = V3();
  const R = f => { const x = f * (rad.length - 1), i = Math.min(rad.length - 2, x | 0), k = x - i; return lerp(rad[i], rad[i + 1], k * k * (3 - 2 * k)); };
  for (let i = 0; i <= n; i++) {
    const f = i / n, p = c.getPoint(f); c.getTangent(f, t); if (!i) { u.set(0, 1, 0); if (Math.abs(t.y) > .9) u.set(1, 0, 0); } u.addScaledVector(t, -u.dot(t)).normalize(); s.crossVectors(t, u); const r = R(f);
    for (let k = 0; k < seg; k++) { const a = k / seg * TAU, q = r * (1 + (o.amp ?? 0) * N.fbm(Math.cos(a) * 1.4 + f * (o.fr ?? 6), Math.sin(a) * 1.4 + (o.seed ?? 0), 4) * 1.6 + (o.ring ? o.ring * Math.cos(f * n * (o.rf ?? .9)) : 0)), y = Math.sin(a) * q * (o.flat ?? 1), x = Math.cos(a) * q; pos.push(p.x + s.x * x + u.x * y, p.y + s.y * x + u.y * y, p.z + s.z * x + u.z * y); }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < seg; k++) { const a = i * seg + k, b = i * seg + (k + 1) % seg; idx.push(a, a + seg, b, b, a + seg, b + seg); }
  for (const [i, f] of [[0, 0], [n, 1]]) { const p = c.getPoint(f), m = pos.length / 3; pos.push(p.x, p.y, p.z); for (let k = 0; k < seg; k++) { const a = i * seg + k, b = i * seg + (k + 1) % seg; f ? idx.push(a, m, b) : idx.push(a, b, m); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // face outward whichever way the path ran
  const nn = g.attributes.normal, P = g.attributes.position, m = Math.floor(n / 2) * seg, q = c.getPoint(Math.floor(n / 2) / n); if ((P.getX(m) - q.x) * nn.getX(m) + (P.getY(m) - q.y) * nn.getY(m) + (P.getZ(m) - q.z) * nn.getZ(m) < 0) { const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const a = I[i]; I[i] = I[i + 1]; I[i + 1] = a; } g.computeVertexNormals(); }
  return g;
}
export const cone = (r, h, bend = 0, o = {}) => limb([[0, 0, 0], [bend * .25, h * .4, 0], [bend * .65, h * .75, 0], [bend, h, 0]], [r, r * .8, r * .42, r * .03], { n: 18, ...o });
// One chain link in the XY plane, long side along Y
export function link(L, W, r) {
  const P = []; for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, c = Math.cos(a), s = Math.sin(a); P.push(V3(c * W, s * W + Math.sign(s) * (L - W) * Math.min(1, Math.abs(s) * 6), 0)); }
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, true), 96, r, 16, true); return g;
}
export function slab(shape, depth, bevel = 0) { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 28 }); g.translate(0, 0, -depth / 2); return g; }

// ---- surfaces ----
// Stone, hide, bone, iron, wood: textured in the object's own space so moving giants carry their skin with them.
let bigId = 0;
export function bigMat(tex, o) {
  const C = a => ({ value: new THREE.Color(...(a ?? [0, 0, 0])) }), metal = !!o.metal, key = 'big' + (metal ? 'M' : 'R') + (o.extra ? bigId++ : '') + (o.side ? 's' : '');
  const u = { bT: { value: tex[o.tex ?? (metal ? 'metal' : 'rock')] }, bA: C(o.a), bB: C(o.b), bC: C(o.top ?? o.b), bG: C(o.glow), bP: { value: new THREE.Vector4(o.scale ?? 70, o.dust ?? 0, o.rough ?? .85, o.bump ?? .9) }, bQ: { value: o.rust ?? 0 }, ...(o.u ?? {}) };
  const m = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: metal ? (o.shine ?? .7) : 0, roughness: .8, side: o.side ?? THREE.FrontSide }), sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vNo,vNw,vWp;varying float vId;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vO=position;vNo=normal;vId=.5;mat4 wm=modelMatrix;
      #ifdef USE_INSTANCING
      wm=modelMatrix*instanceMatrix;vO=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vId=fract(dot(instanceMatrix[3].xyz,vec3(.0131,.0277,.0193)));vO+=vId*900.;
      #endif
      vWp=(wm*vec4(position,1.)).xyz;vNw=normalize(mat3(wm)*normal);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO,vNo,vNw,vWp;varying float vId;uniform sampler2D bT;uniform vec3 bA,bB,bC,bG;uniform vec4 bP;uniform float bQ,uTime;${NOISE}
      vec4 tp(vec3 p,vec3 w,out vec3 d){vec4 X=texture2D(bT,p.zy),Y=texture2D(bT,p.xz),Z=texture2D(bT,p.xy);d=(vec3(0.,X.y,X.x)*2.-vec3(0.,1.,1.))*w.x+(vec3(Y.x,0.,Y.y)*2.-vec3(1.,0.,1.))*w.y+(vec3(Z.x,Z.y,0.)*2.-vec3(1.,1.,0.))*w.z;return X*w.x+Y*w.y+Z*w.z;}
      float bR,bO;vec3 bN,bE=vec3(0);${o.pars ?? ''}`)
      .replace('#include <map_fragment>', `vec3 On=normalize(vNo);vec3 Nw=normalize(vNw);if(!gl_FrontFacing){On=-On;Nw=-Nw;}vec3 w=pow(abs(On),vec3(5.));w/=w.x+w.y+w.z;vec3 d1,d2,d3;vec4 a=tp(vO/bP.x,w,d1),b=tp(vO/(bP.x*.17)+.3,w,d2),c0=tp(vO/(bP.x*5.3)+.6,w,d3);float dist=length(vWp-cameraPosition),nf=smoothstep(bP.x*16.,bP.x,dist);
        float s=(.35*a.w+.65*c0.w)*(.6+.8*mix(.5,b.w,nf));vec3 col=mix(bA,bB,smoothstep(.15,.95,s*.8+.35*(vn(vO/(bP.x*7.))-.2)))*(.5+.9*s);float ru=bQ*smoothstep(.42,.64,fbm(vO/(bP.x*2.2),5));col=mix(col,vec3(.17,.062,.028)*(.5+s),ru);
        float tpk=bP.y*smoothstep(.42,.80,Nw.y+(a.w-.5)*.55+(c0.w-.5)*.4);col=mix(col,bC*(.7+.5*a.w),tpk);bN=normalize(On+(d1*.6+d3*.7)*bP.w+d2*bP.w*.55*nf);bR=clamp(bP.z+(a.z-.7)*.5+ru*.3,.06,1.);bO=(.55+.55*c0.w)*(.62+.38*Nw.y);bE=bG;${o.extra ?? ''}diffuseColor.rgb=col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=bR;').replace('#include <normal_fragment_maps>', 'normal=normalize(mix(normal,normalize(normalMatrixB*bN),1.));'.replace('normalMatrixB', 'mat3(nmB)')).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=bE;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=clamp(bO,.12,1.);reflectedLight.indirectSpecular*=clamp(bO,.1,1.);')
      .replace('void main() {', 'varying vec3 vB0,vB1,vB2;\nvoid main() {\nmat3 nmB=mat3(vB0,vB1,vB2);');
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vB0,vB1,vB2;\nvoid main() {').replace('#include <fog_vertex>', `#include <fog_vertex>
      {mat3 q=mat3(modelViewMatrix);
      #ifdef USE_INSTANCING
      q=q*mat3(instanceMatrix);
      #endif
      vB0=normalize(q[0]);vB1=normalize(q[1]);vB2=normalize(q[2]);}`);
  }, { uniforms: u, key });
  m.userData.u = u; return m;
}
const FT = `float fogT(){vec3 d=vWp-cameraPosition;float l=length(d);return 1.-fogAmt(d/l,l,cameraPosition.y);}`;
const WVS = `varying vec3 vWp,vO,vN;varying vec2 vUv;void main(){vUv=uv;vO=position;mat4 m=modelMatrix;
#ifdef USE_INSTANCING
m=modelMatrix*instanceMatrix;
#endif
vN=normalize(mat3(m)*normal);vWp=(m*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWp,1.);}`;
// Free-form shader with fog. body sets vec3 c (and float a when additive).
export function fx(body, u = {}, o = {}) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, ...u }, vertexShader: o.vs ?? WVS, fragmentShader: `varying vec3 vWp,vO,vN;varying vec2 vUv;uniform float uTime;uniform vec3 uAccent,uAccent2;${NOISE}${FOG}${FT}${o.pars ?? ''}void main(){vec3 V=normalize(cameraPosition-vWp),n=normalize(vN);vec3 c=vec3(0);{${body}}${o.add ? 'gl_FragColor=vec4(c*fogT(),1.);' : '{vec3 fd=vWp-cameraPosition;float fl=length(fd);fd/=fl;gl_FragColor=vec4(mix(c,fogCol(fd),fogAmt(fd,fl,cameraPosition.y)),1.);}'}}`, side: o.side ?? THREE.FrontSide, ...(o.add ? GLOW_BLEND : {}) });
}
export const EYE = `// a living iris round +Z of a unit-direction q
vec3 iris(vec3 q,float pup,vec3 A,vec3 B,out float g){float r=acos(clamp(q.z,-1.,1.)),an=atan(q.y,q.x);float R=.62;vec3 w=vec3(.60,.56,.50)*(1.-.5*smoothstep(.6,1.5,r));float ve=ridged(vec3(q*5.),6);w=mix(w,vec3(.42,.045,.03),smoothstep(.62,.85,ve)*smoothstep(.6,1.3,r)*.8);
float f=fbm(vec3(cos(an)*9.,sin(an)*9.,r*3.),6)*.6+fbm(vec3(cos(an)*30.,sin(an)*30.,r*5.),4)*.5;vec3 i=mix(A,B,smoothstep(pup,R,r)+(f-.5)*.9)*(.35+1.5*f);i=mix(i,i*.12,smoothstep(R*.86,R,r));i*=smoothstep(pup,pup+.05,r);g=smoothstep(R+.01,R-.02,r);return mix(w,i,g);}`;

// ---- ground made to giant measure ----
export function floorMat(tex, kind, o = {}) {
  const F = {
    wood: `vec2 g=p/vec2(420.,3600.);float row=floor(g.x);g.y+=h11(row*3.7);vec2 f=fract(g),id=vec2(row,floor(g.y));float e=min(min(f.x,1.-f.x)*420.,min(f.y,1.-f.y)*3600.);float k=h21(id);vec3 q=vec3(p.x*.05+k*40.,p.y*.0022,k*9.);float gr=fbm(q,6),rg=fbm(vec3(p.x*.9,p.y*.02,k*7.),4);float kn=vn(vec3(p*vec2(.006,.0025),k*30.));gr=mix(gr,.5+.5*sin(kn*60.),smoothstep(.72,.86,kn)*.8);c=mix(A,B,gr*1.1+(k-.5)*.4)*(.6+.7*rg);float sm=smoothstep(3.,11.,e);c*=mix(.04,1.,sm);r=.30+.4*rg+(1.-sm)*.4;h=gr*2.+rg*1.2+sm*9.;`,
    marble: `vec2 g=p/520.;vec2 f=fract(g),id=floor(g);float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y))*520.;float k=h21(id);vec3 q=vec3(p*.004,k*20.);float w0=fbm(q,6);float v=1.-abs(fbm(q*1.6+w0*2.5,7)*2.-1.);v=pow(v,11.);float v2=pow(1.-abs(fbm(q*5.+w0*2.,5)*2.-1.),9.);c=mix(A,B,mod(id.x+id.y,2.))*(.75+.4*w0);c=mix(c,uV,clamp(v*.9+v2*.35,0.,1.));float sm=smoothstep(1.,5.,e);c*=mix(.2,1.,sm);r=.07+.22*w0+(1.-sm)*.4;h=sm*2.;`,
    plate: `vec2 g=p/260.;vec2 f=fract(g),id=floor(g);float k=h21(id);vec4 t=texture2D(tM,p/160.),t2=texture2D(tM,p/31.);float e=min(min(f.x,1.-f.x),min(f.y,1.-f.y))*260.;float sm=smoothstep(2.,6.,e);float ru=smoothstep(.45,.7,fbm(vec3(p*.006,3.),6));c=mix(A,B,t.w*.7+k*.3)*(.5+.6*t2.w);c=mix(c,vec3(.15,.06,.03),ru*.6);c*=mix(.12,1.,sm);r=.28+.3*t.z+ru*.3;h=sm*6.+t.w*3.;`,
    white: `float w0=fbm(vec3(p*.0011,1.),6);vec2 q=p+260.*vec2(fbm(vec3(p*.0016,4.),5),fbm(vec3(p*.0016,8.),5));float v=1.-abs(vn(vec3(q*.0017,2.))*2.-1.),v2=1.-abs(vn(vec3(q*.0062,5.))*2.-1.),v3=1.-abs(vn(vec3(q*.024,7.))*2.-1.);float V0=pow(v,26.),V1=pow(v2,22.)*.8,V2=pow(v3,16.)*.4;float ve=clamp(V0+V1+V2,0.,1.);c=mix(A,B,w0);c=mix(c,uV,ve);r=.14+.25*w0;h=V0*22.+V1*7.+w0*12.;em=uV*(V0*.22)*(.6+.6*sin(uTime*2.2-length(p)*.004));`,
    water: `vec2 q=p;float t=uTime;h=0.;float a=26.;vec2 s=vec2(1.,.3);for(int i=uZero;i<5;i++){float n=vn(vec3(q*.004*float(i+1)*1.7+s*t*.10*float(i+1),t*.12+float(i)*3.));h+=a*(1.-abs(n*2.-1.));a*=.46;s=vec2(-s.y,s.x)*1.1;q=q*mat2(.8,.6,-.6,.8);}float fo=smoothstep(33.,42.,h+6.*vn(vec3(p*.05,t*.4)));c=mix(A,B,smoothstep(12.,40.,h));vec2 sd=p-uShade.xy;float ca=cos(uShade.w),sa=sin(uShade.w);sd=vec2(ca*sd.x+sa*sd.y,-sa*sd.x+ca*sd.y);float sh=smoothstep(1.1,.7,length(sd/vec2(uShade.z,uShade.z*.24)));c*=1.-.9*sh;c=mix(c,vec3(.75,.8,.82),fo*.55*uV.x);r=.05+fo*.5;`,
    black: `float w0=fbm(vec3(p*.002,1.),5);c=A*(.6+w0);r=.05+.10*w0;h=w0*2.;`,
  }[kind];
  const C = a => ({ value: new THREE.Color(...(a ?? [0, 0, 0])) }), shade = { value: new THREE.Vector4(0, 0, 1, 0) };
  const m = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5, metalness: kind === 'plate' ? .6 : 0 }), sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp;uniform sampler2D tM;uniform vec3 A,B,uV;uniform vec4 uShade;uniform float uTime;${NOISE}float fR;vec3 fN,fE=vec3(0);void ground(vec2 p,out vec3 c,out float r,out float h,out vec3 em){em=vec3(0);h=0.;${F}}`)
      .replace('#include <map_fragment>', `vec3 c;float h;ground(vWp.xz,c,fR,h,fE);float dist=length(vWp-cameraPosition);vec3 dx=dFdx(vWp),dy=dFdy(vWp);float hx=dFdx(h),hy=dFdy(h);vec3 Nn=vec3(0,1,0);vec3 r1=cross(dy,Nn),r2=cross(Nn,dx);float dt=dot(dx,r1);vec3 gr=sign(dt)*(hx*r1+hy*r2);fN=normalize(abs(dt)*Nn-gr*smoothstep(${kind === 'water' ? '9000.,200.' : '2600.,150.'},dist)*${kind === 'water' ? '1.' : '.5'});fN=normalize(mix(Nn,fN,step(.05,fN.y)));${kind === 'water' ? 'fR=mix(fR,.22,smoothstep(300.,6000.,dist));' : ''}diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(fR,.04,1.);').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(fN,0.)).xyz);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=fE;');
  }, { uniforms: { tM: { value: tex.metal }, A: C(o.a), B: C(o.b), uV: C(o.v), uShade: shade } });
  m.userData.shade = shade; return m;
}

// ---- the kit handed to each area ----
export class Kit {
  constructor(world, tex) {
    const T = this.T = world.track, s = this.stage = world.stage; Object.assign(this, { world, tex, q: world.q, terrain: world.terrain, g: new THREE.Group(), r: rng(s.track.seed * 131 + 7), anims: [], t: 0, mats: {}, hi: world.q.level > 1 ? 1 : 0, dens: [.45, .7, 1, 1][world.q.level] });
    let a = 1e9, b = 0, yl = 1e9, yh = -1e9; for (let i = 0; i < T.n; i += 4) { const d = Math.hypot(T.P[i * 3], T.P[i * 3 + 2]); a = Math.min(a, d); b = Math.max(b, d); yl = Math.min(yl, T.P[i * 3 + 1]); yh = Math.max(yh, T.P[i * 3 + 1]); } this.inner = a; this.outer = b; this.low = yl; this.high = yh; this.f = Track.frame(); this.df = T.distField();
    if (s.floor) { const m = floorMat(tex, s.floor.kind, s.floor); this.floor = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000, 60, 60).rotateX(-Math.PI / 2), m); this.floor.position.y = s.floor.y; this.floor.receiveShadow = true; this.g.add(this.floor); this.shade = m.userData.shade.value; if (s.floor.legs !== false) this.g.add(pylons(T, tex, () => s.floor.y - (s.floor.deep ?? 0), 150)); }
    if (this.terrain && s.legs !== false) this.g.add(pylons(T, tex, (x, z) => this.terrain.height(x, z), 130));
    if (s.rocks) this.rocks(s.rocks);
  }
  gy(x, z) { return this.terrain ? this.terrain.height(x, z) : this.stage.floor ? this.stage.floor.y : -400; }
  mat(o) { const k = JSON.stringify(o); return (this.mats[k] ??= bigMat(this.tex, o)); }
  lamp(col, gain = 6) { const k = 'l' + col + gain; return (this.mats[k] ??= fx(`c=vec3(${col.map(x => x.toFixed(3)).join()})*${gain.toFixed(2)};`)); }
  // add(geometry or list, material, x, y, z, ry) returns the mesh
  add(geo, m, x = 0, y = 0, z = 0, ry = 0, to = this.g) { const o = new THREE.Mesh(Array.isArray(geo) ? mergeGeos(geo) : geo, m.isMaterial ? m : this.mat(m)); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = !!o.material.isMeshStandardMaterial; to.add(o); return o; }
  group(x = 0, y = 0, z = 0, ry = 0, to = this.g) { const o = new THREE.Group(); o.position.set(x, y, z); o.rotation.y = ry; to.add(o); return o; }
  // many copies: list of [x,y,z,ry,scale or [sx,sy,sz],rx,rz]
  many(geo, m, list, o = {}) { const M = list.map(p => new THREE.Matrix4().compose(V3(p[0], p[1], p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(p[5] ?? 0, p[3] ?? 0, p[6] ?? 0, 'YXZ')), Array.isArray(p[4]) ? V3(...p[4]) : V3(1, 1, 1).multiplyScalar(p[4] ?? 1))); if (!M.length) return; const s = scatter(Array.isArray(geo) ? mergeGeos(geo) : geo, m.isMaterial ? m : this.mat(m), M, { tile: 1600, cast: o.cast ?? true, recv: true }); this.g.add(s); return s; }
  // a stretch of ordinary road near fraction f of the lap
  s(f, m = 160) { const T = this.T, L = T.length; for (let k = 0; k < 60; k++) { const s = (f * L + (k & 1 ? -1 : 1) * k * 35 + L * 2) % L; let ok = true; for (let d = -m; d <= m; d += 20) { if (T.tagAt(s + d)) { ok = false; break; } T.at(s + d, this.f); if (this.f.u.y < .75) { ok = false; break; } } if (ok) return s; } return f * L; }
  at(s, x = 0, h = 0) { const f = this.T.at(s, this.f); return f.p.clone().addScaledVector(f.r, x).add(V3(0, h, 0)); }
  // stands across the road: local +Z is ahead, +Y is up, the road is at the origin
  gate(s, geo, m) { const f = this.T.at(s, this.f), o = new THREE.Mesh(Array.isArray(geo) ? mergeGeos(geo) : geo, m.isMaterial ? m : this.mat(m)), z = V3(f.t.x, 0, f.t.z).normalize(); o.applyMatrix4(new THREE.Matrix4().makeBasis(V3(0, 1, 0).cross(z), V3(0, 1, 0), z).setPosition(f.p)); o.castShadow = o.receiveShadow = !!o.material.isMeshStandardMaterial; this.g.add(o); return o; }
  // a point beside the road, on the side away from the middle (d > 0) or toward it (d < 0). Returns {x,z,y,a} with a facing the road
  out(s, d) { const f = this.T.at(s, this.f), p = f.p, sg = p.x * f.r.x + p.z * f.r.z > 0 ? 1 : -1, x = p.x + f.r.x * sg * d, z = p.z + f.r.z * sg * d; return { x, z, y: this.gy(x, z), a: Math.atan2(p.x - x, p.z - z), road: p.y }; }
  clear(x, z) { return this.df(x, z); }
  // random places d0..d1 metres from the road
  spots(n, d0, d1, fn) { const T = this.T, o = [], X = T.min.x - d1, Z = T.min.z - d1, W = T.max.x - T.min.x + 2 * d1, D = T.max.z - T.min.z + 2 * d1; let t = 0; n = Math.round(n * this.dens); while (o.length < n && t++ < n * 30) { const x = X + this.r() * W, z = Z + this.r() * D, d = this.df(x, z); if (d < d0 || d > d1) continue; const e = fn(x, z, d, this.gy(x, z)); if (e) o.push(e); } return o; }
  rocks(o) { const m = rockMat(this.tex, o), r = this.r; for (let v = 0; v < 3; v++) { const ge = rockGeo(v + 3 + this.stage.track.seed, 2 + this.hi, o.kind); this.many(ge, m, this.spots((o.n ?? 500) / 3, 30, o.reach ?? 420, (x, z, d, y) => { const s = (o.s0 ?? 1.2) * Math.pow((o.s1 ?? 26) / (o.s0 ?? 1.2), r() * r()); return d < 28 + s * 1.5 ? null : [x, o.float ? lerp(this.low - 90, this.high + 160, r()) : y - s * .25, z, r() * TAU, [s, s * (.6 + r() * .6), s], r() * .6, r() * .6]; })); } }
  anim(f) { this.anims.push(f); }
  // tiny lights, for windows and lanterns, never thinner than a pixel. pts: Vector3 or [x,y,z]
  dots(pts, col = [1, .7, .35], size = 1.6, gain = 5, to = this.g) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const A = new Float32Array(pts.length * 3); pts.forEach((p, i) => A.set(p.isVector3 ? [p.x, p.y, p.z] : p, i * 3)); g.setAttribute('a', new THREE.InstancedBufferAttribute(A, 3)); g.instanceCount = pts.length;
    const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, C: { value: new THREE.Color(...col).multiplyScalar(gain) }, S: { value: size } }, vertexShader: `attribute vec3 a;varying vec2 q;varying float k;uniform float S,uTime;${FOG_V}void main(){vec3 p=(modelMatrix*vec4(a,1.)).xyz;vec4 c=viewMatrix*vec4(p,1.);float w=max(S,-c.z*.0013);c.xy+=position.xy*w;q=position.xy;vec3 v=p-cameraPosition;float l=length(v);k=(1.-fogAmt(v/l,l,cameraPosition.y))*clamp(S/w*1.6,.25,1.)*(.8+.2*sin(uTime*3.+a.x));gl_Position=projectionMatrix*c;}`, fragmentShader: 'varying vec2 q;varying float k;uniform vec3 C;void main(){float d=dot(q,q);gl_FragColor=vec4(C*k*exp(-d*3.5)*step(d,1.),1.);}', ...GLOW_BLEND })); o.frustumCulled = false; o.renderOrder = 5; to.add(o); return o;
  }
  // a slow wheel of birds. Nothing makes a thing look big like birds in front of it
  birds(x, y, z, R = 260, n = 90, col = [.02, .02, .025]) {
    n = Math.round(n * this.dens); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 1.3, -1, 0, -.5, 0, 0, -.6, 0, 0, 1.3, 0, 0, -.6, 1, 0, -.5], 3)); const A = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) A[i] = this.r(); g.setAttribute('a', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
    const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, C: { value: new THREE.Color(...col) }, O: { value: V3(x, y, z) }, R: { value: R } }, vertexShader: `attribute vec4 a;varying vec3 vWp;uniform float uTime,R;uniform vec3 O;void main(){float r=R*(.35+.75*a.x),w=(.10+.05*a.y)*220./r,h=a.z*6.283+uTime*w;vec3 p=O+vec3(cos(h)*r,(a.w-.5)*R*.7+sin(uTime*.3+a.x*30.)*12.,sin(h)*r);vec3 f=vec3(-sin(h),0.,cos(h)),s=vec3(cos(h),.25,sin(h));vec3 q=position*2.6;q.y+=abs(position.x)*sin(uTime*(7.+3.*a.y)+a.z*40.)*2.;vWp=p+s*q.x+f*q.z+vec3(0,q.y,0);gl_Position=projectionMatrix*viewMatrix*vec4(vWp,1.);}`, fragmentShader: `varying vec3 vWp;uniform vec3 C;${FOG}void main(){vec3 d=vWp-cameraPosition;float l=length(d);d/=l;gl_FragColor=vec4(mix(C,fogCol(d),fogAmt(d,l,cameraPosition.y)),1.);}` })); o.frustumCulled = false; this.g.add(o); return o;
  }
  // drifting points: spray, sparks, motes. o: {r,h,v:[x,y,z],n,size,col,gain,life}
  spray(p, o) {
    const n = Math.round((o.n ?? 400) * this.dens), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const A = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) A[i] = this.r(); g.setAttribute('a', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
    const u = { ...U, C: { value: new THREE.Color(...o.col).multiplyScalar(o.gain ?? 1) }, S: { value: o.size ?? 6 }, W: { value: V3(...(o.v ?? [0, 0, 0])) }, G: { value: o.g ?? 0 }, R: { value: V3(o.r ?? 50, o.h ?? 20, o.r2 ?? o.r ?? 50) }, Q: { value: V3(o.burst ?? 0, o.life ?? 4, 1) } }, m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: `attribute vec4 a;varying vec2 q;varying float k;uniform float S,uTime,G;uniform vec3 W,R,Q;${FOG_V}void main(){float t=fract(uTime/Q.y*(.7+.6*a.w)+a.x),T=t*Q.y;vec3 d=normalize(a.xyz-.5+1e-3);vec3 o=(a.yzx-.5)*2.*R+d*Q.x*T+W*T+vec3(0,G*T*T*.5,0);vec3 p=(modelMatrix*vec4(o,1.)).xyz;vec4 c=viewMatrix*vec4(p,1.);float w=max(S*(.4+a.w),-c.z*.0011);c.xy+=position.xy*w;q=position.xy;vec3 v=p-cameraPosition;float l=length(v);k=(1.-fogAmt(v/l,l,cameraPosition.y))*sin(t*3.1416)*Q.z*smoothstep(4.,40.,l);gl_Position=projectionMatrix*c;}`, fragmentShader: 'varying vec2 q;varying float k;uniform vec3 C;void main(){float d=dot(q,q);gl_FragColor=vec4(C*k*exp(-d*3.)*step(d,1.),1.);}', ...GLOW_BLEND })); m.position.copy(p); m.frustumCulled = false; m.renderOrder = 6; m.userData.power = u.Q.value; this.g.add(m); return m;
  }
  // a hit you feel: louder and harder the closer you are
  thud(k = 1, p) { const R = this.R, c = R?.me; if (!c) return; const d = p ? c.w.distanceTo(p) : 600, a = k * clamp(1.25 - d / 2600, .12, 1.1); if (R.live || R.over) R.shake = Math.max(R.shake, a * .55); const A = this.world.audio; A?.tone?.(62, 20, 1.5, .75 * a); A?.burst?.(420, 32, 1.1, .6 * a); }
  city(list, o = {}) { const m = this._bm ??= buildingMat(this.tex); const b = (w, h, x, z, y = 0) => box(w, h, w, x, y + h / 2, z); const G = [[b(1, 1, 0, 0), b(.5, .06, 0, 0, 1), b(.04, .2, .1, .1, 1)], [b(1, .62, 0, 0), b(.72, .28, 0, 0, .62), b(.4, .16, 0, 0, .9)], [b(.8, 1, 0, 0), box(1, .9, .25, 0, .45, 0), box(.25, .9, 1, 0, .45, 0)]]; const s = this.group(); G.forEach((g, i) => { const L = list.filter((_, j) => j % 3 === i).map(p => new THREE.Matrix4().compose(V3(p[0], p[1], p[2]), new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), p[5] ?? 0), V3(p[3], p[4], p[3]))); if (L.length) s.add(scatter(mergeGeos(g), m, L, { tile: 1600 })); }); return s; }
  finish() { this.look ??= null; }
  get last() { const R = this.R; return !!R?.live && R.laps < 50 && Math.floor(R.me.d / R.L) >= R.laps - 1; } // on the final lap
  get lap() { const R = this.R; return R ? sat(R.me.d / (R.L * Math.min(R.laps, 3))) : 0; } // whole race, 0 to 1
  tick(dt, R) { this.R = R; this.t += dt; for (const f of this.anims) f(this.t, dt, R); }
}

// ---- roads ----
// ring: a closed loop round an open middle. eight: crosses over itself.
export function ring(seed, o = {}) {
  const r = rng(seed * 977 + 13), R = o.R ?? 1500, l1 = o.lobes ?? 2 + ((r() * 3) | 0), a1 = o.amp ?? .13 + r() * .11, l2 = l1 + 2 + ((r() * 2) | 0), a2 = o.amp2 ?? .05 + r() * .05, p1 = r() * TAU, p2 = r() * TAU, sx = o.sx ?? .85 + r() * .35, n = 22, lo = o.lo ?? 60, hi = o.hi ?? 170, yl = 1 + ((r() * 2) | 0), yp = r() * TAU, pts = [];
  for (let i = 0; i < n; i++) { const a = (o.rev ? -1 : 1) * i / n * TAU, q = R * (1 + a1 * Math.sin(l1 * a + p1) + a2 * Math.sin(l2 * a + p2)); pts.push([Math.cos(a) * q * sx, Math.sin(a) * q / Math.sqrt(sx), lerp(lo, hi, .5 + .36 * Math.sin(yl * a + yp) + .14 * Math.sin(3 * a + yp * 2))]); }
  return { seed, rmin: o.rmin ?? 250, pts, specials: o.specials ?? stunts(r, o) };
}
export function eight(seed, o = {}) {
  const r = rng(seed * 977 + 13), R = o.R ?? 1750, n = 24, lo = o.lo ?? 60, hi = o.hi ?? 190, pts = [], w = o.w ?? .62, k = r() * .2; for (let i = 0; i < n; i++) { const a = (o.rev ? -1 : 1) * i / n * TAU; pts.push([Math.sin(a) * R * (1 + k * Math.cos(3 * a)), Math.sin(2 * a) * R * w, lerp(lo, hi, .5 + .5 * Math.cos(a))]); } return { seed, rmin: o.rmin ?? 250, pts, specials: o.specials ?? stunts(r, o) };
}
function stunts(r, o) { const S = []; if (o.loop !== 0) S.push({ type: 'loop', at: .2 + r() * .15, R: 85 + r() * 22 }); if (o.loop === 2) S.push({ type: 'loop', at: .72, R: 92, side: -1 }); S.push(r() < .5 ? { type: 'roll', at: .52 + r() * .08, len: 540 } : { type: 'gap', at: .55 + r() * .08, len: 190 }); if (o.tunnel) S.push({ type: 'tunnel', at: .85, len: o.tunnel === true ? 420 : o.tunnel }); return S; }

// ---- skies ----
export const SKY = {
  dawn: { stars: .1, zenith: [.10, .19, .36], horizon: [.88, .62, .44], ground: [.35, .28, .22], haze: 4.6, mie: 1.2, sun: [-.62, .24, -.75], sunCol: [2.7, 1.8, 1.1], clouds: .9, cover: .50, cloudCol: [1, .92, .86], cloudDark: [.20, .19, .24] },
  day: { stars: 0, zenith: [.07, .19, .46], horizon: [.62, .72, .82], ground: [.34, .34, .32], haze: 5, mie: .8, sun: [.55, .55, -.62], sunCol: [2.6, 2.45, 2.2], clouds: .9, cover: .50, cloudCol: [1, 1, 1], cloudDark: [.26, .29, .35] },
  gray: { stars: 0, zenith: [.16, .19, .23], horizon: [.50, .53, .56], ground: [.22, .22, .22], haze: 3, mie: .5, sun: [.4, .42, .7], sunCol: [1.3, 1.25, 1.2], sunSize: .0002, clouds: 1, cover: .66, cloudCol: [.75, .78, .82], cloudDark: [.11, .12, .14] },
  dusk: { stars: .5, zenith: [.030, .040, .10], horizon: [.72, .30, .16], ground: [.16, .09, .07], haze: 5, mie: 1.3, sun: [.74, .13, .60], sunCol: [2.6, 1.05, .48], clouds: .95, cover: .53, cloudCol: [1, .72, .6], cloudDark: [.07, .055, .085] },
  smoke: { stars: 0, zenith: [.045, .040, .042], horizon: [.44, .24, .13], ground: [.12, .08, .06], haze: 3.6, mie: 1.4, sun: [-.70, .17, .60], sunCol: [2.3, .95, .42], clouds: 1, cover: .62, cloudCol: [.8, .62, .52], cloudDark: [.040, .036, .038] },
  night: { stars: 1, nebula: .5, nebA: [.08, .13, .3], nebB: [.22, .1, .2], zenith: [.006, .010, .026], horizon: [.050, .060, .11], ground: [.02, .022, .035], haze: 5, mie: .5, sun: [.45, .5, .72], sunCol: [.34, .42, .60], sunSize: .012, clouds: .7, cover: .46, cloudCol: [.6, .7, 1], cloudDark: [.014, .016, .028] },
  space: { stars: 1.2, nebula: 1, nebA: [.09, .15, .32], nebB: [.36, .15, .10], sun: [-.55, .45, -.70], sunCol: [2.6, 2.45, 2.2], sunSize: .011 },
  room: { stars: 0, zenith: [.070, .052, .040], horizon: [.36, .25, .16], ground: [.10, .065, .04], haze: 1.8, mie: 1.2, sun: [-.60, .42, .68], sunCol: [2.0, 1.45, .95], sunSize: .0002 },
};
const L = (sky, i, env, col) => ({ dir: sky.sun[1] < .17 ? [sky.sun[0], .17, sky.sun[2]] : sky.sun, col: col ?? (m => sky.sunCol.map(x => x / m))(Math.max(...sky.sunCol)), i, env });
export const AIR = { // sky, light and fog that belong together
  dawn: { sky: SKY.dawn, light: L(SKY.dawn, 6.2, 1.1), fog: [.00024, .0021, 20, .02], fogGain: .95, shaft: .55, post: { exposure: .95, sat: 1.04, contrast: 1.05 } },
  day: { sky: SKY.day, light: L(SKY.day, 6.0, 1.1), fog: [.00013, .0014, 0, .02], fogGain: .95, shaft: .4, post: { exposure: .9, sat: 1.05, contrast: 1.05 } },
  gray: { sky: SKY.gray, light: L(SKY.gray, 2.8, 1.4), fog: [.00036, .0011, 0, .02], fogGain: .95, shaft: 0, post: { exposure: 1, sat: .95, contrast: 1.07 } },
  dusk: { sky: SKY.dusk, light: L(SKY.dusk, 5.2, 1.5), fog: [.00022, .0020, 0, .02], fogGain: .9, shaft: .55, post: { exposure: 1.08, sat: 1.05, contrast: 1.05 } },
  smoke: { sky: SKY.smoke, light: L(SKY.smoke, 5.0, 1.4), fog: [.00034, .0017, 0, .02], fogGain: .85, shaft: .55, post: { exposure: 1.08, sat: 1, contrast: 1.07 } },
  night: { sky: SKY.night, light: L(SKY.night, 2.0, 2.4), fog: [.00022, .0020, 0, .02], fogGain: 1, shaft: 0, post: { exposure: 1.35, sat: 1.05, contrast: 1.05 } },
  space: { sky: SKY.space, light: L(SKY.space, 6.0, 1.6), fog: [.0000025, .00001, 0, 0], fogGain: 1, shaft: .4, post: { exposure: 1.05, sat: 1.05, contrast: 1.05 } },
  room: { sky: SKY.room, light: L(SKY.room, 4.6, 1.3), fog: [.00030, .0006, 0, .02], fogGain: .9, shaft: 0, post: { exposure: 1.1, sat: 1.03, contrast: 1.06 } },
};
export const WX = { dust: { type: 'dust', n: 2600, col: [1, .8, .6], size: .045, fall: 0, wind: [8, .5, 4], a: 1 }, mote: { type: 'dust', n: 2400, col: [1, .85, .6], size: .06, fall: -.5, wind: [1, 0, 1], a: 1.6 }, snow: { type: 'snow', n: 4200, col: [.9, .95, 1], size: .05, fall: -5, wind: [4, 0, 2], a: 2.2 }, rain: { type: 'rain', n: 5600, col: [.65, .78, .95], size: .02, fall: -42, wind: [5, 0, 3], a: 2 }, ash: { type: 'snow', n: 3000, col: [.55, .5, .48], size: .05, fall: -4, wind: [6, 0, -3], a: 1.3 }, ember: { type: 'ember', n: 2800, col: [1, .36, .08], size: .05, fall: 3, wind: [6, 0, -4], a: 2.4 }, star: { type: 'dust', n: 2200, col: [.8, .85, .95], size: .03, fall: 0, a: 1.1 } };
const mix = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a?.[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? mix(a[k], b[k]) : b[k]; return o; };
// universe({id,name,rule,base}, areas) fills each area in from its universe and its air
export function universe(u, areas) { u.areas = areas.map((a, i) => { const air = AIR[a.air ?? u.base.air ?? 'dawn'], s = mix(mix({ laps: 2, cut: 2, accent: [1, .62, .30], accent2: [.35, .8, 1], mark: [.8, .78, .72], strip: 1, weather: WX.dust, sky: { hole: .07, holeDir: [.62, .42, .66], holeN: [-.3, 1, .4], holeGain: .9 } }, mix(air, u.base)), a); s.id = u.id + '-' + (i + 1); s.uni = u.id; return s; }); return u; }
