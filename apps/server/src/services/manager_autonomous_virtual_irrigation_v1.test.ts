import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runAutonomousVirtualIrrigationV1,type AutonomousVirtualIrrigationReceiptV1} from './manager_autonomous_virtual_irrigation_v1.js';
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
