import assert from 'node:assert/strict';
import test from 'node:test';
import {projectCurrentAutonomousEnvironmentReferenceV1 as project,readIsolatedAutonomousModelStatusV1 as read} from './manager_autonomous_native_checkpoint_store_v1.js';
import type {AutonomousEnvironmentReferenceV1,AutonomousReferenceCheckpointV1} from '../../services/manager_autonomous_reference_loop_v1.js';
const scope={tenant_id:'tenant',project_id:'project',group_id:'group',field_id:'field',season_id:'season',program_id:'original',program_fact_id:'program-fact'};
const now=Date.parse('2030-05-01T00:00:00Z'),iso=(n:number)=>new Date(now+n).toISOString();
const ref:AutonomousEnvironmentReferenceV1={status:'RETAINED_WEATHER_REFERENCE',action_authority:false,trace:{source:'OPEN_METEO_FORECAST_GRID',semantics:'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS',field_id:scope.field_id,season_id:scope.season_id,program_fact_id:scope.program_fact_id,boundary_version:'1',boundary_sha256:'a'.repeat(64),retrieved_at:iso(0),from_utc:iso(0),until_utc:iso(60000),result_sha256:'b'.repeat(64),source_selection_sha256:'c'.repeat(64),source_valid_until:iso(2000),season_overlap:'OVERLAP',action_authority:false}};
test('GET projects expired old retained trace as unavailable, preserving checkpoint history and scope custody',async()=>{
 const {program_fact_id,...s}=scope;
 const checkpoint:AutonomousReferenceCheckpointV1={scope:s,program_fact_id,approval_ref:'consent',revision:1,state:'WAIT',reason:'PUBLIC_ENVIRONMENT_REFERENCE_ONLY_RECHECK',source_event_ref:null,checked_at_ms:now,next_check_at_ms:now+1000,candidate_ids:[],environment_reference:ref,test_only:true,production_hold:true,physical_execution:false,action_authority:false};
 const retained={scope,actor_id:'user',approval_ref:'consent',valid_until_ms:now+20000,checkpoint,receipt:null,test_only:true as const,physical_execution:false as const},before=structuredClone(retained);
 const port={mode:'TEST_ONLY' as const,source_lane:'SIMULATED_DEV_ONLY' as const,read:async()=>retained};
 const grant:Parameters<typeof read>[1]={...scope,actor_id:'user',action:'READ_FIELD_PROGRAM',credential_ref:'TEST_ONLY-test-credential',grant_source_ref:{issuer:'TEST_ONLY',id:'grant',version:'v1'},mapping_version:'v1',valid_until_ms:now+20000};
 const p={fact_id:program_fact_id,payload:scope} as unknown as Parameters<typeof read>[2];
 const fresh=await read(port,grant,p,now+1000);assert.equal(fresh?.environment_reference?.status,'RETAINED_WEATHER_REFERENCE');
 const expired=await read(port,grant,p,now+2001);assert.equal(expired?.environment_reference?.status,'WEATHER_REFERENCE_UNAVAILABLE');assert.equal(expired?.reason,'PUBLIC_ENVIRONMENT_UNAVAILABLE_RECHECK');assert.equal(expired?.recorded_revision,1);assert.equal(expired?.environment_reference?.trace,null);assert.deepEqual(retained,before);
 assert.equal(project(ref,{...s,season_id:'another'},program_fact_id,now+1000).status,'WEATHER_REFERENCE_UNAVAILABLE');
});
