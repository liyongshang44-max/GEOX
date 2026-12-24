// Isolated HTTP/SQL-contract fixture only; not actual station or client data.
import assert from 'node:assert/strict';
import test from 'node:test';
import Fastify from 'fastify';
import {registerManagerObservationHistoryV1} from '../src/routes/manager_observation_history_v1.js';
import {ManagerAuthorityErrorV1} from '../src/auth/manager_authority_v1.js';
import {semanticHashV1} from '../src/domain/twin_runtime/canonical_json_v1.js';
import {MCFT_CAP09_EXTERNAL_FORMAL_SOIL_BINDING_ID_V1} from '../src/domain/twin_runtime/external_formal_evidence_binding_profile_v1.js';
const scope={tenant_id:'fixture-tenant',project_id:'fixture-project',group_id:'fixture-group',field_id:'field_customer_'+'a'.repeat(32),season_id:'fixture-season',zone_id:'fixture-zone'};
const at='2026-09-24T00:00:00.000Z';
const canonical_payload={quantity_kind:'VOLUMETRIC_WATER_CONTENT',value:0.23,unit:'fraction',measurement_depth_mm:200,spatial_support:'NEAR_SITE_POINT_SUPPORT',direct_field_equivalence:false,direct_root_zone_equivalence:false,root_zone_representativeness:'PARTIAL'};
const row={fact_id:'fixture-observation',occurred_at:at,record_json:{type:'soil_moisture_observation_v1',payload:{...scope,record_type:'soil_moisture_observation_v1',binding_id:MCFT_CAP09_EXTERNAL_FORMAL_SOIL_BINDING_ID_V1,epistemic_class:'OBSERVED',dataset_id:'fixture-dataset',source_record_id:'fixture-source-record',source_record_hash:'sha256:'+'a'.repeat(64),origin_source_kind:'EXTERNAL_PUBLIC_RESEARCH_DATASET',origin_source_id:'fixture-source',canonical_payload,source_payload:{use_policy_ref:'fixture-use-policy'},role_time:{observed_at:at,ingested_at:'2026-10-01T00:00:00.000Z'},quality:{status:'PASS',canonical_payload_sha256:semanticHashV1(canonical_payload)},limitations:['POINT_SUPPORT_ONLY']}}};
test('existing manager observation route admits only exact source/season/zone, rechecks permission, never returns foreign row',async()=>{
 const app=Fastify(),grant={...scope,customer_visible:true as const,permission:'CANONICAL_OBSERVATION_DISPLAY' as const,dataset_id:'fixture-dataset',source_use_policy_ref:'fixture-use-policy',approval_ref:'fixture-observation-display',expires_at:new Date(Date.now()+60000).toISOString()};
 let revoked=false,wrongSeason=false,revokeDuringQuery=false,queries=0;
 const pool={query:async(sql:string,args:any[])=>{
  if(sql.startsWith('SELECT field_id')){assert.deepEqual(args,[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id]);return {rows:[{field_id:scope.field_id}]};}
  queries++;assert.match(sql,/jsonb_to_recordset\(\$12::jsonb\)/);assert.deepEqual(args.slice(8,11),[null,'',101]);
  assert.deepEqual(JSON.parse(args[11]),[{dataset_id:'fixture-dataset',source_use_policy_ref:'fixture-use-policy',season_id:scope.season_id,zone_id:scope.zone_id}]);
  if(revokeDuringQuery)revoked=true;
  const out=structuredClone(row);if(wrongSeason)out.record_json.payload.season_id='different-season';return {rows:[out]};
 }};
 registerManagerObservationHistoryV1(app,pool as any,{authorize:async(_token:string,fid:string)=>{if(fid!==scope.field_id)throw new ManagerAuthorityErrorV1(403,'DENIED');return scope;},assertCurrent(){}} as any,{cursorSecret:'fixture-observation-cursor-secret-32-bytes',resolveDisplayGrants:async()=>revoked?[]:[grant]});
 const path='/api/v1/manager/fields/'+scope.field_id+'/observations?limit=100',headers={authorization:'Bearer fixture'};
 try{
  assert.equal((await app.inject({method:'GET',url:path})).statusCode,401);
  assert.equal((await app.inject({method:'GET',url:path.replace(scope.field_id,'other'),headers})).statusCode,403);
  assert.equal((await app.inject({method:'GET',url:path+'&season_id=other',headers})).statusCode,400);
  let a=await app.inject({method:'GET',url:path,headers});assert.equal(a.statusCode,200);assert.equal(a.json().items[0].measurement.value,.23);assert.equal(a.json().items[0].scope.season_id,scope.season_id);
  wrongSeason=true;a=await app.inject({method:'GET',url:path,headers});assert.equal(a.statusCode,503);assert.equal(a.json().items,undefined);
  wrongSeason=false;revokeDuringQuery=true;a=await app.inject({method:'GET',url:path,headers});assert.equal(a.statusCode,503);assert.equal(a.json().items,undefined);
  a=await app.inject({method:'GET',url:path,headers});assert.equal(a.statusCode,200);assert.equal(a.json().status,'UNAVAILABLE');assert.equal(a.json().items.length,0);assert.equal(queries,3);
 }finally{await app.close();}
});
