import test from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import {createNoaaStationHourlyDisplayReaderV1,type StationWeatherContextV1} from '../../services/awdb_station_observation_store_v1.js';
import {digest,sha256} from '../../domain/field/soil_csv_p2_v1.js';
import type { GeoxLandGrantV1, VerifiedAssertion, FormalIdentityPortV1 } from '../../auth/manager_authority_v1.js';
import { createManagerObserveReadOnlyAppV1, MANAGER_OBSERVE_READ_PATHS_V1, type ManagerObserveReadOnlyCompositionV1 } from './manager_observe_readonly_app_v1.js';

const tenant={issuer:'fixture-idp',id:'tenant-a',version:'v1'};
const membership={issuer:'fixture-idp',id:'member-a',version:'v1'};
const source={issuer:'fixture-directory',id:'grant-a',version:'v1'};
const bearer={authorization:'Bearer isolated-formal-manager-token'};
const root='/api/v1/manager/fields';
function fixture(){
 let revoked=false, grantRevoked=false, expired=false;
 let queries=0, connections=0, verified=0, grants=0, inventoryCalls=0;
 const now=()=>Date.now();
 const assertion=():VerifiedAssertion=>({issuer:'fixture-idp',subject:'human-a',principal_kind:'HUMAN',canonical_tenant_ref:tenant,membership_ref:membership,membership_status:revoked?'REVOKED':'ACTIVE',mapping_version:'v1',credential_ref:'a'.repeat(64),valid_until:new Date(now()+(expired?-1000:30000)).toISOString()});
 const identity:FormalIdentityPortV1={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',
   async verify(token,requested){verified++;assert.deepEqual(requested,tenant);if(token!=='isolated-formal-manager-token')throw Error('DENIED');return {};},
   authorize(){return assertion();},authorizeResource(){throw Error('WRITE_NOT_ALLOWED');},invalidate(){}};
 const land=(field:string,action:GeoxLandGrantV1['action']):GeoxLandGrantV1=>({
   status:'ACTIVE',issuer:'fixture-idp',subject:'human-a',canonical_tenant_ref:tenant,membership_ref:membership,mapping_version:'v1',source_ref:source,actor_id:'manager-a',tenant_id:'tenant-a',project_id:'project-a',group_id:'group-a',field_id:field,action,checked_at:new Date(now()).toISOString(),valid_until:new Date(now()+20000).toISOString()});
 const config:ManagerObserveReadOnlyCompositionV1={identity,issuer:'fixture-idp',canonicalTenantRef:tenant,
   async resolveLandGrant({field_id,action}){grants++;return !grantRevoked&&field_id==='field-a'&&['READ_FIELD_GEOMETRY','READ_SOIL_DOCUMENT','READ_CROP_REVIEW'].includes(action)?land(field_id,action):null;},
   async resolveLandInventory(){inventoryCalls++;return {purpose:'LIST_MANAGED_FIELDS',status:'ACTIVE',issuer:'fixture-idp',subject:'human-a',canonical_tenant_ref:tenant,membership_ref:membership,mapping_version:'v1',source_ref:source,checked_at:new Date(now()).toISOString(),valid_until:new Date(now()+20000).toISOString(),grants:[]};}};
 const pool={async query(sql:string,args:unknown[]){queries++;assert.match(sql,/^SELECT field_id FROM public\.field_index_v1/);assert.deepEqual(args,['tenant-a','project-a','group-a','field-a']);return {rows:[{field_id:'field-a'}]};},async connect(){connections++;throw Error('NO_DATABASE_CONNECTION_EXPECTED');}} as unknown as Pool;
 return {pool,config,revoke:()=>{revoked=true;},revokeLand:()=>{grantRevoked=true;},expire:()=>{expired=true;},counts:()=>({queries,connections,verified,grants,inventoryCalls})};
}
test('exact eleven read routes; no command, test-only twin, client-token or science calculation surface',async()=>{
 const f=fixture(),app=createManagerObserveReadOnlyAppV1(f.pool,f.config);
 try{await app.ready();
   for(const path of MANAGER_OBSERVE_READ_PATHS_V1){const url=path.replace(':field_id','field-a').replace(':review_id','review-a');assert.equal((await app.inject({method:'GET',url})).statusCode,401,url);for(const method of ['POST','PUT','PATCH','DELETE','HEAD'] as const)assert.equal((await app.inject({method,url,headers:bearer})).statusCode,404,method+' '+url);}
   for(const url of ['/api/product/v1/overview',root+'/field-a/customer-native-twin',root+'/field-a/customer-native-twin/scenarios',root+'/field-a/crop-reviews/review-a',root+'/field-a/crop-reviews/review-a/native-assessment',root+'/field-a/crop-reviews/review-a/climate-context','/api/v1/ao-act/tasks'])assert.equal((await app.inject({method:'GET',url,headers:bearer})).statusCode,404,url);
   assert.equal((await app.inject({method:'GET',url:root,headers:{authorization:'Bearer ordinary-client-token'}})).statusCode,403);
   assert.equal(f.counts().queries,0);assert.equal(f.counts().connections,0);
 }finally{await app.close();}
});
test('directory inventory is explicit; forged scope query cannot enumerate',async()=>{
 const f=fixture(),app=createManagerObserveReadOnlyAppV1(f.pool,f.config);
 try{const denied=await app.inject({method:'GET',url:root+'?tenant_id=other',headers:bearer});assert.equal(denied.statusCode,400);assert.equal(f.counts().verified,0);
 const ok=await app.inject({method:'GET',url:root,headers:bearer});assert.equal(ok.statusCode,200);assert.deepEqual(ok.json(),{ok:true,fields:[]});assert.equal(f.counts().inventoryCalls,1);assert.equal(f.counts().queries,0);
 }finally{await app.close();}
});
test('land grant is not scientific display permission; absent grant exposes no observation or forecast content',async()=>{
 const f=fixture(),app=createManagerObserveReadOnlyAppV1(f.pool,f.config);
 try{const obs=await app.inject({method:'GET',url:root+'/field-a/observations',headers:bearer});assert.equal(obs.statusCode,200);assert.equal(obs.json().status,'UNAVAILABLE');assert.deepEqual(obs.json().items,[]);assert.ok(obs.json().limitation_reason_codes.includes('OBSERVATION_CUSTOMER_DISPLAY_PERMISSION_NOT_ESTABLISHED'));assert.equal(obs.headers['cache-control'],'no-store');
 const projection=obs.json();assert.equal(projection.ok,true);assert.equal(projection.schema_version,'geox.field-observation-history-projection.v1');assert.equal(projection.field_ref,'field-a');assert.equal(projection.count,0);assert.equal(projection.envelope.subject_scope.field_id,'field-a');assert.equal(projection.envelope.subject_scope.tenant_id,'tenant-a');assert.equal(projection.envelope.projection_semantics,'HISTORICAL_REPLAY');assert.equal(projection.current_condition_effect,'NO_PROMOTION');assert.ok(Number.isFinite(Date.parse(projection.page.as_of)));
 const forecast=await app.inject({method:'GET',url:root+'/field-a/historical-forecast',headers:bearer});assert.equal(forecast.statusCode,200);assert.deepEqual(forecast.json().runs,[]);assert.equal(forecast.json().status,'UNAVAILABLE');assert.equal(forecast.json().action_authority,false);assert.equal(forecast.json().current_condition_effect,'NO_PROMOTION');
 assert.equal(f.counts().queries,1);assert.equal(f.counts().connections,0);
 }finally{await app.close();}
});
test('wrong field, forged query scope, revoked land, revoked membership and expired token fail closed before reading data',async()=>{
 const f=fixture(),app=createManagerObserveReadOnlyAppV1(f.pool,f.config);
 try{const read=(url:string)=>app.inject({method:'GET',url,headers:bearer});
 assert.equal((await read(root+'/other/observations')).statusCode,403);
 assert.equal((await read(root+'/field-a/observations?tenant_id=other')).statusCode,400);
 assert.equal((await read(root+'/field-a/crop-reviews?tenant_id=other')).statusCode,400);
 assert.equal((await read(root+'/other/crop-reviews')).statusCode,403);
 f.revokeLand();assert.equal((await read(root+'/field-a/historical-forecast')).statusCode,403);
 for(const suffix of ['/crop-reviews','/crop-reviews/review-a/scientific-result','/crop-reviews/review-a/knowledge-evidence'])assert.equal((await read(root+'/field-a'+suffix)).statusCode,403);
 f.revoke();assert.equal((await read(root)).statusCode,403);assert.equal(f.counts().queries,0);assert.equal(f.counts().connections,0);
 }finally{await app.close();}
 const e=fixture(),expired=createManagerObserveReadOnlyAppV1(e.pool,e.config);try{e.expire();assert.equal((await expired.inject({method:'GET',url:root,headers:bearer})).statusCode,403);assert.equal(e.counts().inventoryCalls,0);}finally{await expired.close();}
});
test('missing authoritative inventory configuration fails at composition',()=>{const f=fixture();assert.throws(()=>createManagerObserveReadOnlyAppV1(f.pool,{...f.config,resolveLandInventory:undefined}),/MANAGER_OBSERVE_INVENTORY_PROVIDER_REQUIRED/);});
test('composition rejects registration of an additional route',async()=>{const f=fixture(),app=createManagerObserveReadOnlyAppV1(f.pool,f.config);try{assert.throws(()=>app.post('/unexpected-write',async()=>({ok:true})),/MANAGER_OBSERVE_ROUTE_BOUNDARY_VIOLATION/);}finally{await app.close();}});

