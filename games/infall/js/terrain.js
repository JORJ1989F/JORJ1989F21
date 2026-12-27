// INFALL. Produced by Jack Orville Rose Jr.
// Landscapes: a height field shaped by noise and simulated rainfall erosion, carved out around the track,
// with baked mountain shadows, sky occlusion, and layered rock, sand, snow or basalt.
import * as THREE from 'three';
import { Noise, clamp, lerp, sat, smooth, rng } from './util.js';
import { U, patch } from './engine.js';
import { NOISE, FOG } from './glsl.js';

const terrace = (h, step, k) => { const a = h / step, i = Math.floor(a), f = a - i; return (i + Math.pow(smooth(0, 1, f), k) * 1) * step; };

// Raw land height before erosion, by biome.
function landFn(cfg, noise) {
  const n = noise, A = cfg.amp ?? 300, F = cfg.freq ?? 1 / 1500, b = cfg.base ?? 0;
  if (cfg.kind === 'canyon') return (x, z) => {
    const wx = x + 260 * n.fbm(x * F * 1.3 + 9, z * F * 1.3, 4), wz = z + 260 * n.fbm(x * F * 1.3, z * F * 1.3 + 31, 4);
    let m = smooth(-0.10, 0.30, n.fbm(wx * F, wz * F, 5) + 0.10), d = n.fbm(wx * F * 5, wz * F * 5, 5);
    let h = m * A * (0.72 + 0.5 * n.n2(x * F * 0.6 + 4, z * F * 0.6)) + d * 34;
    h = lerp(h, terrace(h + d * 16, 46, 5), 0.72);
    const bt = n.ridge(wx * F * 0.7 + 20, wz * F * 0.7, 4); h += smooth(0.52, 0.66, bt) * A * 0.75;
    return b + h + 7 * n.fbm(x / 60, z / 60, 4);
  };
  if (cfg.kind === 'alpine') return (x, z) => {
    const wx = x + 200 * n.fbm(x * F + 9, z * F, 4), wz = z + 200 * n.fbm(x * F, z * F + 31, 4);
    const r = n.ridge(wx * F, wz * F, 7, 0.52), m = smooth(-0.35, 0.5, n.fbm(x * F * 0.5 + 3, z * F * 0.5, 3) + 0.08);
    return b + Math.pow(r, 1.7) * A * 1.5 * (0.35 + m) + 16 * n.fbm(x / 170, z / 170, 5);
  };
  if (cfg.kind === 'plain') return (x, z) => b + A * n.fbm(x * F, z * F, 5) + 5 * n.fbm(x / 70, z / 70, 3);
  if (cfg.kind === 'folds') return (x, z) => { // creased, weathered skin
    const wx = x + 330 * n.fbm(x * F * .6, z * F * .6, 3), wz = z + 330 * n.fbm(x * F * .6 + 9, z * F * .6, 3), c = Math.abs(n.n2(wx * F, wz * F * 1.6)), d = Math.abs(n.n2(wx * F * 4, wz * F * 4 + 3));
    return b + A * (.55 * Math.sqrt(c) + .5 * n.fbm(x * F * .5, z * F * .5, 3)) + 26 * Math.sqrt(d) + 4 * n.fbm(x / 50, z / 50, 3);
  };
  return (x, z) => { // volcano field
    const wx = x + 170 * n.fbm(x * F + 9, z * F, 4), wz = z + 170 * n.fbm(x * F, z * F + 31, 4);
    let h = n.ridge(wx * F * 1.2, wz * F * 1.2, 6) * A * 0.62 - A * 0.16 + 22 * n.fbm(x / 120, z / 120, 5);
    for (const [cx, cz, R, H] of cfg.cones ?? []) {
      const dx = x - cx, dz = z - cz, a = Math.atan2(dz, dx), d = Math.hypot(dx, dz) * (1 + 0.08 * n.n2(Math.cos(a) * 3 + cx, Math.sin(a) * 3)) / R;
      const gully = 1 - 0.13 * Math.abs(n.n2(Math.cos(a) * 9 + 5, Math.sin(a) * 9 + cx)) * sat(d * 2);
      const cone = Math.pow(Math.max(0, 1 - d), 1.75) * H * gully, cr = smooth(0.13, 0.055, d) * H * 0.26; h = Math.max(h, h * 0.35 + cone - cr);
    }
    return b + h;
  };
}

