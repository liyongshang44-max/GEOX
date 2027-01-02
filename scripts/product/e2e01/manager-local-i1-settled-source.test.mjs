import assert from 'node:assert/strict';
import test from 'node:test';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {validateObservedSimulatedMeasureReceiptIntegrityV1} from '../../../apps/server/src/services/manager_simulated_measure_receipt_v1.ts';
import {validGenericSettledI1SourceProofV1 as valid,validGenericSettledI1ModeledSeasonPeriodV1 as validPeriod,createManagerI1ClosedHourNativeSourceV1 as producer} from '../../../apps/server/src/services/manager_i1_closed_hour_native_source_v1.ts';
import {prepareManagerLocalI1ClosedHourSimulationV1 as provider} from './manager-local-i1-closed-hour-simulation.mjs';
// Synthetic shape/integrity fixture only. It does not establish scientific
// method applicability, actual settled field evidence or native publication.
const now=Date.now(),t=now-10000,flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false};
const field={tenant_id:'T',project_id:'P',group_id:'G',field_id:'F',season_id:'season',program_id:'program'},program_fact_id='program-fact',scope={...field,program_fact_id,zone_id:'zone'},approval_ref='consent',source_approval_ref='weather-owner';
const hex=n=>String(n).repeat(64),id=(p,b)=>({...b,content_sha256:digest(b),fact_id:p+digest(b)}),seal=b=>({...b,content_sha256:digest(b)});
const raw=n=>'raw_'+hex(n)+':'+hex(n);
const common={scope:field,program_fact_id,approval_ref,candidate_id:'SOWING_REFERENCE',source_event_ref:'preseed',science_sha256:hex(1),plan_semantic_sha256:hex(2),science_window_ref:'window',proposed_window:{start_ms:t-1000,end_ms:t+2000},quantity:1000,quantity_unit:'SEEDS',resource_ref:'seed-stock',resource_source_ref:'stock-observation'};
const model_sowing_proof=id('model-sowing-source-',{...flags,...common,model_sowing_approval_ref:'sowing-permit',measure_sha256:hex(3),seed_lot_ref:'seed-lot',seed_lot_sha256:hex(4),seed_quality_ref:'seed-quality',seed_quality_sha256:hex(5),science_result_sha256:hex(6),science_source_ref:'source',science_source_version:'v1',other_prerequisites:'NO_UNRESOLVED_REQUIRED_PRE_SOWING_CONDITIONS_IN_MODEL_SCOPE',observed_at_ms:t-1,valid_until_ms:t+2000,minimum_execution_budget_ms:1000,minimum_device_run_ms:10,semantics:'INDEPENDENT_MODELED_SOWING_SOURCE_NOT_ACTUAL_AGRONOMIC_QUALIFICATION',real_method_qualification:false});
const preparedBody={...common,...flags,kind:'SOWING',grant_ref:'bounded-SOWING_REFERENCE',capability_fact_ref:raw(1),price_fact_ref:raw(2),device_id:'seed-drill',device_bound_at_ms:t-2000,currency:'EUR',unit_price:.01,modeled_cost:10,consent_sha256:hex(7),binding_sha256:hex(8),prepared_at_ms:t,valid_until_ms:t+2000,scientific_timing_established:false,model_sowing_proof,actual_cost:null,actual_quantity:null};
const receipt_id='sim-measure-'+digest([Object.values(field),program_fact_id,common.candidate_id,approval_ref,preparedBody.grant_ref]),input_sha256=digest(preparedBody),prepared={...preparedBody,receipt_id,input_sha256};
const model_sowing_run=id('model-sowing-run-',{...flags,scope:field,program_fact_id,approval_ref,model_sowing_approval_ref:'sowing-permit',prepared_input_sha256:input_sha256,source_proof_sha256:model_sowing_proof.content_sha256,seed_lot_ref:'seed-lot',device_id:'seed-drill',device_bound_at_ms:prepared.device_bound_at_ms,started_at_ms:t+5,completed_at_ms:t+15,observed_quantity:1000,quantity_unit:'SEEDS',semantics:'INDEPENDENT_MODELED_SEEDER_RUN_NOT_ACTUAL'});
const receipt={...flags,receipt_id,input_sha256,prepared,simulated_observed_quantity:1000,quantity_unit:'SEEDS',simulated_observed_at_ms:t+15,simulated_receipt_refs:[raw(3),raw(4)],model_sowing_run,modeled_cost:10,currency:'EUR',actual_cost:null,actual_consumption:false,native_receipt:false,formal_eligible:false};
const {zone_id,...sourceScope}=scope,identity={scope:field,program_fact_id,crop_code:'CORN',cultivar_id:'label-CHU2200',season_start:'2026-03-01',season_end:'2026-10-01'};
const effect={sowing_receipt_id:receipt_id,sowing_effect_ref:'model-sowing-effect-'+hex(9),sowing_effect_sha256:hex(9),sowing_effect_retained_at_ms:t+100};
const sf={...flags,formal_eligible:false,source_lane:'SIMULATED_DEV_ONLY'},source_semantics='INDEPENDENT_POST_SETTLEMENT_MODELED_ENVIRONMENT_NOT_ACTUAL_WEATHER';
const anchor={scope:sourceScope,program_fact_id,consent_ref:approval_ref,source_approval_ref,identity,sowing_receipt_sha256:digest(receipt),sowing_effect_proof:effect,source_semantics,...sf};
const context=digest(anchor),days=[seal({scope:sourceScope,source_context_sha256:context,source_approval_ref,ordinal:1,actual_observed_at_ms:t+200,actual_retained_at_ms:t+300})];
const snapshot=seal({...sf,anchor,source_context_sha256:context,sowing_receipt:receipt,sowing_effect_proof:effect,identity,days,valid_until_ms:now+20000,source_semantics});
const stage={scope,program_fact_id,status:'STAGE_KC_READY',settled_source_snapshot_sha256:snapshot.content_sha256,settled_stage_evidence_sha256:hex(1),settled_stage_method_id:'MANITOBA_DIRECT_MODEL_R1_CANOPY_FROZEN_MID_KC_V1',modeledReference:{semantics:'INDEPENDENT_DIRECT_MODEL_PHENOLOGY_WALL_RELATIVE_FORECAST_ONLY',actual_sowing_established:false,actual_phenology_established:false,test_only:true,settled_source_snapshot_sha256:snapshot.content_sha256,settled_stage_evidence_sha256:hex(1),settled_stage_method_id:'MANITOBA_DIRECT_MODEL_R1_CANOPY_FROZEN_MID_KC_V1',standard_reference_sha256:hex(2)}};
const proof={semantics:'TEST_ONLY_GENERIC_POST_SETTLEMENT_NOT_ACTUAL_SOWING',source_snapshot:snapshot,source_snapshot_sha256:snapshot.content_sha256,source_approval_ref,stage_evidence_sha256:stage.settled_stage_evidence_sha256,stage_method_id:stage.settled_stage_method_id};
const params={proof,scope,approval_ref,source_approval_ref,source_retained_at_ms:t+400,stage,current:{snapshot,stage},now};
test('native envelope requires original generic modeled receipt integrity and exact independently current settled source and stage; no scientific claim in test',()=>{
 assert.equal(validateObservedSimulatedMeasureReceiptIntegrityV1(receipt),true);
 assert.equal(valid(params),true);
 for(const bad of [{current:null},{source_retained_at_ms:t+200},{now:now+30000},{source_approval_ref:'foreign-owner'},{scope:{...scope,field_id:'OTHER'}},{stage:{...stage,settled_stage_method_id:'different'}},{stage:{...stage,status:'HOLD'}},{stage:{...stage,modeledReference:{...stage.modeledReference,actual_phenology_established:true}}},{proof:{...proof,source_snapshot_sha256:hex(2)}},{current:{snapshot:{...snapshot,days:[]},stage}}])assert.equal(valid({...params,...bad}),false);
});
const {program_id:_p,program_fact_id:_f,...baseScope}=scope,until=now+3600000,sourceAdmission={scope:baseScope,program_fact_id,approval_ref:'root-source-owner',valid_until_ms:until,test_only:true,production_hold:true,physical_execution:false,source_lane:'SIMULATED_DEV_ONLY',readCurrentSupport:()=>null};
const cfg={writerPool:{},scope,approval_ref,started_at_ms:now-10,valid_until_ms:until,mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,current:()=>false,sourceAdmission,readCurrentClosedHour:()=>null,generic_model_approval_ref:'water-permit'};
test('generic settled native source cannot piggyback old generic source or skip independent method/custody callback',async()=>{
 assert.throws(()=>producer({...cfg,generic_settled_source_approval_ref:source_approval_ref}),/GENERIC_SETTLED_SOURCE_ADMISSION_REQUIRED/);
 assert.throws(()=>producer({...cfg,generic_model_approval_ref:undefined,generic_settled_source_approval_ref:source_approval_ref,readCurrentGenericSettledSource:()=>null}),/GENERIC_SETTLED_SOURCE_ADMISSION_REQUIRED/);
 assert.throws(()=>producer({...cfg,generic_settled_source_approval_ref:cfg.generic_model_approval_ref,readCurrentGenericSettledSource:()=>null}),/GENERIC_SETTLED_SOURCE_ADMISSION_REQUIRED/);
 assert.equal((await producer({...cfg,generic_settled_source_approval_ref:source_approval_ref,readCurrentGenericSettledSource:()=>null})(new Date(now).toISOString())).reason,'MCFT_I1_SOURCE_OR_ENV_UNAVAILABLE');
});
const world={scope,approval_ref:'root-source-owner',installation_ref:'root-support',device_id:'probe',mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,valid_until_ms:until,root_zone_depth_mm:1000,area_ha:1,hourly_et0_mm:.25,hourly_rainfall_mm:0,initial_vwc_percent:25,field_capacity_fraction:.3,wilting_point_fraction:.1,saturation_fraction:.5,generic_model_approval_ref:'water-permit',generic_settled_source_approval_ref:source_approval_ref};
test('settled provider needs separate independent live ports; revoked source no writes or legacy stage fallback',async()=>{
 let calls=0;const p={...cfg,readerPool:{},sourceCurrent:()=>false,readStageKc:()=>{calls++;return null;},readDeviceBinding:()=>{calls++;return null;},worldAdmission:world,settledThermalSource:{readCurrentSettledThermalHistory:()=>{calls++;return null;},assertCurrentSettledThermalHistory:()=>false}};
 assert.throws(()=>provider(p),/GENERIC_SETTLED_SOURCE_ADMISSION_REQUIRED/);
 const s=provider({...p,readCurrentSettledStage:()=>{calls++;return null;},assertCurrentSettledStage:()=>false});
 assert.equal((await s.refresh()).reason,'MCFT_I1_SOURCE_REVOKED');assert.equal(s.readCurrentLogicalHour(),null);assert.equal(await s.readCycleProof('unknown'),null);assert.equal(calls,0);s.close();
});

