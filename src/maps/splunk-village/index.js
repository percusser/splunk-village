// The Splunk Village map: the 3D world plus its data. The building is built from data.js's rooms, so the walls,
// doors and the map screen's floor plan always agree.
import data from './data.js';
import { buildVillage, SUN } from './build.js';

export default { ...data, sun: SUN, build: (scene, palette, pack) => buildVillage(scene, palette, data, pack) };
