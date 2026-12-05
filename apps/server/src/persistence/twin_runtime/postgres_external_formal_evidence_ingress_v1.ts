// MCFT-CAP-09 S6-EA5C1 restricted canonical External Evidence ingress.
// Boundary: append-only public.facts writer for the exact Amendment-05 External scope/five-source profile.
// Only a self-consistent EA3 canonicalization result may enter this writer, and durable raw verification
// MUST succeed before any facts transaction is opened.

import crypto from "node:crypto";
import type { Pool, PoolClient } from "pg";

import { semanticHashV1 } from "../../domain/twin_runtime/canonical_identity_v1.js";
import {
  MCFT_CAP09_EXTERNAL_FORMAL_FUTURE_ET0_BINDING_ID_V1,
  MCFT_CAP09_EXTERNAL_FORMAL_FUTURE_WEATHER_BINDING_ID_V1,
  MCFT_CAP09_EXTERNAL_FORMAL_HISTORICAL_ET0_BINDING_ID_V1,
  MCFT_CAP09_EXTERNAL_FORMAL_RAINFALL_BINDING_ID_V1,
  MCFT_CAP09_EXTERNAL_FORMAL_SOIL_BINDING_ID_V1,
} from "../../domain/twin_runtime/external_formal_evidence_binding_profile_v1.js";
import { MCFT_CAP09_EXTERNAL_FORMAL_SCOPE_V1 } from "../../domain/twin_runtime/external_formal_runtime_config_v1.js";
import {
  MCFT_CAP09_EXTERNAL_EVIDENCE_PIPELINE_VERSION_V1,
  type CanonicalizedExternalEvidenceResultV1,
} from "../../external_evidence/mcft_cap09_external_collector_canonicalizer_v1.js";
import type {
  RawEvidenceRetentionVerificationPortV1,
  VerifyRetainedRawEvidenceInputV1,
} from "../../external_evidence/s3_compatible_raw_evidence_retention_adapter_v1.js";
import type { CanonicalReplayEvidenceRecordV1, TwinScopeKeyV1 } from "../../runtime/twin_runtime/ports.js";

export const MCFT_CAP09_EXTERNAL_FORMAL_EVIDENCE_INGRESS_ID_V1 =
  "MCFT_CAP09_EXTERNAL_FORMAL_EVIDENCE_INGRESS_V1" as const;
export const MCFT_CAP09_EXTERNAL_FORMAL_EVIDENCE_FACT_SOURCE_V1 =
  "mcft_cap09_external_formal_evidence_v1" as const;

export type ExternalFormalEvidenceIngressResultV1 = {
  ingress_id: typeof MCFT_CAP09_EXTERNAL_FORMAL_EVIDENCE_INGRESS_ID_V1;
  status: "INSERTED" | "EXISTING_IDEMPOTENT_SUCCESS";
  fact_id: string;
  record_type: string;
  source_record_id: string;
  source_record_hash: string;
  retention_ref: string;
  raw_sha256: string;
  raw_bytes: number;
  canonical_fact_write_count: 0 | 1;
};

export type PreparedExternalFormalEvidenceIngressV1 = {
  record: CanonicalReplayEvidenceRecordV1;
  event_time: string;
  raw_proof: VerifyRetainedRawEvidenceInputV1;
  fact_id: string;
  identity_key: string;
  requested_semantic_hash: string;
};

type EvidenceAuthorityV1 = {
  binding_id: string;
  epistemic_class: "OBSERVED" | "ESTIMATED" | "ASSUMED";
  event_time_field: "observed_at" | "interval_end" | "issued_at";
};

type TransactionClientV1 = Pick<PoolClient, "query">;

const AUTHORITY_BY_RECORD_TYPE_V1: Readonly<Record<string, EvidenceAuthorityV1>> = {
  soil_moisture_observation_v1: { binding_id: MCFT_CAP09_EXTERNAL_FORMAL_SOIL_BINDING_ID_V1, epistemic_class: "OBSERVED", event_time_field: "observed_at" },
  observed_rainfall_v1: { binding_id: MCFT_CAP09_EXTERNAL_FORMAL_RAINFALL_BINDING_ID_V1, epistemic_class: "OBSERVED", event_time_field: "interval_end" },
  historical_et0_estimate_v1: { binding_id: MCFT_CAP09_EXTERNAL_FORMAL_HISTORICAL_ET0_BINDING_ID_V1, epistemic_class: "ESTIMATED", event_time_field: "interval_end" },
  future_weather_assumption_v1: { binding_id: MCFT_CAP09_EXTERNAL_FORMAL_FUTURE_WEATHER_BINDING_ID_V1, epistemic_class: "ASSUMED", event_time_field: "issued_at" },
  future_et0_assumption_v1: { binding_id: MCFT_CAP09_EXTERNAL_FORMAL_FUTURE_ET0_BINDING_ID_V1, epistemic_class: "ASSUMED", event_time_field: "issued_at" },
};


