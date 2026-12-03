// What is outside the Splunk Village's windows. The building stands on the ground: a paved forecourt runs from the
// front doors to a sidewalk and a street, and lawn with trees goes round the other sides. The painted skyline stands
// far behind the trees, with the sky closed above it and the ground running out to its foot, so no window shows
// empty sky below the city or the edge of the painting, however close the learner stands.
// Nobody walks out here: it is only ever seen through the glass. Units: meters. +x east, -z north, the doors face +z.
import * as THREE from 'three';
import { toon, LAYER_NO_INK } from '../../style.js';
import { Batch, canvasTex } from '../../kit.js';

const R = 150;                 // m, how far out the painted skyline stands
const SKY = { tiles: 6, h: 86, y0: -2, top: 'rgb(45,155,249)' };   // the painting goes round 6 times; top: the color of its top row
const C = { lawn: 0x7ab552, lawnShade: 0x548f40, pave: 0xd9d2c4, paveShade: 0xaaa397, asphalt: 0x5a5e68, line: 0xf2efe6,
  curb: 0xbdb6a9, trunk: 0x6f4d36, leaf: 0x63ad46, leafDark: 0x4c9640, planter: 0xb9b2a6, pot: 0x3a3f4b, soil: 0x5b4636, wood: 0xb57f49 };
// heights of the flat ground layers, all under the building's floor at 0
const Y = { lawn: -0.06, shade: -0.05, street: -0.04, pave: -0.03, mark: -0.02 };
const STREET = { z0: 25.4, z1: 33.4 };        // the street runs east-west, south of the forecourt
const COURT = { x: 11, z1: 23 };              // the forecourt: |x| < 11, from the doors at z = 12 out to z = 23

function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

/** Concrete paving slabs, 0.6 m square: the canvas is 2.4 m of ground. */
function paveTexture() {
  return canvasTex(512, 512, (g, W) => {
    const rnd = rng(11), n = 4, s = W / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const k = 214 + Math.round((rnd() - 0.5) * 14);
      g.fillStyle = `rgb(${k + 3},${k - 3},${k - 16})`;
      g.fillRect(i * s, j * s, s, s);
    }
    g.fillStyle = 'rgba(96,90,80,0.55)';
    for (let i = 0; i <= n; i++) { g.fillRect(i * s - 1.5, 0, 3, W); g.fillRect(0, i * s - 1.5, W, 3); }
  }, [1, 1]);
}

/** Mown grass: soft lighter and darker patches. The canvas is 24 m of ground. */
function lawnTexture() {
  return canvasTex(512, 512, (g, W) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, W);
    const rnd = rng(5);
    for (let i = 0; i < 70; i++) {
      const x = rnd() * W, y = rnd() * W, r = 30 + rnd() * 70;
      g.fillStyle = rnd() < 0.5 ? 'rgba(60,110,40,0.10)' : 'rgba(255,255,210,0.10)';
      // drawn nine times so the patches wrap round the canvas edges
      for (const dx of [-W, 0, W]) for (const dy of [-W, 0, W]) { g.beginPath(); g.ellipse(x + dx, y + dy, r, r * 0.6, rnd() * 3, 0, Math.PI * 2); g.fill(); }
    }
  }, [1, 1]);
}

/** A flat piece of ground from (x0, z0) to (x1, z1) at height y. tile: meters of ground one copy of the texture covers. */
function ground(B, mat, x0, z0, x1, z1, y, tile = 0) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
  g.rotateX(-Math.PI / 2);
  g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  if (tile) worldUv(g, tile);
  B.add(g, mat, { shadow: false });
}
function worldUv(g, tile) {
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / tile, pos.getZ(i) / tile);
}

/** A tree at (x, z): a trunk and a crown of three or four rounded masses. k scales it; about 5.5 m tall at k = 1. */
function tree(B, rnd, x, z, k, y = 0) {
  const th = 2.3 * k;
  const trunk = new THREE.CylinderGeometry(0.13 * k, 0.21 * k, th, 7);
  trunk.translate(x, y + th / 2, z);
  B.add(trunk, C.trunk, { shadow: false });
  const n = 3 + (rnd() < 0.5 ? 1 : 0), turn = rnd() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const top = i === n - 1, r = (top ? 1.25 : 1.5) * k * (0.9 + rnd() * 0.25);
    const a = turn + (i / (n - 1 || 1)) * Math.PI * 2, off = top ? 0 : 0.85 * k;
    const blob = new THREE.IcosahedronGeometry(r, 1);
    blob.scale(1, 0.82, 1);
    blob.translate(x + Math.cos(a) * off, y + th + (top ? 2.0 : 0.75 + rnd() * 0.5) * k, z + Math.sin(a) * off);
    B.add(blob, i === 0 ? C.leafDark : C.leaf, { shadow: false });
  }
  return 2.4 * k;   // the crown's reach, for its shadow
}

