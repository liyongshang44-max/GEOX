// TEST_ONLY operational review slot, NOT an application schedule/command.
// Current N source and evidence come from independently resolved same-Program
// ports. The existing nitrogen evaluator is the sole source of reference dose.
import {digest} from '../field/soil_csv_p2_v1.js';
import type {AutonomousSeasonPlanReviewV1,AutonomousSimulatedResourceSnapshotV1} from './manager_autonomous_season_plan_v1.js';
import {type ObservedSimulatedMeasureReceiptV1,validateObservedSimulatedMeasureReceiptIntegrityV1} from '../../services/manager_simulated_measure_receipt_v1.js';
import {simulatedScenarioCalendarDigestV1,validateSimulatedScenarioHistoryIntegrityV1,type SimulatedScenarioCalendarV1,type SimulatedScenarioHistoryV1} from '../../services/manager_simulated_scenario_calendar_v1.js';
type Scope=AutonomousSeasonPlanReviewV1['scope'];
type Ref={fact_id:string;content_sha256:string};
type Window={start_ms:number;end_ms:number};
type Flags={test_only:true;production_hold:true;physical_execution:false;action_authority:false};
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
type Evidence=Flags&{scope:Scope;program_fact_id:string;crop_code:'CORN';source_lane:'SIMULATED_DEV_ONLY';observed_at_ms:number;valid_until_ms:number;modeled_day:string;calendar_sha256:string;ref:Ref};
export type SimulatedNTopStageV1=Evidence&{method:'DIRECT_LEAF_COLLAR_COUNT';leaf_collars:3|4;phase:'V3_V4';exceptionally_cold_wet_spring:true;low_mineralization_concern:true;independent_observation_ref:string;observation_unit:'count'};
export type SimulatedNTopSampleV1=Evidence&{method:'DIRECT_MODELED_SOIL_SAMPLE';analyte:'NMIN_N';unit:'kg_N/ha';depth_top_cm:0;depth_bottom_cm:60;distance_from_row_cm:number;representative:true;phase_at_sampling:'V3_V4';value:number;independent_observation_ref:string};
export type SimulatedNCreditEntryV1={source_ref:Ref;modeled_day:string;observed_at_ms:number;kind:'BASE_N'|'OTHER_EFFECTIVE_N';simulated_base_receipt_id:string|null;disposition:'IN_SAMPLE_EXCLUDED'|'POST_SAMPLE_INCLUDED';effective_n_kg_ha:number;verification_ref:Ref};
export type SimulatedNTopCreditLedgerV1=Evidence&{basis:'BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA';complete:true;excludes_sampled_n:true;soil_sample_ref:Ref;other_committed_effective_n_kg_ha:number;residual_n_kg_ha:0;entries:SimulatedNCreditEntryV1[]};
export type SimulatedNTopAccessV1=Evidence&{field_access:'ACCESS_REVIEW_AVAILABLE';weather_access:'WEATHER_REVIEW_AVAILABLE';operation:'N_TOP_REVIEW_ONLY';windows:Window[];field_access_ref:Ref;weather_ref:Ref};
type Science={result_sha256:string;results:Record<string,any>;candidates:any[];program_fact_id:string;season_id:string;test_only:true;production_eligible:false;action_authority:false;scientific_qualification:'NOT_ESTABLISHED';[key:string]:unknown};
export type SimulatedNTopReviewInputV1={scope:Scope;program_fact_id:string;crop_code:'CORN';calendar_sha256:string;calendar:SimulatedScenarioCalendarV1;timeline:SimulatedScenarioHistoryV1;as_of_modeled_day:string;wall_now_ms:number;grant_current:boolean;grant_until_ms:number;
 // Trusted existing CURRENT_REFERENCE_PREVIEW + its exact internally
 // resolved full ScienceReference result; aggregate hash pinned by caller.
 preview:Record<string,unknown>;science:Science;expected_science_result_sha256:string;plan:AutonomousSeasonPlanReviewV1;
 stage:SimulatedNTopStageV1;sample:SimulatedNTopSampleV1;credits:SimulatedNTopCreditLedgerV1;
 previous_base_receipts:ObservedSimulatedMeasureReceiptV1[];access:SimulatedNTopAccessV1;resources:AutonomousSimulatedResourceSnapshotV1};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'] as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const hex=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const same=(a:Scope,b:Scope)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const ms=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
