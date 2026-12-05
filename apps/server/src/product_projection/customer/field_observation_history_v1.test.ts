import test from 'node:test';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {MCFT_CAP09_EXTERNAL_FORMAL_SOIL_BINDING_ID_V1} from '../../domain/twin_runtime/external_formal_evidence_binding_profile_v1.js';
import {semanticHashV1} from '../../domain/twin_runtime/canonical_json_v1.js';
import {PostgresFieldObservationHistoryBuilderV1,type ObservationDisplayGrantV1} from './field_observation_history_v1.js';
import {registerProductObservationHistoryRoutesV1} from '../../routes/product_observation_history_v1.js';
const scope={tenant_id:'tenant-a',project_id:'project-a',group_id:'group-a',allowed_field_ids:['field-a'],can_preview_all_fields:false};
const now=()=> '2026-11-17T00:00:00.000Z';
const grant:ObservationDisplayGrantV1={tenant_id:'tenant-a',project_id:'project-a',group_id:'group-a',field_id:'field-a',dataset_id:'test-isolated-history',source_use_policy_ref:'test-only-policy',approval_ref:'synthetic:customer-display-permission',customer_visible:true,permission:'CANONICAL_OBSERVATION_DISPLAY',expires_at:'2026-12-01T00:00:00.000Z'};
const options={grants:[grant],cursorSecret:'isolated-synthetic-secret-32-bytes-minimum',now};
function fact(id='fact-1',at='2026-09-24T00:00:00.000Z'){
 const canonical_payload={quantity_kind:'VOLUMETRIC_WATER_CONTENT',value:0.23,unit:'fraction',measurement_depth_mm:100,spatial_support:'NEAR_SITE_POINT_SUPPORT',direct_field_equivalence:false,direct_root_zone_equivalence:false,root_zone_representativeness:'PARTIAL'};
 return {fact_id:id,occurred_at:at,record_json:{type:'soil_moisture_observation_v1',payload:{tenant_id:'tenant-a',project_id:'project-a',group_id:'group-a',field_id:'field-a',season_id:'season-a',zone_id:'zone-a',record_type:'soil_moisture_observation_v1',binding_id:MCFT_CAP09_EXTERNAL_FORMAL_SOIL_BINDING_ID_V1,epistemic_class:'OBSERVED',dataset_id:grant.dataset_id,source_record_id:'source-'+id,source_record_hash:'sha256:'+'a'.repeat(64),origin_source_kind:'EXTERNAL_PUBLIC_RESEARCH_DATASET',origin_source_id:'KBS_TEST_ONLY',canonical_payload,source_payload:{use_policy_ref:grant.source_use_policy_ref,source_version:'isolated-v1',raw_provenance:{retention_ref:'s3-private://not-exposed'}},role_time:{observed_at:at,ingested_at:'2026-10-01T00:00:00.000Z'},quality:{status:'PASS',canonical_payload_sha256:semanticHashV1(canonical_payload),raw_value_publication_authorized:false},limitations:['POINT_SUPPORT_ONLY']}}};
}
function pool(rows=[fact()]){const calls:{sql:string;args:any[]}[]=[];return {calls,query:async(sql:string,args:any[])=>{assert.match(sql,/^SELECT/i);assert.doesNotMatch(sql,/\b(INSERT|UPDATE|DELETE|CREATE|ALTER|GRANT|REVOKE)\b/i);calls.push({sql,args});if(sql.includes('field_index'))return {rows:args[0]==='tenant-a'&&args[3]==='field-a'?[{field_id:'field-a'}]:[]};assert.match(sql,/role_time,ingested_at/);assert.deepEqual(args.slice(0,6),['mcft_cap09_external_formal_evidence_v1','soil_moisture_observation_v1','tenant-a','project-a','group-a','field-a']);return {rows:rows.filter(r=>r.record_json.payload.role_time.ingested_at<=args[7]&&(!args[8]||r.occurred_at>args[8]||r.occurred_at===args[8]&&r.fact_id>args[9])).slice(0,args[10])};}};}
test('historical point source is exact, scoped, safe and independent of active Runtime',async()=>{const db=pool();const p=await new PostgresFieldObservationHistoryBuilderV1(db as never,options).build(scope,'field-a');assert.equal(p.status,'AVAILABLE');assert.equal(p.items.length,1);assert.equal(p.items[0].measurement.value,0.23);assert.equal(p.items[0].scope.season_id,'season-a');assert.equal(p.items[0].time.role,'OBSERVED_AT');assert.equal(p.items[0].time.observed_at,'2026-09-24T00:00:00.000Z');assert.equal(p.envelope.projection_semantics,'HISTORICAL_REPLAY');assert.equal(p.current_condition_effect,'NO_PROMOTION');assert.equal(p.envelope.source_authority_refs.length,0);assert.ok(!JSON.stringify(p).includes('s3-private'));assert.equal(db.calls.length,2);assert.ok(db.calls.every(c=>!c.sql.includes('active_lineage')));});
test('no use permission or expired permission never reads facts or substitutes data',async()=>{for(const grants of [[],[{...grant,expires_at:'2026-01-01T00:00:00.000Z'}]]){const db=pool();const p=await new PostgresFieldObservationHistoryBuilderV1(db as never,{...options,grants}).build(scope,'field-a');assert.equal(p.status,'UNAVAILABLE');assert.deepEqual(p.items,[]);assert.equal(db.calls.length,1);}});
test('lawful empty data differs from unavailable authorization',async()=>{const p=await new PostgresFieldObservationHistoryBuilderV1(pool([]) as never,options).build(scope,'field-a');assert.equal(p.status,'AVAILABLE');assert.deepEqual(p.items,[]);assert.equal(p.next_cursor,null);});
test('wrong field and cross-tenant resources rejected before facts',async()=>{for(const [s,f]of [[scope,'field-b'],[{...scope,tenant_id:'tenant-b'},'field-a']] as const){const db=pool();await assert.rejects(()=>new PostgresFieldObservationHistoryBuilderV1(db as never,options).build(s,f),/PRODUCT_FIELD_NOT_FOUND/);assert.ok(db.calls.length<=1);}});
test('keyset pagination stable for identical observation times; signed cursor scoped and tamper-evident',async()=>{const records=[fact('a'),fact('b'),fact('c')];const db=pool(records);const b=new PostgresFieldObservationHistoryBuilderV1(db as never,options);const first=await b.build(scope,'field-a',{limit:1});assert.ok(first.next_cursor);const late=fact('ab');late.record_json.payload.role_time.ingested_at='2026-11-18T00:00:00.000Z';records.push(late);const second=await b.build(scope,'field-a',{limit:1,cursor:first.next_cursor});assert.equal(first.items[0].fact_id,'a');assert.equal(second.items[0].fact_id,'b');await assert.rejects(()=>b.build(scope,'field-a',{cursor:first.next_cursor+'x'}),/CURSOR_INVALID/);const changed=new PostgresFieldObservationHistoryBuilderV1(db as never,{...options,grants:[{...grant,approval_ref:'different-binding'}]});await assert.rejects(()=>changed.build(scope,'field-a',{cursor:first.next_cursor}),/CURSOR/);});
test('future assumptions, wrong scope, unsupported equivalence, corrupted digest and unauthorized policy fail closed',async()=>{for(const mutate of [(p:any)=>{p.record_type='future_et0_assumption_v1';},(p:any)=>{p.tenant_id='other';},(p:any)=>{p.canonical_payload.direct_root_zone_equivalence=true;p.quality.canonical_payload_sha256=semanticHashV1(p.canonical_payload);},(p:any)=>{p.quality.canonical_payload_sha256='bad';},(p:any)=>{p.source_payload.use_policy_ref='not-approved';}]){const row=fact();mutate(row.record_json.payload);await assert.rejects(()=>new PostgresFieldObservationHistoryBuilderV1(pool([row]) as never,options).build(scope,'field-a'),/OBSERVATION_/);}});
test('invalid limits and cursor rejected',async()=>{for(const limit of [0,101,1.5,'x',''])await assert.rejects(()=>new PostgresFieldObservationHistoryBuilderV1(pool() as never,options).build(scope,'field-a',{limit}),/PAGE_LIMIT_INVALID/);});
test('real HTTP Product route enforces authentication and resource scope; GET only',async()=>{
 const before={tokens:process.env.GEOX_TOKENS_JSON,env:process.env.GEOX_RUNTIME_ENV};process.env.GEOX_RUNTIME_ENV='test';process.env.GEOX_TOKENS_JSON=JSON.stringify({version:'ao_act_tokens_v0',tokens:[{token:'product-history-isolated-test-token',token_id:'history-test',actor_id:'reader',tenant_id:'tenant-a',project_id:'project-a',group_id:'group-a',role:'client',allowed_field_ids:['field-a'],scopes:[],revoked:false},{token:'product-history-cross-tenant-token',token_id:'cross-test',actor_id:'other-reader',tenant_id:'tenant-b',project_id:'project-a',group_id:'group-a',role:'client',allowed_field_ids:['field-a'],scopes:[],revoked:false}]});
 const app=Fastify();registerProductObservationHistoryRoutesV1(app,pool() as never,options);
 try{await app.listen({port:0,host:'127.0.0.1'});const base='http://127.0.0.1:'+(app.server.address() as any).port;const headers={authorization:'Bearer product-history-isolated-test-token'};
  let r=await fetch(base+'/api/product/v1/fields/field-a/observations',{headers});assert.equal(r.status,200);const body:any=await r.json();assert.equal(body.projection.schema_version,'geox.field-observation-history-projection.v1');assert.equal(body.projection.items.length,1);if(process.env.GEOX_OBSERVATION_TEST_EVIDENCE_PATH)writeFileSync(process.env.GEOX_OBSERVATION_TEST_EVIDENCE_PATH,JSON.stringify({synthetic:true,request:{method:'GET',url:base+'/api/product/v1/fields/field-a/observations',authorization:'[omitted]'},response:{status:r.status,headers:Object.fromEntries(r.headers),body}},null,2));
  r=await fetch(base+'/api/product/v1/fields/field-b/observations',{headers});assert.equal(r.status,404);
  r=await fetch(base+'/api/product/v1/fields/field-a/observations',{headers:{authorization:'Bearer product-history-cross-tenant-token'}});assert.equal(r.status,404);
  r=await fetch(base+'/api/product/v1/fields/field-a/observations?limit=0',{headers});assert.equal(r.status,400);
  r=await fetch(base+'/api/product/v1/fields/field-a/observations?view=latest',{headers});assert.equal(r.status,400);
  r=await fetch(base+'/api/product/v1/fields/field-a/observations?view=recent',{headers});assert.equal(r.status,400);
  r=await fetch(base+'/api/product/v1/fields/field-a/observations');assert.equal(r.status,401);
  r=await fetch(base+'/api/product/v1/fields/field-a/observations',{headers,method:'POST'});assert.equal(r.status,404);
 }finally{await app.close();if(before.tokens===undefined)delete process.env.GEOX_TOKENS_JSON;else process.env.GEOX_TOKENS_JSON=before.tokens;if(before.env===undefined)delete process.env.GEOX_RUNTIME_ENV;else process.env.GEOX_RUNTIME_ENV=before.env;}
});

