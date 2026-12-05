import * as THREE from 'three';
import { PALETTES, usePalette, addLights, InkRenderer, LAYER_NO_INK, LAYER_CHARACTER } from './style.js';
import { loadMap } from './maps/index.js';
import { validatePack } from '../validate-pack.mjs';
import { world, blockedAt } from './kit.js';
import { createNav } from './nav.js';
import { loadCharacter } from './character.js';
import { createEngine } from './engine.js';
import { connectScorm } from 'scorm';
import { createLabels } from './labels.js';
import { createFlow } from './flow.js';
import { createShots } from './shots.js';
import { createHudUI } from './ui/hud.js';
import { createTalkUI } from './ui/talk.js';
import { createMapUI } from './ui/map.js';
import { createScreens } from './ui/screens.js';
import { createSound } from './sound.js';
import { preloadPeople } from './people.js';

const q = new URLSearchParams(location.search);
// the pack: injected as window.__ENGINE_CONTENT__ after the build, else the default in content.js
const pack = window.__ENGINE_CONTENT__ ?? (await import('../content.js')).default;
for (const problem of validatePack(pack)) console.error('pack: ' + problem);
document.title = pack.title;
// The start screens (src/ui/front.js) are up already; everything here loads behind them. The people, most of the
// download, start at once, beside the office and the player, and the start hears how far it has got.
const front = window.__front;
THREE.DefaultLoadingManager.onProgress = (url, loaded, total) => front?.progress(loaded / Math.max(total, 1));
preloadPeople(pack);
const map = await loadMap(pack.map);   // the world: map.build(), map.sun, map.views (src/maps/)
const palette = PALETTES[map.palette];
usePalette(palette);

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
// 1 canvas pixel per CSS pixel (?res=1.5 for sharper ink lines): a retina or ultrawide screen at its full density
// costs 2-4x the pixels every frame for little visible gain
renderer.setPixelRatio(Math.min(window.devicePixelRatio, Number(q.get('res')) || 1));
renderer.shadowMap.enabled = true;
// PCF soft: VSM lost every sun patch at full-floor scale (the whole floor read as shadowed). PCF keeps the
// window shapes, and the toon shader still thresholds them hard.
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(palette.sky);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
camera.layers.enable(LAYER_NO_INK);
camera.layers.enable(LAYER_CHARACTER);

// fill from above and in front (toward the start camera); sun low from the left windows
addLights(scene, { fillDir: new THREE.Vector3(-0.25, 0.8, 0.55), sunDir: map.sun, shadowBox: 26 });
// a weaker second fill from the opposite side, so walls facing north or east read as a mid tone, not the full shadow tone
const backFill = new THREE.DirectionalLight(0xff0000, 0.6);
backFill.position.set(0.25, 0.8, -0.55).normalize().multiplyScalar(10);
scene.add(backFill);
const ink = new InkRenderer(renderer, palette);

// The walking camera's field of view: 50 degrees tall, widened on a narrow window (a phone held upright) so at least
// 40 degrees show across and the player does not fill the screen.
let shots = null, walkFov = 50;
const fovFor = (aspect) => Math.max(50, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(20)) / aspect)));
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  const pr = renderer.getPixelRatio();
  ink.setSize(Math.round(w * pr), Math.round(h * pr));
  camera.aspect = w / h;
  walkFov = fovFor(camera.aspect);
  if (!shots?.active) camera.fov = walkFov;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const heroLoad = loadCharacter(palette);   // downloads while the office is built
await map.build(scene, palette, pack);   // the pack: a map with rooms writes their names on its signs
shots = createShots({ scene, camera, map, walkFov: () => walkFov });
const hero = await heroLoad;
scene.add(hero.root);
window.__character = hero.used; window.__hero = hero;   // for tests

// ---------------------------------------------------------------- player + camera state
// Camera presets: the map's views (src/maps/<map>/data.js). The pack's `start` picks one; ?view= overrides it for tests.
const v = map.views[q.get('view')] ?? map.views[pack.start] ?? map.views.start;
const player = { x: v.pos[0], z: v.pos[1], heading: v.heading ?? v.yaw + Math.PI, speed: 0 };
const cam = { yaw: v.yaw, pitch: v.pitch, dist: v.dist ?? 2.6, pivotY: v.pivotY ?? 1.12 };
const R = 0.22; // body radius: a shoulder's width, so the player fits between chairs the way a person does
// people, interaction and conversations (src/engine.js); window.__engine for tests
const engine = await createEngine({ scene, camera, pack, map, dom: renderer.domElement, player, cam, playerModel: hero.used, cast: q.get('test') === 'sit' ? 'none' : undefined });
window.__engine = engine;

