import test from "node:test";
import assert from "node:assert/strict";
import { readActualManagerFdwP16CaseV0, FOP_FDW_SOURCE_CONTRACT_V0 } from "./fop_fdW_p16_test_only_source_v0.js";
import { projectIrrigationOutcomeCaseV0 } from "./irrigation_outcome_case_v1.js";
const scope={tenant_id:"t",project_id:"p",group_id:"g",field_id:"field"};
function response(){
 return {source:FOP_FDW_SOURCE_CONTRACT_V0,source_method:"FDW_P16_GET",scope:{...scope},case:{
 id:"case-1",field_id:"field",crop_cycle_id:"research-2027",task_id:"P16-06",
 version:3,exact_ref:{kind:"CASE",id:"case-1",version:3,content_hash:"sha256:fdw-stored"},
 data_origin:"REAL_RECORD",synthetic:false,status:"DEFERRED",decision:{decision:"DEFER",reason:"no measurements"},
 review:{status:"SUCCEEDED",result:{native_research_binding:{binding_hash:"sha256:binding",
 archived_adr:{journal_sha256:"sha256:journal",basis_sha256:"sha256:basis",assessment_refs:[{id:"historic-1"}],
 action_authority:false,semantics:"HISTORICAL_RECORDED_APPLICABILITY_NOT_CURRENT_RECOMMENDATION"}}}}}};
}
async function within(fn:()=>Promise<void>){
 const x=process.env.FDW_REAL_MANAGER_TEST_ONLY,y=process.env.FOP_FDW_ISOLATED_READ_ONLY,z=process.env.GITHUB_EVENT_NAME;
 process.env.FDW_REAL_MANAGER_TEST_ONLY="1";process.env.FOP_FDW_ISOLATED_READ_ONLY="1";process.env.GITHUB_EVENT_NAME="pull_request";
 try{await fn();}finally{
  const vars: Record<string,string|undefined> = {
    FDW_REAL_MANAGER_TEST_ONLY:x,FOP_FDW_ISOLATED_READ_ONLY:y,GITHUB_EVENT_NAME:z,
  };
  for(const key of Object.keys(vars)){
    const value=vars[key];if(value===undefined)delete process.env[key];else process.env[key]=value;
  }
 }
}
test("authorized manager P16 persisted Case is a complete UNLINKED/UNKNOWN actual-case projection",async()=>within(async()=>{
 let n=0;const read=async()=>{n++;return response();};
 const p=projectIrrigationOutcomeCaseV0(await readActualManagerFdwP16CaseV0(scope,"case-1",read),"2026-12-01T16:00:00Z");
 assert.equal(n,1);assert.equal(p.case.version,3);assert.equal(p.case.content_hash,"sha256:fdw-stored");
 assert.equal(p.business_decision.kind,"DEFER");assert.equal(p.case_link.status,"UNLINKED");
 assert.equal(p.execution.status,"UNKNOWN");assert.equal(p.acceptance.verdict,"UNKNOWN");
 assert.equal(p.outcome.status,"UNKNOWN");assert.equal(p.cost.total_actual_cost,null);
 assert.equal(p.science.current_observed_root_zone,"HOLD");
}));
test("no private flag, unverified provider or other field/tenant cannot consume",async()=>{
 await assert.rejects(()=>readActualManagerFdwP16CaseV0(scope,"case-1",async()=>response()),/FOP_FDW_PRIVATE_RUNTIME_ONLY/);
 await within(async()=>{
  const v=response();v.case.field_id="other";
  await assert.rejects(()=>readActualManagerFdwP16CaseV0(scope,"case-1",async()=>v),/FOP_FDW_CURRENT_CASE_EXACT_REFERENCE_UNVERIFIED/);
  const f=response();f.scope.tenant_id="foreign";
  await assert.rejects(()=>readActualManagerFdwP16CaseV0(scope,"case-1",async()=>f),/FOP_FDW_MANAGER_SCOPE_MISMATCH/);
  const fake=response();fake.source_method="CLIENT_SUBMITTED_OBJECT";
  await assert.rejects(()=>readActualManagerFdwP16CaseV0(scope,"case-1",async()=>fake),/FOP_FDW_AUTHORIZED_SOURCE_NOT_PROVEN/);
  const bad=response();bad.case.exact_ref.content_hash="";
  await assert.rejects(()=>readActualManagerFdwP16CaseV0(scope,"case-1",async()=>bad),/FOP_FDW_CURRENT_CASE_EXACT_REFERENCE_UNVERIFIED/);
 });
});
