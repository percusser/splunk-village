// People: everyone in the map who isn't the player, placed from the pack's `people` (content.js, or the injected pack).
//
// A placement is { id, model, post, interact? }. model is a file in assets/character/ without .glb. post is one of:
//   { type: 'seat', near: [x, z], clip?: 'sit-type' | 'sit-idle' }   sit in the task chair nearest (x, z)
//   { type: 'seat', at: [x, z], yaw, y?, clip? }                       sit at a free spot (yaw: the way they face)
//   { type: 'stand', at: [x, z], yaw? | face?: id | [x, z], clip?: 'idle' | 'talk', group?: name }
//        people sharing a group take turns talking (one talks, the rest listen and sometimes nod); a seat post can
//        join a group too (it stops typing while the group talks)
//   { type: 'route', points: [[x, z, pause?], ...], speed? }          walk the loop, pausing `pause` s at a point
//   { room, spot, clip?, group? }      a named spot of a map room: a place to stand, a chair or a sofa seat (src/posts.js)
//   { place, spot, clip?, group? }     the same in a shared place of the map that is not a room (a lounge, a cafe)
//   { route: name }                    a walking route the map names
// interact: false makes a person background only (not a target). Every person is otherwise a 'person' target.
//
// Every GLB loads once. The first person in a model wears the loaded scene itself, later ones a SkeletonUtils
// clone that shares its geometry, texture and toon materials. The seated clips are built at the model's own scale
// with the person at the chair origin turned chair yaw + PI (see main.js ?test=sit), so every person stays at the
// model's own scale (all of the cast are 1.75 to 1.80 m tall); nobody is resized.
import * as THREE from 'three';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { loader, world, hits, setCircle } from './kit.js';
import { toonify, markCharacter, LAYER_NO_INK } from './style.js';
import { CHARACTER } from './character.js';
import { resolvePost } from './posts.js';

export const PEOPLE = {
  dir: 'assets/character/',
  clips: { idle: 'idle', walk: 'walk', talk: 'talk', nod: 'nod', sitIdle: 'sit-idle', sitType: 'sit-type',
           // seated talk and listen: each seated person keeps one of each (picked by id); the first one a body has wins
           // over sitIdle, so an older model without these clips still sits and listens
           sitTalk: ['sit-talk', 'sit-point', 'sit-question'], sitListen: ['sit-idle', 'sit-idle-2', 'sit-idle-5'] },
  fade: 0.4,             // s, crossfade between clips
  turnFade: 1.0,         // s, crossfade when a group passes the talk to someone else: a raised arm comes down slowly
  radius: 0.2,           // m, a person's round footprint for collisions (the player adds its own radius)
  chairSnap: 0.8,        // m, how far `near` may be from the chair it means
  walkSpeed: 1.25,       // m/s, default route pace
  turnRate: 7,           // 1/s, how fast a walker or a person in a conversation turns
  talkTurn: [3.5, 7.0],  // s, how long one person in a group talks before another takes over
  nodChance: 0.35,       // per turn change, the chance a listener nods once
  look: { range: 2.5, front: 1.75, max: 1.0, ease: 4, // head turn toward a near player: m, rad, rad, 1/s
          tilt: 0.7, hold: 0.85 },   // and up or down to the player's eyes: at most `tilt` rad, closing `hold` of the gap
                                     // (seated talk clips look down at the hands; this lifts the face to the player)
  offscreenHz: 6,        // animation rate for people outside the camera view
  giveWay: 1.6,          // s a walker waits for someone in the way before turning back
  swivelMax: 1.75,       // rad, how far a seated person turns their chair toward the player in a conversation
  sofaTurn: 0.5,         // rad, the same for a person on a sofa or an armchair, which does not swivel
  wristMax: 0.4,         // rad, the most a wrist bends from the line of the forearm (a safety net; the built clips stay well inside it)
  // for a seated person whose post says hands: 'lap' (no desk in reach), and in talk only when the body has no seated
  // talk clip (the seated talk clips pose the arms over the legs themselves; pulling them to the thighs as well drove
  // the forearms into the legs once the chair turned)
  lap: { ease: 0.5, along: 0.62, lift: 0.09 },   // hands move from the desk to the thighs over `ease` s,
                                                 // `along` the way from hip to knee, `lift` m above the bone line
};

