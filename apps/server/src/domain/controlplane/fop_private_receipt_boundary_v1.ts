// FOP private simulator may delegate one exact server-derived receipt in-process.
// No HTTP credential/header, payload marker, or caller-provided flag grants this capability.
import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
import type { FastifyInstance } from "fastify";
import type { AoActAuthContextV0 } from "../../auth/ao_act_authz_v0.js";

export const FOP_GENERIC_RECEIPT_DENIED_V1 = "FOP_GENERIC_RECEIPT_DENIED";

export function isFopPrivateReceiptTaskV1(task: any): boolean {
  return task?.meta?.source === "OPERATION_PLAN_READY_V1" &&
    task.meta.recommendation_id == null && task.meta.recommendation_fact_id == null;
}

export function isFopPrivateReceiptPlanV1(plan: any): boolean {
  return plan?.source === "FOP_P16_BUSINESS_DECISION_TEST_ONLY";
}

export function isFopPrivateReceiptRuntimeV1(): boolean {
  return process.env.GEOX_RUNTIME_ENV === "test" && process.env.NODE_ENV !== "production" &&
    process.env.P6_TEST_ONLY === "1" && process.env.FOP_B1_NATIVE_TEST_ONLY === "1" &&
    process.env.FOP_B3_OUTBOX_TEST_ONLY === "1" && process.env.FOP_B3_SIMULATOR_TEST_ONLY === "1" &&
    process.env.GITHUB_REPOSITORY === "liyongshang44-max/farm-decision-workspace" &&
    process.env.GITHUB_HEAD_REF === "acceptance/fop01b-native-b1-private" &&
    process.env.GITHUB_ACTIONS === "true" && process.env.RUNNER_ENVIRONMENT === "github-hosted" &&
    process.env.GITHUB_EVENT_NAME === "pull_request";
}

type Delegation = { app: FastifyInstance; auth: AoActAuthContextV0; body: unknown; active: boolean };
const current = new AsyncLocalStorage<Delegation>();

// The native simulator calls this only after its existing task/plan/approval,
// preparation, database, virtual-device, lease, publish and model checks.
// app.inject invokes the existing canonical route with all of its normal guards.
export async function delegateFopSimulatorReceiptV1(
  app: FastifyInstance, auth: AoActAuthContextV0, authorization: string, body: unknown
): Promise<{ ok: boolean; status: number; json: any }> {
  const payload = JSON.stringify(body);
  const permit: Delegation = { app, auth: structuredClone(auth), body: JSON.parse(payload), active: true };
  try {
    return await current.run(permit, async () => {
      const response = await app.inject({ method: "POST", url: "/api/v1/actions/receipt",
        headers: { authorization, "content-type": "application/json" }, payload });
      let json: any = null;
      try { json = response.json(); } catch { /* preserve failure */ }
      return { ok: response.statusCode >= 200 && response.statusCode < 300, status: response.statusCode, json };
    });
  } finally {
    permit.active = false;
  }
}

export function consumeFopSimulatorReceiptV1(app: FastifyInstance, auth: AoActAuthContextV0, body: unknown): boolean {
  const permit = current.getStore();
  if (!permit || !permit.active || permit.app !== app) return false;
  permit.active = false;
  return isDeepStrictEqual(permit.auth, auth) && isDeepStrictEqual(permit.body, body);
}
