// INFALL. Produced by Jack Orville Rose Jr.
// Turns a list of control points into a banked, looping, rolling race track,
// answers "where is s metres along, x metres across", and builds its mesh.
import * as THREE from 'three';
import { clamp, lerp, sat, smooth, TAU, V3, rng, mergeGeos } from './util.js';
import { U, patch, GLOW_BLEND } from './engine.js';
import { NOISE, FOG } from './glsl.js';

export const HALF_W = 16;            // half the road width in metres
export const TAG = { LOOP: 1, ROLL: 2, GAP: 4, TUNNEL: 8 };

const mod = (a, n) => ((a % n) + n) % n;

function gaussSmooth(arr, sigma, closed = true) {
  const R = Math.ceil(sigma * 2.6), k = []; let sum = 0;
  for (let i = -R; i <= R; i++) { const w = Math.exp(-(i * i) / (2 * sigma * sigma)); k.push(w); sum += w; }
  const n = arr.length;
  return arr.map((_, i) => {
    const o = V3();
    for (let j = -R; j <= R; j++) o.addScaledVector(arr[closed ? mod(i + j, n) : clamp(i + j, 0, n - 1)], k[j + R] / sum);
    return o;
  });
}

export class Track {
  constructor(L) {
    this.layout = L;
    this.build(L);
    this.placePads(L);
  }

  build(L) {
    const UP = V3(0, 1, 0), sc = L.scale ?? 1;
    const ctrl = L.pts.map(p => V3(p[0] * sc, p[2] ?? 0, p[1] * sc));
    const curve = new THREE.CatmullRomCurve3(ctrl, true, 'centripetal');
    curve.arcLengthDivisions = 2000;
    const step = 6; let n = Math.round(curve.getLength() / step);
    let P = curve.getSpacedPoints(n); P.pop();
    P = gaussSmooth(P, 6);
    // Widen any corner tighter than the limit
    const Rmin = L.rmin ?? 210, lim = step * step / Rmin, limV = step * step / 620, t = V3();
    for (let k = 0; k < 2600; k++) {
      let hit = 0; const m = P.length;
      for (let i = k & 1; i < m; i += 2) {
        const a = P[(i + m - 1) % m], b = P[i], c = P[(i + 1) % m];
        t.set(a.x + c.x - 2 * b.x, 0, a.z + c.z - 2 * b.z);
        if (t.x * t.x + t.z * t.z > lim * lim) { b.x += t.x * 0.4; b.z += t.z * 0.4; hit++; }
        const y = a.y + c.y - 2 * b.y; if (Math.abs(y) > limV) { b.y += y * 0.4; hit++; }
      }
      if (!hit) break;
    }
    n = P.length;
    const tan = P.map((p, i) => P[(i + 1) % n].clone().sub(P[(i + n - 1) % n]).normalize());
    const turn = tan.map((a, i) => { const b = tan[(i + 1) % n]; return Math.abs(Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z)); });
    const straight = (f, half, avoid = []) => {
      let best = 1e9, bi = 0;
      for (let k = -Math.floor(n * 0.07); k <= n * 0.07; k++) {
        const i = mod(Math.round(f * n) + k, n); let s = Math.abs(k) / n * 0.4;
        for (let j = -half; j <= half; j++) s += turn[mod(i + j, n)];
        for (const a of avoid) { const d = Math.min(mod(i - a.i, n), mod(a.i - i, n)); if (d < a.h + half) s += 10; }
        if (s < best) { best = s; bi = i; }
      }
      return bi;
    };
    const used = [], off = new Float32Array(n), roll = new Float32Array(n), tag = new Uint8Array(n), loops = {};
    const span = m => Math.round(m / step);
    for (const s of L.specials ?? []) {
      if (s.type === 'loop') {
        const i0 = straight(s.at, 34, used), Lr = 46, w = s.shift ?? 46, sg = s.side ?? 1;
        used.push({ i: i0, h: 40 });
        for (let j = 0; j <= Lr; j++) { const v = sg * w * 0.5 * smooth(Lr, 0, j); off[mod(i0 - j, n)] -= v; if (j) off[mod(i0 + j, n)] += v; }
        loops[i0] = { R: s.R ?? 85, w: w * sg };
      } else if (s.type === 'roll') {
        const h = span((s.len ?? 480) / 2), i0 = straight(s.at, h, used); used.push({ i: i0, h: h });
        const T = TAU * (s.turns ?? 1);
        for (let j = -h; j <= h; j++) { const i = mod(i0 + j, n), a = (j + h) / (2 * h); roll[i] = T * (a - Math.sin(TAU * a) / TAU); tag[i] |= TAG.ROLL; }
      } else {
        const h = span(s.len / 2), i0 = straight(s.at, h, used); if (s.type === 'gap') used.push({ i: i0, h: h + 8 });
        for (let j = -h; j <= h; j++) tag[mod(i0 + j, n)] |= s.type === 'gap' ? TAG.GAP : TAG.TUNNEL;
      }
    }
    // Weave loops into the path
    let Q = [], Up = [], Tg = [], Rl = [];
    for (let i = 0; i < n; i++) {
      const d = tan[i], side = V3().crossVectors(d, UP).normalize(), u = V3().crossVectors(side, d).normalize();
      const p = P[i].clone().addScaledVector(side, off[i]);
      if (loops[i]) {
        const { R, w } = loops[i], m = Math.round(TAU * R / step), base = P[i];
        for (let j = 0; j <= m; j++) {
          const a = TAU * j / m, e = smooth(0.06, 0.94, j / m);
          Q.push(base.clone().addScaledVector(d, R * Math.sin(a)).addScaledVector(u, R * (1 - Math.cos(a))).addScaledVector(side, w * (e - 0.5)));
          Up.push(u.clone().multiplyScalar(Math.cos(a)).addScaledVector(d, -Math.sin(a))); Tg.push(TAG.LOOP); Rl.push(0);
        }
      } else { Q.push(p); Up.push(u); Tg.push(tag[i]); Rl.push(roll[i]); }
    }
    Q = gaussSmooth(Q, 2.6); Up = gaussSmooth(Up, 2.6);

