// FOP-01A isolated manager integration. Never registered as a public FDW proxy.
// Existing FDW Keycloak + GEOX Manager grant + business READ authorization must
// run inside readAuthenticatedP16Case; this module adds no identity authority.
// Never use a client-supplied verified=true assertion as authority.
import {
  CustomerProductProjectionReadErrorV1,
} from "./customer_product_projection_builder_v1.js";
import type { FopReadSourcesV0, FopScopeV0, FopDecisionV0 } from "./irrigation_outcome_case_v1.js";

export const FOP_FDW_SOURCE_CONTRACT_V0 = "fdw.p16.actual-manager-read.test-only.v0" as const;
const AUTONOMOUS_FDW_SERVICE_SOURCE="fdw.p16.actual-service-read.test-only.v1";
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
  const managerSource=actual.source===FOP_FDW_SOURCE_CONTRACT_V0&&actual.source_method==="FDW_P16_GET";
  const service=record(actual.service_identity);
  // Separate authenticated FDW service reader; never label service proof as
  // HUMAN. This extra read lane is confined to the original private CI and
  // trusted host composition. Existing Manager lane is unchanged.
  const serviceSource=actual.source===AUTONOMOUS_FDW_SERVICE_SOURCE&&actual.source_method==="FDW_P16_SERVICE_GET"&&
    process.env.FOP_B7_NATIVE_AUTONOMOUS_TEST_ONLY==="1"&&process.env.GEOX_RUNTIME_ENV==="test"&&process.env.NODE_ENV!=="production"&&
    process.env.P6_TEST_ONLY==="1"&&process.env.GITHUB_REPOSITORY==="liyongshang44-max/farm-decision-workspace"&&
    process.env.GITHUB_HEAD_REF==="acceptance/fop01b-native-b1-private"&&process.env.GITHUB_ACTIONS==="true"&&process.env.RUNNER_ENVIRONMENT==="github-hosted"&&
    service?.principal_kind==="SERVICE_ACCOUNT"&&!!text(service.subject)&&!!text(service.delegation_ref)&&/^(?:sha256:)?[a-f0-9]{64}$/.test(String(service.credential_ref??""));
  if((!managerSource&&!serviceSource)||!record(actual.scope)) fail("FOP_FDW_AUTHORIZED_SOURCE_NOT_PROVEN",503);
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


