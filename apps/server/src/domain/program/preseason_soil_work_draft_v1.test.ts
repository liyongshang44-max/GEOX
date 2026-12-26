import assert from "node:assert/strict";
import {test} from "node:test";
import {preparePreseasonSoilWorkDraftV1,prepareSourceBoundMeasureV1} from "./preseason_soil_work_draft_v1.js";

const fixture=()=>({
  scope:{tenant_id:"t1",project_id:"p1",group_id:"g1",field_id:"f1",actor_id:"m1"},
  currentProgram:{fact_id:"program-fact-1",source:"manager/field-program/v1",payload:{
    tenant_id:"t1",project_id:"p1",group_id:"g1",field_id:"f1",program_id:"program-1",season_id:"season-1",status:"DRAFT"}},
  basis:{fact_id:"basis-1",snapshot:{scope:{tenant_id:"t1",project_id:"p1",group_id:"g1",field_id:"f1",season_id:"season-1",zone_id:null}},
    basis:{program_id:"program-1",program_fact_id:"program-fact-1",status:"PARTIAL",authority_state:"TRACE_ONLY",test_only:true,action_authority:false,production_eligible:false}},
  intent:{request_id:"request-1",expected_program_fact_id:"program-fact-1",basis_fact_id:"basis-1",reason:"Obtain current soil test report",responsible_party:null},
});
test("draft retains exact program and basis without asserting assignment, sampling or science",()=>{
  const i=fixture(),d=preparePreseasonSoilWorkDraftV1(i);
  assert.equal(d.program_fact_id,i.currentProgram.fact_id);assert.equal(d.basis_fact_id,i.basis.fact_id);
  assert.equal(d.status,"DRAFT");assert.equal(d.expected_deliverable,"SOIL_TEST_REPORT");
  assert.equal(d.responsible_party,null);assert.equal(d.sampling_plan_fact_id,null);assert.equal(d.report_revision_ref,null);
  assert.equal(d.persisted,false);assert.equal(d.action_authority,false);assert.equal(d.production_eligible,false);
  assert.equal(d.scientific_qualification,"NOT_ESTABLISHED");
});
test("same request is deterministic; modified intent keeps identity but changes digest",()=>{
  const i=fixture(),d=preparePreseasonSoilWorkDraftV1(i);
  assert.deepEqual(d,preparePreseasonSoilWorkDraftV1(fixture()));
  i.intent.reason="Revised soil information need";
  const other=preparePreseasonSoilWorkDraftV1(i);
  assert.equal(other.work_id,d.work_id);assert.notEqual(other.intent_sha256,d.intent_sha256);
});
test("cross-scope and wrong season are rejected",()=>{
  for(const k of ["tenant_id","project_id","group_id","field_id"] as const){
    const i=fixture();i.basis.snapshot.scope[k]="other";
    assert.throws(()=>preparePreseasonSoilWorkDraftV1(i),/WORK_SCOPE_MISMATCH/);
    const j=fixture();j.currentProgram.payload[k]="other";
    assert.throws(()=>preparePreseasonSoilWorkDraftV1(j),/WORK_SCOPE_MISMATCH/);
  }
  const i=fixture();i.basis.snapshot.scope.season_id="other";
  assert.throws(()=>preparePreseasonSoilWorkDraftV1(i),/WORK_BASIS_MISMATCH/);
});
test("stale version and mismatched basis are rejected",()=>{
  const i=fixture();i.intent.expected_program_fact_id="old";
  assert.throws(()=>preparePreseasonSoilWorkDraftV1(i),/WORK_VERSION_CONFLICT/);
  const j=fixture();j.basis.basis.program_fact_id="old";
  assert.throws(()=>preparePreseasonSoilWorkDraftV1(j),/WORK_BASIS_MISMATCH/);
  const k=fixture();k.intent.basis_fact_id="other";
  assert.throws(()=>preparePreseasonSoilWorkDraftV1(k),/WORK_VERSION_CONFLICT/);
});
test("active programs, promoted basis and injected execution fields are rejected",()=>{
  const i=fixture();i.currentProgram.payload.status="ACTIVE";
  assert.throws(()=>preparePreseasonSoilWorkDraftV1(i),/WORK_PROGRAM_NOT_DRAFT/);
  const j=fixture();j.basis.basis.action_authority=true;
  assert.throws(()=>preparePreseasonSoilWorkDraftV1(j),/WORK_BASIS_MISMATCH/);
  for(const extra of [{executor_id:"x"},{status:"ASSIGNED"},{required_points:5},{sampling_plan_fact_id:"fake"},{scientific_qualification:"QUALIFIED"}]){
    const k=fixture();assert.throws(()=>preparePreseasonSoilWorkDraftV1({...k,intent:{...k.intent,...extra}}),/WORK_INTENT_INVALID/);
  }
});

