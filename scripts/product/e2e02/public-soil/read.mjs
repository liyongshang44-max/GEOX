// Retained public sources. BRO GetFeatureInfo was queried at the BRP polygon centroid
// (CRS:84, 4.377914766938763 E, 51.49629569569845 N), layer soilarea, WMS 1.3.0.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

import {field, scope} from '../../e2e01/contract.mjs';

function retained(name, digest) {
  const bytes = readFileSync(new URL(name, import.meta.url));
  if (createHash('sha256').update(bytes).digest('hex') !== digest) throw Error('PUBLIC_SOURCE_BYTES_CHANGED');
  return JSON.parse(bytes);
}
const brp = retained('brp.geojson', 'c0c90cffb60894fef08f2a72d0980f267736a2fc45686c46bda319ca76c5e133');
const soilHash = '173280fb6fc575570afb5644318756adfba62f4302978880ab71f6b1743e1cbd';
const soil = retained('bro.geojson', soilHash).features[0];
export function publicSoilForBoundary(geometry, land) {
  if (land?.field_id !== field || Object.entries(scope).some(([key, value]) => land[key] !== value)) return null;
  if (geometry?.type !== brp.geometry.type ||
      JSON.stringify(geometry.coordinates) !== JSON.stringify(brp.geometry.coordinates)) return null;
  return {kind:'BRO_CENTROID_MAP_UNIT',code:soil.properties.soilcode,
    name:soil.properties.normal_soilprofile_name,unit_id:soil.properties.maparea_id,
    source_sha256:soilHash};
}
