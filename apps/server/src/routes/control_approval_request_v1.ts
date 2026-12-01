// GEOX/apps/server/src/routes/control_approval_request_v1.ts

import type { FastifyInstance } from "fastify"; // Fastify instance typing.
import type { Pool, PoolClient } from "pg";
import { isDeepStrictEqual } from "node:util";
import type { AoActAuthContextV0, AoActScopeV0 } from "../auth/ao_act_authz_v0.js";
import { isScopeAllowedForRoleV1 } from "../domain/auth/roles.js";
import { prepareP16NativeApprovalIntentV0, readCurrentP16BusinessCaseV0, type P16CaseInputV0, type P16CaseReaderV0 } from "../product_projection/customer/fop_p16_native_approval_intent_v0.js"; // Postgres pool typing.
import { randomUUID } from "node:crypto"; // Generate UUIDs for request/decision ids.
import { buildRecommendationApprovalRequestSubmissionV1 } from "../domain/approval/recommendation_approval_request_builder_v1.js";
import { buildRecommendationApprovalDecisionSubmissionV1 } from "../domain/approval/recommendation_approval_decision_builder_v1.js";
import { buildOperationPlanFromApprovalDecisionV1 } from "../domain/operations/operation_plan_from_approval_decision_builder_v1.js";
import { upsertOperationPlanIndexV1 } from "../projections/operation_plan_index_v1.js";

import { requireAoActAnyScopeV0, requireAoActScopeV0 } from "../auth/ao_act_authz_v0.js"; // Reuse AO-ACT token/scope auth for Sprint 25 approval runtime.
import {
  assertTenantTriple,
  createApprovalRequestV1,
  requireTenantMatchOr404,
} from "../domain/approval/approval_request_service_v1.js";

type TenantTriple = {
  tenant_id: string; // Tenant isolation SSOT field.
  project_id: string; // Project isolation SSOT field.
  group_id: string; // Group isolation SSOT field.
};

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0; // Non-empty string guard.
}

function badRequest(reply: any, error: string) {
  return reply.status(400).send({ ok: false, error }); // Deterministic 400 shape.
}
function requireApprovalDeciderRoleV1(reply: any, auth: any): boolean {
  const role = String(auth?.role ?? "").trim();
  if (role === "approver" || role === "admin") return true;
  reply.status(403).send({ ok: false, error: "ROLE_APPROVER_REQUIRED" });
  return false;
}

function parseLimit(v: any, def: number, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n) || Math.floor(n) !== n) return def;
  if (n <= 0) return def;
  return Math.min(n, max);
}


function isRejectDecision(body: any): boolean {
  const decision = String(body?.decision ?? body?.status ?? '').trim().toUpperCase();
  if (["REJECT", "REJECTED", "DECLINE", "DECLINED"].includes(decision)) return true;
  return body?.approved === false;
}

function normalizeAoActIssuer(auth: any, proposalIssuer: any): any {
  // AO-ACT contract requires issuer as an object {kind:'human', id, namespace}.
  // We bind issuer.id to the authenticated actor_id for auditability; proposalIssuer is kept only as proposal text.
  const id = String(auth?.actor_id ?? auth?.token_id ?? "unknown").trim() || "unknown";
  return { kind: "human", id, namespace: "approval_request_v1" };
}

function normalizeAoActTarget(proposalTarget: any): any {
  // Accept "field:XYZ" / "area:XYZ" / "path:XYZ" strings; fallback to kind='field'.
  const s = String(proposalTarget ?? "").trim();
  const m = /^([a-zA-Z]+)\:(.+)$/.exec(s);
  if (m) {
    const k = m[1].toLowerCase();
    const ref = String(m[2]).trim();
    const kind = (k === "field" || k === "area" || k === "path") ? k : "field";
    return { kind, ref: ref || s };
  }
  // If already object-like, try to preserve.
  if (proposalTarget && typeof proposalTarget === "object") {
    const kind = String((proposalTarget as any).kind ?? "field");
    const ref = String((proposalTarget as any).ref ?? "");
    if (ref.trim()) return { kind, ref: ref.trim() };
  }
  return { kind: "field", ref: s || "unknown" };
}

function normalizeAoActParameterSchema(parameters: any, proposalSchema: any): any {
  // AO-ACT contract requires parameter_schema.keys as array of {name,type,...}.
  // We derive from parameters when possible; if proposalSchema already matches, pass through.
  const keysFromProposal = proposalSchema?.keys;
  if (Array.isArray(keysFromProposal) && keysFromProposal.length > 0 && typeof keysFromProposal[0] === "object") {
    return { keys: keysFromProposal };
  }
  const paramsObj = (parameters && typeof parameters === "object") ? parameters : {};
  const keys: any[] = [];
  for (const [name, v] of Object.entries(paramsObj)) {
    if (!String(name).trim()) continue;
    const t = typeof v;
    if (t === "number") keys.push({ name, type: "number" });
    else if (t === "boolean") keys.push({ name, type: "boolean" });
    else keys.push({ name, type: "enum", enum: [String(v)] });
  }
  if (keys.length < 1) {
    // Minimal fallback to satisfy schema; parameters should have been non-empty upstream.
    keys.push({ name: "dry_run", type: "boolean" });
  }
  return { keys };
}

function normalizeAoActConstraints(c: any): any {
  // AO-ACT contract expects constraints as object map; approval_request may store array.
  if (c && typeof c === "object" && !Array.isArray(c)) return c;
  return {};
}

function normalizeAoActMeta(m: any): any {
  // AO-ACT contract expects meta as object when provided.
  if (m && typeof m === "object" && !Array.isArray(m)) return m;
  return {};
}


function normalizePrimitiveParameters(input: any): Record<string, number | boolean | string> {
  const out: Record<string, number | boolean | string> = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return out;
  for (const [k, v] of Object.entries(input)) {
    if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof v === "boolean") out[k] = v;
    else if (typeof v === "string") out[k] = v;
  }
  return out;
}

function parseRecordJsonMaybe(v: any): any {
  // pg may return jsonb as string depending on type parser configuration; accept both.
  if (v && typeof v === "object") return v;
  if (typeof v === "string") {
    try { return JSON.parse(v); } catch { return null; }
  }
  return null;
}

function buildInternalBaseUrl(req: any): string {
  const proto = String((req.headers as any)?.["x-forwarded-proto"] ?? "http"); // Prefer forwarded proto when present.
  const localPortRaw = Number((req.socket as any)?.localPort ?? 3000); // Actual listener port on this process/container.
  const localPort = Number.isFinite(localPortRaw) && localPortRaw > 0 ? localPortRaw : 3000; // Safe fallback.
  return `${proto}://127.0.0.1:${localPort}`; // Loop back into the same server instance.
}

