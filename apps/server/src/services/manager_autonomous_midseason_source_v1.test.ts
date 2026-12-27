import assert from 'node:assert/strict';
import test from 'node:test';
import type {PoolClient} from 'pg';
import {digest,sha256} from '../domain/field/soil_csv_p2_v1.js';
import {buildIngressPhysicalQcSnapshotV1} from '../evidence/ingress_physical_qc_snapshot_v1.js';
import {readManagerAutonomousMidseasonObservationV1 as read,type MidseasonRawSourceAdmissionV1} from './manager_autonomous_midseason_source_v1.js';
const scope={tenant_id:'B-tenant',project_id:'B-project',group_id:'B-group',field_id:'B-field',season_id:'B-season',program_id:'B-original-plan',program_fact_id:'B-plan-fact'};
const w={scope,approval_ref:'B-consent',created_at_ms:100,valid_until_ms:1000},t=200,device='independent-root-zone';
function fixture(){
 const body={scope,approval_ref:w.approval_ref,source:'B-source',device_id:device,device_bound_at_ms:90,not_before_ms:100,valid_until_ms:1000,max_age_ms:500,
 semantics:'INDEPENDENT_TEST_ONLY_CURRENT_SEASON_ROOT_ZONE_SOURCE' as const,test_only:true as const,source_lane:'SIMULATED_DEV_ONLY' as const,production_hold:true as const,physical_execution:false as const,action_authority:false as const};
 const a:MidseasonRawSourceAdmissionV1={...body,content_sha256:digest(body)};
 const token=sha256([scope.tenant_id,device,'soil_moisture',t].join('|')),rawId='raw_'+token,obsId='obs_'+sha256([scope.tenant_id,scope.field_id,device,'soil_moisture',t,rawId].join('|'));
 const raw={fact_id:rawId,source:a.source,record_json:{type:'raw_telemetry_v1',schema_version:1,entity:{tenant_id:scope.tenant_id,device_id:device},occurred_at:new Date(t).toISOString(),payload:{telemetry_id:token,source:a.source,metric:'soil_moisture',value:23,unit:'%VWC',ts_ms:t,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'}}};
 const obs={fact_id:obsId,source:'simulator',record_json:{type:'device_observation_v1',entity:{...scope,device_id:device},payload:{metric:'soil_moisture',value:23,unit:'%VWC',observed_at_ts_ms:t,quality_flags:['OK'],source_fact_id:rawId,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',ingress_physical_qc:buildIngressPhysicalQcSnapshotV1({source_fact_id:rawId,metric:'soil_moisture',value:23,unit:'%VWC'})}}};
 const state={bindings:[{tenant_id:scope.tenant_id,field_id:scope.field_id,device_id:device,bound_ts_ms:90}],observations:[obs],raw:[raw]};
 const db={async query(sql:string,args:any[]){if(sql.includes('device_binding_index'))return {rows:state.bindings};if(sql.includes('device_observation_v1')){assert.deepEqual(args,[scope.tenant_id,device]);return {rows:state.observations};}assert.equal(args[0],rawId);return {rows:state.raw};}} as unknown as Pick<PoolClient,'query'>;
 return {a,db,state,raw,obs};
}
test('B independently admitted exact current observation; field/season/plan/owner consent mismatch fails closed',async()=>{
 const {a,db,obs}=fixture(),x=await read(db,a,w,250);assert.equal(x?.fact_id,obs.fact_id);assert.deepEqual(await read(db,a,w,250),x);
 for(const k of ['tenant_id','field_id','season_id','program_id','program_fact_id'] as const)assert.equal(await read(db,a,{...w,scope:{...w.scope,[k]:'foreign'}},250),null);
 assert.equal(await read(db,a,{...w,approval_ref:'different'},250),null);
});
test('current binding loss/rebind and stale/newer foreign observation invalidate cache',async()=>{
 const {a,db,state,obs}=fixture();assert(await read(db,a,w,250));state.bindings[0].bound_ts_ms=251;assert.equal(await read(db,a,w,252),null);
 state.bindings[0].bound_ts_ms=90;state.observations.unshift({...obs,record_json:{...obs.record_json,entity:{...scope,device_id:device,field_id:'foreign'}}});assert.equal(await read(db,a,w,253),null);
 state.observations.shift();assert.equal(await read(db,a,w,700),null);state.bindings=[];assert.equal(await read(db,a,w,254),null);
});
test('source custody and raw ingress QC cannot be replaced by normalized value',async()=>{
 const {a,db,raw,obs}=fixture();assert(await read(db,a,w,250));raw.record_json.payload.source='foreign';assert.equal(await read(db,a,w,251),null);raw.record_json.payload.source=a.source;
 raw.record_json.payload.unit='unrecognized';assert.equal(await read(db,a,w,252),null);raw.record_json.payload.unit='%VWC';obs.record_json.payload.formal_eligible=true;assert.equal(await read(db,a,w,253),null);
});
