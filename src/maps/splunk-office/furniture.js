// Coded furniture for the big office. Each maker returns `parts` ([[geometries, color or material], ...]) in its
// own frame: origin on the floor at the piece's center, front facing +z. Zones place parts through Batch.parts(),
// so every copy of every piece merges into a handful of draw calls. Sizes are real-world, in meters.
import * as THREE from 'three';
import { toon, flat } from '../../style.js';
import { gbox, roundRect, canvasTex, hex } from '../../kit.js';

const X = (a) => new THREE.Euler(a, 0, 0);
const Y = (a) => new THREE.Euler(0, a, 0);
const Z = (a) => new THREE.Euler(0, 0, a);
/** Cylinder with its bottom at y. */
export const cyl = (rt, rb, h, x, y, z, seg = 18) => new THREE.CylinderGeometry(rt, rb, h, seg).translate(x, y + h / 2, z);
/** A thin rod from point a to point b (square section s). */
export function rod(a, b, s = 0.025) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const g = new THREE.BoxGeometry(s, len, s);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize()));
  g.translate((va.x + vb.x) / 2, (va.y + vb.y) / 2, (va.z + vb.z) / 2);
  return g;
}
const torus = (R, r, y, seg = 40) => new THREE.TorusGeometry(R, r, 6, seg).rotateX(Math.PI / 2).translate(0, y, 0);

// ---------------------------------------------------------------- tables
/** Round table: oak disc on a black steel cage (vertical rods between two rings), as in the lobby frame. */
export function roundTable(p, { r = 0.45, h = 0.42, top = p.wood } = {}) {
  const frame = [torus(r * 0.86, 0.012, 0.03), torus(r * 0.86, 0.012, h - 0.05)];
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; frame.push(rod([Math.cos(a) * r * 0.86, 0.02, Math.sin(a) * r * 0.86], [Math.cos(a) * r * 0.86, h - 0.04, Math.sin(a) * r * 0.86], 0.022)); }
  return [[[cyl(r, r, 0.035, 0, h - 0.035, 0, 40)], top], [frame, p.frame]];
}
/** Dining table, light wood top on square black legs. */
export function diningTable(p, w = 1.6, d = 0.9) {
  const legs = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) legs.push(gbox(0.05, 0.71, 0.05, sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06)));
  legs.push(gbox(w - 0.14, 0.06, 0.03, 0, 0.65, d / 2 - 0.06), gbox(w - 0.14, 0.06, 0.03, 0, 0.65, -d / 2 + 0.06));
  legs.push(gbox(0.03, 0.06, d - 0.14, w / 2 - 0.06, 0.65, 0), gbox(0.03, 0.06, d - 0.14, -w / 2 + 0.06, 0.65, 0));
  return [[[gbox(w, 0.04, d, 0, 0.71, 0)], p.wood], [legs, p.frame]];
}
/** Long conference table: oak top on two splayed black A-legs, a dark cable box in the middle. Length along x. */
export function conferenceTable(p, L = 3.4, W = 1.2) {
  const legs = [];
  for (const sx of [-1, 1]) {
    const x = sx * (L / 2 - 0.45);
    for (const sz of [-1, 1]) legs.push(rod([x, 0.72, sz * 0.12], [x + sx * 0.12, 0, sz * (W / 2 - 0.12)], 0.05));
    legs.push(gbox(0.05, 0.05, W - 0.3, x, 0.67, 0));
  }
  legs.push(gbox(L - 1.0, 0.05, 0.06, 0, 0.67, 0));
  return [[[gbox(L, 0.04, W, 0, 0.72, 0)], p.wood], [legs, p.frame], [[gbox(0.36, 0.006, 0.16, 0, 0.76, 0)], p.screen]];
}

