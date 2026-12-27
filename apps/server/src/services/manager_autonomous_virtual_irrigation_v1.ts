// Isolated scenario executor only. Reuses the existing simulator calculation.
// It cannot issue a B-Line Task, receipt, inventory deduction or real cost.
import {createHash} from 'node:crypto';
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
type PreviewBound={program_fact_id:string;candidate_id:string;action_authority:false;test_only:true;gross_upper_bound_mm:number;plan_daily_limit_mm:number;facility_ref:string};
type ModelResult=ReturnType<typeof modelPreparedIrrigationSimulationTestOnlyV1>;
type Result=Extract<ModelResult,{status:'SIMULATED_MODEL_RESULT_TEST_ONLY'}>;
export type AutonomousVirtualIrrigationReceiptV1={
 receipt_id:string;scope:Scope;program_fact_id:string;source_event_ref:string;approval_ref:string;grant_ref:string;
 simulation:Result;cost:{currency:'EUR'|'CNY';modeled_total:number;modeled_water_m3:number;unit_price_per_m3:number;price_ref:string;actual_cost:null};
 resource_ref:string;remaining_virtual_water_m3:number;modeled_window_end_ms?:number;authorization_window_end_ms?:number;
 test_only:true;production_hold:true;physical_execution:false;formal_eligible:false;native_receipt:false;actual_consumption:false;
};
type Ports={
 clock:()=>number;
 // Current true only for the exact isolated test grant; no real task permission.
 grantCurrent:(grant:VirtualGrant)=>Promise<boolean>;
 // Atomically claim unique scope+event before the pure simulator runs, and
 // return known receipt on replay. Unknown outcomes cannot be repeated.
 claim:(receiptId:string,reservation?:{water_m3:number;source_event_ref:string})=>Promise<{status:'CLAIMED'}|{status:'RECORDED';receipt:AutonomousVirtualIrrigationReceiptV1}|{status:'UNKNOWN'}>;
 finish:(receipt:AutonomousVirtualIrrigationReceiptV1)=>Promise<void>;
};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'] as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const positive=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>0;
const sameScope=(a:Scope,b:Scope)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const round=(n:number)=>Math.round(n*100)/100;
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
 const now=ports.clock(),dose=grant.allowed_gross_depth_mm;
 if(!Number.isSafeInteger(now)||!Number.isSafeInteger(grant.valid_until_ms)||now>=grant.valid_until_ms||!await ports.grantCurrent(grant))return stop('SIMULATION_GRANT_NOT_CURRENT');
 const duration=grant.modeled_window_duration_ms;
 if(duration!==undefined&&(!Number.isSafeInteger(duration)||duration<=0||duration>24*3600000))return stop('SIMULATED_MODEL_WINDOW_INVALID');
 const modelEnd=duration===undefined?grant.valid_until_ms:now+duration;
 if(!Number.isSafeInteger(modelEnd))return stop('SIMULATED_MODEL_WINDOW_INVALID');
 if(dose>preview.gross_upper_bound_mm||dose>preview.plan_daily_limit_mm)return stop('SIMULATED_DOSE_OUTSIDE_REFERENCE_OR_PLAN_LIMIT');
 const neededM3=dose*grant.area_m2/1000;
 if(!Number.isFinite(neededM3)||neededM3>grant.available_water_m3)return stop('SIMULATED_WATER_SHORTFALL');
 const key='sim-'+createHash('sha256').update(JSON.stringify([keys.map(k=>grant.scope[k]),grant.approval_ref,grant.grant_ref,checkpoint.program_fact_id,checkpoint.source_event_ref])).digest('hex');
 const claim=await ports.claim(key,{water_m3:neededM3,source_event_ref:checkpoint.source_event_ref});
 if(claim.status==='RECORDED'){
  const r=claim.receipt;
  if(r.receipt_id!==key||!sameScope(r.scope,grant.scope)||r.program_fact_id!==checkpoint.program_fact_id||r.source_event_ref!==checkpoint.source_event_ref||r.test_only!==true||r.physical_execution!==false||r.native_receipt!==false)return stop('SIMULATION_RECEIPT_CONFLICT');
  return {status:'REPLAY' as const,receipt:r};
 }
 if(claim.status!=='CLAIMED')return stop('SIMULATION_OUTCOME_UNKNOWN_DO_NOT_REPEAT');
 if(!await ports.grantCurrent(grant)||ports.clock()>=grant.valid_until_ms)return stop('SIMULATION_GRANT_REVOKED_AFTER_CLAIM');
 const scoped={tenant_id:grant.scope.tenant_id,project_id:grant.scope.project_id,group_id:grant.scope.group_id,field_id:grant.scope.field_id};
 const model=modelPreparedIrrigationSimulationTestOnlyV1({
  task:{...scoped,act_task_id:key,operation_plan_id:'virtual-'+key,approval_request_id:grant.grant_ref,action_type:'IRRIGATE',target:{kind:'field',ref:scoped.field_id},parameters:{irrigation_mm:dose},time_window:{start_ts:now,end_ts:modelEnd}},
  task_fact_id:'virtual-task-'+key,configuration:{evidence_class:'TEST_ONLY',source_ref:grant.grant_ref,depth_basis:'GROSS_APPLIED',coverage:{...scoped,kind:'ISOLATED_VIRTUAL_COVERAGE',coverage_ref:grant.resource_ref,area_m2:grant.area_m2},
   binding:{...scoped,kind:'DECLARED_TEST_CONFIGURATION',binding_ref:grant.binding_ref,device_id:grant.device_id,valve_id:grant.valve_id,adapter_type:'irrigation_simulator',flow_lpm:grant.flow_lpm},application_efficiency:grant.efficiency,efficiency_source_ref:grant.resource_ref}
 },ports.clock());
 if(model.status!=='SIMULATED_MODEL_RESULT_TEST_ONLY')return stop(model.reason);
 const volume=model.simulated_calculated_volume_l/1000;
 if(!Number.isFinite(volume)||volume>grant.available_water_m3||!await ports.grantCurrent(grant)||ports.clock()>=grant.valid_until_ms)return stop('SIMULATED_VOLUME_OR_GRANT_CHANGED');
 const receipt:AutonomousVirtualIrrigationReceiptV1={receipt_id:key,scope:grant.scope,program_fact_id:checkpoint.program_fact_id,source_event_ref:checkpoint.source_event_ref,approval_ref:grant.approval_ref,grant_ref:grant.grant_ref,
  simulation:model,cost:{currency:grant.water_price_currency,modeled_total:round(volume*grant.water_price_per_m3),modeled_water_m3:volume,unit_price_per_m3:grant.water_price_per_m3,price_ref:grant.price_ref,actual_cost:null},
  resource_ref:grant.resource_ref,remaining_virtual_water_m3:grant.available_water_m3-volume,...(duration!==undefined?{modeled_window_end_ms:modelEnd,authorization_window_end_ms:grant.valid_until_ms}:{}),test_only:true,production_hold:true,physical_execution:false,formal_eligible:false,native_receipt:false,actual_consumption:false};
 await ports.finish(receipt);
 return {status:'SIMULATED' as const,receipt};
}