// TEST_ONLY station context: no actual field boundary or current crop assertion.
// The default formal KBS writer and production fenced SQL remain unchanged.
export const COOK_AWDB_TEST_SCOPE_V1=Object.freeze({tenant_id:'tenant_test_cook',project_id:'project_test_cook',group_id:'group_test_cook',field_id:'field_test_cook_station_context',season_id:'season_test_winter_wheat',zone_id:'zone_test_station_context'});
export const COOK_AWDB_TEST_DB_V1='geox_cook_product_test';
export const COOK_AWDB_TEST_ROLE_V1='geox_cook_test_writer';
export const COOK_AWDB_DATASET_V1='usda_awdb_scan_2198_hourly_v1';
export const COOK_AWDB_DEPTHS_V1=Object.freeze([50.8,101.6,203.2,508,1016]);
export function isCookAwdbTestObservationV1(record:CanonicalReplayEvidenceRecordV1):boolean{
 const s=record.source_payload,c=record.canonical_payload,d=c.measurement_depth_mm;
 const e=s.element as Record<string,unknown>|undefined;
 const depth=typeof d==='number'&&COOK_AWDB_DEPTHS_V1.includes(d)?d:null;
 const source='2198:WA:SCAN:SMS:1:'+depth;
 return Object.entries(COOK_AWDB_TEST_SCOPE_V1).every(([k,v])=>record[k as keyof TwinScopeKeyV1]===v)
  &&record.dataset_id===COOK_AWDB_DATASET_V1&&record.record_type==='soil_moisture_observation_v1'&&record.epistemic_class==='OBSERVED'
  &&depth!==null&&record.binding_id==='awdb_scan_sms_'+depth+'mm_v1'&&record.origin_source_id===source&&record.origin_source_kind==='EXTERNAL_PUBLIC_RESEARCH_DATASET'
  &&record.source_record_id===source+':'+record.role_time.observed_at&&s.station_triplet==='2198:WA:SCAN'&&s.station_latitude===46.78373&&s.station_longitude===-117.08008&&s.source_utc_offset_hours===-8&&s.use_policy_ref==='USDA_AWDB_PUBLIC_STATION_TEST_USE_V1'
  &&e?.elementCode==='SMS'&&e.ordinal===1&&e.storedUnitCode==='pct'&&e.derivedData===false&&Math.round(Number(e.heightDepth)*-254)/10===depth
  &&typeof s.raw_value==='number'&&s.raw_value>=0&&s.raw_value<=100&&c.value===s.raw_value/100&&c.unit==='fraction'&&c.quantity_kind==='VOLUMETRIC_WATER_CONTENT'
  &&c.spatial_support==='NEAR_SITE_POINT_SUPPORT'&&c.direct_field_equivalence===false&&c.direct_root_zone_equivalence===false
  &&record.quality.status==='LIMITED'&&record.quality.scientific_qualification==='NOT_ESTABLISHED'&&record.limitations.includes('TEST_ONLY_NO_PRODUCTION_AUTHORITY');
}

function requiredTextV1(value: unknown, code: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(code);
  return value.trim();
}

function canonicalIsoV1(value: unknown, code: string): string {
  const text = requiredTextV1(value, code);
  const parsed = Date.parse(text);
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString() !== text) throw new Error(code);
  return text;
}

function exactScopeV1(record: CanonicalReplayEvidenceRecordV1, expected: TwinScopeKeyV1): void {
  for (const field of ["tenant_id", "project_id", "group_id", "field_id", "season_id", "zone_id"] as const) {
    if (record[field] !== expected[field]) throw new Error(`EA5C1_EXTERNAL_SCOPE_MISMATCH:${field}`);
  }
}