test('existing crop-review inventory reads scoped native rows only, without writes',async()=>{
 const f=fixture(),queries:string[]=[];
 const scope={tenant_id:'tenant-a',project_id:'project-a',group_id:'group-a',field_id:'field-a'};
 const intent={review_id:'review-a',question_type:'CROP_SUITABILITY_REVIEW',crop_codes:['CORN','SOYBEAN'],target_start_date:'2026-11-01',target_end_date:'2026-12-01',documents:[]};
 const basis={scope,intent,audit:{credential_ref:'private-not-returned'}},result={basis_sha256:digest(basis),status:'PENDING_NATIVE_ASSESSMENT',action_authority:false};
 const row={review_id:'review-a',actor_id:'manager-a',intent_sha256:digest({scope,actor_id:'manager-a',intent}),basis,result,result_sha256:digest(result),created_at:'2026-11-01T00:00:00.000Z'};
 const client={async query(sql:string,args?:unknown[]){queries.push(sql);if(sql.startsWith('SELECT')){
 assert.deepEqual(args,['tenant-a','project-a','group-a','field-a']);
 if(sql.includes('public.field_index_v1'))return {rowCount:1,rows:[{field_id:'field-a'}]};
 assert.match(sql,/geox_manager_v1\.field_crop_review_p3_v1/);return {rowCount:1,rows:[row]};
 }return {rows:[]};},release(){}};
 const pool={...f.pool,connect:async()=>client} as unknown as Pool;
 const app=createManagerObserveReadOnlyAppV1(pool,f.config);
 try{const x=await app.inject({method:'GET',url:root+'/field-a/crop-reviews',headers:bearer});assert.equal(x.statusCode,200,x.body);assert.deepEqual(x.json(),{ok:true,reviews:[{review_id:'review-a',created_at:row.created_at,intent,status:'PENDING_NATIVE_ASSESSMENT',action_authority:false}],more_history_available:false});assert.equal(queries[0],'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');assert.equal(queries.at(-1),'COMMIT');assert.ok(queries.every(sql=>!/\b(INSERT|UPDATE|DELETE|FOR UPDATE)\b/.test(sql)));}finally{await app.close();}
});

test('geometry and soil inventory reuse native readers, exact scoped read-only transactions and no file download',async()=>{
 const f=fixture(),queries:string[]=[];
 const polygon={type:'Polygon',coordinates:[[[1,1],[2,1],[2,2],[1,2],[1,1]]]};
 const ts=1760000000000,scope=['tenant-a','project-a','group-a','field-a'];
 const original=Buffer.from('retained fixture original'),candidates=[{row_number:2,sample_id:'s1',sampled_on:'2026-10-01',latitude_deg:1.5,longitude_deg:1.5,depth_top_cm:0,depth_bottom_cm:20,analyte:'ph_water',value:6.2,unit:'pH',method:'water_1_1'}];
 const basis=digest({geometry:polygon,updated_ts_ms:String(ts)}),candidate=digest(candidates);
 const document={document_id:'doc-a',revision:1,original_name:'soil.csv',source_label:'fixture',original_sha256:sha256(original),candidate_sha256:candidate,boundary_sha256:basis,previous_original_sha256:null,upload_fact_id:'upload-a',uploaded_by:'manager-a',uploaded_at:'2026-10-01T00:00:00.000Z',candidates,original_bytes:original,confirmation_fact_id:'confirm-a',confirmed_by:'manager-a',confirmed_at:'2026-10-01T01:00:00.000Z',confirmed_sha256:candidate};
 let soilGranted=true;const originalGrant=f.config.resolveLandGrant!;f.config.resolveLandGrant=async x=>x.action==='READ_SOIL_DOCUMENT'&&!soilGranted?null:originalGrant(x);
 const client={async query(sql:string,args?:unknown[]){queries.push(sql);
  if(sql.startsWith('SELECT p.polygon_geojson_json')){assert.deepEqual(args,scope);return {rows:[{polygon_geojson_json:polygon,updated_ts_ms:ts,field_updated_ts_ms:ts}]};}
  if(sql.startsWith('SELECT field_id FROM public.field_index_v1')){assert.deepEqual(args,scope);return {rows:[{field_id:'field-a'}]};}
  if(sql.startsWith('SELECT polygon_geojson_json')){assert.deepEqual(args,['tenant-a','field-a']);return {rows:[{polygon_geojson_json:polygon,updated_ts_ms:ts}]};}
  if(sql.includes('field_soil_document_revision_p2_v1')){assert.deepEqual(args,scope);return {rows:[document]};}
  assert.ok(/^(BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY|SET LOCAL|COMMIT|ROLLBACK)/.test(sql));return {rows:[]};
 },release(){}};
 const pool={...f.pool,connect:async()=>client} as unknown as Pool;
 const app=createManagerObserveReadOnlyAppV1(pool,f.config);
 const geometry=root+'/field-a/geometry',soil='/api/v1/fields/field-a/soil-documents';
 try{
  const g=await app.inject({method:'GET',url:geometry,headers:bearer});assert.equal(g.statusCode,200,g.body);assert.deepEqual(g.json().geometry,polygon);
  const d=await app.inject({method:'GET',url:soil,headers:bearer});assert.equal(d.statusCode,200,d.body);assert.equal(d.json().field_id,'field-a');assert.equal(d.json().scientific_qualification,'NOT_ESTABLISHED');assert.equal(d.json().documents[0].current_context_eligible,true);assert.equal(d.json().documents[0].status,'MANAGER_CONFIRMED_ASSERTION');assert.deepEqual(d.json().documents[0].candidates,candidates);assert.equal(d.json().documents[0].original_bytes,undefined);
  assert.equal(queries.filter(x=>x==='BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY').length,2);
  const n=queries.length;
  for(const path of [geometry,soil])assert.equal((await app.inject({method:'GET',url:path+'?tenant_id=other',headers:bearer})).statusCode,400);
  for(const path of [root+'/other/geometry','/api/v1/fields/other/soil-documents'])assert.equal((await app.inject({method:'GET',url:path,headers:bearer})).statusCode,403);
  assert.equal((await app.inject({method:'GET',url:soil+'/doc-a/1/original',headers:bearer})).statusCode,404);
  assert.equal((await app.inject({method:'POST',url:soil+'/doc-a/confirm',headers:bearer})).statusCode,404);
  soilGranted=false;assert.equal((await app.inject({method:'GET',url:soil,headers:bearer})).statusCode,403);
  f.revokeLand();for(const path of [geometry,soil])assert.equal((await app.inject({method:'GET',url:path,headers:bearer})).statusCode,403);
  assert.equal(queries.length,n);
 }finally{await app.close();}
});

