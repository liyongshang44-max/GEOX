import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {pathToFileURL} from 'node:url';
import {registerManagerDecisionWorkbenchV1} from '../src/routes/manager_decision_workbench_v1.ts';
import {registerManagerFieldObserveContextV1} from '../src/routes/manager_field_observe_context_v1.ts';
import {ManagerAuthorityErrorV1} from '../src/auth/manager_authority_v1.ts';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {computeGeometryCentroidV1,createExactFieldWeatherRefreshV1,createLocalFieldWeatherRefreshLoopV1} from '../src/services/weather_provider_v1.ts';
import {createMetForecastCacheV1,createMetRequestCadenceFileV1,createMetLocalRetentionFileV1} from '../src/services/met_weather_forecast_v1.ts';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const modulePath=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
const scope={tenant_id:'environment-test',project_id:'project',group_id:'group',field_id:'test-field',season_id:'test-season'};
const auth={authorization:'Bearer environment-test-only'};
const base='/api/v1/manager/fields/'+scope.field_id;
const HOUR=3600000;
const options={skip:!modulePath&&'requires isolated PGlite'};
test('exact field forecast follows revised source, stays with original plan; revoked/expired basis is not replaced', options,async t=>{
 const {PGlite}=await import(pathToFileURL(modulePath).href), db=new PGlite(), app=Fastify();
 t.after(async()=>{await app.close();await db.close();});
 await db.exec(`
 CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE field_index_v1(tenant_id text,project_id text,group_id text,field_id text,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint);
 CREATE TABLE field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,updated_ts_ms bigint);
 INSERT INTO field_index_v1 VALUES('environment-test','project','group','test-field');
 INSERT INTO field_season_index_v1 VALUES('environment-test','test-field','test-season','Test','CORN','2020-01-01','2050-01-01','ACTIVE',1);
 INSERT INTO field_polygon_v1 VALUES('environment-test','test-field','{"type":"Polygon","coordinates":[[[1,1],[2,1],[2,2],[1,2],[1,1]]]}',10);`);
 const query=async(sql,args)=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 let leased=false;
 const pool={query,connect:async()=>{assert.equal(leased,false,'weather binding must not open a nested pool transaction');leased=true;return {query,release(){leased=false;}};}};
 const authority={
  async authorize(token,field,action){
   if(token!=='environment-test-only'||field!==scope.field_id)throw new ManagerAuthorityErrorV1(403,'DENIED');
   return {...scope,actor_id:'manager',action,credential_ref:'fixture',grant_source_ref:{id:'grant',issuer:'fixture',version:'1'},mapping_version:'1',valid_until_ms:Date.now()+HOUR};
  },
  assertCurrent(a,f,act){assert.equal(a.field_id,f);assert.equal(a.action,act);},
 };
 let failure=null,source='a'.repeat(64),validUntil=new Date(Date.now()+120000).toISOString(),authorized=true,calls=0;
 const now=Date.now(),start=Date.parse(new Date(now).toISOString().slice(0,10)+'T00:00:00Z')-24*HOUR;
 const hours=Array.from({length:72},(_,i)=>new Date(start+i*HOUR).toISOString().slice(0,16));
 const fetcher=async input=>{
  assert.equal(new URL(input).hostname,'customer-api.open-meteo.com');calls++;
  return new Response(JSON.stringify({utc_offset_seconds:0,hourly_units:{temperature_2m:'°C',precipitation:'mm',et0_fao_evapotranspiration:'mm'},hourly:{time:hours,temperature_2m:hours.map(()=>13),precipitation:hours.map(()=>0),et0_fao_evapotranspiration:hours.map(()=>null)}}));
 };
 let metMode=false,metCalls=0;
 const cacheDir=mkdtempSync(join(tmpdir(),'geox-manager-met-'));t.after(()=>rmSync(cacheDir,{recursive:true,force:true}));
 const makeMetReader=()=>createMetForecastCacheV1(async input=>{
  const u=new URL(input);assert.equal(u.hostname,'api.met.no');metCalls++;
  const h=Math.floor(now/HOUR)*HOUR,lon=Number(u.searchParams.get('lon')),lat=Number(u.searchParams.get('lat'));
  return new Response(JSON.stringify({type:'Feature',geometry:{type:'Point',coordinates:[lon,lat,0]},properties:{meta:{updated_at:new Date(h).toISOString(),units:{air_temperature:'celsius',precipitation_amount:'mm'}},timeseries:Array.from({length:27},(_,i)=>({time:new Date(h+i*HOUR).toISOString(),data:{instant:{details:{air_temperature:13}},next_1_hours:{details:{precipitation_amount:i%2}}}}))}}),{headers:{Expires:new Date(now+HOUR).toUTCString()}});
 },()=>now,createMetRequestCadenceFileV1(join(cacheDir,'cadence.json')),createMetLocalRetentionFileV1(join(cacheDir,'forecast.json')));
 let metReader=makeMetReader();
 let currentReader=null,readerKey='';
 const boundWeatherGrid=async (bind,a)=>{
  const assertSource=()=>{authority.assertCurrent(a,scope.field_id,'READ_FIELD_GEOMETRY');if(!authorized)throw Error('FIELD_WEATHER_SOURCE_CHANGED');};
  assertSource();
  if(failure)throw Error(failure);
  if(metMode){const met=await metReader(computeGeometryCentroidV1(bind.geometry),()=> 'fixture@example.invalid',assertSource,{bindingKey:digest({bind,source,validUntil}),validUntil});assertSource();return {...met,source_lease:{source_selection_sha256:source,valid_until:validUntil}};}
  if(readerKey!==bind.boundary_sha256){
   currentReader=createExactFieldWeatherRefreshV1(bind,{clock:()=>now,assertCurrent:assertSource,loadApiKey:()=> 'test-only-key',fetcher});
   readerKey=bind.boundary_sha256;
  }
  const grid=await currentReader.read();
  assertSource();
  return {...grid,source_lease:{source_selection_sha256:source,valid_until:validUntil}};
 };
 let satelliteEnabled=true,satelliteVersion='10',satelliteScene='S2B_MSIL2A_20251210T105309_N0511_R051_T31UET_20251210T130000';
 const geometry={type:'Polygon',coordinates:[[[1,1],[2,1],[2,2],[1,2],[1,1]]]};
 const satellite=async()=>!satelliteEnabled?null:{
  scope,source:'CDSE_SENTINEL_2_L2A',boundary_sha256:digest({geometry,updated_ts_ms:satelliteVersion}),boundary_version:satelliteVersion,
  source_display_valid_until:new Date(now+120000).toISOString(),source_selection_sha256:'1'.repeat(64),
  receipt_sha256s:['2'.repeat(64)],grid:{bbox:[1,1,2,2]},test_only:true,action_authority:false,field_measurement:false,scientific_qualification:'NOT_ESTABLISHED',
  rows:[{scene_id:satelliteScene,sensing_time_utc:'2025-12-10T10:53:09.000Z',status:'SCENE_REFERENCE_AVAILABLE',statistics_sha256:'3'.repeat(64),ndvi:.42,rgb_base64:'fixture-rgb-not-basis'}]
 };
 registerManagerDecisionWorkbenchV1(app,pool,authority,undefined,undefined,{boundWeatherGrid},undefined,undefined,{resolveS2Reference:satellite});
 registerManagerFieldObserveContextV1(app,pool,authority,{boundWeatherGrid});
 const req=async(method,suffix,payload)=>{
  const r=await app.inject({method,url:base+suffix,headers:auth,...(payload?{payload}:{})});assert.equal(r.statusCode,200,r.body);return r.json();
 };
 const plan=(await req('POST','/programs',{
  request_id:'make-plan',season_id:scope.season_id,crop_code:'CORN',name:'TEST_ONLY 天气绑定',
  goal_profile:{yield_priority:'high',quality_priority:'high',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},
  targets:{yield_kg_per_ha:10000,seasonal_irrigation_mm:null},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null
 })).item;
 const basisInput={program_id:plan.payload.program_id,program_fact_id:plan.fact_id};
 const initial=await req('GET','/weather-context');
 for(const [privateCode,publicCode] of [
  ['FIELD_WEATHER_SOURCE_DISABLED','WEATHER_CONNECTION_NOT_ENABLED'],
  ['FIELD_WEATHER_SOURCE_APPROVAL_EXPIRED','WEATHER_SOURCE_APPROVAL_EXPIRED'],
  ['FIELD_WEATHER_SOURCE_BOUNDARY_BINDING_CHANGED','WEATHER_SOURCE_BOUNDARY_BINDING_CHANGED'],
  ['FIELD_WEATHER_LICENSED_API_KEY_REQUIRED','WEATHER_CONNECTION_CREDENTIAL_REQUIRED'],
  ['FIELD_WEATHER_PROVIDER_UNAVAILABLE','WEATHER_SERVICE_TEMPORARILY_UNAVAILABLE'],
  ['KNMI_RETAINED_SOURCE_DIGEST','WEATHER_RETAINED_SOURCE_UNAVAILABLE'],
 ]){
  failure=privateCode;
  assert.deepEqual(await req('GET','/weather-context'),
   {ok:true,field_id:scope.field_id,status:'UNAVAILABLE',reason_code:publicCode,action_authority:false});
 }
 assert.equal(calls,1);
 failure=null;
 assert.equal(initial.status,'AVAILABLE');assert.ok(Date.parse(initial.display_valid_until)<=Date.parse(validUntil));assert.equal(initial.weather.source_lease,undefined);
 const original=(await req('POST','/decision-bases',{...basisInput,request_id:'capture-first'})).item;
 const pin=original.basis.weather_reference,s2=original.basis.satellite_reference;
 assert.equal(s2.program_fact_id,plan.fact_id);assert.equal(s2.season_id,scope.season_id);assert.equal(s2.season_overlap,'OVERLAP');
 assert.equal(s2.rows[0].ndvi,undefined);assert.equal(s2.rows[0].rgb_base64,undefined);assert.equal(s2.scientific_qualification,'NOT_ESTABLISHED');
 assert.equal(pin.source_selection_sha256,source);assert.equal(pin.field_id,scope.field_id);assert.equal(pin.season_id,scope.season_id);assert.equal(pin.program_fact_id,plan.fact_id);assert.equal(pin.season_overlap,'OVERLAP');assert.equal(pin.action_authority,false);
 const readFirst=async()=>(await req('GET','/decision-bases/'+original.fact_id)).item;
 assert.deepEqual((await readFirst()).basis.weather_reference,pin);
 assert.equal(calls,1,'same provider window shares one bounded refresh');
 assert.deepEqual((await readFirst()).basis.satellite_reference,s2);
 satelliteEnabled=false;assert.equal((await readFirst()).basis.satellite_reference_status,'UNAVAILABLE_OR_CHANGED');
 satelliteEnabled=true;satelliteScene='S2A_MSIL2A_20251211T105509_N0511_R051_T31UET_20251211T140000';
 assert.equal((await readFirst()).basis.satellite_reference_status,'UNAVAILABLE_OR_CHANGED');
 // Identical grid with a different approval is not the same captured evidence.
 source='b'.repeat(64);
 const old=await readFirst();assert.equal(old.basis.weather_reference,undefined);assert.equal(old.basis.weather_reference_status,'UNAVAILABLE_OR_CHANGED');
 const successor=(await req('POST','/decision-bases',{...basisInput,request_id:'capture-new-source'})).item;
 assert.notEqual(successor.fact_id,original.fact_id);assert.equal(successor.basis.weather_reference.source_selection_sha256,source);assert.equal(successor.basis.weather_reference.program_fact_id,plan.fact_id);
 const successorRead=async()=>(await req('GET','/decision-bases/'+successor.fact_id)).item.basis;
 const beforeExpiry=validUntil;validUntil=new Date(now-1).toISOString();
 assert.equal((await req('GET','/weather-context')).status,'UNAVAILABLE');assert.equal((await successorRead()).weather_reference_status,'UNAVAILABLE_OR_CHANGED');
 validUntil=beforeExpiry;authorized=false;
 assert.equal((await req('GET','/weather-context')).status,'UNAVAILABLE');assert.equal((await successorRead()).weather_reference,undefined);
 authorized=true;
 assert.equal((await successorRead()).weather_reference.source_selection_sha256,source);
 await db.query('UPDATE field_polygon_v1 SET updated_ts_ms=11');
 assert.equal((await successorRead()).weather_reference_status,'UNAVAILABLE_OR_CHANGED');
 assert.equal((await successorRead()).satellite_reference_status,'UNAVAILABLE_OR_CHANGED');
 satelliteVersion='11';
 const refreshed=await req('GET','/weather-context');assert.equal(refreshed.saved_boundary.version,'11');assert.equal(calls,2);
 metMode=true;source='c'.repeat(64);
 const met=await req('GET','/weather-context');assert.equal(met.weather.source,'MET_NORWAY_LOCATION_FORECAST_GRID');assert.deepEqual(met.weather.past,[]);assert.equal(met.weather.future[0].et0_mm,null);assert.equal(metCalls,1);
 assert.equal((await successorRead()).weather_reference_status,'UNAVAILABLE_OR_CHANGED');
 const metBasis=(await req('POST','/decision-bases',{...basisInput,request_id:'capture-met-source'})).item;
 const metPin=metBasis.basis.weather_reference;assert.equal(metPin.source,'MET_NORWAY_LOCATION_FORECAST_GRID');assert.equal(metPin.program_fact_id,plan.fact_id);assert.equal(metPin.source_selection_sha256,source);assert.equal(metPin.action_authority,false);assert.equal(metCalls,1);
 const metRead=async()=>(await req('GET','/decision-bases/'+metBasis.fact_id)).item.basis;
 metReader=makeMetReader(); // simulated host/process recreation, same original plan and grant
 const reopened=await req('GET','/weather-context');assert.equal(reopened.weather.retrieved_at,met.weather.retrieved_at);assert.equal(metCalls,1);
 assert.deepEqual((await metRead()).weather_reference,metPin);authorized=false;assert.equal((await metRead()).weather_reference_status,'UNAVAILABLE_OR_CHANGED');assert.equal(metCalls,1);authorized=true;
 assert.deepEqual((await metRead()).weather_reference,metPin);
 assert.equal((await req('GET','/programs')).item.programs.length,1);
 assert.equal((await db.query("SELECT count(*)::int AS n FROM facts WHERE record_json->>'type'='field_program_v1'")).rows[0].n,1);
});