// ---------------------------------------------------------------- helpers
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function hashSeed(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function rng(seed) { let s = seed || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 >>> 0) / 4294967296); }
const yawOf = (obj) => new THREE.Euler().setFromQuaternion(obj.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y;
/** heading (rotation.y) that makes a +z-facing person look from (x, z) toward (tx, tz) */
const headingTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

const models = new Map();   // url -> Promise<{ gltf, used, stride }>
function loadModel(name) {
  const url = PEOPLE.dir + name + '.glb';
  if (!models.has(url)) {
    models.set(url, loader.loadAsync(url).then((gltf) => {
      toonify(gltf.scene, {}, 'skin');
      for (const clip of gltf.animations) if (clip.name !== PEOPLE.clips.walk) smoothClip(clip);
      return { gltf, used: 0, stride: measureStride(gltf) };
    }));
  }
  return models.get(url);
}

/** Takes the one- to three-frame pops out of a captured clip (sit-type's forearm, sit-talk's arm, sit-idle-2's jitter
 * read as twitches): every rotation key becomes a 1-4-6-4-1 average of itself and its neighbors, twice. A gesture
 * lasts a fifth of a second or more and keeps its shape; a pop a frame or two long is spread out. The clips loop, so
 * the neighbors wrap around (the last key repeats the first). The walk is left alone: its feet must stay planted. */
export function smoothClip(clip, passes = 2) {
  const W = [1, 4, 6, 4, 1];
  for (const t of clip.tracks) {
    if (!t.name.endsWith('.quaternion')) continue;
    const k = t.times.length; if (k < 5) continue;
    const loop = k - 1;   // keys 0 and k-1 are the same pose
    let v = t.values;
    for (let p = 0; p < passes; p++) {
      const out = new Float32Array(v.length);
      for (let i = 0; i < k; i++) {
        const c = i * 4; let x = 0, y = 0, z = 0, w = 0;
        for (let j = -2; j <= 2; j++) {
          const n = ((((i + j) % loop) + loop) % loop) * 4, f = W[j + 2];
          // keep each neighbor on the same side of the sphere as the key
          const s = v[n] * v[c] + v[n + 1] * v[c + 1] + v[n + 2] * v[c + 2] + v[n + 3] * v[c + 3] < 0 ? -f : f;
          x += v[n] * s; y += v[n + 1] * s; z += v[n + 2] * s; w += v[n + 3] * s;
        }
        const len = Math.hypot(x, y, z, w) || 1;
        out[c] = x / len; out[c + 1] = y / len; out[c + 2] = z / len; out[c + 3] = w / len;
      }
      out.set(out.subarray(0, 4), loop * 4);
      v = out;
    }
    t.values = v;
  }
}

/** How fast a planted foot slides back in the in-place walk clip at timeScale 1 (m/s): the toe that is lowest,
 * while it stays on the floor, moves back at the speed the body has to move forward for the feet not to slide. */
export function measureStride(gltf) {
  const clip = gltf.animations.find((a) => a.name === PEOPLE.clips.walk);
  if (!clip) return CHARACTER.walkStride;
  const model = skeletonClone(gltf.scene);
  const mixer = new THREE.AnimationMixer(model);
  mixer.clipAction(clip).play();
  const toes = ['mixamorigLeftToeBase', 'mixamorigRightToeBase'].map((n) => model.getObjectByName(n));
  if (toes.some((t) => !t)) return CHARACTER.walkStride;
  const N = 60, dt = clip.duration / N, v = new THREE.Vector3();
  const samples = [];
  for (let i = 0; i <= N; i++) {
    mixer.setTime(i * dt); model.updateMatrixWorld(true);
    samples.push(toes.map((t) => t.getWorldPosition(v).clone()));
  }
  const speeds = [];
  for (let i = 1; i <= N; i++) {
    const a = samples[i - 1], b = samples[i];
    const k = a[0].y + b[0].y < a[1].y + b[1].y ? 0 : 1;   // the planted (lower) toe
    const floor = Math.min(...samples.map((s) => s[k].y));
    if (a[k].y - floor < 0.025 && b[k].y - floor < 0.025) speeds.push(-(b[k].z - a[k].z) / dt);
  }
  speeds.sort((x, y) => x - y);
  const s = speeds.length ? speeds[Math.floor(speeds.length / 2)] : CHARACTER.walkStride;
  return s > 0.4 && s < 2 ? s : CHARACTER.walkStride;
}

let blobMat = null; const blobGeo = new THREE.PlaneGeometry(0.85, 0.85).rotateX(-Math.PI / 2);
function blob() {
  if (!blobMat) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'); const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    gr.addColorStop(0, 'rgba(60,40,70,0.42)'); gr.addColorStop(1, 'rgba(60,40,70,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    blobMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  }
  const m = new THREE.Mesh(blobGeo, blobMat);
  // 2 cm up: above every floor patch and rug (the highest is 14 mm). At 12 mm it shared a plane with the open areas'
  // floor patches and the two fought, which drew the shadow as a sawtooth.
  m.position.y = 0.02; m.layers.set(LAYER_NO_INK); m.renderOrder = -1;
  return m;
}

// ---------------------------------------------------------------- one person
class Person {
  constructor(spec, entry, scene, rand) {
    this.id = spec.id; this.model = spec.model; this.spec = spec; this.post = spec.post; this.rand = rand;
    this.kind = spec.kind ?? 'person';
    const src = entry.gltf;
    this.body = entry.used++ === 0 ? src.scene : skeletonClone(src.scene);
    this.stride = entry.stride;
    markCharacter(this.body);
    this.meshes = [];
    this.body.traverse((o) => {
      if (!o.isMesh) return;
      this.meshes.push(o);
      o.castShadow = true; o.receiveShadow = true;
      // a fixed sphere around any pose (standing, seated with the legs forward), in the mesh's own space
      o.frustumCulled = true;
      o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.85, 0.1), 1.25);
    });
    this.root = new THREE.Group();
    this.root.name = 'person:' + this.id;
    this.root.add(this.body);
    if (spec.interact !== false) this.root.userData.interact = { id: this.id, kind: this.kind, person: this };
    scene.add(this.root);

    this.mixer = new THREE.AnimationMixer(this.body);
    this.actions = {};
    for (const clip of src.animations) {
      const a = this.mixer.clipAction(clip);
      a.enabled = true; a.setEffectiveWeight(0); a.userData = { target: 0, w: 0 };
      a.time = rand() * clip.duration;                         // nobody moves in sync
      a.timeScale = clip.name === PEOPLE.clips.walk ? 1 : 0.92 + rand() * 0.16;
      this.actions[clip.name] = a;
    }
    this.clip = null; this.oneShot = null; this.acc = 0;
    this.bones = { spine: this.body.getObjectByName('mixamorigSpine2'), neck: this.body.getObjectByName('mixamorigNeck'), head: this.body.getObjectByName('mixamorigHead') };
    this.look = { w: 0, angle: 0 };
    this.saved = new Map();   // bones changed after the clip, with the clip's own rotation, put back before the next update
    this.lapW = 0;
    this.arms = ['Right', 'Left'].map((side) => Object.fromEntries(['Arm', 'ForeArm', 'Hand', 'HandMiddle1', 'UpLeg', 'Leg'].map((n) => [n, this.body.getObjectByName(`mixamorig${side}${n}`)])));
    this.x = 0; this.z = 0; this.yaw = 0;
    this.convo = null;     // { tx, tz } while talking with the player
    this.collider = null;
  }

  /** Crossfade to a looping clip. */
  play(name, fade = PEOPLE.fade) {
    if (this.clip === name && !this.oneShot) return;
    const a = this.actions[name];
    if (!a) { console.warn(`people: ${this.id} has no clip '${name}'`); return; }
    this.oneShot = null;
    for (const k in this.actions) this.actions[k].userData.target = 0;
    a.userData.target = 1;
    a.setLoop(THREE.LoopRepeat); a.clampWhenFinished = false; a.paused = false;
    if (!a.isRunning()) a.play();
    this.fade = fade; this.clip = name;
  }
  /** Play a clip once over the current one, then fade back to it. */
  playOnce(name, fade = 0.3) {
    const a = this.actions[name]; if (!a) return;
    const back = this.clip;
    for (const k in this.actions) this.actions[k].userData.target = 0;
    a.reset(); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; a.play();
    a.userData.target = 1;
    this.fade = fade;
    this.oneShot = { name, back, until: a.getClip().duration / a.timeScale - fade };
  }
  stepWeights(dt) {
    const step = dt / Math.max(0.01, this.fade);
    for (const k in this.actions) {
      // the linear ramp lives in userData.w: setEffectiveWeight() overwrites action.weight with the eased value,
      // and easing that again every frame pulled rising blends back to 0 and falling ones back to 1
      const a = this.actions[k], u = a.userData, t = u.target;
      u.w = t > u.w ? Math.min(t, u.w + step) : Math.max(t, u.w - step);
      a.setEffectiveWeight(u.w * u.w * (3 - 2 * u.w) || 0);
    }
  }

  placeAt(x, z, yaw) {
    this.x = x; this.z = z; this.yaw = yaw;
    this.root.position.set(x, this.y ?? 0, z);
    this.root.rotation.y = yaw;
    if (this.collider) setCircle(this.collider, x, z, PEOPLE.radius);
  }
  get headY() { return this.post.type === 'seat' ? 1.22 : 1.62; }
}

