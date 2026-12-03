// Lounge: the north-east corner. A bookshelf wall on the south side with a floor lamp, a coral sofa and club
// chair around an oak coffee table on a teal rug, a ping pong table, bean bags and a pouf, and a high bar
// counter with coral stools along the north windows.
import { gbox } from '../../../kit.js';
import { F, wall, lightGrid } from '../shell.js';
import { barStool, clubChair, floorLamp, pingPong, pouf, domePendant, tuft, vines } from '../furniture.js';
import { make, put, potted, rug } from './common.js';

export const LOUNGE = { x0: 9.2, x1: F.maxX, z0: F.minZ, z1: -4.0, open: [17.6, F.maxX] };

export async function buildLounge(ctx) {
  const { B, p } = ctx;
  const zw = LOUNGE.z1;
  wall(B, p.wall, LOUNGE.x0, zw, LOUNGE.open[0], zw);
  // ---- bookshelf wall: five units in a black steel frame, plants and vines on top
  const x0 = 12.35, n = 5, uw = 0.92, gap = 0.06;
  for (let i = 0; i < n; i++) {
    const x = x0 + uw / 2 + i * (uw + gap);
    put(ctx, await make('bookshelf'), x, zw - 0.1 - 0.17, Math.PI, { collide: 0.02 });
  }
  const span = n * (uw + gap) + gap;
  for (let i = 0; i <= n; i++) B.box(p.frame, 0.05, 2.15, 0.36, x0 - gap / 2 + i * (uw + gap), 0, zw - 0.28);
  B.box(p.frame, span, 0.05, 0.38, x0 + span / 2 - gap, 2.1, zw - 0.28);
  for (const i of [0, 2, 4]) {
    const x = x0 + uw / 2 + i * (uw + gap);
    B.parts(tuft(p, 0, 0, 0, 2.2), x, zw - 0.3, i, { y: 2.15 });
    B.parts(vines(p, 0.5, 2.2, 1.0, 40 + i * 13, 4), x + 0.15, zw - 0.46, 0);
  }
  B.parts(floorLamp(p), 12.0, zw - 0.75, 0, { collide: 0.02 });

  // ---- sofa group
  const SX = 15.0, SZ = -6.3;
  rug(ctx, p.teal, SX, SZ, 4.4, 3.2);
  put(ctx, await make('sofaCoral'), SX, zw - 0.95, Math.PI, { collide: 0.04 });
  // teal cushions on the sofa
  for (const dx of [-0.7, 0.7]) B.box(p.teal, 0.42, 0.38, 0.12, SX + dx, 0.46, zw - 0.72, { rotY: dx * 0.3 });
  put(ctx, await make('coffeeTable'), SX, SZ - 0.15, 0, { collide: 0.03 });
  B.parts([[[gbox(0.2, 0.17, 0.2, 0, 0, 0)], 0xf1efe9]], SX - 0.15, SZ - 0.15, 0.3, { y: 0.42 });
  B.parts(tuft(p, 0, 0, 0, 1.8), SX - 0.15, SZ - 0.15, 0, { y: 0.55 });
  B.parts(clubChair(p), SX + 0.9, SZ - 1.75, 0.15, { collide: 0.03 });
  B.parts(clubChair(p), SX - 2.1, SZ - 0.3, Math.PI / 2 + 0.2, { collide: 0.03 });
  B.parts(domePendant(p, p.teal, F.H, 2.5, 0.36), SX, SZ - 0.15, 0, { shadow: false });

  // ---- ping pong
  B.parts(pingPong(p), 13.4, -10.6, 0, { collide: 0.05 });
  B.parts(domePendant(p, p.teal, F.H, 2.2, 0.36), 13.4, -10.6, 0, { shadow: false });
  // ---- bean bags and a pouf by the windows
  put(ctx, await make('beanTeal'), 17.4, -9.3, 0.6, { collide: 0.02 });
  put(ctx, await make('beanCoral'), 18.6, -10.9, -0.9, { collide: 0.02 });
  B.parts(pouf(p), 16.7, -10.8, 0, { collide: 0.02 });

  // ---- high bar along the north windows, either side of the pier, with coral stools
  for (const [a, b] of [[9.6, 11.5], [12.5, 19.5]]) {
    const len = b - a, c = (a + b) / 2, z = F.minZ + 0.55;
    B.box(p.wood, len, 0.05, 0.5, c, 1.02, z, { collide: 0.0 });
    for (let x = a + 0.15; x <= b - 0.1; x += (len - 0.3) / Math.max(1, Math.round(len / 1.6))) B.box(p.frame, 0.05, 1.02, 0.05, x, 0, z + 0.15);
    B.box(p.frame, len, 0.03, 0.03, c, 0.25, z + 0.15);
    for (let x = a + 0.45; x < b - 0.2; x += 0.85) B.parts(barStool(p, p.coral, 0.74), x, z + 0.6, Math.PI, { collide: 0.0 });
  }

  // ---- planters
  for (const [x, z, k, h] of [[19.4, -14.35, 'snake', 1.4], [9.7, -10.4, 'monstera', 1.4], [9.75, -4.6, 'snake', 1.3], [11.4, -9.2, 'fiddle', 1.8]]) {
    await potted(ctx, k, x, z, { h });
  }
  lightGrid(B, p, 9.2, 20, -15, -4, { len: 1.6, dx: 3.0, dz: 4.6 });
}
