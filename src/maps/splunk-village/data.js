// The Splunk Village map's own data, with no three.js in it, so validate-pack.mjs can read it in Node.
// One office floor, laid out like a real office (Tyler, 2026-12-01): the front doors open into a two-story lobby
// with the Buttercup statue and the front desk; a lounge and a cafe sit either side of it; past the desk is the open
// office, where some teams have open areas with no walls; enclosed rooms of different sizes open straight onto the
// open office. No hallways. Tyler approved the floor plan sketch on 2026-12-01.
// Units: meters. +x east, -z north (the back of the building); the front doors are in the south wall (+z).
// The 3D world is built from the same data by ./build.js, and the map screen draws its floor plan from it too, so
// this file is the one place a room's size or door is set.
//
// A room: { box: [minX, minZ, maxX, maxZ], door, face, spots, desks, chairs, table }
//   door  { side, at, width } for an enclosed room: side is the wall the door is in ('n' | 's' | 'e' | 'w'), at is
//         the door's middle along that wall. null for an open area (no walls) and the lobby.
//   face  for an open area, the side people come in from: its sign, over the middle of the area, faces that way.
//   spots the places a pack can post a person at by name ({ room, spot }), see below.

const mid = (box, side) => (side === 'n' || side === 's' ? (box[0] + box[2]) / 2 : (box[1] + box[3]) / 2);
/** An enclosed room: solid walls, a glass front on the door side. */
function room(box, side, at, width = 1.6, layout = {}) {
  return { box, door: { side, at, width }, ...furnished(layout) };
}
/** An open area of the open office: no walls, a hanging sign over its middle, turned to its `face` side. */
function area(box, face, layout = {}) {
  return { box, door: null, face, ...furnished(layout) };
}

// The floor at work (Tyler, 2026-12-02): each team room has desks for its team with the chairs facing them, a
// meeting table or a huddle spot, and a lounge corner where it fits. People work: they sit at the desks typing, hold
// a meeting, or sit in a lounge talking. The furniture people use is set here and nowhere else, so the 3D dressing
// (dress.js, dress-rooms.js) and a pack's posts read the same numbers.
//   desks  [{ at: [x, z], h, kind, panel }]  a desk and its task chair. h is the heading of the person who sits
//          there (0 faces +z, PI faces -z, PI/2 faces +x). kind: 'monitor' (monitor, keyboard and mouse), 'laptop' (an open
//          laptop for the screen, with a keyboard and mouse: nothing tall between the sitter and a visitor), 'wood'
//          (Sales Legal's desk, the same things on a top 1 cm higher, so its sitter is raised 1 cm). panel: a privacy
//          screen along the desk's far edge (one desk of each facing pair carries it). drop, seat: a lower desk (m) and
//          chair cushion top (m), fitted to a sitter whose typing clip comes straight from Mixamo (Strategists: Mixamo's
//          Typing puts the seat at 0.37 m and the fingertips at 0.67 m; the standard desk is 0.75 m with a 0.505 m seat).
//   chairs [[x, z, h]]   a loose task chair (round a meeting table, behind the front desk), h as for a desk
//   table  { at, w, d }  a room's meeting table
//   spots  named places for people, three kinds (src/posts.js turns a pack's { room, spot } into the post):
//          { at, yaw }              stand there, turned to yaw
//          { at, chair: true }      sit in the task chair at `at` (a desk's chair or a loose one)
//          { at, yaw, y, sit: true } sit on a sofa or an armchair: y lifts the person to its cushion
/** A desk's chair stands CHAIR_OFF m behind the desk's middle, on the sitter's side. */
export const CHAIR_OFF = 0.69;
export const chairOf = (d) => [+(d.at[0] - Math.sin(d.h) * CHAIR_OFF).toFixed(3), +(d.at[1] - Math.cos(d.h) * CHAIR_OFF).toFixed(3)];
/** The spot of the person who sits at desk d. */
const seatAt = (d) => ({ at: chairOf(d), chair: true, ...(d.kind === 'wood' ? { y: 0.01 } : {}) });
/** Two rows of n desks facing each other across a privacy screen at (cx, cz). axis 'x': the rows run along x (the
 * sitters face south and north); 'z': along z (they face east and west). */
