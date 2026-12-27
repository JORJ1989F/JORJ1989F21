// INFALL. Produced by Jack Orville Rose Jr.
// The flow of the game: title, the fall, six stages, results; plus menus, read-outs and settings.
import * as THREE from 'three';
import { clamp, damp, fmtTime, lerp, ordinal, sat, smooth, V3 } from './util.js';
import { Engine, U } from './engine.js';
import { SkyBaker } from './sky.js';
import { World } from './world.js';
import { Race, KMH, TOP } from './race.js';
import { Intro, SPACE_SKY, LINES, FALL } from './intro.js';
import { STAGES, RIVALS } from './stages.js';
import { UNIVERSES } from './dlc/index.js';
import { CHASSIS, LIVERIES } from './ship.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { Track } from './track.js';

const ORIGIN = { id: 'origin', name: 'The Far Side', rule: 'Where the fall first drops you. Six stages, ending at the Horizon.', areas: STAGES }, UNI = [ORIGIN, ...UNIVERSES], ALL = UNI.flatMap(u => u.areas), first = u => ALL.indexOf(UNI[u].areas[0]);
const $ = id => document.getElementById(id), show = (id, on) => ($(id).hidden = !on);
const SCREENS = ['pick', 'fail', 'title', 'stages', 'hangar', 'settings', 'controls', 'load', 'film', 'hud', 'pause', 'result'];
const tidy = o => { try { localStorage.setItem('infall', JSON.stringify(o)); } catch { } };
const saved = (() => { try { return JSON.parse(localStorage.getItem('infall')) || {}; } catch { return {}; } })();
const S = { res: 'auto', qual: 'auto', pace: 1, assist: .5, fx: .8, music: .55, blur: true, shake: true, fps: false, ship: 'pilgrim', paint: 0, cam: 0, run: null, best: {}, ...saved };
const save = () => tidy(S);

const canvas = $('view'); let engine, why = '';
canvas.addEventListener('webglcontextcreationerror', e => { why = e.statusMessage || why; });
const stop = () => new Promise(() => { }), wait = ms => new Promise(r => setTimeout(r, ms));
const RESTART = ['Close every browser window, then open the browser again. In Chrome or Edge you can also type chrome://restart in the address bar.', 'If it still will not start, open the browser\u2019s Settings, choose System, and switch on graphics (or hardware) acceleration.', 'Come back here and press Try again.'];
function fail(head, text, steps, raw) {
  SCREENS.forEach(x => show(x, x === 'fail')); $('failHead').textContent = head; $('failWhy').textContent = text; $('failSteps').hidden = !steps; $('failSteps').innerHTML = (steps ?? []).map(x => `<li>${x}</li>`).join(''); $('failRaw').textContent = raw ? 'Details: ' + raw : ''; window.infall ??= {};
}
// The graphics process can take a moment to come back after trouble elsewhere, so ask more than once.
for (let i = 0; !engine && i < 5; i++) { for (const p of ['default', 'low-power', 'high-performance']) { try { engine = new Engine(canvas, p); break; } catch { } } if (!engine) await wait(700); }
if (!engine) {
  const off = /disabled|0xffff/i.test(why); fail(off ? 'Your browser has turned 3D graphics off' : 'This browser has no 3D graphics', off ? 'It does this for every site after its graphics process has had trouble, and it stays off until the browser is restarted.' : 'Infall needs WebGL 2. A current Chrome, Edge, Firefox or Safari has it.', RESTART, why); await stop();
}

const TIERS = [{ samples: 0, blur: 0, shafts: false, shadow: 1024, level: 0 }, { samples: 4, blur: 6, shafts: true, shadow: 2048, level: 1 }, { samples: 4, blur: 10, shafts: true, shadow: 2048, level: 2 }, { samples: 4, blur: 14, shafts: true, shadow: 4096, level: 3 }];
const PICKS = [['Quick', 'Phones, older laptops, Intel graphics.', 'auto'], ['Balanced', 'Most laptops and new phones.', 'auto'], ['High', 'A gaming laptop or desktop.', 'auto'], ['4K Ultra', 'A strong graphics card. Draws 3840 × 2160.', '2160']];
function guessTier() {
  const g = engine.renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'), n = (x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)) + ''; const mob = /Mobi|Android|iPhone|iPad/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
  if (/swiftshader|llvmpipe|software|basic render/i.test(n)) return 0; if (mob) return /Apple|Adreno \(TM\) [78]|Mali-G7[1-9]|Immortalis/i.test(n) ? 1 : 0; if (/RTX|RX [5-9]\d{3}|Apple M\d|Radeon Pro|GTX 1[06]/i.test(n)) return 2; if (/Intel|UHD|Iris|Vega|Radeon\(TM\) Graphics/i.test(n)) return 0; return 1;
}
// If the last visit ended with the graphics card giving up, start on the lightest settings.
const trouble = saved.busy || saved.lost; if (trouble) { S.qual = '0'; S.res = 'auto'; S.picked = true; } S.busy = S.lost = false; tidy(S);
const busy = on => { S.busy = on; save(); }; addEventListener('pagehide', () => { if (S.busy) busy(false); });
const auto = guessTier(), tier = () => TIERS[S.qual === 'auto' || isNaN(+S.qual) ? auto : clamp(+S.qual, 0, 3)]; if (S.qual === 'auto' && S.picked) S.qual = String(auto);
let q = tier(); engine.setQuality(q);

