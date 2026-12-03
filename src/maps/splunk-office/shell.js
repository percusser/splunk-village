// The building shell: one floor 40 x 30 m with window walls on the north (-z) and west (-x) sides, a 5 m
// ceiling, a double-height atrium over the lobby, columns, beams, hanging lights and the city outside.
// Units: meters. +x east, -z north (toward the north windows).
import * as THREE from 'three';
import { toon, glass, flat, LAYER_NO_INK } from '../../style.js';
import { addCollider, world, floorTexture } from '../../kit.js';
import { linearLight } from './furniture.js';

// The sun: low from the west-north-west. main.js aims the light along it; sunMask() casts the floor patches with it.
export const SUN = new THREE.Vector3(-1.0, 0.37, -0.3).normalize();
// Shadow-only pieces (the bold window-bar shadows and the skylight mask): three only casts what the view camera's
// layers include, so they sit on the no-ink layer (no outline) with a material that writes neither color nor depth.
export const SHADOW_ONLY = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
export const F = { minX: -20, maxX: 20, minZ: -15, maxZ: 15, H: 5.0, HA: 9.6 };
// lobby atrium: double height; the mezzanine runs along its south side, its slab underside at slabY
export const ATR = { minX: -20, maxX: -8, minZ: -15, maxZ: 0, mezzZ: -3.6, slabY: 4.55 };
// the west entrance doors (z range) in the lobby's window wall
export const DOOR = { z0: -9.9, z1: -7.5 };
export const COLUMNS = [
  [-16.2, -3.6], [-7.65, -0.35],       // lobby: the mezzanine edge, and its back corner at the feature wall's east end (kept out of the way of the wall graphic)
  [-1.6, -10.2],                       // open plan
  [10.6, -7.6],                        // lounge
  [-10.4, 6.2],                        // cafe
  [16.0, 5.6],                         // south-east desks
];

/** Solid wall, axis-aligned, from (x0,z0) to (x1,z1), thickness t, bottom y0, height h. */
export function wall(B, mat, x0, z0, x1, z1, { h = F.H, t = 0.2, y0 = 0, collide = true, block = true, shadow = false } = {}) {
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  const w = alongX ? Math.abs(x1 - x0) : t, d = alongX ? t : Math.abs(z1 - z0);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  B.box(mat, w, h, d, cx, y0, cz, { block, shadow });
  if (collide) addCollider(cx - w / 2, cx + w / 2, cz - d / 2, cz + d / 2);
}

/**
 * Glass partition with a dark frame (meeting rooms, offices): full-height panes under a 0.55 m solid head band,
 * mullions about every 1.5 m. door: [a0, a1] along the wall where there is an opening with a glass leaf parked
 * open beside it. Colliders cover the glass, not the doorway.
 */