    // Even spacing along the final curve
    const qn = Q.length, acc = [0];
    for (let i = 0; i < qn; i++) acc.push(acc[i] + Q[i].distanceTo(Q[(i + 1) % qn]));
    const LEN = acc[qn]; const N = this.n = Math.round(LEN / 2.5), ds = this.ds = LEN / N; this.length = LEN;
    const pos = [], up = [], tg = new Uint8Array(N), rl = new Float32Array(N);
    let j = 0;
    const cr = (a, b, c, d, t) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
    for (let i = 0; i < N; i++) {
      const s = i * ds; while (acc[j + 1] < s) j++;
      const f = (s - acc[j]) / (acc[j + 1] - acc[j]), A = Q[mod(j - 1, qn)], B = Q[j], CC = Q[(j + 1) % qn], D = Q[(j + 2) % qn];
      pos.push(V3(cr(A.x, B.x, CC.x, D.x, f), cr(A.y, B.y, CC.y, D.y, f), cr(A.z, B.z, CC.z, D.z, f)));
      up.push(Up[j].clone().lerp(Up[(j + 1) % qn], f)); tg[i] = Tg[j];
      const r0 = Rl[j], r1 = Rl[(j + 1) % qn]; rl[i] = Math.abs(r1 - r0) > 3 ? r0 : lerp(r0, r1, f);
    }
    // Pick a straight for the start line, clear of the stunts
    const T0 = pos.map((p, i) => pos[(i + 1) % N].clone().sub(pos[mod(i - 1, N)]).normalize());
    let kl = T0.map((a, i) => { const r = V3().crossVectors(a, up[i]).normalize(); return T0[(i + 1) % N].clone().sub(T0[mod(i - 1, N)]).multiplyScalar(0.5 / ds).dot(r); });
    const cost = kl.map((k, i) => Math.abs(k) + (tg[i] ? 0.05 : 0) + Math.abs(T0[i].y) * 0.004);
    const back = Math.round(260 / ds), fwd = Math.round(520 / ds); let sum = 0, best = 1e9, st = 0;
    for (let i = -back; i <= fwd; i++) sum += cost[mod(i, N)];
    for (let i = 0; i < N; i++) { if (sum < best) { best = sum; st = i; } sum += cost[mod(i + fwd + 1, N)] - cost[mod(i - back, N)]; }