test('independent settled modeled season period uses its original dates, never the actual closed H',()=>{
 const season={start_date:'2027-05-01',end_date:'2027-10-31'},source={modeled_sowing_day:'2027-05-10',logical_as_of:'2027-07-20T12:00:00.000Z',days:Array.from({length:71},(_,i)=>({logical_day:new Date(Date.parse('2027-05-10T00:00:00.000Z')+i*86400000).toISOString().slice(0,10)}))};
 assert.equal(validPeriod(source,season),true);
 for(const bad of [{...source,logical_as_of:'2026-12-30T18:00:00.000Z'},{...source,logical_as_of:'2027-07-21T12:00:00.000Z'},{...source,logical_as_of:'2027-07-20T00:00:00.000Z'},{...source,modeled_sowing_day:'2027-02-30'},{...source,days:[]},{...source,days:[...source.days.slice(0,-1),{logical_day:'2027-07-18'}]}])assert.equal(validPeriod(bad,season),false);
 assert.equal(validPeriod(source,{...season,start_date:'2027-05-11'}),false);
 assert.equal(validPeriod(source,{...season,end_date:'2027-07-19'}),false);
 assert.equal(validPeriod(source,{...season,end_date:'2027-07-20'}),true);
});

test('direct scientific consumption joins the same in-flight source, preserving complete later native proof read',async()=>{
 const {readDirectI1PublishedInputsV1:read}=await import('./manager-local-i1-scientific-source.mjs');
 const {readCurrentGenericSettledSourceV1:currentSource}=await import('./manager-local-i1-closed-hour-simulation.mjs');
 const logical_time=new Date(Math.floor(Date.now()/3600000)*3600000).toISOString(),exactStage={...stage,logical_time};
 const run=async(parallel,withdraw=false)=>{
  let launches=0,reads=0,current=true,active=null;
  const derive=()=>{reads++;if(active)return active;launches++;
   active=new Promise(resolve=>setTimeout(()=>{if(withdraw)current=false;resolve(current?{snapshot,stage:exactStage}:null);},15)).finally(()=>active=null);
   return active;
  };
  const check=()=>currentSource({scope,logical_time,target:scope,currentLogicalHour:()=>logical_time,sourceApprovalRef:source_approval_ref,
    settledThermalSource:{assertCurrentSettledThermalHistory:x=>current&&digest(x)===digest(snapshot)},readCurrentSettledStage:derive,
    assertCurrentSettledStage:(x,y)=>current&&digest(x)===digest(exactStage)&&digest(y)===digest(snapshot),valid:()=>current});
  // The pair port still performs two fresh native preparation boundaries;
  // only the initial source stage can share the already in-flight proof.
  const ports={selectStage:check,readSource:check,readPair:async()=>{const a=await check();if(!a)return null;const b=await check();return b&&digest(a)===digest(b)?b:null;}};
  const result=parallel?await read(ports):[await ports.selectStage(),await ports.readSource(),await ports.readPair()];
  return {result,launches,reads};
 };
 const baseline=await run(false),next=await run(true);
 assert.equal(baseline.launches,4);assert.equal(next.launches,2);assert.equal(baseline.reads,4);assert.equal(next.reads,4);
 assert.deepEqual(next.result,baseline.result);assert(next.result.every(Boolean));
 const denied=await run(true,true);assert.deepEqual(denied.result,[null,null,null]);
 console.log('DIRECT_I1_SAME_H_SOURCE_JOIN_PROFILE',JSON.stringify({old_full_launches:baseline.launches,new_full_launches:next.launches,unchanged_checks:next.reads,revoked_denied:true,scope:'LOCAL_PORT_COMPARISON_NOT_ACTUAL_NATIVE_PUBLICATION'}));
});
test('published settled hour does not republish on idle timer, but reopens original next-hour or exceptional window',async()=>{
 const {settledNativePairPollNeededV1:needed}=await import('./manager-local-i1-closed-hour-simulation.mjs');
 const H=Math.floor(Date.now()/3600000)*3600000,p={settled:true,published:true,valid:true,lastEffect:null,effectPending:false,now:H+10000,logicalHour:H};
 assert.equal(needed(p),false);
 for(const x of [{settled:false},{published:false},{valid:false},{lastEffect:{receipt_id:'r'}},{effectPending:true},{now:H+55*60000}])assert.equal(needed({...p,...x}),true);
});