test('context source absent or foreign scope fails closed without SQL',async()=>{
 const f=fixture();let reads=0;
 const app=createManagerObserveReadOnlyAppV1(f.pool,f.config);
 try{for(const [path,reason] of [['weather-context','WEATHER_SOURCE_NOT_BOUND'],['current-condition','MCFT_CURRENT_DISPLAY_SOURCE_NOT_BOUND']]){
  const u=root+'/field-a/'+path,res=await app.inject({method:'GET',url:u,headers:bearer});assert.equal(res.statusCode,200,res.body);assert.equal(res.json().reason_code,reason);assert.equal(res.json().action_authority,false);
  assert.equal((await app.inject({method:'GET',url:u+'?tenant_id=other',headers:bearer})).statusCode,400);
  assert.equal((await app.inject({method:'GET',url:root+'/other/'+path,headers:bearer})).statusCode,403);
 }}finally{await app.close();}
 f.config.fieldContext={resolveCurrentConditionDisplay:async()=>({scope:{tenant_id:'other',project_id:'project-a',group_id:'group-a',field_id:'field-a',season_id:'s',zone_id:'z'},source_fact_ref:'fact',object_ref:'object',object_hash:'sha256:'+'a'.repeat(64),approval_ref:'approval',valid_until:new Date(Date.now()+10000).toISOString()}),stateReader:{async buildFieldSummaryV1(){reads++;throw Error('MUST_NOT_READ');}}};
 const next=createManagerObserveReadOnlyAppV1(f.pool,f.config);try{const res=await next.inject({method:'GET',url:root+'/field-a/current-condition',headers:bearer});assert.equal(res.statusCode,200);assert.equal(res.json().reason_code,'MCFT_CURRENT_DISPLAY_NOT_ESTABLISHED');assert.equal(reads,0);assert.equal(f.counts().connections,0);assert.equal(f.counts().queries,0);}finally{await next.close();}
});
test('weather reads only exact authorized stored geometry; denied field never reaches provider',async()=>{
 const f=fixture();let calls=0;
 const t=Math.floor(Date.now()/3600000)*3600000,points=(start:number)=>Array.from({length:24},(_,i)=>({time_utc:new Date(start+i*3600000).toISOString(),temperature_c:10,precipitation_mm:0,et0_mm:null}));
 const shape={type:'Polygon',coordinates:[[[1,1],[2,1],[2,2],[1,2],[1,1]]]};
 const c={async query(sql:string,args?:unknown[]){if(sql.startsWith('SELECT')){assert.deepEqual(args,['tenant-a','project-a','group-a','field-a']);return {rows:[{polygon_geojson_json:shape}]};}assert.ok(/^(BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY|SET LOCAL|COMMIT|ROLLBACK)/.test(sql));return {rows:[]};},release(){}};
 f.config.fieldContext={weatherGrid:async location=>{calls++;assert.deepEqual(location,{latitude:1.4,longitude:1.4});return {source:'OPEN_METEO_FORECAST_GRID',semantics:'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS',location,retrieved_at:new Date().toISOString(),provider_issue_time:null,past:points(t-23*3600000),future:points(t+2*3600000)};}};
 const app=createManagerObserveReadOnlyAppV1({...f.pool,connect:async()=>c} as unknown as Pool,f.config);
 try{const u=root+'/field-a/weather-context';assert.equal((await app.inject({method:'GET',url:root+'/other/weather-context',headers:bearer})).statusCode,403);assert.equal(calls,0);const ok=await app.inject({method:'GET',url:u,headers:bearer});assert.equal(ok.statusCode,200,ok.body);assert.equal(ok.json().weather.semantics,'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS');assert.equal(ok.json().saved_boundary,undefined);assert.equal(calls,1);f.revokeLand();assert.equal((await app.inject({method:'GET',url:u,headers:bearer})).statusCode,403);assert.equal(calls,1);}finally{await app.close();}
});

test('bound grid keeps the exact saved boundary and refuses an in-flight version change',async()=>{
 const f=fixture();let calls=0,version='10',changeOnRead=false;
 const t=Math.floor(Date.now()/3600000)*3600000,points=(start:number)=>Array.from({length:24},(_,i)=>({time_utc:new Date(start+i*3600000).toISOString(),temperature_c:10,precipitation_mm:0,et0_mm:null}));
 const shape={type:'Polygon',coordinates:[[[1,1],[2,1],[2,2],[1,2],[1,1]]]};
 const c={async query(sql:string,args?:unknown[]){if(sql.startsWith('SELECT')){assert.deepEqual(args,['tenant-a','project-a','group-a','field-a']);return {rows:[{polygon_geojson_json:shape,updated_ts_ms:version}]};}assert.match(sql,/^(BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY|SET LOCAL|COMMIT|ROLLBACK)/);return {rows:[]};},release(){}};
 f.config.fieldContext={boundWeatherGrid:async b=>{calls++;assert.equal(b.updated_ts_ms,version);if(changeOnRead)version='11';return {source:'OPEN_METEO_FORECAST_GRID',semantics:'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS',location:{latitude:1.4,longitude:1.4},retrieved_at:new Date().toISOString(),provider_issue_time:null,past:points(t-23*3600000),future:points(t+2*3600000)};}};
 const app=createManagerObserveReadOnlyAppV1({...f.pool,connect:async()=>c} as unknown as Pool,f.config);
 const read=(field='field-a')=>app.inject({method:'GET',url:root+'/'+field+'/weather-context',headers:bearer});
 try{
  assert.equal((await read('other')).statusCode,403);assert.equal(calls,0);
  const first=await read();assert.equal(first.statusCode,200,first.body);const firstPin=first.json().saved_boundary;
  assert.equal(firstPin.version,'10');assert.match(firstPin.sha256,/^[a-f0-9]{64}$/);
  changeOnRead=true;const changed=await read();assert.equal(changed.statusCode,200,changed.body);
  assert.equal(changed.json().reason_code,'WEATHER_BOUNDARY_CHANGED');assert.equal(changed.json().weather,undefined);assert.equal(changed.json().saved_boundary,undefined);
  changeOnRead=false;const latest=await read();assert.equal(latest.statusCode,200,latest.body);
  assert.equal(latest.json().saved_boundary.version,'11');assert.notEqual(latest.json().saved_boundary.sha256,firstPin.sha256);
 }finally{await app.close();}
});

test('strict grid source validates exact UTC windows and never treats missing rain as zero',async()=>{
 const {readExactFieldWeatherGridV1}=await import('../../services/weather_provider_v1.js');
 const now=Date.parse('2026-11-28T12:20:00Z'),h=3600000,start=Date.parse('2026-11-27T00:00:00Z'),time=Array.from({length:72},(_,i)=>new Date(start+i*h).toISOString().slice(0,16));
 const data={utc_offset_seconds:0,hourly_units:{temperature_2m:'°C',precipitation:'mm',et0_fao_evapotranspiration:'mm'},hourly:{time,temperature_2m:time.map(()=>10),precipitation:time.map(()=>0) as (number|null)[],et0_fao_evapotranspiration:time.map(()=>null)}};
 const location={latitude:1.4,longitude:2.4};let calls=0;
 const fetcher:typeof fetch=async(input)=>{calls++;const u=new URL(String(input));assert.equal(u.hostname,'customer-api.open-meteo.com');assert.equal(u.searchParams.get('apikey'),'fixture-key');assert.equal(u.searchParams.get('latitude'),'1.4');assert.equal(u.searchParams.get('longitude'),'2.4');assert.equal(u.searchParams.get('timezone'),'UTC');return new Response(JSON.stringify(data));};
 const w=await readExactFieldWeatherGridV1(location,'fixture-key',fetcher,()=>now);assert.equal(w.past.length,24);assert.equal(w.future.length,24);assert.equal(w.past[0].time_utc,'2026-11-27T13:00:00.000Z');assert.equal(w.future[0].time_utc,'2026-11-28T14:00:00.000Z');assert.equal(w.future[23].time_utc,'2026-11-29T13:00:00.000Z');assert.equal(w.provider_issue_time,null);assert.equal(w.past[0].precipitation_mm,0);assert.equal(w.past[0].et0_mm,null);
 data.hourly.precipitation[13]=null;await assert.rejects(()=>readExactFieldWeatherGridV1(location,'fixture-key',fetcher,()=>now),/WINDOW_INCOMPLETE/);await assert.rejects(()=>readExactFieldWeatherGridV1({latitude:NaN,longitude:2.4},'fixture-key',fetcher,()=>now),/LOCATION_REQUIRED/);await assert.rejects(()=>readExactFieldWeatherGridV1(location,'',fetcher,()=>now),/LICENSED_API_KEY_REQUIRED/);assert.equal(calls,2);
});

