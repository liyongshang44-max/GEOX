// Product-only calendar coverage guard. The frozen MCFT biological authority
// and its numerical algorithm remain unchanged. Incoming daily extrema must
// already be read from a verified, applicable historical source.
import {
  resolveBiologicalStageAuthorityV1,
  type BiologicalStageAuthorityV1,
  type CornBase50ThermalDayV1,
  type CornResidualToMaturityStagePolicyV1,
} from '../twin_runtime/biological_stage_authority_v1.js';
import {builtinCropSkillV1,CROP_THERMAL_METHOD_V1,resolveReviewedCropMethodV1,type ReviewedCropMethodV1,REVIEWED_CROP_METHODS_V1} from "../../../../../packages/crop-skills/src/index.js";
import {semanticHashV1} from '../twin_runtime/canonical_identity_v1.js';
import {digest} from '../field/soil_csv_p2_v1.js';

import {dateValue,localDate,accumulateCornBase50CalendarGduBoundsV1,projectCornThermalReferenceV1,type ManagerSeasonThermalProgressInputV1,type ManagerReportedSowingRangeV1} from "./manager_corn_thermal_adapter_v1.js";
export {accumulateCornBase50CalendarGduBoundsV1,type ManagerSeasonThermalProgressInputV1,type ManagerReportedSowingRangeV1} from "./manager_corn_thermal_adapter_v1.js";
import {managerReviewedThermalAdaptersV1} from "./manager_reviewed_thermal_adapters_v1.js";

// The manager's generic input and display contract are independent of the
// scientific implementation. Only the trusted specialist adapter table is
// executable; a declarative crop package cannot supply a function.
type GenericThermalBoundsV1=Omit<ReturnType<typeof accumulateCornBase50CalendarGduBoundsV1>,"method_id">&{method_id:string};
type ReplaceThermalBounds<T>=T extends {bounds:infer B}?Omit<T,"bounds">&{bounds:B extends null?null:GenericThermalBoundsV1}:never;
export type ThermalReferenceV1=ReplaceThermalBounds<ReturnType<typeof projectCornThermalReferenceV1>>;
export type ManagerThermalAdapterV1=(input:ManagerSeasonThermalProgressInputV1)=>ThermalReferenceV1;
export function createManagerSeasonThermalProjectorV1(adapters:Readonly<Record<string,ManagerThermalAdapterV1>>,catalog:readonly ReviewedCropMethodV1[]=REVIEWED_CROP_METHODS_V1){
  return (input:ManagerSeasonThermalProgressInputV1)=>{
    const methodID=input.thermal_method_id===undefined?builtinCropSkillV1(input.crop_code)?.thermal_method_id:input.thermal_method_id;
    const method=resolveReviewedCropMethodV1("thermal_method_id",methodID,input.crop_code,catalog);
    const adapter=method&&Object.prototype.hasOwnProperty.call(adapters,method.id)?adapters[method.id]:null;
    if(!method||!adapter)return {science_authority:false as const,action_authority:false as const,production_eligible:false as const,status:'NOT_EVALUATED' as const,reason_code:'THERMAL_METHOD_NOT_SUPPORTED_FOR_CROP',bounds:null,stage:null};
    const projected=adapter({...input,applicable_policy:method.id===CROP_THERMAL_METHOD_V1?input.applicable_policy:undefined});
    if(projected.bounds&&(projected.bounds.method_id!==method.id||!Number.isFinite(projected.bounds.lower_gdu)||!Number.isFinite(projected.bounds.upper_gdu)||projected.bounds.lower_gdu>projected.bounds.upper_gdu))
      throw new Error("THERMAL_ADAPTER_RESULT_METHOD_OR_BOUNDS_INVALID");
    if(method.id!==CROP_THERMAL_METHOD_V1&&projected.stage)throw new Error("THERMAL_ADAPTER_STAGE_NOT_INDEPENDENTLY_QUALIFIED");
    return {...projected,science_authority:false as const,action_authority:false as const,production_eligible:false as const,method_display:{id:method.id,label:method.label,unit:method.unit??''}};
  };
}
export const projectManagerSeasonThermalProgressV1=createManagerSeasonThermalProjectorV1(managerReviewedThermalAdaptersV1);

