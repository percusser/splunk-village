// Dresses the Splunk Village floor that build.js lays out: the building shell (ceilings, the two-story lobby, window
// walls on every side, the front doors, the city outside, hanging lights), then the lobby, the lounge, the cafe and
// Technical Sales. The other nine rooms are in dress-rooms.js.
// Everything is reused from the Splunk office map (splunk-office/): its models, its coded furniture and its wall
// helpers. Only the equipment rack is new, and it is built here in code. Units: meters. +x east, -z north.
import * as THREE from 'three';
import { toon, flat, LAYER_NO_INK } from '../../style.js';
import { Batch, world, addCollider, canvasTex } from '../../kit.js';
import { wall, windowWall } from '../splunk-office/shell.js';
import { linearLight, domePendant, barStool, rod, roundTable, clubChair, diningTable, shellChair, floorLamp, graphicTexture } from '../splunk-office/furniture.js';
import { make, put, potted, rug, panel } from '../splunk-office/zones/common.js';
import { dressRooms, workplaces, prop } from './dress-rooms.js';
import { buildOutside } from './outside.js';

export const H = 3.6;          // m, ceiling height everywhere but the lobby
export const HL = 7.2;         // m, the lobby's two-story ceiling

export async function dressVillage(ctx, data) {
  await dressShell(ctx, data);
  await dressLobby(ctx, data);
  await dressLounge(ctx, data);
  await dressCafe(ctx, data);
  await dressTechnicalSales(ctx, data.rooms['technical-sales']);
  await dressRooms(ctx, data);
}

/** The lobby's box: the two-story part of the building. */
const lobbyBox = (data) => data.rooms.lobby.box;

async function dressShell(ctx, data) {
  const { g, B, G, p } = ctx;
  const [x0, z0, x1, z1] = data.floor.box;
  const [lx0, lz0, lx1, lz1] = lobbyBox(data);
  const [d0, d1] = data.floor.frontDoor;

  // ---- ceilings. They go in their own batch, tagged as the roof, so the end screen lifts them off: at 3.6 m they
  // sit under the height Batch uses to find the roof on its own (UPPER_Y in kit.js, set for the office's 5 m).
  const U = new Batch();
  const ceil = toon({ color: p.ceiling, emissive: 0.75 });
  const slab = (ax0, az0, ax1, az1, y) => U.box(ceil, ax1 - ax0, 0.2, az1 - az0, (ax0 + ax1) / 2, y, (az0 + az1) / 2, { block: true, shadow: false });
  slab(x0, z0, x1, lz0, H);                // everything north of the lobby
  slab(x0, lz0, lx0, z1, H);               // the lounge side
  slab(lx1, lz0, x1, z1, H);               // the cafe side
  slab(lx0, lz0, lx1, z1, HL);             // the lobby, two stories up
  // bulkheads where the lobby's high ceiling meets the 3.6 m one (they reach over 6 m, so Batch lifts them itself)
  wall(B, p.wall, lx0, lz0, lx1, lz0, { y0: H, h: HL - H, t: 0.3, collide: false });
  wall(B, p.wall, lx0, lz0, lx0, z1, { y0: H, h: HL - H, t: 0.3, collide: false });
  wall(B, p.wall, lx1, lz0, lx1, z1, { y0: H, h: HL - H, t: 0.3, collide: false });

  // hanging linear lights in rows across the floor, kept clear of the enclosed rooms' walls
  const walled = Object.values(data.rooms).filter((r) => r.door).map((r) => r.box);
  const inBox = (x, z, b) => x > b[0] && x < b[2] && z > b[1] && z < b[3];
  const light = linearLight(p, 1.6, H, 0.45);
  for (let x = x0 + 1.9; x < x1 - 1; x += 3.4) for (let z = z0 + 1.6; z < z1 - 0.5; z += 3.2) {
    if (inBox(x, z, [lx0 - 0.9, lz0 - 0.2, lx1 + 0.9, z1])) continue;          // the lobby has its own pendants
    if (walled.some((b) => inBox(x - 0.85, z, b) !== inBox(x + 0.85, z, b))) continue;   // would cross a wall
    U.parts(light, x, z, 0, { shadow: false });
  }
  const roof = new THREE.Group();
  U.build(roof);
  roof.traverse((o) => { o.userData.upper = true; });
  g.add(roof);

  // ---- window walls on all four sides; the south facade is two stories over the lobby and holds the front doors.
  // windowWall's own collider assumes the outside is on the -z or -x side. On the south and east walls it would
  // stop the player a meter inside the building, so it is dropped there and replaced with one on the outside.
  windowWall(B, G, p, 'x', x0, x1, z0, H, { piers: [-8, 0, 9] });                // north
  windowWall(B, G, p, 'z', z0, z1, x0, H, { piers: [-5.5, 4.6] });               // west
  let n = world.colliders.length;
  windowWall(B, G, p, 'z', z0, z1, x1, H, { piers: [-3.6, 3.0] });               // east
  world.colliders.length = n;
  addCollider(x1 - 0.2, x1 + 1, z0 - 1, z1 + 1);
  n = world.colliders.length;
  windowWall(B, G, p, 'x', x0, lx0, z1, H, {});                                  // south, lounge side
  windowWall(B, G, p, 'x', lx0, lx1, z1, HL, { piers: [lx0 + 0.31, lx1 - 0.31], doors: [[d0, d1]] });   // lobby front
  windowWall(B, G, p, 'x', lx1, x1, z1, H, {});                                  // south, cafe side
  world.colliders.length = n;
  addCollider(x0 - 1, x1 + 1, z1 - 0.2, z1 + 1);
  // the front doors stand shut: windowWall leaves the glass whole across them, and the collider above covers them

  // ---- outside the windows: the ground the building stands on, the street past the front doors, and the skyline
  await buildOutside(g, data);
}