async function ensureCompatibilityApprovalPlanReadyV1(
  pool: Pool,
  input: {
    tenant: TenantTriple;
    operation_plan_id: string;
    approval_request_id: string;
    approval_decision_fact_id: string;
    proposal: any;
    request_payload: any;
    actor_id: string;
    token_id: string;
  }
): Promise<{ operation_plan_fact_id: string; created: boolean }> {
  const existing = await pool.query(
    `SELECT fact_id, record_json::jsonb AS record_json
       FROM facts
      WHERE (record_json::jsonb->>'type')='operation_plan_v1'
        AND (record_json::jsonb#>>'{payload,tenant_id}')=$1
        AND (record_json::jsonb#>>'{payload,project_id}')=$2
        AND (record_json::jsonb#>>'{payload,group_id}')=$3
        AND (record_json::jsonb#>>'{payload,operation_plan_id}')=$4
      ORDER BY occurred_at DESC, fact_id DESC
      LIMIT 1`,
    [input.tenant.tenant_id, input.tenant.project_id, input.tenant.group_id, input.operation_plan_id]
  );
  if ((existing.rowCount ?? 0) > 0) {
    const record = parseRecordJsonMaybe(existing.rows[0].record_json) ?? existing.rows[0].record_json;
    const payload = record?.payload ?? {};
    if (String(payload.approval_request_id ?? "").trim() !== input.approval_request_id) {
      throw new Error("OPERATION_PLAN_APPROVAL_REQUEST_MISMATCH");
    }
    const status = String(payload.status ?? "").trim().toUpperCase();
    if (status !== "READY" && status !== "READY_TO_DISPATCH") {
      throw new Error("OPERATION_PLAN_NOT_READY_FOR_TASK");
    }
    return { operation_plan_fact_id: String(existing.rows[0].fact_id), created: false };
  }

  const proposal = input.proposal ?? {};
  const requestPayload = input.request_payload ?? {};
  const fieldId = String(
    requestPayload.field_id
      ?? proposal?.meta?.field_id
      ?? proposal?.target?.ref
      ?? ""
  ).trim();
  if (!fieldId) throw new Error("OPERATION_PLAN_FIELD_ID_REQUIRED");
  const zoneIdRaw = requestPayload.zone_id ?? proposal?.meta?.zone_id ?? null;
  const zoneId = zoneIdRaw === null || zoneIdRaw === undefined ? null : String(zoneIdRaw).trim() || null;
  const nowTs = Date.now();
  const basePayload = {
    tenant_id: input.tenant.tenant_id,
    project_id: input.tenant.project_id,
    group_id: input.tenant.group_id,
    operation_plan_id: input.operation_plan_id,
    operation_id: input.operation_plan_id,
    program_id: requestPayload.program_id ?? proposal?.meta?.program_id ?? null,
    field_id: fieldId,
    spatial_scope: { field_id: fieldId, zone_id: zoneId },
    season_id: requestPayload.season_id ?? proposal?.meta?.season_id ?? null,
    approval_request_id: input.approval_request_id,
    approval_decision: "APPROVE",
    approval_decision_fact_id: input.approval_decision_fact_id,
    action_type: proposal?.action_type ?? null,
    target: proposal?.target ?? null,
    parameters: proposal?.parameters ?? {},
    act_task_id: null,
    receipt_fact_id: null,
    actor_id: input.actor_id,
    token_id: input.token_id,
    source: "legacy_approval_compatibility_ready_plan_v1",
    created_ts: nowTs,
  };

  const createdFactId = randomUUID();
  await pool.query(
    "INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)",
    [createdFactId, "api/v1/approvals/approve", { type: "operation_plan_v1", payload: { ...basePayload, status: "CREATED", updated_ts: nowTs } }]
  );

  const approvedTransitionFactId = randomUUID();
  await pool.query(
    "INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)",
    [approvedTransitionFactId, "api/v1/approvals/approve", {
      type: "operation_plan_transition_v1",
      payload: {
        ...basePayload,
        from_status: "CREATED",
        status: "APPROVED",
        to_status: "APPROVED",
        trigger: "approval_decision",
        decision: "APPROVE",
        decision_fact_id: input.approval_decision_fact_id,
        created_ts: Date.now()
      }
    }]
  );

  const approvedFactId = randomUUID();
  await pool.query(
    "INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)",
    [approvedFactId, "api/v1/approvals/approve", { type: "operation_plan_v1", payload: { ...basePayload, status: "APPROVED", updated_ts: Date.now() } }]
  );

  const readyTransitionFactId = randomUUID();
  await pool.query(
    "INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)",
    [readyTransitionFactId, "api/v1/approvals/approve", {
      type: "operation_plan_transition_v1",
      payload: {
        ...basePayload,
        from_status: "APPROVED",
        status: "READY",
        to_status: "READY",
        trigger: "approval_ready_for_task",
        decision: "APPROVE",
        decision_fact_id: input.approval_decision_fact_id,
        created_ts: Date.now()
      }
    }]
  );

  const readyFactId = randomUUID();
  const readyTs = Date.now();
  await pool.query(
    "INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)",
    [readyFactId, "api/v1/approvals/approve", { type: "operation_plan_v1", payload: { ...basePayload, status: "READY", updated_ts: readyTs } }]
  );
  await upsertOperationPlanIndexV1(pool, {
    operation_plan_id: input.operation_plan_id,
    tenant_id: input.tenant.tenant_id,
    project_id: input.tenant.project_id,
    group_id: input.tenant.group_id,
    field_id: fieldId,
    zone_id: zoneId,
    spatial_scope_json: { field_id: fieldId, zone_id: zoneId },
    season_id: basePayload.season_id ?? null,
    program_id: basePayload.program_id ?? null,
    recommendation_id: String(requestPayload.recommendation_id ?? proposal?.meta?.recommendation_id ?? "").trim() || null,
    recommendation_fact_id: null,
    approval_request_id: input.approval_request_id,
    approval_decision: "APPROVE",
    approval_decision_fact_id: input.approval_decision_fact_id,
    status: "READY",
    act_task_id: null,
    receipt_fact_id: null,
    source_fact_id: readyFactId,
    created_ts: nowTs,
    updated_ts: readyTs,
  });
  return { operation_plan_fact_id: readyFactId, created: true };
}


function logLegacyApprovalWarning(req: any, legacyPath: string): void {
  try {
    req.log?.warn?.({
      path: legacyPath,
      method: String(req?.method ?? ""),
      actor_id: String((req as any)?.auth?.actor_id ?? ""),
      token_id: String((req as any)?.auth?.token_id ?? ""),
      warning: "deprecated legacy approval API used"
    }, "deprecated legacy approval API used");
  } catch {
    // ignore logging failures on compatibility path
  }
}

async function latestRecommendationById(pool: Pool, scope: { tenantId: string; projectId: string; groupId: string; fieldId: string; zoneId: string | null }, recommendationId: string): Promise<{ fact_id: string; payload: any } | null> {
  if (!scope.tenantId || !scope.projectId || !scope.groupId || !scope.fieldId || !recommendationId) return null;
  const res = await pool.query(`
    SELECT fact_id, record_json::jsonb AS record_json
      FROM facts
     WHERE (record_json::jsonb->>'type') = 'decision_recommendation_v1'
       AND (record_json::jsonb#>>'{payload,tenant_id}') = $1
       AND (record_json::jsonb#>>'{payload,project_id}') = $2
       AND (record_json::jsonb#>>'{payload,group_id}') = $3
       AND (record_json::jsonb#>>'{payload,field_id}') = $4
       AND COALESCE(record_json::jsonb#>>'{payload,zone_id}', '') = COALESCE($5, '')
       AND (record_json::jsonb#>>'{payload,recommendation_id}') = $6
     ORDER BY occurred_at DESC, fact_id DESC
     LIMIT 1`, [scope.tenantId, scope.projectId, scope.groupId, scope.fieldId, scope.zoneId, recommendationId]);
  const row = res.rows?.[0];
  return row ? { fact_id: String(row.fact_id ?? ""), payload: parseRecordJsonMaybe(row.record_json)?.payload ?? row.record_json?.payload ?? null } : null;
}

async function latestRecommendationApprovalSubmissionByIdempotency(pool: Pool, tenantId: string, key: string): Promise<any | null> {
  if (!tenantId || !key) return null;
  const res = await pool.query(`
    SELECT record_json::jsonb AS record_json
      FROM facts
     WHERE (record_json::jsonb->>'type') = 'operator_recommendation_approval_request_submission_v1'
       AND (record_json::jsonb#>>'{payload,tenant_id}') = $1
       AND (record_json::jsonb#>>'{payload,idempotency_key}') = $2
     ORDER BY occurred_at DESC, fact_id DESC
     LIMIT 1`, [tenantId, key]);
  const record = parseRecordJsonMaybe(res.rows?.[0]?.record_json) ?? res.rows?.[0]?.record_json;
  return record?.payload ?? null;
}


async function latestRecommendationApprovalDecisionSubmissionByIdempotency(pool: Pool, tenantId: string, key: string): Promise<any | null> {
  if (!tenantId || !key) return null;
  const res = await pool.query(`
    SELECT record_json::jsonb AS record_json
      FROM facts
     WHERE (record_json::jsonb->>'type') = 'operator_recommendation_approval_decision_submission_v1'
       AND (record_json::jsonb#>>'{payload,tenant_id}') = $1
       AND (record_json::jsonb#>>'{payload,idempotency_key}') = $2
     ORDER BY occurred_at DESC, fact_id DESC
     LIMIT 1`, [tenantId, key]);
  const record = parseRecordJsonMaybe(res.rows?.[0]?.record_json) ?? res.rows?.[0]?.record_json;
  return record?.payload ?? null;
}