// Bounded adapter for the existing Manager source composition. It issues no
// grant, obtains no external data, and never accepts a browser-supplied source.
// The composition must independently admit and revalidate an existing source;
// absent composition means the projection is unavailable.
export type ManagerThermalReadScopeV1={
  tenant_id:string;project_id:string;group_id:string;field_id:string;season_id:string;
  program_fact_id:string;boundary_version:string;boundary_sha256:string;
};
type SourceRefV1={source_ref:string;source_sha256:string};
// New B source proof: an independently observed EXTERNAL event, NOT an
// original GEOX work claim, native receipt or actual farm declaration. The
// only admitted original parser at present is the TEST_ONLY external virtual
// device. Real vendor-source parsers/rights are not established.
export type ManagerExternalObservedSowingAdmissionV1={
 schema:'geox.external-observed-sowing-admission.v1';semantics:'EXTERNAL_OBSERVED';source_data_class:'VIRTUAL_EXTERNAL_DEVICE_TEST_ONLY';
 scope:ManagerThermalReadScopeV1&{program_id:string};provider_id:string;source_approval_ref:string;archive_provider_id:string;archive_approval_ref:string;
 observation_ref:SourceRefV1;archive_ref:SourceRefV1;valid_from:string;valid_until:string;
 test_only:true;production_hold:true;physical_execution:false;action_authority:false;formal_eligible:false;native_receipt:false;
};
export type ManagerExternalObservedSowingProofV1=ManagerExternalObservedSowingAdmissionV1&{
 event_id:string;crop_code:'CORN'|'MAIZE';cultivar_id:string;region_id:string;local_time_zone:string;
 operation_kind:'SOWING';result_status:'COMPLETED';coverage_semantics:'VIRTUAL_DEVICE_OBSERVED_CURRENT_BOUNDARY_COMPLETION';
 event_time_semantics:'SIMULATED_MODEL_LOGICAL_TIME_NOT_ACTUAL_FIELD_TIME';execution_start:string;execution_end:string;
 observed_at:string;available_at:string;archive_observed_at:string;archive_available_at:string;
 earliest_date:string;latest_date:string;archive_day_count:number;archive_days_sha256:string;proof_sha256:string;
};

