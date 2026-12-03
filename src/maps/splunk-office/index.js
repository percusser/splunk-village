// The Splunk office map: the 3D world (room, zones, furniture, props, shell, Buttercup, logos) plus its data.
import data from './data.js';
import { buildOffice } from './room.js';
import { SUN } from './shell.js';

export default { ...data, sun: SUN, build: buildOffice };