test('recorded context binds independent source display, exact scope, and no execution promotion',async()=>{
 const f=fixture(),path=root+'/field-a/recorded-context',read=(app:ReturnType<typeof createManagerObserveReadOnlyAppV1>,url=path)=>app.inject({method:'GET',url,headers:bearer});
 const no=createManagerObserveReadOnlyAppV1(f.pool,f.config);
 try{const x=await read(no);assert.equal(x.statusCode,200);assert.equal(x.json().crop.reason_code,'DISPLAY_SOURCE_NOT_BOUND');assert.equal(f.counts().connections,0);}finally{await no.close();}
 const scope={tenant_id:'tenant-a',project_id:'project-a',group_id:'group-a',field_id:'field-a'};
 let revoke=false,wrong=false;const sqls:string[]=[];
 const client={async query(sql:string,args?:unknown[]){sqls.push(sql);if(sql.startsWith('SELECT')){assert.deepEqual(args,Object.values(scope));if(sql.includes('crop_context_v1'))return {rows:[{season_id:'season-a',status:'PLANTED_CONFIRMED',crop_code:'CORN',crop_stage:'V6',source:'USER_DECLARED',updated_at:'2026-11-01T00:00:00Z'}]};if(sql.includes('device_status_index_v1'))return {rows:[{device_id:'device-a',status:'ONLINE',last_heartbeat_ts_ms:1760000000000}]};return {rows:[{operation_plan_id:'plan-a',status:'DISPATCHED',receipt_fact_id:null}]};}return {rows:[]};},release(){}};
 const pool={...f.pool,connect:async()=>client} as unknown as Pool;
 const app=createManagerObserveReadOnlyAppV1(pool,{...f.config,recordedContext:{async resolveDisplay(a,kind){if(revoke)return null;return {scope:{...scope,field_id:wrong?'other':'field-a'},actor_id:a.actor_id,credential_ref:a.credential_ref,kind,approval_ref:'approval-a',valid_until:new Date(Date.now()+10000).toISOString()};}}});
 try{const x=await read(app);assert.equal(x.statusCode,200,x.body);const v=x.json();assert.equal(v.crop.records[0].recorded_stage,'V6');assert.equal(v.devices.records[0].record_ref,'device-a');assert.equal(v.plans.records[0].receipt_fact_ref,null);assert.equal(v.execution_evidence,'NOT_ESTABLISHED');assert.equal(v.biological_stage_authority,'NOT_ESTABLISHED');assert.equal(v.action_authority,false);assert.equal(sqls.filter(s=>s==='BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY').length,3);assert.equal((await read(app,path+'?tenant_id=x')).statusCode,400);assert.equal((await read(app,root+'/other/recorded-context')).statusCode,403);const n=sqls.length;wrong=true;assert.equal((await read(app)).json().crop.reason_code,'DISPLAY_NOT_ESTABLISHED');assert.equal(sqls.length,n);wrong=false;revoke=true;assert.equal((await read(app)).json().plans.reason_code,'DISPLAY_NOT_ESTABLISHED');assert.equal(sqls.length,n);}finally{await app.close();}
});

test('KNMI hourly archive GET uses exact manager land geometry and keeps M08 independent',async()=>{
 const {parseKnmiStationHourlyHistoryV1}=await import('../../domain/agronomy/knmi_station_hourly_history_v1.js');
 const f=fixture();let selects=0;const near={type:'Polygon',coordinates:[[[4.342,51.449],[4.343,51.449],[4.343,51.450],[4.342,51.450],[4.342,51.449]]]};const far={type:'Polygon',coordinates:[[[1,1],[2,1],[2,2],[1,2],[1,1]]]};let shape=near;
 const raw='# SOURCE: ROYAL NETHERLANDS METEOROLOGICAL INSTITUTE (KNMI)\n# 340 4.342 51.449 19.20 Woensdrecht Airport\n# STN,YYYYMMDD,HH,T,RH,U,FH,Q,SQ\n'+Array.from({length:24},(_,i)=>['340','20261104',i+1,'48',i===0?'-1':i===23?'12':'0','82','50','',''].join(',')).join('\n')+'\n';
 const bytes=Buffer.from(raw);f.config.fieldContext={knmiHourlyArchive:parseKnmiStationHourlyHistoryV1(bytes,'sha256:'+sha256(bytes),'2026-12-04T00:00:00.000Z')};
 const c={async query(sql:string,args?:unknown[]){if(sql.startsWith('SELECT')){selects++;assert.deepEqual(args,['tenant-a','project-a','group-a','field-a']);return {rows:[{polygon_geojson_json:shape}]};}assert.ok(/^(BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY|SET LOCAL|COMMIT|ROLLBACK)/.test(sql));return {rows:[]};},release(){}};
 const app=createManagerObserveReadOnlyAppV1({...f.pool,connect:async()=>c} as unknown as Pool,f.config);
 try{const url=root+'/field-a/weather-context';assert.equal((await app.inject({method:'GET',url})).statusCode,401);assert.equal((await app.inject({method:'GET',url:root+'/other/weather-context',headers:bearer})).statusCode,403);assert.equal(selects,0);const ok=await app.inject({method:'GET',url,headers:bearer});assert.equal(ok.statusCode,200,ok.body);const v=ok.json();assert.equal(v.action_authority,false);assert.equal(v.weather.source,'KNMI_HOURLY_STATION_ARCHIVE');assert.ok(v.weather.distance_km<1);assert.equal(v.weather.days[0].precipitation_quantified_mm,1.2);assert.equal(v.weather.forecast_status,'UNAVAILABLE');assert.equal(v.weather.latest_live_observation_status,'UNAVAILABLE');assert.equal(v.weather.hours[23].time_utc,'2026-11-05T00:00:00.000Z');assert.equal(v.weather.hours[0].solar_radiation_j_cm2,null);shape=far;const bad=await app.inject({method:'GET',url,headers:bearer});assert.equal(bad.json().reason_code,'KNMI_STATION_HISTORY_UNAVAILABLE');assert.equal(bad.json().weather,undefined);f.revokeLand();assert.equal((await app.inject({method:'GET',url,headers:bearer})).statusCode,403);assert.equal(selects,2);}finally{await app.close();}
});

test('F13 existing recorded-context requires authorized exact case, preserves unknown and denies source drift',async()=>{
 const f=fixture(),s={tenant_id:'tenant-a',project_id:'project-a',group_id:'group-a',field_id:'field-a'};
 const ref={kind:'CASE' as const,id:'case-a',version:2,content_hash:'sha256:'+'a'.repeat(64)};
 const fact=(fact_id:string,type:string,payload:Record<string,unknown>)=>({fact_id,type,payload:{...s,...payload}});
 const input:import('../../product_projection/customer/irrigation_outcome_case_v1.js').FopReadSourcesV0={scope:s,case_record:{scope:s,ref,current:true,decision:'APPROVE'},link_candidates:[{scope:s,case_ref:ref,server_verified:true,source_authority_ref:'native-plan:plan-fact',approval_request_fact_id:'req',approval_decision_fact_id:'decision',operation_plan_fact_id:'plan-fact',operation_plan_id:'plan',task_fact_id:'task-fact'}],facts:[fact('req','approval_request_v1',{request_id:'r'}),fact('decision','approval_decision_v1',{request_id:'r',decision:'APPROVE'}),fact('plan-fact','operation_plan_v1',{operation_plan_id:'plan',approval_request_id:'r',approval_decision_fact_id:'decision',season_id:'season-a',program_id:'program-a',business_case_source:{case_ref:ref}}),fact('task-fact','ao_act_task_v0',{operation_plan_id:'plan',act_task_id:'task'})],observations:[],costs:[]};
 const eventFacts=[fact('outbox','ao_act_dispatch_outbox_v1',{act_task_id:'task',task_fact_id:'task-fact',command_id:'task',dispatch_fact_id:'intent'}),fact('intent','ao_act_task_dispatched_v1',{act_task_id:'task'}),fact('publish','ao_act_downlink_published_v1',{act_task_id:'task',outbox_fact_id:'outbox'}),fact('ack','ao_act_device_ack_received_v1',{act_task_id:'task'})];
 let reads=0,queueReads=0,mode:'good'|'receipt'|'wrong'|'drift'|'test'|'denied'|'move-index'='good';
 let planReads=0,programGrant=true;
 const land=f.config.resolveLandGrant!;
 f.config.resolveLandGrant=async x=>{
  if(x.action!=='READ_FIELD_PROGRAM')return land(x);
  if(!programGrant)return null;
  const a=await land({...x,action:'READ_FIELD_GEOMETRY'});return a?{...a,action:'READ_FIELD_PROGRAM'}:null;
 };
 const client={async query(sql:string,args?:unknown[]){
  if(sql.includes('operation_plan_index_v1')){assert.deepEqual(args,Object.values(s));planReads++;return {rows:[{operation_plan_id:'plan',program_id:'program-a',season_id:'season-a',status:'DISPATCHED',act_task_id:'task',
   source_fact_id:mode==='move-index'&&planReads%2===0?'unrelated-head':mode==='receipt'?'receipt':'transition-head',receipt_fact_id:mode==='receipt'?'receipt':null}]};}
  if(sql.includes('dispatch_queue_v1')){queueReads++;assert.deepEqual(args,['tenant-a','project-a','group-a','task']);return {rows:[{...s,queue_id:'queue',act_task_id:'task',command_id:'task',task_fact_id:'task-fact',outbox_fact_id:'outbox',publish_fact_id:'publish',ack_fact_id:'ack',receipt_fact_id:mode==='receipt'?'receipt':null,state:'ACKED',dispatch_started:true,lease_until_ts:Date.now()-1000}]};}
  if(sql.includes('FROM public.facts')){assert.deepEqual(args?.slice(1),['tenant-a','project-a','group-a']);const x=eventFacts.find(v=>v.fact_id===args?.[0]);return {rows:x?[{fact_id:x.fact_id,record_json:{type:x.type,payload:x.payload}}]:[]};}
  if(sql.includes('crop_context_v1')||sql.includes('device_status_index_v1'))return {rows:[]};
  assert.match(sql,/^(BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY|SET LOCAL|COMMIT|ROLLBACK)/);return {rows:[]};
 },release(){}};
 const pool={...f.pool,connect:async()=>client} as unknown as Pool;
 const app=createManagerObserveReadOnlyAppV1(pool,{...f.config,recordedContext:{
  async resolveDisplay(a,kind){if(kind==='plans'&&mode==='denied')return null;return {scope:s,actor_id:a.actor_id,credential_ref:a.credential_ref,kind,approval_ref:'approval-a',valid_until:new Date(Date.now()+15000).toISOString()};},
  async resolveExecutionCase(x){reads++;assert.equal(x.credential,'isolated-formal-manager-token');assert.equal(x.plan_ref,'plan');assert.equal(x.index_source_fact_ref,mode==='receipt'?'receipt':'transition-head');assert.equal(x.task_ref,'task');const v=structuredClone(input);if(mode==='receipt'){v.link_candidates[0].receipt_fact_id='receipt';v.facts.push(fact('receipt','ao_act_receipt_v0',{act_task_id:'task',source_lane:'FORMAL_OPERATION'}));}if(mode==='wrong')v.scope.field_id='other';if(mode==='drift'&&reads%2===0)v.case_record.current=false;if(mode==='test')v.facts[2].payload.source='FOP_P16_BUSINESS_DECISION_TEST_ONLY';return v;}
 }});
 const url=root+'/field-a/recorded-context',read=()=>app.inject({method:'GET',url,headers:bearer});
 try{
  assert.equal((await app.inject({method:'GET',url})).statusCode,401);assert.equal((await app.inject({method:'GET',url:root+'/other/recorded-context',headers:bearer})).statusCode,403);assert.equal(reads,0);
  let r=await read();assert.equal(r.statusCode,200,r.body);let v=r.json();assert.equal(v.execution_evidence,'RECORDED');const x=v.execution_details.records[0];assert.equal(x.execution_state,'UNKNOWN');assert.equal(x.ack_ref,'ack');assert.equal(x.publish_ref,'publish');assert.equal(x.receipt_ref,null);assert.equal(x.reconciliation_status,'NOT_ESTABLISHED');assert.equal(x.lease_expired,true);assert.equal(x.action_authority,false);assert.ok(!r.body.includes('isolated-formal-manager-token'));assert.equal(reads,2);
  assert.deepEqual(x.program_binding,{program_id:'program-a',season_id:'season-a'});
  assert.equal(x.plan_fact_ref,'plan-fact');assert.equal(x.index_source_fact_ref,'transition-head');
  mode='receipt';r=await read();const arrived=r.json().execution_details.records[0];
  assert.equal(arrived.plan_fact_ref,'plan-fact');assert.equal(arrived.index_source_fact_ref,'receipt');assert.equal(arrived.execution_state,'RECEIPT_RECORDED');
  programGrant=false;r=await read();assert.equal(r.json().execution_details.records[0].program_binding,undefined);programGrant=true;
  mode='move-index';planReads=0;r=await read();assert.equal(r.json().execution_evidence,'NOT_ESTABLISHED');
  for(const m of ['wrong','drift','test','denied'] as const){mode=m;reads=0;const q=queueReads;r=await read();v=r.json();assert.equal(v.execution_evidence,'NOT_ESTABLISHED',m+':'+r.body);assert.equal(v.execution_details,undefined);if(m!=='drift')assert.equal(queueReads,q);if(m==='denied')assert.equal(reads,0);}
 }finally{await app.close();}
});