// ---------------------------------------------------------------- lobby
export const FEATURE = { x0: -3, x1: 3, z: 4.85, h: 3.4 };   // freestanding wall behind the front desk
const LOGO = { url: 'assets/brand/splunk-logo-white.png', w: 3.5, y: 2.2 };   // m: the logo's width on the wall and the height of its middle, clear of the greeter's head
const BRAND = ['#ff007f', '#ff9000'];   // Splunk pink to orange, west to east

/** The lobby logo wall, w x h meters: the brand's pink-to-orange field with the white Splunk logo on it. */
async function logoWallTexture(w, h) {
  const img = await new THREE.ImageLoader().loadAsync(LOGO.url);
  const px = 256, W = Math.round(w * px), Hh = Math.round(h * px);
  return canvasTex(W, Hh, (g) => {
    const field = g.createLinearGradient(0, 0, W, 0);
    field.addColorStop(0, BRAND[0]); field.addColorStop(1, BRAND[1]);
    g.fillStyle = field; g.fillRect(0, 0, W, Hh);
    const lw = LOGO.w * px, lh = lw * img.height / img.width;
    g.drawImage(img, (W - lw) / 2, (h - LOGO.y) * px - lh / 2, lw, lh);
  });
}

async function dressLobby(ctx, data) {
  const { B, p } = ctx;
  const [, lz0, , lz1] = lobbyBox(data);
  const [d0, d1] = data.floor.frontDoor;

  // ---- feature wall: freestanding behind the desk, the Splunk logo wall facing the doors: the white logo on the
  // pink-to-orange field, the first thing seen on the way in. It leaves 3.5 m on each side to walk on into the
  // open office.
  const fw = FEATURE.x1 - FEATURE.x0;
  wall(B, p.wall, FEATURE.x0, FEATURE.z, FEATURE.x1, FEATURE.z, { h: FEATURE.h, t: 0.2 });
  panel(ctx, await logoWallTexture(fw, FEATURE.h), fw, FEATURE.h, 0, FEATURE.h / 2, FEATURE.z + 0.105, 0, { emissive: 0.85 });

  // ---- front desk: the office's reception counter turned to face the doors. The greeter sits behind it, close
  // enough to talk to across it; the gap behind it is closed off.
  const [dx, dz] = data.floor.desk;
  const D = 0.75, L = 3.3;
  frontDesk(ctx, dx, dz, L, D);
  // the counter itself, and a short end at each side running back to the feature wall: the space behind is closed to
  // the player, and the greeter's spot in it stays free
  addCollider(dx - L / 2 - 0.08, dx + L / 2 + 0.08, dz - D / 2, dz + D / 2 + 0.05);
  for (const ex of [dx - L / 2 - 0.08, dx + L / 2 - 0.08]) addCollider(ex, ex + 0.16, FEATURE.z, dz - D / 2);
  // the greeter's place: a task chair (map data), a keyboard in front of it with a mouse to the greeter's right (the
  // typing clip reaches for it), and a monitor either side, turned in to the chair, so the visitor sees the
  // greeter's face between them
  await workplaces(ctx, data.rooms.lobby);
  const [gx, gz] = data.rooms.lobby.chairs[0];
  for (const sx of [-1, 1]) {
    const mon = await make('monitor'); mon.position.set(gx + sx * 0.62, 0.75, dz + 0.0); mon.rotation.y = Math.PI - sx * 0.4; ctx.g.add(mon);
  }
  const kb = await make('keyboard'); kb.position.set(gx, 0.75, gz + 0.52); kb.rotation.y = Math.PI; ctx.g.add(kb);
  const mouse = await prop('desk_mouse'); mouse.position.set(gx - 0.3, 0.75, gz + 0.52); mouse.rotation.y = Math.PI; ctx.g.add(mouse);
  for (const sx of [-1.1, 0, 1.1]) B.parts(domePendant(p, p.frame, HL, 4.15, 0.26), dx + sx, dz - 0.15, 0, { shadow: false });

  // ---- Buttercup: life-size on a low plinth, off to the side so the way from the doors to the desk is open,
  // facing the doors
  const [sx, sz] = data.floor.statue;
  const ped = await make('pedestal'); ped.scale.set(1.1, 0.45, 1.1); put(ctx, ped, sx, sz, 0, { collide: 0.05 });
  const bc = await make('buttercup'); bc.scale.setScalar(2.7); put(ctx, bc, sx, sz, 0.35, { y: 0.45, collide: false });
  bc.userData.interact = { id: 'buttercup', kind: 'object' };

  // ---- entrance: a dark mat inside the doors, the welcome kiosk beside them
  rug(ctx, 0x3a3f4a, (d0 + d1) / 2, lz1 - 0.85, d1 - d0 + 0.8, 1.4);
  const kiosk = put(ctx, await make('kiosk'), 2.6, lz1 - 1.3, -0.5, { collide: 0.04 });
  kiosk.userData.interact = { id: 'welcome-kiosk', kind: 'object' };

  // ---- a seating group on the east side: teal rug, coral sofa facing the windows, club chairs, round oak table
  const GX = 4.0, GZ = 8.9;
  rug(ctx, p.teal, GX, GZ, 3.8, 2.9);
  put(ctx, await make('sofaCoral'), GX, GZ - 1.05, 0, { collide: 0.04 });
  B.parts(clubChair(p), GX - 1.7, GZ + 0.25, Math.PI / 2, { collide: 0.03 });
  B.parts(clubChair(p), GX + 1.7, GZ + 0.25, -Math.PI / 2, { collide: 0.03 });
  B.parts(roundTable(p, { r: 0.45, h: 0.42 }), GX, GZ + 0.2, 0, { collide: 0.03 });
  B.parts(domePendant(p, p.teal, HL, 4.0, 0.44), GX, GZ + 0.1, 0, { shadow: false });

  // ---- plants
  for (const [x, z, k, h] of [[-6.0, lz1 - 0.6, 'snake', 1.35], [6.0, lz1 - 0.6, 'fiddle', 1.8], [FEATURE.x0 - 0.45, lz0 + 0.55, 'monstera', 1.5], [FEATURE.x1 + 0.45, lz0 + 0.55, 'monstera', 1.5]]) {
    await potted(ctx, k, x, z, { h });
  }
}

