// Every map's data (no three.js), by map id. validate-pack.mjs reads this; the engine loads the 3D side from ./index.js.
// To add a map: make maps/<id>/data.js and maps/<id>/index.js the way splunk-office has them, then list both here.
import splunkOffice from './splunk-office/data.js';
import splunkVillage from './splunk-village/data.js';

export const MAP_DATA = { 'splunk-office': splunkOffice, 'splunk-village': splunkVillage };
