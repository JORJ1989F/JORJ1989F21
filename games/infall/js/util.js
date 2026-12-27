// INFALL. Produced by Jack Orville Rose Jr.
// Small maths helpers, seeded random numbers, CPU noise and geometry merging.
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sat = x => clamp(x, 0, 1);
export const smooth = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Gradient noise in 2D and 3D, seeded.
export class Noise {
  constructor(seed = 1) {
    const r = rng(seed), p = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
    this.p = new Uint8Array(512);
    for (let i = 0; i < 512; i++) this.p[i] = p[i & 255];
    this.gx = new Float32Array(256); this.gy = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const a = r() * TAU; this.gx[i] = Math.cos(a); this.gy[i] = Math.sin(a); }
  }
  n2(x, y) {
    const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, p = this.p, gx = this.gx, gy = this.gy;
    const xi = X & 255, yi = Y & 255;
    const a = p[p[xi] + yi], b = p[p[xi + 1] + yi], c = p[p[xi] + yi + 1], d = p[p[xi + 1] + yi + 1];
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const n00 = gx[a] * fx + gy[a] * fy, n10 = gx[b] * (fx - 1) + gy[b] * fy;
    const n01 = gx[c] * fx + gy[c] * (fy - 1), n11 = gx[d] * (fx - 1) + gy[d] * (fy - 1);
    const l = n00 + (n10 - n00) * u, m = n01 + (n11 - n01) * u;
    return (l + (m - l) * v) * 1.5;
  }
  fbm(x, y, o = 5, g = 0.5) {
    let s = 0, a = 0.5;
    for (let i = 0; i < o; i++) { s += a * this.n2(x, y); a *= g; const t = x * 1.6 - y * 1.2 + 7.1; y = x * 1.2 + y * 1.6 + 3.7; x = t; }
    return s;
  }
  ridge(x, y, o = 5, g = 0.5) {
    let s = 0, a = 0.5, w = 1;
    for (let i = 0; i < o; i++) {
      let n = 1 - Math.abs(this.n2(x, y)); n *= n * w; w = clamp(n * 1.8, 0, 1);
      s += a * n; a *= g; const t = x * 1.6 - y * 1.2 + 7.1; y = x * 1.2 + y * 1.6 + 3.7; x = t;
    }
    return s;
  }
}

// Merge indexed or plain geometries that share the same attributes.
export function mergeGeos(list) {
  const src = list.map(g => (g.index ? g.toNonIndexed() : g));
  const names = Object.keys(src[0].attributes).filter(n => src.every(g => g.attributes[n]));
  const out = new THREE.BufferGeometry();
  for (const n of names) {
    const sz = src[0].attributes[n].itemSize;
    const total = src.reduce((a, g) => a + g.attributes[n].count, 0);
    const arr = new Float32Array(total * sz);
    let o = 0;
    for (const g of src) { arr.set(g.attributes[n].array.subarray(0, g.attributes[n].count * sz), o); o += g.attributes[n].count * sz; }
    out.setAttribute(n, new THREE.BufferAttribute(arr, sz));
  }
  return out;
}

export const fmtTime = t => {
  if (t == null || !isFinite(t)) return '–:––.––';
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2);
};
export const ordinal = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
