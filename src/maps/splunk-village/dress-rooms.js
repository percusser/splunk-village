// Dresses the nine team rooms of the Splunk Village that dress.js does not (it does the lobby and Technical Sales).
// Each room gets its own wall or partition color, floor, lights and furniture, per the plan's room table
// (docs/splunk-village-plan-2026-12-01.md). Pieces come from the Splunk office map first; the new ones are built
// here in code. Every sign, screen, banner, pennant and frame is blank: the scenario fills names, never the art.
// The desks, the loose chairs and the meeting table people use are not placed here: they are drawn from the map
// data (data.js rooms[id].desks, .chairs, .table), the same numbers a pack's posts resolve to, so a person always
// sits in a chair that faces its desk. Units: meters. +x east, -z north. A piece "faces +z" at rot 0; rot PI/2
// turns it to face +x, -PI/2 to face -x. A task chair is the one exception: it faces -z at rot 0, so the chair of a
// person who faces heading h is turned h + PI.
import * as THREE from 'three';
import { toon, glass, LAYER_NO_INK } from '../../style.js';
import { gbox, canvasTex, hex, glb, addCollider } from '../../kit.js';
import { wall } from '../splunk-office/shell.js';
import { rod, cyl, conferenceTable, credenza, clubChair, barStool, domePendant, linearLight, floorLamp, phoneBooth } from '../splunk-office/furniture.js';
import { make, put, potted, rug, panel } from '../splunk-office/zones/common.js';
import { H } from './dress.js';
import { CHAIR_OFF } from './data.js';
import { SEAT_TOP } from '../splunk-office/props.js';

const PI = Math.PI;
const WALNUT = 0x9a6440, WALNUT_DARK = 0x6e4630, BRASS = 0xc9a23a, PAPER = 0xf7f5ef, MANILA = 0xe6c98a, CREAM = 0xf4f1ea;
const IN = 0.08;   // half an inside wall's thickness: its face is this far in from the room's box edge

export async function dressRooms(ctx, data) {
  const r = data.rooms;
  await marketing(ctx, r.marketing);
  await advisory(ctx, r.advisory);
  await gtmOps(ctx, r['gtm-ops']);
  await salesLegal(ctx, r['sales-legal']);
  await digitalSales(ctx, r['digital-sales']);
  await renewals(ctx, r.renewals);
  await strategists(ctx, r.strategists);
  await customerSuccess(ctx, r['customer-success']);
  await gtmPartners(ctx, r['gtm-partners']);
}

// ---------------------------------------------------------------- shared helpers
/** Paint one inside face of an enclosed room's wall: side 'e' | 'w' | 's' of the room's box. */
function accent(ctx, b, side, color) {
  const [x0, z0, x1, z1] = b, t = 0.02, o = IN + t / 2 + 0.003;
  if (side === 'e' || side === 'w') ctx.B.box(color, t, H, z1 - z0 - 2 * IN, side === 'e' ? x1 - o : x0 + o, 0, (z0 + z1) / 2, { shadow: false });
  else ctx.B.box(color, x1 - x0 - 2 * IN, H, t, (x0 + x1) / 2, 0, side === 's' ? z1 - o : z0 + o, { shadow: false });
}
/** Parts for a list of [geometry, color] pairs, grouped by color (Batch.parts takes [[geoms], material]). */
function group(list) {
  const m = new Map();
  for (const [g, c] of list) { if (!m.has(c)) m.set(c, []); m.get(c).push(g); }
  return [...m.entries()].map(([c, gs]) => [gs, c]);
}
/** A procedural desk-kit model, modeled in meters (assets/procedural/). */
const kit = {};
export async function prop(name) { kit[name] ??= await glb('assets/procedural/' + name + '.glb'); return kit[name](); }

// ---------------------------------------------------------------- the places people work, drawn from the map data
const DESK_TOP = 0.75;
/** One desk for a sitter at local -z who faces +z: a 1.4 x 0.78 top on a steel frame, a drawer pedestal to the
 * sitter's right, and (panel) a privacy screen along the far edge. */
function deskParts(p, panel) {
  const W = 1.4, D = 0.78, list = [[gbox(W, 0.035, D, 0, 0.715, 0), p.deskTop]];
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - 0.04);
    list.push([gbox(0.045, 0.715, 0.045, x, 0, D / 2 - 0.05), p.frame], [gbox(0.045, 0.715, 0.045, x, 0, -(D / 2 - 0.08)), p.frame], [gbox(0.04, 0.04, D - 0.1, x, 0.04, 0), p.frame]);
  }
  list.push([gbox(W - 0.08, 0.05, 0.03, 0, 0.665, D / 2 - 0.05), p.frame]);
  list.push([gbox(0.42, 0.6, 0.55, W / 2 - 0.3, 0.02, 0.05), p.wallAlt]);
  for (const y of [0.4, 0.22]) list.push([gbox(0.38, 0.012, 0.012, W / 2 - 0.3, y, -0.23), p.frame]);
  if (panel) list.push([gbox(W - 0.02, 0.42, 0.04, 0, DESK_TOP, D / 2 + 0.02), p.teal], [gbox(W, 0.025, 0.05, 0, 1.17, D / 2 + 0.02), p.frame]);
  return group(list);
}
// Every desk a person sits at has a keyboard and a mouse where the typing clip puts the hands (the clip types, then
// reaches right for the mouse: rig/mixamo_clip.py builds it for a keyboard 0.52 m from the chair). A laptop desk has
// them too, with the laptop behind as the screen: with the laptop alone, the sitter typed on bare desk either side of
// it for half the clip (Siobhan, Tyler 2026-12-03).
// Desk-local +x is the sitter's LEFT (they face +z), so the mouse is at -x: at +0.3 it lay to the left of every
// sitter while the right hand reached out to bare desk on the right.
const KEYS_Z = -0.17, MOUSE_X = -0.3, LAPTOP_Z = 0.07;
/** A desk of the map data ({ at, h, kind, panel, drop, seat }) with what is on it and its task chair, turned to the sitter.
 * kind: 'monitor' | 'laptop' | 'wood' (the walnut office desk) | 'stand' (a standing desk, no chair).
 * drop: the desk and what is on it sit this many m lower; seat: the chair's cushion top at this height (m). */