// ---------------------------------------------------------------- seating
/** Boxy club chair (lobby frame): upholstered block arms and back on short black feet. Faces +z. */
export function clubChair(p, color = p.coral, w = 0.86) {
  const d = 0.84, up = [], feet = [];
  up.push(gbox(w, 0.26, d, 0, 0.1, 0));                          // base
  up.push(gbox(w - 0.3, 0.1, d - 0.22, 0, 0.36, 0.09));          // seat cushion, top 0.46
  for (const s of [-1, 1]) up.push(gbox(0.15, 0.32, d, s * (w / 2 - 0.075), 0.36, 0));   // arms to 0.68
  up.push(gbox(w, 0.44, 0.2, 0, 0.36, -d / 2 + 0.1));            // back to 0.80
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) feet.push(gbox(0.05, 0.1, 0.05, sx * (w / 2 - 0.06), 0, sz * (d / 2 - 0.06)));
  return [[up, color], [feet, p.frame]];
}
/** Counter-height stool (cafe frame): coral seat with a low back, four black legs, a footrest. Faces +z. */
export function barStool(p, color = p.coral, seatH = 0.66) {
  const legs = [], seat = [];
  seat.push(gbox(0.42, 0.06, 0.4, 0, seatH, 0.01));
  const back = gbox(0.42, 0.24, 0.04, 0, 0, 0, X(-0.12)); back.translate(0, seatH + 0.08, -0.18); seat.push(back);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) legs.push(rod([sx * 0.16, seatH, sz * 0.15], [sx * 0.2, 0, sz * 0.19], 0.024));
  for (const sx of [-1, 1]) legs.push(rod([sx * 0.17, seatH + 0.02, -0.16], [sx * 0.17, seatH + 0.12, -0.18], 0.02));
  const fy = 0.27;
  legs.push(gbox(0.38, 0.02, 0.02, 0, fy, 0.175), gbox(0.38, 0.02, 0.02, 0, fy, -0.175), gbox(0.02, 0.02, 0.36, 0.19, fy, 0), gbox(0.02, 0.02, 0.36, -0.19, fy, 0));
  return [[seat, color], [legs, p.frame]];
}
/** Molded shell dining chair (cafe frame): one curved piece for seat and back, dished at the edges, on thin
 *  splayed black legs. Seat top 0.46 m, overall 0.80 m. Faces +z. */
