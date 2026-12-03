// Words for the things a pack lists: a person's name, and the line a checklist shows for each required element.
const cap = (id) => id.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

export function createLabels(pack) {
  const people = new Map((pack.people ?? []).map((p) => [p.id, p]));
  const reads = new Map((pack.readables?.items ?? []).map((e) => [e.id, e]));
  const api = {
    isPerson: (id) => people.has(id),
    isReadable: (id) => reads.has(id),
    person: (id) => people.get(id),
    readable: (id) => reads.get(id),
    /** a person's name: the pack's name, else the id with a capital */
    name: (id) => people.get(id)?.name ?? cap(id),
    /** the name of a person or a readable */
    title: (id) => (people.has(id) ? api.name(id) : reads.get(id)?.title ?? cap(id)),
    /** "Talk to Kofi" or "Read Buttercup" */
    task: (id) => (people.has(id) ? 'Talk to ' + api.name(id) : 'Read ' + (reads.get(id)?.title ?? cap(id))),
    /** a room's name: the pack's rooms.<id>.name, else the id with a capital */
    room: (id) => pack.rooms?.[id]?.name ?? cap(id),
    /** every element the learner can use: people, then readables, in pack order */
    all: () => [...people.keys(), ...reads.keys()],
  };
  return api;
}
