// The reader panel, the notebook panel and the "E Talk" / "E Read" prompt. Listens to the engine bus only.
// Short reads open as a plaque; a plaque that would scroll at this window size, and every long read, opens as pages
// turned with the arrow keys. A page ends only on a whole block, and a heading, or a line that leads into what
// follows (ends in ":"), moves to the next page with it.
import { saveTakeaway } from '../takeaway.js';

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

function blockHTML(b) {
  if (b.h) return `<h2>${inline(b.h)}</h2>`;
  if (b.p) return `<p>${inline(b.p)}</p>`;
  if (b.ul) return `<ul>${b.ul.map((li) => `<li>${inline(li)}</li>`).join('')}</ul>`;
  if (b.links) {
    return `<ul class="links">${b.links.map((l) => `<li><a ${l.url ? `href="${esc(l.url)}" target="_blank" rel="noopener"` : 'href="#" data-sample'}>`
      + `<b>${inline(l.title)}</b><span>${inline(l.desc ?? '')}</span><i>Open</i></a></li>`).join('')}</ul>`;
  }
  return '';
}
const leadsOn = (el) => el.tagName === 'H2' || /:\s*$/.test(el.textContent);

/** A room's summary (pack.rooms[id].summary) as a long read: what the team does, its roles, when to call it. */
function summaryEntry(id, room) {
  const s = room.summary;
  const blocks = [];
  const part = (h, items) => { if (items?.length) blocks.push({ h }, { ul: items }); };
  part('What', s.what);
  part('Roles', (s.roles ?? []).map((r) => (r.text ? `**${r.name}:** ${r.text}` : `**${r.name}**`)));
  part('When to call', s.when);
  return { id: `room:${id}`, kind: 'long', room: id, title: room.name ?? id, where: s.headline, blocks };
}