// the run: title card, play, questions, end screen (src/flow.js), the LMS report, and the screens that show them
const lms = connectScorm();
const labels = createLabels(pack);
const flow = createFlow({ engine, pack, lms, labels });
engine.flow = flow;
engine.shots = shots;
engine.sound = createSound({ bus: engine.bus, audio: front?.audio });
createHudUI({ engine, flow, labels });
createTalkUI({ engine, flow, labels });
createScreens({ engine, flow, labels, shots, camera, map });
createMapUI({ engine, flow, labels, player, shots });
const onFlow = () => {
  engine.held = flow.state !== 'play';
  if (flow.state === 'title' || flow.state === 'brief') shots.enter('title');
  else if (flow.state === 'end') shots.enter('end');
  else if (!['menu', 'help', 'map'].includes(flow.state)) shots.leave();
  ink.shadowDirty = true;
};
engine.bus.on('flow', onFlow);
onFlow();
const WALK_SPEED = 2.0; // m/s, a quick walk; the walk clip's timeScale follows it so the feet stay planted
const TURN_SPEED = 2.4; // rad/s, A and D turn the player
const BACK_SPEED = 0.55; // share of the walk speed when stepping back with S

// ---------------------------------------------------------------- settings
// Mouse look (Tyler, 2026-12-02): off by default (click to walk). On: the pointer hides, the mouse turns
// the view and WASD move relative to it; a click uses what is in the middle of the screen; Esc gives the pointer back.
const SETTINGS_KEY = 'exploration-settings';
let saved = {}; try { saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') ?? {}; } catch { saved = {}; }
const settings = engine.settings = {
  get mouseLook() { return !!saved.mouseLook; },
  set mouseLook(on) {
    saved.mouseLook = !!on; try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(saved)); } catch { /* private window */ }
    if (!on && document.pointerLockElement) document.exitPointerLock();
    route = null; engine.bus.emit('settings', { mouseLook: !!on });
  },
};
const dom = renderer.domElement;
const lockPointer = () => { if (settings.mouseLook && flow.state === 'play' && !engine.locked && !document.pointerLockElement) dom.requestPointerLock?.()?.catch?.(() => {}); };
document.addEventListener('pointerlockchange', () => engine.bus.emit('pointerlock', { locked: document.pointerLockElement === dom }));

