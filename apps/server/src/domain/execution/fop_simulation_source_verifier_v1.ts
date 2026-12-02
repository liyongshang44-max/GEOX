import type { Pool } from "pg";
import type { AoActAuthContextV0 } from "../../auth/ao_act_authz_v0.js";
import { isDeepStrictEqual } from "node:util";

type TenantTriple = {
  tenant_id: string;
  project_id: string;
  group_id: string;
};

type ReceiptRow = {
  fact_id: string;
  occurred_at: string;
  record_json: any;
};

type CreateAsExecutedInput = TenantTriple & {
  task_id: string;
  receipt_id?: string | null;
  simulation_authority?: AoActAuthContextV0;
};

// Native receipt + task + terminal index; no substitute prescription or meter data.
export async function resolveFopSimulationAsExecutedV1(pool: Pool,input: CreateAsExecutedInput,receipt: ReceiptRow) {
  const rp=receipt.record_json?.payload??{},m=rp.meta??{};
  if(!m.irrigation_simulation_result_v1 && m.evidence_class!=="TEST_ONLY")return null;
  const auth=input.simulation_authority;
  if(!auth||!["operator","executor"].includes(auth.role)||!auth.scopes.includes("ao_act.receipt.write")||
     !["tenant_id","project_id","group_id"].every(k=>auth[k as keyof TenantTriple]===input[k as keyof TenantTriple])||
     process.env.GEOX_RUNTIME_ENV!=="test"||process.env.NODE_ENV==="production"||
     process.env.P6_TEST_ONLY!=="1"||process.env.FOP_B1_NATIVE_TEST_ONLY!=="1"||
     process.env.FOP_B4_AS_EXECUTED_TEST_ONLY!=="1"||
     process.env.GITHUB_ACTIONS!=="true"||process.env.RUNNER_ENVIRONMENT!=="github-hosted"||
     process.env.GITHUB_REPOSITORY!=="liyongshang44-max/farm-decision-workspace"||
     process.env.GITHUB_HEAD_REF!=="acceptance/fop01b-native-b1-private"||process.env.GITHUB_EVENT_NAME!=="pull_request")
    throw Error("FOP_AS_EXECUTED_AUTHORITY_DENIED");
  const identity=(await pool.query("SELECT current_database() AS db,current_user AS principal")).rows[0];
  if(identity?.db!=="geox_p6_bc_native_test"||identity?.principal!=="geox_runtime_v1")throw Error("FOP_AS_EXECUTED_DATABASE_DENIED");
  const model=m.irrigation_simulation_result_v1;
  if(input.receipt_id!==receipt.fact_id||input.task_id!==rp.act_task_id||receipt.record_json.type!=="ao_act_receipt_v0"||
     rp.status!=="executed"||m.evidence_class!=="TEST_ONLY"||m.source_lane!=="SIMULATED_DEV_ONLY"||
     m.formal_eligible!==false||m.physical_execution!==false||m.is_simulated!==true||
     model?.status!=="SIMULATED_MODEL_RESULT_TEST_ONLY"||model.actual_metered_volume_l!==null||
     model.actual_execution_duration_sec!==null||rp.resource_usage?.water_l!==null||
     !auth.allowed_field_ids.includes(model.scope?.field_id)||model.act_task_id!==input.task_id||
     model.operation_plan_id!==rp.operation_plan_id||model.formal_eligible!==false||model.physical_execution!==false)
    throw Error("FOP_AS_EXECUTED_EXACT_SIMULATION_REQUIRED");
  const rows=(await pool.query(`SELECT f.fact_id,f.source,f.record_json FROM facts f
    WHERE record_json::jsonb#>>'{payload,tenant_id}'=$1 AND record_json::jsonb#>>'{payload,project_id}'=$2
      AND record_json::jsonb#>>'{payload,group_id}'=$3 AND record_json::jsonb#>>'{payload,act_task_id}'=$4
      AND record_json::jsonb->>'type' IN ('ao_act_task_v0','irrigation_simulation_receipt_v1','operation_plan_v1')`,
    [input.tenant_id,input.project_id,input.group_id,input.task_id])).rows;
  const task=rows.filter(x=>x.fact_id===model.source_task_fact_id&&x.source==="api/control/ao_act"&&x.record_json.type==="ao_act_task_v0");
  const sims=rows.filter(x=>x.source==="api/v1/simulators/irrigation/execute"&&x.record_json.type==="irrigation_simulation_receipt_v1"&&x.record_json.payload.receipt_fact_id===receipt.fact_id);
  const plans=rows.filter(x=>x.source==="api/control/ao_act"&&x.record_json.type==="operation_plan_v1"&&x.record_json.payload.receipt_fact_id===receipt.fact_id&&x.record_json.payload.status==="SUCCEEDED");
  if(task.length!==1||sims.length!==1||plans.length!==1)throw Error("FOP_AS_EXECUTED_NATIVE_CHAIN_REQUIRED");
  const tp=task[0].record_json.payload,sp=sims[0].record_json.payload,pp=plans[0].record_json.payload;
  const h40=(await pool.query(`SELECT fact_id FROM facts WHERE source='api/v1/actions/task/from-operation-plan'
    AND record_json::jsonb->>'type'='operator_operation_plan_task_projection_submission_v1'
    AND record_json::jsonb#>>'{payload,tenant_id}'=$1 AND record_json::jsonb#>>'{payload,project_id}'=$2
    AND record_json::jsonb#>>'{payload,group_id}'=$3 AND record_json::jsonb#>>'{payload,operation_plan_id}'=$4
    AND record_json::jsonb#>>'{payload,ao_act_task_fact_id}'=$5`,
    [input.tenant_id,input.project_id,input.group_id,rp.operation_plan_id,task[0].fact_id])).rows;
  if(h40.length!==1)throw Error("FOP_AS_EXECUTED_H40_SUBMISSION_REQUIRED");
  if(tp.field_id!==model.scope.field_id||tp.operation_plan_id!==rp.operation_plan_id||pp.operation_plan_id!==rp.operation_plan_id||
     tp.parameters?.irrigation_mm!==model.approved_depth_mm||!isDeepStrictEqual(tp.time_window,model.approved_window)||
     !isDeepStrictEqual(sp.irrigation_simulation_result_v1,model)||sp.outbox_fact_id!==m.outbox_fact_id||sp.formal_eligible!==false)
    throw Error("FOP_AS_EXECUTED_NATIVE_CHAIN_MISMATCH");
  const idx=(await pool.query(`SELECT source_fact_id,receipt_fact_id FROM operation_plan_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3
    AND field_id=$4 AND operation_plan_id=$5 AND act_task_id=$6 AND status='SUCCEEDED'`,
    [input.tenant_id,input.project_id,input.group_id,tp.field_id,rp.operation_plan_id,input.task_id])).rows;
  if(idx.length!==1||idx[0].source_fact_id!==plans[0].fact_id||idx[0].receipt_fact_id!==receipt.fact_id)throw Error("FOP_AS_EXECUTED_TERMINAL_INDEX_MISMATCH");
  return {model,task:tp,taskFactId:task[0].fact_id,simulationFactId:sims[0].fact_id,terminalPlanFactId:plans[0].fact_id};
}