async function latestScopedApprovalRequestById(pool: Pool, scope: { tenantId: string; projectId: string; groupId: string; fieldId: string; zoneId: string | null }, requestId: string): Promise<{ fact_id: string; payload: any } | null> {
  if (!scope.tenantId || !scope.projectId || !scope.groupId || !scope.fieldId || !requestId) return null;
  const res = await pool.query(`
    SELECT fact_id, record_json::jsonb AS record_json
      FROM facts
     WHERE (record_json::jsonb->>'type') = 'approval_request_v1'
       AND (record_json::jsonb#>>'{payload,tenant_id}') = $1
       AND (record_json::jsonb#>>'{payload,project_id}') = $2
       AND (record_json::jsonb#>>'{payload,group_id}') = $3
       AND (record_json::jsonb#>>'{payload,field_id}') = $4
       AND COALESCE(record_json::jsonb#>>'{payload,zone_id}', '') = COALESCE($5, '')
       AND (record_json::jsonb#>>'{payload,request_id}') = $6
     ORDER BY occurred_at DESC, fact_id DESC
     LIMIT 1`, [scope.tenantId, scope.projectId, scope.groupId, scope.fieldId, scope.zoneId, requestId]);
  const row = res.rows?.[0];
  return row ? { fact_id: String(row.fact_id ?? ""), payload: parseRecordJsonMaybe(row.record_json)?.payload ?? row.record_json?.payload ?? null } : null;
}

async function latestOperationPlanSubmissionByIdempotency(pool: Pool, tenantId: string, key: string): Promise<any | null> {
  if (!tenantId || !key) return null;
  const res = await pool.query(`SELECT record_json::jsonb AS record_json FROM facts WHERE (record_json::jsonb->>'type') = 'operator_approval_decision_operation_plan_submission_v1' AND (record_json::jsonb#>>'{payload,tenant_id}') = $1 AND (record_json::jsonb#>>'{payload,idempotency_key}') = $2 ORDER BY occurred_at DESC, fact_id DESC LIMIT 1`, [tenantId, key]);
  const record = parseRecordJsonMaybe(res.rows?.[0]?.record_json) ?? res.rows?.[0]?.record_json;
  return record?.payload ?? null;
}

async function latestScopedApprovalDecisionById(pool: Pool, scope: { tenantId: string; projectId: string; groupId: string; fieldId: string; zoneId: string | null }, decisionId: string): Promise<{ fact_id: string; payload: any } | null> {
  if (!scope.tenantId || !scope.projectId || !scope.groupId || !scope.fieldId || !decisionId) return null;
  const res = await pool.query(`SELECT fact_id, record_json::jsonb AS record_json FROM facts WHERE (record_json::jsonb->>'type') = 'approval_decision_v1' AND (record_json::jsonb#>>'{payload,tenant_id}') = $1 AND (record_json::jsonb#>>'{payload,project_id}') = $2 AND (record_json::jsonb#>>'{payload,group_id}') = $3 AND (record_json::jsonb#>>'{payload,field_id}') = $4 AND COALESCE(record_json::jsonb#>>'{payload,zone_id}', '') = COALESCE($5, '') AND (record_json::jsonb#>>'{payload,decision_id}') = $6 ORDER BY occurred_at DESC, fact_id DESC LIMIT 1`, [scope.tenantId, scope.projectId, scope.groupId, scope.fieldId, scope.zoneId, decisionId]);
  const row = res.rows?.[0];
  return row ? { fact_id: String(row.fact_id ?? ""), payload: parseRecordJsonMaybe(row.record_json)?.payload ?? row.record_json?.payload ?? null } : null;
}

async function latestApprovalRequestApprovedTransitionForDecision(pool: Pool, scope: { tenantId: string; projectId: string; groupId: string; fieldId: string; zoneId: string | null }, requestId: string | null, decisionId: string): Promise<{ fact_id: string; payload: any } | null> {
  if (!requestId || !decisionId || !scope.fieldId) return null;
  const res = await pool.query(`SELECT fact_id, record_json::jsonb AS record_json FROM facts WHERE (record_json::jsonb->>'type') = 'approval_request_v1' AND (record_json::jsonb#>>'{payload,tenant_id}') = $1 AND (record_json::jsonb#>>'{payload,project_id}') = $2 AND (record_json::jsonb#>>'{payload,group_id}') = $3 AND (record_json::jsonb#>>'{payload,field_id}') = $4 AND COALESCE(record_json::jsonb#>>'{payload,zone_id}', '') = COALESCE($5, '') AND (record_json::jsonb#>>'{payload,request_id}') = $6 AND (record_json::jsonb#>>'{payload,status}') = 'APPROVED' AND (record_json::jsonb#>>'{payload,decision_id}') = $7 ORDER BY occurred_at DESC, fact_id DESC LIMIT 1`, [scope.tenantId, scope.projectId, scope.groupId, scope.fieldId, scope.zoneId, requestId, decisionId]);
  const row = res.rows?.[0];
  return row ? { fact_id: String(row.fact_id ?? ""), payload: parseRecordJsonMaybe(row.record_json)?.payload ?? row.record_json?.payload ?? null } : null;
}

async function handleRecommendationApprovalDecision(req: any, reply: any, pool: Pool) {
  const auth = requireAoActScopeV0(req, reply, "approval.decide");
  if (!auth) return reply;
  (req as any).auth = auth;
  if (!requireApprovalDeciderRoleV1(reply, auth)) return reply;
  const body: any = req.body ?? {};
  let tenant: TenantTriple;
  try { tenant = assertTenantTriple(body); } catch (e: any) { return reply.status(400).send({ ok: false, error: e?.message ?? "BAD_REQUEST", status: "REJECTED_INVALID_INPUT" }); }
  if (!requireTenantMatchOr404(auth, tenant, reply)) return reply;
  const requestId = String((req.params as any)?.request_id ?? "").trim();
  const decision = String(body.decision ?? "").trim().toUpperCase();
  const idempotencyKey = String(body.idempotency_key ?? "").trim();
  const reason = String(body.decision_reason ?? "").trim();
  if (!requestId || !["APPROVED", "REJECTED"].includes(decision) || !idempotencyKey || !reason) {
    return reply.status(400).send({ surface: "OPERATOR", status: "REJECTED_INVALID_INPUT", decision: null, approval_decision_created: false, operation_plan_created: false, operation_plan_transition_created: false, task_created: false, dispatch_created: false, receipt_created: false, roi_created: false, field_memory_created: false, no_direct_execution: true });
  }
  const prior = await latestRecommendationApprovalDecisionSubmissionByIdempotency(pool, tenant.tenant_id, idempotencyKey);
  if (prior) return reply.send({ ...prior, status: "REJECTED_DUPLICATE", duplicate: true });
  const zoneId = body.zone_id === undefined || body.zone_id === null ? null : String(body.zone_id).trim();
  const found = await latestScopedApprovalRequestById(pool, { tenantId: tenant.tenant_id, projectId: tenant.project_id, groupId: tenant.group_id, fieldId: String(body.field_id ?? "").trim(), zoneId }, requestId);
  const submission = buildRecommendationApprovalDecisionSubmissionV1({
    tenant_id: tenant.tenant_id, project_id: tenant.project_id, group_id: tenant.group_id, field_id: String(body.field_id ?? "").trim(), zone_id: zoneId,
    approver_id: String(body.approver_id ?? auth.actor_id).trim(), approver_token_id: auth.token_id, idempotency_key: idempotencyKey, decision_reason: reason, decision: decision as any,
    sourceApprovalRequest: found?.payload ?? null, sourceApprovalRequestFactId: found?.fact_id ?? null,
    submission_id: "sub_" + randomUUID().replace(/-/g, ""), approval_decision_id: "apd_" + randomUUID().replace(/-/g, ""), created_at: new Date().toISOString(),
  });
  if (submission.status !== "DECISION_RECORDED") return reply.status(400).send(submission);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const decisionFactId = "fact_" + randomUUID();
    const transitionFactId = "fact_" + randomUUID();
    const approvalRequestTransitionPayload = {
      ...((submission.approval_request_transition_v1 ?? {}) as Record<string, unknown>),
      approval_decision_fact_id: decisionFactId,
    };
    const payload = {
      ...submission,
      approval_decision_fact_id: decisionFactId,
      approval_request_transition_fact_id: transitionFactId,
      approval_request_transition_v1: approvalRequestTransitionPayload,
    };
    await client.query("INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)", ["fact_" + randomUUID(), "operator_recommendation_approval_decision_api", JSON.stringify({ type: "operator_recommendation_approval_decision_submission_v1", payload })]);
    await client.query("INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)", [decisionFactId, "operator_recommendation_approval_decision_api", JSON.stringify({ type: "approval_decision_v1", payload: submission.approval_decision_v1 })]);
    await client.query("INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)", [transitionFactId, "operator_recommendation_approval_decision_api", JSON.stringify({ type: "approval_request_v1", payload: approvalRequestTransitionPayload })]);
    await client.query("COMMIT");
    return reply.send(payload);
  } catch (e: any) {
    await client.query("ROLLBACK").catch(() => undefined);
    return reply.status(500).send({ ok: false, error: e?.message ?? "INTERNAL_ERROR" });
  } finally { client.release(); }
}

