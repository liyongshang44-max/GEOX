import {ProgramHoldV1} from '../domain/program/manager_field_program_v1.js';
import type {VerifiedManualModeledEffectV1} from '../domain/program/manager_manual_modeled_effect_v1.js';
import type {materializeAutonomousReferenceDraftRevisionV1} from '../domain/program/manager_autonomous_reference_draft_writer_v1.js';
import {validEngineeringWorkQualificationV1,validModeledHarvestQualificationV1,validModeledHarvestExhaustionV1,validHarvestExhaustionResourceIdentityV1,type AutonomousSeasonPlanReviewV1} from '../domain/program/manager_autonomous_season_plan_v1.js';
import type {ManagerWeatherTraceV1} from '../domain/decision/manager_decision_time_basis_v1.js';
// TEST_ONLY background reference coordinator. It consumes the original
// authorized plan read projection; it is NOT an agronomic calculator,
// credential issuer, task dispatcher, or real execution / accounting writer.
type Scope={tenant_id:string;project_id:string;group_id:string;field_id:string;season_id:string;program_id:string};
export type GenericHarvestReferenceModeV1={approval_ref:string;world_ref:string;max_total_kg:number;irrigation_also_admitted:boolean;other_work_also_admitted?:true};
type Window={scope:Scope;approval_ref:string;generic_harvest_reference?:GenericHarvestReferenceModeV1;valid_until_ms:number;interval_ms:number;test_only:true;production_hold:true;reference_only?:true;continuous_reference?:true;manual_work_request?:true};
export type AutonomousEnvironmentReferenceV1={status:'RETAINED_WEATHER_REFERENCE';trace:ManagerWeatherTraceV1;action_authority:false}|{status:'WEATHER_REFERENCE_UNAVAILABLE';trace:null;action_authority:false};
export const unavailableAutonomousEnvironmentV1=():AutonomousEnvironmentReferenceV1=>({status:'WEATHER_REFERENCE_UNAVAILABLE',trace:null,action_authority:false});
export function validAutonomousEnvironmentReferenceV1(r:AutonomousEnvironmentReferenceV1,scope:Scope,program:string,now:number):boolean{
 if(!r||r.action_authority!==false)return false;
 if(r.status==='WEATHER_REFERENCE_UNAVAILABLE')return r.trace===null;
 const t=r.trace;
 return r.status==='RETAINED_WEATHER_REFERENCE'&&!!t&&['OPEN_METEO_FORECAST_GRID','MET_NORWAY_LOCATION_FORECAST_GRID'].includes(t.source)&&t.semantics==='MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS'&&t.action_authority===false&&t.field_id===scope.field_id&&t.season_id===scope.season_id&&t.program_fact_id===program&&typeof t.boundary_version==='string'&&t.boundary_version.length>0&&
  [t.result_sha256,t.boundary_sha256,t.source_selection_sha256].every(h=>typeof h==='string'&&/^[a-f0-9]{64}$/.test(h))&&Number.isFinite(Date.parse(t.retrieved_at))&&Date.parse(t.retrieved_at)<=now&&Number.isFinite(Date.parse(t.from_utc))&&Number.isFinite(Date.parse(t.until_utc))&&Date.parse(t.from_utc)<Date.parse(t.until_utc)&&Date.parse(t.until_utc)>now&&typeof t.source_valid_until==='string'&&Date.parse(t.source_valid_until)>now&&t.season_overlap==='OVERLAP';
}
type Snapshot={scope:Scope;program_fact_id:string;program_status:string;production_plan:any;environment_reference?:AutonomousEnvironmentReferenceV1;test_only:true;action_authority:false};
type DraftResult=Awaited<ReturnType<typeof materializeAutonomousReferenceDraftRevisionV1>>|{status:'MANUAL_WORK_REQUESTS_RECHECKED';plan_revision:number;work_ids:string[];retained_sowing_arrangement?:{basis_fact_id:string;plan_semantic_sha256:string};verified_modeled_effects?:VerifiedManualModeledEffectV1[];holds:{candidate_id:string;reason:string}[];action_authority:false;physical_execution:false;test_only:true}|{status:'REFERENCE_DRAFT_HELD';plan_revision:number;reason:string};
type State="WAIT"|"REVIEW_REQUIRED"|"AWAITING_AUTHORIZATION"|"STOPPED";
export type AutonomousReferenceCheckpointV1={
 scope:Scope;approval_ref:string;revision:number;source_event_ref:string|null;program_fact_id:string|null;
 state:State;reason:string;checked_at_ms:number;next_check_at_ms:number|null;
 candidate_ids:string[];environment_reference?:AutonomousEnvironmentReferenceV1;plan_review?:AutonomousSeasonPlanReviewV1|null;last_plan_review?:AutonomousSeasonPlanReviewV1|null;draft_result?:DraftResult|null;test_only:true;production_hold:true;physical_execution:false;action_authority:false;
};
type Ports={
 clock:()=>number;
 // Host must resolve a fresh, independently scoped grant; no reuse of a
 // browser token or synthetic authority is permitted in real deployment.
 grantCurrent:()=>Promise<boolean>;
 readSnapshot:()=>Promise<Snapshot>;
 readCheckpoint:()=>Promise<AutonomousReferenceCheckpointV1|null>;
 // Optional original Program reference arrangement. No execution authority.
 projectSeasonPlan?:(snapshot:Snapshot,previous:AutonomousSeasonPlanReviewV1|null)=>Promise<AutonomousSeasonPlanReviewV1|null>;
 materializeReferenceDrafts?:(snapshot:Snapshot,plan:AutonomousSeasonPlanReviewV1)=>Promise<Exclude<DraftResult,{status:"REFERENCE_DRAFT_HELD"}>>;
 persist:(expectedRevision:number,next:AutonomousReferenceCheckpointV1)=>Promise<void>;
};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'] as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const positive=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const validScope=(s:Scope)=>keys.every(k=>id(s?.[k]));
const sameScope=(a:Scope,b:Scope)=>validScope(a)&&validScope(b)&&keys.every(k=>a[k]===b[k]);
function project(x:Snapshot,w:Window):{state:State;reason:string;candidate_ids:string[]}{
 if(!sameScope(x.scope,w.scope)||x.test_only!==true||x.action_authority!==false||!id(x.program_fact_id))throw Error('AUTONOMOUS_SCOPE_INVALID');
 if(!['DRAFT','ACTIVE'].includes(x.program_status))return {state:'STOPPED',reason:'PROGRAM_NOT_OPEN',candidate_ids:[]};
 if(w.reference_only)return {state:'WAIT',reason:x.environment_reference?.status==='RETAINED_WEATHER_REFERENCE'?'PUBLIC_ENVIRONMENT_REFERENCE_ONLY_RECHECK':'PUBLIC_ENVIRONMENT_UNAVAILABLE_RECHECK',candidate_ids:[]};
 const p=x.production_plan,preview=p?.sources?.current_science_preview;
 if(p?.program_fact_id!==x.program_fact_id||p?.season_id!==w.scope.season_id||!preview||
  preview.status!=='CURRENT_REFERENCE_PREVIEW'||preview.action_authority!==false||preview.test_only!==true||preview.production_eligible!==false||
  preview.persisted!==false||!Array.isArray(preview.candidates))
  return {state:'WAIT',reason:'CURRENT_SCIENCE_UNAVAILABLE',candidate_ids:[]};
 const rows=preview.candidates.filter((c:any)=>c?.candidate_id==='IRRIGATION_REVIEW'&&c.action_authority===false),days=preview.reference_summary?.irrigation_days;
 if(rows.length>1)return {state:'REVIEW_REQUIRED',reason:'AMBIGUOUS_IRRIGATION_REFERENCE',candidate_ids:[]};
 if(!rows.length){
  const below=Array.isArray(days)&&days.length>0&&days.every((d:any)=>d.threshold_status==='BELOW_RAW'&&typeof d.depletion_mm==='number'&&typeof d.raw_mm==='number'&&d.depletion_mm<d.raw_mm);
  return {state:'WAIT',reason:below?'BELOW_REFERENCE_THRESHOLD_RECHECK':'NO_APPLICABLE_CURRENT_IRRIGATION_REFERENCE',candidate_ids:[]};
 }
 const candidate=rows[0].measure;
 // A scientific review is not a prescription; maximum bounds and declared
 // resources are not an executable dose or verified available capacity.
 if(!positive(candidate?.gross_depth_mm))return {state:'REVIEW_REQUIRED',reason:'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED',candidate_ids:['IRRIGATION_REVIEW']};
 return {state:'AWAITING_AUTHORIZATION',reason:'REQUIRES_VERIFIED_RESOURCE_AND_EXECUTION_AUTHORITY',candidate_ids:['IRRIGATION_REVIEW']};
}
// This is a typed reference projection only. Actual claim, current native
// source, signed service, resources, cumulative budget and original receipt
// remain independently verified by the existing scheduled-work adapter.
export function projectManagerGenericHarvestReferenceV1(scope:Scope,program:string,plan:AutonomousSeasonPlanReviewV1|null,admission:GenericHarvestReferenceModeV1,now:number,until:number,consentRef?:string):{state:State;reason:string;candidate_ids:string[];source_event_ref:string|null}{
 const wait=(reason:string)=>({state:'WAIT' as const,reason,candidate_ids:[],source_event_ref:null});
 if(!plan||plan.status!=='REFERENCE_ARRANGEMENT')return wait('HARVEST_MODEL_REFERENCE_NOT_CURRENT_RECHECK');
 if(!sameScope(plan.scope,scope)||plan.program_fact_id!==program||plan.test_only!==true||plan.production_hold!==true||plan.physical_execution!==false||plan.action_authority!==false||!Array.isArray(plan.lines))throw Error('AUTONOMOUS_SCOPE_INVALID');
 const rows=plan.lines.filter(l=>l.candidate_id==='TEST_ONLY_HARVEST_WORK'),l=rows[0],q=l?.engineering_qualification,w=l?.proposed_window;
 const exhausted=plan.harvest_exhaustion;
 if(rows.length===1&&validModeledHarvestExhaustionV1(exhausted,scope,program,now)&&exhausted.consent_ref===consentRef&&exhausted.model_work_approval_ref===admission.approval_ref&&exhausted.world_ref===admission.world_ref&&exhausted.valid_until_ms<=until&&validHarvestExhaustionResourceIdentityV1(plan,exhausted)&&plan.resource_status==='SIMULATED_RESOURCE_REFERENCE_CURRENT'&&l.status==='NO_WORK_NEEDED'&&l.required_quantity===0&&l.resource_available_quantity===0&&!q&&w===null)
  return {state:'WAIT',reason:'HARVEST_MODEL_STOCK_EXHAUSTED_RECHECK_ROUTE',candidate_ids:[],source_event_ref:exhausted.source_event_ref};
 if(rows.length!==1||plan.settled_candidate_ids?.includes('TEST_ONLY_HARVEST_WORK')||!q||!validModeledHarvestQualificationV1(q)||!validEngineeringWorkQualificationV1(q,scope,program,now)||q.model_work_approval_ref!==admission.approval_ref||q.harvest_world_ref!==admission.world_ref||q.quantity>admission.max_total_kg||q.valid_until_ms>until||!id(q.source_event_ref)||!id(plan.resource_source_ref)||plan.resource_status!=='SIMULATED_RESOURCE_REFERENCE_CURRENT'||l.status!=='CONDITIONAL_SCHEDULE_REFERENCE'||l.action_authority!==false||l.measure.kind!=='HARVEST_SIMULATION'||l.quantity_unit!=='KG_HARVEST_CAPACITY'||l.required_quantity!==q.quantity||l.science_window_ref!==q.contract_sha256||typeof l.resource_available_quantity!=='number'||l.resource_available_quantity<q.quantity||l.shortfall_quantity!==0||!id(l.resource_ref)||!w||w.start_ms<q.window.start_ms||w.end_ms>q.window.end_ms||w.start_ms>=w.end_ms)return wait('HARVEST_MODEL_CURRENT_WINDOW_OR_RESOURCE_NOT_ESTABLISHED');
 if(now<w.start_ms||now>=w.end_ms)return wait('HARVEST_MODEL_CURRENT_WINDOW_OR_RESOURCE_NOT_ESTABLISHED');
 return {state:'REVIEW_REQUIRED',reason:'HARVEST_MODEL_CURRENT_REFERENCE_REVIEW',candidate_ids:['TEST_ONLY_HARVEST_WORK'],source_event_ref:q.source_event_ref!};
}
// General reference-only evaluation of the original plan, not a work grant.
export function projectManagerContinuousReferenceDecisionV1(x:Snapshot,plan:AutonomousSeasonPlanReviewV1|null,now:number,interval:number,until:number):{state:State;reason:string;candidate_ids:string[];next_check_at_ms:number|null}{
 if(!Number.isSafeInteger(now)||!Number.isSafeInteger(interval)||interval<=0||!Number.isSafeInteger(until)||!validScope(x.scope)||!id(x.program_fact_id)||x.test_only!==true||x.action_authority!==false)throw Error('AUTONOMOUS_SCOPE_INVALID');
 if(now>=until||!['DRAFT','ACTIVE'].includes(x.program_status))return {state:'STOPPED',reason:now>=until?'APPROVAL_EXPIRED':'PROGRAM_NOT_OPEN',candidate_ids:[],next_check_at_ms:null};
 let next=Math.min(now+interval,until);
 const future=(v:unknown)=>{if(typeof v==='number'&&Number.isSafeInteger(v)&&v>now)next=Math.min(next,v);};
 if(x.environment_reference?.status==='RETAINED_WEATHER_REFERENCE'&&validAutonomousEnvironmentReferenceV1(x.environment_reference,x.scope,x.program_fact_id,now)){
  future(Date.parse(x.environment_reference.trace.source_valid_until??''));future(Date.parse(x.environment_reference.trace.until_utc));
 }
 const result=(state:State,reason:string,candidate_ids:string[]=[])=>
  ({state,reason,candidate_ids,next_check_at_ms:next});
 const preview=x.production_plan?.sources?.current_science_preview;
 if(!preview||x.production_plan?.program_fact_id!==x.program_fact_id||x.production_plan?.season_id!==x.scope.season_id||preview.status!=='CURRENT_REFERENCE_PREVIEW'||preview.test_only!==true||preview.action_authority!==false||preview.production_eligible!==false||preview.persisted!==false||!Array.isArray(preview.candidates))
  return result('WAIT','CURRENT_SCIENCE_UNAVAILABLE');
 if(!plan)return result('WAIT','CURRENT_PLAN_REFERENCE_UNAVAILABLE');
 if(!sameScope(plan.scope,x.scope)||plan.program_fact_id!==x.program_fact_id||plan.test_only!==true||plan.production_hold!==true||plan.physical_execution!==false||plan.action_authority!==false||!Array.isArray(plan.lines)||new Set(plan.lines.map(l=>l.candidate_id)).size!==plan.lines.length||plan.lines.some(l=>!id(l.candidate_id)||l.action_authority!==false))throw Error('AUTONOMOUS_SCOPE_INVALID');
 if(plan.status==='SCIENCE_NOT_CURRENT'||typeof preview.input_sha256!=='string'||plan.source_science_sha256!==preview.input_sha256)return result('WAIT','CURRENT_SCIENCE_UNAVAILABLE');
 for(const l of plan.lines)if(l.proposed_window){future(l.proposed_window.start_ms);future(l.proposed_window.end_ms);}
 const lines=plan.lines.filter(l=>!plan.settled_candidate_ids?.includes(l.candidate_id));
 // No current candidates is not proof that the season has no work.
 if(!lines.length)return result('WAIT','NO_APPLICABLE_CURRENT_REFERENCE_RECHECK');
 const ready=lines.filter(l=>l.status==='CONDITIONAL_SCHEDULE_REFERENCE'&&!!l.proposed_window&&l.proposed_window.start_ms<=now&&now<l.proposed_window.end_ms&&typeof l.required_quantity==='number'&&l.required_quantity>0);
 if(ready.length)return result('AWAITING_AUTHORIZATION','CURRENT_REFERENCE_CANDIDATES_READ_ONLY',ready.map(l=>l.candidate_id));
 const waiting=lines.filter(l=>l.status!=='NO_WORK_NEEDED');
 if(!waiting.length)return result('WAIT','CURRENT_REFERENCES_NO_WORK_NEEDED_RECHECK');
 if(waiting.every(l=>l.status==='CONDITIONAL_SCHEDULE_REFERENCE'&&!!l.proposed_window&&l.proposed_window.start_ms>now))return result('WAIT','CURRENT_REFERENCE_WINDOW_NOT_OPEN',waiting.map(l=>l.candidate_id));
 return result('REVIEW_REQUIRED','CURRENT_REFERENCE_CONDITIONS_UNESTABLISHED',waiting.map(l=>l.candidate_id));
}
export function createManagerAutonomousReferenceLoopV1(window:Window,ports:Ports){
 const start=ports.clock();
 if(window.generic_harvest_reference!==undefined&&(window.reference_only===true||window.continuous_reference===true||!id(window.generic_harvest_reference.approval_ref)||window.generic_harvest_reference.approval_ref===window.approval_ref||!id(window.generic_harvest_reference.world_ref)||!positive(window.generic_harvest_reference.max_total_kg)||!Number.isSafeInteger(window.generic_harvest_reference.max_total_kg)||typeof window.generic_harvest_reference.irrigation_also_admitted!=='boolean'||window.generic_harvest_reference.other_work_also_admitted!==undefined&&window.generic_harvest_reference.other_work_also_admitted!==true)||window.manual_work_request!==undefined&&(window.manual_work_request!==true||window.reference_only!==true||window.continuous_reference!==true)||window.continuous_reference!==undefined&&(window.continuous_reference!==true||window.reference_only!==true)||window.test_only!==true||window.production_hold!==true||!validScope(window.scope)||!id(window.approval_ref)||!Number.isSafeInteger(start)||
  !Number.isSafeInteger(window.valid_until_ms)||window.valid_until_ms<=start||window.valid_until_ms-start>24*3600000||
  !Number.isSafeInteger(window.interval_ms)||window.interval_ms<1000||window.interval_ms>3600000)
  throw Error('AUTONOMOUS_TEST_WINDOW_INVALID');
 const w:Window=structuredClone(window);let busy=false,stopped=false,last=start,timer:ReturnType<typeof setInterval>|undefined;
 async function tick(eventRef?:string,scienceReadyWake=false){
  if(eventRef!==undefined&&!id(eventRef)||scienceReadyWake&&eventRef===undefined)throw Error('AUTONOMOUS_EVENT_REF_INVALID');
  if(busy||stopped)return null;busy=true;
  try{
   const now=ports.clock();if(!Number.isSafeInteger(now)||now<last)throw Error('AUTONOMOUS_CLOCK_INVALID');last=now;
   const before=await ports.readCheckpoint();
   if(before&&(!sameScope(before.scope,w.scope)||before.approval_ref!==w.approval_ref||before.test_only!==true||before.action_authority!==false||before.production_hold!==true||!Number.isSafeInteger(before.revision)||before.revision<1))throw Error('AUTONOMOUS_CHECKPOINT_SCOPE_INVALID');
   if(before?.state==='STOPPED'){stopped=true;return null;}
   const granted=now<w.valid_until_ms&&await ports.grantCurrent();
   // A typed readiness wake changes scheduling only. The same original observation
    // remains the evidence identity, and the full live snapshot/grant checks below remain mandatory.
    if(!scienceReadyWake&&granted&&before&&before.next_check_at_ms!==null&&now<before.next_check_at_ms&&(!eventRef||eventRef===before.source_event_ref))return null;
   let p:{state:State;reason:string;candidate_ids:string[]},program_fact_id:string|null=null,plan_review:AutonomousSeasonPlanReviewV1|null=null,draft_result:DraftResult|null=null,environment_reference:AutonomousEnvironmentReferenceV1|undefined,next_check_override:number|null=null,typedSourceRef:string|null=null;
   if(!granted)p={state:'STOPPED',reason:now>=w.valid_until_ms?'APPROVAL_EXPIRED':'AUTHORITY_REVOKED',candidate_ids:[]};
   else{
    try{const snap=await ports.readSnapshot();
     if(w.reference_only){
      environment_reference=snap.environment_reference&&validAutonomousEnvironmentReferenceV1(snap.environment_reference,w.scope,snap.program_fact_id,ports.clock())?snap.environment_reference:unavailableAutonomousEnvironmentV1();
     }
     p=project({...snap,...(w.reference_only?{environment_reference}:{})},w);program_fact_id=snap.program_fact_id;
     if((!w.reference_only||w.continuous_reference)&&p.state!=='STOPPED'&&ports.projectSeasonPlan)plan_review=await ports.projectSeasonPlan(snap,before?.plan_review??before?.last_plan_review??null);
     if(plan_review&&(!sameScope(plan_review.scope,w.scope)||plan_review.program_fact_id!==program_fact_id||plan_review.action_authority!==false||plan_review.test_only!==true||plan_review.production_hold!==true||plan_review.physical_execution!==false))throw Error('AUTONOMOUS_SCOPE_INVALID');
     if(w.generic_harvest_reference&&p.state!=='STOPPED'){
      const h=projectManagerGenericHarvestReferenceV1(snap.scope,snap.program_fact_id,plan_review,w.generic_harvest_reference,ports.clock(),w.valid_until_ms,w.approval_ref);
      // Preserve the independent irrigation signal for existing combined
      // same-event conflict handling. Harvest-only never inherits a water
      // reason or an unrelated queued source event.
      if(!w.generic_harvest_reference.irrigation_also_admitted&&!w.generic_harvest_reference.other_work_also_admitted||p.reason!=='IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED'&&(h.state==='REVIEW_REQUIRED'||h.reason==='HARVEST_MODEL_STOCK_EXHAUSTED_RECHECK_ROUTE'&&(!w.generic_harvest_reference.other_work_also_admitted||plan_review?.lines.every(l=>l.status==='NO_WORK_NEEDED')))){
       p={state:h.state,reason:h.reason,candidate_ids:h.candidate_ids};typedSourceRef=h.source_event_ref;
      }
     }
     if(w.continuous_reference&&p.state!=='STOPPED'){
      const v=projectManagerContinuousReferenceDecisionV1({...snap,environment_reference},plan_review,ports.clock(),w.interval_ms,w.valid_until_ms);
      p={state:v.state,reason:v.reason,candidate_ids:v.candidate_ids};next_check_override=v.next_check_at_ms;
     }
     if((!w.reference_only||w.manual_work_request)&&plan_review&&ports.materializeReferenceDrafts&&plan_review.status!=='SCIENCE_NOT_CURRENT'){
      // Even identical revisions recheck the separate live draft permit;
      // the existing persisted revision is read back idempotently, no Basis
      // capture or duplicate work note. Revocation cannot masquerade as active.
      if(!stopped&&await ports.grantCurrent()&&ports.clock()<w.valid_until_ms){
       try{draft_result=await ports.materializeReferenceDrafts(snap,plan_review);}
       catch(e){const code=(e as Error)?.message;draft_result={status:'REFERENCE_DRAFT_HELD',plan_revision:plan_review.revision,reason:typeof code==='string'&&/^[A-Z0-9_]{1,128}$/.test(code)?code:'REFERENCE_DRAFT_UNAVAILABLE'};}
      }
     }}
    catch(e){if((e as Error)?.message==='AUTONOMOUS_SCOPE_INVALID')throw e;
     // The existing irrigation admission can become noncurrent between the
     // exact retained selection and its actual input read. Keep it a science
     // wait, not a lost connection or an actionable cached result. A typed
     // science-ready wake may then use the existing bounded fresh recovery.
     const scienceChanged=e instanceof ProgramHoldV1&&e.status===409&&e.message==='CUSTOMER_IRRIGATION_SOURCE_NOT_CURRENT';
     if(scienceChanged){program_fact_id=null;plan_review=null;draft_result=null;}
     p={state:'WAIT',reason:scienceChanged?'CURRENT_SCIENCE_UNAVAILABLE':'SOURCE_OR_CONNECTION_UNAVAILABLE',candidate_ids:[]};
     if(w.reference_only)environment_reference=unavailableAutonomousEnvironmentV1();
    }
    if(stopped||ports.clock()>=w.valid_until_ms||!await ports.grantCurrent()){p={state:'STOPPED',reason:'AUTHORITY_REVOKED_OR_WINDOW_ENDED',candidate_ids:[]};program_fact_id=null;plan_review=null;draft_result=null;}
   }
   if(stopped)return null;
   const at=ports.clock();if(!Number.isSafeInteger(at)||at<now)throw Error('AUTONOMOUS_CLOCK_INVALID');
   if(w.reference_only&&environment_reference?.status==='RETAINED_WEATHER_REFERENCE'&&program_fact_id&&!validAutonomousEnvironmentReferenceV1(environment_reference,w.scope,program_fact_id,at)){environment_reference=unavailableAutonomousEnvironmentV1();if(p.state!=='STOPPED'&&!w.continuous_reference)p={state:'WAIT',reason:'PUBLIC_ENVIRONMENT_UNAVAILABLE_RECHECK',candidate_ids:[]};}
   // An event or timer merely wakes the coordinator. A newly projected,
   // independently observed coupled reference carries its own exact source,
   // which may have advanced while an older notification was queued. Bind
   // that source to the same checkpoint only for the sole ready work line;
   // retain the irrigation/harvest routing and every downstream source,
   // retained proof, consent, budget and journal check.
   if(!w.reference_only&&p.state==='WAIT'&&!p.candidate_ids.length&&!typedSourceRef&&plan_review?.status==='REFERENCE_ARRANGEMENT'){
    const ready=plan_review.lines.filter(l=>l.status==='CONDITIONAL_SCHEDULE_REFERENCE'),line=ready[0],release=line?.current_coupled_sowing_release,window=line?.proposed_window;
    if(ready.length===1&&line.candidate_id==='SOWING_REFERENCE'&&line.measure.kind==='SOWING'&&line.action_authority===false&&line.reason==='CURRENT_OBSERVED_COUPLED_SOWING_REFERENCE_NOT_EXECUTION'&&release&&id(release.source_event_ref)&&line.science_window_ref===release.reference_sha256&&window&&window.start_ms<=at&&Number.isSafeInteger(release.minimum_joint_execution_budget_ms)&&release.minimum_joint_execution_budget_ms>0&&at+release.minimum_joint_execution_budget_ms<window.end_ms&&window.end_ms<=w.valid_until_ms)typedSourceRef=release.source_event_ref;
   }
   const next:AutonomousReferenceCheckpointV1={scope:w.scope,approval_ref:w.approval_ref,revision:(before?.revision??0)+1,source_event_ref:p.state==='STOPPED'?eventRef??before?.source_event_ref??null:typedSourceRef??eventRef??before?.source_event_ref??null,
    program_fact_id,state:p.state,reason:p.reason,candidate_ids:p.candidate_ids,...(w.reference_only&&p.state!=='STOPPED'?{environment_reference:environment_reference??unavailableAutonomousEnvironmentV1()}:{}),...(ports.projectSeasonPlan?{plan_review,last_plan_review:p.state==='STOPPED'||plan_review?null:before?.plan_review??before?.last_plan_review??null}:{}),...(ports.materializeReferenceDrafts?{draft_result}:{}),checked_at_ms:at,
    next_check_at_ms:p.state==='STOPPED'?null:Math.min(at+w.interval_ms,w.valid_until_ms,next_check_override!==null?Math.max(at+1,next_check_override):Infinity),test_only:true,production_hold:true,physical_execution:false,action_authority:false};
   await ports.persist(before?.revision??0,structuredClone(next));
   if(next.state==='STOPPED'){stopped=true;if(timer)clearInterval(timer);}
   return next;
  }finally{busy=false;}
 }
 return {tick,start(onError:(error:unknown)=>void){if(timer||stopped)throw Error('AUTONOMOUS_LOOP_ALREADY_STARTED_OR_STOPPED');const run=()=>void tick().catch(e=>{stopped=true;if(timer)clearInterval(timer);onError(e);});timer=setInterval(run,w.interval_ms);run();},
  stop(){stopped=true;if(timer)clearInterval(timer);}};
}
