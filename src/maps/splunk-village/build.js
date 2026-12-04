// Builds the Splunk Village floor from data.js: the floor, each enclosed room's
// solid walls and glass front with its door, each open area's floor patch, a hanging sign with the room's name at
// every way in, and the short walls that set the lounge and the cafe off from the open office.
// Room dressing (furniture, wall color, lighting) is added per room. Units: meters. +x east, -z north.
import * as THREE from 'three';
import { toon } from '../../style.js';
import { Batch, floorTexture, canvasTex, hex } from '../../kit.js';
import { wall, glassWall } from '../splunk-office/shell.js';
import { dressVillage, H } from './dress.js';

export const SUN = new THREE.Vector3(-0.6, 0.8, -0.3).normalize();
export { H };
const SIGN_Y = 2.55;           // m, bottom of a hanging sign: people walk under it
const SIGN_H = 0.46, SIGN_T = 0.06, SIGN_PX = 400;   // board height and thickness in m; texture pixels per meter

/** A hanging sign with a name on both faces, its middle at (x, z). across: the board runs east-west and is read
 * from the north and the south; otherwise it runs north-south. The board is as wide as its text needs. */
function hangSign(B, p, text, x, z, across) {
  const ph = Math.round(SIGN_H * SIGN_PX), font = `600 ${Math.round(ph * 0.5)}px Lexend, sans-serif`, pad = Math.round(ph * 0.42);
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = font;
  const pw = Math.ceil(probe.measureText(text).width) + pad * 2;
  const tex = canvasTex(pw, ph, (g) => {
    g.fillStyle = hex(p.frame); g.fillRect(0, 0, pw, ph);
    g.font = font; g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, pw / 2, ph * 0.5);
  });
  const w = pw / SIGN_PX, y = SIGN_Y + SIGN_H / 2;
  // B.box takes the bottom height, not the middle: the board and the rods start at their bottoms
  B.box(p.frame, across ? w : SIGN_T, SIGN_H, across ? SIGN_T : w, x, SIGN_Y, z, { shadow: false });
  const mat = toon({ color: 0xffffff, map: tex, emissive: 0.6 });
  for (const s of [1, -1]) {
    const face = new THREE.PlaneGeometry(w, SIGN_H);
    face.rotateY(across ? (s > 0 ? 0 : Math.PI) : s * Math.PI / 2);
    const o = s * (SIGN_T / 2 + 0.004);
    face.translate(x + (across ? 0 : o), y, z + (across ? o : 0));
    B.add(face, mat, { shadow: false });
  }
  const top = SIGN_Y + SIGN_H, off = w / 2 - 0.18;
  for (const o of [-off, off]) B.box(p.frame, 0.015, H - top, 0.015, x + (across ? o : 0), top, z + (across ? 0 : o), { shadow: false });
}

export async function buildVillage(scene, p, data, pack) {
  const g = new THREE.Group();
  g.name = 'splunk-village';
  scene.add(g);
  const B = new Batch(), G = new Batch();
  const f = data.floor;
  const [x0, z0, x1, z1] = f.box;

  // ---- floor
  const ft = floorTexture(p);
  ft.repeat.set((x1 - x0) / 2, (z1 - z0) / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), toon({ color: 0xffffff, map: ft }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
  floor.receiveShadow = true;
  g.add(floor);

  // ---- rooms. The name on a room's sign is the pack's name for it: a room the pack does not name has no sign.
  await document.fonts?.load('600 96px Lexend');
  const named = (id) => pack?.rooms?.[id]?.name;
  const OUT = 0.45;            // m, an enclosed room's sign hangs this far out from its door, over the corridor
  const onEdge = (a, b, c, e) => (a === c && (a === x0 || a === x1)) || (b === e && (b === z0 || b === z1));
  for (const [id, r] of Object.entries(data.rooms)) {
    const [rx0, rz0, rx1, rz1] = r.box;
    if (r.door) {
      // enclosed: solid side and back walls, a glass front with the door. Walls on the building's edge are the outer wall.
      const { side, at, width } = r.door;
      const d = [at - width / 2, at + width / 2];
      const edges = { n: [rx0, rz0, rx1, rz0], s: [rx0, rz1, rx1, rz1], w: [rx0, rz0, rx0, rz1], e: [rx1, rz0, rx1, rz1] };
      for (const [k, [a, b, c, e]] of Object.entries(edges)) {
        if (k === side) glassWall(B, G, p, a, b, c, e, { h: H, door: d, head: 0.5 });
        else if (!onEdge(a, b, c, e)) wall(B, p.wallAlt, a, b, c, e, { h: H, t: 0.16 });
      }
      if (named(id)) {
        const [sx, sz] = side === 'n' ? [at, rz0 - OUT] : side === 's' ? [at, rz1 + OUT] : side === 'w' ? [rx0 - OUT, at] : [rx1 + OUT, at];
        hangSign(B, p, named(id), sx, sz, side === 'n' || side === 's');
      }
    } else if (id !== 'lobby') {
      // open area: a floor patch the size of the area, and its sign over the middle. No walls: the player walks
      // straight in.
      // the patch is its top face only, 8 mm over the floor and under any rug: a box's thin sides drew as a dotted line
      const patch = new THREE.PlaneGeometry(rx1 - rx0, rz1 - rz0);
      patch.rotateX(-Math.PI / 2); patch.translate((rx0 + rx1) / 2, 0.008, (rz0 + rz1) / 2);
      B.add(patch, p.rug ?? 0xd8cbb4, { shadow: false });
      // its sign hangs over the middle of the area (Tyler, 2026-12-04), facing the side people come in from
      const side = r.face;
      if (named(id)) hangSign(B, p, named(id), (rx0 + rx1) / 2, (rz0 + rz1) / 2, side === 'n' || side === 's');
    }
  }

  // ---- lounge and cafe: a short wall on the open office side, open toward the lobby
  for (const a of f.areas) {
    const [ax0, az0, ax1] = a.box;
    const half = (ax1 - ax0) * 0.6;
    if (ax0 === x0) wall(B, p.wallAlt, ax0, az0, ax0 + half, az0, { h: H, t: 0.16 });
    else wall(B, p.wallAlt, ax1 - half, az0, ax1, az0, { h: H, t: 0.16 });
    // its sign hangs over the edge it shares with the lobby
    if (a.label) hangSign(B, p, a.label, ax0 === x0 ? ax1 : ax0, f.statue[1], false);
  }

  await dressVillage({ g, B, G, p }, data);
  B.build(g);
  G.build(g);
  return g;
}
