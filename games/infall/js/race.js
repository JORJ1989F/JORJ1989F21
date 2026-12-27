// INFALL. Produced by Jack Orville Rose Jr.
// The race itself: anti-gravity handling, rivals, contact, the cut, and the chase camera.
import * as THREE from 'three';
import { V3, clamp, lerp, sat, smooth, damp, rng, TAU } from './util.js';
import { U, GLOWS } from './engine.js';
import { Ship, CHASSIS, LIVERIES } from './ship.js';
import { Track, HALF_W, TAG } from './track.js';
import { RIVALS } from './stages.js';

const TOP = 232, KMH = 4.75;           // metres a second flat out, and the scale used on the read-out
const PACE = [.95, 1.012, 1.055];
const mod = (a, n) => ((a % n) + n) % n;

export class Race {
  // opts: {ship, paint, rivals:[index], pace, laps, cut, shake, solo}
  constructor(world, tex, audio, input, opts) {
    Object.assign(this, { world, audio, input, opts, track: world.track, stage: world.stage });
    this.L = this.track.length; this.laps = opts.laps; this.time = 0; this.live = false; this.over = false; this.cars = []; this.msgs = []; this.r = rng(Math.random() * 1e9);
    this.cam = new THREE.PerspectiveCamera(74, 16 / 9, .25, 30000); this.camMode = opts.cam ?? 0; this.shake = 0;
    this.f = Track.frame(); this.f2 = Track.frame(); this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler();
    this.cFwd = V3(0, 0, 1); this.cUp = V3(0, 1, 0); this.vel = V3();
    const riv = opts.solo ? [] : opts.rivals, n = riv.length + 1;
    const mk = (o, slot) => {
      const ch = CHASSIS.find(c => c.id === o.ship), ship = new Ship(o.ship, o.paint, o.num, tex);
      const c = { ...o, ch, ship, slot, d: -16 - slot * 10.5, x: slot & 1 ? 6.2 : -6.2, vx: 0, v: 0, yaw: 0, h: 1.2, vh: 0, roll: 0, pitch: 0, hull: 1, energy: .7, padT: 0, lapT: [], lapStart: 0, best: Infinity, done: 0, wreck: 0, boosting: 0, scrape: 0, th: 0, pos: slot + 1, w: V3(), fwd: V3(0, 0, 1), up: V3(0, 1, 0), seed: this.r() * 100, lane: (this.r() - .5) * 9, bT: 3 + this.r() * 9, safe: 1 };
      c.head = { a: V3(), b: V3(), color: new THREE.Color(...(o.me ? [.55, .8, 1] : [[1, .5, .25], [.4, .8, 1], [.6, 1, .75], [1, .75, .45]][o.num % 4])), power: 0, reset: true };
      ship.core.uniforms.uC.value.copy(c.head.color); ship.flameM.uniforms.uC.value.copy(c.head.color).lerp(new THREE.Color(.3, .5, 1), .3);
      world.scene.add(ship.obj); this.cars.push(c); return c;
    };
    const order = riv.map((i, k) => ({ i, k })); order.sort((a, b) => a.k - b.k);
    riv.forEach((i, k) => { const R = RIVALS[i]; mk({ name: R.name, ship: R.ship, paint: R.paint, num: 11 + i * 7, idx: i, skill: 1.012 - .0088 * k - this.r() * .006 }, k); });
    this.me = mk({ name: 'You', ship: opts.ship, paint: opts.paint, num: 1, me: true, skill: .98, idx: 2 }, n - 1);
    this.count = n; this.cutAt = opts.solo ? 99 : n - opts.cut; // places at or above this survive
    for (const c of this.cars) this.place(c, 0); this.rank(); this.snapCam();
  }

  // ---- movement ----
  spin(c, dt) { c.hull = Math.max(0, c.hull); if (c.hull <= 0 && !c.wreck) { c.wreck = 2.1; c.v *= .25; this.world.sparks.boom(c.w, this.vel.copy(c.fwd).multiplyScalar(c.v)); c.ship.obj.visible = false; if (c.me) { this.audio.boom(); this.shake = 2.2; this.input.rumble(1, 1, 600); this.say('Wrecked', 1.8, true); } } }

