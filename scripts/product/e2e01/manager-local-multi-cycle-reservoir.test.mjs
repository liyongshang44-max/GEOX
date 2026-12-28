import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {semanticHashV1} from '../../../apps/server/src/domain/twin_runtime/canonical_identity_v1.ts';
import {runAutonomousVirtualIrrigationV1,selectBoundedVirtualIrrigationV1} from '../../../apps/server/src/services/manager_autonomous_virtual_irrigation_v1.ts';
import {createHash} from 'node:crypto';
import {validManagerLocalSimulatedDeviceAdmissionV1,projectManagerLocalSimulatedReservoirStateV1,verifyManagerLocalGenericReservoirEffectV1} from './manager-local-simulated-devices.mjs';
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

const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('D32 generic independent reservoir: purpose-less opt-in, arbitrary idle hours, cumulative budget and independently retained actual effect sample',{skip:!pg},async()=>{
 const a=structuredClone(owner),w=a.modeled_work;
 delete w.purpose;delete w.multi_cycle_approval_ref;
 Object.assign(w,{generic_model_approval_ref:'TEST_ONLY-generic-irrigation',generic_model_allowed_kinds:['IRRIGATION'],generic_model_max_cost:30,generic_model_currency:'EUR',max_model_operations:4});
 w.source.device_id=d.soil_probe_id;w.science.source_approval_ref=w.source.approval_ref;
 a.expires_at=new Date(now+12*3600000).toISOString();w.devices.efficiency_valid_until=a.expires_at;
 assert(validManagerLocalSimulatedDeviceAdmissionV1(a,now));
 for(const mutate of [x=>x.modeled_work.generic_model_approval_ref=x.approval_ref,x=>x.modeled_work.generic_model_currency='CNY',x=>x.modeled_work.generic_model_allowed_kinds=['HARVEST'],x=>x.modeled_work.max_model_operations=33,x=>x.modeled_work.purpose='LIMITED_SIMULATED_IRRIGATION_TEST_ONLY',x=>delete x.modeled_work.devices.efficiency_approval_ref]){
  const y=structuredClone(a);mutate(y);assert.equal(validManagerLocalSimulatedDeviceAdmissionV1(y,now),false);
 }
 const ownerC={scope,approval_ref:'generic-consent',owner_ref:a.approval_ref,created_at_ms:now,valid_until_ms:Date.parse(a.expires_at),max_model_operations:4,max_model_water_m3:100,generic_model_approval_ref:w.generic_model_approval_ref,generic_model_allowed_kinds:w.generic_model_allowed_kinds,generic_model_max_cost:30,generic_model_currency:'EUR'};
 const {program_fact_id,...planScope}=scope,flags={test_only:true,physical_execution:false,production_hold:true,action_authority:false};
 const prior=[];
 async function work(n,depth){
  let wall=first+n*3600000+5000;
  const event='generic-source-'+n,proof={logical_time:new Date(first+n*3600000).toISOString(),source_event_ref:event,source_ref:'native'+n,state_record_ref:'state-ref'+n,state_record_hash:sha('state'+n),forecast_record_ref:'forecast-ref'+n,forecast_record_hash:sha('forecast'+n),previous_effect_receipt_id:prior.at(-1)?.receipt_id??null};
  const q={scope:planScope,program_fact_id,approval_ref:ownerC.approval_ref,state:'REVIEW_REQUIRED',reason:'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED',candidate_ids:['IRRIGATION_REVIEW'],source_event_ref:event,plan_review:{scope:planScope,program_fact_id,source_science_sha256:sha('science'+n),resource_source_ref:'resource-source'+n,lines:[{candidate_id:'IRRIGATION_REVIEW',resource_ref}]},...flags};
  const b={...flags,generic_model_approval_ref:w.generic_model_approval_ref,program_fact_id,candidate_id:'IRRIGATION_REVIEW',gross_upper_bound_mm:10,plan_daily_limit_mm:10,facility_ref:d.facility_ref,source_event_ref:event,source_science_sha256:q.plan_review.source_science_sha256,resource_source_ref:q.plan_review.resource_source_ref,cycle_proof:proof,
   single_facility_refill_bound:{...flags,semantics:'SINGLE_FACILITY_MODEL_GROSS_REFILL_UPPER_BOUND_NOT_PRESCRIPTION',scope:{tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,season_id:scope.season_id,zone_id:'zone'},program_fact_id,support_ref:'support'+n,support_sha256:sha('support'+n),approval_ref:d.efficiency_approval_ref,facility_ref:d.facility_ref,device_binding_ref:binding_ref,device_binding_sha256:sha('binding'),efficiency:d.efficiency,window_start:new Date(wall+3600000).toISOString(),review_before:new Date(wall+86400000).toISOString(),valid_until:new Date(wall+600000).toISOString(),net_upper_bound_mm:8,gross_upper_bound_mm:10,gross_upper_bound_m3:100,area_ha:1}};
  const grant={scope:planScope,approval_ref:ownerC.approval_ref,grant_ref:d.work_approval_ref,valid_until_ms:wall+600000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',physical_execution:false,production_hold:true,allowed_gross_depth_mm:depth,area_m2:10000,flow_lpm:d.pump_flow_m3_h*1000/60,efficiency:d.efficiency,available_water_m3:1000-prior.reduce((x,r)=>x+r.cost.modeled_water_m3,0),water_price_currency:'EUR',water_price_per_m3:d.water_price_per_m3,price_ref:d.price_ref,resource_ref,binding_ref,device_id:d.reservoir_id,valve_id:d.valve_id};
  const selected=selectBoundedVirtualIrrigationV1(q,{bound:b,grant},prior,ownerC.max_model_water_m3,wall,{approval_ref:w.generic_model_approval_ref,max_cost:ownerC.generic_model_max_cost,currency:'EUR'});assert(selected);
  const result=await runAutonomousVirtualIrrigationV1(q,selected.bound,selected.grant,{clock:()=>wall,grantCurrent:async()=>true,claim:async()=>({status:'CLAIMED'}),finish:async()=>{}});
  assert.equal(result.status,'SIMULATED',result.reason);prior.push(result.receipt);return result.receipt;
 }
 const r1=await work(0,2),r2=await work(3,1.5); // distinct real-hour proof shape, arbitrary intervening no-action hours
 const state=rs=>({scope,approval_ref:ownerC.approval_ref,valid_until_ms:ownerC.valid_until_ms,test_only:true,physical_execution:false,model_pending:false,receipts:rs,receipt:rs.at(-1)??null});
 const project=(rs,extra={})=>projectManagerLocalSimulatedReservoirStateV1({item:state(rs),consent:ownerC,devices:w.devices,resource_ref,binding_ref,...extra});
 assert.equal(project([r1,r2]).tank_volume,965);
 assert.equal(project([r1,r2],{expected:r1}).tank_volume,965);
 assert.equal(project([r2,r1]),null);assert.equal(project([r1,r1]),null);
 assert.equal(project([r1,r2],{consent:{...ownerC,generic_model_max_cost:1}}),null);
 assert.equal(project([r1,r2],{item:{...state([r1,r2]),model_pending:true}}),null);
 assert.equal(project([r1,{...r2,generic_model_approval_ref:'TEST_ONLY-foreign'}]),null);
 const {PGlite}=await import(pathToFileURL(pg).href),db=new PGlite();
 try {
  await db.exec('CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz,source text,record_json jsonb);');
  const actual=Date.now()-1000,at=actual+100,claimAt=actual+200,resultAt=actual+300;
  const put=(id,when,src,j)=>db.query('INSERT INTO facts VALUES($1,$2,$3,$4::jsonb)',[id,new Date(when).toISOString(),src,JSON.stringify(j)]);
  const body={scope,approval_ref:ownerC.approval_ref,event:{kind:'RECEIPT',receipt:r1},test_only:true,physical_execution:false,action_authority:false};
  const receiptFact='fop_product_model_'+digest([Object.values(scope),ownerC.approval_ref,'RECEIPT',r1.receipt_id]);
  await put(receiptFact,actual,'fop/autonomous/product-model/test-only/v1',{type:'fop_autonomous_product_model_test_only_v1',payload:{...scope,approval_ref:ownerC.approval_ref,kind:'RECEIPT',body,body_sha256:digest(body)}});
  const sourceClaim={scope:{...scope,zone_id:'zone'},receipt_id:r1.receipt_id,receipt_fact_id:receiptFact,receipt_sha256:semanticHashV1(r1),before_vwc_percent:16,after_vwc_percent:17,synthetic_effect_semantics:'SIMULATED_EFFECTIVE_WATER_STORAGE_NOT_REAL_FIELD_RESPONSE',test_only:true,production_hold:true,physical_execution:false};
  const effectId='test-effect-'+semanticHashV1({scope:sourceClaim.scope,receipt:r1.receipt_id}).slice(7,39);
  await put(effectId,claimAt,'test-only/independent-source-effect/v1',{type:'simulated_environment_effect_claim_v1',payload:sourceClaim});
  await put(effectId+'-result',resultAt,'test-only/independent-source-effect/v1',{type:'simulated_environment_effect_result_v1',payload:{...sourceClaim,observation_receipt:{actual_commit_ack_at:new Date(resultAt).toISOString()}}});
  const arg={pool:db,consent:ownerC,devices:w.devices,resource_ref,binding:{device_id:d.reservoir_id,binding_fact_id:binding_ref,field_bound_ts_ms:actual-1000,admitted_since_ms:actual-1000},item:state([r1,r2]),receipt:r1,zone_id:'zone'};
  const emit=async(when,metric,unit,value)=>{
   const id=sha([scope.tenant_id,d.reservoir_id,metric,when].join('|'));
   await put('raw_'+id,when,'device_simulator_v1',{type:'raw_telemetry_v1',schema_version:1,occurred_at:new Date(when).toISOString(),entity:{tenant_id:scope.tenant_id,device_id:d.reservoir_id},payload:{telemetry_id:id,metric,unit,value,ts_ms:when,source:'device_simulator_v1',source_lane:'SIMULATED_DEV_ONLY',dev_source:'DEVICE_SIMULATOR_V1',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'}});
  };
  // A later absolute refresh is NOT proof of prior effect before source claim.
  for(const [metric,unit,value] of [['tank_volume','m3',980],['pump_flow','m3/h',d.pump_flow_m3_h],['pump_ready','bool',1]])await emit(resultAt+100,metric,unit,value);
  assert.equal(await verifyManagerLocalGenericReservoirEffectV1(arg),false);
  await emit(at,'tank_volume','m3',980);await emit(at,'pump_flow','m3/h',d.pump_flow_m3_h);
  assert.equal(await verifyManagerLocalGenericReservoirEffectV1(arg),false);
  await emit(at,'pump_ready','bool',1);
  assert.equal(await verifyManagerLocalGenericReservoirEffectV1(arg),true);assert.equal(await verifyManagerLocalGenericReservoirEffectV1({...arg,zone_id:'foreign-zone'}),false);
  assert.equal(await verifyManagerLocalGenericReservoirEffectV1({...arg,binding:{...arg.binding,field_bound_ts_ms:at}}),false);
  assert.equal(await verifyManagerLocalGenericReservoirEffectV1({...arg,receipt:{...r1,resource_ref:'other'}}),false);
  console.log('PASS_D32_GENERIC_RESERVOIR_EFFECT_READBACK',{water_m3:[r1.cost.modeled_water_m3,r2.cost.modeled_water_m3],remaining:965,idle_hours:2,actual_raw_sample_before_source_claim:true,later_refresh_only_rejected:true,partial_sample_rejected:true,physical_execution:false});
 }finally{await db.close();}
});
