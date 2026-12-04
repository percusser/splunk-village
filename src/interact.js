// Interaction: which person or object the player is about to use, and using it.
//
// A target is any Object3D with userData.interact = { id, kind } (people get one from people.js). The current target
// is the mouse hover (a ray against the target's own meshes, not a marker) when there is one in range, otherwise the
// nearest target within reach that the player's body faces and the camera can see. It is shown by a heavier black
// outline (drawn by InkRenderer from `highlight`) and the use prompt beside it (placed from `anchor`), and the mouse turns to a pointer over it.
// E, or a click on the hovered target, activates it.
// Emits on the bus: 'target' when the current target changes, 'activate' when it is used.
import * as THREE from 'three';
import { world } from './kit.js';

export const INTERACT = {
  reach: 1.3,          // m, from the player to a thing's footprint
  talkReach: 2.2,      // m, to a person: talking happens at arm's length and across a desk (the receptionist)
  hover: 0.3,          // m, a hovered target can be this much further away
  hoverFacing: Math.PI, // rad, a hovered target can be in any direction: a click turns the player to face it (talking and reading do that)
  facing: 0.85,        // rad, the target must be within this of the way the player faces
  onScreen: 0.95,      // share of the half-width from the middle of the screen the target must be inside
  hoverHz: 12,         // mouse rays per second at most
  clickSlop: 6,        // px, a press that moves further than this is a camera drag, not a click
  glow: { fade: 0.15 },   // s, the highlight fades in and out
  key: 'KeyE',
};