test("optional manager window and resource need retain legacy draft identity and reject invalid details",()=>{
 const i=fixture(),old=preparePreseasonSoilWorkDraftV1(i);
 const details={declared_work_window:{start_date:"2027-02-01",end_date:"2027-02-05"},declared_resource_need:"Request laboratory sampling quotation"};
 const d=preparePreseasonSoilWorkDraftV1({...i,intent:{...i.intent,...details}});
 assert.equal(d.work_id,old.work_id);assert.notEqual(d.intent_sha256,old.intent_sha256);
 assert.deepEqual(d.declared_work_window,details.declared_work_window);assert.equal(d.declared_resource_need,details.declared_resource_need);
 assert.equal(d.work_window_semantics,"MANAGER_DECLARED_NOT_SCIENTIFIC_WINDOW");assert.equal(d.resource_need_semantics,"DECLARED_NOT_RESERVED_OR_CONFIRMED");
 assert.equal(d.action_authority,false);assert.equal(d.status,"DRAFT");assert.equal(Object.hasOwn(old,"declared_work_window"),false);assert.equal(Object.hasOwn(old,"resource_need_semantics"),false);
 for(const extra of [{declared_work_window:{start_date:"2027-02-30",end_date:"2027-03-01"}},{declared_work_window:{start_date:"2027-03-01",end_date:"2027-02-01"}},{declared_work_window:{...details.declared_work_window,scientific:true}},{declared_resource_need:""},{declared_resource_need:null}]){
  assert.throws(()=>preparePreseasonSoilWorkDraftV1({...i,intent:{...i.intent,...extra}}),/WORK_INTENT_INVALID/);
 }
});

test("select exact reference candidate without injecting testing scope or authority",()=>{
 const i=fixture(),sel={reference_result_sha256:"a".repeat(64),sample_id:"sample-1",row_number:2,source_confirmation_fact_id:"report-1"};
 const candidate={kind:"SOIL_LAB_FOLLOWUP",status:"CANDIDATE_ONLY",sample_id:sel.sample_id,row_number:sel.row_number,source_confirmation_fact_id:sel.source_confirmation_fact_id,dispatch_authority:false,requires_representative_sample_confirmation:true,requested_tests:["BUFFER_PH_OR_LIME_REQUIREMENT"],reason_code:"BELOW_TARGET_PH"};
 const b={...i.basis,basis:{...i.basis.basis,manager_soil_report:{confirmation_fact_id:"report-1"},manager_soil_diagnosis:{result_sha256:sel.reference_result_sha256,result:{status:"REFERENCE_EVALUATED",test_only:true,action_authority:false,scientific_qualification:"NOT_ESTABLISHED",report_ref:{confirmation_fact_id:"report-1"},candidate_work:[candidate]}}}};
 const intent={...i.intent,reference_candidate:sel};
 const d=preparePreseasonSoilWorkDraftV1({...i,basis:b,intent});
 assert.deepEqual(d.reference_candidate,sel);assert.deepEqual(d.reference_candidate_binding?.requested_tests,candidate.requested_tests);
 assert.equal(d.reference_candidate_binding?.action_authority,false);assert.equal(d.status,"DRAFT");
 assert.equal(Object.hasOwn(preparePreseasonSoilWorkDraftV1(i),"reference_candidate_binding"),false);
 assert.throws(()=>preparePreseasonSoilWorkDraftV1({...i,intent}),/WORK_REFERENCE_CANDIDATE_MISMATCH/);
 for(const ref of [{...sel,sample_id:"wrong"},{...sel,reference_result_sha256:"b".repeat(64)},{...sel,source_confirmation_fact_id:"wrong"}]){
  assert.throws(()=>preparePreseasonSoilWorkDraftV1({...i,basis:b,intent:{...intent,reference_candidate:ref}}),/WORK_REFERENCE_CANDIDATE_MISMATCH/);
 }
 assert.throws(()=>preparePreseasonSoilWorkDraftV1({...i,basis:b,intent:{...intent,reference_candidate:{...sel,requested_tests:["fake"]}}}),/WORK_INTENT_INVALID/);
});

test("verified sowing does not suppress an unqualified irrigation planning draft",()=>{
 const i=fixture(),p=i.currentProgram as Parameters<typeof prepareSourceBoundMeasureV1>[0];
 const scoped={...i.scope};
 const b={...i.basis,basis:{...i.basis.basis,
  manager_production_evidence:{result:{program_fact_id:p.fact_id,program_id:p.payload.program_id,season_id:p.payload.season_id,
   scope:scoped,scientific_qualification:"NOT_ESTABLISHED",action_authority:false,historical_records:[],input_sha256:"exact-input"}},
  manager_production_science:{selection:[{role:"fixture"}],result:{program_fact_id:p.fact_id,production_evidence_sha256:"exact-input",
   candidates:[{measure:{kind:"SOWING"},action_authority:false}],action_authority:false}}
 }} as unknown as Parameters<typeof prepareSourceBoundMeasureV1>[1];
 const t=prepareSourceBoundMeasureV1(p,b,"IRRIGATION",undefined,true);
 assert.equal(t.measure.kind,"IRRIGATION");
 assert.equal(t.measure.kind==="IRRIGATION"&&t.measure.gross_depth_mm,null);
 assert.equal(t.binding.action_authority,false);
 assert.equal(t.binding.science_candidate_id,undefined);
 assert.throws(()=>prepareSourceBoundMeasureV1(p,b,"SOWING",undefined,true),/WORK_PLANNING_ONLY_INVALID/);
 assert.throws(()=>prepareSourceBoundMeasureV1(p,b,"IRRIGATION","arbitrary",true),/WORK_SCIENCE_CANDIDATE_MISMATCH/);
 assert.throws(()=>prepareSourceBoundMeasureV1(p,b,"IRRIGATION"),/WORK_NO_APPLICABLE_SCIENCE_CANDIDATE/);
});
