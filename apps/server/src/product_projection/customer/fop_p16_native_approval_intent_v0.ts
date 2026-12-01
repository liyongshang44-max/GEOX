// FOP-01B B1: bounded preparation of an existing native approval request.
// No route registration, writes, recommendation creation, approval decision,
// plan, task or execution. Only a trusted server may supply the read callback
// and existing native authorization context. The business decision is NOT
// scientific qualification or execution authority.
import type { AoActAuthContextV0 } from "../../auth/ao_act_authz_v0.js";
import { isScopeAllowedForRoleV1 } from "../../domain/auth/roles.js";
import { validateApprovalRequestBody } from "../../domain/approval/approval_request_service_v1.js";

export type Scope = { tenant_id: string; project_id: string; group_id: string; field_id: string };
export type ExactCase = { kind: "CASE"; id: string; version: number; content_hash: string };
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => v && typeof v === "object" && !Array.isArray(v) ? v as Obj : {};
const str = (v: unknown): string => typeof v === "string" ? v.trim() : "";
const sha = (v: unknown): boolean => /^sha256:[0-9a-f]{64}$/.test(str(v));
const requireThat = (condition: unknown, code: string): void => { if (!condition) throw Error(code); };
const scopeKeys = ["tenant_id", "project_id", "group_id", "field_id"] as const;
const sameScope = (a: Scope, b: Obj) => scopeKeys.every(k => !!str(a[k]) && a[k] === b[k]);
const time = (v: unknown) => /(?:Z|[+-]\d\d:\d\d)$/.test(str(v)) && Number.isFinite(Date.parse(str(v)));

// Callback must be the actual FDW P16 GET under current manager/land/business
// READ authority, not a body submitted by the browser. No new identity provider.
export type P16CaseReaderV0 = (scope: Scope, caseId: string) => Promise<unknown>;
export type P16CaseInputV0 = {scope: Scope; expected: ExactCase; timeWindow: {start_ts:number;end_ts:number}; readAuthorizedCase:P16CaseReaderV0};