    // Bank from smoothed curvature, then frames
    const win = Math.round(45 / ds), bank = new Float32Array(N); let acc2 = 0;
    for (let i = -win; i <= win; i++) acc2 += kl[mod(i, N)];
    for (let i = 0; i < N; i++) { bank[i] = Math.atan(acc2 / (2 * win + 1) * (L.bank ?? 175)); acc2 += kl[mod(i + win + 1, N)] - kl[mod(i - win, N)]; }
    const F = k => new Float32Array(N * k);
    this.P = F(3); this.T = F(3); this.Uv = F(3); this.R = F(3); this.K = F(1); this.KV = F(1); this.tag = new Uint8Array(N);
    const r = V3(), u = V3();
    for (let i = 0; i < N; i++) {
      const k = (i + st) % N, T = T0[k];
      r.crossVectors(T, up[k]).normalize(); u.crossVectors(r, T).normalize();
      const a = bank[k] + rl[k], c = Math.cos(a), s = Math.sin(a);
      const ux = u.x * c + r.x * s, uy = u.y * c + r.y * s, uz = u.z * c + r.z * s, rx = r.x * c - u.x * s, ry = r.y * c - u.y * s, rz = r.z * c - u.z * s;
      this.P.set([pos[k].x, pos[k].y, pos[k].z], i * 3); this.T.set([T.x, T.y, T.z], i * 3); this.Uv.set([ux, uy, uz], i * 3); this.R.set([rx, ry, rz], i * 3);
      this.tag[i] = tg[k];
    }
    for (let i = 0; i < N; i++) {
      const a = mod(i - 2, N) * 3, b = ((i + 2) % N) * 3, o = i * 3; let kr = 0, kv = 0;
      for (let c = 0; c < 3; c++) { const d = (this.T[b + c] - this.T[a + c]) / (4 * ds); kr += d * this.R[o + c]; kv += d * this.Uv[o + c]; }
      this.K[i] = kr; this.KV[i] = kv;
    }
    const min = V3(1e9, 1e9, 1e9), max = V3(-1e9, -1e9, -1e9);
    for (let i = 0; i < N; i++) { r.fromArray(this.P, i * 3); min.min(r); max.max(r); }
    this.min = min; this.max = max; this.center = min.clone().add(max).multiplyScalar(0.5);
  }

  // Frame at distance s. o = {p,t,u,r,k,kv,tag}
  at(s, o) {
    const f = mod(s, this.length) / this.ds, i = Math.floor(f) % this.n, j = (i + 1) % this.n, a = f - Math.floor(f), b = 1 - a, I = i * 3, J = j * 3;
    const { P, T, Uv, R } = this;
    o.p.set(P[I] * b + P[J] * a, P[I + 1] * b + P[J + 1] * a, P[I + 2] * b + P[J + 2] * a);
    o.t.set(T[I] * b + T[J] * a, T[I + 1] * b + T[J + 1] * a, T[I + 2] * b + T[J + 2] * a).normalize();
    o.u.set(Uv[I] * b + Uv[J] * a, Uv[I + 1] * b + Uv[J + 1] * a, Uv[I + 2] * b + Uv[J + 2] * a).normalize();
    o.r.set(R[I] * b + R[J] * a, R[I + 1] * b + R[J + 1] * a, R[I + 2] * b + R[J + 2] * a).normalize();
    o.k = this.K[i] * b + this.K[j] * a; o.kv = this.KV[i] * b + this.KV[j] * a; o.tag = this.tag[i];
    return o;
  }
  static frame() { return { p: V3(), t: V3(), u: V3(), r: V3(), k: 0, kv: 0, tag: 0 }; }
  tagAt(s) { return this.tag[Math.floor(mod(s, this.length) / this.ds) % this.n]; }
  curveAhead(s, dist) { let a = 0; const m = 6; for (let i = 0; i < m; i++) a += this.K[Math.floor(mod(s + dist * (i + 0.5) / m, this.length) / this.ds) % this.n]; return a / m; }
  runs(bit) { // contiguous [start,end) ranges carrying a tag, in metres
    const o = []; let a = -1;
    for (let i = 0; i <= this.n; i++) { const on = i < this.n && this.tag[i] & bit; if (on && a < 0) a = i; if (!on && a >= 0) { o.push([a * this.ds, i * this.ds]); a = -1; } }
    return o;
  }

  // Horizontal distance to the road at any point, from a coarse grid.
  distField(margin = 900, reach = 700) {
    if (this._df) return this._df;
    const x0 = this.min.x - margin, z0 = this.min.z - margin, S = Math.max(this.max.x - this.min.x, this.max.z - this.min.z) + margin * 2, n = 320, c = S / (n - 1), g = new Float32Array(n * n).fill(reach), rc = Math.ceil(reach / c);
    for (let k = 0; k < this.n; k += 5) {
      const px = this.P[k * 3], pz = this.P[k * 3 + 2], ci = Math.round((px - x0) / c), cj = Math.round((pz - z0) / c);
      for (let j = Math.max(0, cj - rc); j <= Math.min(n - 1, cj + rc); j++) for (let i = Math.max(0, ci - rc); i <= Math.min(n - 1, ci + rc); i++) { const d = Math.hypot(x0 + i * c - px, z0 + j * c - pz); if (d < g[j * n + i]) g[j * n + i] = d; }
    }
    return (this._df = (x, z) => { const u = clamp((x - x0) / c, 0, n - 1.001), v = clamp((z - z0) / c, 0, n - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * n + i; return (g[o] * (1 - a) + g[o + 1] * a) * (1 - b) + (g[o + n] * (1 - a) + g[o + n + 1] * a) * b; });
  }

  placePads(L) {
    const r = rng(L.seed ?? 7); this.pads = []; this.charge = [];
    const bad = (s, m) => { for (let d = -m; d <= m; d += 10) if (this.tagAt(s + d) & (TAG.GAP | TAG.LOOP)) return true; return false; };
    for (const [a] of this.runs(TAG.LOOP)) for (const x of [-6, 6]) this.pads.push({ s: mod(a - 170, this.length), x, w: 3.6, l: 15 });
    for (const [a] of this.runs(TAG.GAP)) this.pads.push({ s: mod(a - 120, this.length), x: 0, w: 3.6, l: 15 });
    for (let s = 420; s < this.length - 300; s += 520 + r() * 420) {
      if (bad(s, 40)) continue;
      const k = this.curveAhead(s, 120), x = Math.abs(k) > 0.0015 ? Math.sign(k) * (6 + r() * 5) : (r() * 2 - 1) * 10;
      this.pads.push({ s, x, w: 3.6, l: 15 });
    }
    const m = Math.round(this.length / 3200) + 1;
    for (let i = 0; i < m; i++) { const s = this.length * (i + 0.62) / m; if (!bad(s + 80, 110)) this.charge.push({ s, x: (i & 1 ? 1 : -1) * 10.5, w: 3.4, l: 170 }); }
  }

  // Sweep a cross-section along [i0,i1]. prof: [[x,y],...] with a flat normal per side.
  sweep(prof, i0, i1, stepN = 1, uvScale = 1) {
    const sides = prof.length - 1, rows = []; for (let i = i0; i < i1; i += stepN) rows.push(i); rows.push(i1);
    const vc = rows.length * sides * 2, pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), uv = new Float32Array(vc * 2), tr = new Float32Array(vc * 2), tn = new Float32Array(vc * 3);
    const idx = []; let v = 0, acc = 0;
    for (let q = 0; q < sides; q++) {
      const [ax, ay] = prof[q], [bx, by] = prof[q + 1], len = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / len, ny = (bx - ax) / len, v0 = v;
      for (let ri = 0; ri < rows.length; ri++) {
        const i = (rows[ri] % this.n) * 3, P = this.P, R = this.R, Q = this.Uv, T = this.T;
        for (let e = 0; e < 2; e++) {
          const x = e ? bx : ax, y = e ? by : ay;
          for (let c = 0; c < 3; c++) { pos[v * 3 + c] = P[i + c] + R[i + c] * x + Q[i + c] * y; nor[v * 3 + c] = R[i + c] * nx + Q[i + c] * ny; tn[v * 3 + c] = T[i + c]; }
          uv[v * 2] = (acc + (e ? len : 0)) * uvScale; uv[v * 2 + 1] = rows[ri] * this.ds * uvScale; tr[v * 2] = x; tr[v * 2 + 1] = y; v++;
        }
      }
      for (let ri = 0; ri < rows.length - 1; ri++) { const a = v0 + ri * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      acc += len;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aTr', new THREE.BufferAttribute(tr, 2)); g.setAttribute('aTan', new THREE.BufferAttribute(tn, 3));
    g.setIndex(idx); return g;
  }

  mesh(tex, q, cfg) {
    const grp = new THREE.Group(), W = HALF_W, mats = trackMaterials(tex, this, cfg);
    this.mats = mats;
    const road = []; for (let i = 0; i <= 8; i++) road.push([-W + 2 * W * i / 8, 0]);
    const right = [[W, 0], [W + 0.55, 0.22], [W + 1.15, 1.05], [W + 1.95, 1.28], [W + 2.7, 0.9], [W + 2.95, -0.7], [W + 1.4, -1.9], [7, -3.1], [2.2, -3.9], [0, -3.9]];
    const left = right.map(([x, y]) => [-x, y]).reverse();
    const sR = [[W + 0.60, 0.40], [W + 0.98, 0.93]], sL = [[-W - 0.98, 0.93], [-W - 0.60, 0.40]];
    const oR = [[W + 2.80, 0.42], [W + 2.90, 0.12]], oL = [[-W - 2.90, 0.12], [-W - 2.80, 0.42]];
    const fR = [[W + 1.55, 1.22], [W + 1.4, 3.9]], fL = [[-W - 1.4, 3.9], [-W - 1.55, 1.22]];
    const CH = 88; // samples per piece, about 220 m
    for (let a = 0; a < this.n; a += CH) {
      const e = Math.min(this.n, a + CH); let i = a;
      while (i < e) { // leave out the jumps
        while (i < e && this.tag[i] & TAG.GAP) i++;
        let j = i; while (j < e && !(this.tag[j] & TAG.GAP)) j++;
        if (j > i) {
          const add = (g, m, o = {}) => { const k = new THREE.Mesh(g, m); k.receiveShadow = !o.glow; k.castShadow = !!o.cast; k.matrixAutoUpdate = false; if (o.order) k.renderOrder = o.order; grp.add(k); };
          add(this.sweep(road, i, j, 1), mats.road);
          add(mergeGeos([this.sweep(left, i, j, 2, 0.11), this.sweep(right, i, j, 2, 0.11)]), mats.hull, { cast: true });
          add(mergeGeos([sL, sR, oL, oR].map(s => this.sweep(s, i, j, 2))), mats.strip, { glow: true });
          if (!(this.tag[i] & TAG.TUNNEL)) add(mergeGeos([fL, fR].map(s => this.sweep(s, i, j, 2))), mats.fence, { glow: true, order: 4 });
        }
        i = j;
      }
    }
    // Pads and charge lanes sit a finger above the road
    const flat = (p, m) => {
      const a = Math.floor(mod(p.s, this.length) / this.ds), b = a + Math.ceil(p.l / this.ds), y = 0.05;
      const g = this.sweep([[p.x - p.w, y], [p.x, y], [p.x + p.w, y]], a, b, 1); const uv = g.attributes.uv, tr = g.attributes.aTr;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (tr.getX(i) - p.x) / p.w, uv.getY(i) - a * this.ds);
      const k = new THREE.Mesh(g, m); k.renderOrder = 3; k.matrixAutoUpdate = false; grp.add(k);
    };
    this.pads.forEach(p => flat(p, mats.pad)); this.charge.forEach(p => flat(p, mats.charge));
    return grp;
  }
}