export async function desk(ctx, d) {
  const { B, p } = ctx, [x, z] = d.at, h = d.h, s = Math.sin(h), c = Math.cos(h), drop = d.drop ?? 0;
  const at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];           // desk-local to the floor
  const set = async (o, lx, lz, y = DESK_TOP - drop, turn = PI) => { const [wx, wz] = at(lx, lz); o.position.set(wx, y, wz); o.rotation.y = h + turn; ctx.g.add(o); return o; };
  if (d.kind === 'stand') { put(ctx, await make('standDesk'), x, z, h + PI, { collide: 0.03 }); return; }   // its monitor and keyboard are part of the model; no chair
  if (d.kind === 'wood') {
    B.parts(woodDesk(), x, z, h, { collide: 0.03 });
    const [lx, lz] = at(0.55, 0.12); B.parts(deskLamp(0.76), lx, lz, h);
    const [px, pz] = at(-0.54, 0.14); B.parts(contracts(0.76), px, pz, h, { shadow: false });
    await set(await make('laptop'), 0, LAPTOP_Z, 0.76);
    await set(await make('keyboard'), 0, KEYS_Z, 0.76);
    await set(await prop('desk_mouse'), MOUSE_X, KEYS_Z, 0.76);
    await set(await prop('pen_set'), 0.3, 0.2, 0.76, 0);
    await set(await prop('journal'), 0.42, -0.18, 0.76, 0.3);
  } else {
    B.parts(deskParts(p, d.panel), x, z, h, { y: -drop, collide: 0.03 });
    await set(await make(d.kind === 'laptop' ? 'laptop' : 'monitor'), 0, d.kind === 'laptop' ? LAPTOP_Z : 0.17);
    await set(await make('keyboard'), 0, KEYS_Z);
    await set(await prop('desk_mouse'), MOUSE_X, KEYS_Z);
  }
  const [cx, cz] = at(0, -CHAIR_OFF);
  const chair = put(ctx, await make('chair'), cx, cz, h + PI, { collide: 0.02 });
  if (d.seat) chair.scale.y = d.seat / SEAT_TOP;
}
/** Everything of a room's map data people sit at: its desks and its loose chairs (the table is the room's own). */
export async function workplaces(ctx, r) {
  for (const d of r.desks) await desk(ctx, d);
  for (const [x, z, h] of r.chairs) put(ctx, await make('chair'), x, z, h + PI, { collide: 0.02 });
}