function pod(cx, cz, axis, n, kind = 'monitor') {
  const out = [], o = 0.41;
  for (let i = 0; i < n; i++) {
    const a = (i - (n - 1) / 2) * 1.4;
    if (axis === 'x') out.push({ at: [cx + a, cz - o], h: 0, kind, panel: true }, { at: [cx + a, cz + o], h: Math.PI, kind });
    else out.push({ at: [cx - o, cz + a], h: Math.PI / 2, kind, panel: true }, { at: [cx + o, cz + a], h: -Math.PI / 2, kind });
  }
  return out;
}
/** A standing spot at (x, z) turned to look at (tx, tz). */
const look = (x, z, tx, tz) => ({ at: [x, z], yaw: +Math.atan2(tx - x, tz - z).toFixed(4) });
/** A seat on a sofa or an armchair: the person's hips at (x, z), facing yaw, lifted y to the cushion. */
const sit = (x, z, yaw, y) => ({ at: [x, z], yaw, y, sit: true });
function furnished({ desks = [], chairs = [], spots = {}, table = null }) {
  return { spots, desks, chairs, table };
}

const FLOOR = [-17, -12, 17, 12];
const FRONT_DOOR = [-1.5, 1.5];       // x range of the front doors in the south wall
const PI = Math.PI;
// how far a sofa's or an armchair's cushion is from the height the seated clips are made for (measured in the page)
const SOFA_Y = -0.045, ARM_Y = -0.055;

