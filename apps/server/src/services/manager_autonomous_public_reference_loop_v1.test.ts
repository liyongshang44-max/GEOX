import assert from 'node:assert/strict';
import test from 'node:test';
import {createManagerAutonomousReferenceLoopV1,type AutonomousReferenceCheckpointV1,type AutonomousEnvironmentReferenceV1} from './manager_autonomous_reference_loop_v1.js';
const scope={tenant_id:'C-tenant',project_id:'C-project',group_id:'C-group',field_id:'C-field',season_id:'C-season',program_id:'C-original-plan'},program_fact_id='C-program-fact';
const start=Date.parse('2030-05-01T00:00:00Z');
const iso=(n:number)=>new Date(start+n).toISOString();
const source=(version:string,until=100000):AutonomousEnvironmentReferenceV1=>({status:'RETAINED_WEATHER_REFERENCE',action_authority:false,trace:{source:'OPEN_METEO_FORECAST_GRID',semantics:'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS',field_id:scope.field_id,season_id:scope.season_id,program_fact_id,boundary_version:'42',boundary_sha256:'a'.repeat(64),retrieved_at:iso(0),from_utc:iso(0),until_utc:iso(200000),result_sha256:version.repeat(64),source_selection_sha256:'c'.repeat(64),source_valid_until:iso(until),season_overlap:'OVERLAP',action_authority:false}});
test('reference-only same-plan timer accepts current public reference edition, change and expiry, never arranges work',async()=>{
 let now=start,allowed=true,trace:AutonomousEnvironmentReferenceV1=source('b'),saved:AutonomousReferenceCheckpointV1|null=null;
 let projected=0;
 const loop=createManagerAutonomousReferenceLoopV1({scope,approval_ref:'reference-only-consent',valid_until_ms:start+120000,interval_ms:1000,test_only:true,production_hold:true,reference_only:true},{
  clock:()=>now,grantCurrent:async()=>allowed,readSnapshot:async()=>({scope,program_fact_id,program_status:'DRAFT',production_plan:{sources:{current_science_preview:{status:'CURRENT_REFERENCE_PREVIEW',candidates:[{candidate_id:'IRRIGATION_REVIEW'}]}}},environment_reference:trace,test_only:true,action_authority:false}),
  readCheckpoint:async()=>saved,projectSeasonPlan:async()=>{projected++;throw Error('REFERENCE_ONLY_MUST_NOT_ARRANGE_WORK');},persist:async(rev,next)=>{assert.equal(rev,saved?.revision??0);saved=next;}
 });
 const first=await loop.tick();assert.equal(first?.state,'WAIT');assert.equal(first?.reason,'PUBLIC_ENVIRONMENT_REFERENCE_ONLY_RECHECK');assert.equal(first?.environment_reference?.trace?.result_sha256,'b'.repeat(64));assert.deepEqual(first?.candidate_ids,[]);
 now+=1000;trace=source('d',1500);const update=await loop.tick();assert.equal(update?.environment_reference?.trace?.result_sha256,'d'.repeat(64));assert.equal(update?.next_check_at_ms,start+2000);
 now+=1000;const expired=await loop.tick();assert.equal(expired?.reason,'PUBLIC_ENVIRONMENT_UNAVAILABLE_RECHECK');assert.equal(expired?.environment_reference?.trace,null);
 now+=1000;allowed=false;const stopped=await loop.tick();assert.equal(stopped?.state,'STOPPED');assert.equal(stopped?.environment_reference,undefined);assert.equal(stopped?.next_check_at_ms,null);assert.equal(projected,0);
});