test('the precommit boundary gate reports the actual first hold without additional current reads',async()=>{
 const {readI1PrecommitBoundaryHoldV1:check}=await import('./manager-local-i1-closed-hour-simulation.mjs');
 const run=({boundaryRows=1,closed=false,expires=100,H=90,host=true,source=true,times=[20,20]}={})=>{
  const reads=[];let index=0;
  const reason=check({boundaryRows,closed,expires,H,current:()=>{reads.push('host');return host;},sourceCurrent:()=>{reads.push('source');return source;},clock:()=>{reads.push('clock');return times[index++];}});
  return {reason,reads};
 };
 assert.deepEqual(run(),{reason:null,reads:['clock','host','source','clock']});
 assert.deepEqual(run({boundaryRows:0,host:false}),{reason:'MCFT_I1_EXACT_BOUNDARY_UNAVAILABLE',reads:[]});
 assert.deepEqual(run({boundaryRows:2}),{reason:'MCFT_I1_EXACT_BOUNDARY_UNAVAILABLE',reads:[]});
 assert.deepEqual(run({closed:true}),{reason:'MCFT_I1_SOURCE_CLOSED',reads:[]});
 assert.deepEqual(run({times:[100]}),{reason:'MCFT_I1_SOURCE_AUTHORIZATION_WINDOW_ENDED',reads:['clock']});
 assert.deepEqual(run({host:false}),{reason:'MCFT_I1_HOST_NOT_CURRENT',reads:['clock','host']});
 assert.deepEqual(run({source:false}),{reason:'MCFT_I1_ROOT_SOURCE_NOT_CURRENT',reads:['clock','host','source']});
 assert.deepEqual(run({times:[20,90]}),{reason:'MCFT_I1_ACTUAL_SAMPLE_WINDOW_MISSED',reads:['clock','host','source','clock']});
});