export function shellChair(p, color = p.coral) {
  return [[[moldedShell()], color], [shellLegs(), p.frame]];
}
let shellGeom = null;
function moldedShell() {
  if (shellGeom) return shellGeom;
  // side profile (y, z) from the front lip, across the seat, round the hip and up the back
  const prof = new THREE.CatmullRomCurve3([
    [0.425, 0.235], [0.452, 0.2], [0.46, 0.08], [0.452, -0.06], [0.462, -0.16], [0.53, -0.215],
    [0.64, -0.24], [0.73, -0.262], [0.8, -0.28],
  ].map(([y, z]) => new THREE.Vector3(0, y, z)), false, 'centripetal');
  const NT = 30, NS = 14, T = 0.014;
  const pts = prof.getSpacedPoints(NT);
  const half = (t) => t < 0.55 ? 0.225 - 0.02 * Math.max(0, 0.12 - t) / 0.12 : 0.225 + 0.012 * Math.sin(((t - 0.55) / 0.45) * Math.PI) - 0.03 * Math.max(0, t - 0.85) / 0.15;
  const pos = [], idx = [];
  const P = (i, j, side) => {   // i along the profile, j across, side 0 = sitting face, 1 = underside
    const t = i / NT, s = -1 + (2 * j) / NS;
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(NT, i + 1)];
    const tan = b.clone().sub(a).normalize();
    const n = new THREE.Vector3(0, -tan.z, tan.y);       // toward the sitter: up on the seat, forward on the back
    if (n.y + n.z < 0) n.negate();
    const curl = 0.045 * Math.pow(Math.abs(s), 2.4) * Math.min(1, t * 6);
    const v = pts[i].clone().addScaledVector(n, curl - side * T);
    v.x = s * half(t) * (1 - 0.06 * Math.abs(s) ** 3);
    return v;
  };
  const grid = [];
  for (const side of [0, 1]) for (let i = 0; i <= NT; i++) for (let j = 0; j <= NS; j++) { const v = P(i, j, side); pos.push(v.x, v.y, v.z); }
  const at = (side, i, j) => side * (NT + 1) * (NS + 1) + i * (NS + 1) + j;
  for (let i = 0; i < NT; i++) for (let j = 0; j < NS; j++) {
    const a = at(0, i, j), b = at(0, i + 1, j), c = at(0, i + 1, j + 1), d = at(0, i, j + 1);
    idx.push(a, d, b, b, d, c);
    const A = at(1, i, j), Bq = at(1, i + 1, j), C = at(1, i + 1, j + 1), D = at(1, i, j + 1);
    idx.push(A, Bq, D, Bq, C, D);
  }
  const rim = (k0, k1) => { idx.push(k0[0], k1[0], k0[1], k0[1], k1[0], k1[1]); };
  for (let i = 0; i < NT; i++) for (const j of [0, NS]) {
    const q = [at(0, i, j), at(1, i, j)], r = [at(0, i + 1, j), at(1, i + 1, j)];
    j === 0 ? rim(q, r) : rim(r, q);
  }
  for (let j = 0; j < NS; j++) for (const i of [0, NT]) {
    const q = [at(0, i, j), at(1, i, j)], r = [at(0, i, j + 1), at(1, i, j + 1)];
    i === 0 ? rim(r, q) : rim(q, r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return (shellGeom = g);
}
function shellLegs() {
  const legs = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) legs.push(rod([sx * 0.15, 0.45, sz * 0.14 - 0.01], [sx * 0.2, 0, sz * 0.2 - 0.01], 0.018));
  for (const sx of [-1, 1]) legs.push(rod([sx * 0.15, 0.44, -0.15], [sx * 0.15, 0.44, 0.13], 0.016));
  return legs;
}
/** Upholstered bench seat with a back, along x, faces +z (cafe window banquette). */
export function banquette(p, len, color = p.coral) {
  const up = [gbox(len, 0.3, 0.55, 0, 0.12, 0), gbox(len, 0.1, 0.5, 0, 0.42, 0.03), gbox(len, 0.5, 0.18, 0, 0.42, -0.2)];
  return [[up, color], [[gbox(len - 0.04, 0.12, 0.5, 0, 0, 0)], p.frame]];
}
/** Round ottoman: teal drum with a light wood top (lounge frame). */
export function pouf(p, color = p.teal) {
  return [[[cyl(0.27, 0.27, 0.39, 0, 0, 0, 28)], color], [[cyl(0.275, 0.275, 0.03, 0, 0.39, 0, 28)], p.wood]];
}

// ---------------------------------------------------------------- storage
/** Coral credenza on short black legs, wood top, three door seams. Faces +z. */
export function credenza(p, w = 1.5, color = p.coral) {
  const body = [gbox(w, 0.6, 0.45, 0, 0.14, 0)];
  const dark = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) dark.push(gbox(0.04, 0.14, 0.04, sx * (w / 2 - 0.05), 0, sz * 0.18));
  for (let i = 1; i < 3; i++) dark.push(gbox(0.008, 0.56, 0.006, -w / 2 + (w * i) / 3, 0.16, 0.226));
  for (let i = 0; i < 3; i++) dark.push(gbox(0.006, 0.12, 0.012, -w / 2 + (w * (i + 0.5)) / 3 + 0.12, 0.45, 0.228));
  return [[body, color], [[gbox(w + 0.02, 0.03, 0.47, 0, 0.74, 0)], p.wood], [dark, p.frame]];
}
/** Open shelving unit (open-plan frame): black steel frame, oak shelves, a few books and boxes. Faces +z. */
export function openShelf(p, w = 1.2, h = 1.8, d = 0.36) {
  const frame = [], wood = [], books = { [p.teal]: [], [p.coral]: [], [p.navyLight]: [], [p.wall]: [] };
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) frame.push(gbox(0.03, h, 0.03, sx * (w / 2 - 0.015), 0, sz * (d / 2 - 0.015)));
  const levels = 5;
  let seed = Math.round(w * 100 + h * 10);
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const cols = Object.keys(books);
  for (let i = 0; i < levels; i++) {
    const y = 0.06 + (i * (h - 0.1)) / (levels - 1);
    wood.push(gbox(w - 0.02, 0.03, d - 0.02, 0, y, 0));
    if (i === levels - 1) continue;
    // a run of books on one half, sometimes a box on the other
    const half = rnd() < 0.5 ? -1 : 1;
    let x = half * 0.05;
    const n = 4 + Math.floor(rnd() * 5);
    for (let k = 0; k < n; k++) {
      const bw = 0.03 + rnd() * 0.03, bh = 0.2 + rnd() * 0.1;
      books[cols[Math.floor(rnd() * cols.length)]].push(gbox(bw, bh, 0.2, half * (Math.abs(x) + bw / 2), y + 0.03, 0.02));
      x += half * (bw + 0.004);
    }
    if (rnd() < 0.6) books[p.teal].push(gbox(0.3, 0.2, 0.26, -half * 0.3, y + 0.03, 0));
  }
  return [[frame, p.frame], [wood, p.wood], ...Object.entries(books).map(([c, g]) => [g, +c])];
}