// ---- resolution: real rendered pixels, up to 3840 across ----
let scale = .5, slow = 0, quick = 0, hold = 0, topped = false; const STEPS = [.4, .5, .6, .72, .85, 1]; // starts small and climbs once the card shows it can
function fit() {
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), a = w / h; let H;
  if (S.res === 'auto') { const d = Math.min(devicePixelRatio || 1, q.level === 0 ? 1 : 2); let W = Math.min(w * d, 3840); H = Math.min(W / a, 2160) * scale; } else H = +S.res;
  let W = H * a; if (W > 3840) { W = 3840; H = W / a; } engine.resize(W, H); for (const c of [intro?.cam, race?.cam]) if (c) { c.aspect = a; c.updateProjectionMatrix(); }
}
function pace(dt) { // auto mode trades pixels for a steady frame rate
  if (S.res !== 'auto' || paused || !['race', 'fall', 'throat', 'title'].includes(mode)) return; hold -= dt; if (dt > .021) { slow += dt; quick = 0; } else { slow = Math.max(0, slow - dt * .5); quick += dt; }
  const i = STEPS.indexOf(STEPS.reduce((a, b) => (Math.abs(b - scale) < Math.abs(a - scale) ? b : a))); if (slow > 1.1 && i > 0) { scale = STEPS[i - 1]; slow = 0; quick = 0; hold = 25; topped = true; fit(); } else if (quick > (topped ? 9 : 1.6) && hold < 0 && i < STEPS.length - 1) { scale = STEPS[i + 1]; quick = 0; hold = topped ? 6 : 0; fit(); }
}

const input = new Input(), audio = new Audio(); audio.vol.fx = S.fx; audio.vol.music = S.music; input.bindTouch($('pad'), $('knob'), $('tBoost'), $('tBrake'));
let tex, baker, spaceSky, intro, world = null, race = null, mode = 'boot', paused = false, stageNo = 0, trial = false, single = false, t = 0, last = 0, raf = 0, backTo = 'title', taken = [], fade = 0;

const only = (...ids) => SCREENS.forEach(s => show(s, ids.includes(s)));
const frame = () => new Promise(r => { const c = new MessageChannel(); requestAnimationFrame(() => { c.port1.onmessage = r; c.port2.postMessage(0); }); setTimeout(r, 120); });
const bar = f => ($('bar').firstChild.style.width = (f * 100).toFixed(1) + '%');
const focusFirst = id => { if (input.lastDevice === 'keys' || input.lastDevice === 'pad') $(id).querySelector('button:not([hidden])')?.focus({ preventScroll: true }); };

async function boot() {
  await Promise.all(['500', '600', '700', '800'].map(w => document.fonts?.load?.(w + ' 40px "Saira Condensed"').catch(() => { }))); 
  if (!S.picked) { // nothing heavy runs until a level is chosen
    only('pick'); $('pickList').innerHTML = PICKS.map(([n, d], i) => `<button data-i="${i}"><b>${n}</b><span>${d}</span>${i === auto ? '<em>Suggested for this device</em>' : ''}</button>`).join('');
    await new Promise(r => $('pickList').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.i; S.qual = String(i); S.res = PICKS[i][2]; S.picked = true; save(); audio.start(); r(); })); $('sQual').value = S.qual; $('sRes').value = S.res; only('load');
  }
  q = tier(); engine.setQuality(q); busy(true); if (trouble) $('loadLine').textContent = 'The graphics card had trouble last time, so this start uses Quick graphics. You can raise it again in Settings.';
  await engine.readyPost(); bar(.05);
  tex = await World.textures(engine, q, async f => { bar(.05 + f * .25); await frame(); });
  baker = new SkyBaker(engine); spaceSky = await baker.bake(SPACE_SKY, [512, 768, 1024, 1536][q.level], async f => { bar(.3 + f * .55); await frame(); });
  intro = new Intro(engine, spaceSky, tex, audio, input, q); intro.setShip(S.ship, S.paint, tex); fit(); await intro.ready(); bar(.96); await frame(); title(); last = performance.now(); loop(last); setTimeout(() => { if (mode === 'title') busy(false); }, 3000);
}