/** The office's reception counter (splunk-office/zones/lobby.js), turned to face +z: a white front with a teal
 * panel, a transaction ledge at 1.05 m, and the work surface behind it on the staff side. */
function frontDesk(ctx, x, z, L, D) {
  const { B, p } = ctx;
  const white = 0xf4f1ea, f = z + D / 2;                             // f: the front face, toward the doors
  B.box(white, L, 1.0, 0.3, x, 0.05, f - 0.15, { shadow: true });    // front wall of the counter
  B.box(p.frame, L - 0.1, 0.06, 0.26, x, 0, f - 0.17);              // recessed kick
  B.box(p.teal, L - 0.16, 0.8, 0.02, x, 0.15, f + 0.005);           // teal front panel in a white border
  B.box(white, L + 0.06, 0.05, 0.42, x, 1.0, f - 0.15);             // transaction ledge, overhanging the front
  for (const s of [-1, 1]) B.box(white, 0.06, 1.0, D, x + s * (L / 2 - 0.03), 0.05, z);   // end panels
  B.box(white, L - 0.12, 0.04, D - 0.3, x, 0.71, z - 0.15);         // work surface behind the front wall
  B.box(white, L - 0.12, 0.66, 0.03, x, 0.05, f - 0.32);            // modesty panel under it
}