// The rooms. Room ids are the plan's; the names a learner reads come from the scenario. In each room the spot named
// `lead` is where the person a learner must talk to works, with free floor beside it for the learner to walk up.
const MK = pod(-15.3, -7.6, 'z', 2);                     // Marketing's desks, by the west windows
const DS = pod(-13.6, 0.9, 'x', 2);                      // Digital Sales' desks
const RN = pod(-3.9, -2.4, 'z', 1);                      // Renewals' two desks
const CS = pod(3.2, -1.6, 'x', 2);                       // Customer Success' desks
const ADV = [-4.0, -9.9];                                // Advisory's table
const one = (x, z, h, kind) => ({ at: [x, z], h, kind });
const rooms = {
  // the lobby at the front doors: the greeter sits behind the front desk, facing the doors
  lobby: { box: [-6.5, 4.6, 6.5, 12], door: null, face: 's', ...furnished({ chairs: [[0, 5.72, 0]], spots: { greeter: { at: [0, 5.72], chair: true } } }) },
  // Marketing, the event studio: a stand-up in front of the photo backdrop, four desks by the west windows
  marketing: room([-17, -12, -8, -5.5], 's', -12.5, 1.6, {
    desks: MK,
    spots: { lead: look(-12.4, -10.1, -12.4, -5.5), left: look(-13.35, -9.45, -12.4, -10.1), right: look(-11.45, -9.45, -12.4, -10.1),
      'desk-1': seatAt(MK[1]), 'desk-2': seatAt(MK[2]), 'desk-3': seatAt(MK[3]), 'desk-4': seatAt(MK[0]) },
  }),
  // Advisory, the boardroom: a meeting at the table. The lead sits at the middle of the far side, facing the door;
  // the middle of the near side has no chair, so the learner walks up to the table there.
  advisory: room([-8, -12, 0, -6.5], 's', -3.4, 1.6, {
    table: { at: ADV, w: 2.6, d: 1.05 },
    chairs: [[ADV[0], ADV[1] - 0.85, 0], [ADV[0] - 1.65, ADV[1], PI / 2], [ADV[0] + 1.65, ADV[1], -PI / 2], [ADV[0] - 0.85, ADV[1] - 0.85, 0],
      [ADV[0] + 0.85, ADV[1] - 0.85, 0], [ADV[0] - 0.85, ADV[1] + 0.85, PI], [ADV[0] + 0.85, ADV[1] + 0.85, PI]],
    spots: { lead: { at: [ADV[0], ADV[1] - 0.85], chair: true }, left: { at: [ADV[0] - 1.65, ADV[1]], chair: true },
      right: { at: [ADV[0] + 1.65, ADV[1]], chair: true }, far: { at: [ADV[0] - 0.85, ADV[1] - 0.85], chair: true } },
  }),
  // GTM Ops, the control room: one desk facing the wall of screens
  'gtm-ops': room([0, -12, 4.5, -7.5], 's', 2.25, 1.4, (() => { const d = one(3.3, -9.3, PI / 2, 'monitor'); return { desks: [d], spots: { lead: seatAt(d) } }; })()),
  // Sales Legal, the law office: the wood desk facing the door
  'sales-legal': room([4.5, -12, 9, -7.5], 's', 6.75, 1.4, (() => { const d = one(7.05, -10.7, 0, 'wood'); return { desks: [d], spots: { lead: seatAt(d) } }; })()),
  // Technical Sales, the demo lab, door in its west wall: a stand-up at the whiteboard, two desks by the north wall
  'technical-sales': room([10.5, -3.6, 17, 3.0], 'w', -0.3, 1.6, {
    desks: [one(11.45, -2.95, PI, 'monitor'), one(12.85, -2.95, PI, 'monitor')],
    spots: { lead: look(15.6, -1.1, 10.5, -1.1), left: look(14.75, -2.0, 15.6, -1.1), right: look(14.8, -0.15, 15.6, -1.1) },
  }),
  // open areas of the open office
  // Digital Sales, the call floor: four desks, two phone booths, the sales bell
  'digital-sales': area([-15.8, -3.0, -9.6, 3.0], 'e', { desks: DS, spots: { lead: seatAt(DS[2]), mate: seatAt(DS[0]), 'desk-3': seatAt(DS[3]), 'desk-4': seatAt(DS[1]) } }),
  // Renewals, the calendar wall: two desks facing each other
  renewals: area([-7.0, -4.4, -1.6, -0.4], 'e', { desks: RN, spots: { lead: seatAt(RN[0]), mate: seatAt(RN[1]) } }),
  // Strategists, the workshop: one desk in front of the glass board, facing the open side
  strategists: area([-7.0, 0.6, -1.6, 4.0], 'e', (() => { const d = { ...one(-5.6, 2.3, PI / 2, 'laptop'), drop: 0.10, seat: 0.371 }; return { desks: [d], spots: { lead: seatAt(d) } }; })()),
  // Customer Success: four desks to the north, the training screen, and the lounge corner to the south where two
  // people sit talking (the sofa faces west, the armchair north)
  'customer-success': area([1.0, -4.4, 8.0, 3.8], 'w', {
    desks: CS,
    spots: { lead: seatAt(CS[2]), mate: seatAt(CS[0]), 'desk-3': seatAt(CS[3]), 'desk-4': seatAt(CS[1]),
      sofa: sit(7.25, 1.95, -PI / 2 + 0.25, SOFA_Y), armchair: sit(6.25, 3.1, PI, ARM_Y) },
  }),
  // GTM Partners, the partner lounge: one desk in front of the pennant wall, the sofa group by the east windows
  // a standing desk, side on to the way in: the person works on their feet at it and is seen from the side, not
  // hidden behind its monitor
  'gtm-partners': area([10.6, -11.4, 16.6, -6.0], 's', (() => { const d = one(12.5, -9.5, PI / 2, 'stand'); return { desks: [d], spots: { lead: { at: [11.85, -9.5], yaw: PI / 2 } } }; })()),
};

