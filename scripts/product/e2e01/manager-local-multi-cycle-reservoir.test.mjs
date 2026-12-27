import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {validManagerLocalSimulatedDeviceAdmissionV1,projectManagerLocalSimulatedReservoirStateV1} from './manager-local-simulated-devices.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const now=Date.parse('2026-12-28T01:15:00.000Z'),until=now+2.25*3600000,first=Date.parse('2026-12-28T02:00:00.000Z');
const scope={tenant_id:'tenant-x',project_id:'farm-x',group_id:'group-x',field_id:'field-x',season_id:'season-x',program_id:'program-x',program_fact_id:'program-fact-x'};
const d={purpose:'FIELD_SIMULATED_DEVICES_TEST_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-connection',installation_approval_ref:'TEST_ONLY-installation',resource_approval_ref:'TEST_ONLY-resource',work_approval_ref:'TEST_ONLY-work',soil_probe_id:'TEST_ONLY-soil',reservoir_id:'TEST_ONLY-reservoir',reservoir_capacity_m3:1000,initial_water_m3:1000,pump_flow_m3_h:2000,pump_ready:true,facility_ref:'TEST_ONLY-facility',valve_id:'TEST_ONLY-valve',max_area_m2:10000,max_depth_mm:10,efficiency:.8,water_price_currency:'EUR',water_price_per_m3:.23,price_ref:'TEST_ONLY-price',max_age_ms:120000,efficiency_approval_ref:'TEST_ONLY-efficiency',efficiency_source_ref:'TEST_ONLY-efficiency-source',efficiency_issued_at:new Date(now).toISOString(),efficiency_valid_until:new Date(until).toISOString()};
const owner={mode:'TEST_ONLY',status:'ACTIVE',reference_only:false,isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,approval_ref:'TEST_ONLY-owner',expires_at:new Date(until).toISOString(),modeled_work:{purpose:'LIMITED_SIMULATED_IRRIGATION_TEST_ONLY',max_model_operations:2,max_model_water_m3:100,multi_cycle_approval_ref:'TEST_ONLY-multi-cycle',source:{approval_ref:'TEST_ONLY-source',installation_ref:'TEST_ONLY-source-install'},science:{approval_ref:'TEST_ONLY-science'},devices:d}};
const c={scope,approval_ref:'consent-x',owner_ref:owner.approval_ref,created_at_ms:now,valid_until_ms:until,max_model_operations:2,max_model_water_m3:100,multi_cycle_approval_ref:owner.modeled_work.multi_cycle_approval_ref},resource_ref='resource-x',binding_ref='bind-x';
const receipt=(n,volume,previous=null)=>{const logical=first+n*3600000,ref='observation-'+n,start=logical+5000,end=start+10000;
 return {receipt_id:'sim-'+sha(JSON.stringify([Object.values(scope).slice(0,6),c.approval_ref,d.work_approval_ref,scope.program_fact_id,ref])),scope:{...scope},program_fact_id:scope.program_fact_id,approval_ref:c.approval_ref,grant_ref:d.work_approval_ref,resource_ref,source_event_ref:ref,
 test_only:true,production_hold:true,physical_execution:false,native_receipt:false,formal_eligible:false,actual_consumption:false,cost:{actual_cost:null,modeled_water_m3:volume},
 simulation:{status:'SIMULATED_MODEL_RESULT_TEST_ONLY',physical_execution:false,production:false,actual_metered_volume_l:null,declared_test_binding:{ref:binding_ref,device_id:d.reservoir_id,valve_id:d.valve_id},application_efficiency:d.efficiency,virtual_execution_time:{start_ts:start,end_ts:end},approved_window:{start_ts:start,end_ts:end+1000}},
 model_selection:{semantics:'BOUNDED_SINGLE_FACILITY_MODELED_OPERATION_NOT_PRESCRIPTION',facility_ref:d.facility_ref,efficiency_approval_ref:d.efficiency_approval_ref,device_binding_ref:binding_ref,test_only:true,production_hold:true,physical_execution:false,action_authority:false},
 cycle_proof:{logical_time:new Date(logical).toISOString(),source_event_ref:ref,source_ref:'source-'+n,state_record_ref:'state-'+n,state_record_hash:'sha256:'+sha('state-'+n),forecast_record_ref:'forecast-'+n,forecast_record_hash:'sha256:'+sha('forecast-'+n),previous_effect_receipt_id:previous?.receipt_id??null}};
};
const r1=receipt(0,29.1),r2=receipt(1,27.2,r1);
const item=(rs)=>({scope,approval_ref:c.approval_ref,valid_until_ms:until,test_only:true,physical_execution:false,receipts:rs,receipt:rs.at(-1)??null,model_pending:false});
const projection=(rs,expected=null,overrides={})=>projectManagerLocalSimulatedReservoirStateV1({item:item(rs),consent:c,devices:d,resource_ref,binding_ref,expected,...overrides});
test('independent explicit two-cycle grant is the only extended isolated admission',()=>{
 assert(validManagerLocalSimulatedDeviceAdmissionV1(owner,now));
 for(const change of [
  x=>delete x.modeled_work.multi_cycle_approval_ref,x=>x.modeled_work.multi_cycle_approval_ref=x.approval_ref,
  x=>x.modeled_work.multi_cycle_approval_ref=x.modeled_work.devices.efficiency_approval_ref,
  x=>x.modeled_work.multi_cycle_approval_ref=x.modeled_work.source.approval_ref,
  x=>x.modeled_work.max_model_operations=3,x=>x.expires_at=new Date(now+3*3600000+1).toISOString(),
  x=>x.modeled_work.max_model_operations=1,x=>x.physical_execution=true,
 ]){const x=structuredClone(owner);change(x);assert.equal(validManagerLocalSimulatedDeviceAdmissionV1(x,now),false);}
 const old=structuredClone(owner);old.expires_at=new Date(now+3600000).toISOString();old.modeled_work.devices.efficiency_valid_until=old.expires_at;old.modeled_work.max_model_operations=1;delete old.modeled_work.multi_cycle_approval_ref;
 assert(validManagerLocalSimulatedDeviceAdmissionV1(old,now));
});
test('absolute tank uses both durable receipt models once; stale, duplicate, wrong-hour and pending outcomes hold',()=>{
 assert.equal(projection([]).tank_volume,1000);
 assert.equal(projection([r1],r1).tank_volume,970.9);
 assert.equal(projection([r1,r2],r2).tank_volume,943.7);
 assert.equal(projection([r1,r2],r1).tank_volume,943.7); // replay reconstructs same absolute state
 const alterations=[
  x=>x.cycle_proof.previous_effect_receipt_id=null,x=>x.cycle_proof.source_event_ref=r1.source_event_ref,
  x=>x.cycle_proof.logical_time=r1.cycle_proof.logical_time,x=>x.cycle_proof.state_record_hash=r1.cycle_proof.state_record_hash,
  x=>x.scope.field_id='other',x=>x.cost.actual_cost=0,x=>x.simulation.declared_test_binding.ref='other',
  x=>x.cost.modeled_water_m3=100,x=>x.physical_execution=true,
 ];
 for(const change of alterations){const x=structuredClone(r2);change(x);assert.equal(projection([r1,x]),null);}
 assert.equal(projection([r1,r1]),null);
 assert.equal(projection([r2,r1]),null);
 assert.equal(projection([r1,r2,r2]),null);
 assert.equal(projection([r1,r2],{...r2,resource_ref:'wrong'}),null);
 assert.equal(projection([r1],null,{item:{...item([r1]),model_pending:true}}),null);
 assert.equal(projection([r1],null,{item:{...item([r1]),receipts:undefined}}),null);
 assert.equal(projection([r1,r2],null,{consent:{...c,max_model_operations:1,multi_cycle_approval_ref:undefined}}),null);
 console.log('PASS_D25_ABSOLUTE_SIMULATED_RESERVOIR',{initial_m3:1000,after_first_m3:970.9,after_second_m3:943.7,replay_m3:943.7,new_physical_action:false});
});
