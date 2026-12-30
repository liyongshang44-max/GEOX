// Strict TEST_ONLY modeled operation qualification. The original CBGV
// evaluator and N_TOP review remain unchanged and retain all no-authority
// fields. Only a separately admitted synthetic world with an independently
// retained current phenotype interval can support model-only work. No
// real Nmin method equivalence, no actual application recommendation.
import {digest} from '../field/soil_csv_p2_v1.js';
import {GEOX_CBGV_MAIZE_N_2026_SOURCE_REVIEW_V1 as source} from '../agronomy/nl-maize-n-method-profiles-v1.mjs';
import {projectSimulatedNTopReviewSlotV1,type SimulatedNTopReviewInputV1} from './manager_simulated_n_top_review_slot_v1.js';
import {type EngineeringWorkQualificationV1,validEngineeringWorkQualificationV1} from './manager_autonomous_season_plan_v1.js';
import {validateSimulatedScenarioHistoryIntegrityV1} from '../../services/manager_simulated_scenario_calendar_v1.js';
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
const safety={...flags,scientific_qualification:'NOT_ESTABLISHED' as const,real_method_qualification:false as const,application_schedule_established:false as const,scientific_timing_established:false as const};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'] as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const hex=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const ms=(x:unknown):x is number=>Number.isSafeInteger(x)&&Number(x)>=0;
const num=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const same=(a:any,b:any)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const sameFull=(a:any,b:any,program:string)=>same(a,b)&&a?.program_fact_id===program&&b?.program_fact_id===program;
const safe=(x:any)=>Object.entries(flags).every(([k,v])=>x?.[k]===v);
const date=(x:unknown):x is string=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const eqRef=(a:any,b:any)=>id(a?.fact_id)&&hex(a?.content_sha256)&&a.fact_id===b?.fact_id&&a.content_sha256===b?.content_sha256;
const win=(w:any)=>ms(w?.start_ms)&&ms(w?.end_ms)&&w.start_ms<w.end_ms;
const hold=(reason:string)=>({...safety,status:'HOLD' as const,reason,qualification:null});
const version='CBGV2026-DIRECT_MODEL_N_TOP_V1';
const nminSemantics='DIRECT_MODELED_MINERAL_N_INVENTORY_NO3_N_PLUS_NH4_N_KG_N_HA';
const phenotypeSemantics='INDEPENDENT_DIRECT_MODELED_LEAF_STAGE_STABLE_NOT_REAL_PHENOLOGY_QUALIFICATION';
type Rec=Record<string,any>;
export type ModeledNTopQualificationV1=EngineeringWorkQualificationV1&{
 model_qualification:'MODEL_N_TOP_WINDOW';real_method_qualification:false;source_event_ref:string;review_sha256:string;
 modeled_day:string;calendar_sha256:string;phenotype_proof_sha256:string;source_pdf_sha256:string;model_work_approval_ref:string;
};
export type ModeledNTopQualificationInputV1={
 review_input:SimulatedNTopReviewInputV1;review:Rec|null;consent:Rec;admission:Rec;nutrition_source:{approval_ref:string;raw_source_approval_ref:string;proof:Rec;sample_support:Rec};phenotype:Rec;wall_now_ms:number;
 assertReviewCurrent:(review:Rec|null,input:SimulatedNTopReviewInputV1)=>boolean;
 assertPhenotypeCurrent:(proof:Rec)=>boolean;assertAdmissionCurrent:(admission:Rec)=>boolean;assertNutritionCurrent:()=>boolean;
};
// Callers must supply the actual retained journal input/result and live
// independent source assertions. "true" flags or content hashes alone do
// not prove custody. This pure projector never issues a grant.
export function projectManagerModeledNTopQualificationV1(x:ModeledNTopQualificationInputV1){
 try{
  const {review_input:i,review:r,consent:c,admission:a,nutrition_source:u,phenotype:p,wall_now_ms:now}=x;
  if(!i||!c||!a||!u||!p||!ms(now)||!ms(i.wall_now_ms)||i.wall_now_ms>now||!ms(i.grant_until_ms)||now>=i.grant_until_ms||
   ![x.assertReviewCurrent,x.assertPhenotypeCurrent,x.assertAdmissionCurrent,x.assertNutritionCurrent].every(f=>typeof f==='function'))
   return hold('MODEL_N_TOP_CURRENT_INPUT_REQUIRED');
  const s=i.scope,program=i.program_fact_id,day=i.as_of_modeled_day,calendar=i.calendar_sha256,full={...s,program_fact_id:program};
  const current=()=>x.assertReviewCurrent(r,i)===true&&x.assertPhenotypeCurrent(p)===true&&x.assertAdmissionCurrent(a)===true&&x.assertNutritionCurrent()===true;
  if(!id(program)||!same(s,s)||!sameFull(c.scope,full,program)||!sameFull(a.scope,full,program)||!sameFull(p.scope,full,program)||
   !date(day)||!hex(calendar)||i.crop_code!=='CORN'||i.calendar?.crop_code!=='CORN'||i.calendar?.program_fact_id!==program||
   !same(i.calendar?.scope,s)||!validateSimulatedScenarioHistoryIntegrityV1(i.calendar,i.timeline)||
   i.timeline.calendar_sha256!==calendar||i.timeline.admissions.at(-1)?.modeled_day!==day||
   !i.timeline.admissions.some(z=>z.kind==='SOWING_RECEIPT')||i.grant_current!==true||!current())return hold('MODEL_N_TOP_SCOPE_OR_SOURCE_NOT_CURRENT');
  if(c.test_only!==true||c.production_hold!==true||c.physical_execution!==false||c.reference_only===true||!id(c.actor_id)||!id(c.approval_ref)||!id(c.owner_ref)||
   !id(c.n_top_work_approval_ref)||!ms(c.valid_until_ms)||now>=c.valid_until_ms||
   !safe(a)||a.schema!=='geox.local-owner-n-top-modeled-work.v1'||a.decision!=='AUTHORIZE_N_TOP_MODELED_WORK_ONLY'||a.status!=='ACTIVE'||
   a.actor_id!==c.actor_id||a.consent_approval_ref!==c.approval_ref||a.approval_ref!==c.n_top_work_approval_ref||
   !id(a.engineering_source_ref)||!id(a.source_approval_ref)||!id(a.science_approval_ref)||
   new Set([c.approval_ref,c.owner_ref,a.approval_ref,a.source_approval_ref,a.science_approval_ref]).size!==5||
   a.source_version!==version||a.source_pdf_sha256!==source.source_original_pdf_sha256||a.source_rights!==source.source_rights||
   a.nmin_semantics!==nminSemantics||a.real_method_qualification!==false||a.scientific_qualification!=='NOT_ESTABLISHED'||
   ['method','method_profile_id','method_profile_sha256','method_crosswalk_status','laboratory_identity_verified','scientific_timing_established','production_eligible'].some(k=>Object.hasOwn(a,k))||
   !ms(a.approved_at_ms)||a.approved_at_ms>now||!ms(a.valid_until_ms)||a.valid_until_ms<=now||
   !num(a.max_quantity)||a.max_quantity<=0||!num(a.max_cost)||!['EUR','CNY'].includes(a.currency))
   return hold('MODEL_N_TOP_INDEPENDENT_WORK_ADMISSION_REQUIRED');
  const limits=Array.isArray(c.work_limits)?c.work_limits.filter((z:any)=>z.candidate_id==='TEST_ONLY_N_TOP_WORK'):[];
  if(limits.length!==1||limits[0].kind!=='TOP_DRESSING_SIMULATION'||limits[0].quantity_unit!=='KG_PRODUCT'||
   limits[0].engineering_source_ref!==a.engineering_source_ref||limits[0].max_quantity!==a.max_quantity||
   limits[0].max_cost!==a.max_cost||limits[0].currency!==a.currency)return hold('MODEL_N_TOP_WORK_LIMIT_NOT_CURRENT');
  // Exact independently retained D28 direct-modeled sample support. Do not
  // claim CBGV laboratory extraction/method equivalence from this record.
  const np=u.proof,ns=u.sample_support,{content_sha256:nsh,...nsb}=ns??{};
  const stage=i.stage,sample=i.sample,credits=i.credits,access=i.access;
  if(!np||!ns||u.approval_ref!==a.science_approval_ref||u.raw_source_approval_ref!==a.source_approval_ref||
   !safe(np)||np.scientific_qualification!=='NOT_ESTABLISHED'||np.program_fact_id!==program||np.calendar_sha256!==calendar||
   !id(np.source_ref)||!hex(np.source_sha256)||!Number.isFinite(Date.parse(np.actual_retained_at))||
   !safe(ns)||ns.source_lane!=='SIMULATED_DEV_ONLY'||!same(ns.scope,s)||ns.program_fact_id!==program||ns.calendar_sha256!==calendar||
   ns.source_ref!==np.source_ref||ns.source_approval_ref!==a.source_approval_ref||!hex(nsh)||digest(nsb)!==nsh||
   ns.semantics!=='INDEPENDENT_TEST_ONLY_N_SAMPLE_SUPPORT'||ns.representative!==true||ns.method!=='DIRECT_MODELED_SOIL_SAMPLE'||
   !ms(ns.approved_at_ms)||ns.approved_at_ms!==Date.parse(np.actual_retained_at)||!ms(ns.valid_until_ms)||ns.valid_until_ms<=now||
   !stage||!sample||!credits||!access)return hold('MODEL_N_TOP_DIRECT_MODEL_SAMPLE_SUPPORT_NOT_CURRENT');
  // Original journal verifies all exact raw stage/sample/access observations.
  // Link the new independent phenotype interval to the SAME admitted stage,
  // not merely a date, maturity label, crop thermal projection or max_age.
  const stages=i.timeline.admissions.filter(z=>z.kind==='OBSERVATION'&&z.source_event_ref===stage.independent_observation_ref&&z.modeled_day===day);
  const samples=i.timeline.admissions.filter(z=>z.kind==='OBSERVATION'&&z.source_event_ref===sample.independent_observation_ref&&z.modeled_day===day);
  if(stages.length!==1||samples.length!==1||samples[0].device_id!==ns.device_id||samples[0].wall_observed_at_ms!==sample.observed_at_ms||
   sample.observed_at_ms<ns.approved_at_ms||stage.independent_observation_ref===sample.independent_observation_ref||
   sample.method!=='DIRECT_MODELED_SOIL_SAMPLE'||sample.analyte!=='NMIN_N'||sample.unit!=='kg_N/ha'||sample.depth_top_cm!==0||sample.depth_bottom_cm!==60||
   !num(sample.distance_from_row_cm)||sample.distance_from_row_cm<15||sample.distance_from_row_cm>20||sample.representative!==true||sample.phase_at_sampling!=='V3_V4'||
   stage.method!=='DIRECT_LEAF_COLLAR_COUNT'||stage.phase!=='V3_V4'||![3,4].includes(stage.leaf_collars)||stage.exceptionally_cold_wet_spring!==true||
   stage.low_mineralization_concern!==true||!num(sample.value)||sample.observed_at_ms>i.wall_now_ms||sample.observed_at_ms>now||
   ![stage,sample,credits,access].every(z=>safe(z)&&same(z.scope,s)&&z.program_fact_id===program&&z.calendar_sha256===calendar&&z.modeled_day===day&&
    ms(z.observed_at_ms)&&z.observed_at_ms<=now&&ms(z.valid_until_ms)&&z.valid_until_ms>now))
   return hold('MODEL_N_TOP_EXACT_CURRENT_STAGE_SAMPLE_OR_CONDITION_REQUIRED');
  const {proof_sha256:ph,...pb}=p,sa=stages[0],rawIds=sa.raw_refs.map(z=>z.split(':')[0]).sort();
  if(!safe(p)||p.source_lane!=='SIMULATED_DEV_ONLY'||p.formal_eligible!==false||!id(p.source_ref)||p.stage_semantics!==phenotypeSemantics||
   !hex(ph)||digest(pb)!==ph||p.calendar_sha256!==calendar||p.modeled_day!==day||p.source_approval_ref!==a.source_approval_ref||
   p.source_event_ref!==sa.source_event_ref||p.stage_admission_sha256!==sa.admission_sha256||p.primary_raw_fact_id!==sa.primary_raw_fact_id||
   p.stage_device_id!==sa.device_id||p.device_bound_at_ms!==sa.device_bound_at_ms||!Array.isArray(p.raw_refs)||digest([...p.raw_refs].sort())!==digest([...sa.raw_refs].sort())||
   p.leaf_collar_count!==stage.leaf_collars||p.actual_observed_at_ms!==sa.wall_observed_at_ms||p.actual_observed_at_ms!==stage.observed_at_ms||
   !Array.isArray(p.raw_fact_ids)||new Set(p.raw_fact_ids).size!==p.raw_fact_ids.length||digest([...p.raw_fact_ids].sort())!==digest(rawIds)||
   !ms(p.actual_retained_at_ms)||p.actual_retained_at_ms<p.actual_observed_at_ms||p.actual_retained_at_ms>now||
   !ms(p.valid_until_ms)||p.valid_until_ms<=now||!ms(p.next_change_not_before_ms)||p.next_change_not_before_ms<=now||
   p.valid_until_ms>p.next_change_not_before_ms)return hold('MODEL_N_TOP_INDEPENDENT_PRE_V6_INTERVAL_NOT_ESTABLISHED');
  const science=i.science,n=science?.results?.nitrogen,{result_sha256:sh,...sb}=science??{}, {result_sha256:nh,...nb}=n??{};
  if(!hex(sh)||digest(sb)!==sh||sh!==i.expected_science_result_sha256||!hex(nh)||digest(nb)!==nh||science.program_fact_id!==program||
   science.season_id!==s.season_id||science.test_only!==true||science.production_eligible!==false||science.action_authority!==false||
   science.scientific_qualification!=='NOT_ESTABLISHED'||n.status!=='REFERENCE_N_BUDGET'||n.program_fact_id!==program||n.season_id!==s.season_id||
   n.source?.id!=='CBGV-MAIZE-N-2024-3.2'||n.source?.version!=='2024/2022-09'||n.action_authority!==false||
   n.scientific_qualification!=='NOT_ESTABLISHED'||n.soil_nmin_kg_n_ha!==sample.value||!eqRef(n.refs?.soil,sample.ref)||!eqRef(n.refs?.stage,stage.ref)||!eqRef(n.refs?.credits,credits.ref))
   return hold('MODEL_N_TOP_ORIGINAL_SCIENCE_NOT_CURRENT');
  // A proved high Nmin is a no-work finding under this specific source rule;
  // a missing/invalid input is HOLD, not a finding of no N requirement.
  if(sample.value>=source.conditional_advice.economic_threshold_nmin_kg_n_ha_exclusive){
   if(n.candidate===null&&Array.isArray(science.candidates)&&!science.candidates.some(z=>z.candidate_id==='N_TOP_REFERENCE')&&current())
    return {...safety,status:'NO_WORK_BY_CBGV_RULE' as const,reason:'MODEL_NMIN_AT_OR_ABOVE_SECOND_APPLICATION_ECONOMIC_THRESHOLD',qualification:null};
   return hold('MODEL_N_TOP_NO_WORK_CONFLICT');
  }
  // Re-run only the existing original reference-slot projector on the
  // retained exact input. This revalidates candidate quantity, raw chronology,
  // credits, stock/overlap and does not create any new agronomic arithmetic.
  const original=projectSimulatedNTopReviewSlotV1(i);
  if(original.status!=='CONDITIONAL_REVIEW_SLOT'||!r||digest(original)!==digest(r)||r.review_sha256!==original.review_sha256||
   r.application_schedule_established!==false||r.science_qualified!==false||r.native_dispatch!==false||r.actual_quantity!==null||
   r.reference_science_sha256!==sh||r.reference_nitrogen_sha256!==nh||r.modeled_day!==day||r.calendar_sha256!==calendar||
   !n.candidate||n.candidate.kind!=='TOPDRESSING'||n.candidate.timing!=='BEFORE_V6_CONDITIONAL_REVIEW'||
   !num(r.reference_quantity)||r.reference_quantity<=0||r.quantity_unit!=='KG_PRODUCT'||r.reference_quantity>a.max_quantity)
   return hold('MODEL_N_TOP_EXACT_REVIEW_OR_QUANTITY_NOT_ESTABLISHED');
  const rows=i.resources?.rows?.filter(z=>z.candidate_id==='N_TOP_REFERENCE')??[],res=rows[0],duration=res?.duration_ms;
  if(rows.length!==1||i.resources.source_ref!==r.resource_source_ref||res.resource_ref!==r.resource_ref||res.quantity_unit!=='KG_PRODUCT'||
   !num(res.available_quantity)||res.available_quantity<r.reference_quantity||!ms(duration)||duration<=0||
   !ms(i.resources.valid_until_ms)||i.resources.valid_until_ms<=now||!win(r.review_slot))return hold('MODEL_N_TOP_FULL_REFERENCE_RESOURCE_NOT_AVAILABLE');
  // Strict model state deadline (not a forecast of actual plant growth). All
  // window endpoints are actual wall-clock transport bounds; the modeled
  // calendar is only a separate scope/provenance label.
  const until=Math.min(c.valid_until_ms,a.valid_until_ms,i.grant_until_ms,ns.valid_until_ms,stage.valid_until_ms,sample.valid_until_ms,credits.valid_until_ms,access.valid_until_ms,
   i.resources.valid_until_ms,p.valid_until_ms,p.next_change_not_before_ms-1);
  if(!ms(until)||until<=now)return hold('MODEL_N_TOP_PRE_V6_WINDOW_EXPIRED');
  const windows=access.windows.flatMap(w=>res.windows.flatMap(v=>{
   if(!win(w)||!win(v)||w.start_ms>r.review_slot.start_ms||v.start_ms>r.review_slot.start_ms||
    w.end_ms<r.review_slot.end_ms||v.end_ms<r.review_slot.end_ms)return [];
   const start=Math.max(i.wall_now_ms,w.start_ms,v.start_ms,p.actual_observed_at_ms),end=Math.min(until,w.end_ms,v.end_ms);
   const earliest=Math.max(now,start);
   return end-earliest>=duration&&earliest+duration<p.next_change_not_before_ms?[{start_ms:start,end_ms:end}]:[];
  })).sort((a,b)=>a.start_ms-b.start_ms||a.end_ms-b.end_ms);
  if(!windows.length||!current())return hold('MODEL_N_TOP_NO_FULL_CURRENT_PRE_V6_WORK_WINDOW');
  const evidence_sha256=digest({scope:full,consent_approval_ref:c.approval_ref,admission:a,
   source_pdf_sha256:source.source_original_pdf_sha256,review_sha256:r.review_sha256,review_input_sha256:digest(i),
   nutrient_source_proof:u.proof,sample_support_sha256:nsh,phenotype_proof_sha256:ph});
  const body:Omit<ModeledNTopQualificationV1,'contract_sha256'>={...flags,scope:s,program_fact_id:program,candidate_id:'TEST_ONLY_N_TOP_WORK',kind:'TOP_DRESSING_SIMULATION',
   quantity:r.reference_quantity,quantity_unit:'KG_PRODUCT',source_ref:a.engineering_source_ref,source_version:version,
   review_ref:'test:ntop-review:'+r.review_sha256,evidence_sha256,approved_at_ms:a.approved_at_ms,valid_until_ms:until,window:windows[0],
   qualification:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC',model_qualification:'MODEL_N_TOP_WINDOW',real_method_qualification:false,
   source_event_ref:sa.source_event_ref,review_sha256:r.review_sha256,modeled_day:day,calendar_sha256:calendar,phenotype_proof_sha256:ph,
   source_pdf_sha256:source.source_original_pdf_sha256,model_work_approval_ref:a.approval_ref};
  const qualification={...body,contract_sha256:digest(body)};
  if(!validEngineeringWorkQualificationV1(qualification,s,program,now)||!current())return hold('MODEL_N_TOP_EXACT_QUALIFICATION_NOT_CURRENT');
  return {...safety,status:'MODEL_N_TOP_QUALIFIED' as const,reason:null,qualification};
 }catch{return hold('MODEL_N_TOP_INVALID_INPUT');}
}