export type ManagerRetainedThermalSourceV1={
  scope:ManagerThermalReadScopeV1;history_semantics:'FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F';
  approval_ref:string;available_at:string;valid_until:string;history_ref:SourceRefV1;
  admitted_context_sha256?:string;
  // A trusted reader materializes this proof only after checking both
  // independent original byte streams and current separate source permit.
  external_observed_sowing_admission?:ManagerExternalObservedSowingAdmissionV1;
  external_observed_sowing?:ManagerExternalObservedSowingProofV1;
  local_time_zone:string;days:readonly CornBase50ThermalDayV1[];
  // Use a qualified exact retained fact if already available. Never treat a
  // work plan or generic work-note title as an actual sowing fact.
  actual_sowing?:ManagerReportedSowingRangeV1&SourceRefV1&{crop_code?:string;cultivar_id?:string};
  // Optional independently applicable cultivar policy. Caller must match the
  // exact cultivar and source at authorization; absent means GDU only.
  cultivar_stage_policy?:{cultivar_id:string;policy:CornResidualToMaturityStagePolicyV1}&SourceRefV1;
  // Independent semantic admission of the model, exact field-region overlay
  // and cultivar landmarks. This is retained evidence, not a manager claim.
  // The source adapter must independently verify these hash-bound refs.
  stage_qualification?:{
    semantics:'EXACT_FIELD_REGION_CULTIVAR_THERMAL_POLICY';
    zone_id:string;region_id:string;crop_code:'CORN'|'MAIZE';cultivar_id:string;
    boundary_sha256:string;
    method_id:'CORN_BASE50_DAILY_EXTREMA_CAP86_FLOOR50_V1';
    stage_system:'CORN_RESIDUAL_TO_MATURITY_MODEL_V1';
    region_ref:SourceRefV1;cultivar_identity_ref:SourceRefV1;method_ref:SourceRefV1;uncertainty_ref:SourceRefV1;
    available_at:string;valid_from:string;valid_until:string;
  };
};
const safeRef=(v:SourceRefV1|undefined)=>!!v&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(v.source_ref)&&/^sha256:[a-f0-9]{64}$/.test(v.source_sha256);
const exactInstant=(s:string)=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const scopeKeys=['tenant_id','project_id','group_id','field_id','season_id','program_fact_id','boundary_version','boundary_sha256'] as const;
// Read-side integrity only. Authenticity/rights still belong to the existing
// trusted source reader; a recomputed hash submitted by a manager is not a
// qualification. The B branch requires both the admitted exact context and
// the independently verified original event and archive proof.
export function validExternalObservedManagerSowingProofV1(s:ManagerRetainedThermalSourceV1,identity:{scope:ManagerThermalReadScopeV1;crop_code:string;cultivar_id:string|null;season_start:string;season_end:string;as_of:string}):boolean{
 try{
  const p=s.external_observed_sowing,a=s.external_observed_sowing_admission;if(!p||!a)return false;
  const {proof_sha256,...body}=p,flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false,native_receipt:false};
  const id=(v:unknown)=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(v);
  const asOf=identity.as_of,day=localDate(Date.parse(asOf),p.local_time_zone),end=new Date(dateValue(day)-86400000).toISOString().slice(0,10),start=p.earliest_date;
  const count=(dateValue(end)-dateValue(start))/86400000+1;
  return /^[a-f0-9]{64}$/.test(s.admitted_context_sha256??'')&&/^[a-f0-9]{64}$/.test(proof_sha256)&&digest(body)===proof_sha256&&p.schema==='geox.external-observed-sowing-admission.v1'&&p.semantics==='EXTERNAL_OBSERVED'&&p.source_data_class==='VIRTUAL_EXTERNAL_DEVICE_TEST_ONLY'&&Object.entries(flags).every(([k,v])=>(p as Record<string,unknown>)[k]===v&&(a as Record<string,unknown>)[k]===v)&&
   Object.keys(a).length===18&&['schema','semantics','source_data_class','scope','provider_id','source_approval_ref','archive_provider_id','archive_approval_ref','observation_ref','archive_ref','valid_from','valid_until',...Object.keys(flags)].every(k=>Object.hasOwn(a,k)&&digest((a as Record<string,unknown>)[k])===digest((p as Record<string,unknown>)[k]))&&
   scopeKeys.every(k=>p.scope[k]===identity.scope[k]&&p.scope[k]===s.scope[k])&&id(p.scope.program_id)&&id(p.provider_id)&&id(p.archive_provider_id)&&id(p.source_approval_ref)&&id(p.archive_approval_ref)&&new Set([p.source_approval_ref,p.archive_approval_ref,s.approval_ref]).size===3&&id(p.event_id)&&id(p.region_id)&&p.crop_code===identity.crop_code&&p.cultivar_id===identity.cultivar_id&&p.local_time_zone===s.local_time_zone&&
   safeRef(p.observation_ref)&&safeRef(p.archive_ref)&&p.observation_ref.source_ref!==p.archive_ref.source_ref&&p.observation_ref.source_sha256!==p.archive_ref.source_sha256&&digest(p.archive_ref)===digest(s.history_ref)&&p.archive_days_sha256===digest(s.days)&&
   p.operation_kind==='SOWING'&&p.result_status==='COMPLETED'&&p.coverage_semantics==='VIRTUAL_DEVICE_OBSERVED_CURRENT_BOUNDARY_COMPLETION'&&p.event_time_semantics==='SIMULATED_MODEL_LOGICAL_TIME_NOT_ACTUAL_FIELD_TIME'&&
   [asOf,p.execution_start,p.execution_end,p.observed_at,p.available_at,p.archive_observed_at,p.archive_available_at,p.valid_from,p.valid_until,s.available_at,s.valid_until].every(exactInstant)&&p.execution_start<p.execution_end&&p.execution_end<=p.observed_at&&p.earliest_date===localDate(Date.parse(p.execution_start),p.local_time_zone)&&p.latest_date===localDate(Date.parse(p.execution_end),p.local_time_zone)&&p.earliest_date>=identity.season_start&&p.latest_date<=identity.season_end&&p.latest_date<=end&&
   p.observed_at<=p.available_at&&p.available_at<=p.archive_available_at&&p.archive_observed_at<=p.archive_available_at&&p.archive_available_at<=s.available_at&&localDate(Date.parse(p.archive_available_at),p.local_time_zone)>end&&s.available_at<=asOf&&p.valid_from<=asOf&&p.valid_until>asOf&&p.valid_until<=s.valid_until&&
   Number.isSafeInteger(count)&&count>0&&count<=732&&p.archive_day_count===count&&s.days.length===count&&s.days.every((d,j)=>d.local_date===new Date(dateValue(start)+j*86400000).toISOString().slice(0,10)&&d.coverage==='COMPLETE'&&typeof d.min_temp_f==='number'&&Number.isFinite(d.min_temp_f)&&typeof d.max_temp_f==='number'&&Number.isFinite(d.max_temp_f)&&d.min_temp_f<=d.max_temp_f)&&
   !!s.actual_sowing&&s.actual_sowing.earliest_date===p.earliest_date&&s.actual_sowing.latest_date===p.latest_date&&s.actual_sowing.crop_code===p.crop_code&&s.actual_sowing.cultivar_id===p.cultivar_id&&s.actual_sowing.source_ref===p.observation_ref.source_ref&&s.actual_sowing.source_sha256===p.observation_ref.source_sha256&&
   (!s.stage_qualification||s.stage_qualification.region_id===p.region_id&&s.stage_qualification.crop_code===p.crop_code&&s.stage_qualification.cultivar_id===p.cultivar_id&&s.stage_qualification.boundary_sha256===p.scope.boundary_sha256);
 }catch{return false;}
}


