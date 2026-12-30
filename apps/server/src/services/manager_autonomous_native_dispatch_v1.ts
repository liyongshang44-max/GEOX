// TEST_ONLY autonomous handoff of a PREBOUND existing native operation plan.
// No control routes, credentials, planning model, or physical adapter are
// created here. The trusted isolated composition invokes existing B-Line
// roles and must read the resulting original native B6 operating evidence.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import type {AutonomousReferenceCheckpointV1} from './manager_autonomous_reference_loop_v1.js';
import type {NativeSimulatedOperatingPermitV1,recordNativeSimulatedOperatingV1} from '../domain/program/manager_native_simulated_operating_v1.js';
type NativeResult=Awaited<ReturnType<typeof recordNativeSimulatedOperatingV1>>;
type Permit=NativeSimulatedOperatingPermitV1;
type Bound={
 permit:Permit;binding_fact_id:string;plan_status:'CREATED'|'APPROVED'|'READY'|'DISPATCHED'|'SUCCEEDED';
 plan_gross_mm:number;plan_daily_max_mm:number;reference_gross_upper_mm:number;
 window_start_ms:number;window_end_ms:number;
 // Actual bound virtual-device capability and source; never a physical one.
 device:{mode:'simulator';adapter:'irrigation_simulator';device_id:string;binding_ref:string;area_m2:number;flow_lpm:number;available_water_m3:number;resource_ref:string};
 test_only:true;production_hold:true;physical_execution:false;actual_quantity:null;
};
type NativeGrant={purpose:'AUTONOMOUS_NATIVE_SIMULATION_TEST_ONLY';status:'ACTIVE';approval_ref:string;grant_ref:string;scope:Permit['scope'];operation_plan_id:string;operation_plan_fact_id:string;binding_fact_id:string;case_ref:Permit['case_ref'];valid_until_ms:number;test_only:true;production_hold:true;physical_execution:false};
export type NativeDispatchPortsV1={
 clock:()=>number;
 // Fresh independent SERVICE_ACCOUNT proof and exact owner virtual permit.
 resolveCurrent:(checkpoint:AutonomousReferenceCheckpointV1)=>Promise<{bound:Bound;grant:NativeGrant}|null>;
 grantCurrent:(grant:NativeGrant)=>Promise<boolean>;
 // Atomic durable one-shot claim by prebound operation PLAN, not observation.
 // UNKNOWN never authorizes another issue; a read-only reconciliation may
 // recover only an already verifiable native receipt.
 claim:(key:string)=>Promise<'CLAIMED'|'RECORDED'|'UNKNOWN'>;
 // Required for the private multi-operation lane. Atomically reserve the
 // original field's cumulative accepted daily depth before first issue.
 claimDailyBudget?:(key:string,bound:Bound,grant:NativeGrant)=>Promise<'CLAIMED'|'RECORDED'|'UNKNOWN'|'CAPACITY_DENIED'>;
 // Existing B-Line native transitions/Task/intent/outbox/simulator/executor
 // trusted host adapter. Must independently enforce every original gate.
 submitExistingNativePlan:(bound:Bound,grant:NativeGrant)=>Promise<void>;
 // Only the original B6 read/reconciliation, using the SERVICE_ACCOUNT lane.
 recordOperating:(permit:Permit,grant:NativeGrant)=>Promise<NativeResult>;
 finish:(key:string,factId:string,receiptId:string)=>Promise<void>;
};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'] as const;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(v);
const positive=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>0;
export const nativeAutonomousDispatchAdmissionV1=()=>process.env.FOP_B8_NATIVE_AUTONOMOUS_DISPATCH_TEST_ONLY==='1'&&process.env.FOP_B7_NATIVE_AUTONOMOUS_TEST_ONLY==='1'&&process.env.FOP_B6_SIMULATED_OPERATING_TEST_ONLY==='1'&&process.env.FOP_B3_EXECUTOR_TEST_ONLY==='1'&&process.env.FOP_B5_NATIVE_READ_TEST_ONLY==='1'&&process.env.FOP_B1_NATIVE_TEST_ONLY==='1'&&process.env.GEOX_RUNTIME_ENV==='test'&&process.env.NODE_ENV!=='production'&&process.env.P6_TEST_ONLY==='1'&&process.env.GITHUB_REPOSITORY==='liyongshang44-max/farm-decision-workspace'&&process.env.GITHUB_HEAD_REF==='acceptance/fop01b-native-b1-private'&&process.env.GITHUB_EVENT_NAME==='pull_request'&&process.env.RUNNER_ENVIRONMENT==='github-hosted'&&process.env.GITHUB_ACTIONS==='true';
const hold=(reason:string)=>({status:'HOLD' as const,reason,test_only:true as const,production_hold:true as const,physical_execution:false as const});
export type NativeDispatchOutcomeV1=Awaited<ReturnType<typeof runAutonomousNativeDispatchV1>>;
// A finite, initial isolation-only owner envelope is ordered explicitly.
// An unresolved prior receipt/effect never authorizes skipping ahead.
// The caller supplies only immutable exact plan grants and durable progress.
export async function selectAutonomousNativePlanV1(grants:readonly NativeGrant[],checkpoint:Pick<AutonomousReferenceCheckpointV1,'scope'|'program_fact_id'|'approval_ref'>,now:number,progress:(grant:NativeGrant)=>Promise<'NOT_APPLIED'|'APPLIED'|'UNKNOWN'>):Promise<NativeGrant|null>{
 if(!Array.isArray(grants)||!grants.length||grants.length>128||!Number.isSafeInteger(now))return null;
 const plans=new Set<string>(),bindings=new Set<string>(),cases=new Set<string>();
 for(const g of grants){
  if(!g||g.purpose!=='AUTONOMOUS_NATIVE_SIMULATION_TEST_ONLY'||g.status!=='ACTIVE'||g.test_only!==true||g.production_hold!==true||g.physical_execution!==false||g.approval_ref!==checkpoint.approval_ref||!keys.every(k=>id(checkpoint.scope[k])&&g.scope[k]===checkpoint.scope[k])||g.scope.program_fact_id!==checkpoint.program_fact_id||![g.operation_plan_id,g.operation_plan_fact_id,g.binding_fact_id,g.grant_ref,g.case_ref?.id].every(id)||plans.has(g.operation_plan_id)||bindings.has(g.binding_fact_id)||cases.has(g.case_ref.id))return null;
  plans.add(g.operation_plan_id);bindings.add(g.binding_fact_id);cases.add(g.case_ref.id);
 }
 for(const g of grants){
  const p=await progress(structuredClone(g));
  if(p==='APPLIED')continue;
  if(p!=='NOT_APPLIED'&&p!=='UNKNOWN')return null;
  if(!Number.isSafeInteger(g.valid_until_ms)||g.valid_until_ms<=now)return null;
  // UNKNOWN is reconciled by the existing durable claim/readback path;
  // no alternate plan may execute while its outcome remains unresolved.
  return structuredClone(g);
 }
 return null;
}

