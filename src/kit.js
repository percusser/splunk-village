// Shared building helpers: boxes, colliders, painted canvas textures, Kenney loader.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, toonify } from './style.js';

export const world = {
  colliders: [],      // floor-plane blockers in meters: {minX,maxX,minZ,maxZ} bounds, plus obb or circle (see hits)
  blockers: [],       // meshes the camera can't pass through
  tick: [],           // (dt, walkers) each frame: parts that move (the badge gate wings); walkers = [{x, z}]
};

// Collision (Tyler, 2026-12-02: "far too large"): a blocker stops a body only where its outline on the floor is.
// Every collider keeps its axis-aligned bounds (minX..maxZ) for a quick first test, and may carry a tighter shape:
//   obb    { cx, cz, hx, hz, c, s }   a box turned by an angle (c, s: its cosine and sine), for furniture set at an angle
//   circle { cx, cz, r }              a round footprint, for people
// A plain box (no shape) is tested with rounded corners: a body of radius r touches it where its edge comes within r.
export function addCollider(minX, maxX, minZ, maxZ) {
  const c = { minX, maxX, minZ, maxZ };
  world.colliders.push(c);
  return c;
}
/** A box hx by hz (half sizes, before turning) centered at (cx, cz), turned rot about y (as an object's rotation.y). */
export function addObb(cx, cz, hx, hz, rot = 0) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const ex = Math.abs(c) * hx + Math.abs(s) * hz, ez = Math.abs(s) * hx + Math.abs(c) * hz;
  const col = { minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez };
  if (Math.abs(s) > 1e-4) col.obb = { cx, cz, hx, hz, c, s };
  world.colliders.push(col);
  return col;
}
/** Set a collider to a circle of radius r at (x, z) (people move theirs every frame). */
export function setCircle(col, x, z, r) {
  col.minX = x - r; col.maxX = x + r; col.minZ = z - r; col.maxZ = z + r;
  col.circle = { cx: x, cz: z, r };
  return col;
}
/** Does a round body of radius r at (x, z) overlap collider c? */
export function hits(c, x, z, r = 0) {
  if (x <= c.minX - r || x >= c.maxX + r || z <= c.minZ - r || z >= c.maxZ + r) return false;
  if (c.circle) return Math.hypot(x - c.circle.cx, z - c.circle.cz) < c.circle.r + r;
  let dx, dz;
  if (c.obb) {
    const o = c.obb, px = x - o.cx, pz = z - o.cz;
    // into the box's own axes: undo the turn (rotation.y = a maps local (u, v) to (u c + v s, -u s + v c))
    const u = px * o.c - pz * o.s, v = px * o.s + pz * o.c;
    dx = Math.max(0, Math.abs(u) - o.hx); dz = Math.max(0, Math.abs(v) - o.hz);
  } else {
    dx = Math.max(0, c.minX - x, x - c.maxX); dz = Math.max(0, c.minZ - z, z - c.maxZ);
  }
  return dx * dx + dz * dz < r * r || (dx === 0 && dz === 0);
}
/** Is a body of radius r at (x, z) blocked by any collider in a list (default: all of them)? */
export const blockedAt = (x, z, r = 0, list = world.colliders, skip = null) => list.some((c) => c !== skip && hits(c, x, z, r));

/** A collider fitted to an object's own outline: its bounds measured unturned, then turned with it. */
export function colliderFromObject(obj, pad = 0) {
  obj.updateMatrixWorld(true);
  const rot = obj.rotation.y, wp = obj.getWorldPosition(new THREE.Vector3());
  obj.rotation.y = 0; obj.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(obj);
  obj.rotation.y = rot; obj.updateMatrixWorld(true);
  if (b.isEmpty()) return null;
  // the bounds' center, relative to the object's origin, turns with the object
  const ox = (b.min.x + b.max.x) / 2 - wp.x, oz = (b.min.z + b.max.z) / 2 - wp.z;
  const c = Math.cos(rot), s = Math.sin(rot);
  return addObb(wp.x + ox * c + oz * s, wp.z - ox * s + oz * c, (b.max.x - b.min.x) / 2 + pad, (b.max.z - b.min.z) / 2 + pad, rot);
}

