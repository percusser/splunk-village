// Helpers every zone uses: placing loaded models with colliders, potted plants in teal planters, rugs,
// textured wall panels, and one shared cache of model factories at real-world sizes.
import * as THREE from 'three';
import { toon } from '../../../style.js';
import { glb, glbTinted, fitTo, colliderFromObject, addCollider } from '../../../kit.js';
import { plant, sofa, taskChairs, CORAL_CHAIR_URL } from '../props.js';
import { planterBox, cyl } from '../furniture.js';

const cache = {};
const once = (k, fn) => (cache[k] ??= fn());
const H = 'assets/hunyuan/props/web/', P = 'assets/procedural/';

/** Clone factories, each returning an object sized in meters, feet on the floor, centered, front facing +z. */
export const models = {
  sofaCoral: () => once('sofaCoral', async () => { const f = await glbTinted(H + 'sofa_a.glb', 'hue-rotate(-12deg) saturate(0.85) brightness(1.05)'); return () => fitTo(f(), { x: 2.0 }); }),
  sofa: () => once('sofa', async () => () => sofa()),
  armTeal: () => once('armTeal', async () => { const f = await glb(H + 'armchair_a.glb'); return () => fitTo(f(), { x: 0.8 }); }),
  armCoral: () => once('armCoral', async () => { const f = await glbTinted(H + 'armchair_a.glb', 'hue-rotate(178deg) saturate(1.1) brightness(1.08)'); return () => fitTo(f(), { x: 0.8 }); }),
  beanCoral: () => once('beanCoral', async () => { const f = await glbTinted(H + 'bean_bag_a.glb', 'hue-rotate(-12deg) saturate(0.85)'); return () => fitTo(f(), { x: 1.0 }); }),
  beanTeal: () => once('beanTeal', async () => { const f = await glbTinted(H + 'bean_bag_a.glb', 'hue-rotate(168deg) saturate(0.75) brightness(0.95)'); return () => fitTo(f(), { x: 1.05 }); }),
  reception: () => once('reception', async () => { const f = await glb(H + 'reception_desk_a.glb'); return () => fitTo(f(), { y: 1.1 }); }),
  kiosk: () => once('kiosk', async () => { const f = await glb(H + 'welcome_kiosk_b.glb'); return () => fitTo(f(), { y: 1.5 }); }),
  gate: () => once('gate', async () => { const f = await glb(H + 'badge_gate_a.glb'); return () => fitTo(f(), { y: 1.0 }); }),
  printer: () => once('printer', async () => { const f = await glb(H + 'printer_a.glb'); return () => fitTo(f(), { y: 1.1 }); }),
  fridge: () => once('fridge', async () => { const f = await glb(H + 'vending_fridge_b.glb'); return () => fitTo(f(), { y: 1.95 }); }),
  cooler: () => once('cooler', async () => { const f = await glb(H + 'water_cooler_a.glb'); return () => fitTo(f(), { y: 1.3 }); }),
  espresso: () => once('espresso', async () => { const f = await glb(H + 'espresso_machine_a.glb'); return () => fitTo(f(), { x: 0.72 }); }),
  sink: () => once('sink', async () => { const f = await glb(H + 'kitchen_counter_b.glb'); return () => fitTo(f(), { z: 0.72 }); }),
  lockersTeal: () => once('lockersTeal', async () => { const f = await glb(P + 'lockers.glb'); return () => fitTo(f(), { x: 1.852 }); }),
  lockersCoral: () => once('lockersCoral', async () => { const f = await glb(P + 'lockers.glb', { locker_door: 0xe8735d, locker_vent: 0xc95a48 }); return () => fitTo(f(), { x: 1.852 }); }),
  bookshelf: () => once('bookshelf', async () => { const f = await glb(P + 'bookshelf.glb', { wood_medium: 0xd8ac74, wood_back: 0xc9a06c }); return () => fitTo(f(), { x: 0.92 }); }),
  screen: () => once('screen', async () => { const f = await glb(P + 'wall_screen.glb'); return () => fitTo(f(), { x: 1.9 }); }),
  confTable: () => once('confTable', async () => { const f = await glb(P + 'conference_table.glb'); return () => fitTo(f(), { x: 2.4 }); }),
  coffeeTable: () => once('coffeeTable', async () => { const f = await glb(P + 'coffee_table.glb'); return () => fitTo(f(), { x: 1.1 }); }),
  swag: () => once('swag', async () => { const f = await glb(P + 'swag_shelf.glb'); return () => fitTo(f(), { x: 1.17 }); }),
  pedestal: () => once('pedestal', async () => { const f = await glb(P + 'statue_pedestal.glb'); return () => fitTo(f(), { y: 1.0 }); }),
  buttercup: () => once('buttercup', async () => { const f = await glb('assets/hunyuan/buttercup/web/buttercup.glb'); return () => fitTo(f(), { y: 0.55 }); }),
  bins: () => once('bins', async () => { const f = await glb(P + 'trash_bins.glb'); return () => fitTo(f(), { x: 1.1 }); }),
  whiteboard: () => once('whiteboard', async () => { const f = await glb(P + 'whiteboard_wheels.glb'); return () => fitTo(f(), { x: 1.476 }); }),
  standDesk: () => once('standDesk', async () => { const f = await glb(P + 'standing_desk.glb'); return () => fitTo(f(), { x: 1.4 }); }),
  monitor: () => once('monitor', async () => { const f = await glb(P + 'desk_monitor.glb'); return () => fitTo(f(), { x: 0.545 }); }),
  keyboard: () => once('keyboard', async () => { const f = await glb(P + 'desk_keyboard.glb'); return () => fitTo(f(), { x: 0.43 }); }),
  laptop: () => once('laptop', async () => { const f = await glb(P + 'laptop.glb'); return () => fitTo(f(), { x: 0.313 }); }),
  chair: () => once('chair', () => taskChairs()),
  coralChair: () => once('coralChair', () => taskChairs(CORAL_CHAIR_URL)),
};
/** Build one model: `await make('sofaCoral')`. */
export async function make(name) { return (await models[name]())(); }