// The existing seasonal production evidence projection verifies fact version,
// scope, cutoff and retained photo bytes. This selects only the identity from
// that already-authorized evidence; the label is not a cultivar science policy.
// A plan declaration originally saved without a seed remains compatible, but
// cannot silently override a later confirmed contradictory seed label.
export function selectManagerThermalCultivarIdentityV1(program:{
 fact_id:string;payload:{tenant_id:string;project_id:string;group_id:string;field_id?:string|null;season_id:string;program_id:string;crop_code:string;variety_code?:string|null};
},evidence:Record<string,any>|null){
 const hold=(reason_code:string)=>({status:'NOT_EVALUATED' as const,reason_code,cultivar_id:null,identity_reference:null});
 if(!evidence)return hold('CULTIVAR_IDENTITY_SOURCE_NOT_AUTHORIZED');
 const {input_sha256,...body}=evidence,p=program.payload;
 if(typeof input_sha256!=='string'||!/^[a-f0-9]{64}$/.test(input_sha256)||digest(body)!==input_sha256||
  ['tenant_id','project_id','group_id','field_id'].some(k=>evidence.scope?.[k]!==p[k as keyof typeof p])||
  evidence.program_id!==p.program_id||evidence.program_fact_id!==program.fact_id||evidence.season_id!==p.season_id||
  evidence.crop_code!==p.crop_code||evidence.semantics!=='MANAGER_DECLARED_INPUT_TRACE_ONLY'||
  evidence.scientific_qualification!=='NOT_ESTABLISHED'||evidence.action_authority!==false||evidence.test_only!==true)
  return hold('CULTIVAR_IDENTITY_SOURCE_INVALID');
 const declared=p.variety_code??null,seed=evidence.seed,ref=evidence.seasonal_ref;
 if(seed!==null&&seed!==undefined){
  if(!ref||ref.season_id!==p.season_id||typeof ref.fact_id!=='string'||!ref.fact_id||seed.crop_code!==p.crop_code||
   typeof seed.variety_name!=='string'||!seed.variety_name||seed.variety_name.trim()!==seed.variety_name)
   return hold('CULTIVAR_IDENTITY_SOURCE_INVALID');
  if(declared!==null&&declared!==seed.variety_name)return hold('CULTIVAR_IDENTITY_CONFLICT');
  return {status:'IDENTITY_ONLY' as const,reason_code:null,cultivar_id:seed.variety_name,
   identity_reference:{semantics:'EXACT_CURRENT_SEASON_SEED_IDENTITY_NOT_SCIENTIFIC_AUTHORITY' as const,seasonal_fact_id:ref.fact_id,
    production_evidence_sha256:input_sha256,original_sha256:seed.original_sha256??null}};
 }
 return {status:'IDENTITY_ONLY' as const,reason_code:null,cultivar_id:declared,identity_reference:null};
}