// ---------------------------------------------------------------- new pieces, all facing +z at rot 0
/** A lectern: a solid front panel on a plinth, a reading top sloping toward the speaker. 0.6 wide. */
function lectern(color, top) {
  const slope = gbox(0.62, 0.04, 0.46, 0, 0, 0).rotateX(-0.26).translate(0, 1.12, -0.03);
  return group([
    [gbox(0.6, 0.05, 0.46, 0, 0, 0), 0x262b36],
    [gbox(0.52, 1.08, 0.36, 0, 0.05, 0), color],
    [gbox(0.4, 0.86, 0.008, 0, 0.16, 0.182), top],     // a blank panel on the front
    [slope, top],
  ]);
}
/** A lateral file cabinet, three drawers: 0.9 wide, 1.0 tall, 0.5 deep, light steel with dark pulls. */
function fileCabinet(p) {
  const list = [[gbox(0.9, 1.0, 0.5, 0, 0, 0), p.metal]];
  for (let i = 0; i < 3; i++) {
    const y = 0.04 + i * 0.32;
    list.push([gbox(0.86, 0.006, 0.01, 0, y + 0.3, 0.252), p.frame]);
    list.push([gbox(0.3, 0.025, 0.03, 0, y + 0.2, 0.26), p.frame]);
    list.push([gbox(0.12, 0.06, 0.008, 0, y + 0.08, 0.252), CREAM]);   // blank label holder
  }
  return group(list);
}
/** Manila folders in a loose stack and a row of box files, for the top of a cabinet (y = its top). */
function folders(p, y, seed) {
  const list = [];
  for (let i = 0; i < 4; i++) list.push([gbox(0.24, 0.012, 0.31, -0.2 + ((seed + i) % 3) * 0.012, y + i * 0.013, ((seed * 7 + i) % 3) * 0.01 - 0.01, new THREE.Euler(0, ((seed + i) % 5) * 0.05, 0)), MANILA]);
  const cols = [p.navyLight, p.teal, p.coral, p.navy];
  for (let i = 0; i < 3; i++) list.push([gbox(0.075, 0.3, 0.27, 0.12 + i * 0.08, y, 0), cols[(seed + i) % 4]]);
  return group(list);
}
/** A workbench: a thick oak top on a black steel frame, a lower shelf with bins, two small trays on top. */
function workbench(p) {
  const list = [[gbox(1.6, 0.06, 0.8, 0, 0.86, 0), p.wood], [gbox(1.5, 0.03, 0.7, 0, 0.18, 0), p.wood]];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) list.push([gbox(0.05, 0.86, 0.05, sx * 0.74, 0, sz * 0.35), p.frame]);
  for (const sx of [-1, 1]) list.push([gbox(0.05, 0.05, 0.7, sx * 0.74, 0.12, 0), p.frame]);
  list.push([gbox(0.36, 0.2, 0.3, -0.4, 0.21, 0), p.teal], [gbox(0.36, 0.2, 0.3, 0.05, 0.21, 0), p.coral], [gbox(0.3, 0.16, 0.3, 0.45, 0.21, 0), p.navyLight]);
  list.push([gbox(0.32, 0.05, 0.22, 0.45, 0.92, -0.18), p.frame], [gbox(0.22, 0.012, 0.3, -0.2, 0.92, 0.05), PAPER], [gbox(0.08, 0.02, 0.08, -0.5, 0.92, -0.2), 0xffd75e]);
  return group(list);
}
/** A freestanding glass board on two legs: 2.0 wide, the pane from 0.95 m to 2.15 m. Returns { parts, pane }. */
function glassBoard(p, W = 2.0) {
  const list = [];
  for (const sx of [-1, 1]) {
    list.push([gbox(0.04, 2.2, 0.04, sx * W / 2, 0, 0), p.frame]);
    list.push([gbox(0.06, 0.04, 0.5, sx * W / 2, 0, 0), p.frame]);
  }
  list.push([gbox(W, 0.03, 0.03, 0, 0.93, 0), p.frame], [gbox(W, 0.03, 0.03, 0, 2.15, 0), p.frame]);
  list.push([gbox(W - 0.1, 0.03, 0.08, 0, 0.9, 0.04), p.metal]);   // marker ledge
  const pane = new THREE.PlaneGeometry(W - 0.04, 1.2).translate(0, 1.56, 0.005);
  return { parts: group(list), pane };
}
/** A wooden executive desk, 1.5 x 0.75: drawer pedestals on the sitter's side (-z), a modesty panel to the front. */
function woodDesk() {
  const list = [[gbox(1.5, 0.04, 0.75, 0, 0.72, 0), WALNUT]];
  for (const sx of [-1, 1]) {
    list.push([gbox(0.42, 0.72, 0.7, sx * 0.52, 0, 0), WALNUT]);
    for (let i = 0; i < 3; i++) list.push([gbox(0.12, 0.02, 0.02, sx * 0.52, 0.16 + i * 0.22, -0.36), BRASS], [gbox(0.4, 0.006, 0.01, sx * 0.52, 0.24 + i * 0.22, -0.352), WALNUT_DARK]);
  }
  list.push([gbox(0.62, 0.5, 0.03, 0, 0.22, 0.3), WALNUT_DARK]);
  return group(list);
}
/** A brass desk lamp with a cream shade, 0.45 tall, standing on the desk top at y. */
function deskLamp(y) {
  return group([
    [cyl(0.07, 0.08, 0.02, 0, y, 0), BRASS],
    [rod([0, y + 0.02, 0], [0, y + 0.36, 0], 0.012), BRASS],
    [new THREE.CylinderGeometry(0.07, 0.12, 0.14, 20, 1, true).translate(0, y + 0.37, 0), CREAM],
  ]);
}
/** Contracts: three paper stacks with dark clips, on a top at y. */
function contracts(y) {
  const list = [];
  [[0, 0, 7], [0.25, 0.04, 4], [0.12, -0.2, 11]].forEach(([x, z, n], k) => {
    for (let i = 0; i < n; i++) list.push([gbox(0.21, 0.004, 0.297, x + (i % 2) * 0.004, y + i * 0.0045, z, new THREE.Euler(0, k * 0.12 + (i % 3) * 0.01, 0)), PAPER]);
    list.push([gbox(0.04, 0.012, 0.02, x, y + n * 0.0045, z - 0.14), 0x1b1f2e]);
  });
  return group(list);
}
/** Three stacked letter trays with paper, on a top at y. */
function paperTrays(p, y) {
  const list = [];
  for (let i = 0; i < 3; i++) {
    const yy = y + i * 0.075;
    list.push([gbox(0.27, 0.008, 0.34, 0, yy, 0), p.frame]);
    for (const sx of [-1, 1]) list.push([gbox(0.008, 0.06, 0.34, sx * 0.13, yy, 0), p.frame]);
    list.push([gbox(0.21, 0.01 + i * 0.008, 0.29, 0, yy + 0.008, 0.01), PAPER]);
  }
  return group(list);
}
/** A roll-up banner stand: a metal base, a pole, and a 0.8 x 2.0 blank banner with a colored field. */
function bannerStand(p, color) {
  return group([
    [gbox(0.85, 0.07, 0.24, 0, 0, 0), p.metal],
    [gbox(0.8, 2.0, 0.012, 0, 0.07, 0.02), CREAM],
    [gbox(0.8, 0.9, 0.004, 0, 0.07, 0.028), color],
    [gbox(0.8, 0.12, 0.004, 0, 1.95, 0.028), color],
    [gbox(0.02, 2.06, 0.02, 0, 0.07, -0.02), p.frame],
  ]);
}
/** A photo backdrop on a frame: a blank W x 2.3 panel between two posts on flat feet. */
function backdrop(p, W) {
  const list = [[gbox(W, 2.3, 0.03, 0, 0.18, 0), CREAM]];
  for (const sx of [-1, 1]) list.push([gbox(0.04, 2.55, 0.04, sx * (W / 2 + 0.03), 0, -0.04), p.frame], [gbox(0.08, 0.03, 0.6, sx * (W / 2 + 0.03), 0, -0.04), p.frame]);
  list.push([gbox(W + 0.1, 0.04, 0.04, 0, 2.51, -0.04), p.frame]);
  return group(list);
}
/** A studio light on a tripod: three splayed legs, a pole, and a softbox 1.9 m up with its white face toward +z. */
function tripodLight(p) {
  const list = [];
  for (let k = 0; k < 3; k++) {
    const a = (k * 2 * PI) / 3 + PI / 2;
    list.push([rod([0, 0.75, 0], [Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42], 0.014), p.frame]);
  }
  list.push([rod([0, 0.7, 0], [0, 1.85, 0], 0.016), p.frame]);
  list.push([gbox(0.56, 0.5, 0.32, 0, 1.7, -0.06, new THREE.Euler(0.25, 0, 0)), p.frame]);
  list.push([gbox(0.5, 0.44, 0.01, 0, 1.73, 0.11, new THREE.Euler(0.25, 0, 0)), 0xfffbf0]);
  return group(list);
}
/** A hanging sales bell: a post, an arm, a brass bell and its pull rope. */
function salesBell(p) {
  const prof = [[0.0, 0.0], [0.09, 0.0], [0.085, 0.02], [0.065, 0.08], [0.05, 0.15], [0.03, 0.18], [0.0, 0.19]].map(([r, y]) => new THREE.Vector2(r, y));
  const bell = new THREE.LatheGeometry(prof, 20).translate(0.32, 1.2, 0);
  return group([
    [gbox(0.3, 0.03, 0.3, 0, 0, 0), p.frame],
    [rod([0, 0, 0], [0, 1.6, 0], 0.025), p.frame],
    [rod([0, 1.52, 0], [0.34, 1.52, 0], 0.015), p.frame],
    [rod([0.32, 1.52, 0], [0.32, 1.39, 0], 0.008), p.frame],
    [bell, BRASS],
    [rod([0.32, 1.2, 0], [0.33, 0.95, 0.01], 0.006), CREAM],
  ]);
}
/** A headset lying on a desk top at y: a headband, two ear cups and a mic boom. */
function headset(y) {
  const band = new THREE.TorusGeometry(0.08, 0.008, 6, 16, PI).rotateX(-PI / 2).translate(0, y + 0.02, 0);
  return [
    [band, 0x1b1f2e],
    [cyl(0.035, 0.035, 0.03, -0.08, y, 0, 14), 0x1b1f2e],
    [cyl(0.035, 0.035, 0.03, 0.08, y, 0, 14), 0x1b1f2e],
    [rod([0.08, y + 0.015, 0.0], [0.04, y + 0.015, 0.12], 0.004), 0x1b1f2e],
  ];
}
/** A blank award frame for a wall: dark frame, white mat, a wood plaque. 0.46 x 0.58. Its back is at z = 0. */
function award(p, y) {
  return group([
    [gbox(0.46, 0.58, 0.03, 0, y, 0.015), p.frame],
    [gbox(0.38, 0.5, 0.006, 0, y + 0.04, 0.032), CREAM],
    [gbox(0.22, 0.28, 0.008, 0, y + 0.15, 0.036), p.wood],
    [gbox(0.14, 0.03, 0.004, 0, y + 0.08, 0.036), BRASS],
  ]);
}