/** Add an object at (x, z) turned rot; collide = pad in meters around its bounds, or false. */
export function put(ctx, obj, x, z, rot = 0, { y = 0, collide = 0.03 } = {}) {
  obj.position.set(x, y, z);
  obj.rotation.y = rot;
  ctx.g.add(obj);
  if (collide !== false) colliderFromObject(obj, collide);
  return obj;
}

// how deep each Hunyuan plant's own pot is, as a share of the model's height, so it sinks out of sight in a planter
const POT = { snake: 0.27, fiddle: 0.17, monstera: 0.24 };
/** A plant set into a tall square teal planter: total height `h` above the floor. */
export async function potted(ctx, kind, x, z, { h = 1.3, box = 0.46, boxH = 0.62, color, rot = 0 } = {}) {
  const ph = (h - boxH) / (1 - POT[kind] * 0.92);
  const pl = await plant(kind, ph);
  pl.position.set(x, boxH - POT[kind] * ph * 0.92, z);
  pl.rotation.y = rot + x * 1.3 + z * 0.7;
  ctx.g.add(pl);
  ctx.B.parts(planterBox(ctx.p, box, boxH, color ?? ctx.p.teal), x, z, rot, { collide: 0.04 });
}
/** Plant in its own pot (no planter). */
export async function plantAt(ctx, kind, x, z, h) {
  const pl = await plant(kind, h); pl.position.set(x, 0, z); pl.rotation.y = x * 1.7 + z; ctx.g.add(pl);
  const r = pl.userData.pot + 0.05; addCollider(x - r, x + r, z - r, z + r);
  return pl;
}

/** Flat rug (rectangle w x d, or round when d is omitted and round = true). Rugs never block walking. */
// A rug is its top face only, 14 mm over the floor. With sides it had a 1-pixel edge that the outline pass drew as a
// broken, dotted line.
export const RUG_Y = 0.014;
export function rug(ctx, color, x, z, w, d, rot = 0) {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2); g.rotateY(rot); g.translate(x, RUG_Y, z);
  ctx.B.add(g, color, { shadow: false });
}
export function roundRug(ctx, color, x, z, r) {
  const g = new THREE.CircleGeometry(r, 48);
  g.rotateX(-Math.PI / 2); g.translate(x, RUG_Y, z);
  ctx.B.add(g, color, { shadow: false });
}

/** A textured flat panel (wall graphic, art) facing direction rotY (0 = facing +z), centered at (x, y, z). */
export function panel(ctx, tex, w, h, x, y, z, rotY = 0, { emissive = 0 } = {}) {
  const g = new THREE.PlaneGeometry(w, h);
  g.rotateY(rotY);
  g.translate(x, y, z);
  ctx.B.add(g, toon({ color: 0xffffff, map: tex, emissive }), { shadow: false });
}