function containsBinaryV1(value: unknown, seen = new Set<object>()): boolean {
  if (value instanceof Uint8Array || Buffer.isBuffer(value)) return true;
  if (!value || typeof value !== "object") return false;
  if (seen.has(value as object)) return false;
  seen.add(value as object);
  if (Array.isArray(value)) return value.some((item) => containsBinaryV1(item, seen));
  return Object.values(value as Record<string, unknown>).some((item) => containsBinaryV1(item, seen));
}

function assertNoForbiddenMarkersV1(record: CanonicalReplayEvidenceRecordV1): void {
  const text = JSON.stringify({
    dataset_id: record.dataset_id,
    origin_source_kind: record.origin_source_kind,
    origin_source_id: record.origin_source_id,
    binding_id: record.binding_id,
    limitations: record.limitations,
    source_payload: record.source_payload,
    canonical_payload: record.canonical_payload,
  });
  for (const marker of [
    "CONTROLLED_SYNTHETIC_REPLAY_PROXY", "CONTROLLED_REPLAY", '"runtime_mode":"REPLAY"',
    "field_c8_demo", "SIMULATED_DEV_ONLY", "DEBUG_ONLY",
  ]) {
    if (text.includes(marker)) throw new Error(`EA5C1_REPLAY_OR_DEBUG_AUTHORITY_FORBIDDEN:${marker}`);
  }
}

function objectRecordV1(value: unknown, code: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(code);
  return value as Record<string, unknown>;
}

function identityV1(record: CanonicalReplayEvidenceRecordV1): string {
  return [record.tenant_id, record.project_id, record.group_id, record.field_id, record.season_id, record.zone_id, record.dataset_id, record.record_type, record.source_record_id].join("|");
}

export function externalFormalEvidenceFactIdV1(record: CanonicalReplayEvidenceRecordV1): string {
  return `fact_external_evidence_${crypto.createHash("sha256").update(identityV1(record), "utf8").digest("hex")}`;
}

export function externalFormalEvidenceRevisionFactIdV1(record: CanonicalReplayEvidenceRecordV1): string {
  const sourceRecordHash = requiredTextV1(
    record.source_record_hash,
    "EA5C1_REVISION_SOURCE_RECORD_HASH_REQUIRED",
  );
  if (!/^sha256:[0-9a-f]{64}$/.test(sourceRecordHash)) {
    throw new Error("EA5C1_REVISION_SOURCE_RECORD_HASH_INVALID");
  }
  const revisionIdentity = identityV1(record) + "|revision|" + sourceRecordHash;
  return `fact_external_evidence_${crypto.createHash("sha256").update(revisionIdentity, "utf8").digest("hex")}`;
}

function parseFactRecordV1(value: unknown): CanonicalReplayEvidenceRecordV1 {
  const parsed = typeof value === "string" ? JSON.parse(value) : value;
  const envelope = objectRecordV1(parsed, "EA5C1_EXISTING_FACT_ENVELOPE_INVALID");
  return objectRecordV1(envelope.payload, "EA5C1_EXISTING_FACT_PAYLOAD_INVALID") as unknown as CanonicalReplayEvidenceRecordV1;
}