export async function readCurrentP16BusinessCaseV0(input:P16CaseInputV0) {
  const {scope,expected,timeWindow}=input;
  requireThat(process.env.GEOX_RUNTIME_ENV === "test" &&
    process.env.FDW_REAL_MANAGER_TEST_ONLY === "1" &&
    process.env.FOP_FDW_ISOLATED_READ_ONLY === "1" &&
    process.env.GITHUB_EVENT_NAME === "pull_request", "FOP_B1_ISOLATED_ONLY");
  requireThat(expected.kind === "CASE" && !!str(expected.id) && Number.isSafeInteger(expected.version) &&
    expected.version > 0 && sha(expected.content_hash), "FOP_B1_EXACT_CASE_REQUIRED");
  const envelope = obj(await input.readAuthorizedCase(scope, expected.id));
  requireThat(envelope.source === "fdw.p16.actual-manager-read.test-only.v0" &&
    envelope.source_method === "FDW_P16_GET" && sameScope(scope,obj(envelope.scope)),
    "FOP_B1_SOURCE_SCOPE_UNVERIFIED");
  const c = obj(envelope.case), ref = obj(c.exact_ref), d = obj(c.decision), review = obj(c.review);
  requireThat(c.id === expected.id && c.version === expected.version && ref.kind === expected.kind &&
    ref.id === expected.id && ref.version === expected.version && ref.content_hash === expected.content_hash &&
    c.field_id === scope.field_id && c.synthetic === false && c.data_origin === "REAL_RECORD" &&
    !!str(c.crop_cycle_id), "FOP_B1_STALE_OR_FOREIGN_CASE");
  requireThat(c.task_id === "P16-04" && c.status === "APPROVED" && d.decision === "APPROVE" &&
    d.authority === "BUSINESS_ONLY_NO_EXECUTION" && d.case_version === expected.version - 1 &&
    !!str(d.actor) && time(d.at) && review.status === "SUCCEEDED" &&
    review.case_version === d.case_version && !!str(review.call_id) &&
    review.call_id === d.review_call_id && sha(review.input_snapshot_hash) &&
    review.input_snapshot_hash === d.input_snapshot_hash, "FOP_B1_CURRENT_APPROVED_DOSE_REQUIRED");
  const workflow = obj(c.workflow_data);
  requireThat(workflow.contract_version === "fdw.p16-workflow.v1" &&
    workflow.execution_authority === false && workflow.zone === scope.field_id,
    "FOP_B1_EXACT_WHOLE_FIELD_SCOPE_REQUIRED");
  const alternatives = Array.isArray(c.alternatives) ? c.alternatives.map(obj) : [];
  const selected = alternatives.filter(a => !!str(d.selected_alternative_id) && a.id === d.selected_alternative_id);
  requireThat(selected.length === 1, "FOP_B1_EXPLICIT_SELECTED_ALTERNATIVE_REQUIRED");
  const a = selected[0];
  const amount = Number(a.quantity);
  requireThat(a.option_kind === "DOSE_OPTION" && a.unit === "mm" &&
    /^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(str(a.quantity)) && Number.isFinite(amount) && amount > 0 &&
    !!str(a.irrigation_method) && !!str(a.proposal), "FOP_B1_EXACT_MM_DOSE_REQUIRED");
  requireThat(Number.isSafeInteger(timeWindow.start_ts) && Number.isSafeInteger(timeWindow.end_ts) &&
    timeWindow.start_ts > Date.now() && timeWindow.start_ts < timeWindow.end_ts,
    "FOP_B1_EXPLICIT_NATIVE_TIME_WINDOW_REQUIRED");
  const source = {
    case_ref: structuredClone(expected), scope: {...scope}, crop_cycle_id: c.crop_cycle_id,
    selected_alternative: structuredClone(a), business_decision: structuredClone(d),
    source_method: "FDW_P16_GET", evidence_class: "TEST_ONLY",
  };
  return {source,amount};
}

export async function prepareP16NativeApprovalIntentV0(input:P16CaseInputV0 & {nativeAuth:AoActAuthContextV0}) {
  const {scope,nativeAuth,timeWindow}=input;
  requireThat(["tenant_id","project_id","group_id"].every(k=>scope[k as keyof Scope]===nativeAuth[k as keyof AoActAuthContextV0]) &&
    !!str(nativeAuth.actor_id) && !!str(nativeAuth.token_id) &&
    isScopeAllowedForRoleV1(nativeAuth.role,"approval.request") &&
    nativeAuth.scopes.includes("approval.request") && nativeAuth.allowed_field_ids.includes(scope.field_id),
    "FOP_B1_INDEPENDENT_NATIVE_APPROVAL_REQUEST_AUTH_REQUIRED");
  const {source,amount}=await readCurrentP16BusinessCaseV0(input);
  const body = {
    ...scope, issuer: {kind:"human",id:nativeAuth.actor_id,namespace:"fop_p16_native_approval_intent_v0"},
    action_type:"IRRIGATE",target:{kind:"field",ref:scope.field_id},
    time_window:{...timeWindow}, parameter_schema:{keys:[{name:"irrigation_mm",type:"number",min:0}]},
    parameters:{irrigation_mm:amount},constraints:{},
    meta:{source:"FOP_P16_BUSINESS_DECISION_TEST_ONLY",fop_case_source:source,
      approval_intent:"REQUEST_HUMAN_APPROVAL_ONLY",no_direct_execution:true,
      skip_auto_task_issue:true,allow_auto_task_issue:false,scientific_qualification:"UNKNOWN"},
  };
  validateApprovalRequestBody(body);
  return {status:"NATIVE_APPROVAL_REQUEST_INTENT_PREPARED_TEST_ONLY" as const,
    approval_request_body:body, approval_request_created:false, operation_plan_created:false,
    task_created:false, action_authority:false, production:false};
}
