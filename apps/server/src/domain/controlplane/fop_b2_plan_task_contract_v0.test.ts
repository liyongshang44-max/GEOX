// FOP-01B B2: pure contract regression, synthetic input only.
// No database, network HTTP, live credential, device, dispatch, or production authority.
// These tests do not qualify the persisted B1 -> B2 runtime chain.
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import type { AoActAuthContextV0 } from "../../auth/ao_act_authz_v0.js";
import { consumeFopSimulatorReceiptV1, delegateFopSimulatorReceiptV1, isFopPrivateReceiptTaskV1, isFopPrivateReceiptPlanV1 } from "./fop_private_receipt_boundary_v1.js";
import {modelPreparedIrrigationSimulationTestOnlyV1, type IrrigationExecutionPreparationV1} from "./irrigation_action_mapping_v1.js";
import { buildOperationPlanTransitionV1, type OperationPlanTransitionInputV1 } from "../operations/operation_plan_transition_builder_v1.js";
import { buildAoActTaskFromReadyOperationPlanV1, type AoActTaskFromReadyOperationPlanInputV1 } from "./ao_act_task_from_operation_plan_builder_v1.js";

const scope = {tenant_id:"b2_unit_t",project_id:"b2_unit_p",group_id:"b2_unit_g",field_id:"b2_unit_f",zone_id:null};
const caseRef = {kind:"CASE",id:"b2_unit_case",version:4,content_hash:"sha256:"+"a".repeat(64)};
const window = {start_ts:1000000,end_ts:2000000};
const source = {case_ref:caseRef,scope:{tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id},selected_alternative:{id:"b2_unit_option",option_kind:"DOSE_OPTION",quantity:"12",unit:"mm",irrigation_method:"drip"},evidence_class:"TEST_ONLY"};
const proposal = {issuer:{kind:"human",id:"unit_requester",namespace:"fop_p16_native_approval_intent_v0"},action_type:"IRRIGATE",target:{kind:"field",ref:scope.field_id},time_window:window,parameter_schema:{keys:[{name:"irrigation_mm",type:"number",min:0}]},parameters:{irrigation_mm:12},constraints:{},meta:{source:"FOP_P16_BUSINESS_DECISION_TEST_ONLY",fop_case_source:source,no_direct_execution:true,skip_auto_task_issue:true,allow_auto_task_issue:false,scientific_qualification:"UNKNOWN"}};

function fixture() {
  const plan = {...scope,operation_plan_id:"b2_unit_plan",spatial_scope:{field_id:scope.field_id,zone_id:null},source:"FOP_P16_BUSINESS_DECISION_TEST_ONLY",business_case_source:structuredClone(source),recommendation_id:null,recommendation_fact_id:null,approval_request_id:"b2_unit_request",approval_request_fact_id:"b2_unit_request_fact",approval_request_transition_fact_id:"b2_unit_approved_fact",approval_decision:"APPROVE",approval_decision_fact_id:"b2_unit_decision_fact",source_approval_decision_id:"b2_unit_decision",action_type:"IRRIGATE",target:structuredClone(proposal.target),parameters:structuredClone(proposal.parameters),time_window:{...window},irrigation_method:"drip",status:"CREATED",act_task_id:null,receipt_fact_id:null};
  const index = {...scope,operation_plan_id:plan.operation_plan_id,approval_request_id:plan.approval_request_id,approval_decision_fact_id:plan.approval_decision_fact_id,recommendation_id:null,recommendation_fact_id:null,status:"CREATED",source_fact_id:"b2_unit_plan_fact",act_task_id:null,receipt_fact_id:null};
  const approved = {...scope,request_id:plan.approval_request_id,status:"APPROVED",approval_decision_fact_id:plan.approval_decision_fact_id,proposal:structuredClone(proposal)};
  const transition:OperationPlanTransitionInputV1 = {...scope,operator_id:"unit_operator",idempotency_key:"b2_unit_transition_1",transition_reason:"synthetic contract",operationPlanIndexRecord:index,operationPlanFact:{type:"operation_plan_v1",payload:plan},operationPlanFactId:"b2_unit_plan_fact",source_status:"CREATED",target_status:"APPROVED",submission_id:"b2_unit_submission_1",operation_plan_transition_id:"b2_unit_transition_1",created_ts:1000,created_at:new Date(1000).toISOString()};
  const task:AoActTaskFromReadyOperationPlanInputV1 = {...scope,operator_id:"unit_operator",idempotency_key:"b2_unit_task",projection_reason:"synthetic contract",operationPlanIndexRecord:{...index,status:"READY",source_fact_id:"b2_unit_ready_fact"},operationPlanFact:{type:"operation_plan_v1",payload:plan},operationPlanFactId:"b2_unit_plan_fact",approvalRequestTransition:{type:"approval_request_v1",payload:approved},approvalRequestFactId:"b2_unit_approved_fact",submission_id:"b2_unit_task_submission",created_at:new Date(2000).toISOString()};
  return {plan,index,approved,transition,task};
}