function title() {
  dropRace(); if (world) { world.dispose(); world = null; } mode = 'title'; paused = false; intro.begin('title'); intro.apply(); only('title'); audio.quiet(); audio.music('drift'); const r = S.run, ru = r && UNI.find(u => u.id === (r.uni ?? 'origin')); if (r && !ru?.areas[r.stage]) S.run = null; $('bCont').hidden = !S.run; if (S.run) $('bCont').textContent = `Continue: ${ru.areas[r.stage].name}`; focusFirst('title');
}
function dropRace() { if (race) { race.dispose(); race = null; } }

async function loadStage(i, line) {
  const s = ALL[i]; mode = 'load'; stageNo = i; only('load'); busy(true); $('loadPlace').textContent = s.place; $('loadName').textContent = s.name; $('loadLine').textContent = line ?? s.line; bar(0); audio.quiet(); await frame();
  dropRace(); if (world?.stage !== s) { world?.dispose(); q = tier(); engine.setQuality(q); world = await new World(engine, baker, s, q).load(tex, async f => { bar(f); await frame(); }); }
  world.apply(); bar(1);
}
function makeRace() {
  dropRace(); const s = ALL[stageNo], alive = single ? RIVALS.map((_, i) => i) : S.run.alive;
  race = new Race(world, tex, audio, input, { ship: S.ship, paint: S.paint, rivals: alive, pace: S.pace, assist: S.assist, shake: S.shake, cam: S.cam, laps: trial ? 99 : s.laps, cut: single ? 4 : s.cut, solo: trial });
  race.onFinish = finish; race.onLap = (n, tm) => { const b = S.best[s.id]; if (!b || tm < b) { S.best[s.id] = tm; save(); if (b) race.say('Best lap', 1.4); } }; race.cam.aspect = innerWidth / innerHeight; drawMapBase();
}
async function warm() { // compile, then draw once behind the loading screen so the first real frame does not hitch
  await engine.compile(world.scene, race.cam); await engine.sync();
  world.tick(.001, race); race.tour(.1); race.step(.001); race.dress(.001); world.focusSun(race.cam.position, V3(0, 0, 1)); world.weather.update(.001, V3()); fit(); engine.render(world.scene, race.cam); await engine.sync(); await frame(); engine.cut(); setTimeout(() => { if (S.busy && mode !== 'load') busy(false); }, 4000);
}

const guard = f => async (...a) => { try { await f(...a); } catch (e) { console.error(e); mode = 'boot'; if (!engine.renderer.getContext().isContextLost()) fail('This stage did not load', 'Try again. If it happens twice, choose a lower Detail in Settings.', null, e.message); } };
const runAreas = () => UNI.find(u => u.id === (S.run?.uni ?? runUni)).areas; let runUni = 'origin';
const startRun = guard(async (fresh, uni = 'origin') => {
  single = trial = false; audio.start(); if (fresh) S.run = { uni, stage: 0, alive: RIVALS.map((_, i) => i) }; runUni = S.run.uni ?? 'origin'; save();
  const fall = fresh && uni === 'origin'; await loadStage(ALL.indexOf(runAreas()[S.run.stage]), fall ? 'Long-range survey, day 211. Something is out there that the charts do not show.' : null); makeRace(); await warm();
  if (fall) { mode = 'fall'; intro.setShip(S.ship, S.paint, tex); await intro.ready(); intro.begin('fall'); intro.apply(); only('film'); show('card', false); show('skip', true); $('say').textContent = ''; t = 0; input.flush(); $('skip').blur(); } else tour();
});
const startSingle = guard(async i => { single = true; audio.start(); await loadStage(i); makeRace(); await warm(); tour(); });
function tour() {
  mode = 'tour'; t = 0; world.apply(); engine.post.dark = 1; engine.post.flash = fade > .5 ? 1 : 0; engine.post.aberr = 0; engine.post.warp = 0; engine.cut(); only('film'); show('card', true); show('skip', true); $('range').textContent = ''; $('say').textContent = ''; const s = ALL[stageNo]; $('cardNo').textContent = single ? (s.uni ? UNI.find(u => u.id === s.uni).name + '. ' : '') + s.place : `${s.uni ? UNI.find(u => u.id === s.uni).name + ', area' : 'Stage'} ${runAreas().indexOf(s) + 1} of ${runAreas().length}. ${s.place}`; $('cardName').textContent = s.name; $('cardLine').textContent = s.line; world.lamps(0); audio.quiet(); audio.music('drift'); input.flush();
}
function grid() { mode = 'grid'; t = 0; race.snapCam(); race.chase(.016, true); engine.cut(); engine.post.dark = 0; only('hud'); touchUI(); $('hud').classList.remove('danger'); beepN = 4; audio.music('off'); race.say(trial ? 'Time trial' : `Finish in the top ${race.cutAt}`, 1.7); }
let beepN = 4;