// ---------------------------------------------------------------- textures
/** A dot world map on navy: a coarse land mask, 60 columns by 26 rows (6 degrees by 5), drawn as dots. */
const LAND = [
  [[10, 16], [18, 26], [33, 34], [39, 39], [45, 47]],
  [[3, 6], [9, 16], [21, 26], [33, 35], [40, 59]],
  [[2, 6], [6, 19], [21, 24], [26, 27], [32, 36], [36, 59]],
  [[2, 6], [6, 13], [17, 19], [22, 22], [30, 35], [35, 52], [56, 59]],
  [[7, 7], [8, 13], [16, 19], [29, 29], [31, 31], [33, 36], [35, 56]],
  [[8, 20], [28, 30], [30, 36], [36, 53]],
  [[9, 21], [29, 36], [36, 52], [53, 53]],
  [[9, 18], [28, 30], [31, 34], [34, 37], [37, 51], [53, 53]],
  [[9, 17], [28, 29], [31, 31], [33, 37], [37, 50], [51, 51], [52, 53]],
  [[10, 16], [28, 35], [35, 50], [52, 52]],
  [[11, 13], [16, 16], [27, 35], [35, 39], [40, 49]],
  [[12, 13], [16, 17], [27, 36], [36, 39], [41, 45], [45, 49], [50, 50]],
  [[13, 14], [27, 36], [37, 38], [42, 44], [46, 48], [50, 50]],
  [[15, 15], [18, 20], [27, 37], [42, 43], [46, 48], [50, 50]],
  [[17, 20], [28, 38], [43, 43], [46, 49], [51, 51]],
  [[17, 21], [31, 37], [46, 49]],
  [[16, 23], [31, 36], [47, 53], [52, 55]],
  [[16, 24], [32, 36], [47, 49], [53, 54]],
  [[17, 23], [32, 36], [38, 38], [51, 53]],
  [[18, 23], [32, 36], [38, 38], [50, 54]],
  [[18, 23], [32, 35], [38, 38], [49, 55]],
  [[18, 22], [32, 35], [49, 55]],
  [[18, 21], [33, 34], [49, 50], [52, 55]],
  [[17, 20], [53, 54], [59, 59]],
  [[17, 19], [54, 54], [58, 58]],
  [[17, 18], [57, 57]],
];
function worldMapTexture(p) {
  return canvasTex(1200, 600, (g, W, Hh) => {
    g.fillStyle = hex(p.navy); g.fillRect(0, 0, W, Hh);
    const mx = 40, my = 40, cw = (W - 2 * mx) / 60, ch = (Hh - 2 * my) / 26;
    for (let r = 0; r < 26; r++) for (let c = 0; c < 60; c++) {
      const land = LAND[r].some(([a, b]) => c >= a && c <= b);
      g.fillStyle = land ? hex(p.tealLight) : hex(0x34496e);
      g.beginPath(); g.arc(mx + (c + 0.5) * cw, my + (r + 0.5) * ch, land ? cw * 0.34 : cw * 0.14, 0, 2 * PI); g.fill();
    }
  });
}
/** A year planner in four quarter blocks, three month grids each, a few days ringed. Blank: no words or numbers. */
function calendarTexture(p) {
  return canvasTex(1600, 540, (g, W, Hh) => {
    g.fillStyle = hex(CREAM); g.fillRect(0, 0, W, Hh);
    const qw = (W - 50) / 4;
    for (let q = 0; q < 4; q++) {
      const x0 = 10 + q * (qw + 10);
      g.fillStyle = hex(p.frame); g.fillRect(x0, 10, qw, 46);
      g.fillStyle = hex(CREAM); g.fillRect(x0 + 16, 26, 90, 14);   // a blank strip for the quarter's name
      const mw = (qw - 20) / 3;
      for (let m = 0; m < 3; m++) {
        const mx = x0 + 5 + m * (mw + 5), my = 70, cw = mw / 7, chh = (Hh - my - 20) / 6;
        g.fillStyle = hex(p.wallAlt); g.fillRect(mx, my, mw, chh * 0.7);
        g.strokeStyle = hex(0xbcb3a3); g.lineWidth = 1.5;
        for (let r = 1; r <= 5; r++) for (let c = 0; c < 7; c++) g.strokeRect(mx + c * cw, my + r * chh - chh * 0.3, cw, chh);
        // renewal dates: a ring round a few days (shape, not color alone)
        g.strokeStyle = hex(p.coralDark); g.lineWidth = 5;
        for (const k of [(q * 3 + m) * 5 % 31, (q * 3 + m) * 11 % 31]) {
          const c = k % 7, r = 1 + Math.floor(k / 7) % 5;
          g.beginPath(); g.arc(mx + (c + 0.5) * cw, my + r * chh + chh * 0.2, Math.min(cw, chh) * 0.36, 0, 2 * PI); g.stroke();
        }
      }
    }
  });
}
/** A territory map for a table top: a coast on pale sea, cut into six territories with white borders. */
function territoryTexture(p) {
  return canvasTex(1024, 576, (g, W, Hh) => {
    g.fillStyle = hex(0xcfe3ea); g.fillRect(0, 0, W, Hh);
    const land = [[0.06, 0.2], [0.3, 0.08], [0.55, 0.12], [0.8, 0.06], [0.95, 0.3], [0.9, 0.62], [0.72, 0.92], [0.45, 0.86], [0.2, 0.94], [0.05, 0.6]];
    g.save();
    g.beginPath(); land.forEach(([x, y], i) => (i ? g.lineTo(x * W, y * Hh) : g.moveTo(x * W, y * Hh))); g.closePath(); g.clip();
    const fills = [p.tealLight, 0xf0b9a8, 0xe9d49a, 0x9fb3d6, 0xd9cdb6, 0xa8d5c8];
    const cuts = [[0, 0, 0.38, 0, 0.32, 0.5, 0, 0.55], [0.38, 0, 0.7, 0, 0.62, 0.45, 0.32, 0.5], [0.7, 0, 1, 0, 1, 0.48, 0.62, 0.45],
      [0, 0.55, 0.32, 0.5, 0.4, 1, 0, 1], [0.32, 0.5, 0.62, 0.45, 0.7, 1, 0.4, 1], [0.62, 0.45, 1, 0.48, 1, 1, 0.7, 1]];
    cuts.forEach((q, i) => {
      g.fillStyle = hex(fills[i]); g.beginPath();
      for (let k = 0; k < 8; k += 2) (k ? g.lineTo(q[k] * W, q[k + 1] * Hh) : g.moveTo(q[k] * W, q[k + 1] * Hh));
      g.closePath(); g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.stroke();
    });
    g.restore();
    g.strokeStyle = hex(p.navy); g.lineWidth = 4;
    g.beginPath(); land.forEach(([x, y], i) => (i ? g.lineTo(x * W, y * Hh) : g.moveTo(x * W, y * Hh))); g.closePath(); g.stroke();
  });
}

