// Cook Farm isolated native persistence + real source polling integration.
// Use existing PostgreSQL facts, Evidence lease/cursor, private S3 retention and
// host lifecycle. No production credentials or automatic production start.
import assert from 'node:assert/strict';
import {Pool} from 'pg';
import {setTimeout as delay} from 'node:timers/promises';
import {createHash,randomUUID} from 'node:crypto';
import {classifyAwdbTransportFailureV1} from './awdb-retry-policy.mjs';
import {AWDB_HOST,AWDB_SOURCE_POLICY,AwdbHourlySoilDecoderV1,awdbHourlyRequestV1,createAwdbHourlyTransportV1,parseAwdbHourlyRowsV1,standardizeAwdbWeatherRowV1} from '../../../apps/server/src/external_evidence/provider/usda_awdb_hourly_provider_v1.ts';
import {collectRetainDecodeCanonicalizeExternalEvidenceWithCompletionClockV1,collectAndRetainRawEvidenceV1} from '../../../apps/server/src/external_evidence/mcft_cap09_external_collector_canonicalizer_v1.ts';
import {S3CompatiblePrivateRawEvidenceRetentionAdapterV1} from '../../../apps/server/src/external_evidence/s3_compatible_raw_evidence_retention_adapter_v1.ts';
import {PostgresCookAwdbTestEvidenceIngressV1,prepareExternalFormalEvidenceIngressV1} from '../../../apps/server/src/persistence/twin_runtime/postgres_external_formal_evidence_ingress_v1.ts';
import {COOK_AWDB_TEST_SCOPE_V1 as scope,COOK_AWDB_DATASET_V1 as dataset,COOK_AWDB_TEST_DB_V1 as db,COOK_AWDB_TEST_ROLE_V1 as role} from '../../../apps/server/src/domain/twin_runtime/cook_awdb_test_station_binding_v1.ts';
import {PostgresEvidenceProducerLeaseV1,PostgresEvidenceSupplyCursorV1} from '../../../apps/server/src/persistence/external_evidence/postgres_evidence_runtime_persistence_v1.ts';
import {PostgresExternalFormalEvidenceVisibilityV1} from '../../../apps/server/src/persistence/external_evidence/postgres_external_formal_evidence_visibility_v1.ts';
import {MCFT_CAP09_EVIDENCE_SUPPLY_CURSOR_CONTRACT_ID_V1} from '../../../apps/server/src/external_evidence/mcft_cap09_evidence_visibility_supply_cursor_v1.ts';
import {EvidenceRuntimeHostV1} from '../../../apps/server/src/external_evidence/mcft_cap09_evidence_runtime_host_v1.ts';
import {MCFT_CAP09_EVIDENCE_RUNTIME_HOST_ATTEMPT_CONTRACT_ID_V1} from '../../../apps/server/src/external_evidence/mcft_cap09_evidence_runtime_host_attempt_v1.ts';
import {appendRawSampleV1,RawSampleFactEnvelopeErrorV1} from '../../../apps/server/src/domain/sensing/raw_sample_fact_envelope_v1.ts';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {semanticHashV1} from '../../../apps/server/src/domain/twin_runtime/canonical_identity_v1.ts';
export async function runAwdbObserveLocalV1({watch=true,onCycle}={}){
if(process.env.GEOX_COOK_TEST_ONLY!=='YES')throw Error('COOK_TEST_ONLY_REQUIRED');
const url=new URL(process.env.GEOX_COOK_TEST_DATABASE_URL);
assert.equal(url.pathname,'/'+db);assert.equal(decodeURIComponent(url.username),role);assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
const endpoint=process.env.GEOX_COOK_TEST_S3_ENDPOINT;
assert.ok(['127.0.0.1','localhost'].includes(new URL(endpoint).hostname));
const bucket='geox-cook-test-raw',access=process.env.GEOX_COOK_TEST_S3_ACCESS_KEY,secret=process.env.GEOX_COOK_TEST_S3_SECRET_KEY;
assert.ok(access&&secret);
const pool=new Pool({connectionString:url.toString(),max:4});

const retention=new S3CompatiblePrivateRawEvidenceRetentionAdapterV1({endpoint,bucket,region:'us-east-1',access_key_id:access,secret_access_key:secret,allow_insecure_http_for_test:true});
const lease=new PostgresEvidenceProducerLeaseV1(pool,scope),writer=new PostgresCookAwdbTestEvidenceIngressV1(pool,retention),visibility=new PostgresExternalFormalEvidenceVisibilityV1(pool);
const binding={stationTriplet:'2198:WA:SCAN',offsetHours:-8,latitude:46.78373,longitude:-117.08008,depthInches:[2,4,8,20,40]};
const weatherCodes=['TAVG','TMAX','TMIN','PRCP','RHUM','SRADV','WSPDV','WDIRV','DPTP','STO'];
function awdbStationObservation(row){
 const e=row.element,x=standardizeAwdbWeatherRowV1(row);
 if(!weatherCodes.includes(e.elementCode)||e.durationName!=='HOURLY'||!Number.isInteger(e.ordinal))throw Error('STATION_WEATHER_CHANNEL');
 if(e.elementCode==='STO'){
  if(typeof e.heightDepth!=='number'||!binding.depthInches.includes(-e.heightDepth)||![1,2].includes(e.ordinal))throw Error('STATION_SOIL_TEMPERATURE_DEPTH');
 }else if(e.ordinal!==1)throw Error('STATION_WEATHER_ORDINAL');
 const sensor='awdb:'+binding.stationTriplet+':'+e.elementCode+':'+e.ordinal+':'+(e.heightDepth??'surface');
 const sample_id='awdb_'+createHash('sha256').update(JSON.stringify([scope,sensor,row.observed_at])).digest('hex');
 return {sample_id,sensor,metric:'external_station_'+e.elementCode.toLowerCase(),ts_ms:Date.parse(row.observed_at),reported:row,standardized:x};
}
async function appendAwdbStationWeatherTestV1(pool,raw,retention){
 const p=raw.provenance,u=new URL(p.final_locator);
 const identity=(await pool.query("SELECT current_database() db,current_user::text role,session_user::text session_role,rolsuper,rolcreatedb,rolcreaterole,rolbypassrls,rolreplication FROM pg_roles WHERE rolname=current_user")).rows[0];
 if(identity?.db!==db||identity.role!==role||identity.session_role!==role||['rolsuper','rolcreatedb','rolcreaterole','rolbypassrls','rolreplication'].some(k=>identity[k]!==false))throw Error('STATION_WEATHER_TEST_WRITER_REQUIRED');
 if(p.provider_id!=='USDA_NRCS_AWDB'||p.source_family!=='SCAN_HOURLY_STATION'||p.use_policy_ref!==AWDB_SOURCE_POLICY||u.origin!=='https://'+AWDB_HOST||u.pathname!=='/awdbRestApi/services/v1/data'||u.searchParams.get('stationTriplets')!==binding.stationTriplet||u.searchParams.get('duration')!=='HOURLY'||u.searchParams.get('returnFlags')!=='true'||u.searchParams.get('elements')!=='TAVG,TMAX,TMIN,PRCP,RHUM,SRADV,WSPDV,WDIRV,DPTP,STO:*')throw Error('STATION_WEATHER_PROVENANCE');
 if(raw.raw_bytes.byteLength!==p.raw_bytes||'sha256:'+createHash('sha256').update(raw.raw_bytes).digest('hex')!==p.raw_sha256)throw Error('STATION_WEATHER_RAW_DIGEST');
 await retention.verifyRetainedRawEvidence({retention_ref:p.retention_ref,retained_sha256:p.raw_sha256,retained_bytes:p.raw_bytes});
 const rows=parseAwdbHourlyRowsV1(raw.raw_bytes,binding,p.retrieved_at).map(awdbStationObservation);
 let inserted=0,existing=0;
 const verified=new Set([p.retention_ref+'|'+p.raw_sha256]);
 for(const row of rows){
  const metadata={station_triplet:binding.stationTriplet,station_latitude:binding.latitude,station_longitude:binding.longitude,source_utc_offset_hours:binding.offsetHours,season_id:scope.season_id,zone_id:scope.zone_id,reported:row.reported,standardized:row.standardized,semantic_role:'STATION_REPORTED_HOURLY_VALUE_NOT_FIELD_MEASUREMENT',scientific_qualification:'NOT_ESTABLISHED',test_only:true,formal_eligible:false};
  const payload={station_weather:metadata,raw_provenance:p};
  try{
   await appendRawSampleV1(pool,{sample_id:row.sample_id,sensor_id:row.sensor,metric:row.metric,ts_ms:row.ts_ms,value:row.standardized.source_value,unit:row.standardized.source_unit,field_id:scope.field_id,project_id:scope.project_id,group_id:scope.group_id,source:'import',qc_quality:'unknown',payload},scope);
   inserted++;
  }catch(e){
   if(!(e instanceof RawSampleFactEnvelopeErrorV1)||e.code!=='RAW_SAMPLE_ALREADY_EXISTS_APPEND_ONLY')throw e;
   const previous=(await pool.query("SELECT s.*,f.source AS fact_source,f.record_json AS fact FROM public.raw_samples s JOIN public.facts f ON f.fact_id='raw_sample:'||s.sample_id WHERE s.sample_id=$1",[row.sample_id])).rows;
   if(previous.length!==1)throw Error('STATION_WEATHER_EXISTING_FACT_REQUIRED');
   const old=previous[0],m=old.payload_json;
   if(old.sensor_id!==row.sensor||old.metric!==row.metric||Number(old.ts_ms)!==row.ts_ms||old.value!==row.standardized.source_value||old.source!=='import'||old.fact_source!=='import'||old.fact?.type!=='raw_sample_v1'||old.fact?.payload?.sample_id!==row.sample_id||old.fact?.payload?.value!==old.value||old.fact?.payload?.unit!==row.standardized.source_unit||m?.tenant_id!==scope.tenant_id||m?.project_id!==scope.project_id||m?.group_id!==scope.group_id||m?.field_id!==scope.field_id||old.fact?.entity?.tenant_id!==scope.tenant_id||old.fact?.entity?.field_id!==scope.field_id||semanticHashV1(m.station_weather)!==semanticHashV1(metadata))throw Error('STATION_WEATHER_SOURCE_REVISION_OR_IDENTITY_CONFLICT');
   const prior=m.raw_provenance;
   if(prior?.provider_id!==p.provider_id||prior?.use_policy_ref!==p.use_policy_ref||typeof prior.retention_ref!=='string'||!/^sha256:[0-9a-f]{64}$/.test(prior.raw_sha256)||!Number.isSafeInteger(prior.raw_bytes)||prior.raw_bytes<=0)throw Error('STATION_WEATHER_PRIOR_RAW_PROVENANCE');
   const key=prior.retention_ref+'|'+prior.raw_sha256;
   if(!verified.has(key)){await retention.verifyRetainedRawEvidence({retention_ref:prior.retention_ref,retained_sha256:prior.raw_sha256,retained_bytes:prior.raw_bytes});verified.add(key);}
   existing++;
  }
 }
 return {fetched:rows.length,inserted,existing,source_sha256:p.raw_sha256};
}

const transport=createAwdbHourlyTransportV1(),decoder=new AwdbHourlySoilDecoderV1(binding);
const now=()=>new Date().toISOString();
const stop=new AbortController();process.once('SIGINT',()=>stop.abort());process.once('SIGTERM',()=>stop.abort());
let cycles=0,firstCount=0,transientTransportRetriesThisCycle=0,previousFence=null,expectFenceAdvance=false,lastCycleClaim=null;
const counts=async()=>Number((await pool.query("SELECT count(*) AS n FROM public.facts WHERE record_json#>>'{payload,dataset_id}'=$1",[dataset])).rows[0].n);
try{
 const identity=(await pool.query('SELECT current_database() AS db,current_user AS role')).rows[0];assert.equal(identity.db,db);assert.equal(identity.role,role);
 const host=new EvidenceRuntimeHostV1({
  lease,
  planner:{async nextAttemptPlan(){
    if(!watch&&cycles>=2)return null;
    const attempt_id='awdb-test-'+randomUUID(),attempt_kind='CANONICAL_WORK_ITEM_CYCLE';
    return {attempt_id,attempt_kind,async execute(input){
      const claim=await lease.acquireLease(input);assert.ok(claim);
      if(expectFenceAdvance&&previousFence!==null&&claim.fencing_token<=previousFence)throw Error('AWDB_TEST_ONLY_LEASE_FENCE_NOT_ADVANCED_AFTER_RELEASE');
      expectFenceAdvance=false;
      const cursor=new PostgresEvidenceSupplyCursorV1(pool,scope,claim);
      const requested=now(),end=new Date(Date.parse(requested)-8*3600000).toISOString().slice(0,10),start=new Date(Date.parse(end+'T00:00:00Z')-3*86400000).toISOString().slice(0,10);
      const request=awdbHourlyRequestV1(binding,start,end,requested);
      const records=await collectRetainDecodeCanonicalizeExternalEvidenceWithCompletionClockV1({dataset_id:dataset,scope,request},{transport,retention,decoder});
      assert.ok(records.length>0);assert.throws(()=>prepareExternalFormalEvidenceIngressV1(records[0]),/SCOPE_MISMATCH/);
      if(!watch&&cycles===0){await assert.rejects(()=>writer.append(records[0],{...claim,fencing_token:claim.fencing_token+1n}),/COOK_TEST_STALE_LEASE/);await assert.rejects(()=>writer.append(records[0],{...claim,scope:{...scope,field_id:'wrong'}}),/SCOPE_MISMATCH/);}
      let inserted=0,advanced=0;
      for(const incoming of records){
       const saved=await writer.append(incoming,claim),r=saved.record;
       const visible=await visibility.verifyCommittedEvidenceVisible({fact_id:saved.fact_id,record_type:r.record_type,source_record_id:r.source_record_id,source_record_hash:r.source_record_hash,record_semantic_sha256:semanticHashV1(r),retention_ref:saved.proof.retention_ref,raw_sha256:saved.proof.retained_sha256,raw_bytes:saved.proof.retained_bytes});
       // A matching live fetch must not recast a local archival fact as an HTTP publication.
       if(r.quality.archive_acquisition!=='OWNER_LOCAL_FILE'){
       await cursor.advanceAfterVisibleEvidence({cursor_contract_id:MCFT_CAP09_EVIDENCE_SUPPLY_CURSOR_CONTRACT_ID_V1,visible_evidence:visible,binding_id:r.binding_id,origin_source_id:r.origin_source_id,available_to_runtime_at:r.available_to_runtime_at,role_time:r.role_time});advanced++;
       }
       inserted+=Number(saved.inserted);
      }
      const total=await counts();assert.ok(total>=records.length);
      if(cycles===0)firstCount=total;else assert.ok(total>=firstCount);
      const cursors=(await pool.query('SELECT binding_id,event_gap_count,event_time_max_seen FROM public.external_evidence_supply_cursor_v1 ORDER BY binding_id')).rows;if(!watch)assert.equal(cursors.length,5);else assert.ok(cursors.length<=5);
      console.log('AWDB_NATIVE_POSTGRES_POLL_PASS',JSON.stringify({cycle:cycles+1,fetched:records.length,inserted,existing:records.length-inserted,total,cursors}));
      const weatherReq=awdbHourlyRequestV1(binding,start,end,now(),'weather');
      const raw=await collectAndRetainRawEvidenceV1({dataset_id:dataset,scope,request:weatherReq},{transport,retention});
      const weatherReceipt=await appendAwdbStationWeatherTestV1(pool,raw,retention);
      console.log('AWDB_NATIVE_WEATHER_FACTS_PASS',JSON.stringify({cycle:cycles+1,...weatherReceipt}));
      await onCycle?.({cycle:cycles+1,soil_count:total,weather:weatherReceipt,records:records.map(x=>x.record)});
      lastCycleClaim=claim;
      transientTransportRetriesThisCycle=0;
      cycles++;
      return {attempt_contract_id:MCFT_CAP09_EVIDENCE_RUNTIME_HOST_ATTEMPT_CONTRACT_ID_V1,attempt_id,attempt_kind,status:'COMPLETED',lease_claim:null,canonical_record_count:records.length,visible_ingress_count:records.length,evidence_supply_cursor_advance_count:advanced,twin_state_mutation:false,runtime_tick_cursor_mutation:false};
    }};
  }},
  wait:{async waitAfterAttempt({reason,signal}){if(reason==='SUCCESS_CADENCE'&&lastCycleClaim){const releasedClaim=lastCycleClaim;/* Host keepalive has completed before this callback, so release cannot race an in-flight renewal. */await lease.releaseLease({claim:releasedClaim});previousFence=releasedClaim.fencing_token;expectFenceAdvance=true;lastCycleClaim=null;console.log('AWDB_HOST_LEASE_RELEASED_AFTER_CYCLE',JSON.stringify({cycle:cycles,fencing_token:releasedClaim.fencing_token.toString()}));}if(watch){const waitSignal=AbortSignal.any([signal,stop.signal]);if(!waitSignal.aborted)await delay(reason==='SUCCESS_CADENCE'?3600000:60000,undefined,{signal:waitSignal}).catch(e=>{if(e.name!=='AbortError')throw e;});}else if(reason==='RETRY_BACKOFF'){await delay(1000,undefined,{signal}).catch(e=>{if(e.name!=='AbortError')throw e;});}},async waitForLeaseRenewal({lease_duration_seconds,signal}){try{await delay(lease_duration_seconds*1000/3,undefined,{signal});return 'DUE';}catch(e){if(e.name==='AbortError')return 'CANCELLED';throw e;}}},
  health:{async recordHealth(event){console.log('AWDB_HOST_HEALTH',event.status,event.detail);}},
  stop:{stopRequested:()=>stop.signal.aborted},
  failure_classifier:{classify(e){const result=classifyAwdbTransportFailureV1(e,{watch,retry_count:transientTransportRetriesThisCycle});if(result.retry_count>transientTransportRetriesThisCycle){transientTransportRetriesThisCycle=result.retry_count;console.log('AWDB_TEST_ONLY_BOUNDED_RETRY',JSON.stringify({cycle:cycles+1,retry_ordinal:transientTransportRetriesThisCycle,max_retries_per_cycle:1}));}return result.classification;}}
 });
 const receipt=await host.run({scope,lease_owner:'cook-test-'+randomUUID(),lease_duration_seconds:300});
 if(!watch){assert.equal(receipt.successful_cycle_count,2);console.log('PASS_COOK_NATIVE_TWO_POLL_CYCLES_TEST_ONLY');}
}finally{await pool.end();}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){runAwdbObserveLocalV1().catch(e=>{console.error('AWDB_OBSERVE_LOCAL_FAILED',e instanceof Error?e.message:'UNKNOWN');process.exitCode=1;});}
