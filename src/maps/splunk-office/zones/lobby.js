// Lobby: the double-height atrium in the north-west corner. Reception in front of the teal and coral feature
// wall under the mezzanine, a lounge corner by the north windows, the entrance doors in the west windows,
// the welcome kiosk, badge gates into the open plan, the swag shelf and the Buttercup statue.
import * as THREE from 'three';
import { glass, flat, toon, LAYER_NO_INK } from '../../../style.js';
import { addCollider, gbox, merged, world } from '../../../kit.js';
import { F, ATR, DOOR, wall } from '../shell.js';
import { roundTable, clubChair, domePendant, troughBox, vines, tuft, slatTexture, graphicTexture, cyl } from '../furniture.js';
import { make, put, potted, rug, roundRug, panel } from './common.js';
import { slatCeiling } from './cafe.js';

export const FEATURE = { x0: -15.6, x1: -8.0, z: -0.15 };   // feature wall, 0.3 thick, under the mezzanine
export const GATE = { x: -8.9, lanes: [-5.6, -4.4], h: 1.0, open: 1.45, near: 1.4, ease: 0.35, pull: 0.45 };

export async function buildLobby(ctx) {
  const { B, G, p } = ctx;
  const { slabY, mezzZ } = ATR;

  // ---- mezzanine: slab with a white fascia, glass balcony rail with a dark cap, wood slat soffit by the wall
  B.box(p.wall, ATR.maxX - ATR.minX, F.H - slabY, ATR.maxZ - mezzZ, (ATR.minX + ATR.maxX) / 2, slabY, (mezzZ + ATR.maxZ) / 2, { block: true });
  slatCeiling(ctx, ATR.minX + 0.3, ATR.maxX, mezzZ + 1.4, ATR.maxZ, slabY - 0.03, 'x');
  const railH = 1.05, len = ATR.maxX - ATR.minX;
  const pane = new THREE.PlaneGeometry(len, railH).translate((ATR.minX + ATR.maxX) / 2, F.H + railH / 2, mezzZ + 0.05);
  G.add(pane, glass(p, 0.3), { block: true, shadow: false, layer: LAYER_NO_INK });
  B.box(p.frame, len, 0.05, 0.08, (ATR.minX + ATR.maxX) / 2, F.H + railH, mezzZ + 0.05, { shadow: false });
  B.box(p.frame, len, 0.04, 0.06, (ATR.minX + ATR.maxX) / 2, F.H, mezzZ + 0.05, { shadow: false });
  for (let x = ATR.minX + 0.6; x < ATR.maxX; x += 1.5) B.box(p.frame, 0.04, railH, 0.05, x, F.H, mezzZ + 0.05, { shadow: false });
  // planters hung on the rail, with trailing vines over the fascia
  for (const x of [-12.6, -17.6]) {
    B.box(p.frame, 1.7, 0.05, 0.5, x, F.H + 0.02, mezzZ - 0.26, { shadow: false });
    B.parts(troughBox(p, 1.6, 0.46, 0.42, 0x3b6f78), x, mezzZ - 0.26, 0, { y: F.H + 0.07 });
    B.parts(vines(p, 1.5, F.H + 0.25, 1.6, Math.round(-x * 31)), x, mezzZ - 0.5, 0);
    for (const dx of [-0.5, 0, 0.5]) B.parts(tuft(p, 0, 0, 0, 2.4, 0x3b6f78), x + dx, mezzZ - 0.26, dx, { y: F.H + 0.3 });
  }
  // upper level: glazed office fronts on the mezzanine's back wall (pale glass over a light backing, no void behind)
  for (const x of [-17.6, -13.8, -10.0]) {
    B.box(p.frame, 2.6, 3.2, 0.06, x, F.H + 0.2, -0.3, { shadow: false });
    B.box(0xc7dde0, 2.44, 3.04, 0.02, x, F.H + 0.28, -0.34, { shadow: false });
    B.box(p.frame, 0.06, 3.04, 0.03, x, F.H + 0.28, -0.36, { shadow: false });
  }
  // downlights in the mezzanine underside
  for (let x = -18.6; x < -8.5; x += 2.3) B.add(cyl(0.08, 0.08, 0.02, x, slabY - 0.05, mezzZ + 0.7, 16), flat(0xfffaf0), { shadow: false });

  // ---- feature wall: big teal and coral diagonal on the lobby side, a wood slat panel and art on the cafe side
  wall(B, p.wall, FEATURE.x0, FEATURE.z, FEATURE.x1, FEATURE.z, { h: slabY, t: 0.3 });
  const fw = FEATURE.x1 - FEATURE.x0;
  panel(ctx, graphicTexture(p, 'lobby', fw / slabY), fw, slabY, (FEATURE.x0 + FEATURE.x1) / 2, slabY / 2, FEATURE.z - 0.155, Math.PI);
  B.box(p.wall, 0.3, slabY, 0.3, FEATURE.x0 + 0.15, 0, FEATURE.z, { block: true });

  // ---- reception: a long white counter facing north with a teal front panel, a raised transaction ledge at 1.05 m
  // and the 0.75 m work surface behind it; two monitors and two task chairs for the staff
  const RX = -12.0, RZ = -2.15;
  receptionCounter(ctx, RX, RZ);
  addCollider(RX - 1.75, RX + 1.75, RZ - 0.45, FEATURE.z - 0.15);   // the counter, and no way round behind it
  for (const dx of [-0.7, 0.7]) {
    const mon = await make('monitor'); mon.position.set(RX + dx, 0.75, RZ + 0.05); ctx.g.add(mon);
    const kb = await make('keyboard'); kb.position.set(RX + dx, 0.75, RZ + 0.33); ctx.g.add(kb);
    const ch = await make('chair'); ch.position.set(RX + dx + 0.05, 0, RZ + 1.1); ch.rotation.y = dx * 0.15; ctx.g.add(ch);
  }
  // an open binder on the transaction ledge for visitors to read (its words come from the pack's readables)
  const binder = openBinder(p); binder.position.set(RX - 1.22, 1.05, RZ - 0.25); binder.rotation.y = 0.12; ctx.g.add(binder);
  binder.userData.interact = { id: 'reception-binder', kind: 'object' };
  for (const dx of [-1.1, 0, 1.1]) B.parts(domePendant(p, p.frame, slabY - 0.03, 1.55, 0.24), RX + dx, RZ - 0.1, 0, { shadow: false });
  // swag shelf beside the desk, against the feature wall, inside the badge line
  const swag = put(ctx, await make('swag'), -9.6, FEATURE.z - 0.15 - 0.25, Math.PI, { collide: 0.03 });
  swag.userData.interact = { id: 'swag-shelf', kind: 'object' };   // an example target (src/interact.js)
  // Buttercup: the lobby's centerpiece, a life-size statue on a low plinth in the open floor between the entrance
  // and reception, turned to face the entrance doors in the west wall
  const BC = { x: -14.2, z: -6.2, plinth: 0.45, size: 2.7 };
  const ped = await make('pedestal'); ped.scale.set(1.1, BC.plinth, 1.1); put(ctx, ped, BC.x, BC.z, 0, { collide: 0.05 });
  const bc = await make('buttercup'); bc.scale.setScalar(BC.size); put(ctx, bc, BC.x, BC.z, Math.atan2(ATR.minX - BC.x, (DOOR.z0 + DOOR.z1) / 2 - BC.z), { y: BC.plinth, collide: false });
  bc.userData.interact = { id: 'buttercup', kind: 'object' };

  // ---- lounge corner by the north windows: teal rug, coral sofa and club chairs, round oak table
  const LX = -12.2, LZ = -10.2;
  rug(ctx, p.teal, LX, LZ, 4.6, 3.4);
  put(ctx, await make('sofaCoral'), LX - 0.2, LZ - 1.05, 0, { collide: 0.04 });
  B.parts(clubChair(p), LX + 1.75, LZ + 0.05, -Math.PI / 2, { collide: 0.03 });
  B.parts(clubChair(p), LX - 1.95, LZ + 0.2, Math.PI / 2 - 0.25, { collide: 0.03 });
  B.parts(roundTable(p, { r: 0.48, h: 0.42 }), LX - 0.2, LZ + 0.15, 0, { collide: 0.03 });
  B.parts(tuft(p, 0, 0, 0, 1.6, p.teal), LX - 0.2, LZ + 0.15, 0, { y: 0.42 });
  for (const [x, z, d] of [[LX - 0.2, LZ + 0.15, 4.4], [-16.9, -12.0, 4.6], [-15.0, -6.6, 4.2]]) B.parts(domePendant(p, p.teal, F.HA, d, 0.42), x, z, 0, { shadow: false });
  // second group nearer the corner: round teal rug, two coral armchairs, a side table
  roundRug(ctx, p.teal, -16.9, -11.9, 1.55);
  put(ctx, await make('armCoral'), -17.7, -11.5, Math.PI / 2 + 0.5, { collide: 0.03 });
  put(ctx, await make('armCoral'), -16.0, -11.6, -Math.PI / 2 - 0.4, { collide: 0.03 });
  B.parts(roundTable(p, { r: 0.33, h: 0.5 }), -16.85, -12.0, 0, { collide: 0.03 });

  // ---- entrance: mat inside the west doors, welcome kiosk, badge gates toward the open plan
  rug(ctx, 0x3a3f4a, ATR.minX + 0.95, (DOOR.z0 + DOOR.z1) / 2, 1.5, 2.8);
  put(ctx, await make('kiosk'), -17.4, -6.0, Math.PI / 2 + 0.3, { collide: 0.04 });
  // two gates side by side, lanes running east-west. A low glass line closes the lobby off from the open plan and
  // the cafe, so the gates are the only way in. Only the pedestals collide; the glass wings swing open for anyone
  // who walks up to a lane (src/kit.js world.tick), away from them.
  for (const z of GATE.lanes) {
    const gt = await make('gate'); put(ctx, gt, GATE.x, z, Math.PI / 2, { collide: false });
    addCollider(GATE.x - 0.45, GATE.x + 0.45, z - 0.59, z - 0.36); addCollider(GATE.x - 0.45, GATE.x + 0.45, z + 0.36, z + 0.59);
    gateWings(ctx, gt, z);
  }
  const lo = GATE.lanes[0] - 0.62, hi = GATE.lanes[GATE.lanes.length - 1] + 0.62;
  barrier(ctx, 'z', GATE.x, F.minZ + 0.1, lo);
  barrier(ctx, 'z', GATE.x, hi, FEATURE.z - 0.15);
  barrier(ctx, 'x', FEATURE.z, ATR.minX + 0.1, FEATURE.x0);

  // ---- planters
  for (const [x, z, k, h] of [[-8.4, -0.85, 'snake', 1.35], [-19.35, -14.35, 'monstera', 1.5], [-13.9, -14.35, 'fiddle', 1.9], [-9.5, -14.35, 'snake', 1.3], [-19.35, -4.3, 'snake', 1.35], [-18.0, -9.2 + 2.3, 'fiddle', 1.8]]) {
    await potted(ctx, k, x, z, { h });
  }
}