test("B2 contract: native H39 transitions preserve B1 plan and approval linkage without issuing tasks",()=>{
  const {plan,index,transition}=fixture();
  const original=structuredClone(transition);
  const approved=buildOperationPlanTransitionV1(transition);
  assert.equal(approved.status,"OPERATION_PLAN_TRANSITION_RECORDED");
  assert.equal(approved.operation_plan_transition_v1?.status,"APPROVED");
  assert.equal(approved.operation_plan_transition_v1?.operation_plan_id,plan.operation_plan_id);
  assert.equal(approved.operation_plan_transition_v1?.approval_request_id,plan.approval_request_id);
  assert.equal(approved.operation_plan_transition_v1?.decision_fact_id,plan.approval_decision_fact_id);
  assert.equal(approved.operation_plan_fact_id,"b2_unit_plan_fact");
  assert.deepEqual(transition,original);
  const ready=buildOperationPlanTransitionV1({...transition,source_status:"APPROVED",target_status:"READY",idempotency_key:"b2_unit_transition_2",operation_plan_transition_id:"b2_unit_transition_2",operationPlanIndexRecord:{...index,status:"APPROVED"}});
  assert.equal(ready.status,"OPERATION_PLAN_TRANSITION_RECORDED");
  assert.equal(ready.operation_plan_transition_v1?.status,"READY");
  for(const result of [approved,ready]){
    assert.equal(result.task_created,false);
    assert.equal(result.dispatch_created,false);
    assert.equal(result.receipt_created,false);
    assert.equal(result.roi_created,false);
    assert.equal(result.field_memory_created,false);
    assert.equal(result.no_direct_execution,true);
  }
});

test("B2 contract: H39 rejects incorrect lifecycle, missing source, scope drift, and existing downstream object",()=>{
  const {index,transition}=fixture();
  const cases:Array<[Partial<OperationPlanTransitionInputV1>,string]>=[
    [{source_status:"APPROVED",target_status:"READY"},"REJECTED_SOURCE_STATUS_MISMATCH"],
    [{target_status:"READY"},"REJECTED_INVALID_TRANSITION"],
    [{operationPlanFact:null},"REJECTED_OPERATION_PLAN_NOT_FOUND"],
    [{field_id:"foreign_field"},"REJECTED_SCOPE_MISMATCH"],
    [{operationPlanIndexRecord:{...index,act_task_id:"existing"}},"REJECTED_DOWNSTREAM_ALREADY_CREATED"],
  ];
  for(const [patch,status] of cases){
    const result=buildOperationPlanTransitionV1({...transition,...patch});
    assert.equal(result.status,status);
    assert.equal(result.operation_plan_transition_created,false);
    assert.equal(result.operation_plan_transition_v1,null);
  }
});

test("B2 contract: H40 projects exact approved B1 dose and window with native fact references, not a recommendation",()=>{
  const {plan,task}=fixture();
  const original=structuredClone(task);
  const result=buildAoActTaskFromReadyOperationPlanV1(task);
  assert.equal(result.submission.status,"AO_ACT_TASK_PROJECTED");
  assert.ok(result.aoActTaskRequest);
  const request=result.aoActTaskRequest;
  assert.equal(request.operation_plan_id,plan.operation_plan_id);
  assert.equal(request.approval_request_id,plan.approval_request_id);
  assert.equal(request.action_type,"IRRIGATE");
  assert.deepEqual(request.target,proposal.target);
  assert.deepEqual(request.parameters,proposal.parameters);
  assert.deepEqual(request.parameter_schema,proposal.parameter_schema);
  assert.deepEqual(request.time_window,window);
  assert.deepEqual(request.constraints,proposal.constraints);
  const meta=request.meta as Record<string,unknown>;
  assert.equal(meta.operation_plan_fact_id,"b2_unit_plan_fact");
  assert.equal(meta.approval_request_fact_id,"b2_unit_approved_fact");
  assert.equal(meta.approval_decision_fact_id,plan.approval_decision_fact_id);
  assert.equal(meta.recommendation_id,null);
  assert.equal(meta.recommendation_fact_id,null);
  assert.equal(result.submission.operation_plan_index_source_fact_id,"b2_unit_ready_fact");
  assert.equal(result.submission.task_created,false);
  assert.equal(result.submission.dispatch_created,false);
  assert.equal(result.submission.receipt_created,false);
  assert.equal(result.submission.acceptance_created,false);
  assert.equal(result.submission.roi_created,false);
  assert.equal(result.submission.field_memory_created,false);
  assert.deepEqual(task,original);
});

