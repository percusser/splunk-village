// The Splunk office map's own data, with no three.js in it, so validate-pack.mjs can read it in Node.
// Everything a pack may refer to in this map lives here: where the player can start, which people models exist,
// and which objects can be used (their interact tag ids). The 3D world itself is built by ./index.js.
export default {
  id: 'splunk-office',
  title: 'Splunk office',
  palette: 'office',
  // Camera presets. pos: where the player stands; yaw: camera heading (0 looks north, -z; PI/2 looks west);
  // heading: which way he faces (default: away from the camera). A pack's `start` names one of these.
  views: {
    start: { pos: [-17.2, -8.7], yaw: -Math.PI / 2, pitch: -0.05 },   // just inside the lobby doors, facing in (room behind him for the camera)
    windows: { pos: [-6.0, -10.2], yaw: 0.9, pitch: -0.02 },
    face: { pos: [-1.6, -6.6], heading: -0.25 + Math.PI - 0.35, yaw: -0.25 + Math.PI - 0.15, pitch: -0.02, dist: 1.25, pivotY: 1.6 },
    lobby: { pos: [-18.7, -8.7], yaw: -Math.PI / 2, pitch: -0.05, pivotY: 1.3 },
    openplan: { pos: [-7.3, -9.4], yaw: -2.68, pitch: -0.05, pivotY: 1.3 },
    meeting: { pos: [6.3, -3.7], yaw: 1.95, pitch: -0.04, dist: 2.2, pivotY: 1.3 },
    lounge: { pos: [17.6, -6.8], yaw: 1.37, pitch: -0.05, dist: 2.2, pivotY: 1.3 },
    cafe: { pos: [-3.6, 13.0], yaw: 0.12, pitch: -0.05, pivotY: 1.3 },
    hallway: { pos: [5.75, 11.6], yaw: -0.1, pitch: -0.04, pivotY: 1.3 },
  },
  // Fixed shots a screen cuts to (src/shots.js): the title card, and the end screen's high view of the whole floor.
  // pos and look are in meters (x, y, z); box is the building's bounds the end shot keeps in frame.
  shots: {
    title: { pos: [-2.79, 3.26, -2.79], look: [-12.02, 1.34, -6.12], fov: 65 },
    end: { pos: [-2.43, 35.96, -24.61], look: [3.81, 0, -5.74], fov: 50, box: [-21, 0, -15, 21, 0, 15] },
  },
  // Objects with something to read. A pack's readables use these ids.
  interactIds: ['buttercup', 'reception-binder', 'swag-shelf'],
  // People models in assets/character/ (file name without .glb) that a pack's people can wear.
  // The player wears ansel; a person given the player's model is left out.
  castModels: ["ansel","hifi-dude-rigged","beatrix","carlos","deshawn","greta","henrietta","hiroshi","jonas","keiko","kofi","marisol","nneka","noor","odette","pilar","soojin","sunniva","tobias","tomasz","wendell"],
};