async function handleRecommendationApprovalRequest(req: any, reply: any, pool: Pool) {
  const auth = requireAoActAnyScopeV0(req, reply, ["approval.request", "recommendation.approval_request"]);
  if (!auth) return reply;
  (req as any).auth = auth;
  const body: any = req.body ?? {};
  let tenant: TenantTriple;
  try { tenant = assertTenantTriple(body); } catch (e: any) { return reply.status(400).send({ ok: false, error: e?.message ?? "BAD_REQUEST" }); }
  if (!requireTenantMatchOr404(auth, tenant, reply)) return reply;
  const idempotencyKey = String(body.idempotency_key ?? "").trim();
  const prior = await latestRecommendationApprovalSubmissionByIdempotency(pool, tenant.tenant_id, idempotencyKey);
  if (prior) return reply.send({ ...prior, status: "REJECTED_DUPLICATE", duplicate: true });

  const recommendationId = String((req.params as any)?.recommendation_id ?? "").trim();
  const requestZoneId = body.zone_id === undefined || body.zone_id === null ? null : String(body.zone_id).trim();
  const found = await latestRecommendationById(pool, { tenantId: tenant.tenant_id, projectId: tenant.project_id, groupId: tenant.group_id, fieldId: String(body.field_id ?? "").trim(), zoneId: requestZoneId }, recommendationId);
  const submission = buildRecommendationApprovalRequestSubmissionV1({
    tenant_id: tenant.tenant_id,
    project_id: tenant.project_id,
    group_id: tenant.group_id,
    field_id: String(body.field_id ?? "").trim(),
    zone_id: requestZoneId,
    operator_id: String(body.operator_id ?? "").trim(),
    idempotency_key: idempotencyKey,
    submission_reason: String(body.submission_reason ?? "").trim(),
    sourceRecommendation: found?.payload ?? null,
    sourceRecommendationFactId: found?.fact_id ?? null,
    submission_id: "sub_" + randomUUID().replace(/-/g, ""),
    approval_request_id: "apr_pending_" + randomUUID().replace(/-/g, ""),
    created_at: new Date().toISOString(),
    time_window: body.time_window,
  });
  if (submission.status !== "SUBMITTED_TO_APPROVAL_REQUEST" || !submission.approval_request_v1) return reply.status(400).send(submission);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const created = await createApprovalRequestV1(client, auth, submission.approval_request_v1);
    const payload = { ...submission, approval_request_id: created.request_id, approval_request_fact_id: created.fact_id };
    await client.query(
      "INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)",
      ["fact_" + randomUUID(), "operator_recommendation_approval_request_submission_api", JSON.stringify({ type: "operator_recommendation_approval_request_submission_v1", payload })],
    );
    await client.query("COMMIT");
    return reply.send(payload);
  } catch (e: any) {
    await client.query("ROLLBACK").catch(() => undefined);
    return reply.status(500).send({ ok: false, error: e?.message ?? "INTERNAL_ERROR" });
  } finally {
    client.release();
  }
}

async function handleApprovalRequest(req: any, reply: any, pool: Pool) {
  try {
    const auth = requireAoActAnyScopeV0(req, reply, ["approval.request", "prescription.submit_approval"]);
    if (!auth) return reply;
    (req as any).auth = auth;

    const body: any = req.body ?? {};
    const tenant = assertTenantTriple(body);
    if (!requireTenantMatchOr404(auth, tenant, reply)) return reply;
    if (body.meta?.source === FOP_B1_SOURCE || body.meta?.fop_case_source != null) return reply.status(403).send({ ok:false, error:"FOP_B1_EXPLICIT_SOURCE_REQUIRED" });
    const created = await createApprovalRequestV1(pool, auth, body);
    return reply.send(created);
  } catch (e: any) {
    return reply.status(400).send({ ok: false, error: e?.message ?? "BAD_REQUEST" });
  }
}

async function handleApprovalRequestsList(req: any, reply: any, pool: Pool) {
  const auth = requireAoActAnyScopeV0(req, reply, ["approval.read", "ao_act.index.read"]);
  if (!auth) return reply;
  (req as any).auth = auth;

  const q: any = (req as any).query ?? {};
  const tenant: TenantTriple = {
    tenant_id: isNonEmptyString(q.tenant_id) ? q.tenant_id : "",
    project_id: isNonEmptyString(q.project_id) ? q.project_id : "",
    group_id: isNonEmptyString(q.group_id) ? q.group_id : ""
  };
  if (!tenant.tenant_id || !tenant.project_id || !tenant.group_id) return badRequest(reply, "MISSING_TENANT_TRIPLE");
  if (!requireTenantMatchOr404(auth, tenant, reply)) return reply;

  const limit = parseLimit(q.limit, 20, 200);
  const sql = `
    SELECT fact_id, occurred_at, source, record_json
    FROM facts
    WHERE (record_json::jsonb->>'type') = 'approval_request_v1'
      AND (record_json::jsonb->'payload'->>'tenant_id') = $1
      AND (record_json::jsonb->'payload'->>'project_id') = $2
      AND (record_json::jsonb->'payload'->>'group_id') = $3
    ORDER BY occurred_at DESC
    LIMIT $4
  `;
  const res = await pool.query(sql, [tenant.tenant_id, tenant.project_id, tenant.group_id, limit]);
  const items = (res.rows ?? []).map((r: any) => ({
    fact_id: r.fact_id,
    occurred_at: r.occurred_at,
    source: r.source,
    record_json: parseRecordJsonMaybe(r.record_json) ?? r.record_json
  }));

  return reply.send({ ok: true, items });
}

