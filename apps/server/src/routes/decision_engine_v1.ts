import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { Pool } from "pg";
import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { requireAoActAnyScopeV0, requireAoActScopeV0, type AoActAuthContextV0 } from "../auth/ao_act_authz_v0.js";
import { deriveFertilityPrecheckConstraintsV1 } from "../domain/agronomy/fertility_precheck_constraints_v1.js";
import { resolveCropStage } from "../domain/agronomy/stage_resolver.js";
import { validateRecommendationMainChainFields } from "../domain/agronomy/rule_engine.js";
import { ensureRulePerformanceTable, listRulePerformance } from "../domain/agronomy/effect_engine.js";
import { evaluateHardRuleHintsV1, getHardRuleRecommendationBlueprintV1 } from "../domain/decision_engine_v1.js";
import { diagnoseIrrigationV1 } from "../domain/agronomy/irrigation/irrigation_diagnosis_v1.js";
import { buildIrrigationRecommendationV1 } from "../domain/agronomy/irrigation/irrigation_recommendation_v1.js";
import { buildAoActReceiptFromTaskV1, validateH41ApprovalRequestTransitionV1, validateH41ObservedParametersV1, validateH41TaskEligibilityV1 } from "../domain/controlplane/ao_act_receipt_from_task_builder_v1.js";
import { runIrrigationDeficitSkillV1 } from "../domain/agronomy/skills/irrigation/irrigation_deficit_skill_v1.js";
import { runIrrigationRequirementSkillV1 } from "../domain/agronomy/skills/irrigation/irrigation_requirement_skill_v1.js";
import { getLatestWeatherForecastIndexV1 } from "../projections/weather_forecast_v1.js";
import {
  assertFormalTriggerInputLayer,
  assertNoForbiddenTriggerFields,
  deriveFormalTriggerSignalsFromStage1Summary,
  isFormalStage1TriggerEligible,
  normalizeStage1RecommendationInput
} from "../domain/decision/stage1_action_boundary_v1.js";
import { refreshFieldReadModelsWithObservabilityV1 } from "../services/field_read_model_refresh_v1.js";
import {
  ensureDerivedSensingStateProjectionV1,
  getLatestDerivedSensingStatesByFieldV1
} from "../services/derived_sensing_state_v1.js";
import { loadFieldMemoryContextForRecommendation } from "../services/field_memory_context_service.js";
import { buildRecommendationMemoryAdjustmentV1 } from "../services/recommendation_memory_adjustment_v1.js";
import { appendSkillRunFact, appendSkillTraceFact, digestJson } from "../domain/skill_registry/facts.js";
import {
  IRRIGATION_CONTROL_PLANE_ACTION,
  mapRecommendationActionToControlPlane,
  toCustomerFacingActionLabel,
  modelPreparedIrrigationSimulationTestOnlyV1
} from "../domain/controlplane/irrigation_action_mapping_v1.js";

type TenantTriple = { tenant_id: string; project_id: string; group_id: string };
type RecommendationTypeV1 = "irrigation_recommendation_v1" | "crop_health_alert_v1";

type RecommendationExplainV1 = {
  trigger_source_fields: Array<{
    field: string;
    role: "formal_trigger" | "support_signal";
    value: string | number | boolean | null;
  }>;
  action_summary: string;
  rule_hit_summary: Array<{
    rule_id: string;
    matched: boolean;
    summary: string;
  }>;
};

type InternalDebugExplainV1 = {
  source_states: Array<{
    source: "derived_sensing_state_v1" | "field_fertility_state_v1" | "field_sensing_overview_v1";
    skill: string;
    state_ref: string;
    label: string;
    value: string | number | boolean | null;
    observed_at_ts_ms?: number | null;
  }>;
  triggered_rules: Array<{
    rule_id: string;
    matched: boolean;
    threshold: number | string | null;
    actual: number | string | null;
    basis: string;
    skill: string;
  }>;
  reasoning_path: Array<{
    node_id: string;
    node_type: "observation" | "rule" | "recommendation";
    label: string;
    detail: string;
    skill: string;
  }>;
};

type RecommendationV1 = {
  recommendation_id: string;
  snapshot_id: string;
  field_id: string;
  season_id: string;
  device_id: string;
  crop_code: string;
  crop_stage: string;
  rule_id: string;
  expected_effect?: Record<string, number> | null;
  program_id?: string | null;
  recommendation_type: RecommendationTypeV1;
  action_type?: "IRRIGATE" | "FERTILIZE" | "INSPECT" | "WAIT";
  status: "proposed" | "approved" | "rejected" | "executed";
  reason_codes: string[];
  reason_details?: Array<{ code: string; action_hint: "irrigate_first" | "inspect"; source: "request_constraints" | "field_fertility_state_v1" | "field_sensing_overview_v1" | "stage1_sensing_summary_v1" | "support_path.field_fertility_state_v1" | "support_path.image_recognition" }>;
  explanation_codes?: Array<{ code: string; source: "field_sensing_overview_v1" | "field_fertility_state_v1" | "request_constraints" }>;
  explain?: RecommendationExplainV1;
  evidence_refs: string[];
  rule_hit: Array<{ rule_id: string; matched: boolean; threshold?: number | null; actual?: number | null }>;
  confidence: number;
  evidence_basis?: {
    snapshot_id?: string;
    telemetry_refs?: string[];
  };
  suggested_action: {
    action_type: string;
    summary: string;
    parameters: Record<string, any>;
  };
  created_ts: number;
  model_version: "decision_engine_v1";
  internal_debug_explain?: InternalDebugExplainV1;
  rank_score?: number;
  rule_performance_score?: number;
  rule_score?: number;
  rule_confidence?: "low" | "medium" | "high";
  skill_trace?: {
    skill_id: string;
    skill_version?: string;
    trace_id?: string;
    inputs?: Record<string, any>;
    outputs?: Record<string, any>;
    confidence?: { level: "HIGH" | "MEDIUM" | "LOW"; basis: "measured" | "estimated" | "assumed"; reasons?: string[] };
    evidence_refs?: string[];
  };
  memory_refs?: string[];
  requires_manual_review?: boolean;
  risk?: { reasons?: string[] };
  field_memory_context?: any;
};

function lowerConfidenceOneLevel(confidence: number): number {
  if (!Number.isFinite(confidence)) return 0;
  if (confidence >= 0.85) return 0.7;
  if (confidence >= 0.7) return 0.55;
  return 0.4;
}

function mergeTextList(...lists: Array<string[] | undefined>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const list of lists) {
    for (const item of (list ?? [])) {
      const v = String(item ?? "").trim();
      if (!v || seen.has(v)) continue;
      seen.add(v);
      out.push(v);
    }
  }
  return out;
}

type HardRuleConstraintInputV1 = {
  moisture_constraint?: string | null;
  salinity_risk?: string | null;
  source: "request_constraints" | "field_fertility_state_v1";
};

type FieldSensingOverviewInputV1 = {
  observed_at_ts_ms: number | null;
  updated_ts_ms: number;
  soil_indicators_json: Array<{ metric: string; value: number | null }>;
  explanation_codes_json: string[];
};

type Stage1SummaryRecommendationInputV1 = {
  irrigation_effectiveness?: unknown;
  leak_risk?: unknown;
  canopy_temp_status?: unknown;
  evapotranspiration_risk?: unknown;
  sensor_quality_level?: unknown;
};

type RulePerformanceStats = {
  score: number;
  total_count: number;
};

function badRequest(reply: FastifyReply, error: string) {
  return reply.status(400).send({ ok: false, error });
}

function clamp01(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return Math.max(0, Math.min(1, x));
}

function isFeatureEnabled(envName: string, defaultEnabled: boolean): boolean {
  const raw = String(process.env[envName] ?? "").trim().toLowerCase();
  if (!raw) return defaultEnabled;
  if (["1", "true", "yes", "on"].includes(raw)) return true;
  if (["0", "false", "no", "off"].includes(raw)) return false;
  return defaultEnabled;
}

function parseJsonMaybe(v: any): any {
  if (v && typeof v === "object") return v;
  if (typeof v === "string") {
    try { return JSON.parse(v); } catch { return null; }
  }
  return null;
}

function mapRuleToSkill(ruleId: string): { skill_id: string; version: string } {
  const normalized = String(ruleId ?? "").trim();
  if (!normalized) return { skill_id: "agronomy_rule", version: "v1" };
  const m = normalized.match(/^(.*)_(v\d+)$/i);
  if (!m) return { skill_id: normalized, version: "v1" };
  return {
    skill_id: String(m[1] ?? "").trim() || normalized,
    version: String(m[2] ?? "v1").toLowerCase(),
  };
}

function requireTenantMatchOr404(auth: AoActAuthContextV0, tenant: TenantTriple, reply: FastifyReply): boolean {
  if (auth.tenant_id !== tenant.tenant_id || auth.project_id !== tenant.project_id || auth.group_id !== tenant.group_id) {
    reply.status(404).send({ ok: false, error: "NOT_FOUND" });
    return false;
  }
  return true;
}


function isExecutorToken(auth: AoActAuthContextV0): boolean {
  return String(auth.role ?? "") === "executor";
}

function hasExecutorRuntimeScopes(auth: AoActAuthContextV0): boolean {
  const scopes = Array.isArray(auth.scopes) ? auth.scopes : [];
  return scopes.includes("action.task.dispatch") && scopes.includes("ao_act.receipt.write");
}

function canonicalDecisionReceiptExecutorV1(auth: AoActAuthContextV0): { kind: "human" | "script"; id: string; namespace: string } {
  return String(auth.role ?? "") === "executor"
    ? { kind: "script", id: String(auth.actor_id), namespace: "executor_runtime_v1" }
    : { kind: "human", id: String(auth.actor_id), namespace: "operator_auth_v1" };
}

function hostBaseUrl(req: FastifyRequest): string {
  const envBase = String(process.env.GEOX_INTERNAL_BASE_URL ?? "").trim();
  if (envBase) return envBase;
  const host = String((req.headers as any).host ?? "127.0.0.1:3001");
  return `http://${host}`;
}

