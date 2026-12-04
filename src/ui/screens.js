// Whole-screen and panel parts the flow shows: the title card, the menu and Getting around, the end questions, and the end
// screen (name tags on the floor shot, and a small panel). All text is the pack's or fixed engine copy.
import * as THREE from 'three';
import { CHECK, DASH, esc, inline } from './icons.js';
import { saveTakeaway, takeawayRooms } from '../takeaway.js';

export function createScreens({ engine, flow, labels, shots, camera, map, root = document.body }) {
  const { bus, progress, reading } = engine;
  const pack = engine.pack;
  const Q = flow.questions;
  let title = null, modal = null, ask = null, endEls = [], layoutId = 0;
  // a map pack's end shot names its rooms (the teams), not the people in them
  const endRooms = map?.rooms && pack.rooms ? Object.keys(map.rooms).filter((id) => pack.rooms[id]?.name) : [];

  // ---------------------------------------------------------------- title
  function showTitle() {
    title?.remove();
    const why = (pack.why ?? []).map((l, i) => `<p${i === 0 ? ' class="why"' : ''}>${inline(l)}</p>`).join('');
    title = document.createElement('div');
    title.className = 'ui title';
    title.innerHTML = `<div class="title-scrim"></div><div class="lockup" data-part="title"><h1 class="display">${esc(pack.title)}</h1>${why}<button class="go plain" type="button" data-part="press">Start</button></div>`
      + '<button class="sound-toggle" type="button" data-part="sound"></button>';
    root.append(title);
    enterScreen(title);
    const go = title.querySelector('.go');
    go.addEventListener('click', () => flow.start());
    if (engine.sound) engine.sound.mountToggle(title.querySelector('.sound-toggle'));
  }

  // The loading screen in index.html becomes the Enter screen once the title is ready. Browsers play no sound before a
  // click, so this click starts the title music and the title screen is never silent (Tyler, 2026-12-04: "we need a
  // screen before the title screen shows up"). It sits over the title card, with the name in the same place.
  function enterScreen(title) {
    const boot = document.getElementById('boot');
    if (!boot || boot.dataset.ready) return;
    boot.dataset.ready = '1';
    boot.classList.remove('title');   // one title card on the page: the Enter screen is its own screen
    title.hidden = true;              // the title waits under it, so nothing is shown twice
    boot.querySelector('.boot-note')?.insertAdjacentHTML('afterend', '<button class="go plain" type="button" data-part="enter">Enter</button>');
    boot.querySelector('.boot-note')?.remove();
    root.append(boot);
    const key = (e) => {
      if (e.repeat || (e.code !== 'Enter' && e.code !== 'Space')) return;
      e.preventDefault(); e.stopImmediatePropagation(); enter();
    };
    function enter() { removeEventListener('keydown', key, true); boot.remove(); title.hidden = false; }
    boot.addEventListener('click', enter);
    addEventListener('keydown', key, true);
  }

  // ---------------------------------------------------------------- brief
  // After Start, before the first step: the situation, the goal, and what the learner practices. All of it is the
  // pack's but the goal line, which the engine writes from what really ends the run (and what the score counts): one
  // short line under What to do, with no talk of scores (docs/copy-standard.md, section 3).
  let brief = null;
  // The goal: the pack's own line when it has one, else written from what really ends the run.
  function goalLine() {
    if (pack.goal) return inline(pack.goal);
    const rooms = progress.roomIds?.length ?? 0;
    if (rooms) return `Talk to someone in each of the ${rooms} rooms${Q.when === 'room' && Q.total ? ', and answer what they ask you' : ''}.`;
    const n = progress.total;
    return !n ? '' : progress.mode === 'checklist' ? `Finish the ${n} things on your list.` : `Find all ${n} people and things.`;
  }
  // The first move, on its own line beside Begin, so nobody has to dig for it (Tyler, 2026-12-03: "I dont know that I
  // should go talk to the receptionist in the lobby"; 2026-12-04: "buried in useless text"). The pack's line, else the
  // name of the first lead the floor ring marks.
  function firstStep() {
    if (pack.firstStep) return inline(pack.firstStep);
    const first = engine.markers?.next;
    return first?.post?.room ? `Start with ${esc(labels.name(first.id))}.` : '';
  }
  function showBrief() {
    brief?.remove();
    const objs = (flow.objectives?.list ?? []).filter((o) => o.move);
    const goal = goalLine(), first = firstStep();
    brief = document.createElement('div');
    brief.className = 'ui scrim brief-scrim';
    // Four parts, each under its own heading, in two columns on a wide screen (Tyler, 2026-12-04: "shoving too much
    // shit into a small square ... no headings for any sections"). The click rows only: the keys are behind All controls.
    const moves = keyRows().filter(([k]) => !k);
    // the notebook gets its own line, so nobody forgets it is there (Tyler, 2026-12-04)
    if (hasNotebook()) moves.push(['', `${matchMedia('(hover: none) and (pointer: coarse)').matches ? 'Tap' : 'Use'} the Notebook button at the top left to reread what each team does and when to call them.`]);
    const part = (h, html) => `<section class="part"><h2>${h}</h2>${html}</section>`;
    brief.innerHTML = `<section class="reader brief" role="dialog" aria-label="Before you start" data-part="brief"><header><div><h1>Before you start</h1></div></header><div class="body"><div class="cols">`
      + '<div class="col">'
      + (pack.intro ? part('The job', `<p>${inline(pack.intro)}</p>`) : '')
      + (goal ? part('What to do', `<p>${goal}</p>`) : '')
      + '</div><div class="col">'
      + (objs.length ? part('By the end, you can', `<ul class="obj-intro" data-part="objectives">${objs.map((o) => `<li>${esc(o.move)}</li>`).join('')}</ul>`) : '')
      + part('Getting around', `<ul class="moves">${moves.map(([, t]) => `<li>${t}</li>`).join('')}</ul>`)
      + '</div></div>'
      + `</div><footer class="act">${first ? `<p class="first">${first}</p>` : ''}<button class="close" type="button" data-part="howto-open">All controls</button><button class="go plain" type="button">Begin</button></footer></section>`;
    root.append(brief);
    brief.querySelector('.go').addEventListener('click', () => flow.begin());
    brief.querySelector('[data-part="howto-open"]').addEventListener('click', () => flow.openHelp());
  }
  // one listener for both cards, so the key that leaves the title card does not also skip the brief
  addEventListener('keydown', (e) => {
    if (e.repeat || (e.code !== 'Enter' && e.code !== 'Space')) return;
    if (flow.state === 'title') { e.preventDefault(); flow.start(); }
    else if (flow.state === 'brief') { e.preventDefault(); flow.begin(); }
  });

  // ---------------------------------------------------------------- menu and Getting around
  // How the learner moves, in three rows at most: the key chips on the left, what they do on the right. Every other
  // key is on the control it works (Menu, Map, Next, Leave, each choice, the Talk and Read prompt), so it is not
  // listed again here (docs/copy-standard.md, section 4).
  function keyRows() {
    const K = (...k) => k.map((x) => `<kbd class="k">${x}</kbd>`).join('');
    const talks = (pack.people ?? []).some((p) => p.talk);
    const look = engine.settings?.mouseLook;
    // a touch screen with no mouse (a phone): a tap walks, and there are no walking keys to name
    const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
    // The click and tap rows say what to click and what happens, in a whole sentence with no chip (Tyler, 2026-12-04:
    // "Click / Walk there. Click a person to walk up and talk." made "zero sense to a brand new person").
    const press = touch ? 'Tap' : 'Click';
    const walk = [['', `${press} a spot on the floor to walk there.`], ...(talks ? [['', `${press} a person to walk up and talk to them.`]] : [])];
    return touch ? walk : look
      ? [[K('Mouse'), 'Look around. Press Esc to release the mouse.'], [K('W', 'A', 'S', 'D'), 'Walk. A and D step sideways.'], ['', 'Click the person in the middle of the screen to talk to them.']]
      : [...walk, [K('W', 'S'), 'Walk forward or back.'], [K('A', 'D'), 'Turn.']];
  }
  const hasNotebook = () => (pack.readables?.items ?? []).length || Object.values(pack.rooms ?? {}).some((r) => r.summary);
  // a row with no chip is one sentence across the whole row
  function keyList(rows) {
    return rows.map(([k, t]) => k ? `<li><span class="chips">${k}</span><span class="does">${t}</span></li>` : `<li class="say"><span class="does">${t}</span></li>`).join('');
  }
  function showModal(kind) {
    modal?.remove();
    modal = document.createElement('div');
    modal.className = 'ui scrim';
    const nb = (pack.readables?.items ?? []).length || Object.values(pack.rooms ?? {}).some((r) => r.summary);
    const mp = progress.mode === 'map';
    if (kind === 'menu') {
      // the setting says its state in a word and a mark, never color alone
      const look = !!engine.settings?.mouseLook;
      const state = `<span class="tag">${look ? CHECK : DASH}${look ? 'On' : 'Off'}</span>`;
      // a touch screen with no mouse (a phone) has no mouse to look with: the setting is left out
      const noMouse = matchMedia('(hover: none) and (pointer: coarse)').matches;
      const on = !engine.sound?.muted;
      const sound = `<span class="tag">${on ? CHECK : DASH}${on ? 'On' : 'Off'}</span>`;
      modal.innerHTML = `<section class="reader menu" role="dialog" aria-label="Menu"><header><div><h1>Menu</h1></div><button class="close" type="button" data-a="resume"><kbd>Q</kbd>Close</button></header><div class="body"><ul class="choices">`
        + [['resume', 'Resume'], ...(mp ? [['map', 'Map']] : []), ['help', 'Getting around'], ...(nb ? [['notebook', 'Notebook']] : []), ...(noMouse ? [] : [['mouse', 'Mouse look', state]]), ...(engine.sound ? [['sound', 'Sound', sound]] : []), ['restart', 'Restart']]
          .map(([a, t, tag], i) => `<li><button class="choice" type="button" data-a="${a}"${a === 'mouse' ? ` role="switch" aria-checked="${look}"` : a === 'sound' ? ` role="switch" aria-checked="${on}" data-part="sound"` : ''}><span class="key">${i + 1}</span><span class="txt">${t}</span>${tag ?? ''}</button></li>`).join('')
        + '</ul></div></section>';
    } else {
      modal.innerHTML = `<section class="reader help" role="dialog" aria-label="Getting around" data-part="howto"><header><div><h1>Getting around</h1></div><button class="close" type="button" data-a="back"><kbd>Q</kbd>Close</button></header><div class="body"><ul class="keys">`
        + keyList([...keyRows(), ...(hasNotebook() ? [matchMedia('(hover: none) and (pointer: coarse)').matches ? ['', 'Tap Notebook at the top left to reread what each team does and when to call them.'] : [`<kbd class="k">N</kbd>`, 'Open the Notebook: what each team does and when to call them.']] : [])]) + '</ul></div></section>';
    }
    root.append(modal);
    modal.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b) { if (e.target === modal) kind === 'menu' ? flow.resume() : flow.closeHelp(); return; }
      act(b.dataset.a);
    });
  }
  function act(a) {
    if (a === 'resume') flow.resume();
    else if (a === 'help') flow.openHelp();
    else if (a === 'back') flow.closeHelp();
    else if (a === 'notebook') { flow.resume(); reading.openNotebook(); }
    else if (a === 'map') flow.openMap();
    else if (a === 'restart') flow.restart();
    else if (a === 'sound' && engine.sound) { engine.sound.setMuted(!engine.sound.muted); showModal('menu'); }
    else if (a === 'mouse' && engine.settings) { engine.settings.mouseLook = !engine.settings.mouseLook; showModal('menu'); }
  }
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape' || e.code === 'KeyQ') {
      if (flow.state === 'menu') { e.stopImmediatePropagation(); flow.resume(); }
      else if (flow.state === 'help') { e.stopImmediatePropagation(); flow.closeHelp(); }
      else if (flow.state === 'play' && !engine.locked) { e.stopImmediatePropagation(); flow.openMenu(); }
      return;
    }
    if (flow.state === 'menu') {
      const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      const btn = m && modal?.querySelectorAll('.choice')[+m[1] - 1];
      if (btn) { e.preventDefault(); btn.click(); }
    }
  }, true);

  // ---------------------------------------------------------------- end questions
  function showAsk() {
    ask?.remove();
    const nx = Q.next();
    if (!nx) { flow.finishQuestions(); return; }
    const { item, index } = nx;
    ask = document.createElement('section');
    ask.className = 'ui reader ask';
    ask.setAttribute('role', 'dialog'); ask.setAttribute('aria-label', 'Question');
    ask.innerHTML = `<header><div><h1>${inline(item.text)}</h1></div></header><div class="body"><ul class="choices">${item.choices.map((c, i) =>
      `<li><button class="choice" type="button" data-i="${i}"><span class="key">${i + 1}</span><span class="txt">${inline(c)}</span></button></li>`).join('')}</ul></div>`
      + `<footer class="act"><span class="count">Question ${index + 1} of ${Q.total}</span></footer>`;
    root.append(ask);
    ask.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) pick(item, +b.dataset.i); });
    ask.dataset.id = item.id;
  }
  function pick(item, i) {
    if (!ask || Q.answers.has(item.id)) return;
    const res = Q.answer(item.id, i);
    if (!res) return;
    ask.querySelectorAll('.choice').forEach((b, k) => {
      b.disabled = true;
      const mark = (cls, tag) => { b.classList.add(cls); if (tag) b.insertAdjacentHTML('beforeend', tag); };
      if (k === item.answer && i === k) mark('right', `<span class="tag">${CHECK}Right</span>`);
      else if (k === item.answer) mark('reveal', `<span class="tag">${CHECK}Right answer</span>`);
      else if (k === i) mark('wrong', `<span class="tag"><svg class="mk" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>Not quite</span>`);
      else mark('dim');
    });
    if (item.why) ask.querySelector('.body').insertAdjacentHTML('beforeend', `<p class="why"><b>Why:</b> ${inline(item.why)}</p>`);
    const last = !Q.next();
    ask.querySelector('footer').insertAdjacentHTML('beforeend', `<button class="go" type="button"><kbd class="k">Enter</kbd>${last ? 'Done' : 'Next'}</button>`);
    const go = ask.querySelector('footer .go');
    go.addEventListener('click', () => advance());
  }
  function advance() { if (Q.next()) showAsk(); else { ask?.remove(); ask = null; flow.finishQuestions(); } }
  addEventListener('keydown', (e) => {
    if (flow.state !== 'questions' || !ask) return;
    const answered = Q.answers.has(ask.dataset.id), item = Q.items.find((q) => q.id === ask.dataset.id);
    if (!answered) {
      const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      if (m && +m[1] <= item.choices.length) { e.preventDefault(); pick(item, +m[1] - 1); }
    } else if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); advance(); }
  }, true);

  // ---------------------------------------------------------------- end screen
  function anchor(id) {
    const t = engine.interact.targets.find((x) => x.id === id);
    if (t?.person) { const p = t.person; return [p.x, (p.headY ?? 1.6) * 0.6, p.z]; }
    const p = engine.people.get(id);
    if (p) return [p.x, (p.headY ?? 1.6) * 0.6, p.z];
    if (t?.box) { const c = t.box.getCenter(new THREE.Vector3()); return [c.x, c.y, c.z]; }
    return null;
  }
  // Where each name tag goes. Every tag is measured first. Then each one takes the spot with the lowest penalty: a
  // tag on another tag, on a marker, on the summary panel or off the screen costs most; a leader line through a tag or
  // across another leader costs next; distance from its own spot costs least. Two passes, so early tags can move for later ones.
  function layoutTags() {
    endEls.filter((n) => n.classList.contains('tags')).forEach((n) => n.remove());
    camera.updateMatrixWorld(true);
    const W = innerWidth, H = innerHeight, fs = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const used = new Set(progress.touched);
    // people with no name, no lines and no part in the list are scenery and get no tag
    const ids = labels.all().filter((id) => !labels.isPerson(id) || labels.person(id).name || labels.person(id).talk || progress.required.includes(id));
    const items = [];
    if (endRooms.length) {
      // one tag per room, at the middle of its floor; a room checked off has a check mark and says so
      const done = new Set(progress.rooms);
      for (const id of endRooms) {
        const [x0, z0, x1, z1] = map.rooms[id].box;
        const v = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2).project(camera);
        if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) continue;
        items.push({ id, room: true, name: pack.rooms[id].name, x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H, req: done.has(id), found: true, tag: true });
      }
    }
    for (const id of endRooms.length ? [] : ids) {
      const a = anchor(id); if (!a) continue;
      const v = new THREE.Vector3(a[0], a[1], a[2]).project(camera);
      if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) continue;
      const req = progress.required.includes(id), found = used.has(id);
      items.push({ id, x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H, req, found, tag: !(!req && !found) });
    }
    const wrap = document.createElement('div'); wrap.className = 'ui tags';
    for (const it of items) {
      const name = it.room ? it.name : labels.title(it.id);
      const tag = document.createElement('div');
      tag.style.setProperty('--x', it.x + 'px'); tag.style.setProperty('--y', it.y + 'px');
      if (!it.tag) {
        tag.className = 'etag miss';
        tag.innerHTML = `<span class="q" aria-hidden="true">?</span><span class="sr">${esc(name)}: not found</span>`;
      } else {
        tag.className = 'etag ' + (it.req ? 'req' : 'opt');
        const said = it.room ? (it.req ? ': checked off' : ': not checked off') : (it.req ? ': found' : '');
        tag.innerHTML = `<span class="dot"></span><span class="lead"></span><span class="lab r" style="--dx:0px;--dy:0px">${it.req ? CHECK : ''}${esc(name)}${said ? `<span class="sr">${said}</span>` : ''}</span>`;
      }
      it.el = tag; wrap.append(tag);
    }
    root.append(wrap); endEls.push(wrap);
    for (const it of items) { const l = it.el.querySelector('.lab'); if (l) { it.w = l.offsetWidth; it.h = l.offsetHeight; } }

    const pr = document.querySelector('.sum')?.getBoundingClientRect();
    const pad = 6;
    const hit = (r, o) => r.x0 < o.x1 + pad && r.x1 > o.x0 - pad && r.y0 < o.y1 + pad && r.y1 > o.y0 - pad;
    const segHitsRect = (x0, y0, x1, y1, r) => { for (let k = 1; k <= 14; k++) { const t = k / 15, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; if (x > r.x0 - 2 && x < r.x1 + 2 && y > r.y0 - 2 && y < r.y1 + 2) return true; } return false; };
    const ccw = (ax, ay, bx, by, cx, cy) => (cy - ay) * (bx - ax) > (by - ay) * (cx - ax);
    const cross = (p, q) => ccw(p.x0, p.y0, q.x0, q.y0, q.x1, q.y1) !== ccw(p.x1, p.y1, q.x0, q.y0, q.x1, q.y1) && ccw(p.x0, p.y0, p.x1, p.y1, q.x0, q.y0) !== ccw(p.x0, p.y0, p.x1, p.y1, q.x1, q.y1);
    const marks = items.map((it) => it.tag ? { x0: it.x - 0.5 * fs, y0: it.y - 0.5 * fs, x1: it.x + 0.5 * fs, y1: it.y + 0.5 * fs, it } : { x0: it.x - 0.95 * fs, y0: it.y - 0.95 * fs, x1: it.x + 0.95 * fs, y1: it.y + 0.95 * fs, it });
    const tagged = items.filter((it) => it.tag).sort((p, q) => (q.req - p.req) || p.y - q.y);
    const cands = [];
    for (const side of [1, -1]) for (const rad of [2.4, 3.6, 5, 7, 9.5, 13, 17, 22]) for (let deg = -75; deg <= 75; deg += 15) {
      const ang = deg * Math.PI / 180; cands.push({ side, dx: side * rad * fs * Math.cos(ang), dy: rad * fs * Math.sin(ang), rad });
    }
    const rectOf = (it, c) => { const x0 = c.side > 0 ? it.x + c.dx : it.x + c.dx - it.w, y0 = it.y + c.dy - it.h / 2; return { x0, y0, x1: x0 + it.w, y1: y0 + it.h }; };
    const leadOf = (it, c) => ({ x0: it.x, y0: it.y, x1: it.x + c.dx, y1: it.y + c.dy });
    const score = (it, c, placed) => {
      const r = rectOf(it, c), ld = leadOf(it, c);
      let p = c.rad;
      if (r.x0 < 8 || r.x1 > W - 8 || r.y0 < 8 || r.y1 > H - 8) p += 1e5;
      if (pr && hit(r, { x0: pr.left - 8, y0: pr.top - 8, x1: pr.right + 8, y1: pr.bottom + 8 })) p += 1e5;
      for (const o of placed) {
        if (o.it === it) continue;
        if (hit(r, o.r)) p += 1e4;
        if (segHitsRect(ld.x0, ld.y0, ld.x1, ld.y1, o.r)) p += 3e3;
        if (segHitsRect(o.ld.x0, o.ld.y0, o.ld.x1, o.ld.y1, r)) p += 3e3;
        if (cross(ld, o.ld)) p += 2e3;
      }
      for (const m of marks) { if (m.it === it) continue; if (hit(r, m)) p += 5e3; else if (segHitsRect(ld.x0, ld.y0, ld.x1, ld.y1, m)) p += 300; }
      return p;
    };
    const placed = [];
    for (let pass = 0; pass < 2; pass++) {
      for (const it of tagged) {
        const at = placed.findIndex((o) => o.it === it); if (at >= 0) placed.splice(at, 1);
        let best = null, bs = Infinity;
        for (const c of cands) { const sc = score(it, c, placed); if (sc < bs) { bs = sc; best = c; } }
        placed.push({ it, c: best, r: rectOf(it, best), ld: leadOf(it, best) });
      }
    }
    for (const { it, c } of placed) {
      const lab = it.el.querySelector('.lab'), len = Math.hypot(c.dx, c.dy), ang = Math.atan2(c.dy, c.dx);
      lab.className = 'lab ' + (c.side > 0 ? 'r' : 'l');
      lab.style.setProperty('--dx', c.dx + 'px'); lab.style.setProperty('--dy', c.dy + 'px');
      const ld = it.el.querySelector('.lead'); ld.style.setProperty('--len', len + 'px'); ld.style.setProperty('--a', ang + 'rad');
    }
  }
  function showEnd() {
    clearEnd();
    const res = flow.objectiveResults();
    const heading = pack.endTitle ?? 'You explored it all';
    const el = document.createElement('section');
    el.className = 'ui sum'; el.setAttribute('aria-label', 'Summary'); el.dataset.part = 'result';
    el.innerHTML = `<div class="in"><h1 class="display">${esc(heading)}</h1>`
      + (res.length ? `<ul class="obj-list obj-review">${res.map((o) => `<li>${o.met ? CHECK.replace('class="mk"', 'class="mk obj-mark"') : DASH}<span>${esc(o.move)}${o.met ? '' : '<span class="sr"> (not done)</span>'}</span></li>`).join('')}</ul>` : '')
      + (Q.total ? `<p class="result"><span>Questions</span><b>${Q.right} of ${Q.total} right</b></p>` : '')
      + (endRooms.length ? '</div>' : '<p class="note">A ? marks someone or something you did not find.</p></div>')
      + (pack.takeaway && takeawayRooms(pack).length
        ? '<div class="pdf"><p>A PDF of every room\'s summary, with lines to fill in.</p><button class="close" type="button">Download</button></div>' : '')
      + '<footer><button class="go plain" type="button">Finish</button></footer>';
    root.append(el); endEls.push(el);
    fitEnd();
    el.querySelector('.pdf button')?.addEventListener('click', async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      const ok = await saveTakeaway(pack);
      b.disabled = false;
      if (!ok) el.querySelector('.pdf p').textContent = 'The PDF could not be made in this browser.';
    });
    el.querySelector('.go').addEventListener('click', () => {
      flow.finish();
      el.querySelector('.in').innerHTML = '<h1 class="display">All done</h1><p class="note">You can close this page.</p>';
      el.querySelector('footer').innerHTML = '<button class="go plain" type="button">Restart</button>';
      el.querySelector('footer .go').addEventListener('click', () => flow.restart());
      endEls.filter((n) => n.classList.contains('tags')).forEach((n) => n.style.opacity = '1');
    });
    // tags go on after the camera has been set on the end shot
    const my = ++layoutId;
    requestAnimationFrame(() => requestAnimationFrame(() => { if (my === layoutId && flow.state === 'end') layoutTags(); }));
  }
  function clearEnd() { endEls.forEach((n) => n.remove()); endEls = []; }
  // the floor shot fills the bigger of the two spaces the summary panel leaves: right of it, or above it (phones)
  function fitEnd() {
    const r = document.querySelector('.sum')?.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    if (!r) { shots.fit(null); return; }
    const right = { x0: r.right, y0: 0, x1: W, y1: H }, above = { x0: 0, y0: 0, x1: W, y1: r.top };
    const area = (q) => Math.max(0, q.x1 - q.x0) * Math.max(0, q.y1 - q.y0);
    shots.fit(area(right) >= area(above) ? right : above);
  }
  addEventListener('resize', () => { if (flow.state === 'end') { shots.resize(); fitEnd(); requestAnimationFrame(layoutTags); } });

  // ---------------------------------------------------------------- state changes
  function onState() {
    const s = flow.state;
    if (s !== 'title') { title?.remove(); title = null; }
    if (s !== 'brief') { brief?.remove(); brief = null; } else if (!brief) showBrief();
    if (s === 'menu') showModal('menu'); else if (s === 'help') showModal('help'); else { modal?.remove(); modal = null; }
    if (s === 'title' && !title) showTitle();
    if (s === 'questions') showAsk(); else if (ask) { ask.remove(); ask = null; }
    if (s === 'end') showEnd(); else clearEnd();
  }
  bus.on('flow', onState);
  onState();
  return { layoutTags };
}