test('public historical crop uses exact source digest, receipt, geometry and authorized field; no private crop promotion',async()=>{
 const {parsePdokHistoricalCropReferenceV1,bindPdokHistoricalCropReferenceV1,PDOK_CROP_ID,PDOK_CROP_URL}=await import('../../services/pdok_historical_crop_reference_v1.js');
 const f=fixture(),scope={tenant_id:'tenant-a',project_id:'project-a',group_id:'group-a',field_id:'field-a'};
 const geometry={type:'Polygon',coordinates:[[[4.342,51.449],[4.343,51.449],[4.343,51.450],[4.342,51.450],[4.342,51.449]]]};
 const bytes=Buffer.from(JSON.stringify({type:'Feature',id:PDOK_CROP_ID,geometry,properties:{category:'Bouwland',jaar:2025,gewascode:259,gewas:'Mais, snij-',status:'Definitief'}}));
 const receipt={source:'RVO BRP Gewaspercelen / PDOK',source_url:PDOK_CROP_URL,license:'Public Domain Mark 1.0',source_field_id:PDOK_CROP_ID,source_year:2025,crop:'Mais, snij-',crop_code:259,source_status:'Definitief',raw_sha256:sha256(bytes),geometry_sha256:sha256(JSON.stringify(geometry)),binding_kind:'LOCAL_PUBLIC_HISTORICAL_REFERENCE_FIELD_ONLY',geox_field_id:'field_geox_e2e01_001',ownership_or_current_crop_claim:false,retrieved_at:'2026-11-27T09:55:14.000Z'};
 const receiptBytes=Buffer.from(JSON.stringify(receipt)),archive=parsePdokHistoricalCropReferenceV1(bytes,receiptBytes,sha256(bytes));
 assert.throws(()=>parsePdokHistoricalCropReferenceV1(bytes,receiptBytes,'0'.repeat(64)));
 assert.throws(()=>parsePdokHistoricalCropReferenceV1(bytes,Buffer.from(JSON.stringify({...receipt,crop_code:999})),sha256(bytes)));
 assert.equal(bindPdokHistoricalCropReferenceV1({scope,archive},{...scope,field_id:'other'},geometry),null);
 let rows=1,reads=0,changed=false;
 const c={async query(sql:string,args?:unknown[]){if(sql.startsWith('SELECT')){reads++;assert.deepEqual(args,Object.values(scope));return {rows:Array.from({length:rows},()=>({polygon_geojson_json:changed?{...geometry,coordinates:[[[1,1],[2,1],[2,2],[1,2],[1,1]]]}:geometry}))};}assert.match(sql,/^(BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY|SET LOCAL|COMMIT|ROLLBACK)/);return {rows:[]};},release(){}};
 const app=createManagerObserveReadOnlyAppV1({...f.pool,connect:async()=>c} as unknown as Pool,{...f.config,recordedContext:{resolveDisplay:async()=>null,publicHistoricalCrop:{scope,archive}}});
 const url=root+'/field-a/recorded-context',read=()=>app.inject({method:'GET',url,headers:bearer});
 try{assert.equal((await app.inject({method:'GET',url})).statusCode,401);assert.equal((await app.inject({method:'GET',url:root+'/other/recorded-context',headers:bearer})).statusCode,403);assert.equal(reads,0);
 const x=await read(),v=x.json();assert.equal(x.statusCode,200,x.body);assert.equal(v.public_historical_crop.source_year,2025);assert.equal(v.public_historical_crop.crop_code,259);assert.equal(v.public_historical_crop.spatial_binding,'EXACT_RECORDED_POLYGON');assert.equal(v.public_historical_crop.current_crop_authority,false);assert.equal(v.crop.status,'UNAVAILABLE');assert.equal(v.execution_evidence,'NOT_ESTABLISHED');
 changed=true;assert.equal((await read()).json().public_historical_crop,undefined);changed=false;rows=2;assert.equal((await read()).json().public_historical_crop,undefined);f.revokeLand();assert.equal((await read()).statusCode,403);
 }finally{await app.close();}
});