test('deployment preflight: authorization revocation/expiry and missing signing key fail closed between pages',async()=>{
 const db=pool([fact('a'),fact('b')]);let clock='2026-11-17T00:00:00.000Z';const grants=[{...grant,expires_at:'2026-11-17T00:01:00.000Z'}];
 const b=new PostgresFieldObservationHistoryBuilderV1(db as never,{...options,grants,now:()=>clock});
 const first=await b.build(scope,'field-a',{limit:1});assert.ok(first.next_cursor);const before=db.calls.length;
 clock='2026-11-17T00:01:00.000Z';const expired=await b.build(scope,'field-a',{cursor:first.next_cursor});assert.equal(expired.status,'UNAVAILABLE');assert.equal(db.calls.length,before+1);assert.equal(expired.items.length,0);
 const noKey=await new PostgresFieldObservationHistoryBuilderV1(db as never,{grants:[grant],now}).build(scope,'field-a');assert.equal(noKey.status,'UNAVAILABLE');assert.ok(noKey.limitation_reason_codes.includes('OBSERVATION_CURSOR_SIGNING_NOT_CONFIGURED'));
});


// A rolled-back SQL fixture is only a deterministic product reader regression.
// It is not a USDA receipt, real station evidence, or customer acceptance.
import {Pool} from 'pg';
import {COOK_AWDB_TEST_SCOPE_V1 as cookScope,COOK_AWDB_DATASET_V1 as cookDataset,COOK_AWDB_DEPTHS_V1 as cookDepths} from '../../domain/twin_runtime/cook_awdb_test_station_binding_v1.js';
test('Cook latest SQL: actual PostgreSQL reader, independent depth times and reverse cursor',{skip:!process.env.GEOX_COOK_READ_SQL_TEST_DATABASE_URL},async()=>{
 const url=new URL(process.env.GEOX_COOK_READ_SQL_TEST_DATABASE_URL!);
 assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(url.hostname,'127.0.0.1');assert.equal(url.pathname,'/geox_cook_product_test');assert.equal(url.username,'postgres');
 const db=new Pool({connectionString:url.toString(),max:1});
 const c=await db.connect();
 try{
  await c.query('BEGIN');
  const identity=(await c.query('SELECT current_database() AS db,current_user AS role')).rows[0];assert.equal(identity.db,'geox_cook_product_test');assert.equal(identity.role,'postgres');
  const baseAt='2026-11-16T00:00:00.000Z';
  const testGrant:ObservationDisplayGrantV1={...cookScope,dataset_id:cookDataset,source_use_policy_ref:'USDA_AWDB_PUBLIC_STATION_TEST_USE_V1',approval_ref:'fixture:read-sql-only',customer_visible:true,permission:'CANONICAL_OBSERVATION_DISPLAY',expires_at:'2026-12-01T00:00:00.000Z'};
  const readScope={tenant_id:cookScope.tenant_id,project_id:cookScope.project_id,group_id:cookScope.group_id,allowed_field_ids:[cookScope.field_id],can_preview_all_fields:false};
  const make=(depth:number,hour:number,value:number)=>{
   const at=new Date(Date.parse(baseAt)+hour*3600000).toISOString(),source='2198:WA:SCAN:SMS:1:'+depth;
   const row=fact('rolled-back-read-fixture:'+depth+':'+hour,at),p=row.record_json.payload;
   Object.assign(p,cookScope,{binding_id:'awdb_scan_sms_'+depth+'mm_v1',dataset_id:cookDataset,source_record_id:source+':'+at,origin_source_id:source,limitations:['TEST_ONLY_NO_PRODUCTION_AUTHORITY','SYNTHETIC_ROLLBACK_SQL_REGRESSION_NOT_SOURCE_EVIDENCE']});
   Object.assign(p.canonical_payload,{measurement_depth_mm:depth,value:value/100});
   Object.assign(p.source_payload,{use_policy_ref:testGrant.source_use_policy_ref,station_triplet:'2198:WA:SCAN',station_latitude:46.78373,station_longitude:-117.08008,source_utc_offset_hours:-8,raw_value:value,element:{elementCode:'SMS',ordinal:1,storedUnitCode:'pct',derivedData:false,heightDepth:-depth/25.4}});
   p.role_time.ingested_at='2026-11-16T12:00:00.000Z';
   Object.assign(p.quality,{status:'LIMITED',scientific_qualification:'NOT_ESTABLISHED',canonical_payload_sha256:semanticHashV1(p.canonical_payload)});
   return row;
  };
  const rows=[...cookDepths.map((d,i)=>make(d,i+1,20+i)),make(50.8,8,42),make(50.8,9,43)];
  for(const row of rows)await c.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb)',[row.fact_id,row.occurred_at,'mcft_cap09_external_formal_evidence_v1',JSON.stringify(row.record_json)]);
  await c.query('SET LOCAL ROLE geox_cook_test_reader');
  const role=(await c.query("SELECT current_user AS role,has_table_privilege(current_user,'public.facts','INSERT,UPDATE,DELETE') AS write_allowed")).rows[0];assert.equal(role.role,'geox_cook_test_reader');assert.equal(role.write_allowed,false);
  const b=new PostgresFieldObservationHistoryBuilderV1(c as never,{grants:[testGrant],cursorSecret:options.cursorSecret,now});
  const latest=await b.build(readScope,cookScope.field_id,{view:'latest'});
  assert.equal(latest.status,'AVAILABLE');assert.equal(latest.next_cursor,null);assert.equal(latest.items.length,5);
  for(const depth of cookDepths){const actual=latest.items.find(i=>i.measurement.measurement_depth_mm===depth)!;const expected=rows.filter(r=>r.record_json.payload.canonical_payload.measurement_depth_mm===depth).sort((x,y)=>Date.parse(y.occurred_at)-Date.parse(x.occurred_at))[0];assert.equal(actual.time.observed_at,expected.occurred_at);assert.equal(actual.measurement.value,expected.record_json.payload.canonical_payload.value);}
  const first=await b.build(readScope,cookScope.field_id,{view:'recent',limit:2});assert.ok(first.next_cursor);assert.deepEqual(first.items.map(x=>x.measurement.value),[.43,.42]);
  const next=await b.build(readScope,cookScope.field_id,{view:'recent',limit:2,cursor:first.next_cursor});assert.equal(next.page.as_of,first.page.as_of);assert.ok(next.items.every(x=>!first.items.some(y=>y.fact_id===x.fact_id)));
  await assert.rejects(()=>b.build(readScope,cookScope.field_id,{cursor:first.next_cursor}),/CURSOR/);
  await assert.rejects(()=>b.build(readScope,cookScope.field_id,{view:'latest',cursor:first.next_cursor}),/CURSOR/);
  const denied=await new PostgresFieldObservationHistoryBuilderV1(c as never,{grants:[],cursorSecret:options.cursorSecret,now}).build(readScope,cookScope.field_id,{view:'latest'});assert.equal(denied.status,'UNAVAILABLE');assert.equal(denied.items.length,0);
 }finally{await c.query('ROLLBACK');c.release();await db.end();}
});