// ---------------------------------------------------------------- Marketing: the event studio
// Door in the south wall. A blank photo backdrop along the windows with a studio light either side, where the team
// holds its stand-up; four desks by the west windows; banner stands and the swag shelf along the coral east wall.
async function marketing(ctx, r) {
  const { B, p } = ctx;
  const [x0, z0, x1, z1] = r.box, cx = (x0 + x1) / 2;
  accent(ctx, r.box, 'e', p.coral);
  rug(ctx, 0x3a3f4a, cx, z0 + 1.6, 6.4, 2.7);                          // the studio floor in front of the backdrop
  const bz = z0 + 0.55;
  B.parts(backdrop(p, 3.4), cx, bz, 0, { collide: 0.03 });
  for (const sx of [-1, 1]) {
    const lx = cx + sx * 3.0, lz = z0 + 1.35;
    B.parts(tripodLight(p), lx, lz, Math.atan2(cx - lx, bz - lz), { collide: 0.02 });
  }
  await workplaces(ctx, r);
  // banner stands along the east wall, facing in
  [[p.navyLight, z0 + 2.3], [p.coral, z0 + 3.4], [p.teal, z0 + 4.5]].forEach(([c, z]) => B.parts(bannerStand(p, c), x1 - IN - 0.2, z, -PI / 2, { collide: 0.03 }));
  // the swag shelf on the east wall by the door, with a Buttercup plush on top
  const shelf = put(ctx, await make('swag'), x1 - IN - 0.25, z1 - 0.95, -PI / 2, { collide: 0.03 });
  const top = new THREE.Box3().setFromObject(shelf).max.y;
  const plush = await make('buttercup'); plush.scale.multiplyScalar(0.5);
  plush.position.set(x1 - IN - 0.25, top, z1 - 0.95); plush.rotation.y = -PI / 2 - 0.4; ctx.g.add(plush);
  shelf.userData.interact = { id: 'swag-shelf', kind: 'object' };
  await potted(ctx, 'fiddle', x0 + 0.55, z0 + 0.6, { h: 1.7 });
}