export function prepareExternalFormalEvidenceIngressV1(result: CanonicalizedExternalEvidenceResultV1): PreparedExternalFormalEvidenceIngressV1 {
  return prepareBoundExternalEvidenceIngressV1(result,false);
}
function prepareBoundExternalEvidenceIngressV1(result: CanonicalizedExternalEvidenceResultV1, cookTest:boolean): PreparedExternalFormalEvidenceIngressV1 {
  if (result.pipeline_version !== MCFT_CAP09_EXTERNAL_EVIDENCE_PIPELINE_VERSION_V1) throw new Error("EA5C1_EA3_PIPELINE_VERSION_REQUIRED");
  const record = result.record;
  exactScopeV1(record, cookTest?COOK_AWDB_TEST_SCOPE_V1:{ ...MCFT_CAP09_EXTERNAL_FORMAL_SCOPE_V1 });
  if(cookTest&&!isCookAwdbTestObservationV1(record))throw new Error('COOK_TEST_AWDB_BINDING_REQUIRED');
  if(cookTest&&(result.raw_provenance.provider_id!=='USDA_NRCS_AWDB'||result.raw_provenance.source_family!=='SCAN_HOURLY_STATION'||result.raw_provenance.use_policy_ref!=='USDA_AWDB_PUBLIC_STATION_TEST_USE_V1'||result.decoder.decoder_id!=='USDA_AWDB_SCAN_HOURLY_VWC_V1'))throw new Error('COOK_TEST_AWDB_PROVENANCE_REQUIRED');
  const authority:EvidenceAuthorityV1|undefined = cookTest?{binding_id:record.binding_id,epistemic_class:'OBSERVED',event_time_field:'observed_at'}:AUTHORITY_BY_RECORD_TYPE_V1[record.record_type];
  if (!authority) throw new Error(`EA5C1_RECORD_TYPE_NOT_AUTHORIZED:${record.record_type}`);
  if (record.binding_id !== authority.binding_id) throw new Error(`EA5C1_BINDING_NOT_AUTHORIZED:${record.record_type}`);
  if (record.epistemic_class !== authority.epistemic_class) throw new Error(`EA5C1_EPISTEMIC_CLASS_MISMATCH:${record.record_type}`);
  if (record.quality?.status !== "PASS" && record.quality?.status !== "LIMITED") throw new Error(`EA5C1_QUALITY_NOT_FORMAL_INGRESS_ELIGIBLE:${record.record_type}`);
  requiredTextV1(record.dataset_id, "EA5C1_DATASET_ID_REQUIRED");
  requiredTextV1(record.source_record_id, "EA5C1_SOURCE_RECORD_ID_REQUIRED");
  if (!Array.isArray(record.limitations) || record.limitations.length === 0 || !record.limitations.every((value) => typeof value === "string" && value.trim())) throw new Error("EA5C1_LIMITATIONS_REQUIRED");
  if (containsBinaryV1(record)) throw new Error("EA5C1_RAW_BINARY_IN_CANONICAL_FACT_FORBIDDEN");
  assertNoForbiddenMarkersV1(record);

  canonicalIsoV1(record.available_to_runtime_at, "EA5C1_AVAILABLE_TO_RUNTIME_AT_INVALID");
  const eventTime = canonicalIsoV1(record.role_time?.[authority.event_time_field], "EA5C1_EVENT_TIME_INVALID");
  if (Date.parse(eventTime) > Date.parse(record.available_to_runtime_at)) throw new Error("EA5C1_EVENT_AFTER_RUNTIME_AVAILABILITY");

  const sourcePayload = objectRecordV1(record.source_payload, "EA5C1_SOURCE_PAYLOAD_REQUIRED");
  const raw = objectRecordV1(sourcePayload.raw_provenance, "EA5C1_RAW_PROVENANCE_REQUIRED");
  const rawSha256 = requiredTextV1(raw.raw_sha256, "EA5C1_RAW_SHA256_REQUIRED");
  if (!/^sha256:[0-9a-f]{64}$/.test(rawSha256)) throw new Error("EA5C1_RAW_SHA256_INVALID");
  const rawBytes = raw.raw_bytes;
  if (!Number.isSafeInteger(rawBytes) || Number(rawBytes) <= 0) throw new Error("EA5C1_RAW_BYTES_INVALID");
  const retentionRef = requiredTextV1(raw.retention_ref, "EA5C1_RETENTION_REF_REQUIRED");
  if (!retentionRef.startsWith("s3-private://")) throw new Error("EA5C1_PRIVATE_S3_RETENTION_REF_REQUIRED");
  canonicalIsoV1(raw.retained_at, "EA5C1_RETAINED_AT_INVALID");
  if (raw.raw_payload_embedded !== false) throw new Error("EA5C1_RAW_PAYLOAD_EMBEDDED_FORBIDDEN");

  if (record.quality.raw_source_sha256 !== rawSha256 || record.quality.raw_retention_ref !== retentionRef || record.quality.raw_payload_embedded !== false) {
    throw new Error("EA5C1_RAW_PROVENANCE_QUALITY_BINDING_MISMATCH");
  }
  if (
result.raw_provenance.raw_sha256 !== rawSha256
    || result.raw_provenance.retention_ref !== retentionRef
    || result.raw_provenance.raw_bytes !== Number(rawBytes)
  ) {
    throw new Error("EA5C1_PIPELINE_RAW_PROVENANCE_MISMATCH");
  }
  if (result.decoder.decoder_id !== raw.decoder_id || result.decoder.decoder_version !== raw.decoder_version) {
    throw new Error("EA5C1_PIPELINE_DECODER_PROVENANCE_MISMATCH");
  }

  const canonicalPayloadHash = semanticHashV1(record.canonical_payload);
  if (result.canonical_payload_sha256 !== canonicalPayloadHash || record.quality.canonical_payload_sha256 !== canonicalPayloadHash) {
    throw new Error("EA5C1_CANONICAL_PAYLOAD_DIGEST_MISMATCH");
  }
  const requestedSemanticHash = semanticHashV1(record);
  if (result.record_semantic_sha256 !== requestedSemanticHash) throw new Error("EA5C1_RECORD_SEMANTIC_DIGEST_MISMATCH");

  const draftSourcePayload = structuredClone(sourcePayload);
  delete draftSourcePayload.raw_provenance;
  const expectedSourceRecordHash = semanticHashV1({
    source_record_id: record.source_record_id,
    raw_sha256: rawSha256,
    retention_ref: retentionRef,
    decoder_id: requiredTextV1(raw.decoder_id, "EA5C1_DECODER_ID_REQUIRED"),
    decoder_version: requiredTextV1(raw.decoder_version, "EA5C1_DECODER_VERSION_REQUIRED"),
    source_payload: draftSourcePayload,
  });
  if (record.source_record_hash !== expectedSourceRecordHash) throw new Error("EA5C1_SOURCE_RECORD_HASH_MISMATCH");

  return {
    record,
    event_time: eventTime,
    raw_proof: { retention_ref: retentionRef, retained_sha256: rawSha256, retained_bytes: Number(rawBytes) },
    fact_id: externalFormalEvidenceFactIdV1(record),
    identity_key: identityV1(record),
    requested_semantic_hash: requestedSemanticHash,
  };
}