function finish() {
  const m = race.me; race.over = true; mode = 'finish'; t = 0; audio.music('drift'); race.rank(); const lost = m.pos > race.cutAt; race.say(lost ? 'Not enough' : ordinal(m.pos), 2.6, lost);
}
function endOrder() { // rivals still on the road are placed by where they are now
  race.rank(); const o = race.order, me = race.me; return o.map((c, i) => ({ c, pos: i + 1, time: c.done || race.time + (race.laps * race.L - c.d) / Math.max(120, c.v), out: i + 1 > race.cutAt }));
}
function swallow() { taken = endOrder().filter(r => r.out).map(r => r.c); if (taken.includes(race.me)) taken = [race.me, ...taken.filter(c => c !== race.me)]; if (!taken.length) return results(); mode = 'swallow'; t = 0; only(); audio.quiet(); audio.swallow(); engine.cut(); }
function results() {
  mode = 'result'; only('result'); audio.quiet(); const rows = endOrder(), me = rows.find(r => r.c.me), list = single ? [] : runAreas(), at = list.indexOf(ALL[stageNo]), last = at === list.length - 1, live = !me.out; let body = '';
  rows.forEach((r, i) => { if (r.out && !rows[i - 1]?.out) body += `<tr class="cutrow"><td colspan="3">Below this line, back into the Horizon</td></tr>`; body += `<tr class="${r.c.me ? 'me' : ''} ${r.out ? 'out' : ''}"><td>${r.pos}</td><td>${r.c.name}</td><td>${i ? '+' + (r.time - rows[0].time).toFixed(2) : fmtTime(r.time)}</td></tr>`; }); $('rRows').innerHTML = body;
  if (single) { $('rHead').textContent = live ? `${ordinal(me.pos)} place` : 'Fed to the Horizon'; $('rLead').textContent = `Best lap ${fmtTime(race.me.best)}. Track record ${fmtTime(S.best[ALL[stageNo].id])}.`; $('rNext').hidden = true; $('rAgain').hidden = false; }
  else if (!live) { $('rHead').textContent = 'You went back in'; $('rLead').textContent = `Finish in the top ${race.cutAt} to survive this stage. The run is still yours: try it again.`; $('rNext').hidden = true; $('rAgain').hidden = false; $('rAgain').textContent = 'Try again'; }
  else {
    const gone = rows.filter(r => r.out).map(r => r.c.name); S.run.alive = rows.filter(r => !r.out && !r.c.me).map(r => r.c.idx).sort((a, b) => a - b);
    if (last) { $('rHead').textContent = runUni === 'origin' ? 'You got out' : 'You survived it all'; $('rLead').textContent = (runUni === 'origin' ? 'The Horizon closed behind you, and the stars ahead are ones you know.' : `${UNI.find(u => u.id === runUni).name} is behind you.`) + ` Best lap ${fmtTime(race.me.best)}.`; $('rNext').hidden = true; $('rAgain').hidden = false; $('rAgain').textContent = 'Race it again'; S.done = true; S.run = null; }
    else { $('rHead').textContent = `${ordinal(me.pos)}. You survive`; $('rLead').textContent = `${gone.join(' and ')} ${gone.length > 1 ? 'are' : 'is'} gone. ${S.run.alive.length + 1} ships go on to ${list[at + 1].name}.`; $('rNext').hidden = false; $('rAgain').hidden = true; S.run.stage = at + 1; }
    save();
  }
  if (single) $('rAgain').textContent = 'Race again'; focusFirst('result');
}