/** A low glass partition along one axis (`along` 'x' or 'z') at `at`, from a to b: glass on a dark base and cap,
 * posts every 1.5 m, the same parts as the mezzanine rail. Collides along its length. */
function barrier(ctx, along, at, a, b) {
  const { B, G, p } = ctx, h = GATE.h, len = b - a, mid = (a + b) / 2;
  const pane = new THREE.PlaneGeometry(len, h - 0.08).translate(0, h / 2, 0);
  if (along === 'z') pane.rotateY(Math.PI / 2).translate(at, 0, mid); else pane.translate(mid, 0, at);
  G.add(pane, glass(p, 0.3), { block: true, shadow: false, layer: LAYER_NO_INK });
  const [w, d] = along === 'z' ? [0.06, len] : [len, 0.06];
  const [x, z] = along === 'z' ? [at, mid] : [mid, at];
  B.box(p.frame, w, 0.05, d, x, h - 0.05, z, { shadow: false });
  B.box(p.frame, w, 0.04, d, x, 0, z, { shadow: false });
  const n = Math.max(1, Math.round(len / 1.5));
  for (let i = 0; i <= n; i++) {
    const s = a + (len * i) / n;
    B.box(p.frame, 0.05, h, 0.05, along === 'z' ? at : s, 0, along === 'z' ? s : at, { shadow: false });
  }
  if (along === 'z') addCollider(at - 0.05, at + 0.05, a, b); else addCollider(a, b, at - 0.05, at + 0.05);
}

