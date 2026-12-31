// Autonomous TEST_ONLY reference arrangement for the ORIGINAL field Program.
// Reuse the existing science baseline and declared candidate quantities first;
// compare independently observed simulated resources second. No second
// Program, new agronomy model, real resource reservation or execution grant.
import {managerSeasonalScienceBaselineV1} from './manager_seasonal_science_baseline_v1.js';
import {digest} from '../field/soil_csv_p2_v1.js';
type Scope={tenant_id:string;project_id:string;group_id:string;field_id:string;season_id:string;program_id:string};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'] as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const same=(a:Scope,b:Scope)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
type Unit='SEEDS'|'M3_GROSS'|'KG_PRODUCT'|'KG_HARVEST_CAPACITY';
type Window={start_ms:number;end_ms:number};
type ResourceRow={candidate_id:string;resource_ref:string;available_quantity:number|null;quantity_unit:Unit;duration_ms:number|null;simulated_throughput_kg_h?:number;windows:Window[]};
export type AutonomousSimulatedResourceSnapshotV1={
 scope:Scope;program_fact_id:string;source_ref:string;observed_at_ms:number;valid_until_ms:number;
 evidence_class:'TEST_ONLY';source_lane:'SIMULATED_DEV_ONLY';actual_quantity:null;physical_execution:false;action_authority:false;
 rows:ResourceRow[];
 // The actual independent native singleton harvest read, retained as a
 // distinct source only when the whole current resource view is composite.
 native_harvest_resource_snapshot?:Omit<AutonomousSimulatedResourceSnapshotV1,'native_harvest_resource_snapshot'>;
 // Native singleton is allowed only for a future, non-executable forecast.
 native_sowing_resource_snapshot?:Omit<AutonomousSimulatedResourceSnapshotV1,'native_sowing_resource_snapshot'|'native_harvest_resource_snapshot'>;
};
const validWindow=(w:Window)=>Number.isSafeInteger(w?.start_ms)&&Number.isSafeInteger(w?.end_ms)&&w.end_ms>w.start_ms;
const sane=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const positive=(x:unknown):x is number=>sane(x)&&x>0;
const instant=(x:unknown)=>typeof x==='string'&&Number.isFinite(Date.parse(x))?Date.parse(x):null;
type Baseline=ReturnType<typeof managerSeasonalScienceBaselineV1>;
type Candidate=Baseline['phases'][number]['steps'][number]['candidates'][number];
type Line={
 candidate_id:string;phase:string;measure:Candidate['measure']|{kind:EngineeringWorkKindV1;area_ha:null;condition:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC'};engineering_qualification?:EngineeringWorkQualificationV1;modeled_spring_band_n?:ModeledSpringBandNQualificationV1;future_sowing_forecast_only?:{native_resource_source_ref:string;native_resource_snapshot_sha256:string};current_coupled_sowing_release?:{prior_checkpoint_revision:number;prior_checkpoint_sha256:string;current_evaluator_result_sha256:string;reference_sha256:string;minimum_joint_execution_budget_ms:number;source_event_ref:string};required_quantity:number|null;quantity_unit:Unit;resource_ref:string|null;resource_available_quantity:number|null;shortfall_quantity:number|null;
 status:'NO_WORK_NEEDED'|'AWAIT_QUANTITY'|'AWAIT_RESOURCE'|'HOLD_SHORTFALL'|'HOLD_SHARED_RESOURCE_CONFLICT'|'AWAIT_SCIENCE_WINDOW'|'HOLD_RESOURCE_WINDOW'|'CONDITIONAL_SCHEDULE_REFERENCE';
 reason:string;proposed_window:Window|null;science_window_ref:string|null;action_authority:false;
};
// Science-owned relative timing/placement, not a scheduler-defined phase.
// New explicitly versioned source results may declare dependencies. Legacy
// broadcast and legacy unversioned preview semantics remain unchanged.
export type AutonomousWorkDependencyReferenceV1={candidate_id:string;anchor_candidate_id:'SOWING_REFERENCE';relation:'BEFORE'|'SAME_OPERATION'|'AFTER'|'UNKNOWN';timing:string|null;placement:string|null;scope:Scope;program_fact_id:string;source_science_sha256:string;source_result_sha256:string;aggregate_result_sha256:string;measure_sha256:string;decision_cutoff:string;semantics:'SCIENCE_WORK_DEPENDENCY_REFERENCE_NOT_EXECUTION';test_only:true;action_authority:false;physical_execution:false;content_sha256:string};
const dependencyRelation=(timing:unknown,placement:unknown):AutonomousWorkDependencyReferenceV1['relation']=>timing==='SPRING_PRE_SOWING_BANDED_REFERENCE'&&placement==='SPRING_BANDED_REFERENCE_ONLY'?'BEFORE':timing==='AT_SOWING_SIDE_BANDED_REFERENCE'&&placement==='SIDE_BAND_REFERENCE_ONLY'?'SAME_OPERATION':timing==='BEFORE_V6_CONDITIONAL_REVIEW'?'AFTER':'UNKNOWN';
const depHash=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export function projectManagerWorkDependencyReferencesV1(aggregate:any,scope:Scope,program:string,inputSha:string,decisionTime:string):AutonomousWorkDependencyReferenceV1[]{
 try {
  const {result_sha256,...body}=aggregate??{};
  if(!same(scope,scope)||!id(program)||!depHash(inputSha)||!depHash(result_sha256)||digest(body)!==result_sha256||aggregate.program_fact_id!==program||aggregate.season_id!==scope.season_id||aggregate.semantics!=='SCIENCE_REFERENCE_CANDIDATES_NOT_EXECUTION'||aggregate.test_only!==true||aggregate.production_eligible!==false||aggregate.scientific_qualification!=='NOT_ESTABLISHED'||aggregate.action_authority!==false||!Array.isArray(aggregate.candidates))return [];
  const out:AutonomousWorkDependencyReferenceV1[]=[];
  for(const c of aggregate.candidates){
   if(!id(c?.candidate_id)||aggregate.candidates.filter((x:any)=>x?.candidate_id===c.candidate_id).length!==1||c.action_authority!==false||!['BASE_FERTILIZATION','TOP_DRESSING'].includes(c.measure?.kind))continue;
   const r=aggregate.results?.[c.source],candidate=c.source==='nitrogen'?r?.candidate:c.source==='phosphorus_potassium'?r?.phosphorus?.candidate:null;
   // An independently routed regional method explicitly exposes its own
   // timing and placement fields. Do not infer timing from the crop or id.
   if(!id(r?.regional_method)||!candidate||r.program_fact_id!==program||r.season_id!==scope.season_id||!keys.slice(0,4).every(k=>r.scope?.[k]===scope[k])||r.test_only!==true||r.action_authority!==false||r.scientific_qualification!=='NOT_ESTABLISHED'||!depHash(c.source_result_sha256)||digest(r)!==c.source_result_sha256||instant(r.decision_cutoff)===null||instant(decisionTime)===null||Date.parse(r.decision_cutoff)>Date.parse(decisionTime))continue;
   const timing=typeof candidate.timing==='string'?candidate.timing:null,placement=typeof candidate.placement==='string'?candidate.placement:null;
   const relation=candidate.timing===c.details?.timing&&candidate.placement===c.details?.placement?dependencyRelation(timing,placement):'UNKNOWN';
   const v={candidate_id:c.candidate_id,anchor_candidate_id:'SOWING_REFERENCE' as const,relation,timing,placement,scope:structuredClone(scope),program_fact_id:program,source_science_sha256:inputSha,source_result_sha256:c.source_result_sha256,aggregate_result_sha256:result_sha256,measure_sha256:digest(c.measure),decision_cutoff:r.decision_cutoff,semantics:'SCIENCE_WORK_DEPENDENCY_REFERENCE_NOT_EXECUTION' as const,test_only:true as const,action_authority:false as const,physical_execution:false as const};out.push({...v,content_sha256:digest(v)});
  }
  return out;
 }catch{return [];}
}
// Independent scoped model qualification for the ORIGINAL N candidate.
// No scientific dose, real placement or actual work permission is created.
export type ModeledSpringBandNQualificationV1={scope:Scope;program_fact_id:string;consent_ref:string;model_work_approval_ref:string;candidate_id:'N_BASE_REFERENCE';source_event_ref:string;source_science_sha256:string;dependency_sha256:string;measure_sha256:string;quantity:number;quantity_unit:'KG_PRODUCT';resource_ref:string;resource_source_ref:string;native_band_resource_source_ref:string;device_id:string;device_bound_at_ms:number;product_lot_ref:string;product_lot_sha256:string;capability_ref:string;capability_sha256:string;field_access_ref:string;field_access_sha256:string;modeled_throughput_kg_h:number;band_depth_cm:number;band_width_cm:number;band_spacing_cm:number;window:Window;observed_at_ms:number;valid_until_ms:number;minimum_device_run_ms:number;minimum_execution_budget_ms:number;execution_verification_reserve_ms?:number;placement:'SPRING_BANDED_MODEL';semantics:'INDEPENDENT_MODEL_SPRING_BAND_N_WINDOW_NOT_REAL_QUALIFICATION';test_only:true;production_hold:true;physical_execution:false;action_authority:false;real_method_qualification:false;fact_id:string;content_sha256:string};
export function validModeledSpringBandNQualificationV1(q:ModeledSpringBandNQualificationV1|undefined|null,scope:Scope,program:string,now:number):q is ModeledSpringBandNQualificationV1{
 try{if(!q)return false;const {content_sha256,fact_id,...body}=q;return same(q.scope,scope)&&q.program_fact_id===program&&q.candidate_id==='N_BASE_REFERENCE'&&q.quantity_unit==='KG_PRODUCT'&&positive(q.quantity)&&[q.consent_ref,q.model_work_approval_ref,q.source_event_ref,q.resource_ref,q.resource_source_ref,q.native_band_resource_source_ref,q.device_id,q.product_lot_ref,q.capability_ref,q.field_access_ref].every(id)&&q.consent_ref!==q.model_work_approval_ref&&[q.source_science_sha256,q.dependency_sha256,q.measure_sha256,q.product_lot_sha256,q.capability_sha256,q.field_access_sha256].every(depHash)&&depHash(content_sha256)&&digest(body)===content_sha256&&fact_id==='model-spring-band-n-qualification-'+content_sha256&&Number.isSafeInteger(q.device_bound_at_ms)&&q.device_bound_at_ms<=q.observed_at_ms&&Number.isSafeInteger(q.observed_at_ms)&&q.observed_at_ms<=now&&Number.isSafeInteger(q.valid_until_ms)&&q.valid_until_ms>now&&validWindow(q.window)&&q.window.end_ms<=q.valid_until_ms&&q.window.end_ms>now&&positive(q.modeled_throughput_kg_h)&&positive(q.band_depth_cm)&&positive(q.band_width_cm)&&positive(q.band_spacing_cm)&&q.band_width_cm<=q.band_spacing_cm&&Number.isSafeInteger(q.minimum_device_run_ms)&&q.minimum_device_run_ms>0&&q.minimum_device_run_ms>=Math.ceil(q.quantity*3600000/q.modeled_throughput_kg_h)&&Number.isSafeInteger(q.minimum_execution_budget_ms)&&q.minimum_execution_budget_ms>q.minimum_device_run_ms&&(q.execution_verification_reserve_ms===undefined||Number.isSafeInteger(q.execution_verification_reserve_ms)&&q.execution_verification_reserve_ms>0&&q.minimum_device_run_ms===Math.ceil(q.quantity*3600000/q.modeled_throughput_kg_h)&&q.minimum_execution_budget_ms===q.minimum_device_run_ms+q.execution_verification_reserve_ms)&&q.placement==='SPRING_BANDED_MODEL'&&q.semantics==='INDEPENDENT_MODEL_SPRING_BAND_N_WINDOW_NOT_REAL_QUALIFICATION'&&q.test_only===true&&q.production_hold===true&&q.physical_execution===false&&q.action_authority===false&&q.real_method_qualification===false;}catch{return false;}
}
// New source dependencies are only a bound on an existing candidate. No
// independent executor for a new band placement or coupled operation yet.
export function unsupportedWorkDependencyV1(plan:{lines:Line[];work_dependency_references?:AutonomousWorkDependencyReferenceV1[]},candidate:string,exactCoupledP=false){
 return plan.work_dependency_references?.some(d=>d.candidate_id===candidate&&!(d.relation==='BEFORE'&&d.candidate_id==='N_BASE_REFERENCE'&&plan.lines.some(l=>l.candidate_id===candidate&&l.modeled_spring_band_n?.dependency_sha256===d.content_sha256))||d.anchor_candidate_id===candidate&&d.relation!=='AFTER'&&!(exactCoupledP&&candidate==='SOWING_REFERENCE'&&d.candidate_id==='P_BASE_REFERENCE'&&d.relation==='SAME_OPERATION')&&plan.lines.some(l=>l.candidate_id===d.candidate_id&&l.status!=='NO_WORK_NEEDED'))??false;
}
// Independently admitted engineering interface fixture only. These IDs and
// measures cannot be mistaken for ADR's N_TOP or technical harvest reference.
export type EngineeringWorkKindV1='TOP_DRESSING_SIMULATION'|'HARVEST_SIMULATION';
export type EngineeringWorkCandidateV1='TEST_ONLY_N_TOP_WORK'|'TEST_ONLY_HARVEST_WORK';
export type EngineeringWorkQualificationV1={
 scope:Scope;program_fact_id:string;candidate_id:EngineeringWorkCandidateV1;kind:EngineeringWorkKindV1;
 quantity:number;quantity_unit:'KG_PRODUCT'|'KG_HARVEST_CAPACITY';source_ref:string;source_version:string;review_ref:string;evidence_sha256:string;
 approved_at_ms:number;valid_until_ms:number;window:Window;contract_sha256:string;
 qualification:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC';model_qualification?:'MODEL_N_TOP_WINDOW'|'MODEL_HARVEST_WINDOW';real_method_qualification?:false;source_event_ref?:string;review_sha256?:string;modeled_day?:string;calendar_sha256?:string;phenotype_proof_sha256?:string;source_pdf_sha256?:string;model_work_approval_ref?:string;harvest_window_sha256?:string;harvest_state_sha256?:string;harvest_world_ref?:string;test_only:true;production_hold:true;physical_execution:false;action_authority:false
};
export function validModeledNTopQualificationV1(q:EngineeringWorkQualificationV1|undefined):boolean{
 return !!q&&q.kind==='TOP_DRESSING_SIMULATION'&&q.candidate_id==='TEST_ONLY_N_TOP_WORK'&&q.model_qualification==='MODEL_N_TOP_WINDOW'&&q.real_method_qualification===false&&id(q.source_event_ref)&&id(q.model_work_approval_ref)&&typeof q.modeled_day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(q.modeled_day)&&[q.review_sha256,q.calendar_sha256,q.phenotype_proof_sha256,q.source_pdf_sha256].every(v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v))&&q.harvest_window_sha256===undefined&&q.harvest_state_sha256===undefined&&q.harvest_world_ref===undefined;
}
// A typed independently admitted capacity ceiling. It is not wet grain
// mass, agronomic scheduling, an old engineering capacity receipt or a grant.
export function validModeledHarvestQualificationV1(q:EngineeringWorkQualificationV1|undefined):boolean{
 return !!q&&q.kind==='HARVEST_SIMULATION'&&q.candidate_id==='TEST_ONLY_HARVEST_WORK'&&q.quantity_unit==='KG_HARVEST_CAPACITY'&&q.model_qualification==='MODEL_HARVEST_WINDOW'&&q.real_method_qualification===false&&id(q.source_event_ref)&&id(q.model_work_approval_ref)&&id(q.harvest_world_ref)&&[q.harvest_window_sha256,q.harvest_state_sha256].every(v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v))&&q.review_sha256===undefined&&q.modeled_day===undefined&&q.calendar_sha256===undefined&&q.phenotype_proof_sha256===undefined&&q.source_pdf_sha256===undefined;
}
export const engineeringWorkKindV1=(k:unknown):k is EngineeringWorkKindV1=>k==='TOP_DRESSING_SIMULATION'||k==='HARVEST_SIMULATION';
export const engineeringWorkCandidateV1=(k:EngineeringWorkKindV1)=>k==='TOP_DRESSING_SIMULATION'?'TEST_ONLY_N_TOP_WORK':'TEST_ONLY_HARVEST_WORK';
export const engineeringWorkUnitV1=(k:EngineeringWorkKindV1)=>k==='TOP_DRESSING_SIMULATION'?'KG_PRODUCT':'KG_HARVEST_CAPACITY';
export function validEngineeringWorkQualificationV1(q:EngineeringWorkQualificationV1,scope:Scope,program:string,now:number):boolean{
 try{const {contract_sha256,...body}=q;return same(q.scope,scope)&&q.program_fact_id===program&&engineeringWorkKindV1(q.kind)&&q.candidate_id===engineeringWorkCandidateV1(q.kind)&&
 q.quantity_unit===engineeringWorkUnitV1(q.kind)&&positive(q.quantity)&&[q.source_ref,q.source_version,q.review_ref].every(id)&&/^[a-f0-9]{64}$/.test(q.evidence_sha256)&&contract_sha256===digest(body)&&
 Number.isSafeInteger(q.approved_at_ms)&&q.approved_at_ms<=now&&Number.isSafeInteger(q.valid_until_ms)&&now<q.valid_until_ms&&validWindow(q.window)&&q.window.end_ms<=q.valid_until_ms&&q.window.end_ms>now&&
 (q.model_qualification===undefined?q.real_method_qualification===undefined&&q.source_event_ref===undefined&&q.review_sha256===undefined&&q.harvest_window_sha256===undefined&&q.harvest_state_sha256===undefined&&q.harvest_world_ref===undefined:validModeledNTopQualificationV1(q)||validModeledHarvestQualificationV1(q))&&q.qualification==='ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC'&&q.test_only===true&&q.production_hold===true&&q.physical_execution===false&&q.action_authority===false;}catch{return false;}
}
// Independent model stock exhaustion is not an engineering work proposal,
// agronomic no-work decision, real yield, or actual season closure.
export type ModeledHarvestExhaustionV1={
 scope:Scope;program_fact_id:string;consent_ref:string;model_work_approval_ref:string;world_ref:string;source_event_ref:string;resource_source_ref:string;
 last_harvest_state_sha256:string;state_revision:number;remaining_standing_wet_kg:0;observed_at_ms:number;valid_until_ms:number;
 semantics:'INDEPENDENT_MODELED_HARVEST_STOCK_EXHAUSTED_NOT_AGRONOMIC';test_only:true;production_hold:true;physical_execution:false;action_authority:false;content_sha256:string
};
export function validModeledHarvestExhaustionV1(r:ModeledHarvestExhaustionV1|undefined|null,scope:Scope,program:string,now:number):r is ModeledHarvestExhaustionV1{
 try{if(!r)return false;const {content_sha256,...body}=r;
  return same(r.scope,scope)&&r.program_fact_id===program&&[r.consent_ref,r.model_work_approval_ref,r.world_ref,r.source_event_ref,r.resource_source_ref].every(id)&&/^[a-f0-9]{64}$/.test(r.last_harvest_state_sha256)&&content_sha256===digest(body)&&Number.isSafeInteger(r.state_revision)&&r.state_revision>0&&r.remaining_standing_wet_kg===0&&Number.isSafeInteger(r.observed_at_ms)&&r.observed_at_ms<=now&&Number.isSafeInteger(r.valid_until_ms)&&now<r.valid_until_ms&&r.semantics==='INDEPENDENT_MODELED_HARVEST_STOCK_EXHAUSTED_NOT_AGRONOMIC'&&r.test_only===true&&r.production_hold===true&&r.physical_execution===false&&r.action_authority===false;
 }catch{return false;}
}
export type HarvestExhaustionResourceIdentityV1={resource_source_ref:string;native_harvest_resource_source_ref:string;native_harvest_resource_snapshot_sha256:string};
export type CurrentCoupledSowingReleaseV1={prior_checkpoint_revision:number;prior_checkpoint_sha256:string;prior_plan:AutonomousSeasonPlanReviewV1;reference:Record<string,any>;current_evaluator_result_sha256:string};
type Input={current_coupled_sowing_release?:CurrentCoupledSowingReleaseV1|null;scope:Scope;program_fact_id:string;crop_code:string;planned_area_ha:number|null;season_start:string|null;season_end:string|null;preview:Record<string,unknown>;resources:AutonomousSimulatedResourceSnapshotV1|null;engineering_qualifications?:readonly EngineeringWorkQualificationV1[];modeled_spring_band_n?:ModeledSpringBandNQualificationV1|null;harvest_exhaustion?:ModeledHarvestExhaustionV1|null;settled_candidate_ids?:readonly string[];now_ms:number};
export type AutonomousSeasonPlanReviewV1={
 scope:Scope;program_fact_id:string;status:'REFERENCE_ARRANGEMENT'|'SCIENCE_NOT_CURRENT'|'AWAITING_APPLICABLE_SCIENCE';revision:number;semantic_sha256:string;
 settled_candidate_ids?:string[];harvest_exhaustion?:ModeledHarvestExhaustionV1;harvest_exhaustion_resource_identity?:HarvestExhaustionResourceIdentityV1;work_dependency_references?:AutonomousWorkDependencyReferenceV1[];source_science_sha256:string|null;resource_source_ref:string|null;lines:Line[];changes:{candidate_id:string;kind:'ADDED'|'UPDATED'|'REMOVED'}[];
 resource_status:'SIMULATED_RESOURCE_REFERENCE_CURRENT'|'RESOURCE_UNKNOWN';optimization_status:'NO_COMPARABLE_SCIENTIFIC_YIELD_COST_OUTCOMES';test_only:true;production_hold:true;physical_execution:false;action_authority:false;
};
export function validHarvestExhaustionResourceIdentityV1(plan:AutonomousSeasonPlanReviewV1,proof:ModeledHarvestExhaustionV1){
 const identity=plan.harvest_exhaustion_resource_identity;
 if(!id(plan.resource_source_ref))return false;
 if(identity===undefined)return proof.resource_source_ref===plan.resource_source_ref;
 return id(identity.resource_source_ref)&&identity.resource_source_ref===plan.resource_source_ref&&id(identity.native_harvest_resource_source_ref)&&identity.native_harvest_resource_source_ref===proof.resource_source_ref&&identity.native_harvest_resource_source_ref!==identity.resource_source_ref&&depHash(identity.native_harvest_resource_snapshot_sha256);
}
// Closure uses an independently re-read actual composite in the original
// caller's transaction. This compares the native singleton proof separately
// from the whole resource identity; no old snapshot, unknown work, or extra
// resource row is a proof that the complete modeled work scope is exhausted.
export function validCurrentHarvestExhaustionCompositeSnapshotV1(plan:AutonomousSeasonPlanReviewV1,proof:ModeledHarvestExhaustionV1,r:AutonomousSimulatedResourceSnapshotV1|null,now:number){
 try{
  const i=plan.harvest_exhaustion_resource_identity,n=r?.native_harvest_resource_snapshot;
  if(!i||!r||!n||!validHarvestExhaustionResourceIdentityV1(plan,proof)||!validModeledHarvestExhaustionV1(proof,plan.scope,plan.program_fact_id,now)||!same(r.scope,plan.scope)||r.program_fact_id!==plan.program_fact_id||r.source_ref!==i.resource_source_ref||n.source_ref!==i.native_harvest_resource_source_ref||digest(n)!==i.native_harvest_resource_snapshot_sha256||'native_harvest_resource_snapshot' in n)return false;
  const valid=(s:Omit<AutonomousSimulatedResourceSnapshotV1,'native_harvest_resource_snapshot'>)=>same(s.scope,plan.scope)&&s.program_fact_id===plan.program_fact_id&&s.evidence_class==='TEST_ONLY'&&s.source_lane==='SIMULATED_DEV_ONLY'&&s.actual_quantity===null&&s.physical_execution===false&&s.action_authority===false&&Number.isSafeInteger(s.observed_at_ms)&&s.observed_at_ms<=now&&Number.isSafeInteger(s.valid_until_ms)&&now<s.valid_until_ms&&s.valid_until_ms<=proof.valid_until_ms&&Array.isArray(s.rows)&&s.rows.length<=128&&new Set(s.rows.map(z=>z.candidate_id)).size===s.rows.length;
  if(!valid(r)||!valid(n)||r.observed_at_ms<n.observed_at_ms||r.valid_until_ms>n.valid_until_ms||n.rows.length!==1)return false;
  const z=r.rows.filter(z=>z.candidate_id==='TEST_ONLY_HARVEST_WORK'),row=n.rows[0];
  if(z.length!==1||digest(row)!==digest(z[0])||row.candidate_id!=='TEST_ONLY_HARVEST_WORK'||row.resource_ref!==proof.world_ref||row.available_quantity!==0||row.quantity_unit!=='KG_HARVEST_CAPACITY'||row.duration_ms!==null||row.windows.length||r.rows.filter(x=>x.resource_ref===row.resource_ref).length!==1)return false;
  return plan.lines.length>0&&plan.lines.every(l=>l.status==='NO_WORK_NEEDED'&&l.required_quantity===0&&l.action_authority===false)&&r.rows.every(z=>{const l=plan.lines.filter(l=>l.candidate_id===z.candidate_id);return l.length===1&&l[0].quantity_unit===z.quantity_unit&&l[0].resource_ref===z.resource_ref&&id(z.resource_ref)&&(z.available_quantity===null||sane(z.available_quantity))&&(z.duration_ms===null||Number.isSafeInteger(z.duration_ms)&&z.duration_ms>0)&&Array.isArray(z.windows)&&z.windows.every(validWindow);});
 }catch{return false;}
}
function currentResources(x:Input,ids:Map<string,Unit>){
 const r=x.resources,n=x.now_ms;
 if(!r||r.evidence_class!=='TEST_ONLY'||r.source_lane!=='SIMULATED_DEV_ONLY'||r.actual_quantity!==null||r.physical_execution!==false||r.action_authority!==false||
   !same(x.scope,r.scope)||r.program_fact_id!==x.program_fact_id||!id(r.source_ref)||!Number.isSafeInteger(r.observed_at_ms)||!Number.isSafeInteger(r.valid_until_ms)||r.observed_at_ms>n||r.valid_until_ms<=n||
   !Array.isArray(r.rows)||r.rows.length>128||new Set(r.rows.map(z=>z.candidate_id)).size!==r.rows.length)return null;
 if(!r.rows.every(z=>ids.get(z.candidate_id)===z.quantity_unit&&id(z.resource_ref)&&['SEEDS','M3_GROSS','KG_PRODUCT','KG_HARVEST_CAPACITY'].includes(z.quantity_unit)&&
   (z.available_quantity===null||sane(z.available_quantity))&&(z.duration_ms===null||Number.isSafeInteger(z.duration_ms)&&z.duration_ms>0)&&Array.isArray(z.windows)&&z.windows.length<=64&&z.windows.every(validWindow)))return null;
 for(const z of r.rows)if(r.rows.some(y=>y.resource_ref===z.resource_ref&&(y.quantity_unit!==z.quantity_unit||y.available_quantity!==z.available_quantity)))return null;
 return r;
}
function sowingWindows(x:Input):Array<Window&{ref:string;logical?:true}>{
 const r=x.preview.sowing_window_reference as Record<string,any>|null,from=instant(x.season_start),to=instant(x.season_end);
 if(!r||r.status!=='REFERENCE_CANDIDATE'||r.sowing_readiness!=='CONDITIONAL_WINDOW_AVAILABLE'||r.test_only!==true||r.production_eligible!==false||r.action_authority!==false||
  r.program_fact_id!==x.program_fact_id||r.season_id!==x.scope.season_id||!keys.slice(0,4).every(k=>r.scope?.[k]===x.scope[k])||from===null||to===null||
  !Array.isArray(r.candidate_windows)||r.candidate_windows.length>64)return [];
 return r.candidate_windows.flatMap((w:any)=>{
  const a=instant(w?.start),b=instant(w?.end);
  const m=w?.model_calendar_reference;
  const day=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
  // The existing authorized science evaluator may explicitly bind its
  // logical season to a separate actual wall-clock model window. No actual
  // expiry or resource availability check is changed. Legacy windows
  // remain bounded by the original real calendar dates.
  const seasonOkay=m===undefined?a!==null&&b!==null&&a>=from&&b<=to+86400000:
   m&&m.semantics==='INDEPENDENT_LOGICAL_MODEL_SEASON_NOT_WALL_CLOCK_V1'&&m.test_only===true&&m.production_hold===true&&m.action_authority===false&&m.physical_execution===false&&w.evidence_kind==='ISOLATED_FIXTURE'&&depHash(m.model_calendar_sha256)&&day(m.modeled_day)&&day(m.season_start_date)&&day(m.season_end_date)&&Date.parse(m.season_start_date)===from&&Date.parse(m.season_end_date)===to&&m.modeled_day>=m.season_start_date&&m.modeled_day<=m.season_end_date;
  return a!==null&&b!==null&&seasonOkay&&a<b&&b>x.now_ms&&w.status==='CONDITIONAL_REFERENCE_WINDOW'&&id(w.condition_fact_id)?
   [{start_ms:a,end_ms:b,ref:w.condition_fact_id,...(m!==undefined?{logical:true as const}:{})}]:[];
 }).sort((a,b)=>a.start_ms-b.start_ms||a.end_ms-b.end_ms||a.ref.localeCompare(b.ref));
}
// A changed reading which leaves requirement, constraint and arrangement
// identical updates provenance/display, not the proposed plan revision.
const semanticLine=(l:Line)=>({...l,science_window_ref:null,resource_available_quantity:null,...(l.future_sowing_forecast_only?{future_sowing_forecast_only:{native_resource_source_ref:l.future_sowing_forecast_only.native_resource_source_ref,native_resource_snapshot_sha256:null}}:{})});
export function projectManagerAutonomousSeasonPlanV1(x:Input,previous?:AutonomousSeasonPlanReviewV1|null):AutonomousSeasonPlanReviewV1{
 if(!same(x.scope,x.scope)||!id(x.program_fact_id)||!id(x.crop_code)||!Number.isSafeInteger(x.now_ms))throw Error('AUTONOMOUS_SEASON_PLAN_SCOPE_INVALID');
 const previewTime=instant(x.preview.decision_time);
 const baseline=managerSeasonalScienceBaselineV1({program_fact_id:x.program_fact_id,season_id:x.scope.season_id,crop_code:x.crop_code,planned_area_ha:x.planned_area_ha,season_start:x.season_start,season_end:x.season_end,preview:previewTime!==null&&previewTime<=x.now_ms?x.preview:{...x.preview,status:'SOURCE_NOT_CURRENT'}});
 const candidates=baseline.phases.flatMap(p=>p.steps.flatMap(s=>s.candidates.map(c=>({phase:p.phase,c}))));
 const supplied=x.engineering_qualifications??[];
 const engineering=supplied.filter(q=>q&&supplied.filter(a=>a?.candidate_id===q.candidate_id).length===1&&validEngineeringWorkQualificationV1(q,x.scope,x.program_fact_id,x.now_ms));
 const modeledTop=engineering.some(validModeledNTopQualificationV1);
 // The native controller owns the verified same-consent receipt/effect
 // callback. Settlement only removes completed reference demand; it never
 // qualifies a scientific measure, device or new work.
 const settled=['N_BASE_REFERENCE','SOWING_REFERENCE','P_BASE_REFERENCE'].filter(id=>x.settled_candidate_ids?.includes(id));
 const displayOnly=(id:string)=>settled.includes(id)||modeledTop&&id==='N_TOP_REFERENCE';
 const ids=new Map<string,Unit>(candidates.map(z=>[z.c.candidate_id,z.c.quantity_unit]));
 for(const q of engineering)ids.set(q.candidate_id,q.quantity_unit);
 const exhaustion=validModeledHarvestExhaustionV1(x.harvest_exhaustion,x.scope,x.program_fact_id,x.now_ms)&&!supplied.some(q=>q?.candidate_id==='TEST_ONLY_HARVEST_WORK')?x.harvest_exhaustion:null;
 if(exhaustion)ids.set('TEST_ONLY_HARVEST_WORK','KG_HARVEST_CAPACITY');
 const refs=currentResources(x,ids),rows=refs?.rows??[];
 // In mixed plans, prove the native zero harvest row independently from
 // the complete current resource identity. Never rewrite the native ref
 // as the composite ref, or silently discard other current work/resources.
 const zeroHarvestRow=(r:ResourceRow)=>r.candidate_id==='TEST_ONLY_HARVEST_WORK'&&r.resource_ref===exhaustion?.world_ref&&r.quantity_unit==='KG_HARVEST_CAPACITY'&&r.available_quantity===0&&r.duration_ms===null&&!r.windows.length;
 let harvest_exhaustion_resource_identity:HarvestExhaustionResourceIdentityV1|undefined;
 let exhaustedRow:ResourceRow|null=null;
 if(exhaustion&&refs&&refs.valid_until_ms<=exhaustion.valid_until_ms){
  const z=rows.filter(zeroHarvestRow),native=refs.native_harvest_resource_snapshot;
  if(z.length===1&&rows.filter(r=>r.resource_ref===z[0].resource_ref).length===1){
   if(refs.source_ref===exhaustion.resource_source_ref&&rows.length===1&&native===undefined)exhaustedRow=z[0];
   else if(refs.source_ref!==exhaustion.resource_source_ref&&native&&!('native_harvest_resource_snapshot' in native)){
    const n=currentResources({...x,resources:native},new Map([['TEST_ONLY_HARVEST_WORK','KG_HARVEST_CAPACITY']]));
    if(n&&n.source_ref===exhaustion.resource_source_ref&&n.rows.length===1&&zeroHarvestRow(n.rows[0])&&digest(n.rows[0])===digest(z[0])&&n.observed_at_ms<=refs.observed_at_ms&&n.valid_until_ms<=exhaustion.valid_until_ms&&refs.valid_until_ms<=n.valid_until_ms){
     exhaustedRow=z[0];harvest_exhaustion_resource_identity={resource_source_ref:refs.source_ref,native_harvest_resource_source_ref:n.source_ref,native_harvest_resource_snapshot_sha256:digest(n)};
    }
   }
  }
 }
 const exhausted=exhaustedRow?exhaustion:null;
 const prior=previous&&same(previous.scope,x.scope)&&previous.program_fact_id===x.program_fact_id&&previous.test_only&&previous.action_authority===false&&previous.production_hold===true&&previous.physical_execution===false&&Number.isSafeInteger(previous.revision)&&previous.revision>0&&Array.isArray(previous.lines)?previous:null;
 const sourceDeps=Array.isArray(x.preview.work_dependency_references)?x.preview.work_dependency_references as AutonomousWorkDependencyReferenceV1[]:[];
 const workDependencies:AutonomousWorkDependencyReferenceV1[]=sourceDeps.filter(d=>{try{const {content_sha256,...body}=d,c=candidates.find(z=>z.c.candidate_id===d.candidate_id)?.c;return !!c&&sourceDeps.filter(z=>z?.candidate_id===d.candidate_id).length===1&&same(d.scope,x.scope)&&d.program_fact_id===x.program_fact_id&&d.anchor_candidate_id==='SOWING_REFERENCE'&&d.source_science_sha256===baseline.input_sha256&&depHash(d.source_result_sha256)&&depHash(d.aggregate_result_sha256)&&d.measure_sha256===digest(c.measure)&&content_sha256===digest(body)&&instant(d.decision_cutoff)!==null&&Date.parse(d.decision_cutoff)<=x.now_ms&&d.semantics==='SCIENCE_WORK_DEPENDENCY_REFERENCE_NOT_EXECUTION'&&d.test_only===true&&d.action_authority===false&&d.physical_execution===false&&(d.relation==='UNKNOWN'||d.relation===dependencyRelation(d.timing,d.placement));}catch{return false;}});
 const sw=sowingWindows(x);
 // Separate current observed release over an exact retained original arrangement.
 // This is a reference, not authority; original paired claim/proof still required.
 const coupled=(()=>{try{
  const v=x.current_coupled_sowing_release;if(!v||!refs)return null;
  const r=v.reference,{reference_sha256,...body}=r,old=v.prior_plan;
  const sl=old.lines.filter(l=>l.candidate_id==='SOWING_REFERENCE'),pl=old.lines.filter(l=>l.candidate_id==='P_BASE_REFERENCE'),s=sl[0],p=pl[0];
  const cs=candidates.filter(z=>z.c.candidate_id==='SOWING_REFERENCE'),cp=candidates.filter(z=>z.c.candidate_id==='P_BASE_REFERENCE'),sd=cs[0]?.c,pd=cp[0]?.c;
  const sr=rows.filter(z=>z.candidate_id==='SOWING_REFERENCE'),pr=rows.filter(z=>z.candidate_id==='P_BASE_REFERENCE'),a=sr[0],b=pr[0];
  const dep=workDependencies.filter(z=>z.candidate_id==='P_BASE_REFERENCE'),w=r.window;
  if(!depHash(reference_sha256)||digest(body)!==reference_sha256||!depHash(v.prior_checkpoint_sha256)||!depHash(v.current_evaluator_result_sha256)||!Number.isSafeInteger(v.prior_checkpoint_revision)||v.prior_checkpoint_revision<1||!same(r.scope,x.scope)||r.program_fact_id!==x.program_fact_id||r.scope.program_fact_id!==x.program_fact_id||!same(old.scope,x.scope)||old.program_fact_id!==x.program_fact_id||old.semantic_sha256!==r.prior_plan_semantic_sha256||old.status!=='REFERENCE_ARRANGEMENT'||old.test_only!==true||old.action_authority!==false||old.physical_execution!==false||r.test_only!==true||r.production_hold!==true||r.real_method_qualification!==false||r.scientific_qualification!=='NOT_ESTABLISHED'||r.action_authority!==false||r.physical_execution!==false||r.semantics!=='INDEPENDENT_CURRENT_COUPLED_MODEL_REFERENCE_NOT_WORK_OR_REAL_QUALIFICATION'||r.other_prerequisites!=='NO_UNRESOLVED_REQUIRED_PRE_SOWING_CONDITIONS_EXCEPT_EXACT_CURRENT_COUPLED_SIDE_BAND_P')return null;
  if(sl.length!==1||pl.length!==1||cs.length!==1||cp.length!==1||sr.length!==1||pr.length!==1||dep.length!==1||s.status!=='CONDITIONAL_SCHEDULE_REFERENCE'||!s.proposed_window||!validWindow(w)||w.start_ms<s.proposed_window.start_ms||w.end_ms>s.proposed_window.end_ms||w.start_ms>x.now_ms||w.end_ms<=x.now_ms||w.end_ms>r.valid_until_ms||w.end_ms>refs.valid_until_ms||r.resource_source_ref!==refs.source_ref||r.sowing_candidate_id!=='SOWING_REFERENCE'||r.p_candidate_id!=='P_BASE_REFERENCE'||r.sowing_quantity_unit!=='SEEDS'||r.p_quantity_unit!=='KG_PRODUCT'||!Number.isSafeInteger(r.sowing_quantity)||!positive(r.sowing_quantity)||!positive(r.p_quantity)||s.required_quantity!==r.sowing_quantity||sd.total_reference_quantity!==r.sowing_quantity||p.required_quantity!==r.p_quantity||pd.total_reference_quantity!==r.p_quantity||digest(s.measure)!==digest(r.sowing_measure)||digest({...sd.measure,condition:(r.sowing_measure as any).condition})!==digest(r.sowing_measure)||digest(pd.measure)!==digest(r.p_measure)||digest(p.measure)!==digest(r.p_measure)||dep[0].relation!=='SAME_OPERATION'||dep[0].source_result_sha256!==r.p_source_result_sha256)return null;
  if(a.resource_ref!==r.seed_resource_ref||b.resource_ref!==r.p_resource_ref||a.resource_ref===b.resource_ref||!sane(a.available_quantity)||a.available_quantity<r.sowing_quantity||!sane(b.available_quantity)||b.available_quantity<r.p_quantity||!Number.isSafeInteger(a.duration_ms)||!Number.isSafeInteger(b.duration_ms)||!Number.isSafeInteger(r.minimum_joint_execution_budget_ms)||r.minimum_joint_execution_budget_ms>Math.min(a.duration_ms!,b.duration_ms!)||r.minimum_joint_execution_budget_ms<=r.minimum_joint_device_run_ms||x.now_ms+r.minimum_joint_execution_budget_ms>=w.end_ms||!a.windows.some(z=>z.start_ms<=w.start_ms&&z.end_ms>=w.end_ms)||!b.windows.some(z=>z.start_ms<=w.start_ms&&z.end_ms>=w.end_ms))return null;
  return {reference_sha256,window:structuredClone(w),measure:structuredClone(r.sowing_measure),prior_checkpoint_revision:v.prior_checkpoint_revision,prior_checkpoint_sha256:v.prior_checkpoint_sha256,current_evaluator_result_sha256:v.current_evaluator_result_sha256,minimum_joint_execution_budget_ms:r.minimum_joint_execution_budget_ms,source_event_ref:r.source_event_ref};
 }catch{return null;}})();
 const nr=x.preview.nutrient_timing_reference as Record<string,any>|null;
 const nutrientCutoff=instant(nr?.decision_cutoff);
 const preSowingN=nr?.status==='REFERENCE_N_BUDGET'&&nr.candidate_id==='N_BASE_REFERENCE'&&nr.timing==='AT_SOWING_BROADCAST_REFERENCE'&&nr.test_only===true&&nr.production_eligible===false&&nr.action_authority===false&&nr.program_fact_id===x.program_fact_id&&nr.season_id===x.scope.season_id&&keys.slice(0,4).every(k=>nr.scope?.[k]===x.scope[k])&&nutrientCutoff!==null&&nutrientCutoff<=x.now_ms;

 // Resource sharing is NOT an automatic priority decision. If the same
 // stock cannot cover all distinct scientific reference measures, defer all
 // relevant conflicting measures; never count the same stock for each.
 const conflicting=new Set<string>();
 for(const row of rows){
  if(row.available_quantity===null)continue;
  const peers=rows.filter(z=>z.resource_ref===row.resource_ref&&!displayOnly(z.candidate_id));
  const q=peers.map(z=>candidates.find(k=>k.c.candidate_id===z.candidate_id)?.c.total_reference_quantity??engineering.find(k=>k.candidate_id===z.candidate_id)?.quantity);
  if(peers.length>1&&(q.some(v=>v===null||v===undefined||!sane(v))||(q as number[]).reduce((a,b)=>a+b,0)>row.available_quantity))
    for(const z of peers)conflicting.add(z.candidate_id);
 }
 const lines=candidates.map(({phase,c}):Line=>{
  const row=rows.find(z=>z.candidate_id===c.candidate_id&&z.quantity_unit===c.quantity_unit),q=c.total_reference_quantity;
  const available=row?.available_quantity??null;
  const shortage=q!==null&&available!==null?Math.max(0,q-available):null;
  const l={candidate_id:c.candidate_id,phase,measure:c.measure,required_quantity:q,quantity_unit:c.quantity_unit,resource_ref:row?.resource_ref??null,resource_available_quantity:available,shortfall_quantity:shortage,proposed_window:null as Window|null,science_window_ref:null as string|null,action_authority:false as const};
  const result=(status:Line['status'],reason:string):Line=>({...l,status,reason});
  if(q===0)return result('NO_WORK_NEEDED','ZERO_REFERENCE_QUANTITY_NO_WORK');
  if(!positive(q))return result('AWAIT_QUANTITY','EXACT_SCIENTIFIC_MEASURE_QUANTITY_NOT_ESTABLISHED');
  if(!row||available===null)return result('AWAIT_RESOURCE','CURRENT_SCOPED_RESOURCE_QUANTITY_NOT_ESTABLISHED');
  if(shortage!==null&&shortage>0)return result('HOLD_SHORTFALL','SIMULATED_RESOURCE_INSUFFICIENT');
  if(conflicting.has(c.candidate_id))return result('HOLD_SHARED_RESOURCE_CONFLICT','SHARED_SIMULATED_RESOURCE_REQUIRES_ALLOCATION');
  if(c.candidate_id==='SOWING_REFERENCE'&&coupled)return {...l,measure:coupled.measure,status:'CONDITIONAL_SCHEDULE_REFERENCE',reason:'CURRENT_OBSERVED_COUPLED_SOWING_REFERENCE_NOT_EXECUTION',proposed_window:coupled.window,science_window_ref:coupled.reference_sha256,current_coupled_sowing_release:{prior_checkpoint_revision:coupled.prior_checkpoint_revision,prior_checkpoint_sha256:coupled.prior_checkpoint_sha256,current_evaluator_result_sha256:coupled.current_evaluator_result_sha256,reference_sha256:coupled.reference_sha256,minimum_joint_execution_budget_ms:coupled.minimum_joint_execution_budget_ms,source_event_ref:coupled.source_event_ref}};
  // Only sowing currently exposes independently supported, scoped dated
  // candidate windows. A phase label, review deadline or null dose does not
  // authorize inventing the timing of a fertilization or irrigation task.
  // A base N timing reference may share the *current scientific
  // sowing window*, never a generic phase label or invented date.
  const dependency=workDependencies.find(d=>d.candidate_id===c.candidate_id);
  if(dependency){
   const band=x.modeled_spring_band_n;
   if(dependency.relation==='BEFORE'&&dependency.candidate_id==='N_BASE_REFERENCE'&&validModeledSpringBandNQualificationV1(band,x.scope,x.program_fact_id,x.now_ms)&&band.dependency_sha256===dependency.content_sha256&&band.source_science_sha256===baseline.input_sha256&&band.measure_sha256===digest(c.measure)&&band.quantity===q&&band.resource_ref===row.resource_ref&&band.resource_source_ref===refs!.source_ref&&row.duration_ms!==null&&row.duration_ms>band.minimum_execution_budget_ms){
    const old=prior?.lines.find(z=>z.candidate_id===c.candidate_id&&z.modeled_spring_band_n?.content_sha256===band.content_sha256)?.proposed_window;
    const window=old&&old.start_ms<=x.now_ms&&old.end_ms-x.now_ms>band.minimum_execution_budget_ms&&old.end_ms-old.start_ms===row.duration_ms&&old.end_ms<=refs!.valid_until_ms&&old.start_ms>=band.window.start_ms&&old.end_ms<=band.window.end_ms&&row.windows.some(w=>w.start_ms<=old.start_ms&&w.end_ms>=old.end_ms)?old:row.windows.map(w=>({start_ms:Math.max(w.start_ms,band.window.start_ms,x.now_ms),end_ms:Math.min(w.end_ms,band.window.end_ms,refs!.valid_until_ms,band.valid_until_ms)})).filter(w=>w.end_ms-w.start_ms>=row.duration_ms!).map(w=>({start_ms:w.start_ms,end_ms:w.start_ms+row.duration_ms!}))[0];
    if(window)return {...l,modeled_spring_band_n:structuredClone(band),status:'CONDITIONAL_SCHEDULE_REFERENCE',reason:'INDEPENDENT_MODEL_SPRING_BAND_N_REFERENCE_NOT_REAL_QUALIFICATION',proposed_window:window,science_window_ref:band.content_sha256};
   }
   return result('AWAIT_SCIENCE_WINDOW',dependency.relation==='SAME_OPERATION'?'COUPLED_OPERATION_CAPABILITY_NOT_ESTABLISHED':dependency.relation==='UNKNOWN'?'CURRENT_WORK_DEPENDENCY_NOT_ESTABLISHED':'INDEPENDENT_PLACEMENT_WORK_CAPABILITY_NOT_ESTABLISHED');
  }
  const timed=(c.measure.kind==='SOWING'||c.candidate_id==='N_BASE_REFERENCE'&&c.measure.kind==='BASE_FERTILIZATION'&&preSowingN);
  if(!timed||!sw.length||row.duration_ms===null)return result('AWAIT_SCIENCE_WINDOW','APPLICABLE_WORK_WINDOW_OR_DURATION_NOT_ESTABLISHED');
  const old=prior?.lines.find(z=>z.candidate_id===c.candidate_id),oldw=old?.proposed_window;
  if(oldw&&oldw.end_ms>x.now_ms&&oldw.end_ms-oldw.start_ms===row.duration_ms&&oldw.end_ms<=refs!.valid_until_ms&&row.windows.some(w=>w.start_ms<=oldw.start_ms&&oldw.end_ms<=w.end_ms)){const source=sw.find(w=>w.start_ms<=oldw.start_ms&&oldw.end_ms<=w.end_ms);if(source)return {...l,status:'CONDITIONAL_SCHEDULE_REFERENCE',reason:'EARLIEST_SUPPORTED_CONDITIONAL_WINDOW_NOT_RESERVATION',proposed_window:oldw,science_window_ref:source.ref};}
  const feasible=sw.flatMap(s=>row.windows.flatMap(w=>{
   const start=Math.max(s.start_ms,w.start_ms,x.now_ms),end=Math.min(s.end_ms,w.end_ms,refs!.valid_until_ms);
   return end-start>=row.duration_ms!?[{start_ms:start,end_ms:start+row.duration_ms!,ref:s.ref}]:[];
  })).sort((a,b)=>a.start_ms-b.start_ms||a.ref.localeCompare(b.ref));
  if(!feasible.length){
   // One independently supported future seed window must not disappear
   // merely because another, present-time resource expires before it.
   // This is a historical arrangement reference only, never an executable
   // slot. The current coupled release must independently re-evaluate all
   // science, both native resources and execution-time budget.
   const n=refs!.native_sowing_resource_snapshot;
   if(c.candidate_id==='SOWING_REFERENCE'&&n&&n.source_ref!==refs!.source_ref&&n.rows.length===1&&n.observed_at_ms<=refs!.observed_at_ms&&n.valid_until_ms>refs!.valid_until_ms&&currentResources({...x,resources:n},new Map([['SOWING_REFERENCE','SEEDS']]))&&digest(n.rows[0])===digest(row)&&!('native_sowing_resource_snapshot' in n)&&!('native_harvest_resource_snapshot' in n)){
    const future=sw.filter(s=>s.logical===true).flatMap(s=>row.windows.flatMap(w=>{
     const start=Math.max(s.start_ms,w.start_ms),end=Math.min(s.end_ms,w.end_ms,n.valid_until_ms);
     return start>x.now_ms&&start+row.duration_ms!>refs!.valid_until_ms&&end-start>=row.duration_ms!?[{start_ms:start,end_ms:start+row.duration_ms!,ref:s.ref}]:[];
    })).sort((a,b)=>a.start_ms-b.start_ms||a.ref.localeCompare(b.ref))[0];
    if(future)return {...l,status:'CONDITIONAL_SCHEDULE_REFERENCE',reason:'INDEPENDENT_FUTURE_SOWING_FORECAST_REFERENCE_ONLY_NOT_EXECUTION',proposed_window:{start_ms:future.start_ms,end_ms:future.end_ms},science_window_ref:future.ref,future_sowing_forecast_only:{native_resource_source_ref:n.source_ref,native_resource_snapshot_sha256:digest(n)}};
   }
   return result('HOLD_RESOURCE_WINDOW','NO_OVERLAP_IN_CURRENT_SCIENCE_AND_SIMULATED_RESOURCE_WINDOW');
  }
  const first=feasible[0];return {...l,status:'CONDITIONAL_SCHEDULE_REFERENCE',reason:'EARLIEST_SUPPORTED_CONDITIONAL_WINDOW_NOT_RESERVATION',proposed_window:{start_ms:first.start_ms,end_ms:first.end_ms},science_window_ref:first.ref};
 });
 // Keep missing/withdrawn qualification absent. No change to any ordinary
 // agricultural candidate and no native work draft for this engineering lane.
 for(const q of engineering){
  const row=rows.find(r=>r.candidate_id===q.candidate_id),available=row?.available_quantity??null;
  const line:Line={candidate_id:q.candidate_id,phase:q.kind==='HARVEST_SIMULATION'?'HARVEST':'CROP_MANAGEMENT',measure:{kind:q.kind,area_ha:null,condition:q.qualification},engineering_qualification:structuredClone(q),required_quantity:q.quantity,quantity_unit:q.quantity_unit,resource_ref:row?.resource_ref??null,resource_available_quantity:available,shortfall_quantity:available===null?null:Math.max(0,q.quantity-available),status:'AWAIT_RESOURCE',reason:'CURRENT_SCOPED_RESOURCE_QUANTITY_NOT_ESTABLISHED',proposed_window:null,science_window_ref:null,action_authority:false};
  if(row&&available!==null){
   if(validModeledNTopQualificationV1(q)&&(!positive(row.simulated_throughput_kg_h)||row.duration_ms===null||q.quantity>row.simulated_throughput_kg_h*row.duration_ms/3600000)){line.status='HOLD_RESOURCE_WINDOW';line.reason='MODELED_N_TOP_THROUGHPUT_NOT_ESTABLISHED';}
   else if(available<q.quantity){line.status='HOLD_SHORTFALL';line.reason='SIMULATED_RESOURCE_INSUFFICIENT';}
   else if(conflicting.has(q.candidate_id)){line.status='HOLD_SHARED_RESOURCE_CONFLICT';line.reason='SHARED_SIMULATED_RESOURCE_REQUIRES_ALLOCATION';}
   else{
    const w=row.duration_ms===null?undefined:row.windows.map(w=>({start_ms:Math.max(x.now_ms,w.start_ms,q.window.start_ms),end_ms:Math.min(w.end_ms,q.window.end_ms,q.valid_until_ms,refs!.valid_until_ms)})).filter(w=>w.end_ms-w.start_ms>=row.duration_ms!).sort((a,b)=>a.start_ms-b.start_ms)[0];
    if(w){line.status='CONDITIONAL_SCHEDULE_REFERENCE';line.reason='ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC';line.proposed_window={start_ms:w.start_ms,end_ms:w.start_ms+row.duration_ms!};line.science_window_ref=q.contract_sha256;}
    else{line.status='HOLD_RESOURCE_WINDOW';line.reason='NO_OVERLAP_IN_CURRENT_ENGINEERING_AND_SIMULATED_RESOURCE_WINDOW';}
   }
  }
  lines.push(line);
 }
 if(exhausted&&exhaustedRow)lines.push({candidate_id:'TEST_ONLY_HARVEST_WORK',phase:'HARVEST',measure:{kind:'HARVEST_SIMULATION',area_ha:null,condition:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC'},required_quantity:0,quantity_unit:'KG_HARVEST_CAPACITY',resource_ref:exhaustedRow.resource_ref,resource_available_quantity:0,shortfall_quantity:0,status:'NO_WORK_NEEDED',reason:'INDEPENDENT_MODELED_HARVEST_STOCK_EXHAUSTED_NOT_AGRONOMIC',proposed_window:null,science_window_ref:null,action_authority:false});
 const status=engineering.length||exhausted?'REFERENCE_ARRANGEMENT':baseline.status==='SOURCE_NOT_CURRENT'?'SCIENCE_NOT_CURRENT':!lines.length?'AWAITING_APPLICABLE_SCIENCE':'REFERENCE_ARRANGEMENT';
 const resource_status=refs?'SIMULATED_RESOURCE_REFERENCE_CURRENT':'RESOURCE_UNKNOWN';
 const fingerprint=digest({scope:x.scope,program_fact_id:x.program_fact_id,status,resource_status,...(exhausted?{harvest_exhaustion_sha256:exhausted.content_sha256}:{}),...(harvest_exhaustion_resource_identity?{harvest_exhaustion_resource_identity}:{}),...(settled.length?{settled_candidate_ids:settled}:{}),...(workDependencies.length?{work_dependencies:workDependencies.map(d=>[d.candidate_id,d.anchor_candidate_id,d.relation,d.timing,d.placement])}:{}),lines:lines.map(semanticLine)});
 const changes:AutonomousSeasonPlanReviewV1['changes']=[];
 for(const l of lines){const old=prior?.lines.find(v=>v.candidate_id===l.candidate_id);
  if(!old)changes.push({candidate_id:l.candidate_id,kind:'ADDED'});
  else if(digest(semanticLine(old))!==digest(semanticLine(l)))changes.push({candidate_id:l.candidate_id,kind:'UPDATED'});}
 for(const l of prior?.lines??[])if(!lines.some(x=>x.candidate_id===l.candidate_id))changes.push({candidate_id:l.candidate_id,kind:'REMOVED'});
 return {scope:structuredClone(x.scope),program_fact_id:x.program_fact_id,status,revision:prior?prior.revision+(prior.semantic_sha256===fingerprint?0:1):1,semantic_sha256:fingerprint,...(exhausted?{harvest_exhaustion:exhausted}:{}),...(harvest_exhaustion_resource_identity?{harvest_exhaustion_resource_identity}:{}),...(settled.length?{settled_candidate_ids:settled}:{}),...(workDependencies.length?{work_dependency_references:workDependencies}:{}),source_science_sha256:engineering.length||exhausted?digest({reference:baseline.input_sha256,engineering:engineering.map(q=>q.contract_sha256),...(exhausted?{model_exhaustion:exhausted.content_sha256}:{})}):baseline.input_sha256,resource_source_ref:refs?.source_ref??null,lines,changes,resource_status,optimization_status:'NO_COMPARABLE_SCIENTIFIC_YIELD_COST_OUTCOMES',test_only:true,production_hold:true,physical_execution:false,action_authority:false};
}
