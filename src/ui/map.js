// The map screen (packs with progress.mode "map"): the building itself seen from straight above (the map's `map` shot,
// src/shots.js), with each room's name and status and a marker where the learner stands drawn over it from the map's
// own room data (./map-plan.js). A map with no such shot gets the drawn floor plan instead. It cuts in with the M key,
// the Map button or the menu, and closes with Q, Escape or M. Status never rests on color: see map-plan.js.
import { drawPlan } from './map-plan.js';
import { esc } from './icons.js';

const TICK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9"/></svg>';
// two states only, what is left and what is done (Tyler, 2026-12-04: Not visited, Visited and Checked off "doesnt clearly
// differentiate enough what is still to be done")
const WORD = { todo: 'To do', done: 'Done' };

export function createMapUI({ engine, flow, labels, player, shots, root = document.body }) {
  const { progress, map, pack } = engine;
  if (progress.mode !== 'map' || !map.rooms) return null;
  const ids = Object.keys(map.rooms).filter((id) => pack.rooms?.[id]);
  const names = Object.fromEntries(ids.map((id) => [id, labels.room(id)]));
  const real = !!(shots && map.shots?.map);
  let el = null;

  // the Map button beside the Menu button, for players with no keyboard
  const btn = Object.assign(document.createElement('button'), { className: 'ui menu-btn', type: 'button', hidden: true, innerHTML: '<kbd>M</kbd>Map' });
  btn.addEventListener('click', () => { btn.blur(); flow.openMap(); });
  (root.querySelector('.top-btns') ?? root).append(btn);
  (function frame() { btn.hidden = !(flow.state === 'play' && !engine.locked); requestAnimationFrame(frame); })();

  function state() {
    return Object.fromEntries(ids.map((id) => [id, progress.roomDone(id) ? 'done' : 'todo']));
  }
  function show() {
    el?.remove();
    const st = state();
    const done = ids.filter((id) => st[id] === 'done').length;
    // the room the learner stands in: the small-screen room list tags it "You"
    const here = ids.find((id) => { const [x0, z0, x1, z1] = map.rooms[id].box; return player.x >= x0 && player.x <= x1 && player.z >= z0 && player.z <= z1; });
    el = document.createElement('div');
    el.className = `ui map-screen${real ? ' real' : ''}`;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Map');
    el.innerHTML = `<div class="map-panel"><section class="map-side"><h1 class="display">Map</h1>`
      + `<p class="map-count"><b>${done} of ${ids.length}</b> rooms done</p>`
      + `<div class="map-bar" aria-hidden="true"><span style="width:${(100 * done) / Math.max(1, ids.length)}%"></span></div>`
      + '<ul class="map-key" aria-label="Key">'
      + '<li><svg viewBox="0 0 24 18" aria-hidden="true"><defs><linearGradient id="key-grad-todo"><stop offset="0" stop-color="#ff007f"/><stop offset="1" stop-color="#ff9000"/></linearGradient></defs><rect class="k-todo" x="1.5" y="1.5" width="21" height="15" rx="2"/></svg>To do</li>'
      + '<li><svg viewBox="0 0 24 18" aria-hidden="true"><defs><linearGradient id="key-grad"><stop offset="0" stop-color="#ff007f"/><stop offset="1" stop-color="#ff9000"/></linearGradient></defs><rect class="k-done" x="1.5" y="1.5" width="21" height="15" rx="2"/><path class="k-tick" d="M7.5 9.3l3 3 6-6.6"/></svg>Done</li>'
      + '<li><svg viewBox="0 0 24 18" aria-hidden="true"><circle class="k-you" cx="12" cy="9" r="7.5"/><path class="k-arrow" d="M12 4.2l3.6 8.2-3.6-1.8-3.6 1.8z"/></svg>Where you are</li></ul>'
      + `<ol class="map-rooms" aria-label="Rooms">${ids.map((id, i) => `<li><span class="n">${i + 1}</span><span>${esc(names[id])}${id === here ? '<span class="here">You</span>' : ''}</span><span class="st ${st[id]}">${st[id] === 'done' ? TICK : ''}${WORD[st[id]]}</span></li>`).join('')}</ol>`
      + '<button class="map-close" type="button"><kbd>Q</kbd>Close</button></section>'
      + `<div class="map-plan">${drawPlan(map, { names, state: st, real, player: { x: player.x, z: player.z, heading: player.heading - Math.PI } })}</div></div>`;
    root.append(el);
    el.querySelector('.map-close').addEventListener('click', () => flow.resume());
    if (real) place();
  }
  // The real view: the camera cuts to the shot from above, fitted to the space beside the panel, and the names are
  // laid over the floor where the shot puts it (the plan's own box is the floor plus 0.6 m all round).
  function place() {
    const r = el.querySelector('.map-plan').getBoundingClientRect();
    if (shots.active !== 'map') shots.enter('map');
    shots.fit({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom });
    const [x0, z0, x1, z1] = map.floor.box, pad = 0.6;
    const a = shots.project(x0 - pad, 0, z0 - pad), b = shots.project(x1 + pad, 0, z1 + pad);
    Object.assign(el.querySelector('.plan').style, { left: `${a.x}px`, top: `${a.y}px`, width: `${b.x - a.x}px`, height: `${b.y - a.y}px` });
  }
  engine.bus.on('flow', (e) => { if (e.state === 'map') show(); else { el?.remove(); el = null; } });
  // after the engine's own resize has set the camera to the new window
  addEventListener('resize', () => requestAnimationFrame(() => { if (flow.state === 'map' && el && real) place(); }));
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyM' || e.repeat || e.metaKey || e.ctrlKey) return;
    if (flow.state === 'map') { e.preventDefault(); flow.resume(); }
    else if (flow.state === 'play' && !engine.locked) { e.preventDefault(); flow.openMap(); }
  });
  addEventListener('keydown', (e) => {
    if (flow.state === 'map' && (e.code === 'Escape' || e.code === 'KeyQ')) { e.stopImmediatePropagation(); e.preventDefault(); flow.resume(); }
  }, true);
  return { show };
}