test("B2 contract: H40 denies not-ready, scope mismatch, missing or foreign approval, and auto-issue flag drift",()=>{
  const {task,index,approved,plan}=fixture();
  const cases:Array<[Partial<AoActTaskFromReadyOperationPlanInputV1>,string]>=[
    [{operationPlanIndexRecord:index},"REJECTED_OPERATION_PLAN_NOT_READY"],
    [{operationPlanIndexRecord:{...index,status:"APPROVED"}},"REJECTED_OPERATION_PLAN_NOT_READY"],
    [{operationPlanIndexRecord:null},"REJECTED_OPERATION_PLAN_NOT_FOUND"],
    [{field_id:"foreign_field"},"REJECTED_SCOPE_MISMATCH"],
    [{operationPlanIndexRecord:{...index,status:"READY",act_task_id:"existing"}},"REJECTED_TASK_ALREADY_CREATED"],
    [{operationPlanFact:{type:"operation_plan_v1",payload:{...plan,approval_decision:"REJECT"}}},"REJECTED_INVALID_INPUT"],
    [{approvalRequestTransition:null},"REJECTED_APPROVAL_REQUEST_NOT_FOUND"],
    [{approvalRequestTransition:{type:"approval_request_v1",payload:{...approved,status:"PENDING"}}},"REJECTED_APPROVAL_REQUEST_NOT_APPROVED"],
    [{approvalRequestTransition:{type:"approval_request_v1",payload:{...approved,request_id:"foreign_request"}}},"REJECTED_APPROVAL_REQUEST_NOT_APPROVED"],
    [{approvalRequestTransition:{type:"approval_request_v1",payload:{...approved,field_id:"foreign_field"}}},"REJECTED_SCOPE_MISMATCH"],
    [{approvalRequestTransition:{type:"approval_request_v1",payload:{...approved,proposal:{...proposal,meta:{...proposal.meta,allow_auto_task_issue:true}}}}},"REJECTED_APPROVAL_REQUEST_NOT_APPROVED"],
  ];
  for(const [patch,status] of cases){
    const result=buildAoActTaskFromReadyOperationPlanV1({...task,...patch});
    assert.equal(result.submission.status,status);
    assert.equal(result.aoActTaskRequest,null);
    assert.equal(result.submission.task_created,false);
    assert.equal(result.submission.dispatch_created,false);
  }
});

function simulationInput(): IrrigationExecutionPreparationV1 {
  const {plan}=fixture();
  const {tenant_id,project_id,group_id,field_id}=scope;
  const scoped={tenant_id,project_id,group_id,field_id};
  return {
    task:{...scoped,act_task_id:"sim_task",operation_plan_id:plan.operation_plan_id,
      approval_request_id:plan.approval_request_id,action_type:"IRRIGATE",
      target:{kind:"field",ref:field_id},parameters:{irrigation_mm:12},time_window:{start_ts:1000000,end_ts:1600000}},
    task_fact_id:"sim_task_fact",
    configuration:{evidence_class:"TEST_ONLY",source_ref:"explicit-virtual-scenario",depth_basis:"GROSS_APPLIED",
      coverage:{...scoped,kind:"ISOLATED_VIRTUAL_COVERAGE",coverage_ref:"virtual-area",area_m2:10},
      binding:{...scoped,kind:"DECLARED_TEST_CONFIGURATION",binding_ref:"virtual-binding",device_id:"virtual-device",
        valve_id:"virtual-valve",adapter_type:"irrigation_simulator",flow_lpm:120},
      application_efficiency:null,efficiency_source_ref:null}
  };
}
test("B3 simulator model: derive quantities from exact prepared gross dose, never report physical metering",()=>{
  const input=simulationInput(),before=structuredClone(input);
  const result=modelPreparedIrrigationSimulationTestOnlyV1(input,1000000);
  assert.equal(result.status,"SIMULATED_MODEL_RESULT_TEST_ONLY");
  if(result.status!=="SIMULATED_MODEL_RESULT_TEST_ONLY")throw Error("model rejected");
  assert.equal(result.simulated_calculated_volume_l,120);
  assert.equal(result.simulated_duration_sec,60);
  assert.equal(result.effective_target_l,null);
  assert.deepEqual(result.virtual_execution_time,{start_ts:1000000,end_ts:1060000});
  assert.deepEqual(result.approved_window,input.task.time_window);
  assert.equal(result.actual_metered_volume_l,null);
  assert.equal(result.actual_execution_duration_sec,null);
  assert.equal(result.measurement_kind,"SIMULATED_CALCULATED_NOT_METERED");
  assert.equal(result.formal_eligible,false);
  assert.equal(result.physical_execution,false);
  assert.equal(result.action_authority,false);
  assert.equal(result.declared_test_binding.authority_verified,false);
  assert.deepEqual(input,before);
});
test("B3 simulator model: effective depth uses declared efficiency and variable flow",()=>{
  const input=simulationInput();
  input.configuration.depth_basis="EFFECTIVE_INFILTRATION";
  input.configuration.application_efficiency=0.8;
  input.configuration.efficiency_source_ref="virtual-efficiency";
  input.configuration.binding.flow_lpm=60;
  const r=modelPreparedIrrigationSimulationTestOnlyV1(input,1000000);
  assert.equal(r.status,"SIMULATED_MODEL_RESULT_TEST_ONLY");
  if(r.status!=="SIMULATED_MODEL_RESULT_TEST_ONLY")throw Error("model rejected");
  assert.equal(r.gross_target_l,150);
  assert.equal(r.effective_target_l,120);
  assert.equal(r.simulated_calculated_volume_l,150);
  assert.equal(r.simulated_duration_sec,150);
  assert.equal(r.actual_metered_volume_l,null);
});
test("B3 simulator model: reject early, expired, insufficient remaining window, missing efficiency and cross-field binding",()=>{
  const cases:[IrrigationExecutionPreparationV1,number,string][]=[];
  cases.push([simulationInput(),999999,"APPROVED_WINDOW_NOT_STARTED"]);
  cases.push([simulationInput(),1600000,"APPROVED_WINDOW_EXPIRED"]);
  cases.push([simulationInput(),1540001,"INSUFFICIENT_APPROVED_WINDOW"]);
  const eff=simulationInput();eff.configuration.depth_basis="EFFECTIVE_INFILTRATION";
  cases.push([eff,1000000,"EFFICIENCY_REQUIRED"]);
  const wrong=simulationInput();wrong.configuration.binding.field_id="wrong";
  cases.push([wrong,1000000,"SCOPE_MISMATCH"]);
  for(const [input,ts,reason] of cases){
    const r=modelPreparedIrrigationSimulationTestOnlyV1(input,ts);
    assert.equal(r.status,"REJECTED");
    if(r.status!=="REJECTED")throw Error("unexpected model success");
    assert.equal(r.reason,reason);
  }
});