export function glassWall(B, G, p, x0, z0, x1, z1, { h = F.H, door = null, head = 0.55, opacity = 0.26 } = {}) {
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  const a0 = alongX ? Math.min(x0, x1) : Math.min(z0, z1), a1 = alongX ? Math.max(x0, x1) : Math.max(z0, z1);
  const c = alongX ? z0 : x0;
  const fr = p.frame;
  const at = (a, y, w, hh, d, mat, opt) => (alongX ? B.box(mat, w, hh, d, a, y, c, opt) : B.box(mat, d, hh, w, c, y, a, opt));
  const gh = h - head;
  at((a0 + a1) / 2, gh, a1 - a0 + 0.1, head, 0.14, p.wall, { block: true, shadow: false });
  const pane = (s0, s1, y0, y1) => {
    const g = new THREE.PlaneGeometry(s1 - s0, y1 - y0);
    if (!alongX) g.rotateY(Math.PI / 2);
    g.translate(alongX ? (s0 + s1) / 2 : c, (y0 + y1) / 2, alongX ? c : (s0 + s1) / 2);
    G.add(g, glass(p, opacity), { block: true, shadow: false, layer: LAYER_NO_INK });
  };
  const segs = door ? [[a0, door[0]], [door[1], a1]] : [[a0, a1]];
  for (const [s0, s1] of segs) {
    if (s1 - s0 < 0.05) continue;
    pane(s0, s1, 0, gh);
    at((s0 + s1) / 2, 0, s1 - s0, 0.06, 0.08, fr, { shadow: false });
    at((s0 + s1) / 2, gh - 0.08, s1 - s0, 0.08, 0.08, fr, { shadow: false });
    const n = Math.max(1, Math.round((s1 - s0) / 1.5));
    for (let i = 0; i <= n; i++) at(s0 + ((s1 - s0) * i) / n, 0, 0.07, gh, 0.09, fr, { shadow: false });
    if (alongX) addCollider(s0 - 0.04, s1 + 0.04, c - 0.08, c + 0.08); else addCollider(c - 0.08, c + 0.08, s0 - 0.04, s1 + 0.04);
  }
  if (door) {
    // door leaf parked open in front of the glass beside the opening, with a long bar handle
    const lw = door[1] - door[0];
    const s0 = door[1] + 0.05, s1 = door[1] + 0.05 + lw;
    const off = 0.1;
    const leaf = new THREE.PlaneGeometry(lw, gh - 0.1);
    if (!alongX) leaf.rotateY(Math.PI / 2);
    leaf.translate(alongX ? (s0 + s1) / 2 : c + off, (gh - 0.1) / 2, alongX ? c + off : (s0 + s1) / 2);
    G.add(leaf, glass(p, 0.18), { shadow: false, layer: LAYER_NO_INK });
    const lf = (a, y, w, hh) => (alongX ? B.box(fr, w, hh, 0.05, a, y, c + off, { shadow: false }) : B.box(fr, 0.05, hh, w, c + off, y, a, { shadow: false }));
    lf(s0, 0, 0.06, gh - 0.1); lf(s1, 0, 0.06, gh - 0.1); lf((s0 + s1) / 2, gh - 0.16, lw, 0.06); lf((s0 + s1) / 2, 0, lw, 0.06);
    lf(s0 + 0.08, 0.75, 0.035, 0.7);
  }
}

/** Exterior window wall: sill, mullions (heavier every third), transoms, a header, white piers, optional doors. */
export function windowWall(B, G, p, axis, from, to, at, h, { piers = [], doors = [] } = {}) {
  const fr = p.frame;
  const len = to - from, mid = (from + to) / 2;
  // axis 'x': runs along x at z = at; 'z': along z at x = at
  const put = (a, y, w, hh, d, mat, opt) => (axis === 'x' ? B.box(mat, w, hh, d, a, y, at, opt) : B.box(mat, d, hh, w, at, y, a, opt));
  // sill, skipping doors
  let s = from;
  for (const [d0, d1] of [...doors, [to, to]]) { if (d0 > s) put((s + d0) / 2, 0, d0 - s, 0.45, 0.3, p.wall, { block: true }); s = d1; }
  put(mid, h - 0.5, len, 0.5, 0.3, p.wall, { block: true });
  put(mid, 0.45, len, 0.06, 0.12, fr, { shadow: false });
  for (const ty of h > 6 ? [3.0, 6.2] : [3.0]) put(mid, ty, len, 0.08, 0.12, fr, { shadow: false });
  put(mid, h - 0.58, len, 0.08, 0.12, fr, { shadow: false });
  const bays = Math.round(len / 1.3);
  for (let i = 0; i <= bays; i++) {
    const a = from + (i / bays) * len;
    const thick = i % 3 === 0;
    put(a, 0, thick ? 0.14 : 0.07, h - 0.5, thick ? 0.26 : 0.12, fr, { shadow: thick });
  }
  for (const a of piers) put(a, 0, 0.62, h, 0.62, p.wall, { block: true });
  // the shadow the frame throws: broader bars than the visible mullions, so the sun patches read as window panes
  const so = { layer: LAYER_NO_INK };
  for (let i = 0; i <= bays; i++) put(from + (i / bays) * len, 0.45, i % 3 === 0 ? 0.62 : 0.34, h - 0.95, 0.05, SHADOW_ONLY, so);
  for (const ty of h > 6 ? [1.5, 2.9, 4.4, 6.1, 7.6] : [1.5, 2.9]) put(mid, ty, len, 0.32, 0.05, SHADOW_ONLY, so);
  const pane = new THREE.PlaneGeometry(len, h - 0.5);
  if (axis === 'z') pane.rotateY(Math.PI / 2);
  pane.translate(axis === 'z' ? at : mid, (h - 0.5) / 2, axis === 'z' ? mid : at);
  G.add(pane, glass(p, 0.1), { block: true, shadow: false, layer: LAYER_NO_INK });
  for (const [d0, d1] of doors) {
    // double door: two framed leaves under a transom, with push bars
    const dm = (d0 + d1) / 2;
    put(dm, 2.4, d1 - d0, 0.1, 0.16, fr, { shadow: false });
    for (const e of [d0, dm, d1]) put(e, 0, 0.09, 2.4, 0.14, fr, { shadow: false });
    put(dm, 0, d1 - d0, 0.08, 0.14, fr, { shadow: false });
    for (const e of [dm - 0.12, dm + 0.12]) put(e, 0.95, 0.04, 0.5, 0.2, p.metal, { shadow: false });
  }
  const t = 0.3;
  if (axis === 'x') addCollider(from - 1, to + 1, at - 1, at + t / 2 + 0.05); else addCollider(at - 1, at + t / 2 + 0.05, from - 1, to + 1);
}

