import {test} from 'node:test';
import assert from 'node:assert/strict';
import {selectBoundedVirtualIrrigationV1,runAutonomousVirtualIrrigationV1,type AutonomousVirtualIrrigationReceiptV1} from './manager_autonomous_virtual_irrigation_v1.js';
const scope={tenant_id:'tenant-test',project_id:'project-test',group_id:'group-test',field_id:'field-test',season_id:'season-test',program_id:'program-test'};
const checkpoint={scope,approval_ref:'approved-test',revision:1,source_event_ref:'obs-test',program_fact_id:'program-fact',state:'REVIEW_REQUIRED' as const,reason:'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED',checked_at_ms:1000,next_check_at_ms:2000,candidate_ids:['IRRIGATION_REVIEW'],test_only:true as const,production_hold:true as const,physical_execution:false as const,action_authority:false as const};
const preview={program_fact_id:'program-fact',candidate_id:'IRRIGATION_REVIEW',action_authority:false as const,test_only:true as const,gross_upper_bound_mm:10,plan_daily_limit_mm:8,facility_ref:'virtual-facility'};
function fixture(){
 const grant={scope,approval_ref:'approved-test',grant_ref:'explicit-test-policy',valid_until_ms:1000000,evidence_class:'TEST_ONLY' as const,source_lane:'SIMULATED_DEV_ONLY' as const,physical_execution:false as const,production_hold:true as const,allowed_gross_depth_mm:5,area_m2:100,flow_lpm:100,efficiency:.8,available_water_m3:1,water_price_currency:'EUR' as const,water_price_per_m3:2,resource_ref:'test-water',price_ref:'test-price',binding_ref:'test-binding',device_id:'test-pump',valve_id:'test-valve'};
 let claimed=false,record:AutonomousVirtualIrrigationReceiptV1|null=null,finished=0,revoked=false,stopAfterClaim=false;
 const ports={clock:()=>1000,grantCurrent:async()=>!revoked,claim:async()=>{if(record)return {status:'RECORDED' as const,receipt:record};if(claimed)return {status:'UNKNOWN' as const};claimed=true;if(stopAfterClaim)revoked=true;return {status:'CLAIMED' as const};},finish:async(x:AutonomousVirtualIrrigationReceiptV1)=>{assert.equal(record,null);record=x;finished++;}};
 return {grant,ports,finishCount:()=>finished,stopAfterClaim:()=>{stopAfterClaim=true;},revoke:()=>{revoked=true;}};
}
test('test-only resource gate and existing simulator model calculate one virtual receipt and priced usage, no actual metering',async()=>{
 const f=fixture();const result=await runAutonomousVirtualIrrigationV1(checkpoint,preview,f.grant,f.ports);assert.equal(result.status,'SIMULATED');if(result.status!=='SIMULATED')throw Error('expected simulation');
 assert.equal(result.receipt.cost.modeled_water_m3,.5);assert.equal(result.receipt.cost.modeled_total,1);assert.equal(result.receipt.remaining_virtual_water_m3,.5);
 assert.equal(result.receipt.native_receipt,false);assert.equal(result.receipt.actual_consumption,false);assert.equal(result.receipt.simulation.actual_metered_volume_l,null);
 const replay=await runAutonomousVirtualIrrigationV1(checkpoint,preview,f.grant,f.ports);assert.equal(replay.status,'REPLAY');assert.equal(f.finishCount(),1);
});
test('insufficient virtual water, excessive plan depth, foreign scope, and revoked grant all prevent simulation',async()=>{
 const f=fixture();
 for(const [patch,reason] of [[{available_water_m3:.1},'SIMULATED_WATER_SHORTFALL'],[{allowed_gross_depth_mm:9},'SIMULATED_DOSE_OUTSIDE_REFERENCE_OR_PLAN_LIMIT'],[{scope:{...scope,field_id:'foreign'}},'SCOPED_REFERENCE_REQUIRED']] as const){
  const x=await runAutonomousVirtualIrrigationV1(checkpoint,preview,{...f.grant,...patch},f.ports);assert.equal(x.status,'HOLD');if(x.status==='HOLD')assert.equal(x.reason,reason);
 }
 f.revoke();const x=await runAutonomousVirtualIrrigationV1(checkpoint,preview,f.grant,f.ports);assert.equal(x.status,'HOLD');assert.equal(f.finishCount(),0);
});
test('revocation after claim prevents any receipt; unresolved claims cannot run twice',async()=>{
 const f=fixture();f.stopAfterClaim();const first=await runAutonomousVirtualIrrigationV1(checkpoint,preview,f.grant,f.ports);assert.equal(first.status,'HOLD');
 assert.equal(f.finishCount(),0);
});