export function createInteract({ scene, camera, dom, bus, player, isLocked = () => false }) {
  const targets = [];
  let current = null, hover = null;
  const fading = new Set();

  function describe(obj) {
    const meshes = [];
    obj.traverse((o) => { if (o.isMesh && !o.userData.isHighlight) meshes.push(o); });
    const t = { ...obj.userData.interact, object: obj, meshes, glow: 0, overlays: null, box: null };
    if (!t.person) { obj.updateMatrixWorld(true); t.box = new THREE.Box3().setFromObject(obj); }
    return t;
  }
  /** Find every tagged object in the scene again (call after adding or removing targets). */
  function refresh() {
    const seen = new Set(targets.map((t) => t.object));
    scene.traverse((o) => { if (o.userData.interact && !seen.has(o)) targets.push(describe(o)); });
    for (let i = targets.length - 1; i >= 0; i--) {
      let o = targets[i].object; while (o.parent) o = o.parent;
      if (o !== scene || !targets[i].object.userData.interact) targets.splice(i, 1);
    }
  }
  /** Tag an object and make it a target now. */
  function register(obj, data) { obj.userData.interact = data; refresh(); return targets.find((t) => t.object === obj); }

  // ---------------------------------------------------------------- distance and facing
  const c = new THREE.Vector3(), fwd = new THREE.Vector3();
  function where(t) {
    if (t.person) return { x: t.person.x, z: t.person.z, r: 0.25 };
    const b = t.box;
    const x = THREE.MathUtils.clamp(player.x, b.min.x, b.max.x), z = THREE.MathUtils.clamp(player.z, b.min.z, b.max.z);
    return { x, z, r: 0, cx: (b.min.x + b.max.x) / 2, cz: (b.min.z + b.max.z) / 2 };
  }
  const limitOf = (t) => (t.person ? INTERACT.talkReach : INTERACT.reach);
  function reachOf(t) {
    const w = where(t);
    return Math.max(0, Math.hypot(w.x - player.x, w.z - player.z) - w.r);
  }
  // The body decides: someone behind the player is never the target, wherever the camera points. The target must
  // also be in front of the camera and on the screen.
  function centerOf(t) {
    if (t.person) return c.set(t.person.x, t.person.headY - 0.35, t.person.z);
    return t.box.getCenter(c);
  }
  function facingOf(t) {
    const p = centerOf(t);
    const a = Math.atan2(p.x - player.x, p.z - player.z);
    return Math.abs(Math.atan2(Math.sin(a - player.heading), Math.cos(a - player.heading)));
  }
  function onScreen(t) {
    const p = centerOf(t).project(camera);
    return p.z < 1 && Math.abs(p.x) < INTERACT.onScreen && Math.abs(p.y) < 1;
  }
  function nearest() {
    let best = null, score = Infinity;
    for (const t of targets) {
      const d = reachOf(t); if (d > limitOf(t)) continue;
      const f = facingOf(t); if (f > INTERACT.facing || !onScreen(t)) continue;
      const s = 0.6 * d / limitOf(t) + f;   // what the player faces counts for more than which is a step closer
      if (s < score) { score = s; best = t; }
    }
    return best;
  }

  // ---------------------------------------------------------------- mouse
  const ray = new THREE.Raycaster(); ray.layers.enableAll();
  const ndc = new THREE.Vector2(); let pointerIn = false, moved = true, sinceRay = 1, press = null;
  const looking = () => document.pointerLockElement === dom;   // Mouse look: aim with the middle of the screen
  dom.addEventListener('pointermove', (e) => {
    const r = dom.getBoundingClientRect();
    if (looking()) ndc.set(0, 0);
    else ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    pointerIn = true; moved = true;
    if (looking()) return;
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > INTERACT.clickSlop) { press.drag = true; hover = null; setCursor(); }
  });
  dom.addEventListener('pointerleave', () => { pointerIn = false; moved = true; });
  dom.addEventListener('pointerdown', (e) => { press = { x: e.clientX, y: e.clientY, drag: false }; });
  dom.addEventListener('pointerup', (e) => {
    const click = press && !press.drag; press = null; moved = true; setCursor();
    if (!click || isLocked() || e.button !== 0) return;
    if (looking()) { if (current) activate(current); return; }
    if (hover) { activate(hover); return; }
    // nothing in reach under the mouse: the player walks there (src/main.js), to a far person or the floor
    api.onClick?.(ndc.clone(), pickFar());
  });
  // A person or thing under the mouse at any distance the eye can see (click to walk to them). The body under the
  // mouse wins over a nearer person whose bounds the ray only passes; a click beside a body still counts when no
  // body is hit. What hides the point that was clicked (a wall, a pane) cancels it; a desk or a counter below a
  // seated person's head does not. A click on a lead's speech bubble is a click on the lead.
  // strict: only a body or a bubble the ray really hits (for the cursor), not the nearest person it passes
  function pickFar(strict = false) {
    ray.setFromCamera(ndc, camera);
    let best = null, bestD = Infinity, near = null, nearD = Infinity;
    for (const t of targets) {
      const box = t.person ? new THREE.Box3().setFromCenterAndSize(c.set(t.person.x, 0.9, t.person.z), new THREE.Vector3(1.0, 1.9, 1.0)) : t.box;
      if (!ray.ray.intersectsBox(box)) continue;
      const hit = ray.intersectObjects(t.meshes, false)[0];
      if (hit && hit.distance < bestD && hit.distance < 30) { bestD = hit.distance; best = t; }
      if (t.person) { const d = ray.ray.origin.distanceTo(c); if (d < nearD && d < 30) { nearD = d; near = t; } }
    }
    // the bubble is in front of whoever the ray reaches behind it
    const m = api.markerPick?.(ray), lead = m && m.distance < bestD && targets.find((x) => x.id === m.id);
    if (lead) { best = lead; bestD = m.distance; }
    if (!best && !strict) { best = near; bestD = nearD; }
    if (!best) return null;
    ray.far = bestD;
    const wall = ray.intersectObjects(world.blockers, false)[0];
    ray.far = Infinity;
    return wall ? null : best;
  }
  function pick() {
    if ((!pointerIn && !looking()) || press?.drag) return null;
    if (looking()) ndc.set(0, 0);
    ray.setFromCamera(ndc, camera);
    let best = null, bestD = Infinity;
    // cheap test first: the ray must pass the target's bounds; then the mesh itself (skinned meshes in their pose)
    for (const t of targets) {
      if (reachOf(t) > limitOf(t) + INTERACT.hover || facingOf(t) > INTERACT.hoverFacing) continue;
      const box = t.person ? new THREE.Box3().setFromCenterAndSize(c.set(t.person.x, 0.9, t.person.z), new THREE.Vector3(1.4, 1.9, 1.4)) : t.box;
      if (!ray.ray.intersectsBox(box)) continue;
      const hit = ray.intersectObjects(t.meshes, false)[0];
      if (hit && hit.distance < bestD) { bestD = hit.distance; best = t; }
    }
    if (!best) return null;
    ray.far = bestD;
    const wall = ray.intersectObjects(world.blockers, false)[0];
    ray.far = Infinity;
    return wall ? null : best;
  }

  // ---------------------------------------------------------------- highlight
  // The outline color fades in on the current target and out on the last one; the renderer draws the one with the
  // most glow. x0..x1 is where it sits across the screen, so the gradient runs pink to orange across it.
  const corner = new THREE.Vector3();
  function boxOf(t) {
    return t.person ? new THREE.Box3().setFromCenterAndSize(c.set(t.person.x, t.person.headY / 2 + 0.1, t.person.z), new THREE.Vector3(0.6, t.person.headY + 0.3, 0.6)) : t.box;
  }
  function stepGlow(dt) {
    let top = null;
    for (const t of fading) {
      const want = t === current && !isLocked() ? 1 : 0;
      const k = dt / INTERACT.glow.fade;
      t.glow = want > t.glow ? Math.min(1, t.glow + k) : Math.max(0, t.glow - k);
      if (t.glow === 0 && want === 0) fading.delete(t);
      else if (!top || t.glow > top.glow) top = t;
    }
    if (!top) { api.highlight = null; api.anchor = null; return; }
    const b = boxOf(top); let x0 = 1, x1 = 0, y0 = 1, y1 = 0;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(camera);
      if (corner.z > 1) { x0 = 0; x1 = 1; y0 = 0; y1 = 1; break; }   // a corner behind the camera: use the whole screen
      const x = THREE.MathUtils.clamp((corner.x + 1) / 2, 0, 1), y = THREE.MathUtils.clamp((corner.y + 1) / 2, 0, 1);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    api.highlight = { meshes: top.meshes.filter((m) => !m.material.transparent), glow: top.glow, rect: [x0, y0, x1, y1] };
    api.anchor = top === current ? anchorOf(top) : null;
  }

  // Where the "E Talk" pill goes (screen pixels; src/ui/reader.js places it): beside the target's outline on screen,
  // level with a person's head or the upper part of a thing. `rect` is the target's outline bounds and `avoid` the
  // player's own character, so the UI can pick the side (right first) where the pill touches neither.
  const right = new THREE.Vector3(), pt = new THREE.Vector3();
  const toPx = (v) => { v.project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight, v.z]; };
  function rectOfPoints(pts) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const v of pts) { const [x, y, z] = toPx(pt.copy(v)); if (z > 1) continue; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return x0 <= x1 ? [x0, y0, x1, y1] : null;
  }
  // a standing body seen from the camera: shoulders' width, feet to the top of the head
  function bodyRect(x, z, top, half) {
    const v = [];
    for (const y of [0, top]) for (const s of [-half, half]) v.push(new THREE.Vector3(x, y, z).addScaledVector(right, s));
    return rectOfPoints(v);
  }
  // a thing's outline: the world bounds of each of its meshes (much tighter than one box round a statue)
  function thingRect(t) {
    t.meshBoxes ??= t.meshes.map((m) => { m.geometry.computeBoundingBox?.(); return m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld); });
    const v = [];
    for (const b of t.meshBoxes) for (let i = 0; i < 8; i++) v.push(new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z));
    return rectOfPoints(v);
  }
  function anchorOf(t) {
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    let rect, y;
    if (t.person) {
      rect = bodyRect(t.person.x, t.person.z, t.person.headY + 0.1, 0.22);
      y = toPx(pt.set(t.person.x, t.person.headY - 0.05, t.person.z))[1];
    } else {
      rect = thingRect(t);
      if (rect) y = rect[1] + Math.min(60, (rect[3] - rect[1]) * 0.3);
    }
    if (!rect) return null;
    return { rect, y, avoid: bodyRect(player.x, player.z, 1.85, 0.26) };
  }

  // the mouse: an arrow, a pointer over something usable, a closed hand while dragging the camera
  let cursor = '', farHover = null;
  function setCursor() {
    const want = press?.drag ? 'grabbing' : (hover || farHover) && !isLocked() ? 'pointer' : '';
    if (want !== cursor) { cursor = want; dom.style.cursor = want; }
  }

  // ---------------------------------------------------------------- per frame
  function setCurrent(t, source) {
    if (t === current) return;
    current = t;
    if (t) fading.add(t);
    bus.emit('target', t ? { id: t.id, kind: t.kind, object: t.object, source } : { id: null });
  }
  function update(dt) {
    if (isLocked()) { stepGlow(dt); setCursor(); return; }
    sinceRay += dt;
    // a person or thing further off under the mouse gets the pointer too, since a click walks to them
    if (moved && sinceRay >= 1 / INTERACT.hoverHz) { hover = pick(); farHover = !hover && pointerIn && !looking() && !press?.drag ? pickFar(true) : null; moved = false; sinceRay = 0; }
    else if (hover && (reachOf(hover) > limitOf(hover) + INTERACT.hover || facingOf(hover) > INTERACT.hoverFacing)) hover = null;
    // the camera or a person can move under a still mouse: re-test now and then
    if (!moved && sinceRay > 0.25 && pointerIn) moved = true;
    if (hover) setCurrent(hover, 'hover'); else setCurrent(nearest(), 'proximity');
    stepGlow(dt);
    setCursor();
  }

  function activate(t = current) {
    if (!t) return null;
    const ev = { id: t.id, kind: t.kind, object: t.object, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    bus.emit('activate', ev);
    if (!ev.defaultPrevented) api.onActivate?.(t, ev);
    return ev;
  }
  addEventListener('keydown', (e) => { if (e.code === INTERACT.key && !e.repeat && !isLocked()) activate(); });

  refresh();
  const api = {
    targets, refresh, register, update, activate, pickFar, limitOf, reachOfTarget: reachOf,
    get current() { return current; }, get hover() { return hover; },
    /** distance from the player to a target, by id (for tests) */
    reachOf: (id) => { const t = targets.find((x) => x.id === id); return t ? reachOf(t) : null; },
    onActivate: null,
    /** set by the engine: (raycaster) -> { id, distance } of the lead whose bubble the ray hits, or null */
    markerPick: null,
    /** a click that used nothing in reach: (ndc, a far target or null) */
    onClick: null,
    /** for the renderer: the target to outline, see stepGlow */
    highlight: null,
    /** for the UI: where to put the use prompt, screen pixels ({ x: the target's right edge, y }) or null */
    anchor: null,
  };
  return api;
}
