// Scoped synthetic TEST_ONLY fixtures. Real retained SQL readers and ordinary
// manager routes are used with a disposable PGlite database when provided.
// Never connect to an existing customer's store, provider, or source grant.
import assert from 'node:assert/strict';
import test from 'node:test';
import Fastify from 'fastify';
import {pathToFileURL} from 'node:url';
import {customerWorkspaceProfile,customerWorkspaceDirectory,customerWorkspaceLiveRoute,customerWorkspaceRoute,issuer,hash} from './contract.mjs';
import {composeCustomerNativeReadPortsV1} from './customer-native-read-ports.mjs';
import {admitCustomerMcftDisplayV1} from './customer-mcft-display.mjs';
import {registerManagerPilotModuleV1} from '../../../apps/server/src/modules/product/registerManagerPilotModuleV1.ts';
import {semanticHashV1} from '../../../apps/server/src/domain/twin_runtime/canonical_json_v1.ts';
import {computeMemberDeterminismHashV1} from '../../../apps/server/src/domain/twin_runtime/canonical_identity_v1.ts';
import {MCFT_CAP09_EXTERNAL_FORMAL_SOIL_BINDING_ID_V1} from '../../../apps/server/src/domain/twin_runtime/external_formal_evidence_binding_profile_v1.ts';
import {buildCap05ForecastResidualV1,buildCap05ForecastPointMemberRefV1} from '../../../apps/server/src/domain/twin_runtime/forecast_observation_residual_v1.ts';
import * as cap04Fixture from '../../runtime_acceptance/mcft_cap_04_scenario_math_fixture_v1.ts';
const buildCap04PureScenarioMathInputV1=cap04Fixture.buildCap04PureScenarioMathInputV1??cap04Fixture.default.buildCap04PureScenarioMathInputV1;
const subject='90cfa68e-fda1-4eb9-82d1-2128595dba57';
function fixture(){
 const expires=new Date(Date.now()+900000).toISOString();
 let p={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'Isolated MCFT retained fixture',revision:1,status:'ACTIVE',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY'],approval_ref:'fixture-land',expires_at:expires};
 let cfg={customerWorkspace:'TEST_ONLY',r2DecisionWorkbench:'TEST_ONLY',subject,ownerPolicy:'fixture-policy',fdwKit:'fixture-kit'};
 const profile=customerWorkspaceProfile(p,subject),scope={...profile.scope,field_id:profile.field_id,season_id:'fixture-season',zone_id:'fixture-zone'};
 const authority=()=>({...scope,action:'READ_FIELD_GEOMETRY',actor_id:'fdw_'+subject,mapping_version:'fdw-local-mapping-v1',valid_until_ms:Date.now()+15000,grant_source_ref:{issuer:'urn:geox:local-owner:customer-workspace',id:p.approval_ref,version:String(p.revision)+':'+hash(JSON.stringify(p))}});
 const compose=source=>composeCustomerNativeReadPortsV1({testOnly:true,config:cfg,profile,readConfig:()=>cfg,readPolicy:()=>p,sourceBindings:source===undefined?undefined:{mcft:source}});
 const timing=()=>({checked_at:new Date().toISOString(),valid_until:new Date(Date.now()+15000).toISOString()});
 return {profile,scope,authority,compose,timing,expires,read:()=>p,config:()=>cfg,replacePolicy:fn=>p=fn(p),replaceConfig:fn=>cfg=fn(cfg)};
}

test('fixed retained binding is optional and validates explicit live, exact independent grants',async()=>{
 const h=fixture(),a=h.authority(),scope=h.scope,denied=()=>assert.fail('No retained database connection for grant composition');
 assert.equal(h.compose(undefined).mcftDisplay,undefined);
 assert.throws(()=>h.compose({mode:'TEST_ONLY',customerNativeTwin:{sourcePool:{connect:denied},resolveGrant:()=>null}}),/CUSTOMER_NATIVE_MCFT_RETAINED_SOURCE_REQUIRED/);
 let calls=0,nativeEnabled=true,forecastMode='good',duringResolve=false;
 const og={...scope,permission:'CANONICAL_OBSERVATION_DISPLAY',customer_visible:true,dataset_id:'fixture-soil',source_use_policy_ref:'fixture-use-policy',approval_ref:'independent-observation',expires_at:h.expires};
 const p=admitCustomerMcftDisplayV1(h.compose({mode:'TEST_ONLY',observationHistory:{cursorSecret:'fixture-cursor-secret-32-characters',async resolveDisplayGrants(){
  calls++;if(duringResolve)h.replacePolicy(x=>({...x,revision:x.revision+1}));
  return [og,{...og,approval_ref:'fixture-land'},{...og,field_id:'other-field'},{...og,season_id:undefined},{...og,zone_id:undefined}];
 }},historicalForecast:{sourceId:'fixture-source',sourcePool:{connect:denied},expectedDatabase:'fixture-db',expectedRole:'fixture-reader',resolveGrant(q){
  return {permission:'HISTORICAL_MCFT_FORECAST_SCENARIO_DISPLAY',request_sha256:q.request_sha256,scope:forecastMode==='foreign'?{...scope,field_id:'other'}:scope,approval_ref:'independent-forecast',...h.timing(),runs:[]};
 },resolveResidualGrant(q){return {permission:'HISTORICAL_MCFT_FORECAST_RESIDUAL_DISPLAY',scope,request_sha256:q.request_sha256,approval_ref:'independent-forecast',forecast_approval_ref:q.forecast_approval_ref,...h.timing(),refs:[]};}},
 customerNativeTwin:{sourcePool:{connect:denied},resolveGrant(q){return {permission:'TEST_ONLY_CUSTOMER_NATIVE_TWIN_DISPLAY',scope,runtime_chain_id:'test:fixture-chain',approval_ref:'independent-native',request_sha256:q.request_sha256,...h.timing()};},
 isCurrent(g){assert.equal(Object.hasOwn(g,'workspace_policy_version'),false);return nativeEnabled;}}}).mcftDisplay);
 assert.deepEqual(await p.observationHistory.resolveDisplayGrants(a),[og]);
 assert.deepEqual(await p.observationHistory.resolveDisplayGrants({...a,actor_id:'other'}),[]);assert.equal(calls,1);
 const rq={source_id:'fixture-source',scope:{...scope,actor_id:a.actor_id,mapping_version:a.mapping_version},request_sha256:'fixture-request'};
 assert.equal((await p.historicalForecast.resolveGrant(rq,a)).approval_ref,'independent-forecast');
 forecastMode='foreign';assert.equal(await p.historicalForecast.resolveGrant(rq,a),null);
 assert.equal(await p.historicalForecast.resolveResidualGrant({...rq,forecast_approval_ref:'independent-forecast'},a),null);
 const nq={authority:a,request_sha256:'native-fixture'},grant=await p.customerNativeTwin.resolveGrant(nq);assert(grant);
 assert.equal(await p.customerNativeTwin.isCurrent(grant),true);
 nativeEnabled=false;assert.equal(await p.customerNativeTwin.resolveGrant(nq),null);assert.equal(await p.customerNativeTwin.isCurrent(grant),false);
 nativeEnabled=true;duringResolve=true;assert.deepEqual(await p.observationHistory.resolveDisplayGrants(a),[]);
 assert.equal(await p.customerNativeTwin.isCurrent(grant),false);
 h.replaceConfig(x=>({...x,ownerPolicy:'replacement-policy'}));
 assert.equal(await p.customerNativeTwin.resolveGrant({authority:h.authority(),request_sha256:'new'}),null);
});

const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('actual ordinary Manager GETs over composed retained PostgreSQL readers: scope, source-specific revoke, canonical native pair and residual; read-only', {skip:!pg&&'requires isolated PGlite'},async t=>{
 const {PGlite}=await import(pathToFileURL(pg).href),db=new PGlite(),app=Fastify(),h=fixture(),{scope,profile}=h;
 t.after(async()=>{await app.close();await db.close();});
 await db.exec(`
 CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text);
 CREATE TABLE public.twin_fact_visibility_epoch_v1(visibility_epoch_id text,status text);
 CREATE TABLE public.twin_fact_visibility_index_v1(fact_id text,visibility_epoch_id text,visibility_anchor_xid8 xid8);
 INSERT INTO public.twin_fact_visibility_epoch_v1 VALUES('fixture-epoch','ACTIVE');
 CREATE ROLE geox_mcft_fixture_reader NOLOGIN;
 GRANT USAGE ON SCHEMA public TO geox_mcft_fixture_reader;
 GRANT SELECT ON ALL TABLES IN SCHEMA public TO geox_mcft_fixture_reader;
 `);
 const scopedKeys=[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id];
 await db.query('INSERT INTO public.field_index_v1 VALUES($1,$2,$3,$4)',scopedKeys);
 const fp=buildCap04PureScenarioMathInputV1().source_forecast.math_result.forecast_payload,at=fp.points[0].target_time;
 const put=async(id,type,payload,source='system',time=at)=>{
  await db.query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',[id,time,source,JSON.stringify({type,payload})]);
  await db.query("INSERT INTO public.twin_fact_visibility_index_v1 VALUES($1,'fixture-epoch',pg_current_xact_id())",[id]);
 };
 const quantity={quantity_kind:'VOLUMETRIC_WATER_CONTENT',value:.23,unit:'fraction',measurement_depth_mm:200,spatial_support:'NEAR_SITE_POINT_SUPPORT',direct_field_equivalence:false,direct_root_zone_equivalence:false};
 const observation={...scope,record_type:'soil_moisture_observation_v1',binding_id:MCFT_CAP09_EXTERNAL_FORMAL_SOIL_BINDING_ID_V1,epistemic_class:'OBSERVED',dataset_id:'fixture-soil',source_record_id:'fixture-observed',source_record_hash:'sha256:'+'a'.repeat(64),origin_source_kind:'EXTERNAL_PUBLIC_RESEARCH_DATASET',origin_source_id:'fixture-source',canonical_payload:quantity,source_payload:{use_policy_ref:'fixture-use-policy'},role_time:{observed_at:at,ingested_at:at},quality:{status:'PASS',canonical_payload_sha256:semanticHashV1(quantity)},limitations:['POINT_SUPPORT_ONLY']};
 await put('fixture-observation','soil_moisture_observation_v1',observation,'mcft_cap09_external_formal_evidence_v1');
 await put('fixture-foreign-observation','soil_moisture_observation_v1',{...observation,season_id:'foreign-season'},'mcft_cap09_external_formal_evidence_v1');
 const forecast={...scope,object_id:'fixture-forecast',object_type:'twin_forecast_run_v1',lineage_id:'fixture-lineage',revision_id:'fixture-revision',logical_time:fp.issued_at,payload:fp,determinism_hash:''};
 forecast.determinism_hash=computeMemberDeterminismHashV1(forecast);
 const ref={fact_id:'fixture-forecast-fact',object_id:forecast.object_id,determinism_hash:forecast.determinism_hash};
 await put(ref.fact_id,forecast.object_type,forecast,'system',fp.issued_at);
 const residual=buildCap05ForecastResidualV1({scope,forecast_run_ref:ref.object_id,forecast_run_hash:ref.determinism_hash,forecast_issued_at:fp.issued_at,forecast_point_ref:buildCap05ForecastPointMemberRefV1(ref.object_id,1),forecast_point:fp.points[0],root_zone_geometry_ref:'fixture-root',root_zone_geometry_hash:'sha256:'+'b'.repeat(64),root_zone_depth_mm:'400.000000',actual_observation_ref:observation.source_record_id,actual_observation_hash:observation.source_record_hash,actual_observation_observed_at:at,actual_observation_quality:'PASS',actual_observation_value:'0.230000',actual_observation_variance:'0.000008000000',representativeness_variance:'0.000004000000',runtime_config_ref:'fixture-config',runtime_config_hash:'sha256:'+'c'.repeat(64),context_lineage_ref:'fixture-lineage',context_revision_ref:'fixture-revision',observation_available_to_runtime_at:at,created_at:at});
 const rr={fact_id:'fixture-residual-fact',object_id:residual.object_id,determinism_hash:residual.determinism_hash};
 await put(rr.fact_id,residual.object_type,residual);
 const common={scope,runtime_chain_id:'test:fixture-native-chain',logical_time:fp.issued_at,config_hash:'fixture-config-hash',parameter_source_resolution:{status:'TEST_ONLY'},selected_evidence_refs:[],test_only:true,formal_eligible:false,production_eligible:false,is_simulated:true};
 const stateSemantic={...common,schema_version:'mcft_customer_native_state_fact_v1',object_type:'mcft_customer_native_state_fact_v1',state:{state_ref:'fixture-state-ref',storage_mm:'90.000000',logical_time:fp.issued_at}};
 const state={...stateSemantic,object_id:'mcft_customer_state_'+'a'.repeat(24),determinism_hash:semanticHashV1(stateSemantic)};
 await put('fact_'+state.object_id,state.object_type,state,'system',fp.issued_at);
 const nativeSemantic={...common,schema_version:'mcft_customer_native_forecast_fact_v1',object_type:'mcft_customer_native_forecast_fact_v1',source_state_record_ref:state.object_id,source_state_record_hash:state.determinism_hash,forecast:{...fp,source_state_ref:state.state.state_ref}};
 const native={...nativeSemantic,object_id:'mcft_customer_forecast_'+'b'.repeat(24),determinism_hash:semanticHashV1(nativeSemantic)};
 await put('fact_'+native.object_id,native.object_type,native,'system',fp.issued_at);
 const before=(await db.query('SELECT count(*) AS n FROM public.facts')).rows[0].n;
 const database=(await db.query('SELECT current_database() AS db')).rows[0].db;
 await db.exec('SET ROLE geox_mcft_fixture_reader');
 let queries=[],reads=0,revokeNativeDuringRead=false;
 const query=async(sql,values)=>{
  queries.push(sql.trim());assert(!/^(INSERT|UPDATE|DELETE|TRUNCATE|ALTER|CREATE|GRANT|DROP)/i.test(sql.trim()));
  const r=await db.query(sql,values);if(revokeNativeDuringRead&&sql.includes('JOIN public.twin_fact_visibility_index_v1'))nativeAllowed=false;return {...r,rowCount:r.rows.length||r.affectedRows||0};
 };
 const pool={query,async connect(){reads++;return {query,release(){}}}};
 let obsAllowed=true,forecastAllowed=true,residualAllowed=true,nativeAllowed=true;
 const source={mode:'TEST_ONLY',
 observationHistory:{cursorSecret:'fixture-only-cursor-secret-long-enough',resolveDisplayGrants:()=>obsAllowed?[{...scope,permission:'CANONICAL_OBSERVATION_DISPLAY',customer_visible:true,dataset_id:'fixture-soil',source_use_policy_ref:'fixture-use-policy',approval_ref:'observation-display-fixture',expires_at:h.expires}]:[]},
 historicalForecast:{sourceId:'fixture-retained-db',expectedDatabase:database,expectedRole:'geox_mcft_fixture_reader',sourcePool:pool,resolveGrant:q=>forecastAllowed?{permission:'HISTORICAL_MCFT_FORECAST_SCENARIO_DISPLAY',request_sha256:q.request_sha256,approval_ref:'forecast-display-fixture',scope,...h.timing(),runs:[{forecast:ref,scenario:null}]}:null,
  resolveResidualGrant:q=>residualAllowed?{permission:'HISTORICAL_MCFT_FORECAST_RESIDUAL_DISPLAY',request_sha256:q.request_sha256,forecast_approval_ref:q.forecast_approval_ref,approval_ref:'residual-display-fixture',scope,...h.timing(),refs:[rr]}:null},
 customerNativeTwin:{sourcePool:pool,resolveGrant:q=>nativeAllowed?{permission:'TEST_ONLY_CUSTOMER_NATIVE_TWIN_DISPLAY',request_sha256:q.request_sha256,approval_ref:'native-display-fixture',scope,runtime_chain_id:native.runtime_chain_id,...h.timing()}:null,isCurrent:()=>nativeAllowed}};
 const ports=admitCustomerMcftDisplayV1(h.compose(source).mcftDisplay);
 assert.equal(reads,0);assert.equal(queries.length,0);
 const d=customerWorkspaceDirectory(h.read,profile,async fid=>(await query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',[...scopedKeys.slice(0,3),fid])).rows.length===1);
 app.addHook('onRequest',async(req,reply)=>{
  if(!customerWorkspaceRoute(req.method,req.raw.url,scope.field_id)||!customerWorkspaceLiveRoute(req.method,req.raw.url,profile,h.read))return reply.code(403).send({ok:false,error:'ROUTE_DENIED'});
 });
 registerManagerPilotModuleV1(app,pool,{issuer,canonicalTenantRef:profile.tenantRef,r2DecisionWorkbench:'TEST_ONLY',customerWorkspaceName:'Isolated MCFT retained fixture',
  identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token){assert.equal(token,'fixture-manager');return token;},authorize(token){return {issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef,membership_status:'ACTIVE',mapping_version:'fdw-local-mapping-v1',credential_ref:hash(token),valid_until:h.expires};},authorizeResource(){return {};},invalidate(){}},...d,...ports});
 const path='/api/v1/manager/fields/'+scope.field_id,headers={authorization:'Bearer fixture-manager'},get=s=>app.inject({method:'GET',url:path+s,headers});
 const ok=r=>{assert.equal(r.statusCode,200,JSON.stringify(r.json()));return r.json();};
 const observations=ok(await get('/observations?limit=100'));assert.equal(observations.items.length,1);assert.equal(observations.items[0].scope.season_id,scope.season_id);
 const archive=ok(await get('/historical-forecast'));assert.equal(archive.runs[0].points.length,72);assert.equal(archive.runs[0].residuals[0].residual_value,residual.payload.residual_value);
 const tw=ok(await get('/customer-native-twin'));assert.equal(tw.native.forecast.points.length,72);assert.equal(tw.native.state_record.object_ref,state.object_id);assert.equal(tw.action_authority,false);
 revokeNativeDuringRead=true;const revokedRead=await get('/customer-native-twin');assert.equal(revokedRead.statusCode,403);assert.equal(revokedRead.json().native,undefined);revokeNativeDuringRead=false;nativeAllowed=true;
 residualAllowed=false;assert.equal(ok(await get('/historical-forecast')).runs[0].residuals.length,0);
 obsAllowed=false;assert.equal(ok(await get('/observations?limit=100')).status,'UNAVAILABLE');
 forecastAllowed=false;assert.equal(ok(await get('/historical-forecast')).status,'UNAVAILABLE');
 nativeAllowed=false;assert.equal((await get('/customer-native-twin')).statusCode,403);
 const observedReads=reads;assert.equal((await app.inject({method:'GET',url:path.replace(scope.field_id,'field_customer_'+'b'.repeat(32))+'/customer-native-twin',headers})).statusCode,403);assert.equal(reads,observedReads);
 h.replacePolicy(p=>({...p,revision:p.revision+1,status:'REVOKED',field_grants:[]}));
 assert.equal((await get('/customer-native-twin')).statusCode,403);
 assert.equal((await db.query('SELECT count(*) AS n FROM public.facts')).rows[0].n,before);
 assert(queries.some(s=>s.includes('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')));
 assert(queries.some(s=>s.includes('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')));
 console.log('PASS_FIXED_CUSTOMER_MCFT_REAL_RETAINED_SQL_ORDINARY_ROUTE_REVOKE_ZERO_WRITE_TEST_ONLY');
});