// ---------------------------------------------------------------- Advisory: the executive boardroom
// Door in the south wall. The boardroom table stands in the middle with chairs on three sides and the two far
// corners of the near side; the middle of the near side is open, so a visitor walks up to the table there. A navy
// wall with bookshelves to the west, blank award frames and a podium to the east.
async function advisory(ctx, r) {
  const { B, p } = ctx;
  const [x0, z0, x1, z1] = r.box;
  accent(ctx, r.box, 'w', p.navy);
  const [tx, tz] = r.table.at;
  rug(ctx, p.navyLight, tx, tz, r.table.w + 2.2, r.table.d + 1.9);
  B.parts(conferenceTable(p, r.table.w, r.table.d), tx, tz, 0, { collide: 0.03 });
  await workplaces(ctx, r);
  for (const dx of [-0.7, 0.7]) B.parts(domePendant(p, BRASS, H, 1.35, 0.26), tx + dx, tz, 0, { shadow: false });
  // west: two bookshelves, a club chair and a lamp by the door
  for (const z of [z0 + 2.2, z0 + 3.15]) put(ctx, await make('bookshelf'), x0 + IN + 0.2, z, PI / 2, { collide: 0.03 });
  B.parts(clubChair(p, p.navy), x0 + 0.65, z1 - 0.8, PI / 2 + 0.3, { collide: 0.03 });
  B.parts(floorLamp(p), x0 + 0.35, z1 - 0.25, 0, { collide: 0.03 });
  // east: award frames on the wall, the podium in the north-east corner
  for (const z of [z0 + 2.2, z0 + 2.85, z0 + 3.5]) for (const y of [1.0, 1.7]) B.parts(award(p, y), x1 - IN, z, -PI / 2, { shadow: false });
  B.parts(lectern(p.navy, p.wood), x1 - 0.55, z0 + 0.6, -PI / 2 - 0.5, { collide: 0.03 });
}

// ---------------------------------------------------------------- GTM Ops: the control room
// Door in the south wall. A two-by-two wall of screens on the east wall with the desk in front of it, the territory
// table along the windows, a credenza of paper trays on the west wall.
async function gtmOps(ctx, r) {
  const { B, p } = ctx;
  const [x0, z0, x1, z1] = r.box;
  accent(ctx, r.box, 'w', p.navyLight);
  rug(ctx, 0x3a4258, (x0 + x1) / 2, (z0 + z1) / 2 + 0.1, x1 - x0 - 0.5, z1 - z0 - 0.6);
  // the video wall: four screens, 1.25 m wide each, in two rows
  for (const dz of [-0.66, 0.66]) for (const y of [0.95, 1.72]) {
    const s = await make('screen'); s.scale.multiplyScalar(1.25 / 1.9);
    put(ctx, s, x1 - IN - 0.04, r.desks[0].at[1] + dz, -PI / 2, { y, collide: false });
  }
  await workplaces(ctx, r);
  // the territory table: a standing-height table with the map on its top, a few pins on it
  const T = { x: x0 + 2.35, z: z0 + 0.95, w: 1.8, d: 0.95, h: 0.92 };
  B.box(p.frame, T.w - 0.1, T.h - 0.04, T.d - 0.1, T.x, 0, T.z, { collide: 0.03 });
  B.box(p.wood, T.w, 0.04, T.d, T.x, T.h - 0.04, T.z);
  const top = new THREE.PlaneGeometry(T.w - 0.06, T.d - 0.06).rotateX(-PI / 2).translate(T.x, T.h + 0.003, T.z);
  B.add(top, toon({ color: 0xffffff, map: territoryTexture(p) }), { shadow: false });
  const pins = [];
  for (const [u, v, c] of [[-0.5, -0.2, p.coral], [0.1, 0.15, p.coral], [0.55, -0.1, p.navy], [-0.2, 0.25, p.navy], [0.35, 0.3, p.coral]]) {
    pins.push([cyl(0.012, 0.012, 0.06, T.x + u, T.h, T.z + v, 8), p.frame]);
    pins.push([new THREE.SphereGeometry(0.022, 10, 8).translate(T.x + u, T.h + 0.07, T.z + v), c]);
  }
  B.parts(group(pins), 0, 0, 0, { shadow: false });
  // paper trays on a low credenza against the west wall
  B.parts(credenza(p, 1.0, p.navyLight), x0 + IN + 0.25, z0 + 1.0, PI / 2, { collide: 0.03 });
  B.parts(paperTrays(p, 0.77), x0 + IN + 0.28, z0 + 0.8, PI / 2, { shadow: false });
  B.parts(paperTrays(p, 0.77), x0 + IN + 0.28, z0 + 1.2, PI / 2, { shadow: false });
  B.parts(linearLight(p, 1.6, H, 0.45), T.x, T.z, 0, { shadow: false });
}

