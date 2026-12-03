// Furniture: coded pieces (benching desks, pendant) and Hunyuan and procedural GLB models.
import * as THREE from 'three';
import { toon } from '../../style.js';
import { gbox, merged, glb, fitTo, colliderFromObject } from '../../kit.js';

// ---------------------------------------------------------------- task chair
// The seated clips (human-bakeoff/rig/mixamo_clip.py, kind "seated") put the person on a cushion top 0.505 m up
// (SEAT_Z) with the back frame's front face 0.2325 m behind the chair origin, in the frame of the coded chair
// below: origin on the floor, chair faces -z, the person sits at the origin turned rotation.y + PI.
export const SEAT_TOP = 0.505;
const SEAT_BACK = 0.2325;
// task_chair_b.glb, measured from its geometry by casting rays at it (model units): 0.967 tall, faces +z, cushion
// top 0.476 under the hips and thighs (crown 0.473-0.480, front lip drops to 0.40), the back's front face at
// z -0.063 at seat height, bounding box center z 0.028.
const CHAIR_B = { url: 'assets/hunyuan/props/web/task_chair_b.glb', h: 0.967, seat: 0.447, backZ: -0.063, cz: 0.028 };
/** Clone factory for the office task chair, in the coded chair's frame, its cushion top at SEAT_TOP. */
// task_chair_coral.glb is the same mesh with its seat, mesh back and accents recolored coral, so the fit is shared.
export const CORAL_CHAIR_URL = 'assets/hunyuan/props/web/task_chair_coral.glb';
export async function taskChairs(url = CHAIR_B.url) {
  const make = await glb(url);
  // seat 0.447, not the measured 0.476: at 0.476 the seated clips hovered 4 cm over the cushion; 0.447 (scale 1.13,
  // chair 1.09 m tall) leaves 0.5 cm and nothing sinks in (checked by ray-casting the body underside per frame)
  const s = SEAT_TOP / CHAIR_B.seat;
  return () => {
    const wrap = fitTo(make(), { y: CHAIR_B.h * s });    // feet on the floor, box centered on the origin
    wrap.rotation.y = Math.PI;                           // face -z like the coded chair
    wrap.position.z = SEAT_BACK + (CHAIR_B.backZ - CHAIR_B.cz) * s;   // back face SEAT_BACK behind the origin
    const g = new THREE.Group();
    g.add(wrap);
    g.userData.chair = true;
    return g;
  };
}

// The coded chair the seated clips were built on (human-bakeoff/stage/seat.html still uses it).
// Faces -z (a person sitting looks toward -z). Cushion top 0.505 m, back top ~1.05 m.
export function taskChair(p, seatColor = p.teal) {
  const frame = [], seat = [], metal = [];
  // five-star base
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const leg = gbox(0.05, 0.035, 0.32, 0, 0.055, 0, new THREE.Euler(0, a, 0));
    leg.translate(Math.sin(a) * 0.16, 0, Math.cos(a) * 0.16);
    frame.push(leg);
    frame.push(gbox(0.05, 0.05, 0.05, Math.sin(a) * 0.31, 0.0, Math.cos(a) * 0.31));
  }
  const col = new THREE.CylinderGeometry(0.028, 0.034, 0.34, 10).translate(0, 0.25, 0);
  metal.push(col);
  frame.push(gbox(0.3, 0.04, 0.3, 0, 0.4, 0)); // seat plate
  seat.push(gbox(0.5, 0.075, 0.48, 0, 0.43, -0.02)); // cushion
  // back: frame + mesh panel, tilted slightly
  const tilt = new THREE.Euler(-0.12, 0, 0);
  const backF = gbox(0.47, 0.56, 0.035, 0, 0, 0, tilt); backF.translate(0, 0.52, 0.25); frame.push(backF);
  const backM = gbox(0.4, 0.48, 0.03, 0, 0, 0, tilt); backM.translate(0, 0.56, 0.235); seat.push(backM);
  frame.push(gbox(0.05, 0.18, 0.04, 0, 0.4, 0.23)); // spine
  // arms
  for (const s of [-1, 1]) {
    frame.push(gbox(0.035, 0.2, 0.035, s * 0.25, 0.44, 0.03));
    frame.push(gbox(0.06, 0.03, 0.24, s * 0.25, 0.64, -0.0));
  }
  return merged([[frame, p.frame], [seat, seatColor], [metal, p.metal]]);
}