/** Swap the badge gate model's glass wing (one sheet across the lane) for two glass wings hung on hinges at the
 * pedestals, so they swing open, away from whoever walks up to the lane. */
function gateWings(ctx, gate, c) {
  const { p } = ctx;
  gate.updateMatrixWorld(true);
  gate.traverse((o) => {
    if (!o.isMesh) return;
    // the sheet: thin triangles on the gate's center line, between the pedestal faces, above the base
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
    const pos = g.attributes.position, keep = [], n = pos.count / 3;
    for (let t = 0; t < n; t++) {
      let cx = 0, cy = 0, cz = 0, x0 = 9, x1 = -9;
      for (let k = 0; k < 3; k++) { const x = pos.getX(t * 3 + k); cx += x / 3; cy += pos.getY(t * 3 + k) / 3; cz += pos.getZ(t * 3 + k) / 3; x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
      if (!(Math.abs(cx - GATE.x) < 0.02 && x1 - x0 < 0.04 && Math.abs(cz - c) < 0.33 && cy > 0.28)) keep.push(t);
    }
    if (keep.length === n) return;
    const out = new THREE.BufferGeometry();
    for (const [k, at] of Object.entries(g.attributes)) {
      const s = at.itemSize, arr = new at.array.constructor(keep.length * 3 * s);
      keep.forEach((t, j) => arr.set(at.array.subarray(t * 3 * s, t * 3 * s + 3 * s), j * 3 * s));
      out.setAttribute(k, new THREE.BufferAttribute(arr, s, at.normalized));
    }
    o.geometry = out.applyMatrix4(o.matrixWorld.clone().invert());
  });
  // each wing: a glass leaf from its hinge to just short of the middle, a dark edge along the top and the free side
  const L = 0.335, y0 = 0.33, y1 = 0.86, H = y1 - y0, glassM = glass(p, 0.35), edgeM = toon(p.frame);
  const wings = [-1, 1].map((s) => {
    const pivot = new THREE.Group(); pivot.position.set(GATE.x, 0, c + s * 0.345);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.012, H, L).translate(0, y0 + H / 2, -s * L / 2), glassM);
    leaf.layers.set(LAYER_NO_INK);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, L).translate(0, y1 - 0.01, -s * L / 2), edgeM);
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.02, H, 0.02).translate(0, y0 + H / 2, -s * (L - 0.01)), edgeM);
    pivot.add(leaf, top, side); ctx.g.add(pivot);
    return pivot;
  });
  // the wing on the -z side reaches +z from its hinge and the other -z: turning by +a and -a swings both toward +x
  let open = 0, way = 1;
  world.tick.push((dt, walkers) => {
    let near = null;
    for (const w of walkers) {
      if (Math.abs(w.z - c) >= 0.62 || Math.abs(w.x - GATE.x) >= GATE.near) continue;
      near ??= w;
      // the lane is barely wider than a body: ease anyone lined up with it onto its middle so they don't snag a pedestal
      if (Math.abs(w.z - c) < GATE.pull) w.z += (c - w.z) * Math.min(1, dt * 8);
    }
    if (near && open < 0.02) way = near.x < GATE.x ? 1 : -1;   // away from them; held until the wings close again
    const want = near ? 1 : 0;
    if (open === want) return;
    open = THREE.MathUtils.clamp(open + (Math.sign(want - open) * dt) / GATE.ease, 0, 1);
    const a = open * open * (3 - 2 * open) * GATE.open * way;
    wings[0].rotation.y = a; wings[1].rotation.y = -a;
  });
}

