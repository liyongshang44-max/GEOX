import { test } from "node:test";
import assert from "node:assert/strict";
import { buildOperationPlanFromApprovalDecisionV1 } from "./operation_plan_from_approval_decision_builder_v1.js";

test("native H38 rejects non-recommendation source; do not forge Recommendation",()=>{
  const scope={tenant_id:"t",project_id:"p",group_id:"g",field_id:"f",zone_id:null};
  const result=buildOperationPlanFromApprovalDecisionV1({...scope,operator_id:"op",idempotency_key:"key",submission_reason:"test",
    sourceApprovalDecision:{...scope,decision:"APPROVED",source:"FOP_P16_BUSINESS_DECISION_TEST_ONLY",auto_task_issued:false},
    sourceApprovalDecisionFactId:"d",sourceApprovalRequestTransition:{...scope,status:"APPROVED",proposal:{meta:{source:"FOP_P16_BUSINESS_DECISION_TEST_ONLY"}}},
    sourceApprovalRequestFactId:"r",submission_id:"s",operation_plan_id:"p",created_ts:1,created_at:"2026-12-01T00:00:00Z"});
  assert.equal(result.status,"REJECTED_NOT_RECOMMENDATION_DERIVED");
  assert.equal(result.operation_plan_created,false);
});