export async function appendPreparedExternalFormalEvidenceUsingClientV1(
  client: TransactionClientV1,
  prepared: PreparedExternalFormalEvidenceIngressV1,
): Promise<ExternalFormalEvidenceIngressResultV1> {
  const record = prepared.record;
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [prepared.identity_key]);
  const existing = await client.query("SELECT record_json FROM facts WHERE fact_id=$1 LIMIT 2", [prepared.fact_id]);
  if (existing.rows.length > 1) throw new Error("EA5C1_FACT_ID_NOT_UNIQUE");
  if (existing.rows.length === 1) {
    const current = parseFactRecordV1(existing.rows[0].record_json);
    if (current.source_record_hash !== record.source_record_hash || semanticHashV1(current) !== prepared.requested_semantic_hash) throw new Error("EA5C1_SOURCE_IDENTITY_CONFLICT");
    return {
      ingress_id: MCFT_CAP09_EXTERNAL_FORMAL_EVIDENCE_INGRESS_ID_V1,
      status: "EXISTING_IDEMPOTENT_SUCCESS",
      fact_id: prepared.fact_id,
      record_type: record.record_type,
      source_record_id: record.source_record_id,
      source_record_hash: record.source_record_hash,
      retention_ref: prepared.raw_proof.retention_ref,
      raw_sha256: prepared.raw_proof.retained_sha256,
      raw_bytes: prepared.raw_proof.retained_bytes,
      canonical_fact_write_count: 0,
    };
  }

  await client.query(
    "INSERT INTO facts (fact_id,occurred_at,source,record_json) VALUES ($1,$2::timestamptz,$3,$4::jsonb)",
    [prepared.fact_id, prepared.event_time, MCFT_CAP09_EXTERNAL_FORMAL_EVIDENCE_FACT_SOURCE_V1, JSON.stringify({ type: record.record_type, payload: record })],
  );
  return {
    ingress_id: MCFT_CAP09_EXTERNAL_FORMAL_EVIDENCE_INGRESS_ID_V1,
    status: "INSERTED",
    fact_id: prepared.fact_id,
    record_type: record.record_type,
    source_record_id: record.source_record_id,
    source_record_hash: record.source_record_hash,
    retention_ref: prepared.raw_proof.retention_ref,
    raw_sha256: prepared.raw_proof.retained_sha256,
    raw_bytes: prepared.raw_proof.retained_bytes,
    canonical_fact_write_count: 1,
  };
}

export class PostgresExternalFormalEvidenceIngressV1 {
  constructor(private readonly pool: Pool, private readonly retentionVerifier: RawEvidenceRetentionVerificationPortV1) {}