const day=(x:unknown):x is string=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const num=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const ref=(r:Ref)=>id(r?.fact_id)&&hex(r.content_sha256);
const eqRef=(a:Ref,b:Ref)=>ref(a)&&ref(b)&&a.fact_id===b.fact_id&&a.content_sha256===b.content_sha256;
const currentFlags=(x:Flags)=>x?.test_only===true&&x.production_hold===true&&x.physical_execution===false&&x.action_authority===false;
const validWindow=(w:Window)=>ms(w?.start_ms)&&ms(w?.end_ms)&&w.start_ms<w.end_ms;
const scoped=(x:Evidence,i:SimulatedNTopReviewInputV1)=>currentFlags(x)&&same(x.scope,i.scope)&&x.program_fact_id===i.program_fact_id&&x.crop_code==='CORN'&&x.calendar_sha256===i.calendar_sha256&&x.source_lane==='SIMULATED_DEV_ONLY'&&ms(x.observed_at_ms)&&ms(x.valid_until_ms)&&x.observed_at_ms<=i.wall_now_ms&&x.valid_until_ms>i.wall_now_ms&&x.observed_at_ms<x.valid_until_ms&&day(x.modeled_day)&&x.modeled_day<=i.as_of_modeled_day&&ref(x.ref);
const order=(a:{modeled_day:string;observed_at_ms:number},b:{modeled_day:string;observed_at_ms:number})=>a.modeled_day===b.modeled_day?a.observed_at_ms-b.observed_at_ms:a.modeled_day.localeCompare(b.modeled_day);
const halt=(reason:string)=>({status:'HOLD' as const,reason,...flags,application_schedule_established:false as const,review_slot:null,actual_quantity:null,actual_consumption:false as const});
const rounded=(v:number)=>Math.round(v*1e6)/1e6;
export function projectSimulatedNTopReviewSlotV1(i:SimulatedNTopReviewInputV1){
 try{
 const {scope,program_fact_id,science:s,preview:p,plan,stage,sample,credits,access,resources:r,wall_now_ms:now}=i;
 if(!same(scope,scope)||!id(program_fact_id)||i.crop_code!=='CORN'||!hex(i.calendar_sha256)||!day(i.as_of_modeled_day)||!ms(now)||!ms(i.grant_until_ms)||i.grant_until_ms<=now||i.grant_current!==true)return halt('N_TOP_SCOPE_OR_GRANT_NOT_CURRENT');
 if(!same(i.calendar.scope,scope)||i.calendar.program_fact_id!==program_fact_id||i.calendar.crop_code!==i.crop_code||simulatedScenarioCalendarDigestV1(i.calendar)!==i.calendar_sha256||!validateSimulatedScenarioHistoryIntegrityV1(i.calendar,i.timeline)||i.timeline.admissions.some(a=>a.modeled_day>i.as_of_modeled_day||a.wall_observed_at_ms>now))return halt('N_TOP_MODELED_CHRONOLOGY_NOT_ESTABLISHED');
 const observed=(e:Evidence&{independent_observation_ref:string},value:number,unit:string)=>i.timeline.admissions.some(a=>a.source_event_ref===e.independent_observation_ref&&a.modeled_day===e.modeled_day&&a.wall_observed_at_ms===e.observed_at_ms&&a.raw_refs.includes(a.primary_raw_fact_id+':'+digest([value,unit,e.observed_at_ms])));
 const {result_sha256,...body}=s,n=s.results?.nitrogen,{result_sha256:nsha,...nb}=n??{};
 if(!hex(result_sha256)||result_sha256!==i.expected_science_result_sha256||digest(body)!==result_sha256||!hex(nsha)||digest(nb)!==nsha||s.program_fact_id!==program_fact_id||s.season_id!==scope.season_id||s.test_only!==true||s.production_eligible!==false||s.action_authority!==false||s.scientific_qualification!=='NOT_ESTABLISHED'||
 !n||n.status!=='REFERENCE_N_BUDGET'||n.program_fact_id!==program_fact_id||n.season_id!==scope.season_id||!keys.slice(0,4).every(k=>n.scope?.[k]===scope[k])||n.test_only!==true||n.action_authority!==false||n.scientific_qualification!=='NOT_ESTABLISHED'||n.source?.id!=='CBGV-MAIZE-N-2024-3.2'||n.source?.version!=='2024/2022-09'||n.candidate?.kind!=='TOPDRESSING'||n.candidate?.timing!=='BEFORE_V6_CONDITIONAL_REVIEW'||!Number.isFinite(Date.parse(n.decision_cutoff))||Date.parse(n.decision_cutoff)>now)return halt('N_TOP_EXACT_REFERENCE_NOT_CURRENT');
 const cs=s.candidates.filter(x=>x.candidate_id==='N_TOP_REFERENCE'),c=cs[0],ps=(Array.isArray(p.candidates)?p.candidates:[]).filter((x:any)=>x.candidate_id==='N_TOP_REFERENCE'),pc=ps[0];
 const ls=plan.lines.filter(x=>x.candidate_id==='N_TOP_REFERENCE'),l=ls[0];
 if(cs.length!==1||ps.length!==1||ls.length!==1||c.source!=='nitrogen'||c.source_result_sha256!==digest(n)||c.action_authority!==false||pc.action_authority!==false||c.details?.timing!=='BEFORE_V6_CONDITIONAL_REVIEW'||c.measure?.kind!=='TOP_DRESSING'||digest(c.measure)!==digest(pc.measure)||!currentFlags(plan)||!same(plan.scope,scope)||plan.program_fact_id!==program_fact_id||plan.status!=='REFERENCE_ARRANGEMENT'||p.status!=='CURRENT_REFERENCE_PREVIEW'||p.persisted!==false||p.test_only!==true||p.production_eligible!==false||p.action_authority!==false||!hex(p.input_sha256)||plan.source_science_sha256!==p.input_sha256||!Number.isFinite(Date.parse(String(p.decision_time)))||Date.parse(String(p.decision_time))>now||Date.parse(String(p.decision_time))<Date.parse(n.decision_cutoff)||digest(l.measure)!==digest(c.measure))return halt('N_TOP_EXACT_PLAN_CANDIDATE_NOT_CURRENT');
 // Stage and sample are evidence, not an inferred stage or calendar date.
 if(!scoped(stage,i)||stage.modeled_day!==i.as_of_modeled_day||stage.method!=='DIRECT_LEAF_COLLAR_COUNT'||stage.phase!=='V3_V4'||![3,4].includes(stage.leaf_collars)||stage.exceptionally_cold_wet_spring!==true||stage.low_mineralization_concern!==true||!id(stage.independent_observation_ref)||stage.observation_unit!=='count'||!observed(stage,stage.leaf_collars,stage.observation_unit)||!eqRef(stage.ref,n.refs?.stage)||stage.observed_at_ms>Date.parse(n.decision_cutoff))return halt('N_TOP_CURRENT_DIRECT_V3_V4_NOT_ESTABLISHED');
 if(!scoped(sample,i)||sample.method!=='DIRECT_MODELED_SOIL_SAMPLE'||sample.analyte!=='NMIN_N'||sample.unit!=='kg_N/ha'||sample.depth_top_cm!==0||sample.depth_bottom_cm!==60||!num(sample.distance_from_row_cm)||sample.distance_from_row_cm<15||sample.distance_from_row_cm>20||sample.representative!==true||sample.phase_at_sampling!=='V3_V4'||!num(sample.value)||sample.value!==n.soil_nmin_kg_n_ha||!id(sample.independent_observation_ref)||!observed(sample,sample.value,sample.unit)||sample.independent_observation_ref===stage.independent_observation_ref||!eqRef(sample.ref,n.refs?.soil)||sample.observed_at_ms>Date.parse(n.decision_cutoff)||sample.modeled_day>stage.modeled_day)return halt('N_TOP_DIRECT_0_60CM_SAMPLE_NOT_ESTABLISHED');
 // Credits must match original independent complete ledger and sample.
 if(!scoped(credits,i)||credits.modeled_day!==i.as_of_modeled_day||credits.observed_at_ms>Date.parse(n.decision_cutoff)||credits.observed_at_ms<sample.observed_at_ms||!eqRef(credits.ref,n.refs?.credits)||!eqRef(credits.soil_sample_ref,sample.ref)||credits.basis!=='BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA'||credits.complete!==true||credits.excludes_sampled_n!==true||credits.residual_n_kg_ha!==0||n.residual_n_credit_kg_ha!==0||!num(credits.other_committed_effective_n_kg_ha)||credits.other_committed_effective_n_kg_ha!==n.other_effective_n_credit_kg_ha||!Array.isArray(credits.entries)||credits.entries.length>512||!Array.isArray(i.previous_base_receipts)||i.previous_base_receipts.length>128)return halt('N_TOP_CREDIT_LEDGER_INCOMPLETE');
 const seen=new Set<string>(),baseSeen=new Set<string>();let total=0;
 for(const e of credits.entries){
  if(!ref(e.source_ref)||!ref(e.verification_ref)||eqRef(e.source_ref,e.verification_ref)||seen.has(e.source_ref.fact_id)||!day(e.modeled_day)||e.modeled_day>i.as_of_modeled_day||!ms(e.observed_at_ms)||e.observed_at_ms>credits.observed_at_ms||!num(e.effective_n_kg_ha)||!['BASE_N','OTHER_EFFECTIVE_N'].includes(e.kind))return halt('N_TOP_CREDIT_LEDGER_INCOMPLETE');
  const relation=order(e,sample);
  if(relation===0||relation<0&&e.disposition!=='IN_SAMPLE_EXCLUDED'||relation>0&&e.disposition!=='POST_SAMPLE_INCLUDED')return halt('N_TOP_SAMPLE_CREDIT_DOUBLE_COUNT_OR_AMBIGUOUS');
  if(e.kind==='BASE_N'){
   const rr=i.previous_base_receipts.filter(q=>q.receipt_id===e.simulated_base_receipt_id),b=rr[0];
   if(rr.length!==1||!id(e.simulated_base_receipt_id)||baseSeen.has(e.simulated_base_receipt_id)||!validateObservedSimulatedMeasureReceiptIntegrityV1(b)||!same(b.prepared.scope,scope)||b.prepared.program_fact_id!==program_fact_id||b.prepared.kind!=='BASE_FERTILIZATION'||b.simulated_observed_at_ms!==e.observed_at_ms||e.source_ref.fact_id!==b.receipt_id||e.source_ref.content_sha256!==digest(b)||!i.timeline.admissions.some(a=>a.device_id===b.prepared.device_id&&a.modeled_day===e.modeled_day&&a.wall_observed_at_ms===e.observed_at_ms&&b.simulated_receipt_refs.every(r=>a.raw_refs.includes(r))))return halt('N_TOP_PRIOR_BASE_RECEIPT_NOT_RECONCILED');
   baseSeen.add(e.simulated_base_receipt_id);
  }else if(e.simulated_base_receipt_id!==null)return halt('N_TOP_PRIOR_BASE_RECEIPT_NOT_RECONCILED');
  seen.add(e.source_ref.fact_id);if(e.disposition==='POST_SAMPLE_INCLUDED')total+=e.effective_n_kg_ha;
 }
 if(baseSeen.size!==i.previous_base_receipts.length||rounded(total)!==rounded(credits.other_committed_effective_n_kg_ha))return halt('N_TOP_CREDIT_LEDGER_TOTAL_MISMATCH');
 // Do not calculate a dose from evidence. Existing exact candidate only.
 const q=l.required_quantity,rate=n.candidate.product_rate_kg_ha;
 if(!num(q)||q<=0||!num(rate)||rate<=0||!num(c.measure.area_ha)||c.measure.area_ha<=0||c.measure.product_rate_kg_per_ha!==rate||!n.refs?.fertilizer||!ref(n.refs.fertilizer)||l.quantity_unit!=='KG_PRODUCT'||rounded(q)!==rounded(rate*c.measure.area_ha))return halt('N_TOP_EXACT_REFERENCE_QUANTITY_UNKNOWN');
 if(!r||!same(r.scope,scope)||r.program_fact_id!==program_fact_id||r.source_ref!==plan.resource_source_ref||!id(r.source_ref)||r.evidence_class!=='TEST_ONLY'||r.source_lane!=='SIMULATED_DEV_ONLY'||r.actual_quantity!==null||r.physical_execution!==false||r.action_authority!==false||!ms(r.observed_at_ms)||r.observed_at_ms>now||!ms(r.valid_until_ms)||r.valid_until_ms<=now||!Array.isArray(r.rows)||r.rows.length>128)return halt('N_TOP_RESOURCE_UNKNOWN');
 const rr=r.rows.filter(x=>x.candidate_id==='N_TOP_REFERENCE'),resource=rr[0];
 if(rr.length!==1||resource.quantity_unit!=='KG_PRODUCT'||resource.resource_ref!==l.resource_ref||!id(resource.resource_ref)||!num(resource.available_quantity)||!ms(resource.duration_ms)||resource.duration_ms<=0||!Array.isArray(resource.windows)||resource.windows.length>64||!resource.windows.every(validWindow))return halt('N_TOP_RESOURCE_UNKNOWN');
 if(resource.available_quantity<q)return halt('N_TOP_RESOURCE_SHORTFALL');
 const shared=r.rows.filter(x=>x.resource_ref===resource.resource_ref);
 if(new Set(shared.map(x=>x.candidate_id)).size!==shared.length||shared.some(x=>x.quantity_unit!==resource.quantity_unit||x.available_quantity!==resource.available_quantity)||shared.reduce((sum,x)=>{const line=plan.lines.find(y=>y.candidate_id===x.candidate_id);return sum+(line&&num(line.required_quantity)?line.required_quantity:Infinity);},0)>resource.available_quantity)return halt('N_TOP_SHARED_RESOURCE_CONFLICT');
 if(!scoped(access,i)||access.modeled_day!==i.as_of_modeled_day||access.field_access!=='ACCESS_REVIEW_AVAILABLE'||access.weather_access!=='WEATHER_REVIEW_AVAILABLE'||access.operation!=='N_TOP_REVIEW_ONLY'||!ref(access.field_access_ref)||!ref(access.weather_ref)||eqRef(access.field_access_ref,access.weather_ref)||!Array.isArray(access.windows)||access.windows.length>64||!access.windows.every(validWindow))return halt('N_TOP_CURRENT_ACCESS_WINDOW_NOT_ESTABLISHED');
 const duration=resource.duration_ms,endLimit=Math.min(stage.valid_until_ms,sample.valid_until_ms,credits.valid_until_ms,access.valid_until_ms,r.valid_until_ms,i.grant_until_ms);
 const slots=access.windows.flatMap(w=>resource.windows.flatMap(v=>{const start=Math.max(now,w.start_ms,v.start_ms),end=Math.min(endLimit,w.end_ms,v.end_ms);return end-start>=duration?[{start_ms:start,end_ms:start+duration}]:[];})).sort((a,b)=>a.start_ms-b.start_ms||a.end_ms-b.end_ms);
 if(!slots.length)return halt('N_TOP_NO_CURRENT_OVERLAPPING_WINDOW');
 const out={...flags,scope:structuredClone(scope),program_fact_id,candidate_id:'N_TOP_REFERENCE' as const,status:'CONDITIONAL_REVIEW_SLOT' as const,timing:'BEFORE_V6_CONDITIONAL_REVIEW' as const,modeled_day:i.as_of_modeled_day,calendar_sha256:i.calendar_sha256,reference_science_sha256:result_sha256,reference_nitrogen_sha256:nsha,reference_quantity:q,quantity_unit:'KG_PRODUCT' as const,resource_ref:resource.resource_ref,resource_source_ref:r.source_ref,resource_available_quantity:resource.available_quantity,review_slot:slots[0],stage_ref:stage.ref,soil_sample_ref:sample.ref,credit_ledger_ref:credits.ref,access_ref:access.ref,field_access_ref:access.field_access_ref,weather_ref:access.weather_ref,application_schedule_established:false as const,science_qualified:false as const,native_dispatch:false as const,actual_quantity:null,actual_consumption:false as const};
 return {...out,review_sha256:digest(out)};
 }catch{return halt('N_TOP_INVALID_INPUT');}
}