function erode(h, n, cell, drops, seed) {
  const r = rng(seed), sed = new Float32Array(n * n);
  const inertia = 0.06, cap = 5, minCap = 0.012, dep = 0.3, ero = 0.32, evap = 0.018, grav = 5;
  for (let d = 0; d < drops; d++) {
    let x = 2 + r() * (n - 5), y = 2 + r() * (n - 5), dx = 0, dy = 0, sp = 1, w = 1, s = 0;
    for (let k = 0; k < 44; k++) {
      const xi = x | 0, yi = y | 0, u = x - xi, v = y - yi, i = yi * n + xi;
      const a = h[i], b = h[i + 1], c = h[i + n], e = h[i + n + 1];
      const gx = ((b - a) * (1 - v) + (e - c) * v) / cell, gy = ((c - a) * (1 - u) + (e - b) * u) / cell;
      dx = dx * inertia - gx * (1 - inertia); dy = dy * inertia - gy * (1 - inertia);
      const l = Math.hypot(dx, dy) || 1e-6; dx /= l; dy /= l;
      const h0 = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + e * u * v;
      x += dx; y += dy; if (x < 1 || y < 1 || x > n - 3 || y > n - 3) break;
      const X = x | 0, Y = y | 0, p = x - X, q = y - Y, j = Y * n + X;
      const h1 = h[j] * (1 - p) * (1 - q) + h[j + 1] * p * (1 - q) + h[j + n] * (1 - p) * q + h[j + n + 1] * p * q, dh = (h1 - h0) / cell;
      const C = Math.max(-dh * sp * w * cap, minCap);
      if (s > C || dh > 0) {
        const m = dh > 0 ? Math.min(dh, s) : (s - C) * dep; s -= m; const M = m * cell;
        h[i] += M * (1 - u) * (1 - v); h[i + 1] += M * u * (1 - v); h[i + n] += M * (1 - u) * v; h[i + n + 1] += M * u * v; sed[i] += m;
      } else {
        const m = Math.min((C - s) * ero, -dh); s += m; const M = m * cell / 2.6;
        h[i] -= M * (1 - u) * (1 - v); h[i + 1] -= M * u * (1 - v); h[i + n] -= M * (1 - u) * v; h[i + n + 1] -= M * u * v;
        h[i - 1] -= M * 0.4; h[i - n] -= M * 0.4; h[i + 2] -= M * 0.4; h[i + n + n] -= M * 0.4; sed[i] -= m * 0.5;
      }
      sp = Math.sqrt(Math.max(0.01, sp * sp - dh * grav)); w *= 1 - evap;
    }
  }
  return sed;
}

export class Terrain {
  constructor(track, cfg, tex, q) { this.track = track; this.cfg = cfg; this.tex = tex; this.q = q; }

