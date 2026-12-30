// Isolated scenario executor only. Reuses the existing simulator calculation.
// It cannot issue a B-Line Task, receipt, inventory deduction or real cost.
import {createHash} from 'node:crypto';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {modelPreparedIrrigationSimulationTestOnlyV1} from '../domain/controlplane/irrigation_action_mapping_v1.js';
import type {AutonomousReferenceCheckpointV1} from './manager_autonomous_reference_loop_v1.js';
type Scope=AutonomousReferenceCheckpointV1['scope'];
type VirtualGrant={
 scope:Scope;approval_ref:string;grant_ref:string;valid_until_ms:number;modeled_window_duration_ms?:number;
 evidence_class:'TEST_ONLY';source_lane:'SIMULATED_DEV_ONLY';physical_execution:false;production_hold:true;
 // Explicit fixture operating policy, not an ADR prescription.
 allowed_gross_depth_mm:number;area_m2:number;flow_lpm:number;efficiency:number;
 available_water_m3:number;water_price_currency:'EUR'|'CNY';water_price_per_m3:number;
 resource_ref:string;price_ref:string;binding_ref:string;device_id:string;valve_id:string;
};
type SingleFacilityBound={semantics:'SINGLE_FACILITY_MODEL_GROSS_REFILL_UPPER_BOUND_NOT_PRESCRIPTION';scope:Pick<Scope,'tenant_id'|'project_id'|'group_id'|'field_id'|'season_id'>&{zone_id:string};program_fact_id:string;support_ref:string;support_sha256:string;approval_ref:string;facility_ref:string;device_binding_ref:string;device_binding_sha256:string;efficiency:number;window_start:string;review_before:string;valid_until:string;net_upper_bound_mm:number;gross_upper_bound_mm:number;gross_upper_bound_m3:number;area_ha:number;test_only:true;production_hold:true;physical_execution:false;action_authority:false};
export type AutonomousClosedHourCycleProofV1={logical_time:string;source_event_ref:string;source_ref:string;state_record_ref:string;state_record_hash:string;forecast_record_ref:string;forecast_record_hash:string;previous_effect_receipt_id:string|null};
export type AutonomousSowingTransitionProofV1={sowing_receipt_id:string;sowing_effect_ref:string;sowing_effect_sha256:string;sowing_effect_retained_at_ms:number};
// A retained independently admitted resource partition is an additional
// prerequisite only for an explicit two-capability consent. No partition
// creates a water grant or a harvest window by itself.
export type CapabilityPartitionRefV1={fact_id:string;content_sha256:string};
export type CombinedIrrigationFootprintV1={resource_ref:string;facility_ref:string;device_binding_ref:string;device_id:string;valve_id:string};
type PreviewBound={program_fact_id:string;candidate_id:string;action_authority:false;test_only:true;gross_upper_bound_mm:number;plan_daily_limit_mm:number;facility_ref:string;single_facility_refill_bound?:SingleFacilityBound;source_event_ref?:string;source_science_sha256?:string;resource_source_ref?:string;cycle_proof?:AutonomousClosedHourCycleProofV1;sowing_transition_proof?:AutonomousSowingTransitionProofV1;generic_sowing_effect_proof?:AutonomousSowingTransitionProofV1;generic_model_approval_ref?:string;combination_evidence?:CapabilityPartitionRefV1};
export type ModelSelection={semantics:'BOUNDED_SINGLE_FACILITY_MODELED_OPERATION_NOT_PRESCRIPTION';facility_ref:string;support_ref:string;support_sha256:string;efficiency_approval_ref:string;device_binding_ref:string;device_binding_sha256:string;source_science_sha256:string;resource_source_ref:string;net_upper_bound_mm:number;gross_upper_bound_mm:number;plan_daily_limit_mm:number;selected_gross_depth_mm:number;test_only:true;production_hold:true;physical_execution:false;action_authority:false};
type ModelResult=ReturnType<typeof modelPreparedIrrigationSimulationTestOnlyV1>;
type Result=Extract<ModelResult,{status:'SIMULATED_MODEL_RESULT_TEST_ONLY'}>;
export type AutonomousVirtualIrrigationReceiptV1={
 receipt_id:string;scope:Scope;program_fact_id:string;source_event_ref:string;approval_ref:string;grant_ref:string;
 simulation:Result;cost:{currency:'EUR'|'CNY';modeled_total:number;modeled_water_m3:number;unit_price_per_m3:number;price_ref:string;actual_cost:null};
 generic_model_approval_ref?:string;combination_evidence?:CapabilityPartitionRefV1;combined_irrigation_footprint?:CombinedIrrigationFootprintV1;model_selection?:ModelSelection;cycle_proof?:AutonomousClosedHourCycleProofV1;sowing_transition_proof?:AutonomousSowingTransitionProofV1;generic_sowing_effect_proof?:AutonomousSowingTransitionProofV1;resource_ref:string;remaining_virtual_water_m3:number;modeled_window_end_ms?:number;authorization_window_end_ms?:number;
 test_only:true;production_hold:true;physical_execution:false;formal_eligible:false;native_receipt:false;actual_consumption:false;
};
export type GenericModeledCostReservationV1={currency:'EUR'|'CNY';modeled_total:number;unit_price_per_m3:number;price_ref:string};
export type AutonomousVirtualReservationV1={generic_model_approval_ref?:string;generic_cost?:GenericModeledCostReservationV1;combination_evidence?:CapabilityPartitionRefV1;combined_irrigation_footprint?:CombinedIrrigationFootprintV1;water_m3:number;source_event_ref:string;cycle_proof?:AutonomousClosedHourCycleProofV1;sowing_transition_proof?:AutonomousSowingTransitionProofV1;generic_sowing_effect_proof?:AutonomousSowingTransitionProofV1;model_selection?:ModelSelection};
// Only the combined closed-hour model passes a final already-calculated
// virtual completion. This is never an actual execution or metered time.
export type VirtualGrantCheckV1=
 |{phase:'BEFORE_CLAIM'|'AFTER_CLAIM'}
 |{phase:'BEFORE_FINISH';modeled_start_ms:number;modeled_end_ms:number};
