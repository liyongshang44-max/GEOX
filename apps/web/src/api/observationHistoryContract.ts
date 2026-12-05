import type { HistoricalForecast, HistoricalForecastRun, ForecastPoint, AdrEvidence, ScientificResult, NativeRef } from "./managerWorkspaceV1";
// R1 Observe: customer display contract only. No scientific inference or write authority.
export type ObservationRow = {
  factId: string; factHash: string; sourceRecordId: string; sourceRecordHash: string;
  datasetId: string; sourceId: string | null; sourceVersion: string | null; usePolicy: string;
  observedAt: string; value: number; depthMm: number; quality: "PASS" | "LIMITED";
  seasonId: string; zoneId: string; limitations: string[]; approvalRef: string;
};
export type CookObservationView = 'latest' | 'recent';
export const COOK_OBSERVATION_FIELD = 'field_test_cook_station_context';
export const COOK_OBSERVATION_DEPTHS = [50.8,101.6,203.2,508,1016] as const;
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
  const root = obj(raw);
  if (root.schema_version !== "geox.product-api.response.v1") fail();
  return parseObservationProjection(root.projection, fieldRef);
}

function parseObservationProjection(raw: unknown, fieldRef: string, view?: CookObservationView): ObservationPage {
  const p = obj(raw), e = obj(p.envelope), scope = obj(e.subject_scope), page = obj(p.page);
  if (p.schema_version !== "geox.field-observation-history-projection.v1" ||
      e.projection_type !== "EVIDENCE_CASE" || e.projection_semantics !== "HISTORICAL_REPLAY" ||
      e.non_authoritative !== true || e.authority_ceiling !== "NON_AUTHORITATIVE_PRODUCT_PROJECTION_ONLY" ||
      p.current_condition_effect !== "NO_PROMOTION" || p.field_ref !== fieldRef || scope.field_id !== fieldRef ||
      page.order !== (view==='recent'?"OBSERVED_AT_DESC_FACT_ID_DESC":"OBSERVED_AT_ASC_FACT_ID_ASC") || page.view !== view ||
      (view!==undefined&&fieldRef!==COOK_OBSERVATION_FIELD) ||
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
  if(view!==undefined&&rows.some(r=>r.datasetId!=='usda_awdb_scan_2198_hourly_v1'||!COOK_OBSERVATION_DEPTHS.some(d=>d===r.depthMm)))fail();
  if(view==='latest'&&(nextCursor!==null||new Set(rows.map(r=>r.depthMm)).size!==rows.length))fail();
  if(view==='recent'&&rows.some((r,i)=>i>0&&Date.parse(r.observedAt)>Date.parse(rows[i-1].observedAt)))fail();
  return { fieldRef, status: p.status, rows, nextCursor, asOf, reasons };
}

// The same native projection, transported through the independently authorized
// Manager endpoint. Do not synthesize a Client envelope or convert roles.
export function parseManagerObservationPage(raw: unknown, fieldRef: string, view?: CookObservationView): ObservationPage {
  const root = obj(raw);
  if (root.ok !== true) fail();
  return parseObservationProjection(root, fieldRef, view);
}

export type ManagerObserveTransport = (path: string, init: RequestInit) => Promise<Response>;
export type ManagerObserveField = { field_id: string; name: string; area_ha: number | null; field_updated_ts_ms: number };
const managerFieldId = (id: unknown): string => {
  if (typeof id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(id)) fail();
  return id;
};
export function managerObservationHistoryPath(fieldRef: string, cursor: string | null, view?: CookObservationView): string {
  managerFieldId(fieldRef);
  const q = new URLSearchParams({ limit: "50" });
  if(view!==undefined){if(fieldRef!==COOK_OBSERVATION_FIELD||(view!=='recent'&&view!=='latest')||(view==='latest'&&cursor!==null))fail();q.set('view',view);}
  if (cursor !== null) {
    if (!cursor || cursor.length > 4096) fail();
    q.set("cursor", cursor);
  }
  return "/api/v1/manager/fields/" + encodeURIComponent(fieldRef) + "/observations?" + q.toString();
}
async function managerRead(transport: ManagerObserveTransport, path: string): Promise<unknown> {
  const r = await transport(path, {method:"GET", cache:"no-store", redirect:"error", credentials:"same-origin", headers:{accept:"application/json"}});
  if (!r.ok) throw new Error("MANAGER_OBSERVE_READ_REJECTED");
  return r.json();
}
export async function readManagerObserveFields(transport: ManagerObserveTransport): Promise<ManagerObserveField[]> {
  const root = obj(await managerRead(transport, "/api/v1/manager/fields"));
  if (root.ok !== true || !Array.isArray(root.fields) || root.fields.length > 100) fail();
  const seen = new Set<string>();
  return root.fields.map(raw => {
    const f = obj(raw), field_id = managerFieldId(f.field_id);
    const name = f.name, area_ha = f.area_ha, field_updated_ts_ms = f.field_updated_ts_ms;
    if (seen.has(field_id) || typeof name !== "string" ||
        (area_ha !== null && (typeof area_ha !== "number" || !Number.isFinite(area_ha))) ||
        typeof field_updated_ts_ms !== "number" || !Number.isSafeInteger(field_updated_ts_ms) || field_updated_ts_ms < 0) fail();
    seen.add(field_id);
    return {field_id, name, area_ha, field_updated_ts_ms};
  });
}
export async function readManagerObservationHistory(transport: ManagerObserveTransport, fieldRef: string, cursor: string | null, view?: CookObservationView): Promise<ObservationPage> {
  return parseManagerObservationPage(await managerRead(transport, managerObservationHistoryPath(fieldRef, cursor, view)), fieldRef, view);
}

// P-22: consume the existing native archive projection. A missing grant is not
// a forecast, and a historical model estimate is never a current observation.
export function managerHistoricalForecastPath(fieldRef: string): string {
  return "/api/v1/manager/fields/" + encodeURIComponent(managerFieldId(fieldRef)) + "/historical-forecast";
}
function forecastId(v: unknown): string {
  const x = text(v);
  if (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x)) fail();
  return x;
}
function forecastHash(v: unknown): string {
  const x = text(v);
  if (!/^sha256:[a-f0-9]{64}$/.test(x)) fail();
  return x;
}
function forecastRef(v: unknown) {
  const r = obj(v);
  return {fact_id:forecastId(r.fact_id), object_id:forecastId(r.object_id), determinism_hash:forecastHash(r.determinism_hash)};
}
function forecastDecimal(v: unknown): string {
  const x = text(v);
  if (!/^-?\d+\.\d{6}$/.test(x) || !Number.isFinite(Number(x))) fail();
  return x;
}
function forecastPoints(v: unknown, issuedAt: string, length: number): ForecastPoint[] {
  if (!Array.isArray(v) || v.length !== length) fail();
  return v.map((raw,i) => {
    const p = obj(raw);
    const target_time = instant(p.target_time);
    if (p.horizon_hour !== i+1 || target_time !== new Date(Date.parse(issuedAt)+(i+1)*3600000).toISOString()) fail();
    return {horizon_hour:i+1,target_time,storage_mean_mm:forecastDecimal(p.storage_mean_mm),storage_variance_mm2:forecastDecimal(p.storage_variance_mm2),available_water_fraction:forecastDecimal(p.available_water_fraction),determinism_hash:text(p.determinism_hash)};
  });
}
export type ManagerHistoricalForecastView = HistoricalForecast & {
  approvalRef?: string;
  scope?: {tenant_id:string;project_id:string;group_id:string;field_id:string;season_id:string;zone_id:string};
};
export function parseManagerHistoricalForecast(raw: unknown, fieldRef: string): ManagerHistoricalForecastView {
  managerFieldId(fieldRef);
  const p = obj(raw);
  if (p.ok !== true || p.semantics !== "HISTORICAL_MODEL_ESTIMATES_AND_NOT_EXECUTED_SCENARIOS" ||
      p.action_authority !== false || p.current_condition_effect !== "NO_PROMOTION" ||
      (p.status !== "AVAILABLE" && p.status !== "UNAVAILABLE") || !Array.isArray(p.runs) || p.runs.length>24) fail();
  const base = {action_authority:false as const,current_condition_effect:"NO_PROMOTION" as const};
  if (p.status === "UNAVAILABLE") {
    if (p.runs.length || p.scope !== undefined || p.approval_ref !== undefined) fail();
    return {...base,status:"UNAVAILABLE",runs:[]};
  }
  if (!p.runs.length) fail();
  const scope = obj(p.scope);
  const binding = {tenant_id:forecastId(scope.tenant_id),project_id:forecastId(scope.project_id),group_id:forecastId(scope.group_id),field_id:forecastId(scope.field_id),season_id:forecastId(scope.season_id),zone_id:forecastId(scope.zone_id)};
  if (binding.field_id !== fieldRef) fail();
  const approvalRef = forecastId(p.approval_ref);
  const factIds = new Set<string>(), objectIds = new Set<string>();
  const register = (ref: ReturnType<typeof forecastRef>) => {
    if (factIds.has(ref.fact_id) || objectIds.has(ref.object_id)) fail();
    factIds.add(ref.fact_id);objectIds.add(ref.object_id);
    return ref;
  };
  const options = [["NO_ACTION","0.000000"],["IRRIGATE_NOW_15MM","15.000000"],["IRRIGATE_NOW_25MM","25.000000"]];
  const runs: HistoricalForecastRun[] = p.runs.map(raw => {
    const r = obj(raw), forecast_ref = register(forecastRef(r.forecast_ref)), issued_at = instant(r.issued_at);
    if (!issued_at.endsWith(":00:00.000Z") || new Date(Date.parse(issued_at)).toISOString()!==issued_at || Date.parse(issued_at)>Date.now()) fail();
    const status = r.status;
    if (status !== "COMPLETED" && status !== "BLOCKED") fail();
    const reason_codes = strings(r.reason_codes), source_posterior_ref = forecastId(r.source_posterior_ref);
    forecastHash(r.source_posterior_hash);
    if (status==="COMPLETED" ? reason_codes.length!==0 : !reason_codes.length) fail();
    const points = forecastPoints(r.points,issued_at,status==="COMPLETED"?72:0);
    let scenarios: HistoricalForecastRun["scenarios"] = null;
    if (r.scenarios !== null) {
      const ss = obj(r.scenarios);
      register(forecastRef(ss.scenario_ref));
      if (status!=="COMPLETED" || !Array.isArray(ss.options) || ss.options.length!==options.length) fail();
      scenarios={options:ss.options.map((raw,i)=>{
        const o=obj(raw);
        if(o.option_id!==options[i][0]||o.requested_irrigation_mm!==options[i][1]||o.execution_status!=="NOT_EXECUTED")fail();
        return {option_id:options[i][0],requested_irrigation_mm:options[i][1],execution_status:"NOT_EXECUTED" as const,points:forecastPoints(o.points,issued_at,72)};
      })};
    }
    return {forecast_ref,issued_at,status,source_posterior_ref,reason_codes,points,scenarios};
  });
  return {...base,status:"AVAILABLE",scope:binding,approvalRef,runs};
}
export async function readManagerHistoricalForecast(transport: ManagerObserveTransport, fieldRef: string): Promise<ManagerHistoricalForecastView> {
  return parseManagerHistoricalForecast(await managerRead(transport,managerHistoricalForecastPath(fieldRef)),fieldRef);
}