// ---------------------------------------------------------------- games
/** Open table-tennis table, regulation 2.74 x 1.525 x 0.76: navy top, white lines, a net, black legs. Long along x. */
export function pingPong(p) {
  const L = 2.74, W = 1.525, top = 0.73;
  const lines = [gbox(L, 0.004, 0.02, 0, top + 0.03, W / 2 - 0.01), gbox(L, 0.004, 0.02, 0, top + 0.03, -W / 2 + 0.01),
    gbox(0.02, 0.004, W, L / 2 - 0.01, top + 0.03, 0), gbox(0.02, 0.004, W, -L / 2 + 0.01, top + 0.03, 0), gbox(L, 0.004, 0.006, 0, top + 0.03, 0)];
  const legs = [];
  for (const sx of [-1, 1]) {
    const x = sx * (L / 2 - 0.35);
    for (const sz of [-1, 1]) legs.push(gbox(0.05, top, 0.05, x, 0, sz * (W / 2 - 0.15)));
    legs.push(gbox(0.04, 0.04, W - 0.3, x, 0.12, 0));
  }
  legs.push(gbox(L - 0.7, 0.04, 0.04, 0, 0.12, 0));
  const net = [gbox(0.01, 0.15, W + 0.1, 0, top + 0.03, 0)];
  const netTop = [gbox(0.014, 0.014, W + 0.1, 0, top + 0.18, 0), gbox(0.03, 0.2, 0.03, 0, top, W / 2 + 0.06), gbox(0.03, 0.2, 0.03, 0, top, -W / 2 - 0.06)];
  const paddles = [cyl(0.075, 0.075, 0.012, 0.75, top + 0.034, 0.3, 20), cyl(0.075, 0.075, 0.012, 0.95, top + 0.034, -0.1, 20)];
  const handles = [gbox(0.1, 0.02, 0.03, 0.86, top + 0.034, 0.36, Y(-0.5)), gbox(0.1, 0.02, 0.03, 1.06, top + 0.034, -0.06, Y(0.4))];
  return [[[gbox(L, 0.03, W, 0, top, 0)], 0x24477e], [lines, 0xf4f1ea], [net, 0x2a3140], [netTop, p.frame], [legs, p.frame], [paddles, p.coral], [handles, p.wood]];
}

