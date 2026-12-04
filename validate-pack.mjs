// export function validatePack(pack): string[]  (problems; [] means the pack is good)
// export function packWarnings(pack): string[]   (things worth a look that do not stop the pack)
// export function requiredParts(pack): string[]  (what a finished scenario must have; checked with --strict)
// The engine runs validatePack at startup and logs each problem to the console.
import { MAP_DATA } from './src/maps/data.js';
import { resolvePost } from './src/posts.js';

const PROGRESS_MODES = ['checklist', 'count', 'hints', 'map'];
const POST_TYPES = ['seat', 'stand', 'route'];
const READ_KINDS = ['plaque', 'long'];
const isText = (t) => typeof t === 'string' && t.trim() !== '';
const isId = (t) => typeof t === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(t);

function requiredIds(pack) {
  return [
    ...(Array.isArray(pack?.people) ? pack.people : []).filter((p) => p && p.required).map((p) => p.id),
    ...(Array.isArray(pack?.readables?.items) ? pack.readables.items : []).filter((e) => e && e.required).map((e) => e.id),
  ];
}

export function validatePack(pack) {
  const problems = [];
  const fail = (msg) => problems.push(msg);
  if (!pack || typeof pack !== 'object') return ['pack is not an object'];
  if (!isText(pack.id)) fail('id is required (string)');
  if (!isText(pack.title)) fail('title is required (string)');
  if (pack.intro !== undefined && typeof pack.intro !== 'string') fail('intro must be a string');
  for (const k of ['goal', 'firstStep']) if (pack[k] !== undefined && typeof pack[k] !== 'string') fail(`${k} must be a string`);

  const map = MAP_DATA[pack.map];
  if (!map) { fail(`map "${pack.map}" is not a map of this engine (maps: ${Object.keys(MAP_DATA).join(', ')})`); return problems; }
  if (!(pack.start in map.views)) fail(`start "${pack.start}" is not a view of map "${map.id}" (views: ${Object.keys(map.views).join(', ')})`);

  // ids of people and readables share one namespace: each is a thing the learner can use
  const ids = new Set();
  const claim = (id, what) => { if (ids.has(id)) fail(`duplicate id "${id}" (${what})`); ids.add(id); };

  if (!Array.isArray(pack.people)) fail('people must be an array (it can be empty)');
  const spotsTaken = new Map();
  for (const p of Array.isArray(pack.people) ? pack.people : []) {
    if (!p || !isId(p.id)) { fail('every person needs an id (lowercase letters, digits and dashes)'); continue; }
    claim(p.id, 'person');
    if (!map.castModels.includes(p.model)) fail(`person "${p.id}": model "${p.model}" is not in the cast library of map "${map.id}" (${map.castModels.join(', ')})`);
    // a post is a typed post of the engine, or it names something the map holds: a spot of a room, a spot of a
    // shared place (a lounge, a cafe), or a walking route
    const post = p.post;
    if (post && post.type === undefined && (post.room !== undefined || post.place !== undefined)) {
      const kind = post.room !== undefined ? 'room' : 'place', homes = (kind === 'room' ? map.rooms : map.places) ?? {};
      const key = kind + ' ' + post[kind] + '/' + post.spot;
      if (!resolvePost(post, map)) fail(`person "${p.id}": post names ${kind} "${post[kind]}" spot "${post.spot}", which is not in map "${map.id}" (${Object.entries(homes).map(([r, x]) => `${r}: ${Object.keys(x.spots).join(' ')}`).join('; ') || `it has no ${kind}s`})`);
      else if (spotsTaken.has(key)) fail(`person "${p.id}": ${key} is taken by "${spotsTaken.get(key)}"`);
      else spotsTaken.set(key, p.id);
    } else if (post && post.type === undefined && post.route !== undefined) {
      if (!resolvePost(post, map)) fail(`person "${p.id}": post names route "${post.route}", which is not in map "${map.id}" (${Object.keys(map.routes ?? {}).join(', ') || 'it has no routes'})`);
      else if (spotsTaken.has('route ' + post.route)) fail(`person "${p.id}": route "${post.route}" is taken by "${spotsTaken.get('route ' + post.route)}"`);
      else spotsTaken.set('route ' + post.route, p.id);
    } else if (!post || !POST_TYPES.includes(post.type)) fail(`person "${p.id}": post.type must be one of ${POST_TYPES.join(', ')}, or the post must name a room and spot, a place and spot, or a route of the map`);
    if (p.name !== undefined && !isText(p.name)) fail(`person "${p.id}": name must be text`);
    if (p.role !== undefined && !isText(p.role)) fail(`person "${p.id}": role must be text`);
    if (p.required !== undefined && typeof p.required !== 'boolean') fail(`person "${p.id}": required must be true or false`);
    const talk = p.talk;
    if (talk !== undefined) {
      if (!talk || typeof talk !== 'object') { fail(`person "${p.id}": talk must be an object`); continue; }
      for (const k of ['prompt', 'again']) if (talk[k] !== undefined && !isText(talk[k])) fail(`person "${p.id}": talk.${k} must be text`);
      // a line is text, or { by, text } when a teammate in a team talk (talk.with) says it
      const ids = new Set((pack.people ?? []).map((x) => x.id));
      const isLine = (l) => isText(l) || (l && typeof l === 'object' && isText(l.text) && (l.by === undefined || ids.has(l.by)));
      if (talk.with !== undefined && (!Array.isArray(talk.with) || !talk.with.every((x) => ids.has(x) && x !== p.id))) fail(`person "${p.id}": talk.with must list other people's ids`);
      for (const l of [...(talk.lines ?? []), ...(talk.topics ?? []).flatMap((t) => t?.lines ?? [])]) if (l && typeof l === 'object' && l.by !== undefined && l.by !== p.id && !(talk.with ?? []).includes(l.by)) fail(`person "${p.id}": a line by "${l.by}" needs "${l.by}" in talk.with`);
      if (talk.lines !== undefined && (!Array.isArray(talk.lines) || !talk.lines.every(isLine))) fail(`person "${p.id}": talk.lines must be an array of lines (text, or { by, text })`);
      if (talk.topics !== undefined) {
        if (!Array.isArray(talk.topics)) { fail(`person "${p.id}": talk.topics must be an array`); continue; }
        // a person counts when every topic is heard, and only 9 can be picked (keys 1 to 9)
        if (talk.topics.length > 9) fail(`person "${p.id}": at most 9 topics (keys 1 to 9 pick them, and every topic must be heard)`);
        const tids = new Set();
        for (const t of talk.topics) {
          if (!t || !isId(t.id)) { fail(`person "${p.id}": every topic needs an id`); continue; }
          if (tids.has(t.id)) fail(`person "${p.id}": duplicate topic id "${t.id}"`);
          tids.add(t.id);
          if (!isText(t.label)) fail(`person "${p.id}", topic "${t.id}": label is required`);
          if (!Array.isArray(t.lines) || !t.lines.length || !t.lines.every(isLine)) fail(`person "${p.id}", topic "${t.id}": lines must be a non-empty array of lines (text, or { by, text })`);
        }
      }
    }
  }

  const rd = pack.readables;
  if (rd !== undefined && (!rd || typeof rd !== 'object')) fail('readables must be an object: { areas, items }');
  else if (rd) {
    if (!rd.areas || typeof rd.areas !== 'object' || Array.isArray(rd.areas)) fail('readables.areas must be an object: area id to name');
    if (!Array.isArray(rd.items)) fail('readables.items must be an array');
    for (const e of Array.isArray(rd.items) ? rd.items : []) {
      if (!e || !isId(e.id)) { fail('every readable needs an id'); continue; }
      claim(e.id, 'readable');
      if (!map.interactIds.includes(e.id)) fail(`readable "${e.id}" is not an object in map "${map.id}" (objects: ${map.interactIds.join(', ')})`);
      if (rd.areas && !(e.area in rd.areas)) fail(`readable "${e.id}": area "${e.area}" is not in readables.areas`);
      if (!READ_KINDS.includes(e.kind)) fail(`readable "${e.id}": kind must be one of ${READ_KINDS.join(', ')}`);
      if (!isText(e.title)) fail(`readable "${e.id}": title is required`);
      if (!Array.isArray(e.blocks) || !e.blocks.length) fail(`readable "${e.id}": blocks must be a non-empty array`);
      if (e.required !== undefined && typeof e.required !== 'boolean') fail(`readable "${e.id}": required must be true or false`);
    }
  }

  const required = requiredIds(pack);
  if (required.length < 1) fail('at least one person or readable must be required: the score is using every required element');

  // rooms: the map's rooms this pack counts, each with a name and a summary the notebook and the PDF print
  const rooms = pack.rooms;
  if (rooms !== undefined) {
    if (!rooms || typeof rooms !== 'object' || Array.isArray(rooms)) fail('rooms must be an object: room id to { name, summary }');
    else for (const [id, r] of Object.entries(rooms)) {
      if (!map.rooms?.[id]) { fail(`rooms: "${id}" is not a room of map "${map.id}" (rooms: ${Object.keys(map.rooms ?? {}).join(', ') || 'none'})`); continue; }
      if (!r || !isText(r.name)) fail(`room "${id}": name is required`);
      const inRoom = (Array.isArray(pack.people) ? pack.people : []).filter((p) => p?.required && p.post?.room === id);
      if (!inRoom.length) fail(`room "${id}": no required person stands in it, so it can never be checked off`);
      const sm = r?.summary;
      if (sm !== undefined) {
        if (!sm || typeof sm !== 'object') fail(`room "${id}": summary must be an object { headline, what, roles, when }`);
        else {
          if (sm.headline !== undefined && !isText(sm.headline)) fail(`room "${id}": summary.headline must be text`);
          for (const k of ['what', 'when']) if (sm[k] !== undefined && (!Array.isArray(sm[k]) || !sm[k].every(isText))) fail(`room "${id}": summary.${k} must be an array of text`);
          if (sm.roles !== undefined && (!Array.isArray(sm.roles) || !sm.roles.every((x) => x && isText(x.name) && (x.text === undefined || isText(x.text))))) fail(`room "${id}": summary.roles must be an array of { name, text? }`);
        }
      }
      if (r?.contact !== undefined && (!Array.isArray(r.contact) || !r.contact.every(isText))) fail(`room "${id}": contact must be an array of field labels`);
    }
  }
  if (pack.takeaway !== undefined) {
    const t = pack.takeaway;
    if (!t || typeof t !== 'object' || !isText(t.title)) fail('takeaway must be an object with a title: { title, intro?, fileName? }');
    else {
      if (t.intro !== undefined && !isText(t.intro)) fail('takeaway.intro must be text');
      if (t.fileName !== undefined && !(isText(t.fileName) && /^[A-Za-z0-9 _-]+$/.test(t.fileName))) fail('takeaway.fileName must be letters, digits, spaces, dashes or underscores (no extension)');
    }
  }

  const pr = pack.progress;
  if (!pr || !PROGRESS_MODES.includes(pr.mode)) fail(`progress.mode must be one of ${PROGRESS_MODES.join(', ')}`);
  else if (pr.mode === 'map' && !Object.keys(pack.rooms ?? {}).length) fail('progress.mode "map" needs rooms: the map checks off rooms');
  else if (pr.hints !== undefined) {
    if (!pr.hints || typeof pr.hints !== 'object' || Array.isArray(pr.hints)) fail('progress.hints must be an object: element id to one hint');
    else for (const [id, h] of Object.entries(pr.hints)) {
      if (!required.includes(id)) fail(`progress.hints names "${id}", which is not a required person or readable`);
      if (!isText(h)) fail(`progress.hints.${id} must be text`);
    }
  }

  const qs = pack.questions;
  if (qs !== undefined) {
    if (!qs || typeof qs !== 'object') fail('questions must be an object: { when, items }');
    else {
      if (!['end', 'person', 'room'].includes(qs.when)) fail('questions.when must be "end", "person" or "room"');
      if (qs.when === 'person' && !(Array.isArray(pack.people) && pack.people.some((p) => p?.id === qs.person))) fail(`questions.person "${qs.person}" is not a person in this pack`);
      if (qs.after !== undefined && qs.after !== 'all-required' && !(Number.isInteger(qs.after) && qs.after >= 0)) fail('questions.after must be "all-required" or a whole number');
      if (!Array.isArray(qs.items) || !qs.items.length) fail('questions.items must be a non-empty array');
      const qids = new Set();
      for (const q of Array.isArray(qs.items) ? qs.items : []) {
        if (!q || !isId(q.id)) { fail('every question needs an id'); continue; }
        if (qids.has(q.id)) fail(`duplicate question id "${q.id}"`);
        qids.add(q.id);
        if (!isText(q.text)) fail(`question "${q.id}": text is required`);
        if (!Array.isArray(q.choices) || q.choices.length < 2 || !q.choices.every(isText)) fail(`question "${q.id}": choices must be an array of at least 2 text answers`);
        else if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.choices.length) fail(`question "${q.id}": answer must be the index of a choice (0 to ${q.choices.length - 1})`);
        if (q.why !== undefined && typeof q.why !== 'string') fail(`question "${q.id}": why must be text`);
        if (q.lead !== undefined && typeof q.lead !== 'string') fail(`question "${q.id}": lead must be text`);
        if (qs.when === 'room' && !(pack.rooms && q.room in pack.rooms)) fail(`question "${q.id}": room "${q.room}" is not in this pack's rooms`);
      }
    }
  }
  if (pack.why !== undefined && (!Array.isArray(pack.why) || !pack.why.every(isText))) fail('why must be an array of text lines (the title card shows them under the title)');
  if (pack.endTitle !== undefined && !isText(pack.endTitle)) fail('endTitle must be text');
  if (pack.objectives !== undefined) {
    if (!Array.isArray(pack.objectives)) fail('objectives must be an array of { id, move, text }');
    else for (const o of pack.objectives) if (!o || !isId(o.id) || !isText(o.move) || !isText(o.text)) fail('every objective needs an id, a move (short, shown on the end screen) and text');
  }
  if (pack.objectiveMap !== undefined) {
    const known = new Set((Array.isArray(pack.objectives) ? pack.objectives : []).map((o) => o?.id));
    const points = (ptr) => {
      let m;
      if ((m = /^\/people\/(\d+)$/.exec(ptr))) return (pack.people?.[+m[1]] ?? null) !== null;
      if ((m = /^\/readables\/items\/(\d+)$/.exec(ptr))) return (pack.readables?.items?.[+m[1]] ?? null) !== null;
      if ((m = /^\/questions\/items\/(\d+)$/.exec(ptr))) return (pack.questions?.items?.[+m[1]] ?? null) !== null;
      if ((m = /^\/rooms\/([a-z0-9-]+)$/.exec(ptr))) return !!pack.rooms?.[m[1]];
      return false;
    };
    if (!pack.objectiveMap || typeof pack.objectiveMap !== 'object' || Array.isArray(pack.objectiveMap)) fail('objectiveMap must be an object: objective id to JSON Pointers');
    else for (const [id, ptrs] of Object.entries(pack.objectiveMap)) {
      if (!known.has(id)) fail(`objectiveMap names "${id}", which is not an objective`);
      if (!Array.isArray(ptrs)) { fail(`objectiveMap.${id} must be an array of pointers`); continue; }
      for (const ptr of ptrs) if (!points(ptr)) fail(`objectiveMap.${id}: "${ptr}" does not point at a person (/people/N), a readable (/readables/items/N), a room (/rooms/<id>) or a question (/questions/items/N) of this pack`);
    }
  }
  return problems;
}

