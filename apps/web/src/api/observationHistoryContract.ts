// R1 Observe: customer display contract only. No scientific inference or write authority.
export type ObservationRow = {
  factId: string; factHash: string; sourceRecordId: string; sourceRecordHash: string;
  datasetId: string; sourceId: string | null; sourceVersion: string | null; usePolicy: string;
  observedAt: string; value: number; depthMm: number; quality: "PASS" | "LIMITED";
  seasonId: string; zoneId: string; limitations: string[]; approvalRef: string;
};
export type ObservationPage = {
  fieldRef: string; status: "AVAILABLE" | "UNAVAILABLE"; rows: ObservationRow[];
  nextCursor: string | null; asOf: string; reasons: string[];
};

function fail(): never { throw new Error("OBSERVATION_RESPONSE_CONTRACT_MISMATCH"); }
function obj(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== "object" || Array.isArray(v)) fail();
  return v as Record<string, unknown>;
}
function text(v: unknown): string {
  if (typeof v !== "string" || !v.trim() || /s3-private:|Bearer\s|https?:\/\//i.test(v)) fail();
  return v;
}
function optionalText(v: unknown): string | null { return v == null ? null : text(v); }
function instant(v: unknown): string {
  const s = text(v);
  if (!/(Z|[+-]\d\d:\d\d)$/.test(s) || !Number.isFinite(Date.parse(s))) fail();
  return s;
}
function strings(v: unknown): string[] { if (!Array.isArray(v)) fail(); return v.map(text); }
function hash(v: unknown): string {
  const s = text(v);
  if (!/^(sha256:)?[0-9a-f]{64}$/.test(s)) fail();
  return s;
}
export function observationHistoryPath(fieldRef: string, cursor: string | null): string {
  if (!/^[A-Za-z0-9_.:-]{1,128}$/.test(fieldRef)) fail();
  const q = new URLSearchParams({ limit: "50" });
  if (cursor !== null) {
    if (!cursor || cursor.length > 4096) fail();
    q.set("cursor", cursor);
  }
  return "/api/product/v1/fields/" + encodeURIComponent(fieldRef) + "/observations?" + q.toString();
}

export function parseObservationPage(raw: unknown, fieldRef: string): ObservationPage {
  const root = obj(raw), p = obj(root.projection), e = obj(p.envelope), scope = obj(e.subject_scope), page = obj(p.page);
  if (root.schema_version !== "geox.product-api.response.v1" ||
      p.schema_version !== "geox.field-observation-history-projection.v1" ||
      e.projection_type !== "EVIDENCE_CASE" || e.projection_semantics !== "HISTORICAL_REPLAY" ||
      e.non_authoritative !== true || e.authority_ceiling !== "NON_AUTHORITATIVE_PRODUCT_PROJECTION_ONLY" ||
      p.current_condition_effect !== "NO_PROMOTION" || p.field_ref !== fieldRef || scope.field_id !== fieldRef ||
      page.order !== "OBSERVED_AT_ASC_FACT_ID_ASC" ||
      (p.status !== "AVAILABLE" && p.status !== "UNAVAILABLE") ||
      !Array.isArray(p.items) || p.count !== p.items.length || p.items.length > 50) fail();
  const asOf = instant(page.as_of);
  const reasons = strings(p.limitation_reason_codes);
  const nextCursor = p.next_cursor === null ? null : text(p.next_cursor);
  if (nextCursor !== null && (nextCursor.length > 4096 || !p.items.length)) fail();
  if (p.status === "UNAVAILABLE" && (p.items.length !== 0 || nextCursor !== null)) fail();
  const seen = new Set<string>();
  const rows = p.items.map((rawItem): ObservationRow => {
    const i = obj(rawItem), s = obj(i.scope), m = obj(i.measurement), t = obj(i.time);
    const q = obj(i.quality), use = obj(i.data_use), source = obj(i.source_reference);
    if (s.field_id !== fieldRef || ["tenant_id", "project_id", "group_id"].some(k => !text(scope[k]) || s[k] !== scope[k]) ||
        i.fact_type !== "soil_moisture_observation_v1" || i.fact_source !== "mcft_cap09_external_formal_evidence_v1" ||
        i.historical !== true || use.customer_visible !== true || use.raw_evidence_exposed !== false ||
        use.permission !== "CANONICAL_OBSERVATION_DISPLAY" || m.quantity_kind !== "VOLUMETRIC_WATER_CONTENT" ||
        m.unit !== "fraction" || m.spatial_support !== "NEAR_SITE_POINT_SUPPORT" ||
        m.direct_field_equivalence !== false || m.direct_root_zone_equivalence !== false ||
        typeof m.value !== "number" || !Number.isFinite(m.value) ||
        typeof m.measurement_depth_mm !== "number" || !Number.isFinite(m.measurement_depth_mm) || m.measurement_depth_mm <= 0 ||
        t.role !== "OBSERVED_AT" || t.precision !== "INSTANT" || t.timezone_status !== "EXPLICIT_OFFSET" ||
        (q.status !== "PASS" && q.status !== "LIMITED") || source.origin_source_kind !== "EXTERNAL_PUBLIC_RESEARCH_DATASET") fail();
    const factId = text(i.fact_id);
    if (seen.has(factId)) fail();
    seen.add(factId);
    const observedAt = instant(t.observed_at);
    if (Date.parse(observedAt) > Date.parse(asOf)) fail();
    return { factId, factHash: hash(i.fact_content_hash), sourceRecordId: text(i.source_record_id),
      sourceRecordHash: hash(i.source_record_hash), datasetId: text(i.dataset_id),
      sourceId: optionalText(source.origin_source_id), sourceVersion: optionalText(source.source_version),
      usePolicy: text(source.use_policy_ref), observedAt, value: m.value, depthMm: m.measurement_depth_mm,
      quality: q.status, seasonId: text(s.season_id), zoneId: text(s.zone_id),
      limitations: strings(i.limitations), approvalRef: text(use.approval_ref) };
  });
  return { fieldRef, status: p.status, rows, nextCursor, asOf, reasons };
}