// ---------------------------------------------------------------- lights
/** Dome pendant: cord from the ceiling at y0 down `drop`, a dome shade of radius r and a glowing lens. */
export function domePendant(p, color, y0, drop, r = 0.3) {
  const shade = new THREE.SphereGeometry(r, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.72, 1).translate(0, y0 - drop - r * 0.72, 0);
  const capG = cyl(r * 0.18, r * 0.18, 0.08, 0, y0 - drop - 0.02, 0, 12);
  return [[[gbox(0.012, drop, 0.012, 0, y0 - drop, 0), capG], p.frame], [[shade], toon({ color, side: THREE.DoubleSide })],
    [[cyl(r * 0.93, r * 0.93, 0.01, 0, y0 - drop - r * 0.72 + 0.02, 0, 28)], flat(0xfff3d6)]];
}
/** Hanging linear light along x, length L, under a ceiling at y0, hung `drop` below it on two cords. */
export function linearLight(p, L, y0, drop = 0.5) {
  const y = y0 - drop;
  return [[[gbox(L, 0.06, 0.12, 0, y, 0), gbox(0.012, drop, 0.012, -L / 2 + 0.15, y, 0), gbox(0.012, drop, 0.012, L / 2 - 0.15, y, 0)], p.frame],
    [[gbox(L - 0.04, 0.012, 0.08, 0, y - 0.006, 0)], flat(0xfffaf0)]];
}
/** Tripod floor lamp (lounge frame): oak legs, a black stem, a big cream drum shade. */
export function floorLamp(p) {
  const legs = [];
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; legs.push(rod([Math.cos(a) * 0.32, 0, Math.sin(a) * 0.32], [0, 1.1, 0], 0.03)); }
  return [[legs, p.wood], [[gbox(0.02, 0.45, 0.02, 0, 1.08, 0)], p.frame],
    [[new THREE.CylinderGeometry(0.25, 0.27, 0.36, 28, 1, true).translate(0, 1.66, 0)], toon({ color: 0xf6efe0, side: THREE.DoubleSide, emissive: 0.5 })]];
}

// ---------------------------------------------------------------- planters + greenery
/** Tall square teal planter (every frame). The plant GLB is set into it by the zone code. */
export function planterBox(p, w = 0.46, h = 0.62, color = p.teal) {
  return [[[gbox(w, h, w, 0, 0, 0)], color], [[gbox(w - 0.06, 0.01, w - 0.06, 0, h - 0.005, 0)], 0x4a3a2c]];
}
/** Long low planter box for a balcony rail or a table top. */
export function troughBox(p, w, d, h, color = p.teal) {
  return [[[gbox(w, h, d, 0, 0, 0)], color], [[gbox(w - 0.05, 0.01, d - 0.05, 0, h - 0.004, 0)], 0x4a3a2c]];
}
/** Trailing vines: strands of small leaves hanging from y down `len`, spread along x over w. */
export function vines(p, w, y, len, seed = 3, strands = 7) {
  const dark = [], light = [];
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let s = 0; s < strands; s++) {
    const x0 = -w / 2 + (s + 0.5) * (w / strands) + (rnd() - 0.5) * 0.1;
    const L = len * (0.5 + rnd() * 0.5);
    for (let t = 0; t < L; t += 0.07) {
      const leaf = new THREE.TetrahedronGeometry(0.05 + rnd() * 0.02);
      leaf.rotateX(rnd() * 6); leaf.rotateY(rnd() * 6);
      leaf.translate(x0 + Math.sin(t * 5 + s) * 0.05, y - t, (rnd() - 0.5) * 0.08);
      (rnd() < 0.5 ? dark : light).push(leaf);
    }
  }
  return [[dark, p.leaf], [light, p.leafLight]];
}
/** A small leafy tuft (a pot plant on a shelf or table): a pot and a cluster of leaves. */
export function tuft(p, x, y, z, s = 1, pot = 0xf1efe9) {
  const leaves = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const l = gbox(0.03 * s, 0.16 * s, 0.07 * s, 0, 0, 0, new THREE.Euler(Math.cos(a) * 0.5, a, Math.sin(a) * 0.5));
    l.translate(x + Math.cos(a) * 0.03 * s, y + 0.09 * s, z + Math.sin(a) * 0.03 * s);
    leaves.push(l);
  }
  return [[[gbox(0.1 * s, 0.09 * s, 0.1 * s, x, y, z)], pot], [leaves, p.leafLight]];
}

// ---------------------------------------------------------------- phone booth
/**
 * One-person phone booth (hallway frame): a coral shell with big rounded corners, a dark-framed glass door,
 * a teal bench seat inside, a little shelf and a pendant. 1.0 wide x 2.2 tall x 1.0 deep, door facing +z.
 * Returns { parts, glass } (glass goes in the no-ink glass batch).
 */
