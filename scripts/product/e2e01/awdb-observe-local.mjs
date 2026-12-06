// Cook Farm isolated native persistence + real source polling integration.
// Use existing PostgreSQL facts, Evidence lease/cursor, private S3 retention and
// host lifecycle. No production credentials or automatic production start.
import assert from 'node:assert/strict';
import {Pool} from 'pg';
import {setTimeout as delay} from 'node:timers/promises';
import {randomUUID} from 'node:crypto';
import {AwdbHourlySoilDecoderV1,awdbHourlyRequestV1,createAwdbHourlyTransportV1,parseAwdbHourlyRowsV1,standardizeAwdbWeatherRowV1} from '../../../apps/server/src/external_evidence/provider/usda_awdb_hourly_provider_v1.ts';
import {collectRetainDecodeCanonicalizeExternalEvidenceWithCompletionClockV1,collectAndRetainRawEvidenceV1} from '../../../apps/server/src/external_evidence/mcft_cap09_external_collector_canonicalizer_v1.ts';
import {S3CompatiblePrivateRawEvidenceRetentionAdapterV1} from '../../../apps/server/src/external_evidence/s3_compatible_raw_evidence_retention_adapter_v1.ts';
import {PostgresCookAwdbTestEvidenceIngressV1,prepareExternalFormalEvidenceIngressV1} from '../../../apps/server/src/persistence/twin_runtime/postgres_external_formal_evidence_ingress_v1.ts';
import {COOK_AWDB_TEST_SCOPE_V1 as scope,COOK_AWDB_DATASET_V1 as dataset,COOK_AWDB_TEST_DB_V1 as db,COOK_AWDB_TEST_ROLE_V1 as role} from '../../../apps/server/src/domain/twin_runtime/cook_awdb_test_station_binding_v1.ts';
import {PostgresEvidenceProducerLeaseV1,PostgresEvidenceSupplyCursorV1} from '../../../apps/server/src/persistence/external_evidence/postgres_evidence_runtime_persistence_v1.ts';
import {PostgresExternalFormalEvidenceVisibilityV1} from '../../../apps/server/src/persistence/external_evidence/postgres_external_formal_evidence_visibility_v1.ts';
import {MCFT_CAP09_EVIDENCE_SUPPLY_CURSOR_CONTRACT_ID_V1} from '../../../apps/server/src/external_evidence/mcft_cap09_evidence_visibility_supply_cursor_v1.ts';
import {EvidenceRuntimeHostV1} from '../../../apps/server/src/external_evidence/mcft_cap09_evidence_runtime_host_v1.ts';
import {MCFT_CAP09_EVIDENCE_RUNTIME_HOST_ATTEMPT_CONTRACT_ID_V1} from '../../../apps/server/src/external_evidence/mcft_cap09_evidence_runtime_host_attempt_v1.ts';
import {appendAwdbStationWeatherTestV1} from '../../../apps/server/src/services/awdb_station_observation_store_v1.ts';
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
const transport=createAwdbHourlyTransportV1(),decoder=new AwdbHourlySoilDecoderV1(binding);
const now=()=>new Date().toISOString();
const stop=new AbortController();process.once('SIGINT',()=>stop.abort());process.once('SIGTERM',()=>stop.abort());
let cycles=0,firstCount=0,transientTransportRetriesThisCycle=0;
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
      transientTransportRetriesThisCycle=0;
      cycles++;
      return {attempt_contract_id:MCFT_CAP09_EVIDENCE_RUNTIME_HOST_ATTEMPT_CONTRACT_ID_V1,attempt_id,attempt_kind,status:'COMPLETED',lease_claim:claim,canonical_record_count:records.length,visible_ingress_count:records.length,evidence_supply_cursor_advance_count:advanced,twin_state_mutation:false,runtime_tick_cursor_mutation:false};
    }};
  }},
  wait:{async waitAfterAttempt({reason,signal}){if(watch){const waitSignal=AbortSignal.any([signal,stop.signal]);if(!waitSignal.aborted)await delay(reason==='SUCCESS_CADENCE'?3600000:60000,undefined,{signal:waitSignal}).catch(e=>{if(e.name!=='AbortError')throw e;});}else if(reason==='RETRY_BACKOFF'){await delay(1000,undefined,{signal}).catch(e=>{if(e.name!=='AbortError')throw e;});}},async waitForLeaseRenewal({lease_duration_seconds,signal}){try{await delay(lease_duration_seconds*1000/3,undefined,{signal});return 'DUE';}catch(e){if(e.name==='AbortError')return 'CANCELLED';throw e;}}},
  health:{async recordHealth(event){console.log('AWDB_HOST_HEALTH',event.status,event.detail);}},
  stop:{stopRequested:()=>stop.signal.aborted},
  failure_classifier:{classify(e){const message=String(e),transient=/fetch failed|ETIMEDOUT|timeout/i.test(message)||/AWDB_HTTP_STATUS:(408|425|429|500|502|503|504)\\b/.test(message);if(!transient)return 'PROCESS_FATAL';if(watch)return 'RETRYABLE';if(transientTransportRetriesThisCycle<1){transientTransportRetriesThisCycle++;console.log('AWDB_TEST_ONLY_BOUNDED_RETRY',JSON.stringify({cycle:cycles+1,retry_ordinal:transientTransportRetriesThisCycle,max_retries_per_cycle:1}));return 'RETRYABLE';}return 'PROCESS_FATAL';}}
 });
 const receipt=await host.run({scope,lease_owner:'cook-test-'+randomUUID(),lease_duration_seconds:300});
 if(!watch){assert.equal(receipt.successful_cycle_count,2);console.log('PASS_COOK_NATIVE_TWO_POLL_CYCLES_TEST_ONLY');}
}finally{await pool.end();}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){runAwdbObserveLocalV1().catch(e=>{console.error('AWDB_OBSERVE_LOCAL_FAILED',e instanceof Error?e.message:'UNKNOWN');process.exitCode=1;});}