async function handleApprovalApprove(req: any, reply: any, pool: Pool) {
  try {
    const auth = requireAoActScopeV0(req, reply, "approval.decide");
    if (!auth) return reply;
    (req as any).auth = auth;
    if (!requireApprovalDeciderRoleV1(reply, auth)) return reply;

    const body: any = req.body ?? {};
    if (!isNonEmptyString(body.request_id)) return badRequest(reply, "MISSING_OR_INVALID:request_id");
    const request_id = body.request_id;

    const res = await pool.query(`
      SELECT fact_id, record_json
      FROM facts
      WHERE (record_json::jsonb->>'type') = 'approval_request_v1'
        AND (record_json::jsonb->'payload'->>'request_id') = $1
        AND (record_json::jsonb->'payload'->>'tenant_id') = $2
        AND (record_json::jsonb->'payload'->>'project_id') = $3
        AND (record_json::jsonb->'payload'->>'group_id') = $4
      ORDER BY occurred_at DESC
      LIMIT 1
    `, [request_id, auth.tenant_id, auth.project_id, auth.group_id]);
    if (!res.rows || res.rows.length < 1) return reply.status(404).send({ ok: false, error: "NOT_FOUND" });

    const rec = parseRecordJsonMaybe(res.rows[0].record_json);
    const payload = rec?.payload ?? null;
    if (!payload) return reply.status(500).send({ ok: false, error: "REQUEST_RECORD_INVALID" });

    const tenant: TenantTriple = {
      tenant_id: String(payload.tenant_id ?? ""),
      project_id: String(payload.project_id ?? ""),
      group_id: String(payload.group_id ?? "")
    };
    if (!requireTenantMatchOr404(auth, tenant, reply)) return reply;
    if (String(payload.status ?? "") !== "PENDING") return badRequest(reply, "REQUEST_NOT_PENDING");
    const requesterActorId = String(payload?.requested_by_actor_id ?? payload?.issuer?.id ?? payload?.created_by_actor_id ?? payload?.actor_id ?? "").trim();
    const requesterTokenId = String(payload?.requested_by_token_id ?? payload?.created_by_token_id ?? "").trim();
    if ((requesterActorId && requesterActorId === auth.actor_id) || (requesterTokenId && requesterTokenId === auth.token_id)) {
      return reply.status(403).send({ ok: false, error: "APPROVAL_SELF_APPROVAL_DENIED" });
    }

    const proposal = payload.proposal ?? null;
    if (!proposal) return reply.status(500).send({ ok: false, error: "REQUEST_RECORD_INVALID" });
    if (proposal.meta?.source === FOP_B1_SOURCE || proposal.meta?.fop_case_source != null) return reply.status(403).send({ ok:false, error:"FOP_B1_EXPLICIT_SOURCE_REQUIRED" });

    const decision_id = `apd_${randomUUID().replace(/-/g, "")}`;
    const isReject = isRejectDecision(body);
    if (isReject) {
      const rejected_at_ts = Date.now();
      const rejectedRequestRecord = {
        type: "approval_request_v1",
        payload: {
          ...payload,
          tenant_id: tenant.tenant_id,
          project_id: tenant.project_id,
          group_id: tenant.group_id,
          program_id: String(body.program_id ?? body.meta?.program_id ?? payload.program_id ?? "").trim() || null,
          field_id: body.field_id ?? body.meta?.field_id ?? body.target?.ref ?? null,
          season_id: body.season_id ?? body.meta?.season_id ?? null,
          request_id,
          status: "REJECTED",
          rejected_at_ts,
          rejected_by_actor_id: auth.actor_id,
          rejected_by_token_id: auth.token_id,
          reject_reason: body.reason ?? null
        }
      };
      await pool.query(
        "INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)",
        [randomUUID(), "api/v1/approvals/approve", rejectedRequestRecord]
      );
      const decision_fact_id = randomUUID();
      const decision_record = {
        type: "approval_decision_v1",
        payload: {
          tenant_id: tenant.tenant_id,
          project_id: tenant.project_id,
          group_id: tenant.group_id,
          decision_id,
          request_id,
          approval_request_id: request_id,
          approval_id: request_id,
          decision: "REJECTED",
          act_task_id: null,
          ao_act_fact_id: null,
          actor_id: auth.actor_id,
          token_id: auth.token_id,
          created_at_ts: rejected_at_ts,
          auto_task_issued: false,
          reason: body.reason ?? null,
        }
      };
      await pool.query(
        "INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)",
        [decision_fact_id, "api/v1/approvals/approve", decision_record]
      );
      return reply.send({ ok: true, request_id, decision_id, decision: "REJECTED", act_task_id: null, ao_act_fact_id: null, decision_fact_id });
    }

    const approvedRequestRecord = {
      type: "approval_request_v1",
      payload: {
        ...payload,
        tenant_id: tenant.tenant_id,
        project_id: tenant.project_id,
        group_id: tenant.group_id,
        program_id: String(body.program_id ?? body.meta?.program_id ?? payload.program_id ?? "").trim() || null,
        field_id: body.field_id ?? body.meta?.field_id ?? body.target?.ref ?? null,
        season_id: body.season_id ?? body.meta?.season_id ?? null,
        request_id,
        status: "APPROVED",
        approved_at_ts: Date.now(),
        approved_by_actor_id: auth.actor_id,
        approved_by_token_id: auth.token_id
      }
    };
    await pool.query(
      "INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)",
      [randomUUID(), "api/v1/approvals/approve", approvedRequestRecord]
    );

    const allowAutoTaskIssue = Boolean(proposal?.meta?.allow_auto_task_issue === true);
    const skipAutoTaskIssue = Boolean(proposal?.meta?.skip_auto_task_issue === true);
    if (!skipAutoTaskIssue && !allowAutoTaskIssue) {
      return reply.status(403).send({ ok: false, error: "AUTO_TASK_ISSUE_NOT_ALLOWED" });
    }
    if (skipAutoTaskIssue) {
      const decision_fact_id = randomUUID();
      const decision_record = {
        type: "approval_decision_v1",
        payload: {
          tenant_id: tenant.tenant_id,
          project_id: tenant.project_id,
          group_id: tenant.group_id,
          decision_id,
          request_id,
          approval_request_id: request_id,
          approval_id: request_id,
          decision: "APPROVED",
          act_task_id: null,
          ao_act_fact_id: null,
          actor_id: auth.actor_id,
          token_id: auth.token_id,
          created_at_ts: Date.now(),
          auto_task_issued: false,
        }
      };
      await pool.query(
        "INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)",
        [decision_fact_id, "api/v1/approvals/approve", decision_record]
      );
      return reply.send({ ok: true, request_id, decision_id, decision: "APPROVED", auto_task_issue_skipped: true, act_task_id: null, ao_act_fact_id: null });
    }

    const decision_fact_id = randomUUID();
    const autoTaskDecisionRecord = {
      type: "approval_decision_v1",
      payload: {
        tenant_id: tenant.tenant_id,
        project_id: tenant.project_id,
        group_id: tenant.group_id,
        decision_id,
        request_id,
        approval_request_id: request_id,
        approval_id: request_id,
        decision: "APPROVED",
        act_task_id: null,
        ao_act_fact_id: null,
        actor_id: auth.actor_id,
        token_id: auth.token_id,
        created_at_ts: Date.now(),
        auto_task_issued: false,
        task_issue_intent: true
      }
    };
    await pool.query(
      "INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)",
      [decision_fact_id, "api/v1/approvals/approve", autoTaskDecisionRecord]
    );

    const operationPlanId =
      String(payload.operation_plan_id ?? proposal?.meta?.operation_plan_id ?? proposal?.parameters?.operation_plan_id ?? "").trim()
      || `opl_${request_id}`;
    const programId = String(body.program_id ?? proposal?.meta?.program_id ?? "").trim();
    const primitiveParameters = normalizePrimitiveParameters(proposal?.parameters);
    const parameterSchema = normalizeAoActParameterSchema(primitiveParameters, null);
    const aoActBody = {
      tenant_id: tenant.tenant_id,
      project_id: tenant.project_id,
      group_id: tenant.group_id,
      operation_plan_id: operationPlanId,
      approval_request_id: request_id,
      ...(programId ? { program_id: programId } : {}),
      field_id: payload.field_id ?? proposal?.meta?.field_id ?? proposal?.target?.ref ?? null,
      season_id: payload.season_id ?? proposal?.meta?.season_id ?? null,
      issuer: normalizeAoActIssuer(auth, proposal.issuer),
      action_type: proposal.action_type,
      target: normalizeAoActTarget(proposal.target),
      time_window: proposal.time_window,
      parameter_schema: parameterSchema,
      parameters: primitiveParameters,
      constraints: normalizeAoActConstraints(proposal.constraints),
      meta: normalizeAoActMeta(proposal.meta)
    };

    await ensureCompatibilityApprovalPlanReadyV1(pool, {
      tenant,
      operation_plan_id: operationPlanId,
      approval_request_id: request_id,
      approval_decision_fact_id: decision_fact_id,
      proposal,
      request_payload: approvedRequestRecord.payload,
      actor_id: auth.actor_id,
      token_id: auth.token_id,
    });

    const aoResp = await fetch(`${buildInternalBaseUrl(req)}/api/v1/actions/task`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "authorization": (() => {
          const internalToken = String(process.env.GEOX_INTERNAL_TASK_ISSUER_TOKEN ?? "").trim();
          if (!internalToken) throw new Error("INTERNAL_TASK_ISSUER_TOKEN_MISSING");
          return internalToken.toLowerCase().startsWith("bearer ") ? internalToken : `Bearer ${internalToken}`;
        })()
      },
      body: JSON.stringify(aoActBody)
    });
    const aoJson: any = await aoResp.json().catch(() => null);
    if (!aoResp.ok || !aoJson?.ok) {
      return reply.status(400).send({ ok: false, error: "AO_ACT_TASK_ISSUE_FAILED", detail: aoJson ?? null });
    }

    const act_task_id = String(aoJson.act_task_id ?? "");
    const ao_fact_id = String(aoJson.fact_id ?? "");

    return reply.send({
      ok: true,
      request_id,
      decision_id,
      operation_plan_id: operationPlanId,
      act_task_id,
      ao_act_fact_id: ao_fact_id,
      decision_fact_id
    });
  } catch (e: any) {
    if (reply.sent) return;
    if (String(e?.message ?? "") === "INTERNAL_TASK_ISSUER_TOKEN_MISSING") {
      return reply.status(500).send({ ok: false, error: "INTERNAL_TASK_ISSUER_TOKEN_MISSING" });
    }
    return reply.status(400).send({ ok: false, error: e?.message ?? "BAD_REQUEST" });
  }
}