// ---- pause and menus ----
function pause(on) { if (on === paused) return; if (on && !['grid', 'race', 'fall', 'throat'].includes(mode)) return; paused = on; if (on) { only('pause'); audio.quiet(); audio.ctx?.suspend?.(); focusFirst('pause'); } else { only(mode === 'race' || mode === 'grid' ? 'hud' : 'film'); touchUI(); audio.ctx?.resume?.(); document.activeElement?.blur(); } input.flush(); }
const back = () => { save(); if (backTo === 'pause') { only('pause'); focusFirst('pause'); } else { intro.mode = 'title'; only('title'); focusFirst('title'); } };
const open = (id, from) => { backTo = from; only(id); focusFirst(id); };
const click = (id, f) => $(id).addEventListener('click', () => { audio.start(); audio.ui(); f(); });
click('bStart', () => startRun(true)); click('bCont', () => startRun(false)); click('bRace', () => { trial = false; stageList(); open('stages', 'title'); }); click('bHangar', () => { intro.mode = 'hangar'; hangar(); open('hangar', 'title'); }); click('bCtl', () => open('controls', 'title')); click('bSet', () => open('settings', 'title'));
const full = async () => { try { document.fullscreenElement ? await document.exitFullscreen() : await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { $('bFull').textContent = 'Full screen is blocked here'; } };
click('bFull', full); addEventListener('keydown', e => { if (e.code === 'KeyF' && !e.repeat) full(); });
click('pGo', () => pause(false)); click('pSet', () => open('settings', 'pause')); click('pCtl', () => open('controls', 'pause')); click('pQuit', () => { audio.ctx?.resume?.(); title(); });
click('pRe', () => { paused = false; audio.ctx?.resume?.(); if (mode === 'fall' || mode === 'throat') { intro.begin('fall'); intro.apply(); mode = 'fall'; only('film'); } else { makeRace(); world.apply(); grid(); } });
click('bPause', () => pause(true)); click('skip', skip); click('rQuit', title); click('rNext', () => startRun(false)); click('rAgain', async () => { if (!single && !S.run) { const l = UNI.find(u => u.id === runUni).areas; S.run = { uni: runUni, stage: l.length - 1, alive: [0] }; } world.apply(); makeRace(); await warm(); grid(); });
document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => { audio.ui(); back(); }));
click('mRace', () => { trial = false; stageList(); }); click('mTime', () => { trial = true; stageList(); }); const seg = () => { $('mRace').setAttribute('aria-pressed', !trial); $('mTime').setAttribute('aria-pressed', trial); };
function skip() { if (mode === 'fall') { mode = 'throat'; intro.begin('throat'); } else if (mode === 'throat') arrive(); else if (mode === 'tour') grid(); }
function arrive() { fade = 1; tour(); }

