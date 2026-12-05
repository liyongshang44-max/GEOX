// Owner archive import. Native TEST_ONLY writer, no provider refetch and no live cursor advance.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID,createHash} from 'node:crypto';
import {Pool} from 'pg';
import {AwdbHourlySoilDecoderV1} from '../../../apps/server/src/external_evidence/provider/usda_awdb_hourly_provider_v1.ts';
import {retainDecodeCookAwdbOwnerArchiveV1} from '../../../apps/server/src/external_evidence/mcft_cap09_external_collector_canonicalizer_v1.ts';
import {S3CompatiblePrivateRawEvidenceRetentionAdapterV1} from '../../../apps/server/src/external_evidence/s3_compatible_raw_evidence_retention_adapter_v1.ts';
import {PostgresCookAwdbTestEvidenceIngressV1} from '../../../apps/server/src/persistence/twin_runtime/postgres_external_formal_evidence_ingress_v1.ts';
import {PostgresEvidenceProducerLeaseV1} from '../../../apps/server/src/persistence/external_evidence/postgres_evidence_runtime_persistence_v1.ts';
import {PostgresExternalFormalEvidenceVisibilityV1} from '../../../apps/server/src/persistence/external_evidence/postgres_external_formal_evidence_visibility_v1.ts';
import {COOK_AWDB_TEST_SCOPE_V1 as scope,COOK_AWDB_TEST_DB_V1 as db,COOK_AWDB_TEST_ROLE_V1 as role} from '../../../apps/server/src/domain/twin_runtime/cook_awdb_test_station_binding_v1.ts';
import {semanticHashV1} from '../../../apps/server/src/domain/twin_runtime/canonical_identity_v1.ts';
const digest=b=>'sha256:'+createHash('sha256').update(b).digest('hex');
async function run(){
 assert.equal(process.env.GEOX_COOK_TEST_ONLY,'YES');assert.equal(process.argv.length,3);
 const manifest=JSON.parse(readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,''));
 assert.equal(manifest.schema,'geox.r1.local-existing-assets-readback.v1');assert.equal(manifest.production,'HOLD');
 const one=(kind)=>{const items=manifest.source_files.filter(x=>x.kind===kind);assert.equal(items.length,1);const v=items[0],bytes=readFileSync(v.preserved);assert.equal(bytes.length,v.bytes);assert.equal(digest(bytes),'sha256:'+v.sha256);return {bytes,sha256:digest(bytes)};};
 const soil=one('HOURLY_STATION_RESPONSE'),station=one('STATION_METADATA');
 const local_read_at=new Date().toISOString();
 const u=new URL(process.env.GEOX_COOK_TEST_DATABASE_URL),s3=new URL(process.env.GEOX_COOK_TEST_S3_ENDPOINT);
 assert.equal(u.pathname,'/'+db);assert.equal(decodeURIComponent(u.username),role);assert.equal(u.hostname,'127.0.0.1');assert.equal(s3.hostname,'127.0.0.1');
 const pool=new Pool({connectionString:u.toString(),max:2,connectionTimeoutMillis:5000});
 const retention=new S3CompatiblePrivateRawEvidenceRetentionAdapterV1({endpoint:s3.toString(),bucket:'geox-cook-test-raw',region:'us-east-1',access_key_id:process.env.GEOX_COOK_TEST_S3_ACCESS_KEY,secret_access_key:process.env.GEOX_COOK_TEST_S3_SECRET_KEY,allow_insecure_http_for_test:true});
 const lease=new PostgresEvidenceProducerLeaseV1(pool,scope),writer=new PostgresCookAwdbTestEvidenceIngressV1(pool,retention),visibility=new PostgresExternalFormalEvidenceVisibilityV1(pool);
 let claim;
 try{
  const identity=(await pool.query('SELECT current_database() AS db,current_user AS role')).rows[0];assert.equal(identity.db,db);assert.equal(identity.role,role);
  claim=await lease.acquireLease({scope,lease_owner:'cook-owner-archive-'+randomUUID(),lease_duration_seconds:300});assert.ok(claim,'COOK_ARCHIVE_LEASE_HELD');
  const records=await retainDecodeCookAwdbOwnerArchiveV1({observation_bytes:soil.bytes,observation_sha256:soil.sha256,station_bytes:station.bytes,station_sha256:station.sha256,local_read_at},{retention,decoder:new AwdbHourlySoilDecoderV1({stationTriplet:'2198:WA:SCAN',offsetHours:-8,latitude:46.78373,longitude:-117.08008,depthInches:[2,4,8,20,40]})},()=>new Date().toISOString());
  assert.equal(records.length,manifest.source_files.find(x=>x.kind==='HOURLY_STATION_RESPONSE').value_count);
  let inserted=0;
  for(const incoming of records){
   const saved=await writer.append(incoming,claim),r=saved.record;
   await visibility.verifyCommittedEvidenceVisible({fact_id:saved.fact_id,record_type:r.record_type,source_record_id:r.source_record_id,source_record_hash:r.source_record_hash,record_semantic_sha256:semanticHashV1(r),retention_ref:saved.proof.retention_ref,raw_sha256:saved.proof.retained_sha256,raw_bytes:saved.proof.retained_bytes});
   inserted+=Number(saved.inserted);
  }
  console.log(JSON.stringify({status:'PASS_COOK_OWNER_ARCHIVE_NATIVE_TEST_ONLY',decoded:records.length,inserted,existing:records.length-inserted,original_http_receipt:'NOT_ESTABLISHED',provider_request_count:0,live_cursor_advance_count:0,production:'HOLD'}));
 }finally{try{if(claim)await lease.releaseLease({claim});}finally{await pool.end();}}
}
run().catch(e=>{console.error('COOK_OWNER_ARCHIVE_IMPORT_HOLD',e instanceof Error&&/^[A-Z0-9_:.-]+$/.test(e.message)?e.message:'NATIVE_IMPORT_FAILED');process.exitCode=1;});
