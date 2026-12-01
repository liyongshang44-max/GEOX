// FOP-01A isolated manager integration. Never registered as a public FDW proxy.
// Existing FDW Keycloak + GEOX Manager grant + business READ authorization must
// run inside readAuthenticatedP16Case; this module adds no identity authority.
// Never use a client-supplied verified=true assertion as authority.
import {
  CustomerProductProjectionReadErrorV1,
} from "./customer_product_projection_builder_v1.js";
import type { FopReadSourcesV0, FopScopeV0, FopDecisionV0 } from "./irrigation_outcome_case_v1.js";

export const FOP_FDW_SOURCE_CONTRACT_V0 = "fdw.p16.actual-manager-read.test-only.v0" as const;
export type AuthorizedFdwP16ReadV0 = (
  request: { scope: FopScopeV0; caseId: string },
) => Promise<unknown>;

type Obj = Record<string, unknown>;
const record = (value: unknown): Obj | null => value && typeof value === "object" && !Array.isArray(value) ? value as Obj : null;
const text = (v: unknown): string | null => typeof v === "string" && v.trim().length ? v.trim() : null;
const fail = (code: string, status: 404 | 409 | 503 = 409): never => {
  throw new CustomerProductProjectionReadErrorV1(code,status);
};
const allowedDecision = new Set<FopDecisionV0>(["APPROVE","MODIFY","REJECT","DEFER","NONE"]);
const statuses: Record<string, FopDecisionV0> = {
  APPROVED:"APPROVE", MODIFIED:"MODIFY", REJECTED:"REJECT", DEFERRED:"DEFER",
  DRAFT:"NONE", REVIEWED:"NONE", REVIEWING:"NONE",
};
function assertSameScope(expected: FopScopeV0, actual: FopScopeV0) {
  if(!actual || ["tenant_id","project_id","group_id","field_id"].some(k => !text(expected[k as keyof FopScopeV0]) || expected[k as keyof FopScopeV0] !== actual[k as keyof FopScopeV0]))
    fail("FOP_FDW_MANAGER_SCOPE_MISMATCH",404);
}
export async function readActualManagerFdwP16CaseV0(
  scope: FopScopeV0, caseId: string, readAuthenticatedP16Case: AuthorizedFdwP16ReadV0,
): Promise<FopReadSourcesV0> {
  // Guard against production activation without an independent production grant.
  if (process.env.FDW_REAL_MANAGER_TEST_ONLY !== "1" ||
      process.env.FOP_FDW_ISOLATED_READ_ONLY !== "1" ||
      process.env.GITHUB_EVENT_NAME !== "pull_request")
    fail("FOP_FDW_PRIVATE_RUNTIME_ONLY",503);
  if(!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(caseId) || typeof readAuthenticatedP16Case !== "function")
    fail("FOP_FDW_AUTHORIZED_READ_REQUIRED",503);
  const actual = record(await readAuthenticatedP16Case({scope,caseId})) ?? fail("FOP_FDW_AUTHORIZED_SOURCE_NOT_PROVEN",503);
  if(actual.source !== FOP_FDW_SOURCE_CONTRACT_V0 ||
    actual.source_method !== "FDW_P16_GET" ||
    !record(actual.scope)) fail("FOP_FDW_AUTHORIZED_SOURCE_NOT_PROVEN",503);
  assertSameScope(scope,actual.scope as FopScopeV0);
  const c = record(actual.case) ?? fail("FOP_FDW_CURRENT_CASE_EXACT_REFERENCE_UNVERIFIED");
  const ref = record(c.exact_ref) ?? fail("FOP_FDW_CURRENT_CASE_EXACT_REFERENCE_UNVERIFIED");
  if(c.id !== caseId || c.field_id !== scope.field_id ||
    c.synthetic !== false || c.data_origin !== "REAL_RECORD" ||
    ref.kind !== "CASE" || ref.id !== c.id ||
    !Number.isSafeInteger(c.version) || (c.version as number) < 1 ||
    c.version !== ref.version || !text(ref.content_hash) ||
    !text(c.crop_cycle_id) || !/^P16-0[1-6]$/.test(String(c.task_id ?? "")))
    fail("FOP_FDW_CURRENT_CASE_EXACT_REFERENCE_UNVERIFIED");
  // FDW ProductService#get calculates exact_ref from the persisted SQLite
  // record under its own native hash contract. No client-supplied digest.
  const decisionRecord = record(c.decision);
  const decisionRaw = text(decisionRecord?.decision);
  const status = text(c.status);
  let decision: FopDecisionV0 = "NONE";
  if(decisionRecord) {
    if(!decisionRaw || !allowedDecision.has(decisionRaw as FopDecisionV0))
      fail("FOP_FDW_BUSINESS_DECISION_CONFLICT");
    decision = decisionRaw as FopDecisionV0;
    if((decision === "DEFER" && status !== "DEFERRED") ||
       (decision === "REJECT" && status !== "REJECTED") ||
       (decision === "APPROVE" && status !== "APPROVED"))
      fail("FOP_FDW_BUSINESS_DECISION_STATE_CONFLICT");
  } else if(status && Object.hasOwn(statuses,status)) {
    decision = statuses[status];
  } else if(status === "OUTCOME_UNKNOWN") {
    decision = "NONE";
  } else fail("FOP_FDW_CASE_STATUS_UNVERIFIED");
  const review=record(c.review);
  const result=record(review?.result);
  const basis=record(result?.native_research_binding);
  const adr=record(basis?.archived_adr);
  // Keep source-bearing historical evidence only when it actually exists in
  // the current authorized FDW GET, never construct a scientific answer.
  const native = adr && text(adr.journal_sha256) && text(adr.basis_sha256) &&
    Array.isArray(adr.assessment_refs) && adr.assessment_refs.length > 0 &&
    adr.action_authority === false && adr.semantics === "HISTORICAL_RECORDED_APPLICABILITY_NOT_CURRENT_RECOMMENDATION"
    ? { journal_sha256: String(adr.journal_sha256), basis_sha256: String(adr.basis_sha256),
        assessment_refs: structuredClone(adr.assessment_refs), binding_hash: text(basis?.binding_hash) } : null;
  return {
    scope:{...scope},
    case_record:{
      scope:{...scope},ref:{kind:"CASE",id:caseId,version:c.version as number,content_hash:String(ref.content_hash)},
      current:true,decision,native_historical_science:native,
    },
    link_candidates:[],facts:[],observations:[],costs:[],
  };
}