const shapes = {};
const outline = s => (shapes[s.id] ??= (() => { const c = new THREE.CatmullRomCurve3(s.track.pts.map(p => V3(p[0], 0, p[1])), true, 'centripetal').getPoints(90), xs = c.map(p => p.x), zs = c.map(p => p.z), x0 = Math.min(...xs), z0 = Math.min(...zs), k = Math.min(60 / (Math.max(...xs) - x0), 42 / (Math.max(...zs) - z0)); return 'M' + c.map(p => ((p.x - x0) * k + 2).toFixed(1) + ' ' + ((p.z - z0) * k + 2).toFixed(1)).join('L') + 'Z'; })());
let uniAt = 0;
function stageList() { // universes first, then the areas of the one chosen
  seg(); show('uniBox', UNI.length > 1); $('uniList').innerHTML = UNI.map((u, i) => `<button data-u="${i}" aria-pressed="${i === uniAt}">${u.name}</button>`).join(''); const u = UNI[uniAt]; $('uniRule').textContent = u.rule; show('uniRun', !trial); $('uniRun').textContent = uniAt ? `Survive all ${u.areas.length}` : 'Survive all 6, with the fall';
  $('stageList').innerHTML = u.areas.map(s => `<button data-i="${ALL.indexOf(s)}"><svg viewBox="0 0 64 46" aria-hidden="true"><path d="${outline(s)}"/></svg><span><b>${s.name}</b><small>${s.place}</small></span><em>${fmtTime(S.best[s.id])}<small>best lap</small></em></button>`).join('');
}
$('stageList').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { audio.start(); audio.ui(); startSingle(+b.dataset.i); } });
$('uniList').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { audio.start(); audio.ui(); uniAt = +b.dataset.u; stageList(); $('uniList').querySelector('[aria-pressed=true]').focus({ preventScroll: true }); } });
$('uniRun').addEventListener('click', () => { audio.ui(); startRun(true, UNI[uniAt].id); });
const css = c => '#' + new THREE.Color(...c).convertLinearToSRGB().getHexString(THREE.LinearSRGBColorSpace);
function hangar() {
  const c = CHASSIS.find(x => x.id === S.ship); $('chList').innerHTML = CHASSIS.map(x => `<button data-id="${x.id}" aria-pressed="${x === c}">${x.name}</button>`).join(''); $('chName').textContent = c.name; $('chNote').textContent = c.note;
  $('stats').innerHTML = [['Top speed', (c.top - .93) / .12], ['Thrust', (c.acc - .86) / .24], ['Turning', (c.turn - .8) / .36], ['Hull', c.hull / 1.5]].map(([n, v]) => `<div>${n}<i style="--v:${clamp(v * 100, 8, 100).toFixed(0)}%"></i></div>`).join('');
  $('paints').innerHTML = LIVERIES.map((l, i) => `<button data-i="${i}" aria-label="${l.name}" title="${l.name}" aria-pressed="${i === S.paint}" style="--a:${css(l.c[0])};--b:${css(l.c[1])}"></button>`).join('');
  $('chList').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { S.ship = b.dataset.id; intro.setShip(S.ship, S.paint, tex); audio.ui(); hangar(); $('chList').querySelector('[aria-pressed=true]').focus(); }));
  $('paints').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { S.paint = +b.dataset.i; intro.ship.paintAs(S.paint); audio.ui(); hangar(); $('paints').querySelector('[aria-pressed=true]').focus(); }));
}
const bind = (id, k, get, set, after) => { const e = $(id); set(e, S[k]); e.addEventListener('input', () => { S[k] = get(e); save(); after?.(S[k]); }); };
const val = [e => e.value, (e, v) => (e.value = v)], num = [e => +e.value, (e, v) => (e.value = v)], chk = [e => e.checked, (e, v) => (e.checked = v)];
bind('sRes', 'res', ...val, () => { fit(); resNote(); }); bind('sQual', 'qual', ...val, () => { if (!world) { q = tier(); engine.setQuality(q); } }); bind('sPace', 'pace', ...num, v => race && (race.opts.pace = v)); bind('sAssist', 'assist', ...num, v => race && (race.opts.assist = v)); bind('sFx', 'fx', ...num, v => audio.setVol('fx', v)); bind('sMu', 'music', ...num, v => audio.setVol('music', v)); bind('sBlur', 'blur', ...chk); bind('sShake', 'shake', ...chk, v => race && (race.opts.shake = v)); bind('sFps', 'fps', ...chk);
const resNote = () => ($('resNote').textContent = `Now drawing ${engine.w} × ${engine.h}`);
function touchUI() { const on = input.lastDevice === 'touch' || matchMedia('(pointer:coarse)').matches; show('touch', on); document.body.classList.toggle('touch', on); if (on) input.touch.on = true, input.lastDevice = 'touch'; }

