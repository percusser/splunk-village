// Conversation staging, with no dialogue UI: the person turns to the player and talks, the player turns to them,
// walking stops, and the camera eases to a two-shot over the player's shoulder. Q, Escape or end() undoes it.
// In a team talk (talk.with) the teammates turn to the player too, but the shot stays on the person talked to: a cut
// to whoever had the line and back was harsh (Tyler, 2026-12-03: "a harsh cut to them, and then back").
// Emits 'conversation-start' and 'conversation-end' on the bus.
import * as THREE from 'three';
import { world, hits } from './kit.js';

export const CONVERSATION = {
  ease: 0.75,          // s, camera blend in and out
  turnRate: 7,         // 1/s, how fast the player turns to face the person
  back: 1.05,          // m, camera behind the player's head, along the line between the two
  side: 0.72,          // m, camera off to the side of that line (over the shoulder)
  height: 1.62,        // m, camera height
  toward: 0.6,         // where the camera aims between the player (0) and the person (1)
  endKeys: ['Escape', 'KeyQ'],
};

export function createConversation({ bus, people, player, cam }) {
  const ray = new THREE.Raycaster(); ray.layers.enableAll();
  const shot = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  const look = new THREE.Vector3(), tmp = new THREE.Vector3(), dir = new THREE.Vector3();
  let person = null, focus = null, side = 1, w = 0, dir01 = 0;   // person: who was talked to; focus: who the shot is on

  /** Is the straight line a -> b clear of walls and glass? Returns the free distance along it. */
  function clear(a, b) {
    dir.subVectors(b, a); const len = dir.length(); dir.normalize();
    ray.set(a, dir); ray.far = len;
    const hit = ray.intersectObjects(world.blockers, false)[0];
    return hit ? hit.distance : len;
  }
  // keep the camera out of walls, furniture and other people: a point 0.18 m clear of every floor collider
  const roomFor = (v) => !world.colliders.some((c) => hits(c, v.x, v.z, 0.18));
  /** Does someone else's body (a 0.28 m post from the floor to the top of the head) cross the line a -> b? */
  function inTheWay(a, b, q) {
    const ex = b.x - a.x, ez = b.z - a.z, L = ex * ex + ez * ez || 1;
    const t = THREE.MathUtils.clamp(((q.x - a.x) * ex + (q.z - a.z) * ez) / L, 0, 1);
    if (t < 0.05 || t > 0.95) return false;
    const y = a.y + (b.y - a.y) * t;
    return Math.hypot(a.x + ex * t - q.x, a.z + ez * t - q.z) < 0.28 && y < q.headY + 0.15;
  }
  function frame(p) {
    const dx = p.x - player.x, dz = p.z - player.z, d = Math.hypot(dx, dz) || 1;
    const fx = dx / d, fz = dz / d, rx = -fz, rz = fx;   // forward from the player to the person, and its right
    const head = new THREE.Vector3(player.x, 1.55, player.z);
    const face = new THREE.Vector3(p.x, p.headY - 0.05, p.z);
    // candidates: over either shoulder, then swung wider round the player, from the full distance in toward the
    // player. The first with a clear view of the person's face, past walls, glass and other people, wins.
    let best = null;
    // the shoulder the last shot used comes first, so a cut to a teammate stays on one side when that side is clear
    for (const back of [1, 0.8, 0.62, 0.45]) for (const s of [side, -side, 1.9 * side, -1.9 * side]) {
      const b = CONVERSATION.back * back, sd = CONVERSATION.side * (0.6 + 0.4 * back);
      const want = new THREE.Vector3(player.x - fx * b + rx * s * sd, CONVERSATION.height, player.z - fz * b + rz * s * sd);
      const full = head.distanceTo(want), free = clear(head, want);
      const pos = free < full ? head.clone().lerp(want, Math.max(0, (free - 0.2) / full)) : want;
      const seen = clear(pos, face) >= pos.distanceTo(face) - 0.3;
      const open = !people.list.some((q) => q !== p && inTheWay(pos, face, q));
      const score = (free >= full ? 4 : 0) + (seen ? 2 : 0) + (open ? 3 : 0) + (roomFor(pos) ? 1 : 0) + back * 0.5 - (Math.abs(s) > 1 ? 0.3 : 0);
      if (!best || score > best.score) best = { score, pos, s };
      if (score >= 10.5) break;
    }
    shot.pos.copy(best.pos); side = Math.sign(best.s);
    const y = p.headY * 0.75 + 1.45 * 0.25 - 0.08;
    shot.look.set(player.x + dx * CONVERSATION.toward, y, player.z + dz * CONVERSATION.toward);
  }

  function start(who) {
    const p = typeof who === 'string' ? people.get(who) : who;
    if (!p) { console.warn('conversation: nobody called', who); return false; }
    if (person === p) return true;
    if (person) end();
    person = focus = p; side = 1; dir01 = 1;
    people.engage(p, player.x, player.z);
    // a team talk: the teammates in it (talk.with) turn to the player too, and speak their own lines
    for (const id of p.spec?.talk?.with ?? []) { const q = people.get(id); if (q && !q.convo) people.engage(q, player.x, player.z); }
    frame(p);
    bus.emit('conversation-start', { id: p.id, person: p });
    return true;
  }
  function end() {
    if (!person) return false;
    const p = person, f = focus ?? person; person = focus = null; dir01 = -1;
    people.release(p);
    for (const id of p.spec?.talk?.with ?? []) { const q = people.get(id); if (q?.convo) people.release(q); }
    // leave the walking camera behind the player, looking at the person last in the shot, so the blend back is short
    cam.yaw = Math.atan2(-(f.x - player.x), -(f.z - player.z));
    bus.emit('conversation-end', { id: p.id, person: p });
    return true;
  }
  addEventListener('keydown', (e) => { if (CONVERSATION.endKeys.includes(e.code) && person) end(); });

  function update(dt) {
    w = THREE.MathUtils.clamp(w + (dir01 * dt) / CONVERSATION.ease, 0, 1);
    if (person) {
      const to = focus ?? person, want = Math.atan2(to.x - player.x, to.z - player.z);
      const err = Math.atan2(Math.sin(want - player.heading), Math.cos(want - player.heading));
      player.heading += err * Math.min(1, dt * CONVERSATION.turnRate);
    }
  }
  /** Blend the walking camera (already placed, aimed at baseLook) toward the two-shot. */
  function applyCamera(camera, baseLook) {
    if (w <= 0) return;
    const e = w * w * (3 - 2 * w);
    camera.position.lerp(shot.pos, e);
    look.copy(baseLook).lerp(shot.look, e);
    camera.lookAt(look);
  }
  return {
    start, end, update, applyCamera, shot,
    get active() { return person; },
    get focus() { return focus; },
    get locked() { return !!person; },
    get blend() { return w; },
  };
}