// ---------------------------------------------------------------- lounge and cafe (west and east of the lobby)
const area = (data, id) => data.floor.areas.find((a) => a.id === id).box;

async function dressLounge(ctx, data) {
  const { B, p } = ctx;
  const [ax0, az0, ax1, az1] = area(data, 'lounge');
  const cx = (ax0 + ax1) / 2, cz = (az0 + az1) / 2;
  // the lounge graphic on the short wall's lounge side
  panel(ctx, graphicTexture(p, 'lounge', 5 / 2.4), 5, 2.4, ax0 + 3, 1.6, az0 + 0.09, 0);
  rug(ctx, p.teal, cx, cz, 4.4, 3.2);
  put(ctx, await make('sofaCoral'), cx, cz - 1.15, 0, { collide: 0.04 });
  put(ctx, await make('armTeal'), cx - 1.9, cz + 0.2, Math.PI / 2, { collide: 0.03 });
  put(ctx, await make('armTeal'), cx + 1.9, cz + 0.2, -Math.PI / 2, { collide: 0.03 });
  put(ctx, await make('coffeeTable'), cx, cz + 0.15, 0, { collide: 0.03 });
  B.parts(floorLamp(p), cx - 2.6, cz - 1.2, 0, { collide: 0.03 });
  for (const [x, z, k, h] of [[ax0 + 0.6, az1 - 0.6, 'fiddle', 1.9], [ax1 - 0.9, az0 + 0.6, 'snake', 1.3]]) await potted(ctx, k, x, z, { h });
}

async function dressCafe(ctx, data) {
  const { B, p } = ctx;
  const [ax0, az0, ax1, az1] = area(data, 'cafe');
  // four tables of four, coral pendants over them
  for (const tx of [ax0 + 2.6, ax0 + 6.0]) for (const tz of [az0 + 2.4, az0 + 5.0]) {
    B.parts(diningTable(p, 1.6, 0.9), tx, tz, 0, { collide: 0.03 });
    for (const sx of [-0.4, 0.4]) {
      B.parts(shellChair(p, sx < 0 ? p.coral : p.teal), tx + sx, tz - 0.72, 0, { collide: 0.02 });
      B.parts(shellChair(p, sx < 0 ? p.teal : p.coral), tx + sx, tz + 0.72, Math.PI, { collide: 0.02 });
    }
    B.parts(domePendant(p, p.coral, H, 1.0, 0.26), tx, tz, 0, { shadow: false });
  }
  // the drinks fridge and the water cooler against the short wall, by the east windows
  put(ctx, await make('fridge'), ax1 - 1.0, az0 + 0.5, 0, { collide: 0.03 });
  put(ctx, await make('cooler'), ax1 - 2.2, az0 + 0.4, 0, { collide: 0.03 });
  await potted(ctx, 'monstera', ax1 - 0.6, az1 - 0.6, { h: 1.5 });
}