const keys = new Set();
const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
addEventListener('keydown', (e) => {
  keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault();
  if (MOVE_KEYS.includes(e.code)) route = null;   // the keys take over from a click-to-walk
  // testing only (?debug=1): 1 to 5 change his face (neutral, happy, worried, annoyed, surprised)
  const n = q.get('debug') === '1' && /^(Digit|Numpad)([1-5])$/.exec(e.code);
  if (n && hero.expressions.length) hero.setExpression(hero.expressions[+n[2] - 1]);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

// a drag turns the view and the player with it, so W then walks where the camera looks (Tyler, 2026-12-03: "dragging
// with the mouse should also turn the player"); while walking a clicked route the player keeps to the route
let drag = null, heldView = 0;
dom.addEventListener('pointerdown', (e) => {
  if (settings.mouseLook) { if (!document.pointerLockElement) { lockPointer(); e.stopImmediatePropagation(); } return; }
  drag = { x: e.clientX, y: e.clientY }; dom.setPointerCapture(e.pointerId);
});
dom.addEventListener('pointermove', (e) => {
  if (document.pointerLockElement === dom) {
    if (engine.locked) return;
    cam.yaw -= e.movementX * 0.0025;
    cam.pitch = THREE.MathUtils.clamp(cam.pitch - e.movementY * 0.002, -0.6, 0.35);
    return;
  }
  if (!drag || engine.locked) return;
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 1) return;
  cam.yaw -= (e.clientX - drag.x) * 0.005;
  cam.pitch = THREE.MathUtils.clamp(cam.pitch - (e.clientY - drag.y) * 0.004, -0.6, 0.35);
  if (!route) player.heading = cam.yaw + Math.PI;
  drag = { x: e.clientX, y: e.clientY }; heldView = 1.5;
});
dom.addEventListener('pointerup', () => (drag = null));
dom.addEventListener('wheel', (e) => { cam.dist = THREE.MathUtils.clamp(cam.dist + e.deltaY * 0.002, 1.6, 4.5); }, { passive: true });

const collide = (x, z) => blockedAt(x, z, R);

// ---------------------------------------------------------------- click to walk
const nav = createNav(R);
let route = null;   // { pts, i, target, stuck, last }
// the ring where a click sends the learner: the brand gradient (magenta to orange) across it, with a white ring inside
// so it reads on any floor. Neither brand color is used alone (docs/splunk-brand-colors.md).
const markerGeo = new THREE.RingGeometry(0.17, 0.26, 48).rotateX(-Math.PI / 2);
{
  const pos = markerGeo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp(pos.getX(i) / 0.52 + 0.5, 0, 1);
    c.setRGB(1, (0x90 / 255) * t, (0x7f / 255) * (1 - t), THREE.SRGBColorSpace).toArray(col, i * 3);
  }
  markerGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
const marker = new THREE.Mesh(markerGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
marker.add(new THREE.Mesh(new THREE.RingGeometry(0.13, 0.17, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })));
marker.children[0].renderOrder = 2; marker.children[0].layers.set(LAYER_NO_INK);
const markerFade = (o) => { marker.material.opacity = marker.children[0].material.opacity = o; return o; };
marker.position.y = 0.03; marker.visible = false; marker.renderOrder = 2; marker.layers.set(LAYER_NO_INK);
scene.add(marker);
// every click answers on the floor (Tyler, 2026-12-03: "there is no feedback on screen when I click on something"):
// the marker pops in where the walk ends, and a ring spreads out from it and fades
const ripple = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.19, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }));
ripple.renderOrder = 3; ripple.layers.set(LAYER_NO_INK); ripple.visible = false; scene.add(ripple);
const CLICK = { pop: 0.22, ring: 0.55, grow: 2.6 };   // s the marker takes to pop in; s the ring lasts; how far it spreads (x)
let clickT = 99;
function clicked(x, z) { clickT = 0; ripple.position.set(x, 0.035, z); ripple.visible = true; }
function animateClick(dt) {
  clickT += dt;
  const pop = Math.min(1, clickT / CLICK.pop), u = Math.min(1, clickT / CLICK.ring);
  marker.scale.setScalar(0.55 + 0.45 * (1 - (1 - pop) ** 3) + 0.12 * Math.sin(Math.PI * pop));
  ripple.scale.setScalar(1 + (CLICK.grow - 1) * (1 - (1 - u) ** 2));
  ripple.material.opacity = 0.9 * (1 - u);
  if (u >= 1) ripple.visible = false;
}
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), floorRay = new THREE.Raycaster(), hitP = new THREE.Vector3();
floorRay.layers.enableAll();
engine.interact.onClick = (ndc, far) => {
  if (settings.mouseLook || engine.locked || flow.state !== 'play') return;
  floorRay.setFromCamera(ndc, camera);
  let gx, gz;
  if (far) {
    const t = far.person ?? far.box.getCenter(new THREE.Vector3());
    gx = t.x; gz = t.z;
  } else {
    if (!floorRay.ray.intersectPlane(floorPlane, hitP)) return;
    const wall = floorRay.intersectObjects(world.blockers, false)[0];
    if (wall && wall.distance < floorRay.ray.origin.distanceTo(hitP)) {
      // a click on a wall: the floor at its foot, on the near side
      const back = floorRay.ray.direction.clone().setY(0).normalize();
      gx = wall.point.x - back.x * 0.3; gz = wall.point.z - back.z * 0.3;
    } else { gx = hitP.x; gz = hitP.z; }
  }
  // To a person: as near as the floor allows. When that spot cannot be walked to, or ends out of talking reach (the
  // receptionist's side of the front desk), try the spots between the person and the player instead.
  let pts = null;
  if (far?.person) {
    const dx = player.x - gx, dz = player.z - gz, d = Math.hypot(dx, dz) || 1, reach = engine.interact.limitOf(far) - 0.1;
    for (const back of [0, 0.8, 1.2, 1.6, 2.0]) {
      if (back >= d) break;
      const p = nav.path(player.x, player.z, gx + (dx / d) * back, gz + (dz / d) * back), e = p?.[p.length - 1];
      if (e && Math.hypot(e.x - gx, e.z - gz) - 0.25 <= reach) { pts = p; break; }
    }
  }
  pts ??= nav.path(player.x, player.z, gx, gz);
  if (!pts) { route = null; marker.visible = false; return; }
  route = { pts, i: 0, target: far, stuck: 0 };
  const end = pts[pts.length - 1];
  // the marker stands where the walk ends, a person's too, until the player gets there (Tyler, 2026-12-04: "We need
  // the visual animated indicator wherever it is I click to show thats where I'm walking")
  marker.position.set(end.x, 0.03, end.z);
  marker.visible = true; markerFade(1);
  clicked(end.x, end.z);
};
window.__nav = nav; window.__walkTo = (x, z) => { const pts = nav.path(player.x, player.z, x, z); route = pts && { pts, i: 0, target: null, stuck: 0 }; return pts; };

