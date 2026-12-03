// Loads a map's 3D side by id. A map module's default export is its data (see ./data.js) plus
// { sun: THREE.Vector3, build(scene, palette) => Promise<Group> }.
const MAPS = {
  'splunk-office': () => import('./splunk-office/index.js'),
  'splunk-village': () => import('./splunk-village/index.js'),
};

export const MAP_IDS = Object.keys(MAPS);

export async function loadMap(id) {
  const load = MAPS[id];
  if (!load) throw new Error(`Unknown map "${id}". Maps: ${MAP_IDS.join(', ')}`);
  return (await load()).default;
}
