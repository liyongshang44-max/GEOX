// apps/server/src/routes/as_executed_v1.ts
import type { FastifyInstance, FastifyReply } from "fastify";
import type { Pool } from "pg";
import { requireAoActScopeV0 } from "../auth/ao_act_authz_v0.js";

import {
  createAsExecutedFromReceipt,
  getAsExecutedById,
  listAsExecutedByReceipt,
  listAsExecutedByTask,
  listAsExecutedByPrescription,
} from "../domain/execution/as_executed_v1.js";
import { createAsExecutedFromAoActReceiptV1 } from "../domain/execution/as_executed_from_ao_act_receipt_v1.js";

type TenantTriple = {
  tenant_id: string;
  project_id: string;
  group_id: string;
};

function tenantFromBodyWithAuth(body: any, auth: TenantTriple): TenantTriple {
  return {
    tenant_id: String(body?.tenant_id ?? auth.tenant_id).trim(),
    project_id: String(body?.project_id ?? auth.project_id).trim(),
    group_id: String(body?.group_id ?? auth.group_id).trim(),
  };
}

function tenantFromQueryWithAuth(query: any, auth: TenantTriple): TenantTriple {
  return {
    tenant_id: String(query?.tenant_id ?? auth.tenant_id).trim(),
    project_id: String(query?.project_id ?? auth.project_id).trim(),
    group_id: String(query?.group_id ?? auth.group_id).trim(),
  };
}

function requireTenantScope(reply: FastifyReply, tenant: TenantTriple): boolean {
  if (!tenant.tenant_id || !tenant.project_id || !tenant.group_id) {
    reply.status(400).send({ ok: false, error: "MISSING_TENANT_SCOPE" });
    return false;
  }
  return true;
}

function requireTenantMatchOr404(reply: FastifyReply, auth: TenantTriple, tenant: TenantTriple): boolean {
  if (auth.tenant_id !== tenant.tenant_id || auth.project_id !== tenant.project_id || auth.group_id !== tenant.group_id) {
    reply.status(404).send({ ok: false, error: "NOT_FOUND" });
    return false;
  }
  return true;
}

function missingCoveragePercent(coverage: any): boolean {
  const raw = coverage?.coverage_percent ?? coverage?.coveragePercent;
  if (raw == null) return true;
  if (typeof raw === "string" && !raw.trim()) return true;
  return !Number.isFinite(Number(raw));
}

async function normalizeWholeFieldAsAppliedCoverage(pool: Pool, tenant: TenantTriple, asApplied: any): Promise<void> {
  if (!asApplied?.as_applied_id || !asApplied?.field_id) return;
  const coverage = asApplied.coverage && typeof asApplied.coverage === "object" ? asApplied.coverage : {};
  if (!missingCoveragePercent(coverage)) return;

  const normalizedCoverage = {
    ...coverage,
    coverage_percent: 100,
  };

  await pool.query(
    `UPDATE as_applied_map_v1
        SET coverage = $1::jsonb,
            updated_at = now()
      WHERE tenant_id = $2
        AND project_id = $3
        AND group_id = $4
        AND as_applied_id = $5`,
    [
      JSON.stringify(normalizedCoverage),
      tenant.tenant_id,
      tenant.project_id,
      tenant.group_id,
      asApplied.as_applied_id,
    ],
  );

  asApplied.coverage = normalizedCoverage;
}