  async build(sunDir, step) {
    const { track, cfg, q } = this, noise = new Noise(cfg.seed ?? 5), land = landFn(cfg, noise);
    const ext = Math.max(track.max.x - track.min.x, track.max.z - track.min.z) + 2600, cx = track.center.x, cz = track.center.z;
    const n = 512, size = this.size = ext, cell = size / (n - 1), x0 = this.x0 = cx - size / 2, z0 = this.z0 = cz - size / 2;
    const h = new Float32Array(n * n);
    for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) h[j * n + i] = land(x0 + i * cell, z0 + j * cell); if (j % 64 === 63) await step?.(0.25 * j / n); }
    const sed = erode(h, n, cell, q.level > 1 ? 130000 : 70000, 11); await step?.(0.42);
    // Limit the land near the track: a floor under the road that climbs into canyon walls
    const lim = new Float32Array(n * n).fill(1e9), clr = cfg.clear ?? 14, flat = cfg.flat ?? 46, wall = cfg.wall ?? 1.15, rad = 380;
    const rc = Math.ceil(rad / cell);
    for (let k = 0; k < track.n; k += 4) {
      const px = track.P[k * 3], py = track.P[k * 3 + 1], pz = track.P[k * 3 + 2], ci = Math.round((px - x0) / cell), cj = Math.round((pz - z0) / cell);
      for (let j = Math.max(0, cj - rc); j <= Math.min(n - 1, cj + rc); j++) for (let i = Math.max(0, ci - rc); i <= Math.min(n - 1, ci + rc); i++) {
        const d = Math.hypot(x0 + i * cell - px, z0 + j * cell - pz); if (d > rad) continue;
        const e = Math.max(0, d - flat), v = py - clr + e * wall * (0.35 + e / 260); if (v < lim[j * n + i]) lim[j * n + i] = v;
      }
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const o = j * n + i, x = x0 + i * cell, z = z0 + j * cell; let v = h[o]; const L = lim[o];
      if (L < 1e8) { const k = 26, t = clamp(0.5 + 0.5 * (L - v) / k, 0, 1); v = lerp(L, v, t) - k * t * (1 - t); } // soft minimum
      const e = Math.min(i, j, n - 1 - i, n - 1 - j) / 26; h[o] = e < 1 ? lerp(land(x, z), v, smooth(0, 1, e)) : v;
    }
    if (cfg.floor != null) for (let i = 0; i < h.length; i++) if (h[i] < cfg.floor) h[i] = cfg.floor - (cfg.floor - h[i]) * 0.25;
    this.h = h; this.n = n; this.cell = cell; await step?.(0.5);

    // Finer grid for shading: normals, occlusion, long sun shadows
    const m = q.level > 0 ? 1024 : 512, mc = size / (m - 1), H = new Float32Array(m * m);
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const x = x0 + i * mc, z = z0 + j * mc; H[j * m + i] = this.height(x, z) + 3.2 * noise.fbm(x / 34, z / 34, 3); }
    await step?.(0.66);
    const blur = (src, r) => { const t = new Float32Array(m * m), o = new Float32Array(m * m), k = 1 / (2 * r + 1);
      for (let j = 0; j < m; j++) { let s = 0; for (let i = -r; i <= r; i++) s += src[j * m + clamp(i, 0, m - 1)]; for (let i = 0; i < m; i++) { t[j * m + i] = s * k; s += src[j * m + Math.min(m - 1, i + r + 1)] - src[j * m + Math.max(0, i - r)]; } }
      for (let i = 0; i < m; i++) { let s = 0; for (let j = -r; j <= r; j++) s += t[clamp(j, 0, m - 1) * m + i]; for (let j = 0; j < m; j++) { o[j * m + i] = s * k; s += t[Math.min(m - 1, j + r + 1) * m + i] - t[Math.max(0, j - r) * m + i]; } } return o; };
    const b1 = blur(H, 5), b2 = blur(H, 22); await step?.(0.76);
    const data = new Uint8Array(m * m * 4), sl = Math.hypot(sunDir.x, sunDir.z) || 1e-3, sx = sunDir.x / sl / mc, sz = sunDir.z / sl / mc, tan = sunDir.y / sl;
    for (let j = 0; j < m; j++) {
      for (let i = 0; i < m; i++) {
        const o = j * m + i, a = H[o], l = H[j * m + Math.max(0, i - 1)], r = H[j * m + Math.min(m - 1, i + 1)], u = H[Math.max(0, j - 1) * m + i], d = H[Math.min(m - 1, j + 1) * m + i];
        let nx = l - r, nz = u - d; const ny = 2 * mc, il = 1 / Math.hypot(nx, ny, nz); nx *= il; nz *= il;
        const ao = clamp(1 - (b1[o] - a) / 26, 0.25, 1) * clamp(1 - (b2[o] - a) / 190, 0.35, 1);
        let sh = 1, t = mc * 1.5;
        for (let k = 0; k < 40; k++) { const X = (i + sx * t) | 0, Z = (j + sz * t) | 0; if (X < 0 || Z < 0 || X >= m || Z >= m) break; const g = (a + tan * t + 1.5 - H[Z * m + X]) / t; const v = g * 26 + 0.5; if (v < sh) { sh = v; if (sh <= 0) { sh = 0; break; } } t *= 1.115; t += mc * 0.35; }
        data[o * 4] = (nx * 0.5 + 0.5) * 255; data[o * 4 + 1] = (nz * 0.5 + 0.5) * 255; data[o * 4 + 2] = ao * 255; data[o * 4 + 3] = sh * 255;
      }
      if (j % 128 === 127) await step?.(0.76 + 0.2 * j / m);
    }
    this.shade = data; this.m = m; this.mc = mc;
    const mt = this.macro = new THREE.DataTexture(data, m, m, THREE.RGBAFormat); mt.minFilter = THREE.LinearMipmapLinearFilter; mt.magFilter = THREE.LinearFilter; mt.generateMipmaps = true; mt.anisotropy = 8; mt.needsUpdate = true;
    const sd = new Uint8Array(n * n); for (let i = 0; i < sd.length; i++) sd[i] = clamp(128 + sed[i] * 260, 0, 255);
    const st = this.sedT = new THREE.DataTexture(sd, n, n, THREE.RedFormat); st.minFilter = st.magFilter = THREE.LinearFilter; st.unpackAlignment = 1; st.needsUpdate = true;
    this.land = land;
    return this.mesh(sunDir);
  }

  height(x, z) {
    const n = this.n, u = clamp((x - this.x0) / this.cell, 0, n - 1.001), v = clamp((z - this.z0) / this.cell, 0, n - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, h = this.h, o = j * n + i;
    return (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + n] * (1 - a) + h[o + n + 1] * a) * b;
  }
  slope(x, z) { const e = this.cell; return Math.hypot(this.height(x + e, z) - this.height(x - e, z), this.height(x, z + e) - this.height(x, z - e)) / (2 * e); }
  // 1 in full sun, 0 in a mountain's shadow
  sunAt(x, z) { const m = this.m, i = clamp(Math.round((x - this.x0) / this.mc), 0, m - 1), j = clamp(Math.round((z - this.z0) / this.mc), 0, m - 1); return this.shade[(j * m + i) * 4 + 3] / 255; }

  mesh() {
    const g = new THREE.Group(), mat = this.material(), res = this.q.level > 1 ? 640 : this.q.level > 0 ? 448 : 288, CH = 8, per = res / CH, c = this.size / res;
    const geo = (x0, z0, cells, cs, fn) => {
      const k = cells + 1, pos = new Float32Array(k * k * 3), idx = k * k > 65535 ? new Uint32Array(cells * cells * 6) : new Uint16Array(cells * cells * 6); let v = 0, t = 0;
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const x = x0 + i * cs, z = z0 + j * cs; pos[v++] = x; pos[v++] = fn(x, z); pos[v++] = z; }
      for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) { const a = j * k + i; if ((i + j) & 1) { idx[t++] = a; idx[t++] = a + k; idx[t++] = a + 1; idx[t++] = a + 1; idx[t++] = a + k; idx[t++] = a + k + 1; } else { idx[t++] = a; idx[t++] = a + k; idx[t++] = a + k + 1; idx[t++] = a; idx[t++] = a + k + 1; idx[t++] = a + 1; } }
      const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(pos, 3)); b.setIndex(new THREE.BufferAttribute(idx, 1)); return b;
    };
    for (let j = 0; j < CH; j++) for (let i = 0; i < CH; i++) {
      const b = geo(this.x0 + i * per * c, this.z0 + j * per * c, per, c, (x, z) => this.height(x, z));
      const nn = new Float32Array(b.attributes.position.count * 3); for (let k = 0; k < nn.length; k += 3) nn[k + 1] = 1; b.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
      const me = new THREE.Mesh(b, mat); me.receiveShadow = true; me.matrixAutoUpdate = false; g.add(me);
    }
    // Far land out to the horizon
    const S = 26000, cells = 120, b = geo(this.x0 + this.size / 2 - S / 2, this.z0 + this.size / 2 - S / 2, cells, S / cells, (x, z) => {
      const e = this.size / 2 - S / cells * 1.02, dx = Math.abs(x - this.x0 - this.size / 2), dz = Math.abs(z - this.z0 - this.size / 2);
      return this.land(x, z) - (dx < e && dz < e ? 700 : 6);
    });
    b.computeVertexNormals(); const far = new THREE.Mesh(b, this.material(true)); far.matrixAutoUpdate = false; g.add(far);
    return g;
  }

  material(far = false) {
    const c = this.cfg, C = a => ({ value: new THREE.Color(...a) });
    const u = { tMac: { value: this.macro }, tSed: { value: this.sedT }, tRock: { value: this.tex.rock }, tGrd: { value: this.tex[c.ground ?? 'sand'] }, uBox: { value: new THREE.Vector4(this.x0, this.z0, this.size, this.m) },
      uRa: C(c.rockA), uRb: C(c.rockB), uGa: C(c.groundA), uGb: C(c.groundB), uTop: C(c.top ?? [1, 1, 1]), uTopH: { value: new THREE.Vector4(c.topH ?? 1e6, c.topW ?? 60, c.bands ?? 0, c.gloss ?? 0) }, uLava: { value: new THREE.Vector4(c.lava ?? -1e6, 0, 0, 0) }, uSl: { value: new THREE.Vector2(c.slope0 ?? 0.55, c.slope1 ?? 0.95) }, uSss: C(c.sss ?? [0, 0, 0]), uBare: { value: c.bare ?? 0 } };
    const lit = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\ndirectLight.color*=tSh;');
    return patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 }), sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;varying vec3 vNg;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=position;vNg=normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWp;varying vec3 vNg;uniform sampler2D tMac,tSed,tRock,tGrd;uniform vec4 uBox,uTopH,uLava;uniform vec3 uRa,uRb,uGa,uGb,uTop,uSss,uSunDir;uniform vec2 uSl;uniform float uTime,uBare;
