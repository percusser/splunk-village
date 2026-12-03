// Who to talk to (Tyler, 2026-12-02: "Yes, a marker"): a speech bubble over the lead of every room that is not checked
// off yet, so the learner can see from the doorway who to walk up to. Only the lead has one: everyone else can be
// talked to, with no marker. It is a shape (a bubble with three dots), not a color, so it reads in grayscale. It goes
// when the lead's talk is heard and stays gone, and hides while they talk.
// Leads are the pack's required people posted in a room.
import * as THREE from 'three';

// The bubble's outline in a 100 x 100 box, y up, the tail's tip at (50, 6). Drawn the same way into the mesh and
// into its picture, so the two always agree.
const TIP = [50, 6];
function outline(g) {
  const r = 24, x0 = 4, x1 = 96, y0 = 30, y1 = 96;
  g.moveTo(x0 + r, y0); g.lineTo(40, y0); g.lineTo(TIP[0], TIP[1]); g.lineTo(60, y0); g.lineTo(x1 - r, y0);
  g.quadraticCurveTo(x1, y0, x1, y0 + r); g.lineTo(x1, y1 - r);
  g.quadraticCurveTo(x1, y1, x1 - r, y1); g.lineTo(x0 + r, y1);
  g.quadraticCurveTo(x0, y1, x0, y1 - r); g.lineTo(x0, y0 + r);
  g.quadraticCurveTo(x0, y0, x0 + r, y0);
}

// A white bubble with a dark rim and three dark dots. It is a solid shape in the world, not a see-through picture:
// the lines of whatever is behind it never show through, and it gets the same ink outline as everything else.
function bubbleMesh(size) {
  const s = 256, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d');
  g.setTransform(s / 100, 0, 0, -s / 100, 0, s);
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 100, 100);
  g.beginPath(); outline(g); g.closePath();
  g.lineWidth = 11; g.strokeStyle = '#1b1f2e'; g.lineJoin = 'round'; g.stroke();   // the half inside the shape is the rim
  g.fillStyle = '#1b1f2e';
  for (const x of [30, 50, 70]) { g.beginPath(); g.arc(x, 63, 6.5, 0, Math.PI * 2); g.fill(); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const shape = new THREE.Shape(); outline(shape);
  const geo = new THREE.ShapeGeometry(shape, 10);
  const pos = geo.attributes.position, uv = geo.attributes.uv, k = size / 100;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / 100, pos.getY(i) / 100);
    pos.setXY(i, (pos.getX(i) - TIP[0]) * k, (pos.getY(i) - TIP[1]) * k);   // the tail's tip is the mesh's origin
  }
  return () => new THREE.Mesh(geo, mat ??= new THREE.MeshBasicMaterial({ map: tex }));
}
let mat = null;

export function createMarkers({ scene, bus, people, progress, pack }) {
  const leads = (pack.people ?? []).filter((p) => p.required && p.post?.room).map((p) => people.get(p.id)).filter(Boolean);
  const make = leads.length ? bubbleMesh(0.4) : null;
  const marks = new Map();
  for (const p of leads) {
    const m = make();
    scene.add(m); marks.set(p.id, { m, p });
  }
  const done = (id) => progress.used.includes(id);
  const sync = () => { for (const [id, k] of marks) if (done(id)) { k.m.removeFromParent(); marks.delete(id); } };
  bus.on('progress', sync);
  sync();
  return {
    /** camera: the bubble always faces it */
    update(camera) {
      if (marks.size) sync();   // a saved run is put back without events
      for (const { m, p } of marks.values()) {
        m.visible = !p.convo;
        m.position.set(p.x, p.headY + 0.14, p.z);
        m.quaternion.copy(camera.quaternion);
      }
    },
    /** the id of the lead whose bubble a ray hits first, and how far along the ray, or null (a click on the bubble) */
    pick(raycaster) {
      let best = null;
      for (const [id, { m }] of marks) {
        if (!m.visible) continue;
        const hit = raycaster.intersectObject(m, false)[0];
        if (hit && (!best || hit.distance < best.distance)) best = { id, distance: hit.distance };
      }
      return best;
    },
    /** the lead of a room still to do, or null */
    leadOf: (room) => leads.find((p) => p.post.room === room && marks.has(p.id)) ?? null,
    reset() { /* a restart reloads the page */ },
  };
}
