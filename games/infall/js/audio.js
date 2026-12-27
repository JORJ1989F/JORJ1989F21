// INFALL. Produced by Jack Orville Rose Jr.
// All sound is synthesised live: engines, wind, hits, the pull of the black hole, and a driving score.
import { clamp, lerp } from './util.js';

export class Audio {
  constructor() { this.ctx = null; this.vol = { fx: 0.8, music: 0.55 }; this.mode = 'off'; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; let c; try { c = this.ctx = new A(); } catch { return; }
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(c.destination);
    this.fx = c.createGain(); this.fx.gain.value = this.vol.fx; this.fx.connect(comp); this.mu = c.createGain(); this.mu.gain.value = this.vol.music; this.mu.connect(comp);
    const n = c.sampleRate * 2, b = this.noise = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const len = c.sampleRate * 2.2, ir = c.createBuffer(2, len, c.sampleRate); for (let k = 0; k < 2; k++) { const e = ir.getChannelData(k); for (let i = 0; i < len; i++) e[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.32; this.verb.connect(vg); vg.connect(comp);
    // engine: two saws and a sub through a tracking filter, plus burning noise
    const eg = this.eg = c.createGain(); eg.gain.value = 0; const lp = this.elp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 3; lp.frequency.value = 300; lp.connect(eg); eg.connect(this.fx);
    this.osc = [['sawtooth', 1, .20], ['sawtooth', 1.008, .20], ['square', .5, .14], ['sine', .25, .4]].map(([t, m, g]) => { const o = c.createOscillator(), q = c.createGain(); o.type = t; o.frequency.value = 60 * m; q.gain.value = g; o.connect(q); q.connect(lp); o.start(); o._m = m; return o; });
    const whine = this.wh = c.createOscillator(), wg = this.wg = c.createGain(); whine.type = 'sine'; wg.gain.value = 0; whine.connect(wg); wg.connect(this.fx); whine.start();
    const src = (f, q, type) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.fx); s.start(); return { fl, g }; };
    this.wind = src(900, .7, 'bandpass'); this.burn = src(260, .8, 'lowpass'); this.deep = src(70, 2, 'lowpass'); this.scr = src(2600, 2.2, 'bandpass');
    this.sub = c.createOscillator(); this.sub.frequency.value = 34; this.subG = c.createGain(); this.subG.gain.value = 0; this.sub.connect(this.subG); this.subG.connect(this.fx); this.sub.start();
    this.next = c.currentTime + .1; this.step = 0;
  }
  setVol(k, v) { this.vol[k] = v; if (this.ctx) (k === 'fx' ? this.fx : this.mu).gain.setTargetAtTime(v, this.ctx.currentTime, .05); }
  engine(speed, thrust, boost, on = 1) {
    if (!this.ctx) return; const t = this.ctx.currentTime, k = clamp(speed, 0, 1.6), f = 46 + k * 128 + boost * 26, s = (p, v, c = .06) => p.setTargetAtTime(v, t, c);
    for (const o of this.osc) s(o.frequency, f * o._m); s(this.elp.frequency, 220 + k * 900 + thrust * 700 + boost * 1500); s(this.eg.gain, on * (.10 + .13 * thrust + .08 * boost));
    s(this.wh.frequency, 480 + k * 1500 + boost * 300); s(this.wg.gain, on * .014 * k); s(this.wind.fl.frequency, 500 + k * 1500); s(this.wind.g.gain, on * .10 * k * k); s(this.burn.g.gain, on * (.12 * thrust + .55 * boost)); s(this.burn.fl.frequency, 240 + boost * 700);
  }
  gravity(v) { if (!this.ctx) return; const t = this.ctx.currentTime; this.subG.gain.setTargetAtTime(v * .5, t, .3); this.sub.frequency.setTargetAtTime(34 - v * 10, t, .5); this.deep.g.gain.setTargetAtTime(v * 1.1, t, .3); }
  scrape(v) { if (this.ctx) this.scr.g.gain.setTargetAtTime(v * .28, this.ctx.currentTime, .03); }
  quiet() { if (!this.ctx) return; this.engine(0, 0, 0, 0); this.gravity(0); this.scrape(0); }
  burst(f0, f1, dur, vol, q = .8, type = 'lowpass') { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(f); f.connect(g); g.connect(this.fx); g.connect(this.verb); s.start(t, Math.random()); s.stop(t + dur); }
  tone(f0, f1, dur, vol, type = 'sine', out) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g); g.connect(out ?? this.fx); g.connect(this.verb); o.start(t); o.stop(t + dur); }
  hit(v) { this.burst(1800 * v + 300, 80, .28 + .3 * v, .5 * v + .15); this.tone(130, 38, .3, .5 * v, 'triangle'); }
  pad() { this.burst(400, 5200, .45, .28, 1.4, 'bandpass'); this.tone(180, 720, .35, .16, 'sawtooth'); }
  boostOn() { this.burst(300, 3000, .5, .4); this.tone(70, 170, .4, .4, 'sawtooth'); }
  beep(hi) { this.tone(hi ? 1175 : 587, hi ? 1175 : 587, hi ? .7 : .22, .24, 'triangle'); }
  ui() { this.tone(900, 1300, .06, .06, 'triangle'); }
  boom() { this.burst(2600, 40, 1.9, 1); this.tone(90, 22, 1.4, .9); }
  swallow() { this.tone(400, 18, 2.6, .5, 'sawtooth'); this.burst(3000, 30, 2.8, .7); }
  charge() { this.tone(520, 780, .10, .05, 'sine'); }

  // Score: scheduled a little ahead of time. mode: off, drift (menus and the fall) or race.
  music(mode) { this.mode = mode; }
  tick(intensity = .5) {
    const c = this.ctx; if (!c || this.mode === 'off' || c.state !== 'running') return; const race = this.mode === 'race', bpm = race ? 148 : 74, dt = 60 / bpm / 4; if (this.next < c.currentTime) this.next = c.currentTime + .05;
    const mt = n => 440 * Math.pow(2, (n - 69) / 12), roots = race ? [33, 33, 36, 31] : [33, 29, 36, 28];
    while (this.next < c.currentTime + .18) {
      const t = this.next, s = this.step, bar = Math.floor(s / 16), q = s % 16, root = roots[(bar >> (race ? 1 : 0)) % 4];
      const v = (f, type, dur, vol, cut, res = 1, wet = 0, glide) => { const o = c.createOscillator(), l = c.createBiquadFilter(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur * .8); l.type = 'lowpass'; l.Q.value = res; l.frequency.setValueAtTime(cut, t); l.frequency.exponentialRampToValueAtTime(Math.max(90, cut * .3), t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(.012, dur * .1)); g.gain.exponentialRampToValueAtTime(.0006, t + dur); o.connect(l); l.connect(g); g.connect(this.mu); if (wet) { const w = c.createGain(); w.gain.value = wet * this.vol.music; g.connect(w); w.connect(this.verb); } o.start(t); o.stop(t + dur + .02); };
      const nz = (dur, vol, f, type) => { const o = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(); o.buffer = this.noise; l.type = type; l.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0006, t + dur); o.connect(l); l.connect(g); g.connect(this.mu); o.start(t, (s * .37) % 1.5); o.stop(t + dur); };
      if (race) {
        if (q % 4 === 0 || (bar % 4 === 3 && q === 14)) v(150, 'sine', .26, .85, 2000, 1, 0, 40);
        if (q === 4 || q === 12) { nz(.17, .28, 1700, 'highpass'); v(210, 'triangle', .1, .22, 1500, 1, .2, 130); }
        if (q % 2 === 1 || intensity > .6) nz(.035, q % 4 === 2 ? .12 : .055, 8000, 'highpass');
        const bl = [0, 0, 12, 0, 0, 7, 0, 12, 0, 0, 12, 3, 0, 7, 10, 12]; v(mt(root + bl[q]), 'sawtooth', dt * 1.1, .30, 380 + intensity * 1500 * (.6 + .4 * Math.sin(s * .09)), 7);
        if (bar % 8 >= 2) { const ar = [0, 7, 12, 15, 19, 15, 12, 7]; v(mt(root + 24 + ar[(s + (bar % 3)) % 8]), 'square', dt * .9, .05 + .04 * intensity, 1300 + 2400 * intensity, 3, .5); }
        if (q === 0 && bar % 2 === 0) for (const k of [0, 7, 15]) v(mt(root + 24 + k), 'sawtooth', dt * 30, .040, 1100 + 800 * intensity, 1, .8);
      } else { if (q === 0) for (const k of [0, 7, 12, 14, 19]) v(mt(root + 12 + k), 'sawtooth', dt * 18, .055, 520, 1, 1); if (q % 8 === 4 || q === 10) v(mt(root + 36 + [0, 3, 7, 14][(bar + q) % 4]), 'sine', 2.6, .06, 3000, 1, 1.4); if (q === 0) v(mt(root), 'sine', dt * 15, .34, 300); }
      this.next += dt; this.step++;
    }
  }
}