// B5: read actual native records by exact case provenance and predecessor IDs.
// No synthetic fact for a relational row, no field/time fallback, no writes.
export async function readNativeFopSimulationEventV0(
  pool: Pick<import("pg").Pool,"query">, scope: FopScopeV0, caseId: string, readAuthorized: AuthorizedFdwP16ReadV0,
): Promise<FopReadSourcesV0> {
  if(process.env.FOP_B5_NATIVE_READ_TEST_ONLY!=="1"||process.env.GEOX_RUNTIME_ENV!=="test"||
     process.env.NODE_ENV==="production"||process.env.P6_TEST_ONLY!=="1"||
     process.env.GITHUB_REPOSITORY!=="liyongshang44-max/farm-decision-workspace"||
     process.env.GITHUB_HEAD_REF!=="acceptance/fop01b-native-b1-private"||
     process.env.RUNNER_ENVIRONMENT!=="github-hosted"||process.env.GITHUB_ACTIONS!=="true")
    fail("FOP_B5_PRIVATE_RUNTIME_ONLY",503);
  const identity=(await pool.query("SELECT current_database() AS db,current_user AS principal")).rows[0];
  if(identity?.db!=="geox_p6_bc_native_test"||identity?.principal!=="geox_runtime_v1")fail("FOP_B5_DATABASE_DENIED",503);
  const input=await readActualManagerFdwP16CaseV0(scope,caseId,readAuthorized);
  if(input.case_record.decision!=="APPROVE")return input;
  const args=[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id];
  const scoped="record_json::jsonb#>>'{payload,tenant_id}'=$1 AND record_json::jsonb#>>'{payload,project_id}'=$2 AND record_json::jsonb#>>'{payload,group_id}'=$3 AND record_json::jsonb#>>'{payload,field_id}'=$4";
  const plans=(await pool.query(`SELECT fact_id,record_json FROM facts WHERE ${scoped}
    AND record_json::jsonb->>'type'='operation_plan_v1'
    AND record_json::jsonb#>>'{payload,source}'='FOP_P16_BUSINESS_DECISION_TEST_ONLY'
    AND record_json::jsonb#>>'{payload,status}'='CREATED'
    AND record_json::jsonb#>'{payload,business_case_source,case_ref}'=$5::jsonb`,
    [...args,JSON.stringify(input.case_record.ref)])).rows;
  if(!plans.length)return input;
  if(plans.length!==1)fail("FOP_B5_CASE_PLAN_AMBIGUOUS");
  const plan=plans[0],pp=plan.record_json.payload;
  const indexes=(await pool.query(`SELECT * FROM operation_plan_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 AND operation_plan_id=$5`,[...args,pp.operation_plan_id])).rows;
  if(indexes.length!==1)fail("FOP_B5_INDEX_MISSING");
  const idx=indexes[0];
  if(idx.status!=="SUCCEEDED"||!idx.act_task_id||!idx.receipt_fact_id)fail("FOP_B5_TERMINAL_CHAIN_REQUIRED");
  const byId=async(id:string,type:string)=>{
    const rows=(await pool.query("SELECT fact_id,source,record_json FROM facts WHERE fact_id=$1",[id])).rows;
    if(rows.length!==1||rows[0].record_json.type!==type)fail("FOP_B5_EXACT_SOURCE_MISSING");
    const row=rows[0];return row;
  };
  const req=await byId(pp.approval_request_fact_id,"approval_request_v1");
  const dec=await byId(pp.approval_decision_fact_id,"approval_decision_v1");
  const terminal=await byId(idx.source_fact_id,"operation_plan_v1");
  const receipt=await byId(idx.receipt_fact_id,"ao_act_receipt_v0");
  const rp=receipt.record_json.payload,m=rp.meta??{},model=m.irrigation_simulation_result_v1;
  if(!model||m.evidence_class!=="TEST_ONLY"||m.formal_eligible!==false||m.physical_execution!==false||
     m.source_lane!=="SIMULATED_DEV_ONLY"||rp.resource_usage?.water_l!==null||model.actual_metered_volume_l!==null||
     rp.act_task_id!==idx.act_task_id||terminal.record_json.payload.receipt_fact_id!==receipt.fact_id||
     terminal.record_json.payload.operation_plan_id!==pp.operation_plan_id||terminal.record_json.payload.status!=="SUCCEEDED")
    fail("FOP_B5_SIMULATION_CHAIN_MISMATCH");
  const task=await byId(model.source_task_fact_id,"ao_act_task_v0");
  if(task.record_json.payload.act_task_id!==idx.act_task_id||task.record_json.payload.operation_plan_id!==pp.operation_plan_id||
     req.record_json.payload.request_id!==pp.approval_request_id||dec.record_json.payload.request_id!==pp.approval_request_id)
    fail("FOP_B5_PREDECESSOR_MISMATCH");
  const ae=(await pool.query(`SELECT * FROM as_executed_record_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 AND task_id=$5 AND receipt_id=$6`,[...args,idx.act_task_id,receipt.fact_id])).rows;
  const ac=(await pool.query(`SELECT fact_id,record_json FROM facts WHERE ${scoped} AND record_json::jsonb->>'type'='acceptance_result_v1'
    AND record_json::jsonb#>>'{payload,act_task_id}'=$5 AND record_json::jsonb#>>'{payload,receipt_id}'=$6`,[...args,idx.act_task_id,receipt.fact_id])).rows;
  if(ae.length!==1||ac.length!==1)fail("FOP_B5_B4_SOURCE_AMBIGUOUS_OR_MISSING");
  input.native_as_executed_records=ae;
  input.facts=[req,dec,plan,task,receipt,ac[0]].map(row=>({fact_id:row.fact_id,type:row.record_json.type,payload:row.record_json.payload}));
  input.link_candidates=[{scope,case_ref:input.case_record.ref,source_authority_ref:"native-plan:"+plan.fact_id,
    server_verified:true,approval_request_fact_id:req.fact_id,approval_decision_fact_id:dec.fact_id,
    operation_plan_fact_id:plan.fact_id,operation_plan_id:pp.operation_plan_id,task_fact_id:task.fact_id,
    receipt_fact_id:receipt.fact_id,native_as_executed_record_id:ae[0].as_executed_id,acceptance_fact_id:ac[0].fact_id}];
  // Missing actual meter/invoice and field observations stay absent.
  return input;
}
