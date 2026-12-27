import type {materializeAutonomousReferenceDraftRevisionV1} from '../domain/program/manager_autonomous_reference_draft_writer_v1.js';
import type {AutonomousSeasonPlanReviewV1} from '../domain/program/manager_autonomous_season_plan_v1.js';
import type {ManagerWeatherTraceV1} from '../domain/decision/manager_decision_time_basis_v1.js';
// TEST_ONLY background reference coordinator. It consumes the original
// authorized plan read projection; it is NOT an agronomic calculator,
// credential issuer, task dispatcher, or real execution / accounting writer.
type Scope={tenant_id:string;project_id:string;group_id:string;field_id:string;season_id:string;program_id:string};
type Window={scope:Scope;approval_ref:string;valid_until_ms:number;interval_ms:number;test_only:true;production_hold:true;reference_only?:true};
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
type DraftResult=Awaited<ReturnType<typeof materializeAutonomousReferenceDraftRevisionV1>>|{status:'REFERENCE_DRAFT_HELD';plan_revision:number;reason:string};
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
export function createManagerAutonomousReferenceLoopV1(window:Window,ports:Ports){
 const start=ports.clock();
 if(window.test_only!==true||window.production_hold!==true||!validScope(window.scope)||!id(window.approval_ref)||!Number.isSafeInteger(start)||
  !Number.isSafeInteger(window.valid_until_ms)||window.valid_until_ms<=start||window.valid_until_ms-start>24*3600000||
  !Number.isSafeInteger(window.interval_ms)||window.interval_ms<1000||window.interval_ms>3600000)
  throw Error('AUTONOMOUS_TEST_WINDOW_INVALID');
 const w:Window=structuredClone(window);let busy=false,stopped=false,last=start,timer:ReturnType<typeof setInterval>|undefined;
 async function tick(eventRef?:string){
  if(eventRef!==undefined&&!id(eventRef))throw Error('AUTONOMOUS_EVENT_REF_INVALID');
  if(busy||stopped)return null;busy=true;
  try{
   const now=ports.clock();if(!Number.isSafeInteger(now)||now<last)throw Error('AUTONOMOUS_CLOCK_INVALID');last=now;
   const before=await ports.readCheckpoint();
   if(before&&(!sameScope(before.scope,w.scope)||before.approval_ref!==w.approval_ref||before.test_only!==true||before.action_authority!==false||before.production_hold!==true||!Number.isSafeInteger(before.revision)||before.revision<1))throw Error('AUTONOMOUS_CHECKPOINT_SCOPE_INVALID');
   if(before?.state==='STOPPED'){stopped=true;return null;}
   const granted=now<w.valid_until_ms&&await ports.grantCurrent();
   if(granted&&before&&before.next_check_at_ms!==null&&now<before.next_check_at_ms&&(!eventRef||eventRef===before.source_event_ref))return null;
   let p:{state:State;reason:string;candidate_ids:string[]},program_fact_id:string|null=null,plan_review:AutonomousSeasonPlanReviewV1|null=null,draft_result:DraftResult|null=null,environment_reference:AutonomousEnvironmentReferenceV1|undefined;
   if(!granted)p={state:'STOPPED',reason:now>=w.valid_until_ms?'APPROVAL_EXPIRED':'AUTHORITY_REVOKED',candidate_ids:[]};
   else{
    try{const snap=await ports.readSnapshot();
     if(w.reference_only){
      environment_reference=snap.environment_reference&&validAutonomousEnvironmentReferenceV1(snap.environment_reference,w.scope,snap.program_fact_id,ports.clock())?snap.environment_reference:unavailableAutonomousEnvironmentV1();
     }
     p=project({...snap,...(w.reference_only?{environment_reference}:{})},w);program_fact_id=snap.program_fact_id;
     if(!w.reference_only&&p.state!=='STOPPED'&&ports.projectSeasonPlan)plan_review=await ports.projectSeasonPlan(snap,before?.plan_review??before?.last_plan_review??null);
     if(plan_review&&(!sameScope(plan_review.scope,w.scope)||plan_review.program_fact_id!==program_fact_id||plan_review.action_authority!==false||plan_review.test_only!==true||plan_review.production_hold!==true||plan_review.physical_execution!==false))throw Error('AUTONOMOUS_SCOPE_INVALID');
     if(plan_review&&ports.materializeReferenceDrafts&&plan_review.status!=='SCIENCE_NOT_CURRENT'){
      // Even identical revisions recheck the separate live draft permit;
      // the existing persisted revision is read back idempotently, no Basis
      // capture or duplicate work note. Revocation cannot masquerade as active.
      if(!stopped&&await ports.grantCurrent()&&ports.clock()<w.valid_until_ms){
       try{draft_result=await ports.materializeReferenceDrafts(snap,plan_review);}
       catch(e){const code=(e as Error)?.message;draft_result={status:'REFERENCE_DRAFT_HELD',plan_revision:plan_review.revision,reason:typeof code==='string'&&/^[A-Z0-9_]{1,128}$/.test(code)?code:'REFERENCE_DRAFT_UNAVAILABLE'};}
      }
     }}
    catch(e){if((e as Error)?.message==='AUTONOMOUS_SCOPE_INVALID')throw e;p={state:'WAIT',reason:'SOURCE_OR_CONNECTION_UNAVAILABLE',candidate_ids:[]};if(w.reference_only)environment_reference=unavailableAutonomousEnvironmentV1();}
    if(stopped||ports.clock()>=w.valid_until_ms||!await ports.grantCurrent()){p={state:'STOPPED',reason:'AUTHORITY_REVOKED_OR_WINDOW_ENDED',candidate_ids:[]};program_fact_id=null;plan_review=null;draft_result=null;}
   }
   if(stopped)return null;
   const at=ports.clock();if(!Number.isSafeInteger(at)||at<now)throw Error('AUTONOMOUS_CLOCK_INVALID');
   if(w.reference_only&&environment_reference?.status==='RETAINED_WEATHER_REFERENCE'&&program_fact_id&&!validAutonomousEnvironmentReferenceV1(environment_reference,w.scope,program_fact_id,at)){environment_reference=unavailableAutonomousEnvironmentV1();if(p.state!=='STOPPED')p={state:'WAIT',reason:'PUBLIC_ENVIRONMENT_UNAVAILABLE_RECHECK',candidate_ids:[]};}
   const next:AutonomousReferenceCheckpointV1={scope:w.scope,approval_ref:w.approval_ref,revision:(before?.revision??0)+1,source_event_ref:eventRef??before?.source_event_ref??null,
    program_fact_id,state:p.state,reason:p.reason,candidate_ids:p.candidate_ids,...(w.reference_only&&p.state!=='STOPPED'?{environment_reference:environment_reference??unavailableAutonomousEnvironmentV1()}:{}),...(ports.projectSeasonPlan?{plan_review,last_plan_review:p.state==='STOPPED'||plan_review?null:before?.plan_review??before?.last_plan_review??null}:{}),...(ports.materializeReferenceDrafts?{draft_result}:{}),checked_at_ms:at,
    next_check_at_ms:p.state==='STOPPED'?null:Math.min(at+w.interval_ms,w.valid_until_ms),test_only:true,production_hold:true,physical_execution:false,action_authority:false};
   await ports.persist(before?.revision??0,structuredClone(next));
   if(next.state==='STOPPED'){stopped=true;if(timer)clearInterval(timer);}
   return next;
  }finally{busy=false;}
 }
 return {tick,start(onError:(error:unknown)=>void){if(timer||stopped)throw Error('AUTONOMOUS_LOOP_ALREADY_STARTED_OR_STOPPED');const run=()=>void tick().catch(e=>{stopped=true;if(timer)clearInterval(timer);onError(e);});timer=setInterval(run,w.interval_ms);run();},
  stop(){stopped=true;if(timer)clearInterval(timer);}};
}
