// Open plan: benching desk rows along the north windows, a sofa corner, open shelving with plants, a printer.
// A second desk area fills the south-east corner. Both get hanging linear lights.
import { addCollider } from '../../../kit.js';
import { deskRow } from '../props.js';
import { F, lightGrid } from '../shell.js';
import { openShelf, roundTable, tuft, vines } from '../furniture.js';
import { make, put, potted, rug } from './common.js';

async function rows(ctx, list, n = 3) {
  for (const [x, z, rot = 0] of list) {
    const row = await deskRow(ctx.p, n);
    row.position.set(x, 0, z);
    row.rotation.y = rot;
    ctx.g.add(row);
    const hl = (n * 1.4) / 2 + 0.05, hd = 1.4;
    if (rot) addCollider(x - hd, x + hd, z - hl, z + hl); else addCollider(x - hl, x + hl, z - hd, z + hd);
  }
}

export async function buildOpenPlan(ctx) {
  const { B, p } = ctx;
  // ---- north desks
  await rows(ctx, [[-4.6, -12.25], [1.4, -12.25], [-4.6, -7.55], [1.4, -7.55]]);
  // ---- sofa corner on the south side, by the meeting rooms
  rug(ctx, p.teal, -4.4, -2.3, 3.6, 2.8);
  put(ctx, await make('sofaCoral'), -4.6, -1.35, Math.PI, { collide: 0.04 });
  B.parts(roundTable(p, { r: 0.42, h: 0.45 }), -3.1, -2.6, 0, { collide: 0.03 });
  B.parts(tuft(p, 0, 0, 0, 1.7, p.teal), -3.1, -2.6, 0, { y: 0.45 });
  // open shelves with plants and trailing vines, standing as a divider by the hallway nook
  for (const z of [-9.3, -8.05]) {
    B.parts(openShelf(p, 1.2, 1.8), 4.45, z, -Math.PI / 2, { collide: 0.03 });
    B.parts(tuft(p, 0, 0, 0, 1.6), 4.45, z + 0.25, 0, { y: 1.81 });
    B.parts(vines(p, 0.5, 1.8, 0.8, Math.round(z * -17), 4), 4.32, z - 0.2, Math.PI / 2);
  }
  // printer and recycling on the open plan's east side, by the shelves
  put(ctx, await make('printer'), 4.4, -6.4, -Math.PI / 2, { collide: 0.04 });
  put(ctx, await make('bins'), 4.45, -11.0, -Math.PI / 2, { collide: 0.03 });
  for (const [x, z, k, h] of [[-7.4, -14.35, 'snake', 1.3], [4.4, -14.35, 'snake', 1.35], [3.6, -4.55, 'fiddle', 1.7], [-1.6, -14.35, 'monstera', 1.4], [4.45, -5.0, 'snake', 1.3]]) {
    await potted(ctx, k, x, z, { h });
  }
  lightGrid(B, p, -8, 5, -15, -3.5, { len: 1.6, dx: 3.25, dz: 4.6 });

  // ---- south-east desk area (x 12..20, z -4..15)
  await rows(ctx, [[16.0, 1.4], [16.0, 9.8]]);
  put(ctx, await make('whiteboard'), 13.1, 5.6, Math.PI / 2, { collide: 0.04 });
  put(ctx, await make('printer'), 19.4, 5.6, -Math.PI / 2, { collide: 0.04 });
  for (const [x, z, k, h] of [[12.5, -3.4, 'fiddle', 1.8], [19.4, -3.4, 'monstera', 1.4], [19.4, 14.4, 'fiddle', 1.8], [12.55, 14.4, 'snake', 1.3], [18.6, 5.6, 'snake', 1.2]]) {
    await potted(ctx, k, x, z, { h });
  }
  lightGrid(B, p, 12, 20, -4, 15, { len: 1.6, dx: 2.7, dz: 4.2 });
  lightGrid(B, p, 8, 12, 13, 15, { len: 1.2, dx: 4, dz: 2 });
}