export function packWarnings(pack) {
  const out = [];
  if (!pack || typeof pack !== 'object') return out;
  const required = requiredIds(pack);
  if (pack.progress?.mode === 'hints' && !Object.keys(pack.progress.hints ?? {}).length) out.push('progress.mode is "hints" but there are no hints; the learner sees a count only.');
  if (pack.progress?.mode !== 'hints' && Object.keys(pack.progress?.hints ?? {}).length) out.push('progress.hints are set but progress.mode is not "hints"; they are not shown.');
  if (typeof pack.questions?.after === 'number' && pack.questions.after > required.length) out.push(`questions.after is ${pack.questions.after} but only ${required.length} elements are required; the questions never open.`);
  if (pack.questions?.when === 'end' && pack.questions.person) out.push('questions.person is set but questions.when is "end"; the person is not used.');
  if (pack.questions?.when === 'room' && pack.questions.person) out.push('questions.person is set but questions.when is "room"; the person is not used.');
  for (const p of pack.people ?? []) if (p.post?.room && pack.rooms && !(p.post.room in pack.rooms) && p.required) out.push(`Person "${p.id}" stands in room "${p.post.room}", which this pack does not list in rooms; that room is not checked off.`);
  if (pack.progress?.mode !== 'map' && Object.keys(pack.rooms ?? {}).length) out.push('rooms are set but progress.mode is not "map"; the learner does not see rooms checked off.');
  for (const q of pack.questions?.items ?? []) if ((q.choices?.length ?? 0) > 9) out.push(`Question "${q.id}" has more than 9 choices; only the first 9 get a number key.`);
  if ((pack.why ?? []).length > 2) out.push('why has more than two lines; the title card shows two at most (why it matters, what the learner comes away knowing).');
  if (/^exploration$/i.test(String(pack.title).trim())) out.push('title is the engine name; use the game name.');
  if (!(pack.why ?? []).length) out.push('why is empty; the title card shows only the title and Start.');
  for (const p of pack.people ?? []) if (p.required && !p.talk) out.push(`Person "${p.id}" is required but has nothing to say (talk); the learner meets them and learns nothing.`);
  return out;
}

// What a finished scenario must have (checked with --strict, on top of validatePack).
export function requiredParts(pack) {
  const out = [];
  if (!isText(pack.intro)) out.push('intro is empty; write a short intro that says where the learner is and what to find.');
  const required = requiredIds(pack);
  if (required.length < 2) out.push(`Only ${required.length} element is required; exploring needs at least 2 for there to be something to find.`);
  for (const p of pack.people ?? []) if (p.required && !(p.talk?.lines?.length || p.talk?.topics?.length)) out.push(`Required person "${p.id}" has no talk lines or topics.`);
  return out;
}