// ---------------------------------------------------------------- Technical Sales: the demo lab
// Door in the west wall. Two desks face the north wall just inside it (map data); the wall screen is on the north
// wall, the racks in the north-east corner facing in, the whiteboard, where the team stands, and a standing desk
// along the east windows, a help counter with stools along the south wall.
async function dressTechnicalSales(ctx, r) {
  const { B, p } = ctx;
  const [x0, z0, x1, z1] = r.box;
  await workplaces(ctx, r);
  const n = z0 + 0.08, s = z1 - 0.08;                  // inner faces of the north and south walls
  const e = x1 - 0.15;                                 // inner face of the window wall's sill

  // north wall: a teal accent wall with the demo screen on it, and a low credenza under the screen
  B.box(p.teal, 4.8, H, 0.02, x0 + 3.9, 0, n + 0.01, { shadow: false });
  put(ctx, await make('screen'), x0 + 3.6, n + 0.1, 0, { y: 1.05, collide: false });

  // equipment racks in the north-east corner, fronts facing west into the room
  for (const cz of [n + 0.34, n + 1.0]) rack(ctx, e - 0.55, cz);
  addCollider(e - 1.1, x1, n, n + 1.36);
  // cable tray from the racks along the ceiling
  B.box(p.frame, 0.36, 0.06, 1.5, e - 0.55, H - 0.5, n + 0.7, { shadow: false });
  B.box(0x2f5fa8, 0.14, H - 0.5 - 2.0, 0.14, e - 0.55, 2.0, n + 0.25, { shadow: false });

  // the whiteboard against the windows, then a standing desk (its monitor is part of the model), both facing into the room
  put(ctx, await make('whiteboard'), e - 0.35, n + 2.4, -Math.PI / 2, { collide: 0.04 });
  put(ctx, await make('standDesk'), e - 0.45, s - 1.7, -Math.PI / 2, { collide: 0.03 });

  // help counter along the south wall, with stools on the room side
  const cx0 = x0 + 2.2, cx1 = x1 - 1.7, cw = cx1 - cx0, cm = (cx0 + cx1) / 2;
  B.box(0xf4f1ea, cw, 1.0, 0.55, cm, 0, s - 0.3, { collide: 0.02 });
  B.box(p.wood, cw + 0.06, 0.05, 0.62, cm, 1.0, s - 0.33);
  B.box(p.teal, cw - 0.1, 0.8, 0.02, cm, 0.12, s - 0.585, { shadow: false });
  for (let i = 0; i < 3; i++) B.parts(barStool(p, p.coral, 0.72), cx0 + cw * (i + 0.5) / 3, s - 0.95, 0, { collide: 0.02 });
  const mon = await make('monitor'); mon.position.set(cm + 0.6, 1.05, s - 0.22); ctx.g.add(mon);

  // a teal rug in the open middle, and the room's own lights
  rug(ctx, p.tealDark, x0 + 3.0, (z0 + z1) / 2 - 0.3, 3.4, 3.0);
  for (const lx of [x0 + 2.2, x0 + 4.6]) B.parts(linearLight(p, 1.6, H, 0.45), lx, (z0 + z1) / 2 - 0.3, Math.PI / 2, { shadow: false });
  await potted(ctx, 'snake', x0 + 0.5, s - 0.5, { h: 1.3 });
}

/** A server rack, 0.6 m wide, 1.0 m deep, 2.0 m tall, its front facing -x at x = cx - 0.5: a dark cabinet, a frame
 * round the front, servers in rack units with small blue and orange status lights, and patch cables. */
function rack(ctx, cx, cz) {
  const { B, p } = ctx;
  const fx = cx - 0.5, W = 0.6;
  const led = [flat(0x4aa3ff), flat(0xffa040)];
  B.box(0x22262f, 1.0, 2.0, W, cx, 0, cz, { block: true });
  B.box(p.frame, 0.04, 2.0, 0.05, fx - 0.01, 0, cz - W / 2 + 0.03, { shadow: false });
  B.box(p.frame, 0.04, 2.0, 0.05, fx - 0.01, 0, cz + W / 2 - 0.03, { shadow: false });
  B.box(p.frame, 0.04, 0.06, W, fx - 0.01, 1.94, cz, { shadow: false });
  let y = 0.12, i = 0;
  const units = [2, 1, 1, 3, 1, 2, 1, 1, 0, 2, 1, 1, 4, 1, 1];   // server heights in rack units (0 = an empty slot)
  for (const u of units) {
    const h = u * 0.0445 - 0.004;
    if (u) {
      B.box(i % 2 ? 0x353b48 : 0x2b303b, 0.03, h, W - 0.1, fx - 0.005, y, cz, { shadow: false });
      for (let k = 0; k < Math.min(4, u + 1); k++) B.box(led[(i + k) % 2], 0.012, 0.012, 0.016, fx - 0.025, y + h - 0.025, cz - 0.2 + k * 0.035, { shadow: false });
      if (u === 1 && i % 3 === 0) {   // a patch panel: a row of cables looping down and back in
        for (let k = 0; k < 6; k++) {
          const z = cz - 0.17 + k * 0.065;
          B.add(rod([fx - 0.02, y + h / 2, z], [fx - 0.09, y - 0.08, z + 0.02], 0.012), k % 2 ? 0x2f5fa8 : 0xe08a3c, { shadow: false });
        }
      }
    }
    y += u ? u * 0.0445 : 0.09;
    i++;
  }
}