type Ports={
 clock:()=>number;
 // Current true only for the exact isolated test grant; no real task permission.
 grantCurrent:(grant:VirtualGrant,check?:VirtualGrantCheckV1)=>Promise<boolean>;
 // Atomically claim unique scope+event before the pure simulator runs, and
 // return known receipt on replay. Unknown outcomes cannot be repeated.
 claim:(receiptId:string,reservation?:AutonomousVirtualReservationV1)=>Promise<{status:'CLAIMED'}|{status:'RECORDED';receipt:AutonomousVirtualIrrigationReceiptV1}|{status:'UNKNOWN'}>;
 finish:(receipt:AutonomousVirtualIrrigationReceiptV1)=>Promise<void>;
};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'] as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const positive=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>0;
const sameScope=(a:Scope,b:Scope)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const round=(n:number)=>Math.round(n*100)/100;
// Current independent work window is from Asset, not a future forecast start.
const hash=(x:unknown)=>typeof x==='string'&&/^(sha256:)?[a-f0-9]{64}$/.test(x);
// Closed hour proof is supplied only by the independently authorized current
// native source reader. A post-effect observation alone is not a new hour.
export function validAutonomousClosedHourCycleProofV1(proof:AutonomousClosedHourCycleProofV1|undefined,ref:string|null,at:number):proof is AutonomousClosedHourCycleProofV1{
 if(!proof||!Number.isSafeInteger(at)||!id(ref)||ref!==proof.source_event_ref||![proof.source_event_ref,proof.source_ref,proof.state_record_ref,proof.forecast_record_ref].every(id)||!hash(proof.state_record_hash)||!hash(proof.forecast_record_hash)||proof.previous_effect_receipt_id!==null&&!id(proof.previous_effect_receipt_id))return false;
 const h=Date.parse(proof.logical_time);
 return Number.isSafeInteger(h)&&new Date(h).toISOString()===proof.logical_time&&h%3600000===0&&h<=at&&at<h+3600000;
}
// A seedbed effect identifies a previously verified modeled sow receipt,
// never a real sow date or an inferred growth stage.
export function validAutonomousSowingTransitionProofV1(p:AutonomousSowingTransitionProofV1|undefined,cycle:AutonomousClosedHourCycleProofV1|undefined,receiptId?:string,observedAt?:number):p is AutonomousSowingTransitionProofV1{
 return !!p&&!!cycle&&id(p.sowing_receipt_id)&&id(p.sowing_effect_ref)&&hash(p.sowing_effect_sha256)&&Number.isSafeInteger(p.sowing_effect_retained_at_ms)&&p.sowing_effect_retained_at_ms>0&&p.sowing_effect_retained_at_ms<=Date.parse(cycle.logical_time)&&cycle.previous_effect_receipt_id===null&&
  (receiptId===undefined||p.sowing_receipt_id===receiptId)&&(observedAt===undefined||p.sowing_effect_retained_at_ms>=observedAt);
}
// Generic capability settlers are separate from the old calendar sowing
// transition. Later independent water cycles retain the same exact placement
// effect even when a previous water effect is present.
export function validGenericSowingEffectRefV1(p:AutonomousSowingTransitionProofV1|undefined,cycle:AutonomousClosedHourCycleProofV1|undefined):p is AutonomousSowingTransitionProofV1{
 return !!p&&!!cycle&&id(p.sowing_receipt_id)&&id(p.sowing_effect_ref)&&hash(p.sowing_effect_sha256)&&Number.isSafeInteger(p.sowing_effect_retained_at_ms)&&p.sowing_effect_retained_at_ms>0&&p.sowing_effect_retained_at_ms<Date.parse(cycle.logical_time);
}
export function nextAutonomousClosedHourCycleV1(proof:AutonomousClosedHourCycleProofV1,prior:readonly AutonomousVirtualIrrigationReceiptV1[]):boolean{
 const replay=prior.find(r=>r.source_event_ref===proof.source_event_ref);
 if(replay)return digest(replay.cycle_proof??null)===digest(proof);
 if(prior.length===0)return proof.previous_effect_receipt_id===null;
 if(prior.length!==1)return false;
 const first=prior[0],p=first.cycle_proof;
 return !!p&&proof.previous_effect_receipt_id===first.receipt_id&&Date.parse(proof.logical_time)===Date.parse(p.logical_time)+3600000&&proof.source_ref!==p.source_ref&&proof.state_record_ref!==p.state_record_ref&&proof.state_record_hash!==p.state_record_hash&&proof.forecast_record_ref!==p.forecast_record_ref&&proof.forecast_record_hash!==p.forecast_record_hash;
}
// Generic qualified current closed-hour observations may have no required
// action for arbitrary intervening hours. Do not require a fixture cadence.
export function nextGenericAutonomousClosedHourCycleV1(proof:AutonomousClosedHourCycleProofV1,prior:readonly AutonomousVirtualIrrigationReceiptV1[]):boolean{
 if(prior.length===0)return proof.previous_effect_receipt_id===null;
 const last=prior.at(-1)!,p=last.cycle_proof;
 return !!p&&proof.previous_effect_receipt_id===last.receipt_id&&Date.parse(proof.logical_time)>Date.parse(p.logical_time)&&prior.every(r=>!!r.cycle_proof&&r.source_event_ref!==proof.source_event_ref&&r.cycle_proof.source_ref!==proof.source_ref&&r.cycle_proof.state_record_ref!==proof.state_record_ref&&r.cycle_proof.state_record_hash!==proof.state_record_hash&&r.cycle_proof.forecast_record_ref!==proof.forecast_record_ref&&r.cycle_proof.forecast_record_hash!==proof.forecast_record_hash);
}
export function genericModeledDailyDepthV1(proof:AutonomousClosedHourCycleProofV1,prior:readonly AutonomousVirtualIrrigationReceiptV1[]):number{
 const day=proof.logical_time.slice(0,10);
 return prior.filter(r=>r.cycle_proof?.logical_time.slice(0,10)===day).reduce((n,r)=>n+r.simulation.approved_depth_mm,0);
}
const near=(a:number,b:number,tolerance=1e-7)=>Math.abs(a-b)<=tolerance;
function singleFacilitySelection(checkpoint:AutonomousReferenceCheckpointV1,preview:PreviewBound,grant:VirtualGrant,now:number):ModelSelection|null{
 const b=preview.single_facility_refill_bound,p=checkpoint.plan_review;
 if(!b||b.semantics!=='SINGLE_FACILITY_MODEL_GROSS_REFILL_UPPER_BOUND_NOT_PRESCRIPTION'||b.test_only!==true||b.production_hold!==true||b.physical_execution!==false||b.action_authority!==false||
  !keys.slice(0,5).every(k=>checkpoint.scope[k]===b.scope?.[k as Exclude<typeof k,'program_id'>])||!id(b.scope?.zone_id)||b.program_fact_id!==checkpoint.program_fact_id||
  ![b.support_ref,b.approval_ref,b.facility_ref,b.device_binding_ref].every(id)||!hash(b.support_sha256)||!hash(b.device_binding_sha256)||
  b.facility_ref!==preview.facility_ref||b.device_binding_ref!==grant.binding_ref||b.efficiency!==grant.efficiency||
  ![b.net_upper_bound_mm,b.gross_upper_bound_mm,b.gross_upper_bound_m3,b.area_ha,b.efficiency].every(positive)||b.efficiency>1||
  !near(b.area_ha*10000,grant.area_m2)||!near(b.gross_upper_bound_mm,b.net_upper_bound_mm/b.efficiency,.00051)||!near(b.gross_upper_bound_m3,b.gross_upper_bound_mm*grant.area_m2/1000,.001)||b.gross_upper_bound_mm!==preview.gross_upper_bound_mm||
  !Number.isFinite(Date.parse(b.window_start))||!(Date.parse(b.review_before)>Date.parse(b.window_start))||!(Date.parse(b.valid_until)>now)||!(Date.parse(b.review_before)>now)||
  grant.valid_until_ms>Math.min(Date.parse(b.valid_until),Date.parse(b.review_before))||grant.modeled_window_duration_ms!==undefined||
  preview.source_event_ref!==checkpoint.source_event_ref||!hash(preview.source_science_sha256)||!id(preview.resource_source_ref)||!p||p.program_fact_id!==checkpoint.program_fact_id||!sameScope(p.scope,checkpoint.scope)||
  p.source_science_sha256!==preview.source_science_sha256||p.resource_source_ref!==preview.resource_source_ref||!p.lines.some(l=>l.candidate_id==='IRRIGATION_REVIEW'&&l.resource_ref===grant.resource_ref))return null;
 return {semantics:'BOUNDED_SINGLE_FACILITY_MODELED_OPERATION_NOT_PRESCRIPTION',facility_ref:b.facility_ref,support_ref:b.support_ref,support_sha256:b.support_sha256,efficiency_approval_ref:b.approval_ref,device_binding_ref:b.device_binding_ref,device_binding_sha256:b.device_binding_sha256,source_science_sha256:preview.source_science_sha256!,resource_source_ref:preview.resource_source_ref!,net_upper_bound_mm:b.net_upper_bound_mm,gross_upper_bound_mm:b.gross_upper_bound_mm,plan_daily_limit_mm:preview.plan_daily_limit_mm,selected_gross_depth_mm:grant.allowed_gross_depth_mm,test_only:true,production_hold:true,physical_execution:false,action_authority:false};
}
export function selectBoundedVirtualIrrigationV1(checkpoint:AutonomousReferenceCheckpointV1,selected:{bound:PreviewBound;grant:VirtualGrant},receipts:readonly AutonomousVirtualIrrigationReceiptV1[],maxWater:number,now:number,generic?:{approval_ref:string;max_cost:number;currency:'EUR'|'CNY'}){
 const {bound,grant}=selected;
 if(!singleFacilitySelection(checkpoint,bound,grant,now))return null;
 if(generic&&(!id(generic.approval_ref)||bound.generic_model_approval_ref!==generic.approval_ref||!validAutonomousClosedHourCycleProofV1(bound.cycle_proof,checkpoint.source_event_ref,now)||!nextGenericAutonomousClosedHourCycleV1(bound.cycle_proof,receipts)||!Number.isFinite(generic.max_cost)||generic.max_cost<0||generic.currency!==grant.water_price_currency||receipts.some(r=>r.cost.currency!==generic.currency||r.generic_model_approval_ref!==generic.approval_ref)))return null;
 const priorDay=generic?genericModeledDailyDepthV1(bound.cycle_proof!,receipts):receipts.reduce((n,r)=>n+r.simulation.approved_depth_mm,0);
 const costLeft=generic?generic.max_cost-receipts.reduce((n,r)=>n+r.cost.modeled_total,0):Infinity;
 if(costLeft<0)return null;
 const byCost=generic&&grant.water_price_per_m3>0?costLeft*1000/grant.water_price_per_m3/grant.area_m2:Infinity;
 const existing=receipts.find(r=>r.source_event_ref===checkpoint.source_event_ref);
 const depth=existing?existing.simulation.approved_depth_mm:Math.floor(1000*Math.min(grant.allowed_gross_depth_mm,bound.gross_upper_bound_mm,
  bound.plan_daily_limit_mm-priorDay,byCost,
  (maxWater-receipts.reduce((n,r)=>n+r.cost.modeled_water_m3,0))*1000/grant.area_m2,
  grant.available_water_m3*1000/grant.area_m2,grant.flow_lpm*Math.max(0,grant.valid_until_ms-now-1000)/60000/grant.area_m2))/1000;
 if(!positive(depth)||depth>grant.allowed_gross_depth_mm||generic&&round(depth*grant.area_m2/1000*grant.water_price_per_m3)>costLeft+1e-7)return null;
 return {...selected,grant:{...grant,allowed_gross_depth_mm:depth}};
}
export async function runAutonomousVirtualIrrigationV1(checkpoint:AutonomousReferenceCheckpointV1,preview:PreviewBound,grant:VirtualGrant,ports:Ports){
 const stop=(reason:string)=>({status:'HOLD' as const,reason,physical_execution:false as const,test_only:true as const,production_hold:true as const});
 if(checkpoint.test_only!==true||checkpoint.production_hold!==true||checkpoint.action_authority!==false||checkpoint.physical_execution!==false||
    checkpoint.state!=='REVIEW_REQUIRED'||checkpoint.reason!=='IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED'||checkpoint.candidate_ids.length!==1||checkpoint.candidate_ids[0]!=='IRRIGATION_REVIEW'||
    !id(checkpoint.program_fact_id)||!id(checkpoint.source_event_ref)||!sameScope(checkpoint.scope,grant.scope)||checkpoint.approval_ref!==grant.approval_ref||!id(grant.grant_ref))return stop('SCOPED_REFERENCE_REQUIRED');
 if(grant.evidence_class!=='TEST_ONLY'||grant.source_lane!=='SIMULATED_DEV_ONLY'||grant.physical_execution!==false||grant.production_hold!==true||
  preview.test_only!==true||preview.action_authority!==false||preview.program_fact_id!==checkpoint.program_fact_id||preview.candidate_id!=='IRRIGATION_REVIEW'||!id(preview.facility_ref)||
  ![grant.resource_ref,grant.price_ref,grant.binding_ref,grant.device_id,grant.valve_id].every(id)||!['EUR','CNY'].includes(grant.water_price_currency)||
  ![grant.allowed_gross_depth_mm,grant.area_m2,grant.flow_lpm,grant.efficiency,preview.gross_upper_bound_mm,preview.plan_daily_limit_mm].every(positive)||
  grant.efficiency>1||!Number.isFinite(grant.available_water_m3)||grant.available_water_m3<0||!Number.isFinite(grant.water_price_per_m3)||grant.water_price_per_m3<0)return stop('SIMULATED_RESOURCE_OR_POLICY_MISSING');
 const now=ports.clock(),dose=grant.allowed_gross_depth_mm,combined=preview.sowing_transition_proof!==undefined||preview.generic_model_approval_ref!==undefined;
 if(!Number.isSafeInteger(now)||!Number.isSafeInteger(grant.valid_until_ms)||now>=grant.valid_until_ms||!await ports.grantCurrent(grant,combined?{phase:'BEFORE_CLAIM'}:undefined))return stop('SIMULATION_GRANT_NOT_CURRENT');
 const checkedAt=ports.clock();
 const single=preview.single_facility_refill_bound!==undefined||preview.source_event_ref!==undefined||preview.source_science_sha256!==undefined||preview.resource_source_ref!==undefined;
 const modelSelection=single?singleFacilitySelection(checkpoint,preview,grant,now):null;
 const cycle=preview.cycle_proof,sowing=preview.sowing_transition_proof,settledSowing=preview.generic_sowing_effect_proof;
 if(settledSowing!==undefined&&(!preview.generic_model_approval_ref||sowing!==undefined||!validGenericSowingEffectRefV1(settledSowing,cycle)))return stop('GENERIC_SOWING_EFFECT_REF_INVALID');
 if(preview.combination_evidence!==undefined&&(!preview.generic_model_approval_ref||!id(preview.combination_evidence.fact_id)||!hash(preview.combination_evidence.content_sha256)))return stop('GENERIC_CAPABILITY_PARTITION_REQUIRED');
 if(preview.generic_model_approval_ref!==undefined&&(!id(preview.generic_model_approval_ref)||sowing!==undefined||!cycle||!modelSelection))return stop('GENERIC_MODEL_QUALIFICATION_REQUIRED');
 if(sowing!==undefined&&!validAutonomousSowingTransitionProofV1(sowing,cycle))return stop('SOWING_TRANSITION_PROOF_INVALID');
 if(cycle!==undefined&&(!modelSelection||!validAutonomousClosedHourCycleProofV1(cycle,checkpoint.source_event_ref,now)))return stop('CLOSED_HOUR_CYCLE_PROOF_INVALID');
 if(single&&(!modelSelection||dose*grant.area_m2/grant.flow_lpm*60000>grant.valid_until_ms-now))return stop('SINGLE_FACILITY_MODEL_BOUND_NOT_CURRENT');
 const duration=grant.modeled_window_duration_ms;
 if(duration!==undefined&&(!Number.isSafeInteger(duration)||duration<=0||duration>24*3600000))return stop('SIMULATED_MODEL_WINDOW_INVALID');
 const modelEnd=duration===undefined?grant.valid_until_ms:now+duration;
 if(!Number.isSafeInteger(modelEnd))return stop('SIMULATED_MODEL_WINDOW_INVALID');
 if(dose>preview.gross_upper_bound_mm||dose>preview.plan_daily_limit_mm)return stop('SIMULATED_DOSE_OUTSIDE_REFERENCE_OR_PLAN_LIMIT');
 const neededM3=dose*grant.area_m2/1000;
 if(!Number.isFinite(neededM3)||neededM3>grant.available_water_m3)return stop('SIMULATED_WATER_SHORTFALL');
 const key='sim-'+createHash('sha256').update(JSON.stringify([keys.map(k=>grant.scope[k]),grant.approval_ref,grant.grant_ref,checkpoint.program_fact_id,checkpoint.source_event_ref])).digest('hex');
 // The original model's virtual elapsed time is not a wall-clock sleep.
 // Before claiming, conservatively reserve the observed full currentness
 // recheck time for each remaining check, plus journal margin. This is a
 // latency guard, not a proof; every actual later check remains mandatory.
 if(combined){
  const actual=ports.clock(),modeledDuration=Math.ceil((dose*grant.area_m2/grant.flow_lpm*60)*1000),observed=checkedAt-now,checkReserve=Math.max(1000,observed);
  if(!Number.isSafeInteger(actual)||!Number.isSafeInteger(observed)||observed<0||!Number.isSafeInteger(modeledDuration)||modeledDuration<=0||
    grant.valid_until_ms-actual<=checkReserve+Math.max(checkReserve,modeledDuration)+2000)return stop('SIMULATED_PRECLAIM_VALIDATION_WINDOW_INSUFFICIENT');
 }
 const combinedProof=preview.combination_evidence?{combination_evidence:preview.combination_evidence,combined_irrigation_footprint:{resource_ref:grant.resource_ref,facility_ref:preview.facility_ref,device_binding_ref:grant.binding_ref,device_id:grant.device_id,valve_id:grant.valve_id}}:{};
 const claim=await ports.claim(key,{...combinedProof,...(preview.generic_model_approval_ref?{generic_model_approval_ref:preview.generic_model_approval_ref,generic_cost:{currency:grant.water_price_currency,modeled_total:round(neededM3*grant.water_price_per_m3),unit_price_per_m3:grant.water_price_per_m3,price_ref:grant.price_ref}}:{}),water_m3:neededM3,source_event_ref:checkpoint.source_event_ref,...(cycle?{cycle_proof:cycle,model_selection:modelSelection!}:{}) ,...(sowing?{sowing_transition_proof:sowing}:{}),...(settledSowing?{generic_sowing_effect_proof:settledSowing}:{})});
 if(claim.status==='RECORDED'){
  const r=claim.receipt;
  if(r.receipt_id!==key||r.generic_model_approval_ref!==preview.generic_model_approval_ref||digest(r.combination_evidence??null)!==digest(preview.combination_evidence??null)||digest(r.combined_irrigation_footprint??null)!==digest(combinedProof.combined_irrigation_footprint??null)||!sameScope(r.scope,grant.scope)||r.program_fact_id!==checkpoint.program_fact_id||r.source_event_ref!==checkpoint.source_event_ref||r.test_only!==true||r.physical_execution!==false||r.native_receipt!==false||digest(r.cycle_proof??null)!==digest(cycle??null)||digest(r.sowing_transition_proof??null)!==digest(sowing??null)||digest(r.generic_sowing_effect_proof??null)!==digest(settledSowing??null)||single&&(!r.model_selection||r.model_selection.support_sha256!==modelSelection?.support_sha256||r.model_selection.source_science_sha256!==modelSelection?.source_science_sha256||r.model_selection.resource_source_ref!==modelSelection?.resource_source_ref))return stop('SIMULATION_RECEIPT_CONFLICT');
  return {status:'REPLAY' as const,receipt:r};
 }
 if(claim.status!=='CLAIMED')return stop('SIMULATION_OUTCOME_UNKNOWN_DO_NOT_REPEAT');
 if(!await ports.grantCurrent(grant,combined?{phase:'AFTER_CLAIM'}:undefined)||ports.clock()>=grant.valid_until_ms)return stop('SIMULATION_GRANT_REVOKED_AFTER_CLAIM');
 const scoped={tenant_id:grant.scope.tenant_id,project_id:grant.scope.project_id,group_id:grant.scope.group_id,field_id:grant.scope.field_id};
 const model=modelPreparedIrrigationSimulationTestOnlyV1({
  task:{...scoped,act_task_id:key,operation_plan_id:'virtual-'+key,approval_request_id:grant.grant_ref,action_type:'IRRIGATE',target:{kind:'field',ref:scoped.field_id},parameters:{irrigation_mm:dose},time_window:{start_ts:now,end_ts:modelEnd}},
  task_fact_id:'virtual-task-'+key,configuration:{evidence_class:'TEST_ONLY',source_ref:grant.grant_ref,depth_basis:'GROSS_APPLIED',coverage:{...scoped,kind:'ISOLATED_VIRTUAL_COVERAGE',coverage_ref:grant.resource_ref,area_m2:grant.area_m2},
   binding:{...scoped,kind:'DECLARED_TEST_CONFIGURATION',binding_ref:grant.binding_ref,device_id:grant.device_id,valve_id:grant.valve_id,adapter_type:'irrigation_simulator',flow_lpm:grant.flow_lpm},application_efficiency:grant.efficiency,efficiency_source_ref:grant.resource_ref}
 },ports.clock());
 if(model.status!=='SIMULATED_MODEL_RESULT_TEST_ONLY')return stop(model.reason);
 const volume=model.simulated_calculated_volume_l/1000;
 const completed=model.virtual_execution_time;
 const completionCheck:VirtualGrantCheckV1|undefined=combined?{phase:'BEFORE_FINISH',modeled_start_ms:completed.start_ts,modeled_end_ms:completed.end_ts}:undefined;
 // At the final check, confirm the EXACT previously calculated model time;
 // do not reserve a second future duration for the same pure simulation.
 // Current grants/source/stock/qty and actual wall expiry are still checked.
 if(combined&&(!Number.isSafeInteger(completed.start_ts)||!Number.isSafeInteger(completed.end_ts)||completed.start_ts<now||completed.end_ts-completed.start_ts!==Math.ceil((dose*grant.area_m2/grant.flow_lpm*60)*1000)||completed.end_ts>grant.valid_until_ms||ports.clock()>=grant.valid_until_ms))return stop('SIMULATED_MODEL_COMPLETION_TIME_INVALID');
 if(!Number.isFinite(volume)||volume>grant.available_water_m3||!await ports.grantCurrent(grant,completionCheck)||ports.clock()>=grant.valid_until_ms)return stop('SIMULATED_VOLUME_OR_GRANT_CHANGED');
 const receipt:AutonomousVirtualIrrigationReceiptV1={receipt_id:key,...combinedProof,...(preview.generic_model_approval_ref?{generic_model_approval_ref:preview.generic_model_approval_ref}:{}),scope:grant.scope,program_fact_id:checkpoint.program_fact_id,source_event_ref:checkpoint.source_event_ref,approval_ref:grant.approval_ref,grant_ref:grant.grant_ref,
  simulation:model,cost:{currency:grant.water_price_currency,modeled_total:round(volume*grant.water_price_per_m3),modeled_water_m3:volume,unit_price_per_m3:grant.water_price_per_m3,price_ref:grant.price_ref,actual_cost:null},
  ...(modelSelection?{model_selection:modelSelection}:{}),...(cycle?{cycle_proof:cycle}:{}),...(sowing?{sowing_transition_proof:sowing}:{}),...(settledSowing?{generic_sowing_effect_proof:settledSowing}:{}),resource_ref:grant.resource_ref,remaining_virtual_water_m3:grant.available_water_m3-volume,...(duration!==undefined?{modeled_window_end_ms:modelEnd,authorization_window_end_ms:grant.valid_until_ms}:{}),test_only:true,production_hold:true,physical_execution:false,formal_eligible:false,native_receipt:false,actual_consumption:false};
 await ports.finish(receipt);
 return {status:'SIMULATED' as const,receipt};
}