/** A ring binder lying open, spine running front to back: teal covers, two page stacks that rise a little toward
 * the rings, gray rules standing in for print (the words live in the reader, never on the model). 0.5 m across. */
function openBinder(p) {
  const W = 0.24, D = 0.3, covers = [], pages = [], rules = [], rings = [];
  for (const s of [-1, 1]) {
    const tilt = new THREE.Euler(0, 0, s * 0.05);
    covers.push(gbox(W, 0.008, D, s * (W / 2 + 0.012), 0, 0, tilt));
    pages.push(gbox(W - 0.02, 0.016, D - 0.02, s * (W / 2 + 0.008), 0.008 + Math.abs(s) * 0.002, 0, tilt));
    for (let i = 0; i < 11; i++) {
      const z = -D / 2 + 0.045 + i * 0.021, len = (i % 4 === 3 ? 0.11 : 0.17);
      if (i === 0) { rules.push(gbox(0.1, 0.002, 0.012, s * (0.035 + 0.05 + 0.008), 0.0255 + (W / 2) * 0.05, z, tilt)); continue; }
      rules.push(gbox(len, 0.001, 0.004, s * (0.03 + len / 2 + 0.008), 0.0255 + (W / 2) * 0.05, z, tilt));
    }
  }
  covers.push(gbox(0.03, 0.006, D, 0, 0, 0));                      // the spine between the covers
  for (const z of [-0.09, 0, 0.09]) rings.push(gbox(0.012, 0.03, 0.012, 0, 0.006, z));
  rings.push(gbox(0.016, 0.008, D - 0.06, 0, 0.004, 0));            // the ring bar
  return merged([[covers, p.teal], [pages, 0xfbf8f1], [rules, 0xc9ccd2], [rings, p.frame]]);
}