function trackMaterials(tex, track, cfg) {
  const T = { tRoad: { value: tex.road }, tMetal: { value: tex.metal }, uLen: { value: track.length }, uWet: { value: cfg.wet ?? 0 }, uStrip: { value: cfg.strip ?? 1 }, uMark: { value: new THREE.Color(...(cfg.mark ?? [0.8, 0.8, 0.8])) }, uTun: { value: [0, 1, 2].map(i => { const r = track.runs(TAG.TUNNEL)[i]; return new THREE.Vector2(...(r ?? [-9e5, -9e5])); }) } };
  const vs = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aTr;attribute vec3 aTan;varying vec2 vTr;varying vec2 vS;varying vec3 vTg;varying vec3 vNw;varying vec3 vWp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTr=aTr;vS=uv;vTg=aTan;vNw=normal;vWp=position;');
  };
  const head = `#include <common>
varying vec2 vTr;varying vec2 vS;varying vec3 vTg;varying vec3 vNw;varying vec3 vWp;
uniform sampler2D tRoad,tMetal;uniform float uLen,uTime,uWet,uStrip;uniform vec3 uAccent,uAccent2,uMark;
uniform vec4 uGlowP[6];uniform vec3 uGlowD[6];uniform vec3 uGlowC[6];uniform vec2 uTun[3];
${NOISE}
float tun(float s){float k=0.;for(int i=0;i<3;i++)k=max(k,smoothstep(-25.,30.,s-uTun[i].x)*smoothstep(-25.,30.,uTun[i].y-s));return 1.-.86*k;}`;
  const road = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.15, roughness: 0.5 }), sh => {
    vs(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', head + `vec3 rN;float rR,rA;vec3 rEm=vec3(0);`)
      .replace('#include <map_fragment>', `
        vec2 ru=vec2(vTr.x,vS.y)/16.;vec4 a1=texture2D(tRoad,ru);vec4 a2=texture2D(tRoad,ru*vec2(3.7,3.7)+.31);
        vec2 dn=(a1.xy*2.-1.)+(a2.xy*2.-1.)*.35;
        rR=a1.z*.8+a2.z*.2;float sh=a1.w*(.75+.5*a2.w);
        vec3 alb=vec3(.105,.108,.115)*sh*1.35;
        float x=vTr.x,s=vS.y,aa=max(fwidth(x),.01),as=max(fwidth(s),.01);
        // painted markings, worn by traffic
        float wearN=vn(vec3(x*1.7,s*.55,3.))*.6+vn(vec3(x*7.,s*2.3,9.))*.4;
        float edge=smoothstep(.22+aa,.22,abs(abs(x)-14.6));
        float dash=smoothstep(.13+aa,.13,abs(abs(x)-5.3))*smoothstep(-as,as,8.-abs(mod(s,24.)-12.)*1.6);
        float bl=mod(s,120.);float ch=0.;
        if(bl<26.){float q=mod(bl+abs(x)*.85,6.5);ch=smoothstep(as+aa,0.,abs(q-1.6)-1.1)*smoothstep(4.4+aa,4.4,abs(x))*.75;}
        float hz=smoothstep(.0,as+aa,sin((s+x)*1.57))*smoothstep(15.0,15.0+aa,abs(x));
        float paint=max(max(edge,dash),ch)*smoothstep(.70,.42,wearN);
        alb=mix(alb,uMark*(.55+.45*sh),paint*.92);alb=mix(alb,vec3(.55,.52,.45)*hz+vec3(.02)*(1.-hz),smoothstep(15.,15.+aa,abs(x))*.85);
        rR=mix(rR,.45,paint);
        // start line
        float sl=min(s,uLen-s);if(sl<7.){vec2 g=floor(vec2(x,s<uLen*.5?s:s-uLen)/1.75);float k=mod(g.x+g.y,2.);alb=mix(alb,mix(vec3(.02),vec3(.75),k),smoothstep(7.,6.9,sl)*.95);}
        // skid marks and grime along the racing groove
        float gr=smoothstep(.45,.75,vn(vec3(x*.45,s*.012,1.)))*.5+smoothstep(.55,.8,vn(vec3(x*3.2,s*.02,5.)))*.4;alb*=1.-.45*gr;rR=mix(rR,.24,gr*.6);
        // standing water
        float pud=uWet*smoothstep(.36,.62,fbm(vec3(x*.10,s*.055,2.),4)+.12*uWet);rR=mix(rR*(1.-.45*uWet),.045,pud);dn*=1.-.9*pud;alb*=1.-.45*uWet;
        // ships: soft contact shade and engine glow
        float occ=1.;vec3 gl=vec3(0);
        for(int i=0;i<6;i++){vec3 d=vWp-uGlowP[i].xyz;float dd=dot(d,d);if(dd<2500.){
          float lz=dot(d,uGlowD[i]);float lx=length(d-uGlowD[i]*lz);occ*=1.-.82*exp(-lx*lx*.16-lz*lz*.045);
          float bz=lz+6.5;gl+=uGlowC[i]*uGlowP[i].w*(1./(1.+lx*lx*.35+bz*bz*(bz>0.?.4:.03)));}}
        rA=occ;rEm+=gl*alb*2.2;
        diffuseColor.rgb=alb*mix(1.,occ,.6);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(rR,.03,1.);')
      .replace('#include <normal_fragment_maps>', `
        vec3 Nw=normalize(vNw),Tw=normalize(vTg),Rw=normalize(cross(Tw,Nw));if(!gl_FrontFacing)Nw=-Nw;
        rN=normalize(Nw+(Rw*dn.x+Tw*dn.y)*.55);normal=normalize((viewMatrix*vec4(rN,0.)).xyz);
        {// mirror the edge light strips in the road
          vec3 V=normalize(vWp-cameraPosition);vec3 rf=reflect(V,normalize(mix(Nw,rN,.35)));
          vec3 q=vec3(dot(rf,Rw),dot(rf,Nw),dot(rf,Tw));float f=.04+.96*pow(clamp(1.-dot(-V,Nw),0.,1.),5.);
          for(int k=0;k<2;k++){float sg=k==0?1.:-1.;float t=(sg*16.75-vTr.x)/(abs(q.x)<1e-4?1e-4:q.x);
            if(t>0.&&t<260.){float y=t*q.y,bw=.20+rR*rR*t*.55;float I=exp(-pow((y-.66)/bw,2.))*(.20/bw);rEm+=uAccent*uStrip*I*f*5.5*exp(-t*.006);}}
          float dl=16.7-abs(vTr.x);rEm+=uAccent*uStrip*diffuseColor.rgb*1.6*exp(-dl*.42);
        }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=rEm;')
      .replace('#include <aomap_fragment>', '{float tk=tun(vS.y);reflectedLight.indirectDiffuse*=rA*tk;reflectedLight.indirectSpecular*=mix(1.,rA,.85)*tk;}');
  }, { uniforms: T });
  const hull = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.75, roughness: 0.5, side: THREE.DoubleSide }), sh => {
    vs(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', head + 'float rR;vec2 dn;')
      .replace('#include <map_fragment>', `vec4 a1=texture2D(tMetal,vS*vec2(1.,1.)*1.);vec4 a2=texture2D(tMetal,vS*4.3+.2);dn=(a1.xy*2.-1.)+(a2.xy*2.-1.)*.3;rR=a1.z;
        float inner=step(vTr.y,1.3)*step(0.,vTr.y)*step(abs(vTr.x),17.3);
        vec4 a0=texture2D(tMetal,vS*.21+.37);vec3 c=mix(vec3(.17,.178,.19),vec3(.31,.315,.325),a0.w)*(.62+.38*a1.w);rR=mix(rR,a0.z,.4);
        float hz=step(.5,fract((vS.y/.11+abs(vTr.x)*2.)*.0833));c=mix(c,mix(vec3(.05),uMark*.7,hz)*a1.w,inner*step(.5,fract(vS.y/.11*.00833*2.))*.8);
        diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(rR+.08,.05,1.);')
      .replace('#include <normal_fragment_maps>', `vec3 Nw=normalize(vNw)*(gl_FrontFacing?1.:-1.),Tw=normalize(vTg),Rw=normalize(cross(Tw,Nw));normal=normalize((viewMatrix*vec4(normalize(Nw+(Rw*dn.x+Tw*dn.y)*.7),0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=uAccent*uStrip*diffuseColor.rgb*2.2*exp(-abs(abs(vTr.x)-16.7)*2.4)*exp(-abs(vTr.y-.5)*1.6);`)
      .replace('#include <aomap_fragment>', '{float tk=tun(vS.y/.11);reflectedLight.indirectDiffuse*=tk;reflectedLight.indirectSpecular*=tk;}');
  }, { uniforms: T });
  const sm = (vs2, fs, extra = {}) => new THREE.ShaderMaterial({ uniforms: { ...U, ...T, ...(extra.u || {}) }, vertexShader: `attribute vec2 aTr;attribute vec3 aTan;varying vec2 vTr;varying vec2 vS;varying vec3 vWp,vNw;void main(){vTr=aTr;vS=uv;vWp=position;vNw=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);${vs2}}`,
    fragmentShader: `varying vec2 vTr;varying vec2 vS;varying vec3 vWp,vNw;uniform float uTime,uStrip,uLen;uniform vec3 uAccent,uAccent2;uniform vec4 uGlowP[6];${NOISE}${FOG}
      float fogT(){vec3 d=vWp-cameraPosition;float l=length(d);return 1.-fogAmt(d/l,l,cameraPosition.y);}${fs}`, side: THREE.DoubleSide, ...(extra.m || {}) });
  const strip = sm('', `void main(){float s=vS.y;float inn=step(abs(vTr.x),17.2);
      float seg=smoothstep(.0,.06,abs(fract(s/8.)-.5)*2.-.03);float run=.75+.9*pow(.5+.5*sin(s*.052-uTime*9.),8.);
      vec3 c=mix(uAccent2*1.6,uAccent*7.*run,inn)*uStrip*seg;vec3 d=vWp-cameraPosition;float l=length(d);vec3 rd=d/l;float fa=fogAmt(rd,l,cameraPosition.y);
      gl_FragColor=vec4(mix(c+.02,fogCol(rd),fa),1.);}`);
  const fence = sm('', `
      void main(){float h=(vTr.y-1.22)/2.68;vec2 q=vec2(vS.y,vTr.y)*1.15;vec2 r=vec2(1.,1.7320508),a=mod(q,r)-r*.5,b=mod(q-r*.5,r)-r*.5;vec2 g=dot(a,a)<dot(b,b)?a:b;
      float e=.5-max(dot(abs(g),r*.5),abs(g).x);float w=max(fwidth(q.x),fwidth(q.y));float ln=smoothstep(.035+w,.03,e)*smoothstep(.55,.1,w);
      float near=0.;for(int i=0;i<6;i++){vec3 d=vWp-uGlowP[i].xyz;near+=exp(-dot(d,d)*.011)*step(-9000.,uGlowP[i].y);}
      float top=smoothstep(.965,.985,h);vec3 V=normalize(cameraPosition-vWp);float fr=pow(clamp(1.-abs(dot(V,normalize(vNw))),0.,1.),3.);
      float I=(ln*.20+.012)*(1.-h)*(.12+near*2.2)+fr*.018*(1.-h)+top*.16;gl_FragColor=vec4(uAccent*I*uStrip*fogT(),1.);}`, { m: GLOW_BLEND });
  const pad = sm('', `void main(){float y=vS.y/15.,x=vS.x;float f=fract(y*3.-abs(x)*.42-uTime*2.6);float c=smoothstep(.02,.10,f)*smoothstep(.62,.50,f);
      float e=smoothstep(1.,.93,abs(x))*smoothstep(0.,.03,y)*smoothstep(1.,.97,y);float rim=smoothstep(.90,.95,abs(x));float I=(c*(.35+.9*y)+rim*1.1+.05)*e;
      vec3 d=vWp-cameraPosition;gl_FragColor=vec4(uAccent2*I*4.5*fogT(),1.);}`, { m: { ...GLOW_BLEND, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } });
  const charge = sm('', `void main(){float x=vS.x,y=vS.y;float e=smoothstep(1.,.9,abs(x))*smoothstep(0.,6.,y)*smoothstep(170.,164.,y);float b=smoothstep(.5,.9,sin(y*1.1-uTime*14.))*.5;float rim=smoothstep(.86,.95,abs(x))*1.4;
      vec2 g=abs(fract(vec2(x*3.,y*.5))-.5);float gr=smoothstep(.42,.5,max(g.x,g.y))*.35;gl_FragColor=vec4(vec3(.16,1.,.62)*(b*(1.-abs(x))+rim+gr)*e*2.6*fogT(),1.);}`, { m: { ...GLOW_BLEND, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } });
  return { road, hull, strip, fence, pad, charge };
}