// ---------------------------------------------------------------- Sales Legal: the law office
// Door in the south wall. Walnut panels on both side walls, the wood desk facing the door with a lamp, a laptop and
// contracts on it, bookshelves on the east wall.
async function salesLegal(ctx, r) {
  const { B, p } = ctx;
  const [x0, z0, x1, z1] = r.box;
  for (const side of ['w', 'e']) {
    accent(ctx, r.box, side, WALNUT);
    const x = side === 'w' ? x0 + IN + 0.026 : x1 - IN - 0.026;
    for (let z = z0 + 0.6; z < z1 - 0.1; z += 0.6) B.box(WALNUT_DARK, 0.008, H - 0.2, 0.012, x, 0.1, z, { shadow: false });
    B.box(WALNUT_DARK, 0.03, 0.05, z1 - z0 - 0.2, x, 0.95, (z0 + z1) / 2, { shadow: false });   // chair rail
  }
  const [dx, dz] = r.desks[0].at;
  rug(ctx, 0x2c3550, (x0 + x1) / 2 + 0.3, dz + 0.5, 3.0, 2.4);
  await workplaces(ctx, r);
  for (const z of [z0 + 2.4, z0 + 3.35]) put(ctx, await make('bookshelf'), x1 - IN - 0.2, z, -PI / 2, { collide: 0.03 });
  B.parts(domePendant(p, BRASS, H, 1.3, 0.24), dx, dz, 0, { shadow: false });
  await potted(ctx, 'snake', x0 + 0.45, z0 + 0.45, { h: 1.3, color: WALNUT_DARK });
}

// ---------------------------------------------------------------- Digital Sales: the call floor (open)
// Four desks with headsets in the middle, two phone booths along the north edge, and the sales bell by the open side.
async function digitalSales(ctx, r) {
  const { B, G, p } = ctx;
  const [x0, z0, x1] = r.box;
  const mx = r.desks.reduce((a, d) => a + d.at[0], 0) / r.desks.length, mz = r.desks.reduce((a, d) => a + d.at[1], 0) / r.desks.length;
  rug(ctx, p.tealLight, mx, mz, 3.6, 3.6);
  await workplaces(ctx, r);
  // a headset on each desk, to the sitter's left
  const hs = [];
  for (const d of r.desks) {
    const s = Math.sin(d.h), c = Math.cos(d.h), lx = -0.45, lz = -0.08;
    for (const [g, col] of headset(0.752)) hs.push([g.rotateY(d.h + 0.4).translate(d.at[0] + lx * c + lz * s, 0, d.at[1] - lx * s + lz * c), col]);
  }
  B.parts(group(hs), 0, 0, 0, { shadow: false });
  // phone booths along the north edge, doors facing south
  for (const x of [x0 + 0.75, x0 + 1.95]) {
    const pb = phoneBooth(p), bz = z0 + 0.55;
    B.parts(pb.parts, x, bz, 0, { collide: 0.02 });
    for (const g of pb.glass) { const c = g.clone(); c.translate(x, 0, bz); G.add(c, glass(p, 0.22), { shadow: false, layer: LAYER_NO_INK }); }
  }
  B.parts(salesBell(p), x1 - 0.5, z0 + 0.4, PI, { collide: 0.03 });
}

// ---------------------------------------------------------------- Renewals: the calendar wall (open)
// A partition along the west edge carries the year planner over a row of file cabinets; two desks face each other
// in the middle; the printer and a bookshelf fill the corners.
async function renewals(ctx, r) {
  const { B, p } = ctx;
  const [x0, z0, x1, z1] = r.box;
  rug(ctx, 0xe3b866, x0 + 2.4, (z0 + z1) / 2, 4.4, z1 - z0 - 0.4);
  const wx = x0 + 0.1;
  wall(B, p.wallAlt, wx, z0 + 0.1, wx, z1 - 0.1, { h: 2.5, t: 0.12 });
  panel(ctx, calendarTexture(p), z1 - z0 - 0.5, 1.15, wx + 0.065, 1.25 + 0.575, (z0 + z1) / 2, PI / 2);
  const n = 4, cw = 0.9, zs = (z0 + z1) / 2 - ((n - 1) * cw) / 2;
  for (let i = 0; i < n; i++) {
    const z = zs + i * cw;
    B.parts(fileCabinet(p), wx + 0.32, z, PI / 2, { collide: 0.02 });
    if (i !== 1) B.parts(folders(p, 1.0, i * 3 + 1), wx + 0.32, z, PI / 2, { shadow: false });
  }
  await workplaces(ctx, r);
  put(ctx, await make('printer'), x0 + 3.3, z0 + 0.4, 0, { collide: 0.04 });
  put(ctx, await make('bookshelf'), x0 + 3.3, z1 - 0.22, PI, { collide: 0.03 });
}