// one step of walking along direction (mx, mz) at speed sp m/s; slides along what it meets; returns ground speed
function step(mx, mz, sp, dt) {
  const x0 = player.x, z0 = player.z, d = sp * dt;
  const nx = player.x + mx * d, nz = player.z + mz * d;
  if (!collide(nx, nz)) { player.x = nx; player.z = nz; }
  else { if (!collide(nx, player.z)) player.x = nx; if (!collide(player.x, nz)) player.z = nz; }
  return Math.hypot(player.x - x0, player.z - z0) / Math.max(dt, 1e-6);
}
const turnToward = (target, k) => { let dh = target - player.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); player.heading += dh * Math.min(1, k); };
const easeYaw = (target, k) => { let d = target - cam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); cam.yaw += d * Math.min(1, k); };

function move(dt) {
  heldView = Math.max(0, heldView - dt);
  animateClick(dt);
  marker.visible && !route && markerFade(marker.material.opacity - dt * 3) <= 0 && (marker.visible = false);
  if (engine.locked) { route = null; return 0; }
  const k = (a, b) => keys.has(a) || keys.has(b);
  const fwd = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0);
  const side = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0);
  if (document.pointerLockElement === dom) {
    // mouse look: WASD relative to the camera, A and D step sideways
    if (!fwd && !side) return 0;
    const f = new THREE.Vector3(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw)), r = new THREE.Vector3(-f.z, 0, f.x);
    const m = f.multiplyScalar(fwd).addScaledVector(r, side).normalize();
    turnToward(Math.atan2(m.x, m.z), dt * 12);
    return step(m.x, m.z, WALK_SPEED, dt);
  }
  if (fwd || side) {
    // keys: W and S walk the way the player faces, A and D turn; the camera swings round behind
    player.heading -= side * TURN_SPEED * dt;
    let moving = 0;
    if (fwd) moving = step(Math.sin(player.heading) * fwd, Math.cos(player.heading) * fwd, WALK_SPEED * (fwd < 0 ? BACK_SPEED : 1), dt);
    if (!heldView) easeYaw(player.heading + Math.PI, dt * 4);
    return moving;
  }
  if (!route) return 0;
  // click to walk
  if (route.target) {
    const t = route.target, stopAt = t.person ? 1.2 : 0.6;
    if (engine.interact.reachOfTarget(t) <= stopAt) {
      const c = t.person ?? t.box.getCenter(new THREE.Vector3());
      player.heading = Math.atan2(c.x - player.x, c.z - player.z);
      route = null; engine.interact.activate(t); return 0;
    }
  }
  const p = route.pts[route.i], dx = p.x - player.x, dz = p.z - player.z, dist = Math.hypot(dx, dz);
  const last = route.i === route.pts.length - 1;
  if (dist < (last ? 0.06 : 0.2)) {
    if (!last) { route.i++; return 0; }
    // the end of the way: a person across a desk or a table is still in talking reach from here
    const t = route.target; route = null;
    if (t && engine.interact.reachOfTarget(t) <= engine.interact.limitOf(t)) {
      const c = t.person ?? t.box.getCenter(new THREE.Vector3());
      player.heading = Math.atan2(c.x - player.x, c.z - player.z);
      engine.interact.activate(t);
    }
    return 0;
  }
  turnToward(Math.atan2(dx, dz), dt * 10);
  const sp = WALK_SPEED * (last ? Math.max(0.35, Math.min(1, dist / 0.5)) : 1);
  const moving = step(dx / dist, dz / dist, sp, dt);
  // blocked (a person in the way): give up after a moment rather than walk on the spot
  route.stuck = moving < sp * 0.25 ? route.stuck + dt : 0;
  if (route.stuck > 0.6) { if (route.target && engine.interact.reachOfTarget(route.target) <= engine.interact.limitOf(route.target)) engine.interact.activate(route.target); route = null; }
  if (!heldView) easeYaw(player.heading + Math.PI, dt * 1.6);
  return moving;
}

