// INFALL. Produced by Jack Orville Rose Jr.
// Four anti-gravity racers modelled in code: lofted hulls, aerofoil wings, clear-coated paint with
// panel seams and race numbers, glass canopies, and burning engines.
import * as THREE from 'three';
import { TAU, V3, clamp, lerp, mergeGeos } from './util.js';
import { U, patch, GLOW_BLEND } from './engine.js';
import { NOISE } from './glsl.js';

const spow = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
const crv = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

// Rings along z: [z, x, y, halfWidth, heightUp, heightDown, squareness]
function loft(rings, seg = 40, sub = 6) {
  const R = [];
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sub; k++) {
    const a = rings[Math.max(0, i - 1)], b = rings[i], c = rings[i + 1], d = rings[Math.min(rings.length - 1, i + 2)], t = k / sub;
    R.push(b.map((_, j) => (j === 0 ? lerp(b[0], c[0], t) : crv(a[j], b[j], c[j], d[j], t))));
  }
  R.push(rings[rings.length - 1]);
  const pos = [], idx = [], n = R.length;
  for (const [z, x, y, w, u, d, q] of R) for (let i = 0; i < seg; i++) {
    const a = i / seg * TAU, e = 2 / Math.max(q, 1), c = spow(Math.cos(a), e), s = spow(Math.sin(a), e);
    pos.push(x + Math.max(w, 0.002) * c, y + Math.max(s > 0 ? u : d, 0.002) * s, z);
  }
  for (let r = 0; r < n - 1; r++) for (let i = 0; i < seg; i++) { const a = r * seg + i, b = r * seg + (i + 1) % seg, c = a + seg, e = b + seg; idx.push(a, b, c, b, e, c); }
  for (const [r, f] of [[0, 0], [n - 1, 1]]) { const c = pos.length / 3; pos.push(R[r][1], R[r][2], R[r][0]); for (let i = 0; i < seg; i++) { const a = r * seg + i, b = r * seg + (i + 1) % seg; f ? idx.push(a, b, c) : idx.push(b, a, c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  // keep outward normals whichever way the rings ran
  return fixWinding(g);
}
function fixWinding(g) {
  const p = g.attributes.position, ix = g.index.array; g.computeBoundingBox(); const c = g.boundingBox.getCenter(V3()); let s = 0; const a = V3(), b = V3(), d = V3();
  for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]); d.fromBufferAttribute(p, ix[i + 2]); s += a.clone().sub(c).dot(b.clone().sub(a).cross(d.clone().sub(a))); }
  if (s < 0) { for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.computeVertexNormals(); }
  return g;
}
// Aerofoil surface through stations: [x, y, zLead, chord, thickness]
function wing(st, seg = 22, sub = 5) {
  const S = []; for (let i = 0; i < st.length - 1; i++) for (let k = 0; k < sub; k++) { const a = st[Math.max(0, i - 1)], b = st[i], c = st[i + 1], d = st[Math.min(st.length - 1, i + 2)], t = k / sub; S.push(b.map((_, j) => crv(a[j], b[j], c[j], d[j], t))); }
  S.push(st[st.length - 1]);
  const pos = [], idx = [], n = S.length, up = V3();
  for (let i = 0; i < n; i++) {
    const [x, y, z, ch, th] = S[i], a = S[Math.max(0, i - 1)], b = S[Math.min(n - 1, i + 1)]; up.set(-(b[1] - a[1]), b[0] - a[0], 0).normalize();
    for (let k = 0; k < seg; k++) { const t = k / seg * TAU, u = 0.5 + 0.5 * Math.cos(t), e = 1 - u, h = th * 2.6 * (0.2969 * Math.sqrt(e) - 0.126 * e - 0.3516 * e * e + 0.2843 * e ** 3 - 0.1036 * e ** 4) * (Math.sin(t) >= 0 ? 1 : -1); pos.push(x + up.x * h, y + up.y * h, z - ch * e); }
  }
  for (let r = 0; r < n - 1; r++) for (let i = 0; i < seg; i++) { const a = r * seg + i, b = r * seg + (i + 1) % seg; idx.push(a, b, a + seg, b, b + seg, a + seg); }
  for (const r of [0, n - 1]) { const c = pos.length / 3, q = S[r]; pos.push(q[0], q[1], q[2] - q[3] * 0.4); for (let i = 0; i < seg; i++) { const a = r * seg + i, b = r * seg + (i + 1) % seg; r ? idx.push(a, b, c) : idx.push(b, a, c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return fixWinding(g);
}
const box = (x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };
const mirror = g => { const m = g.clone(); m.scale(-1, 1, 1); if (m.index) { const a = m.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } } else { const p = m.attributes.position, nn = p.count; for (let i = 0; i < nn; i += 3) for (let c = 0; c < 3; c++) { const t = p.array[i * 3 + c]; p.array[i * 3 + c] = p.array[i * 3 + 3 + c]; p.array[i * 3 + 3 + c] = t; } } m.computeVertexNormals(); return m; };
const both = g => [g, mirror(g)];
const tube = (x, y, z, r0, r1, len, seg = 36) => { const g = new THREE.CylinderGeometry(r0, r1, len, seg, 1, true); g.rotateX(Math.PI / 2); g.translate(x, y, z); return g; };
const ring = (x, y, z, r, t) => { const g = new THREE.TorusGeometry(r, t, 12, 40); g.translate(x, y, z); return g; };
const disc = (x, y, z, r) => { const g = new THREE.CircleGeometry(r, 32); g.rotateY(Math.PI); g.translate(x, y, z); return g; };

// Each design fills: paint, dark (bare metal and carbon), glass, glow (engine cores), lamp (accent strips), jets [[x,y,z,r]]
const DESIGNS = {
  pilgrim() {
    const paint = [], dark = [], glass = [], glow = [], lamp = [], jets = [];
    paint.push(loft([[5.9, 0, -.10, .03, .03, .03, 2], [5.2, 0, -.07, .20, .10, .09, 2.2], [3.9, 0, .0, .43, .23, .18, 2.5], [2.3, 0, .09, .70, .42, .26, 2.7], [.6, 0, .16, .92, .62, .33, 2.8], [-1.2, 0, .20, .95, .72, .36, 2.8], [-2.8, 0, .20, .80, .60, .34, 2.6], [-4.1, 0, .18, .56, .42, .28, 2.3]], 48, 8));
    paint.push(...both(loft([[4.0, 1.62, -.24, .05, .05, .05, 2], [3.3, 1.70, -.24, .19, .15, .15, 2.6], [1.8, 1.92, -.20, .34, .27, .24, 3.4], [-.4, 2.08, -.14, .44, .36, .28, 3.8], [-2.4, 2.12, -.10, .46, .40, .30, 3.6], [-3.9, 2.08, -.08, .37, .33, .27, 2.6]], 40, 8)));
    paint.push(...both(wing([[.55, .12, 2.1, 3.0, .17], [1.15, -.02, 1.5, 2.6, .13], [1.8, -.12, 1.0, 2.6, .11]])));
    paint.push(...both(wing([[.30, -.02, 4.5, .95, .06], [.95, -.12, 4.0, .80, .045], [1.68, -.20, 3.5, .70, .04]])));
    paint.push(...both(wing([[2.10, .18, -1.7, 2.3, .10], [2.42, .86, -2.35, 1.7, .07], [2.62, 1.38, -3.0, 1.05, .045]])));
    paint.push(wing([[-2.36, .88, -3.05, .95, .06], [-1.2, 1.02, -2.95, 1.0, .07], [0, 1.05, -2.9, 1.0, .07], [1.2, 1.02, -2.95, 1.0, .07], [2.36, .88, -3.05, .95, .06]]));
    glass.push(loft([[2.35, 0, .42, .05, .05, .02, 2], [1.7, 0, .50, .34, .24, .05, 2.2], [.7, 0, .62, .48, .42, .05, 2.3], [-.4, 0, .70, .45, .40, .05, 2.2], [-1.5, 0, .72, .22, .20, .05, 2]], 32, 8));
    dark.push(...both(loft([[1.45, .92, .16, .22, .20, .18, 5], [.2, .98, .18, .26, .23, .20, 5], [-1.4, .86, .18, .20, .18, .16, 4]], 28, 4)));
    dark.push(loft([[3.4, 0, -.22, .22, .02, .07, 4], [1, 0, -.22, .74, .02, .20, 5], [-2.6, 0, -.20, .72, .02, .22, 5], [-4, 0, -.12, .4, .02, .16, 4]], 28, 4));
    for (const s of [-1, 1]) { dark.push(tube(2.08 * s, -.08, -4.05, .37, .31, .9), tube(2.08 * s, -.08, -4.05, .30, .24, .9), ring(2.08 * s, -.08, -4.5, .315, .045)); glow.push(disc(2.08 * s, -.08, -4.12, .27)); jets.push([2.08 * s, -.08, -4.45, .27]); }
    dark.push(tube(0, .20, -4.25, .47, .38, 1.0), tube(0, .20, -4.25, .38, .30, 1.0), ring(0, .20, -4.76, .39, .05)); glow.push(disc(0, .20, -4.35, .33)); jets.push([0, .20, -4.7, .34]);
    for (let i = 0; i < 5; i++) dark.push(...both(box(.62, .72 - i * .015, -1.9 - i * .28, .34, .03, .12, .25, 0, -.35)));
    lamp.push(...both(box(2.05, -.46, -.6, .16, .03, 3.6)), ...both(box(1.68, -.24, 3.92, .06, .06, .12)), ...both(box(2.61, 1.3, -3.62, .03, .3, .10)));
    return { paint, dark, glass, glow, lamp, jets, size: [2.7, 5.4] };
  },
  needle() {
    const paint = [], dark = [], glass = [], glow = [], lamp = [], jets = [];
    paint.push(loft([[7.2, 0, -.16, .02, .02, .02, 2], [6.2, 0, -.12, .15, .08, .07, 2], [4.4, 0, -.04, .30, .18, .14, 2.2], [2.2, 0, .06, .50, .36, .22, 2.4], [0, 0, .16, .66, .55, .30, 2.4], [-2.2, 0, .22, .70, .60, .34, 2.3], [-4.6, 0, .20, .50, .44, .30, 2.1]], 48, 9));
    paint.push(...both(wing([[.35, .06, 3.2, 5.2, .15], [1.1, -.05, 1.6, 4.4, .12], [1.9, -.18, -.2, 3.2, .09], [2.55, -.30, -1.8, 1.9, .05]], 26, 7)));
    paint.push(...both(loft([[1.2, 2.55, -.30, .03, .03, .03, 2], [.2, 2.56, -.30, .13, .13, .13, 2.4], [-1.8, 2.58, -.28, .20, .20, .20, 2.6], [-3.8, 2.58, -.26, .13, .14, .14, 2.2]], 28, 6)));
    paint.push(wing([[0, .55, -.9, 3.3, .14], [0, 1.05, -2.1, 2.3, .09], [0, 1.66, -3.4, 1.2, .05]]));
    paint.push(...both(wing([[.18, -.05, 5.7, .8, .04], [.7, -.10, 5.3, .6, .03], [1.15, -.14, 4.9, .35, .02]])));
    glass.push(loft([[3.1, 0, .30, .04, .04, .02, 2], [2.4, 0, .38, .26, .19, .05, 2.1], [1.2, 0, .52, .36, .33, .05, 2.1], [0, 0, .62, .33, .30, .05, 2], [-1.1, 0, .70, .14, .14, .05, 2]], 32, 8));
    dark.push(...both(loft([[.9, .66, .12, .17, .22, .2, 4], [-.4, .70, .14, .22, .26, .22, 4], [-2.2, .62, .16, .14, .16, .14, 3]], 28, 4)));
    dark.push(loft([[4.5, 0, -.18, .16, .02, .06, 4], [1, 0, -.18, .46, .02, .18, 4], [-4, 0, -.12, .4, .02, .2, 4]], 28, 4));
    for (const s of [-1, 1]) { dark.push(tube(.42 * s, .18, -4.75, .40, .33, 1.0), tube(.42 * s, .18, -4.75, .32, .26, 1.0), ring(.42 * s, .18, -5.26, .335, .045)); glow.push(disc(.42 * s, .18, -4.85, .29)); jets.push([.42 * s, .18, -5.2, .30]); }
    lamp.push(...both(box(1.6, -.26, -1.6, .9, .02, .10, 0, .72, .16)), ...both(box(2.58, -.28, 1.2, .05, .05, .10)), box(0, 1.5, -4.42, .03, .36, .08));
    return { paint, dark, glass, glow, lamp, jets, size: [2.7, 6.2] };
  },
  anvil() {
    const paint = [], dark = [], glass = [], glow = [], lamp = [], jets = [];
    paint.push(loft([[4.4, 0, -.08, .50, .10, .10, 4], [3.8, 0, -.04, .82, .22, .18, 4.4], [2.2, 0, .08, 1.12, .44, .28, 4.4], [.2, 0, .20, 1.30, .70, .36, 4], [-2.0, 0, .24, 1.26, .80, .40, 4], [-3.8, 0, .22, 1.02, .64, .38, 3.6]], 52, 8));
    paint.push(...both(loft([[4.7, 1.86, -.30, .12, .08, .08, 3], [4.1, 1.92, -.28, .34, .24, .18, 4], [2.4, 2.12, -.18, .54, .42, .28, 4.6], [-.4, 2.24, -.08, .66, .56, .34, 4.8], [-2.8, 2.24, -.06, .66, .56, .34, 4.6], [-4.0, 2.20, -.06, .54, .46, .32, 3.4]], 44, 8)));
    paint.push(...both(wing([[1.0, .10, 1.9, 4.2, .24], [1.5, .02, 1.7, 4.0, .21], [2.0, -.04, 1.5, 3.8, .20]])));
    paint.push(...both(wing([[2.35, .40, -2.1, 1.9, .12], [2.62, .95, -2.6, 1.5, .09], [2.78, 1.24, -2.95, 1.15, .06]])));
    glass.push(loft([[2.3, 0, .42, .34, .05, .02, 3], [1.6, 0, .54, .62, .24, .05, 3], [.6, 0, .74, .66, .36, .05, 3], [-.6, 0, .86, .50, .28, .05, 2.6], [-1.4, 0, .92, .26, .12, .05, 2.4]], 36, 8));
    dark.push(...both(loft([[1.6, 1.18, .30, .14, .24, .2, 5], [.2, 1.30, .34, .24, .30, .24, 5], [-1.6, 1.24, .34, .16, .22, .2, 5]], 28, 4)));
    dark.push(loft([[3.6, 0, -.20, .5, .02, .1, 5], [1, 0, -.20, 1.05, .02, .24, 5], [-3.2, 0, -.16, 1.0, .02, .28, 5]], 28, 4));
    for (const s of [-1, 1]) { dark.push(tube(2.20 * s, .02, -4.25, .50, .43, 1.0), tube(2.20 * s, .02, -4.25, .42, .34, 1.0), ring(2.20 * s, .02, -4.76, .435, .055)); glow.push(disc(2.20 * s, .02, -4.35, .38)); jets.push([2.20 * s, .02, -4.7, .39]);
      dark.push(tube(.48 * s, .26, -4.0, .42, .34, .9), tube(.48 * s, .26, -4.0, .33, .27, .9), ring(.48 * s, .26, -4.46, .345, .045)); glow.push(disc(.48 * s, .26, -4.1, .30)); jets.push([.48 * s, .26, -4.4, .30]); }
    for (let i = 0; i < 6; i++) dark.push(box(0, 1.03 - i * .012, -1.3 - i * .34, 1.2, .04, .16, .3));
    lamp.push(...both(box(2.24, -.44, -.8, .24, .03, 4.2)), ...both(box(1.92, -.24, 4.42, .28, .04, .06)));
    return { paint, dark, glass, glow, lamp, jets, size: [2.95, 5.0] };
  },
  martlet() {
    const paint = [], dark = [], glass = [], glow = [], lamp = [], jets = [];
    paint.push(loft([[3.7, 0, .02, .10, .08, .08, 2.4], [3.1, 0, .06, .36, .24, .18, 2.8], [1.8, 0, .14, .62, .44, .28, 3], [.2, 0, .22, .78, .62, .34, 3], [-1.6, 0, .26, .78, .66, .36, 2.9], [-3.3, 0, .24, .60, .48, .32, 2.5]], 48, 8));
    paint.push(...both(loft([[5.9, 1.18, -.24, .02, .03, .03, 2], [5.0, 1.24, -.22, .13, .12, .11, 2.4], [3.2, 1.42, -.18, .25, .22, .18, 3], [1.0, 1.68, -.12, .36, .30, .24, 3.2], [-1.4, 1.92, -.06, .40, .36, .27, 3.2], [-3.3, 1.98, -.02, .32, .30, .24, 2.6]], 40, 8)));
    paint.push(...both(wing([[.50, .16, 1.9, 2.4, .16], [1.05, .04, 1.5, 2.3, .13], [1.7, -.06, 1.2, 2.3, .12]])));
    paint.push(...both(wing([[2.15, .02, .2, 1.9, .09], [2.75, -.18, -.7, 1.4, .06], [3.2, -.40, -1.6, .8, .035]])));
    paint.push(...both(wing([[1.80, .22, -1.4, 1.9, .10], [1.50, .92, -2.2, 1.5, .07], [1.24, 1.42, -2.9, .95, .045]])));
    paint.push(...both(wing([[.05, -.02, 3.75, .7, .07], [.6, -.10, 3.95, .55, .05], [1.24, -.18, 4.3, .55, .05]])));
    glass.push(loft([[2.75, 0, .34, .06, .05, .02, 2], [2.1, 0, .46, .38, .26, .05, 2.2], [1.0, 0, .64, .50, .42, .05, 2.3], [-.2, 0, .76, .44, .36, .05, 2.2], [-1.3, 0, .82, .18, .16, .05, 2]], 32, 8));
    dark.push(...both(loft([[1.0, .80, .22, .18, .22, .2, 5], [-.2, .86, .24, .22, .26, .22, 5], [-1.8, .74, .24, .15, .18, .15, 4]], 28, 4)));
    dark.push(loft([[2.8, 0, -.10, .3, .02, .1, 4], [.6, 0, -.12, .62, .02, .2, 5], [-2.8, 0, -.08, .5, .02, .22, 5]], 28, 4));
    for (const s of [-1, 1]) { dark.push(tube(1.98 * s, -.02, -3.45, .33, .28, .8), tube(1.98 * s, -.02, -3.45, .27, .21, .8), ring(1.98 * s, -.02, -3.86, .285, .04)); glow.push(disc(1.98 * s, -.02, -3.52, .24)); jets.push([1.98 * s, -.02, -3.8, .24]); }
    dark.push(tube(0, .26, -3.5, .50, .42, 1.0), tube(0, .26, -3.5, .41, .33, 1.0), ring(0, .26, -4.0, .425, .05)); glow.push(disc(0, .26, -3.6, .37)); jets.push([0, .26, -3.95, .38]);
    lamp.push(...both(box(1.80, -.36, -.4, .14, .03, 3.2)), ...both(box(1.18, -.24, 5.8, .05, .05, .12)), ...both(box(3.18, -.39, -2.1, .06, .05, .5)));
    return { paint, dark, glass, glow, lamp, jets, size: [2.9, 5.2] };
  },
};

export const CHASSIS = [
  { id: 'pilgrim', name: 'Pilgrim', note: 'Balanced. Forgiving in every corner.', top: 1.0, acc: 1.0, turn: 1.0, hull: 1.0 },
  { id: 'needle', name: 'Needle', note: 'Fastest in a straight line. Thin skin.', top: 1.045, acc: 0.94, turn: 0.93, hull: 0.75 },
  { id: 'anvil', name: 'Anvil', note: 'Shrugs off walls. Slow to change its mind.', top: 0.985, acc: 1.02, turn: 0.9, hull: 1.45 },
  { id: 'martlet', name: 'Martlet', note: 'Turns like thought. Runs out of road speed.', top: 0.975, acc: 1.08, turn: 1.14, hull: 0.92 },
];
// Paint: base, second, third colour (linear)
export const LIVERIES = [
  { name: 'Bone', c: [[.72, .70, .64], [.72, .045, .02], [.03, .03, .035]] },
  { name: 'Signal', c: [[.62, .035, .015], [.75, .73, .68], [.02, .02, .022]] },
  { name: 'Verdigris', c: [[.015, .20, .17], [.78, .74, .62], [.62, .30, .04]] },
  { name: 'Graphite', c: [[.035, .037, .042], [.70, .32, .02], [.55, .55, .55]] },
  { name: 'Cobalt', c: [[.012, .055, .34], [.80, .80, .80], [.80, .40, .03]] },
  { name: 'Ochre', c: [[.72, .33, .025], [.022, .024, .03], [.80, .78, .72]] },
  { name: 'Plum', c: [[.13, .012, .09], [.80, .55, .38], [.80, .78, .74]] },
  { name: 'Sky', c: [[.22, .46, .62], [.02, .03, .06], [.82, .80, .74]] },
];

const cache = {};
function geometry(id) {
  if (cache[id]) return cache[id];
  const d = DESIGNS[id](), o = { jets: d.jets, size: d.size };
  for (const k of ['paint', 'dark', 'glass', 'glow', 'lamp']) o[k] = mergeGeos(d[k].map(g => { g.deleteAttribute('uv'); return g; }));
  return (cache[id] = o);
}

function decal(num) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.clearRect(0, 0, 256, 256); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '800 150px "Saira Condensed","Arial Narrow",sans-serif'; x.fillText(String(num).padStart(2, '0'), 128, 118);
  x.font = '600 17px "Saira Condensed","Arial Narrow",sans-serif'; x.fillText('NO STEP  ·  LIFT FIELD 9 kV', 128, 214); x.fillRect(38, 196, 180, 3); x.fillRect(38, 232, 180, 3);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

export class Ship {
  constructor(id, livery, num, tex) {
    const g = geometry(id), o = this.obj = new THREE.Group(); this.id = id; this.size = g.size; this.livery = livery;
    const L = LIVERIES[livery % LIVERIES.length].c, C = a => ({ value: new THREE.Color(...a) });
    const u = this.u = { tMetal: { value: tex.metal }, cA: C(L[0]), cB: C(L[1]), cC: C(L[2]), tNum: { value: decal(num) }, uHeat: { value: 0 }, uHurt: { value: 0 }, uAmb: { value: 1 }, uSunK: { value: 1 } };
    const lit = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\ndirectLight.color*=uSunK;');
    const pars = `varying vec3 vOp;varying vec3 vOn;uniform sampler2D tMetal,tNum;uniform vec3 cA,cB,cC,uAccent;uniform float uHeat,uHurt,uAmb,uSunK,uTime;${NOISE}
      vec3 tri(vec3 p,vec3 w,out vec3 dn,out float r){vec4 X=texture2D(tMetal,p.zy),Y=texture2D(tMetal,p.zx),Z=texture2D(tMetal,p.xy);dn=(vec3(0.,X.y,X.x)*2.-vec3(0.,1.,1.))*w.x+(vec3(Y.y,0.,Y.x)*2.-vec3(1.,0.,1.))*w.y+(vec3(Z.x,Z.y,0.)*2.-vec3(1.,1.,0.))*w.z;r=X.z*w.x+Y.z*w.y+Z.z*w.z;return vec3(X.w*w.x+Y.w*w.y+Z.w*w.z);}
      vec3 oN;float oR;`;
    const vtx = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOp;varying vec3 vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp=position;vOn=normal;'); };
    const tail = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(oR,.04,1.);').replace('#include <lights_fragment_begin>', lit)
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normalMatrix*oN);').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=uAmb*oA;reflectedLight.indirectSpecular*=uAmb*oA;'); };
    const mx = 'uniform mat3 normalMatrix;';
    this.paint = patch(new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.25, roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.06 }), sh => {
      vtx(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + mx + pars + 'float oA;')
        .replace('#include <map_fragment>', `
          vec3 On=normalize(vOn),w=pow(abs(On),vec3(6.));w/=w.x+w.y+w.z;vec3 dn;float r;vec3 m=tri(vOp/3.4+.13,w,dn,r);
          vec3 p=vOp;float ax=abs(p.x),a=max(fwidth(p.z)+fwidth(ax),.004);
          #define EDGE(d) smoothstep(-a,a,d)
          vec3 c=cA;float sw=p.z+ax*1.15;
          c=mix(c,cB,EDGE(sw-4.35)*EDGE(ax*.0+5.75-sw));
          c=mix(c,cB,EDGE(-1.55-p.z+ax*.55)*EDGE(p.z-ax*.55+2.35));c=mix(c,cC,EDGE(-2.45-p.z+ax*.55)*EDGE(p.z-ax*.55+2.62));
          c=mix(c,cC,EDGE(.045-abs(ax-.19))*EDGE(p.z-1.9)*step(.0,On.y)*EDGE(ax*.0+4.3-sw));
          c=mix(c,cC,EDGE(-.07-p.y)*step(ax,1.25)*.9);
          c=mix(c,cB,EDGE(p.y-1.02)*.95);
          vec2 du=vec2(.5-p.x/1.25,(p.z+1.45)/1.25+.5);if(On.y>.35&&du.x>0.&&du.x<1.&&du.y>0.&&du.y<1.&&p.y<.99){float k=texture2D(tNum,vec2(1.-du.x,1.-du.y)).a;c=mix(c,cC,k*.95);}
          float seam=smoothstep(.55,.30,m.x);float wear=fbm(p*2.6,5);float chip=smoothstep(.62,.70,wear+.25*smoothstep(3.,6.,p.z))*.6;
          float soot=smoothstep(-2.6,-4.6,p.z)*(.45+.6*fbm(p*vec3(3.,3.,.8),4));
          c*=mix(1.,.30,seam*.85);c=mix(c,vec3(.17,.17,.18),chip*.7);c=mix(c,vec3(.018,.016,.015),clamp(soot,0.,.85));c=mix(c,vec3(.02),uHurt*smoothstep(.45,.6,fbm(p*1.7+3.,5)));
          oN=normalize(On+dn*.16);oR=.34+.18*r+.3*soot+.25*seam;oA=(.55+.45*smoothstep(-.6,.35,On.y))*mix(1.,.6,seam);
          diffuseColor.rgb=c;`);
      tail(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=uAccent*.05*smoothstep(-.2,-.9,On.y);');
    }, { uniforms: u, ship: true, key: 'shipPaint' });
    this.dark = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.85, roughness: 0.5, side: THREE.DoubleSide }), sh => {
      vtx(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + mx + pars + 'float oA;')
        .replace('#include <map_fragment>', `vec3 On=normalize(vOn)*(gl_FrontFacing?1.:-1.),w=pow(abs(On),vec3(6.));w/=w.x+w.y+w.z;vec3 dn;float r;vec3 m=tri(vOp/1.3+.4,w,dn,r);
          vec2 cf=vOp.xz*34.;float wv=step(.5,fract((floor(cf.x)+floor(cf.y))*.25));vec3 c=mix(vec3(.05),vec3(.085),wv)*(.6+.6*m.x);
          float hot=smoothstep(-3.6,-4.7,vOp.z);c=mix(c,mix(vec3(.30,.24,.19),mix(vec3(.16,.12,.26),vec3(.36,.20,.09),sin(vOp.z*9.)*.5+.5),.6),hot);oN=normalize(On+dn*.4);oR=mix(.46,.30,hot)+.2*(r-.4);oA=.5+.5*smoothstep(-.7,.3,On.y);diffuseColor.rgb=c;`);
      tail(sh);
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vec3(1.,.30,.07)*smoothstep(-4.05,-4.75,vOp.z)*uHeat*(gl_FrontFacing?.35:2.2);');
    }, { uniforms: u, ship: true, key: 'shipDark' });
    this.glass = patch(new THREE.MeshPhysicalMaterial({ color: 0x050607, metalness: 0.1, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 1, ior: 1.7 }), null, { ship: true, key: 'shipGlass', uniforms: {} });
    this.core = new THREE.ShaderMaterial({ uniforms: { uHeat: u.uHeat, uTime: U.uTime, uC: { value: new THREE.Color(1, 1, 1) } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform float uHeat,uTime;uniform vec3 uC;void main(){float f=.9+.1*sin(uTime*71.+p.x*9.);gl_FragColor=vec4(mix(uC,vec3(1.),.45)*(1.2+13.*uHeat)*f,0.);}', side: THREE.DoubleSide });
    this.lampM = new THREE.ShaderMaterial({ uniforms: { uAccent: U.uAccent2, uAmp: { value: 1 } }, vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 uAccent;uniform float uAmp;void main(){gl_FragColor=vec4((uAccent*.8+.2)*7.*uAmp,0.);}' });
    const add = (k, m, cast) => { const x = new THREE.Mesh(g[k], m); x.castShadow = !!cast; x.receiveShadow = !!cast; o.add(x); return x; };
    add('paint', this.paint, true); add('dark', this.dark, true); add('glass', this.glass, true); add('glow', this.core); add('lamp', this.lampM);
    // flames
    const fg = []; for (const [x, y, z, r] of g.jets) { const f = new THREE.CylinderGeometry(r * 0.96, r * 0.10, 1, 28, 14, true); f.rotateX(Math.PI / 2); f.translate(0, 0, -0.5); const n = f.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([x, y, z], i * 3); f.setAttribute('aO', new THREE.BufferAttribute(a, 3)); fg.push(f); }
    this.flameM = new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uLen: { value: 4 }, uPow: { value: 1 }, uC: { value: new THREE.Color(.35, .6, 1) }, uSeed: { value: num * 1.7 } },
      vertexShader: `attribute vec3 aO;varying float vZ;varying vec3 vN,vV;varying vec3 vP;uniform float uLen,uTime,uSeed;void main(){vZ=-position.z;vec3 p=position;p.xy*=1.+.55*sin(vZ*3.1416)*smoothstep(0.,.25,vZ)*.6;p.z*=uLen;p.xy*=1.+.05*sin(uTime*63.+uSeed+vZ*9.);p+=aO;vP=p;vec4 m=modelViewMatrix*vec4(p,1.);vN=normalize(normalMatrix*vec3(normal.xy,0.));vV=normalize(-m.xyz);gl_Position=projectionMatrix*m;}`,
      fragmentShader: `varying float vZ;varying vec3 vN,vV,vP;uniform float uTime,uPow,uLen,uSeed;uniform vec3 uC;${NOISE}void main(){float e=pow(abs(dot(normalize(vN),vV)),1.6);float n=vn(vec3(vP.xy*7.,vP.z*1.3+uTime*46.+uSeed));
        float d=.5+.5*cos(vZ*uLen*3.1);d=pow(d,6.)*exp(-vZ*3.2);float f=pow(clamp(1.-vZ,0.,1.),1.7)*(.35+.85*n);vec3 c=mix(uC,vec3(1.),clamp(exp(-vZ*6.)*e+d*.8,0.,1.));gl_FragColor=vec4(c*e*(f*4.2+d*5.)*uPow,1.);}`, ...GLOW_BLEND, side: THREE.DoubleSide });
    this.flame = new THREE.Mesh(mergeGeos(fg), this.flameM); this.flame.frustumCulled = false; this.flame.renderOrder = 6; o.add(this.flame);
    this.jets = g.jets;
  }
  set colorA(v) { this.u.cA.value.setRGB(...v); }
  paintAs(l) { const L = LIVERIES[l].c; this.livery = l; this.u.cA.value.setRGB(...L[0]); this.u.cB.value.setRGB(...L[1]); this.u.cC.value.setRGB(...L[2]); }
  thrust(t, boost, dt) { // 0..1, 0..1
    const k = 1 - Math.exp(-9 * dt), h = 0.25 + 0.55 * t + 0.6 * boost;
    this.u.uHeat.value += (h - this.u.uHeat.value) * k; const H = this.u.uHeat.value;
    this.flameM.uniforms.uLen.value = 0.7 + H * 2.1 + boost * 3.4; this.flameM.uniforms.uPow.value = 0.2 + H * .75 + boost * .5;
  }
  dispose() { this.u.tNum.value.dispose(); for (const m of [this.paint, this.dark, this.glass, this.core, this.lampM, this.flameM]) m.dispose(); this.flame.geometry.dispose(); }
}