const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
/** Box with its bottom at y. Size w (x), h (y), d (z). */
export function box(parent, w, h, d, mat, x, y, z, { shadow = true, block = false } = {}) {
  const m = new THREE.Mesh(unitBox, typeof mat === 'number' ? toon(mat) : mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = shadow; m.receiveShadow = true;
  parent.add(m);
  if (block) world.blockers.push(m);
  return m;
}

/** Geometry box (for merging): returns a BoxGeometry translated so its bottom center sits at (x,y,z). */
export function gbox(w, h, d, x, y, z, rot) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h / 2, 0);
  if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(rot));
  g.translate(x, y, z);
  return g;
}

/** Merge geometry lists into one mesh per material: parts = [[geoms, material], ...]. */
export function merged(parts) {
  const grp = new THREE.Group();
  for (const [geoms, mat] of parts) {
    if (!geoms.length) continue;
    const norm = geoms.map((g) => (g.index ? g.toNonIndexed() : g));
    norm.forEach((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k); });
    const m = new THREE.Mesh(mergeGeometries(norm), typeof mat === 'number' ? toon(mat) : mat);
    m.castShadow = true; m.receiveShadow = true;
    grp.add(m);
  }
  return grp;
}

// ---------------------------------------------------------------- canvas textures
export function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

const hex = (n) => '#' + n.toString(16).padStart(6, '0');
export { hex };

/** Light oak planks, 2 m x 2 m per tile: 16 cm boards in staggered lengths, each a slightly different tone, with
 * fine grain streaks and dark seams on every side so the boards still read at a distance. */
export function floorTexture(p) {
  const t = canvasTex(2048, 2048, (g, W, H) => {
    const base = p.floor;
    const tones = [0, 0.025, -0.025, 0.045, -0.04, 0.012, -0.012];
    const shade = (k) => {
      const r = (base >> 16) & 255, gg = (base >> 8) & 255, b = base & 255;
      const f = (v) => Math.max(0, Math.min(255, Math.round(v * (1 + k))));
      return `rgb(${f(r)},${f(gg)},${f(b * (1 + k * 0.4) / (1 + k))})`;
    };
    g.fillStyle = hex(base); g.fillRect(0, 0, W, H);
    const rows = 12.5; const rh = H / rows;   // 16 cm boards
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let r = 0; r < Math.ceil(rows); r++) {
      let x = -rnd() * 900;
      while (x < W) {
        const len = 900 + rnd() * 700;
        g.fillStyle = shade(tones[Math.floor(rnd() * tones.length)]);
        g.fillRect(x, r * rh, len, rh);
        // grain: a few long thin streaks along the board
        for (let i = 0; i < 5; i++) {
          g.fillStyle = rnd() < 0.5 ? 'rgba(150,95,45,0.10)' : 'rgba(255,235,200,0.10)';
          g.fillRect(x + rnd() * 80, r * rh + 4 + rnd() * (rh - 10), len * (0.4 + rnd() * 0.5), 2 + rnd() * 3);
        }
        g.fillStyle = 'rgba(95,58,28,0.75)';
        g.fillRect(x, r * rh, 5, rh);
        x += len;
      }
      g.fillStyle = 'rgba(95,58,28,0.6)';
      g.fillRect(0, r * rh, W, 4);
    }
  });
  // tiles across the floor: without repeat wrapping the whole floor clamps to the texture's top edge (one seam row)
  // and reads as flat dark tan with no boards
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 16;
  return t;
}