export function createReaderUI({ engine, root = document.body }) {
  const { bus, reading } = engine;
  const nb = reading.notebook;
  const { progress, pack } = engine;
  // packs with room summaries: the notebook lists every room, and a checked-off room's summary opens as a long read
  const summaries = Object.entries(pack.rooms ?? {}).filter(([, r]) => r.summary);
  reading.extra = (id) => {
    const m = /^room:(.+)$/.exec(id);
    const room = m && pack.rooms?.[m[1]];
    return room?.summary && progress.roomDone(m[1]) ? summaryEntry(m[1], room) : null;
  };
  const roomsDone = () => summaries.filter(([id]) => progress.roomDone(id)).length;
  reading.room = () => (panel ? panel.getBoundingClientRect().left / innerWidth : 0.5);
  let panel = null, cur = null;   // cur: { id, entry, pages: [first block index], page }

  // ---------------------------------------------------------------- prompt and controls line
  const prompt = Object.assign(document.createElement('div'), { className: 'ui prompt', hidden: true });
  root.append(prompt);
  let target = null;
  // The flow state as the bus last gave it. This listener runs before the engine marks the controls held or free,
  // so `engine.locked` alone would leave the prompt over the map and the menu, and hide it after they close.
  let state = null;
  const busy = () => (state === null ? engine.locked : state !== 'play' || engine.conversation.locked || reading.locked);
  function showPrompt() {
    const t = target && !busy() ? target : null;
    prompt.hidden = !t;
    if (t) prompt.innerHTML = `<kbd>E</kbd>${t.kind === 'person' ? 'Talk' : 'Read'}`;
  }
  bus.on('target', (e) => {
    target = e.id && (e.kind === 'person' || reading.has(e.id)) ? e : null;
    showPrompt();
  });
  for (const ev of ['conversation-start', 'conversation-end']) bus.on(ev, showPrompt);
  bus.on('flow', (e) => { state = e.state; showPrompt(); });
  // the prompt sits just right of the target, and follows it; at the right edge of the screen it goes to the left
  prompt.classList.add('beside');
  // beside the target's outline: right of it, else left of it, whichever touches neither the screen edge nor the
  // player's own character; failing both, above the target
  const GAP = 10, EDGE = 16;
  const hits = (x, y, w, h, r) => r && x < r[2] && x + w > r[0] && y - h / 2 < r[3] && y + h / 2 > r[1];
  (function follow() {
    const a = engine.interact.anchor;
    if (a && !prompt.hidden) {
      const w = prompt.offsetWidth, h = prompt.offsetHeight, [x0, y0, x1] = a.rect;
      const y = Math.min(innerHeight - h / 2 - EDGE, Math.max(h / 2 + EDGE, a.y));
      const fits = (x) => x >= EDGE && x + w <= innerWidth - EDGE && !hits(x, y, w, h, a.avoid);
      let x = x1 + GAP, top = y;
      if (!fits(x)) {
        if (fits(x0 - GAP - w)) x = x0 - GAP - w;
        else { x = (x0 + x1) / 2 - w / 2; top = Math.max(h / 2 + EDGE, y0 - GAP - h / 2); }
      }
      prompt.style.left = `${Math.round(Math.min(innerWidth - EDGE - w, Math.max(EDGE, x)))}px`;
      prompt.style.top = `${Math.round(top)}px`;
    }
    requestAnimationFrame(follow);
  })();

  // ---------------------------------------------------------------- panel shell
  function shell(cls, title, where) {
    panel?.remove();
    panel = document.createElement('section');
    panel.className = `ui reader ${cls}`;
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', title);
    panel.innerHTML = `<header><div><h1>${inline(title)}</h1>${where ? `<p class="where">${inline(where)}</p>` : ''}</div>`
      + '<button class="close" type="button"><kbd>Q</kbd>Close</button></header><div class="body"></div>';
    panel.querySelector('.close').addEventListener('click', () => reading.close());
    panel.addEventListener('click', (e) => { if (e.target.closest('a[data-sample]')) e.preventDefault(); });
    root.append(panel);
    return panel.querySelector('.body');
  }
  function footer(entry, isNew) {
    if (entry.room) {
      const f = document.createElement('footer');
      const done = roomsDone();
      f.innerHTML = `<span>In your notebook</span><span class="count">${done} of ${summaries.length} rooms checked off</span>`
        + `<div class="bar" role="img" aria-label="${done} of ${summaries.length} rooms checked off"><span style="--done:${(100 * done) / Math.max(1, summaries.length)}%"></span></div>`;
      return panel.append(f);
    }
    const a = nb.area(entry.area);
    const f = document.createElement('footer');
    f.innerHTML = `<span>${isNew ? '<b>Added to your notebook</b>' : 'In your notebook'}</span>`
      + `<span class="count">${esc(a.name)}: ${a.found} of ${a.total} found</span>`
      + `<div class="bar" role="img" aria-label="${a.found} of ${a.total} found"><span style="--done:${(100 * a.found) / Math.max(1, a.total)}%"></span></div>`;
    panel.append(f);
  }

  // ---------------------------------------------------------------- reading
  function openRead({ id, entry, isNew }) {
    const body = shell(entry.kind === 'long' ? 'long' : 'plaque', entry.title, entry.where);
    footer(entry, isNew);
    cur = { id, entry, isNew, pages: null, page: 0 };
    if (entry.kind === 'long') return paginate(nb.mark(id));
    body.innerHTML = entry.blocks.map(blockHTML).join('');
    // a plaque that would scroll at this size reads better as pages
    requestAnimationFrame(() => {
      if (cur?.id === id && body.scrollHeight > body.clientHeight + 1) { panel.classList.add('paged'); paginate(0); }
    });
  }

  /** Cut the blocks into pages that fit the body as it is now, then show the page holding block `keep`. */
  function paginate(keep) {
    const body = panel.querySelector('.body');
    if (!panel.querySelector('.pager')) {
      const pager = document.createElement('nav');
      pager.className = 'pager'; pager.setAttribute('aria-label', 'Pages');
      pager.innerHTML = '<button type="button" data-turn="-1"><kbd>←</kbd>Back</button><span class="of"></span><button type="button" data-turn="1">Next<kbd>→</kbd></button>';
      pager.addEventListener('click', (e) => { const b = e.target.closest('[data-turn]'); if (b) turn(+b.dataset.turn); });
      panel.querySelector('footer').before(pager);
    }
    body.style.overflowY = 'hidden';
    const html = cur.entry.blocks.flatMap((b) => b.ul
      ? b.ul.map((li, i) => `<ul class="part${i === b.ul.length - 1 ? ' end' : ''}"><li>${inline(li)}</li></ul>`)
      : [blockHTML(b)]);
    const pages = [];
    for (let s = 0; s < html.length;) {
      body.innerHTML = '';
      let n = 0;
      while (s + n < html.length) {
        body.insertAdjacentHTML('beforeend', html[s + n]);
        if (n > 0 && body.scrollHeight > body.clientHeight + 1) { body.lastElementChild.remove(); break; }
        n++;
      }
      // never end a page on a heading or a lead-in line while more follows
      while (n > 1 && s + n < html.length && leadsOn(body.lastElementChild)) { body.lastElementChild.remove(); n--; }
      pages.push(s); s += Math.max(1, n);
    }
    body.style.overflowY = '';
    cur.pages = pages; cur.html = html;
    let p = 0; while (p + 1 < pages.length && pages[p + 1] <= keep) p++;
    show(p);
  }
  function show(p) {
    const { pages, html } = cur;
    cur.page = Math.max(0, Math.min(p, pages.length - 1));
    const s = pages[cur.page], e = pages[cur.page + 1] ?? html.length;
    const body = panel.querySelector('.body');
    body.innerHTML = html.slice(s, e).join(''); body.scrollTop = 0;
    const pager = panel.querySelector('.pager');
    pager.hidden = pages.length < 2;
    pager.querySelector('.of').textContent = `Page ${cur.page + 1} of ${pages.length}`;
    pager.querySelector('[data-turn="-1"]').disabled = cur.page === 0;
    pager.querySelector('[data-turn="1"]').disabled = cur.page === pages.length - 1;
    nb.setMark(cur.id, s);
  }
  function turn(d) { if (cur?.pages && cur.pages.length > 1) show(cur.page + d); }
  addEventListener('keydown', (e) => {
    if (!cur?.pages) return;
    if (e.code === 'ArrowRight' || e.code === 'PageDown') { e.preventDefault(); turn(1); }
    else if (e.code === 'ArrowLeft' || e.code === 'PageUp') { e.preventDefault(); turn(-1); }
  });
  let resizeT = 0;
  addEventListener('resize', () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => { if (cur?.pages) paginate(cur.pages[cur.page]); }, 120);
  });

  // ---------------------------------------------------------------- notebook
  function openNotebook({ areas }) {
    const body = shell('plaque notebook', 'Notebook', summaries.length ? 'What each team does, and when to call it' : 'Everything you have read');
    cur = null;
    body.addEventListener('click', (e) => {
      const a = e.target.closest('[data-read]'); if (!a) return;
      e.preventDefault(); reading.open(a.dataset.read);
    });
    let html = '';
    if (summaries.length) {
      const done = roomsDone();
      html += `<section><div class="area"><h2>Rooms</h2><span class="count">${done} of ${summaries.length} checked off</span></div>`
        + `<div class="bar" role="img" aria-label="${done} of ${summaries.length} checked off"><span style="--done:${(100 * done) / Math.max(1, summaries.length)}%"></span></div>`
        + `<ul class="rooms">${summaries.map(([id, r]) => (progress.roomDone(id)
          ? `<li><a href="#" data-read="room:${esc(id)}"><b>${esc(r.name ?? id)}</b><i>Read</i></a></li>`
          : `<li class="off"><b>${esc(r.name ?? id)}</b><span>Not checked off</span></li>`)).join('')}</ul></section>`;
    }
    if (nb.size && summaries.length) {
      // a map pack: the rooms fill the panel, so what the learner has read gets its own tab, as tiles like the rooms
      const found = areas.flatMap((a) => a.entries);
      html = `<div class="tabs" role="tablist"><button type="button" role="tab" aria-selected="true" data-tab="0">Rooms</button>`
        + `<button type="button" role="tab" aria-selected="false" data-tab="1">Things you read</button></div>`
        + html.replace('<section>', '<section data-pane="0">').replace('<h2>Rooms</h2>', '')
        + `<section data-pane="1" hidden><ul class="rooms">${found.map((e) => `<li><a href="#" data-read="${esc(e.id)}"><b>${inline(e.title)}</b><span>${inline(e.where ?? '')}</span></a></li>`).join('')}</ul></section>`;
    } else if (nb.size) html += areas.map((a) => `<section><div class="area"><h2>${esc(a.name)}</h2><span class="count">${a.found} of ${a.total} found</span></div>`
      + `<div class="bar" role="img" aria-label="${a.found} of ${a.total} found"><span style="--done:${(100 * a.found) / Math.max(1, a.total)}%"></span></div>`
      + `<ul class="links">${a.entries.map((e) => `<li><a href="#" data-read="${esc(e.id)}"><b>${inline(e.title)}</b><span>${inline(e.where ?? '')}</span><i>Read</i></a></li>`).join('')}</ul></section>`).join('');
    else if (!summaries.length) html = '<p>Nothing here yet. Walk up to something with words on it and press <strong>E</strong> to read it.</p>';
    body.innerHTML = html;
    // the panel keeps the Rooms tab's height, so it doesn't jump when the learner switches tabs
    if (body.querySelector('[data-tab]')) body.style.minHeight = `${body.offsetHeight}px`;
    body.querySelectorAll('[data-tab]').forEach((t) => t.addEventListener('click', () => {
      body.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b === t)));
      body.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== t.dataset.tab; });
    }));
    if (pack.takeaway && summaries.length) {
      const f = document.createElement('footer');
      f.className = 'act';
      f.innerHTML = '<span>A PDF of every room\'s summary, with lines to fill in</span><button class="go plain" type="button">Download</button>';
      const btn = f.querySelector('button');
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        const ok = await saveTakeaway(pack);
        btn.disabled = false;
        if (!ok) f.querySelector('span').textContent = 'The PDF could not be made in this browser.';
      });
      panel.append(f);
    }
  }
  function closePanel() { panel?.remove(); panel = null; cur = null; showPrompt(); }
  bus.on('read-open', (e) => { openRead(e); showPrompt(); });
  bus.on('notebook-open', (e) => { openNotebook(e); showPrompt(); });
  bus.on('read-close', closePanel);
  bus.on('notebook-close', closePanel);
  return { get panel() { return panel; }, get page() { return cur ? { page: cur.page, pages: cur.pages?.length ?? 1 } : null } };
}
