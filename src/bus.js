// A tiny event bus. The engine emits; a UI layer (later) subscribes.
//   'target'             { id, kind, object, source } or { id: null } when nothing is in reach
//   'activate'           { id, kind, object, preventDefault() }  (a listener can stop the default action)
//   'conversation-start' { id, person }
//   'conversation-end'   { id, person }
export function createBus() {
  const subs = new Map();
  return {
    on(type, fn) {
      if (!subs.has(type)) subs.set(type, new Set());
      subs.get(type).add(fn);
      return () => subs.get(type)?.delete(fn);
    },
    off(type, fn) { subs.get(type)?.delete(fn); },
    emit(type, payload = {}) {
      for (const fn of subs.get(type) ?? []) {
        try { fn(payload); } catch (e) { console.error(`bus listener for '${type}' failed:`, e); }
      }
      return payload;
    },
  };
}
