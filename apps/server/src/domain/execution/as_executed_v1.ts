import { randomUUID } from "node:crypto";

import type { Pool } from "pg";
import type { AoActAuthContextV0 } from "../../auth/ao_act_authz_v0.js";
import { isDeepStrictEqual } from "node:util";

type TenantTriple = {
  tenant_id: string;
  project_id: string;
  group_id: string;
};

type ReceiptLookupInput = TenantTriple & {
  task_id: string;
  receipt_id?: string | null;
};

type ReceiptRow = {
  fact_id: string;
  occurred_at: string;
  record_json: any;
};

type PrescriptionRow = {
  prescription_id: string;
  recommendation_id: string;
  field_id: string | null;
  season_id: string | null;
  zone_id: string | null;
  trace_id: string | null;
  operation_type: string | null;
  operation_amount: any;
};



type VariableZoneApplicationV1 = {
  zone_id: string;
  planned_amount: number;
  applied_amount: number;
  unit: string;
  coverage_percent: number;
  deviation_amount: number;
  deviation_percent: number;
  status: "APPLIED" | "PARTIAL" | "SKIPPED";
};

function normalizeVariableExecutionV1(payload: any): {
  mode: "VARIABLE_BY_ZONE";
  zone_applications: VariableZoneApplicationV1[];
  total_planned_amount: number;
  total_applied_amount: number;
  avg_coverage_percent: number;
} | null {
  const raw = payload?.meta?.variable_execution;
  if (!raw || typeof raw !== "object") return null;
  if (raw.mode !== "VARIABLE_BY_ZONE") return null;
  const zones = Array.isArray(raw.zone_applications) ? raw.zone_applications : [];
  if (!zones.length) return null;

  const normalized: VariableZoneApplicationV1[] = [];
  for (const item of zones) {
    const zone_id = typeof item?.zone_id === "string" ? item.zone_id.trim() : "";
    const unit = typeof item?.unit === "string" ? item.unit.trim() : "";
    const planned_amount = toNum(item?.planned_amount);
    const applied_amount = toNum(item?.applied_amount);
    const coverage_percent = toNum(item?.coverage_percent);
    const status = String(item?.status ?? "").trim().toUpperCase();
    if (!zone_id || !unit || planned_amount == null || planned_amount <= 0 || applied_amount == null || applied_amount < 0 || coverage_percent == null || coverage_percent < 0 || coverage_percent > 100) return null;
    if (status !== "APPLIED" && status !== "PARTIAL" && status !== "SKIPPED") return null;
    const deviation_amount = Number((applied_amount - planned_amount).toFixed(2));
    const deviation_percent = Number((((applied_amount - planned_amount) / planned_amount) * 100).toFixed(2));
    normalized.push({ zone_id, planned_amount, applied_amount, unit, coverage_percent, deviation_amount, deviation_percent, status: status as VariableZoneApplicationV1['status'] });
  }

  const total_planned_amount = Number(normalized.reduce((acc, z) => acc + z.planned_amount, 0).toFixed(2));
  const total_applied_amount = Number(normalized.reduce((acc, z) => acc + z.applied_amount, 0).toFixed(2));
  const avg_coverage_percent = Number((normalized.reduce((acc, z) => acc + z.coverage_percent, 0) / normalized.length).toFixed(2));
  return { mode: "VARIABLE_BY_ZONE", zone_applications: normalized, total_planned_amount, total_applied_amount, avg_coverage_percent };
}

type CreateAsExecutedInput = TenantTriple & {
  task_id: string;
  receipt_id?: string | null;
  simulation_authority?: AoActAuthContextV0;
};

export type AsExecutedRow = {
  as_executed_id: string;
  tenant_id: string;
  project_id: string;
  group_id: string;
  task_id: string;
  receipt_id: string;
  prescription_id: string | null;
  field_id: string | null;
  executor: any;
  planned: any;
  executed: any;
  deviation: any;
  evidence_refs: any;
  receipt_refs: any;
  log_refs: any;
  confidence: any;
  created_at: string;
  updated_at: string;
};

export type AsAppliedRow = {
  as_applied_id: string;
  as_executed_id: string;
  tenant_id: string;
  project_id: string;
  group_id: string;
  field_id: string | null;
  zone_id: string | null;
  task_id: string;
  receipt_id: string;
  prescription_id: string | null;
  geometry: any;
  coverage: any;
  application: any;
  evidence_refs: any;
  log_refs: any;
  created_at: string;
  updated_at: string;
};

function parseJsonMaybe(v: unknown): any {
  if (v && typeof v === "object") return v;
  if (typeof v !== "string" || !v.trim()) return null;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}