/** Abstract wall art: diagonal color fields. */
export function artTexture(colors, variant = 0) {
  return canvasTex(512, 768, (g, W, H) => {
    g.fillStyle = hex(colors[0]); g.fillRect(0, 0, W, H);
    const tri = (pts, c) => { g.fillStyle = hex(c); g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H))); g.closePath(); g.fill(); };
    if (variant === 0) {
      tri([[0, 0.45], [1, 0], [1, 1], [0, 1]], colors[1]);
      tri([[0, 1], [1, 0.55], [1, 1]], colors[2]);
      tri([[0, 0], [0.55, 0], [0, 0.45]], colors[3]);
    } else if (variant === 1) {
      tri([[0, 0], [1, 0], [1, 0.25], [0, 0.75]], colors[1]);
      tri([[0, 0.75], [1, 0.25], [1, 1], [0, 1]], colors[2]);
    } else {
      tri([[0.25, 1], [1, 0.1], [1, 1]], colors[1]);
      tri([[0.55, 1], [1, 0.45], [1, 1]], colors[2]);
    }
  });
}

// ---------------------------------------------------------------- GLB loading
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
export { loader };
const glbCache = new Map();
/**
 * Load a GLB once (every later call reuses the same request) and return a clone factory: each call
 * returns a toonified deep clone. `recolor` maps source material names (or '*') to palette colors;
 * textured materials keep their map. Clones share geometry and textures with the loaded scene.
 */
export async function glb(url, recolor) {
  if (!glbCache.has(url)) glbCache.set(url, loader.loadAsync(url));
  const src = (await glbCache.get(url)).scene;
  return () => toonify(src.clone(true), recolor);
}
/** Load a Kenney Furniture Kit piece, recolor it through the palette, return a clone factory. */
export function kenney(name, recolor) {
  return glb(`assets/kenney-furniture/${name}.glb`, recolor);
}

/** Scale an object so its bounding box matches a target size along given axes (others follow uniformly if null). */
export function fitTo(obj, { x, y, z }) {
  const b = new THREE.Box3().setFromObject(obj);
  const s = b.getSize(new THREE.Vector3());
  const sx = x ? x / s.x : null, sy = y ? y / s.y : null, sz = z ? z / s.z : null;
  const u = sx ?? sy ?? sz;
  obj.scale.set(sx ?? u, sy ?? u, sz ?? u);
  // sit on y=0, centered in x/z
  const b2 = new THREE.Box3().setFromObject(obj);
  const c = b2.getCenter(new THREE.Vector3());
  const wrap = new THREE.Group();
  obj.position.set(-c.x, -b2.min.y, -c.z);
  wrap.add(obj);
  return wrap;
}

// ---------------------------------------------------------------- static batching
/**
 * Collects static geometry and merges it into one mesh per material on build(), so a whole floor of walls,
 * frames and furniture parts costs a few draw calls. add() takes any BufferGeometry already placed in world
 * space; box() places a gbox. Options: block (the camera can't pass through it), shadow (casts), layer.
 */