const ray = new THREE.Raycaster();
ray.layers.enableAll(); // glass panes live on the no-ink layer but still stop the camera
const camLook = new THREE.Vector3();
const tmp = new THREE.Vector3(), pivot = new THREE.Vector3(), want = new THREE.Vector3(), dir = new THREE.Vector3();
let camLift = 0, camBoom = 2.6, camInside = false, dtCam = 0.016;
function placeCamera() {
  const f = new THREE.Vector3(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw)); // camera forward on the floor
  const right = new THREE.Vector3(-f.z, 0, f.x);
  const head = new THREE.Vector3(player.x, cam.pivotY, player.z);
  // shoulder pivot, kept inside walls; it moves in toward the head on a narrow window (a phone held upright), where
  // the full 0.55 m would push the player off the left edge
  // and on a short boom (a wall close behind), where the full offset would leave only the wall in view
  pivot.copy(head).addScaledVector(right, 0.55 * Math.min(1, camera.aspect / 1.5) * THREE.MathUtils.clamp(camBoom / 1.6, 0.2, 1));
  dir.subVectors(pivot, head); let len = dir.length(); dir.normalize();
  ray.set(head, dir); ray.far = len + 0.25;
  let hit = ray.intersectObjects(world.blockers, false)[0];
  if (hit) pivot.copy(head).addScaledVector(dir, Math.max(0, hit.distance - 0.25));
  // boom back from the pivot. When a wall behind cuts the boom short, the camera rises over the player instead
  // (up to about 40 degrees more), so zooming out still pulls back in a corner or with a wall at the back.
  const free = (pitch) => {
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    want.copy(pivot).addScaledVector(f, -cam.dist * cp).add(tmp.set(0, -cam.dist * sp, 0));
    dir.subVectors(want, pivot); const L = dir.length(); dir.normalize();
    ray.set(pivot, dir); ray.far = L + 0.25;
    const h = ray.intersectObjects(world.blockers, false)[0];
    return h ? Math.max(0.3, h.distance - 0.25) : L;
  };
  // It rises only as far as that buys a longer boom: beside a full-height wall no rise helps, and a steep look down
  // from close in shows nothing but floor and wall.
  let lift = 0, best = free(cam.pitch);
  if (best < cam.dist * 0.8) {
    for (const extra of [0.18, 0.36, 0.54, 0.72]) {
      const got = free(Math.max(-1.25, cam.pitch - extra));
      if (got > best + 0.3) { best = got; lift = extra; }
      if (got >= cam.dist * 0.8) break;
    }
  }
  camLift += (lift - camLift) * Math.min(1, dtCam * 4);
  const pitch = Math.max(-1.25, cam.pitch - camLift);
  const d = free(pitch);
  camBoom += (d - camBoom) * Math.min(1, dtCam * 8);
  // closer than this the camera is inside the player's back: show the room without the body for that moment
  camInside = d < (camInside ? 0.8 : 0.55);
  camera.position.copy(pivot).addScaledVector(dir, d);
  // the risen camera looks down only part of the way it rose: the people ahead and the marker over the one to talk
  // to stay in the picture, not just the floor at the player's feet
  camLook.copy(pivot).addScaledVector(f, 4).add(tmp.set(0, Math.sin(cam.pitch - camLift * 0.2) * 4, 0));
  camera.lookAt(camLook);
}