export function phoneBooth(p) {
  const W = 1.0, H = 2.2, D = 1.0;
  const ring = roundRect(W, H, 0.2);
  ring.holes.push(roundRect(W - 0.12, H - 0.12, 0.15));
  const shell = new THREE.ExtrudeGeometry(ring, { depth: D - 0.04, bevelEnabled: false, curveSegments: 6 }).translate(0, H / 2, -D / 2 + 0.04);
  const back = gbox(W - 0.1, H - 0.1, 0.04, 0, 0.05, -D / 2);
  const fr = roundRect(W - 0.12, H - 0.12, 0.15);
  fr.holes.push(roundRect(W - 0.24, H - 0.24, 0.1));
  const frame = new THREE.ExtrudeGeometry(fr, { depth: 0.05, bevelEnabled: false, curveSegments: 6 }).translate(0, H / 2, D / 2 - 0.12);
  const seat = [gbox(W - 0.14, 0.45, 0.42, 0, 0.06, -D / 2 + 0.25), gbox(W - 0.14, 0.55, 0.12, 0, 0.5, -D / 2 + 0.1)];
  // the booth's floor sits inside the shell: narrower than the shell's rounded bottom corners, so it never shows under
  // them, and 1 cm above the shell's inner face, so the two never share a plane
  const inner = [gbox(W - 0.2, 0.025, D - 0.14, 0, 0.045, 0.0)];
  const shelf = [gbox(0.55, 0.03, 0.22, 0.12, 0.98, 0.18)];
  const handle = [gbox(0.025, 0.55, 0.03, -W / 2 + 0.2, 0.85, D / 2 - 0.04)];
  const pend = domePendant(p, p.navy, H - 0.06, 0.25, 0.13);
  const glassG = new THREE.ShapeGeometry(roundRect(W - 0.22, H - 0.22, 0.1)).translate(0, H / 2, D / 2 - 0.09);
  return { parts: [[[shell], p.coral], [[back], p.teal], [[frame], p.frame], [seat, p.teal], [inner, 0x2a3140], [shelf, p.wood], [handle, p.frame], ...pend], glass: [glassG] };
}

// ---------------------------------------------------------------- textures
/** Teal square tile with lighter grout, tiles `size` m; texture covers 1 m. */
export function tileTexture(p) {
  return canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = '#7fb9bd'; g.fillRect(0, 0, W, H);
    const n = 8, s = W / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      g.fillStyle = (i * 7 + j * 3) % 5 === 0 ? hex(p.tealDark) : (i + j) % 3 === 0 ? '#2c7f89' : hex(p.teal);
      g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
    }
  });
}
/** Oak slats with dark gaps (soffits and the slat wall panel). Stripes run along v. */
export function slatTexture(p, n = 16) {
  return canvasTex(512, 64, (g, W, H) => {
    g.fillStyle = '#5b3d25'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < n; i++) { g.fillStyle = i % 3 === 0 ? '#b8834f' : i % 3 === 1 ? '#c58f58' : '#ad7a49'; g.fillRect((i * W) / n + 3, 0, W / n - 6, H); }
  });
}
/** Diagonal color-field wall graphic. kind 'lobby': teal top-left, coral the rest. 'lounge': cream wall with a teal
 * band and a coral corner. 'art': navy and coral halves. */
export function graphicTexture(p, kind, aspect = 1) {
  const W = 1024, H = Math.round(1024 / aspect);
  return canvasTex(W, H, (g) => {
    const poly = (pts, c) => { g.fillStyle = hex(c); g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H))); g.closePath(); g.fill(); };
    if (kind === 'lobby') {
      g.fillStyle = hex(p.coral); g.fillRect(0, 0, W, H);
      // teal over the upper left, the coral wedge widening to the right (canvas left = the wall's east end)
      poly([[0, 0], [0.92, 0], [0.14, 1], [0, 1]], p.teal);
    } else if (kind === 'lounge') {
      g.fillStyle = hex(p.wall); g.fillRect(0, 0, W, H);
      poly([[0.0, 0.0], [0.42, 0.0], [1.0, 0.5], [1.0, 0.78]], p.teal);
      poly([[1.0, 0.78], [1.0, 1.0], [0.2, 1.0]], p.coral);
    } else {
      g.fillStyle = hex(p.navyLight); g.fillRect(0, 0, W, H);
      poly([[0, 1], [1, 0.25], [1, 1]], p.coral);
    }
  });
}
