// FOP-01: single irrigation business event, read-only, fail-closed evidence projection.
// Server-trusted source records only. Not a link issuer, science/eligibility engine,
// command/approval writer, ROI calculator, or Field Memory promotion path.
import { CustomerProductProjectionReadErrorV1 } from "./customer_product_projection_builder_v1.js";

export type FopScopeV0 = { tenant_id: string; project_id: string; group_id: string; field_id: string };
export type FopCaseRefV0 = { kind: "CASE"; id: string; version: number; content_hash: string };
export type FopDecisionV0 = "APPROVE" | "MODIFY" | "REJECT" | "DEFER" | "NONE";
export type FopFactV0 = { fact_id: string; type: string; payload: Record<string, unknown> };
export type FopLinkV0 = {
  scope: FopScopeV0; case_ref: FopCaseRefV0; source_authority_ref: string;
  server_verified: true; approval_request_fact_id: string; approval_decision_fact_id: string;
  operation_plan_fact_id: string; operation_plan_id: string;
  task_fact_id?: string; receipt_fact_id?: string; as_executed_fact_id?: string; acceptance_fact_id?: string;
  native_as_executed_record_id?: string;
};
export type FopObservationV0 = {
  scope: FopScopeV0; operation_plan_id: string; phase: "PRE" | "POST";
  source_fact_id: string; source_kind: string; source_authority_ref: string;
  observed_at: string; computed_at?: string; depth_top_cm: number; depth_bottom_cm: number;
  zone_id: string; unit: string; value: number; quality: string;
  representative: boolean; display_authorized: boolean;
};
export type FopCostSourceV0 = {
  scope: FopScopeV0; operation_plan_id: string; category: "WATER" | "ENERGY" | "LABOR" | "EQUIPMENT" | "OTHER";
  source_fact_id: string; source_record_id: string; source_type: string;
  source_authority_ref: string; evidence_refs: string[];
  amount: number | null; currency: string | null; quantity: number | null;
  zero_proof: "VERIFIED" | "NONE"; period_start: string; period_end: string;
};
export type FopReadSourcesV0 = {
  scope: FopScopeV0;
  case_record: { scope: FopScopeV0; ref: FopCaseRefV0; current: boolean; decision: FopDecisionV0;
    native_historical_science?: { journal_sha256: string; basis_sha256: string; assessment_refs: unknown[]; binding_hash: string | null } | null };
  link_candidates: FopLinkV0[];
  facts: FopFactV0[];
  native_as_executed_records?: Record<string, unknown>[];
  controlled_comparison?: { scope:FopScopeV0; operation_plan_id:string; source_ref:string; evidence_class:"TEST_ONLY"; pre_fraction:number; post_fraction:number; depth_top_cm:number; depth_bottom_cm:number; water_rate_eur_m3:number };
  observations: FopObservationV0[];
  costs: FopCostSourceV0[];
  measurement_due_at?: string | null;
};
export type FopIrrigationEventProjectionV0 = ReturnType<typeof projectIrrigationOutcomeCaseV0>;