function toNum(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function normalizeReceiptStatus(payload: any): "CONFIRMED" | "FAILED" | "INSUFFICIENT_RECEIPT" {
  const status = String(payload?.status ?? "").trim().toUpperCase();
  const hasException = payload?.exception && typeof payload.exception === "object";
  const confirmedStatuses = new Set(["EXECUTED", "SUCCEEDED", "SUCCESS", "CONFIRMED"]);
  const failedStatuses = new Set(["NOT_EXECUTED", "FAILED", "ERROR"]);

  if (confirmedStatuses.has(status)) return "CONFIRMED";
  if (failedStatuses.has(status)) return "FAILED";
  if (hasException) return "FAILED";
  return "INSUFFICIENT_RECEIPT";
}

function dedupeArray(values: unknown[]): unknown[] {
  const seen = new Set<string>();
  const out: unknown[] = [];
  for (const item of values) {
    const key = JSON.stringify(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function buildEvidenceRefs(payload: any): unknown[] {
  const refs = Array.isArray(payload?.evidence_refs) ? payload.evidence_refs : [];
  const artifacts = Array.isArray(payload?.evidence_artifact_ids)
    ? payload.evidence_artifact_ids.map((id: unknown) => ({ artifact_id: id }))
    : [];
  const metas = Array.isArray(payload?.evidence_meta) ? payload.evidence_meta : [];
  return dedupeArray([...refs, ...artifacts, ...metas]);
}

function getByPath(source: any, path: string[]): string | null {
  let cur = source;
  for (const key of path) {
    if (!cur || typeof cur !== "object") return null;
    cur = cur[key];
  }
  if (typeof cur === "string") {
    const v = cur.trim();
    return v || null;
  }
  if (typeof cur === "number" && Number.isFinite(cur)) return String(cur);
  return null;
}

function mapAsExecutedRow(row: any): AsExecutedRow {
  return {
    as_executed_id: String(row.as_executed_id ?? ""),
    tenant_id: String(row.tenant_id ?? ""),
    project_id: String(row.project_id ?? ""),
    group_id: String(row.group_id ?? ""),
    task_id: String(row.task_id ?? ""),
    receipt_id: String(row.receipt_id ?? ""),
    prescription_id: row.prescription_id == null ? null : String(row.prescription_id),
    field_id: row.field_id == null ? null : String(row.field_id),
    executor: parseJsonMaybe(row.executor) ?? {},
    planned: parseJsonMaybe(row.planned) ?? {},
    executed: parseJsonMaybe(row.executed) ?? {},
    deviation: parseJsonMaybe(row.deviation) ?? {},
    evidence_refs: parseJsonMaybe(row.evidence_refs) ?? [],
    receipt_refs: parseJsonMaybe(row.receipt_refs) ?? [],
    log_refs: parseJsonMaybe(row.log_refs) ?? [],
    confidence: parseJsonMaybe(row.confidence) ?? {},
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

function mapAsAppliedRow(row: any): AsAppliedRow {
  return {
    as_applied_id: String(row.as_applied_id ?? ""),
    as_executed_id: String(row.as_executed_id ?? ""),
    tenant_id: String(row.tenant_id ?? ""),
    project_id: String(row.project_id ?? ""),
    group_id: String(row.group_id ?? ""),
    field_id: row.field_id == null ? null : String(row.field_id),
    zone_id: row.zone_id == null ? null : String(row.zone_id),
    task_id: String(row.task_id ?? ""),
    receipt_id: String(row.receipt_id ?? ""),
    prescription_id: row.prescription_id == null ? null : String(row.prescription_id),
    geometry: parseJsonMaybe(row.geometry) ?? {},
    coverage: parseJsonMaybe(row.coverage) ?? {},
    application: parseJsonMaybe(row.application) ?? {},
    evidence_refs: parseJsonMaybe(row.evidence_refs) ?? [],
    log_refs: parseJsonMaybe(row.log_refs) ?? [],
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

function mapReceiptRow(row: any): ReceiptRow {
  return {
    fact_id: String(row.fact_id ?? ""),
    occurred_at: String(row.occurred_at ?? ""),
    record_json: parseJsonMaybe(row.record_json) ?? {},
  };
}

function pickExecutedAmount(payload: any, plannedUnit: string | null): { amount: number | null; unit: string | null } {
  const observed = payload?.observed_parameters ?? {};
  const amountObs = toNum(observed?.amount);
  if (amountObs != null) return { amount: amountObs, unit: plannedUnit };

  const executedAmountObs = toNum(observed?.executed_amount);
  if (executedAmountObs != null) return { amount: executedAmountObs, unit: plannedUnit };

  const metricWaterAmount = Array.isArray(payload?.metrics)
    ? payload.metrics.map((item: any) => toNum(item?.water_mm_actual ?? item?.executed_amount ?? item?.amount)).find((v: number | null) => v != null)
    : null;
  if (metricWaterAmount != null) return { amount: metricWaterAmount, unit: plannedUnit };

  const water = toNum(payload?.resource_usage?.water_l);
  if (water != null && plannedUnit) {
    const unit = plannedUnit.toLowerCase();
    if (unit === "l") return { amount: water, unit: plannedUnit };
    if (unit === "m³" || unit === "m3") return { amount: water / 1000, unit: plannedUnit };
  }

  const chemicalMl = toNum(payload?.resource_usage?.chemical_ml);
  if (chemicalMl != null && plannedUnit && plannedUnit.toLowerCase() === "ml") {
    return { amount: chemicalMl, unit: plannedUnit };
  }

  return { amount: null, unit: plannedUnit };
}

function extractTraceId(payload: any): string | null {
  const candidate = getByPath(payload, ["parameters", "metadata", "trace_id"])
    || getByPath(payload, ["parameters", "trace_id"])
    || getByPath(payload, ["metadata", "trace_id"]);
  return candidate ? String(candidate) : null;
}

function buildDeviation(plannedAmount: number | null, executedAmount: number | null): any {
  if (plannedAmount == null || executedAmount == null || plannedAmount === 0) return {};
  const amount_delta = executedAmount - plannedAmount;
  const amount_delta_percent = (amount_delta / plannedAmount) * 100;
  return { amount_delta, amount_delta_percent };
}

function buildGeometry(payload: any): any {
  const coverage = payload?.execution_coverage ?? {};
  if (String(coverage?.kind ?? "") === "field") {
    return {
      type: "field_ref",
      field_ref: coverage?.ref ?? null,
    };
  }
  if (payload?.location_summary && typeof payload.location_summary === "object") {
    return {
      type: "path_summary",
      path_summary: payload.location_summary,
    };
  }
  return { type: "unknown" };
}

function buildCoverage(payload: any): any {
  const variableExecution = normalizeVariableExecutionV1(payload);
  if (variableExecution) {
    return {
      coverage_percent: variableExecution.avg_coverage_percent,
      mode: variableExecution.mode,
      zone_coverage: variableExecution.zone_applications.map((z) => ({ zone_id: z.zone_id, coverage_percent: z.coverage_percent })),
    };
  }
  const observed = payload?.observed_parameters ?? {};
  const coverage_percent = toNum(observed?.coverage_percent);
  if (coverage_percent != null) return { coverage_percent };
  if (String(payload?.execution_coverage?.kind ?? "") === "field") return { coverage_percent: 100 };
  return { coverage_percent: null };
}

async function findPrescriptionById(pool: Pool, input: TenantTriple & { prescription_id: string }): Promise<PrescriptionRow | null> {
  const q = await pool.query(
    `SELECT prescription_id, recommendation_id, field_id, season_id, zone_id, operation_type, operation_amount::jsonb AS operation_amount
       FROM prescription_contract_v1
      WHERE tenant_id = $1
        AND project_id = $2
        AND group_id = $3
        AND prescription_id = $4
      LIMIT 1`,
    [input.tenant_id, input.project_id, input.group_id, input.prescription_id]
  );
  if (!q.rows?.[0]) return null;
  const row = q.rows[0];
  return {
    prescription_id: String(row.prescription_id),
    recommendation_id: String(row.recommendation_id ?? ""),
    field_id: row.field_id == null ? null : String(row.field_id),
    season_id: row.season_id == null ? null : String(row.season_id),
    zone_id: row.zone_id == null ? null : String(row.zone_id),
    trace_id: extractTraceId(parseJsonMaybe(row.operation_amount) ?? {}),
    operation_type: row.operation_type == null ? null : String(row.operation_type),
    operation_amount: parseJsonMaybe(row.operation_amount) ?? {},
  };
}

async function findPrescriptionByRecommendation(pool: Pool, input: TenantTriple & { recommendation_id: string }): Promise<PrescriptionRow | null> {
  const q = await pool.query(
    `SELECT prescription_id, recommendation_id, field_id, season_id, zone_id, operation_type, operation_amount::jsonb AS operation_amount
       FROM prescription_contract_v1
      WHERE tenant_id = $1
        AND project_id = $2
        AND group_id = $3
        AND recommendation_id = $4
      ORDER BY updated_at DESC, created_at DESC
      LIMIT 1`,
    [input.tenant_id, input.project_id, input.group_id, input.recommendation_id]
  );
  if (!q.rows?.[0]) return null;
  const row = q.rows[0];
  return {
    prescription_id: String(row.prescription_id),
    recommendation_id: String(row.recommendation_id ?? ""),
    field_id: row.field_id == null ? null : String(row.field_id),
    season_id: row.season_id == null ? null : String(row.season_id),
    zone_id: row.zone_id == null ? null : String(row.zone_id),
    trace_id: extractTraceId(parseJsonMaybe(row.operation_amount) ?? {}),
    operation_type: row.operation_type == null ? null : String(row.operation_type),
    operation_amount: parseJsonMaybe(row.operation_amount) ?? {},
  };
}

async function resolvePrescription(pool: Pool, params: { tenant: TenantTriple; task_id: string; receipt: ReceiptRow }): Promise<{ prescription: PrescriptionRow | null; confidence: number; resolved_by: string }> {
  const payload = params.receipt.record_json?.payload ?? {};

  const directCandidates = [
    getByPath(payload, ["observed_parameters", "prescription_id"]),
    getByPath(payload, ["parameters", "prescription_id"]),
    getByPath(payload, ["prescription_id"]),
  ].filter(Boolean) as string[];

  for (const candidate of directCandidates) {
    const found = await findPrescriptionById(pool, { ...params.tenant, prescription_id: candidate });
    if (found) return { prescription: found, confidence: 0.95, resolved_by: "receipt_payload_prescription_id" };
  }

  const taskFacts = await pool.query(
    `SELECT record_json::jsonb AS record_json
       FROM facts
      WHERE (record_json::jsonb#>>'{payload,tenant_id}') = $1
        AND (record_json::jsonb#>>'{payload,project_id}') = $2
        AND (record_json::jsonb#>>'{payload,group_id}') = $3
        AND (
          (record_json::jsonb#>>'{payload,act_task_id}') = $4
          OR (record_json::jsonb#>>'{payload,command_id}') = $4
          OR (record_json::jsonb#>>'{payload,task_id}') = $4
          OR (record_json::jsonb#>>'{payload,proposal,meta,act_task_id}') = $4
          OR (record_json::jsonb#>>'{payload,proposal,meta,task_id}') = $4
        )
      ORDER BY occurred_at DESC, fact_id DESC
      LIMIT 20`,
    [params.tenant.tenant_id, params.tenant.project_id, params.tenant.group_id, params.task_id]
  );

  let recommendationIdCandidate: string | null = getByPath(payload, ["recommendation_id"]);

  for (const row of taskFacts.rows ?? []) {
    const fact = parseJsonMaybe(row.record_json) ?? {};
    const factPayload = fact?.payload ?? {};
    const candidate =
      getByPath(factPayload, ["meta", "prescription_id"]) ||
      getByPath(factPayload, ["parameters", "prescription_id"]) ||
      getByPath(factPayload, ["prescription_id"]) ||
      getByPath(factPayload, ["proposal", "parameters", "prescription_id"]) ||
      getByPath(factPayload, ["proposal", "meta", "prescription_id"]);
    if (candidate) {
      const found = await findPrescriptionById(pool, { ...params.tenant, prescription_id: candidate });
      if (found) return { prescription: found, confidence: 0.85, resolved_by: "task_or_approval_fact_prescription_id" };
    }
    if (!recommendationIdCandidate) {
      recommendationIdCandidate =
        getByPath(factPayload, ["meta", "recommendation_id"]) ||
        getByPath(factPayload, ["recommendation_id"]) ||
        getByPath(factPayload, ["proposal", "meta", "recommendation_id"]);
    }
  }

  if (recommendationIdCandidate) {
    const foundByRecommendation = await findPrescriptionByRecommendation(pool, {
      ...params.tenant,
      recommendation_id: recommendationIdCandidate,
    });
    if (foundByRecommendation) {
      return { prescription: foundByRecommendation, confidence: 0.65, resolved_by: "recommendation_link" };
    }
  }

  return { prescription: null, confidence: 0.3, resolved_by: "not_found" };
}

// Native receipt + task + terminal index; no substitute prescription or meter data.
async function resolveFopSimulationAsExecutedV1(pool: Pool,input: CreateAsExecutedInput,receipt: ReceiptRow) {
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

function toAsExecutedPayload(params: {
  input: CreateAsExecutedInput;
  receipt: ReceiptRow;
  resolvedReceiptId: string;
  prescription: PrescriptionRow | null;
  prescriptionConfidence: number;
  prescriptionResolvedBy: string;
  simulation?: Awaited<ReturnType<typeof resolveFopSimulationAsExecutedV1>>;
}): Omit<AsExecutedRow, "as_executed_id" | "created_at" | "updated_at"> {
  const payload = params.receipt.record_json?.payload ?? {};
  if(params.simulation){
    const {model,task,taskFactId,simulationFactId,terminalPlanFactId}=params.simulation;
    const trust={evidence_class:"TEST_ONLY",source_lane:"SIMULATED_DEV_ONLY",is_simulated:true,formal_eligible:false,physical_execution:false};
    return {
      tenant_id:params.input.tenant_id,project_id:params.input.project_id,group_id:params.input.group_id,
      task_id:task.act_task_id,receipt_id:params.resolvedReceiptId,prescription_id:null,field_id:task.field_id,
      executor:{type:payload.executor_id.kind,id:payload.executor_id.id},
      planned:{source:"native_operation_plan_task",operation_type:"IRRIGATE",operation_plan_id:task.operation_plan_id,
        task_fact_id:taskFactId,terminal_plan_fact_id:terminalPlanFactId,field_id:task.field_id,zone_id:null,
        amount:task.parameters.irrigation_mm,unit:"mm",time_window:task.time_window,depth_basis:model.depth_basis},
      executed:{...trust,status:"SIMULATED_TEST_ONLY",receipt_status:payload.status,amount:null,unit:"mm",
        started_at:null,completed_at:null,resource_usage:payload.resource_usage,observed_parameters:{},
        simulated_result:model,simulation_fact_id:simulationFactId},
      deviation:{},evidence_refs:[{kind:"sim_trace",ref:"simulated://fact/"+simulationFactId}],
      receipt_refs:[{fact_id:params.receipt.fact_id}],log_refs:payload.logs_refs??[],
      confidence:{...trust,score:null,prescription_resolved_by:"native_task_not_prescription"}
    };
  }
  const status = normalizeReceiptStatus(payload);
  const taskId = String(payload?.act_task_id ?? payload?.command_id ?? params.input.task_id ?? "").trim();

  const plannedAmount = toNum(params.prescription?.operation_amount?.amount);
  const plannedUnit = params.prescription?.operation_amount?.unit ? String(params.prescription.operation_amount.unit) : null;
  const operationAmountMetadata =
    params.prescription?.operation_amount?.metadata && typeof params.prescription.operation_amount.metadata === "object"
      ? params.prescription.operation_amount.metadata
      : {};
  const plannedAmountSource = {
    source_type: getByPath(operationAmountMetadata, ["source_type"]) ?? null,
    requirement_id: getByPath(operationAmountMetadata, ["requirement_id"]) ?? getByPath(operationAmountMetadata, ["source_requirement_id"]) ?? null,
    source_requirement_id: getByPath(operationAmountMetadata, ["source_requirement_id"]) ?? getByPath(operationAmountMetadata, ["requirement_id"]) ?? null,
    source_field: getByPath(operationAmountMetadata, ["source_field"]) ?? null,
    source_fact_id: getByPath(operationAmountMetadata, ["source_fact_id"]) ?? null,
    source_value_mm: toNum(operationAmountMetadata?.source_value_mm),
    trace_id: getByPath(operationAmountMetadata, ["trace_id"]) ?? params.prescription?.trace_id ?? null,
  };
  const executedAmountInfo = pickExecutedAmount(payload, plannedUnit);

  return {
    tenant_id: params.input.tenant_id,
    project_id: params.input.project_id,
    group_id: params.input.group_id,
    task_id: taskId,
    receipt_id: params.resolvedReceiptId,
    prescription_id: params.prescription?.prescription_id ?? null,
    field_id: params.prescription?.field_id ?? (payload?.field_id ? String(payload.field_id) : null),
    executor: {
      type: String(payload?.executor_id?.kind ?? "unknown"),
      id: String(payload?.executor_id?.id ?? ""),
    },
    planned: params.prescription
      ? {
          source: "prescription",
          operation_type: params.prescription.operation_type,
          amount: plannedAmount,
          unit: plannedUnit,
          prescription_id: params.prescription.prescription_id,
          trace_id: params.prescription.trace_id ?? null,
          requirement_id: plannedAmountSource.requirement_id,
          source_requirement_id: plannedAmountSource.source_requirement_id,
          amount_source: plannedAmountSource,
          planned_amount_source: plannedAmountSource,
          recommendation_id: params.prescription.recommendation_id,
          field_id: params.prescription.field_id,
          season_id: params.prescription.season_id,
          zone_id: params.prescription.zone_id,
        }
      : {
          source: taskId ? "task" : "unknown",
          task_id: taskId || null,
        },
    executed: {
      status,
      receipt_status: payload?.status ?? null,
      started_at: payload?.execution_time?.start_ts ?? null,
      completed_at: payload?.execution_time?.end_ts ?? null,
      resource_usage: payload?.resource_usage ?? {},
      labor: payload?.labor ?? {},
      observed_parameters: payload?.observed_parameters ?? {},
      exception: payload?.exception ?? null,
      amount: executedAmountInfo.amount,
      unit: executedAmountInfo.unit,
      variable_execution: payload?.meta?.variable_execution ?? null,
    },
    deviation: buildDeviation(plannedAmount, executedAmountInfo.amount),
    evidence_refs: buildEvidenceRefs(payload),
    receipt_refs: [{ fact_id: params.receipt.fact_id }],
    log_refs: Array.isArray(payload?.logs_refs) ? payload.logs_refs : [],
    confidence: {
      score: params.prescriptionConfidence,
      prescription_resolved_by: params.prescriptionResolvedBy,
      trace_id: params.prescription?.trace_id ?? null,
    },
  };
}

async function findAsExecutedByUniqueKey(pool: Pool, input: {
  tenant_id: string;
  project_id: string;
  group_id: string;
  task_id: string;
  receipt_id: string;
}): Promise<AsExecutedRow | null> {
  const q = await pool.query(
    `SELECT *
       FROM as_executed_record_v1
      WHERE tenant_id = $1
        AND project_id = $2
        AND group_id = $3
        AND task_id = $4
        AND receipt_id = $5
      LIMIT 1`,
    [input.tenant_id, input.project_id, input.group_id, input.task_id, input.receipt_id]
  );
  return q.rows?.[0] ? mapAsExecutedRow(q.rows[0]) : null;
}

async function findAsAppliedByUniqueKey(pool: Pool, input: {
  tenant_id: string;
  project_id: string;
  group_id: string;
  task_id: string;
  receipt_id: string;
}): Promise<AsAppliedRow | null> {
  const q = await pool.query(
    `SELECT *
       FROM as_applied_map_v1
      WHERE tenant_id = $1
        AND project_id = $2
        AND group_id = $3
        AND task_id = $4
        AND receipt_id = $5
      LIMIT 1`,
    [input.tenant_id, input.project_id, input.group_id, input.task_id, input.receipt_id]
  );
  return q.rows?.[0] ? mapAsAppliedRow(q.rows[0]) : null;
}

function buildAsAppliedPayload(params: { as_executed: AsExecutedRow; receipt: ReceiptRow }): Omit<AsAppliedRow, "as_applied_id" | "created_at" | "updated_at"> {
  const payload = params.receipt.record_json?.payload ?? {};
  const planned = params.as_executed.planned ?? {};
  const executed = params.as_executed.executed ?? {};
  const geometry = buildGeometry(payload);
  const coverage = buildCoverage(payload);
  if(executed.is_simulated===true&&executed.evidence_class==="TEST_ONLY"){
    const trust={evidence_class:"TEST_ONLY",source_lane:"SIMULATED_DEV_ONLY",is_simulated:true,formal_eligible:false,physical_execution:false};
    return {
      as_executed_id:params.as_executed.as_executed_id,tenant_id:params.as_executed.tenant_id,project_id:params.as_executed.project_id,
      group_id:params.as_executed.group_id,field_id:params.as_executed.field_id,zone_id:null,task_id:params.as_executed.task_id,
      receipt_id:params.as_executed.receipt_id,prescription_id:null,geometry:{type:"unknown"},
      coverage:{...trust,coverage_percent:null,virtual_coverage:executed.simulated_result.virtual_coverage},
      application:{...trust,planned_amount:planned.amount,planned_unit:"mm",applied_amount:null,applied_unit:"mm",rate:null,
        simulation_fact_id:executed.simulation_fact_id,simulated_calculated_volume_l:executed.simulated_result.simulated_calculated_volume_l},
      evidence_refs:params.as_executed.evidence_refs,log_refs:params.as_executed.log_refs
    };
  }

  const variableExecution = normalizeVariableExecutionV1(payload);
  const variableUnit = variableExecution?.zone_applications?.[0]?.unit ?? null;
  const isVariable = Boolean(variableExecution);
  return {
    as_executed_id: params.as_executed.as_executed_id,
    tenant_id: params.as_executed.tenant_id,
    project_id: params.as_executed.project_id,
    group_id: params.as_executed.group_id,
    field_id: params.as_executed.field_id,
    zone_id: isVariable
      ? null
      : (
        getByPath(payload, ["zone_id"]) ??
        getByPath(payload, ["execution_coverage", "zone_id"]) ??
        getByPath(planned, ["zone_id"]) ??
        null
      ),
    task_id: params.as_executed.task_id,
    receipt_id: params.as_executed.receipt_id,
    prescription_id: params.as_executed.prescription_id ?? null,
    geometry,
    coverage,
    application: isVariable
      ? {
          mode: variableExecution!.mode,
          zone_id: null,
          planned_amount: variableExecution!.total_planned_amount,
          planned_unit: variableUnit,
          applied_amount: variableExecution!.total_applied_amount,
          applied_unit: variableUnit,
          total_planned_amount: variableExecution!.total_planned_amount,
          total_applied_amount: variableExecution!.total_applied_amount,
          avg_coverage_percent: variableExecution!.avg_coverage_percent,
          zone_applications: variableExecution!.zone_applications,
          trace_id: getByPath(planned, ["trace_id"]) ?? getByPath(executed, ["trace_id"]) ?? null,
        }
      : {
          zone_id: planned?.zone_id ?? null,
          planned_amount: toNum(planned?.amount),
          planned_unit: planned?.unit ?? null,
          applied_amount: toNum(executed?.amount),
          applied_unit: executed?.unit ?? planned?.unit ?? null,
          rate: null,
          trace_id: getByPath(planned, ["trace_id"]) ?? getByPath(executed, ["trace_id"]) ?? null,
        },
    evidence_refs: params.as_executed.evidence_refs,
    log_refs: params.as_executed.log_refs,
  };
}

export async function resolveReceiptFact(pool: Pool, input: ReceiptLookupInput): Promise<ReceiptRow | null> {
  const receiptId = String(input.receipt_id ?? "").trim();

  if (receiptId) {
    const q = await pool.query(
      `SELECT fact_id, occurred_at, record_json::jsonb AS record_json
         FROM facts
        WHERE (record_json::jsonb->>'type') IN ('ao_act_receipt_v0', 'ao_act_receipt_v1')
          AND (record_json::jsonb#>>'{payload,tenant_id}') = $1
          AND (record_json::jsonb#>>'{payload,project_id}') = $2
          AND (record_json::jsonb#>>'{payload,group_id}') = $3
          AND (
            fact_id = $4
            OR (record_json::jsonb#>>'{payload,receipt_id}') = $4
          )
        ORDER BY CASE WHEN fact_id = $4 THEN 0 ELSE 1 END, occurred_at DESC, fact_id DESC
        LIMIT 1`,
      [input.tenant_id, input.project_id, input.group_id, receiptId]
    );
    if (q.rows?.[0]) return mapReceiptRow(q.rows[0]);
  }

  const qByTask = await pool.query(
    `SELECT fact_id, occurred_at, record_json::jsonb AS record_json
       FROM facts
      WHERE (record_json::jsonb->>'type') IN ('ao_act_receipt_v0', 'ao_act_receipt_v1')
        AND (record_json::jsonb#>>'{payload,tenant_id}') = $1
        AND (record_json::jsonb#>>'{payload,project_id}') = $2
        AND (record_json::jsonb#>>'{payload,group_id}') = $3
        AND (
          (record_json::jsonb#>>'{payload,act_task_id}') = $4
          OR (record_json::jsonb#>>'{payload,command_id}') = $4
          OR fact_id = $4
        )
      ORDER BY occurred_at DESC, fact_id DESC
      LIMIT 1`,
    [input.tenant_id, input.project_id, input.group_id, input.task_id]
  );

  return qByTask.rows?.[0] ? mapReceiptRow(qByTask.rows[0]) : null;
}

export async function createAsExecutedFromReceipt(pool: Pool, input: CreateAsExecutedInput): Promise<{
  as_executed: AsExecutedRow;
  as_applied: AsAppliedRow;
  idempotent: boolean;
}> {
  const receipt = await resolveReceiptFact(pool, input);
  if (!receipt) throw new Error("RECEIPT_NOT_FOUND");

  const payload = receipt.record_json?.payload ?? {};
  const taskId = String(payload?.act_task_id ?? payload?.command_id ?? input.task_id ?? "").trim();
  if (!taskId) throw new Error("INVALID_RECEIPT_TASK_ID");

  const simulation=await resolveFopSimulationAsExecutedV1(pool,input,receipt);
  const resolvedReceiptId = String(payload?.receipt_id ?? input.receipt_id ?? receipt.fact_id).trim() || receipt.fact_id;
  const existing = await findAsExecutedByUniqueKey(pool, {
    tenant_id: input.tenant_id,
    project_id: input.project_id,
    group_id: input.group_id,
    task_id: taskId,
    receipt_id: resolvedReceiptId,
  });

  let asExecuted: AsExecutedRow;
  let asExecutedIdempotent = false;

  if (existing) {
    const { prescription, confidence, resolved_by } = simulation ? {prescription:null,confidence:0,resolved_by:"native_simulation"} : await resolvePrescription(pool, {
      tenant: {
        tenant_id: input.tenant_id,
        project_id: input.project_id,
        group_id: input.group_id,
      },
      task_id: taskId,
      receipt,
    });

    const refreshed = toAsExecutedPayload({
      input: { ...input, task_id: taskId },
      receipt,
      resolvedReceiptId,
      prescription,
      prescriptionConfidence: confidence,
      prescriptionResolvedBy: resolved_by,
      simulation,
    });

    const existingRequirementId =
      getByPath(existing.planned, ["amount_source", "requirement_id"])
      || getByPath(existing.planned, ["planned_amount_source", "requirement_id"])
      || getByPath(existing.planned, ["requirement_id"]);

    const refreshedRequirementId =
      getByPath(refreshed.planned, ["amount_source", "requirement_id"])
      || getByPath(refreshed.planned, ["planned_amount_source", "requirement_id"])
      || getByPath(refreshed.planned, ["requirement_id"]);

    if (!existingRequirementId && refreshedRequirementId) {
      const updatedExisting = await pool.query(
        `UPDATE as_executed_record_v1
            SET prescription_id = $6,
                field_id = $7,
                planned = $8::jsonb,
                confidence = $9::jsonb,
                updated_at = now()
          WHERE tenant_id = $1
            AND project_id = $2
            AND group_id = $3
            AND task_id = $4
            AND receipt_id = $5
          RETURNING *`,
        [
          input.tenant_id,
          input.project_id,
          input.group_id,
          taskId,
          resolvedReceiptId,
          refreshed.prescription_id,
          refreshed.field_id,
          JSON.stringify(refreshed.planned),
          JSON.stringify(refreshed.confidence),
        ]
      );
      asExecuted = updatedExisting.rows?.[0] ? mapAsExecutedRow(updatedExisting.rows[0]) : existing;
    } else {
      asExecuted = existing;
    }

    asExecutedIdempotent = true;
  } else {
    const { prescription, confidence, resolved_by } = simulation ? {prescription:null,confidence:0,resolved_by:"native_simulation"} : await resolvePrescription(pool, {
      tenant: {
        tenant_id: input.tenant_id,
        project_id: input.project_id,
        group_id: input.group_id,
      },
      task_id: taskId,
      receipt,
    });

    const mapped = toAsExecutedPayload({
      input: { ...input, task_id: taskId },
      receipt,
      resolvedReceiptId,
      prescription,
      prescriptionConfidence: confidence,
      prescriptionResolvedBy: resolved_by,
      simulation,
    });

    const insert = await pool.query(
      `INSERT INTO as_executed_record_v1 (
        as_executed_id,
        tenant_id,
        project_id,
        group_id,
        field_id,
        task_id,
        receipt_id,
        prescription_id,
        executor,
        planned,
        executed,
        deviation,
        evidence_refs,
        receipt_refs,
        log_refs,
        confidence
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11::jsonb,$12::jsonb,$13::jsonb,$14::jsonb,$15::jsonb,$16::jsonb
      )
      ON CONFLICT (tenant_id, project_id, group_id, task_id, receipt_id) DO NOTHING
      RETURNING *`,
      [
        randomUUID(),
        mapped.tenant_id,
        mapped.project_id,
        mapped.group_id,
        mapped.field_id,
        mapped.task_id,
        mapped.receipt_id,
        mapped.prescription_id,
        JSON.stringify(mapped.executor),
        JSON.stringify(mapped.planned),
        JSON.stringify(mapped.executed),
        JSON.stringify(mapped.deviation),
        JSON.stringify(mapped.evidence_refs),
        JSON.stringify(mapped.receipt_refs),
        JSON.stringify(mapped.log_refs),
        JSON.stringify(mapped.confidence),
      ]
    );

    if (insert.rows?.[0]) {
      asExecuted = mapAsExecutedRow(insert.rows[0]);
    } else {
      const afterConflict = await findAsExecutedByUniqueKey(pool, {
        tenant_id: mapped.tenant_id,
        project_id: mapped.project_id,
        group_id: mapped.group_id,
        task_id: mapped.task_id,
        receipt_id: mapped.receipt_id,
      });
      if (!afterConflict) throw new Error("AS_EXECUTED_WRITE_FAILED");
      asExecuted = afterConflict;
      asExecutedIdempotent = true;
    }
  }

  const existingApplied = await findAsAppliedByUniqueKey(pool, {
    tenant_id: asExecuted.tenant_id,
    project_id: asExecuted.project_id,
    group_id: asExecuted.group_id,
    task_id: asExecuted.task_id,
    receipt_id: asExecuted.receipt_id,
  });

  let asApplied: AsAppliedRow;
  let asAppliedIdempotent = false;

  if (existingApplied) {
    asApplied = existingApplied;
    asAppliedIdempotent = true;
  } else {
    const payload = buildAsAppliedPayload({ as_executed: asExecuted, receipt });
    const insertedApplied = await pool.query(
      `INSERT INTO as_applied_map_v1 (
        as_applied_id,
        as_executed_id,
        tenant_id,
        project_id,
        group_id,
        field_id,
        zone_id,
        task_id,
        receipt_id,
        prescription_id,
        geometry,
        coverage,
        application,
        evidence_refs,
        log_refs
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,$13::jsonb,$14::jsonb,$15::jsonb
      )
      ON CONFLICT (tenant_id, project_id, group_id, task_id, receipt_id) DO NOTHING
      RETURNING *`,
      [
        randomUUID(),
        payload.as_executed_id,
        payload.tenant_id,
        payload.project_id,
        payload.group_id,
        payload.field_id,
        payload.zone_id,
        payload.task_id,
        payload.receipt_id,
        payload.prescription_id,
        JSON.stringify(payload.geometry),
        JSON.stringify(payload.coverage),
        JSON.stringify(payload.application),
        JSON.stringify(payload.evidence_refs),
        JSON.stringify(payload.log_refs),
      ]
    );

    if (insertedApplied.rows?.[0]) {
      asApplied = mapAsAppliedRow(insertedApplied.rows[0]);
    } else {
      const fallback = await findAsAppliedByUniqueKey(pool, {
        tenant_id: payload.tenant_id,
        project_id: payload.project_id,
        group_id: payload.group_id,
        task_id: payload.task_id,
        receipt_id: payload.receipt_id,
      });
      if (!fallback) throw new Error("AS_APPLIED_WRITE_FAILED");
      asApplied = fallback;
      asAppliedIdempotent = true;
    }
  }

  return {
    as_executed: asExecuted,
    as_applied: asApplied,
    idempotent: asExecutedIdempotent && asAppliedIdempotent,
  };
}

export async function getAsExecutedById(pool: Pool, input: TenantTriple & { as_executed_id: string }): Promise<AsExecutedRow | null> {
  const q = await pool.query(
    `SELECT *
       FROM as_executed_record_v1
      WHERE tenant_id = $1
        AND project_id = $2
        AND group_id = $3
        AND as_executed_id = $4
      LIMIT 1`,
    [input.tenant_id, input.project_id, input.group_id, input.as_executed_id]
  );
  return q.rows?.[0] ? mapAsExecutedRow(q.rows[0]) : null;
}

export async function listAsExecutedByTask(pool: Pool, input: TenantTriple & { task_id: string }): Promise<AsExecutedRow[]> {
  const q = await pool.query(
    `SELECT *
       FROM as_executed_record_v1
      WHERE tenant_id = $1
        AND project_id = $2
        AND group_id = $3
        AND task_id = $4
      ORDER BY created_at DESC, as_executed_id DESC`,
    [input.tenant_id, input.project_id, input.group_id, input.task_id]
  );
  return (q.rows ?? []).map(mapAsExecutedRow);
}

export async function listAsExecutedByReceipt(pool: Pool, input: TenantTriple & { receipt_id: string }): Promise<AsExecutedRow[]> {
  const q = await pool.query(
    `SELECT *
       FROM as_executed_record_v1
      WHERE tenant_id = $1
        AND project_id = $2
        AND group_id = $3
        AND receipt_id = $4
      ORDER BY created_at DESC, as_executed_id DESC`,
    [input.tenant_id, input.project_id, input.group_id, input.receipt_id]
  );
  return (q.rows ?? []).map(mapAsExecutedRow);
}

export async function listAsExecutedByPrescription(pool: Pool, input: TenantTriple & { prescription_id: string }): Promise<Array<{ as_executed: AsExecutedRow; as_applied: AsAppliedRow | null }>> {
  const q = await pool.query(
    `SELECT
      ae.*,
      am.as_applied_id,
      am.as_executed_id AS am_as_executed_id,
      am.field_id AS am_field_id,
      am.zone_id AS am_zone_id,
      am.geometry,
      am.coverage,
      am.application,
      am.evidence_refs AS am_evidence_refs,
      am.log_refs AS am_log_refs,
      am.created_at AS am_created_at,
      am.updated_at AS am_updated_at
     FROM as_executed_record_v1 ae
     LEFT JOIN as_applied_map_v1 am
       ON am.tenant_id = ae.tenant_id
      AND am.project_id = ae.project_id
      AND am.group_id = ae.group_id
      AND am.task_id = ae.task_id
      AND am.receipt_id = ae.receipt_id
     WHERE ae.tenant_id = $1
       AND ae.project_id = $2
       AND ae.group_id = $3
       AND ae.prescription_id = $4
     ORDER BY ae.created_at DESC, ae.as_executed_id DESC`,
    [input.tenant_id, input.project_id, input.group_id, input.prescription_id]
  );

  return (q.rows ?? []).map((row: any) => {
    const as_executed = mapAsExecutedRow(row);
    const as_applied = row.as_applied_id
      ? mapAsAppliedRow({
          as_applied_id: row.as_applied_id,
          as_executed_id: row.am_as_executed_id,
          tenant_id: row.tenant_id,
          project_id: row.project_id,
          group_id: row.group_id,
          field_id: row.am_field_id,
          zone_id: row.am_zone_id,
          task_id: row.task_id,
          receipt_id: row.receipt_id,
          prescription_id: row.prescription_id,
          geometry: row.geometry,
          coverage: row.coverage,
          application: row.application,
          evidence_refs: row.am_evidence_refs,
          log_refs: row.am_log_refs,
          created_at: row.am_created_at,
          updated_at: row.am_updated_at,
        })
      : null;
    return { as_executed, as_applied };
  });
}
