import type { Pool, PoolClient, QueryResult } from "pg";

type DbConn = Pool | PoolClient;

type LoadFieldMemoryContextInput = {
  tenant_id: string;
  project_id?: string;
  group_id?: string;
  field_id: string;
  season_id?: string;
  recommendation_id?: string;
  lookback_limit?: number;
};

export type FieldMemoryContextV1 = {
  weak_response_count: number;
  execution_deviation_count: number;
  low_reliability_count: number;
  skill_failure_count: number;
  memory_refs: string[];
  reasons: string[];
};

function asNum(value: unknown): number | null {
  if (typeof value !== "number" && !(typeof value === "string" && value.trim())) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function asText(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

function hasAny(text: string, tokens: string[]): boolean {
  return tokens.some((x) => text.includes(x.toLowerCase()));
}

export async function loadFieldMemoryContextForRecommendation(
  pool: DbConn,
  input: LoadFieldMemoryContextInput,
): Promise<FieldMemoryContextV1> {
  const limit = Math.max(10, Math.min(200, Math.floor(input.lookback_limit ?? 50)));
  // The caller's existing authorization binds all four scope keys. Never
  // broaden an incomplete key to an unscoped project/group query.
  const exactKey = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.trim() === v;
  const projectId = input.project_id;
  const groupId = input.group_id;
  if (![input.tenant_id, projectId, groupId, input.field_id].every(exactKey)) {
    return {weak_response_count: 0, execution_deviation_count: 0, low_reliability_count: 0, skill_failure_count: 0, memory_refs: [], reasons: []};
  }
  const seasonId = String(input.season_id ?? "").trim() || null;

  // Match the existing field_memory_service formal promotion trust contract.
  // This is recommendation consumption, not the diagnostic/history read API.
  // Filter before ORDER/LIMIT and refs/counts so recent technical or model
  // rows cannot suppress older accepted same-field history. A NULL season is
  // retained because the original formal producer can have no season ID.
  // Legacy acceptance_id alone cannot establish a formal acceptance.
  const rows = (await pool.query(
    `SELECT memory_id, memory_type, metric_key, before_value, after_value, delta_value, confidence, summary_text, occurred_at, season_id
       FROM field_memory_v1
      WHERE tenant_id = $1
        AND field_id = $2
        AND project_id = $3
        AND group_id = $4
        AND memory_lane = 'FORMAL_FIELD_MEMORY'
        AND trust_level = 'FORMAL_ACCEPTED'
        AND NULLIF(btrim(formal_acceptance_id), '') IS NOT NULL
        AND upper(btrim(source_lane)) IN ('FORMAL_OPERATION', 'FORMAL_ACCEPTANCE')
        AND customer_visible_memory IS TRUE
        AND learning_eligible IS TRUE
        AND NULLIF(btrim(learning_excluded_reason), '') IS NULL
        AND weather_interference_detected IS NOT TRUE
      ORDER BY
        CASE
          WHEN $5::text IS NOT NULL AND season_id = $5 THEN 0
          ELSE 1
        END ASC,
        occurred_at DESC, memory_id ASC
      LIMIT $6`,
    [
      input.tenant_id,
      input.field_id,
      projectId,
      groupId,
      seasonId,
      limit,
    ],
  )) as QueryResult<any>;

  const recent = rows.rows;
  const memory_refs = recent.map((row) => String(row.memory_id ?? "")).filter(Boolean);

  let weak_response_count = 0;
  let execution_deviation_count = 0;
  let low_reliability_count = 0;
  let skill_failure_count = 0;

  for (const row of recent) {
    const memoryType = asText(row.memory_type);
    const metricKey = asText(row.metric_key);
    const summary = asText(row.summary_text);
    const delta = asNum(row.delta_value);
    const before = asNum(row.before_value);
    const after = asNum(row.after_value);
    const confidence = asNum(row.confidence);

    const isFieldResponse =
      memoryType.includes("field_response") ||
      memoryType.includes("operation_outcome");
    const isSoilMoistureResponse =
      metricKey.includes("soil_moisture_response") ||
      metricKey.includes("soil_moisture_delta") ||
      summary.includes("soil_moisture_delta_not_reached");

    if (isFieldResponse && isSoilMoistureResponse && delta != null && delta < 0.03) {
      weak_response_count += 1;
    }

    const deviationRatio =
      before != null && before !== 0 && after != null
        ? Math.abs(after - before) / Math.abs(before)
        : null;
    if (deviationRatio != null && deviationRatio > 0.15) execution_deviation_count += 1;

    if ((confidence != null && confidence < 0.6) || hasAny(summary, ["success=false", "执行失败", "offline", "timeout"])) {
      low_reliability_count += 1;
    }

    if (hasAny(summary, ["skill fail", "skill_failed", "技能失败"])) {
      skill_failure_count += 1;
    }
  }

  const reasons: string[] = [];
  if (weak_response_count > 0) reasons.push("FIELD_MEMORY_WEAK_RESPONSE");
  if (execution_deviation_count > 0) reasons.push("FIELD_MEMORY_EXECUTION_DEVIATION");
  if (low_reliability_count > 0) reasons.push("FIELD_MEMORY_LOW_RELIABILITY");
  if (skill_failure_count > 0) reasons.push("FIELD_MEMORY_SKILL_FAILURE");

  return {
    weak_response_count,
    execution_deviation_count,
    low_reliability_count,
    skill_failure_count,
    memory_refs,
    reasons,
  };
}
