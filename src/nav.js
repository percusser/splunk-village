// Click to walk: a path across the floor from the player to a clicked spot, around furniture and walls.
//
// The floor is cut into CELL-sized squares. A square is open when a body of the player's radius fits there against
// every fixed collider (people move, so they are left out: the walk slides past them like any other step). The grid is
// built once, on the first click, from the colliders the map and furniture left in world.colliders.
// A* finds the squares; the path is then pulled tight (a corner is dropped when the line past it stays open), so the
// player walks straight lines between the real turns, not a staircase.
// A square is roomy when a body with ROOM more around it still fits. The way keeps to roomy squares where there are
// any (the middle of a doorway, not its frame; the aisle, not the gap behind a chair): a body that brushes a wall
// leaves the camera behind it no space, and nobody walks a building that way.
import { world, hits } from './kit.js';

const CELL = 0.2;
const ROOM = 0.4;        // m of space a way keeps from walls and furniture where it can
const TIGHT = 3;         // a step on a square without that space counts this many times its length

export function createNav(radius) {
  let grid = null;

  function build() {
    const fixed = world.colliders.filter((c) => !c.person);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const c of fixed) { x0 = Math.min(x0, c.minX); z0 = Math.min(z0, c.minZ); x1 = Math.max(x1, c.maxX); z1 = Math.max(z1, c.maxZ); }
    x0 = Math.max(x0, -60); z0 = Math.max(z0, -60); x1 = Math.min(x1, 60); z1 = Math.min(z1, 60);
    const w = Math.ceil((x1 - x0) / CELL) + 1, h = Math.ceil((z1 - z0) / CELL) + 1;
    const open = new Uint8Array(w * h), roomy = new Uint8Array(w * h);
    // bucket the colliders by column band so each square tests only the ones near it
    const band = 2, bands = Math.ceil(w * CELL / band) + 1, byBand = Array.from({ length: bands }, () => []);
    for (const c of fixed) {
      const b0 = Math.max(0, Math.floor((c.minX - radius - ROOM - x0) / band)), b1 = Math.min(bands - 1, Math.floor((c.maxX + radius + ROOM - x0) / band));
      for (let b = b0; b <= b1; b++) byBand[b].push(c);
    }
    for (let i = 0; i < w; i++) {
      const x = x0 + i * CELL, list = byBand[Math.floor((x - x0) / band)];
      for (let j = 0; j < h; j++) {
        const z = z0 + j * CELL;
        let free = true, room = true;
        for (const c of list) {
          if (room && hits(c, x, z, radius + ROOM)) room = false;
          if (!room && hits(c, x, z, radius)) { free = false; break; }
        }
        open[j * w + i] = free ? 1 : 0; roomy[j * w + i] = free && room ? 1 : 0;
      }
    }
    grid = { x0, z0, w, h, open, roomy, fixed };
  }

  const cellOf = (x, z) => [Math.round((x - grid.x0) / CELL), Math.round((z - grid.z0) / CELL)];
  const isOpen = (i, j) => i >= 0 && j >= 0 && i < grid.w && j < grid.h && grid.open[j * grid.w + i] === 1;
  const isRoomy = (i, j) => grid.roomy[j * grid.w + i] === 1;
  const posOf = (i, j) => ({ x: grid.x0 + i * CELL, z: grid.z0 + j * CELL });

  // the open square nearest (i, j), searched in growing rings
  function nearestOpen(i, j, max = 15) {
    if (isOpen(i, j)) return [i, j];
    for (let r = 1; r <= max; r++) {
      let best = null, bd = Infinity;
      for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r || !isOpen(i + di, j + dj)) continue;
        const d = di * di + dj * dj; if (d < bd) { bd = d; best = [i + di, j + dj]; }
      }
      if (best) return best;
    }
    return null;
  }

  // How many meters of a straight line between two points run close to a wall, or -1 when it leaves the open squares.
  function tightOn(a, b) {
    const len = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(len / (CELL * 0.5));
    let tight = 0;
    for (let k = 1; k < n; k++) {
      const t = k / n, [i, j] = cellOf(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
      if (!isOpen(i, j)) return -1;
      if (!isRoomy(i, j)) tight += len / n;
    }
    return tight;
  }

  /** Points to walk through from (sx, sz) to as near (tx, tz) as the floor allows, or null when there is no way. */
  function path(sx, sz, tx, tz) {
    if (!grid) build();
    const s = nearestOpen(...cellOf(sx, sz), 4), t = nearestOpen(...cellOf(tx, tz));
    if (!s || !t) return null;
    const { w } = grid, N = grid.w * grid.h;
    const key = (i, j) => j * w + i;
    const g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    const heap = [];   // [f, key], a binary heap
    const push = (f, k) => { heap.push([f, k]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const hd = (i, j) => { const dx = Math.abs(i - t[0]), dz = Math.abs(j - t[1]); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    const sk = key(...s), tk = key(...t);
    g[sk] = 0; push(hd(...s), sk);
    let found = false, expanded = 0;
    while (heap.length) {
      const [, k] = pop(); if (done[k]) continue; done[k] = 1;
      if (k === tk) { found = true; break; }
      if (++expanded > 60000) break;
      const i = k % w, j = (k - i) / w;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj; if (!isOpen(ni, nj)) continue;
        if (di && dj && (!isOpen(i + di, j) || !isOpen(i, j + dj))) continue;   // no cutting a corner
        const nk = key(ni, nj), ng = g[k] + (di && dj ? 1.414 : 1) * (isRoomy(ni, nj) ? 1 : TIGHT);
        if (ng < g[nk]) { g[nk] = ng; from[nk] = k; push(ng + hd(ni, nj), nk); }
      }
    }
    if (!found) return null;
    const cells = [];
    for (let k = tk; k !== -1; k = from[k]) { const c = posOf(k % w, (k - (k % w)) / w); c.tight = grid.roomy[k] ? 0 : 1; cells.push(c); }
    cells.reverse();
    // meters close to a wall along the squares up to each one
    const close = [0];
    for (let k = 1; k < cells.length; k++) close.push(close[k - 1] + (cells[k].tight ? Math.hypot(cells[k].x - cells[k - 1].x, cells[k].z - cells[k - 1].z) : 0));
    // the real goal when it is open, else the nearest open square
    const end = isOpen(...cellOf(tx, tz)) ? { x: tx, z: tz } : cells[cells.length - 1];
    cells[cells.length - 1] = end;
    // pull tight: a straight line replaces the squares between when it stays open and runs no closer to the walls
    // than they did
    const out = [];
    let a = { x: sx, z: sz }, k = 0;
    while (k < cells.length - 1) {
      let far = k + 1;
      for (let m = cells.length - 1; m > k + 1; m--) { const t = tightOn(a, cells[m]); if (t >= 0 && t <= close[m] - close[k] + CELL) { far = m; break; } }
      out.push(cells[far]); a = cells[far]; k = far;
    }
    if (!out.length) out.push(end);
    return out;
  }

  return { path, rebuild: () => { grid = null; }, get grid() { return grid; } };
}