${NOISE}
float tSh,tAo,tR;vec3 tNw,tE=vec3(0);`)
        .replace('#include <map_fragment>', `
        vec2 mu=(vWp.xz-uBox.xy)/uBox.z;vec4 M=texture2D(tMac,mu);
        ${far ? 'vec3 Ng=normalize(vNg);tSh=1.;tAo=1.;float sd=.5;' : 'vec2 nx=M.xy*2.-1.;vec3 Ng=normalize(vec3(nx.x,sqrt(max(1.-dot(nx,nx),.02)),nx.y));tSh=M.w;tAo=M.z;float sd=texture2D(tSed,mu).r;'}
        float dist=length(vWp-cameraPosition);
        vec3 w=pow(abs(Ng),vec3(5.));w/=w.x+w.y+w.z;
        float n1=vn(vWp*.0045),n2=vn(vWp*.021+7.);
        vec3 pr=vWp*vec3(1.,1.35,1.);
        vec4 X=texture2D(tRock,pr.zy/62.),Y=texture2D(tRock,pr.xz/62.),Z=texture2D(tRock,pr.xy/62.);
        vec4 X2=texture2D(tRock,pr.zy/14.3+.3),Y2=texture2D(tRock,pr.xz/14.3+.3),Z2=texture2D(tRock,pr.xy/14.3+.3);
        float nf=smoothstep(900.,60.,dist);
        vec3 dn=(vec3(0.,X.y,X.x)*2.-vec3(0.,1.,1.))*w.x+(vec3(Y.x,0.,Y.y)*2.-vec3(1.,0.,1.))*w.y+(vec3(Z.x,Z.y,0.)*2.-vec3(1.,1.,0.))*w.z;
        vec3 dn2=(vec3(0.,X2.y,X2.x)*2.-vec3(0.,1.,1.))*w.x+(vec3(Y2.x,0.,Y2.y)*2.-vec3(1.,0.,1.))*w.y+(vec3(Z2.x,Z2.y,0.)*2.-vec3(1.,1.,0.))*w.z;
        vec2 rk=X.zw*w.x+Y.zw*w.y+Z.zw*w.z,rk2=X2.zw*w.x+Y2.zw*w.y+Z2.zw*w.z;
        float rs=clamp(rk.y*(.55+.9*mix(.5,rk2.y,nf)),0.,1.3);
        vec3 rock=mix(uRa,uRb,smoothstep(.15,.95,rs*.75+n1*.45))*(.45+.95*rs);
        if(uTopH.z>0.){float yb=vWp.y+n2*14.+n1*22.;float bd=vn(vec3(yb*.075,1.,1.))*.6+vn(vec3(yb*.31,5.,1.))*.4;vec3 bc=mix(uRa*.62,uRb*1.22,smoothstep(.3,.7,bd));bc=mix(bc,vec3(.62,.50,.38),smoothstep(.68,.80,bd)*.55);rock=mix(rock,bc*(.5+.9*rs),uTopH.z*smoothstep(.25,.75,1.-Ng.y));}
        vec2 gu=vWp.xz;vec4 G=texture2D(tGrd,gu/41.),G2=texture2D(tGrd,gu.yx/11.7+.4);
        float gs=G.w*(.6+.8*mix(.5,G2.w,nf));vec3 grd=mix(uGa,uGb,smoothstep(.2,.95,gs*.7+n1*.5))*(.55+.7*gs);
        grd=mix(grd,grd*1.18+.012,smoothstep(.5,.62,sd));grd*=mix(.72,1.,smoothstep(.36,.5,sd));
        float sl=sqrt(max(1.-Ng.y*Ng.y,0.))/max(Ng.y,.05);
        float kr=smoothstep(uSl.x,uSl.y,sl+(rk.y-.5)*.55+(n2-.5)*.35+uBare);
        vec3 alb=mix(grd,rock,kr);tR=mix(G.z,rk.x,kr);
        vec3 dg=vec3(G.x*2.-1.,0.,G.y*2.-1.)*.75+vec3(G2.y*2.-1.,0.,G2.x*2.-1.)*.5*nf;
        vec3 dd=mix(dg,dn*1.15+dn2*.75*nf,kr);
        float tp=smoothstep(uTopH.x-uTopH.y,uTopH.x+uTopH.y,vWp.y+(n1-.5)*160.+(n2-.5)*50.)*smoothstep(.95,.45,sl+(rk.y-.5)*.5);
        alb=mix(alb,uTop*(.82+.25*gs),tp);tR=mix(tR,.55,tp);dd=mix(dd,dg*.6,tp);
        tR=mix(tR,.16+.3*rk.x,uTopH.w*kr*(1.-tp));
        tNw=normalize(Ng+dd*.85);
        if(uLava.x>-9e5){float hy=vWp.y-uLava.x;float ck=1.-abs(vn(vWp*vec3(.05,.02,.05)+n2)*2.-1.);ck=pow(ck,14.)*smoothstep(46.,4.,hy+n1*26.);tE+=vec3(1.,.16,.02)*(ck*7.+exp(-max(hy,0.)*.16)*1.4)*(.7+.3*sin(uTime*.7+n1*20.));tE+=alb*vec3(1.,.24,.05)*exp(-max(hy,0.)*.030)*2.6*max(.3,1.-tNw.y*.4);}
        tE+=uSss*alb*tSh*(kr*.6+tp*.25)*(.4+.6*pow(max(dot(normalize(vWp-cameraPosition),uSunDir),0.),2.));
        tAo*=mix(1.,.55+.6*rk.y,.7);
        diffuseColor.rgb=alb;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(tR,.06,1.);')
        .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(tNw,0.)).xyz);')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=tE;')
        .replace('#include <lights_fragment_begin>', lit)
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=tAo;reflectedLight.indirectSpecular*=tAo*tAo;');
    }, { uniforms: u });
  }
  dispose() { this.macro?.dispose(); this.sedT?.dispose(); }
}