export function registerAsExecutedV1Routes(app: FastifyInstance, pool: Pool): void {
  app.get("/api/v1/as-executed/health", async () => ({
    ok: true,
    module: "as_executed_v1",
  }));

  app.post("/api/v1/as-executed/from-receipt", async (req, reply) => {
    const auth = requireAoActScopeV0(req, reply, "ao_act.receipt.write");
    if (!auth) return reply;
    const body: any = req.body ?? {};
    const tenant = tenantFromBodyWithAuth(body, auth);
    if (!requireTenantScope(reply, tenant)) return;
    if (!requireTenantMatchOr404(reply, auth, tenant)) return;

    const task_id = String(body?.task_id ?? "").trim();
    const receipt_id = String(body?.receipt_id ?? "").trim();
    if (!task_id) {
      return reply.status(400).send({ ok: false, error: "MISSING_TASK_ID" });
    }

    try {
      const result = await createAsExecutedFromReceipt(pool, {
        ...tenant,
        task_id,
        receipt_id: receipt_id || null,
        simulation_authority: auth,
      });
      // Virtual coverage is not a whole-field measurement.
      if(result.as_executed.executed?.is_simulated!==true)await normalizeWholeFieldAsAppliedCoverage(pool, tenant, result.as_applied);
      return reply.send({
        ok: true,
        as_executed: result.as_executed,
        as_applied: result.as_applied,
        idempotent: result.idempotent,
      });
    } catch (error) {
      const code = String((error as Error)?.message ?? "");
      if (code === "RECEIPT_NOT_FOUND") {
        return reply.status(404).send({ ok: false, error: code });
      }
      if (code === "FOP_AS_EXECUTED_AUTHORITY_DENIED" || code === "FOP_AS_EXECUTED_DATABASE_DENIED") {
        return reply.status(403).send({ok:false,error:code});
      }
      if(code.startsWith("FOP_AS_EXECUTED_"))return reply.status(422).send({ok:false,error:code});
      if (code === "INVALID_RECEIPT_TASK_ID") {
        return reply.status(422).send({ ok: false, error: code });
      }
      req.log.error({ err: error }, "create as-executed from receipt failed");
      return reply.status(500).send({ ok: false, error: "INTERNAL_ERROR" });
    }
  });

  app.post("/api/v1/as-executed/from-ao-act-receipt-v1", async (req, reply) => {
    const auth = requireAoActScopeV0(req, reply, "ao_act.receipt.write");
    if (!auth) return reply;
    if (!["executor", "operator", "admin"].includes(String(auth.role))) {
      return reply.status(403).send({ ok: false, error: "AUTH_ROLE_SCOPE_DENIED" });
    }
    const body: any = req.body ?? {};
    const tenant = tenantFromBodyWithAuth(body, auth);
    if (!requireTenantScope(reply, tenant)) return;
    if (!requireTenantMatchOr404(reply, auth, tenant)) return;
    const result = await createAsExecutedFromAoActReceiptV1(pool, {
      ...tenant,
      field_id: String(body?.field_id ?? "").trim(),
      zone_id: body?.zone_id == null ? null : String(body.zone_id).trim(),
      operation_plan_id: String(body?.operation_plan_id ?? "").trim(),
      act_task_id: String(body?.act_task_id ?? "").trim(),
      receipt_id: String(body?.receipt_id ?? "").trim(),
      idempotency_key: body?.idempotency_key == null ? null : String(body.idempotency_key).trim(),
    });
    const code = result.status === "AS_EXECUTED_RECORDED" ? 200
      : result.status === "REJECTED_RECEIPT_NOT_FOUND" || result.status === "REJECTED_OPERATION_PLAN_NOT_FOUND" ? 404
      : result.status === "REJECTED_INVALID_INPUT" ? 400
      : result.status === "REJECTED_DUPLICATE" ? 409
      : 422;
    return reply.status(code).send(result);
  });

  app.get("/api/v1/as-executed/:as_executed_id", async (req, reply) => {
    const auth = requireAoActScopeV0(req, reply, "ao_act.index.read");
    if (!auth) return reply;
    const query: any = req.query ?? {};
    const params: any = req.params ?? {};
    const tenant = tenantFromQueryWithAuth(query, auth);
    if (!requireTenantScope(reply, tenant)) return;
    if (!requireTenantMatchOr404(reply, auth, tenant)) return;

    const as_executed_id = String(params?.as_executed_id ?? "").trim();
    if (!as_executed_id) {
      return reply.status(400).send({ ok: false, error: "MISSING_AS_EXECUTED_ID" });
    }

    const row = await getAsExecutedById(pool, { ...tenant, as_executed_id });
    if (!row) return reply.status(404).send({ ok: false, error: "NOT_FOUND" });
    return reply.send({ ok: true, as_executed: row });
  });

  app.get("/api/v1/as-executed/by-task/:task_id", async (req, reply) => {
    const auth = requireAoActScopeV0(req, reply, "ao_act.index.read");
    if (!auth) return reply;
    const query: any = req.query ?? {};
    const params: any = req.params ?? {};
    const tenant = tenantFromQueryWithAuth(query, auth);
    if (!requireTenantScope(reply, tenant)) return;
    if (!requireTenantMatchOr404(reply, auth, tenant)) return;

    const task_id = String(params?.task_id ?? "").trim();
    if (!task_id) {
      return reply.status(400).send({ ok: false, error: "MISSING_TASK_ID" });
    }

    const rows = await listAsExecutedByTask(pool, { ...tenant, task_id });
    return reply.send({ ok: true, as_executed: rows });
  });

  app.get("/api/v1/as-executed/by-receipt/:receipt_id", async (req, reply) => {
    const auth = requireAoActScopeV0(req, reply, "ao_act.index.read");
    if (!auth) return reply;
    const query: any = req.query ?? {};
    const params: any = req.params ?? {};
    const tenant = tenantFromQueryWithAuth(query, auth);
    if (!requireTenantScope(reply, tenant)) return;
    if (!requireTenantMatchOr404(reply, auth, tenant)) return;

    const receipt_id = String(params?.receipt_id ?? "").trim();
    if (!receipt_id) {
      return reply.status(400).send({ ok: false, error: "MISSING_RECEIPT_ID" });
    }

    const rows = await listAsExecutedByReceipt(pool, { ...tenant, receipt_id });
    return reply.send({ ok: true, as_executed: rows });
  });

  app.get("/api/v1/as-executed/by-prescription/:prescription_id", async (req, reply) => {
    const auth = requireAoActScopeV0(req, reply, "ao_act.index.read");
    if (!auth) return reply;
    const query: any = req.query ?? {};
    const params: any = req.params ?? {};
    const tenant = tenantFromQueryWithAuth(query, auth);
    if (!requireTenantScope(reply, tenant)) return;
    if (!requireTenantMatchOr404(reply, auth, tenant)) return;

    const prescription_id = String(params?.prescription_id ?? "").trim();
    if (!prescription_id) {
      return reply.status(400).send({ ok: false, error: "MISSING_PRESCRIPTION_ID" });
    }

    const rows = await listAsExecutedByPrescription(pool, { ...tenant, prescription_id });
    return reply.send({ ok: true, records: rows });
  });

}