  player(c, dt, I) {
    const T = this.track, f = T.at(c.d, this.f), ch = c.ch, live = this.live && !c.done;
    if (c.wreck > 0) { c.wreck -= dt; c.v *= Math.exp(-2 * dt); if (c.wreck <= 0) { c.wreck = 0; c.hull = .55; c.energy = .4; c.x = 0; c.vx = 0; c.yaw = 0; c.v = 60; c.safe = 1.6; c.ship.obj.visible = true; c.head.reset = true; } }
    const th = c.wreck ? 0 : I.thrust, br = I.brake, wantB = I.boost && live && !c.wreck && c.energy > .012 && c.v > 70;
    if (wantB && !c.boosting && c.energy > .06) { c.boosting = 1; this.audio.boostOn(); this.input.rumble(.3, .8, 180); } if (!wantB) c.boosting = 0;
    let top = TOP * ch.top * th, rate = c.v < top ? .62 * ch.acc : .20;
    if (c.boosting) { top = Math.max(top, 294 * ch.top); rate = .85; c.energy -= .185 * dt; } else if (live) c.energy = Math.min(1, c.energy + .030 * dt);
    if (c.padT > 0) { top += 78 * Math.min(1, c.padT); rate = Math.max(rate, 1.5); c.padT -= dt * .8; }
    if (c.slip) top *= 1.035;
    if (!live) { top = this.over || c.done ? TOP * .62 : 0; rate = c.done ? .5 : 2; }
    c.v += (top - c.v) * (1 - Math.exp(-rate * dt)); c.v -= f.t.y * 11 * dt; c.v = Math.max(0, c.v - (live ? br : 0) * 125 * dt * sat(c.v / 30));
    const k = f.k, sp = sat(c.v / TOP), st = live ? I.steer : 0, sf = live ? I.strafe : 0, as = lerp(.60, .78, this.opts.assist ?? .5);
    if (c.done || !live) { c.yaw = damp(c.yaw, clamp(-(c.x) * .01, -.2, .2), 3, dt); }
    else { c.yaw += st * 1.62 * ch.turn * (.35 + .65 * sp) * (1 + .35 * br + .25 * Math.abs(sf) * (Math.sign(sf) === Math.sign(st) ? 1 : 0)) * dt - k * c.v * (1 - as) * dt; c.yaw *= Math.exp(-(st ? .75 : 1.9) * dt); }
    c.yaw = clamp(c.yaw, -.62, .62);
    const tv = c.v * Math.sin(c.yaw) * .82 + sf * 42 * (.3 + .7 * sp); c.vx += (tv - c.vx) * (1 - Math.exp(-6.2 * ch.turn * dt)) - k * c.v * c.v * .085 * dt;
    this.move(c, dt, f);
    // vertical feel
    const force = clamp(-f.kv * c.v * c.v, -160, 160); c.vh += ((1.2 - c.h) * 95 - c.vh * 11 + force * .055) * dt; c.h = clamp(c.h + c.vh * dt, .45, 3.4);
    c.th = c.wreck ? 0 : Math.max(th, c.done ? .5 : 0); c.steerV = st + sf * .5;
    if (c.safe > 0) c.safe -= dt;
  }

  rival(c, dt) {
    const T = this.track, f = T.at(c.d, this.f), me = this.me, k = f.k, go = this.live;
    if (c.wreck > 0) { c.wreck -= dt; if (c.wreck <= 0) { c.wreck = 0; c.hull = 1; c.v = 80; c.ship.obj.visible = true; c.head.reset = true; } }
    const gap = me.d - c.d, band = clamp(gap * .035, -14, 16) * (me.done ? 0 : 1), kA = Math.abs(T.curveAhead(c.d + 40, 160));
    let top = go ? TOP * c.skill * PACE[this.opts.pace ?? 1] * (1 - clamp((kA - .002) * 24, 0, .10)) + band : 0, rate = .66 + c.skill * .02;
    c.bT -= dt; if (go && c.bT < 0 && kA < .0016) { c.boosting = 1; if (c.bT < -1.6) { c.boosting = 0; c.bT = 7 + this.r() * 10; } } else if (c.bT > 0) c.boosting = 0;
    if (c.boosting) { top += 34; rate = 1.1; } if (c.padT > 0) { top += 62 * Math.min(1, c.padT); rate = 1.3; c.padT -= dt * .8; }
    if (c.done) top = TOP * .62; if (c.wreck) top = 0;
    c.v += (top - c.v) * (1 - Math.exp(-rate * dt));
    // line: cut the corner, look for pads, keep clear of others
    const kF = T.curveAhead(c.d + 30, 150); let tx = clamp(kF * 2900, -9.5, 9.5) + c.lane * (.55 + .45 * Math.sin(this.time * .23 + c.seed)), best = 1e9;
    for (const p of T.pads) { const a = mod(p.s - c.d, this.L); if (a < 230 && a < best && Math.abs(p.x - c.x) < 11 && (c.idx + Math.floor(c.d / this.L)) % 3 !== 1) { best = a; tx = p.x; } }
    for (const o of this.cars) { if (o === c || o.wreck) continue; const a = o.d - c.d; if (a > -7 && a < 42 && Math.abs(o.x - c.x) < 4.6 && (o.v < c.v + 6 || a < 9)) tx = o.x + (c.x >= o.x ? 1 : -1) * 6.2 * (Math.abs(o.x + (c.x >= o.x ? 6.2 : -6.2)) > 13 ? -1 : 1); }
    tx = clamp(tx, -12.6, 12.6); const want = clamp((tx - c.x) * 1.7, -25, 25) * sat(c.v / 60); c.vx += (want - c.vx) * (1 - Math.exp(-4.2 * dt)); c.yaw = damp(c.yaw, clamp(c.vx / Math.max(60, c.v) * 1.6 + k * 26, -.4, .4), 6, dt);
    this.move(c, dt, f); c.h = 1.2 + .14 * Math.sin(this.time * 2.2 + c.seed); c.th = go ? .9 : .12; c.steerV = clamp(c.vx / 22 + k * 150, -1, 1);
  }

