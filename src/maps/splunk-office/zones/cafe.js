// Cafe: the south-west corner by the west windows. A coffee bar against the meeting rooms' back wall (teal
// cabinets, white top, teal tile backsplash, oak shelves of mugs on black rods, a wood canopy), coral stools,
// dining tables with coral and teal shell chairs, a coral banquette along the windows, a small lounge.
import * as THREE from 'three';
import { toon, flat } from '../../../style.js';
import { gbox } from '../../../kit.js';
import { F } from '../shell.js';
import { diningTable, shellChair, barStool, banquette, domePendant, roundTable, clubChair, troughBox, tuft, cyl, rod, tileTexture, slatTexture, graphicTexture } from '../furniture.js';
import { make, put, potted, rug, panel } from './common.js';
import { FEATURE } from './lobby.js';

export const BAR = { x: -1.1, z0: 2.2, z1: 9.8 };   // wall face the bar stands against, and its run along z

/** Slatted wood ceiling panel over a rectangle at height y: dark backing and oak slats running along `along`. */
export function slatCeiling(ctx, x0, x1, z0, z1, y, along = 'x') {
  const { B } = ctx;
  B.box(0x5b3d25, x1 - x0, 0.03, z1 - z0, (x0 + x1) / 2, y, (z0 + z1) / 2, { shadow: false });
  const n = Math.floor(((along === 'x' ? z1 - z0 : x1 - x0)) / 0.12);
  for (let i = 0; i < n; i++) {
    const c = (i + 0.5) * 0.12;
    const col = i % 3 === 0 ? 0xc58f58 : i % 3 === 1 ? 0xb8834f : 0xcf9a62;
    if (along === 'x') B.box(col, x1 - x0, 0.07, 0.075, (x0 + x1) / 2, y - 0.07, z0 + c, { shadow: false });
    else B.box(col, 0.075, 0.07, z1 - z0, x0 + c, y - 0.07, (z0 + z1) / 2, { shadow: false });
  }
}

