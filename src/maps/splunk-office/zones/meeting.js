// Meeting rooms and the hallway. Three glass rooms line the hallway's west side (teal back wall, wall screen,
// oak table, task chairs, teal rug, pendants, coral credenza). The east side has lockers, two glass offices and
// a coral phone booth. The hallway runs north to a window nook with a coral sofa.
import * as THREE from 'three';
import { glass, LAYER_NO_INK } from '../../../style.js';
import { addCollider } from '../../../kit.js';
import { F, wall, glassWall } from '../shell.js';
import { conferenceTable, credenza, domePendant, phoneBooth, linearLight, tuft, graphicTexture } from '../furniture.js';
import { make, put, potted, rug, panel, models } from './common.js';

export const HALL = { x0: 5.0, x1: 9.2, z0: -4.0, z1: F.maxZ };   // 4.2 m wall to wall, 3.7 m clear past the lockers
// rooms on the hallway's west side: back wall at x = -1, glass fronts at x = 5
export const ROOMS = [
  { z0: -4.0, z1: 1.2, door: [-3.8, -2.4], name: 'A' },
  { z0: 1.2, z1: 6.2, door: [1.6, 2.7], name: 'B' },
  { z0: 8.6, z1: 13.0, door: [11.7, 12.8], name: 'C' },
];
const BACK = -1.0;
// east side: offices between the hallway and x 12
const OFFICES = [{ z0: 1.9, z1: 5.3, door: [4.1, 5.0] }, { z0: 5.3, z1: 9.0, door: [7.8, 8.7] }];

export async function buildMeeting(ctx) {
  const { B, G, p } = ctx;
  const wx = HALL.x0, ex = HALL.x1;

  // ---- west side: back wall (teal inside), glass fronts, storage block with lockers between B and C
  wall(B, p.wall, BACK - 0.1, -4.0, BACK - 0.1, 13.0, { t: 0.2 });
  for (const r of ROOMS) {
    glassWall(B, G, p, wx, r.z0, wx, r.z1, { door: r.door });
    B.box(p.teal, 0.02, F.H - 0.35, r.z1 - r.z0 - 0.04, BACK + 0.01, 0, (r.z0 + r.z1) / 2, { shadow: false });
  }
  glassWall(B, G, p, BACK, -4.0, wx, -4.0);      // room A's north side faces the open plan
  glassWall(B, G, p, BACK, 1.2, wx, 1.2);        // A | B
  wall(B, p.wall, BACK, 6.2, wx + 0.1, 6.2);     // B | storage
  wall(B, p.wall, BACK, 8.6, wx + 0.1, 8.6);     // storage | C
  wall(B, p.wall, wx, 6.2, wx, 8.6);             // storage front, with lockers
  glassWall(B, G, p, BACK, 13.0, wx, 13.0);      // room C's south side
  put(ctx, await make('lockersCoral'), wx + 0.35, 7.4, Math.PI / 2, { collide: 0.02 });

  for (const r of ROOMS) await meetingRoom(ctx, r);

  // ---- east side: solid wall with lockers (north part), two glass offices, the phone booth section
  wall(B, p.wall, ex, HALL.z0, ex, OFFICES[0].z0);
  wall(B, p.wall, ex, OFFICES[1].z1, ex, 13.0);
  for (const o of OFFICES) glassWall(B, G, p, ex, o.z0, ex, o.z1, { door: o.door });
  wall(B, p.wall, ex, OFFICES[0].z0, 12.0, OFFICES[0].z0);
  glassWall(B, G, p, ex, OFFICES[0].z1, 12.0, OFFICES[0].z1);
  wall(B, p.wall, ex, OFFICES[1].z1, 12.0, OFFICES[1].z1);
  wall(B, p.wall, 12.0, -4.0, 12.0, 13.0);
  wall(B, p.wall, ex, 13.0, 12.0, 13.0);
  // lockers south of room A's door, so the hallway opposite the door stays open
  put(ctx, await make('lockersTeal'), ex - 0.35, -0.95, -Math.PI / 2, { collide: 0.02 });
  put(ctx, await make('lockersCoral'), ex - 0.35, 0.9, -Math.PI / 2, { collide: 0.02 });
  for (const o of OFFICES) await office(ctx, o);
  // coral phone booth square to the hallway: back against the east wall, glass door facing into the hall
  const pb = phoneBooth(p), pbR = -Math.PI / 2, pbX = ex - 0.1 - 0.5;
  B.parts(pb.parts, pbX, 9.5, pbR, { collide: 0.02 });
  for (const g of pb.glass) { const c = g.clone(); c.rotateY(pbR); c.translate(pbX, 0, 9.5); G.add(c, glass(p, 0.22), { shadow: false, layer: LAYER_NO_INK }); }
  await potted(ctx, 'fiddle', ex - 0.35, 10.75, { h: 1.7 });
  await potted(ctx, 'snake', wx + 0.35, 5.85, { h: 1.3 });
  await potted(ctx, 'snake', wx + 0.35, 13.5, { h: 1.3 });

  // hallway lights along its length
  const ll = linearLight(p, 1.2, F.H, 0.6);
  for (let z = -2.5; z < 14; z += 3.2) B.parts(ll, (wx + ex) / 2, z, Math.PI / 2, { shadow: false });

  // ---- north end: the window nook between two short walls, coral sofa on a teal rug, plants
  wall(B, p.wall, wx, F.minZ, wx, -11.0);
  wall(B, p.wall, ex, F.minZ, ex, -11.0);
  panel(ctx, graphicTexture(p, 'lounge', 4.0 / F.H), 4.0, F.H - 0.4, ex + 0.105, (F.H - 0.4) / 2, -13.0, Math.PI / 2);
  rug(ctx, p.teal, (wx + ex) / 2, -13.0, 2.5, 1.9);
  put(ctx, await make('sofaCoral'), (wx + ex) / 2, -13.95, 0, { collide: 0.03 });
  put(ctx, await make('coffeeTable'), (wx + ex) / 2, -12.75, 0, { collide: 0.03 });
  await potted(ctx, 'snake', wx + 0.38, -11.4, { h: 1.25 });
  await potted(ctx, 'snake', ex - 0.38, -11.4, { h: 1.25 });
}