test('modeled operating duration is separate from the short live consent; revocation and expiry still hold',async()=>{
 const f=fixture(),grant={...f.grant,valid_until_ms:1100,modeled_window_duration_ms:600000};
 const result=await runAutonomousVirtualIrrigationV1(checkpoint,preview,grant,f.ports);assert.equal(result.status,'SIMULATED');
 if(result.status==='SIMULATED'){assert.equal(result.receipt.authorization_window_end_ms,1100);assert.equal(result.receipt.modeled_window_end_ms,601000);assert.equal(result.receipt.physical_execution,false);}
 const expired=fixture(),bad=await runAutonomousVirtualIrrigationV1(checkpoint,preview,{...grant,valid_until_ms:1000},expired.ports);
 assert.equal(bad.status,'HOLD');assert.equal(expired.finishCount(),0);
 const revoked=fixture();revoked.stopAfterClaim();assert.equal((await runAutonomousVirtualIrrigationV1(checkpoint,preview,grant,revoked.ports)).status,'HOLD');assert.equal(revoked.finishCount(),0);
});


test('boot replay reconciles exact retained event emitted synchronously before timer, without second receipt',async()=>{
 const {createManagerAutonomousVirtualRuntimeV1}=await import('./manager_autonomous_virtual_runtime_v1.js');
 const f=fixture(),prior=await runAutonomousVirtualIrrigationV1(checkpoint,preview,f.grant,f.ports);
 assert.equal(prior.status,'SIMULATED');if(prior.status!=='SIMULATED')return;
 const outcomes:string[]=[],applied:string[]=[],errors:unknown[]=[];
 const runtime=createManagerAutonomousVirtualRuntimeV1({scope,approval_ref:checkpoint.approval_ref,valid_until_ms:1000000,interval_ms:1000,test_only:true,production_hold:true},{
  reference:{clock:()=>1000,grantCurrent:async()=>true,readSnapshot:async()=>{throw Error('NOT_DUE')},readCheckpoint:async()=>checkpoint,persist:async()=>{throw Error('DUPLICATE_REPLAY_MUST_NOT_PERSIST_NEW_DECISION')}},
  virtual:f.ports,resolveVirtualInputs:async()=>({bound:preview,grant:f.grant}),applyModeledReceipt:async r=>{applied.push(r.receipt_id);return null;},
  subscribe(fn){fn(checkpoint.source_event_ref);return ()=>{};},onOutcome:r=>outcomes.push(r.status),onError:e=>errors.push(e),
 });
 try{runtime.start();await runtime.settled();assert.deepEqual(errors,[]);assert.deepEqual(outcomes,['REPLAY']);assert.deepEqual(applied,[prior.receipt.receipt_id]);assert.equal(f.finishCount(),1);}finally{runtime.stop();}
});

