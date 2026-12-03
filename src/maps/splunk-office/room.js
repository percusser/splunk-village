// The office: one 40 x 30 m floor, built zone by zone. Units: meters. +x east, -z north (the north windows).
//   lobby (north-west, double height) | open plan (north) | hallway nook | lounge (north-east)
//   cafe (south-west)                 | meeting rooms + hallway + offices | south-east desks
import * as THREE from 'three';
import { Batch } from '../../kit.js';
import { buildShell, sunMask, F } from './shell.js';
import { buildLobby } from './zones/lobby.js';
import { buildOpenPlan } from './zones/openplan.js';
import { buildMeeting } from './zones/meeting.js';
import { buildLounge } from './zones/lounge.js';
import { buildCafe } from './zones/cafe.js';

export const ROOM = { minX: F.minX, maxX: F.maxX, minZ: F.minZ, maxZ: F.maxZ, H: F.H };

export async function buildOffice(scene, p) {
  p = { ...p, deskTop: 0xe0b27a };   // oak desk tops, as in the open plan frame
  const g = new THREE.Group();
  scene.add(g);
  // B: every static opaque piece, merged per material at the end; G: glass, merged the same way
  const B = new Batch(), G = new Batch();
  const ctx = { g, B, G, p };
  await buildShell(g, B, G, p);
  await buildLobby(ctx);
  await buildOpenPlan(ctx);
  await buildMeeting(ctx);
  await buildLounge(ctx);
  await buildCafe(ctx);
  // sun patches past the reach of the windows: [x, z, panes across, panes along] where each lands on the floor
  sunMask(g, [
    [1.5, -8.9, 3, 2], [-2.6, -4.3, 3, 2],                       // open plan
    [2.0, -1.2, 3, 2], [2.0, 3.6, 3, 2], [2.0, 10.8, 3, 2],      // meeting rooms A, B, C
    [7.0, -2.4, 2, 2], [7.0, 1.6, 3, 2], [7.0, 6.0, 3, 2], [7.0, 10.0, 2, 2],   // hallway
    [10.0, -6.6, 3, 2], [14.8, -8.8, 3, 2],                      // lounge
    [-4.2, 10.6, 3, 2], [-3.6, 6.4, 3, 2], [-4.4, 2.4, 3, 2],    // cafe
    [15.0, 3.8, 3, 2], [15.6, 12.0, 3, 2],                       // south-east desks
  ]);
  B.build(g);
  G.build(g);
  return g;
}