async function fetchJson(url: string, authz: string, body?: any): Promise<{ ok: boolean; status: number; json: any }> {
  const res = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "content-type": "application/json",
      ...(authz ? { authorization: authz } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  let json: any = null;
  try { json = await res.json(); } catch { json = null; }
  return { ok: res.ok, status: res.status, json };
}

async function insertFact(pool: Pool, source: string, record_json: any): Promise<string> {
  const fact_id = randomUUID();
  await pool.query(
    "INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)",
    [fact_id, source, record_json]
  );
  return fact_id;
}

function sensingMetricValue(
  overview: FieldSensingOverviewInputV1 | null | undefined,
  metrics: string[],
): number | null {
  if (!overview) return null;
  const normalized = new Set(metrics.map((x) => x.trim().toLowerCase()));
  const hit = (Array.isArray(overview.soil_indicators_json) ? overview.soil_indicators_json : [])
    .find((item) => normalized.has(String(item.metric ?? "").trim().toLowerCase()));
  const n = Number(hit?.value ?? NaN);
  return Number.isFinite(n) ? n : null;
}

function recommendationEvidenceFacts(sensingOverview: FieldSensingOverviewInputV1, imageInput: any): Array<{ key: string; value: number | null; unit: string | null; source: string }> {
  const image = (imageInput && typeof imageInput === "object") ? imageInput : {};
  const toNum = (x: any): number | null => Number.isFinite(Number(x)) ? Number(x) : null;
  const soilMoisture = sensingMetricValue(sensingOverview, ["soil_moisture_pct", "soil_moisture", "moisture_pct"]);
  const canopyTemp = sensingMetricValue(sensingOverview, ["canopy_temp_c", "canopy_temperature_c"]);
  return [
    { key: "soil_moisture_pct", value: soilMoisture, unit: "%", source: "field_sensing_overview_v1" },
    { key: "canopy_temp_c", value: canopyTemp, unit: "c", source: "field_sensing_overview_v1" },
    { key: "image_stress_score", value: toNum(image.stress_score), unit: null, source: "image_recognition" },
    { key: "image_disease_score", value: toNum(image.disease_score), unit: null, source: "image_recognition" },
    { key: "image_pest_risk_score", value: toNum(image.pest_risk_score), unit: null, source: "image_recognition" }
  ];
}

function buildRecommendationInternalDebugExplainV1(params: {
  recommendation: RecommendationV1;
  sensingOverview: FieldSensingOverviewInputV1;
  fertilityState: any;
  derivedSensingStates: any[];
}): InternalDebugExplainV1 {
  const { recommendation, sensingOverview, fertilityState, derivedSensingStates } = params;
  const source_states: InternalDebugExplainV1["source_states"] = [];
  const sensingIndicators = Array.isArray(sensingOverview?.soil_indicators_json) ? sensingOverview.soil_indicators_json : [];
  for (const indicator of sensingIndicators) {
    const metric = String(indicator?.metric ?? "").trim();
    if (!metric) continue;
    source_states.push({
      source: "field_sensing_overview_v1",
      skill: "sensing_inference_v1",
      state_ref: `field_sensing_overview_v1.soil_indicators_json.${metric}`,
      label: metric,
      value: Number.isFinite(Number(indicator?.value)) ? Number(indicator?.value) : null,
      observed_at_ts_ms: Number.isFinite(Number(sensingOverview?.observed_at_ts_ms)) ? Number(sensingOverview?.observed_at_ts_ms) : null,
    });
  }
  if (fertilityState && typeof fertilityState === "object") {
    const fertilityRefs: Array<{ key: string; label: string }> = [
      { key: "fertility_level", label: "fertility_level" },
      { key: "salinity_risk", label: "salinity_risk" },
      { key: "recommendation_bias", label: "recommendation_bias" },
    ];
    for (const ref of fertilityRefs) {
      const value = (fertilityState as any)?.[ref.key];
      if (value === undefined) continue;
      source_states.push({
        source: "field_fertility_state_v1",
        skill: "fertility_inference_v1",
        state_ref: `field_fertility_state_v1.${ref.key}`,
        label: ref.label,
        value: value == null ? null : String(value),
        observed_at_ts_ms: Number.isFinite(Number(fertilityState?.computed_at_ts_ms)) ? Number(fertilityState?.computed_at_ts_ms) : null,
      });
    }
  }
  for (const state of (Array.isArray(derivedSensingStates) ? derivedSensingStates : []).slice(0, 5)) {
    const stateType = String(state?.state_type ?? "").trim();
    if (!stateType) continue;
    source_states.push({
      source: "derived_sensing_state_v1",
      skill: String(state?.skill_id ?? "derived_sensing_state_v1"),
      state_ref: `derived_sensing_state_v1.${stateType}`,
      label: stateType,
      value: String(state?.state_value ?? state?.value ?? "-"),
      observed_at_ts_ms: Number.isFinite(Number(state?.computed_at_ts_ms)) ? Number(state?.computed_at_ts_ms) : null,
    });
  }
  const triggered_rules = (Array.isArray(recommendation.rule_hit) ? recommendation.rule_hit : []).map((hit) => ({
    rule_id: String(hit?.rule_id ?? recommendation.rule_id ?? "unknown_rule"),
    matched: Boolean(hit?.matched),
    threshold: Number.isFinite(Number(hit?.threshold)) ? Number(hit?.threshold) : (hit?.threshold ?? null),
    actual: Number.isFinite(Number(hit?.actual)) ? Number(hit?.actual) : (hit?.actual ?? null),
    basis: `rule_hit.${String(hit?.rule_id ?? recommendation.rule_id ?? "unknown_rule")}`,
    skill: mapRuleToSkill(String(hit?.rule_id ?? recommendation.rule_id ?? "")).skill_id || "agronomy_rule",
  }));
  const primaryRule = mapRuleToSkill(String(recommendation.rule_id ?? ""));
  const reasoning_path: InternalDebugExplainV1["reasoning_path"] = [
    {
      node_id: "obs",
      node_type: "observation",
      label: "输入观测状态",
      detail: `${source_states.length} 条输入状态参与本次建议推理`,
      skill: "field_read_model_refresh_v1",
    },
    {
      node_id: "rule",
      node_type: "rule",
      label: `规则命中 ${recommendation.rule_id || "-"}`,
      detail: `${triggered_rules.filter((x) => x.matched).length}/${Math.max(triggered_rules.length, 1)} 条规则命中阈值`,
      skill: primaryRule.skill_id,
    },
    {
      node_id: "action",
      node_type: "recommendation",
      label: `推荐动作 ${String(recommendation?.suggested_action?.action_type ?? "-")}`,
      detail: String(recommendation?.suggested_action?.summary ?? "建议动作已生成"),
      skill: "decision_engine_v1",
    }
  ];
  return { source_states, triggered_rules, reasoning_path };
}

function buildRecommendationExplainV1(params: { recommendation: RecommendationV1; stage1Summary: Stage1SummaryRecommendationInputV1 }): RecommendationExplainV1 {
  const { recommendation, stage1Summary } = params;
  const trigger_source_fields: RecommendationExplainV1["trigger_source_fields"] = [
    {
      field: "irrigation_effectiveness",
      role: "formal_trigger",
      value: stage1Summary.irrigation_effectiveness == null ? null : String(stage1Summary.irrigation_effectiveness),
    },
    {
      field: "leak_risk",
      role: "formal_trigger",
      value: stage1Summary.leak_risk == null ? null : String(stage1Summary.leak_risk),
    },
    {
      field: "canopy_temp_status",
      role: "support_signal",
      value: stage1Summary.canopy_temp_status == null ? null : String(stage1Summary.canopy_temp_status),
    },
    {
      field: "evapotranspiration_risk",
      role: "support_signal",
      value: stage1Summary.evapotranspiration_risk == null ? null : String(stage1Summary.evapotranspiration_risk),
    },
    {
      field: "sensor_quality_level",
      role: "support_signal",
      value: stage1Summary.sensor_quality_level == null ? null : String(stage1Summary.sensor_quality_level),
    },
  ];
  const rule_hit_summary = (Array.isArray(recommendation.rule_hit) ? recommendation.rule_hit : []).map((hit) => ({
    rule_id: String(hit?.rule_id ?? "unknown_rule"),
    matched: Boolean(hit?.matched),
    summary: `rule=${String(hit?.rule_id ?? "unknown_rule")}, matched=${Boolean(hit?.matched)}`,
  }));
  return {
    trigger_source_fields,
    action_summary: String(recommendation?.suggested_action?.summary ?? "建议动作已生成"),
    rule_hit_summary,
  };
}

function buildRecommendationsFromStage1Summary(
  body: any,
  stage1Summary: Stage1SummaryRecommendationInputV1,
  snapshotId: string,
  internalContext?: {
    sensingOverview?: FieldSensingOverviewInputV1 | null;
    fertilityState?: any | null;
    weatherForecast?: {
      forecast_id?: string | null;
      source_fact_id?: string | null;
      rainfall_forecast_mm_72h?: number | null;
      et0_mm_72h?: number | null;
    } | null;
  },
  hardRuleInput?: HardRuleConstraintInputV1 | null,
): RecommendationV1[] {
  const field_id = String(body.field_id ?? "").trim();
  const tenant_id = String(body.tenant_id ?? "").trim();
  const project_id = String(body.project_id ?? "").trim();
  const group_id = String(body.group_id ?? "").trim();
  const season_id = String(body.season_id ?? "").trim();
  const device_id = String(body.device_id ?? "").trim();
  const crop_code = String(body.crop_code ?? "").trim();
  const program_id = String(body.program_id ?? "").trim() || null;
  if (!field_id || !season_id || !device_id || !crop_code) return [];

  const image = (body.image_recognition && typeof body.image_recognition === "object") ? body.image_recognition : {};
  const now = Date.now();

  const supportOverview = internalContext?.sensingOverview ?? null;
  const soilMoisture = Number(sensingMetricValue(supportOverview, ["soil_moisture_pct", "soil_moisture", "moisture_pct"]) ?? NaN);
  const canopyTemp = Number(sensingMetricValue(supportOverview, ["canopy_temp_c", "canopy_temperature_c"]) ?? NaN);
  const stressScore = clamp01(Number(image.stress_score ?? 0));
  const diseaseScore = clamp01(Number(image.disease_score ?? 0));
  const pestRisk = clamp01(Number(image.pest_risk_score ?? 0));
  const imageConfidence = clamp01(Number(image.confidence ?? 0.8));
  const supportSignals = {
    canopy_temp_status: String(stage1Summary.canopy_temp_status ?? "").trim().toLowerCase() || null,
    evapotranspiration_risk: String(stage1Summary.evapotranspiration_risk ?? "").trim().toLowerCase() || null,
    sensor_quality_level: String(stage1Summary.sensor_quality_level ?? "").trim().toUpperCase() || null,
  };

  const out: RecommendationV1[] = [];
  const program = (body.program && typeof body.program === "object") ? body.program : {};
  const resolvedCropStage = resolveCropStage({
    cropCode: crop_code,
    explicitStage: String(body.crop_stage ?? program.crop_stage ?? "").trim() || undefined,
    daysAfterPlanting: Number.isFinite(Number(body.days_after_planting ?? program.days_after_planting))
      ? Number(body.days_after_planting ?? program.days_after_planting)
      : undefined,
  });
  const hardRuleHints = evaluateHardRuleHintsV1({
    moisture_constraint: hardRuleInput?.moisture_constraint ?? body.moisture_constraint,
    salinity_risk: hardRuleInput?.salinity_risk ?? body.salinity_risk,
    source: hardRuleInput?.source ?? "request_constraints"
  });
  if (hardRuleHints.length > 0) {
    for (const hint of hardRuleHints) {
      const blueprint = getHardRuleRecommendationBlueprintV1(hint.action_hint);
      if (!blueprint) continue;
      out.push({
        recommendation_id: `rec_${randomUUID().replace(/-/g, "")}`,
        snapshot_id: snapshotId,
        field_id,
        season_id,
        device_id,
        crop_code,
        crop_stage: resolvedCropStage,
        rule_id: blueprint.rule_id,
        expected_effect: blueprint.expected_effect,
        program_id,
        recommendation_type: blueprint.recommendation_type,
        status: "proposed",
        reason_codes: [hint.reason_code, ...blueprint.reason_codes_suffix],
        reason_details: [{ code: hint.reason_code, action_hint: hint.action_hint, source: "support_path.field_fertility_state_v1" }],
        explanation_codes: (supportOverview?.explanation_codes_json ?? []).map((code) => ({ code, source: "field_sensing_overview_v1" })),
        evidence_refs: blueprint.evidence_refs,
        rule_hit: [{ rule_id: blueprint.rule_id, matched: true, threshold: null, actual: null }],
        confidence: blueprint.confidence,
        suggested_action: blueprint.suggested_action,
        created_ts: now,
        model_version: "decision_engine_v1"
      });
    }
    return out;
  }

  // Formal trigger source is restricted to Stage-1 action boundary fields only.
  const formalIrrigationEffectiveness = String(stage1Summary.irrigation_effectiveness ?? "").trim().toLowerCase();
  const formalLeakRisk = String(stage1Summary.leak_risk ?? "").trim().toLowerCase();
  const irrigationNeed = formalIrrigationEffectiveness === "low" || formalLeakRisk === "high";
  if (irrigationNeed) {
    const normalizedSoilMoisture = Number.isFinite(soilMoisture)
      ? (soilMoisture > 1 ? soilMoisture / 100 : soilMoisture)
      : null;
    const weatherRainForecastMm = Number.isFinite(Number(internalContext?.weatherForecast?.rainfall_forecast_mm_72h))
      ? Number(internalContext?.weatherForecast?.rainfall_forecast_mm_72h)
      : 0;
    const weatherEvidenceRef = String(internalContext?.weatherForecast?.source_fact_id ?? internalContext?.weatherForecast?.forecast_id ?? "").trim();
    const weatherEt0Mm72h = Number.isFinite(Number(internalContext?.weatherForecast?.et0_mm_72h))
      ? Number(internalContext?.weatherForecast?.et0_mm_72h)
      : 0;
    const skillInputs = {
      tenant_id,
      project_id,
      group_id,
      field_id,
      soil_moisture: normalizedSoilMoisture ?? Number.NaN,
      crop_stage: resolvedCropStage,
      rain_forecast_mm: weatherRainForecastMm,
      evidence_refs: [
        "stage1_sensing_summary_v1:irrigation_effectiveness",
        "stage1_sensing_summary_v1:leak_risk",
        Number.isFinite(soilMoisture) ? "field_sensing_overview_v1:soil_moisture" : "",
        weatherEvidenceRef,
      ],
    };
    const irrigationDeficitSkill = runIrrigationDeficitSkillV1(skillInputs);
    const requirementSkillInputs = {
      tenant_id,
      project_id,
      group_id,
      field_id,
      soil_moisture: normalizedSoilMoisture,
      target_soil_moisture: 0.22,
      root_zone_depth_mm: 300,
      rain_forecast_mm_72h: weatherRainForecastMm,
      et0_mm_72h: weatherEt0Mm72h,
      crop_stage: resolvedCropStage,
      application_efficiency: 0.85,
      evidence_refs: skillInputs.evidence_refs,
    };
    const irrigationRequirementSkill = runIrrigationRequirementSkillV1(requirementSkillInputs);
    const requirementSkillTraceConfidence = {
      level: irrigationRequirementSkill.confidence.level,
      basis: irrigationRequirementSkill.confidence.basis === "mixed" ? "estimated" as const : irrigationRequirementSkill.confidence.basis,
      reasons: irrigationRequirementSkill.confidence.reasons,
    };
    const irrigationSkillEvidenceRefs = mergeTextList(irrigationDeficitSkill.evidence_refs, irrigationRequirementSkill.evidence_refs);
    const diagnosis = diagnoseIrrigationV1({
      soil_moisture: normalizedSoilMoisture,
      soil_moisture_threshold: 0.22,
      rain_forecast_mm: weatherRainForecastMm,
      crop_stage: resolvedCropStage,
      observed_at_ts_ms: now,
      evidence_refs: irrigationSkillEvidenceRefs,
    });
    if (irrigationDeficitSkill.deficit_detected && diagnosis.water_deficit && irrigationRequirementSkill.requirement_detected) {
      const moistureTerm = normalizedSoilMoisture == null ? 0.4 : clamp01((diagnosis.threshold - normalizedSoilMoisture) / diagnosis.threshold);
      const heatTerm = Number.isFinite(canopyTemp) ? clamp01((canopyTemp - 28) / 12) : 0.2;
      const skillConfidenceBonus =
        irrigationDeficitSkill.confidence.level === "HIGH"
          ? 0.08
          : irrigationDeficitSkill.confidence.level === "MEDIUM"
            ? 0.04
            : 0;
      const confidence = Number((0.5 + 0.23 * moistureTerm + 0.09 * heatTerm + 0.1 * imageConfidence + skillConfidenceBonus).toFixed(3));
      const irrigationRecommendation = buildIrrigationRecommendationV1({
        recommendation_id: `rec_${randomUUID().replace(/-/g, "")}`,
        snapshot_id: snapshotId,
        field_id,
        season_id,
        device_id,
        crop_code,
        crop_stage: resolvedCropStage,
        diagnosis,
        suggested_amount: { amount: irrigationRequirementSkill.gross_irrigation_requirement_mm, unit: irrigationRequirementSkill.unit },
        created_ts: now,
        confidence,
        skill_trace: {
          skill_id: "irrigation_requirement_skill_v1",
          skill_version: "v1",
          trace_id: `skill_trace_${now}_${field_id}`,
          inputs: requirementSkillInputs,
          outputs: {
            deficit: irrigationDeficitSkill,
            requirement: irrigationRequirementSkill,
          },
          confidence: requirementSkillTraceConfidence,
          evidence_refs: irrigationSkillEvidenceRefs,
        },
      });
      out.push({
        ...irrigationRecommendation,
        program_id,
        skill_trace: {
          skill_id: "irrigation_requirement_skill_v1",
          skill_version: "v1",
          trace_id: `skill_trace_${now}_${field_id}`,
          inputs: requirementSkillInputs,
          outputs: {
            deficit: irrigationDeficitSkill,
            requirement: irrigationRequirementSkill,
          },
          confidence: requirementSkillTraceConfidence,
          evidence_refs: irrigationSkillEvidenceRefs,
        },
        explanation_codes: (supportOverview?.explanation_codes_json ?? []).map((code) => ({ code, source: "field_sensing_overview_v1" })),
      });
    }
  }

  const healthRisk = Math.max(stressScore, diseaseScore, pestRisk);
  if (healthRisk >= 0.7) {
    const confidence = Number((0.5 + 0.45 * healthRisk + 0.05 * imageConfidence).toFixed(3));
    const alertKind = diseaseScore >= pestRisk ? "disease" : "pest";
    out.push({
      recommendation_id: `rec_${randomUUID().replace(/-/g, "")}`,
      snapshot_id: snapshotId,
      field_id,
      season_id,
      device_id,
      crop_code,
      crop_stage: resolvedCropStage,
      rule_id: "crop_health_risk_rule_v1",
      expected_effect: { health_risk: -0.2 },
      program_id,
      recommendation_type: "crop_health_alert_v1",
      status: "proposed",
      reason_codes: ["image_health_risk_high"],
      reason_details: [{ code: "image_health_risk_high", action_hint: "inspect", source: "support_path.image_recognition" }],
      explanation_codes: (supportOverview?.explanation_codes_json ?? []).map((code) => ({ code, source: "field_sensing_overview_v1" })),
      evidence_refs: ["image:disease_score", "image:pest_risk_score", "image:stress_score"],
      rule_hit: [
        { rule_id: "crop_health_risk_rule_v1", matched: healthRisk >= 0.7, threshold: 0.7, actual: healthRisk }
      ],
      confidence,
      suggested_action: {
        action_type: "crop.health.alert",
        summary: `图像识别到较高${alertKind === "disease" ? "病害" : "虫害"}风险，请人工复核并安排处置。`,
        parameters: {
          formal_source: "stage1_sensing_summary_v1",
          support_path: "image_recognition",
          alert_kind: alertKind,
          risk_score: healthRisk,
          disease_score: diseaseScore,
          pest_risk_score: pestRisk,
          stress_score: stressScore,
          stage1_support_signals: supportSignals,
        }
      },
      created_ts: now,
      model_version: "decision_engine_v1"
    });
  }

  return out;
}

async function loadRuleScores(pool: Pool, cropCode: string, ruleIds: string[]): Promise<Map<string, RulePerformanceStats>> {
  if (!ruleIds.length) return new Map();
  const sql = `
    SELECT rule_id,
           CASE WHEN SUM(total_count) > 0
             THEN (SUM(success_count) + SUM(partial_count) * 0.5) / SUM(total_count)
             ELSE 0 END AS score,
           SUM(total_count) AS total_count
    FROM agronomy_rule_performance
    WHERE crop_code = $1
      AND rule_id = ANY($2::text[])
    GROUP BY rule_id
  `;
  const res = await pool.query(sql, [cropCode, ruleIds]);
  const map = new Map<string, RulePerformanceStats>();
  for (const row of (res.rows ?? [])) {
    const ruleId = String(row.rule_id ?? "").trim();
    if (!ruleId) continue;
    const score = Number(row.score ?? 0);
    const totalCount = Number(row.total_count ?? 0);
    map.set(ruleId, {
      score: Number.isFinite(score) ? score : 0,
      total_count: Number.isFinite(totalCount) ? totalCount : 0,
    });
  }
  return map;
}

function recommendationRulePerformanceScore(rec: RecommendationV1, ruleScoreMap: Map<string, RulePerformanceStats>): number {
  const matchedRules = (Array.isArray(rec.rule_hit) ? rec.rule_hit : []).filter((x) => Boolean(x?.matched) && typeof x?.rule_id === "string");
  if (!matchedRules.length) return 0;
  const values = matchedRules
    .map((x) => ruleScoreMap.get(String(x.rule_id).trim()))
    .map((stats) => (stats && stats.total_count >= 5 ? stats.score : 0))
    .filter((x) => Number.isFinite(x));
  if (!values.length) return 0;
  const avg = values.reduce((acc, x) => acc + x, 0) / values.length;
  return Number(avg.toFixed(6));
}

function recommendationRuleScoreAndConfidence(
  rec: RecommendationV1,
  ruleScoreMap: Map<string, RulePerformanceStats>,
): { rule_score: number; rule_confidence: "low" | "medium" | "high" } {
  const firstMatchedRuleId = (Array.isArray(rec.rule_hit) ? rec.rule_hit : [])
    .find((x) => Boolean(x?.matched) && typeof x?.rule_id === "string")?.rule_id;
  const stats = firstMatchedRuleId ? ruleScoreMap.get(String(firstMatchedRuleId).trim()) : undefined;
  const score = Number.isFinite(Number(stats?.score)) ? Number(stats?.score) : 0.5;
  const totalCount = Number.isFinite(Number(stats?.total_count)) ? Number(stats?.total_count) : 0;

  if (totalCount < 5) return { rule_score: Number(score.toFixed(6)), rule_confidence: "low" };
  if (score > 0.8) return { rule_score: Number(score.toFixed(6)), rule_confidence: "high" };
  if (score > 0.5) return { rule_score: Number(score.toFixed(6)), rule_confidence: "medium" };
  return { rule_score: Number(score.toFixed(6)), rule_confidence: "low" };
}

async function loadRecommendationById(pool: Pool, recommendation_id: string, tenant: TenantTriple): Promise<any | null> {
  const res = await pool.query(
    `SELECT fact_id, occurred_at, record_json
     FROM facts
     WHERE (record_json::jsonb->>'type') = 'decision_recommendation_v1'
       AND (record_json::jsonb#>>'{payload,tenant_id}') = $1
       AND (record_json::jsonb#>>'{payload,project_id}') = $2
       AND (record_json::jsonb#>>'{payload,group_id}') = $3
       AND (record_json::jsonb#>>'{payload,recommendation_id}') = $4
     ORDER BY occurred_at DESC, fact_id DESC
     LIMIT 1`,
    [tenant.tenant_id, tenant.project_id, tenant.group_id, recommendation_id]
  );
  if (!res.rows.length) return null;
  const row: any = res.rows[0];
  return { fact_id: String(row.fact_id), occurred_at: String(row.occurred_at), record_json: parseJsonMaybe(row.record_json) ?? row.record_json };
}

async function resolveProgramIdForRecommendation(pool: Pool, tenant: TenantTriple, rec: any): Promise<string | null> {
  const explicitProgramId = String(rec?.program_id ?? "").trim();
  if (explicitProgramId) return explicitProgramId;
  const fieldId = String(rec?.field_id ?? "").trim();
  if (!fieldId) return null;
  const seasonId = String(rec?.season_id ?? "").trim();
  const q = await pool.query(
    `SELECT record_json
       FROM facts
      WHERE (record_json::jsonb->>'type') = 'field_program_v1'
        AND (record_json::jsonb#>>'{payload,tenant_id}') = $1
        AND (record_json::jsonb#>>'{payload,project_id}') = $2
        AND (record_json::jsonb#>>'{payload,group_id}') = $3
        AND (record_json::jsonb#>>'{payload,field_id}') = $4
        AND (
          $5::text = ''
          OR (record_json::jsonb#>>'{payload,season_id}') = $5
        )
      ORDER BY occurred_at DESC, fact_id DESC
      LIMIT 1`,
    [tenant.tenant_id, tenant.project_id, tenant.group_id, fieldId, seasonId]
  );
  const payload = q.rows?.[0]?.record_json?.payload ?? null;
  const programId = String(payload?.program_id ?? "").trim();
  return programId || null;
}

async function loadRecommendationChainById(pool: Pool, recommendation_id: string, tenant: TenantTriple): Promise<{ approval_request_id: string | null; operation_plan_id: string | null; act_task_id: string | null; receipt_fact_id: string | null; latest_status: string | null }> {
  const q = await pool.query(
    `WITH latest_link AS (
       SELECT (record_json::jsonb#>>'{payload,approval_request_id}') AS approval_request_id
       FROM facts
       WHERE (record_json::jsonb->>'type') = 'decision_recommendation_approval_link_v1'
         AND (record_json::jsonb#>>'{payload,tenant_id}') = $1
         AND (record_json::jsonb#>>'{payload,project_id}') = $2
         AND (record_json::jsonb#>>'{payload,group_id}') = $3
         AND (record_json::jsonb#>>'{payload,recommendation_id}') = $4
       ORDER BY occurred_at DESC, fact_id DESC
       LIMIT 1
     ), latest_plan AS (
       SELECT (record_json::jsonb#>>'{payload,operation_plan_id}') AS operation_plan_id,
              (record_json::jsonb#>>'{payload,act_task_id}') AS act_task_id,
              (record_json::jsonb#>>'{payload,receipt_fact_id}') AS receipt_fact_id,
              (record_json::jsonb#>>'{payload,status}') AS status
       FROM facts
       WHERE (record_json::jsonb->>'type') = 'operation_plan_v1'
         AND (record_json::jsonb#>>'{payload,tenant_id}') = $1
         AND (record_json::jsonb#>>'{payload,project_id}') = $2
         AND (record_json::jsonb#>>'{payload,group_id}') = $3
         AND (record_json::jsonb#>>'{payload,recommendation_id}') = $4
       ORDER BY occurred_at DESC, fact_id DESC
       LIMIT 1
     ), latest_transition AS (
       SELECT (record_json::jsonb#>>'{payload,status}') AS status
       FROM facts
       WHERE (record_json::jsonb->>'type') = 'operation_plan_transition_v1'
         AND (record_json::jsonb#>>'{payload,tenant_id}') = $1
         AND (record_json::jsonb#>>'{payload,project_id}') = $2
         AND (record_json::jsonb#>>'{payload,group_id}') = $3
         AND (record_json::jsonb#>>'{payload,operation_plan_id}') = (SELECT operation_plan_id FROM latest_plan)
       ORDER BY occurred_at DESC, fact_id DESC
       LIMIT 1
     )
     SELECT (SELECT approval_request_id FROM latest_link) AS approval_request_id,
            (SELECT operation_plan_id FROM latest_plan) AS operation_plan_id,
            (SELECT act_task_id FROM latest_plan) AS act_task_id,
            (SELECT receipt_fact_id FROM latest_plan) AS receipt_fact_id,
            coalesce((SELECT status FROM latest_transition), (SELECT status FROM latest_plan)) AS latest_status`,
    [tenant.tenant_id, tenant.project_id, tenant.group_id, recommendation_id]
  );
  const row: any = q.rows?.[0] ?? {};
  return {
    approval_request_id: row.approval_request_id ? String(row.approval_request_id) : null,
    operation_plan_id: row.operation_plan_id ? String(row.operation_plan_id) : null,
    act_task_id: row.act_task_id ? String(row.act_task_id) : null,
    receipt_fact_id: row.receipt_fact_id ? String(row.receipt_fact_id) : null,
    latest_status: row.latest_status ? String(row.latest_status) : null
  };
}


async function loadLatestFactByTypeAndKey(
  pool: Pool,
  factType: string,
  keyPath: string,
  keyValue: string,
  tenant: TenantTriple
): Promise<any | null> {
  const sql = `
    SELECT fact_id, occurred_at, source, record_json
    FROM facts
    WHERE (record_json::jsonb->>'type') = $1
      AND (record_json::jsonb#>>string_to_array($2, ',')) = $3
      AND (record_json::jsonb#>>'{payload,tenant_id}') = $4
      AND (record_json::jsonb#>>'{payload,project_id}') = $5
      AND (record_json::jsonb#>>'{payload,group_id}') = $6
    ORDER BY occurred_at DESC, fact_id DESC
    LIMIT 1
  `;
  const res = await pool.query(sql, [factType, keyPath, keyValue, tenant.tenant_id, tenant.project_id, tenant.group_id]);
  if (!res.rows?.length) return null;
  const row: any = res.rows[0];
  return {
    fact_id: String(row.fact_id),
    occurred_at: String(row.occurred_at),
    source: String(row.source),
    record_json: parseJsonMaybe(row.record_json) ?? row.record_json
  };
}

async function classifyExecutePrimaryKey(
  pool: Pool,
  tenant: TenantTriple,
  act_task_id: string
): Promise<"recommendation" | "approval_request" | "operation_plan" | "task" | "missing"> {
  if (!act_task_id) return "missing";

  const recommendationFact = await loadLatestFactByTypeAndKey(
    pool,
    "decision_recommendation_v1",
    "payload,recommendation_id",
    act_task_id,
    tenant
  );
  if (recommendationFact) return "recommendation";

  const approvalFact = await loadLatestFactByTypeAndKey(
    pool,
    "approval_request_v1",
    "payload,request_id",
    act_task_id,
    tenant
  );
  if (approvalFact) return "approval_request";

  const operationPlanFact = await loadLatestFactByTypeAndKey(
    pool,
    "operation_plan_v1",
    "payload,operation_plan_id",
    act_task_id,
    tenant
  );
  if (operationPlanFact) return "operation_plan";

  const taskFact = await loadLatestFactByTypeAndKey(
    pool,
    "ao_act_task_v0",
    "payload,act_task_id",
    act_task_id,
    tenant
  );
  if (taskFact) return "task";

  return "missing";
}

async function assertApprovedForTask(pool: Pool, tenant: TenantTriple, act_task_id: string): Promise<boolean> {
  const sql = `
    SELECT 1
    FROM facts
    WHERE (record_json::jsonb->>'type') = 'operation_plan_v1'
      AND (record_json::jsonb#>>'{payload,tenant_id}') = $1
      AND (record_json::jsonb#>>'{payload,project_id}') = $2
      AND (record_json::jsonb#>>'{payload,group_id}') = $3
      AND (record_json::jsonb#>>'{payload,act_task_id}') = $4
      AND COALESCE(record_json::jsonb#>>'{payload,status}','') = 'APPROVED'
    LIMIT 1
  `;
  const res = await pool.query(sql, [tenant.tenant_id, tenant.project_id, tenant.group_id, act_task_id]);
  return !!res.rows?.length;
}

async function loadTaskFactByTaskId(pool: Pool, tenant: TenantTriple, act_task_id: string): Promise<any | null> {
  const res = await pool.query(
    `SELECT fact_id, occurred_at, record_json
     FROM facts
     WHERE (record_json::jsonb->>'type') = 'ao_act_task_v0'
       AND (record_json::jsonb#>>'{payload,tenant_id}') = $1
       AND (record_json::jsonb#>>'{payload,project_id}') = $2
       AND (record_json::jsonb#>>'{payload,group_id}') = $3
       AND (record_json::jsonb#>>'{payload,act_task_id}') = $4
     ORDER BY occurred_at DESC, fact_id DESC
     LIMIT 1`,
    [tenant.tenant_id, tenant.project_id, tenant.group_id, act_task_id]
  );
  if (!res.rows?.length) return null;
  return {
    fact_id: String(res.rows[0].fact_id),
    occurred_at: String(res.rows[0].occurred_at),
    record_json: parseJsonMaybe(res.rows[0].record_json) ?? res.rows[0].record_json
  };
}


async function loadRecommendations(pool: Pool, tenant: TenantTriple, limit: number, fieldId?: string): Promise<any[]> {
  const normalizedFieldId = String(fieldId ?? "").trim();
  const res = await pool.query(
    `SELECT fact_id, occurred_at, record_json
     FROM facts
     WHERE (record_json::jsonb->>'type') = 'decision_recommendation_v1'
       AND (record_json::jsonb#>>'{payload,tenant_id}') = $1
       AND (record_json::jsonb#>>'{payload,project_id}') = $2
       AND (record_json::jsonb#>>'{payload,group_id}') = $3
       AND (
         $5::text = ''
         OR (record_json::jsonb#>>'{payload,field_id}') = $5
       )
     ORDER BY occurred_at DESC, fact_id DESC
     LIMIT $4`,
    [tenant.tenant_id, tenant.project_id, tenant.group_id, limit, normalizedFieldId]
  );
  return (res.rows ?? []).map((row: any) => ({
    fact_id: String(row.fact_id),
    occurred_at: String(row.occurred_at),
    record_json: parseJsonMaybe(row.record_json) ?? row.record_json
  }));
}

function normalizeRecommendationOutput(row: any, chain?: { approval_request_id: string | null; operation_plan_id: string | null; act_task_id: string | null; receipt_fact_id: string | null; latest_status: string | null }): any {
  const payloadRaw = row?.record_json?.payload ?? {};
  const payload = payloadRaw && typeof payloadRaw === "object" ? { ...payloadRaw } : {};
  // customer-facing output must never carry internal debug or internal-only provenance payloads.
  delete (payload as any).internal_debug_explain;
  delete (payload as any).data_sources;
  const explain = payload?.explain && typeof payload.explain === "object" ? payload.explain : {};
  const normalizedExplain = {
    trigger_source_fields: Array.isArray(explain.trigger_source_fields) ? explain.trigger_source_fields : [],
    action_summary: String(explain.action_summary ?? payload?.suggested_action?.summary ?? "建议动作已生成"),
    rule_hit_summary: Array.isArray(explain.rule_hit_summary) ? explain.rule_hit_summary : [],
  };
  return {
    fact_id: row.fact_id,
    occurred_at: row.occurred_at,
    recommendation_id: payload.recommendation_id ?? null,
    approval_request_id: chain?.approval_request_id ?? null,
    operation_plan_id: chain?.operation_plan_id ?? null,
    act_task_id: chain?.act_task_id ?? null,
    receipt_fact_id: chain?.receipt_fact_id ?? null,
    latest_status: chain?.latest_status ?? payload.status ?? "proposed",
    field_id: payload.field_id ?? null,
    season_id: payload.season_id ?? null,
    device_id: payload.device_id ?? null,
    recommendation_type: payload.recommendation_type ?? null,
    action_type: payload.action_type ?? null,
    status: payload.status ?? "proposed",
    reason_codes: Array.isArray(payload.reason_codes) ? payload.reason_codes : [],
    evidence_refs: Array.isArray(payload.evidence_refs) ? payload.evidence_refs : [],
    rule_hit: Array.isArray(payload.rule_hit) ? payload.rule_hit : [],
    confidence: payload.confidence ?? null,
    evidence_basis: payload.evidence_basis ?? null,
    model_version: payload.model_version ?? null,
    title: payload.title ?? null,
    summary: payload.summary ?? null,
    suggested_action: payload.suggested_action ?? null,
    skill_trace: payload.skill_trace ?? null,
    explain: normalizedExplain,
  };
}

function msLabel(tsMs: number | null | undefined): string {
  if (!Number.isFinite(Number(tsMs))) return "-";
  const delta = Date.now() - Number(tsMs);
  if (delta < 60_000) return "刚刚";
  if (delta < 3_600_000) return `${Math.max(1, Math.floor(delta / 60_000))} 分钟前`;
  if (delta < 86_400_000) return `${Math.max(1, Math.floor(delta / 3_600_000))} 小时前`;
  return `${Math.max(1, Math.floor(delta / 86_400_000))} 天前`;
}

function statusTone(code: string): "success" | "info" | "warning" | "danger" {
  const c = String(code ?? "").toUpperCase();
  if (["APPROVED", "ACKED", "EXECUTED", "COMPLETED", "SUCCESS", "RECEIPTED"].includes(c)) return "success";
  if (["DISPATCHED", "PLANNED", "IN_APPROVAL"].includes(c)) return "info";
  if (["PENDING", "PROPOSED"].includes(c)) return "warning";
  return "warning";
}

function recommendationStatusLabel(code: string): string {
  const c = String(code ?? "").toUpperCase();
  if (c === "DISPATCHED") return "已下发作业执行";
  if (c === "ACKED") return "已确认";
  if (c === "APPROVED") return "已批准";
  if (c === "EXECUTED") return "已回执";
  if (c === "PENDING") return "待回执";
  if (c === "PROPOSED") return "待提交审批";
  return c || "待处理";
}

function toProgress(chain: { approval_request_id: string | null; operation_plan_id: string | null; act_task_id: string | null; receipt_fact_id: string | null; latest_status: string | null }, statusCode: string) {
  return {
    current_step: recommendationStatusLabel(statusCode),
    steps: [
      { key: "recommendation", label: "建议", done: true },
      { key: "approval", label: "审批", done: Boolean(chain.approval_request_id) },
      { key: "plan", label: "作业计划", done: Boolean(chain.operation_plan_id) },
      { key: "execution", label: "作业执行", done: Boolean(chain.act_task_id) },
      { key: "receipt", label: "执行回执", done: Boolean(chain.receipt_fact_id) }
    ]
  };
}

function toAoActActionType(rec: any): { ok: true; actionType: string } | { ok: false; error: string } {
  const recommendationType = String(rec?.recommendation_type ?? "").trim();
  const recommendationActionType = String(rec?.suggested_action?.action_type ?? "").trim();

  if (!recommendationType) {
    return { ok: false, error: "MISSING_RECOMMENDATION_TYPE" };
  }
  if (!recommendationActionType) {
    return { ok: false, error: "MISSING_RECOMMENDATION_ACTION_TYPE" };
  }

  if (recommendationType === "irrigation_recommendation_v1") {
    const mappedIrrigationAction = mapRecommendationActionToControlPlane(recommendationActionType);
    if (!mappedIrrigationAction) {
      return { ok: false, error: "UNSUPPORTED_RECOMMENDATION_ACTION_TYPE" };
    }
    return { ok: true, actionType: mappedIrrigationAction };
  }

  if (recommendationType === "crop_health_alert_v1") {
    const normalizedCropHealthAction = recommendationActionType.toLowerCase();
    if (!["crop.health.alert", "inspection.start"].includes(normalizedCropHealthAction)) {
      return { ok: false, error: "UNSUPPORTED_RECOMMENDATION_ACTION_TYPE" };
    }
    return { ok: true, actionType: "SPRAY" };
  }

  return { ok: false, error: "UNSUPPORTED_RECOMMENDATION_TYPE" };
}

function toAoActTarget(rec: any): { kind: "field"; ref: string } {
  const fieldId = String(rec?.field_id ?? "").trim();
  if (fieldId) return { kind: "field", ref: fieldId };
  return { kind: "field", ref: "field_unknown" };
}

function toPrimitiveParameters(input: any): Record<string, number | boolean | string> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const out: Record<string, number | boolean | string> = {};
  for (const [k, v] of Object.entries(input)) {
    if (typeof k !== "string" || !k.trim()) continue;
    if (typeof v === "number" || typeof v === "boolean" || typeof v === "string") {
      out[k] = v;
    }
  }
  return out;
}