export async function buildCafe(ctx) {
  const { B, p } = ctx;
  const wx = BAR.x;                     // wall face (the bar's back)
  const z0 = BAR.z0, z1 = BAR.z1, zc = (z0 + z1) / 2, L = z1 - z0;

  // ---- coffee bar: teal cabinet run, white quartz top overhanging toward the stools, dark kick
  const depth = 0.8, top = 0.95;
  B.box(p.teal, depth, top - 0.12, L, wx - depth / 2, 0.08, zc, { collide: 0.02 });
  B.box(p.frame, depth - 0.06, 0.08, L, wx - depth / 2 + 0.03, 0, zc);
  B.box(0xf4f1ea, depth + 0.28, 0.045, L + 0.04, wx - (depth + 0.28) / 2, top - 0.045, zc);
  // panel seams on the cabinet front
  for (let z = z0 + 0.6; z < z1; z += 0.6) B.box(p.tealDark, 0.01, top - 0.24, 0.012, wx - depth - 0.003, 0.14, z, { shadow: false });
  // tile backsplash from the top to the canopy, and the wall above painted teal
  const tile = tileTexture(p); tile.repeat.set(L, 2.1);
  panel(ctx, tile, L, 2.1, wx - 0.012, top + 1.05, zc, -Math.PI / 2);
  // wood canopy over the bar with downlights; oak shelves on black rods below it
  const cy = 3.15;
  B.box(0xc58f58, 1.3, 0.4, L + 0.6, wx - 0.65, cy, zc, { block: true, shadow: false });   // would cut the hallway's sun patches
  slatCeiling(ctx, wx - 1.3, wx, z0 - 0.3, z1 + 0.3, cy + 0.01, 'z');
  for (let z = z0 + 0.5; z < z1; z += 1.4) B.add(cyl(0.06, 0.06, 0.02, wx - 0.95, cy - 0.08, z, 14), flat(0xfffaf0), { shadow: false });
  const shelves = [];
  for (const y of [1.75, 2.3]) B.box(p.wood, 0.3, 0.035, L - 1.0, wx - 0.16, y, zc, { shadow: true });
  for (let z = z0 + 0.5; z < z1; z += (L - 1.0) / 3) B.add(rod([wx - 0.28, 1.72, z], [wx - 0.28, cy, z], 0.018), p.frame);
  // mugs, jars and canisters along the shelves (simple coded shapes, no logos)
  const mugs = [], handles = [], jarsC = [], jarsK = [], jarsM = [];
  let s = 11; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (const y of [1.785, 2.335]) {
    for (let z = z0 + 0.7; z < z1 - 0.6; z += 0.14) {
      const r = rnd();
      if (r < 0.62) { mugs.push(cyl(0.042, 0.04, 0.095, wx - 0.17, y, z, 12)); handles.push(new THREE.TorusGeometry(0.025, 0.007, 4, 10).translate(wx - 0.17, y + 0.05, z + 0.05)); }
      else if (r < 0.75) { jarsC.push(cyl(0.05, 0.05, 0.16, wx - 0.17, y, z, 12)); z += 0.04; }
      else if (r < 0.86) { jarsK.push(cyl(0.05, 0.05, 0.2, wx - 0.17, y, z, 12)); z += 0.04; }
      else if (r < 0.93) { jarsM.push(cyl(0.045, 0.045, 0.14, wx - 0.17, y, z, 12)); }
    }
  }
  B.parts([[mugs, 0xf6f3ee], [handles, 0xf6f3ee], [jarsC, p.coral], [jarsK, p.frame], [jarsM, p.metal]], 0, 0, 0, { shadow: false });
  B.parts(tuft(p, 0, 0, 0, 2.2, 0x3b6f78), wx - 0.18, z1 - 0.6, 0, { y: 2.335 });
  // espresso machine, a grinder, kettles on the counter; a sink cabinet at the south end
  put(ctx, await make('espresso'), wx - 0.42, z0 + 2.3, -Math.PI / 2, { y: top, collide: false });
  const grinder = [[[gbox(0.2, 0.32, 0.22, 0, 0, 0)], p.frame], [[cyl(0.1, 0.05, 0.18, 0, 0.32, 0, 14)], 0x3a2a20], [[gbox(0.16, 0.03, 0.16, 0, 0, 0.03)], p.metal]];
  B.parts(grinder, wx - 0.35, z0 + 3.3, -Math.PI / 2, { y: top });
  for (const z of [z0 + 3.8, z0 + 4.15, z0 + 5.4]) B.parts([[[cyl(0.06, 0.07, 0.2, 0, 0, 0, 14)], p.metal], [[rod([0, 0.1, 0.07], [0, 0.2, 0.12], 0.015)], p.metal]], wx - 0.3, z, 0, { y: top });
  B.parts([[[cyl(0.08, 0.08, 0.3, 0, 0, 0, 14), cyl(0.08, 0.08, 0.3, 0, 0, 0.2, 14)], p.frame]], wx - 0.3, z0 + 6.3, 0, { y: top });
  B.parts([[[rod([0, 0, 0], [0, 0.35, 0], 0.022), rod([0, 0.35, 0], [-0.2, 0.35, 0], 0.02)], p.frame]], wx - 0.15, z0 + 5.0, 0, { y: top });
  put(ctx, await make('sink'), wx - 0.36, z1 + 0.75, -Math.PI / 2, { collide: 0.02 });
  // teal pendants over the bar
  for (const z of [z0 + 1.8, z0 + 5.4]) B.parts(domePendant(p, p.teal, cy, 0.45, 0.32), wx - 1.0, z, 0, { shadow: false });
  // coral stools facing the counter
  for (let z = z0 + 0.6; z < z1 - 0.2; z += 0.85) B.parts(barStool(p, p.coral, 0.66), wx - depth - 0.48, z, Math.PI / 2, { collide: 0.02 });
  // fridge and water cooler past the sink
  put(ctx, await make('fridge'), wx - 0.42, z1 + 1.95, -Math.PI / 2, { collide: 0.03 });
  put(ctx, await make('cooler'), wx - 0.3, z1 + 2.95, -Math.PI / 2, { collide: 0.03 });

  // ---- dining: oak tables, coral and teal shell chairs, a planter box on some, big teal pendants
  const tables = [[-5.6, 3.6], [-5.6, 7.4], [-5.6, 11.2], [-9.6, 9.6], [-13.6, 6.4], [-13.6, 10.2], [-9.6, 13.2], [-13.6, 13.4]];
  for (const [x, z] of tables) {
    B.parts(diningTable(p, 1.6, 0.9), x, z, 0, { collide: 0.02 });
    let i = 0;
    for (const sz of [-1, 1]) for (const sx of [-0.4, 0.4]) {
      const col = (i++ + Math.round(x + z)) % 2 ? p.coral : p.teal;
      B.parts(shellChair(p, col), x + sx, z + sz * 0.68, sz > 0 ? Math.PI + (sx * 0.2) : sx * -0.2, { collide: 0 });
    }
    if ((x + z) % 2 === 0 || z < 5) {
      B.parts(troughBox(p, 0.6, 0.22, 0.16, p.teal), x, z, 0, { y: 0.75 });
      for (const dx of [-0.18, 0.05, 0.22]) B.parts(tuft(p, 0, 0, 0, 1.5, p.teal), x + dx, z, dx * 3, { y: 0.8 });
    }
    B.parts(domePendant(p, p.teal, F.H, 2.75, 0.38), x, z, 0, { shadow: false });
  }
  // coral banquette along the west windows, with small tables and chairs facing it
  for (const [za, zb] of [[1.0, 5.6], [6.8, 13.8]]) {
    B.parts(banquette(p, zb - za), F.minX + 0.62, (za + zb) / 2, Math.PI / 2, { collide: 0.02 });
    for (let z = za + 0.85; z < zb - 0.4; z += 1.6) {
      B.parts(diningTable(p, 0.7, 0.7), F.minX + 1.55, z, 0, { collide: 0.02 });
      B.parts(shellChair(p, Math.round(z) % 2 ? p.teal : p.coral), F.minX + 2.25, z, -Math.PI / 2, { collide: 0 });
      B.parts(domePendant(p, p.teal, F.H, 2.9, 0.26), F.minX + 1.55, z, 0, { shadow: false });
    }
  }

  // ---- small lounge against the feature wall's cafe side: teal rug, two teal armchairs, a coral club chair
  rug(ctx, p.teal, -11.6, 2.0, 3.6, 2.6);
  put(ctx, await make('armTeal'), -12.6, 1.45, 0.35, { collide: 0.03 });
  put(ctx, await make('armTeal'), -10.6, 1.45, -0.35, { collide: 0.03 });
  B.parts(clubChair(p), -11.6, 3.05, Math.PI, { collide: 0.03 });
  B.parts(roundTable(p, { r: 0.4, h: 0.42 }), -11.6, 2.15, 0, { collide: 0.03 });
  // art and a wood slat panel on the feature wall's cafe face
  panel(ctx, graphicTexture(p, 'art'), 1.5, 1.5, -11.6, 2.35, FEATURE.z + 0.19);
  B.box(p.frame, 1.58, 1.58, 0.03, -11.6, 1.56, FEATURE.z + 0.16, { shadow: false });
  for (let i = 0; i < 9; i++) B.box(i % 2 ? 0xc58f58 : 0xb8834f, 0.09, 3.6, 0.05, -9.0 + i * 0.12, 0.3, FEATURE.z + 0.18, { shadow: false });

  // ---- planters
  for (const [x, z, k, h] of [[-19.3, 14.35, 'fiddle', 1.9], [-8.0, 0.75, 'snake', 1.3], [-1.6, 14.35, 'monstera', 1.45], [-15.6, 0.7, 'snake', 1.35], [-7.6, 14.3, 'snake', 1.3]]) {
    await potted(ctx, k, x, z, { h });
  }
}