// ---- read-outs ----
const mc = $('map').getContext('2d'), mb = document.createElement('canvas'); mb.width = mb.height = 356; let mk = null;
function drawMapBase() { const T = world.track, w = T.max.x - T.min.x, h = T.max.z - T.min.z, k = 316 / Math.max(w, h), ox = 178 - (T.min.x + w / 2) * k, oy = 178 - (T.min.z + h / 2) * k; mk = { k, ox, oy }; const x = mb.getContext('2d'); x.clearRect(0, 0, 356, 356); x.lineJoin = 'round'; for (const [lw, c] of [[13, 'rgba(0,0,0,.55)'], [6, '#f4efe6']]) { x.lineWidth = lw; x.strokeStyle = c; x.beginPath(); for (let i = 0; i <= T.n; i += 6) { const j = (i % T.n) * 3; x[i ? 'lineTo' : 'moveTo'](T.P[j] * k + ox, T.P[j + 2] * k + oy); } x.closePath(); x.stroke(); } }
let hudT = 0, fpsA = 16; const set = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
function hud(dt) {
  const m = race.me; set('kmh', Math.round(m.v * KMH).toString()); $('gE').lastElementChild.style.setProperty('--v', m.energy.toFixed(3)); $('gH').lastElementChild.style.setProperty('--v', Math.max(0, m.hull).toFixed(3)); $('gH').classList.toggle('low', m.hull < .35); $('gE').classList.toggle('fill', m.charging); set('tNow', fmtTime(trial ? race.time - m.lapStart : race.time));
  const M = race.msgs[0], e = $('msg'); if (M) { if (!M.on) { M.on = 1; e.textContent = M.text; e.classList.toggle('bad', M.bad); e.classList.add('on'); } M.t -= dt; if (M.t <= 0) { race.msgs.shift(); e.classList.remove('on'); } }
  hudT -= dt; if (hudT > 0) return; hudT = .1; const danger = !trial && m.pos > race.cutAt && race.time > 4;
  $('pos').style.visibility = trial ? 'hidden' : ''; set('pN', '' + m.pos); set('pOf', 'of ' + race.count); set('cut', danger ? 'In the cut' : `Top ${race.cutAt} survive`); $('hud').classList.toggle('danger', danger); set('lap', trial ? `Best ${fmtTime(S.best[world.stage.id])}` : `Lap ${clamp(Math.floor(m.d / race.L) + 1, 1, race.laps)} of ${race.laps}`);
  const o = race.order, i = o.indexOf(m), a = clamp(i - 2, 0, Math.max(0, o.length - 5)); $('near').innerHTML = trial ? '' : o.slice(a, a + 5).map(c => `<li class="${c.me ? 'me' : ''} ${c.pos > race.cutAt ? 'out' : ''}"><span>${c.pos}</span><span>${c.name}</span><span>${c.me ? '' : (c.d > m.d ? '−' : '+') + (Math.abs(c.d - m.d) / Math.max(90, m.v)).toFixed(1)}</span></li>`).join('');
  mc.clearRect(0, 0, 356, 356); mc.drawImage(mb, 0, 0); for (const c of [...o].reverse()) { mc.beginPath(); mc.arc(c.w.x * mk.k + mk.ox, c.w.z * mk.k + mk.oy, c.me ? 12 : 7.5, 0, 7); mc.fillStyle = c.me ? '#ff5a36' : '#fff'; mc.fill(); mc.lineWidth = 3; mc.strokeStyle = '#000'; mc.stroke(); }
  show('fps', S.fps); if (S.fps) set('fps', `${Math.round(1000 / fpsA)} fps at ${engine.w} × ${engine.h}`);
}

