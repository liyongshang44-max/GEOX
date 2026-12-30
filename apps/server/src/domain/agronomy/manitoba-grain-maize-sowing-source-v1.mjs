// Exact Manitoba provincial guidance, not a cultivar calibration, licence for
// third-party figures, or a real agronomic work approval.
import {createHash} from 'node:crypto';
const stable=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(stable).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
const digest=v=>createHash('sha256').update(stable(v)).digest('hex');
const bytesHash=v=>createHash('sha256').update(v).digest('hex');
export const MANITOBA_GRAIN_SOWING_SOURCE_V1=Object.freeze({
 id:'MANITOBA-AGRICULTURE-GRAIN-CORN-SEEDBED',version:'2026-06-17.RETRIEVED-2026-12-28.V1',
 source_url:'https://www.gov.mb.ca/agriculture/crops/crop-management/grain-corn/corn-seed-bed-preparation.html',
 source_sha256:'6920d2b0619725236e88741e1d6085da6c9c1a76985a6543dd244346bba3a6ef',
 source_last_modified:'2026-06-17T15:41:31.000Z',
 supporting_url:'https://www.gov.mb.ca/agriculture/crops/crop-management/planting-corn-early-cool-spring.html',
 supporting_sha256:'58d7c08c2cc0ce9276608337b7116f6cfac854b3bd128d3e4acc72d99b19dbd2',
 copyright_url:'https://gov.mb.ca/legal/copyright.html',
 copyright_sha256:'bce75d2d4fb17083a77615b102c23881adfc0dd080071a6b3bee93277dc00902',
 rights_url:'https://www.gov.mb.ca/asset_library/en/legal/OpenMB-Information-Data-Use-Licence.pdf',
 rights_sha256:'50ca4d7aa0ff9d2a8eebfe6acd1fb4faaca4c4225c78ff3c0a7dbfcd159f5bae',
 rights:'OPENMB_1_0_PROVINCIAL_GUIDANCE_ONLY_THIRD_PARTY_EXCLUDED',
 attribution:'Contains information from the Government of Manitoba, licensed under the OpenMB Information and Data Use License (Manitoba.ca/OpenMB)',
 region:'CA-MB',crop_code:'CORN',product_type:'GRAIN_MAIZE',
 // Source sections Seeding Date, Depth, Rate. Narrow ordinary-condition
 // modeled reference only; other environments/hybrids remain unevaluated.
 source_population_basis:'ESTABLISHED_PLANTS_PER_ACRE',ordinary_population_range:[24000,26000],
 ordinary_seed_depth_cm:[3.81,5.08],temperature_support_depth_cm:10.16,ordinary_optimum_temperature_c:[12,15],
 ordinary_ideal_sowing_month_day:['05-01','05-15'],acre_to_ha:0.40468564224,
 density_semantics:'TARGET_STAND_DIVIDED_BY_INDEPENDENT_LOT_FIELD_SURVIVAL_NO_DEFAULT_SURVIVAL'
});
export const MANITOBA_GRAIN_SOWING_SOURCE_DIGEST_V1=digest(MANITOBA_GRAIN_SOWING_SOURCE_V1);
export function verifyManitobaGrainSowingOriginalsV1(b){
 try{return [['source','source_sha256'],['supporting','supporting_sha256'],['copyright','copyright_sha256'],['rights','rights_sha256']].every(([k,p])=>b[k]?.byteLength>0&&bytesHash(b[k])===MANITOBA_GRAIN_SOWING_SOURCE_V1[p]);}catch{return false;}
}