// ---------------------------------------------------------------- ?test=sit (scene check only)
// Seats the loaded person on the chair nearest the start spot, playing sit-idle (or ?clip=sit-type), and holds a
// side camera on him (?side=left|right). Seated clips are built at the model's own scale and origin, sitting at the
// chair origin turned rotation.y + PI (human-bakeoff/stage/seat.html), so the size normalize is undone here.
let sitCam = null;
if (q.get('test') === 'sit' && hero.mixer) {
  const chairs = []; scene.traverse((o) => { if (o.userData.chair) chairs.push(o); });
  const at = new THREE.Vector3(player.x, 0, player.z), wp = new THREE.Vector3();
  const chair = chairs.sort((a, b) => a.getWorldPosition(wp).distanceTo(at) - b.getWorldPosition(new THREE.Vector3()).distanceTo(at))[0];
  chair.getWorldPosition(wp);
  const yaw = new THREE.Euler().setFromQuaternion(chair.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y;
  player.x = wp.x; player.z = wp.z; player.heading = yaw + Math.PI;
  hero.model.scale.divideScalar(hero.normScale); hero.model.position.set(0, 0, 0);
  const clip = hero.clips.find((c) => c.name === (q.get('clip') ?? 'sit-idle'));
  hero.mixer.stopAllAction();
  hero.mixer.clipAction(clip).play();
  const side = q.get('side') === 'right' ? -1 : 1;
  // his left side: the person faces heading; his left is +90 deg from it
  const h = player.heading + side * Math.PI / 2;
  sitCam = { from: new THREE.Vector3(wp.x + Math.sin(h) * 1.5, 0.62, wp.z + Math.cos(h) * 1.5), to: new THREE.Vector3(wp.x, 0.62, wp.z) };
  console.log('SIT chair at', wp.x.toFixed(2), wp.z.toFixed(2), 'yaw', yaw.toFixed(2), 'clip', clip.name);
}

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
let frames = 0, acc = 0;
window.__fps = 0;
// Draw at most MAX_FPS frames a second (60 by default, ?fps=30 to change): a 120 Hz screen would otherwise draw
// twice as many frames for no visible gain and keep the laptop's fans running.
const MAX_FPS = Number(q.get('fps')) || 60;
let lastDraw = -Infinity, wasBusy = true, relock = false;
function tick(now) {
  requestAnimationFrame(tick);
  if (now - lastDraw < 1000 / MAX_FPS - 2) return;   // 2 ms slack, so a 60 Hz screen draws every 2nd frame, not every 3rd
  lastDraw = now;
  const dt = Math.min(clock.getDelta(), 0.05);
  dtCam = dt;
  // Mouse look: a panel with buttons (a talk, a page, the map, the menu) gets the pointer back, and the
  // walk takes it again after. A browser lets a page take it back with no click when the page itself let it go.
  const busy = engine.locked || flow.state !== 'play';
  if (busy !== wasBusy) {
    wasBusy = busy;
    if (busy) { relock = document.pointerLockElement === dom; if (relock) document.exitPointerLock(); }
    else if (relock) { relock = false; lockPointer(); }
  }
  const moving = move(dt);
  if (moving) ink.shadowDirty = true;
  engine.update(dt);
  if (world.tick.length) {
    const walkers = [player]; for (const q of engine.people.list) walkers.push(q.root.position);
    for (const f of world.tick) f(dt, walkers);
  }
  if (engine.people.list.length) ink.shadowDirty = true;   // people move every frame
  hero.root.position.set(player.x, 0, player.z);
  hero.root.rotation.y = player.heading;
  hero.root.visible = engine.reading.blend < 0.5 && (!shots.active || shots.active === 'map') && !camInside;   // the close-up looks past where the player stands; the map shows them
  hero.update(dt, moving);
  if (hero.root.userData.animated) ink.shadowDirty = true;
  if (sitCam) { camera.position.copy(sitCam.from); camera.lookAt(sitCam.to); } else { placeCamera(); engine.applyCamera(camera, camLook); shots.apply(); }
  window.__camHook?.(camera);   // tests only: a script can hold the camera on a fixed shot
  ink.highlight = engine.interact.highlight;
  ink.render(scene, camera);
  frames++; acc += dt;
  if (acc >= 1) { window.__fps = frames / acc; frames = 0; acc = 0; }
}
requestAnimationFrame(tick);
requestAnimationFrame(() => requestAnimationFrame(() => { window.__ready = true; }));
// Begin on the start screens (src/ui/front.js) starts walking: at once if it was pressed while this loaded, else on Begin
front?.ready(() => { flow.start(); flow.begin(); });

// test hooks for the shot script
window.__ink = ink; window.__player = player; window.__cam = cam; window.__scene = scene; window.__camera = camera; window.__hero = hero;