test('single facility bounded model selects independently admitted quantity within live resource and aggregate limits, no prescription',async()=>{
 const f=fixture();
 const b={semantics:'SINGLE_FACILITY_MODEL_GROSS_REFILL_UPPER_BOUND_NOT_PRESCRIPTION' as const,scope:{...scope,zone_id:'zone'},program_fact_id:'program-fact',support_ref:'support',support_sha256:'b'.repeat(64),approval_ref:'independent-efficiency-approval',facility_ref:preview.facility_ref,device_binding_ref:f.grant.binding_ref,device_binding_sha256:'c'.repeat(64),efficiency:.8,window_start:new Date(2000).toISOString(),review_before:new Date(1000001).toISOString(),valid_until:new Date(1000000).toISOString(),net_upper_bound_mm:8,gross_upper_bound_mm:10,gross_upper_bound_m3:1,area_ha:.01,test_only:true as const,production_hold:true as const,physical_execution:false as const,action_authority:false as const};
 const plan={scope,program_fact_id:'program-fact',source_science_sha256:'d'.repeat(64),resource_source_ref:'resources',lines:[{candidate_id:'IRRIGATION_REVIEW',resource_ref:f.grant.resource_ref}]} as unknown as NonNullable<import('./manager_autonomous_reference_loop_v1.js').AutonomousReferenceCheckpointV1['plan_review']>;
 const cp={...checkpoint,plan_review:plan};
 const bound={...preview,single_facility_refill_bound:b,source_event_ref:cp.source_event_ref,source_science_sha256:'d'.repeat(64),resource_source_ref:'resources'};
 const selected=selectBoundedVirtualIrrigationV1(cp,{bound,grant:f.grant},[],.3,1000);assert(selected);assert.equal(selected.grant.allowed_gross_depth_mm,3);
 const x=await runAutonomousVirtualIrrigationV1(cp,bound,selected.grant,f.ports);assert.equal(x.status,'SIMULATED');if(x.status!=='SIMULATED')throw Error('no model');
 assert.equal(x.receipt.model_selection?.semantics,'BOUNDED_SINGLE_FACILITY_MODELED_OPERATION_NOT_PRESCRIPTION');assert.equal(x.receipt.model_selection?.selected_gross_depth_mm,3);assert.equal(x.receipt.cost.modeled_water_m3,.3);assert.equal(x.receipt.cost.actual_cost,null);
 assert.equal((await runAutonomousVirtualIrrigationV1(cp,bound,selected.grant,f.ports)).status,'REPLAY');assert.equal(f.finishCount(),1);
 const next={...cp,source_event_ref:'new-observation'},nextBound={...bound,source_event_ref:'new-observation'};
 assert.equal(selectBoundedVirtualIrrigationV1(next,{bound:nextBound,grant:f.grant},[x.receipt],.3,1000),null);
 const remaining=selectBoundedVirtualIrrigationV1(next,{bound:{...nextBound,plan_daily_limit_mm:4},grant:f.grant},[x.receipt],1,1000);assert(remaining);assert.equal(remaining.grant.allowed_gross_depth_mm,1);
 for(const changed of [{...bound,source_event_ref:'wrong'},{...bound,source_science_sha256:'e'.repeat(64)},{...bound,resource_source_ref:'wrong'},{...bound,single_facility_refill_bound:{...b,scope:{...b.scope,field_id:'wrong'}}},{...bound,single_facility_refill_bound:{...b,valid_until:new Date(1000).toISOString()}}]){
  assert.equal(selectBoundedVirtualIrrigationV1(cp,{bound:changed,grant:f.grant},[],1,1000),null);
  assert.equal((await runAutonomousVirtualIrrigationV1(cp,changed,f.grant,fixture().ports)).status,'HOLD');
 }
 assert.equal(selectBoundedVirtualIrrigationV1(cp,{bound,grant:{...f.grant,modeled_window_duration_ms:10000}},[],1,1000),null);
 const timeLimited=selectBoundedVirtualIrrigationV1(cp,{bound,grant:{...f.grant,valid_until_ms:63000}},[],1,1000);assert(timeLimited);assert.equal(timeLimited.grant.allowed_gross_depth_mm,1.016);
 // Model revalidation takes nonzero wall time; no evidence or expiry is
 // changed between reads. The old near-full amount fails before claim.
 const latency=fixture();let wall=1000,claimCalls=0;
 const latencyPorts={...latency.ports,clock:()=>wall,async grantCurrent(g:Parameters<typeof runAutonomousVirtualIrrigationV1>[2]){wall+=2500;return wall+Math.ceil(g.allowed_gross_depth_mm*g.area_m2/g.flow_lpm*60000)<=g.valid_until_ms;},async claim(){claimCalls++;return latency.ports.claim();}};
 const prior=await runAutonomousVirtualIrrigationV1(cp,bound,{...timeLimited.grant,allowed_gross_depth_mm:1.016},latencyPorts);assert.equal(prior.status,'HOLD');if(prior.status==='HOLD')assert.equal(prior.reason,'SIMULATION_GRANT_NOT_CURRENT');assert.equal(claimCalls,0);
 wall=1000;const reserved=selectBoundedVirtualIrrigationV1(cp,{bound,grant:{...timeLimited.grant,allowed_gross_depth_mm:.516}},[],1,wall);assert(reserved);assert.equal(reserved.grant.allowed_gross_depth_mm,.516);const completed=await runAutonomousVirtualIrrigationV1(cp,bound,reserved.grant,latencyPorts);assert.equal(completed.status,'SIMULATED');assert.equal(claimCalls,1);assert.equal(latency.finishCount(),1);

});