export async function runAutonomousNativeDispatchV1(checkpoint:AutonomousReferenceCheckpointV1,ports:NativeDispatchPortsV1){
 if(!nativeAutonomousDispatchAdmissionV1())return hold('PRIVATE_NATIVE_SIMULATION_RUNTIME_REQUIRED');
 if(checkpoint.test_only!==true||checkpoint.production_hold!==true||checkpoint.action_authority!==false||checkpoint.physical_execution!==false||checkpoint.state!=='REVIEW_REQUIRED'||checkpoint.reason!=='IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED'||!id(checkpoint.source_event_ref)||!id(checkpoint.program_fact_id)||checkpoint.candidate_ids.length!==1||checkpoint.candidate_ids[0]!=='IRRIGATION_REVIEW')return hold('SCOPED_REFERENCE_REQUIRED');
 const selected=await ports.resolveCurrent(checkpoint);if(!selected)return hold('NATIVE_PLAN_OR_RESOURCE_UNAVAILABLE');
 const b=structuredClone(selected.bound),g=structuredClone(selected.grant),p=b.permit;
 const now=ports.clock();
 if(b.test_only!==true||b.production_hold!==true||b.physical_execution!==false||b.actual_quantity!==null||p.test_only!==true||p.production_hold!==true||p.physical_execution!==false||p.status!=='ACTIVE'||g.purpose!=='AUTONOMOUS_NATIVE_SIMULATION_TEST_ONLY'||g.status!=='ACTIVE'||g.test_only!==true||g.production_hold!==true||g.physical_execution!==false||!id(g.grant_ref)||!id(g.binding_fact_id)||!id(g.operation_plan_id)||!id(g.operation_plan_fact_id)||!keys.every(k=>id(checkpoint.scope[k])&&p.scope[k]===checkpoint.scope[k]&&g.scope[k]===checkpoint.scope[k])||p.scope.program_fact_id!==checkpoint.program_fact_id||g.scope.program_fact_id!==checkpoint.program_fact_id||g.approval_ref!==checkpoint.approval_ref||p.operation_plan_id!==g.operation_plan_id||p.operation_plan_fact_id!==g.operation_plan_fact_id||b.binding_fact_id!==g.binding_fact_id||!isDeepStrictEqual(p.case_ref,g.case_ref)||!Number.isSafeInteger(now)||!Number.isSafeInteger(g.valid_until_ms)||g.valid_until_ms<=now||p.valid_until_ms<=now||!await ports.grantCurrent(g))return hold('NATIVE_PREBOUND_GRANT_DENIED');
 const d=b.device,amount=b.plan_gross_mm;
 if(!d||d.mode!=='simulator'||d.adapter!=='irrigation_simulator'||![d.device_id,d.binding_ref,d.resource_ref].every(id)||![d.area_m2,d.flow_lpm,d.available_water_m3,amount,b.plan_daily_max_mm,b.reference_gross_upper_mm].every(positive)||amount>b.plan_daily_max_mm||amount>b.reference_gross_upper_mm)return hold('NATIVE_VIRTUAL_RESOURCE_OR_REFERENCE_LIMIT');
 const water=amount*d.area_m2/1000;
 if(!Number.isFinite(water)||water>d.available_water_m3)return hold('NATIVE_VIRTUAL_WATER_SHORTFALL');
 const minutes=water*1000/d.flow_lpm;
 if(!Number.isSafeInteger(b.window_start_ms)||!Number.isSafeInteger(b.window_end_ms)||b.window_start_ms>=b.window_end_ms||!Number.isFinite(minutes)||Math.max(now,b.window_start_ms)+Math.ceil(minutes*60000)>Math.min(b.window_end_ms,g.valid_until_ms,p.valid_until_ms))return hold('NATIVE_APPROVED_WINDOW_INSUFFICIENT');
 // The same plan is never reissued if another observation arrives.
 const key='native-sim-plan-'+createHash('sha256').update(JSON.stringify([keys.map(k=>g.scope[k]),g.scope.program_fact_id,g.operation_plan_id,g.operation_plan_fact_id,g.binding_fact_id])).digest('hex');
 const multi=process.env.FOP_B12_NATIVE_MULTI_OPERATION_TEST_ONLY==='1';
 if(multi&&!ports.claimDailyBudget)return hold('NATIVE_DAILY_BUDGET_CLAIM_REQUIRED');
 const claim=multi?await ports.claimDailyBudget!(key,b,g):await ports.claim(key);
 if(claim==='CAPACITY_DENIED')return hold('NATIVE_DAILY_IRRIGATION_CAP_REACHED');
 if(!['CLAIMED','RECORDED','UNKNOWN'].includes(claim))return hold('NATIVE_CLAIM_INVALID');
 if(claim==='CLAIMED'){
  if(b.plan_status!=='CREATED'&&b.plan_status!=='APPROVED'&&b.plan_status!=='READY')return hold('NATIVE_PLAN_NOT_ELIGIBLE_FOR_FIRST_ISSUE');
  if(!await ports.grantCurrent(g)||ports.clock()>=g.valid_until_ms)return hold('NATIVE_GRANT_REVOKED_AFTER_CLAIM');
  try{await ports.submitExistingNativePlan(b,g);}catch{return hold('NATIVE_DISPATCH_OUTCOME_UNKNOWN_DO_NOT_REPEAT');}
 }
 if(!await ports.grantCurrent(g)||ports.clock()>=g.valid_until_ms)return hold('NATIVE_GRANT_REVOKED_BEFORE_READBACK');
 let result:NativeResult;try{result=await ports.recordOperating(p,g);}catch{return hold('NATIVE_RECEIPT_UNVERIFIED_DO_NOT_REPEAT');}
 const r=result.item;
 if(!id(result.fact_id)||!r||!isDeepStrictEqual(r.scope,p.scope)||r.binding_fact_id!==b.binding_fact_id||r.operation_plan_id!==p.operation_plan_id||r.operation_plan_fact_id!==p.operation_plan_fact_id||!isDeepStrictEqual(r.case_ref,p.case_ref)||!id(r.receipt_fact_id)||r.simulated_consumption.unit!=='m3'||Math.abs(r.simulated_consumption.quantity-water)>1e-9||r.simulated_consumption.actual_quantity!==null||r.simulated_water_cost.actual_cost!==null||r.actual_operating_fact_written!==false||r.test_only!==true||r.production_hold!==true||r.physical_execution!==false||r.formal_eligible!==false||r.action_authority!==false)return hold('NATIVE_OPERATING_EVIDENCE_CONFLICT');
 await ports.finish(key,result.fact_id,r.receipt_fact_id);
 return {status:claim==='CLAIMED'?'NATIVE_SIMULATED' as const:'NATIVE_REPLAY' as const,key,operating_fact_id:result.fact_id,receipt_fact_id:r.receipt_fact_id,water_m3:water,estimated_cost_minor:r.simulated_water_cost.estimated_amount_minor,actual_cost:null,test_only:true as const,production_hold:true as const,physical_execution:false as const};
}