test('authorized local weather refresh shares validated cache and stops on source withdrawal',async()=>{
 const start=Date.parse('2026-12-20T10:00:00Z');
 const end=start+1200000,until=new Date(end).toISOString();
 let now=start,grant=true,fetches=0;
 const geometry={type:'Polygon',coordinates:[[[1,1],[2,1],[2,2],[1,2],[1,1]]]};
 const updated_ts_ms='123';
 const binding={...scope,geometry,updated_ts_ms,boundary_sha256:digest({geometry,updated_ts_ms})};
 const hours=Array.from({length:72},(_,i)=>new Date(Date.parse('2026-12-19T00:00:00Z')+i*HOUR).toISOString().slice(0,16));
 let release;
 const pending=new Promise(r=>{release=r;});
 let began;
 const begun=new Promise(r=>{began=r;});
 const reader=createExactFieldWeatherRefreshV1(binding,{
  clock:()=>now,assertCurrent:b=>{assert.equal(b.boundary_sha256,binding.boundary_sha256);if(!grant||now>=end)throw Error('REVOKED_OR_EXPIRED');},
  nonCommercialTestOnly:true,loadApiKey:()=>assert.fail('Free test lane must not load paid credentials'),
  fetcher:async input=>{
   assert.equal(new URL(input).hostname,'api.open-meteo.com');fetches++;
   if(fetches===1){began();await pending;}
   return new Response(JSON.stringify({utc_offset_seconds:0,hourly_units:{temperature_2m:'°C',precipitation:'mm',et0_fao_evapotranspiration:'mm'},hourly:{time:hours,temperature_2m:hours.map(()=>13),precipitation:hours.map(()=>0),et0_fao_evapotranspiration:hours.map(()=>null)}}));
  },
 });
 const loop=createLocalFieldWeatherRefreshLoopV1({approvalRef:'independent-approval',validUntil:until},{
  clock:()=>now,resolve:async(ref,expires)=>{assert.equal(ref,'independent-approval');assert.equal(expires,until);return grant?reader.read:null;},
 });
 const first=loop.tick();await begun;
 assert.equal(await loop.tick(),'NOT_DUE');
 const managerRead=reader.read();release();
 assert.equal(await first,'REFRESHED');
 const initial=await managerRead;
 assert.equal(initial.semantics,'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS');
 assert.equal(fetches,1);
 now+=299999;assert.equal(await loop.tick(),'NOT_DUE');
 now+=1;assert.equal(await loop.tick(),'REFRESHED');assert.equal(fetches,2);
 assert.notEqual((await reader.read()).retrieved_at,initial.retrieved_at);
 grant=false;now+=300000;
 assert.equal(await loop.tick(),'STOPPED');
 await assert.rejects(reader.read(),/REVOKED_OR_EXPIRED/);
 grant=true;now+=300000;
 assert.equal(await loop.tick(),'STOPPED');assert.equal(fetches,2);
});
test('local weather loop does not start requests after expiry during binding resolution',async()=>{
 const start=Date.parse('2026-12-20T10:00:00Z');let now=start;
 const validUntil=new Date(start+60000).toISOString();
 assert.throws(()=>createLocalFieldWeatherRefreshLoopV1({approvalRef:'test',validUntil:new Date(start+7200001).toISOString()},{clock:()=>now,resolve:async()=>null}),/FIELD_WEATHER_REFRESH_WINDOW_INVALID/);
 const loop=createLocalFieldWeatherRefreshLoopV1({approvalRef:'test',validUntil},{
  clock:()=>now,resolve:async()=>{now+=60000;return async()=>assert.fail('stale binding must not start transport');},
 });
 assert.equal(await loop.tick(),'STOPPED');
 assert.equal(await loop.tick(),'STOPPED');
});
test('withdrawal during provider response never publishes a refreshed entry',async()=>{
 const start=Date.parse('2026-12-20T10:00:00Z');
 const geometry={type:'Polygon',coordinates:[[[1,1],[2,1],[2,2],[1,2],[1,1]]]},updated_ts_ms='123';
 const binding={...scope,geometry,updated_ts_ms,boundary_sha256:digest({geometry,updated_ts_ms})};
 let now=start,grant=true,fetches=0;
 const reader=createExactFieldWeatherRefreshV1(binding,{
  clock:()=>now,assertCurrent:()=>{if(!grant)throw Error('REVOKED');},
  loadApiKey:()=> 'test-only-key',
  fetcher:async()=>{
   fetches++;grant=false;
   return new Response(null,{status:200});
  },
 });
 const loop=createLocalFieldWeatherRefreshLoopV1({approvalRef:'test',validUntil:new Date(start+600000).toISOString()},{
  clock:()=>now,resolve:async()=>grant?reader.read:null,
 });
 assert.equal(await loop.tick(),'UNAVAILABLE');
 await assert.rejects(reader.read(),/REVOKED/);
 now+=300000;assert.equal(await loop.tick(),'STOPPED');
 assert.equal(fetches,1);
});
test('preapproved weather loop waits for the first saved boundary without fetching or restarting',async()=>{
 const start=Date.parse('2026-12-20T10:00:00Z');let now=start,fetches=0;
 const validUntil=new Date(start+1200000).toISOString();
 let saved=false,approved=true;
 const loop=createLocalFieldWeatherRefreshLoopV1({approvalRef:'test',validUntil},{
  clock:()=>now,resolve:async()=>!approved?null:saved?async()=>{fetches++;}:'WAIT_FOR_SAVED_BOUNDARY',
 });
 assert.equal(await loop.tick(),'WAIT_FOR_SAVED_BOUNDARY');
 assert.equal(fetches,0);
 saved=true;now+=299999;
 assert.equal(await loop.tick(),'NOT_DUE');assert.equal(fetches,0);
 now++;
 assert.equal(await loop.tick(),'REFRESHED');assert.equal(fetches,1);
 approved=false;now+=300000;
 assert.equal(await loop.tick(),'STOPPED');assert.equal(fetches,1);
 approved=true;now+=300000;
 assert.equal(await loop.tick(),'STOPPED');assert.equal(fetches,1);
});