// Places that are part of the office but no team's room. A pack posts a person there with { place, spot }.
const places = {
  lounge: { label: 'Lounge', box: [-17, 5.2, -7, 12], spots: { sofa: sit(-12.45, 7.48, -0.3, SOFA_Y), armchair: sit(-13.75, 8.8, PI / 2, ARM_Y) } },
  cafe: { label: 'Cafe', box: [7, 5.2, 17, 12], spots: {} },
};
// Walks between a room and the cafe: [x, z, pause in seconds]. A pack posts a person on one with { route: name }.
// Each is a loop there and back; the two keep to their own side where they share the way past the lobby.
const routes = {
  'customer-success-cafe': { points: [[5.2, -0.6, 7], [5.4, 4.2], [9.2, 5.75], [14.8, 6.2, 6], [9.2, 5.75], [5.4, 4.2]] },
  'advisory-cafe': { points: [[-2.0, -5.5, 4], [-0.3, -5.0], [-0.3, 3.9], [4.6, 4.6], [8.6, 5.9], [16.0, 6.35, 7], [8.6, 5.9], [4.6, 4.6], [-0.3, 3.9], [-0.3, -5.0]] },
};

/** A view that stands just outside a room's way in, looking in (for tests: ?view=<room id>). */
function doorView(r) {
  const side = r.door?.side ?? r.face;
  const at = r.door?.at ?? mid(r.box, side);
  const [x0, z0, x1, z1] = r.box;
  // a way in on the south side is entered walking north: the camera looks north (yaw 0; PI/2 looks west)
  const yaw = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 }[side];
  const pos = side === 's' ? [at, z1 + 1.4] : side === 'n' ? [at, z0 - 1.4] : side === 'e' ? [x1 + 1.4, at] : [x0 - 1.4, at];
  return { pos, yaw, pitch: -0.05, pivotY: 1.3 };
}
// start: just inside the front doors, facing in: the front desk ahead, Buttercup to the left
const views = { start: { pos: [0, 9.6], yaw: 0, pitch: -0.05, pivotY: 1.3 } };
for (const [id, r] of Object.entries(rooms)) if (id !== 'lobby') views[id] = doorView(r);
views.lobby = views.start;

export default {
  id: 'splunk-village',
  title: 'Splunk Village',
  palette: 'office',
  views,
  rooms,
  // the building's bounds, the front doors, and the places that are part of the office but no team's room
  floor: {
    box: FLOOR,
    frontDoor: FRONT_DOOR,
    statue: [-3.4, 8.6],               // Buttercup, off to the west of the way from the doors to the desk
    desk: [0, 6.4],                    // the front desk's middle; the greeter sits just behind it (talk reach)
    areas: Object.entries(places).map(([id, a]) => ({ id, label: a.label, box: a.box })),
  },
  places,
  routes,
  shots: {
    title: { pos: [-5.4, 2.3, 11.0], look: [-2.0, 1.4, 6.0], fov: 58 },
    end: { pos: [0, 42, 26], look: [0, 0, 0], fov: 50, box: [FLOOR[0], 0, FLOOR[1], FLOOR[2], 0, FLOOR[3]] },
    // the map screen: the building from straight above, north (the back wall) at the top, the front doors at the bottom
    map: { pos: [0, 50, 0], look: [0, 0, 0], up: [0, 0, -1], fov: 30, fill: 0.92, box: [FLOOR[0], 0, FLOOR[1], FLOOR[2], 0, FLOOR[3]] },
  },
  // objects a scenario can give words to (pack readables). One with no words in the pack stays scenery.
  interactIds: ['buttercup', 'welcome-kiosk', 'swag-shelf'],
  castModels: ["ansel","hifi-dude-rigged","beatrix","carlos","deshawn","greta","henrietta","hiroshi","jonas","keiko","kofi","marisol","nneka","noor","odette","pilar","soojin","sunniva","tobias","tomasz","wendell","tariq","freya","obinna","thiago","vikram","lihua","zainab","freya-mixamo"],
};
