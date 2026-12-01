// Read-only FOP-01 consumer; never fallback to legacy Program or ROI totals.
import { apiRequestWithPolicy } from "./client";

export type IrrigationOutcomeCaseV0 = {
  schema_version: "fop_irrigation_event_read_v0";
  scope: { tenant_id: string; project_id: string; group_id: string; field_id: string };
  case: { source: "FDW_P16_TEST_ONLY"; id: string; version: number; content_hash: string };
  case_link: { status: "UNLINKED" | "CONFLICT" | "EXACT_VERIFIED"; provenance_ref: string | null };
  business_decision: { kind: string; authoritative_for_execution: false; disposition: string };
  science: { mode: "HISTORICAL_RESEARCH_ONLY"; current_observed_root_zone: "HOLD";
    action_authority: false;
    historical_adr: { journal_sha256: string; basis_sha256: string; binding_hash: string | null; assessment_refs: unknown[] } | null };
  operation: { operation_plan_id: string | null; task_id: string | null; receipt_fact_id: string | null };
  execution: { status: string; source_lane: string; receipt_ref: string | null; as_executed_ref: string | null };
  acceptance: { verdict: string; source_fact_id: string | null; formal_source_lane: string | null };
  outcome: { status: string; agronomic_causal_effect: "NOT_ESTABLISHED";
    pre_measurement_refs: string[]; post_measurement_refs: string[]; limitation_reason_codes: string[] };
  cost: { basis_status: "COMPLETE" | "INCOMPLETE" | "CONFLICT";
    total_actual_cost: number | null; verified_partial_amount: number | null; currency: string | null;
    budget_variance: null; buckets: Array<{ category: string; basis_status: string; value: number | null; currency: string | null }> };
  rights: { production: false; device_execution: false };
  limitation_reason_codes: string[];
};
type FopReadEnvelope = { schema_version: "geox.product-api.response.v1"; projection: IrrigationOutcomeCaseV0 };

export async function readIrrigationOutcomeCaseV0(fieldRef: string, caseId: string):
  Promise<{ status: "AVAILABLE"; projection: IrrigationOutcomeCaseV0 } |
          { status: "NOT_AVAILABLE"; projection: null }> {
  if (!/^[A-Za-z0-9_.:-]{1,128}$/.test(fieldRef) || !/^[A-Za-z0-9_.:-]{1,128}$/.test(caseId)) {
    return { status: "NOT_AVAILABLE", projection: null };
  }
  // No cached sensitive result: callers must clear rendered evidence on any
  // 401/403/404/503 or a changed principal/field, never show stale snapshots.
  const r = await apiRequestWithPolicy<FopReadEnvelope>(
    `/api/product/v1/fields/${encodeURIComponent(fieldRef)}/irrigation-events/${encodeURIComponent(caseId)}`,
    { method: "GET", cache: "no-store" },
    { allowedStatuses: [404, 503], dedupe: false },
  );
  if (!r.ok) return { status: "NOT_AVAILABLE", projection: null };
  if (r.data?.projection?.case?.id !== caseId || r.data?.projection?.scope?.field_id !== fieldRef) {
    return { status: "NOT_AVAILABLE", projection: null };
  }
  return { status: "AVAILABLE", projection: r.data.projection };
}
