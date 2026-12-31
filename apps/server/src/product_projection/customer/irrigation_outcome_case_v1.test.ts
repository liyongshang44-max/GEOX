import test from "node:test";
import assert from "node:assert/strict";
import { projectIrrigationOutcomeCaseV0, type FopReadSourcesV0 } from "./irrigation_outcome_case_v1.js";

const s = { tenant_id: "tenant-a", project_id: "project-a", group_id: "group-a", field_id: "field-a" };
const ref = { kind: "CASE" as const, id: "case-a", version: 2, content_hash: "sha256:case-a-v2" };
const fact = (fact_id: string, type: string, payload: Record<string, unknown>) => ({fact_id, type, payload:{ ...s, ...payload }});
function base(): FopReadSourcesV0 {
  return { scope:{...s}, case_record:{scope:{...s},ref:{...ref},current:true,decision:"APPROVE"}, link_candidates:[], facts:[], observations:[],costs:[] };
}
function chain(): FopReadSourcesV0 {
  const a=base();
  a.link_candidates=[{ scope:{...s},case_ref:{...ref},source_authority_ref:"test-only:exact-anchor",server_verified:true,
    approval_request_fact_id:"req-fact", approval_decision_fact_id:"dec-fact",operation_plan_fact_id:"plan-fact",
    operation_plan_id:"plan-a",task_fact_id:"task-fact",receipt_fact_id:"receipt-fact",
    as_executed_fact_id:"as-fact",acceptance_fact_id:"acceptance-fact" }];
  a.facts=[
    fact("req-fact","approval_request_v1",{request_id:"req-a"}),
    fact("dec-fact","approval_decision_v1",{request_id:"req-a",decision:"APPROVE"}),
    fact("plan-fact","operation_plan_v1",{approval_request_id:"req-a",approval_decision_fact_id:"dec-fact",operation_plan_id:"plan-a"}),
    fact("task-fact","ao_act_task_v0",{act_task_id:"task-a",operation_plan_id:"plan-a"}),
    fact("receipt-fact","ao_act_receipt_v1",{act_task_id:"task-a",source_lane:"SIMULATED_DEV_ONLY",execution_time:{start_at:"2026-12-01T09:30:00Z",end_at:"2026-12-01T10:00:00Z"}}),
    fact("as-fact","as_executed_record_v1",{as_executed_id:"as-a",task_id:"task-a",receipt_id:"receipt-fact"}),
    fact("acceptance-fact","acceptance_result_v1",{as_executed_id:"as-a",operation_plan_id:"plan-a",
      task_id:"task-a",receipt_id:"receipt-fact",verdict:"PASS",source_lane:"SIMULATED_DEV_ONLY"}),
  ];
  return a;
}
function meter(category:"WATER"|"ENERGY"|"LABOR"|"EQUIPMENT"|"OTHER",amount:number,record=category) {
  return { scope:{...s},operation_plan_id:"plan-a",category,source_fact_id:"fact-"+record,
    source_record_id:record,source_type:"METER",source_authority_ref:"test-meter-"+record,evidence_refs:["exact:"+record],
    amount,currency:"CNY",quantity:amount,zero_proof:amount===0?"VERIFIED" as const:"NONE" as const,
    period_start:"2026-12-01T00:00:00Z",period_end:"2026-12-02T00:00:00Z" };
}
function observation(phase:"PRE"|"POST",value:number){
  return {scope:{...s},operation_plan_id:"plan-a",phase,source_fact_id:"sensor-"+phase,
    source_kind:"FIELD_OBSERVATION",source_authority_ref:"test-sensor-"+phase,
    observed_at:phase==="PRE"?"2026-12-01T09:00:00Z":"2026-12-01T12:00:00Z",
    depth_top_cm:0,depth_bottom_cm:30,zone_id:"zone-a",unit:"volumetric_fraction",value,
    quality:"PASS",representative:true,display_authorized:true};
}
const at="2026-12-01T14:00:00Z";
test("L03/L05: approve has no direct native approval or operation by same field guess",()=>{
 const a=base();a.facts=[fact("plan-fact","operation_plan_v1",{operation_plan_id:"plan-a",field_id:"field-a"})];
 const p=projectIrrigationOutcomeCaseV0(a,at);
 assert.equal(p.case_link.status,"UNLINKED");assert.equal(p.operation.task_id,null);assert.equal(p.rights.device_execution,false);
});
test("L01/L02: wrong case, crop cycle or stale version never inherits link",()=>{
 const a=chain();a.link_candidates[0].case_ref={...ref,id:"case-b"};
 assert.equal(projectIrrigationOutcomeCaseV0(a,at).case_link.status,"UNLINKED");
 a.link_candidates[0].case_ref={...ref,version:1};
 assert.equal(projectIrrigationOutcomeCaseV0(a,at).case_link.status,"UNLINKED");
});
test("L04: forged, duplicate and cross-tenant fact reference fail closed",()=>{
 const a=chain();a.facts=a.facts.filter(x=>x.fact_id!=="plan-fact");
 assert.equal(projectIrrigationOutcomeCaseV0(a,at).case_link.status,"CONFLICT");
 const b=chain();b.facts.find(x=>x.fact_id==="plan-fact")!.payload.tenant_id="other";
 assert.throws(()=>projectIrrigationOutcomeCaseV0(b,at),/NOT_FOUND/);
 const c=chain();c.link_candidates.push({...c.link_candidates[0]});
 assert.equal(projectIrrigationOutcomeCaseV0(c,at).case_link.status,"CONFLICT");
});
test("L06: rejected or deferred is a valid no-action business decision",()=>{
 for(const decision of ["DEFER","REJECT"] as const){
  const a=base();a.case_record.decision=decision;
  const p=projectIrrigationOutcomeCaseV0(a,at);assert.equal(p.business_decision.disposition,"NO_ACTION_BUSINESS_DECISION");
  assert.equal(p.execution.status,"UNKNOWN");assert.equal(p.outcome.status,"UNKNOWN");
 }
});
test("O01: simulated 20mm receipt and Acceptance PASS cannot establish agricultural Outcome",()=>{
 const a=chain();a.facts.find(x=>x.fact_id==="receipt-fact")!.payload.observed_parameters={irrigation_mm:20};
 const p=projectIrrigationOutcomeCaseV0(a,at);assert.equal(p.case_link.status,"EXACT_VERIFIED");
 assert.equal(p.acceptance.verdict,"PASS");assert.equal(p.outcome.status,"UNKNOWN");
 assert.equal(p.outcome.agronomic_causal_effect,"NOT_ESTABLISHED");
});
test("O02/O03/O04: forecast and depth mismatch blocked; comparable observations only show change",()=>{
 const a=chain();a.facts.find(x=>x.fact_id==="receipt-fact")!.payload.source_lane="FORMAL_OPERATION";
 a.facts.find(x=>x.fact_id==="acceptance-fact")!.payload.source_lane="FORMAL_OPERATION";
 a.observations=[observation("PRE",0.23),observation("POST",0.27)];
 const p=projectIrrigationOutcomeCaseV0(a,at);
 assert.equal(p.outcome.status,"OBSERVED_CHANGE");assert.equal(p.outcome.agronomic_causal_effect,"NOT_ESTABLISHED");
 a.observations[0].source_kind="MCFT_FORECAST";
 assert.equal(projectIrrigationOutcomeCaseV0(a,at).outcome.status,"UNKNOWN");
 a.observations[0].source_kind="FIELD_OBSERVATION";a.observations[1].depth_bottom_cm=100;
 assert.equal(projectIrrigationOutcomeCaseV0(a,at).outcome.status,"CONFLICTING_EVIDENCE");
});
test("O01: future measurement due without post-source is pending, no invented success",()=>{
 const a=chain();a.facts.find(x=>x.fact_id==="receipt-fact")!.payload.source_lane="FORMAL_OPERATION";
 a.facts.find(x=>x.fact_id==="acceptance-fact")!.payload.source_lane="FORMAL_OPERATION";a.measurement_due_at="2026-12-03T00:00:00Z";
 assert.equal(projectIrrigationOutcomeCaseV0(a,at).outcome.status,"PENDING_MEASUREMENT");
});
test("C01/C02/C03/C04: absent is null, manual zero unknown, meter zero verified, missing other buckets stays null",()=>{
 const a=chain();
 let p=projectIrrigationOutcomeCaseV0(a,at);
 assert.equal(p.cost.buckets[0].basis_status,"NO_RECORD");assert.equal(p.cost.total_actual_cost,null);
 a.costs=[{...meter("WATER",0),source_type:"manual"}];
 p=projectIrrigationOutcomeCaseV0(a,at);
 assert.equal(p.cost.buckets[0].basis_status,"UNKNOWN");assert.equal(p.cost.buckets[0].value,null);
 a.costs=[meter("WATER",0)];p=projectIrrigationOutcomeCaseV0(a,at);
 assert.equal(p.cost.buckets[0].basis_status,"MEASURED_ZERO");assert.equal(p.cost.buckets[0].value,0);
 assert.equal(p.cost.total_actual_cost,null);
 a.costs=[meter("WATER",0),meter("ENERGY",8),meter("LABOR",12),meter("EQUIPMENT",3)];
 p=projectIrrigationOutcomeCaseV0(a,at);assert.equal(p.cost.basis_status,"COMPLETE");
 assert.equal(p.cost.total_actual_cost,23);assert.equal(p.cost.budget_variance,null);
});
test("C05: mixed currencies and conflicting duplicates cannot total",()=>{
 const a=chain();a.costs=[meter("WATER",3),{...meter("ENERGY",7),currency:"USD"}];
 assert.equal(projectIrrigationOutcomeCaseV0(a,at).cost.total_actual_cost,null);
 a.costs=[meter("WATER",3),{...meter("WATER",5),source_fact_id:"forged"}];
 const p=projectIrrigationOutcomeCaseV0(a,at);
 assert.equal(p.cost.buckets[0].basis_status,"CONFLICT");assert.equal(p.cost.total_actual_cost,null);
});
test("C05: identical independent cost record cannot be allocated to two categories without distinct source lines",()=>{
 const a=chain(),water=meter("WATER",10);
 // The same independently identified line is returned twice under different
 // categories. There is no cost-allocation evidence in this contract.
 a.costs=[water,{...water,category:"ENERGY" as const},meter("LABOR",3),meter("EQUIPMENT",2)];
 const conflict=projectIrrigationOutcomeCaseV0(a,at).cost;
 console.log("COST_CATEGORY_DUPLICATE_OBSERVED",{status:conflict.basis_status,total:conflict.total_actual_cost,partial:conflict.verified_partial_amount});
 assert.equal(conflict.basis_status,"CONFLICT");
 assert.equal(conflict.total_actual_cost,null);
 assert.equal(conflict.verified_partial_amount,null);
 for(const category of ["WATER","ENERGY"] as const){
  const bucket=conflict.buckets.find(b=>b.category===category)!;
  assert.equal(bucket.basis_status,"CONFLICT");
  assert.equal(bucket.value,null);
  assert(bucket.reason_codes.includes("COST_SOURCE_LINE_CATEGORY_CONFLICT"));
 }
 // Two distinct independent lines from one retained source document and
 // the exact same-category retry remain valid; no double counting.
 a.costs=[water,{...water}, {...water,category:"ENERGY" as const,source_record_id:"energy-line-2",amount:7,quantity:7},meter("LABOR",3),meter("EQUIPMENT",2)];
 const valid=projectIrrigationOutcomeCaseV0(a,at).cost;
 assert.equal(valid.basis_status,"COMPLETE");
 assert.equal(valid.total_actual_cost,22);
 assert.equal(valid.verified_partial_amount,22);
 // An unrelated plan's same source record does not affect this plan.
 a.costs.push({...water,category:"ENERGY" as const,operation_plan_id:"other-plan"});
 assert.equal(projectIrrigationOutcomeCaseV0(a,at).cost.total_actual_cost,22);
 // A foreign field is still forbidden even if the duplicate would conflict.
 a.costs.push({...water,category:"ENERGY" as const,scope:{...s,field_id:"other"}});
 assert.throws(()=>projectIrrigationOutcomeCaseV0(a,at),/NOT_FOUND/);
 console.log("COST_SOURCE_LINE_CATEGORY_READBACK",{duplicate_total:conflict.total_actual_cost,duplicate_partial:conflict.verified_partial_amount,independent_lines_total:valid.total_actual_cost});
});
test("S01: source authority does not leak cross-field case or measurements",()=>{
 const a=chain();a.case_record.scope.field_id="foreign";
 assert.throws(()=>projectIrrigationOutcomeCaseV0(a,at),/NOT_FOUND/);
 const b=chain();b.costs=[{...meter("WATER",1),scope:{...s,field_id:"other"}}];
 assert.throws(()=>projectIrrigationOutcomeCaseV0(b,at),/NOT_FOUND/);
});
test("O02: simulated chain with even qualified-looking measurements remains UNKNOWN",()=>{
 const a=chain();a.observations=[observation("PRE",0.2),observation("POST",0.4)];
 const p=projectIrrigationOutcomeCaseV0(a,at);assert.equal(p.outcome.status,"UNKNOWN");
 assert.equal(p.execution.status,"REPORTED");
});
test("C04: unverified optional OTHER cost prevents an actual-total claim",()=>{
 const a=chain();a.costs=[meter("WATER",1),meter("ENERGY",2),meter("LABOR",3),meter("EQUIPMENT",4),{...meter("OTHER",8),source_type:"manual"}];
 const p=projectIrrigationOutcomeCaseV0(a,at);assert.equal(p.cost.basis_status,"INCOMPLETE");
 assert.equal(p.cost.total_actual_cost,null);assert.equal(p.cost.verified_partial_amount,10);
});
test("L04: as-executed and Acceptance must reference the exact same receipt/task/plan",()=>{
 const a=chain();a.facts.find(x=>x.fact_id==="as-fact")!.payload.receipt_id="unrelated";
 assert.equal(projectIrrigationOutcomeCaseV0(a,at).case_link.status,"CONFLICT");
 const b=chain();b.facts.find(x=>x.fact_id==="acceptance-fact")!.payload.task_id="another-task";
 assert.equal(projectIrrigationOutcomeCaseV0(b,at).case_link.status,"CONFLICT");
 const c=chain();c.facts.find(x=>x.fact_id==="acceptance-fact")!.payload.operation_plan_id="different-plan";
 assert.equal(projectIrrigationOutcomeCaseV0(c,at).case_link.status,"CONFLICT");
});
test("O05: pre must precede actual work start; future and stale observations cannot infer Outcome",()=>{
 const a=chain();a.facts.find(x=>x.fact_id==="receipt-fact")!.payload.source_lane="FORMAL_OPERATION";
 a.facts.find(x=>x.fact_id==="acceptance-fact")!.payload.source_lane="FORMAL_OPERATION";
 a.observations=[observation("PRE",0.20),observation("POST",0.25)];
 assert.equal(projectIrrigationOutcomeCaseV0(a,at).outcome.status,"OBSERVED_CHANGE");
 a.observations[0].observed_at="2026-12-01T09:40:00Z";
 assert.equal(projectIrrigationOutcomeCaseV0(a,at).outcome.status,"INSUFFICIENT_MEASUREMENT");
 a.observations[0].observed_at="2026-11-28T00:00:00Z";
 assert.equal(projectIrrigationOutcomeCaseV0(a,at).outcome.status,"INSUFFICIENT_MEASUREMENT");
 a.observations[0].observed_at="2026-12-01T09:00:00Z";
 a.observations[1].observed_at="2026-12-02T12:00:00Z";
 assert.equal(projectIrrigationOutcomeCaseV0(a,at).outcome.status,"INSUFFICIENT_MEASUREMENT");
 a.observations[1].observed_at="2026-12-01T12:00:00Z";
 delete a.facts.find(x=>x.fact_id==="receipt-fact")!.payload.execution_time;
 assert.equal(projectIrrigationOutcomeCaseV0(a,at).outcome.status,"INSUFFICIENT_MEASUREMENT");
 assert.equal(projectIrrigationOutcomeCaseV0(a,at).outcome.observation_window_contract,"FOP_TEST_ONLY_24H_PRE_30MIN_TO_72H_POST_NOT_SCIENCE_QUALIFIED");
});
test("L01: no verified native link remains UNKNOWN even with local FDW no-action decision",()=>{
 for(const decision of ["DEFER","REJECT","APPROVE"] as const){
  const a=base();a.case_record.decision=decision;
  const p=projectIrrigationOutcomeCaseV0(a,at);
  assert.equal(p.case_link.status,"UNLINKED");assert.equal(p.execution.status,"UNKNOWN");
 }
});