async function handleCreateOperationPlanFromApprovalDecision(req: any, reply: any, pool: Pool) {
  const auth = requireAoActScopeV0(req, reply, "operation.plan.create");
  if (!auth) return reply;
  if (!(auth.role === "operator" || auth.role === "admin")) return reply.status(403).send({ ok: false, error: "ROLE_OPERATOR_OR_ADMIN_REQUIRED" });
  const body: any = req.body ?? {};
  let tenant: TenantTriple;
  try { tenant = assertTenantTriple(body); } catch { return reply.status(400).send({ surface: "OPERATOR", status: "REJECTED_INVALID_INPUT", operation_plan_created: false, operation_plan_transition_created: false, task_created: false, dispatch_created: false, receipt_created: false, roi_created: false, field_memory_created: false, no_direct_execution: true }); }
  if (!requireTenantMatchOr404(auth, tenant, reply)) return reply;
  const idempotencyKey = String(body.idempotency_key ?? "").trim();
  const prior = await latestOperationPlanSubmissionByIdempotency(pool, tenant.tenant_id, idempotencyKey);
  if (prior) return reply.send({ ...prior, status: "REJECTED_DUPLICATE", duplicate: true });
  const decisionId = String((req.params as any)?.decision_id ?? "").trim();
  const fieldId = String(body.field_id ?? "").trim();
  const zoneId = body.zone_id === undefined || body.zone_id === null ? null : String(body.zone_id).trim();
  const decision = await latestScopedApprovalDecisionById(pool, { tenantId: tenant.tenant_id, projectId: tenant.project_id, groupId: tenant.group_id, fieldId, zoneId }, decisionId);
  const requestId = String(decision?.payload?.approval_request_id ?? decision?.payload?.request_id ?? decision?.payload?.source_approval_request_id ?? "").trim() || null;
  const requestTransition = await latestApprovalRequestApprovedTransitionForDecision(pool, { tenantId: tenant.tenant_id, projectId: tenant.project_id, groupId: tenant.group_id, fieldId, zoneId }, requestId, decisionId);
  const createdTs = Date.now();
  const createdAt = new Date(createdTs).toISOString();
  const submission = buildOperationPlanFromApprovalDecisionV1({ tenant_id: tenant.tenant_id, project_id: tenant.project_id, group_id: tenant.group_id, field_id: fieldId, zone_id: zoneId, operator_id: String(body.operator_id ?? auth.actor_id).trim(), idempotency_key: idempotencyKey, submission_reason: String(body.submission_reason ?? "").trim(), sourceApprovalDecision: decision?.payload ?? null, sourceApprovalDecisionFactId: decision?.fact_id ?? null, sourceApprovalRequestTransition: requestTransition?.payload ?? null, sourceApprovalRequestFactId: requestTransition?.fact_id ?? null, submission_id: "sub_" + randomUUID().replace(/-/g, ""), operation_plan_id: "opl_" + randomUUID().replace(/-/g, ""), created_ts: createdTs, created_at: createdAt });
  if (submission.status !== "OPERATION_PLAN_CREATED") return reply.status(400).send(submission);
  const planFactId = "fact_" + randomUUID();
  const submissionFactId = "fact_" + randomUUID();
  const payload: any = { ...submission, operation_plan_fact_id: planFactId };
  const planPayload = { ...((submission as any).operation_plan_v1 ?? {}), approval_decision_fact_id: decision?.fact_id ?? null };
  payload.operation_plan_v1 = planPayload;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)", [submissionFactId, "operator_approval_decision_operation_plan_api", JSON.stringify({ type: "operator_approval_decision_operation_plan_submission_v1", payload })]);
    await client.query("INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)", [planFactId, "operator_approval_decision_operation_plan_api", JSON.stringify({ type: "operation_plan_v1", payload: planPayload })]);
    await upsertOperationPlanIndexV1(client, { operation_plan_id: String(planPayload.operation_plan_id), tenant_id: tenant.tenant_id, project_id: tenant.project_id, group_id: tenant.group_id, field_id: fieldId, zone_id: zoneId, spatial_scope_json: planPayload.spatial_scope ?? null, season_id: planPayload.season_id ?? null, program_id: planPayload.program_id ?? null, recommendation_id: planPayload.recommendation_id ?? null, recommendation_fact_id: planPayload.recommendation_fact_id ?? null, approval_request_id: planPayload.approval_request_id ?? null, approval_decision: planPayload.approval_decision ?? null, approval_decision_fact_id: decision?.fact_id ?? null, status: String(planPayload.status), act_task_id: null, receipt_fact_id: null, source_fact_id: planFactId, created_ts: Number(planPayload.created_ts), updated_ts: Number(planPayload.updated_ts) });
    await client.query("COMMIT");
    return reply.send(payload);
  } catch (e: any) { await client.query("ROLLBACK").catch(() => undefined); return reply.status(500).send({ ok: false, error: e?.message ?? "INTERNAL_ERROR" }); } finally { client.release(); }
}

export function registerApprovalRequestV1Routes(app: FastifyInstance, pool: Pool) {
  app.post("/api/v1/operator/recommendations/:recommendation_id/request-approval", async (req, reply) => handleRecommendationApprovalRequest(req, reply, pool));
  app.post("/api/v1/operator/approval-requests/:request_id/decision", async (req, reply) => handleRecommendationApprovalDecision(req, reply, pool));
  app.post("/api/v1/operator/approval-decisions/:decision_id/create-operation-plan", async (req, reply) => handleCreateOperationPlanFromApprovalDecision(req, reply, pool));
  app.post("/api/v1/approvals/request", async (req, reply) => handleApprovalRequest(req, reply, pool));
  app.get("/api/v1/approvals/requests", async (req, reply) => handleApprovalRequestsList(req, reply, pool));
  app.post("/api/v1/approvals/approve", async (req, reply) => {
    const request_id = String(((req as any).body ?? {}).request_id ?? "").trim();
    if (!request_id) return badRequest(reply, "MISSING_OR_INVALID:request_id");
    return handleApprovalApprove(req, reply, pool);
  });
  registerDeprecatedApprovalRequestAliases(app, pool);
}

export function registerApprovalRequestLegacyRoutes(app: FastifyInstance, pool: Pool) {
  // POST /api/control/approval_request/v1/request
  // @deprecated - use /api/v1/approvals/*
  app.post("/api/control/approval_request/v1/request", async (req, reply) => {
    reply.header("X-Deprecated", "true");
    logLegacyApprovalWarning(req, "/api/control/approval_request/v1/request");
    return handleApprovalRequest(req, reply, pool);
  });

  // GET /api/control/approval_request/v1/requests
  // @deprecated - use /api/v1/approvals/*
  app.get("/api/control/approval_request/v1/requests", async (req, reply) => {
    reply.header("X-Deprecated", "true");
    logLegacyApprovalWarning(req, "/api/control/approval_request/v1/requests");
    return handleApprovalRequestsList(req, reply, pool);
  });

  // POST /api/control/approval_request/v1/approve
  // @deprecated - use /api/v1/approvals/*
  app.post("/api/control/approval_request/v1/approve", async (req, reply) => {
    reply.header("X-Deprecated", "true");
    logLegacyApprovalWarning(req, "/api/control/approval_request/v1/approve");
    return handleApprovalApprove(req, reply, pool);
  });
}