test('native source consumption joins one independently refreshing thermal read after a ready same-hour stage, never accepting a changed or revoked snapshot',async()=>{
 const {readCurrentGenericSettledSourceV1:read}=await import('./manager-local-i1-closed-hour-simulation.mjs');
 const H=new Date(Math.floor(Date.now()/3600000)*3600000).toISOString(),exactStage={...stage,logical_time:H};
 let allowed=true,thermalCurrent=false,reads=0,outcome='same',hour=H,stageCurrent=true;
 // This is a port/routing fixture only: no scientific proof or native result
 // is created. The production provider supplies the original independently
 // validated thermal snapshot and stage assertions.
 const thermal={assertCurrentSettledThermalHistory:x=>thermalCurrent&&digest(x)===digest(snapshot),async readCurrentSettledThermalHistory(){
  reads++;await new Promise(r=>setImmediate(r));
  if(outcome==='revoked')allowed=false;
  if(outcome==='rolled')hour=new Date(Date.parse(H)+3600000).toISOString();
  if(outcome==='changed')return {...snapshot,content_sha256:'f'.repeat(64)};
  thermalCurrent=true;return structuredClone(snapshot);
 }};
 const args={scope,logical_time:H,target:scope,currentLogicalHour:()=>hour,sourceApprovalRef:source_approval_ref,settledThermalSource:thermal,
  readCurrentSettledStage:()=>({snapshot,stage:exactStage}),
  assertCurrentSettledStage:(x,y)=>allowed&&stageCurrent&&thermalCurrent&&digest(x)===digest(exactStage)&&digest(y)===digest(snapshot),valid:()=>allowed};
 assert.deepEqual(await read(args),{snapshot,stage:exactStage});assert.equal(reads,1);
 assert.deepEqual(await read(args),{snapshot,stage:exactStage});assert.equal(reads,1,'already-current proof does not request another thermal read');
 for(const mode of ['changed','revoked','rolled']){
  thermalCurrent=false;allowed=true;hour=H;outcome=mode;
  assert.equal(await read(args),null);assert.equal(reads,['changed','revoked','rolled'].indexOf(mode)+2);
 }
 allowed=true;thermalCurrent=false;hour=H;outcome='same';stageCurrent=false;
 assert.equal(await read(args),null);assert.equal(reads,5);
 const before=reads;assert.equal(await read({...args,scope:{...scope,field_id:'foreign'}}),null);assert.equal(reads,before);
});