// ---- one frame ----
function tick(dt) {
  t += dt; input.update(dt); const P = engine.post; P.blur = S.blur && q.blur ? clamp(.0125 / Math.max(dt, .004), .3, 1.6) : 0;
  if (input.took('Escape') || input.took('KeyP') || input.padTook(9)) { if (!$('settings').hidden || !$('controls').hidden || !$('stages').hidden || !$('hangar').hidden) back(); else pause(!paused); } if (input.took('KeyC') || input.padTook(3)) { S.cam = (S.cam + 1) % 3; if (race) { race.camMode = S.cam; engine.cut(); } save(); }
  const sk = input.took('Enter') || input.padTook(0) || (mode === 'tour' && input.took('Space')); if (sk && ['fall', 'throat', 'tour'].includes(mode) && !paused && t > .4 && document.activeElement !== $('skip')) skip(); padNav();
  audio.tick(race ? sat(.35 + .5 * race.me.v / TOP + (race.me.boosting ? .3 : 0)) : .4); if (paused) return draw();
  if (mode === 'title') { intro.update(dt); intro.render(); return; }
  if (mode === 'fall' || mode === 'throat') {
    const on = intro.update(dt); if (mode === 'fall') { const L = LINES.filter(l => intro.t > l[0]).pop(); set('say', L ? L[1] : ''); set('range', `Range ${(intro.range * 29.5).toFixed(0)} km`); } else { set('say', intro.t < 4 ? 'Hold the centre.' : ''); set('range', ''); }
    if (!on) { if (mode === 'fall') { mode = 'throat'; intro.begin('throat'); } else return arrive(); } intro.render(); return;
  }
  if (!race) return; const cam = race.cam; let vel = V3();
  if (mode === 'tour') { race.step(dt); const on = race.tour(t); if ((t > 3.6 && t - dt <= 3.6) || (t > 6.6 && t - dt <= 6.6)) engine.cut(); P.dark = 1 - smooth(0, .5, t); fade = Math.max(0, fade - dt * .5); P.flash = fade * fade; if (fade > 0) P.dark = 0; if (!on) grid(); }
  else if (mode === 'grid') { race.step(dt); vel = race.chase(dt); P.flash = 0; const n = Math.ceil(3.9 - t); if (t > 1.9 - 1 && n < beepN && n > 0 && n < 4) { beepN = n; world.lamps(4 - n); audio.beep(false); race.msgs.length = 0; race.say('' + n, .7); } audio.engine(.06 + .3 * input.thrust, input.thrust * .7, 0); if (t > 3.9) { world.lamps(3, true); audio.beep(true); race.msgs.length = 0; race.say('Go', .9); race.live = true; mode = 'race'; t = 0; if (input.thrust > .5) race.me.v = 26; audio.music('race'); } hud(dt); }
  else if (mode === 'race' || mode === 'finish') { race.step(dt); if (race.over) race.auto = true; vel = race.chase(dt); const m = race.me, sp = m.v / TOP; audio.engine(sp, m.th, m.boosting ? 1 : m.padT > 0 ? .4 : 0, m.wreck ? .2 : 1); audio.scrape(m.scrape > .5 ? sp : 0); P.aberr = sp * sp * .012 + (m.boosting ? .02 : 0) + (m.hull < .3 ? .04 : 0); P.vig = .30 + (m.hull < .3 ? .14 * (1 + Math.sin(t * 7)) : 0); hud(dt); if (mode === 'finish' && t > 3.2) swallow(); }
  else if (mode === 'swallow') { race.auto = true; const keep = race.cars; race.cars = keep.filter(c => !taken.includes(c)); race.step(dt); race.cars = keep; race.take(taken, t, dt); P.aberr = 0; if (t > 4.2) results(); }
  else if (mode === 'result') { race.auto = true; const keep = race.cars; race.cars = keep.filter(c => !taken.includes(c)); race.step(dt); race.cars = keep; const c = taken.includes(race.me) ? race.order[0] : race.me, a = t * .16; cam.position.copy(c.w).addScaledVector(c.fwd, Math.cos(a) * 15).addScaledVector(V3().crossVectors(c.fwd, c.up), Math.sin(a) * 13 + 2).addScaledVector(c.up, 3.6); cam.up.copy(c.up); cam.lookAt(c.w); cam.fov = 58; cam.updateProjectionMatrix(); P.aberr = 0; vel = c.fwd.clone().multiplyScalar(c.v); }
  race?.dress(dt); if (!race) return; world.tick(dt, race); const f = V3(0, 0, -1).applyQuaternion(cam.quaternion); world.focusSun(mode === 'race' || mode === 'grid' ? race.me.w : cam.position, f); world.weather.update(dt, mode === 'race' || mode === 'finish' || mode === 'result' ? vel : V3()); draw();
}
function draw() { if (mode === 'fall' || mode === 'throat' || mode === 'title') intro.render(); else if (race && world) engine.render(world.scene, race.cam); }
function padNav() { if (!input.pad) return; const up = input.padTook(12), dn = input.padTook(13); const v = [...document.querySelectorAll('.ui:not([hidden]) button')].filter(b => b.offsetParent && b.id !== 'bPause'); if (!v.length || !$('hud').hidden || !$('film').hidden) return; const i = v.indexOf(document.activeElement); if (up || dn) v[(i + (dn ? 1 : -1) + v.length) % v.length].focus(); if (input.padTook(0)) document.activeElement?.click?.(); if (input.padTook(1)) document.querySelector('.ui:not([hidden]) [data-back]')?.click(); }
function loop(now) { raf = requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; const dt = clamp(raw, .001, .05); U.uTime.value = (U.uTime.value + (paused ? 0 : dt)) % 3600; if (raw < .2) { fpsA = lerp(fpsA, raw * 1000, .05); pace(raw); } if (mode !== 'load' && mode !== 'boot') tick(dt); }

let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (intro) fit(); }, 120); }); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); mode = 'boot'; cancelAnimationFrame(raf); audio.quiet(); S.lost = true; S.busy = false; save(); fail('The graphics card stopped responding', 'Infall will use Quick graphics next time so this does not repeat. Press Try again. If the page stays dark after that, restart the browser first.', null); });
window.infall = { engine, S, input, U, get race() { return race; }, get world() { return world; }, get intro() { return intro; }, get mode() { return mode; }, stop: () => cancelAnimationFrame(raf), tick, startSingle, startRun, title, grid, STAGES, ALL, UNI, Track };
boot().catch(e => { console.error(e); if (!engine.renderer.getContext().isContextLost()) fail('Infall could not start', 'Try again, and choose a lighter graphics level if you are asked.', null, e.message); });
