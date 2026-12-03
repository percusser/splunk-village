// Reading: using a thing that has words on it (a plaque, a binder, a poster, a resource stand). Walking stops, the
// camera eases to a close-up that keeps the thing on the left of the screen, and the reader panel (src/ui/reader.js)
// opens on the right. What the learner has read goes into the notebook. The notebook can also be opened on its own.
// The words come from the pack's `readables`: one entry per interact id. No UI is drawn here.
// Emits 'read-open' { id, entry, isNew } / 'read-close' { id }, and 'notebook-open' / 'notebook-close' on the bus.
import * as THREE from 'three';
import { world } from './kit.js';

export const READING = {
  ease: 0.6,           // s, camera blend in and out
  margin: 0.05,        // share of the screen width kept clear left of the thing and between it and the panel
  fitY: 0.8,           // the thing's top and bottom stay inside this much of the half-height from the middle
  minDist: 0.95, maxDist: 6.5,          // m, camera to the thing's center
  eyeY: [0.9, 1.7],    // m, the camera height stays in a standing person's range
  flatTilt: 0.62,      // rad, look down on a flat thing (a binder lying open) from this angle
  closeKeys: ['Escape', 'KeyQ'], notebookKey: 'KeyN',
  storeKey: 'exploration-notebook',
};

/** The notebook: which entries have been read, and where each long read was left. Kept in this browser only. */
export function createNotebook(data, storeKey = READING.storeKey) {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(storeKey) ?? '{}') ?? {}; } catch { saved = {}; }
  const found = new Set((saved.found ?? []).filter((id) => data.items.some((e) => e.id === id)));
  const marks = { ...(saved.marks ?? {}) };
  const save = () => { try { localStorage.setItem(storeKey, JSON.stringify({ found: [...found], marks })); } catch { /* private window: keep it for this visit */ } };
  return {
    has: (id) => found.has(id),
    add(id) { if (found.has(id)) return false; found.add(id); save(); return true; },
    /** the first block of the page the learner was on, so a resize or a new layout still lands on the same words */
    mark: (id) => marks[id] ?? 0,
    setMark(id, block) { marks[id] = block; save(); },
    area(area) {
      const all = data.items.filter((e) => e.area === area);
      return { name: data.areas?.[area] ?? area, found: all.filter((e) => found.has(e.id)).length, total: all.length };
    },
    /** every area, in data order, with the entries found in it */
    areas() {
      return Object.keys(data.areas ?? {}).map((a) => ({ id: a, ...this.area(a), entries: data.items.filter((e) => e.area === a && found.has(e.id)) }));
    },
    get size() { return found.size; },
  };
}

