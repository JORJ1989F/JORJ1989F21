/* Controller map for Force Majeure, read by shared/hubpad.js. The sticks are read by the game itself (js/main.js). Produced by Jack Orville Rose Jr. */
(() => {
  const el = id => document.getElementById(id), up = id => { const e = el(id); return !!e && !e.hidden && e.getClientRects().length > 0; }, click = (...ids) => { const e = ids.map(el).find(q => q && !q.hidden && q.getClientRects().length); if (e) e.click(); return !!e; };
  const key = k => { for (const t of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(t, { key: k, bubbles: true, cancelable: true })); };
  const power = d => { const L = [...el('pow').children], i = L.findIndex(b => b.getAttribute('aria-checked') === 'true'); L[Math.max(0, Math.min(L.length - 1, i + d))].click(); };
  const quit = () => up('sv2') ? click('quit') : key('Escape');
  window.PAD_GAME = {
    keys: () => up('sv2') ? { 9: quit } : up('wat') ? { 0: () => click('wNext'), 1: () => click('wCut'), 2: () => click('wPause'), 3: () => click('wHold'), 4: () => click('wPrev'), 5: () => click('wSpd'), 12: () => key('g'), 13: () => click('wTake'), 9: quit }
      : { 0: () => click('go'), 1: () => click('tReset'), 2: () => key('x'), 3: () => key('g'), 4: () => power(-1), 5: () => power(1), 12: () => click('tSpeed'), 13: () => click('steer', 'tHour'), 14: () => click('tCam'), 15: () => click('tPlace'), 11: () => click('tHide', 'show'), 9: quit },
    help: [['Left stick', 'Move the view'], ['Right stick', 'Look'], ['A', 'Unleash, or next disaster when watching'], ['B', 'Rebuild everything, or a new view'], ['X', 'Surprise me, or pause the show'], ['Y', 'Field guide, or hold the view'], ['LB, RB', 'Power down and up'], ['D-pad', 'Speed, time of day, camera, place'], ['Right stick in', 'Hide the buttons'], ['Survive', 'A jump, X use, RT run'], ['Start', 'Main menu'], ['View + Start', 'Back to the library']]
  };
})();