test("FOP receipt boundary: persisted private source is recognized without caller metadata",()=>{
  assert.equal(isFopPrivateReceiptTaskV1({meta:{source:"OPERATION_PLAN_READY_V1",recommendation_id:null,recommendation_fact_id:null}}),true);
  assert.equal(isFopPrivateReceiptTaskV1({meta:{source:"OPERATION_PLAN_READY_V1",recommendation_id:"recommendation"}}),false);
  assert.equal(isFopPrivateReceiptTaskV1({meta:{evidence_class:"TEST_ONLY"}}),false);
  assert.equal(isFopPrivateReceiptPlanV1({source:"FOP_P16_BUSINESS_DECISION_TEST_ONLY"}),true);
  assert.equal(isFopPrivateReceiptPlanV1({source:"DECISION_RECOMMENDATION_V1"}),false);
});

test("FOP receipt delegation: exact in-process identity and body, one use, no HTTP flag authority",async()=>{
  const app=Fastify();
  const auth:AoActAuthContextV0={actor_id:"unit_actor",token_id:"unit_token",tenant_id:"unit_t",project_id:"unit_p",group_id:"unit_g",role:"executor",scopes:["ao_act.receipt.write","action.task.dispatch"],allowed_field_ids:["unit_f"]};
  const body={act_task_id:"unit_task",meta:{evidence_class:"TEST_ONLY",physical_execution:false}};
  app.post("/api/v1/actions/receipt",async(req,reply)=>{
    const selected=req.headers.authorization==="Bearer synthetic-other"?{...auth,actor_id:"other_actor"}:auth;
    const first=consumeFopSimulatorReceiptV1(app,selected,req.body);
    const second=consumeFopSimulatorReceiptV1(app,selected,req.body);
    assert.equal(second,false);
    return reply.code(first?200:403).send({ok:first});
  });
  try {
    await app.ready();
    const raw=await app.inject({method:"POST",url:"/api/v1/actions/receipt",payload:body,headers:{authorization:"Bearer synthetic-only","x-fop-private":"1"}});
    assert.equal(raw.statusCode,403);
    const legitimate=await delegateFopSimulatorReceiptV1(app,auth,"Bearer synthetic-only",body);
    assert.equal(legitimate.status,200);
    const wrongActor=await delegateFopSimulatorReceiptV1(app,auth,"Bearer synthetic-other",body);
    assert.equal(wrongActor.status,403);
    assert.equal(consumeFopSimulatorReceiptV1(app,auth,body),false);
    const replay=await app.inject({method:"POST",url:"/api/v1/actions/receipt",payload:body,headers:{authorization:"Bearer synthetic-only"}});
    assert.equal(replay.statusCode,403);
  } finally { await app.close(); }
});