test('BRO regional map raw/receipt binding keeps point data separate from soil tests and denies geometry mismatch',async()=>{
 const {parseBroPublicSoilReferenceV1,bindBroPublicSoilReferenceV1,BRO_POINT,BRO_MAP_URL,BRO_CAP_URL}=await import('../../services/bro_public_soil_reference_v1.js');
 const g={type:'Polygon',coordinates:[[[4.37,51.49],[4.38,51.49],[4.38,51.50],[4.37,51.50],[4.37,51.49]]]};
 const cap=Buffer.from('test-only capabilities'),p={soilcode:'cHn23t',first_soilcode:'cHn23',first_soilname:'Laarpodzolgronden; lemig fijn zand',normal_soilprofile_code:'cHn23t',normal_soilprofile_name:'Laarpodzolgronden; lemig fijn zand',maparea_id:'fixture-map',maparea_collection:'fixture collection',soilslope:'Niet opgenomen'};
 const raw=Buffer.from(JSON.stringify({type:'FeatureCollection',crs:{type:'name',properties:{name:'urn:ogc:def:crs:OGC:1.3:CRS84'}},features:[{type:'Feature',id:'fixture-feature',geometry:g,properties:p}]}));
 const rec={source:'BRO Bodemkaart SGM / TNO / PDOK',license:'CC BY 4.0',source_url:BRO_MAP_URL,capabilities_url:BRO_CAP_URL,raw_sha256:sha256(raw),capabilities_sha256:sha256(cap),content_type:'application/json',advertised_format:'application/json',layer:'soilarea',query_point:BRO_POINT,spatial_support:'PUBLIC_REFERENCE_POINT_LOOKUP_NOT_PARCEL_COVERAGE',retrieved_at:'2026-12-04T17:57:04.293Z',field_measurement:false,scientific_qualification:'NOT_ESTABLISHED',action_authority:false};
 const rb=Buffer.from(JSON.stringify(rec)),hash={raw:sha256(raw),capabilities:sha256(cap),receipt:sha256(rb)};
 const v=parseBroPublicSoilReferenceV1(raw,cap,rb,hash);assert.equal(v.soil_code,'cHn23t');assert.equal(v.field_measurement,false);assert.equal(v.scientific_qualification,'NOT_ESTABLISHED');
 assert.equal(bindBroPublicSoilReferenceV1(v,g),v);assert.equal(bindBroPublicSoilReferenceV1(v,{type:'Polygon',coordinates:[[[1,1],[2,1],[2,2],[1,2],[1,1]]]}),null);
 assert.throws(()=>parseBroPublicSoilReferenceV1(raw,cap,rb,{...hash,raw:'0'.repeat(64)}));assert.throws(()=>parseBroPublicSoilReferenceV1(raw,cap,Buffer.from(JSON.stringify({...rec,field_measurement:true})),hash));
 const {parsePdokHistoricalCropReferenceV1,PDOK_CROP_ID,PDOK_CROP_URL}=await import('../../services/pdok_historical_crop_reference_v1.js');
 const f=fixture(),scope={tenant_id:'tenant-a',project_id:'project-a',group_id:'group-a',field_id:'field-a'};
 const cropBytes=Buffer.from(JSON.stringify({type:'Feature',id:PDOK_CROP_ID,geometry:g,properties:{category:'Bouwland',jaar:2025,gewascode:259,gewas:'Mais, snij-',status:'Definitief'}}));
 const cropReceipt=Buffer.from(JSON.stringify({source:'RVO BRP Gewaspercelen / PDOK',source_url:PDOK_CROP_URL,license:'Public Domain Mark 1.0',source_field_id:PDOK_CROP_ID,source_year:2025,crop:'Mais, snij-',crop_code:259,source_status:'Definitief',raw_sha256:sha256(cropBytes),geometry_sha256:sha256(JSON.stringify(g)),binding_kind:'LOCAL_PUBLIC_HISTORICAL_REFERENCE_FIELD_ONLY',geox_field_id:'field_geox_e2e01_001',ownership_or_current_crop_claim:false,retrieved_at:'2026-11-27T09:55:14.000Z'}));
 let geometry:unknown=g;
 const client={async query(sql:string,args?:unknown[]){if(sql.startsWith('SELECT')){assert.deepEqual(args,Object.values(scope));return {rows:[{polygon_geojson_json:geometry}]};}assert.match(sql,/^(BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY|SET LOCAL|COMMIT|ROLLBACK)/);return {rows:[]};},release(){}};
 const app=createManagerObserveReadOnlyAppV1({...f.pool,connect:async()=>client} as unknown as Pool,{...f.config,recordedContext:{resolveDisplay:async()=>null,publicHistoricalCrop:{scope,archive:parsePdokHistoricalCropReferenceV1(cropBytes,cropReceipt,sha256(cropBytes))},publicSoilReference:v}});
 const url=root+'/field-a/recorded-context';
 try{const out=await app.inject({method:'GET',url,headers:bearer});assert.equal(out.statusCode,200,out.body);assert.equal(out.json().public_soil_reference.soil_code,'cHn23t');assert.equal(out.json().public_soil_reference.field_measurement,false);assert.equal(out.json().crop.status,'UNAVAILABLE');geometry=null;assert.equal((await app.inject({method:'GET',url,headers:bearer})).json().public_soil_reference,undefined);f.revokeLand();assert.equal((await app.inject({method:'GET',url,headers:bearer})).statusCode,403);}finally{await app.close();}
});

test('optional native twin is GET-only and independently denied without display grant',async()=>{
 const f=fixture();let reads=0;const app=createManagerObserveReadOnlyAppV1(f.pool,{...f.config,nativeTwinRead:{readApi:{readCustomerNative:async()=>{reads++;throw Error('UNGRANTED_READ');}},resolveGrant:async()=>null}});
 try{const url=root+'/field-a/customer-native-twin';assert.equal((await app.inject({method:'GET',url})).statusCode,401);assert.equal((await app.inject({method:'GET',url,headers:bearer})).statusCode,403);for(const method of ['POST','PUT','PATCH','DELETE','HEAD'] as const)assert.equal((await app.inject({method,url,headers:bearer})).statusCode,404);assert.equal((await app.inject({method:'POST',url:url+'/scenarios',headers:bearer,payload:{}})).statusCode,404);assert.equal(reads,0);}
 finally{await app.close();}
});

test('Cook NOAA display cache accepts observed subsecond timestamp difference only; preserves timestamps and freshness',async()=>{
 const retrieved=Date.parse('2026-12-07T01:01:56.524Z');
 const generated=Date.parse('2026-12-07T01:01:57.000Z');
 const forecast:Extract<StationWeatherContextV1['forecast'],{status:'AVAILABLE'}>={
  status:'AVAILABLE',source:'NOAA_NWS_HOURLY',generated_at:new Date(generated).toISOString(),
  retrieved_at:new Date(retrieved).toISOString(),
  periods:[{start_utc:'2026-12-07T01:00:00.000Z',end_utc:'2026-12-07T02:00:00.000Z',temperature_c:0,precipitation_probability_pct:0,short_forecast:'Fixture'}]
 };
 const checkCache=async(value:typeof forecast,now:number)=>{
  const read=createNoaaStationHourlyDisplayReaderV1(async()=>value,()=>now);
  assert.deepEqual(await read(),{status:'UNAVAILABLE'});
  await new Promise<void>(resolve=>setImmediate(resolve));
  return read();
 };
 assert.deepEqual(await checkCache(forecast,retrieved),forecast);
 const nearBoundary={...forecast,retrieved_at:'2026-12-07T01:01:56.001Z'};
 assert.deepEqual(await checkCache(nearBoundary,retrieved),nearBoundary);
 for(const value of [
  {...forecast,retrieved_at:'2026-12-07T01:01:56.000Z'},
  {...forecast,generated_at:'2026-12-07T01:01:57.100Z'},
  {...forecast,generated_at:'2026-12-07T01:01:58.000Z'},
  {...forecast,generated_at:'invalid'},
  {...forecast,retrieved_at:'2026-12-07T01:01:56.525Z'}
 ])assert.deepEqual(await checkCache(value,retrieved),{status:'UNAVAILABLE'});
 assert.deepEqual(await checkCache(forecast,retrieved+300001),{status:'UNAVAILABLE'});
 assert.deepEqual(await checkCache({...forecast,periods:[]},retrieved),{status:'UNAVAILABLE'});
});

test('exact field weather refresh reuses provider, bounds requests, fails closed on revocation and expiry',async()=>{
 const {createExactFieldWeatherRefreshV1}=await import('../../services/weather_provider_v1.js');
 const {digest}=await import('../../domain/field/soil_csv_p2_v1.js');
 const geometry={type:'Polygon',coordinates:[[[4,51],[4.001,51],[4.001,51.001],[4,51.001],[4,51]]]},updated_ts_ms='1795773340642';
 const b={tenant_id:'fixture',project_id:'fixture',group_id:'fixture',field_id:'fixture',geometry,updated_ts_ms,boundary_sha256:digest({geometry,updated_ts_ms})};
 let now=Date.parse('2026-11-28T12:10:00Z'),allowed=true,calls=0,keys=0,fail=false;
 const fetcher:typeof fetch=async input=>{
  calls++;assert.equal(new URL(String(input)).hostname,'customer-api.open-meteo.com');
  if(fail)return new Response('',{status:503});
  const t=Math.floor(now/3600000)*3600000, time=Array.from({length:49},(_,i)=>new Date(t+(i-23)*3600000).toISOString().slice(0,16));
  return new Response(JSON.stringify({utc_offset_seconds:0,hourly_units:{temperature_2m:'°C',precipitation:'mm',et0_fao_evapotranspiration:'mm'},hourly:{time,temperature_2m:time.map(()=>12),precipitation:time.map(()=>0),et0_fao_evapotranspiration:time.map(()=>null)}}),{headers:{'content-type':'application/json'}});
 };
 const ports={assertCurrent:(x:unknown)=>{assert.deepEqual(x,b);if(!allowed)throw Error('REVOKED');},loadApiKey:()=>{keys++;return 'fixture-key';},fetcher,clock:()=>now};
 assert.throws(()=>createExactFieldWeatherRefreshV1({...b,boundary_sha256:'0'.repeat(64)},ports),/BINDING_REQUIRED/);
 const reader=createExactFieldWeatherRefreshV1(b,ports);
 assert.equal(calls,0);assert.equal(keys,0);
 const [a,z]=await Promise.all([reader.read(),reader.read()]);assert.deepEqual(a,z);assert.equal(calls,1);assert.equal(keys,1);
 assert.equal(a.provider_issue_time,null);assert.equal(a.semantics,'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS');
 a.past[0].temperature_c=999;assert.equal((await reader.read()).past[0].temperature_c,12);assert.equal(calls,1);
 allowed=false;await assert.rejects(reader.read(),/REVOKED/);assert.equal(calls,1);allowed=true;
 now+=300001;fail=true;await assert.rejects(reader.read(),/PROVIDER_UNAVAILABLE/);assert.equal(calls,2);
 await assert.rejects(reader.read(),/COOLDOWN/);assert.equal(calls,2);
 now+=60001;fail=false;assert.equal((await reader.read()).past.length,24);assert.equal(calls,3);
});