export function registerControlApprovalRequestV1Routes(app: FastifyInstance, pool: Pool) {
  registerApprovalRequestV1Routes(app, pool);
  registerApprovalRequestLegacyRoutes(app, pool);
}

// @deprecated - use /api/v1/approvals/*
export function registerDeprecatedApprovalRequestAliases(app: FastifyInstance, pool: Pool) {
  app.post("/api/v1/approval-requests", async (req, reply) => {
    reply.header("X-Deprecated", "true");
    return handleApprovalRequest(req, reply, pool);
  });
  app.get("/api/v1/approval-requests", async (req, reply) => {
    reply.header("X-Deprecated", "true");
    return handleApprovalRequestsList(req, reply, pool);
  });
  app.post("/api/v1/approval-requests/:request_id/approve", async (req, reply) => {
    reply.header("X-Deprecated", "true");
    const request_id = String((req.params as any)?.request_id ?? "").trim();
    if (!request_id) return badRequest(reply, "MISSING_OR_INVALID:request_id");
    (req as any).body = { ...((req as any).body ?? {}), request_id };
    return handleApprovalApprove(req, reply, pool);
  });
}


// FOP-01B: explicitly authorized independent business-case source in the
// existing Approval / OperationPlan write facade (RES-128, RES-258).
// No new production registration. H38 and the normal route graph are unchanged.
const FOP_B1_SOURCE="FOP_P16_BUSINESS_DECISION_TEST_ONLY";
function assertFopB1IsolatedRuntime(){
  if(process.env.GITHUB_REPOSITORY!=="liyongshang44-max/farm-decision-workspace"||
    process.env.GITHUB_HEAD_REF!=="acceptance/fop01b-native-b1-private"||
    process.env.GITHUB_ACTIONS!=="true"||process.env.RUNNER_ENVIRONMENT!=="github-hosted"||
    process.env.GITHUB_EVENT_NAME!=="pull_request"||process.env.FOP_B1_NATIVE_TEST_ONLY!=="1"||
    process.env.P6_TEST_ONLY!=="1"||process.env.GEOX_RUNTIME_ENV!=="test"||
    process.env.NODE_ENV==="production"||process.env.FDW_REAL_MANAGER_TEST_ONLY!=="1"||
    process.env.FOP_FDW_ISOLATED_READ_ONLY!=="1")throw Error("FOP_B1_ISOLATED_NATIVE_HOST_REQUIRED");
}

