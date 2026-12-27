// INFALL. Produced by Jack Orville Rose Jr.
// Keyboard, controller and touch, blended into one set of axes.
import { clamp, damp } from './util.js';

export class Input {
  constructor() {
    this.keys = {}; this.hit = {}; this.steer = 0; this.strafe = 0; this.thrust = 0; this.brake = 0; this.boost = false; this.pitch = 0; this.pad = null; this.prevB = []; this.touch = { x: 0, y: 0, boost: false, brake: false, on: false }; this.lastDevice = 'mouse';
    addEventListener('pointerdown', e => { this.lastDevice = e.pointerType === 'mouse' ? 'mouse' : 'touch'; }, true);
    addEventListener('keydown', e => { if (e.target.closest?.('input,select')) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code) && !(e.code === 'Tab' || (e.code === 'Space' && e.target.closest?.('button')))) e.preventDefault(); if (!e.repeat) this.hit[e.code] = true; this.keys[e.code] = true; this.lastDevice = 'keys'; });
    addEventListener('keyup', e => { this.keys[e.code] = false; });
    addEventListener('blur', () => { this.keys = {}; });
  }
  bindTouch(pad, knob, boost, brake) {
    let id = null, cx = 0, cy = 0; const T = this.touch, set = (x, y) => { T.x = clamp(x / 52, -1, 1); T.y = clamp(y / 52, -1, 1); knob.style.transform = `translate(${T.x * 44}px,${T.y * 44}px)`; };
    pad.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; pad.setPointerCapture(id); const r = pad.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; T.on = true; this.lastDevice = 'touch'; set(e.clientX - cx, e.clientY - cy); });
    pad.addEventListener('pointermove', e => { if (e.pointerId === id) set(e.clientX - cx, e.clientY - cy); });
    const end = e => { if (e.pointerId === id) { id = null; set(0, 0); } }; pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
    const hold = (el, k) => { el.addEventListener('pointerdown', e => { e.preventDefault(); T[k] = true; T.on = true; this.lastDevice = 'touch'; el.classList.add('on'); el.setPointerCapture(e.pointerId); }); const u = () => { T[k] = false; el.classList.remove('on'); }; el.addEventListener('pointerup', u); el.addEventListener('pointercancel', u); };
    hold(boost, 'boost'); hold(brake, 'brake');
  }
  update(dt) {
    const k = this.keys; let st = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0), sf = (k.KeyE ? 1 : 0) - (k.KeyQ ? 1 : 0), th = k.ArrowUp || k.KeyW ? 1 : 0, br = k.ArrowDown || k.KeyS ? 1 : 0, bo = !!(k.Space || k.ShiftLeft || k.ShiftRight), analog = false;
    let gp = null; try { gp = [...(navigator.getGamepads?.() ?? [])].find(g => g && g.connected && g.mapping === 'standard') || null; } catch { }
    this.pad = gp; this.padHit = {};
    if (gp) {
      const dz = v => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88), b = gp.buttons.map(x => x.pressed), ax = dz(gp.axes[0] ?? 0), rx = dz(gp.axes[2] ?? 0);
      if (ax) { st = clamp(st + Math.sign(ax) * Math.pow(Math.abs(ax), 1.5), -1, 1); analog = true; } if (rx) sf = clamp(sf + rx, -1, 1);
      th = Math.max(th, gp.buttons[7]?.value ?? 0); br = Math.max(br, gp.buttons[6]?.value ?? 0); bo = bo || b[0] || b[5]; sf += (b[15] ? 1 : 0) - (b[14] ? 1 : 0);
      if (b.some(Boolean) || ax || rx) this.lastDevice = 'pad'; b.forEach((v, i) => { if (v && !this.prevB[i]) this.padHit[i] = true; }); this.prevB = b;
    }
    const T = this.touch; if (T.on && this.lastDevice !== 'pad' && this.lastDevice !== 'keys') { st = clamp(st + Math.sign(T.x) * Math.pow(Math.abs(T.x), 1.4), -1, 1); analog = true; bo = bo || T.boost; br = Math.max(br, T.brake ? 1 : 0); th = Math.max(th, br ? 0 : 1); }
    this.steer = analog ? damp(this.steer, st, 16, dt) : damp(this.steer, st, st ? 7.5 : 11, dt); this.strafe = damp(this.strafe, clamp(sf, -1, 1), 9, dt);
    this.thrust = damp(this.thrust, th, 8, dt); this.brake = damp(this.brake, br, 10, dt); this.boost = bo; this.vert = damp(this.vert ?? 0, (k.ArrowUp || k.KeyW ? 1 : 0) - (k.ArrowDown || k.KeyS ? 1 : 0) - (gp ? (gp.axes[1] ?? 0) : 0) - (T.on ? T.y : 0), 7, dt);
  }
  took(code) { const v = this.hit[code]; this.hit[code] = false; return !!v; }
  padTook(i) { return !!this.padHit?.[i]; }
  flush() { this.hit = {}; }
  rumble(s, w, ms) { try { this.pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(s, 0, 1), weakMagnitude: clamp(w, 0, 1) }); } catch { } }
}