  async appendCanonicalizedExternalEvidence(result: CanonicalizedExternalEvidenceResultV1): Promise<ExternalFormalEvidenceIngressResultV1> {
    const prepared = prepareExternalFormalEvidenceIngressV1(result);

    // Amendment-05 barrier: the durable private object is re-verified immediately before DB ingress.
    await this.retentionVerifier.verifyRetainedRawEvidence(prepared.raw_proof);

    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const receipt = await appendPreparedExternalFormalEvidenceUsingClientV1(client, prepared);
      await client.query("COMMIT");
      return receipt;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}

// Isolated TEST_ONLY writer composition. Reuses the same prepared-fact validator,
// append-only transaction, deterministic identity and raw retention verification.
// A normal production pool cannot call this path successfully.
export class PostgresCookAwdbTestEvidenceIngressV1 {
  constructor(private readonly pool:Pool,private readonly retentionVerifier:RawEvidenceRetentionVerificationPortV1){}
  async append(result:CanonicalizedExternalEvidenceResultV1,claim:{scope:TwinScopeKeyV1;lease_owner:string;fencing_token:bigint}){
    const prepared=prepareBoundExternalEvidenceIngressV1(result,true);
    exactScopeV1(prepared.record,claim.scope);
    await this.retentionVerifier.verifyRetainedRawEvidence(prepared.raw_proof);
    const client=await this.pool.connect();
    try{
      await client.query('BEGIN');
      const identity=(await client.query("SELECT current_database() AS db,current_user::text AS role,session_user::text AS session_role,rolsuper,rolcreatedb,rolcreaterole,rolbypassrls,rolreplication FROM pg_roles WHERE rolname=current_user")).rows[0];
      if(identity?.db!==COOK_AWDB_TEST_DB_V1||identity.role!==COOK_AWDB_TEST_ROLE_V1||identity.session_role!==COOK_AWDB_TEST_ROLE_V1||['rolsuper','rolcreatedb','rolcreaterole','rolbypassrls','rolreplication'].some(k=>identity[k]!==false))throw Error('COOK_TEST_DATABASE_IDENTITY_REQUIRED');
      const scope=COOK_AWDB_TEST_SCOPE_V1;
      const lease=(await client.query('SELECT 1 FROM public.external_evidence_producer_lease_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 AND season_id=$5 AND zone_id=$6 AND lease_owner=$7 AND fencing_token=$8 AND expires_at>transaction_timestamp() FOR UPDATE',[...Object.values(scope),claim.lease_owner,claim.fencing_token.toString()])).rows;
      if(lease.length!==1)throw Error('COOK_TEST_STALE_LEASE');
      const existing=(await client.query('SELECT source,occurred_at,record_json FROM public.facts WHERE fact_id=$1',[prepared.fact_id])).rows;
      if(existing.length>1)throw Error('COOK_TEST_FACT_NOT_UNIQUE');
      if(existing.length){
        const row=existing[0],old=parseFactRecordV1(row.record_json);
        if(row.source!==MCFT_CAP09_EXTERNAL_FORMAL_EVIDENCE_FACT_SOURCE_V1||!isCookAwdbTestObservationV1(old)||new Date(row.occurred_at).toISOString()!==prepared.event_time)throw Error('COOK_TEST_EXISTING_FACT_IDENTITY');
        const sample=(v:CanonicalReplayEvidenceRecordV1)=>{const q=structuredClone(v.source_payload);delete q.raw_provenance;return semanticHashV1({source:q,canonical:v.canonical_payload,binding:v.binding_id,id:v.source_record_id});};
        // Sliding fetch windows change batch hashes. Preserve first-seen evidence
        // for identical samples; flag actual source revisions instead of overwriting.
        if(sample(old)!==sample(prepared.record))throw Error('COOK_TEST_SOURCE_REVISION_REQUIRES_RECONCILIATION');
        const raw=objectRecordV1(old.source_payload.raw_provenance,'COOK_TEST_PRIOR_RAW_REQUIRED');
        const proof={retention_ref:requiredTextV1(raw.retention_ref,'COOK_TEST_PRIOR_REF'),retained_sha256:requiredTextV1(raw.raw_sha256,'COOK_TEST_PRIOR_HASH'),retained_bytes:Number(raw.raw_bytes)};
        await this.retentionVerifier.verifyRetainedRawEvidence(proof);
        await client.query('COMMIT');
        return {fact_id:prepared.fact_id,record:old,inserted:false,proof};
      }
      const receipt=await appendPreparedExternalFormalEvidenceUsingClientV1(client,prepared);
      await client.query('COMMIT');
      return {fact_id:receipt.fact_id,record:prepared.record,inserted:receipt.canonical_fact_write_count===1,proof:prepared.raw_proof};
    }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e;}finally{client.release();}
  }
}