export type ManagerReviewSummary={review_id:string;created_at:string;crop_codes:string[];target_start_date:string;target_end_date:string};
export type ManagerReviewInventory={reviews:ManagerReviewSummary[];more_history_available:boolean};
export function managerReviewPath(fieldRef:string,reviewId?:string,kind?:"scientific-result"|"knowledge-evidence"):string {
 const base="/api/v1/manager/fields/"+encodeURIComponent(managerFieldId(fieldRef))+"/crop-reviews";
 if(reviewId===undefined&&kind===undefined)return base;
 if(!kind||!["scientific-result","knowledge-evidence"].includes(kind))fail();
 return base+"/"+encodeURIComponent(managerFieldId(reviewId))+"/"+kind;
}
const dateOnly=(v:unknown):string=>{const d=text(v);if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)fail();return d;};
export function parseManagerReviewInventory(raw:unknown):ManagerReviewInventory {
 const p=obj(raw);
 if(p.ok!==true||!Array.isArray(p.reviews)||p.reviews.length>100||typeof p.more_history_available!=="boolean")fail();
 const seen=new Set<string>();
 const reviews=p.reviews.map(raw=>{
  const r=obj(raw),i=obj(r.intent),review_id=managerFieldId(r.review_id);
  if(seen.has(review_id)||r.action_authority!==false||r.status!=="PENDING_NATIVE_ASSESSMENT"||i.review_id!==review_id||i.question_type!=="CROP_SUITABILITY_REVIEW")fail();
  seen.add(review_id);
  const crop_codes=strings(i.crop_codes),target_start_date=dateOnly(i.target_start_date),target_end_date=dateOnly(i.target_end_date);
  if(crop_codes.length<2||crop_codes.length>5||new Set(crop_codes).size!==crop_codes.length||crop_codes.some(c=>!/^[A-Z][A-Z0-9_]{0,63}$/.test(c))||target_start_date>target_end_date)fail();
  return {review_id,created_at:instant(r.created_at),crop_codes,target_start_date,target_end_date};
 });
 return {reviews,more_history_available:p.more_history_available};
}
function nativeRef(v:unknown,kind?:string):NativeRef {
 const r=obj(v),k=text(r.kind);if(kind&&k!==kind)fail();
 return {kind:k,logical_id:text(r.logical_id),version:text(r.version),semantic_hash:forecastHash(r.semantic_hash)};
}
function resultBase(raw:unknown,reviewId:string,schema:string) {
 const p=obj(raw);
 if(p.ok!==true||p.schema_version!==schema||p.review_id!==managerFieldId(reviewId)||p.action_authority!==false||! /^[a-f0-9]{64}$/.test(text(p.basis_sha256)))fail();
 return p;
}
function currentDisplay(v:unknown):string {
 const d=instant(v),ms=Date.parse(d);if(ms<=Date.now()||ms>Date.now()+60000)fail();return d;
}
const member=(v:unknown,allowed:string[]):string=>{const x=text(v);if(!allowed.includes(x))fail();return x;};
export type ManagerScientificView=ScientificResult&{valid_until?:string;approval_ref?:string};
export function parseManagerScientificResult(raw:unknown,reviewId:string):ManagerScientificView {
 const p=resultBase(raw,reviewId,"geox.manager-scientific-result.v1");
 if(p.semantics!=="HISTORICAL_RECORDED_APPLICABILITY_NOT_CURRENT_RECOMMENDATION"||!Array.isArray(p.assessments)||p.assessments.length>64)fail();
 const display_status=member(p.display_status,["NO_COMPLETED_ASSESSMENTS","DISPLAY_PERMISSION_NOT_ESTABLISHED","AUTHORIZED_RECORDED_RESULT"]),status=forecastId(p.status);
 const base={display_status,status,semantics:p.semantics as string,action_authority:false as const};
 if(display_status!=="AUTHORIZED_RECORDED_RESULT"){
  if(p.assessments.length||p.approval_ref!==undefined||p.valid_until!==undefined)fail();
  return {...base,assessments:[]};
 }
 if(!p.assessments.length||!["NATIVE_ASSESSMENTS_RECORDED","NATIVE_PER_CROP_EVALUATIONS_RECORDED"].includes(status))fail();
 const valid_until=currentDisplay(p.valid_until),approval_ref=forecastId(p.approval_ref),seen=new Set<string>();
 const assessments=p.assessments.map(raw=>{
  const a=obj(raw),assessment_ref=nativeRef(a.assessment_ref,"ApplicabilityAssessment");
  if(seen.has(assessment_ref.semantic_hash)||! /^[a-f0-9]{64}$/.test(text(a.response_sha256))||!Array.isArray(a.conditions)||a.conditions.length>1000)fail();
  seen.add(assessment_ref.semantic_hash);
  const crop_code=a.crop_code===undefined?undefined:member(a.crop_code,["CORN","SOYBEAN"]) as "CORN"|"SOYBEAN";
  const knowledge_ref=a.knowledge_ref===undefined?undefined:nativeRef(a.knowledge_ref);
  return {assessment_ref,response_sha256:text(a.response_sha256),...(crop_code?{crop_code}:{}),...(knowledge_ref?{knowledge_ref}:{}),
   transport_status:member(a.transport_status,["DIRECTLY_APPLICABLE","APPLICABLE_WITH_GOVERNED_TRANSFORM","CALIBRATION_REQUIRED","BOUNDED_EXTRAPOLATION","UNRESOLVED","CONFLICT","NOT_RELEVANT"]),
   scientific_use_status:member(a.scientific_use_status,["QUALIFIED","PROHIBITED","REVOKED","UNQUALIFIED"]),decision_relevance:member(a.decision_relevance,["MATERIAL","NOT_RELEVANT"]),runtime_use:member(a.runtime_use,["ALLOWED","CONDITIONAL","BLOCKED"]),
   conditions:a.conditions.map(raw=>{const c=obj(raw);return {semantic_id:forecastId(c.semantic_id),status:member(c.status,["MATCH","MISMATCH","UNKNOWN","AMBIGUOUS","TRANSFORMABLE","INVALID"])};}),
   missing_context_semantic_ids:strings(a.missing_context_semantic_ids),required_calibration_codes:strings(a.required_calibration_codes),unsupported_constraint_codes:strings(a.unsupported_constraint_codes)};
 });
 return {...base,assessments,valid_until,approval_ref};
}
function evidenceText(v:unknown):string {
 if(typeof v!=="string"||!v.trim()||v.length>2000||/[\x00-\x1f\x7f]|s3-private:|Bearer\s/i.test(v))fail();return v;
}
function evidenceStrings(v:unknown):string[]{if(!Array.isArray(v)||v.length>64)fail();return v.map(evidenceText);}
export function parseManagerKnowledgeEvidence(raw:unknown,reviewId:string):AdrEvidence {
 const p=resultBase(raw,reviewId,"geox.manager-adr-evidence.v1");
 if(p.authority_class!=="RETRIEVAL_EVIDENCE_NON_SCIENTIFIC"||p.applicability_authority!==false||!Array.isArray(p.items)||p.items.length>32)fail();
 const display_status=member(p.display_status,["NO_COMPLETED_RETRIEVAL","NO_RETRIEVED_KNOWLEDGE","DISPLAY_PERMISSION_NOT_ESTABLISHED","AUTHORIZED_RECORDED_EVIDENCE"]);
 const question_crops=strings(p.question_crops),coverage_crops=strings(p.coverage_crops),missing_crops=strings(p.missing_crops);
 const base={display_status,authority_class:"RETRIEVAL_EVIDENCE_NON_SCIENTIFIC" as const,action_authority:false as const,applicability_authority:false as const,question_crops,coverage_crops,missing_crops};
 if(display_status!=="AUTHORIZED_RECORDED_EVIDENCE"){
  if(p.items.length||coverage_crops.length||missing_crops.length||p.valid_until!==undefined||p.approval_ref!==undefined||(p.crop_retrievals!==undefined&&(!Array.isArray(p.crop_retrievals)||p.crop_retrievals.length)))fail();
  return {...base,items:[]};
 }
 const valid_until=currentDisplay(p.valid_until);if(!p.items.length)fail();
 const items=p.items.map(raw=>{
  const i=obj(raw),publication=obj(i.publication);
  const allowed=["doi","journal","citation","publisher","year","authors","attribution","license","license_url","modification_notice"];
  if(Object.keys(publication).some(k=>!allowed.includes(k)))fail();
  const safePublication=Object.fromEntries(Object.entries(publication).map(([k,v])=>[k,evidenceText(v)]));
  if(safePublication.license!==undefined&&(safePublication.license!=="CC-BY-4.0"||safePublication.license_url!=="https://creativecommons.org/licenses/by/4.0/"||!safePublication.attribution||!safePublication.modification_notice))fail();
  const crop_code=member(i.crop_code,question_crops),rights_checked_at=instant(i.rights_checked_at);
  if(Date.parse(rights_checked_at)>Date.now()||Date.now()-Date.parse(rights_checked_at)>60000||!Array.isArray(i.rights_grant_refs)||!i.rights_grant_refs.length||i.rights_grant_refs.length>32)fail();
  return {knowledge_ref:nativeRef(i.knowledge_ref,"QualifiedKnowledge"),source_ref:nativeRef(i.source_ref,"Source"),artifact_ref:nativeRef(i.artifact_ref,"SourceArtifact"),claim_ref:nativeRef(i.claim_ref,"Claim"),qualification_ref:nativeRef(i.qualification_ref,"ScientificQualificationDecision"),artifact_sha256:forecastHash(i.artifact_sha256),crop_code,source_title:evidenceText(i.source_title),publication:safePublication,summary:evidenceText(i.summary),allowed_use:evidenceText(i.allowed_use),limitations:evidenceStrings(i.limitations),conditions:evidenceStrings(i.conditions),inspection_ref:nativeRef(i.inspection_ref,"AuthorizationDecisionAudit"),rights_policy_ref:nativeRef(i.rights_policy_ref,"RightsPolicy"),rights_grant_refs:i.rights_grant_refs.map(x=>nativeRef(x,"RightsGrant")),rights_checked_at};
 });
 const approval_ref=p.approval_ref===undefined?undefined:text(p.approval_ref);
 const retrieval_ref=p.retrieval_ref===undefined?undefined:nativeRef(p.retrieval_ref,"KnowledgeRetrievalResult");
 const knowledge_release_ref=nativeRef(p.knowledge_release_ref,"KnowledgeRelease");
 let crop_retrievals:AdrEvidence["crop_retrievals"];
 if(p.crop_retrievals!==undefined){
  if(!Array.isArray(p.crop_retrievals)||p.crop_retrievals.length!==2)fail();
  crop_retrievals=p.crop_retrievals.map(raw=>{const c=obj(raw);if(!Array.isArray(c.knowledge_refs)||!c.knowledge_refs.length||c.knowledge_refs.length>32)fail();return {crop_code:member(c.crop_code,question_crops),retrieval_ref:nativeRef(c.retrieval_ref,"KnowledgeRetrievalResult"),approval_ref:text(c.approval_ref),knowledge_refs:c.knowledge_refs.map(x=>nativeRef(x,"QualifiedKnowledge"))};});
  if(new Set(crop_retrievals.map(x=>x.crop_code)).size!==2)fail();
 }else if(!approval_ref||!retrieval_ref)fail();
 if(new Set(items.map(i=>i.knowledge_ref.semantic_hash)).size!==items.length||JSON.stringify([...new Set(items.map(i=>i.crop_code))].sort())!==JSON.stringify([...coverage_crops].sort())||JSON.stringify(question_crops.filter(c=>!coverage_crops.includes(c)))!==JSON.stringify(missing_crops))fail();
 return {...base,items,valid_until,approval_ref,retrieval_ref,knowledge_release_ref,crop_retrievals};
}
export async function readManagerReviewInventory(transport:ManagerObserveTransport,fieldRef:string){return parseManagerReviewInventory(await managerRead(transport,managerReviewPath(fieldRef)));}
export async function readManagerScientificResult(transport:ManagerObserveTransport,fieldRef:string,reviewId:string){return parseManagerScientificResult(await managerRead(transport,managerReviewPath(fieldRef,reviewId,"scientific-result")),reviewId);}
export async function readManagerKnowledgeEvidence(transport:ManagerObserveTransport,fieldRef:string,reviewId:string){return parseManagerKnowledgeEvidence(await managerRead(transport,managerReviewPath(fieldRef,reviewId,"knowledge-evidence")),reviewId);}
