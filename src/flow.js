// The run, from the title card to the end screen: one state machine plus the pack's questions and the LMS report.
// Questions: at the end (a panel), from one person, or per room (asked in the room; see questions.dueFor).
// States: 'title' (fixed lobby shot), 'brief' (the situation, objectives and score, on the same shot), 'play', 'menu',
// 'help', 'map' (the floor plan, map packs only), 'questions' (the end set, as a panel), 'end' (the floor shot).
// Everything but 'play' holds the controls (engine.held). The screens themselves live in src/ui/*.js and listen to the bus:
//   'flow' { state }, 'question-answered' { item, pick, right }, 'questions-open' / 'end-open'.
// A scenario sets none of this in code: titles, why-lines, questions and objectives are the pack's.
import { loadObjectives, objectivesAt } from 'objectives';

export function createFlow({ engine, pack, lms, labels }) {
  const { bus, progress, conversation, reading } = engine;
  let state = 'title';
  let reported = false;
  let nagged = false;
  const objectives = loadObjectives(pack);

  // ---------------------------------------------------------------- questions
  const Q = pack.questions && Array.isArray(pack.questions.items) && pack.questions.items.length ? pack.questions : null;
  let shownAt = performance.now();   // when the question on screen appeared, for the time on each step
  const answers = new Map();   // question id -> { pick, right }
  const questions = {
    when: Q?.when ?? null,
    person: Q?.person ?? null,
    items: Q?.items ?? [],
    answers,
    get total() { return questions.items.length; },
    get answered() { return answers.size; },
    get right() { return [...answers.values()].filter((a) => a.right).length; },
    get done() { return answers.size >= questions.items.length; },
    /** the first question not answered yet, with its place in the set */
    next() {
      const i = questions.items.findIndex((q) => !answers.has(q.id));
      return i < 0 ? null : { item: questions.items[i], index: i };
    },
    /** is the 'after' condition met: every required element used (the default), or at least a count of them */
    ready() {
      const after = Q?.after ?? 'all-required';
      return after === 'all-required' ? progress.complete : progress.done >= after;
    },
    /** The question this person asks now ({ item, index }), or null. 'person': the named person, once the 'after'
     * condition is met. 'room': anyone in the room who is done, once every required person in that room is done, so
     * the question comes from the last person the learner finishes with, and from any of them on a later visit. */
    dueFor(id) {
      if (!Q || questions.done) return null;
      if (Q.when === 'person') return Q.person === id && questions.ready() ? questions.next() : null;
      if (Q.when !== 'room') return null;
      const room = questions.roomOf(id);
      if (!room || !progress.heardAll(id) || !progress.roomPeople(room).every((p) => progress.used.includes(p))) return null;
      const i = questions.items.findIndex((q) => q.room === room && !answers.has(q.id));
      return i < 0 ? null : { item: questions.items[i], index: i };
    },
    /** the room a person is posted in ({ room, spot } posts), or null */
    roomOf(id) { return (pack.people ?? []).find((p) => p.id === id)?.post?.room ?? null; },
    /** does this room have a question not answered yet? */
    openIn(room) { return questions.items.some((q) => q.room === room && !answers.has(q.id)); },
    /** is this person the only required person in their room who is not done yet? */
    lastLeft(id) {
      const room = questions.roomOf(id);
      return !!room && progress.roomPeople(room).every((p) => p === id || progress.used.includes(p));
    },
    answer(id, pick) {
      const i = questions.items.findIndex((q) => q.id === id);
      const item = questions.items[i];
      if (!item || answers.has(id) || !Number.isInteger(pick) || pick < 0 || pick >= item.choices.length) return null;
      const right = pick === item.answer;
      answers.set(id, { pick, right });
      lms.record({
        id: 'q-' + id, response: 'c' + pick, correct: 'c' + item.answer, description: item.text,
        objectives: objectivesAt(objectives, '/questions/items/' + i),
        latencyMs: Math.max(1, Math.round(performance.now() - shownAt)),
      });
      shownAt = performance.now();
      save();
      bus.emit('question-answered', { item, pick, right, index: i });
      check();
      return { right };
    },
  };

  // ---------------------------------------------------------------- save and resume (the LMS keeps what the learner has done)
  // u: required ids used, t: ids touched, h: what was heard from each person, a: answers, r: rooms walked into
  const save = () => lms.save(JSON.stringify({ u: progress.used, t: progress.touched, h: progress.saveHeard(), a: [...answers], r: progress.entered }));
  try {
    const kept = JSON.parse(lms.resumeData() ?? 'null');
    if (kept) {
      for (const [id, a] of kept.a ?? []) if (questions.items.some((q) => q.id === id)) answers.set(id, a);
      progress.restore({ used: kept.u, touched: kept.t, heard: kept.h, answered: [...answers.keys()], entered: kept.r });
    }
  } catch { /* nothing usable was kept: start fresh */ }

  // ---------------------------------------------------------------- objectives, as the end screen lists them
  /** Each objective with whether the learner met it: every place its pointers name is done (a person or readable
   * used, a room checked off, a question answered). None named: all required done. */
  function objectiveResults() {
    const used = new Set(progress.touched);
    const isDone = (ptr) => {
      let m;
      if ((m = /^\/people\/(\d+)$/.exec(ptr))) return used.has(pack.people?.[+m[1]]?.id);
      if ((m = /^\/readables\/items\/(\d+)$/.exec(ptr))) return used.has(pack.readables?.items?.[+m[1]]?.id);
      if ((m = /^\/rooms\/([a-z0-9-]+)$/.exec(ptr))) return progress.roomDone(m[1]);
      if ((m = /^\/questions\/items\/(\d+)$/.exec(ptr))) return answers.has(questions.items[+m[1]]?.id);
      return null;
    };
    return objectives.list.map((o) => {
      const res = (objectives.map[o.id] ?? []).map(isDone).filter((x) => x !== null);
      return { ...o, met: res.length ? res.every(Boolean) : progress.complete };
    });
  }

  // ---------------------------------------------------------------- state
  function set(next) {
    if (state === next) return;
    state = next;
    bus.emit('flow', { state });
  }
  const flow = {
    questions, objectives, objectiveResults,
    get state() { return state; },
    get held() { return state !== 'play'; },
    /** the title card's Start: on to the brief */
    start() { if (state === 'title') set('brief'); },
    /** the brief's Begin: walking starts */
    begin() { if (state === 'brief') { set('play'); check(); } },
    openMenu() { if (state === 'play' && !engine.locked) set('menu'); },
    resume() { if (state === 'menu' || state === 'help' || state === 'map') set('play'); },
    openHelp() { if (['menu', 'play', 'title', 'brief'].includes(state)) { flow.helpFrom = state; set('help'); } },
    closeHelp() { if (state === 'help') set(['title', 'brief', 'menu'].includes(flow.helpFrom) ? flow.helpFrom : 'play'); },
    /** the floor plan (map packs): from walking or the menu, back to walking */
    openMap() { if (progress.mode === 'map' && (state === 'menu' || (state === 'play' && !engine.locked))) set('map'); },
    helpFrom: 'play',
    /** after the last question of the end set */
    finishQuestions() { if (state === 'questions') { set('play'); check(); } },
    /** clear what this run kept in the browser and load the page again at the title card */
    restart() {
      try { localStorage.removeItem(`exploration-notebook:${pack.id}`); } catch { /* nothing kept */ }
      lms.reload();
      location.reload();
    },
    /** the learner is done with the end screen (the LMS already has the result) */
    finish() { bus.emit('finish', {}); },
  };

  /** Has the run reached its end? Looked at whenever something that could end it closes or completes. */
  function check() {
    if (state !== 'play') return;
    if (conversation.locked || reading.locked) return;
    if (!progress.complete) return;
    if (!questions.done && Q) {
      if (Q.when === 'end') { set('questions'); bus.emit('questions-open', {}); return; }
      // the learner left before a question: say who still has one (the named person, or a room)
      const open = questions.next()?.item;
      if (!nagged && open) { nagged = true; bus.emit('nag', Q.when === 'room' ? { room: open.room } : { id: Q.person }); }
      return;
    }
    set('end');
    report();
    bus.emit('end-open', {});
  }
  function report() {
    if (reported) return;
    reported = true;
    lms.progress({ measure: 1 });
    // The score is the share of rooms checked off when the pack has rooms, else the share of required elements used.
    // The questions are low stakes: each is recorded as an interaction, and none of them changes the pass.
    lms.finish({ score: Math.round(100 * progress.share), max: 100, passed: true });
  }
  bus.on('room-enter', () => save());
  bus.on('room-done', (e) => lms.progress({ measure: e.done / Math.max(1, e.total), location: e.id }));
  bus.on('progress', (e) => {
    save();
    if (!progress.roomIds.length) lms.progress({ measure: e.done / Math.max(1, e.total), location: e.id });
    setTimeout(check, 0);
  });
  for (const ev of ['talk-lines-done', 'topic-heard']) bus.on(ev, () => save());
  for (const ev of ['conversation-end', 'read-close', 'notebook-close']) bus.on(ev, () => setTimeout(check, 0));
  for (const ev of ['conversation-start', 'questions-open']) bus.on(ev, () => { shownAt = performance.now(); });
  flow.check = check;
  flow.reported = () => reported;
  return flow;
}
