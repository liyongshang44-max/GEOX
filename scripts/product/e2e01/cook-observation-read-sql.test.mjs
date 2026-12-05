// A rolled-back SQL fixture is only a deterministic product reader regression.
// It is not a USDA receipt, real station evidence, or customer acceptance.
import test from 'node:test';
import assert from 'node:assert/strict';
import {Pool} from 'pg';
import {semanticHashV1} from '../../../apps/server/src/domain/twin_runtime/canonical_json_v1.ts';
import {PostgresFieldObservationHistoryBuilderV1} from '../../../apps/server/src/product_projection/customer/field_observation_history_v1.ts';
import {COOK_AWDB_TEST_SCOPE_V1 as cookScope,COOK_AWDB_DATASET_V1 as cookDataset,COOK_AWDB_DEPTHS_V1 as cookDepths} from '../../../apps/server/src/domain/twin_runtime/cook_awdb_test_station_binding_v1.ts';
const now=()=> '2026-11-17T00:00:00.000Z';
const options={cursorSecret:'isolated-synthetic-secret-32-bytes-minimum'};
const grant={dataset_id:'fixture',source_use_policy_ref:'fixture'};
const MCFT_CAP09_EXTERNAL_FORMAL_SOIL_BINDING_ID_V1='fixture-replaced-below';
function fact(id='fact-1',at='2026-09-24T00:00:00.000Z'){
 const canonical_payload={quantity_kind:'VOLUMETRIC_WATER_CONTENT',value:0.23,unit:'fraction',measurement_depth_mm:100,spatial_support:'NEAR_SITE_POINT_SUPPORT',direct_field_equivalence:false,direct_root_zone_equivalence:false,root_zone_representativeness:'PARTIAL'};
 return {fact_id:id,occurred_at:at,record_json:{type:'soil_moisture_observation_v1',payload:{tenant_id:'tenant-a',project_id:'project-a',group_id:'group-a',field_id:'field-a',season_id:'season-a',zone_id:'zone-a',record_type:'soil_moisture_observation_v1',binding_id:MCFT_CAP09_EXTERNAL_FORMAL_SOIL_BINDING_ID_V1,epistemic_class:'OBSERVED',dataset_id:grant.dataset_id,source_record_id:'source-'+id,source_record_hash:'sha256:'+'a'.repeat(64),origin_source_kind:'EXTERNAL_PUBLIC_RESEARCH_DATASET',origin_source_id:'KBS_TEST_ONLY',canonical_payload,source_payload:{use_policy_ref:grant.source_use_policy_ref,source_version:'isolated-v1',raw_provenance:{retention_ref:'s3-private://not-exposed'}},role_time:{observed_at:at,ingested_at:'2026-10-01T00:00:00.000Z'},quality:{status:'PASS',canonical_payload_sha256:semanticHashV1(canonical_payload),raw_value_publication_authorized:false},limitations:['POINT_SUPPORT_ONLY']}}};
}

