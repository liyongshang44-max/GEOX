import type {CanonicalReplayEvidenceRecordV1,TwinScopeKeyV1} from '../../runtime/twin_runtime/ports.js';

// TEST_ONLY station context: no actual field boundary or current crop assertion.
// The default formal KBS writer and production fenced SQL remain unchanged.
export const COOK_AWDB_TEST_SCOPE_V1=Object.freeze({tenant_id:'tenant_test_cook',project_id:'project_test_cook',group_id:'group_test_cook',field_id:'field_test_cook_station_context',season_id:'season_test_winter_wheat',zone_id:'zone_test_station_context'});
export const COOK_AWDB_TEST_DB_V1='geox_cook_product_test';
export const COOK_AWDB_TEST_ROLE_V1='geox_cook_test_writer';
export const COOK_AWDB_DATASET_V1='usda_awdb_scan_2198_hourly_v1';
export const COOK_AWDB_DEPTHS_V1=Object.freeze([50.8,101.6,203.2,508,1016]);
export function isCookAwdbTestObservationV1(record:CanonicalReplayEvidenceRecordV1):boolean{
 const s=record.source_payload,c=record.canonical_payload,d=c.measurement_depth_mm;
 const e=s.element as Record<string,unknown>|undefined;
 const depth=typeof d==='number'&&COOK_AWDB_DEPTHS_V1.includes(d)?d:null;
 const source='2198:WA:SCAN:SMS:1:'+depth;
 return Object.entries(COOK_AWDB_TEST_SCOPE_V1).every(([k,v])=>record[k as keyof TwinScopeKeyV1]===v)
  &&record.dataset_id===COOK_AWDB_DATASET_V1&&record.record_type==='soil_moisture_observation_v1'&&record.epistemic_class==='OBSERVED'
  &&depth!==null&&record.binding_id==='awdb_scan_sms_'+depth+'mm_v1'&&record.origin_source_id===source&&record.origin_source_kind==='EXTERNAL_PUBLIC_RESEARCH_DATASET'
  &&record.source_record_id===source+':'+record.role_time.observed_at&&s.station_triplet==='2198:WA:SCAN'&&s.station_latitude===46.78373&&s.station_longitude===-117.08008&&s.source_utc_offset_hours===-8&&s.use_policy_ref==='USDA_AWDB_PUBLIC_STATION_TEST_USE_V1'
  &&e?.elementCode==='SMS'&&e.ordinal===1&&e.storedUnitCode==='pct'&&e.derivedData===false&&Math.round(Number(e.heightDepth)*-254)/10===depth
  &&typeof s.raw_value==='number'&&s.raw_value>=0&&s.raw_value<=100&&c.value===s.raw_value/100&&c.unit==='fraction'&&c.quantity_kind==='VOLUMETRIC_WATER_CONTENT'
  &&c.spatial_support==='NEAR_SITE_POINT_SUPPORT'&&c.direct_field_equivalence===false&&c.direct_root_zone_equivalence===false
  &&record.quality.status==='LIMITED'&&record.quality.scientific_qualification==='NOT_ESTABLISHED'&&record.limitations.includes('TEST_ONLY_NO_PRODUCTION_AUTHORITY');
}
