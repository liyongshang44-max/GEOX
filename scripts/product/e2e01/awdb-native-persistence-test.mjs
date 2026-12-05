// Cook Farm isolated native persistence + real source polling integration.
// Use existing PostgreSQL facts, Evidence lease/cursor, private S3 retention and
// host lifecycle. No production credentials or automatic production start.
import assert from 'node:assert/strict';
import {Pool} from 'pg';
import {S3Client,CreateBucketCommand} from '@aws-sdk/client-s3';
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
import {createManagerObserveReadOnlyAppV1} from '../../../apps/server/src/modules/product/manager_observe_readonly_app_v1.ts';
import {parseManagerObservationPage} from '../../../apps/web/src/api/observationHistoryContract.ts';
import {semanticHashV1} from '../../../apps/server/src/domain/twin_runtime/canonical_identity_v1.ts';
const watch=process.argv.includes('--watch'),init=process.argv.includes('--ci-init');
if(process.env.GEOX_COOK_TEST_ONLY!=='YES')throw Error('COOK_TEST_ONLY_REQUIRED');
const url=new URL(process.env.GEOX_COOK_TEST_DATABASE_URL);
assert.equal(url.pathname,'/'+db);assert.equal(decodeURIComponent(url.username),role);assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
const endpoint=process.env.GEOX_COOK_TEST_S3_ENDPOINT;
assert.ok(['127.0.0.1','localhost'].includes(new URL(endpoint).hostname));
const bucket='geox-cook-test-raw',access=process.env.GEOX_COOK_TEST_S3_ACCESS_KEY,secret=process.env.GEOX_COOK_TEST_S3_SECRET_KEY;
assert.ok(access&&secret);
const pool=new Pool({connectionString:url.toString(),max:4});
const readUrl=new URL(process.env.GEOX_COOK_TEST_READ_DATABASE_URL);assert.equal(readUrl.hostname,url.hostname);assert.equal(readUrl.port,url.port);assert.equal(readUrl.pathname,url.pathname);assert.equal(decodeURIComponent(readUrl.username),'geox_cook_test_reader');
const readPool=new Pool({connectionString:readUrl.toString(),max:2});
const retention=new S3CompatiblePrivateRawEvidenceRetentionAdapterV1({endpoint,bucket,region:'us-east-1',access_key_id:access,secret_access_key:secret,allow_insecure_http_for_test:true});
const lease=new PostgresEvidenceProducerLeaseV1(pool,scope),writer=new PostgresCookAwdbTestEvidenceIngressV1(pool,retention),visibility=new PostgresExternalFormalEvidenceVisibilityV1(pool);
const binding={stationTriplet:'2198:WA:SCAN',offsetHours:-8,latitude:46.78373,longitude:-117.08008,depthInches:[2,4,8,20,40]};
const transport=createAwdbHourlyTransportV1(),decoder=new AwdbHourlySoilDecoderV1(binding);
const now=()=>new Date().toISOString();
const stop=new AbortController();process.once('SIGINT',()=>stop.abort());process.once('SIGTERM',()=>stop.abort());
let cycles=0,firstCount=0;
const counts=async()=>Number((await pool.query("SELECT count(*) AS n FROM public.facts WHERE record_json#>>'{payload,dataset_id}'=$1",[dataset])).rows[0].n);
try{
 const identity=(await pool.query('SELECT current_database() AS db,current_user AS role')).rows[0];assert.equal(identity.db,db);assert.equal(identity.role,role);
 if(init){
 const s3=new S3Client({endpoint,region:'us-east-1',forcePathStyle:true,credentials:{accessKeyId:access,secretAccessKey:secret}});
 try{await s3.send(new CreateBucketCommand({Bucket:bucket}));}finally{s3.destroy();}
 }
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
      if(cycles===0){await assert.rejects(()=>writer.append(records[0],{...claim,fencing_token:claim.fencing_token+1n}),/COOK_TEST_STALE_LEASE/);await assert.rejects(()=>writer.append(records[0],{...claim,scope:{...scope,field_id:'wrong'}}),/SCOPE_MISMATCH/);}
      let inserted=0;
      for(const incoming of records){
       const saved=await writer.append(incoming,claim),r=saved.record;
       const visible=await visibility.verifyCommittedEvidenceVisible({fact_id:saved.fact_id,record_type:r.record_type,source_record_id:r.source_record_id,source_record_hash:r.source_record_hash,record_semantic_sha256:semanticHashV1(r),retention_ref:saved.proof.retention_ref,raw_sha256:saved.proof.retained_sha256,raw_bytes:saved.proof.retained_bytes});
       await cursor.advanceAfterVisibleEvidence({cursor_contract_id:MCFT_CAP09_EVIDENCE_SUPPLY_CURSOR_CONTRACT_ID_V1,visible_evidence:visible,binding_id:r.binding_id,origin_source_id:r.origin_source_id,available_to_runtime_at:r.available_to_runtime_at,role_time:r.role_time});
       inserted+=Number(saved.inserted);
      }
      const total=await counts();assert.ok(total>=records.length);
      if(cycles===0)firstCount=total;else assert.ok(total>=firstCount);
      const cursors=(await pool.query('SELECT binding_id,event_gap_count,event_time_max_seen FROM public.external_evidence_supply_cursor_v1 ORDER BY binding_id')).rows;assert.equal(cursors.length,5);
      console.log('AWDB_NATIVE_POSTGRES_POLL_PASS',JSON.stringify({cycle:cycles+1,fetched:records.length,inserted,existing:records.length-inserted,total,cursors}));
      // Weather standardized and original bytes durably retained in the same native
      // retention port. Weather fact contract and product weather projection follow.
      const weatherReq=awdbHourlyRequestV1(binding,start,end,now(),'weather');
      const raw=await collectAndRetainRawEvidenceV1({dataset_id:dataset,scope,request:weatherReq},{transport,retention});
      const weather=parseAwdbHourlyRowsV1(raw.raw_bytes,binding,raw.provenance.retrieved_at).map(standardizeAwdbWeatherRowV1);
      assert.ok(weather.length>0);console.log('AWDB_WEATHER_STANDARDIZED_RETAINED',JSON.stringify({count:weather.length,channels:[...new Set(weather.map(x=>x.element_code+':'+x.unit))],sha256:raw.provenance.raw_sha256,canonical_weather_facts_written:false}));
      const grant={...scope,dataset_id:dataset,source_use_policy_ref:'USDA_AWDB_PUBLIC_STATION_TEST_USE_V1',approval_ref:'CTO_COOK_FARM_TEST_ONLY',customer_visible:true,permission:'CANONICAL_OBSERVATION_DISPLAY',expires_at:new Date(Date.now()+60000).toISOString()};
      // TEST_ONLY identity fixture, real SELECT-only DB and actual native HTTP app.
      const tenant={issuer:'cook-test-idp',id:scope.tenant_id,version:'v1'},membership={issuer:'cook-test-idp',id:'cook-test-member',version:'v1'},source={issuer:'cook-test-directory',id:'cook-test-grant',version:'v1'};
      const until=()=>new Date(Date.now()+20000).toISOString();
      const assertion=()=>({issuer:'cook-test-idp',subject:'cook-test-human',principal_kind:'HUMAN',canonical_tenant_ref:tenant,membership_ref:membership,membership_status:'ACTIVE',mapping_version:'v1',credential_ref:'a'.repeat(64),valid_until:until()});
      const land=(field_id,action)=>({status:'ACTIVE',issuer:'cook-test-idp',subject:'cook-test-human',canonical_tenant_ref:tenant,membership_ref:membership,mapping_version:'v1',source_ref:source,actor_id:'cook-test-manager',tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id,action,checked_at:now(),valid_until:until()});
      const identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token,requested){assert.deepEqual(requested,tenant);if(token!=='isolated-cook-test-token')throw Error('DENIED');return {};},authorize:assertion,authorizeResource(){throw Error('WRITE_NOT_ALLOWED');},invalidate(){}};
      const config={identity,issuer:'cook-test-idp',canonicalTenantRef:tenant,async resolveLandGrant({field_id,action}){return field_id===scope.field_id&&action==='READ_FIELD_GEOMETRY'?land(field_id,action):null;},async resolveLandInventory(){return {purpose:'LIST_MANAGED_FIELDS',status:'ACTIVE',issuer:'cook-test-idp',subject:'cook-test-human',canonical_tenant_ref:tenant,membership_ref:membership,mapping_version:'v1',source_ref:source,checked_at:now(),valid_until:until(),grants:[]};},observationHistory:{cursorSecret:'isolated-test-cursor-secret-32chars-minimum',resolveDisplayGrants:async()=>[grant]}};
      const app=createManagerObserveReadOnlyAppV1(readPool,config);
      try{
       const path='/api/v1/manager/fields/'+scope.field_id+'/observations',headers={authorization:'Bearer isolated-cook-test-token'};
       assert.equal((await app.inject({method:'GET',url:path})).statusCode,401);
       assert.equal((await app.inject({method:'GET',url:'/api/v1/manager/fields/wrong/observations',headers})).statusCode,403);
       assert.equal((await app.inject({method:'POST',url:path,headers})).statusCode,404);
       const response=await app.inject({method:'GET',url:path+'?limit=50',headers});assert.equal(response.statusCode,200,response.body);
       const first=parseManagerObservationPage(response.json(),scope.field_id);
       assert.equal(first.status,'AVAILABLE');assert.ok(first.rows.length);assert.deepEqual([...new Set(first.rows.map(x=>x.depthMm))].sort((a,b)=>a-b),[50.8,101.6,203.2,508,1016]);
       assert.equal(response.json().current_condition_effect,'NO_PROMOTION');
       const latestResponse=await app.inject({method:'GET',url:path+'?limit=50&view=latest',headers});assert.equal(latestResponse.statusCode,200,latestResponse.body);
       const latest=parseManagerObservationPage(latestResponse.json(),scope.field_id,'latest');assert.equal(latest.status,'AVAILABLE');assert.equal(latest.nextCursor,null);assert.deepEqual(latest.rows.map(x=>x.depthMm).sort((a,b)=>a-b),[50.8,101.6,203.2,508,1016]);
       for(const item of latest.rows){const expected=records.filter(x=>x.canonical_payload.measurement_depth_mm===item.depthMm).sort((a,b)=>Date.parse(b.role_time.observed_at)-Date.parse(a.role_time.observed_at))[0];assert.equal(Date.parse(item.observedAt),Date.parse(expected.role_time.observed_at));assert.equal(item.value,expected.canonical_payload.value);}
       const recentResponse=await app.inject({method:'GET',url:path+'?limit=50&view=recent',headers});assert.equal(recentResponse.statusCode,200,recentResponse.body);const recent=parseManagerObservationPage(recentResponse.json(),scope.field_id,'recent');assert.equal(recent.rows.length,50);assert.ok(recent.nextCursor);assert.equal(Date.parse(recent.rows[0].observedAt),Math.max(...latest.rows.map(x=>Date.parse(x.observedAt))));
       const nextResponse=await app.inject({method:'GET',url:path+'?limit=50&view=recent&cursor='+encodeURIComponent(recent.nextCursor),headers});assert.equal(nextResponse.statusCode,200,nextResponse.body);const next=parseManagerObservationPage(nextResponse.json(),scope.field_id,'recent');assert.equal(next.asOf,recent.asOf);assert.ok(next.rows.every(x=>!recent.rows.some(y=>y.factId===x.factId)));assert.equal((await app.inject({method:'GET',url:path+'?limit=50&cursor='+encodeURIComponent(recent.nextCursor),headers})).statusCode,400);
       assert.equal((await app.inject({method:'GET',url:path+'?view=latest'})).statusCode,401);assert.equal((await app.inject({method:'GET',url:path+'?view=latest&cursor=x',headers})).statusCode,400);
       console.log('AWDB_LATEST_DEPTH_AND_RECENT_HTTP_TEST_ONLY_PASS',JSON.stringify({depths:latest.rows.map(x=>({depth_mm:x.depthMm,observed_at:x.observedAt})),recent:recent.rows.length,next:next.rows.length,identity:'TEST_FIXTURE'}));
       console.log('AWDB_NATIVE_CUSTOMER_HTTP_PROJECTION_PASS',JSON.stringify({count:first.rows.length,depths:[...new Set(first.rows.map(x=>x.depthMm))],next_cursor:!!first.nextCursor,identity:'TEST_FIXTURE'}));
      }finally{await app.close();}
      cycles++;
      return {attempt_contract_id:MCFT_CAP09_EVIDENCE_RUNTIME_HOST_ATTEMPT_CONTRACT_ID_V1,attempt_id,attempt_kind,status:'COMPLETED',lease_claim:claim,canonical_record_count:records.length,visible_ingress_count:records.length,evidence_supply_cursor_advance_count:records.length,twin_state_mutation:false,runtime_tick_cursor_mutation:false};
    }};
  }},
  wait:{async waitAfterAttempt({reason}){if(watch&&!stop.signal.aborted)await delay(reason==='SUCCESS_CADENCE'?3600000:60000,undefined,{signal:stop.signal}).catch(e=>{if(e.name!=='AbortError')throw e;});},async waitForLeaseRenewal({lease_duration_seconds,signal}){try{await delay(lease_duration_seconds*1000/3,undefined,{signal});return 'DUE';}catch(e){if(e.name==='AbortError')return 'CANCELLED';throw e;}}},
  health:{async recordHealth(event){console.log('AWDB_HOST_HEALTH',event.status,event.detail);}},
  stop:{stopRequested:()=>stop.signal.aborted},
  failure_classifier:{classify(e){return watch&&/AWDB_HTTP_STATUS|fetch failed|ETIMEDOUT|timeout/i.test(String(e))?'RETRYABLE':'PROCESS_FATAL';}}
 });
 const receipt=await host.run({scope,lease_owner:'cook-test-'+randomUUID(),lease_duration_seconds:300});
 if(!watch){assert.equal(receipt.successful_cycle_count,2);console.log('PASS_COOK_NATIVE_TWO_POLL_CYCLES_TEST_ONLY');}
}finally{await readPool.end();await pool.end();}
