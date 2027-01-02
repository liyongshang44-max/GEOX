// Explicit independent TEST_ONLY world's device/forcing adapter for the
// ordinary manager host. No field/plan creation, no science/threshold/dose
// decision, no production execution; I1 publication uses actual closed hour.
import {createManagerI1ClosedHourNativeSourceV1,validGenericSettledI1SourceProofV1} from '../../../apps/server/src/services/manager_i1_closed_hour_native_source_v1.ts';
import {ingestTelemetryV1} from '../../../apps/server/src/services/telemetry_ingest_service_v1.ts';
import {semanticHashV1 as hash} from '../../../apps/server/src/domain/twin_runtime/canonical_identity_v1.ts';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {PostgresFieldTwinSnapshotRepositoryV1} from '../../../apps/server/src/repositories/field_twin_read_model/postgres_field_twin_snapshot_repository_v1.ts';
import {readCustomerNativeRuntimeSnapshotV1} from '../../../apps/server/src/repositories/field_twin_read_model/postgres_customer_native_runtime_read_repository_v1.ts';
const hour=3600000,iso=t=>new Date(t).toISOString(),decimal=n=>n.toFixed(6);
const keys=['tenant_id','project_id','group_id','field_id','season_id','zone_id','program_id','program_fact_id'];
const same=(a,b,ks=keys)=>ks.every(k=>typeof a?.[k]==='string'&&a[k]===b?.[k]);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const endTime=x=>x instanceof Date?x.getTime():Date.parse(x);
const source='device_simulator_v1',sourceType='test-only/independent-source-admission/v1';
// Select only a real upcoming boundary; elapsed time is not a replayable
// observation. Does not read work or authorization state.
export function nextIndependentActualClosedHourV1(now,currentHour){
 if(!Number.isSafeInteger(now)||!Number.isSafeInteger(currentHour)||currentHour%hour!==0||now<currentHour)return null;
 return Math.floor(now/hour)*hour+hour;
}
// Preserve the original predicate order and short-circuit checks. The
// boundary gate returns the first exact failed condition, with no extra
// source/authority reads or logging. A HOLD never authorizes work.
export function readI1PrecommitBoundaryHoldV1({boundaryRows,closed,expires,current,sourceCurrent,H,clock=Date.now}){
 if(boundaryRows!==1)return 'MCFT_I1_EXACT_BOUNDARY_UNAVAILABLE';
 if(closed)return 'MCFT_I1_SOURCE_CLOSED';
 if(clock()>=expires)return 'MCFT_I1_SOURCE_AUTHORIZATION_WINDOW_ENDED';
 if(current()!==true)return 'MCFT_I1_HOST_NOT_CURRENT';
 if(sourceCurrent()!==true)return 'MCFT_I1_ROOT_SOURCE_NOT_CURRENT';
 if(clock()>=H)return 'MCFT_I1_ACTUAL_SAMPLE_WINDOW_MISSED';
 return null;
}
const hold=reason=>({status:'HOLD',reason,test_only:true,production_hold:true,physical_execution:false,action_authority:false});
// Same existing independent receipt/effect verification for both the just
// completed cycle and immutable historical predecessor. This is a read only
// custody check, never a current irrigation grant, source, or reapplication.
export async function readRetainedI1WaterEffectProofV1({db,target,approval_ref,device_id,saturation_fraction,generic,prev,expectedEffect,valid}){
 if(!valid()||!prev||!id(prev.observation_fact_id))return null;
  const events=(await db.query(`SELECT fact_id,record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1'
    AND record_json#>>'{payload,approval_ref}'=$1 AND record_json#>>'{payload,program_fact_id}'=$2
    AND ((record_json#>>'{payload,kind}'='RECEIPT' AND record_json#>>'{payload,body,event,receipt,source_event_ref}'=$3)
      OR (record_json#>>'{payload,kind}'='CLAIM' AND record_json#>>'{payload,body,event,reservation,source_event_ref}'=$3)) LIMIT 4`,[approval_ref,target.program_fact_id,prev.observation_fact_id])).rows;
  const receipts=events.filter(r=>r.record_json?.payload?.kind==='RECEIPT');
  if(events.length>2||receipts.length>1||events.length&&!receipts.length)return null;
  if(!receipts.length){
   // A no-work interval retains the independently admitted world storage
   // observation assumptions, not a synthetic accounting or action claim.
   return expectedEffect?null:{cycle:prev,after_vwc_percent:null};
  }
  const r=receipts[0],receipt=r.record_json?.payload?.body?.event?.receipt;
  if(!receipt||!expectedEffect?.observation_fact_id||receipt.receipt_id!==expectedEffect.receipt_id||
    receipt.program_fact_id!==target.program_fact_id||receipt.approval_ref!==approval_ref||receipt.source_event_ref!==prev.observation_fact_id||
    !same(receipt.scope,target,keys.filter(k=>k!=='zone_id'&&k!=='program_fact_id'))||receipt.test_only!==true||
    receipt.physical_execution!==false||receipt.native_receipt!==false)return null;
  const effectId='test-effect-'+hash({scope:target,receipt:receipt.receipt_id}).slice(7,39);
  const rows=(await db.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[[effectId,effectId+'-result']])).rows;
  const claim=rows.find(x=>x.fact_id===effectId),result=rows.find(x=>x.fact_id===effectId+'-result'),a=claim?.record_json?.payload,z=result?.record_json?.payload;
  if(rows.length!==2||claim.source!=='test-only/independent-source-effect/v1'||result.source!==claim.source||
   claim.record_json.type!=='simulated_environment_effect_claim_v1'||result.record_json.type!=='simulated_environment_effect_result_v1'||
   !a||!z||!same(a.scope,target)||!same(z.scope,target)||a.receipt_id!==receipt.receipt_id||
   a.receipt_fact_id!==r.fact_id||a.receipt_sha256!==hash(receipt)||hash(a)!==hash(Object.fromEntries(Object.entries(z).filter(([k])=>k!=='observation_receipt')))||
   typeof z.after_vwc_percent!=='number'||!Number.isFinite(z.after_vwc_percent)||z.after_vwc_percent/100>saturation_fraction||
   z.observation_receipt?.observation_fact_id!==expectedEffect.observation_fact_id||Date.parse(z.observation_receipt.actual_commit_ack_at)>Date.now()||
   endTime(result.occurred_at)<endTime(claim.occurred_at))return null;
  const observed=(await db.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=$1',[z.observation_receipt.observation_fact_id])).rows;
  const ob=observed[0]?.record_json;
  if(observed.length!==1||observed[0].source!=='simulator'||ob?.type!=='device_observation_v1'||
   !same(ob.entity,target,['tenant_id','project_id','group_id','field_id'])||ob.entity.device_id!==device_id||
   ob.payload?.source_fact_id!==z.observation_receipt.raw_fact_id||ob.payload?.unit!=='%VWC'||ob.payload?.value!==z.after_vwc_percent||
   ob.payload?.dev_source!=='DEVICE_SIMULATOR_V1'||ob.payload?.is_simulated!==true||ob.payload?.formal_eligible!==false||!valid())return null;
  if(generic){
   const raw=(await db.query('SELECT occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[z.observation_receipt.raw_fact_id])).rows,rawRow=raw[0],j=rawRow?.record_json,p=j?.payload;
   if(raw.length!==1||rawRow.source!==source||j?.type!=='raw_telemetry_v1'||j.entity?.tenant_id!==target.tenant_id||j.entity?.device_id!==device_id||
    p?.source!==source||p.metric!=='soil_moisture'||p.unit!=='%VWC'||p.value!==z.after_vwc_percent||p.dev_source!=='DEVICE_SIMULATOR_V1'||p.is_simulated!==true||p.formal_eligible!==false||
    endTime(rawRow.occurred_at)!==p.ts_ms||p.ts_ms!==Date.parse(z.observation_receipt.observed_at)||Date.parse(z.observation_receipt.actual_commit_ack_at)<p.ts_ms||!valid())return null;
  }
  const effect={receipt_id:receipt.receipt_id,receipt_fact_id:r.fact_id,result_fact_id:result.fact_id,result_sha256:hash(z),observation_fact_id:observed[0].fact_id};
  if(prev.effect&&hash(effect)!==hash(prev.effect))return null;
  return {cycle:{...prev,effect},after_vwc_percent:z.after_vwc_percent};
}
// The current holder and retained prior are intentionally separate.
export function retainedWaterEffectConfirmationCycleV1({receipt_id,latest_effect,previous_cycle,logical_hour_ms,generic,has_current_pair}){
 if(!id(receipt_id))return null;
 if(latest_effect?.receipt_id===receipt_id&&has_current_pair)return 'CURRENT';
 if(generic&&previous_cycle?.effect?.receipt_id===receipt_id&&Number.isSafeInteger(logical_hour_ms)&&Date.parse(previous_cycle.logical_time)<logical_hour_ms)return 'HISTORICAL';
 return null;
}
// Poll only the independent sample/publication window. After a settled
// closed hour has been published, consumer reads still use refresh() and
// perform the original complete native/source verification. A timer must
// not launch another identical publication merely because five seconds pass.
export function settledNativePairPollNeededV1({settled,published,valid,lastEffect,effectPending,now,logicalHour}){
 return !settled||!published||!valid||!!lastEffect||!!effectPending||now>=logicalHour+hour-5*60000;
}
// A concurrently refreshing thermal/current-stage reader can temporarily
// make the already-retained native pair's synchronous proof unavailable.
// Recover only the very same current pair, by the original fresh source
// reader. Never use this as a historical or alternate source.
export async function recoverCurrentPublishedSettledPairV1({logicalTime,readPins,assertWindow,assertPair,readFresh}){
 if(!assertWindow())return false;
 if(assertPair())return true;
 const observed=readPins(),pins=observed?structuredClone(observed):null;
 if(!pins||pins.logical_time!==logicalTime||!pins.snapshot||!pins.stage)return false;
 const fresh=await readFresh();
 const after=readPins();
 return !!fresh&&!!after&&after.logical_time===logicalTime&&digest(after)===digest(pins)&&
  digest(fresh.snapshot)===digest(pins.snapshot)&&digest(fresh.stage)===digest(pins.stage)&&
  assertWindow()===true&&assertPair()===true;
}
// Retained addresses are routing pins only. The original native writer
// performs its complete independently current prepare() checks, including
// the direct stage and all DB evidence, even for an already retained pair.
// A fresh returned pair may be consumed only if none of the prior exact
// pins changed and the final proof is current.
export async function refreshExactPublishedSettledPairV1({logicalTime,readPins,assertWindow,assertPair,refreshNative}){
 if(!assertWindow())return null;
 const observed=readPins(),pins=observed?structuredClone(observed):null;
 if(!pins||pins.logical_time!==logicalTime||!pins.snapshot||!pins.stage||!pins.exact_pair)return null;
 const result=await refreshNative(),after=readPins();
 return result?.status==='NATIVE_PAIR_RETAINED'&&result.logical_time===logicalTime&&!!result.exact_pair&&
  digest(result.exact_pair)===digest(pins.exact_pair)&&!!after&&digest(after)===digest(pins)&&
  assertWindow()===true&&assertPair()===true?result:null;
}
// A publication handoff exists only in the call that just completed the
// original native verification. No detached/copyable or repeatable token.
export function isFreshSettledPublicationV1({receipt,lastResult,usedReceipt,logicalTime,publishedPair,assertCurrent}){
 try{return !!receipt&&receipt===lastResult&&receipt!==usedReceipt&&receipt.status==='NATIVE_PAIR_RETAINED'&&
  receipt.logical_time===logicalTime&&!!receipt.exact_pair&&!!publishedPair&&hash(receipt.exact_pair)===hash(publishedPair)&&assertCurrent()===true;}catch{return false;}
}
export async function readCurrentGenericSettledSourceV1({scope,logical_time,target,currentLogicalHour,sourceApprovalRef,settledThermalSource,readCurrentSettledStage,assertCurrentSettledStage,valid,mark}){
 if(!valid()||!same(scope,target)||logical_time!==currentLogicalHour())return null;
 // The original direct ADR derivation independently reads this thermal
 // provider (including the standard climate recheck). Ask it for the
 // exact snapshot from the current invocation, not an earlier cache, so
 // a competing same-H consumer cannot start another read before it joins.
 const proof=await readCurrentSettledStage({scope:target,logical_time,include_source_snapshot:true});if(typeof mark==='function')mark('stage_kc');
 const snapshot=proof?.snapshot,stage=proof?.stage;
 if(!snapshot||!same(snapshot.anchor?.scope,target,keys.filter(k=>k!=='zone_id'))||snapshot.anchor?.source_approval_ref!==sourceApprovalRef||
    !stage||stage.status!=='STAGE_KC_READY'||!same(stage.scope,target)||stage.program_fact_id!==target.program_fact_id||stage.logical_time!==logical_time||stage.settled_source_snapshot_sha256!==snapshot.content_sha256||
    !valid()||logical_time!==currentLogicalHour())return null;
 // An independent thermal refresh can start immediately after ADR returns
 // a ready stage. Join the original source read once; only the byte-exact
 // same snapshot may continue, and all original live stage and source
 // assertions still run after it. A new observation, next hour, withdrawal
 // or pending/unknown proof stays HOLD.
 if(!settledThermalSource.assertCurrentSettledThermalHistory(snapshot)){
  if(typeof settledThermalSource.readCurrentSettledThermalHistory!=='function')return null;
  const fresh=await settledThermalSource.readCurrentSettledThermalHistory();
  if(!fresh||digest(fresh)!==digest(snapshot)||!valid()||logical_time!==currentLogicalHour())return null;
 }
 if(!settledThermalSource.assertCurrentSettledThermalHistory(snapshot))return null;
 if(typeof mark==='function')mark('thermal_snapshot');
 if(!assertCurrentSettledStage(stage,snapshot)||!settledThermalSource.assertCurrentSettledThermalHistory(snapshot)||!valid()||logical_time!==currentLogicalHour())return null;
 return {snapshot,stage};
}
export function prepareManagerLocalI1ClosedHourSimulationV1({writerPool,readerPool,scope,approval_ref,started_at_ms,valid_until_ms,current,sourceCurrent,readStageKc,readDeviceBinding,worldAdmission,calendarSource,settledThermalSource,readCurrentSettledStage,assertCurrentSettledStage}){
 const w=structuredClone(worldAdmission),target=Object.freeze({...scope}),base=Object.fromEntries(keys.slice(0,6).map(k=>[k,target[k]]));
 if(!same(target,target)||!id(approval_ref)||!id(w?.approval_ref)||w.approval_ref===approval_ref||!id(w.installation_ref)||!id(w.device_id)||
   w.mode!=='TEST_ONLY'||w.source_lane!=='SIMULATED_DEV_ONLY'||w.production_hold!==true||w.physical_execution!==false||
   !Number.isSafeInteger(started_at_ms)||!Number.isSafeInteger(valid_until_ms)||!Number.isSafeInteger(w.valid_until_ms)||!same(w.scope,target)||
   ![w.root_zone_depth_mm,w.area_ha,w.hourly_et0_mm,w.hourly_rainfall_mm,w.initial_vwc_percent,w.field_capacity_fraction,w.wilting_point_fraction,w.saturation_fraction].every(Number.isFinite)||
   w.root_zone_depth_mm<=0||w.root_zone_depth_mm>3000||w.area_ha<=0||w.hourly_et0_mm<0||w.hourly_et0_mm>2||w.hourly_rainfall_mm<0||w.hourly_rainfall_mm>100||
   !(0<w.wilting_point_fraction&&w.wilting_point_fraction<w.field_capacity_fraction&&w.field_capacity_fraction<w.saturation_fraction&&w.saturation_fraction<1)||
   w.initial_vwc_percent/100<w.wilting_point_fraction||w.initial_vwc_percent/100>w.saturation_fraction||
   typeof current!=='function'||typeof sourceCurrent!=='function'||typeof readStageKc!=='function'||typeof readDeviceBinding!=='function'||!writerPool||!readerPool||calendarSource!==undefined&&(typeof calendarSource.annotateRaw!=='function'||typeof calendarSource.flush!=='function'||typeof calendarSource.readCalendarState!=='function'))
  throw Error('MCFT_INDEPENDENT_SIMULATED_WORLD_ADMISSION_REQUIRED');
 // Explicit separate admission for more than one real closed hour. Legacy
 // owner grants still permit one cycle only; never extend any expiry.
 const generic=w.generic_model_approval_ref!==undefined;
 if(generic&&(!id(w.generic_model_approval_ref)||[w.approval_ref,approval_ref].includes(w.generic_model_approval_ref)||w.cycle_limit!==undefined||w.multi_cycle_approval_ref!==undefined))throw Error('MCFT_GENERIC_SOURCE_ADMISSION_REQUIRED');
 const settled=w.generic_settled_source_approval_ref!==undefined||settledThermalSource!==undefined||readCurrentSettledStage!==undefined||assertCurrentSettledStage!==undefined;
 if(settled&&(!generic||calendarSource||!id(w.generic_settled_source_approval_ref)||[w.approval_ref,approval_ref,w.generic_model_approval_ref].includes(w.generic_settled_source_approval_ref)||
  ![settledThermalSource?.readCurrentSettledThermalHistory,settledThermalSource?.assertCurrentSettledThermalHistory,readCurrentSettledStage,assertCurrentSettledStage].every(x=>typeof x==='function')))throw Error('MCFT_GENERIC_SETTLED_SOURCE_ADMISSION_REQUIRED');
 const limit=w.cycle_limit??1;
 if(![1,2].includes(limit)||limit===2&&(!id(w.multi_cycle_approval_ref)||[w.approval_ref,approval_ref].includes(w.multi_cycle_approval_ref)))throw Error('MCFT_MULTI_CYCLE_SOURCE_ADMISSION_REQUIRED');
 const expires=Math.min(valid_until_ms,w.valid_until_ms),valid=()=>!closed&&Date.now()<expires&&current()===true&&sourceCurrent()===true;
 const db=writerPool,repo=new PostgresFieldTwinSnapshotRepositoryV1(readerPool);
 let closed=false,timer=null,active=null,effectPromise=null,lastObs=null,retained=null,published=null,latestStage=null,vwc=w.initial_vwc_percent,lastEffect=null,previousCycle=null,calendarObservation=null,lastResult=hold('MCFT_I1_WAIT_FOR_ACTUAL_CLOSED_HOUR');
 const firstH=Math.floor(started_at_ms/hour)*hour+hour;
 let H=firstH,logical=iso(H),cycle=1;
 const supportRef='test:root-'+hash({scope:target,installation:w.installation_ref}).slice(7,39);
 const listeners=new Set(),notify=()=>{if(lastObs)for(const fn of listeners)try{fn(lastObs);}catch{}};
 async function currentProgram(){
  const p=(await db.query(`SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE source='manager/field-program/v1' AND record_json->>'type'='field_program_v1' AND record_json#>>'{payload,tenant_id}'=$1 AND record_json#>>'{payload,project_id}'=$2 AND record_json#>>'{payload,group_id}'=$3 AND record_json#>>'{payload,field_id}'=$4 AND record_json#>>'{payload,program_id}'=$5 ORDER BY occurred_at DESC,fact_id DESC LIMIT 2`,[target.tenant_id,target.project_id,target.group_id,target.field_id,target.program_id])).rows;
  const r=p[0],payload=r?.record_json?.payload;
  if(!r||r.fact_id!==target.program_fact_id||!same(payload,target,keys.filter(k=>k!=='zone_id'&&k!=='program_fact_id'))||endTime(r.occurred_at)>started_at_ms||!['DRAFT','ACTIVE'].includes(payload.status)||p[1]&&endTime(p[1].occurred_at)===endTime(r.occurred_at)||Number(payload.targets?.planned_area_ha)!==w.area_ha)return null;
  return {fact_id:r.fact_id,source:r.source,occurred_at:iso(endTime(r.occurred_at)),payload};
 }
 async function binding(){if(!valid())return null;const b=await readDeviceBinding(w.device_id);if(!b||b.device_id!==w.device_id||b.template_code!=='soil_probe'||!Number.isSafeInteger(b.field_bound_ts_ms)||!id(b.registration_fact_id)||!id(b.binding_fact_id)||!Array.isArray(b.skill_refs)||!b.skill_refs.length)return null;return b;}
 async function readCurrentSupport(){
  const b=await binding();if(!b)return null;
  // Installation authority is separate from a device's soil-probe descriptor.
  const support={scope:base,device_id:b.device_id,field_bound_ts_ms:b.field_bound_ts_ms,binding_id:'test:bind-'+hash({ref:b.binding_fact_id,installation:w.installation_ref}).slice(7,39),test_only:true,
    support:{kind:'SYNTHETIC_ROOT_ZONE_MEAN',root_zone_depth_mm:decimal(w.root_zone_depth_mm),support_ref:supportRef}};
  support.operator={test_only:true,kind:'SYNTHETIC_ROOT_ZONE_MEAN_H1_V1',binding_id:support.binding_id,support_ref:supportRef,observation_variance:0.000025,variance_source_ref:'test:'+w.installation_ref+':variance',effective_from:iso(b.field_bound_ts_ms),effective_until:iso(generic?H+75*hour:firstH+(limit+75)*hour)};
  const entry={support:{...support,ref:{ref:support.binding_id,hash:hash(support)}},installation_ref:w.installation_ref,registration_fact_id:b.registration_fact_id,template_code:b.template_code,skill_refs:b.skill_refs,source,max_age_ms:900000};
  return [{...entry,content_sha256:hash(entry)}];
 }
 const sourceAdmission={scope:base,program_fact_id:target.program_fact_id,approval_ref:w.approval_ref,valid_until_ms:expires,test_only:true,production_hold:true,physical_execution:false,source_lane:'SIMULATED_DEV_ONLY',readCurrentSupport};
 async function readCurrentGenericSettledSource(s,h,mark=null){
  if(!settled)return null;
  return readCurrentGenericSettledSourceV1({scope:s,logical_time:h,target,currentLogicalHour:()=>logical,sourceApprovalRef:w.generic_settled_source_approval_ref,settledThermalSource,readCurrentSettledStage,assertCurrentSettledStage,valid,mark});
 }
 const proofCurrent=(proof,stage)=>!settled||!!proof&&!!stage&&settledThermalSource.assertCurrentSettledThermalHistory(proof.source_snapshot)===true&&assertCurrentSettledStage(stage,proof.source_snapshot)===true;
 // Native publication already independently reads the retained source fact,
 // current generic settled stage/snapshot, exact original receipts, source
 // scope, boundary, device support and observation. Its custody input need
 // only identify the same pre-close commitment. Keep the outward source
 // reader's full fresh scientific validation, but never derive the identical
 // stage twice in one native prepare() before comparing its exact bytes.
 const readRetainedClosedHourCustody=(s,h)=>valid()&&same(s,target)&&h===logical&&retained?structuredClone(retained.custody):null;
 const readClosedHourSource=async(s,h)=>{
  if(!readRetainedClosedHourCustody(s,h))return null;
  if(calendarSource){
   const state=await calendarSource.readCalendarState(),proof=retained.body.modeled_season_proof;
   if(!state||!proof||state.history.history_sha256!==proof.history.history_sha256||digest(state.calendar)!==digest(proof.calendar)||digest(state.sowing_transition_proof)!==digest(proof.sowing_transition_proof)||!valid())return null;
  }
  if(settled){
   const actual=await readCurrentGenericSettledSource(s,h),proof=retained.body.generic_settled_season_proof;
   if(!actual||!proof||digest(actual.snapshot)!==digest(proof.source_snapshot)||digest(actual.stage)!==digest(retained.body.stageKc)||!proofCurrent(proof,retained.body.stageKc))return null;
  }
  return structuredClone(retained.custody);
 };
 const publish=createManagerI1ClosedHourNativeSourceV1({writerPool,scope:target,approval_ref,started_at_ms,valid_until_ms:expires,mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,current:valid,sourceAdmission,...(generic?{generic_model_approval_ref:w.generic_model_approval_ref}:{}),...(settled?{generic_settled_source_approval_ref:w.generic_settled_source_approval_ref,readCurrentGenericSettledSource}:{}),readCurrentClosedHour:settled?readRetainedClosedHourCustody:readClosedHourSource});
 async function emit(value,b){
  if(!valid()||!Number.isFinite(value)||Date.now()<=b.field_bound_ts_ms)return null;
  const ts=Date.now(),r=await ingestTelemetryV1(db,{tenant_id:target.tenant_id,device_id:b.device_id,metric:'soil_moisture',value,unit:'%VWC',ts_ms:ts},
   {source,tenant_id:target.tenant_id,project_id:target.project_id,group_id:target.group_id,field_id:target.field_id,quality_flags:['OK'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});
  if(!r?.raw?.fact_id||!r?.observation?.fact_id)return null;
  lastObs=r.observation.fact_id;const receipt={raw_fact_id:r.raw.fact_id,observation_fact_id:lastObs,actual_commit_ack_at:iso(Date.now()),observed_at:iso(ts)};
  if(calendarSource&&(!await calendarSource.annotateRaw({device_id:b.device_id,wall_observed_at_ms:ts,source_event_ref:lastObs,primary_raw_fact_id:r.raw.fact_id,raw_fact_ids:[r.raw.fact_id],kind:'OBSERVATION'})||!await calendarSource.flush()))return null;
  return receipt;
 }
 async function retain(){
  const now=Date.now();if(now<H-5*60000||now>=H||retained)return hold('MCFT_I1_WAIT_FOR_ACTUAL_SAMPLE_WINDOW');
  // Passive diagnostics only for the existing generic settled TEST_ONLY
  // path and an actual attempt inside the original H-5 window. No extra
  // source/authority/DB read, no change to sampling or publication order.
  const timing=settled?{started:performance.now(),last:null,phases:{},root_ack:null,source_ack:null,outcome:'EXCEPTION',reason:null}:null;
  if(timing)timing.last=timing.started;
  const mark=stage=>{if(timing){const at=performance.now();timing.phases[stage]=Math.max(0,Math.floor(at-timing.last));timing.last=at;}};
  const stop=reason=>{if(timing){timing.outcome='HOLD';timing.reason=reason;}return hold(reason);};
  try{
  if(!valid())return stop('MCFT_I1_SOURCE_REVOKED');
  const p=await currentProgram();mark('program');const b=await binding();mark('binding');const support=await readCurrentSupport();mark('support');if(!p||!b||support?.length!==1)return stop('MCFT_I1_EXACT_PROGRAM_OR_INSTALLATION_UNAVAILABLE');
  // The original modeled thermal resolver pins exact admitted history.
  // For the same-season calendar lane, first retain/flush the actual root
  // observation so its history hash is current when ADR derives stage/Kc.
  let observation=null;
  if(calendarSource){
   // One independent observation per real hour. The original product journal
   // must project this exact newly admitted history on its next scheduler
   // tick; emitting a second sample on every retry would invalidate it.
   // Claim the sample attempt first; a partial/unknown emission stays HOLD.
   const currentBindingHash=hash(b);
   if(!calendarObservation){calendarObservation={logical,binding_hash:currentBindingHash,observation:null};calendarObservation.observation=await emit(vwc,b);mark('calendar_raw_emit');}
   observation=calendarObservation.observation;
   if(calendarObservation.logical!==logical||calendarObservation.binding_hash!==currentBindingHash||!observation||lastObs!==observation.observation_fact_id||
      Date.parse(observation.observed_at)<H-5*60000||Date.parse(observation.actual_commit_ack_at)>=H||!valid())return stop('MCFT_I1_CURRENT_CALENDAR_OBSERVATION_UNAVAILABLE');
  }
  // Generic PLANNED crop: no legacy B manager-sowing/thermal assumptions
  // are accepted. Current stage must be independently recomputed from the
  // exact retained post-settlement source using an already admitted method.
  const settledCurrent=settled?await readCurrentGenericSettledSource(target,logical,mark):null;
  mark('settled_source_return');if(settled&&!settledCurrent)return stop('MCFT_I1_CURRENT_POST_SETTLEMENT_SCIENTIFIC_METHOD_UNAVAILABLE');
  const stage=settled?settledCurrent.stage:await readStageKc({program:p,scope:target,logical_time:logical,observedAt:iso(Date.now())});
  if(stage?.status!=='STAGE_KC_READY'||!same(stage.scope,target)||stage.program_fact_id!==target.program_fact_id||stage.logical_time!==logical||!id(stage.stage_ref?.ref)||typeof stage.stage_ref.hash!=='string'||typeof stage.kc_ref?.hash!=='string'||
    !id(stage.crop_stage_code)||stage.crop_stage_code==='TEST_STAGE'||!/^\d+\.\d{6}$/.test(stage.kc_decimal)||Number(stage.kc_decimal)<=0||Number(stage.kc_decimal)>2)return stop('MCFT_I1_CURRENT_CROP_STAGE_KC_UNAVAILABLE');
  const settledProof=settled?{semantics:'TEST_ONLY_GENERIC_POST_SETTLEMENT_NOT_ACTUAL_SOWING',source_snapshot:settledCurrent.snapshot,source_snapshot_sha256:settledCurrent.snapshot.content_sha256,source_approval_ref:w.generic_settled_source_approval_ref,stage_evidence_sha256:stage.settled_stage_evidence_sha256,stage_method_id:stage.settled_stage_method_id}:null;
  if(settled&&(!validGenericSettledI1SourceProofV1({proof:settledProof,scope:target,approval_ref,source_approval_ref:w.generic_settled_source_approval_ref,source_retained_at_ms:Date.now(),stage,current:settledCurrent,now:Date.now()})||!proofCurrent(settledProof,stage))){mark('source_proof_pin');return stop('MCFT_I1_CURRENT_POST_SETTLEMENT_SCIENTIFIC_METHOD_UNAVAILABLE');}
  mark('source_proof_pin');if(Date.now()>=H||!valid()){mark('pre_emit_gate');return stop('MCFT_I1_ACTUAL_SAMPLE_WINDOW_MISSED');}mark('pre_emit_gate');
  observation=observation??await emit(vwc,b);mark('root_observation_emit_ack');if(timing&&observation)timing.root_ack={observed_at_ms:Date.parse(observation.observed_at),commit_ack_at_ms:Date.parse(observation.actual_commit_ack_at)};if(!observation||Date.parse(observation.actual_commit_ack_at)>=H)return stop('MCFT_I1_CURRENT_RAW_OBSERVATION_UNAVAILABLE');
  const bs=(await db.query(`SELECT p.updated_ts_ms,p.polygon_geojson_json FROM public.field_index_v1 f JOIN public.field_polygon_v1 p ON f.tenant_id=p.tenant_id AND f.field_id=p.field_id WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4 AND f.status='ACTIVE' LIMIT 2`,[target.tenant_id,target.project_id,target.group_id,target.field_id])).rows;
  mark('boundary');const boundaryHold=readI1PrecommitBoundaryHoldV1({boundaryRows:bs.length,closed,expires,current,sourceCurrent,H});if(boundaryHold)return stop(boundaryHold);
  const sourceId='test-source-'+hash({scope:target,logical,approval:w.approval_ref}).slice(7,39);
  const param=(n,definition)=>({value:decimal(n),definition,source_ref:'test:'+w.installation_ref+':'+definition});
  const config={schema_version:'mcft_customer_scalar_runtime_config_v1',test_only:true,scope:base,effective_from:iso(H-hour),effective_until:iso(H+75*hour),crop_stage_code:stage.crop_stage_code,crop_context_ref:stage.stage_ref.ref,kc_decimal:stage.kc_decimal,
    support:{kind:'SINGLE_EFFECTIVE_ROOT_ZONE',soil_type:'independently simulated homogeneous soil',support_ref:supportRef},hydraulic:{root_depth_mm:param(w.root_zone_depth_mm,'root-depth'),field_capacity_fraction:param(w.field_capacity_fraction,'fc'),wilting_point_fraction:param(w.wilting_point_fraction,'pwp'),saturation_fraction:param(w.saturation_fraction,'sat')},
    dynamics:{runoff_fraction:'0.100000',drainage_coefficient_per_hour:'0.200000',structural_process_stddev_mm_per_hour:'0.100000',rainfall_relative_stddev:'0.100000',crop_et_relative_stddev:'0.100000',executed_irrigation_relative_stddev:'0.100000'},dynamics_source_ref:'test:'+w.installation_ref+':synthetic-dynamics',parameter_uncertainty:'UNKNOWN_NOT_PROPAGATED'};
  const modeled=calendarSource?await calendarSource.readCalendarState():null;mark('calendar_state');
  if(calendarSource&&(!modeled||modeled.history.admissions.at(-1)?.source_event_ref!==observation.observation_fact_id||!valid()||Date.now()>=H))return stop('MCFT_I1_CURRENT_MODELED_SEASON_PROOF_UNAVAILABLE');
  if(settled&&(!proofCurrent(settledProof,stage)||Date.parse(observation.observed_at)<=settledProof.source_snapshot.sowing_effect_proof.sowing_effect_retained_at_ms||Date.parse(observation.observed_at)<=settledProof.source_snapshot.days.at(-1).actual_retained_at_ms)){mark('final_source_pin');return stop('MCFT_I1_CURRENT_POST_SETTLEMENT_RAW_OBSERVATION_UNAVAILABLE');}
  mark('final_source_pin');const retainedAt=iso(Date.now());
  const body={scope:target,source_approval_ref:w.approval_ref,boundary_version:String(bs[0].updated_ts_ms),boundary_sha256:digest(bs[0]),
   logical_time:logical,actual_retained_at:retainedAt,valid_until_ms:expires,test_only:true,production_hold:true,physical_execution:false,source_lane:'SIMULATED_DEV_ONLY',
   source_semantics:'INDEPENDENT_PRECOMMITTED_DETERMINISTIC_SIMULATION_WORLD_HISTORICAL_FORCING_ELIGIBLE_ONLY_AT_ACTUAL_HOUR_CLOSE_NOT_REAL_WEATHER',world_admission_sha256:hash(w),stage_projection_sha256:hash(stage),stageKc:stage,
   ...(settledProof?{generic_settled_season_proof:settledProof}:{}),
   ...(modeled?{modeled_season_proof:{semantics:'TEST_ONLY_MODELED_SEASON_NOT_ACTUAL_SOWING',calendar:modeled.calendar,history:modeled.history,sowing_transition_proof:modeled.sowing_transition_proof}}:{}),
   ...(generic||limit===2?{...(generic?{generic_model_approval_ref:w.generic_model_approval_ref}:{multi_cycle_approval_ref:w.multi_cycle_approval_ref}),cycle_ordinal:cycle,previous_cycle:previousCycle,synthetic_world_state:{vwc_percent:vwc,semantics:'INDEPENDENT_SIMULATED_EFFECT_STORAGE_OBSERVATION_NOT_PHYSICAL_IRRIGATION'}}:{}),
   customer_config:config,historical:{interval_start:iso(H-hour),interval_end:logical,available_at:logical,rainfall_mm:decimal(w.hourly_rainfall_mm),et0_mm:decimal(w.hourly_et0_mm),rainfall_source_ref:'test:'+sourceId+':rain',et0_source_ref:'test:'+sourceId+':et0',irrigation_zero_source_ref:'test:'+sourceId+':known-zero-physical-execution'},
   future:Array.from({length:72},(_,i)=>({horizon_hour:i+1,interval_start:iso(H+i*hour),interval_end:iso(H+(i+1)*hour),target_time:iso(H+(i+1)*hour),precipitation_assumption_mm:decimal(w.hourly_rainfall_mm),et0_assumption_mm:decimal(w.hourly_et0_mm),crop_stage_code:config.crop_stage_code,kc:config.kc_decimal,weather_source_ref:'test:'+sourceId+':rain:'+i,et0_source_ref:'test:'+sourceId+':et0:'+i,issued_at:retainedAt,available_at:retainedAt})),
   observation_receipt:{raw_fact_id:observation.raw_fact_id,observation_fact_id:observation.observation_fact_id,actual_commit_ack_at:observation.actual_commit_ack_at}};
  const content_sha256=hash(body),payload={...body,content_sha256};mark('source_body');
  const ins=await db.query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[sourceId,retainedAt,sourceType,JSON.stringify({type:'simulated_environment_source_admission_v1',payload})]);
  const ack=iso(Date.now());mark('source_commit_ack');if(timing)timing.source_ack=Date.parse(ack);if(ins.rowCount!==1||Date.parse(ack)>=H||!valid())return stop('MCFT_I1_SOURCE_COMMIT_NOT_BEFORE_CLOSE');
  retained={custody:{fact_id:sourceId,content_sha256,actual_commit_ack_at:ack},body:payload,observation};latestStage=stage;
  console.log('D23_NATIVE_SOURCE_PRECOMMITTED',JSON.stringify({scope:target,source:sourceId,logical,actual_observation:observation.observed_at,actual_observation_commit_ack:observation.actual_commit_ack_at,actual_source_commit_ack:ack,stage:stage.crop_stage_code,kc:stage.kc_decimal,source_hash:content_sha256,cycle_ordinal:cycle,previous_cycle:previousCycle,test_only:true}));
  notify();if(timing){timing.outcome='PRECOMMIT_RETURNED';timing.reason='MCFT_I1_WAIT_FOR_ACTUAL_CLOSED_HOUR';}return hold('MCFT_I1_WAIT_FOR_ACTUAL_CLOSED_HOUR');
  }finally{if(timing){
   // A diagnostic must never suppress the original return/exception.
   try{const at=Date.now();console.log('D23_ROOTZONE_RETAIN_TIMING '+JSON.stringify({program_fact_id:target.program_fact_id,logical,cycle_ordinal:cycle,started_at_ms:now,observed_at_ms:at,elapsed_ms:Math.max(0,Math.floor(performance.now()-timing.started)),remaining_ms:Math.max(0,H-at),phases:timing.phases,root_ack:timing.root_ack,source_ack_at_ms:timing.source_ack,outcome:timing.outcome,reason:timing.reason,test_only:true}));}catch{}
  }}
 }
 // Read the actual prior work journal and independent effect records before
 // the next sample. No in-memory default substitutes for a committed effect;
 // a claim without a matching receipt/result cannot create another cycle.
 const verifyEffect=(prev,expectedEffect)=>readRetainedI1WaterEffectProofV1({db,target,approval_ref,device_id:w.device_id,saturation_fraction:w.saturation_fraction,generic,prev,expectedEffect,valid});
 async function readPriorCycle(){
  if(!valid()||!published||!retained||effectPromise)return null;
  const prev={logical_time:logical,source_fact_id:retained.custody.fact_id,source_sha256:retained.custody.content_sha256,
   runtime_chain_id:published.runtime_chain_id,exact_pair:published.exact_pair,observation_fact_id:retained.observation.observation_fact_id,effect:null};
  const verified=await verifyEffect(prev,lastEffect);
  if(!verified)return null;
  if(verified.after_vwc_percent!==null)vwc=verified.after_vwc_percent;
  return verified.cycle;
 }
 const currentPairWindow=()=>valid()&&!effectPromise&&!!published&&!!retained&&!lastEffect&&lastObs===retained.observation.observation_fact_id&&
   Date.now()>=H&&Date.now()<(generic||cycle<limit?H+hour-5*60000:H+hour);
 const currentPair=()=>currentPairWindow()&&proofCurrent(retained.body.generic_settled_season_proof,retained.body.stageKc);
 function assertPublishedPairCurrent({scope:s,logical_time,source_ref,exact_pair}={}){
  return currentPair()&&same(s,target)&&logical_time===logical&&source_ref===retained.custody.fact_id&&
    !!exact_pair&&hash(exact_pair)===hash(published.exact_pair);
 }
 const readCurrentLogicalHour=()=>currentPair()?logical:null;
 async function run(){
  if(!valid())return hold('MCFT_I1_SOURCE_REVOKED');
  if(effectPromise)return hold('MCFT_I1_EFFECT_APPLICATION_PENDING');
  const now=Date.now();
  if(generic&&(now>=H+hour-5*60000||now>=H&&!retained)){
   // Discover the next real pre-close window. No retrospective source
   // fabrication, fixed list of hours, or dependence on the last work result.
   const next=nextIndependentActualClosedHourV1(now,H);
   if(next===null||next<=H||next>=expires)return hold('MCFT_I1_NEXT_ACTUAL_HOUR_NOT_AUTHORIZED');
   if(published){
    const prior=await readPriorCycle();
    if(!prior||effectPromise||!valid())return hold('MCFT_I1_PRIOR_EFFECT_OR_NATIVE_PAIR_UNAVAILABLE');
    if(prior.effect)previousCycle=prior;
   }else if(lastEffect)return hold('MCFT_I1_PRIOR_EFFECT_OR_NATIVE_PAIR_UNAVAILABLE');
   if(!valid()||Date.now()>=next)return hold('MCFT_I1_NEXT_ACTUAL_HOUR_WINDOW_MISSED_OR_NOT_AUTHORIZED');
   H=next;logical=iso(H);cycle++;calendarObservation=null;retained=null;published=null;latestStage=null;lastEffect=null;lastObs=null;
   return retain();
  }
  if(now<H)return retained?hold('MCFT_I1_WAIT_FOR_ACTUAL_CLOSED_HOUR'):retain();
  // At the next genuine pre-close window, close old decision availability
  // before exposing any new raw event; never skip a missed real interval.
  if(cycle<limit&&now>=H+hour-5*60000){
   if(now>=H+hour||H+hour>=expires)return hold('MCFT_I1_NEXT_ACTUAL_HOUR_WINDOW_MISSED_OR_NOT_AUTHORIZED');
   const prior=await readPriorCycle();
   if(!prior||effectPromise||!valid()||Date.now()>=H+hour)return hold('MCFT_I1_PRIOR_EFFECT_OR_NATIVE_PAIR_UNAVAILABLE');
   previousCycle=prior;H+=hour;logical=iso(H);cycle++;calendarObservation=null;retained=null;published=null;latestStage=null;lastEffect=null;
   return retain();
  }
  if(!retained)return hold('MCFT_I1_ACTUAL_PRE_CLOSE_SOURCE_MISSING');
  if(lastEffect)return hold('MCFT_I1_POST_WORK_NEW_CLOSED_HOUR_REQUIRED');
  if(now>=H+hour)return hold('MCFT_I1_HOURLY_SOURCE_EXPIRED');
  const pair=await publish(logical);if(pair.status!=='NATIVE_PAIR_RETAINED')return pair;
  const first=!published;published=pair;
  if(first){console.log('D23_NORMAL_HOST_NATIVE_PAIR_RETAINED',JSON.stringify({scope:target,logical,cycle_ordinal:cycle,actual_published_at:iso(Date.now()),native_pair:pair.exact_pair,runtime_chain_id:pair.runtime_chain_id,predecessor_business_evidence:previousCycle,test_only:true}));notify();}
  return pair;
 }
 function refresh(){if(active)return active;active=run().catch(e=>{console.log('D23_WORLD_SOURCE_ERROR',JSON.stringify({error_kind:e?.name??'Error',sqlstate:typeof e?.code==='string'&&/^[0-9A-Z]{5}$/.test(e.code)?e.code:null}));return hold('MCFT_I1_WORLD_SOURCE_UNAVAILABLE');}).then(x=>{const result={...x,logical_time:logical,cycle_ordinal:cycle};if(x.reason!==lastResult.reason||x.status!==lastResult.status||lastResult.logical_time!==logical)console.log('D23_WORLD_SOURCE_STATUS',JSON.stringify({status:x.status,reason:x.reason,at:iso(Date.now()),logical,cycle_ordinal:cycle}));lastResult=result;return result;}).finally(()=>active=null);return active;}
 let usedFreshPublication=null;
 async function readPublishedPair(s=target,h=logical,freshPublication){

  if(!same(s,target)||h!==logical||!currentPairWindow())return null;
  if(!settled&&!currentPair())return null;
  // The native refresh already independently rereads the original settled
  // stage, source, custody and all native evidence before/after its DB
  // snapshot. Do not perform another complete stage derivation just before
  // that same refresh to recover a temporarily busy synchronous proof.
  let r;
  if(settled&&freshPublication){
   // Same-call native publication already ran the original independent
   // pre/persist/post checks. Accept only the actual object returned by
   // this source, once, after the scientific reader's fresh source proof.
   // No historical token or caller-created clone can skip native refresh.
   if(!isFreshSettledPublicationV1({receipt:freshPublication,lastResult,usedReceipt:usedFreshPublication,logicalTime:h,publishedPair:published.exact_pair,assertCurrent:currentPair}))return null;
   usedFreshPublication=freshPublication;
   r=freshPublication;
  }else r=settled?await refreshExactPublishedSettledPairV1({logicalTime:h,
   readPins:()=>retained&&published?{logical_time:logical,source_ref:retained.custody.fact_id,exact_pair:published.exact_pair,snapshot:retained.body.generic_settled_season_proof?.source_snapshot,stage:retained.body.stageKc}:null,
   assertWindow:()=>h===logical&&currentPairWindow(),assertPair:currentPair,refreshNative:refresh}):await refresh();
  if(r?.status!=='NATIVE_PAIR_RETAINED'||!currentPair()||r.logical_time!==h)return null;
  const ref=retained.custody.fact_id,pair=r.exact_pair;
  const snap=await repo.withReadOnlyRequestSnapshot(base,c=>readCustomerNativeRuntimeSnapshotV1(c,r.runtime_chain_id,pair));
  if(!assertPublishedPairCurrent({scope:s,logical_time:h,source_ref:ref,exact_pair:pair})||snap.status!=='TEST_ONLY_NOT_FOR_OPERATIONAL_USE'||snap.forecast?.points?.length!==72)return null;
  return {scope:target,program_fact_id:target.program_fact_id,logical_time:h,source:{fact_id:ref,body:structuredClone(retained.body)},source_ref:ref,pair:snap,stageKc:structuredClone(latestStage),publication:r};
 }
 async function readCycleProof(source_event_ref){
  if(!currentPair()||source_event_ref!==retained.observation.observation_fact_id)return null;
  const p=await readPublishedPair();if(!p||!currentPair()||source_event_ref!==retained.observation.observation_fact_id)return null;
  return {logical_time:p.logical_time,source_event_ref,source_ref:p.source_ref,...p.publication.exact_pair,previous_effect_receipt_id:previousCycle?.effect?.receipt_id??null};
 }
 async function applyEffect(receipt){
  if(!valid()||!published||!retained||Date.now()>=H+hour||!id(receipt?.receipt_id)||receipt.program_fact_id!==target.program_fact_id||receipt.approval_ref!==approval_ref||!same(receipt.scope,target,keys.filter(k=>k!=='zone_id'&&k!=='program_fact_id'))||receipt.source_event_ref!==retained.observation.observation_fact_id||
   receipt.test_only!==true||receipt.production_hold!==true||receipt.physical_execution!==false||receipt.formal_eligible!==false||receipt.native_receipt!==false||receipt.actual_consumption!==false||receipt.simulation?.status!=='SIMULATED_MODEL_RESULT_TEST_ONLY'||receipt.simulation.actual_metered_volume_l!==null)return null;
  const records=(await db.query(`SELECT fact_id,record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,kind}'='RECEIPT' AND record_json#>>'{payload,body,event,receipt,receipt_id}'=$1 LIMIT 2`,[receipt.receipt_id])).rows;
  if(records.length!==1||hash(records[0].record_json?.payload?.body?.event?.receipt)!==hash(receipt))return null;
  const effectId='test-effect-'+hash({scope:target,receipt:receipt.receipt_id}).slice(7,39);
  const prior=(await db.query("SELECT record_json FROM public.facts WHERE fact_id=$1",[effectId])).rows;
  if(prior.length)return lastEffect?.receipt_id===receipt.receipt_id?lastEffect.observation_fact_id:null;
  const b=await binding(),area=w.area_ha*10000,net=receipt.simulation.effective_target_l;
  if(!b||!Number.isFinite(net)||net<=0||receipt.simulation.virtual_coverage?.area_m2!==area||!valid())return null;
  const next=Math.min(w.saturation_fraction*100,vwc+100*net/area/w.root_zone_depth_mm);
  const claim={scope:target,receipt_id:receipt.receipt_id,receipt_fact_id:records[0].fact_id,receipt_sha256:hash(receipt),before_vwc_percent:vwc,after_vwc_percent:next,synthetic_effect_semantics:'SIMULATED_EFFECTIVE_WATER_STORAGE_NOT_REAL_FIELD_RESPONSE',test_only:true,production_hold:true,physical_execution:false};
  const ins=await db.query("INSERT INTO public.facts VALUES($1,clock_timestamp(),'test-only/independent-source-effect/v1',$2::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",[effectId,JSON.stringify({type:'simulated_environment_effect_claim_v1',payload:claim})]);
  if(ins.rowCount!==1||!valid())return null;
  // Claim first. Unknown aftermath is HOLD rather than double applying water.
  lastEffect={receipt_id:receipt.receipt_id,observation_fact_id:null};vwc=next;
  const obs=await emit(vwc,b);if(!obs)return null;
  const completed={...claim,observation_receipt:obs};
  await db.query("INSERT INTO public.facts VALUES($1,clock_timestamp(),'test-only/independent-source-effect/v1',$2::jsonb)",[effectId+'-result',JSON.stringify({type:'simulated_environment_effect_result_v1',payload:completed})]);
  lastEffect.observation_fact_id=obs.observation_fact_id;
  console.log('D23_SIMULATED_WORLD_EFFECT_RETAINED',JSON.stringify({effectId,receipt:receipt.receipt_id,observation:obs.observation_fact_id,actual_observed_at:obs.observed_at,logical,cycle_ordinal:cycle,test_only:true}));notify();return obs.observation_fact_id;
 }
 async function confirmWaterEffect(receipt){
  if(!valid()||effectPromise||!id(receipt?.receipt_id))return false;
  let prior=null;const selected=retainedWaterEffectConfirmationCycleV1({receipt_id:receipt.receipt_id,latest_effect:lastEffect,previous_cycle:previousCycle,logical_hour_ms:H,generic,has_current_pair:!!published&&!!retained});
  if(selected==='CURRENT'){
   prior=await readPriorCycle();
  }else if(selected==='HISTORICAL'){
   // Rollover deliberately clears current-cycle lastEffect. Retained
   // historical completion is still confirmable; no old state is restored.
   const before=previousCycle,verified=await verifyEffect(before,before.effect);
   if(!verified||!valid()||previousCycle!==before||hash(verified.cycle)!==hash(before))return false;
   prior=verified.cycle;
  }
  if(!prior?.effect||prior.effect.receipt_id!==receipt.receipt_id)return false;
  const rows=(await db.query('SELECT record_json FROM public.facts WHERE fact_id=$1',[prior.effect.receipt_fact_id])).rows;
  return valid()&&rows.length===1&&hash(rows[0].record_json?.payload?.body?.event?.receipt)===hash(receipt);
 }
 function applyWaterEffect(receipt){
  if(effectPromise)return null;
  // The actual journal receipt is checked by applyEffect. The pending guard
  // also makes the old pair unavailable while the independent effect writes.
  effectPromise=applyEffect(receipt).finally(()=>effectPromise=null);
  return effectPromise;
 }
 // Independent actual-clock polling remains active with no browser/session.
 if(!calendarSource){timer=setInterval(()=>{
  if(settledNativePairPollNeededV1({settled,published:!!published,valid:valid(),lastEffect,effectPending:!!effectPromise,now:Date.now(),logicalHour:H}))void refresh();
 },5000);timer.unref?.();void refresh();}
 return {refresh,sourceCurrent:valid,readClosedHourSource,readPublishedPair,assertPublishedPairCurrent,readCurrentLogicalHour,readPublishedLogicalHour:()=>currentPairWindow()?logical:null,readCycleProof,latestObservationRef:()=>lastObs,subscribeRaw(fn){listeners.add(fn);if(lastObs)fn(lastObs);return()=>listeners.delete(fn);},applyWaterEffect,confirmWaterEffect,confirmModeledReceiptEffect:confirmWaterEffect,close(){closed=true;clearInterval(timer);listeners.clear();},status:()=>lastResult};
}