  move(c, dt, f) {
    const T = this.track, lim = HALF_W - c.ch.hull * 0 - c.ship.size[0] * .5 - .25, d0 = c.d;
    c.d += c.v * Math.cos(c.yaw) / clamp(1 - c.x * f.k, .75, 1.3) * dt; c.x += c.vx * dt; c.scrape = Math.max(0, c.scrape - dt * 5);
    if (Math.abs(c.x) > lim) {
      const s = Math.sign(c.x), hit = Math.max(0, c.vx * s); c.x = lim * s; c.vx = -c.vx * .28; c.yaw *= hit > 6 ? .25 : .75; c.scrape = 1;
      if (c.me) {
        c.v *= 1 - Math.min(.15, hit * .0024); c.v -= c.v * .16 * dt; const p = this._p ??= V3(); p.copy(c.w).addScaledVector(f.r, s * c.ship.size[0] * .5); this.world.sparks.burst(p, this.vel.copy(f.t).multiplyScalar(c.v * .82).addScaledVector(f.r, -s * 14), hit > 6 ? 34 : 3, 26, f.u);
        if (hit > 7 && c.safe <= 0) { const h = sat((hit - 7) / 60); if (!this.over && !c.done) c.hull -= (.025 + h * .26) / c.ch.hull; this.audio.hit(sat(hit / 45)); this.shake = Math.max(this.shake, .35 + h * 1.6); this.input.rumble(.4 + h, .4, 160); }
      } else { c.v *= .996; }
    }
    // pads and charge lanes
    const s = mod(c.d, this.L), s0 = mod(d0, this.L);
    for (const p of T.pads) if ((s0 <= p.s + p.l && s >= p.s && s - s0 >= 0 && s - s0 < 60) && Math.abs(c.x - p.x) < p.w + 1.2 && c.lastPad !== p) { c.lastPad = p; c.padT = 1.45; if (c.me) { this.audio.pad(); this.input.rumble(.2, .7, 140); this.kick = 1; } }
    if (c.lastPad && mod(s - c.lastPad.s, this.L) > 80) c.lastPad = null;
    c.charging = false; for (const p of T.charge) if (s > p.s && s < p.s + p.l && Math.abs(c.x - p.x) < p.w + 1) { c.charging = true; if (c.me) { c.energy = Math.min(1, c.energy + .75 * dt); c.hull = Math.min(1, c.hull + .22 * dt); if ((this.chT = (this.chT ?? 0) - dt) < 0) { this.audio.charge(); this.chT = .09; } } }
    // laps
    const l0 = Math.floor(d0 / this.L), l1 = Math.floor(c.d / this.L);
    if (l1 > l0 && l1 >= 1 && !c.done) { const t = this.time - c.lapStart; c.lapStart = this.time; c.lapT.push(t); c.best = Math.min(c.best, t); c.lastLap = t; if (c.me) this.onLap?.(l1, t); if (l1 >= this.laps) { c.done = this.time; c.finish = this.cars.filter(o => o.done).length; if (c.me) this.onFinish?.(); } else if (c.me) this.say(l1 === this.laps - 1 ? 'Final lap' : 'Lap ' + (l1 + 1), 1.8); }
  }