export function projectRetainedManagerThermalSourceV1(input:{
  scope:ManagerThermalReadScopeV1;crop_code:string;thermal_method_id?:string|null;cultivar_id:string|null;season_start:string;season_end:string;
  manager_sowing:ManagerReportedSowingRangeV1|null;source:ManagerRetainedThermalSourceV1;as_of:string;
}){
  const {source:s,scope,as_of}=input;
  if(!scopeKeys.every(k=>typeof scope[k]==='string'&&scope[k].length>0&&s.scope?.[k]===scope[k])||
     !/^\d+$/.test(scope.boundary_version)||! /^[a-f0-9]{64}$/.test(scope.boundary_sha256)||
     s.history_semantics!=='FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F'||
     !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(s.approval_ref)||
     ![as_of,s.available_at,s.valid_until].every(exactInstant)||s.available_at>as_of||s.valid_until<=as_of||
     !safeRef(s.history_ref)||s.actual_sowing&&!safeRef(s.actual_sowing)||s.cultivar_stage_policy&&!safeRef(s.cultivar_stage_policy))
    throw new Error('THERMAL_RETAINED_SOURCE_SCOPE_OR_RIGHTS_INVALID');
  if((s.external_observed_sowing_admission||s.external_observed_sowing)&&!validExternalObservedManagerSowingProofV1(s,input))throw Error('EXTERNAL_OBSERVED_SOWING_SOURCE_NOT_QUALIFIED');
  // Retained daily extrema cannot be available before the complete local day
  // ends; this is independent from the decision as-of cutoff.
  const sourceLocalDay=dateValue(localDate(Date.parse(s.available_at),s.local_time_zone));
  if(s.days.some(d=>dateValue(d.local_date)>=sourceLocalDay))throw new Error('THERMAL_RETAINED_SOURCE_DATE_AFTER_AVAILABILITY');
  // A retained actual sowing date/range must already have ended before
  // this local-day archive became available. Do not invent an event instant
  // within the manager/retained calendar date range.
  if(s.actual_sowing&&dateValue(s.actual_sowing.latest_date)>=sourceLocalDay)
    throw new Error('THERMAL_RETAINED_SOWING_AFTER_AVAILABILITY');
  const sowing=s.actual_sowing?{earliest_date:s.actual_sowing.earliest_date,latest_date:s.actual_sowing.latest_date}:input.manager_sowing;
  // Preserve a conflicting manager declaration separately; do not silently
  // discard it or promote a disputed start into a scientific result.
  if(s.actual_sowing&&input.manager_sowing&&(
    s.actual_sowing.earliest_date<input.manager_sowing.earliest_date||
    s.actual_sowing.latest_date>input.manager_sowing.latest_date))
    return {science_authority:false as const,action_authority:false as const,production_eligible:false as const,
      status:'NOT_EVALUATED' as const,reason_code:'ACTUAL_SOWING_SOURCE_CONFLICT',bounds:null,stage:null};
  const policy=s.cultivar_stage_policy&&input.cultivar_id&&s.cultivar_stage_policy.cultivar_id===input.cultivar_id?s.cultivar_stage_policy.policy:undefined;
  const result=projectManagerSeasonThermalProgressV1({
    crop_code:input.crop_code,thermal_method_id:input.thermal_method_id,season_start:input.season_start,season_end:input.season_end,sowing,
    history:{local_time_zone:s.local_time_zone,days:s.days},as_of,applicable_policy:policy,
  });
  // Only a fully admitted singleton may enter a stage-sensitive plan review.
  // A thermal estimate is not observed phenology and gives no action/Kc or
  // formal production qualification. Never borrow T4R1's stage landmarks.
  const q=s.stage_qualification;
  let stage_authority:BiologicalStageAuthorityV1|null=null;
  if(result.stage?.resolved_biological_stage&&s.actual_sowing&&policy&&q&&
     typeof s.admitted_context_sha256==='string'&&/^[a-f0-9]{64}$/.test(s.admitted_context_sha256)&&
     q.semantics==='EXACT_FIELD_REGION_CULTIVAR_THERMAL_POLICY'&&
     q.crop_code===input.crop_code&&q.cultivar_id===input.cultivar_id&&
     s.actual_sowing.crop_code===input.crop_code&&s.actual_sowing.cultivar_id===input.cultivar_id&&
     q.boundary_sha256===scope.boundary_sha256&&
     /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(q.zone_id)&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(q.region_id)&&
     q.method_id===result.bounds?.method_id&&q.stage_system==='CORN_RESIDUAL_TO_MATURITY_MODEL_V1'&&
     safeRef(q.region_ref)&&safeRef(q.cultivar_identity_ref)&&safeRef(q.method_ref)&&safeRef(q.uncertainty_ref)&&
     [q.available_at,q.valid_from,q.valid_until].every(exactInstant)&&q.available_at<=as_of&&q.valid_from<=as_of&&q.valid_until>as_of&&q.valid_from<q.valid_until){
    const stageScope={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,season_id:scope.season_id,zone_id:q.zone_id};
    // Stable decision identity for the same evidence/validity rather than
    // changing on every browser polling interval.
    const effectiveAt=[s.available_at,q.available_at,q.valid_from].sort().at(-1)!;
    const validUntil=[s.valid_until,q.valid_until,...(s.external_observed_sowing?[s.external_observed_sowing.valid_until]:[])].sort()[0];
    if(effectiveAt>=validUntil||effectiveAt<q.valid_from||effectiveAt>as_of)throw new Error("THERMAL_STAGE_VALID_INTERVAL_INVALID");
    const evidence=[s.history_ref,s.actual_sowing,s.cultivar_stage_policy!,q.region_ref,q.cultivar_identity_ref,{source_ref:'sha256:'+s.admitted_context_sha256,source_sha256:'sha256:'+s.admitted_context_sha256},...(s.external_observed_sowing?[{source_ref:'external-sowing-proof:'+s.external_observed_sowing.proof_sha256,source_sha256:'sha256:'+s.external_observed_sowing.proof_sha256}]:[])].map(ref=>({
      ref:ref.source_ref,hash:ref.source_sha256,occurred_at:null,available_at:effectiveAt,
    }));
    stage_authority=resolveBiologicalStageAuthorityV1({
      authority_id:'manager-stage:'+semanticHashV1({scope,refs:evidence,method:q.method_ref,uncertainty:q.uncertainty_ref,stage:result.stage.resolved_biological_stage}),
      authority_version:'manager-retained-stage-review-v1',scope:stageScope,crop_code:input.crop_code,cultivar_or_hybrid_id:input.cultivar_id,
      as_of_logical_time:effectiveAt,valid_from:effectiveAt,valid_until:validUntil,
      epistemic_class:'THERMAL_MODEL_DERIVED',biological_stage_system:q.stage_system,
      candidate_biological_stages:result.stage.candidate_biological_stages,observed_biological_stage_claimed:false,evidence,
      method_ref:q.method_ref.source_ref,method_hash:q.method_ref.source_sha256,
      uncertainty_contract_ref:q.uncertainty_ref.source_ref,uncertainty_contract_hash:q.uncertainty_ref.source_sha256,
      limitation_codes:['TEST_ONLY_PLAN_REVIEW','NOT_OBSERVED_PHENOLOGY','NO_ACTION_OR_WATER_USE_STAGE_AUTHORITY',...(s.external_observed_sowing?['EXTERNAL_OBSERVED_VIRTUAL_NOT_ACTUAL_FIELD_SOWING']:[])],
    });
  }
  return {...result,stage_authority,stage_region_id:stage_authority&&q?q.region_id:null,plan_fact_id:scope.program_fact_id,history_reference:s.history_ref,approval_ref:s.approval_ref,
    sowing_reference:s.actual_sowing?{source_ref:s.actual_sowing.source_ref,source_sha256:s.actual_sowing.source_sha256}:null,
    sowing_semantics:s.external_observed_sowing?'EXTERNAL_OBSERVED_MODEL_SOWING_TEST_ONLY' as const:s.actual_sowing?'RETAINED_ACTUAL_SOWING_FACT' as const:'MANAGER_REPORTED_SOWING_ONLY' as const,
    ...(s.external_observed_sowing?{external_observed_sowing_reference:{semantics:'EXTERNAL_OBSERVED' as const,source_data_class:s.external_observed_sowing.source_data_class,event_id:s.external_observed_sowing.event_id,proof_sha256:s.external_observed_sowing.proof_sha256,native_receipt:false as const,actual_sowing_established:false as const}}:{}),
    display_valid_until:stage_authority?stage_authority.valid_until:[s.valid_until,...(s.external_observed_sowing?[s.external_observed_sowing.valid_until]:[])].sort()[0]};
}