function toAoActParameterSchema(parameters: Record<string, number | boolean | string>): { keys: Array<{ name: string; type: "number" | "boolean" | "enum"; enum?: string[] }> } {
  const keys = Object.keys(parameters).sort().map((name) => {
    const value = parameters[name];
    if (typeof value === "number") return { name, type: "number" as const };
    if (typeof value === "boolean") return { name, type: "boolean" as const };
    return { name, type: "enum" as const, enum: [String(value)] };
  });
  return { keys: keys.length > 0 ? keys : [{ name: "noop", type: "boolean" as const }] };
}

function recommendationFormalTriggerEligibleForApproval(payload: any): boolean {
  const signals = payload?.data_sources?.customer_facing?.stage1_formal_trigger_signals_v1
    ?? payload?.stage1_action_trigger_input?.formal_trigger_signals
    ?? null;
  if (!signals || typeof signals !== "object") return false;
  return isFormalStage1TriggerEligible({
    irrigation_effectiveness: (signals as any).irrigation_effectiveness,
    leak_risk: (signals as any).leak_risk,
  });
}

async function loadApprovedApprovalRequestForReceiptV1(pool: Pool, tenant: TenantTriple, scope: { field_id: string; zone_id: string | null; request_id: string }): Promise<any | null> {
  const res = await pool.query(
    `SELECT fact_id, occurred_at, record_json
     FROM facts
     WHERE (record_json::jsonb->>'type') = 'approval_request_v1'
       AND (record_json::jsonb#>>'{payload,tenant_id}') = $1
       AND (record_json::jsonb#>>'{payload,project_id}') = $2
       AND (record_json::jsonb#>>'{payload,group_id}') = $3
       AND (record_json::jsonb#>>'{payload,field_id}') = $4
       AND COALESCE(record_json::jsonb#>>'{payload,zone_id}','') = COALESCE($5,'')
       AND (record_json::jsonb#>>'{payload,request_id}') = $6
       AND (record_json::jsonb#>>'{payload,status}') = 'APPROVED'
     ORDER BY occurred_at DESC, fact_id DESC
     LIMIT 1`,
    [tenant.tenant_id, tenant.project_id, tenant.group_id, scope.field_id, scope.zone_id, scope.request_id]
  );
  if (!res.rows?.length) return null;
  return { fact_id: String(res.rows[0].fact_id), occurred_at: String(res.rows[0].occurred_at), record_json: parseJsonMaybe(res.rows[0].record_json) ?? res.rows[0].record_json };
}