export const UPPER_TOP = 6;   // m, and so is anything that reaches higher than this (the atrium's two-storey glass)
export const UPPER_Y = 4.4;   // m, pieces wholly above this are "the roof level" (see Batch.add)
export class Batch {
  constructor() { this.groups = new Map(); }
  add(geom, mat, { block = false, shadow = true, layer = 0 } = {}) {
    const m = typeof mat === 'number' ? toon(mat) : mat;
    // Pieces that sit wholly above UPPER_Y (ceilings, beams, the mezzanine and what stands on it) merge into their own
    // mesh, tagged userData.upper, so the end screen can lift the roof off. Shadow-only sheets are left alone.
    geom.computeBoundingBox();
    const upper = (geom.boundingBox.min.y >= UPPER_Y || geom.boundingBox.max.y > UPPER_TOP) && m.colorWrite !== false;
    const key = `${m.uuid}|${block}|${shadow}|${layer}|${upper}`;
    if (!this.groups.has(key)) this.groups.set(key, { mat: m, block, shadow, layer, upper, geoms: [] });
    this.groups.get(key).geoms.push(geom);
    return geom;
  }
  /** Box, bottom center at (x, y, z), turned rotY about its own center. collide: pad in meters, or false. */
  box(mat, w, h, d, x, y, z, { rotY = 0, collide = false, ...opt } = {}) {
    const g = gbox(w, h, d, 0, y, 0, rotY ? new THREE.Euler(0, rotY, 0) : undefined);
    g.translate(x, 0, z);
    this.add(g, mat, opt);
    if (collide !== false) addObb(x, z, w / 2 + collide, d / 2 + collide, rotY);
    return g;
  }
  /** Geometry placed with a matrix: put(geom, mat, x, y, z, rotY) */
  put(geom, mat, x, y, z, rotY = 0, opt) {
    const g = geom.clone();
    if (rotY) g.rotateY(rotY);
    g.translate(x, y, z);
    return this.add(g, mat, opt);
  }
  /** Place a coded piece (furniture.js parts list) at (x, z) turned rotY. Returns its world bounds. */
  parts(parts, x, z, rotY = 0, { y = 0, collide = false, ...opt } = {}) {
    const bb = new THREE.Box3(), own = new THREE.Box3();
    for (const [geoms, mat] of parts) {
      for (const g0 of geoms) {
        g0.computeBoundingBox(); own.union(g0.boundingBox);
        const g = g0.clone();
        if (rotY) g.rotateY(rotY);
        g.translate(x, y, z);
        this.add(g, mat, opt);
        g.computeBoundingBox(); bb.union(g.boundingBox);
      }
    }
    if (collide !== false) {
      // the piece's own outline, turned with it (not the square round the turned piece)
      const ox = (own.min.x + own.max.x) / 2, oz = (own.min.z + own.max.z) / 2, c = Math.cos(rotY), s = Math.sin(rotY);
      addObb(x + ox * c + oz * s, z - ox * s + oz * c, (own.max.x - own.min.x) / 2 + collide, (own.max.z - own.min.z) / 2 + collide, rotY);
    }
    return bb;
  }
  build(parent) {
    for (const { mat, block, shadow, layer, upper, geoms } of this.groups.values()) {
      const keepUv = !!mat.map;
      const norm = geoms.map((g) => {
        const n = g.index ? g.toNonIndexed() : g;
        for (const k of Object.keys(n.attributes)) if (!['position', 'normal', ...(keepUv ? ['uv'] : [])].includes(k)) n.deleteAttribute(k);
        return n;
      });
      const mesh = new THREE.Mesh(mergeGeometries(norm), mat);
      mesh.castShadow = shadow; mesh.receiveShadow = true;
      if (layer) mesh.layers.set(layer);
      if (upper) mesh.userData.upper = true;
      parent.add(mesh);
      if (block) world.blockers.push(mesh);
    }
    this.groups.clear();
  }
}

/** Rounded rectangle THREE.Shape, centered on the origin. */
export function roundRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/**
 * Hue-rotate (and optionally re-saturate / brighten) the base-color textures of a loaded GLB, so a textured
 * Hunyuan prop can come in a second palette color: an orange bean bag turned teal. Returns a recolored clone
 * factory like glb(). The new texture is drawn once and shared by every clone.
 */
export async function glbTinted(url, filter) {
  const make = await glb(url);
  const sample = make();
  const swaps = new Map();
  sample.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m.map || swaps.has(m.map)) continue;
      const img = m.map.image;
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d'); ctx.filter = filter; ctx.drawImage(img, 0, 0);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = m.map.colorSpace; t.flipY = m.map.flipY; t.wrapS = m.map.wrapS; t.wrapT = m.map.wrapT; t.anisotropy = 8;
      swaps.set(m.map, t);
    }
  });
  return () => {
    const o = make();
    o.traverse((n) => {
      if (!n.isMesh) return;
      const conv = (m) => (m.map && swaps.has(m.map) ? toon({ color: 0xffffff, map: swaps.get(m.map) }) : m);
      n.material = Array.isArray(n.material) ? n.material.map(conv) : conv(n.material);
    });
    return o;
  };
}