test('published exact pair joins a transiently unavailable original proof before native reread; changed hour, source or pair remains denied',async()=>{
 const {recoverCurrentPublishedSettledPairV1:recover}=await import('./manager-local-i1-closed-hour-simulation.mjs');
 const h=new Date(Math.floor(Date.now()/3600000)*3600000).toISOString();
 const exactStage={...stage,logical_time:h};
 let live=true,current=false,reads=0,mode='same',pins={logical_time:h,source_ref:'retained-original',exact_pair:{state:'original-state',forecast:'original-forecast'},snapshot,stage:exactStage};
 const input={logicalTime:h,readPins:()=>structuredClone(pins),assertWindow:()=>live,assertPair:()=>live&&current,
  readFresh:async()=>{reads++;await new Promise(r=>setImmediate(r));current=true;
   if(mode==='withdraw')live=false;
   if(mode==='pair')pins={...pins,exact_pair:{...pins.exact_pair,state:'another'}};
   if(mode==='hour')pins={...pins,logical_time:new Date(Date.parse(h)+3600000).toISOString()};
   return {snapshot:mode==='source'?{...snapshot,content_sha256:hex(8)}:snapshot,stage:exactStage};}};
 assert.equal(await recover(input),true);assert.equal(reads,1);
 assert.equal(await recover(input),true);assert.equal(reads,1);
 for(const bad of ['source','pair','hour','withdraw']){
  current=false;live=true;mode=bad;pins={logical_time:h,source_ref:'retained-original',exact_pair:{state:'original-state',forecast:'original-forecast'},snapshot,stage:exactStage};
  assert.equal(await recover(input),false,bad);
 }
 assert.equal(reads,5);
 assert.equal(await recover(input),false);assert.equal(reads,5);
});

