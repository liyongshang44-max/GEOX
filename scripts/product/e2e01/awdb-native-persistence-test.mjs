// Actual TEST_ONLY PostgreSQL + native HTTP acceptance, uses normal collector entry.
import assert from 'node:assert/strict';
import {Pool} from 'pg';
import {createManagerObserveReadOnlyAppV1} from '../../../apps/server/src/modules/product/manager_observe_readonly_app_v1.ts';
import {parseManagerObservationPage} from '../../../apps/web/src/api/observationHistoryContract.ts';
import {COOK_AWDB_TEST_SCOPE_V1 as scope,COOK_AWDB_DATASET_V1 as dataset,COOK_AWDB_TEST_DB_V1 as db} from '../../../apps/server/src/domain/twin_runtime/cook_awdb_test_station_binding_v1.ts';
import {readAwdbStationWeatherTestV1} from '../../../apps/server/src/services/awdb_station_observation_store_v1.ts';
import {runAwdbObserveLocalV1} from './awdb-observe-local.mjs';
const now=()=>new Date().toISOString();
const u=new URL(process.env.GEOX_COOK_TEST_READ_DATABASE_URL);assert.equal(u.pathname,'/'+db);assert.equal(decodeURIComponent(u.username),'geox_cook_test_reader');assert.ok(['127.0.0.1','localhost'].includes(u.hostname));
const readPool=new Pool({connectionString:u.toString(),max:2});
let firstWeather=0;
try{
 await runAwdbObserveLocalV1({watch:false,async onCycle({cycle,weather,records}){
   assert.ok(weather.fetched>0);
   if(cycle===1){assert.equal(weather.inserted,weather.fetched);firstWeather=weather.inserted;}else{assert.ok(weather.existing>=firstWeather);assert.equal(weather.inserted+weather.existing,weather.fetched);}
   const count=(await readPool.query("SELECT count(*)::int n FROM public.raw_samples s JOIN public.facts f ON f.fact_id='raw_sample:'||s.sample_id WHERE s.payload_json->>'field_id'=$1 AND f.record_json->>'type'='raw_sample_v1'",[scope.field_id])).rows[0].n;
   assert.ok(count>=firstWeather);
      const grant={...scope,dataset_id:dataset,source_use_policy_ref:'USDA_AWDB_PUBLIC_STATION_TEST_USE_V1',approval_ref:'CTO_COOK_FARM_TEST_ONLY',customer_visible:true,permission:'CANONICAL_OBSERVATION_DISPLAY',expires_at:new Date(Date.now()+60000).toISOString()};
      // TEST_ONLY identity fixture, real SELECT-only DB and actual native HTTP app.
      const tenant={issuer:'cook-test-idp',id:scope.tenant_id,version:'v1'},membership={issuer:'cook-test-idp',id:'cook-test-member',version:'v1'},source={issuer:'cook-test-directory',id:'cook-test-grant',version:'v1'};
      const until=()=>new Date(Date.now()+20000).toISOString();
      const assertion=()=>({issuer:'cook-test-idp',subject:'cook-test-human',principal_kind:'HUMAN',canonical_tenant_ref:tenant,membership_ref:membership,membership_status:'ACTIVE',mapping_version:'v1',credential_ref:'a'.repeat(64),valid_until:until()});
      const land=(field_id,action)=>({status:'ACTIVE',issuer:'cook-test-idp',subject:'cook-test-human',canonical_tenant_ref:tenant,membership_ref:membership,mapping_version:'v1',source_ref:source,actor_id:'cook-test-manager',tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id,action,checked_at:now(),valid_until:until()});
      const identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token,requested){assert.deepEqual(requested,tenant);if(token!=='isolated-cook-test-token')throw Error('DENIED');return {};},authorize:assertion,authorizeResource(){throw Error('WRITE_NOT_ALLOWED');},invalidate(){}};
      const config={fieldContext:{stationWeather:{scope,read:()=>readAwdbStationWeatherTestV1(readPool)}},identity,issuer:'cook-test-idp',canonicalTenantRef:tenant,async resolveLandGrant({field_id,action}){return field_id===scope.field_id&&action==='READ_FIELD_GEOMETRY'?land(field_id,action):null;},async resolveLandInventory(){return {purpose:'LIST_MANAGED_FIELDS',status:'ACTIVE',issuer:'cook-test-idp',subject:'cook-test-human',canonical_tenant_ref:tenant,membership_ref:membership,mapping_version:'v1',source_ref:source,checked_at:now(),valid_until:until(),grants:[]};},observationHistory:{cursorSecret:'isolated-test-cursor-secret-32chars-minimum',resolveDisplayGrants:async()=>[grant]}};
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
       const wx=await app.inject({method:'GET',url:'/api/v1/manager/fields/'+scope.field_id+'/weather-context',headers});assert.equal(wx.statusCode,200,wx.body);const observed=wx.json().weather;assert.equal(observed.source,'USDA_AWDB_STATION_HOURLY');assert.equal(observed.observations.length,count);assert.equal(observed.scientific_qualification,'NOT_ESTABLISHED');assert.equal(observed.forecast.status,'AVAILABLE');assert.ok(observed.forecast.periods.length>0);
       console.log('AWDB_NATIVE_WEATHER_CUSTOMER_HTTP_PASS',JSON.stringify({cycle,observations:count,forecast_periods:observed.forecast.periods.length,latest:observed.latest_observed_at}));
       console.log('AWDB_NATIVE_CUSTOMER_HTTP_PROJECTION_PASS',JSON.stringify({count:first.rows.length,depths:[...new Set(first.rows.map(x=>x.depthMm))],next_cursor:!!first.nextCursor,identity:'TEST_FIXTURE'}));
      }finally{await app.close();}
 }});
}finally{await readPool.end();}