export async function buildShell(g, B, G, p) {
  const { minX, maxX, minZ, maxZ, H, HA } = F;
  const W = maxX - minX, D = maxZ - minZ;
  // ---- floor
  const ft = floorTexture(p);
  ft.repeat.set(W / 2, D / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), toon({ color: 0xffffff, map: ft }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
  floor.receiveShadow = true;
  g.add(floor);

  // ---- ceilings: 5 m everywhere, 9.6 m over the lobby atrium
  const ceil = toon({ color: p.ceiling, emissive: 0.75 });
  B.box(ceil, maxX - ATR.maxX, 0.2, D, (ATR.maxX + maxX) / 2, H, (minZ + maxZ) / 2, { block: true, shadow: false });
  B.box(ceil, ATR.maxX - minX, 0.2, maxZ - ATR.maxZ, (minX + ATR.maxX) / 2, H, (ATR.maxZ + maxZ) / 2, { block: true, shadow: false });
  B.box(ceil, ATR.maxX - minX, 0.2, ATR.maxZ - minZ, (minX + ATR.maxX) / 2, HA, (minZ + ATR.maxZ) / 2, { block: true, shadow: false });
  // bulkhead where the atrium meets the 5 m ceiling, and the mezzanine level's back wall
  wall(B, p.wall, ATR.maxX, minZ, ATR.maxX, ATR.maxZ, { y0: H, h: HA - H, t: 0.3, collide: false });
  wall(B, p.wall, minX, ATR.maxZ, ATR.maxX, ATR.maxZ, { y0: H, h: HA - H, t: 0.3, collide: false });

  // beams across the ceilings, and long hanging lights between them
  const beam = toon({ color: p.wallAlt, emissive: 0.5 });
  for (let z = -12.75; z < maxZ; z += 4.5) {
    B.box(beam, maxX - ATR.maxX, 0.35, 0.3, (ATR.maxX + maxX) / 2, H - 0.35, z, { shadow: false });
    if (z > ATR.maxZ) B.box(beam, ATR.maxX - minX, 0.35, 0.3, (minX + ATR.maxX) / 2, H - 0.35, z, { shadow: false });
    else if (z < ATR.mezzZ) B.box(beam, ATR.maxX - minX, 0.45, 0.35, (minX + ATR.maxX) / 2, HA - 0.45, z, { shadow: false });
  }

  // ---- window walls
  windowWall(B, G, p, 'x', minX, ATR.maxX, minZ, HA, { piers: [-14.0] });
  windowWall(B, G, p, 'x', ATR.maxX, maxX, minZ, H, { piers: [-1.6, 12.0] });
  windowWall(B, G, p, 'z', minZ, ATR.maxZ, minX, HA, { piers: [-3.6], doors: [[DOOR.z0, DOOR.z1]] });
  windowWall(B, G, p, 'z', ATR.maxZ, maxZ, minX, H, { piers: [6.2] });
  // ---- solid outer walls (south, east)
  wall(B, p.wall, minX, maxZ + 0.15, maxX, maxZ + 0.15, { t: 0.3 });
  wall(B, p.wall, maxX + 0.15, minZ, maxX + 0.15, maxZ, { t: 0.3 });
  addCollider(minX - 1, maxX + 1, maxZ - 0.05, maxZ + 1);
  addCollider(maxX - 0.05, maxX + 1, minZ - 1, maxZ + 1);

  // ---- columns
  for (const [x, z] of COLUMNS) {
    const h = x < ATR.maxX && z <= ATR.maxZ ? ATR.slabY : H;
    B.box(p.wall, 0.7, h, 0.7, x, 0, z, { block: true, collide: 0 });
  }

  // ---- city outside the two window walls
  const tex = await new THREE.TextureLoader().loadAsync('assets/city.jpg');
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.MirroredRepeatWrapping;
  tex.repeat.set(3, 1);
  const city = new THREE.Mesh(new THREE.CylinderGeometry(80, 80, 70, 48, 1, true, Math.PI * 0.75, Math.PI * 1.3), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false }));
  city.position.set(0, 6, 0);
  city.layers.set(LAYER_NO_INK);
  city.name = 'city';   // the end screen hides it
  g.add(city);
}