// Glowing crust: molten rock under broken black plates.
export function lavaSea(level, size, cx, cz) {
  const m = new THREE.ShaderMaterial({ uniforms: { ...U }, vertexShader: 'varying vec3 vWp;void main(){vWp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vWp,1.);}',
    fragmentShader: `varying vec3 vWp;uniform float uTime;${NOISE}${FOG}
    float crust(vec2 p,out float id){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;id=0.;for(int y=uZero-1;y<=1;y++)for(int x=uZero-1;x<=1;x++){vec2 g=vec2(x,y);vec2 r=g+h22(i+g+.5)*.95-f;float d=dot(r,r);if(d<a){b=a;a=d;id=h21(i+g);}else if(d<b)b=d;}return sqrt(b)-sqrt(a);}
    void main(){vec2 p=vWp.xz;vec2 w=vec2(fbm(vec3(p*.008,uTime*.02),4),fbm(vec3(p*.008+9.,uTime*.02),4))*70.;vec2 q=p+w+vec2(uTime*1.6,uTime*.7);
      float i1,i2;float c1=crust(q*.016,i1),c2=crust(q*.07+3.,i2);float hot=fbm(vec3(p*.0035,uTime*.03),5);
      float g=smoothstep(.10+.32*hot,0.,c1)+.55*smoothstep(.13,0.,c2)*smoothstep(.35,.6,hot);float pool=smoothstep(.56,.68,hot);
      float tex=fbm(vec3(q*.25,1.),5);vec3 rock=vec3(.018,.015,.014)*(.5+tex);float H=clamp(g+pool*(.55+.9*(tex-.4)),0.,1.6);
      vec3 col=rock+vec3(1.,.09,.008)*pow(H,1.6)*5.+vec3(1.,.5,.10)*pow(H,5.)*7.;
      vec3 d=vWp-cameraPosition;float l=length(d);d/=l;gl_FragColor=vec4(mix(col,fogCol(d),fogAmt(d,l,cameraPosition.y)),1.);}` });
  const g = new THREE.Mesh(new THREE.PlaneGeometry(size, size, 1, 1).rotateX(-Math.PI / 2), m); g.position.set(cx, level, cz); g.frustumCulled = false; return g;
}