  contact(dt) {
    const C = this.cars, me = this.me; me.slip = 0;
    for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
      const a = C[i], b = C[j]; if (a.wreck || b.wreck) continue; const dd = b.d - a.d, dx = b.x - a.x, L = (a.ship.size[1] + b.ship.size[1]) * .78, W = (a.ship.size[0] + b.ship.size[0]) * .62;
      const lead = dd > 0 ? b : a, tail = dd > 0 ? a : b, ad = Math.abs(dd); if (tail === me && ad > L && ad < 70 && Math.abs(dx) < 3.4) me.slip = 1;
      if (ad < L && Math.abs(dx) < W) {
        const px = W - Math.abs(dx), pd = L - ad;
        if (px / W < pd / L) { const s = dx >= 0 ? 1 : -1, rv = (a.vx - b.vx) * s; a.x -= s * px * .5; b.x += s * px * .5; if (rv > 0) { a.vx -= s * rv * .75; b.vx += s * rv * .75; } a.vx -= s * 3; b.vx += s * 3; if ((a.me || b.me) && rv > 3) this.bump(a.me ? b : a, rv); }
        else { tail.d -= pd * .5; lead.d += pd * .5; const rv = tail.v - lead.v; if (rv > 0) { tail.v -= rv * .55; lead.v += rv * .45; if ((a.me || b.me) && rv > 5) this.bump(a.me ? b : a, rv * .6); } }
      }
    }
  }
  bump(o, v) { const me = this.me, p = (this._p ??= V3()).copy(me.w).lerp(o.w, .5); this.world.sparks.burst(p, this.vel.copy(me.fwd).multiplyScalar(me.v * .9), 26, 24, me.up); this.audio.hit(sat(v / 34)); this.shake = Math.max(this.shake, sat(v / 30) * .8); if (me.safe <= 0 && !me.done) me.hull -= sat(v / 60) * .06 / me.ch.hull; this.input.rumble(.5, .3, 120); }

  // ---- placing the models ----
  place(c, dt) {
    const f = this.track.at(c.d, this.f2), o = c.ship.obj, sv = c.steerV ?? 0, B = this._m;
    c.roll = damp(c.roll, clamp(sv * .62 + c.vx * .006, -1, 1), 7, dt || 1); c.pitch = damp(c.pitch, clamp(-c.vh * .03 + (c.boosting ? .035 : 0) - (c.me ? this.input.brake * .05 : 0), -.16, .16), 8, dt || 1);
    c.w.copy(f.p).addScaledVector(f.r, c.x).addScaledVector(f.u, c.h); c.up.copy(f.u);
    c.fwd.copy(f.t).multiplyScalar(Math.cos(c.yaw)).addScaledVector(f.r, Math.sin(c.yaw));
    const X = (this._x ??= V3()).crossVectors(f.u, c.fwd).normalize(); B.makeBasis(X, f.u, c.fwd); o.quaternion.setFromRotationMatrix(B); this._e.set(-c.pitch, 0, c.roll * .75, 'XYZ'); o.quaternion.multiply(this._q.setFromEuler(this._e)); o.position.copy(c.w); if (c.me && c.v > 80) { const j = c.v * .00006; o.position.x += (Math.random() - .5) * j; o.position.y += (Math.random() - .5) * j; }
    o.updateMatrixWorld();
    const J = c.ship.jets, p = c.head, Ja = J[0], Jb = J[Math.min(1, J.length - 1)]; p.a.set(Ja[0], Ja[1], Ja[2] - .8).applyMatrix4(o.matrixWorld); p.b.set(Jb[0], Jb[1], Jb[2] - .8).applyMatrix4(o.matrixWorld); p.power = c.wreck ? 0 : sat(c.v / 120) * (.35 + .5 * c.th + (c.boosting ? 1.1 : 0) + (c.padT > 0 ? .5 : 0)) * (c.me ? .75 : 1);
    if (dt) c.ship.thrust(c.th, (c.boosting ? 1 : 0) + (c.padT > 0 ? .45 : 0), dt);
    const tun = f.tag & TAG.TUNNEL ? .16 : 1, u = c.ship.u; u.uAmb.value = damp(u.uAmb.value, tun, 9, dt); u.uSunK.value = damp(u.uSunK.value, this.world.terrain ? .25 + .75 * this.world.terrain.sunAt(c.w.x, c.w.z) : 1, 5, dt); u.uHurt.value = 1 - c.hull;
  }

  rank() { const a = [...this.cars].sort((p, q) => (p.done && q.done ? p.done - q.done : p.done ? -1 : q.done ? 1 : q.d - p.d)); a.forEach((c, i) => (c.pos = i + 1)); this.order = a; }
  say(text, t = 1.6, bad = false) { this.msgs.push({ text, t, bad }); }

  step(dt) { // fixed small steps keep the handling the same at any frame rate
    if (this.live) this.time += dt; const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    for (let i = 0; i < n; i++) { for (const c of this.cars) c.me ? (this.auto ? this.rival(c, h) : this.player(c, h, this.input)) : this.rival(c, h); this.contact(h); }
    for (const c of this.cars) { this.spin(c, dt); this.place(c, dt); } this.rank();
  }

  // ---- camera ----
  snapCam() { const c = this.me; this.cFwd.copy(c.fwd); this.cUp.copy(c.up); this.camYaw = 0; }
  chase(dt, first) {
    const c = this.me, cam = this.cam, k = first ? 1 : 1 - Math.exp(-11 * dt), M = [[11.2, 3.5, 17, 1.0], [7.9, 2.45, 17, .9], [-1.9, 1.05, 40, .75]][this.camMode], sp = c.v / TOP;
    this.cFwd.lerp(c.fwd, first ? 1 : 1 - Math.exp(-(this.camMode === 2 ? 26 : 9.5) * dt)).normalize(); this.cUp.lerp(c.up, k).addScaledVector(this.cFwd, -this.cUp.dot(this.cFwd)).normalize();
    this.kick = damp(this.kick ?? 0, 0, 3, dt); this.bo = damp(this.bo ?? 0, c.boosting ? 1 : 0, 5, dt); const ext = this.camMode === 2 ? 0 : sp * .9 + this.bo * 1.5 + this.kick * 1.2;
    const X = (this._x2 ??= V3()).crossVectors(this.cFwd, this.cUp).normalize(), pos = (this._cp ??= V3()).copy(c.w).addScaledVector(this.cFwd, -(M[0] + ext)).addScaledVector(this.cUp, M[1]).addScaledVector(X, -c.x * (this.camMode === 2 ? 0 : .055));
    this.shake = Math.max(0, this.shake - dt * 2.6); const S = this.opts.shake === false ? 0 : this.shake * .34 + sp * sp * .012 + this.bo * .035 + c.scrape * .05, t = this.time * 37 + performance.now() * .001;
    pos.addScaledVector(X, Math.sin(t * 1.3) * S * .8 + (Math.random() - .5) * S).addScaledVector(this.cUp, Math.sin(t * 1.7 + 1) * S * .8 + (Math.random() - .5) * S);
    cam.position.copy(pos); const at = (this._at ??= V3()).copy(c.w).addScaledVector(this.cFwd, M[2]).addScaledVector(this.cUp, M[3]);
    cam.up.copy(this.cUp).applyAxisAngle(this.cFwd, -c.roll * .085); cam.lookAt(at); cam.fov = (this.camMode === 2 ? 82 : 70) + sp * 17 + this.bo * 9 + this.kick * 4; if (cam.aspect < 1) cam.fov += 14; cam.updateProjectionMatrix();
    this.vel.copy(c.fwd).multiplyScalar(c.v); return this.vel;
  }

  // Frame-level visuals shared by racing, fly-over and results
  dress(dt) {
    const cp = this.cam.position, near = [...this.cars].filter(c => !c.wreck && c.ship.obj.visible).sort((a, b) => (a.me ? -1e9 : a.w.distanceToSquared(cp)) - (b.me ? -1e9 : b.w.distanceToSquared(cp)));
    for (let i = 0; i < GLOWS; i++) { const c = near[i], P = U.uGlowP.value[i]; if (!c) { P.set(0, -9999, 0, 0); continue; } P.set(c.w.x, c.w.y, c.w.z, .22 + c.ship.u.uHeat.value * .95); U.uGlowD.value[i].copy(c.fwd); U.uGlowC.value[i].copy(c.head.color); }
    this.world.trails.update(this.cars.map(c => c.head), dt); this.world.sparks.update(dt, (this._g ??= V3()).copy(this.me.up).multiplyScalar(-30));
  }

  // The losers go up into the dark. list: ships to take, t: seconds since it began
  take(list, t, dt) {
    const H = (this._h ??= V3()).set(...this.stage.sky.holeDir).normalize();
    list.forEach((c, i) => { const q = Math.max(0, t - i * .25), o = c.ship.obj; if (!c.t0) { c.t0 = c.w.clone(); c.q0 = o.quaternion.clone(); } const a = q * q * 2.6 + Math.pow(q, 3.6) * 2.4, s = 1 + Math.pow(q, 2.4) * .10; const p = c.t0.clone().addScaledVector(c.up, Math.min(22, q * q * 5)).addScaledVector(H, a); o.position.copy(p); this._m.lookAt(V3(), H, c.up); const e = new THREE.Quaternion().setFromRotationMatrix(this._m).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), Math.PI)); o.quaternion.copy(c.q0).slerp(e, smooth(0, 1.6, q)); o.rotateZ(Math.sin(q * 3) * .4 * q); o.scale.set(1 / Math.sqrt(s), 1 / Math.sqrt(s), s); c.w.copy(p); o.updateMatrixWorld(); c.head.a.copy(p); c.head.b.copy(p); c.head.power = .8; c.ship.thrust(1, .6, dt); });
    const v = list[0], cam = this.cam, X = V3().crossVectors(H, V3(0, 1, 0)).normalize(), base = v.t0.clone().addScaledVector(v.up, 3.2).addScaledVector(H, -15).addScaledVector(X, 6); base.y = Math.max(base.y, this.world.ground(base.x, base.z) + 6);
    cam.position.copy(base); cam.up.set(0, 1, 0); cam.lookAt(v.w.clone().lerp(base.clone().addScaledVector(H, 200), smooth(1.8, 3.6, t) * .4)); cam.fov = lerp(62, 46, smooth(.5, 3.4, t)); cam.updateProjectionMatrix();
  }

  // Three shots before the start. Returns false once finished.
  tour(t) {
    const cam = this.cam, T = this.track, f = this.f, set = (p, at, fov, up) => { const g = this.world.ground(p.x, p.z) + 7; if (p.y < g) p.y = g; cam.position.copy(p); cam.up.copy(up ?? V3(0, 1, 0)); cam.lookAt(at); cam.fov = fov; cam.updateProjectionMatrix(); };
    if (t < 3.6 && this.world.kit?.look) { // the free universes open on their landmark
      const K = this.world.kit, k = smooth(0, 1, t / 3.6), a = K.look.from, b = K.look.at; T.at(a.s ?? 60, f); const p = f.p.clone().addScaledVector(f.r, (a.x ?? 0)).add(V3(0, (a.y ?? 14) + k * 10, 0)).addScaledVector(f.t, k * 40); set(p, b.clone().add(V3(0, (1 - k) * -(K.look.rise ?? 200), 0)), (K.look.fov ?? 68)); return true; }
    if (t < 3.6) { const k = t / 3.6, L = T.runs(TAG.LOOP)[0], s0 = L ? L[0] : this.L * .4; T.at(s0, f); const b = f.p.clone(), F = f.t.clone(), R = f.r.clone(); if (this.stage.id === 'undertow') { T.at(s0 - 420 + k * 130, f); set(f.p.clone().addScaledVector(f.u, 26 + k * 22).addScaledVector(f.r, 6), b.addScaledVector(F, 60).add(V3(0, 60, 0)), 66 - k * 6); return true; } const p = b.clone().addScaledVector(F, -250 + k * 90).addScaledVector(R, 150 - k * 20).add(V3(0, 52 + k * 34, 0)); set(p, b.addScaledVector(F, 30).add(V3(0, 72, 0)), 62 - k * 8); return true; }
    if (t < 6.6) { const k = (t - 3.6) / 3, s = this.L * (this.stage.tourAt ?? .30) + k * 420; T.at(s, f); const p = f.p.clone().addScaledVector(f.u, 5.5 + k * 2).addScaledVector(f.r, -6 + 12 * k), u = f.u.clone(); T.at(s + 90, f); set(p, f.p.clone().addScaledVector(f.u, 3), 84, u); return true; }
    if (t < 10) { const k = smooth(0, 1, (t - 6.6) / 3.4), m = this.me; T.at(lerp(-6, m.d - 9, k), f); const p = f.p.clone().addScaledVector(f.r, lerp(11.5, m.x > 0 ? 3.5 : -3.5, k)).addScaledVector(f.u, lerp(1.5, 3.4, k)); set(p, m.w.clone().lerp(m.w.clone().addScaledVector(m.fwd, 24), k).addScaledVector(m.up, .8), lerp(52, 70, k), f.u); return true; }
    return false;
  }
  dispose() { for (const c of this.cars) { this.world.scene.remove(c.ship.obj); c.ship.dispose(); } }
}
export { TOP, KMH };
