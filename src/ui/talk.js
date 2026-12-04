// The conversation panel. A person's pack data decides what it shows, in this order: their lines (Next), then the
// pack's questions when this person asks them and are due, then topics the learner picks. A person with none of these
// shows their name and a Leave hint. Number keys 1-9 pick; Space or Enter is the main button; Q leaves (conversation.js).
// What the learner has heard is kept by src/progress.js: this panel emits 'talk-lines-done' { id } after the last line
// and 'topic-heard' { id, topic } after a topic's last line, and reads progress.heard(id) back for the Asked tags.
// A question can come due during a talk (the room's last person is done), so it is looked up again at every step.
import { ASK, CHECK, CROSS, esc, inline } from './icons.js';

export function createTalkUI({ engine, flow, labels, root = document.body }) {
  const { bus, conversation, progress } = engine;
  const Q = flow.questions;
  let el = null, st = null;

  function frame(cls) {
    el?.remove();
    el = document.createElement('section');
    el.className = 'ui dialogue ' + cls;
    el.setAttribute('aria-label', 'Conversation');
    root.append(el);
    return el;
  }
  /** Hearing this person's last line would finish them, and a question would then be due from them. */
  const lastWillAsk = (id) => Q.when === 'room' && !(labels.person(id)?.talk?.topics ?? []).length && Q.roomOf(id) && Q.openIn(Q.roomOf(id)) && Q.lastLeft(id);
  // A line is a string (the person talked to says it) or { by, text } (a teammate in a team talk says it). The
  // name and role over the line are always the speaker's, so no line needs to say who is talking.
  const said = (line) => (typeof line === 'string' ? { by: st.id, text: line } : { by: line.by ?? st.id, text: line.text });
  const head = (_p, by = st.id) => { const role = labels.person(by)?.role; return `<p class="name">${esc(labels.name(by))}${role ? ` <span class="role">${esc(role)}</span>` : ''}</p>`; };
  // the speaker plays a talking gesture when a teammate takes over
  const speak = (by) => { if (by === st.lastBy) return; st.lastBy = by; bus.emit('talk-speaker', { id: by, talk: st.id }); };
  // Leave is a real button (Tyler, 2026-12-03: "its not a button it should be"); Q does the same
  const foot = (of) => `<p class="foot"><button class="leave" type="button" data-leave><kbd>Q</kbd>Leave</button>${of ? `<span class="of">${of}</span>` : ''}</p>`;
  const button = (key, label, cls = '') => `<li><button class="choice ${cls}" type="button" data-k="${key}"><span class="key wide">${key === ' ' ? 'Space' : key}</span>${label}</button></li>`;

  function view() {
    const p = labels.person(st.id), t = p?.talk ?? {};
    const lines = t.lines ?? [], topics = t.topics ?? [];
    const due = st.cur ?? Q.dueFor(st.id);
    if (st.phase === 'lines') {
      if (st.i >= lines.length) { st.phase = 'ask'; return view(); }
      const more = st.i + 1 < lines.length || due || topics.length || lastWillAsk(st.id);
      frame('lines');
      const l = said(lines[st.i]); speak(l.by);
      el.innerHTML = `<div class="said">${head(p, l.by)}<p class="line">${inline(l.text)}</p>${foot(lines.length > 1 ? `${st.i + 1} of ${lines.length}` : '')}</div>`
        + `<ul class="choices">${button(' ', more ? 'Next' : 'Leave')}</ul>`;
      st.primary = () => {
        st.i++;
        if (st.i >= lines.length) bus.emit('talk-lines-done', { id: st.id });
        if (st.i >= lines.length && !Q.dueFor(st.id) && !topics.length) conversation.end(); else view();
      };
      st.keys = null;
      return;
    }
    if (st.phase === 'ask') {
      if (due) return question(p, due);
      if (!topics.length) {
        if (!lines.length) { frame('alone'); el.innerHTML = `<div class="said">${head(p)}${foot()}</div>`; st.primary = null; st.keys = null; return; }
        conversation.end(); return;
      }
      st.phase = 'topics'; return view();
    }
    if (st.phase === 'answer') {
      const q = topics[st.topic], last = st.j + 1 >= q.lines.length;
      frame('lines');
      const l = said(q.lines[st.j]); speak(l.by);
      el.innerHTML = `<div class="said">${head(p, l.by)}<p class="line">${inline(l.text)}</p>${foot(q.lines.length > 1 ? `${st.j + 1} of ${q.lines.length}` : '')}</div><ul class="choices">${button(' ', last ? 'Back' : 'Next')}</ul>`;
      st.primary = () => {
        if (last) { st.phase = 'topics'; bus.emit('topic-heard', { id: st.id, topic: q.id }); } else st.j++;
        view();
      };
      st.keys = null;
      return;
    }
    if (st.phase === 'topics') {
      if (due) return question(p, due);
      const heard = progress.heard(st.id).topics;
      const done = new Set(topics.map((q, i) => (heard.has(q.id) ? i : -1)).filter((i) => i >= 0));
      frame(''); speak(st.id);
      el.innerHTML = `<div class="said">${head(p)}<p class="line">${esc(done.size ? (t.again ?? 'Anything else?') : (t.prompt ?? 'What would you like to ask?'))}</p>${foot()}</div>`
        + `<ul class="choices">${topics.slice(0, 9).map((q, i) => `<li><button class="choice${done.has(i) ? ' asked' : ''}" type="button" data-k="${i + 1}"><span class="key">${i + 1}</span><span class="txt">${esc(q.label)}</span>${done.has(i) ? `<span class="tag">${CHECK}Asked</span>` : ''}</button></li>`).join('')}</ul>`;
      st.primary = null;
      st.keys = (n) => { const q = topics[n - 1]; if (!q) return; st.phase = 'answer'; st.topic = n - 1; st.j = 0; view(); };
    }
  }

  function question(p, due) {
    const { item, index } = due;
    st.cur = due;
    const ans = Q.answers.get(item.id);
    // the person sets the question up first, in their own words (the pack's `lead`), so it never comes out of nowhere
    // (Tyler, 2026-12-04: "There is no lead up to it")
    if (!ans && item.lead && st.led !== item.id) {
      frame('lines'); speak(st.id);
      el.innerHTML = `<div class="said">${head(p)}<p class="line">${inline(item.lead)}</p>${foot()}</div><ul class="choices">${button(' ', 'Next')}</ul>`;
      st.keys = null;
      st.primary = () => { st.led = item.id; view(); };
      return;
    }
    // five or more choices sit two across (ui.css, `.dialogue.many`), so the panel stays a band along the bottom
    frame(item.choices.length >= 5 ? 'question many' : 'question'); speak(st.id);
    const of = Q.when === 'room' ? '' : `Question ${index + 1} of ${Q.total}`;
    const choices = item.choices.map((c, i) => {
      let cls = '', tag = '';
      if (ans) {
        if (i === item.answer && ans.pick === i) { cls = ' right'; tag = `<span class="tag">${CHECK}Right</span>`; }
        else if (i === item.answer) { cls = ' reveal'; tag = `<span class="tag">${CHECK}Right answer</span>`; }
        else if (i === ans.pick) { cls = ' wrong'; tag = `<span class="tag">${CROSS}Not quite</span>`; }
        else cls = ' dim';
      }
      return `<li><button class="choice${cls}" type="button" data-k="${i + 1}" ${ans ? 'disabled' : ''}><span class="key">${i + 1}</span><span class="txt">${inline(c)}</span>${tag}</button></li>`;
    }).join('');
    // after an answer the person says why. The tag on each choice says which was right, so the line does not open
    // with a verdict (docs/copy-standard.md, section 7); a question with no `why` falls back to one word.
    const line = ans
      ? (item.why ? inline(item.why) : ans.right ? 'Right.' : 'Not quite.')
      : inline(item.text);
    // the question looks unlike the talk around it: an outlined panel and a tag with a word and a mark, so it reads as
    // something to do (Tyler, 2026-12-04: "it just blends in with the rest of the dialog stuff")
    const tag = `<span class="ask-tag">${ASK}${ans ? 'Your answer' : 'Your turn'}</span>`;
    el.innerHTML = `<div class="said">${head(p).replace('</p>', `${tag}</p>`)}<p class="line">${line}</p>${foot(of)}</div><ul class="choices">${choices}${ans ? `<li class="ask-actions"><button class="go plain" type="button" data-k=" ">Next</button></li>` : ''}</ul>`;
    st.keys = ans ? null : (k) => { Q.answer(item.id, k - 1); view(); };
    st.primary = ans ? () => { st.cur = null; view(); } : null;
  }

  bus.on('conversation-start', (e) => {
    const t = labels.person(e.id)?.talk ?? {};
    st = { id: e.id, phase: 'lines', i: 0, primary: null, keys: null };
    // lines already heard once are skipped when there is something else to do: topics, or a question
    if (progress.heard(e.id).lines && ((t.topics ?? []).length || Q.dueFor(e.id))) st.phase = 'ask';
    view();
  });
  bus.on('conversation-end', () => { el?.remove(); el = null; st = null; });

  root.addEventListener('click', (e) => {
    if (e.target.closest?.('.dialogue [data-leave]') && st) { engine.conversation.end(); return; }
    const b = e.target.closest?.('.dialogue [data-k]'); if (!b || !st) return;
    const k = b.dataset.k; b.blur();
    if (k === ' ') st.primary?.(); else st.keys?.(+k);
  });
  addEventListener('keydown', (e) => {
    if (!st || !el) return;
    if (e.code === 'Space' || e.code === 'Enter') { if (st.primary) { e.preventDefault(); st.primary(); } return; }
    const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
    if (m && st.keys) { e.preventDefault(); st.keys(+m[1]); }
  }, true);
  return { get open() { return !!el; } };
}