const WRITER="fop_p16_native_control_test_only_v0";
const need=(v:unknown,code:string)=>{if(!v)throw Error(code);};
type Input=P16CaseInputV0 & {nativeAuth:AoActAuthContextV0};
type Row={fact_id:string;source:string;record_json:{type:string;payload:any}};
function auth(input:Input,cap:AoActScopeV0,roles:string[]) {
 const a=input.nativeAuth,s=input.scope;
 need(a.actor_id && a.token_id && roles.includes(a.role) && a.scopes.includes(cap) && isScopeAllowedForRoleV1(a.role,cap) &&
 a.tenant_id===s.tenant_id && a.project_id===s.project_id && a.group_id===s.group_id && a.allowed_field_ids.includes(s.field_id),"FOP_B1_NATIVE_AUTH_DENIED");
}
const scopeMatch=(p:any,s:Input["scope"])=>["tenant_id","project_id","group_id","field_id"].every(k=>p?.[k]===s[k as keyof typeof s]);
async function tx<T>(pool:Pool,input:Input,fn:(db:PoolClient)=>Promise<T>):Promise<T>{
 assertFopB1IsolatedRuntime();
 const db=await pool.connect();
 try{await db.query("BEGIN");
 const identity=(await db.query("SELECT current_database() AS db,current_user AS principal")).rows[0];
 need(identity?.db==="geox_p6_bc_native_test"&&identity?.principal==="geox_runtime_v1","FOP_B1_NATIVE_DATABASE_DENIED");
 await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",[JSON.stringify([WRITER,input.scope.tenant_id,input.scope.project_id,input.scope.group_id,input.scope.field_id,input.expected.id])]);
 const result=await fn(db);await db.query("COMMIT");return result;
 }catch(e){await db.query("ROLLBACK");throw e;}finally{db.release();}
}
async function insert(db:PoolClient,type:string,payload:any){
 const id=randomUUID();await db.query("INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1,NOW(),$2,$3::jsonb)",[id,WRITER,JSON.stringify({type,payload})]);return id;
}
async function rows(db:PoolClient,type:string,key:string,value:string,input:Input):Promise<Row[]>{
 const s=input.scope;const r=await db.query("SELECT fact_id,source,record_json::jsonb AS record_json FROM facts WHERE record_json::jsonb->>'type'=$1 AND record_json::jsonb->'payload'->>$2=$3 AND record_json::jsonb#>>'{payload,tenant_id}'=$4 AND record_json::jsonb#>>'{payload,project_id}'=$5 AND record_json::jsonb#>>'{payload,group_id}'=$6 ORDER BY occurred_at,fact_id",[type,key,value,s.tenant_id,s.project_id,s.group_id]);return r.rows;
}
async function binding(db:PoolClient,input:Input,requestId:string){
 const current=await readCurrentP16BusinessCaseV0(input);
 const origins=await rows(db,"fop_p16_approval_submission_v0","request_id",requestId,input);
 need(origins.length===1&&origins[0].source===WRITER,"FOP_B1_NATIVE_SOURCE_NOT_FOUND");
 const origin=origins[0].record_json.payload;
 need(scopeMatch(origin,input.scope)&&isDeepStrictEqual(origin.case_source,current.source)&&isDeepStrictEqual(origin.time_window,input.timeWindow),"FOP_B1_APPROVED_PROPOSAL_CHANGED");
 const requests=await rows(db,"approval_request_v1","request_id",requestId,input);
 const first=requests.find(r=>r.fact_id===origin.approval_request_fact_id);
 need(first&&first.source==="api/v1/approvals/request","FOP_B1_REQUEST_FACT_NOT_FOUND");
 const pending=first!.record_json.payload;
 need(scopeMatch(pending,input.scope)&&pending.status==="PENDING"&&pending.actor_id===origin.actor_id&&pending.token_id===origin.token_id&&isDeepStrictEqual(pending.proposal,origin.proposal),"FOP_B1_REQUEST_PROVENANCE_MISMATCH");
 return {current,origin,pending,requests};
}
async function requestP16BusinessApprovalV0(pool:Pool,input:Input){
 auth(input,"approval.request",["admin"]);
 return tx(pool,input,async db=>{
 const prepared=await prepareP16NativeApprovalIntentV0(input),body=prepared.approval_request_body;
 const existing=await rows(db,"fop_p16_approval_submission_v0","case_id",input.expected.id,input);
 const matches=existing.filter(r=>scopeMatch(r.record_json.payload,input.scope)&&r.record_json.payload.case_version===input.expected.version);
 need(matches.length<=1,"FOP_B1_DUPLICATE_SOURCE_CONFLICT");
 if(matches.length){const old=matches[0].record_json.payload;need(matches[0].source===WRITER&&old.actor_id===input.nativeAuth.actor_id&&old.token_id===input.nativeAuth.token_id,"FOP_B1_REQUEST_REPLAY_DENIED");await binding(db,input,old.request_id);return {request_id:old.request_id,fact_id:old.approval_request_fact_id,replayed:true};}
 const created=await createApprovalRequestV1(db,input.nativeAuth,body);
 const {issuer,action_type,target,time_window,parameter_schema,parameters,constraints,meta}=body;
 await insert(db,"fop_p16_approval_submission_v0",{...input.scope,case_id:input.expected.id,case_version:input.expected.version,case_source:meta.fop_case_source,time_window,request_id:created.request_id,approval_request_fact_id:created.fact_id,actor_id:input.nativeAuth.actor_id,token_id:input.nativeAuth.token_id,proposal:{issuer,action_type,target,time_window,parameter_schema,parameters,constraints,meta}});
 return {...created,replayed:false};
 });
}
async function decideP16BusinessApprovalV0(pool:Pool,input:Input,requestId:string,decision:"APPROVED"|"REJECTED",reason:string){
 auth(input,"approval.decide",["approver","admin"]);need(["APPROVED","REJECTED"].includes(decision)&&reason.trim(),"FOP_B1_DECISION_INVALID");
 return tx(pool,input,async db=>{
 const {origin,pending,requests}=await binding(db,input,requestId),a=input.nativeAuth;
 need(a.actor_id!==origin.actor_id&&a.token_id!==origin.token_id,"FOP_B1_SELF_APPROVAL_DENIED");
 const prior=await rows(db,"approval_decision_v1","request_id",requestId,input);
 if(prior.length){need(prior.length===1&&prior[0].source===WRITER&&prior[0].record_json.payload.actor_id===a.actor_id&&prior[0].record_json.payload.token_id===a.token_id&&prior[0].record_json.payload.decision===decision&&prior[0].record_json.payload.reason===reason&&requests.length===2&&requests.some(r=>r.source===WRITER&&r.record_json.payload.approval_decision_fact_id===prior[0].fact_id),"FOP_B1_DECISION_CONFLICT");return {decision_id:prior[0].record_json.payload.decision_id,decision_fact_id:prior[0].fact_id,replayed:true};}
 need(requests.length===1,"FOP_B1_REQUEST_NOT_PENDING");
 const decision_id="apd_"+randomUUID().replace(/-/g,"");
 const decision_fact_id=await insert(db,"approval_decision_v1",{...input.scope,zone_id:null,source:FOP_B1_SOURCE,decision_id,request_id:requestId,approval_request_id:requestId,approval_request_fact_id:origin.approval_request_fact_id,decision,reason,actor_id:a.actor_id,token_id:a.token_id,case_source:origin.case_source,auto_task_issued:false,operation_plan_created:false,task_created:false,dispatch_created:false,roi_created:false,field_memory_created:false,created_at_ts:Date.now()});
 await insert(db,"approval_request_v1",{...pending,zone_id:null,status:decision,decision_id,approval_decision_fact_id:decision_fact_id,approval_decision_created:true,operation_plan_created:false,task_created:false,dispatch_created:false,roi_created:false,field_memory_created:false});
 return {decision_id,decision_fact_id,replayed:false};
 });
}
async function createP16BusinessOperationPlanV0(pool:Pool,input:Input,requestId:string,decisionFactId:string){
 auth(input,"operation.plan.create",["operator","admin"]);
 return tx(pool,input,async db=>{
 const {origin,pending,requests}=await binding(db,input,requestId);
 const decisions=await rows(db,"approval_decision_v1","request_id",requestId,input);
 need(decisions.length===1&&decisions[0].fact_id===decisionFactId&&decisions[0].source===WRITER,"FOP_B1_DECISION_FACT_NOT_FOUND");
 const d=decisions[0].record_json.payload;
 const transitions=requests.filter(r=>r.source===WRITER&&r.record_json.payload.status==="APPROVED"&&r.record_json.payload.approval_decision_fact_id===decisionFactId);
 need(requests.length===2&&transitions.length===1&&scopeMatch(d,input.scope)&&d.source===FOP_B1_SOURCE&&d.decision==="APPROVED"&&d.approval_request_fact_id===origin.approval_request_fact_id&&d.actor_id!==origin.actor_id&&d.token_id!==origin.token_id&&d.auto_task_issued===false&&isDeepStrictEqual(d.case_source,origin.case_source)&&scopeMatch(transitions[0].record_json.payload,input.scope)&&isDeepStrictEqual(transitions[0].record_json.payload.proposal,pending.proposal),"FOP_B1_NATIVE_APPROVAL_REQUIRED");
 const prior=await rows(db,"operation_plan_v1","approval_request_id",requestId,input);
 if(prior.length){need(prior.length===1&&prior[0].source===WRITER&&prior[0].record_json.payload.approval_decision_fact_id===decisionFactId&&isDeepStrictEqual(prior[0].record_json.payload.business_case_source,origin.case_source),"FOP_B1_PLAN_CONFLICT");return {operation_plan_id:prior[0].record_json.payload.operation_plan_id,operation_plan_fact_id:prior[0].fact_id,replayed:true};}
 const now=Date.now(),operation_plan_id="opl_"+randomUUID().replace(/-/g,"");
 const plan={...input.scope,zone_id:null,operation_plan_id,spatial_scope:{field_id:input.scope.field_id,zone_id:null},source:FOP_B1_SOURCE,business_case_source:origin.case_source,recommendation_id:null,recommendation_fact_id:null,approval_request_id:requestId,approval_request_fact_id:origin.approval_request_fact_id,approval_request_transition_fact_id:transitions[0].fact_id,approval_decision:"APPROVE",approval_decision_fact_id:decisionFactId,source_approval_decision_id:d.decision_id,action_type:"IRRIGATE",target:pending.proposal.target,parameters:pending.proposal.parameters,time_window:pending.proposal.time_window,irrigation_method:origin.case_source.selected_alternative.irrigation_method,operator_id:input.nativeAuth.actor_id,token_id:input.nativeAuth.token_id,status:"CREATED",act_task_id:null,receipt_fact_id:null,created_ts:now,updated_ts:now};
 const operation_plan_fact_id=await insert(db,"operation_plan_v1",plan);
 await upsertOperationPlanIndexV1(db,{...plan,zone_id:null,spatial_scope_json:plan.spatial_scope,source_fact_id:operation_plan_fact_id});
 return {operation_plan_id,operation_plan_fact_id,replayed:false};
 });
}


// Only the isolated server composition can install these handlers. Native auth
// is resolved by the existing bearer-token scope gate on every HTTP request;
// the FDW reader is a trusted server port, not a browser-supplied assertion.
export function createFopP16BusinessControlTestOnlyV0(pool:Pool, readAuthorizedCase:P16CaseReaderV0){
 assertFopB1IsolatedRuntime();
 if(typeof readAuthorizedCase!=="function")throw Error("FOP_B1_AUTHORIZED_READER_REQUIRED");
 function handler(cap:AoActScopeV0, extra:string[], run:(input:Input,body:any)=>Promise<unknown>){
  return async(req:any,reply:any)=>{
   try{
    assertFopB1IsolatedRuntime();
    const nativeAuth=requireAoActScopeV0(req,reply,cap);if(!nativeAuth)return reply;
    const b=req.body;
    need(b&&typeof b==="object"&&!Array.isArray(b),"FOP_B1_INPUT_REQUIRED");
    const keys=["field_id","case_ref","time_window",...extra];
    need(Object.keys(b).length===keys.length&&Object.keys(b).every(k=>keys.includes(k)),"FOP_B1_INPUT_FIELDS_DENIED");
    need(typeof b.field_id==="string"&&b.case_ref&&Object.keys(b.case_ref).sort().join(",")==="content_hash,id,kind,version"&&b.time_window&&Object.keys(b.time_window).sort().join(",")==="end_ts,start_ts","FOP_B1_EXACT_REFERENCE_REQUIRED");
    const scope={tenant_id:nativeAuth.tenant_id,project_id:nativeAuth.project_id,group_id:nativeAuth.group_id,field_id:b.field_id};
    const input:Input={scope,expected:b.case_ref,timeWindow:b.time_window,nativeAuth,readAuthorizedCase};
    return reply.send(await run(input,b));
   }catch(e:any){return reply.status(403).send({ok:false,error:String(e?.message??"FOP_B1_DENIED")});}
  };
 }
 return {
  request:handler("approval.request",[],input=>requestP16BusinessApprovalV0(pool,input)),
  decide:handler("approval.decide",["request_id","decision","reason"],(input,b)=>decideP16BusinessApprovalV0(pool,input,b.request_id,b.decision,b.reason)),
  plan:handler("operation.plan.create",["request_id","decision_fact_id"],(input,b)=>createP16BusinessOperationPlanV0(pool,input,b.request_id,b.decision_fact_id))
 };
}