export function createReading({ bus, player, cam, camera, data, storeKey }) {
  const notebook = createNotebook(data, storeKey);
  const byId = new Map(data.items.map((e) => [e.id, e]));
  const ray = new THREE.Raycaster(); ray.layers.enableAll();
  const shot = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  const look = new THREE.Vector3();
  let active = null, w = 0, dir01 = 0;

  /** free distance from a along the unit direction d, up to len, clear of walls and glass */
  function free(a, d, len) {
    ray.set(a, d); ray.far = len;
    const hit = ray.intersectObjects(world.blockers, false)[0];
    return hit ? hit.distance : len;
  }

  // The close-up: from the player's side of the thing, aimed to the right of it so it sits in the middle of the free
  // part of the screen (left of the panel; `room` is the panel's left edge as a share of the width), and pulled back
  // until every corner of its bounds lands inside that part with a margin. Checked by projecting the corners.
  const probe = new THREE.PerspectiveCamera(), corner = new THREE.Vector3();
  function aim(pos, c, at, tanH) {
    const toC = new THREE.Vector3().subVectors(c, pos);
    const horiz = Math.hypot(toC.x, toC.z) || 1;
    const fx = toC.x / horiz, fz = toC.z / horiz, rx = -fz, rz = fx;   // forward on the floor, and its right
    const off = Math.atan((1 - 2 * at) * tanH);                         // angle between the aim and the thing
    return new THREE.Vector3(pos.x + (fx * Math.cos(off) + rx * Math.sin(off)) * horiz, c.y, pos.z + (fz * Math.cos(off) + rz * Math.sin(off)) * horiz);
  }
  function inside(box, pos, look, room) {
    probe.fov = camera.fov; probe.aspect = camera.aspect; probe.near = 0.05; probe.updateProjectionMatrix();
    probe.position.copy(pos); probe.lookAt(look); probe.updateMatrixWorld();
    let x0 = 1, x1 = 0;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(probe);
      const fx = (corner.x + 1) / 2;
      if (corner.z > 1 || Math.abs(corner.y) > READING.fitY) return null;
      x0 = Math.min(x0, fx); x1 = Math.max(x1, fx);
    }
    return x0 > READING.margin && x1 < room - READING.margin ? (x0 + x1) / 2 : null;
  }
  function frame(box, room) {
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    const flat = s.y < 0.35 * Math.max(s.x, s.z);
    // from the thing toward where the player stands; a little either side if a wall is in the way.
    // An upright thing is seen level from standing height, a flat one from above.
    const base = Math.atan2(player.x - c.x, player.z - c.z);
    const up = flat ? Math.sin(READING.flatTilt) : 0, across = flat ? Math.cos(READING.flatTilt) : 1;
    let best = null;
    for (const da of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1]) {
      const a = base + da;
      const d = new THREE.Vector3(Math.sin(a) * across, up, Math.cos(a) * across);
      const free_ = free(c, d, READING.maxDist + 0.25) - 0.25;
      const score = free_ - Math.abs(da) * 1.5;
      if (!best || score > best.score) best = { score, d, free: free_ };
      if (free_ >= READING.maxDist) break;
    }
    let at = room / 2;
    const pos = new THREE.Vector3();
    for (let dist = READING.minDist; ; dist *= 1.06) {
      const r = Math.min(dist, Math.max(0.6, best.free));
      pos.copy(c).addScaledVector(best.d, r);
      if (!flat) pos.y = THREE.MathUtils.clamp(c.y, ...READING.eyeY);
      // two passes: aim, see where it actually landed (perspective and tilt move it), correct once
      let look = aim(pos, c, at, tanH);
      const mid = inside(box, pos, look, room);
      if (mid !== null) { at += room / 2 - mid; look = aim(pos, c, at, tanH); }
      if ((mid !== null && inside(box, pos, look, room) !== null) || dist >= READING.maxDist || r < dist) {
        shot.pos.copy(pos); shot.look.copy(look); break;
      }
      at = room / 2;
    }
    return c;
  }

  /** Open what a thing says. `target` is an interact target (or null to read from the notebook, camera unchanged). */
  function open(id, target = null) {
    const entry = byId.get(id) ?? api.extra?.(id);
    if (!entry) return false;
    if (active) close();
    const staged = !!target?.box;
    // an extra entry (a room summary) is not a readable: it is never counted as found
    const isNew = byId.has(id) ? notebook.add(id) : false;
    active = { id, entry, target };
    bus.emit('read-open', { id, entry, isNew, staged });
    // frame after the panel is up, so the close-up knows how much of the screen is free
    if (staged) {
      const c = frame(target.box, api.room?.() ?? 0.5);
      player.heading = Math.atan2(c.x - player.x, c.z - player.z);
      dir01 = 1;
    }
    return true;
  }
  function close() {
    if (!active) return false;
    const a = active; active = null; dir01 = -1;
    if (a.notebook) { bus.emit('notebook-close', {}); return true; }
    if (a.target?.box) {
      // leave the walking camera behind the player, looking at the thing, so the blend back is short
      const c = a.target.box.getCenter(new THREE.Vector3());
      cam.yaw = Math.atan2(-(c.x - player.x), -(c.z - player.z));
    }
    bus.emit('read-close', { id: a.id });
    return true;
  }
  function openNotebook() {
    if (active?.notebook) return close();
    if (active) close();
    active = { notebook: true };
    bus.emit('notebook-open', { areas: notebook.areas() });
    return true;
  }
  addEventListener('keydown', (e) => {
    if (READING.closeKeys.includes(e.code) && active) { e.preventDefault(); close(); }
    else if (e.code === READING.notebookKey && !e.repeat && !e.metaKey && !e.ctrlKey && (!active || active.notebook) && !api.blocked?.()) openNotebook();
  });

  function update(dt) { w = THREE.MathUtils.clamp(w + (dir01 * dt) / READING.ease, 0, 1); }
  /** Blend the walking camera (already placed, aimed at baseLook) toward the close-up. */
  function applyCamera(c, baseLook) {
    if (w <= 0) return;
    const e = w * w * (3 - 2 * w);
    c.position.lerp(shot.pos, e);
    look.copy(baseLook).lerp(shot.look, e);
    c.lookAt(look);
  }
  const api = {
    open, close, openNotebook, update, applyCamera, notebook, shot,
    has: (id) => byId.has(id), entry: (id) => byId.get(id),
    /** set by the UI: where the reader panel starts, as a share of the screen width from the left */
    room: null,
    /** set by the UI: an entry that is not in the pack's readables (a room summary, 'room:<id>'), or null */
    extra: null,
    /** set by the engine: true while something else (a conversation) holds the controls */
    blocked: null,
    get active() { return active; },
    get locked() { return !!active; },
    get blend() { return w; },
  };
  return api;
}
