import { test } from "node:test";
import assert from "node:assert/strict";
import { prepareP16NativeApprovalIntentV0 } from "./fop_p16_native_approval_intent_v0.js";
import type { AoActAuthContextV0 } from "../../auth/ao_act_authz_v0.js";

test("B1 source preparation: exact approved P16-04 only; no automatic native authority", async () => {
  const env = ["FDW_REAL_MANAGER_TEST_ONLY","FOP_FDW_ISOLATED_READ_ONLY","GITHUB_EVENT_NAME","GEOX_RUNTIME_ENV"];
  const prior = env.map(k=>process.env[k]);
  try {
    process.env[env[0]]="1";process.env[env[1]]="1";process.env[env[2]]="pull_request";process.env[env[3]]="test";
    const scope={tenant_id:"t",project_id:"p",group_id:"g",field_id:"f"};
    const expected={kind:"CASE" as const,id:"c",version:5,content_hash:"sha256:"+"a".repeat(64)};
    const nativeAuth:AoActAuthContextV0={...scope,actor_id:"operator",token_id:"token",role:"admin",scopes:["approval.request"],allowed_field_ids:["f"]};
    const c={id:"c",version:5,exact_ref:{...expected},field_id:"f",crop_cycle_id:"cycle",synthetic:false,data_origin:"REAL_RECORD",task_id:"P16-04",status:"APPROVED",
      decision:{decision:"APPROVE",authority:"BUSINESS_ONLY_NO_EXECUTION",case_version:4,actor:"manager",at:"2026-12-01T00:00:00Z",review_call_id:"r",input_snapshot_hash:"sha256:"+"b".repeat(64),selected_alternative_id:"a"},
      review:{status:"SUCCEEDED",case_version:4,call_id:"r",input_snapshot_hash:"sha256:"+"b".repeat(64)},
      workflow_data:{contract_version:"fdw.p16-workflow.v1",execution_authority:false,zone:"f"},
      alternatives:[{id:"a",option_kind:"DOSE_OPTION",quantity:"20",unit:"mm",irrigation_method:"drip",proposal:"manual test"}]};
    const input={scope,expected,nativeAuth,timeWindow:{start_ts:Date.now()+600000,end_ts:Date.now()+1200000},
      readAuthorizedCase:async()=>({source:"fdw.p16.actual-manager-read.test-only.v0",source_method:"FDW_P16_GET",scope,case:c})};
    const r=await prepareP16NativeApprovalIntentV0(input);
    assert.equal(r.approval_request_body.parameters.irrigation_mm,20);
    assert.deepEqual(r.approval_request_body.meta.fop_case_source.case_ref,expected);
    assert.equal(r.approval_request_body.meta.allow_auto_task_issue,false);
    assert.equal(r.operation_plan_created,false);
    assert.equal(r.action_authority,false);
    for(const decision of ["REJECT","DEFER","MODIFY"]){
      c.decision.decision=decision;
      await assert.rejects(prepareP16NativeApprovalIntentV0(input),/CURRENT_APPROVED_DOSE_REQUIRED/);
    }
    c.decision.decision="APPROVE";
    await assert.rejects(prepareP16NativeApprovalIntentV0({...input,expected:{...expected,version:6}}),/STALE_OR_FOREIGN_CASE/);
    await assert.rejects(prepareP16NativeApprovalIntentV0({...input,nativeAuth:{...nativeAuth,allowed_field_ids:["other"]}}),/INDEPENDENT_NATIVE/);
    c.alternatives[0].unit="m3";
    await assert.rejects(prepareP16NativeApprovalIntentV0(input),/EXACT_MM_DOSE_REQUIRED/);
    c.alternatives[0].unit="mm";
    c.decision.selected_alternative_id="";
    await assert.rejects(prepareP16NativeApprovalIntentV0(input),/EXPLICIT_SELECTED_ALTERNATIVE_REQUIRED/);
    process.env[env[2]]="push";
    await assert.rejects(prepareP16NativeApprovalIntentV0(input),/ISOLATED_ONLY/);
  } finally { for(let i=0;i<env.length;i++){const value=prior[i];if(value===undefined)delete process.env[env[i]];else process.env[env[i]]=value;} }
});