// Explicit B entry. Never use a legacy manager/declaration-only sowing as a
// successful external-source qualification; old callers remain unchanged.
export function projectExternalObservedManagerThermalSourceV1(input:Parameters<typeof projectRetainedManagerThermalSourceV1>[0]){
 if(!validExternalObservedManagerSowingProofV1(input.source,input))return {science_authority:false as const,action_authority:false as const,production_eligible:false as const,status:'NOT_EVALUATED' as const,reason_code:'EXTERNAL_OBSERVED_SOWING_SOURCE_NOT_QUALIFIED',bounds:null,stage:null};
 return projectRetainedManagerThermalSourceV1(input);
}

// FOP consumes the qualified singleton only as a read-only review trigger.
// Exact current candidate IDs and saved draft references remain unchanged;
// this neither provides a new dose/window nor writes/approves a measure.
export function projectManagerFopStageReviewV1(input:{
  context:ReturnType<typeof projectRetainedManagerThermalSourceV1>|ReturnType<typeof projectManagerSeasonThermalProgressV1>|null;
  scope:{tenant_id:string;project_id:string;group_id:string;field_id:string;season_id:string};
  program_fact_id:string;basis_fact_id:string|null;as_of:string;
  candidates:readonly {candidate_id:string;kind:string}[];
  work:readonly {work_fact_id:string;kind:string}[];
}){
  const safety={test_only:true as const,production_eligible:false as const,action_authority:false as const};
  const c=input.context,a=c&&'stage_authority' in c?c.stage_authority:null;
  const no=()=>({...safety,status:'STAGE_NOT_QUALIFIED' as const,program_fact_id:input.program_fact_id,basis_fact_id:input.basis_fact_id,stage_authority:null,candidates:[],work:[]});
  if(!a||!c||!('plan_fact_id' in c)||c.plan_fact_id!==input.program_fact_id||
      !Object.entries(input.scope).every(([k,v])=>a.scope[k as keyof typeof a.scope]===v)||
      a.epistemic_class!=='THERMAL_MODEL_DERIVED'||a.observed_biological_stage_claimed||
      !a.resolved_biological_stage||a.candidate_biological_stages.length!==1||
      a.valid_from>input.as_of||a.valid_until<=input.as_of||!('stage_region_id' in c)||!c.stage_region_id||!('display_valid_until' in c)||!exactInstant(c.display_valid_until)||c.display_valid_until<=input.as_of)return no();
  const relevant=(kind:string)=>['TOP_DRESSING','IRRIGATION'].includes(kind);
  return {...safety,status:'REVIEW_QUALIFIED_STAGE_CONTEXT' as const,program_fact_id:input.program_fact_id,basis_fact_id:input.basis_fact_id,
    stage_authority:{hash:a.determinism_hash,stage:a.resolved_biological_stage,system:a.biological_stage_system,zone_id:a.scope.zone_id,region_id:c.stage_region_id,model_derived:true as const,valid_until:[a.valid_until,c.display_valid_until].sort()[0]},
    candidates:input.candidates.filter(x=>relevant(x.kind)),work:input.work.filter(x=>relevant(x.kind)),
    review_semantics:'RECHECK_EXISTING_STAGE_SENSITIVE_CANDIDATES_NO_PRESCRIPTION' as const};
}