async function meetingRoom(ctx, r) {
  const { B, p } = ctx;
  const zc = (r.z0 + r.z1) / 2, cx = (BACK + HALL.x0) / 2 - 0.15;
  const big = r.z1 - r.z0 > 4.8;
  rug(ctx, p.teal, cx, zc, 4.4, big ? 3.4 : 3.0);
  if (r.name === 'B') {
    const t = await make('confTable'); put(ctx, t, cx, zc, Math.PI / 2, { collide: 0.04 });
  } else {
    B.parts(conferenceTable(p, big ? 3.4 : 2.8, 1.15), cx, zc, 0, { collide: 0.04 });
  }
  const fac = await models.coralChair();
  const L = r.name === 'B' ? 2.4 : big ? 3.4 : 2.8;
  const n = L > 3 ? 3 : 2;
  for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
    const c = fac();
    const a = -L / 2 + (L * (i + 0.5)) / n, wob = (i - (n - 1) / 2) * 0.14 * side;
    if (r.name === 'B') { c.position.set(cx + side * 0.92, 0, zc + a); c.rotation.y = side * Math.PI / 2 + wob; }
    else { c.position.set(cx + a, 0, zc + side * 0.92); c.rotation.y = (side > 0 ? 0 : Math.PI) + wob; }
    ctx.g.add(c);
  }
  // head of the table, by the door end
  const hc = fac();
  if (r.name === 'B') { hc.position.set(cx, 0, zc - L / 2 - 0.55); hc.rotation.y = Math.PI + 0.2; }
  else { hc.position.set(cx + L / 2 + 0.5, 0, zc); hc.rotation.y = Math.PI / 2 - 0.2; }
  ctx.g.add(hc);
  // table and chairs block; room B's table runs along z, the others along x (head chair at the door end)
  if (r.name === 'B') addCollider(cx - 1.35, cx + 1.35, zc - L / 2 - 0.8, zc + L / 2 + 0.3);
  else addCollider(cx - L / 2 - 0.2, cx + L / 2 + 0.75, zc - 1.35, zc + 1.35);
  // wall screen on the teal wall, blank; teal pendants over the table
  put(ctx, await make('screen'), BACK + 0.12, zc, Math.PI / 2, { y: 1.05, collide: false });
  for (const dx of [-0.75, 0.75]) B.parts(domePendant(p, p.teal, F.H, 2.35, 0.3), cx + dx, zc, 0, { shadow: false });
  // coral credenza along one side, with a plant; planters in the back corners
  const sideZ = r.name === 'A' ? r.z0 + 0.35 : r.z1 - 0.35;
  B.parts(credenza(p, 1.4), cx + 0.6, sideZ, r.name === 'A' ? 0 : Math.PI, { collide: 0.02 });
  B.parts(tuft(p, 0, 0, 0, 2.0, p.teal), cx + 0.9, sideZ, 0, { y: 0.77 });
  await potted(ctx, 'snake', BACK + 0.4, r.name === 'A' ? r.z1 - 0.4 : r.z0 + 0.4, { h: 1.35 });
}

async function office(ctx, o) {
  const { B, p } = ctx;
  const zc = (o.z0 + o.z1) / 2, cx = (HALL.x1 + 12.0) / 2 - 0.1;
  rug(ctx, p.teal, cx, zc, 2.2, 2.0);
  const desk = await make('standDesk'); put(ctx, desk, 11.45, zc, -Math.PI / 2, { collide: 0.03 });
  const c = await make('chair'); c.position.set(10.75, 0, zc + 0.1); c.rotation.y = -Math.PI / 2 + 0.3; ctx.g.add(c);
  B.parts(domePendant(p, p.teal, F.H, 2.6, 0.26), cx, zc, 0, { shadow: false });
  await potted(ctx, 'snake', 11.55, o.z0 + 0.4, { h: 1.2 });
}