export function registerDecisionEngineV1Routes(app: FastifyInstance, pool: Pool): void {

  app.post("/api/v1/actions/receipt/from-task", async (req, reply) => {
    const auth = requireAoActScopeV0(req, reply, "action.receipt.submit");
    if (!auth) return reply;
    if (!["executor", "operator"].includes(String(auth.role))) {
      return reply.status(403).send({ ok: false, error: "AUTH_ROLE_SCOPE_DENIED" });
    }
    const body: any = req.body ?? {};
    const tenant: TenantTriple = { tenant_id: String(body.tenant_id ?? ""), project_id: String(body.project_id ?? ""), group_id: String(body.group_id ?? "") };
    if (!requireTenantMatchOr404(auth, tenant, reply)) return reply;
    const field_id = String(body.field_id ?? "").trim();
    const zone_id = body.zone_id == null ? null : String(body.zone_id).trim();
    const operation_plan_id = String(body.operation_plan_id ?? "").trim();
    const act_task_id = String(body.act_task_id ?? "").trim();
    const executor_id = body.executor_id ?? {};
    const executionPrincipal = canonicalDecisionReceiptExecutorV1(auth);
    const meta = body.meta ?? {};
    const idempotency_key = String(meta.idempotency_key ?? "").trim();
    const command_id = String(meta.command_id ?? "").trim();
    const reject = (status: string, code = 400, extra: any = {}) => reply.status(code).send({ ok: false, status, error: status, ...extra });
    if (!field_id || !operation_plan_id || !act_task_id) return reject("REJECTED_INVALID_INPUT");
    if (!idempotency_key || command_id !== act_task_id || meta.source !== "AO_ACT_TASK_V0") return reject("REJECTED_INVALID_INPUT");
    if (!["human", "script", "device"].includes(String(executor_id.kind)) || !String(executor_id.id ?? "").trim() || !String(executor_id.namespace ?? "").trim()) return reject("REJECTED_INVALID_INPUT");
    if (String(executor_id.id ?? "").trim() !== executionPrincipal.id) return reply.status(403).send({ ok: false, error: "EXECUTOR_IDENTITY_MISMATCH" });
    if (!body.execution_time || !Number.isFinite(Number(body.execution_time.start_ts)) || !Number.isFinite(Number(body.execution_time.end_ts)) || Number(body.execution_time.start_ts) > Number(body.execution_time.end_ts)) return reject("REJECTED_INVALID_INPUT");
    if (!Array.isArray(body.evidence_refs) || body.evidence_refs.length < 1) return reject("REJECTED_INVALID_INPUT");
    if (!Array.isArray(body.logs_refs) || body.logs_refs.length < 1) return reject("REJECTED_INVALID_INPUT");
    if (!body.constraint_check || (body.constraint_check.violated === false && Array.isArray(body.constraint_check.violations) && body.constraint_check.violations.length !== 0)) return reject("REJECTED_INVALID_INPUT");
    if (!["executed", "not_executed"].includes(String(body.status))) return reject("REJECTED_INVALID_INPUT");
    if (!body.execution_coverage || !["area", "path", "field"].includes(String(body.execution_coverage.kind)) || !String(body.execution_coverage.ref ?? "").trim()) return reject("REJECTED_INVALID_INPUT");
    const observed = body.observed_parameters ?? {};
    if (!observed || Array.isArray(observed) || typeof observed !== "object") return reject("REJECTED_INVALID_INPUT");
    for (const v of Object.values(observed)) if (!["number", "boolean", "string"].includes(typeof v)) return reject("REJECTED_INVALID_INPUT");
    const devices = Array.isArray(body.device_refs) ? body.device_refs : [];
    for (const d of devices) if (d?.kind !== "device_ref_fact" || !String(d?.ref ?? "").trim()) return reject("REJECTED_INVALID_INPUT");

    const dup = await pool.query(`SELECT fact_id FROM facts WHERE (record_json::jsonb->>'type')='executor_ao_act_receipt_submission_v1' AND (record_json::jsonb#>>'{payload,tenant_id}')=$1 AND (record_json::jsonb#>>'{payload,project_id}')=$2 AND (record_json::jsonb#>>'{payload,group_id}')=$3 AND (record_json::jsonb#>>'{payload,act_task_id}')=$4 AND (record_json::jsonb#>>'{payload,executor_id,kind}')=$5 AND (record_json::jsonb#>>'{payload,executor_id,id}')=$6 AND (record_json::jsonb#>>'{payload,executor_id,namespace}')=$7 AND (record_json::jsonb#>>'{payload,idempotency_key}')=$8 LIMIT 1`, [tenant.tenant_id, tenant.project_id, tenant.group_id, act_task_id, executionPrincipal.kind, executionPrincipal.id, executionPrincipal.namespace, idempotency_key]);
    if (dup.rows.length) return reject("REJECTED_DUPLICATE", 409, { duplicate: true });

    const taskFact = await loadTaskFactByTaskId(pool, tenant, act_task_id);
    if (!taskFact) return reject("REJECTED_TASK_NOT_FOUND", 404);
    const task = taskFact.record_json?.payload ?? {};
    const taskEligibilityError = validateH41TaskEligibilityV1({ task, tenant_id: tenant.tenant_id, project_id: tenant.project_id, group_id: tenant.group_id, field_id, zone_id, operation_plan_id, act_task_id });
    if (taskFact.record_json?.type !== "ao_act_task_v0" || taskEligibilityError === "REJECTED_TASK_NOT_FROM_OPERATION_PLAN") return reject("REJECTED_TASK_NOT_FROM_OPERATION_PLAN", 409);
    if (taskEligibilityError === "REJECTED_SCOPE_MISMATCH") return reject("REJECTED_SCOPE_MISMATCH", 409);
    const approvalRequestId = String(task.approval_request_id ?? "").trim();
    const approvalFact = await loadApprovedApprovalRequestForReceiptV1(pool, tenant, { field_id, zone_id, request_id: approvalRequestId });
    const approvalError = validateH41ApprovalRequestTransitionV1({ approvalRequestTransition: approvalFact?.record_json ?? null, task, tenant_id: tenant.tenant_id, project_id: tenant.project_id, group_id: tenant.group_id, field_id, zone_id });
    if (approvalError === "REJECTED_APPROVAL_REQUEST_NOT_FOUND") return reject("REJECTED_APPROVAL_REQUEST_NOT_FOUND", 404);
    if (approvalError === "REJECTED_SCOPE_MISMATCH") return reject("REJECTED_SCOPE_MISMATCH", 409);
    if (approvalError) return reject("REJECTED_APPROVAL_REQUEST_NOT_APPROVED", 409);
    const observedParametersError = validateH41ObservedParametersV1({
      schema: task.parameter_schema,
      observed_parameters: observed,
    });
    if (observedParametersError) return reject(observedParametersError);

    const idx = await pool.query(
      `SELECT *
       FROM public.operation_plan_index_v1
       WHERE tenant_id=$1
         AND project_id=$2
         AND group_id=$3
         AND field_id=$4
         AND COALESCE(zone_id,'')=COALESCE($5,'')
         AND operation_plan_id=$6
       LIMIT 1`,
      [tenant.tenant_id, tenant.project_id, tenant.group_id, field_id, zone_id, operation_plan_id],
    );
    if (!idx.rows.length) return reject("REJECTED_OPERATION_PLAN_NOT_FOUND", 404);
    const indexRow = idx.rows[0];
    if (String(indexRow.act_task_id ?? "") !== act_task_id) return reject("REJECTED_OPERATION_PLAN_TASK_MISMATCH", 409);
    if (String(indexRow.receipt_fact_id ?? "").trim()) return reject("REJECTED_RECEIPT_ALREADY_CREATED", 409);

    const created_at_ts = Date.now();
    const created_at = new Date(created_at_ts).toISOString();
    const built = buildAoActReceiptFromTaskV1({
      tenant_id: tenant.tenant_id,
      project_id: tenant.project_id,
      group_id: tenant.group_id,
      field_id,
      zone_id,
      operation_plan_id,
      act_task_id,
      aoActTask: task,
      aoActTaskFactId: taskFact.fact_id,
      approvalRequestTransition: approvalFact?.record_json ?? null,
      approvalRequestFactId: approvalFact?.fact_id ?? null,
      operationPlanIndexRecord: indexRow,
      executor_id: executionPrincipal,
      execution_time: {
        start_ts: Number(body.execution_time.start_ts),
        end_ts: Number(body.execution_time.end_ts),
      },
      execution_coverage: body.execution_coverage,
      resource_usage: body.resource_usage ?? {
        fuel_l: null,
        electric_kwh: null,
        water_l: null,
        chemical_ml: null,
      },
      evidence_refs: body.evidence_refs,
      logs_refs: body.logs_refs,
      status: body.status,
      constraint_check: body.constraint_check,
      observed_parameters: observed,
      device_refs: devices,
      idempotency_key,
      command_id,
      submission_id: `sub_${randomUUID().replace(/-/g, "")}`,
      ao_act_receipt_id: `receipt_${randomUUID().replace(/-/g, "")}`,
      created_at,
      created_at_ts,
    });
    if (!built.receipt || built.submission.status !== "AO_ACT_RECEIPT_RECORDED") {
      return reject(String(built.submission.status), 409);
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const receiptFactId = randomUUID();
      const updateResult = await client.query("UPDATE public.operation_plan_index_v1 SET receipt_fact_id=$1, source_fact_id=$1, updated_ts=$2, updated_at=now() WHERE operation_plan_id=$3 AND tenant_id=$4 AND project_id=$5 AND group_id=$6 AND act_task_id=$7 AND receipt_fact_id IS NULL", [receiptFactId, created_at_ts, operation_plan_id, tenant.tenant_id, tenant.project_id, tenant.group_id, act_task_id]);
      if (updateResult.rowCount !== 1) throw new Error("H41_RECEIPT_INDEX_UPDATE_CONFLICT");
      await client.query("INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)", [receiptFactId, "api/v1/actions/receipt/from-task", { type: "ao_act_receipt_v1", payload: built.receipt }]);
      const submissionFactId = randomUUID();
      const submission = { ...built.submission, ao_act_receipt_fact_id: receiptFactId };
      await client.query("INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1, NOW(), $2, $3::jsonb)", [submissionFactId, "api/v1/actions/receipt/from-task", { type: "executor_ao_act_receipt_submission_v1", payload: submission }]);
      await client.query("COMMIT");
      return reply.send({
        ok: true,
        status: "AO_ACT_RECEIPT_RECORDED",
        fact_id: receiptFactId,
        receipt_fact_id: receiptFactId,
        submission_fact_id: submissionFactId,
        receipt_created: true,
        as_executed_created: false,
        acceptance_created: false,
        operation_plan_transition_created: false,
        roi_created: false,
        field_memory_created: false,
        no_acceptance_created: true,
        no_effect_judgement: true,
        receipt: built.receipt,
      });
    } catch (e) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw e;
    } finally {
      client.release();
    }
  });

  app.addHook("onReady", async () => {
    await ensureRulePerformanceTable(pool);
    await ensureDerivedSensingStateProjectionV1(pool);
  });

  app.get("/api/v1/agronomy/rule-performance", async (req, reply) => {
    const auth = requireAoActAnyScopeV0(req, reply, ["recommendation.read", "ao_act.index.read"]);
    if (!auth) return;
    const q: any = (req as any).query ?? {};
    const tenant: TenantTriple = {
      tenant_id: String(q.tenant_id ?? auth.tenant_id),
      project_id: String(q.project_id ?? auth.project_id),
      group_id: String(q.group_id ?? auth.group_id)
    };
    if (!requireTenantMatchOr404(auth, tenant, reply)) return;
    const limit = Math.max(1, Math.min(Number(q.limit ?? 200) || 200, 500));
    const items = await listRulePerformance({ pool, limit });
    return reply.send({ ok: true, items });
  });

  app.get("/api/v1/agronomy/rule-performance/:rule_id", async (req, reply) => {
    const auth = requireAoActAnyScopeV0(req, reply, ["recommendation.read", "ao_act.index.read"]);
    if (!auth) return;
    const q: any = (req as any).query ?? {};
    const p: any = (req as any).params ?? {};
    const tenant: TenantTriple = {
      tenant_id: String(q.tenant_id ?? auth.tenant_id),
      project_id: String(q.project_id ?? auth.project_id),
      group_id: String(q.group_id ?? auth.group_id)
    };
    if (!requireTenantMatchOr404(auth, tenant, reply)) return;
    const ruleId = String(p.rule_id ?? "").trim();
    if (!ruleId) return badRequest(reply, "MISSING_RULE_ID");
    const items = await listRulePerformance({ pool, ruleId, limit: 500 });
    return reply.send({ ok: true, items });
  });

  app.get("/api/v1/agronomy/recommendations", async (req, reply) => {
    const auth = requireAoActAnyScopeV0(req, reply, ["recommendation.read", "ao_act.index.read"]);
    if (!auth) return;
    const q: any = (req as any).query ?? {};
    const tenant: TenantTriple = {
      tenant_id: String(q.tenant_id ?? auth.tenant_id),
      project_id: String(q.project_id ?? auth.project_id),
      group_id: String(q.group_id ?? auth.group_id)
    };
    if (!requireTenantMatchOr404(auth, tenant, reply)) return;
    const fieldId = String(q.field_id ?? "").trim();
    const limit = Math.max(1, Math.min(Number(q.limit ?? 50) || 50, 200));
    const rows = await loadRecommendations(pool, tenant, limit, fieldId);
    const items = await Promise.all(rows.map(async (row) => {
      const item = normalizeRecommendationOutput(row, await loadRecommendationChainById(pool, String(row?.record_json?.payload?.recommendation_id ?? ""), tenant));
      const field_id = String(item?.field_id ?? "").trim();
      const latest_states = field_id
        ? await getLatestDerivedSensingStatesByFieldV1(pool, { ...tenant, field_id })
        : [];
      return { ...item, latest_derived_sensing_states: latest_states };
    }));
    return reply.send({ ok: true, items, count: rows.length });
  });

  app.get("/api/v1/agronomy/recommendations/:recommendation_id", async (req, reply) => {
    const auth = requireAoActAnyScopeV0(req, reply, ["recommendation.read", "ao_act.index.read"]);
    if (!auth) return;
    const q: any = (req as any).query ?? {};
    const p: any = (req as any).params ?? {};
    const tenant: TenantTriple = {
      tenant_id: String(q.tenant_id ?? auth.tenant_id),
      project_id: String(q.project_id ?? auth.project_id),
      group_id: String(q.group_id ?? auth.group_id)
    };
    if (!requireTenantMatchOr404(auth, tenant, reply)) return;
    const recommendation_id = String(p.recommendation_id ?? "").trim();
    if (!recommendation_id) return badRequest(reply, "MISSING_RECOMMENDATION_ID");
    const row = await loadRecommendationById(pool, recommendation_id, tenant);
    if (!row) return reply.status(404).send({ ok: false, error: "RECOMMENDATION_NOT_FOUND" });
    const chain = await loadRecommendationChainById(pool, recommendation_id, tenant);
    const item = normalizeRecommendationOutput(row, chain);
    const {
      internal_debug_explain: _internalDebugExplainIgnored,
      data_sources: _dataSourcesIgnored,
      ...safeItem
    } = (item ?? {}) as Record<string, any>;
    const field_id = String(item?.field_id ?? "").trim();
    const latest_states = field_id
      ? await getLatestDerivedSensingStatesByFieldV1(pool, { ...tenant, field_id })
      : [];
    return reply.send({ ok: true, item: { ...safeItem, latest_derived_sensing_states: latest_states } });
  });

  app.get("/api/v1/agronomy/recommendations/control-plane", async (req, reply) => {
    const auth = requireAoActAnyScopeV0(req, reply, ["recommendation.read", "ao_act.index.read"]);
    if (!auth) return;
    const q: any = (req as any).query ?? {};
    const tenant: TenantTriple = {
      tenant_id: String(q.tenant_id ?? auth.tenant_id),
      project_id: String(q.project_id ?? auth.project_id),
      group_id: String(q.group_id ?? auth.group_id)
    };
    if (!requireTenantMatchOr404(auth, tenant, reply)) return;
    const fieldId = String(q.field_id ?? "").trim();
    const limit = Math.max(1, Math.min(Number(q.limit ?? 50) || 50, 200));
    const fieldIdFilter = String(q.field_id ?? "").trim();
    const rows = await loadRecommendations(pool, tenant, limit);
    const normalizedAll = await Promise.all(rows.map(async (row) => {
      const item = normalizeRecommendationOutput(row, await loadRecommendationChainById(pool, String(row?.record_json?.payload?.recommendation_id ?? ""), tenant));
      const statusCode = String(item.latest_status ?? item.status ?? "PENDING").toUpperCase();
      return {
        recommendation_id: item.recommendation_id,
        title: item.title || (item.recommendation_type === "irrigation_recommendation_v1"
          ? `${toCustomerFacingActionLabel(String(item?.suggested_action?.action_type ?? ""))}建议`
          : "作物健康建议"),
        status: {
          code: statusCode,
          label: recommendationStatusLabel(statusCode),
          tone: statusTone(statusCode)
        },
        progress: toProgress(item, statusCode),
        field: {
          field_id: item.field_id,
          field_name: item.field_id
        },
        program: {
          program_id: null,
          program_title: null
        },
        evidence_count: Array.isArray(item.evidence_refs) ? item.evidence_refs.length : 0,
        rule_count: Array.isArray(item.rule_hit) ? item.rule_hit.length : 0,
        confidence: item.confidence ?? null,
        pending: !item.receipt_fact_id,
        reason_summary: item?.suggested_action?.summary || "建议已生成，等待链路执行。",
        updated_ts_ms: Date.parse(String(item.occurred_at ?? "")) || Date.now(),
        updated_at_label: msLabel(Date.parse(String(item.occurred_at ?? "")) || Date.now()),
        linked_refs: {
          approval_request_id: item.approval_request_id,
          operation_plan_id: item.operation_plan_id,
          act_task_id: item.act_task_id,
          receipt_fact_id: item.receipt_fact_id
        }
      };
    }));
    const normalized = fieldIdFilter
      ? normalizedAll.filter((item) => String(item?.field?.field_id ?? "").trim() === fieldIdFilter)
      : normalizedAll;

    const summary = {
      total: normalized.length,
      pending: normalized.filter((x) => x.pending).length,
      in_approval: normalized.filter((x) => x.linked_refs.approval_request_id && !x.linked_refs.receipt_fact_id).length,
      receipted: normalized.filter((x) => x.linked_refs.receipt_fact_id).length
    };
    return reply.send({ ok: true, summary, items: normalized });
  });

  app.get("/api/v1/agronomy/recommendations/:recommendation_id/control-plane", async (req, reply) => {
    const auth = requireAoActAnyScopeV0(req, reply, ["recommendation.read", "ao_act.index.read"]);
    if (!auth) return;
    const q: any = (req as any).query ?? {};
    const p: any = (req as any).params ?? {};
    const tenant: TenantTriple = {
      tenant_id: String(q.tenant_id ?? auth.tenant_id),
      project_id: String(q.project_id ?? auth.project_id),
      group_id: String(q.group_id ?? auth.group_id)
    };
    if (!requireTenantMatchOr404(auth, tenant, reply)) return;
    const recommendation_id = String(p.recommendation_id ?? "").trim();
    if (!recommendation_id) return badRequest(reply, "MISSING_RECOMMENDATION_ID");
    const row = await loadRecommendationById(pool, recommendation_id, tenant);
    if (!row) return reply.status(404).send({ ok: false, error: "RECOMMENDATION_NOT_FOUND" });
    const chain = await loadRecommendationChainById(pool, recommendation_id, tenant);
    const item = normalizeRecommendationOutput(row, chain);
    const {
      internal_debug_explain: _internalDebugExplainIgnored,
      data_sources: _dataSourcesIgnored,
      ...safeItem
    } = (item ?? {}) as Record<string, any>;
    const updatedTs = Date.parse(String(item.occurred_at ?? "")) || Date.now();
    const statusCode = String(safeItem.latest_status ?? safeItem.status ?? "PENDING").toUpperCase();
    return reply.send({
      ok: true,
      item: {
        recommendation: {
          recommendation_id: safeItem.recommendation_id,
          title: safeItem.title || (safeItem.recommendation_type === "irrigation_recommendation_v1"
            ? `${toCustomerFacingActionLabel(String(safeItem?.suggested_action?.action_type ?? ""))}建议`
            : "作物健康建议"),
          subtitle: safeItem?.suggested_action?.summary || "建议已生成，待执行链路推进。",
          status: { code: statusCode, label: recommendationStatusLabel(statusCode), tone: statusTone(statusCode) },
          type: {
            code: safeItem.recommendation_type,
            label: safeItem.recommendation_type === "irrigation_recommendation_v1"
              ? `${toCustomerFacingActionLabel(String(safeItem?.suggested_action?.action_type ?? ""))}建议`
              : "作物健康建议"
          },
          updated_ts_ms: updatedTs,
          updated_at_label: msLabel(updatedTs)
        },
        summary: {
          confidence: safeItem.confidence ?? null,
          rule_count: Array.isArray(safeItem.rule_hit) ? safeItem.rule_hit.length : 0,
          evidence_count: Array.isArray(safeItem.evidence_refs) ? safeItem.evidence_refs.length : 0,
          processing_status: { code: statusCode, label: recommendationStatusLabel(statusCode), tone: statusTone(statusCode) }
        },
        explain: safeItem.explain ?? null,
        reasoning: {
          trigger_reason: safeItem?.suggested_action?.summary || "建议由规则与证据触发。",
          rule_hits: (Array.isArray(safeItem.rule_hit) ? safeItem.rule_hit : []).map((rule: any) => ({
            rule_id: rule.rule_id,
            label: String(rule.rule_id || "规则"),
            matched: Boolean(rule.matched),
            summary: `阈值 ${rule.threshold ?? "-"}，实际 ${rule.actual ?? "-"}。`
          })),
          evidence_refs: (Array.isArray(safeItem.evidence_refs) ? safeItem.evidence_refs : []).map((ref: string) => ({ kind: "evidence", label: ref, value: ref }))
        },
        suggested_action: {
          title: "建议动作",
          summary: safeItem?.suggested_action?.summary || "-",
          parameters: safeItem?.suggested_action?.parameters || {}
        },
        pipeline: {
          approval: { request_id: safeItem.approval_request_id, status: { code: safeItem.approval_request_id ? "APPROVED" : "PENDING", label: safeItem.approval_request_id ? "已批准" : "待审批", tone: safeItem.approval_request_id ? "success" : "warning" } },
          operation_plan: { operation_plan_id: safeItem.operation_plan_id, status: { code: safeItem.operation_plan_id ? "ACKED" : "PENDING", label: safeItem.operation_plan_id ? "已确认" : "待生成", tone: safeItem.operation_plan_id ? "info" : "warning" } },
          execution: { act_task_id: safeItem.act_task_id, status: { code: safeItem.act_task_id ? "DISPATCHED" : "PENDING", label: safeItem.act_task_id ? "已下发" : "待下发", tone: safeItem.act_task_id ? "info" : "warning" } },
          receipt: { receipt_fact_id: safeItem.receipt_fact_id, status: { code: safeItem.receipt_fact_id ? "EXECUTED" : "PENDING", label: safeItem.receipt_fact_id ? "已回执" : "待回执", tone: safeItem.receipt_fact_id ? "success" : "warning" } }
        },
        technical_details: {
          recommendation_id: safeItem.recommendation_id,
          approval_request_id: safeItem.approval_request_id,
          operation_plan_id: safeItem.operation_plan_id,
          act_task_id: safeItem.act_task_id,
          raw_type: safeItem.recommendation_type,
          raw_status: safeItem.latest_status ?? safeItem.status
        }
      }
    });
  });

  app.post("/api/v1/recommendations/generate", async (req, reply) => {
    const auth = requireAoActScopeV0(req, reply, "recommendation.write");
    if (!auth) return reply;
    const body: any = req.body ?? {};
    const tenant: TenantTriple = {
      tenant_id: String(body.tenant_id ?? auth.tenant_id),
      project_id: String(body.project_id ?? auth.project_id),
      group_id: String(body.group_id ?? auth.group_id)
    };
    if (!requireTenantMatchOr404(auth, tenant, reply)) return;
    const requestedDeviceId = String(body.device_id ?? "").trim();
    if (!requestedDeviceId) return badRequest(reply, "MISSING_DEVICE_ID");
    const derivedFieldId = String(body.field_id ?? "").trim();
    if (!derivedFieldId) return badRequest(reply, "MISSING_FIELD_ID");
    const refreshedReadModels = await refreshFieldReadModelsWithObservabilityV1(pool, {
      tenant_id: tenant.tenant_id,
      project_id: tenant.project_id,
      group_id: tenant.group_id,
      field_id: derivedFieldId
    });
    const stage1Summary = refreshedReadModels.sensing_summary_stage1.payload;
    if (!stage1Summary || typeof stage1Summary !== "object") {
      return badRequest(reply, "FORMAL_STAGE1_TRIGGER_NOT_ELIGIBLE");
    }
    assertFormalTriggerInputLayer("stage1_sensing_summary_v1");
    assertNoForbiddenTriggerFields(stage1Summary);
    const normalizedStage1RecommendationInput = normalizeStage1RecommendationInput(stage1Summary);
    const formalTriggerSignals = deriveFormalTriggerSignalsFromStage1Summary(stage1Summary);
    if (!isFormalStage1TriggerEligible(formalTriggerSignals)) {
      return badRequest(reply, "FORMAL_STAGE1_TRIGGER_NOT_ELIGIBLE");
    }
    const fertilityState = refreshedReadModels.fertility_state.payload;
    const sensingOverview = refreshedReadModels.sensing_overview.payload;
    const latestDerivedStates = await getLatestDerivedSensingStatesByFieldV1(pool, {
      tenant_id: tenant.tenant_id,
      project_id: tenant.project_id,
      group_id: tenant.group_id,
      field_id: derivedFieldId
    });
    if (!sensingOverview) return badRequest(reply, "FIELD_SENSING_OVERVIEW_NOT_FOUND");
    const snapshot_id = `rm_${tenant.tenant_id}_${derivedFieldId}_${sensingOverview.updated_ts_ms ?? Date.now()}`;

    if (!fertilityState || String(fertilityState.fertility_level ?? "").trim() === "") {
      req.log.warn({
        tenant_id: tenant.tenant_id,
        project_id: tenant.project_id,
        group_id: tenant.group_id,
        field_id: derivedFieldId
      }, "[recommendations.generate] missing field_fertility_state_v1; precheck downgraded to neutral constraints");
    }
    const enableRecommendationPrecheck = isFeatureEnabled("GEOX_ENABLE_RECOMMENDATION_PRECHECK_V1", true);
    const hardRuleInput: HardRuleConstraintInputV1 = enableRecommendationPrecheck
      ? {
          ...deriveFertilityPrecheckConstraintsV1({
            fertilityState: fertilityState ?? {},
            baseConstraints: {
              moisture_constraint: null,
              salinity_risk: null,
            }
          }),
          source: "field_fertility_state_v1"
        }
      : {
          moisture_constraint: null,
          salinity_risk: null,
          source: "field_fertility_state_v1"
        };
    const latestWeatherForecast = await getLatestWeatherForecastIndexV1(pool, tenant, derivedFieldId).catch(() => null);

    let recommendations = buildRecommendationsFromStage1Summary(
      body,
      stage1Summary,
      snapshot_id,
      {
        sensingOverview: sensingOverview ?? null,
        fertilityState: fertilityState ?? null,
        weatherForecast: latestWeatherForecast
          ? {
              forecast_id: latestWeatherForecast.forecast_id ?? null,
              source_fact_id: latestWeatherForecast.source_fact_id ?? null,
              rainfall_forecast_mm_72h: Number.isFinite(Number(latestWeatherForecast.rainfall_forecast_mm_72h))
                ? Number(latestWeatherForecast.rainfall_forecast_mm_72h)
                : null,
              et0_mm_72h: Number.isFinite(Number(latestWeatherForecast.et0_mm_72h))
                ? Number(latestWeatherForecast.et0_mm_72h)
                : null,
            }
          : null,
      },
      hardRuleInput
    );
    if (recommendations.length === 0) {
      return badRequest(reply, "NO_RECOMMENDATION_TRIGGERED");
    }
    const cropCode = String(body.crop_code ?? "").trim();
    const matchedRuleIds = Array.from(new Set(
      recommendations.flatMap((x) => (Array.isArray(x.rule_hit) ? x.rule_hit : []))
        .filter((x: any) => Boolean(x?.matched))
        .map((x: any) => String(x?.rule_id ?? "").trim())
        .filter(Boolean)
    ));
    const ruleScoreMap = cropCode ? await loadRuleScores(pool, cropCode, matchedRuleIds) : new Map<string, RulePerformanceStats>();
    recommendations.forEach((rec) => {
      const perfScore = recommendationRulePerformanceScore(rec, ruleScoreMap);
      const payloadStats = recommendationRuleScoreAndConfidence(rec, ruleScoreMap);
      rec.rule_performance_score = perfScore;
      rec.rule_score = payloadStats.rule_score;
      rec.rule_confidence = payloadStats.rule_confidence;
      rec.rank_score = Number((Number(rec.confidence ?? 0) * (1 + perfScore)).toFixed(6));
      rec.explain = buildRecommendationExplainV1({
        recommendation: rec,
        stage1Summary,
      });
      rec.internal_debug_explain = buildRecommendationInternalDebugExplainV1({
        recommendation: rec,
        sensingOverview,
        fertilityState: fertilityState ?? null,
        derivedSensingStates: latestDerivedStates
      });
    });
    recommendations.sort((a, b) => Number(b.rank_score ?? 0) - Number(a.rank_score ?? 0));

    const fact_ids: string[] = [];
    const resolvedRecommendations: RecommendationV1[] = [];
    for (const rec of recommendations) {
      const resolvedProgramId = await resolveProgramIdForRecommendation(pool, tenant, rec);
      const trace_id =
        String(rec?.skill_trace?.trace_id ?? "").trim()
        || `trace_${randomUUID().replace(/-/g, "")}`;
      const recommendationPayload = {
        ...rec,
        program_id: resolvedProgramId,
        trace_id,
        skill_trace: {
          skill_id: String(rec?.skill_trace?.skill_id ?? "agronomy_rule"),
          skill_version: rec?.skill_trace?.skill_version,
          trace_id,
          inputs: rec?.skill_trace?.inputs ?? {},
          outputs: rec?.skill_trace?.outputs ?? {},
          confidence: rec?.skill_trace?.confidence ?? { level: "LOW", basis: "assumed", reasons: ["auto_generated_trace_confidence"] },
          evidence_refs: Array.isArray(rec?.skill_trace?.evidence_refs) ? rec.skill_trace.evidence_refs : [],
        },
      };
      const chainValidation = validateRecommendationMainChainFields(recommendationPayload);
      const matchedRuleHit = (Array.isArray(recommendationPayload.rule_hit) ? recommendationPayload.rule_hit : [])
        .find((item) => Boolean(item?.matched) && String(item?.rule_id ?? "").trim().length > 0);
      const primaryRuleId = String(matchedRuleHit?.rule_id ?? recommendationPayload.rule_id ?? "").trim();
      const primaryRule = mapRuleToSkill(primaryRuleId);
      const recommendationInputDigest = digestJson({
        tenant_id: tenant.tenant_id,
        project_id: tenant.project_id,
        group_id: tenant.group_id,
        field_id: recommendationPayload.field_id,
        operation_plan_id: null,
        recommendation_id: recommendationPayload.recommendation_id,
        rule_id: primaryRuleId,
        rule_hit: recommendationPayload.rule_hit,
        data_sources: {
          customer_facing: {
            stage1_sensing_summary_v1: normalizedStage1RecommendationInput,
            stage1_formal_trigger_signals_v1: formalTriggerSignals,
          },
          internal_only: {
            field_sensing_overview_v1: sensingOverview,
            field_fertility_state_v1: fertilityState ?? null,
            image_recognition: body.image_recognition ?? null
          }
        }
      });
      if (!chainValidation.ok) {
        await appendSkillRunFact(pool, {
          tenant_id: tenant.tenant_id,
          project_id: tenant.project_id,
          group_id: tenant.group_id,
          skill_id: primaryRule.skill_id,
          version: primaryRule.version,
          category: "AGRONOMY",
          status: "ACTIVE",
          result_status: matchedRuleHit ? "FAILED" : "SKIPPED",
          trigger_stage: "before_recommendation",
          scope_type: "FIELD",
          rollout_mode: "DIRECT",
          bind_target: recommendationPayload.recommendation_id,
          operation_id: recommendationPayload.recommendation_id,
          recommendation_id: recommendationPayload.recommendation_id,
          operation_plan_id: null,
          field_id: recommendationPayload.field_id,
          device_id: recommendationPayload.device_id,
          input_digest: recommendationInputDigest,
          output_digest: digestJson({
            ok: false,
            chain_validation_error: chainValidation.error,
            field_id: recommendationPayload.field_id,
            operation_plan_id: null,
            recommendation_id: recommendationPayload.recommendation_id,
            rule_id: primaryRuleId,
          }),
          error_code: "RECOMMENDATION_CHAIN_VALIDATION_FAILED",
          duration_ms: 0,
        });
        return badRequest(reply, chainValidation.error);
      }
      const recommendation_input_fact_id = await insertFact(pool, "api/v1/recommendations/generate", {
        type: "decision_recommendation_input_facts_v1",
        payload: {
          tenant_id: tenant.tenant_id,
          project_id: tenant.project_id,
          group_id: tenant.group_id,
          recommendation_id: recommendationPayload.recommendation_id,
          snapshot_id: recommendationPayload.snapshot_id,
          field_id: recommendationPayload.field_id,
          season_id: recommendationPayload.season_id,
          device_id: recommendationPayload.device_id,
          program_id: recommendationPayload.program_id,
          evidence_facts: recommendationEvidenceFacts(sensingOverview, body.image_recognition),
          stage1_action_trigger_input: {
            source_kind: "stage1_sensing_summary_v1",
            formal_trigger_signals: formalTriggerSignals,
            support_only_signals: normalizedStage1RecommendationInput,
          },
          created_ts: Date.now()
        }
      });
      await appendSkillTraceFact(pool, {
        tenant_id: tenant.tenant_id,
        project_id: tenant.project_id,
        group_id: tenant.group_id,
        trace_id,
        skill_run_id: null,
        inputs: recommendationPayload.skill_trace?.inputs ?? {},
        outputs: recommendationPayload.skill_trace?.outputs ?? {},
        confidence: recommendationPayload.skill_trace?.confidence
          ? {
              level: recommendationPayload.skill_trace.confidence.level,
              basis: recommendationPayload.skill_trace.confidence.basis,
              reasons: Array.isArray(recommendationPayload.skill_trace.confidence.reasons) ? recommendationPayload.skill_trace.confidence.reasons : [],
            }
          : { level: "LOW", basis: "assumed", reasons: ["missing_skill_trace_confidence"] },
        evidence_refs: Array.isArray(recommendationPayload.skill_trace?.evidence_refs) ? recommendationPayload.skill_trace.evidence_refs : [],
      });
      const fact_id = await insertFact(pool, "api/v1/recommendations/generate", {
        type: "decision_recommendation_v1",
        payload: {
          tenant_id: tenant.tenant_id,
          project_id: tenant.project_id,
          group_id: tenant.group_id,
          ...recommendationPayload,
          recommendation_input_fact_id,
          data_sources: {
            customer_facing: {
              stage1_sensing_summary_v1: normalizedStage1RecommendationInput,
              stage1_formal_trigger_signals_v1: formalTriggerSignals,
            },
            internal_only: {
              field_sensing_overview_v1: sensingOverview,
              field_fertility_state_v1: fertilityState ?? null,
              image_recognition: body.image_recognition ?? null
            }
          }
        }
      });
      const problemTypeHint = String(recommendationPayload.recommendation_type ?? "").toLowerCase().includes("irrigation")
        ? "IRRIGATION_DEFICIT"
        : "WATER_DEFICIT";
      const evidenceSufficiency = String((stage1Summary as any)?.evidence_sufficiency ?? "").trim().toUpperCase();
      const problemConfidence = Number(recommendationPayload.confidence ?? recommendationPayload.rule_confidence ?? 0.5);
      const supportingEvidenceRefs = [
        `stage1_sensing_summary_v1:${snapshot_id}`,
        `field_sensing_overview_v1:${snapshot_id}`,
        String(recommendation_input_fact_id ?? "").trim() ? `decision_recommendation_input_facts_v1:${recommendation_input_fact_id}` : null,
      ].filter((x): x is string => Boolean(x));
      await insertFact(pool, "api/v1/recommendations/generate", {
        type: "problem_state_v1",
        payload: {
          tenant_id: tenant.tenant_id,
          project_id: tenant.project_id,
          group_id: tenant.group_id,
          field_id: recommendationPayload.field_id,
          season_id: recommendationPayload.season_id,
          crop_code: cropCode || null,
          target: { kind: "field", ref: recommendationPayload.field_id },
          context: {
            field_id: recommendationPayload.field_id,
            stage1_ref: `stage1_sensing_summary_v1:${snapshot_id}`,
            sensing_ref: `field_sensing_overview_v1:${snapshot_id}`,
          },
          problem_type: problemTypeHint,
          severity: Number.isFinite(problemConfidence) ? Number(problemConfidence.toFixed(4)) : 0.5,
          confidence: Number.isFinite(problemConfidence) ? Number(problemConfidence.toFixed(4)) : 0.5,
          evidence_sufficiency: evidenceSufficiency || null,
          source: "recommendation_generate",
          recommendation_id: recommendationPayload.recommendation_id,
          formal_scenario_run_id: String(body?.meta?.formal_scenario_run_id ?? body?.formal_scenario_run_id ?? "").trim() || null,
          stage1_ref: `stage1_sensing_summary_v1:${snapshot_id}`,
          sensing_ref: `field_sensing_overview_v1:${snapshot_id}`,
          supporting_evidence_refs: supportingEvidenceRefs,
          created_ts: Date.now(),
        }
      });

      await appendSkillRunFact(pool, {
        tenant_id: tenant.tenant_id,
        project_id: tenant.project_id,
        group_id: tenant.group_id,
        skill_id: primaryRule.skill_id,
        version: primaryRule.version,
        category: "AGRONOMY",
        status: "ACTIVE",
        result_status: matchedRuleHit ? "SUCCESS" : "SKIPPED",
        trigger_stage: "before_recommendation",
        scope_type: "FIELD",
        rollout_mode: "DIRECT",
        bind_target: recommendationPayload.recommendation_id,
        operation_id: recommendationPayload.recommendation_id,
        recommendation_id: recommendationPayload.recommendation_id,
        operation_plan_id: null,
        field_id: recommendationPayload.field_id,
        device_id: recommendationPayload.device_id,
        input_digest: recommendationInputDigest,
        output_digest: digestJson({
          ok: true,
          fact_id,
          field_id: recommendationPayload.field_id,
          operation_plan_id: null,
          recommendation_id: recommendationPayload.recommendation_id,
          rule_id: primaryRuleId,
          rank_score: recommendationPayload.rank_score ?? null,
          confidence: recommendationPayload.confidence ?? null,
        }),
        error_code: null,
        duration_ms: 0,
      });
      fact_ids.push(fact_id);
      resolvedRecommendations.push({
        ...recommendationPayload,
        internal_debug_explain: undefined,
      });
    }

    const tenant_id = tenant.tenant_id;
    const project_id = tenant.project_id;
    const group_id = tenant.group_id;
    const season_id = body.season_id;

    const adjustedRecommendations = await applyFieldMemoryAdjustmentsToRecommendations(pool, {
      tenant_id,
      project_id,
      group_id,
      season_id,
      recommendations: resolvedRecommendations,
    });
    const finalRecommendations = finalizeRecommendationResponseV1({
      resolvedRecommendations,
      adjustedRecommendations,
      tenant_id,
      project_id,
      group_id,
      field_id: body.field_id,
      warn: (message, meta) => app.log.warn(meta ?? {}, message),
    });

    return reply.send({
      ok: true,
      recommendations: finalRecommendations,
      fact_ids,
    });
  });

  app.post("/api/v1/recommendations/:recommendation_id/submit-approval", async (req, reply) => {
    const auth = requireAoActScopeV0(req, reply, "approval.request");
    if (!auth) return reply;
    const params: any = (req as any).params ?? {};
    const body: any = req.body ?? {};
    const recommendation_id = String(params.recommendation_id ?? "").trim();
    if (!recommendation_id) return badRequest(reply, "MISSING_RECOMMENDATION_ID");

    const tenant: TenantTriple = {
      tenant_id: String(body.tenant_id ?? auth.tenant_id),
      project_id: String(body.project_id ?? auth.project_id),
      group_id: String(body.group_id ?? auth.group_id)
    };
    if (!requireTenantMatchOr404(auth, tenant, reply)) return;

    const row = await loadRecommendationById(pool, recommendation_id, tenant);
    if (!row) return reply.status(404).send({ ok: false, error: "RECOMMENDATION_NOT_FOUND" });

    const rec = row.record_json?.payload ?? {};
    const trace_id = String(rec.trace_id ?? rec.skill_trace?.trace_id ?? "").trim() || null;
    if (!recommendationFormalTriggerEligibleForApproval(rec)) {
      return badRequest(reply, "FORMAL_TRIGGER_PROVENANCE_REQUIRED");
    }
    const resolvedProgramId = await resolveProgramIdForRecommendation(pool, tenant, rec);
    const actionTypeResult = toAoActActionType(rec);
    if (!actionTypeResult.ok) {
      return badRequest(reply, actionTypeResult.error);
    }
    const actionType = actionTypeResult.actionType;
    const aoActTarget = toAoActTarget(rec);
    const aoActParameters = toPrimitiveParameters(rec?.suggested_action?.parameters ?? {});
    if (Object.keys(aoActParameters).length === 0) {
      aoActParameters.noop = true;
    }
    const aoActParameterSchema = toAoActParameterSchema(aoActParameters);
    const adapterTypeRaw = typeof rec?.suggested_action?.adapter_type === "string" ? String(rec.suggested_action.adapter_type).trim() : "";
    const adapter_type = adapterTypeRaw || (String(actionType).toUpperCase() === IRRIGATION_CONTROL_PLANE_ACTION ? "irrigation_simulator" : "mqtt");

    const delegated = await fetchJson(`${hostBaseUrl(req)}/api/v1/approvals/request`, String((req.headers as any).authorization ?? ""), {
      tenant_id: tenant.tenant_id,
      project_id: tenant.project_id,
      group_id: tenant.group_id,
      program_id: resolvedProgramId,
      field_id: rec.field_id ?? null,
      season_id: rec.season_id ?? null,
      issuer: { kind: "human", id: auth.actor_id, namespace: "decision_engine_v1" },
      action_type: actionType,
      target: aoActTarget,
      time_window: { start_ts: Date.now(), end_ts: Date.now() + 30 * 60 * 1000 },
      parameter_schema: aoActParameterSchema,
      parameters: aoActParameters,
      constraints: { approval_required: true },
      meta: {
        rationale: body.rationale ?? `Auto-mapped from recommendation ${recommendation_id}`,
        recommendation_id,
        recommendation_type: rec.recommendation_type ?? null,
        field_id: rec.field_id ?? null,
        season_id: rec.season_id ?? null,
        confidence: rec.confidence ?? null,
        device_id: rec.device_id ?? null,
        program_id: resolvedProgramId,
        adapter_type
      }
    });

    if (!delegated.ok || !delegated.json?.ok) {
      return reply.status(delegated.status || 400).send({ ok: false, error: "APPROVAL_REQUEST_CREATE_FAILED", detail: delegated.json ?? null });
    }

    const mapping_fact_id = await insertFact(pool, "api/v1/recommendations/submit-approval", {
      type: "decision_recommendation_approval_link_v1",
      payload: {
        tenant_id: tenant.tenant_id,
        project_id: tenant.project_id,
        group_id: tenant.group_id,
        recommendation_id,
        program_id: resolvedProgramId,
        field_id: rec.field_id ?? null,
        season_id: rec.season_id ?? null,
        crop_code: rec.crop_code ?? rec.suggested_action?.parameters?.crop_code ?? null,
        crop_stage: rec.crop_stage ?? rec.suggested_action?.parameters?.crop_stage ?? null,
        rule_id: rec.rule_id ?? rec.rule_hit?.[0]?.rule_id ?? null,
        expected_effect: rec.expected_effect ?? rec.suggested_action?.parameters?.expected_effect ?? null,
        recommendation_fact_id: row.fact_id,
        trace_id,
        approval_request_id: delegated.json.request_id,
        created_ts: Date.now()
      }
    });

    const operation_plan_id = `opl_${randomUUID().replace(/-/g, "")}`;
    const operation_plan_fact_id = await insertFact(pool, "api/v1/recommendations/submit-approval", {
      type: "operation_plan_v1",
      payload: {
        tenant_id: tenant.tenant_id,
        project_id: tenant.project_id,
        group_id: tenant.group_id,
        operation_plan_id,
        recommendation_id,
        program_id: resolvedProgramId,
        field_id: rec.field_id ?? null,
        season_id: rec.season_id ?? null,
        crop_code: rec.crop_code ?? rec.suggested_action?.parameters?.crop_code ?? null,
        crop_stage: rec.crop_stage ?? rec.suggested_action?.parameters?.crop_stage ?? null,
        rule_id: rec.rule_id ?? rec.rule_hit?.[0]?.rule_id ?? null,
        expected_effect: rec.expected_effect ?? rec.suggested_action?.parameters?.expected_effect ?? null,
        recommendation_fact_id: row.fact_id,
        trace_id,
        approval_request_id: delegated.json.request_id,
        action_type: actionType,
        adapter_type,
        target: aoActTarget,
        parameters: aoActParameters,
        status: "CREATED",
        created_ts: Date.now(),
        updated_ts: Date.now()
      }
    });

    await insertFact(pool, "api/v1/recommendations/submit-approval", {
      type: "operation_plan_transition_v1",
      payload: {
        tenant_id: tenant.tenant_id,
        project_id: tenant.project_id,
        group_id: tenant.group_id,
        operation_plan_id,
        status: "CREATED",
        trigger: "recommendation_submit_approval",
        approval_request_id: delegated.json.request_id,
        created_ts: Date.now()
      }
    });

    return reply.send({ ok: true, recommendation_id, approval_request_id: delegated.json.request_id, approval_fact_id: delegated.json.fact_id, mapping_fact_id, operation_plan_id, operation_plan_fact_id });
  });

  app.post("/api/v1/simulators/irrigation/execute", async (req, reply) => {
    // This endpoint is executor-only.
    // Never callable from recommendation / UI / approval flows.
    // All execution must originate from approved AO-ACT tasks.
    const auth = requireAoActAnyScopeV0(req, reply, ["action.receipt.submit", "ao_act.receipt.write"]);
    if (!auth) return reply;
    if (!hasExecutorRuntimeScopes(auth)) {
      return reply.status(403).send({ ok: false, error: "EXECUTOR_SCOPE_REQUIRED" });
    }
    if (!isExecutorToken(auth)) {
      return reply.status(403).send({ ok: false, error: "EXECUTOR_TOKEN_REQUIRED" });
    }
    const body: any = req.body ?? {};
    if (body.recommendation_id !== undefined) {
      return badRequest(reply, "RECOMMENDATION_ID_NOT_ALLOWED");
    }
    if (body.approval_request_id !== undefined) {
      return badRequest(reply, "APPROVAL_REQUEST_ID_NOT_ALLOWED");
    }
    if (body.operation_plan_id !== undefined) {
      return badRequest(reply, "OPERATION_PLAN_ID_NOT_ALLOWED");
    }
    const tenant: TenantTriple = {
      tenant_id: String(body.tenant_id ?? auth.tenant_id),
      project_id: String(body.project_id ?? auth.project_id),
      group_id: String(body.group_id ?? auth.group_id)
    };
    if (!requireTenantMatchOr404(auth, tenant, reply)) return;
    const task_id = String(body.task_id ?? "").trim();
    const bodyActTaskId = String(body.act_task_id ?? "").trim();
    if (!task_id) return badRequest(reply, "MISSING_TASK_ID");
    if (bodyActTaskId && bodyActTaskId !== task_id) return badRequest(reply, "TASK_ID_ACT_TASK_ID_MISMATCH");
    const act_task_id = task_id;
    const command_id = String(body.command_id ?? "").trim();
    if (!command_id) return badRequest(reply, "MISSING_COMMAND_ID");
    if (command_id !== act_task_id) return badRequest(reply, "COMMAND_ID_MUST_MATCH_TASK_ID");

    const keyKind = await classifyExecutePrimaryKey(pool, tenant, act_task_id);
    if (keyKind === "recommendation") {
      return badRequest(reply, "RECOMMENDATION_ID_NOT_ALLOWED");
    }
    if (keyKind === "approval_request") {
      return badRequest(reply, "APPROVAL_REQUEST_ID_NOT_ALLOWED");
    }
    if (keyKind === "operation_plan") {
      return badRequest(reply, "OPERATION_PLAN_ID_NOT_ALLOWED");
    }
    if (keyKind === "missing") {
      return reply.status(404).send({ ok: false, error: "TASK_NOT_FOUND" });
    }

    const taskFact = await loadLatestFactByTypeAndKey(
      pool,
      "ao_act_task_v0",
      "payload,act_task_id",
      act_task_id,
      tenant
    );
    if (!taskFact) return reply.status(404).send({ ok: false, error: "TASK_NOT_FOUND" });

    const taskPayload: any = taskFact.record_json?.payload ?? {};
    const operation_plan_id = String(taskPayload?.operation_plan_id ?? "").trim();
    if (!operation_plan_id) {
      return badRequest(reply, "TASK_OPERATION_PLAN_ID_MISSING");
    }

    // FOP business-derived Tasks must never fall back to legacy default water
    // or duration. Legacy approval remains unchanged; FOP validates its exact native decision and dispatch predecessor.
    const fopPlan = await loadLatestFactByTypeAndKey(pool, "operation_plan_v1", "payload,operation_plan_id", operation_plan_id, tenant);
    const fopSource = fopPlan?.record_json?.payload?.source === "FOP_P16_BUSINESS_DECISION_TEST_ONLY";
    const fopTask = taskPayload?.meta?.source === "OPERATION_PLAN_READY_V1" &&
      taskPayload.meta.recommendation_id == null && taskPayload.meta.recommendation_fact_id == null;
    let simulation: ReturnType<typeof modelPreparedIrrigationSimulationTestOnlyV1> | null = null;
    let simulationOutboxFactId: string | null = null;
    if (fopSource || fopTask) {
      if (!fopSource || !fopTask || process.env.GEOX_RUNTIME_ENV !== "test" ||
          process.env.NODE_ENV === "production" || process.env.P6_TEST_ONLY !== "1" ||
          process.env.FOP_B1_NATIVE_TEST_ONLY !== "1" ||
          process.env.FOP_B3_SIMULATOR_TEST_ONLY !== "1" ||
          process.env.GITHUB_REPOSITORY !== "liyongshang44-max/farm-decision-workspace" ||
          process.env.GITHUB_HEAD_REF !== "acceptance/fop01b-native-b1-private" ||
          process.env.GITHUB_ACTIONS !== "true" || process.env.RUNNER_ENVIRONMENT !== "github-hosted" ||
          process.env.GITHUB_EVENT_NAME !== "pull_request") {
        return reply.status(403).send({ ok: false, error: "FOP_SIMULATOR_ISOLATED_ONLY" });
      }
      // Consume only server-persisted preparation in the existing native outbox.
      // HTTP cannot provide or override water, duration, device or preparation.
      if (["water_l", "duration_sec", "flow_lpm", "device_id", "valve_id", "field_id",
           "irrigation_execution_preparation_v1", "configuration"].some(k => Object.hasOwn(body, k)) ||
          (body.parameters !== undefined && !isDeepStrictEqual(body.parameters, taskPayload.parameters))) {
        return badRequest(reply, "FOP_SIMULATOR_PARAMETER_OVERRIDE_DENIED");
      }
      const identity = (await pool.query("SELECT current_database() AS db,current_user AS principal")).rows[0];
      if (identity?.db !== "geox_p6_bc_native_test" || identity?.principal !== "geox_runtime_v1") {
        return reply.status(403).send({ ok: false, error: "FOP_SIMULATOR_DATABASE_DENIED" });
      }
      const planPayload = fopPlan.record_json.payload;
      if (!auth.allowed_field_ids.includes(taskPayload.field_id) || planPayload.status !== "DISPATCHED" ||
          planPayload.act_task_id !== act_task_id || planPayload.approval_decision !== "APPROVE" ||
          planPayload.approval_decision_fact_id !== taskPayload.meta.approval_decision_fact_id ||
          planPayload.field_id !== taskPayload.field_id ||
          planPayload.approval_request_id !== taskPayload.approval_request_id ||
          !isDeepStrictEqual(planPayload.parameters, taskPayload.parameters) ||
          !isDeepStrictEqual(planPayload.time_window, taskPayload.time_window)) {
        return reply.status(409).send({ ok: false, error: "FOP_SIMULATOR_PLAN_TASK_MISMATCH" });
      }
      const originalApproval = (await pool.query(
        "SELECT fact_id,record_json FROM facts WHERE fact_id=ANY($1::text[])",
        [[taskPayload.meta.approval_request_fact_id, taskPayload.meta.approval_decision_fact_id]])).rows;
      const ar = originalApproval.find(x=>x.fact_id===taskPayload.meta.approval_request_fact_id)?.record_json;
      const dec = originalApproval.find(x=>x.fact_id===taskPayload.meta.approval_decision_fact_id)?.record_json;
      const matchesScope=(p:any)=>p && ["tenant_id","project_id","group_id","field_id"].every(k=>p[k]===taskPayload[k]);
      if (ar?.type!=="approval_request_v1" || dec?.type!=="approval_decision_v1" ||
          !matchesScope(ar.payload) || !matchesScope(dec.payload) ||
          ar.payload.status!=="APPROVED" || dec.payload.decision!=="APPROVED" ||
          ar.payload.request_id!==taskPayload.approval_request_id || dec.payload.request_id!==taskPayload.approval_request_id ||
          ar.payload.approval_decision_fact_id!==taskPayload.meta.approval_decision_fact_id ||
          ar.payload.proposal?.meta?.source!=="FOP_P16_BUSINESS_DECISION_TEST_ONLY" ||
          !isDeepStrictEqual(ar.payload.proposal.parameters,taskPayload.parameters) ||
          !isDeepStrictEqual(ar.payload.proposal.time_window,taskPayload.time_window)) {
        return reply.status(403).send({ok:false,error:"TASK_NOT_APPROVED"});
      }
      const outbox = await loadLatestFactByTypeAndKey(pool, "ao_act_dispatch_outbox_v1", "payload,act_task_id", act_task_id, tenant);
      const op = outbox?.record_json?.payload;
      const preparation = op?.irrigation_execution_preparation_v1;
      if (outbox?.source !== "api/v1/ao-act/dispatches" ||
          op?.task_fact_id !== taskFact.fact_id || op?.command_id !== command_id ||
          op?.adapter_hint !== "irrigation_simulator" ||
          preparation?.task_fact_id !== taskFact.fact_id ||
          preparation?.configuration?.binding?.device_id !== op?.device_id) {
        return reply.status(409).send({ ok: false, error: "FOP_SIMULATOR_PREPARED_OUTBOX_REQUIRED" });
      }
      const queues = (await pool.query(
        `SELECT q.publish_fact_id FROM dispatch_queue_v1 q
           JOIN device_index_v1 d ON d.tenant_id=q.tenant_id AND d.device_id=q.device_id
           JOIN device_binding_index_v1 b ON b.tenant_id=q.tenant_id AND b.device_id=q.device_id
          WHERE q.tenant_id=$1 AND q.project_id=$2 AND q.group_id=$3
            AND q.act_task_id=$4 AND q.command_id=$4 AND q.task_fact_id=$5 AND q.outbox_fact_id=$6
            AND q.device_id=$7 AND q.adapter_hint='irrigation_simulator'
            AND q.state='DISPATCHED' AND q.leased_by=$8 AND q.lease_expires_at>NOW()
            AND q.publish_fact_id IS NOT NULL AND q.receipt_fact_id IS NULL AND d.device_mode='simulator' AND b.field_id=$9`,
        [tenant.tenant_id,tenant.project_id,tenant.group_id,act_task_id,taskFact.fact_id,outbox.fact_id,op.device_id,auth.actor_id,taskPayload.field_id]
      )).rows;
      if (queues.length !== 1) return reply.status(409).send({ ok: false, error: "FOP_SIMULATOR_NATIVE_DELIVERY_REQUIRED" });
      const published = await loadLatestFactByTypeAndKey(pool, "ao_act_downlink_published_v1", "payload,outbox_fact_id", outbox.fact_id, tenant);
      if (published?.fact_id !== queues[0].publish_fact_id || published?.source !== "api/v1/ao-act/downlinks/published" ||
          published.record_json?.payload?.act_task_id !== act_task_id ||
          published.record_json?.payload?.device_id !== op.device_id ||
          published.record_json?.payload?.actor_id !== auth.actor_id) {
        return reply.status(409).send({ ok: false, error: "FOP_SIMULATOR_PUBLISH_PROVENANCE_MISMATCH" });
      }
      const existing = await pool.query(
        `SELECT 1 FROM facts WHERE record_json::jsonb->>'type' IN ('ao_act_receipt_v0','ao_act_receipt_v1')
          AND record_json::jsonb#>>'{payload,tenant_id}'=$1 AND record_json::jsonb#>>'{payload,project_id}'=$2
          AND record_json::jsonb#>>'{payload,group_id}'=$3 AND record_json::jsonb#>>'{payload,act_task_id}'=$4 LIMIT 1`,
        [tenant.tenant_id,tenant.project_id,tenant.group_id,act_task_id]);
      if (existing.rows.length) return reply.status(409).send({ ok: false, error: "FOP_SIMULATOR_RECEIPT_ALREADY_EXISTS" });
      simulation = modelPreparedIrrigationSimulationTestOnlyV1({
        task: taskPayload, task_fact_id: taskFact.fact_id, configuration: preparation.configuration
      }, Date.now());
      if (simulation.status !== "SIMULATED_MODEL_RESULT_TEST_ONLY") {
        return reply.status(422).send({ ok: false, error: simulation.reason });
      }
      simulationOutboxFactId = outbox.fact_id;
    } else {
      const approved = await assertApprovedForTask(pool, tenant, act_task_id);
      if (!approved) return reply.status(403).send({ ok: false, error: "TASK_NOT_APPROVED" });
    }
    const simulated = simulation?.status === "SIMULATED_MODEL_RESULT_TEST_ONLY" ? simulation : null;
    const startTs = Date.now();
    // The modeled interval is virtual, not a claim of elapsed physical time.
    const endTs = simulated ? startTs : startTs + 5_000;
    const idempotency_key = simulated ? `irrigation_sim_test_${act_task_id}` : `irrigation_sim_${randomUUID().replace(/-/g, "")}`;
    const logRef = `sim://irrigation/${act_task_id}/${startTs}`;

    if (simulated) {
      // Acknowledge delivery to the software simulator only after the model
      // accepts the exact prepared command. This is not a physical device ACK.
      const ack = await fetchJson(`${hostBaseUrl(req)}/api/v1/ao-act/dispatches/state`, String((req.headers as any).authorization ?? ""), {
        ...tenant, act_task_id, command_id, state: "ACKED"
      });
      if (!ack.ok || !ack.json?.ok) {
        return reply.status(ack.status || 409).send({ok:false,error:"FOP_SIMULATOR_NATIVE_ACK_FAILED",detail:ack.json});
      }
    }
    const delegated = await fetchJson(`${hostBaseUrl(req)}/api/v1/actions/receipt`, String((req.headers as any).authorization ?? ""), {
      tenant_id: tenant.tenant_id,
      project_id: tenant.project_id,
      group_id: tenant.group_id,
      operation_plan_id,
      act_task_id,
      command_id,
      executor_id: canonicalDecisionReceiptExecutorV1(auth),
      execution_time: { start_ts: startTs, end_ts: endTs },
      execution_coverage: simulated ? { kind: "area", ref: simulated.virtual_coverage.ref } : { kind: "field", ref: String(body.field_id ?? "field_unknown") },
      resource_usage: {
        fuel_l: null,
        electric_kwh: simulated ? null : 0.25,
        water_l: simulated ? null : Number(body.water_l ?? 360),
        chemical_ml: null
      },
      logs_refs: [{ kind: "sim_trace", ref: logRef }],
      status: "executed",
      constraint_check: { violated: false, violations: [] },
      observed_parameters: simulated ? {} : { duration_min: 5 },
      meta: {
        idempotency_key,
        command_id,
        operation_plan_id,
        simulator: "irrigation_simulator_v1",
        ...(simulated ? { evidence_class: "TEST_ONLY", source_lane: "SIMULATED_DEV_ONLY", is_simulated: true,
          formal_eligible: false, physical_execution: false, outbox_fact_id: simulationOutboxFactId,
          irrigation_simulation_result_v1: simulated } : {})
      }
    });
    if (!delegated.ok || !delegated.json?.ok) {
      return reply.status(delegated.status || 400).send({ ok: false, error: "RECEIPT_WRITE_FAILED", detail: delegated.json ?? null });
    }

    const evidenceDir = path.join(process.cwd(), "acceptance", "simulator_evidence");
    fs.mkdirSync(evidenceDir, { recursive: true });
    const evidenceName = `irrigation_receipt_${act_task_id}_${startTs}.json`;
    const evidencePath = path.join(evidenceDir, evidenceName);
    const evidence = {
      kind: "irrigation_execution_evidence_v1",
      tenant,
      act_task_id,
      command_id,
      receipt_fact_id: delegated.json.fact_id,
      generated_at: new Date().toISOString(),
      simulator: "irrigation_simulator_v1",
      result: "executed",
      metrics: simulated ? { water_l: null, duration_s: null } : { water_l: Number(body.water_l ?? 360), duration_s: 300 },
      ...(simulated ? { evidence_class: "TEST_ONLY", source_lane: "SIMULATED_DEV_ONLY", is_simulated: true,
        formal_eligible: false, physical_execution: false, outbox_fact_id: simulationOutboxFactId,
        irrigation_simulation_result_v1: simulated } : {})
    };
    fs.writeFileSync(evidencePath, JSON.stringify(evidence, null, 2), "utf-8");
    const evidence_sha256 = createHash("sha256").update(JSON.stringify(evidence)).digest("hex");

    const simulationFactId = await insertFact(pool, "api/v1/simulators/irrigation/execute", {
      type: "irrigation_simulation_receipt_v1",
      payload: {
        tenant_id: tenant.tenant_id,
        project_id: tenant.project_id,
        group_id: tenant.group_id,
        act_task_id,
        receipt_fact_id: delegated.json.fact_id,
        evidence_path: `acceptance/simulator_evidence/${evidenceName}`,
        evidence_sha256,
        ...(simulated ? { evidence_class: "TEST_ONLY", source_lane: "SIMULATED_DEV_ONLY", is_simulated: true,
          formal_eligible: false, physical_execution: false, outbox_fact_id: simulationOutboxFactId,
          irrigation_simulation_result_v1: simulated } : {}),
        created_ts: Date.now()
      }
    });

    // Converge only the existing queue and plan projection, from the native
    // receipt writer's actual terminal facts. No extra acceptance or execution
    // fact is created, and no simulated quantity becomes measured water.
    if (simulated) {
      const db = await pool.connect();
      try {
        await db.query("BEGIN");
        const receiptId = String(delegated.json.fact_id ?? "");
        const planId = String(delegated.json.operation_plan_fact_id ?? "");
        const transitionId = String(delegated.json.operation_plan_transition_fact_id ?? "");
        if (!receiptId || !planId || !transitionId || !simulationOutboxFactId) {
          throw new Error("FOP_SIMULATOR_TERMINAL_NATIVE_IDS_REQUIRED");
        }
        const facts = (await db.query(
          "SELECT fact_id,source,record_json FROM facts WHERE fact_id=ANY($1::text[])",
          [[receiptId,planId,transitionId,simulationFactId,simulationOutboxFactId]]
        )).rows;
        const exact = (id: string, type: string, source: string) => {
          const f = facts.find(x=>x.fact_id===id);
          const value = f?.record_json?.payload;
          if (f?.source!==source || f?.record_json?.type!==type || !value ||
              !["tenant_id","project_id","group_id"].every(k=>value[k]===taskPayload[k]) ||
              value.act_task_id!==act_task_id) throw new Error("FOP_SIMULATOR_TERMINAL_FACT_MISMATCH:"+type);
          return value;
        };
        const nr=exact(receiptId,"ao_act_receipt_v0","api/control/ao_act");
        const np=exact(planId,"operation_plan_v1","api/control/ao_act");
        const nt=exact(transitionId,"operation_plan_transition_v1","api/control/ao_act");
        const ns=exact(simulationFactId,"irrigation_simulation_receipt_v1","api/v1/simulators/irrigation/execute");
        const no=exact(simulationOutboxFactId,"ao_act_dispatch_outbox_v1","api/v1/ao-act/dispatches");
        if (nr.status!=="executed" || nr.operation_plan_id!==operation_plan_id ||
            nr.executor_id?.id!==auth.actor_id || nr.meta?.outbox_fact_id!==simulationOutboxFactId ||
            nr.meta?.evidence_class!=="TEST_ONLY" || nr.meta?.formal_eligible!==false ||
            nr.meta?.physical_execution!==false || nr.resource_usage?.water_l!==null ||
            !isDeepStrictEqual(nr.meta?.irrigation_simulation_result_v1,simulated) ||
            np.operation_plan_id!==operation_plan_id || np.status!=="SUCCEEDED" ||
            np.receipt_fact_id!==receiptId || np.approval_decision_fact_id!==taskPayload.meta.approval_decision_fact_id ||
            nt.operation_plan_id!==operation_plan_id || nt.from_status!=="ACKED" ||
            nt.status!=="SUCCEEDED" || nt.receipt_fact_id!==receiptId ||
            ns.receipt_fact_id!==receiptId || ns.outbox_fact_id!==simulationOutboxFactId ||
            ns.formal_eligible!==false || ns.physical_execution!==false ||
            ns.evidence_sha256!==evidence_sha256 ||
            !isDeepStrictEqual(ns.irrigation_simulation_result_v1,simulated) ||
            no.task_fact_id!==taskFact.fact_id) throw new Error("FOP_SIMULATOR_TERMINAL_PROVENANCE_MISMATCH");
        const idx = (await db.query(`SELECT status,source_fact_id,receipt_fact_id,act_task_id,approval_decision_fact_id
          FROM operation_plan_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3
            AND operation_plan_id=$4 AND field_id=$5 FOR UPDATE`,
          [tenant.tenant_id,tenant.project_id,tenant.group_id,operation_plan_id,taskPayload.field_id])).rows;
        if (idx.length!==1 || idx[0].status!=="DISPATCHED" || idx[0].receipt_fact_id!==null ||
            idx[0].act_task_id!==act_task_id || idx[0].approval_decision_fact_id!==taskPayload.meta.approval_decision_fact_id ||
            idx[0].source_fact_id!==fopPlan?.fact_id) throw new Error("FOP_SIMULATOR_TERMINAL_INDEX_PREDECESSOR");
        const queue = await db.query(`UPDATE dispatch_queue_v1 SET state='SUCCEEDED',receipt_fact_id=$1,
          claim_id=NULL,lease_token=NULL,leased_by=NULL,lease_expires_at=NULL,lease_expire_at=NULL,lease_until_ts=NULL,updated_at=NOW()
          WHERE tenant_id=$2 AND project_id=$3 AND group_id=$4 AND act_task_id=$5 AND command_id=$5
            AND task_fact_id=$6 AND outbox_fact_id=$7 AND state='ACKED' AND receipt_fact_id IS NULL
            AND leased_by=$8 AND lease_expires_at>NOW() AND publish_fact_id IS NOT NULL AND adapter_hint='irrigation_simulator'`,
          [receiptId,tenant.tenant_id,tenant.project_id,tenant.group_id,act_task_id,taskFact.fact_id,simulationOutboxFactId,auth.actor_id]);
        if(queue.rowCount!==1) throw new Error("FOP_SIMULATOR_TERMINAL_QUEUE_PREDECESSOR");
        const index = await db.query(`UPDATE operation_plan_index_v1 SET status='SUCCEEDED',receipt_fact_id=$1,source_fact_id=$2,
          updated_ts=$3,updated_at=NOW() WHERE tenant_id=$4 AND project_id=$5 AND group_id=$6
          AND operation_plan_id=$7 AND field_id=$8 AND act_task_id=$9 AND status='DISPATCHED'
          AND receipt_fact_id IS NULL AND source_fact_id=$10`,
          [receiptId,planId,np.updated_ts,tenant.tenant_id,tenant.project_id,tenant.group_id,operation_plan_id,
            taskPayload.field_id,act_task_id,idx[0].source_fact_id]);
        if(index.rowCount!==1) throw new Error("FOP_SIMULATOR_TERMINAL_INDEX_UPDATE");
        await db.query("COMMIT");
      } catch(e) {
        await db.query("ROLLBACK");
        req.log.error({err:e,act_task_id},"FOP simulator receipt persisted; terminal projection convergence held");
        return reply.status(409).send({ok:false,error:"FOP_SIMULATOR_TERMINAL_CONVERGENCE_HOLD",
          reason:String((e as Error).message),receipt_fact_id:delegated.json.fact_id,simulation_fact_id:simulationFactId});
      } finally {db.release();}
    }

    return reply.send({
      ok: true,
      act_task_id,
      receipt_fact_id: delegated.json.fact_id,
      evidence: {
        path: `acceptance/simulator_evidence/${evidenceName}`,
        sha256: evidence_sha256
      }
    });
  });
}
async function applyFieldMemoryAdjustmentsToRecommendations(
  pool: Pool,
  params: {
    tenant_id: string;
    project_id: string;
    group_id: string;
    season_id?: string | null;
    recommendations: RecommendationV1[];
  },
): Promise<RecommendationV1[]> {
  const adjusted: RecommendationV1[] = [];

  for (const recommendation of params.recommendations) {
    const field_id = String(recommendation.field_id ?? "").trim();
    if (!field_id) {
      adjusted.push(recommendation);
      continue;
    }

    const normalizedSeasonId =
      String(recommendation.season_id ?? "").trim()
      || String(params.season_id ?? "").trim()
      || undefined;

    const memory = await loadFieldMemoryContextForRecommendation(pool, {
      tenant_id: params.tenant_id,
      project_id: params.project_id,
      group_id: params.group_id,
      field_id,
      season_id: normalizedSeasonId,
      lookback_limit: 50,
    });

    // 必须无条件挂载，方便验收和诊断
    recommendation.field_memory_context = memory;
    const memoryAdjustment = buildRecommendationMemoryAdjustmentV1(memory);
    recommendation.field_memory_context = memory;

    if (memoryAdjustment.confidence_adjustment === "LOWER_ONE_LEVEL") {
      recommendation.confidence = lowerConfidenceOneLevel(Number(recommendation.confidence ?? 0));
    }

    recommendation.requires_manual_review =
      Boolean(recommendation.requires_manual_review) || memoryAdjustment.requires_manual_review;

    recommendation.memory_refs = mergeTextList(
      recommendation.memory_refs,
      memoryAdjustment.memory_refs,
    );

    recommendation.risk = {
      ...(recommendation.risk ?? {}),
      reasons: mergeTextList(
        recommendation.risk?.reasons,
        memoryAdjustment.risk_reasons,
      ),
    };

    if (memoryAdjustment.explain_append) {
      recommendation.suggested_action = {
        ...recommendation.suggested_action,
        summary: [
          recommendation.suggested_action?.summary ?? "",
          memoryAdjustment.explain_append,
        ].filter(Boolean).join("；"),
      };

      recommendation.explain = {
        ...(recommendation.explain ?? {
          trigger_source_fields: [],
          action_summary: "",
          rule_hit_summary: [],
        }),
        trigger_source_fields: recommendation.explain?.trigger_source_fields ?? [],
        rule_hit_summary: recommendation.explain?.rule_hit_summary ?? [],
        action_summary: [
          recommendation.explain?.action_summary ?? "",
          memoryAdjustment.explain_append,
        ].filter(Boolean).join("；"),
      };
    }

    adjusted.push(recommendation);
  }

  return adjusted;
}

export function finalizeRecommendationResponseV1(input: {
  resolvedRecommendations: RecommendationV1[];
  adjustedRecommendations: RecommendationV1[];
  warn?: (message: string, meta?: Record<string, unknown>) => void;
  tenant_id: string;
  project_id: string;
  group_id: string;
  field_id?: string;
}): RecommendationV1[] {
  const resolved = Array.isArray(input.resolvedRecommendations) ? input.resolvedRecommendations : [];
  const adjusted = Array.isArray(input.adjustedRecommendations) ? input.adjustedRecommendations : [];
  if (resolved.length > 0 && adjusted.length === 0) {
    input.warn?.("field_memory_adjustment_empty_fallback_to_resolved", {
      tenant_id: input.tenant_id,
      project_id: input.project_id,
      group_id: input.group_id,
      field_id: input.field_id ?? null,
      resolved_len: resolved.length,
      adjusted_len: adjusted.length,
    });
    return resolved;
  }
  return adjusted;
}