/** The shadow a tree throws on flat ground: a long round patch on the side away from the sun (the sun is in the north-west). */
function shadowPatch(B, mat, x, z, r, y) {
  const g = new THREE.CircleGeometry(r, 16);
  g.rotateX(-Math.PI / 2);
  g.scale(1.25, 1, 0.85);
  g.rotateY(-0.46);
  g.translate(x + r * 0.55, y, z + r * 0.28);
  B.add(g, mat, { shadow: false });
}

export async function buildOutside(parent, data) {
  const out = new THREE.Group();
  out.name = 'city';   // the end screen hides it: that view shows the floor alone
  parent.add(out);
  const B = new Batch();
  const [x0, z0, x1, z1] = data.floor.box;
  const [d0, d1] = data.floor.frontDoor;
  const rnd = rng(20261202);

  // ---- the skyline, the sky over it, and the ground out to its foot
  const tex = await new THREE.TextureLoader().loadAsync('assets/city.jpg');
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.MirroredRepeatWrapping;
  tex.repeat.set(SKY.tiles, 1);
  const city = new THREE.Mesh(new THREE.CylinderGeometry(R, R, SKY.h, 72, 1, true), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false }));
  city.position.y = SKY.y0 + SKY.h / 2;
  city.rotation.y = Math.PI / SKY.tiles;   // the doors look at the middle of one copy of the painting, not at a join
  city.layers.set(LAYER_NO_INK);
  const cap = new THREE.Mesh(new THREE.CircleGeometry(R, 72).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(SKY.top), fog: false }));
  cap.position.y = SKY.y0 + SKY.h;
  cap.layers.set(LAYER_NO_INK);
  out.add(city, cap);

  const lawn = toon({ color: C.lawn, map: lawnTexture() }), pave = toon({ color: C.pave, map: paveTexture() });
  const disc = new THREE.CircleGeometry(R + 1, 72);
  disc.rotateX(-Math.PI / 2);
  disc.translate(0, Y.lawn, 0);
  worldUv(disc, 24);
  B.add(disc, lawn, { shadow: false });

  // ---- the way in: forecourt, sidewalk, street with a crossing, the far sidewalk
  ground(B, pave, -COURT.x, z1, COURT.x, COURT.z1, Y.pave, 2.4);
  ground(B, pave, -R, COURT.z1, R, STREET.z0 - 0.2, Y.pave, 2.4);
  ground(B, C.asphalt, -R, STREET.z0 - 0.2, R, STREET.z1 + 0.2, Y.street);
  ground(B, pave, -R, STREET.z1 + 0.2, R, STREET.z1 + 2.6, Y.pave, 2.4);
  for (const z of [STREET.z0 - 0.1, STREET.z1 + 0.1]) B.box(C.curb, R * 2, 0.1, 0.2, 0, Y.street, z, { shadow: false });
  const mid = (STREET.z0 + STREET.z1) / 2, cross = 2.4;   // the crossing is 2 x 2.4 m wide, in line with the doors
  for (let x = -R + 6; x < R - 6; x += 7.5) if (Math.abs(x + 1.5) > cross + 3) ground(B, C.line, x, mid - 0.07, x + 3, mid + 0.07, Y.mark);
  for (let z = STREET.z0 + 0.35; z < STREET.z1 - 0.6; z += 1.0) ground(B, C.line, -cross, z, cross, z + 0.5, Y.mark);

  // door planters with a clipped shrub, either side of the doors
  for (const sx of [-1, 1]) {
    const px = (sx < 0 ? d0 : d1) + sx * 1.5, pz = z1 + 1.2;
    B.box(C.pot, 1.0, 0.7, 1.0, px, Y.pave, pz, { shadow: false });
    const shrub = new THREE.IcosahedronGeometry(0.62, 1);
    shrub.translate(px, Y.pave + 0.7 + 0.42, pz);
    B.add(shrub, C.leaf, { shadow: false });
    shadowPatch(B, C.paveShade, px, pz, 0.75, Y.mark);
  }
  // four trees in planters down the forecourt, a bench between each pair
  for (const sx of [-1, 1]) {
    for (const pz of [15.6, 20.4]) {
      const px = sx * 7.2;
      B.box(C.planter, 1.9, 0.5, 1.9, px, Y.pave, pz, { shadow: false });
      B.box(C.soil, 1.6, 0.04, 1.6, px, Y.pave + 0.47, pz, { shadow: false });
      shadowPatch(B, C.paveShade, px, pz, tree(B, rnd, px, pz, 0.95, 0.45), Y.mark);
    }
    const bx = sx * 7.2, bz = 18.0;
    B.box(C.wood, 0.5, 0.08, 1.9, bx, 0.4, bz, { shadow: false });
    for (const o of [-0.7, 0.7]) B.box(C.planter, 0.42, 0.43, 0.14, bx, Y.pave, bz + o, { shadow: false });
  }

  // ---- hedges along the building where there is lawn: 0.8 m high, 1.3 m out, in runs with gaps
  const hedge = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az), along = Math.abs(bx - ax) > Math.abs(bz - az);
    for (let s = 0; s < len - 1; s += 8) {
      const run = Math.min(7, len - s), m = s + run / 2, t = m / len;
      const hx = ax + (bx - ax) * t, hz = az + (bz - az) * t;
      B.box(C.leafDark, along ? run : 0.8, 0.8, along ? 0.8 : run, hx, Y.lawn, hz, { shadow: false });
    }
  };
  hedge(x0 + 0.5, z0 - 1.7, x1 - 0.5, z0 - 1.7);                 // north
  hedge(x0 - 1.7, z0 + 0.5, x0 - 1.7, z1 - 0.5);                 // west
  hedge(x1 + 1.7, z0 + 0.5, x1 + 1.7, z1 - 0.5);                 // east
  hedge(x0 + 0.5, z1 + 1.7, -COURT.x - 0.8, z1 + 1.7);           // south, lounge side
  hedge(COURT.x + 0.8, z1 + 1.7, x1 - 0.5, z1 + 1.7);            // south, cafe side

  // ---- the building's own shadow on the ground: the sun is in the north-west, so it falls to the south and east
  ground(B, C.lawnShade, x1, z0 + 1.4, x1 + 2.7, z1 + 1.4, Y.shade);
  ground(B, C.lawnShade, x0 + 2.7, z1, -COURT.x, z1 + 1.4, Y.shade);
  ground(B, C.lawnShade, COURT.x, z1, x1 + 2.7, z1 + 1.4, Y.shade);
  ground(B, C.paveShade, -COURT.x, z1, COURT.x, z1 + 2.7, Y.mark);

  // ---- street trees along both sidewalks, clear of the forecourt so the doors look out at the street
  for (let x = -138; x <= 138; x += 9.5) {
    const k = 1.0 + rnd() * 0.25;
    shadowPatch(B, C.paveShade, x, STREET.z1 + 1.4, tree(B, rnd, x, STREET.z1 + 1.4, k), Y.mark);
    if (Math.abs(x) > COURT.x + 4) { const k2 = 0.9 + rnd() * 0.25; shadowPatch(B, C.paveShade, x + 4, COURT.z1 + 1.1, tree(B, rnd, x + 4, COURT.z1 + 1.1, k2), Y.mark); }
  }

  // ---- trees on the lawn: loose near the building, thick far out where they meet the painted tree line
  const blocked = (x, z, pad) => (x > x0 - pad && x < x1 + pad && z > z0 - pad && z < z1 + pad)   // the building and its hedges
    || (z > COURT.z1 - 3 && z < STREET.z1 + 5)                                                     // sidewalks and the street
    || (Math.abs(x) < COURT.x + 3 && z > z1 - 1 && z < COURT.z1);                                  // the forecourt
  const placed = [];
  const scatter = (count, rMin, rMax, kMin, kMax, gap) => {
    for (let i = 0, tries = 0; i < count && tries < count * 40; tries++) {
      const a = rnd() * Math.PI * 2, d = rMin + rnd() * (rMax - rMin), x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (blocked(x, z, 6) || placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < gap)) continue;
      placed.push([x, z]); i++;
      shadowPatch(B, C.lawnShade, x, z, tree(B, rnd, x, z, kMin + rnd() * (kMax - kMin)), Y.shade);
    }
  };
  scatter(46, 24, 60, 0.85, 1.25, 7);
  scatter(70, 60, 105, 1.0, 1.45, 6);
  scatter(150, 105, R - 3, 1.25, 1.7, 4.5);

  B.build(out);
  // seen through the glass only: nothing out here takes part in the building's shadow map
  out.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  return out;
}
