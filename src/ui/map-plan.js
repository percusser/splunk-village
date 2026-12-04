// What the map screen draws over its view of the building from straight above: each room's name and status and the
// marker where the learner stands, as SVG from the map's own room data (src/maps/<map>/data.js), so they always match
// the building. No three.js. Units in the SVG are meters, the same as data.js; the map screen lays the SVG over the
// floor on screen (src/ui/map.js). Without `real`, it also draws the floor plan itself (the first mockup).
//
// drawPlan(map, { names, state, player, real }) returns an SVG string:
//   names   room id -> the name the learner reads (from the pack); rooms with no name are drawn but not labeled
//   state   room id -> 'todo' | 'done' (checked off)
//   player  { x, z, heading } or null; heading 0 faces -z (north, up on the plan)
//   real    true over the real view: no drawn floor, walls or doors, and every name on a dark plate
// Status never rests on color: a room not entered has a dashed outline (and is dimmed), an entered room is clear, and
// a checked room adds a check mark under its name (the key calls it "Checked off"). In the drawn plan an enclosed room also has walls around it
// with a gap for its door; an open area (and the lobby) has none.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Split a name over two lines when it is long, at the space nearest the middle. */
function lines(name, narrow = false) {
  if ((name.length <= 11 && !narrow) || !name.includes(' ')) return [name];
  const mid = name.length / 2;
  let best = -1;
  for (let i = 0; i < name.length; i++) if (name[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return [name.slice(0, best), name.slice(best + 1)];
}

const CHECK = 'M-0.42 0.02l0.28 0.28 0.56-0.62';
const YOU = 0.6;    // m, the radius of the marker where the learner stands (1.05 was "way too large", Tyler 2026-12-04)

export function drawPlan(map, { names = {}, state = {}, player = null, real = false } = {}) {
  const f = map.floor;
  const [x0, z0, x1, z1] = f.box;
  const pad = 0.6;
  const out = [];
  out.push(`<svg class="plan${real ? ' real' : ''}" viewBox="${x0 - pad} ${z0 - pad} ${x1 - x0 + pad * 2} ${z1 - z0 + pad * 2}" role="img" aria-label="Floor plan">`);
  out.push(`<defs><linearGradient id="plan-grad" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#ff007f"/><stop offset="1" stop-color="#ff9000"/></linearGradient></defs>`);
  // the building's floor (all of it walkable), the lounge and cafe, and the front doors as a gap in the outer wall
  if (!real) out.push(`<rect class="shell" x="${x0}" y="${z0}" width="${x1 - x0}" height="${z1 - z0}"/>`);
  for (const a of f.areas ?? []) {
    const [ax0, az0, ax1, az1] = a.box;
    if (!real) out.push(`<rect class="area" x="${ax0}" y="${az0}" width="${ax1 - ax0}" height="${az1 - az0}"/>`);
    out.push(`<text class="area-name" x="${(ax0 + ax1) / 2}" y="${(az0 + az1) / 2}" text-anchor="middle" dominant-baseline="middle">${esc(a.label)}</text>`);
  }
  if (f.frontDoor && !real) {
    const [d0, d1] = f.frontDoor;
    out.push(`<rect class="front-door" x="${d0}" y="${z1 - 0.3}" width="${d1 - d0}" height="0.6"/>`);
  }
  const under = [], over = [];   // room names, drawn under the You marker or over it
  let covered = null;            // top and bottom of a name drawn over the marker
  const spots = [];   // where each room's name sits, so the You tag can keep off it
  let n = 0;
  for (const [id, r] of Object.entries(map.rooms)) {
    const [rx0, rz0, rx1, rz1] = r.box;
    const cx = (rx0 + rx1) / 2, cz = (rz0 + rz1) / 2;
    const st = state[id] ?? 'todo';
    if (real) {
      // over the real view: a room still to do is outlined in the brand gradient; a done one is dimmed (and its name
      // carries a check mark)
      out.push(`<rect class="room ${st}" x="${rx0}" y="${rz0}" width="${rx1 - rx0}" height="${rz1 - rz0}" rx="0.2"/>`);
    } else if (r.door) {
      // an enclosed room: its walls, then its status fill a hair inside, then the door as a gap in the wall
      out.push(`<rect class="walls" x="${rx0}" y="${rz0}" width="${rx1 - rx0}" height="${rz1 - rz0}"/>`);
      const g = 0.32;
      out.push(`<rect class="room ${st}" x="${rx0 + g}" y="${rz0 + g}" width="${rx1 - rx0 - g * 2}" height="${rz1 - rz0 - g * 2}" rx="0.15"/>`);
      const { side, at, width } = r.door;
      const d = width / 2, t = 0.6;
      const door = side === 'n' ? [at - d, rz0 - t / 2, width, t] : side === 's' ? [at - d, rz1 - t / 2, width, t]
        : side === 'w' ? [rx0 - t / 2, at - d, t, width] : [rx1 - t / 2, at - d, t, width];
      out.push(`<rect class="door" x="${door[0]}" y="${door[1]}" width="${door[2]}" height="${door[3]}"/>`);
    } else {
      // an open area (or the lobby): no walls, only its outline on the floor
      out.push(`<rect class="room open ${st}" x="${rx0}" y="${rz0}" width="${rx1 - rx0}" height="${rz1 - rz0}" rx="0.4"/>`);
    }
    const name = names[id];
    if (!name) continue;
    n += 1;
    // the room's number, shown instead of its name where the screen is too small for names (CSS picks one)
    // It keeps clear of the You marker standing on it, above, below or beside, where the room has the space. In a
    // room too small for both, the number goes on top with the marker showing behind it; with the marker right on it,
    // the number is left out (the room list beside the plan says which room the learner is in).
    const NR = 1.45, gap = YOU + NR + 0.2;
    let nx = cx, nz = cz, nums = under;
    const off = player ? Math.hypot(player.x - cx, player.z - cz) : Infinity;
    if (off < YOU + NR) {
      const fits = (x, z) => x - NR >= rx0 + 0.15 && x + NR <= rx1 - 0.15 && z - NR >= rz0 + 0.15 && z + NR <= rz1 - 0.15;
      const tries = [[cx, player.z - gap], [cx, player.z + gap], [player.x - gap, cz], [player.x + gap, cz]]
        .filter(([x, z]) => fits(x, z)).sort((p, q) => Math.hypot(p[0] - cx, p[1] - cz) - Math.hypot(q[0] - cx, q[1] - cz));
      if (tries.length) [nx, nz] = tries[0];
      else nums = off >= NR ? over : null;
    }
    nums?.push(`<g class="num" transform="translate(${nx} ${nz})"><circle r="1.45"/><text text-anchor="middle" dominant-baseline="central">${n}</text></g>`);
    // a narrow room splits its name sooner and shrinks its label to fit between its walls
    const rw = rx1 - rx0;
    const ls = lines(name, rw < 6);
    // over the real view every name is the same size, a little smaller, so more of the room shows around its plate
    const fit = real ? 0.84 : Math.min(1, (rw - 0.9) / 4.3);
    const lh = 0.95;
    const done = st === 'done';
    const top = cz - ((ls.length - 1) * lh) / 2 - (done ? 0.75 : 0);
    // The name (and its check mark) moves up or down inside its room to keep clear of the You marker standing on it.
    // Where the room is too small for that, the name is drawn over the marker with a dark edge, so it still reads.
    const hw = 1.9 * fit;
    let b0 = cz + (top - 0.5 - cz) * fit, b1 = cz + (top + (ls.length - 1) * lh + (done ? 1.93 : 0.5) - cz) * fit, dz = 0;
    let labels = under;
    if (player && Math.abs(player.x - cx) < hw + YOU && player.z + YOU > b0 && player.z - YOU < b1) {
      const up = player.z - YOU - 0.25 - b1, down = player.z + YOU + 0.25 - b0;
      const okUp = b0 + up >= rz0 + 0.35, okDown = b1 + down <= rz1 - 0.35;
      dz = okUp && (!okDown || -up <= down) ? up : okDown ? down : 0;
      b0 += dz; b1 += dz;
      if (!dz) { labels = over; covered = [b0, b1]; }
    }
    spots.push([cx, (b0 + b1) / 2, hw, (b1 - b0) / 2]);
    labels.push(`<g${labels === over ? ' class="over"' : ''} transform="translate(${cx} ${cz + dz}) scale(${fit.toFixed(3)}) translate(${-cx} ${-cz})">`);
    if (real) {
      // the plate behind the name (and its check mark), so the letters read over anything in the room
      const pw = Math.max(...ls.map((l) => l.length)) * 0.25 + 0.5;
      labels.push(`<rect class="plate" x="${cx - pw}" y="${top - 0.66}" width="${pw * 2}" height="${(ls.length - 1) * lh + (done ? 2.6 : 1.32)}" rx="0.4"/>`);
    }
    const tl = ls.map((l, i) => `<tspan x="${cx}" y="${top + i * lh}">${esc(l)}</tspan>`).join('');
    labels.push(`<text class="name ${st}" text-anchor="middle" dominant-baseline="middle">${tl}</text>`);
    if (done) {
      const by = top + (ls.length - 1) * lh + 1.35;
      labels.push(`<g class="done-tag" transform="translate(${cx} ${by})"><rect x="-0.9" y="-0.58" width="1.8" height="1.16" rx="0.58"/>`
        + `<path transform="scale(1.25)" d="${CHECK}"/></g>`);
    }
    labels.push('</g>');
  }
  out.push(...under);

  if (player) {
    const deg = (-player.heading * 180) / Math.PI;
    // the tag goes above the marker, or below it when above would sit on a room's name
    const on = (tz) => spots.some(([x, z, w, h]) => Math.abs(player.x - x) < w + 1.15 && Math.abs(player.z + tz - z) < h + 0.52);
    // over a name that covers the marker, the tag sits just above that name
    const T = YOU + 0.8, ty = covered ? covered[0] - 0.6 - player.z : on(-T) && !on(T) ? T : -T;
    // over the real view a name sits on a solid plate, so the marker goes on top of it, never under it
    const you = `<g class="you" transform="translate(${player.x} ${player.z})">`
      + `<circle r="${YOU}"/><path transform="rotate(${deg}) scale(${(YOU / 1.05).toFixed(3)})" d="M0 -0.7L0.52 0.48 0 0.22 -0.52 0.48z"/></g>`;
    if (real) out.push(...over, you); else out.push(you, ...over);
    out.push(`<g class="you" transform="translate(${player.x} ${player.z})">`
      + `<g class="you-tag" transform="translate(0 ${ty})"><rect x="-1.15" y="-0.52" width="2.3" height="1.04" rx="0.52"/><text text-anchor="middle" dominant-baseline="middle" y="0.04">You</text></g></g>`);
  } else {
    out.push(...over);
  }
  out.push('</svg>');
  return out.join('');
}