test('free personal weather reads two distinct saved fields without loading or sending a key',async()=>{
 const {createExactFieldWeatherRefreshV1}=await import('../../services/weather_provider_v1.js');
 const hour=3600000, now=Date.parse('2026-12-17T08:10:00Z'), t=Math.floor(now/hour)*hour;
 const make=(field_id:string,longitude:number,updated_ts_ms:string)=>{
  const geometry={type:'Polygon',coordinates:[[[longitude,51],[longitude+0.001,51],[longitude+0.001,51.001],[longitude,51.001],[longitude,51]]]};
  return {tenant_id:'fixture',project_id:'fixture',group_id:'fixture',field_id,geometry,updated_ts_ms,boundary_sha256:digest({geometry,updated_ts_ms})};
 };
 const fields=[make('free-field-a',4,'1'),make('free-field-b',5,'2')];
 const current=new Map(fields.map(b=>[b.field_id,b.boundary_sha256]));
 const requests:URL[]=[];
 const fetcher:typeof fetch=async(input,init)=>{
  const url=new URL(String(input));requests.push(url);
  assert.equal(url.origin,'https://api.open-meteo.com');assert.equal(url.pathname,'/v1/forecast');
  assert.equal(url.searchParams.has('apikey'),false);assert.equal(init?.redirect,'error');
  const time=Array.from({length:49},(_,i)=>new Date(t+(i-23)*hour).toISOString().slice(0,16));
  const temperature=Number(url.searchParams.get('longitude'))<5?12:21;
  return new Response(JSON.stringify({utc_offset_seconds:0,hourly_units:{temperature_2m:'°C',precipitation:'mm',et0_fao_evapotranspiration:'mm'},hourly:{time,temperature_2m:time.map(()=>temperature),precipitation:time.map(()=>0),et0_fao_evapotranspiration:time.map(()=>null)}}));
 };
 const ports={assertCurrent:(b:{field_id:string;boundary_sha256:string})=>{if(current.get(b.field_id)!==b.boundary_sha256)throw Error('NOT_CURRENT');},nonCommercialTestOnly:true,loadApiKey:()=>{throw Error('FREE_PATH_MUST_NOT_LOAD_A_KEY');},fetcher,clock:()=>now};
 const readers=fields.map(b=>createExactFieldWeatherRefreshV1(b,ports));
 const [a,b]=await Promise.all(readers.map(r=>r.read()));
 assert.equal(requests.length,2);assert.notEqual(a.location.longitude,b.location.longitude);
 assert.equal(a.future[0].temperature_c,12);assert.equal(b.future[0].temperature_c,21);
 assert.equal(a.provider_issue_time,null);assert.equal(b.semantics,'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS');
 await readers[0].read();assert.equal(requests.length,2);
 current.delete(fields[0].field_id);await assert.rejects(readers[0].read(),/NOT_CURRENT/);
 assert.equal((await readers[1].read()).future[0].temperature_c,21);assert.equal(requests.length,2);
});

// Run existing offline S2 fixtures through this existing R1 test entry; no additional workflow.
import '../../services/cdse_s2_field_reference_v1.test.js';
import '../../services/cdse_s2_incremental_v1.test.js';


test('retained KNMI forecast exact binding, sixty points, liquid rain and unknown ET0, no observations or promotion',async()=>{
 const {readRetainedKnmiFieldForecastV1}=await import('../../services/weather_provider_v1.js');
 const f=fixture(),hour=3600000,issued=Math.floor(Date.now()/hour)*hour-hour;
 const iso=(t:number)=>new Date(t).toISOString().replace('.000Z','Z');
 const geometry={type:'Polygon',coordinates:[[[4.37,51.49],[4.39,51.49],[4.39,51.51],[4.37,51.51],[4.37,51.49]]]};
 const scope={tenant_id:'tenant-a',project_id:'project-a',group_id:'group-a',field_id:'field-a'};
 const version='123',binding={...scope,geometry,updated_ts_ms:version,boundary_sha256:digest({geometry,updated_ts_ms:version})};
 const cycle=iso(issued).slice(0,13).replaceAll('-','');
 const pair={status:'PASS_KNMI_REAL_FIELD_POINT_WEATHER_TEST_ONLY',scope,boundary_sha256:binding.boundary_sha256,boundary_version:version,source:'KNMI UWCW ha43 CC BY 4.0',forecast_reference_time:iso(issued),horizon_hours:60,whole_field_representative:false,production_authorized:false,
 grid:{method:'INTERIOR_SCANLINE_POINT_NEAREST_GRID_CENTER_ANGULAR_MATCH',index_lat:139,index_lon:151,field_point_lon:4.379,field_point_lat:51.502,grid_lon:4.379,grid_lat:51.502,distance_m_spherical:0,whole_field_representative:false,datum_transform_verified:false},
 sources:[{filename:'uwcw-ha-det-nl-2km_'+cycle+'_air-temperature-hagl.nc',sha256:'a'.repeat(64),variable:'air-temperature-hagl',original_units:'C',time_window:'instant',standard_name:'air_temperature'},{filename:'uwcw-ha-det-nl-2km_'+cycle+'_rainfall-accumulation-01h-gl.nc',sha256:'b'.repeat(64),variable:'rainfall-accumulation-01h-gl',original_units:'mm',time_window:'01h',standard_name:'rainfall_amount'}],
 points:Array.from({length:60},(_,i)=>({target_time:iso(issued+(i+1)*hour),air_temperature_c:7,rainfall_mm:i===5?1:0}))};
 const raw=Buffer.from(JSON.stringify(pair)),hash=sha256(raw),now=issued+hour;
 const got=readRetainedKnmiFieldForecastV1(raw,hash,binding,now);
 assert.equal(got.forecast_points.length,60);assert.equal(got.remaining_forecast_points.length,59);assert.equal(got.forecast_points[5].rainfall_mm,1);assert.equal(got.forecast_points[5].et0_mm,null);assert.deepEqual(got.past_observations,[]);assert.equal(got.action_authority,false);
 assert.throws(()=>readRetainedKnmiFieldForecastV1(raw,'0'.repeat(64),binding,now));
 assert.throws(()=>readRetainedKnmiFieldForecastV1(raw,hash,{...binding,field_id:'other'},now));
 assert.throws(()=>readRetainedKnmiFieldForecastV1(raw,hash,binding,issued+60*hour));
 const {selectKnmiCompleteForecastPairV1,acquireNextKnmiFieldForecastV1}=await import('../../services/weather_provider_v1.js');
 const sample=Buffer.from([137,72,68,70,13,10,26,10,1]),sample2=Buffer.from([137,72,68,70,13,10,26,10,2]);
 const entries=pair.sources.map(s=>({filename:s.filename,size:9}));
 const newest=entries[0].filename.replace(cycle,iso(issued+hour).slice(0,13).replaceAll('-',''));
 assert.equal(selectKnmiCompleteForecastPairV1({files:[{filename:newest,size:9},...entries]},now)?.issue_ms,issued);
 assert.throws(()=>selectKnmiCompleteForecastPairV1({files:[...entries,entries[0]]},now),/DUPLICATE/);
 let requests=0,keyReads=0,allowed=true,downloads=0;
 const stored=new Map<string,Buffer>();
 const ports={clock:()=>now,assertCurrent:()=>{if(!allowed)throw Error('REVOKED');},loadApiKey:()=>{keyReads++;return 'test-only-registered-api-key-not-real';},
 fetcher:(async (url:any,init:any)=>{
  requests++;const u=String(url);
  if(u.includes('?maxKeys='))return Response.json({files:entries});
  if(u.endsWith('/url'))return Response.json({temporaryDownloadUrl:'https://fixture.invalid/'+(u.includes('air-temperature')?'air':'rain')});
  downloads++;assert.equal(init.headers,undefined);return new Response(u.endsWith('/air')?sample:sample2);
 }) as typeof fetch,
 readOriginal:async(file:{filename:string})=>stored.get(file.filename)??null,
 retainOriginal:async(o:{file:{filename:string};raw:Buffer})=>{stored.set(o.file.filename,Buffer.from(o.raw));},
 decodePair:async(o:readonly {sha256:string}[])=>Buffer.from(JSON.stringify({...pair,sources:pair.sources.map((s,i)=>({...s,sha256:o[i].sha256}))}))};
 const input={binding,last_check_ms:now-hour,last_issue_ms:issued-hour};
 assert.equal((await acquireNextKnmiFieldForecastV1({...input,last_check_ms:now},ports)).status,'NOT_DUE');assert.equal(requests,0);assert.equal(keyReads,0);
 const candidate=await acquireNextKnmiFieldForecastV1(input,ports);assert.equal(candidate.status,'NEW_RETAINED_PAIR_CANDIDATE');assert.equal(requests,5);assert.equal(downloads,2);assert.equal(stored.size,2);
 const reuse=await acquireNextKnmiFieldForecastV1(input,ports);assert.equal(reuse.status,'NEW_RETAINED_PAIR_CANDIDATE');assert.equal(requests,6);assert.equal(downloads,2);
 assert.equal((await acquireNextKnmiFieldForecastV1({...input,last_issue_ms:issued},ports)).status,'NO_NEW_COMPLETE_PAIR');assert.equal(requests,7);
 allowed=false;await assert.rejects(acquireNextKnmiFieldForecastV1(input,ports),/REVOKED/);assert.equal(requests,7);

 const bad=Buffer.from(JSON.stringify({...pair,points:pair.points.slice(1)}));assert.throws(()=>readRetainedKnmiFieldForecastV1(bad,sha256(bad),binding,now));
 let calls=0;
 const c={async query(sql:string){return {rows:sql.startsWith('SELECT')?[{polygon_geojson_json:geometry,updated_ts_ms:version}]:[]};},release(){}};
 f.config.fieldContext={boundWeatherGrid:async()=>{calls++;return {kind:'KNMI_RETAINED',raw,sha256:hash,valid_until:new Date(Date.now()+60000).toISOString()};}};
 const app=createManagerObserveReadOnlyAppV1({...f.pool,connect:async()=>c} as unknown as Pool,f.config);
 try{const url=root+'/field-a/weather-context';assert.equal((await app.inject({method:'GET',url:root+'/other/weather-context',headers:bearer})).statusCode,403);assert.equal(calls,0);
 const ok=await app.inject({method:'GET',url,headers:bearer});assert.equal(ok.statusCode,200,ok.body);assert.equal(ok.json().weather.source,'KNMI_UWCW_RETAINED_POINT_FORECAST');assert.equal(ok.json().weather.forecast_points.length,60);f.revokeLand();assert.equal((await app.inject({method:'GET',url,headers:bearer})).statusCode,403);assert.equal(calls,1);}finally{await app.close();}
});