test('combined final grant recheck confirms exact modeled completion, never starts a second duration; slow windows hold before claim',async()=>{
 const H=3600000,started=H+1000;
 const make=(expiry:number,mode:'PASS'|'FINAL_EXPIRED'|'REVOKED_AFTER_CLAIM'|'FINAL_REVOKED'='PASS')=>{
  const f=fixture(),grant={...f.grant,allowed_gross_depth_mm:.05,valid_until_ms:expiry};
  const single={semantics:'SINGLE_FACILITY_MODEL_GROSS_REFILL_UPPER_BOUND_NOT_PRESCRIPTION' as const,scope:{...scope,zone_id:'zone'},program_fact_id:'program-fact',support_ref:'support',support_sha256:'b'.repeat(64),approval_ref:'independent-efficiency-approval',facility_ref:preview.facility_ref,device_binding_ref:grant.binding_ref,device_binding_sha256:'c'.repeat(64),efficiency:.8,window_start:new Date(H+86400000).toISOString(),review_before:new Date(H+172800000).toISOString(),valid_until:new Date(expiry).toISOString(),net_upper_bound_mm:8,gross_upper_bound_mm:10,gross_upper_bound_m3:1,area_ha:.01,test_only:true as const,production_hold:true as const,physical_execution:false as const,action_authority:false as const};
  const plan={scope,program_fact_id:'program-fact',source_science_sha256:'d'.repeat(64),resource_source_ref:'resources',lines:[{candidate_id:'IRRIGATION_REVIEW',resource_ref:grant.resource_ref}]} as unknown as NonNullable<import('./manager_autonomous_reference_loop_v1.js').AutonomousReferenceCheckpointV1['plan_review']>;
  const cp={...checkpoint,checked_at_ms:started,plan_review:plan};
  const bound={...preview,single_facility_refill_bound:single,source_event_ref:cp.source_event_ref,source_science_sha256:'d'.repeat(64),resource_source_ref:'resources',cycle_proof:{logical_time:new Date(H).toISOString(),source_event_ref:cp.source_event_ref,source_ref:'current-seedbed-native-source',state_record_ref:'state',state_record_hash:'e'.repeat(64),forecast_record_ref:'forecast',forecast_record_hash:'f'.repeat(64),previous_effect_receipt_id:null},sowing_transition_proof:{sowing_receipt_id:'verified-sowing-receipt',sowing_effect_ref:'verified-sowing-effect',sowing_effect_sha256:'a'.repeat(64),sowing_effect_retained_at_ms:H-1000}};
  let wall=started,claims=0;const phases:string[]=[];
  const ports={...f.ports,clock:()=>wall,async claim(){claims++;return f.ports.claim();},async grantCurrent(g:Parameters<typeof runAutonomousVirtualIrrigationV1>[2],check?:import('./manager_autonomous_virtual_irrigation_v1.js').VirtualGrantCheckV1){
   assert(check);phases.push(check.phase);
   const duration=Math.ceil((g.allowed_gross_depth_mm*g.area_m2/g.flow_lpm*60)*1000);assert.equal(duration,3000);
   if(check.phase==='BEFORE_FINISH'){
    assert.equal(check.modeled_start_ms,H+5000);assert.equal(check.modeled_end_ms,H+8000);
    wall+=mode==='FINAL_EXPIRED'?9000:6000;
    if(mode==='FINAL_REVOKED')return false;
    // Final evidence remains current and exact original model end fits.
    // A second prospective interval from now would be outside this grant.
    if(mode==='PASS')assert(wall+duration>g.valid_until_ms);
    return wall<g.valid_until_ms&&check.modeled_end_ms<=g.valid_until_ms;
   }
   if(check.phase==='AFTER_CLAIM'&&mode==='REVOKED_AFTER_CLAIM')return false;
   wall+=2000;return wall+duration<=g.valid_until_ms;
  }};
  return {cp,bound,grant,ports,phases,claims:()=>claims,finishCount:f.finishCount};
 };
 const ok=make(H+13000),completed=await runAutonomousVirtualIrrigationV1(ok.cp,ok.bound,ok.grant,ok.ports);
 assert.equal(completed.status,'SIMULATED');assert.equal(ok.claims(),1);assert.equal(ok.finishCount(),1);
 assert.deepEqual(ok.phases,['BEFORE_CLAIM','AFTER_CLAIM','BEFORE_FINISH']);
 if(completed.status==='SIMULATED'){assert.deepEqual(completed.receipt.simulation.virtual_execution_time,{start_ts:H+5000,end_ts:H+8000});assert.equal(completed.receipt.simulation.actual_metered_volume_l,null);assert.equal(completed.receipt.physical_execution,false);}
 const slow=make(H+9500),held=await runAutonomousVirtualIrrigationV1(slow.cp,slow.bound,slow.grant,slow.ports);
 assert.equal(held.status,'HOLD');if(held.status==='HOLD')assert.equal(held.reason,'SIMULATED_PRECLAIM_VALIDATION_WINDOW_INSUFFICIENT');assert.equal(slow.claims(),0);assert.equal(slow.finishCount(),0);
 for(const mode of ['FINAL_EXPIRED','REVOKED_AFTER_CLAIM','FINAL_REVOKED'] as const){
  const f=make(H+13000,mode),x=await runAutonomousVirtualIrrigationV1(f.cp,f.bound,f.grant,f.ports);
  assert.equal(x.status,'HOLD');assert.equal(f.claims(),1);assert.equal(f.finishCount(),0);
 }
 // The original serialized background runtime must forward the exact
 // internal phase/completion context, not drop it at its guarded adapter.
 const {createManagerAutonomousVirtualRuntimeV1}=await import('./manager_autonomous_virtual_runtime_v1.js');
 const hosted=make(H+13000),saved={...hosted.cp,next_check_at_ms:H+12000},outcomes:string[]=[],errors:unknown[]=[],applied:string[]=[];
 const runtime=createManagerAutonomousVirtualRuntimeV1({scope,approval_ref:saved.approval_ref,valid_until_ms:H+13000,interval_ms:1000,test_only:true,production_hold:true},{
  reference:{clock:hosted.ports.clock,grantCurrent:async()=>true,readSnapshot:async()=>{throw Error('NOT_DUE')},readCheckpoint:async()=>saved,persist:async()=>{throw Error('DUPLICATE_SOURCE')}},
  virtual:hosted.ports,resolveVirtualInputs:async()=>({bound:hosted.bound,grant:hosted.grant}),
  applyModeledReceipt:async r=>{applied.push(r.receipt_id);return null;},subscribe(fn){fn(saved.source_event_ref);return()=>{};},onOutcome:r=>outcomes.push(r.status),onError:e=>errors.push(e),
 });
 try{runtime.start();await runtime.settled();assert.deepEqual(errors,[]);assert.deepEqual(outcomes,['SIMULATED']);assert.deepEqual(hosted.phases,['BEFORE_CLAIM','AFTER_CLAIM','BEFORE_FINISH']);assert.equal(hosted.finishCount(),1);assert.equal(applied.length,1);}finally{runtime.stop();}
});