// ---------------------------------------------------------------- benching desk row
// n desks along x, two facing rows across a teal privacy panel. Returns group; origin
// at row center on the floor. Near (+z) desks face +z.
export async function deskRow(p, n = 4, { width = 1.4, depth = 0.78 } = {}) {
  const g = new THREE.Group();
  const L = n * width;
  const tops = [], legs = [], peds = [], pedFront = [], panel = [];
  for (const side of [-1, 1]) {
    const zc = side * (depth / 2 + 0.02);
    tops.push(gbox(L, 0.035, depth, 0, 0.715, zc));
    // frame: legs at every desk boundary, rail under top
    for (let i = 0; i <= n; i++) {
      const x = -L / 2 + i * width + (i === 0 ? 0.04 : i === n ? -0.04 : 0);
      legs.push(gbox(0.045, 0.715, 0.045, x, 0, zc + side * (depth / 2 - 0.05)));
      legs.push(gbox(0.045, 0.715, 0.045, x, 0, zc - side * (depth / 2 - 0.08)));
      legs.push(gbox(0.04, 0.04, depth - 0.1, x, 0.04, zc));
    }
    legs.push(gbox(L, 0.05, 0.03, 0, 0.665, zc + side * (depth / 2 - 0.05)));
    // pedestals (rolling drawers) under the inner end of each desk
    for (let i = 0; i < n; i++) {
      const x = -L / 2 + i * width + width - 0.3;
      peds.push(gbox(0.42, 0.6, 0.55, x, 0.02, zc - side * 0.05));
      pedFront.push(gbox(0.38, 0.012, 0.012, x, 0.4, zc - side * 0.05 + side * 0.28));
      pedFront.push(gbox(0.38, 0.012, 0.012, x, 0.22, zc - side * 0.05 + side * 0.28));
    }
  }
  // teal screen between the rows, with a thin dark cap
  panel.push(gbox(L - 0.02, 0.42, 0.04, 0, 0.75, 0));
  const cap = [gbox(L, 0.025, 0.05, 0, 1.17, 0)];
  g.add(merged([[tops, p.deskTop], [legs, p.frame], [peds, p.wallAlt], [pedFront, p.frame], [panel, p.teal], [cap, p.frame]]));

  // procedural desk kit, modeled in meters, screen and keys facing +z
  const monitor = await glb('assets/procedural/desk_monitor.glb');
  const kb = await glb('assets/procedural/desk_keyboard.glb');
  const mouse = await glb('assets/procedural/desk_mouse.glb');
  const chair = await taskChairs();
  const clutter = await deskSwag();
  let seed = 11 + n * 7 + (deskRow.rows = (deskRow.rows ?? 0) + 1) * 131;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const side of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const x = -L / 2 + (i + 0.5) * width;
      const zEdge = side * (depth + 0.02);
      const mon = fitTo(monitor(), { x: 0.545 });
      mon.position.set(x - 0.1, 0.75, side * 0.24);
      mon.rotation.y = side > 0 ? 0 : Math.PI; // screen faces the person sitting on this side
      g.add(mon);
      const k = fitTo(kb(), { x: 0.43 });
      k.position.set(x - 0.1, 0.75, zEdge - side * 0.22);
      k.rotation.y = side > 0 ? 0 : Math.PI;
      g.add(k);
      const m = fitTo(mouse(), { x: 0.063 });
      m.position.set(x + 0.22, 0.75, zEdge - side * 0.22);
      g.add(m);
      dressDesk(g, clutter, x, side, rnd);
      if ((i + (side > 0 ? 0 : 1)) % 3 !== 2) {
        const c = chair();
        c.position.set(x - 0.1 + (i % 2 ? 0.08 : -0.06), 0, zEdge + side * 0.3);
        c.rotation.y = (side > 0 ? 0 : Math.PI) + (i % 2 ? 0.25 : -0.2); // chair faces -z at 0, so near-side chairs need 0
        g.add(c);
      }
    }
  }
  return g;
}

