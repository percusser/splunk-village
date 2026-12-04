// The player character. To swap in a new model, change CHARACTER (or pass
// ?char=path/to/model.glb in the URL). Rigged models with clips whose names contain
// "idle" and "walk" are animated automatically; static models just slide.
import * as THREE from 'three';
import { loader } from './kit.js';
import { toonify, markCharacter, LAYER_NO_INK } from './style.js';

export const CHARACTER = {
  // tried in order; the first that loads wins
  // Ansel, a Splunk Village staff member, is the player; he's then left out of the office cast (people.js).
  urls: ['assets/character/ansel.glb', 'assets/character/hifi-dude-rigged.glb', 'assets/character/hifi-dude-web.glb'],
  height: 1.8,       // meters, feet to top of head
  yawOffset: 0,      // radians, if a model faces somewhere other than +z
  // How fast a planted sole slides back in the in-place "walk" clip at timeScale 1, in the model's own
  // units per second (measured by human-bakeoff/rig/mixamo_clip.py, written to rig/mixamo_numbers.json and
  // set here by rig/mixamo_build.sh). Moving the body at this speed times the clip's timeScale keeps the
  // planted foot still on the floor.
  walkStride: 1.0188,
  walkStart: 0.06,   // seconds into the walk clip where a walk starts: the blend with idle stays on the floor
  fade: 0.2,         // seconds, idle <-> walk crossfade
  faceFade: 0.3,     // seconds, blend from one facial expression to the next
};
// facial expressions: glTF morph targets on the body mesh (made by human-bakeoff/rig/mixamo_expr.py); neutral = none
export const EXPRESSIONS = ['neutral', 'happy', 'worried', 'annoyed', 'surprised'];

export async function loadCharacter(p) {
  const q = new URLSearchParams(location.search).get('char');
  const urls = q ? [q] : CHARACTER.urls;
  let gltf = null, used = null;
  for (const u of urls) {
    try { gltf = await loader.loadAsync(u); used = u; break; } catch { /* try next */ }
  }
  if (!gltf) throw new Error('no character model could be loaded');
  // each rig walks at its own stride: measure it before the size normalize, the same way the office cast does
  const { measureStride } = await import('./people.js');
  const stride = measureStride(gltf);
  const model = gltf.scene;
  toonify(model, {}, 'skin', { side: THREE.DoubleSide });   // two-sided, like every person (people.js)
  markCharacter(model);
  model.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });

  // normalize: feet on the floor, centered, CHARACTER.height tall
  model.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(model);
  const s = CHARACTER.height / (b.max.y - b.min.y);
  model.scale.multiplyScalar(s);
  model.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(model);
  const c = b2.getCenter(new THREE.Vector3());
  model.position.sub(new THREE.Vector3(c.x, b2.min.y, c.z));
  const inner = new THREE.Group();
  inner.add(model);
  inner.rotation.y = CHARACTER.yawOffset;
  const root = new THREE.Group();
  root.add(inner);

  // soft contact shadow (not inked)
  const blobTex = new THREE.CanvasTexture((() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'); const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    gr.addColorStop(0, 'rgba(60,40,70,0.45)'); gr.addColorStop(1, 'rgba(60,40,70,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return cv;
  })());
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  // 2 cm up: above every floor patch and rug (the highest is 14 mm), so the shadow never shares a plane with one
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02; blob.layers.set(LAYER_NO_INK);
  root.add(blob);

  // animation, if the model has clips
  let mixer = null, idle = null, walk = null;
  if (gltf.animations?.length) {
    mixer = new THREE.AnimationMixer(model);
    const find = (k) => gltf.animations.find((a) => a.name.toLowerCase().includes(k));
    const ic = find('idle') ?? gltf.animations[0];
    const wc = find('walk');
    idle = ic && mixer.clipAction(ic).play();
    walk = wc && mixer.clipAction(wc);
    if (walk) { walk.play(); walk.weight = 0; }
  }
  root.userData.animated = !!mixer;
  let blend = 0, lift = 0, walkScale = 1;
  // Blending two poses that each touch the floor can push a foot through it mid-fade (a leg halfway between
  // straight down and stepping forward, with the hips only halfway down). During a fade only, lift the
  // body by exactly that much, measured on the sole vertices.
  let soleMesh = null; const sole = [], vtx = new THREE.Vector3();
  model.traverse((o) => { if (o.isSkinnedMesh && !soleMesh) soleMesh = o; });
  if (soleMesh && mixer) {
    root.updateMatrixWorld(true);
    const all = [], n = soleMesh.geometry.attributes.position.count;
    for (let i = 0; i < n; i++) { soleMesh.getVertexPosition(i, vtx); vtx.applyMatrix4(soleMesh.matrixWorld); if (vtx.y < 0.04) all.push(i); }
    const step = Math.max(1, Math.floor(all.length / 1500));
    for (let k = 0; k < all.length; k += step) sole.push(all[k]);
  }
  // facial expression: one target held at a time, blended over CHARACTER.faceFade seconds
  const faces = [];
  model.traverse((o) => { if (o.isMesh && o.morphTargetDictionary) faces.push(o); });
  let faceTarget = 'neutral';
  function updateFace(dt) {
    const step = dt / CHARACTER.faceFade;
    for (const m of faces) {
      for (const [name, i] of Object.entries(m.morphTargetDictionary)) {
        const want = name === faceTarget ? 1 : 0, cur = m.morphTargetInfluences[i];
        m.morphTargetInfluences[i] = want > cur ? Math.min(want, cur + step) : Math.max(want, cur - step);
      }
    }
  }
  const strideSpeed = stride * s;   // m/s on the floor at timeScale 1, after the size normalize
  return {
    root, used,
    strideSpeed,
    mixer, actions: { idle, walk },   // for tests
    model, clips: gltf.animations, normScale: s,   // for the ?test=sit check (main.js)
    expressions: faces.length ? EXPRESSIONS : [],
    get expression() { return faceTarget; },
    setExpression(name) { if (EXPRESSIONS.includes(name)) faceTarget = name; },
    // moveSpeed: how fast the body is moving over the floor (m/s); 0 when standing
    update(dt, moveSpeed) {
      updateFace(dt);
      if (!mixer) return;
      const target = moveSpeed > 0 ? 1 : 0;
      if (walk && blend === 0 && target === 1) walk.time = CHARACTER.walkStart;
      const step = dt / CHARACTER.fade;              // linear crossfade, CHARACTER.fade seconds end to end
      blend = target > blend ? Math.min(target, blend + step) : Math.max(target, blend - step);
      if (walk) {
        const w = blend * blend * (3 - 2 * blend);   // eased, so a fade starts and ends without a jolt
        walk.weight = w; if (idle) idle.weight = 1 - w;
        // steps match the ground covered; when he stops, the steps slow to a halt as the walk fades out,
        // so the planted foot does not keep sliding back under a body that is no longer moving
        if (moveSpeed > 0) walkScale = moveSpeed / strideSpeed;
        walk.timeScale = moveSpeed > 0 ? walkScale : walkScale * w;
      }
      mixer.update(dt);
      if (blend > 0 && blend < 1 && sole.length) {
        model.updateMatrixWorld(true);
        let lo = Infinity;
        for (const i of sole) { soleMesh.getVertexPosition(i, vtx); vtx.applyMatrix4(soleMesh.matrixWorld); if (vtx.y < lo) lo = vtx.y; }
        lift = Math.max(0, lift - (lo - root.position.y));
      } else lift = 0;
      inner.position.y = lift;
    },
  };
}
