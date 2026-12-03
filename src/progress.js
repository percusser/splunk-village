// Progress: which of the elements the pack marks required (people to talk to, things to read) the learner has used,
// and, when the pack has rooms, which rooms are checked off.
//
// A required person counts when the learner has heard everything they say: their lines read to the end and every
// topic read to its last line. A person with no lines and no topics counts when the conversation starts. A required
// readable counts when it opens. The talk UI tells this module what was heard ('talk-lines-done' { id },
// 'topic-heard' { id, topic }); this module keeps it, so a saved run can put it back.
//
// A room (pack.rooms, keyed by the map's room ids) is checked off when every required person posted in it counts and
// every question that belongs to it is answered. 'room-enter' { id } (src/rooms.js) marks a room as seen.
//
// Emits on the bus:
//   'progress'  { done, total, used, complete, id }   a required element counts (id is that element)
//   'room-done' { id, done, total }                    a room is checked off (done/total count rooms)
// The same numbers are on engine.progress for tests (window.__engine.progress). `touched` is every person and
// readable the learner used, required or not (the end screen tags them). No UI is drawn here: src/ui/hud.js shows it.
export function createProgress({ bus, pack }) {
  const people = new Map((pack.people ?? []).map((p) => [p.id, p]));
  const required = [
    ...(pack.people ?? []).filter((p) => p.required).map((p) => p.id),
    ...(pack.readables?.items ?? []).filter((e) => e.required).map((e) => e.id),
  ];
  const roomIds = Object.keys(pack.rooms ?? {});
  const roomQuestions = (r) => (pack.questions?.when === 'room' ? pack.questions.items.filter((q) => q.room === r).map((q) => q.id) : []);
  const roomPeople = (r) => (pack.people ?? []).filter((p) => p.required && p.post?.room === r).map((p) => p.id);

  const used = new Set();
  const touched = new Set();
  const heard = new Map();       // person id -> { lines: bool, topics: Set of topic ids }
  const answered = new Set();    // question ids
  const entered = new Set();     // room ids the learner has walked into
  const rooms = new Set();       // room ids checked off

  const heardOf = (id) => { if (!heard.has(id)) heard.set(id, { lines: false, topics: new Set() }); return heard.get(id); };
  /** has the learner heard everything this person says? */
  function heardAll(id) {
    const t = people.get(id)?.talk ?? {};
    const h = heard.get(id);
    const lines = (t.lines ?? []).length, topics = t.topics ?? [];
    if (!lines && !topics.length) return touched.has(id);
    return (!lines || !!h?.lines) && topics.every((q) => h?.topics.has(q.id));
  }
  const roomDone = (r) => roomPeople(r).every((id) => used.has(id)) && roomQuestions(r).every((id) => answered.has(id));

  const api = {
    mode: pack.progress?.mode ?? 'checklist',
    hints: pack.progress?.hints ?? {},
    required,
    roomIds,
    get used() { return [...used]; },
    get touched() { return [...touched]; },
    get remaining() { return required.filter((id) => !used.has(id)); },
    get done() { return used.size; },
    get total() { return required.length; },
    get complete() { return required.length > 0 && used.size === required.length; },
    /** rooms checked off, rooms walked into */
    get rooms() { return [...rooms]; },
    get entered() { return [...entered]; },
    /** the score's share, 0 to 1: rooms checked off when the pack has rooms, else required elements used */
    get share() { return roomIds.length ? rooms.size / roomIds.length : used.size / Math.max(1, required.length); },
    roomDone: (r) => rooms.has(r),
    roomPeople, roomQuestions,
    /** what the learner heard from a person: { lines, topics: Set } (empty if nothing yet) */
    heard: (id) => heard.get(id) ?? { lines: false, topics: new Set() },
    heardAll,
    state() { return { done: used.size, total: required.length, used: [...used], complete: api.complete }; },
    reset() { for (const s of [used, touched, answered, entered, rooms]) s.clear(); heard.clear(); },
    /** for saving: what was heard, compact ({ id: [lines 0|1, ...topic ids] }) */
    saveHeard() { const o = {}; for (const [id, h] of heard) o[id] = [h.lines ? 1 : 0, ...h.topics]; return o; },
    /** put back what a saved run had; silent (no events), the run carries on from there */
    restore({ used: u = [], touched: t = [], heard: h = {}, answered: a = [], entered: e = [] } = {}) {
      for (const id of t) touched.add(id);
      for (const id of u) touched.add(id);
      for (const [id, [l, ...topics]] of Object.entries(h ?? {})) { const x = heardOf(id); x.lines = !!l; for (const q of topics) x.topics.add(q); }
      for (const id of a) answered.add(id);
      for (const id of e) if (roomIds.includes(id)) entered.add(id);
      // a saved 'used' list is trusted for readables; people are re-derived from what was heard
      for (const id of u) if (required.includes(id) && !people.has(id)) used.add(id);
      for (const id of required) if (people.has(id) && heardAll(id)) used.add(id);
      for (const r of roomIds) if (roomDone(r)) rooms.add(r);
    },
  };

  function use(id) {
    if (!required.includes(id) || used.has(id)) return;
    used.add(id);
    bus.emit('progress', { ...api.state(), id });
    checkRooms();
  }
  function checkRooms() {
    for (const r of roomIds) {
      if (rooms.has(r) || !roomDone(r)) continue;
      rooms.add(r);
      bus.emit('room-done', { id: r, done: rooms.size, total: roomIds.length });
    }
  }
  const personHeard = (id) => { if (heardAll(id)) use(id); };

  bus.on('conversation-start', (e) => { touched.add(e.id); personHeard(e.id); });
  bus.on('talk-lines-done', (e) => { heardOf(e.id).lines = true; personHeard(e.id); });
  bus.on('topic-heard', (e) => { heardOf(e.id).topics.add(e.topic); personHeard(e.id); });
  bus.on('read-open', (e) => { touched.add(e.id); use(e.id); });
  bus.on('question-answered', (e) => { answered.add(e.item.id); checkRooms(); });
  bus.on('room-enter', (e) => { if (roomIds.includes(e.id)) entered.add(e.id); });
  return api;
}