/** Reception counter, 3.3 m long, front facing -z, centered at (x, z): white body and ends, a teal front panel set in
 * a white border, a white transaction ledge at 1.05 m over the front, a 0.75 m work surface behind, dark kick. */
function receptionCounter(ctx, x, z) {
  const { B, p } = ctx;
  const white = 0xf4f1ea, L = 3.3, D = 0.8, f = z - D / 2;          // f: the front face
  B.box(white, L, 1.0, 0.3, x, 0.05, f + 0.15, { shadow: true });    // front wall of the counter
  B.box(p.frame, L - 0.1, 0.06, 0.26, x, 0, f + 0.17);              // recessed kick
  B.box(p.teal, L - 0.16, 0.8, 0.02, x, 0.15, f - 0.005);           // teal front panel in a white border
  B.box(white, L + 0.06, 0.05, 0.42, x, 1.0, f + 0.15);             // transaction ledge, overhanging the front
  for (const s of [-1, 1]) B.box(white, 0.06, 1.0, D, x + s * (L / 2 - 0.03), 0.05, z);   // end panels
  B.box(white, L - 0.12, 0.04, D - 0.3, x, 0.71, z + 0.15);         // work surface behind the front wall
  B.box(white, L - 0.12, 0.66, 0.03, x, 0.05, f + 0.32);            // modesty panel under it (staff side of the front)
}