/** A grid of hanging linear lights under the 5 m ceiling over a rectangle, rows along x. */
export function lightGrid(B, p, x0, x1, z0, z1, { len = 1.6, dx = 3.2, dz = 4.5, along = 'x' } = {}) {
  const parts = linearLight(p, len, F.H, 0.55);
  for (let x = x0 + dx / 2; x < x1; x += dx) for (let z = z0 + dz / 2; z < z1; z += dz) B.parts(parts, x, z, along === 'x' ? 0 : Math.PI / 2, { shadow: false });
}

/**
 * Sun patches deep in the floor plate. The 5 m ceiling would put everything more than 12 m from the west windows
 * in shade, and interior walls don't cast. A shadow-only sheet just under the ceiling stands in for both: it is
 * solid everywhere except window-shaped holes, so the low sun throws a window patch (panes split by mullion and
 * transom bars) wherever a hole is. A patch on the floor has the hole's own shape, shifted along the sun, so each
 * entry is given where it should land: [x, z, cols, rows] (cols across the light, rows along it).
 */
export function sunMask(g, patches, { pw = 0.78, pl = 1.25, mg = 0.14, tg = 0.32, y = F.H - 0.08 } = {}) {
  const { minX, maxX, minZ, maxZ } = F;
  const dx = SUN.x / Math.hypot(SUN.x, SUN.z), dz = SUN.z / Math.hypot(SUN.x, SUN.z);
  const ux = -dx, uz = -dz;          // along the light, travelling into the room
  const k = y / SUN.y;               // floor point + SUN * k = the point on the sheet
  const outer = new THREE.Shape([new THREE.Vector2(minX, minZ), new THREE.Vector2(maxX, minZ), new THREE.Vector2(maxX, maxZ), new THREE.Vector2(minX, maxZ)]);
  for (const [x, z, cols = 3, rows = 2] of patches) {
    const W = cols * pw + (cols - 1) * mg, L = rows * pl + (rows - 1) * tg;
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const a0 = -W / 2 + c * (pw + mg), b0 = -L / 2 + r * (pl + tg);
      // across = +z, along = (ux, uz): a parallelogram, as a window in the west wall would throw
      const pt = (a, b) => new THREE.Vector2(x + ux * b + SUN.x * k, z + a + uz * b + SUN.z * k);
      const hole = new THREE.Path([pt(a0, b0), pt(a0 + pw, b0), pt(a0 + pw, b0 + pl), pt(a0, b0 + pl)]);
      outer.holes.push(hole);
    }
  }
  const geo = new THREE.ShapeGeometry(outer);
  geo.rotateX(Math.PI / 2);          // shape y -> world z
  geo.translate(0, y, 0);
  const m = new THREE.Mesh(geo, SHADOW_ONLY);
  m.castShadow = true; m.receiveShadow = false;
  m.layers.set(LAYER_NO_INK);
  g.add(m);
  return m;
}
