// A person's post can name a place in the map instead of coordinates:
//   { room, spot, clip?, group? }    a named spot of a map room (map.rooms[room].spots[spot])
//   { place, spot, clip?, group? }   a named spot of a place that is no team's room (map.places[place].spots[spot])
//   { route: name }                  a named walk of the map (map.routes[name])
// A spot is one of three kinds (see the map's data.js): { at, yaw } stand there; { at, chair: true } sit in the task
// chair at `at`; { at, yaw, y, sit: true } sit on a sofa or an armchair.
// resolvePost turns the post into the one src/people.js places ({ type: 'stand' | 'seat' | 'route', ... }); other
// posts pass through. No three.js, so validate-pack.mjs uses it too. Returns null when the map has no such place.
export function resolvePost(post, map) {
  if (!post || post.type) return post;
  if (post.route !== undefined) {
    const r = map?.routes?.[post.route];
    return r ? { type: 'route', points: r.points, speed: r.speed, ...post } : null;
  }
  if (post.room === undefined && post.place === undefined) return post;
  const home = post.room !== undefined ? map?.rooms?.[post.room] : map?.places?.[post.place];
  const spot = home?.spots?.[post.spot];
  if (!spot) return null;
  if (spot.chair) return { type: 'seat', near: spot.at, ...(spot.y ? { y: spot.y } : {}), ...post };
  if (spot.sit) return { type: 'seat', at: spot.at, yaw: spot.yaw, y: spot.y, hands: 'lap', ...post };
  return { type: 'stand', at: spot.at, yaw: spot.yaw, ...post };
}