// ---------------------------------------------------------------- desk swag
// The swag from the lobby shelf, out in use on the desks. Procedural pieces are modeled in meters (no scaling);
// the Hunyuan ones are fitted to a real height. Each desk gets its own mix, in free spots around the monitor,
// keyboard and mouse (deskRow places those), so nothing overlaps. Spots are x across the desk from its center
// and z out from the privacy panel.
const DESK_TOP = 0.75;
async function deskSwag() {
  const P = 'assets/procedural/', H = 'assets/hunyuan/swag/web/';
  const [mug, bottle, notebook, journal, sticky, pen, power, mat, can, plush, laptop] = await Promise.all([
    glb(P + 'mug.glb'), glb(P + 'bottle_tall.glb'), glb(P + 'notebook.glb'), glb(P + 'journal.glb'),
    glb(P + 'sticky_pad.glb'), glb(P + 'pen_set.glb'), glb(P + 'powerbank.glb'), glb(P + 'desk_mat.glb'),
    glb(H + 'can_cover_b.glb'), glb(H + 'pony_plush_a.glb'), glb(P + 'laptop.glb'),
  ]);
  const raw = (f) => () => { const w = new THREE.Group(); w.add(f()); return w; };
  return {
    mug: raw(mug), bottle: raw(bottle), notebook: raw(notebook), journal: raw(journal), sticky: raw(sticky),
    pen: raw(pen), power: raw(power), mat: raw(mat), laptop: raw(laptop),
    can: () => fitTo(can(), { y: 0.12 }), plush: () => fitTo(plush(), { y: 0.2 }),
  };
}
const SPOTS = [
  { x: [0.38, 0.56], z: [0.16, 0.38], items: ['bottle', 'mug', 'plush', 'can', 'laptop', 'laptop'] }, // behind the mouse
  { x: [-0.62, -0.46], z: [0.16, 0.38], items: ['bottle', 'plush', 'sticky', 'can', 'mug'] },        // left of the monitor
  { x: [-0.58, -0.47], z: [0.52, 0.64], items: ['notebook', 'journal', 'notebook', 'power', 'sticky'] }, // left of the keyboard
  { x: [0.42, 0.56], z: [0.52, 0.66], items: ['mug', 'sticky', 'pen', 'power', 'mug'] },             // right of the mouse
];
function dressDesk(g, make, x, side, rnd) {
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const put = (o, px, pz, yaw) => { o.position.set(px, DESK_TOP, pz); o.rotation.y = yaw; g.add(o); };
  if (rnd() < 0.4) put(make.mat(), x - 0.04, side * 0.58, side > 0 ? 0 : Math.PI);
  const n = 2 + Math.floor(rnd() * 2.6);                      // 2 to 4 things on a desk
  const spots = [...SPOTS].sort(() => rnd() - 0.5).slice(0, n);
  for (const s of spots) {
    const px = x + s.x[0] + rnd() * (s.x[1] - s.x[0]), pz = side * (s.z[0] + rnd() * (s.z[1] - s.z[0]));
    const what = pick(s.items);
    // a laptop sits beside the monitor as a second screen, turned a little toward the person
    if (what === 'laptop') put(make.laptop(), x + 0.47, side * 0.3, (side > 0 ? 0 : Math.PI) + side * 0.3);
    else put(make[what](), px, pz, (side > 0 ? 0 : Math.PI) + (rnd() - 0.5) * 1.2);
  }
}

// ---------------------------------------------------------------- plants
// Hunyuan plants, pot included in the model. Real heights: fiddle-leaf fig and monstera floor plants, snake plant.
// h: model height, pot: pot radius at its widest (both measured on the model, model units).
const PLANTS = {
  fiddle: { url: 'assets/hunyuan/props/web/plant_fiddle_a.glb', h: 1.144, pot: 0.163 },
  monstera: { url: 'assets/hunyuan/props/web/plant_monstera_a.glb', h: 1.138, pot: 0.215 },
  snake: { url: 'assets/hunyuan/props/web/plant_snake_a.glb', h: 1.147, pot: 0.236 },
};
/** A potted plant `height` m tall, scaled uniformly. userData.pot: the pot's radius in meters, for its collider. */
export async function plant(kind, height) {
  const k = PLANTS[kind];
  const pl = fitTo((await glb(k.url))(), { y: height });
  pl.userData.pot = (k.pot * height) / k.h;
  return pl;
}

// ---------------------------------------------------------------- lounge + meeting
// Hunyuan sofa, faces +z. 2.0 m wide puts its seat at 0.46 m (0.85 m tall, 0.82 m deep).
export async function sofa() {
  const f = await glb('assets/hunyuan/props/web/sofa_a.glb');
  return fitTo(f(), { x: 2.0 });
}
// Procedural coffee table, modeled in meters: 1.1 x 0.62, 0.42 m tall, oak top on a dark steel frame.
export async function coffeeTable() {
  const f = await glb('assets/procedural/coffee_table.glb');
  return fitTo(f(), { x: 1.1 });
}
// Procedural conference table, already modeled in meters: 2.4 x 1.1, top at 0.75 m.
export async function meetingTable() {
  const f = await glb('assets/procedural/conference_table.glb');
  return fitTo(f(), { x: 2.4 });
}
// Procedural three-bin recycling station, modeled in meters: 1.1 x 0.44, 0.72 m tall. Symmetric front and back.
export async function trashBins() {
  const f = await glb('assets/procedural/trash_bins.glb');
  return fitTo(f(), { x: 1.1 });
}

export function pendant(p, y0, drop = 1.2) {
  const cord = [gbox(0.012, drop, 0.012, 0, y0 - drop, 0)];
  const shade = [new THREE.CylinderGeometry(0.16, 0.32, 0.26, 20).translate(0, y0 - drop - 0.13, 0)];
  return merged([[cord, p.frame], [shade, p.frame]]);
}

export { colliderFromObject };
