// The fixed shots: the title card's wide lobby view, the end screen's high view of the whole floor, and the map
// screen's view from straight above (map packs).
// All are straight cuts: the camera is set to the shot on the frame the state changes and put back when it ends.
// The shots belong to the map (map.shots in src/maps/<map>/data.js): { pos, look, fov } and, for the end and the map,
// `box`, the building's bounds: the shot moves along its line of sight until the floor fills the window, or the part
// of it the screen leaves free beside its panel (fit), and is shifted to sit in the middle of that part. `up` is the
// direction that is up on screen (the map looks straight down, so it says north) and `fill` how much of the free part
// the floor takes (0.86 when not given).
// A shot with a box lifts the roof level off (meshes tagged userData.upper, see Batch in kit.js), hides the city
// outside and shows a charcoal backdrop instead of the sky.
import * as THREE from 'three';

export const END_BACKDROP = 0x1a1c20;

export function createShots({ scene, camera, map, walkFov }) {
  let name = null, saved = null;
  const shot = { pos: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), fov: 50 };
  const UP = new THREE.Vector3(0, 1, 0);
  const uppers = [], hidden = [];
  scene.traverse((o) => { if (o.userData.upper) uppers.push(o); });
  const city = scene.getObjectByName('city');
  const dir = new THREE.Vector3(), p = new THREE.Vector3();
  const probe = new THREE.PerspectiveCamera();

  // the part of the window the building should fill (px): the end screen passes the space beside its summary panel
  let free = null, offset = null, offsetSet = false;
  function frame() {
    const s = map.shots?.[name];
    if (!s) return;
    shot.pos.fromArray(s.pos); shot.look.fromArray(s.look); shot.fov = s.fov ?? 50;
    shot.up.fromArray(s.up ?? [0, 1, 0]);
    offset = null;
    probe.clearViewOffset(); probe.up.copy(shot.up);
    probe.fov = shot.fov; probe.aspect = camera.aspect; probe.near = 0.1; probe.far = 400; probe.updateProjectionMatrix();
    probe.position.copy(shot.pos); probe.lookAt(shot.look); probe.updateMatrixWorld(true);
    if (!s.box) return;
    // move along the line of sight to the distance where the floor's four corners fill the free part of the window,
    // then shift the picture sideways (a view offset) so the floor sits in the middle of that part
    const [x0, y0, z0, x1, , z1] = s.box;
    const corners = [[x0, y0, z0], [x1, y0, z0], [x0, y0, z1], [x1, y0, z1]];
    const W = innerWidth, H = innerHeight;
    const f = free ?? { x0: 0, y0: 0, x1: W, y1: H };
    const fill = s.fill ?? 0.86;
    const fw = (f.x1 - f.x0) / W * 2 * fill, fh = (f.y1 - f.y0) / H * 2 * fill;
    dir.subVectors(shot.pos, shot.look);
    const base = dir.length();
    dir.normalize();
    let bx = null;
    for (let k = 0.45; k < 4; k *= 1.02) {
      probe.position.copy(shot.look).addScaledVector(dir, base * k);
      probe.lookAt(shot.look); probe.updateMatrixWorld(true);
      let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity, front = true;
      for (const q of corners) { p.set(q[0], q[1], q[2]).project(probe); front &&= p.z < 1; a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.y); d = Math.max(d, p.y); }
      bx = [a, b, c, d];
      if ((front && b - a <= fw && d - c <= fh) || k > 3.5) { shot.pos.copy(probe.position); break; }
    }
    // the floor's middle on screen (px) to the free part's middle
    const cx = ((bx[0] + bx[1]) / 2 + 1) / 2 * W, cy = (1 - (bx[2] + bx[3]) / 2) / 2 * H;
    offset = [cx - (f.x0 + f.x1) / 2, cy - (f.y0 + f.y1) / 2];
    offsetSet = false;
    // the probe stands where the shot ends up, so project() answers before the next frame is drawn
    probe.setViewOffset(W, H, offset[0], offset[1], W, H); probe.updateMatrixWorld(true);
  }

  const api = {
    get active() { return name; },
    enter(n) {
      if (!map.shots?.[n]) return false;
      if (name) api.leave();
      name = n;
      saved = { fov: camera.fov, bg: scene.background };
      if (map.shots[n].box) {
        for (const m of uppers) { if (m.visible) { m.visible = false; hidden.push(m); } }
        if (city) { city.visible = false; hidden.push(city); }
        scene.background = new THREE.Color(END_BACKDROP);
      }
      frame();
      return true;
    },
    leave() {
      if (!name) return;
      for (const m of hidden) m.visible = true;
      hidden.length = 0;
      scene.background = saved.bg;
      camera.fov = walkFov?.() ?? saved.fov; camera.clearViewOffset(); camera.updateProjectionMatrix();
      name = null; free = null; offset = null;
    },
    resize() { if (name) frame(); },
    /** The part of the window (px, { x0, y0, x1, y1 }) the end shot fills; null for the whole window. */
    fit(rect) { free = rect; if (name) frame(); },
    /** Put the camera on the shot. Called each frame after the walking camera is placed; returns true when it did. */
    apply() {
      if (!name) return false;
      camera.position.copy(shot.pos);
      if (camera.fov !== shot.fov) { camera.fov = shot.fov; camera.updateProjectionMatrix(); }
      if (!offsetSet) {
        if (offset) camera.setViewOffset(innerWidth, innerHeight, offset[0], offset[1], innerWidth, innerHeight); else camera.clearViewOffset();
        offsetSet = true;
      }
      camera.up.copy(shot.up); camera.lookAt(shot.look); camera.up.copy(UP);
      return true;
    },
    get pose() { return shot; },
    /** Where a point of the world is on screen (px) in the shot that is on. */
    project(x, y, z) { p.set(x, y, z).project(probe); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight }; },
  };
  return api;
}
