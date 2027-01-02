// TEST_ONLY orchestration for a virtual farm. The source adapter emits real
// normalized simulator observation references. This reuses the original
// reference coordinator and pure model; does not dispatch an actual Task,
// create a formal B-Line receipt, or write actual operating facts.
import {createManagerAutonomousReferenceLoopV1,type AutonomousReferenceCheckpointV1} from './manager_autonomous_reference_loop_v1.js';
import {runAutonomousNativeDispatchV1,type NativeDispatchPortsV1,type NativeDispatchOutcomeV1} from './manager_autonomous_native_dispatch_v1.js';
import {runAutonomousVirtualIrrigationV1,type AutonomousVirtualIrrigationReceiptV1} from './manager_autonomous_virtual_irrigation_v1.js';
type Window=Parameters<typeof createManagerAutonomousReferenceLoopV1>[0];
type LoopPorts=Parameters<typeof createManagerAutonomousReferenceLoopV1>[1];
type Bound=Parameters<typeof runAutonomousVirtualIrrigationV1>[1];
type Grant=Parameters<typeof runAutonomousVirtualIrrigationV1>[2];
type ExecutionPorts=Parameters<typeof runAutonomousVirtualIrrigationV1>[3];
type Outcome=Awaited<ReturnType<typeof runAutonomousVirtualIrrigationV1>>;
// Explicit pre-claim local condition failure only. This is neither an
// exception classifier nor authority to execute another candidate. In
// particular, an unknown claim or a global read/journal/auth fault must use
// the existing fail-closed path, never this typed status.
type LocalPreconditionCategory='SOURCE'|'RESOURCE'|'DEVICE'|'SCIENCE'|'BUDGET';
const localPreconditionCategories:Readonly<Record<string,LocalPreconditionCategory>>=Object.freeze({
 SIMULATED_WORK_SOURCE_CHANGED:'SOURCE',SIMULATED_WORK_SOURCE_OR_RESOURCE_CHANGED:'SOURCE',MODELED_SPRING_BAND_N_PREFLIGHT_SOURCE_NOT_CURRENT:'SOURCE',
 CURRENT_SCOPED_RESOURCE_QUANTITY_NOT_ESTABLISHED:'RESOURCE',CURRENT_SIMULATED_RESOURCE_NOT_ESTABLISHED:'RESOURCE',SIMULATED_RESOURCE_INSUFFICIENT:'RESOURCE',SIMULATED_RESOURCE_SHORTFALL:'RESOURCE',SIMULATED_SHARED_RESOURCE_CONFLICT:'RESOURCE',SHARED_SIMULATED_RESOURCE_REQUIRES_ALLOCATION:'RESOURCE',
 DEVICE_FIELD_BINDING_MISSING:'DEVICE',SIMULATED_DEVICE_OR_PRICE_EVIDENCE_MISSING:'DEVICE',SIMULATED_DEVICE_WINDOW_NOT_CURRENT:'DEVICE',MODELED_N_TOP_THROUGHPUT_NOT_ESTABLISHED:'DEVICE',
 EXACT_SCIENTIFIC_MEASURE_QUANTITY_NOT_ESTABLISHED:'SCIENCE',APPLICABLE_WORK_WINDOW_OR_DURATION_NOT_ESTABLISHED:'SCIENCE',NO_OVERLAP_IN_CURRENT_SCIENCE_AND_SIMULATED_RESOURCE_WINDOW:'SCIENCE',NO_OVERLAP_IN_CURRENT_ENGINEERING_AND_SIMULATED_RESOURCE_WINDOW:'SCIENCE',SCIENTIFIC_TIMING_NOT_CURRENT:'SCIENCE',INDEPENDENT_ENGINEERING_QUALIFICATION_NOT_CURRENT:'SCIENCE',MODELED_N_TOP_QUALIFICATION_NOT_CURRENT:'SCIENCE',MEASURE_QUANTITY_OR_RESOURCE_NOT_ESTABLISHED:'SCIENCE',PRESEASON_REQUIRED_BASE_OR_SOWING_REFERENCE_UNAVAILABLE:'SCIENCE',
 SIMULATED_WORK_COST_LIMIT_REACHED:'BUDGET',MODELED_SPRING_BAND_N_PREFLIGHT_BUDGET_NOT_CURRENT:'BUDGET',MODELED_JOINT_SOWING_PRECLAIM_BUDGET_NOT_CURRENT:'BUDGET',
});
export type CandidatePreconditionHoldV1={status:'HOLD';scope:AutonomousReferenceCheckpointV1['scope'];approval_ref:string;program_fact_id:string;checkpoint_revision:number;candidate_id:string;reason:string;category:LocalPreconditionCategory;claim_state:'NO_NEW_CLAIM';source_event_ref:string|null;checked_at_ms:number;next_check_at_ms:number;action_authority:false};
export function candidatePreconditionHoldV1(cp:AutonomousReferenceCheckpointV1,candidate_id:string,reason:string):CandidatePreconditionHoldV1|null{
 const category=localPreconditionCategories[reason];
 if(!Object.prototype.hasOwnProperty.call(localPreconditionCategories,reason)||!category||!validRef(candidate_id)||!cp.program_fact_id||cp.state==='STOPPED'||cp.next_check_at_ms===null||!Number.isSafeInteger(cp.next_check_at_ms)||cp.test_only!==true||cp.action_authority!==false||cp.physical_execution!==false||cp.production_hold!==true)return null;
 return {status:'HOLD',scope:structuredClone(cp.scope),approval_ref:cp.approval_ref,program_fact_id:cp.program_fact_id,checkpoint_revision:cp.revision,candidate_id,reason,category,claim_state:'NO_NEW_CLAIM',source_event_ref:cp.source_event_ref,checked_at_ms:cp.checked_at_ms,next_check_at_ms:cp.next_check_at_ms,action_authority:false};
}
type ScheduledWorkOutcomeV1={handled:boolean;followup:string|null;terminal_reason?:'MODEL_SEASON_COMPLETION_REFERENCE';local_hold?:CandidatePreconditionHoldV1};
type RuntimePorts={
 reference:LoopPorts;
 virtual:ExecutionPorts;
 // Only the explicitly authorized scenario grant may set the dose. This
 // resolver must return live synthetic resource evidence and current preview.
 resolveVirtualInputs:(checkpoint:AutonomousReferenceCheckpointV1)=>Promise<{bound:Bound;grant:Grant}|null>;
 // Idempotent virtual-world application; consumes modeled receipt once and
 // returns the subsequent normalized simulated observation reference.
 applyModeledReceipt:(receipt:AutonomousVirtualIrrigationReceiptV1)=>Promise<string|null>;
 // Isolation-only event subscription; no browser activation or control port.
 subscribe:(notify:(observationRef:string,scienceReadyVersion?:string)=>void)=>()=>void;
 onOutcome:(outcome:Outcome)=>void;
 onError:(error:unknown)=>void;
 // Explicit product TEST_ONLY callback consumes the same persisted plan
 // checkpoint before water review. Never installed in the native dispatch lane.
 processScheduledWork?:(checkpoint:AutonomousReferenceCheckpointV1,isOpen:()=>boolean,mode?:'FINALIZATION_ONLY')=>Promise<ScheduledWorkOutcomeV1>;
 onStopped?:(reason:string)=>void;
};
const validRef=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(v);
type DriverPorts=Pick<RuntimePorts,'reference'|'subscribe'|'onError'|'onStopped'|'processScheduledWork'>&{
 handleReview:(decision:AutonomousReferenceCheckpointV1,isOpen:()=>boolean)=>Promise<string|null>;
};
function createReferenceDriver(window:Window,ports:DriverPorts){
 const w=structuredClone(window),loop=createManagerAutonomousReferenceLoopV1(w,ports.reference);
 let started=false,closed=false,recoverPending=true,timer:ReturnType<typeof setInterval>|undefined,unsubscribe:(()=>void)|undefined;
 let queue=Promise.resolve(),pending=new Set<string>();
 // A ready scientific version is a wake, not a new sensor fact or an action grant.
 // Keep only the latest queued science notification while the serial driver is busy.
 let scienceNext:{ref:string;version:string}|null=null,scienceActive:{ref:string;version:string;recovered:boolean}|null=null,scienceQueued=false;
 const halt=(reason="USER_STOP")=>{if(closed)return;closed=true;loop.stop();if(timer)clearInterval(timer);try{unsubscribe?.();}finally{ports.onStopped?.(reason);}};
 const handle=async(ref?:string,scienceReadyWake=false)=>{
  if(closed)return;
  // Independent completion evidence is retained AFTER a checkpoint. A timer
  // that first advances its revision would continuously miss that exact proof.
  // Reconcile only the current exhausted harvest-only checkpoint and never
  // run work or suppress a new observation. The original transactional
  // finalizer rechecks the live source, exact revision, consent and epoch.
  if(!scienceReadyWake&&w.generic_harvest_reference&&(!w.generic_harvest_reference.irrigation_also_admitted||w.generic_harvest_reference.other_work_also_admitted===true)&&ports.processScheduledWork&&ports.reference.clock()<w.valid_until_ms){
   const saved=await ports.reference.readCheckpoint();
   if(saved?.state==='WAIT'&&saved.reason==='HARVEST_MODEL_STOCK_EXHAUSTED_RECHECK_ROUTE'&&saved.candidate_ids.length===0&&saved.plan_review?.harvest_exhaustion&&saved.plan_review.lines.length>0&&saved.plan_review.lines.every(l=>l.status==='NO_WORK_NEEDED')&&
    saved.source_event_ref===saved.plan_review.harvest_exhaustion.source_event_ref&&(ref===undefined||ref===saved.source_event_ref)&&!scienceNext&&![...pending].some(k=>k!=='__timer__'&&k!==saved.source_event_ref)&&saved.test_only===true&&saved.production_hold===true&&saved.physical_execution===false&&saved.action_authority===false&&saved.approval_ref===w.approval_ref&&Object.keys(w.scope).every(k=>saved.scope[k as keyof typeof w.scope]===w.scope[k as keyof typeof w.scope])&&await ports.reference.grantCurrent()&&!closed){
    const result=await ports.processScheduledWork(saved,()=>!closed,'FINALIZATION_ONLY');
    if(result.handled!==true||result.followup!==null||result.local_hold||result.terminal_reason!==undefined&&result.terminal_reason!=='MODEL_SEASON_COMPLETION_REFERENCE')throw Error('AUTONOMOUS_MODEL_COMPLETION_SIGNAL_INVALID');
    if(result.terminal_reason==='MODEL_SEASON_COMPLETION_REFERENCE'){halt(result.terminal_reason);return;}
   }
  }
  if(closed)return;
  let decision=await loop.tick(ref,scienceReadyWake);
  // A service restart after persistence but before virtual application can
  // revisit the same checkpoint. The model port claim returns the exact
  // existing record or holds unknown outcomes; no second virtual consumption.
  const recover=recoverPending;recoverPending=false;
  if(!decision&&recover){
   const saved=await ports.reference.readCheckpoint();
   // The subscription may synchronously announce the retained observation
   // before the first timer tick. An exact duplicate is the same recovery
   // boundary, not a new event; do not consume the one boot replay opportunity
   // without reconciling its saved checkpoint. Different events never replay it.
   if(saved?.state==='REVIEW_REQUIRED'&&(ref===undefined||ref===saved.source_event_ref)&&saved.test_only&&saved.production_hold&&saved.physical_execution===false&&!saved.action_authority&&
      Object.keys(w.scope).every(k=>saved.scope[k as keyof typeof w.scope]===w.scope[k as keyof typeof w.scope])&&
      saved.approval_ref===w.approval_ref&&ports.reference.clock()<w.valid_until_ms&&await ports.reference.grantCurrent())decision=saved;
  }
  if(!decision||closed)return;
  if(decision.state==='STOPPED'){halt(decision.reason);return;}
  if(w.continuous_reference)return; // explicit no-work policy: never invoke any action adapter
  if(ports.processScheduledWork&&await ports.reference.grantCurrent()&&!closed){
   // Observe the exact already-persisted plan. The historical aggregate
   // water reason does not determine whether separate typed work is ready.
   // No extra reads, qualification inference, or authority from logging.
   console.log('LOCAL_AUTONOMOUS_CURRENT_WORK_REFERENCES',JSON.stringify({
    checkpoint_revision:decision.revision,checked_at_ms:decision.checked_at_ms,next_check_at_ms:decision.next_check_at_ms,
    aggregate_state:decision.state,aggregate_reason:decision.reason,science_ready_wake:scienceReadyWake,source_event_present:decision.source_event_ref!==null,
    plan_status:decision.plan_review?.status??null,resource_status:decision.plan_review?.resource_status??null,
    candidates:decision.plan_review?.lines.map(l=>({
     candidate_id:l.candidate_id,kind:l.measure.kind,status:l.status,reason:l.reason,
     reference_window:l.proposed_window??null,engineering_reference_present:!!l.engineering_qualification,
     spring_band_model_reference_present:!!l.modeled_spring_band_n,coupled_reference_present:!!l.current_coupled_sowing_release,future_sowing_forecast_present:!!l.future_sowing_forecast_only,
     settled_reference:decision.plan_review?.settled_candidate_ids?.includes(l.candidate_id)??false
    }))??[],test_only:true,action_authority:false,physical_execution:false
   }));
   const work=await ports.processScheduledWork(decision,()=>!closed);
   if(work.terminal_reason!==undefined){
    // The trusted product has atomically ended its original finite model
    // consent. Never permit this signal from ordinary reference/native or
    // from a candidate which still requests an operation.
    if(work.terminal_reason!=='MODEL_SEASON_COMPLETION_REFERENCE'||!w.generic_harvest_reference||work.handled!==true||work.followup!==null||work.local_hold||!decision.plan_review?.harvest_exhaustion||decision.plan_review.lines.some(l=>l.status!=='NO_WORK_NEEDED'))throw Error('AUTONOMOUS_MODEL_COMPLETION_SIGNAL_INVALID');
    halt(work.terminal_reason);return;
   }
   if(work.local_hold){
    const h=work.local_hold,expected=candidatePreconditionHoldV1(decision,h.candidate_id,h.reason);
    if(!expected||work.handled!==true||work.followup!==null||h.status!==expected.status||h.claim_state!==expected.claim_state||h.category!==expected.category||h.action_authority!==false||h.approval_ref!==expected.approval_ref||h.program_fact_id!==expected.program_fact_id||h.checkpoint_revision!==expected.checkpoint_revision||h.source_event_ref!==expected.source_event_ref||h.checked_at_ms!==expected.checked_at_ms||h.next_check_at_ms!==expected.next_check_at_ms||!Object.keys(w.scope).every(k=>h.scope?.[k as keyof typeof w.scope]===expected.scope[k as keyof typeof w.scope]))throw Error('AUTONOMOUS_LOCAL_HOLD_SCOPE_INVALID');
    console.log('LOCAL_AUTONOMOUS_CANDIDATE_PRECONDITION_HOLD',JSON.stringify({checkpoint_revision:h.checkpoint_revision,candidate_id:h.candidate_id,reason:h.reason,category:h.category,claim_state:h.claim_state,checked_at_ms:h.checked_at_ms,next_check_at_ms:h.next_check_at_ms,test_only:true,action_authority:false}));
    // Reference checkpoint is already persisted; leave its next check live.
    // Do not run any other action here: explicit independence proof has not
    // been established by a local precondition status.
    return;
   }
   if(work.handled){
    if(work.followup!==null&&!closed){if(!validRef(work.followup))throw Error('VIRTUAL_FOLLOWUP_REF_INVALID');enqueue(work.followup);}
    return;
   }
  }
  // An empty, unhandled science read can make one fresh same-observation
  // recovery check. Never replay a decided or pending operation.
  if(scienceReadyWake&&decision.state==='WAIT'&&decision.source_event_ref===ref&&
     !decision.candidate_ids.length&&!decision.plan_review?.lines.length&&
     (decision.reason==='NO_APPLICABLE_CURRENT_IRRIGATION_REFERENCE'||decision.reason==='CURRENT_SCIENCE_UNAVAILABLE'))
   return decision.reason==='CURRENT_SCIENCE_UNAVAILABLE'?'SCIENCE_UNAVAILABLE' as const:'EMPTY_SCIENCE' as const;
  if(decision.state!=='REVIEW_REQUIRED'||decision.reason!=='IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED')return;
  if(!await ports.reference.grantCurrent()||closed)return;
  const followup=await ports.handleReview(decision,()=>!closed);
  if(followup!==null&&!closed){if(!validRef(followup))throw Error('VIRTUAL_FOLLOWUP_REF_INVALID');enqueue(followup);}

 };
 const scheduleContinuous=async()=>{
  if(!w.continuous_reference||closed)return;
  if(timer)clearTimeout(timer);
  const checkpoint=await ports.reference.readCheckpoint();
  if(closed)return;
  const now=ports.reference.clock();
  const at=Math.min(now+w.interval_ms,w.valid_until_ms,checkpoint?.next_check_at_ms??Infinity);
  timer=setTimeout(()=>enqueue(),Math.max(25,at-now));
 };
 // A current science wake must be consumed at the next serial boundary,
 // not after earlier queued ordinary wakeups. Those wakeups remain queued
 // and still perform their original current-source checks. The science
 // notification has no new observation identity or execution authority.
 const drainScience=async()=>{
  const wake=scienceNext;scienceNext=null;
  if(!wake||closed)return;
  const running={...wake,recovered:false};scienceActive=running;
  try{
   const result=await handle(wake.ref,true);
   // At most one additional fresh read, and a newer source wins. Live
   // grant, source, checkpoint and action checks remain in handle().
   // The publisher announces each exact ready version once. A transient
   // noncurrent science read must get one fresh scoped read even when the
   // publisher correctly suppresses duplicates. A genuinely empty result
   // still requires the explicit same-version recovery signal.
   if((result==='SCIENCE_UNAVAILABLE'||result==='EMPTY_SCIENCE'&&running.recovered)&&!scienceNext&&!closed)await handle(wake.ref,true);
   await scheduleContinuous();
  }finally{scienceActive=null;}
 };
 const enqueue=(ref?:string,scienceReadyVersion?:string)=>{
  if(closed)return;
  const key=ref??'__timer__';
  if(ref!==undefined&&!validRef(ref)||scienceReadyVersion!==undefined&&(!ref||typeof scienceReadyVersion!=='string'||!/^[a-f0-9]{64}$/.test(scienceReadyVersion))){halt('VIRTUAL_SOURCE_EVENT_INVALID');ports.onError(Error('VIRTUAL_SOURCE_EVENT_INVALID'));return;}
  if(scienceReadyVersion!==undefined&&ref){
   if(scienceNext?.ref===ref&&scienceNext.version===scienceReadyVersion)return;
   if(!scienceNext&&scienceActive?.ref===ref&&scienceActive.version===scienceReadyVersion){
    scienceActive.recovered=true;
    return;
   }
   scienceNext={ref,version:scienceReadyVersion};
   if(scienceQueued)return;scienceQueued=true;
   queue=queue.then(async()=>{
    scienceQueued=false;await drainScience();
   }).catch(e=>{halt('VIRTUAL_RUNTIME_FAULT');ports.onError(e);});
   return;
  }
  if(pending.has(key))return;
  if(pending.size>=128){halt('VIRTUAL_EVENT_BACKLOG_LIMIT');ports.onError(Error('VIRTUAL_EVENT_BACKLOG_LIMIT'));return;}
  pending.add(key);
  queue=queue.then(async()=>{await drainScience();await handle(ref);}).then(scheduleContinuous).catch(e=>{halt('VIRTUAL_RUNTIME_FAULT');ports.onError(e);}).finally(()=>pending.delete(key));
 };
 return {
  start(){
   if(started||closed)throw Error('VIRTUAL_RUNTIME_ALREADY_STARTED_OR_STOPPED');
   started=true;unsubscribe=ports.subscribe((ref,scienceReadyVersion)=>enqueue(ref,scienceReadyVersion));
   if(!w.continuous_reference)timer=setInterval(()=>enqueue(),w.interval_ms);enqueue();
  },
  stop:()=>halt(),
  async settled(){let previous:Promise<void>;do{previous=queue;await previous;}while(previous!==queue);},
 };
}