const categories = ["WATER", "ENERGY", "LABOR", "EQUIPMENT", "OTHER"] as const;
const requiredCategories = ["WATER", "ENERGY", "LABOR", "EQUIPMENT"] as const;
function text(value: unknown): string { return typeof value === "string" ? value.trim() : ""; }
function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function fail(code: string, status: 404 | 409 | 503 = 409): never {
  throw new CustomerProductProjectionReadErrorV1(code, status);
}
function assertScope(expected: FopScopeV0, actual: FopScopeV0): void {
  if (!actual || ["tenant_id", "project_id", "group_id", "field_id"].some(k =>
    !text(expected[k as keyof FopScopeV0]) || expected[k as keyof FopScopeV0] !== actual[k as keyof FopScopeV0]
  )) fail("NOT_FOUND", 404);
}
function sameCase(a: FopCaseRefV0, b: FopCaseRefV0): boolean {
  return a?.kind === "CASE" && b?.kind === "CASE" && !!text(a.id) && a.id === b.id
    && Number.isSafeInteger(a.version) && a.version > 0 && a.version === b.version
    && !!text(a.content_hash) && a.content_hash === b.content_hash;
}
function iso(value: unknown): number | null {
  const s = text(value);
  if (!/(Z|[+-]\d{2}:\d{2})$/.test(s)) return null;
  const n = Date.parse(s); return Number.isFinite(n) ? n : null;
}
function monetaryBuckets(sources: FopCostSourceV0[], scope: FopScopeV0, planId: string | null) {
  const selected = planId ? sources.filter(row => row.operation_plan_id === planId && categories.includes(row.category)) : [];
  const lineCategories = new Map<string, Set<FopCostSourceV0["category"]>>();
  const lineIdentity = (row: FopCostSourceV0) => {
    const identity = [row.source_authority_ref, row.source_fact_id, row.source_record_id].map(text);
    return identity.every(Boolean) ? JSON.stringify(identity) : null;
  };
  for (const row of selected) {
    assertScope(scope, row.scope);
    const key = lineIdentity(row);
    if (key === null) continue; // the original missing-source checks below still apply
    const seen = lineCategories.get(key) ?? new Set<FopCostSourceV0["category"]>();
    seen.add(row.category);
    lineCategories.set(key, seen);
  }
  const ambiguousLines = new Set([...lineCategories].filter(([, seen]) => seen.size > 1).map(([key]) => key));
  const buckets = categories.map(category => {
    const rows = selected.filter(row => row.category === category);
    const empty = { category, basis_status: "NO_RECORD", value: null as number | null,
      currency: null as string | null, source_fact_ids: [] as string[], reason_codes: [] as string[], period_key: null as string | null };
    if (!rows.length) return empty;
    // One original line cannot be allocated to multiple categories without
    // independent line identities. Do not select a preferred category.
    if (rows.some(row => { const key = lineIdentity(row); return key !== null && ambiguousLines.has(key); }))
      return { ...empty, basis_status: "CONFLICT", reason_codes: ["COST_SOURCE_LINE_CATEGORY_CONFLICT"] };
    const unique = new Map<string, FopCostSourceV0>();
    for (const row of rows) {
      const id = text(row.source_record_id);
      if (!id) return { ...empty, basis_status: "UNKNOWN", reason_codes: ["COST_SOURCE_ID_MISSING"] };
      const prior = unique.get(id);
      if (prior && JSON.stringify(prior) !== JSON.stringify(row))
        return { ...empty, basis_status: "CONFLICT", reason_codes: ["DUPLICATE_SOURCE_RECORD_CONFLICT"] };
      unique.set(id, row);
    }
    const distinct = [...unique.values()];
    const periods = new Set(distinct.map(row => row.period_start + "/" + row.period_end));
    const currencies = new Set(distinct.map(row => row.currency));
    if (periods.size !== 1 || currencies.size !== 1)
      return { ...empty, basis_status: "CONFLICT", reason_codes: ["COST_PERIOD_OR_CURRENCY_CONFLICT"] };
    if (distinct.some(row => !iso(row.period_start) || !iso(row.period_end) ||
      iso(row.period_start)! >= iso(row.period_end)!))
      return { ...empty, basis_status: "UNKNOWN", reason_codes: ["COST_PERIOD_INVALID"] };
    if (distinct.some(row => !["METER", "INVOICE"].includes(row.source_type) ||
      !text(row.source_authority_ref) || !text(row.source_fact_id) ||
      !Array.isArray(row.evidence_refs) || row.evidence_refs.length === 0 ||
      !text(row.currency) || typeof row.amount !== "number" || !Number.isFinite(row.amount) || row.amount < 0))
      return { ...empty, basis_status: "UNKNOWN", reason_codes: ["COST_ORIGIN_NOT_VERIFIED"] };
    const zero = distinct.some(row => row.amount === 0);
    if (zero && distinct.some(row => row.amount === 0 && !(row.source_type === "METER" &&
        row.zero_proof === "VERIFIED" && row.quantity === 0)))
      return { ...empty, basis_status: "UNKNOWN", reason_codes: ["ZERO_NOT_METER_PROVEN"] };
    const amount = distinct.reduce((n, row) => n + (row.amount as number), 0);
    return { ...empty, basis_status: amount === 0 ? "MEASURED_ZERO" : "RECORDED_ACTUAL",
      value: amount, currency: distinct[0].currency, period_key: [...periods][0],
      source_fact_ids: distinct.map(row => row.source_fact_id) };
  });
  const required = buckets.filter(row => (requiredCategories as readonly string[]).includes(row.category));
  const active = buckets.filter(row => row.basis_status === "MEASURED_ZERO" || row.basis_status === "RECORDED_ACTUAL");
  const periodCurrencies = new Set(active.map(row => row.currency + ":" + row.period_key));
  const conflict = buckets.some(row => row.basis_status === "CONFLICT") || periodCurrencies.size > 1;
  const complete = !conflict && required.every(row =>
    row.basis_status === "MEASURED_ZERO" || row.basis_status === "RECORDED_ACTUAL") &&
    buckets.every(row => row.basis_status === "NO_RECORD" ||
      row.basis_status === "MEASURED_ZERO" || row.basis_status === "RECORDED_ACTUAL");
  const allVerified = buckets.filter(row => row.basis_status === "MEASURED_ZERO" || row.basis_status === "RECORDED_ACTUAL");
  const verifiedPartial = allVerified.length ? allVerified.reduce((n, row) => n + (row.value ?? 0), 0) : null;
  return {
    basis_status: conflict ? "CONFLICT" : complete ? "COMPLETE" : "INCOMPLETE",
    total_actual_cost: complete ? allVerified.reduce((n, row) => n + (row.value ?? 0), 0) : null,
    verified_partial_amount: ambiguousLines.size === 0 && periodCurrencies.size <= 1 ? verifiedPartial : null,
    currency: complete ? required[0].currency : null,
    budget_variance: null as number | null,
    required_buckets: [...requiredCategories], buckets,
    limitation_reason_codes: complete ? [] : ["ACTUAL_COST_BASIS_INCOMPLETE_OR_CONFLICTING"],
  };
}
function observedOutcome(
  input: FopReadSourcesV0, planId: string | null, receipt: FopFactV0 | null,
  acceptance: FopFactV0 | null, evaluatedAt: string,
) {
  const base = {
    status: "UNKNOWN", agronomic_causal_effect: "NOT_ESTABLISHED" as const,
    pre_measurement_refs: [] as string[], post_measurement_refs: [] as string[],
    native_water_response_ref: null as string | null,
    observation_window_contract: "FOP_TEST_ONLY_24H_PRE_30MIN_TO_72H_POST_NOT_SCIENCE_QUALIFIED" as const,
    limitation_reason_codes: [] as string[],
  };
  if (!planId || !receipt || !acceptance)
    return { ...base, status: "UNKNOWN", limitation_reason_codes: ["EXECUTION_ACCEPTANCE_CHAIN_NOT_ESTABLISHED"] };
  if (text(receipt.payload.source_lane) !== "FORMAL_OPERATION" || text(acceptance.payload.source_lane) !== "FORMAL_OPERATION")
    return { ...base, status: "UNKNOWN", limitation_reason_codes: ["SIMULATED_OR_UNVERIFIED_EXECUTION_NOT_OUTCOME_BASIS"] };
  const observations = input.observations.filter(row => row.operation_plan_id === planId);
  for (const row of observations) assertScope(input.scope, row.scope);
  const pre = observations.filter(row => row.phase === "PRE");
  const post = observations.filter(row => row.phase === "POST");
  if (!pre.length || !post.length) {
    const due = iso(input.measurement_due_at);
    const now = iso(evaluatedAt);
    return { ...base, status: due !== null && now !== null && now < due ? "PENDING_MEASUREMENT" : "UNKNOWN",
      limitation_reason_codes: ["PRE_OR_POST_OBSERVATION_MISSING"] };
  }
  if (pre.length !== 1 || post.length !== 1)
    return { ...base, status: "CONFLICTING_EVIDENCE", limitation_reason_codes: ["OBSERVATION_SELECTION_AMBIGUOUS"] };
  const a = pre[0], b = post[0];
  const refs = { pre_measurement_refs: [a.source_fact_id], post_measurement_refs: [b.source_fact_id] };
  const valid = (row: FopObservationV0) =>
    row.source_kind === "FIELD_OBSERVATION" && !!text(row.source_fact_id) &&
    !!text(row.source_authority_ref) && row.display_authorized === true &&
    row.quality === "PASS" && row.representative === true && Number.isFinite(row.value) &&
    Number.isFinite(row.depth_top_cm) && Number.isFinite(row.depth_bottom_cm) &&
    row.depth_top_cm >= 0 && row.depth_bottom_cm > row.depth_top_cm && iso(row.observed_at) !== null;
  if (a.source_kind !== "FIELD_OBSERVATION" || b.source_kind !== "FIELD_OBSERVATION")
    return { ...base, ...refs, status: "UNKNOWN", limitation_reason_codes: ["RESEARCH_OR_FORECAST_NOT_FIELD_OBSERVATION"] };
  if (!valid(a) || !valid(b) || a.source_fact_id === b.source_fact_id)
    return { ...base, ...refs, status: "INSUFFICIENT_MEASUREMENT",
      limitation_reason_codes: ["OBSERVATION_SOURCE_QUALITY_OR_REPRESENTATIVENESS_UNVERIFIED"] };
  if (a.zone_id !== b.zone_id || !text(a.zone_id) || a.unit !== b.unit ||
    a.depth_top_cm !== b.depth_top_cm || a.depth_bottom_cm !== b.depth_bottom_cm)
    return { ...base, ...refs, status: "CONFLICTING_EVIDENCE", limitation_reason_codes: ["OBSERVATION_SCOPE_DEPTH_UNIT_MISMATCH"] };
  const execution = object(object(receipt.payload).execution_time);
  const executionStart = iso(execution.start_at) ?? (typeof execution.start_ts === "number" ? execution.start_ts * 1000 : null);
  const executionEnd = iso(execution.end_at) ?? (typeof execution.end_ts === "number" ? execution.end_ts * 1000 : null);
  const preAt = iso(a.observed_at), postAt = iso(b.observed_at), evaluated = iso(evaluatedAt);
  // Bounded TEST_ONLY comparison: a pre-point within 24h BEFORE actual start,
  // post-point 30min..72h AFTER actual end, and neither point in the future.
  // This is not a validated crop/soil-specific water-response window.
  if (executionStart === null || executionEnd === null || preAt === null || postAt === null || evaluated === null ||
    !(preAt < executionStart && executionStart <= executionEnd && executionEnd < postAt && postAt <= evaluated) ||
    executionStart - preAt > 24 * 3600_000 ||
    postAt - executionEnd < 30 * 60_000 || postAt - executionEnd > 72 * 3600_000)
    return { ...base, ...refs, status: "INSUFFICIENT_MEASUREMENT", limitation_reason_codes: ["TEST_ONLY_OBSERVATION_WINDOW_NOT_VERIFIED"] };
  return { ...base, ...refs, status: a.value === b.value ? "OBSERVED_NO_CHANGE" : "OBSERVED_CHANGE" };
}
export function projectIrrigationOutcomeCaseV0(input: FopReadSourcesV0, evaluatedAt: string) {
  const scope = input.scope;
  assertScope(scope, input.case_record.scope);
  const ref = input.case_record.ref;
  if (!text(ref?.id) || !text(ref?.content_hash) || ref.kind !== "CASE" ||
    !Number.isSafeInteger(ref.version) || ref.version < 1 || !input.case_record.current)
    fail("FOP_CURRENT_CASE_EXACT_REFERENCE_REQUIRED");
  if (iso(evaluatedAt) === null) fail("FOP_PROJECTION_TIME_INVALID", 503);
  const decision = input.case_record.decision;
  if (!["APPROVE", "MODIFY", "REJECT", "DEFER", "NONE"].includes(decision))
    fail("FOP_BUSINESS_DECISION_INVALID");
  const matchingLinks = input.link_candidates.filter(link => sameCase(link.case_ref, ref));
  // A prior version is never promoted to the currently displayed Case version.
  const noAction = decision === "DEFER" || decision === "REJECT";
  let linkStatus: "UNLINKED" | "CONFLICT" | "EXACT_VERIFIED" = "UNLINKED";
  let approvalRequest: FopFactV0 | null = null;
  let approvalDecision: FopFactV0 | null = null;
  let plan: FopFactV0 | null = null;
  let task: FopFactV0 | null = null;
  let receipt: FopFactV0 | null = null;
  let asExecuted: FopFactV0 | null = null;
  let acceptance: FopFactV0 | null = null;
  let bindingRef: string | null = null;
  let nativeAsExecuted: Record<string, unknown> | null = null;
  if (!noAction && decision === "APPROVE" && matchingLinks.length > 1) linkStatus = "CONFLICT";
  else if (!noAction && decision === "APPROVE" && matchingLinks.length === 1) {
    const link = matchingLinks[0];
    assertScope(scope, link.scope);
    if (link.server_verified !== true || !text(link.source_authority_ref)) linkStatus = "CONFLICT";
    else {
      const exact = (id: string | undefined, types: string[]): FopFactV0 | null => {
        if (!text(id)) return null;
        const found = input.facts.filter(fact => fact.fact_id === id);
        if (found.length !== 1 || !types.includes(found[0].type)) return null;
        const payload=found[0].payload;
        if(link.native_as_executed_record_id && found[0].type==="ao_act_receipt_v0"){
          const meta=object(payload.meta),model=object(meta.irrigation_simulation_result_v1);
          if(meta.evidence_class!=="TEST_ONLY"||meta.formal_eligible!==false||
            model.source_task_fact_id!==link.task_fact_id||model.operation_plan_id!==link.operation_plan_id||
            model.act_task_id!==payload.act_task_id||model.physical_execution!==false||
            (payload.field_id!==undefined&&payload.field_id!==scope.field_id))return null;
          assertScope(scope,{tenant_id:text(payload.tenant_id),project_id:text(payload.project_id),group_id:text(payload.group_id),field_id:text(object(model.scope).field_id)});
          assertScope(scope,object(model.scope) as FopScopeV0);
        }else assertScope(scope,payload as FopScopeV0);
        return found[0];
      };
      approvalRequest = exact(link.approval_request_fact_id, ["approval_request_v1"]);
      approvalDecision = exact(link.approval_decision_fact_id, ["approval_decision_v1"]);
      plan = exact(link.operation_plan_fact_id, ["operation_plan_v1"]);
      const reqId = text(approvalRequest?.payload.request_id ?? approvalRequest?.payload.approval_request_id);
      if (!approvalRequest || !approvalDecision || !plan || !reqId ||
        text(approvalDecision.payload.request_id ?? approvalDecision.payload.approval_request_id ?? approvalDecision.payload.source_approval_request_id) !== reqId ||
        text(plan.payload.approval_request_id) !== reqId ||
        text(plan.payload.approval_decision_fact_id) !== approvalDecision.fact_id ||
        text(plan.payload.operation_plan_id) !== link.operation_plan_id ||
        !(text(approvalDecision.payload.decision) === "APPROVE" || (text(approvalDecision.payload.decision) === "APPROVED" && plan.payload.source === "FOP_P16_BUSINESS_DECISION_TEST_ONLY" && !!link.native_as_executed_record_id)))
        linkStatus = "CONFLICT";
      else {
        linkStatus = "EXACT_VERIFIED";
        bindingRef = link.source_authority_ref;
        task = exact(link.task_fact_id, ["ao_act_task_v0", "ao_act_task_v1"]);
        if (link.task_fact_id && (!task || text(task.payload.operation_plan_id) !== link.operation_plan_id))
          linkStatus = "CONFLICT";
        if (linkStatus === "EXACT_VERIFIED") {
          receipt = exact(link.receipt_fact_id, ["ao_act_receipt_v0", "ao_act_receipt_v1"]);
          if (link.receipt_fact_id && (!receipt || !task ||
            text(receipt.payload.act_task_id) !== text(task.payload.act_task_id)))
            linkStatus = "CONFLICT";
        }
        if (linkStatus === "EXACT_VERIFIED") {
          asExecuted = exact(link.as_executed_fact_id, ["as_executed_record_v1"]);
          if (link.as_executed_fact_id && (!asExecuted || !receipt || !task ||
            text(asExecuted.payload.task_id) !== text(task.payload.act_task_id) ||
            ![receipt.fact_id, text(receipt.payload.receipt_id)].includes(text(asExecuted.payload.receipt_id))))
            linkStatus = "CONFLICT";
        }
        if (linkStatus === "EXACT_VERIFIED") {
          if(link.native_as_executed_record_id){
            const rows=(input.native_as_executed_records??[]).filter(row=>row.as_executed_id===link.native_as_executed_record_id);
            const row=rows[0],executed=object(row?.executed),planned=object(row?.planned);
            if(rows.length!==1||link.as_executed_fact_id||!receipt||!task||
               plan.payload.source!=="FOP_P16_BUSINESS_DECISION_TEST_ONLY"||
               row.task_id!==task.payload.act_task_id||row.receipt_id!==receipt.fact_id||
               planned.operation_plan_id!==link.operation_plan_id||planned.task_fact_id!==task.fact_id||
               executed.evidence_class!=="TEST_ONLY"||executed.source_lane!=="SIMULATED_DEV_ONLY"||
               executed.formal_eligible!==false||executed.physical_execution!==false||executed.amount!==null||
               object(executed.resource_usage).water_l!==null||object(receipt.payload.meta).formal_eligible!==false)
              linkStatus="CONFLICT";
            else {assertScope(scope,row as FopScopeV0);nativeAsExecuted=row;}
          }
          acceptance = exact(link.acceptance_fact_id, ["acceptance_result_v1"]);
          if (link.acceptance_fact_id && (!acceptance || (!asExecuted&&!nativeAsExecuted) || !receipt || !task ||
            (nativeAsExecuted ? (acceptance.payload.formal_acceptance!==false || acceptance.payload.is_simulated!==true ||
              acceptance.payload.source_lane!=="SIMULATED_DEV_ONLY" || acceptance.payload.verdict==="PASS" ||
              !Array.isArray(acceptance.payload.evidence_refs)||!acceptance.payload.evidence_refs.includes(receipt.fact_id)||
              !acceptance.payload.evidence_refs.includes(task.fact_id)) :
              text(acceptance.payload.as_executed_id) !== text(asExecuted?.payload.as_executed_id)) ||
            text(acceptance.payload.operation_plan_id) !== link.operation_plan_id ||
            text(acceptance.payload.task_id ?? acceptance.payload.act_task_id) !== text(task.payload.act_task_id) ||
            ![receipt.fact_id, text(receipt.payload.receipt_id)].includes(text(acceptance.payload.receipt_id))))
            linkStatus = "CONFLICT";
        }
      }
    }
  }
  if (linkStatus !== "EXACT_VERIFIED") {
    approvalRequest = approvalDecision = plan = task = receipt = asExecuted = acceptance = null;
    bindingRef = null;
    nativeAsExecuted=null;
  }
  const planId = plan ? text(plan.payload.operation_plan_id) : null;
  const acceptanceRaw = text(acceptance?.payload.verdict).toUpperCase();
  const acceptanceVerdict = ["PASS", "FAIL", "PARTIAL", "NEEDS_REVIEW", "INSUFFICIENT_EVIDENCE"].includes(acceptanceRaw)
    ? acceptanceRaw : "UNKNOWN";
  const cost = monetaryBuckets(input.costs, scope, planId);
  const outcome = observedOutcome(input, planId, receipt, acceptance, evaluatedAt);
  // Deliberately separate scenario arithmetic from measured observation/cost.
  // Never supply synthetic FIELD_OBSERVATION, METER or INVOICE records.
  let controlledComparison: {
    evidence_class:"TEST_ONLY";source_ref:string;observation_source:"CONTROLLED_INPUT_NOT_FIELD_OBSERVATION";
    pre_fraction:number;post_fraction:number;depth_top_cm:number;depth_bottom_cm:number;delta_percentage_points:number;
    cost_basis:"SCENARIO_ESTIMATE_NOT_ACTUAL";simulated_volume_l:number;water_rate_eur_m3:number;estimated_water_cost_eur:number;
    estimated_total_cost:null;actual_cost:null;agricultural_outcome:"UNKNOWN";causal_effect:"NOT_ESTABLISHED";
  }|null=null;
  const scenario=input.controlled_comparison;
  if(scenario && nativeAsExecuted && planId===scenario.operation_plan_id){
    assertScope(scope,scenario.scope);
    const model=object(object(nativeAsExecuted.executed).simulated_result);
    const volume=model.simulated_calculated_volume_l;
    if(scenario.evidence_class!=="TEST_ONLY"||!text(scenario.source_ref)||
       ![scenario.pre_fraction,scenario.post_fraction].every(v=>Number.isFinite(v)&&v>=0&&v<=1)||
       !Number.isFinite(scenario.depth_top_cm)||!Number.isFinite(scenario.depth_bottom_cm)||
       scenario.depth_top_cm<0||scenario.depth_bottom_cm<=scenario.depth_top_cm||
       !Number.isFinite(scenario.water_rate_eur_m3)||scenario.water_rate_eur_m3<0||
       typeof volume!=="number"||!Number.isFinite(volume)||volume<=0)fail("FOP_CONTROLLED_COMPARISON_INVALID");
    controlledComparison={evidence_class:"TEST_ONLY",source_ref:scenario.source_ref,observation_source:"CONTROLLED_INPUT_NOT_FIELD_OBSERVATION",
      pre_fraction:scenario.pre_fraction,post_fraction:scenario.post_fraction,depth_top_cm:scenario.depth_top_cm,depth_bottom_cm:scenario.depth_bottom_cm,
      delta_percentage_points:Math.round((scenario.post_fraction-scenario.pre_fraction)*100*1e9)/1e9,
      cost_basis:"SCENARIO_ESTIMATE_NOT_ACTUAL",simulated_volume_l:volume,water_rate_eur_m3:scenario.water_rate_eur_m3,
      estimated_water_cost_eur:Math.round(volume/1000*scenario.water_rate_eur_m3*100)/100,
      estimated_total_cost:null,actual_cost:null,agricultural_outcome:"UNKNOWN",causal_effect:"NOT_ESTABLISHED"};
  }
  return {
    schema_version: "fop_irrigation_event_read_v0" as const,
    generated_at: evaluatedAt,
    scope: { ...scope },
    case: { source: "FDW_P16_TEST_ONLY" as const, id: ref.id, version: ref.version, content_hash: ref.content_hash },
    case_link: { status: linkStatus, provenance_ref: bindingRef },
    business_decision: { kind: decision, authoritative_for_execution: false as const,
      disposition: noAction ? "NO_ACTION_BUSINESS_DECISION" : "BUSINESS_DECISION_ONLY" },
    science: { mode: "HISTORICAL_RESEARCH_ONLY" as const, current_observed_root_zone: "HOLD" as const,
      historical_adr: input.case_record.native_historical_science ?? null, action_authority: false as const },
    operation: { operation_plan_id: planId, task_id: task ? text(task.payload.act_task_id) : null,
      receipt_fact_id: receipt?.fact_id ?? null, as_executed_fact_id: asExecuted?.fact_id ?? null,
      as_executed_record_id: nativeAsExecuted ? text(nativeAsExecuted.as_executed_id) : null },
    // Lack of a verified link cannot prove that no real-world operation occurred.
    execution: { status: linkStatus !== "EXACT_VERIFIED" ? "UNKNOWN" : !receipt ? "INTENT_ONLY" : asExecuted && text(receipt.payload.source_lane) === "FORMAL_OPERATION" ? "EVIDENCE_VERIFIED" : "REPORTED",
      source_lane: receipt ? text(receipt.payload.source_lane ?? object(receipt.payload.meta).source_lane) || "UNKNOWN" : "NONE",
      receipt_ref: receipt?.fact_id ?? null, as_executed_ref: asExecuted?.fact_id ?? null,
      ...(nativeAsExecuted ? {simulation:object(nativeAsExecuted.executed).simulated_result, evidence_class:"TEST_ONLY", actual_applied_amount:null, actual_coverage_percent:null} : {}) },
    acceptance: { verdict: acceptanceVerdict, source_fact_id: acceptance?.fact_id ?? null,
      formal_source_lane: text(acceptance?.payload.source_lane) || null },
    outcome,
    cost,
    controlled_comparison:controlledComparison,
    rights: { production: false as const, device_execution: false as const },
    limitation_reason_codes: [
      ...linkStatus !== "EXACT_VERIFIED" ? ["CASE_NATIVE_EVENT_EXACT_LINK_NOT_ESTABLISHED"] : [],
      "OBSERVED_STATE_AND_CAUSAL_EFFECT_NOT_ESTABLISHED",
      ...cost.limitation_reason_codes,
      ...outcome.limitation_reason_codes,
    ],
  };
}