test('Cook latest SQL: actual PostgreSQL reader, independent depth times and reverse cursor',{skip:!process.env.GEOX_COOK_READ_SQL_TEST_DATABASE_URL},async()=>{
 const url=new URL(process.env.GEOX_COOK_READ_SQL_TEST_DATABASE_URL);
 assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/geox_cook_product_test');assert.equal(url.username,'postgres');
 const db=new Pool({connectionString:url.toString(),max:1});
 const c=await db.connect();
 try{
  await c.query('BEGIN');
  const identity=(await c.query('SELECT current_database() AS db,current_user AS role')).rows[0];assert.equal(identity.db,'geox_cook_product_test');assert.equal(identity.role,'postgres');
  const baseAt='2026-11-16T00:00:00.000Z';
  const testGrant={...cookScope,dataset_id:cookDataset,source_use_policy_ref:'USDA_AWDB_PUBLIC_STATION_TEST_USE_V1',approval_ref:'fixture:read-sql-only',customer_visible:true,permission:'CANONICAL_OBSERVATION_DISPLAY',expires_at:'2026-12-01T00:00:00.000Z'};
  const readScope={tenant_id:cookScope.tenant_id,project_id:cookScope.project_id,group_id:cookScope.group_id,allowed_field_ids:[cookScope.field_id],can_preview_all_fields:false};
  const make=(depth,hour,value)=>{
   const at=new Date(Date.parse(baseAt)+hour*3600000).toISOString(),source='2198:WA:SCAN:SMS:1:'+depth;
   const row=fact('rolled-back-read-fixture:'+depth+':'+hour,at),p=row.record_json.payload;
   Object.assign(p,cookScope,{binding_id:'awdb_scan_sms_'+depth+'mm_v1',dataset_id:cookDataset,source_record_id:source+':'+at,origin_source_id:source,limitations:['TEST_ONLY_NO_PRODUCTION_AUTHORITY','SYNTHETIC_ROLLBACK_SQL_REGRESSION_NOT_SOURCE_EVIDENCE']});
   Object.assign(p.canonical_payload,{measurement_depth_mm:depth,value:value/100});
   Object.assign(p.source_payload,{use_policy_ref:testGrant.source_use_policy_ref,station_triplet:'2198:WA:SCAN',station_latitude:46.78373,station_longitude:-117.08008,source_utc_offset_hours:-8,raw_value:value,element:{elementCode:'SMS',ordinal:1,storedUnitCode:'pct',derivedData:false,heightDepth:-depth/25.4}});
   p.role_time.ingested_at='2026-11-16T12:00:00.000Z';
   Object.assign(p.quality,{status:'LIMITED',scientific_qualification:'NOT_ESTABLISHED',canonical_payload_sha256:semanticHashV1(p.canonical_payload)});
   return row;
  };
  const rows=[...cookDepths.map((d,i)=>make(d,i+1,20+i)),make(50.8,8,42),make(50.8,9,43)];
  for(const row of rows)await c.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb)',[row.fact_id,row.occurred_at,'mcft_cap09_external_formal_evidence_v1',JSON.stringify(row.record_json)]);
  await c.query('SET LOCAL ROLE geox_cook_test_reader');
  const role=(await c.query("SELECT current_user AS role,has_table_privilege(current_user,'public.facts','INSERT,UPDATE,DELETE') AS write_allowed")).rows[0];assert.equal(role.role,'geox_cook_test_reader');assert.equal(role.write_allowed,false);
  const b=new PostgresFieldObservationHistoryBuilderV1(c,{grants:[testGrant],cursorSecret:options.cursorSecret,now});
  const latest=await b.build(readScope,cookScope.field_id,{view:'latest'});
  assert.equal(latest.status,'AVAILABLE');assert.equal(latest.next_cursor,null);assert.equal(latest.items.length,5);
  for(const depth of cookDepths){const actual=latest.items.find(i=>i.measurement.measurement_depth_mm===depth);const expected=rows.filter(r=>r.record_json.payload.canonical_payload.measurement_depth_mm===depth).sort((x,y)=>Date.parse(y.occurred_at)-Date.parse(x.occurred_at))[0];assert.equal(actual.time.observed_at,expected.occurred_at);assert.equal(actual.measurement.value,expected.record_json.payload.canonical_payload.value);}
  const first=await b.build(readScope,cookScope.field_id,{view:'recent',limit:2});assert.ok(first.next_cursor);assert.deepEqual(first.items.map(x=>x.measurement.value),[.43,.42]);
  const next=await b.build(readScope,cookScope.field_id,{view:'recent',limit:2,cursor:first.next_cursor});assert.equal(next.page.as_of,first.page.as_of);assert.ok(next.items.every(x=>!first.items.some(y=>y.fact_id===x.fact_id)));
  await assert.rejects(()=>b.build(readScope,cookScope.field_id,{cursor:first.next_cursor}),/CURSOR/);
  await assert.rejects(()=>b.build(readScope,cookScope.field_id,{view:'latest',cursor:first.next_cursor}),/CURSOR/);
  const denied=await new PostgresFieldObservationHistoryBuilderV1(c,{grants:[],cursorSecret:options.cursorSecret,now}).build(readScope,cookScope.field_id,{view:'latest'});assert.equal(denied.status,'UNAVAILABLE');assert.equal(denied.items.length,0);
 }finally{await c.query('ROLLBACK');c.release();await db.end();}
});