/** Keep the clip's rotation of a bone the first time something changes it after the clip, to put back later. */
function save(p, bone) { if (!p.saved.has(bone)) p.saved.set(bone, bone.quaternion.clone()); }

// ---------------------------------------------------------------- the system
export async function createPeople(scene, { data, map, cast, player, playerModel } = {}) {
  const q = new URLSearchParams(location.search);
  const src = q.get('cast') ?? cast;   // 'none' (a test) places nobody
  const list = [], byId = new Map(), groups = new Map();
  const api = { list, get: (id) => byId.get(id), groups, PEOPLE, update: () => {}, warnings: [] };
  if (src === 'none') return api;
  const staticColliders = world.colliders.slice();
  const warn = (msg) => { api.warnings.push(msg); console.warn('people: ' + msg); };
  const blocked = (x, z, r = PEOPLE.radius) => staticColliders.some((c) => hits(c, x, z, r));

  const chairs = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => { if (o.userData.chair) chairs.push(o); });
  const used = new Set(), wp = new THREE.Vector3();
  const skipped = new Set();
  const skipModel = playerModel ? playerModel.replace(/^.*\//, '').replace(/\.glb$/, '') : null;

  function joinGroup(p) {
    const name = p.post.group; if (!name) return;
    if (!groups.has(name)) groups.set(name, { members: [], talker: -1, timer: 0, rand: rng(hashSeed(name)) });
    groups.get(name).members.push(p);
  }
  // a post that names a map room's spot ({ room, spot }) becomes a stand post at that spot (src/posts.js)
  const specs = data.people.map((s) => ({ ...s, post: resolvePost(s.post, map) })).filter((s) => {
    if (!s.post) { warn(`${s.id}: post names a room or spot that is not in this map`); return false; }
    if (s.model === skipModel) { console.info(`people: ${s.id} left out, the player is wearing ${s.model}`); skipped.add(s.id); return false; }
    return true;
  });
  // load every model in parallel, then build in list order
  const entries = await Promise.all(specs.map((s) => loadModel(s.model).catch((e) => { warn(`${s.id}: could not load ${s.model} (${e.message})`); return null; })));

  specs.forEach((spec, i) => {
    if (!entries[i]) return;
    const p = new Person(spec, entries[i], scene, rng(hashSeed(spec.id)));
    const post = spec.post;
    if (post.type === 'seat') {
      let x, z, yaw;
      if (post.near) {
        let best = null, bd = Infinity;
        for (const c of chairs) {
          if (used.has(c)) continue;
          const d = c.getWorldPosition(wp).distanceTo(new THREE.Vector3(post.near[0], 0, post.near[1]));
          if (d < bd) { bd = d; best = c; }
        }
        if (!best || bd > PEOPLE.chairSnap) { warn(`${spec.id}: no free chair within ${PEOPLE.chairSnap} m of ${post.near}`); scene.remove(p.root); return; }
        used.add(best); p.chair = best;
        best.getWorldPosition(wp); x = wp.x; z = wp.z; yaw = yawOf(best) + Math.PI;
        p.chairYaw0 = best.rotation.y;
      } else { [x, z] = post.at; yaw = post.yaw ?? 0; p.y = post.y ?? 0; }
      p.base = post.clip ?? PEOPLE.clips.sitType;
      const own = (names, salt) => { const have = names.filter((n) => p.actions[n]); return have.length ? have[Math.floor(rng(hashSeed(p.id + salt))() * have.length)] : PEOPLE.clips.sitIdle; };
      p.sitTalk = own(PEOPLE.clips.sitTalk, ':talk'); p.sitListen = own(PEOPLE.clips.sitListen, ':listen');
      p.placeAt(x, z, yaw);
      p.play(p.base, 0);
      joinGroup(p);
    } else if (post.type === 'stand') {
      const [x, z] = post.at;
      if (blocked(x, z)) warn(`${spec.id}: stands inside a collider at ${x}, ${z}`);
      p.base = post.clip ?? PEOPLE.clips.idle;
      p.placeAt(x, z, post.yaw ?? 0);
      p.root.add(blob());
      p.play(p.base, 0);
      joinGroup(p);
    } else if (post.type === 'route') {
      const pts = post.points;
      if (!pts || pts.length < 2) { warn(`${spec.id}: a route needs two points or more`); scene.remove(p.root); return; }
      for (let k = 0; k < pts.length; k++) {
        const [ax, az] = pts[k], [bx, bz] = pts[(k + 1) % pts.length];
        const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1);
        for (let s = 0; s <= n; s++) {
          const x = ax + ((bx - ax) * s) / n, z = az + ((bz - az) * s) / n;
          if (blocked(x, z)) { warn(`${spec.id}: route leg ${k} crosses a collider near ${x.toFixed(2)}, ${z.toFixed(2)}`); break; }
        }
      }
      p.route = { i: 0, dir: 1, wait: (pts[0][2] ?? 0), speed: post.speed ?? PEOPLE.walkSpeed, moving: 0, blocked: 0 };
      p.base = PEOPLE.clips.idle;
      p.placeAt(pts[0][0], pts[0][1], headingTo(pts[0][0], pts[0][1], pts[1][0], pts[1][1]));
      p.root.add(blob());
      p.play(PEOPLE.clips.idle, 0);
      const w = p.actions[PEOPLE.clips.walk]; if (w) { w.play(); w.userData.target = 0; }
    } else { warn(`${spec.id}: unknown post type '${post.type}'`); scene.remove(p.root); return; }
    // every person blocks the player; seated people already sit inside their desk's collider but one more is harmless
    p.collider = { person: true }; p.placeAt(p.x, p.z, p.yaw); world.colliders.push(p.collider);
    p.homeYaw = p.yaw;
    list.push(p); byId.set(p.id, p);
  });
  // stand posts that face another person (by id) or a point
  for (const p of list) {
    const f = p.post.type === 'stand' ? p.post.face : null;
    if (!f) continue;
    const t = Array.isArray(f) ? { x: f[0], z: f[1] } : byId.get(f);
    if (!t) { if (!skipped.has(f)) warn(`${p.id}: faces '${f}', which is not here`); continue; }
    p.placeAt(p.x, p.z, headingTo(p.x, p.z, t.x, t.z)); p.homeYaw = p.yaw;
  }
  for (const g of groups.values()) g.timer = 0.5 + g.rand() * 2;

  // ---------------------------------------------------------------- per frame
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sphere = new THREE.Sphere();
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);

  function updateGroups(dt) {
    for (const g of groups.values()) {
      const free = g.members.filter((m) => !m.convo);
      g.timer -= dt;
      if (g.timer > 0 && (g.talker < 0 || free.includes(g.members[g.talker]))) continue;
      g.timer = PEOPLE.talkTurn[0] + g.rand() * (PEOPLE.talkTurn[1] - PEOPLE.talkTurn[0]);
      if (free.length < 2) { free.forEach((m) => m.play(m.base)); g.talker = -1; continue; }
      let next; do { next = g.members.indexOf(free[Math.floor(g.rand() * free.length)]); } while (next === g.talker && free.length > 1);
      g.talker = next;
      for (const m of free) {
        const seated = m.post.type === 'seat';
        if (m === g.members[next]) m.play(seated ? m.sitTalk : PEOPLE.clips.talk, PEOPLE.turnFade);
        else { m.play(seated ? m.sitListen : PEOPLE.clips.idle, PEOPLE.turnFade); if (!seated && g.rand() < PEOPLE.nodChance) m.playOnce(PEOPLE.clips.nod, 0.6); }
      }
    }
  }

  function walk(p, dt) {
    const r = p.route, pts = p.spec.post.points;
    let speed = 0;
    if (!p.convo) {
      if (r.wait > 0) r.wait -= dt;
      else {
        const n = pts.length, next = (r.i + r.dir + n) % n;
        const [tx, tz] = pts[next];
        const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
        const want = Math.atan2(dx, dz);
        const err = wrapAngle(want - p.yaw);
        p.yaw += err * Math.min(1, dt * PEOPLE.turnRate);
        // slow while turning hard (a pause point's turn happens mostly standing), then walk the leg
        const sp = r.speed * Math.max(0, Math.cos(err)) ** 2;
        const step = Math.min(d, sp * dt);
        const nx = p.x + (dx / (d || 1)) * step, nz = p.z + (dz / (d || 1)) * step;
        // never step into the player (their colliders would overlap and trap the player)
        const clear = !player || Math.hypot(player.x - nx, player.z - nz) > 0.95;
        if (clear && step > 0) { p.placeAt(nx, nz, p.yaw); speed = step / dt; r.blocked = 0; }
        else if (!clear) {
          // someone stands in the way: wait a moment, then turn back the way they came
          r.blocked += dt;
          if (r.blocked > PEOPLE.giveWay) { r.dir = -r.dir; r.i = next; r.blocked = 0; r.wait = 0.4; }
        }
        if (d - step < 0.01) { r.i = next; r.wait = pts[r.i][2] ?? 0; }
      }
    }
    // idle <-> walk, steps matched to the ground covered (character.js does the same for the player)
    const w = p.actions[PEOPLE.clips.walk], idle = p.actions[PEOPLE.clips.idle];
    const target = speed > 0.05 ? 1 : 0;
    if (target && r.moving === 0 && w) w.time = CHARACTER.walkStart;
    r.moving = target > r.moving ? Math.min(1, r.moving + dt / CHARACTER.fade) : Math.max(0, r.moving - dt / CHARACTER.fade);
    if (!p.convo && w && idle) {
      w.userData.target = r.moving; idle.userData.target = 1 - r.moving;
      if (speed > 0.05) r.scale = speed / p.stride;
      w.timeScale = speed > 0.05 ? r.scale : (r.scale ?? 1) * r.moving;
      p.clip = r.moving > 0.5 ? PEOPLE.clips.walk : PEOPLE.clips.idle;
    }
  }

  // ---------------------------------------------------------------- after the clip: arms and wrists
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), vd = new THREE.Vector3();
  const qw = new THREE.Quaternion(), qp = new THREE.Quaternion(), qr = new THREE.Quaternion();
  const pos = (b, v) => b.getWorldPosition(v);
  /** Turn a bone by a world-space rotation q (weighted), keeping its parent where it is. */
  function turnBone(p, bone, q, w = 1) {
    save(p, bone);
    if (w < 1) q = qr.identity().slerp(q, w);
    bone.parent.getWorldQuaternion(qp);
    bone.getWorldQuaternion(qw);
    bone.quaternion.copy(qp.invert().multiply(q).multiply(qw));
    bone.updateMatrixWorld(true);
  }
  /** Point the bone so the direction from its joint to `child` becomes `dir` (world). */
  function aimBone(p, bone, child, dir, w) {
    const from = pos(child, va).sub(pos(bone, vb)).normalize();
    turnBone(p, bone, new THREE.Quaternion().setFromUnitVectors(from, dir), w);
  }
  // Seated and talking: the hands leave the keyboard or the table and rest on the thighs (two-bone reach, the elbow
  // out to the side and a little back).
  function armsToLap(p, dt) {
    const want = p.post.type === 'seat' && (p.convo ? p.sitTalk === PEOPLE.clips.sitIdle : p.post.hands === 'lap') ? 1 : 0;
    p.lapW = want > p.lapW ? Math.min(1, p.lapW + dt / PEOPLE.lap.ease) : Math.max(0, p.lapW - dt / PEOPLE.lap.ease);
    if (p.lapW <= 0) return;
    const w = p.lapW * p.lapW * (3 - 2 * p.lapW);
    const fwd = vd.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    p.arms.forEach((a, i) => {
      if (!a.Arm || !a.ForeArm || !a.Hand || !a.UpLeg || !a.Leg) return;
      const S = pos(a.Arm, new THREE.Vector3()), E = pos(a.ForeArm, new THREE.Vector3()), W = pos(a.Hand, new THREE.Vector3());
      const l1 = S.distanceTo(E), l2 = E.distanceTo(W);
      const T = pos(a.UpLeg, new THREE.Vector3()).lerp(pos(a.Leg, vc), PEOPLE.lap.along); T.y += PEOPLE.lap.lift;
      const toT = T.clone().sub(S); const d = THREE.MathUtils.clamp(toT.length(), Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3); toT.normalize();
      // the elbow bends toward a point out to this arm's side, below and behind the shoulder
      const side = new THREE.Vector3(fwd.z, 0, -fwd.x).multiplyScalar(i === 0 ? -1 : 1);   // the person's right, then left
      const pole = S.clone().addScaledVector(side, 0.3).addScaledVector(fwd, -0.2).add(new THREE.Vector3(0, -0.3, 0)).sub(S);
      const perp = pole.addScaledVector(toT, -pole.dot(toT)).normalize();
      const cosA = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
      const elbowDir = toT.clone().multiplyScalar(cosA).addScaledVector(perp, Math.sqrt(1 - cosA * cosA));
      aimBone(p, a.Arm, a.ForeArm, elbowDir, w);
      const E2 = pos(a.ForeArm, new THREE.Vector3());
      aimBone(p, a.ForeArm, a.Hand, T.clone().sub(E2).normalize(), w);
    });
  }
  // The clips are now built with the wrists limited (rig/mixamo_clip.py), so this is a safety net: no wrist bends
  // more than wristMax from the line of its forearm, whatever a clip or the arm fixes above do.
  function capWrists(p) {
    for (const a of p.arms) {
      if (!a.ForeArm || !a.Hand || !a.HandMiddle1) continue;
      const fa = pos(a.Hand, new THREE.Vector3()).sub(pos(a.ForeArm, vb)).normalize();
      const hd = pos(a.HandMiddle1, new THREE.Vector3()).sub(pos(a.Hand, vb)).normalize();
      const bend = Math.acos(THREE.MathUtils.clamp(fa.dot(hd), -1, 1));
      if (bend <= PEOPLE.wristMax) continue;
      const perp = hd.clone().addScaledVector(fa, -fa.dot(hd)).normalize();
      const dir = fa.clone().multiplyScalar(Math.cos(PEOPLE.wristMax)).addScaledVector(perp, Math.sin(PEOPLE.wristMax));
      turnBone(p, a.Hand, new THREE.Quaternion().setFromUnitVectors(hd, dir));
    }
  }

  /** Light head and upper-body turn toward the player, after the clip has posed the bones. */
  function lookAtPlayer(p, dt) {
    const L = PEOPLE.look;
    let want = 0, on = 0;
    if (player && p.post.type !== 'seat' || p.convo) {
      const tx = p.convo ? p.convo.tx : player.x, tz = p.convo ? p.convo.tz : player.z;
      const d = Math.hypot(tx - p.x, tz - p.z);
      const rel = wrapAngle(headingTo(p.x, p.z, tx, tz) - p.yaw);
      if ((d < L.range && Math.abs(rel) < L.front) || p.convo) { on = 1; want = THREE.MathUtils.clamp(rel, -L.max, L.max); }
    }
    const k = Math.min(1, dt * L.ease);
    p.look.w += (on - p.look.w) * k;
    p.look.angle += (want - p.look.angle) * k;
    const a = p.look.angle * p.look.w;
    if (p.look.w < 1e-3) return;
    // remember the clip's pose: the turn is undone before the next mixer update, so it never adds up
    for (const b of [p.bones.spine, p.bones.neck, p.bones.head]) if (b) save(p, b);
    // spine2 30%, neck 30%, head 40%, each turned about the world's up axis
    let cum = 0;
    for (const [bone, share] of [[p.bones.spine, 0.3], [p.bones.neck, 0.3], [p.bones.head, 0.4]]) {
      if (!bone || Math.abs(a) < 1e-3) continue;
      bone.parent.getWorldQuaternion(qa);                       // parent as posed by the clip
      qa.premultiply(qb.setFromAxisAngle(up, cum));             // ... plus the turn already given to bones below
      const turn = qb.setFromAxisAngle(up, a * share);
      const local = qa.clone().invert().multiply(turn).multiply(qa);
      bone.quaternion.premultiply(local);
      cum += a * share;
    }
    // then tilt the neck and head about the face's own sideways axis so the face points at the player's eyes
    const head = p.bones.head, neck = p.bones.neck;
    if (!head || !neck || !(p.convo || player)) return;
    // no tilt unless the person is turned to the player (the same weight as the turn above)
    const tx = p.convo ? p.convo.tx : player.x, tz = p.convo ? p.convo.tz : player.z;
    head.updateWorldMatrix(true, false);
    const he = head.matrixWorld.elements, face = vd.set(he[8], he[9], he[10]).normalize();
    const hp = vc.setFromMatrixPosition(head.matrixWorld);
    const eyeY = CHARACTER.height * 0.93, flat = Math.hypot(tx - hp.x, tz - hp.z);
    const wantP = Math.atan2(eyeY - hp.y, flat), nowP = Math.asin(THREE.MathUtils.clamp(face.y, -1, 1));
    const tilt = THREE.MathUtils.clamp((wantP - nowP) * L.hold, -L.tilt, L.tilt) * p.look.w;
    if (Math.abs(tilt) < 1e-3) return;
    const axis = new THREE.Vector3().crossVectors(face, up).normalize();   // turning about face x up lifts the face
    if (axis.lengthSq() < 0.5) return;
    for (const [bone, share] of [[neck, 0.4], [head, 0.6]]) {
      bone.parent.updateWorldMatrix(true, false);
      bone.parent.getWorldQuaternion(qa);
      const turn = qb.setFromAxisAngle(axis, tilt * share);
      bone.quaternion.premultiply(qa.clone().invert().multiply(turn).multiply(qa));
    }
  }

  api.update = (dt, camera) => {
    if (camera) { pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv); }
    updateGroups(dt);
    for (const p of list) {
      if (p.route) walk(p, dt);
      if (p.convo) {
        // turn to face the player; seated people swivel their chair
        const want = headingTo(p.x, p.z, p.convo.tx, p.convo.tz);
        let err = wrapAngle(want - p.yaw);
        if (p.post.type === 'seat') {
          const max = p.chair ? PEOPLE.swivelMax : PEOPLE.sofaTurn;
          err = wrapAngle(p.homeYaw + THREE.MathUtils.clamp(wrapAngle(want - p.homeYaw), -max, max) - p.yaw);
        }
        p.yaw += err * Math.min(1, dt * PEOPLE.turnRate * 0.6);
      } else if (p.returning) {
        const err = wrapAngle(p.homeYaw - p.yaw);
        p.yaw += err * Math.min(1, dt * PEOPLE.turnRate * 0.6);
        if (Math.abs(err) < 0.01) { p.yaw = p.homeYaw; p.returning = false; }
      }
      if (p.chair) p.chair.rotation.y = p.chairYaw0 + wrapAngle(p.yaw - p.homeYaw);
      p.placeAt(p.x, p.z, p.yaw);
      if (p.oneShot) { p.oneShot.until -= dt; if (p.oneShot.until <= 0) { const back = p.oneShot.back; p.oneShot = null; p.clip = null; p.play(back); } }
      // offscreen people animate at a lower rate
      sphere.set(p.root.position, 1.3); sphere.center.y += 0.9;
      const seen = !camera || frustum.intersectsSphere(sphere);
      p.acc += dt;
      if (!seen && p.acc < 1 / PEOPLE.offscreenHz) continue;
      const step = p.acc; p.acc = 0;
      if (p.saved.size) { for (const [b, q] of p.saved) b.quaternion.copy(q); p.saved.clear(); }
      p.stepWeights(step);
      p.mixer.update(step);
      lookAtPlayer(p, step); armsToLap(p, step); capWrists(p);
    }
  };

  /** Turn toward (and talk to) the player at (tx, tz). */
  api.engage = (p, tx, tz) => {
    p.convo = { tx, tz }; p.returning = false;
    if (p.route) { const w = p.actions[PEOPLE.clips.walk]; if (w) w.userData.target = 0; }
    if (p.post.type === 'seat') p.play(p.sitTalk);
    else p.play(PEOPLE.clips.talk);
  };
  api.release = (p) => {
    p.convo = null; p.returning = true;
    if (p.route) { p.play(PEOPLE.clips.idle); p.clip = PEOPLE.clips.idle; p.homeYaw = p.yaw; p.returning = false; return; }
    p.play(p.base);
    const g = p.post.group && groups.get(p.post.group); if (g) g.timer = 0;
  };
  return api;
}