export function createManagerAutonomousVirtualRuntimeV1(window:Window,ports:RuntimePorts){
 return createReferenceDriver(window,{reference:ports.reference,subscribe:ports.subscribe,onError:ports.onError,onStopped:ports.onStopped,processScheduledWork:ports.processScheduledWork,
  async handleReview(decision,isOpen){
   const selected=await ports.resolveVirtualInputs(decision);
   if(!selected||!isOpen()||!await ports.reference.grantCurrent())return null;
   const result=await runAutonomousVirtualIrrigationV1(decision,selected.bound,selected.grant,{...ports.virtual,grantCurrent:async (grant,check)=>isOpen()&&await ports.virtual.grantCurrent(grant,check)});
   ports.onOutcome(result);
   if(result.status==='HOLD'||!isOpen()||!await ports.reference.grantCurrent())return null;
   return ports.applyModeledReceipt(result.receipt);
  }
 });
}

type NativeRuntimePorts=Pick<RuntimePorts,'reference'|'subscribe'|'onError'|'onStopped'>&{
 native:NativeDispatchPortsV1;
 // Apply only the verified original native operating receipt in the isolated
 // virtual landscape, then emit a durable normalized next observation.
 applyNativeReceipt:(outcome:Exclude<NativeDispatchOutcomeV1,{status:'HOLD'}>)=>Promise<string|null>;
 onOutcome:(outcome:NativeDispatchOutcomeV1)=>void;
};
export function createManagerAutonomousNativeRuntimeV1(window:Window,ports:NativeRuntimePorts){
 return createReferenceDriver(window,{reference:ports.reference,subscribe:notify=>ports.subscribe(ref=>notify(ref)),onError:ports.onError,onStopped:ports.onStopped,
  async handleReview(decision,isOpen){
   const result=await runAutonomousNativeDispatchV1(decision,{...ports.native,grantCurrent:async grant=>isOpen()&&await ports.reference.grantCurrent()&&await ports.native.grantCurrent(grant)});
   ports.onOutcome(result);
   if(result.status==='HOLD'||!isOpen()||!await ports.reference.grantCurrent())return null;
   return ports.applyNativeReceipt(result);
  }
 });
}
