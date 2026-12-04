// The always-on parts while the learner walks: what is left to find (the pack's progress mode), the "Checked off" banner,
// the Menu button, and the one-time walking hint. Listens to the engine bus and the flow; draws nothing of its own state.
import { CHECK, esc } from './icons.js';

export function createHudUI({ engine, flow, labels, root = document.body }) {
  const { bus, progress, reading } = engine;
  const mode = progress.mode;
  let readerOpen = false, fresh = null, freshTimer = 0, toastTimer = 0, toast = null;

  // ---------------------------------------------------------------- progress
  const wrap = Object.assign(document.createElement('div'), { className: 'ui hudwrap', hidden: true });
  root.append(wrap);
  function render() {
    const { done, total } = progress.state();
    if (!total || mode === 'map') { wrap.innerHTML = ''; return; }   // map mode: the map screen shows progress
    if (mode === 'checklist') {
      const used = new Set(progress.used);
      wrap.innerHTML = `<aside class="hud" aria-label="Progress"><div class="top"><h2>Your list</h2><span class="n">${done} of ${total}</span></div><ul>`
        + progress.required.map((id) => {
          const d = used.has(id);
          return `<li class="${d ? 'done' : ''}${d && id === fresh ? ' fresh' : ''}"><span class="tick">${d ? CHECK : ''}</span><span>${esc(labels.task(id))}${d ? '<span class="sr"> (done)</span>' : ''}</span></li>`;
        }).join('') + '</ul></aside>';
    } else {
      const next = progress.remaining[0];
      const hint = mode === 'hints' && next ? progress.hints[next] : '';
      wrap.innerHTML = `<aside class="hud pill" aria-label="Progress"><b>${done} of ${total}</b> found</aside>` + (hint ? `<p class="hint">${esc(hint)}</p>` : '');
    }
  }
  render();

  // ---------------------------------------------------------------- "Checked off"
  bus.on('progress', (e) => {
    fresh = e.id; render();
    clearTimeout(freshTimer); freshTimer = setTimeout(() => { fresh = null; render(); }, 3200);
    // map mode counts rooms: a person checks off with a count of the people in their room
    let n = `${e.done} of ${e.total}`;
    if (mode === 'map') {
      const room = labels.person(e.id)?.post?.room, inRoom = room ? progress.roomPeople(room) : [];
      n = inRoom.length > 1 ? `${inRoom.filter((id) => progress.used.includes(id)).length} of ${inRoom.length} here` : '';
    }
    showToast(`<span class="tick on">${CHECK}</span><span><b>Checked off</b> ${esc(labels.task(e.id))}</span>${n ? `<span class="n">${n}</span>` : ''}`);
  });
  bus.on('room-done', (e) => {
    showToast(`<span class="tick on">${CHECK}</span><span><b>Checked off</b> ${esc(labels.room(e.id))}</span><span class="n">${e.done} of ${e.total} rooms</span>`);
  });
  bus.on('nag', (e) => {
    const who = e.room ? `Someone in ${esc(labels.room(e.room))} has a question` : `${esc(labels.name(e.id))} has questions`;
    showToast(`<span class="tick on">${CHECK}</span><span><b>One more thing:</b> ${who} for you</span>`);
  });
  // walking into a room that is still to do names who to talk to there (the bubble over their head marks them)
  const BUBBLE = '<svg class="mk" viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 4.5h13a1.5 1.5 0 0 1 1.5 1.5v6.5a1.5 1.5 0 0 1-1.5 1.5H12l-2 2.5-2-2.5H3.5A1.5 1.5 0 0 1 2 12.5V6a1.5 1.5 0 0 1 1.5-1.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  bus.on('room-enter', (e) => {
    if (flow.state !== 'play' || !e.id || progress.roomDone(e.id)) return;
    const lead = engine.markers?.leadOf(e.id);
    if (lead) showToast(`<span class="tick say">${BUBBLE}</span><span>Talk to <b>${esc(labels.name(lead.id))}</b> in ${esc(labels.room(e.id))}</span>`);
  });
  function showToast(html) {
    toast?.remove();
    toast = Object.assign(document.createElement('div'), { className: 'ui toast', innerHTML: html });
    toast.setAttribute('role', 'status');
    root.append(toast);
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast?.remove(); toast = null; }, 3600);
  }
  bus.on('flow', (e) => { if (e.state === 'end' || e.state === 'questions') { toast?.remove(); toast = null; } });
  // the first step names who to talk to first (the lead the floor ring marks)
  let greeted = false;
  bus.on('flow', (e) => {
    if (e.state !== 'play' || greeted) return;
    greeted = true;
    const lead = engine.markers?.next, room = lead?.post?.room;
    if (lead && room && !progress.roomDone(room)) setTimeout(() => showToast(`<span class="tick say">${BUBBLE}</span><span>Talk to <b>${esc(labels.name(lead.id))}</b> in ${esc(labels.room(room))}</span>`), 600);
  });
  const toastSpot = () => root.style.setProperty('--toast-x', readerOpen ? '25%' : '50%');
  for (const ev of ['read-open', 'notebook-open']) bus.on(ev, () => { readerOpen = true; toastSpot(); });
  for (const ev of ['read-close', 'notebook-close']) bus.on(ev, () => { readerOpen = false; toastSpot(); });

  // ---------------------------------------------------------------- Menu button
  const menu = Object.assign(document.createElement('button'), { className: 'ui menu-btn', type: 'button', hidden: true, innerHTML: '<kbd>Q</kbd>Menu' });
  menu.addEventListener('click', () => { menu.blur(); flow.openMenu(); });
  // the top left row: Menu, and the Map button in map packs (src/ui/map.js)
  const row = Object.assign(document.createElement('div'), { className: 'ui top-btns' });
  row.append(menu); root.append(row);
  // the Notebook button, so the notebook is never a hidden key (Tyler, 2026-12-04: "nothing at all that tells us about
  // the Notebook. I forgot its even a thing"). Added after the Map button (made right after this), so the row reads
  // Menu, Map, Notebook.
  const pack = engine.pack ?? {};
  const hasNotebook = (pack.readables?.items ?? []).length || Object.values(pack.rooms ?? {}).some((r) => r.summary);
  if (hasNotebook) {
    const nb = Object.assign(document.createElement('button'), { className: 'ui menu-btn', type: 'button', hidden: true, innerHTML: '<kbd>N</kbd>Notebook' });
    nb.addEventListener('click', () => { nb.blur(); engine.reading?.openNotebook(); });
    queueMicrotask(() => row.append(nb));
    (function frame() { nb.hidden = !(flow.state === 'play' && !engine.locked); requestAnimationFrame(frame); })();
  }

  // ---------------------------------------------------------------- walking hint: until the first step or drag
  // the way to move that the setting gives: click to walk (the default), or mouse look
  const walk = Object.assign(document.createElement('div'), { className: 'ui hint-walk', hidden: true });
  // a touch screen with no mouse (a phone) has no keys to name: one line, a tap walks there
  const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
  const hintText = () => (walk.innerHTML = touch ? '<span><kbd>Tap</kbd>Walk there</span>' : engine.settings?.mouseLook
    ? '<span><kbd>Click</kbd>Look around</span><span><kbd>WASD</kbd>Walk</span>'
    : '<span><kbd>Click</kbd>Walk there</span><span><kbd>W</kbd><kbd>S</kbd>Walk</span><span><kbd>A</kbd><kbd>D</kbd>Turn</span>');
  hintText(); bus.on('settings', hintText);
  root.append(walk);
  let moved = false;
  const moveKey = /^(KeyW|KeyA|KeyS|KeyD|Arrow(Up|Down|Left|Right))$/;
  const moves = () => {
    if (moved || flow.state !== 'play') return;
    moved = true; walk.classList.add('gone');
    setTimeout(() => (walk.hidden = true), 700);
  };
  addEventListener('keydown', (e) => { if (moveKey.test(e.code)) moves(); });
  engine.dom.addEventListener('pointerup', () => { if (!engine.settings?.mouseLook) moves(); });
  bus.on('pointerlock', ({ locked }) => { if (locked) moves(); });

  (function frame() {
    const state = flow.state;
    const playing = state === 'play' || state === 'menu' || state === 'help';
    wrap.hidden = !playing || readerOpen;
    menu.hidden = !(state === 'play' && !engine.locked);
    walk.hidden = moved && walk.classList.contains('gone') ? walk.hidden : !(state === 'play' && !engine.locked) && !moved;
    if (!moved && state === 'play') walk.hidden = engine.locked;
    requestAnimationFrame(frame);
  })();
  return { render };
}