test('existing publication uses one full native refresh, not a preliminary stage recovery and then another refresh',async()=>{
 const {refreshExactPublishedSettledPairV1:refresh}=await import('./manager-local-i1-closed-hour-simulation.mjs');
 const logicalTime=new Date(Math.floor(Date.now()/3600000)*3600000).toISOString(),exact_pair={state:'original-state',forecast:'original-forecast'};
 const initial={logical_time:logicalTime,source_ref:'original-source',snapshot,stage:{...stage,logical_time:logicalTime},exact_pair};
 let pins=structuredClone(initial),live=true,current=false,reads=0,mode='same';
 const args={logicalTime,readPins:()=>structuredClone(pins),assertWindow:()=>live,assertPair:()=>live&&current,
  refreshNative:async()=>{reads++;current=true;
   if(mode==='withdraw')live=false;
   if(mode==='pair')pins={...pins,exact_pair:{...exact_pair,state:'changed'}};
   if(mode==='source')pins={...pins,source_ref:'changed'};
   if(mode==='hour')pins={...pins,logical_time:new Date(Date.parse(logicalTime)+3600000).toISOString()};
   if(mode==='stage')pins={...pins,stage:{...pins.stage,crop_stage_code:'changed'}};
   if(mode==='hold')return {status:'HOLD'};
   if(mode==='result')return {status:'NATIVE_PAIR_RETAINED',logical_time:logicalTime,exact_pair:{...exact_pair,state:'other'}};
   if(mode==='not-current')current=false;
   return {status:'NATIVE_PAIR_RETAINED',logical_time:logicalTime,exact_pair};
  }};
 assert.equal((await refresh(args))?.status,'NATIVE_PAIR_RETAINED');assert.equal(reads,1);
 for(const bad of ['withdraw','pair','source','hour','stage','hold','result','not-current']){
  live=true;current=false;mode=bad;pins=structuredClone(initial);
  assert.equal(await refresh(args),null,bad);
 }
 assert.equal(reads,9);
 live=false;assert.equal(await refresh(args),null);assert.equal(reads,9);
});

test('fresh publication handoff accepts only the exact single-use current result and rechecks stage/source before pair read',async()=>{
 const {isFreshSettledPublicationV1:guard}=await import('./manager-local-i1-closed-hour-simulation.mjs');
 const {readDirectI1PublishedInputsV1:read}=await import('./manager-local-i1-scientific-source.mjs');
 const logicalTime='2027-01-02T09:00:00.000Z',exact_pair={state:'exact-state',forecast:'exact-forecast'};
 const receipt={status:'NATIVE_PAIR_RETAINED',logical_time:logicalTime,exact_pair};
 let live=true,used=null,pair=exact_pair,reads=0,stageReady=false,sourceCurrent=false;
 const check=x=>guard({receipt:x,lastResult:receipt,usedReceipt:used,logicalTime,publishedPair:pair,assertCurrent:()=>live&&stageReady&&sourceCurrent});
 assert.equal(check(receipt),false); // no fresh stage/source
 const stage={result:{status:'STAGE_KC_READY'}},source={fact_id:'exact-source'};
 const args={freshPublication:receipt,selectStage:async()=>{await new Promise(r=>setImmediate(r));stageReady=true;return stage;},readSource:async()=>{await new Promise(r=>setImmediate(r));sourceCurrent=true;return source;},readPair:async x=>{reads++;if(!check(x))return null;used=x;return exact_pair;}};
 assert.deepEqual(await read(args),[stage,source,exact_pair]);assert.equal(reads,1);
 assert.equal(check(receipt),false); // consumed
 used=null;assert.equal(check(structuredClone(receipt)),false); // copy is not a handoff
 live=false;assert.equal(check(receipt),false);live=true;
 pair={...exact_pair,state:'other'};assert.equal(check(receipt),false);pair=exact_pair;
 assert.equal(guard({receipt,lastResult:receipt,logicalTime:'2027-01-02T10:00:00.000Z',publishedPair:pair,assertCurrent:()=>true}),false);
 assert.deepEqual(await read({...args,readSource:async()=>null}),[stage,null,null]);assert.equal(reads,1);
});