// ---------------------------------------------------------------- Strategists: the workshop (open)
// The desk stands in front of the glass board on the west edge, facing the open side; a workbench along the north
// edge and one along the south, with stools, and coral pendants over them.
async function strategists(ctx, r) {
  const { B, G, p } = ctx;
  const [x0, z0, x1, z1] = r.box, zm = (z0 + z1) / 2;
  rug(ctx, 0xb9b4ab, (x0 + x1) / 2 - 0.3, zm, x1 - x0 - 1.0, z1 - z0 - 0.4);
  const benches = [[x0 + 3.6, z0 + 0.45, 0], [x0 + 3.6, z1 - 0.45, PI]];
  for (const [x, z, rot] of benches) {
    B.parts(workbench(p), x, z, rot, { collide: 0.03 });
    B.parts(domePendant(p, p.coral, H, 1.6, 0.22), x, z, 0, { shadow: false });
  }
  for (const [x, z] of [[x0 + 3.2, z0 + 1.05], [x0 + 4.0, z0 + 1.05], [x0 + 3.6, z1 - 1.05]]) B.parts(barStool(p, p.teal, 0.68), x, z, 0, { collide: 0.02 });
  await workplaces(ctx, r);
  B.parts(domePendant(p, p.coral, H, 1.6, 0.22), r.desks[0].at[0], zm, 0, { shadow: false });
  const gb = glassBoard(p, 2.2);
  B.parts(gb.parts, x0 + 0.06, zm, PI / 2, { collide: 0.02 });
  const pane = gb.pane.clone().rotateY(PI / 2).translate(x0 + 0.06, 0, zm);
  G.add(pane, glass(p, 0.4), { shadow: false, layer: LAYER_NO_INK });
}

// ---------------------------------------------------------------- Customer Success: the warm lounge (open)
// Four desks to the north-west. A warm partition along the east edge with the wall screen and a lectern for the
// training corner to the north, a sofa group to the south.
async function customerSuccess(ctx, r) {
  const { B, p } = ctx;
  const [x0, z0, x1, z1] = r.box;
  const wx = x1 - 0.1;
  wall(B, 0xe9b48f, wx, z0 + 0.1, wx, z1 - 0.1, { h: 2.6, t: 0.12 });
  await workplaces(ctx, r);
  // training corner: the screen on the partition, a lectern beside it, a teal rug
  rug(ctx, p.teal, x1 - 1.4, z0 + 1.6, 2.4, 2.6);
  put(ctx, await make('screen'), wx - 0.08, z0 + 1.6, -PI / 2, { y: 1.05, collide: false });
  B.parts(lectern(p.coral, p.wood), x1 - 1.3, z0 + 2.95, -PI / 2 - 0.35, { collide: 0.03 });
  // the lounge: coral rug, sofa against the partition, coffee table, an armchair, a lamp
  const lz = z1 - 2.2;
  rug(ctx, p.coral, x1 - 1.4, lz + 0.3, 2.6, 3.0);
  put(ctx, await make('sofaCoral'), x1 - 0.65, lz, -PI / 2, { collide: 0.04 });
  put(ctx, await make('coffeeTable'), x1 - 1.75, lz, PI / 2, { collide: 0.03 });
  put(ctx, await make('armTeal'), x1 - 1.75, z1 - 0.55, PI, { collide: 0.03 });
  B.parts(floorLamp(p), x1 - 0.45, z1 - 0.4, 0, { collide: 0.03 });
  B.parts(domePendant(p, p.coral, H, 1.3, 0.3), x1 - 1.75, lz, 0, { shadow: false });
  await potted(ctx, 'fiddle', x0 + 0.4, z1 - 0.4, { h: 1.8 });
}

// ---------------------------------------------------------------- GTM Partners: the partner lounge (open)
// A partition to the west carries the dot world map, one to the north the blank pennant wall with the desk in front
// of it; the sofa group sits by the east windows.
async function gtmPartners(ctx, r) {
  const { B, p } = ctx;
  const [x0, z0, x1, z1] = r.box;
  const wx = x0 + 0.1, nz = z0 + 0.1;
  wall(B, p.wall, wx, nz, wx, z1 - 0.2, { h: 2.6, t: 0.12 });
  wall(B, p.tealDark, wx + 0.06, nz, x1 - 0.1, nz, { h: 2.6, t: 0.12 });
  panel(ctx, worldMapTexture(p), 3.6, 1.8, wx + 0.065, 1.55, (nz + z1) / 2 + 0.1, PI / 2);
  // pennants: three rows of blank felt pennants, a cream band at the hoist where a partner's name would go
  const cols = [p.teal, p.coral, p.navyLight, p.wood, p.navy, p.coralDark];
  const tri = new THREE.Shape([new THREE.Vector2(0, -0.13), new THREE.Vector2(0.62, 0), new THREE.Vector2(0, 0.13)]);
  const pens = [];
  let k = 0;
  for (let row = 0; row < 3; row++) for (let c = 0; c < 6; c++, k++) {
    const x = wx + 0.55 + c * 0.82 + (row % 2) * 0.25, y = 1.15 + row * 0.42, z = nz + 0.065;
    const tilt = (((k * 37) % 9) - 4) * 0.02;
    pens.push([new THREE.ShapeGeometry(tri).rotateZ(tilt).translate(x, y, z), cols[k % cols.length]]);
    pens.push([new THREE.PlaneGeometry(0.1, 0.24).rotateZ(tilt).translate(x + 0.05, y, z + 0.003), CREAM]);
  }
  B.parts(group(pens), 0, 0, 0, { shadow: false });
  await workplaces(ctx, r);
  // seating by the east windows
  const sz = (z0 + z1) / 2 + 0.3;
  rug(ctx, p.tealDark, x1 - 1.3, sz, 2.6, 3.2);
  put(ctx, await make('sofaCoral'), x1 - 0.5, sz, -PI / 2, { collide: 0.04 });
  put(ctx, await make('coffeeTable'), x1 - 1.6, sz, PI / 2, { collide: 0.03 });
  put(ctx, await make('armTeal'), x1 - 1.6, z0 + 1.05, 0, { collide: 0.03 });
  B.parts(domePendant(p, p.teal, H, 1.3, 0.3), x1 - 1.6, sz, 0, { shadow: false });
  await potted(ctx, 'snake', x1 - 0.4, z1 - 0.4, { h: 1.3 });
}