// Exercise the actual pinned public region dataset; no customer coordinates or
// provider calls are necessary to test automatic coverage selection.
test('offline region routing uses the saved polygon, not configured test field or jurisdiction inference',async()=>{
 const {resolveFieldRegionHintV1}=await import('../../services/field_region_hint_v1.js');
 const square=(x:number,y:number)=>({type:'Polygon',coordinates:[[[x-.001,y-.001],[x+.001,y-.001],[x+.001,y+.001],[x-.001,y+.001],[x-.001,y-.001]]]});
 for(const [x,y,code] of [[5.4,52.1,'NL'],[116.3,40,'CN'],[-93.6,42,'US']] as const){
  const found=resolveFieldRegionHintV1(square(x,y));
  assert.equal(found?.country_code,code);assert.equal(found?.action_authority,false);assert.equal(found?.scientific_qualification,'NOT_ESTABLISHED');
 }
 assert.equal(resolveFieldRegionHintV1(square(-30,10)),null);
 assert.equal(resolveFieldRegionHintV1(square(179.95,10)),null);
 assert.equal(resolveFieldRegionHintV1(null),null);
});

test('MET forecast-only weather is bound to saved geometry and source lease; never exposed as historical observation',async()=>{
 const f=fixture();let calls=0,lease=true,version='10';
 const shape={type:'Polygon',coordinates:[[[1,1],[2,1],[2,2],[1,2],[1,1]]]};
 const c={async query(sql:string,args?:unknown[]){if(sql.startsWith('SELECT')){assert.deepEqual(args,['tenant-a','project-a','group-a','field-a']);return {rows:[{polygon_geojson_json:shape,updated_ts_ms:version}]};}return {rows:[]};},release(){}};
 f.config.fieldContext={boundWeatherGrid:async b=>{
  calls++;assert.equal(b.updated_ts_ms,version);const now=Date.now(),h=Math.floor(now/3600000)*3600000;
  return {source:'MET_NORWAY_LOCATION_FORECAST_GRID',semantics:'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS',location:{latitude:1.4,longitude:1.4},query_location:{latitude:1.4,longitude:1.4},
   retrieved_at:new Date(now).toISOString(),provider_issue_time:null,provider_updated_at:new Date(h).toISOString(),display_expires_at:new Date(now+3600000).toISOString(),source_response_sha256:'b'.repeat(64),past:[],
   future:Array.from({length:24},(_,i)=>({time_utc:new Date(h+(i+2)*3600000).toISOString(),temperature_c:10,precipitation_mm:0,et0_mm:null})),
   ...(lease?{source_lease:{source_selection_sha256:'c'.repeat(64),valid_until:new Date(now+30000).toISOString()}}:{})};
 }};
 const app=createManagerObserveReadOnlyAppV1({...f.pool,connect:async()=>c} as unknown as Pool,f.config);
 try{
  const read=(field='field-a')=>app.inject({method:'GET',url:root+'/'+field+'/weather-context',headers:bearer});
  assert.equal((await read('other')).statusCode,403);assert.equal(calls,0);
  const result=await read();assert.equal(result.statusCode,200,result.body);const v=result.json();
  assert.equal(v.weather.source,'MET_NORWAY_LOCATION_FORECAST_GRID');assert.deepEqual(v.weather.past,[]);assert.equal(v.weather.future[0].et0_mm,null);assert.equal(v.action_authority,false);assert.equal(v.saved_boundary.version,version);assert.equal(v.weather.source_lease,undefined);
  lease=false;const rejected=await read();assert.equal(rejected.statusCode,503);assert.equal(rejected.json().weather,undefined);
  f.revokeLand();assert.equal((await read()).statusCode,403);assert.equal(calls,2);
 }finally{await app.close();}
});

test('MET cooldown distinguishes waiting from service failure, returns only exact retained timing, never stale weather values',async()=>{
 const {MetForecastCooldownV1}=await import('../../services/met_weather_forecast_v1.js');
 const f=fixture();let version='10',changeBoundary=false,calls=0;
 const shape={type:'Polygon',coordinates:[[[1,1],[2,1],[2,2],[1,2],[1,1]]]};
 const c={async query(sql:string,args?:unknown[]){if(sql.startsWith('SELECT')){assert.deepEqual(args,['tenant-a','project-a','group-a','field-a']);return {rows:[{polygon_geojson_json:shape,updated_ts_ms:version}]};}return {rows:[]};},release(){}};
 const now=Date.now();const meta={source:'MET_NORWAY_LOCATION_FORECAST_GRID' as const,retrieved_at:new Date(now-7200000).toISOString(),provider_updated_at:new Date(now-10800000).toISOString(),display_expires_at:new Date(now-5400000).toISOString()};
 f.config.fieldContext={boundWeatherGrid:async()=>{calls++;if(changeBoundary)version='11';throw new MetForecastCooldownV1({...meta,...({future:[{temperature_c:999}]} as object)});}};
 const app=createManagerObserveReadOnlyAppV1({...f.pool,connect:async()=>c} as unknown as Pool,f.config);
 try{
  const read=(field='field-a')=>app.inject({method:'GET',url:root+'/'+field+'/weather-context',headers:bearer});
  assert.equal((await read('other')).statusCode,403);assert.equal(calls,0);
  const valid=(await read()).json();assert.equal(valid.status,'UNAVAILABLE');assert.equal(valid.reason_code,'WEATHER_REFRESH_WAIT');assert.equal(valid.action_authority,false);assert.deepEqual(valid.last_forecast,meta);assert.equal(valid.weather,undefined);assert.equal(valid.saved_boundary.version,'10');
  changeBoundary=true;const changed=(await read()).json();assert.equal(changed.reason_code,'WEATHER_BOUNDARY_CHANGED');assert.equal(changed.last_forecast,undefined);
  f.revokeLand();assert.equal((await read()).statusCode,403);assert.equal(calls,2);
 }finally{await app.close();}
});
