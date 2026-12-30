// Actual product trial route, independently signed existing retained reader
// and existing auto-weather host. No real provider, device or action.
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';
import {createManagerAuthorizerV1} from '../src/auth/manager_authority_v1.ts';
import {customerWorkspaceDirectory,issuer,customerWorkspaceProfile,customerWorkspaceWeatherSelection} from '../../../scripts/product/e2e01/contract.mjs';
import {createLocalFieldWeatherReaders,createLocalFieldWeatherRefreshWindows} from '../../../scripts/product/e2e01/customer-field-weather-readers.mjs';
import {registerManagerAutonomousProductTrialV1} from '../src/routes/manager_autonomous_product_trial_v1.ts';
import {fieldWeatherLocationFromReaderV1} from '../src/routes/manager_field_observe_context_v1.ts';
import {createNativeAutonomousReaderFixture} from './manager_autonomous_native_authority_fixture.mjs';
import {createManagerBusinessInterventionLedgerV1} from './manager_business_intervention_ledger_v1.mjs';
import {readObservedScopedDurableAuthorizationV1} from './fixtures/manager_registered_a_full_model_observer_v1.mjs';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE,continuous=process.env.GEOX_TEST_CONTINUOUS_REFERENCE==='1';
async function noDeviceTrial(t,leaseVariant=null){
 const {PGlite}=await import(pg),db=new PGlite(),app=Fastify();
 t.after(async()=>{await app.close();await db.close();});
 // Advance only the isolated provider cadence clock. All retrieved-at
 // timestamps stay before the REAL authorization/host clock. Never extend or
 // jump the existing durable host lease to accelerate this test.
 const wall=Date.now(),start=wall-20*60000,expiry=wall+35*60000;
 let providerNow=start,providerCalls=0,hostError=null,preparations=0,scheduledTicks=[],modelInputs=0,modelEffects=0;
 const query=async(sql,args)=>{const q=await db.query(sql,args);return {...q,rowCount:q.rows.length||q.affectedRows||0};};
 let queue=Promise.resolve();const pool={query,connect:async()=>{const before=queue;let release;queue=new Promise(ok=>release=ok);await before;return {query,release};}};
 const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',owner={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'TEST_ONLY no-device public weather',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'TEST_ONLY-no-device-owner',expires_at:new Date(expiry).toISOString(),field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS']};
 const profile=customerWorkspaceProfile(owner,subject),A=profile.field_id,scope={...profile.scope,field_id:A,season_id:'TEST_ONLY-season',program_id:'TEST_ONLY-program'},program_fact_id='TEST_ONLY-no-device-program-fact',exact={...scope,program_fact_id},actor='fdw_'+subject;
 const source={field_id:A,provider:'OPEN_METEO_FREE_NONCOMMERCIAL',purpose:'PERSONAL_NONCOMMERCIAL_TEST_ONLY',boundary_mode:'CURRENT_SAVED_BOUNDARY',status:'ACTIVE',approval_ref:'TEST_ONLY-isolated-public-weather',valid_until:new Date(start+30*60000).toISOString()};
 owner.r2_field_weather_source=source;
 const p={fact_id:program_fact_id,occurred_at:new Date(start).toISOString(),source:'manager/field-program/v1',payload:{...scope,crop_code:'CORN',status:'DRAFT',name:'TEST_ONLY no-device saved target',created_ts:start,updated_ts:start,goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},targets:{yield_kg_per_ha:10000,seasonal_irrigation_mm:null,planned_area_ha:10,yield_target_basis:{product_type:'GRAIN_MAIZE',moisture_pct:null,semantics:'MANAGER_DECLARED_PRODUCTION_TARGET'}},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null}};
 await db.exec(`CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL); CREATE TABLE public.twin_fact_visibility_epoch_v1(visibility_epoch_id text PRIMARY KEY,status text); INSERT INTO public.twin_fact_visibility_epoch_v1 VALUES('visibility-epoch-testing','ACTIVE'); CREATE TABLE public.twin_fact_visibility_index_v1(fact_id text PRIMARY KEY,visibility_epoch_id text,visibility_anchor_xid8 xid8); CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,area_ha numeric,area_m2 numeric,geojson_json jsonb,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id)); CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id)); CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id,season_id));`);
 await query("INSERT INTO public.field_index_v1(tenant_id,project_id,group_id,field_id,area_ha,area_m2,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,$4,10,100000,'ACTIVE',$5,$5)",[scope.tenant_id,scope.project_id,scope.group_id,A,start]);
 await query("INSERT INTO public.field_season_index_v1(tenant_id,field_id,season_id,crop,start_date,end_date,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,'CORN','2025-01-01','2035-12-31','PLANNED',$4,$4)",[scope.tenant_id,A,scope.season_id,start]);
 await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[p.fact_id,p.occurred_at,p.source,JSON.stringify({type:'field_program_v1',payload:p.payload})]);
 await db.exec(await readFile(new URL('../db/migrations/2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql',import.meta.url),'utf8'));
 await db.exec('CREATE TABLE IF NOT EXISTS device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id)); CREATE TABLE IF NOT EXISTS device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint)');
 const saved=async fid=>(await fieldWeatherLocationFromReaderV1(pool,{...profile.scope,field_id:fid},fid)).binding;
 const selected=b=>{const s=customerWorkspaceWeatherSelection(owner,subject,b);if(!s)throw Error('FIELD_WEATHER_SOURCE_NOT_CURRENT');return s;};
 const host=createLocalFieldWeatherReaders({scope:profile.scope,anchor:A,customer:profile,subject,readPolicy:()=>owner,sourceCurrent:selected,readSavedBoundary:saved,clock:()=>providerNow,
  loadApiKey:()=>assert.fail('NO_REAL_PROVIDER_KEY'),async fetcher(input){
   const u=new URL(input);assert.equal(u.hostname,'api.open-meteo.com');assert.equal(u.searchParams.has('apikey'),false);
   const marker=12+(++providerCalls),base=Date.parse(new Date(providerNow).toISOString().slice(0,10)+'T00:00:00Z')-24*3600_000;
   const time=Array.from({length:96},(_,i)=>new Date(base+i*3600_000).toISOString().slice(0,16));
   return new Response(JSON.stringify({utc_offset_seconds:0,hourly_units:{temperature_2m:'°C',precipitation:'mm',et0_fao_evapotranspiration:'mm'},hourly:{time,temperature_2m:time.map(()=>marker),precipitation:time.map(()=>0),et0_fao_evapotranspiration:time.map(()=>null)}}));
  }});
 const [loop]=createLocalFieldWeatherRefreshWindows({mode:'TEST_ONLY',approvalRef:source.approval_ref,validUntil:source.valid_until},{customer:profile,subject,anchor:A,enabled:true,readPolicy:()=>owner,readSavedBoundary:saved,host,clock:()=>providerNow});
 assert.equal(await loop.tick(),'WAIT_FOR_SAVED_BOUNDARY');assert.equal(providerCalls,0);
 // The normal browser flow separately verifies geometry save; the C test
 // starts its one existing-plan authorization with the saved geometry.
 const polygon={type:'Polygon',coordinates:[[[5.2,52.1],[5.203,52.1],[5.203,52.103],[5.2,52.103],[5.2,52.1]]]};
 await query('INSERT INTO public.field_polygon_v1 VALUES($1,$2,$3::jsonb,$4)',[scope.tenant_id,A,JSON.stringify(polygon),start]);
 await query('UPDATE public.field_index_v1 SET geojson_json=$1::jsonb WHERE tenant_id=$2 AND field_id=$3',[JSON.stringify(polygon),scope.tenant_id,A]);
 let closed=false,working=false;
 const timer=setInterval(async()=>{if(closed||working)return;working=true;try{const status=await loop.tick();if(status!=='NOT_DUE')scheduledTicks.push(status);}catch(e){hostError=e;}finally{working=false;}},100);
 t.after(()=>{closed=true;clearInterval(timer);loop.stop();});
 let service=null;
 let managerClock=Date.now(),managerCredentialSuffix='a',managerReadRevoked=false;
 const authCounts={READ_FIELD_PROGRAM:0,WRITE_FIELD_PROGRAM:0};let firstReadGrant=null,originalWriteGrant=null,durableStartBeforeLeaseLoss=false;

 const composition={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,
  resolve(s,a){if(digest(s)!==digest(exact)||a!==actor)return null;return {scope:exact,actor_id:actor,owner_ref:owner.approval_ref,valid_until_ms:expiry,max_runtime_ms:35*60000,interval_ms:1000,reference_only:true,...(continuous?{continuous_reference:true}:{}),max_model_water_m3:0,max_model_operations:0,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false};},
  async prepare(consent,current){
   preparations++;
   if(leaseVariant){
    const n=(await query("SELECT count(*)::int AS n FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,event}'='CONSENT'")).rows[0].n;
    assert.equal(n,1);durableStartBeforeLeaseLoss=true;
    // Exercise the original 15-second manager directory lease clock only;
    // service/production clock, current owner consent and actual DB are real.
    managerClock+=16000;
    if(leaseVariant==='changed')managerCredentialSuffix='b';
    if(leaseVariant==='revoked')managerReadRevoked=true;
   }

   const delegation={scope,approval_ref:consent.approval_ref,principal_kind:'SERVICE',service_id:'TEST_ONLY-no-device-scheduler',delegated_actor_id:actor,owner_subject:subject,mapping_version:'fdw-local-mapping-v1',test_only:true,production_hold:true,status:'ACTIVE',valid_until_ms:consent.valid_until_ms,actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY']};
   const basis={select:()=>null,retained:()=>[]};
   service=createNativeAutonomousReaderFixture({pool,scope,programFactId:program_fact_id,delegation,readOwner:()=>({...owner,autonomous_service_grant:{...delegation,status:current()?'ACTIVE':'REVOKED'}}),sources:basis,profile});
   const {authority,getCredential}=service.readerConfig;
   basis.weatherTrace=host.createRetainedWeatherTrace({
    assertBasisCurrent(a,program){assert.equal(program.fact_id,program_fact_id);authority.assertCurrent(a,A,'READ_DECISION_BASIS');},
    async authorizeGeometry(){return authority.authorize(await getCredential(),A,'READ_FIELD_GEOMETRY');},
    assertGeometryCurrent(g,fid,action){authority.assertCurrent(g,fid,action);},
    async readSeasonPeriod(a,program){const r=(await query('SELECT season_id,crop,start_date::text AS start_date,end_date::text AS end_date FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3',[a.tenant_id,a.field_id,program.payload.season_id])).rows;return r.length===1?r[0]:null;}
   });
   return {reader:continuous?{...service.readerConfig,planning:{mode:'TEST_ONLY',readSimulatedResources:async()=>null}}:service.readerConfig,close:()=>service.close(),ports:{clock:Date.now,virtual:{clock:Date.now,grantCurrent:async()=>false},
    async resolveVirtualInputs(){modelInputs++;return null;},async applyModeledReceipt(){modelEffects++;throw Error('NO_MODEL_ACTION_ADMITTED');},
    subscribe(){return ()=>{};},onOutcome(){throw Error('NO_MODEL_OUTCOME_ADMITTED');},onError(e){hostError=e;}}};
  }};
 const manager={...profile.scope,field_id:A,actor_id:actor,credential_ref:'TEST_ONLY-no-device-manager',mapping_version:'fdw-local-mapping-v1'},credential='TEST_ONLY-no-device-manager-session';
 const legacyManagerAuth={async authorize(token,field,action){assert.equal(token,credential);assert.equal(field,A);assert(['READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM'].includes(action));return {...manager,action};},
  assertCurrent(g,field,action){assert.equal(g.actor_id,actor);assert.equal(g.credential_ref,manager.credential_ref);assert.equal(field,A);assert.equal(g.action,action);assert.equal(owner.status,'ACTIVE');}};
 const nativeDirectory=customerWorkspaceDirectory(()=>owner,profile,async()=>true,()=>managerClock);
 const nativeManagerAuth=createManagerAuthorizerV1({identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token){assert.equal(token,credential);if(managerReadRevoked)throw Error('TEST_MANAGER_REVOKED');return token;},authorize(){return {issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef,membership_status:'ACTIVE',mapping_version:'fdw-local-mapping-v1',credential_ref:managerCredentialSuffix.repeat(64),valid_until:new Date(expiry).toISOString()};},authorizeResource(){},invalidate(){}},canonicalTenantRef:profile.tenantRef,issuer,resolveLandGrant:nativeDirectory.resolveLandGrant,clock:()=>managerClock});
 const managerAuth=leaseVariant?{async authorize(token,field,action){authCounts[action]++;const g=await nativeManagerAuth.authorize(token,field,action);if(action==='READ_FIELD_PROGRAM'&&!firstReadGrant)firstReadGrant=g;if(action==='WRITE_FIELD_PROGRAM')originalWriteGrant=g;return g;},assertCurrent: nativeManagerAuth.assertCurrent}:legacyManagerAuth;
 const ledger=createManagerBusinessInterventionLedgerV1({scenario:continuous?'TEST_ONLY-D31-continuous-reference-route':'TEST_ONLY-C-retained-reference-route'});
 ledger.recordEnvironmentPrerequisite('ISOLATED_EXISTING_PLAN_BOUNDARY_AND_INDEPENDENT_WEATHER_AND_SERVICE_GRANTS');
 ledger.installServerObserver(app,{isManagerRequest:req=>req.headers.authorization==='Bearer '+credential});
 registerManagerAutonomousProductTrialV1(app,pool,managerAuth,composition);await app.ready();
 const url='/api/v1/manager/fields/'+A+'/programs/'+p.payload.program_id+'/autonomous-trial';
 const call=async(method,payload)=>{const r=await app.inject({method,url,headers:{authorization:'Bearer '+credential},...(payload?{payload}:{})});assert.equal(r.statusCode,200,r.body);return r.json().item;};
 ledger.recordManagerInputAction('START_AUTHORIZATION',{channel:'TEST_DRIVER_DIRECT_MANAGER_API'});
 if(leaseVariant){
  const r=await app.inject({method:'POST',url,headers:{authorization:'Bearer '+credential},payload:{action:'START',program_fact_id,confirm_simulation:true}});
  assert(durableStartBeforeLeaseLoss);assert.equal(preparations,1);assert.equal(authCounts.READ_FIELD_PROGRAM,2);assert.equal(authCounts.WRITE_FIELD_PROGRAM,1);
  assert.throws(()=>nativeManagerAuth.assertCurrent(firstReadGrant,A,'READ_FIELD_PROGRAM'));
  assert.throws(()=>nativeManagerAuth.assertCurrent(originalWriteGrant,A,'WRITE_FIELD_PROGRAM'));
  if(leaseVariant==='same'){assert.equal(r.statusCode,200,r.body);assert.equal(r.json().item.program_fact_id,program_fact_id);assert.equal(r.json().item.state,'RUNNING');}
  else{assert.equal(r.statusCode,403,r.body);assert.equal(r.json().error,leaseVariant==='changed'?'TRIAL_RESPONSE_READ_AUTHORITY_CHANGED':'MANAGER_AUTHORITY_DENIED');}
  const n=(await query("SELECT count(*)::int AS n FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,event}'='CONSENT'")).rows[0].n;assert.equal(n,1);
  const observed=await readObservedScopedDurableAuthorizationV1({query},{program:p,owner_ref:owner.approval_ref,expected_actor_id:actor});
  assert.equal(observed?.durable_authorization_count,1);assert.equal(observed.consent_fact_refs.length,1);assert.equal(await readObservedScopedDurableAuthorizationV1({query},{program:p,owner_ref:owner.approval_ref,expected_actor_id:'foreign-actor'}),null);
  assert.equal(modelInputs,0);assert.equal(modelEffects,0);return;
 }

 const started=await call('POST',{action:'START',program_fact_id,confirm_simulation:true});assert.equal(started.state,'RUNNING');assert.equal(started.continuous_reference,continuous);
 const model=async()=>{const rows=(await query("SELECT record_json#>'{payload,body,event,checkpoint}' AS checkpoint FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,kind}'='CHECKPOINT' ORDER BY (record_json#>>'{payload,body,event,revision}')::int DESC LIMIT 1")).rows;return rows[0]?.checkpoint??null;};
 const wait=async predicate=>{for(let i=0;i<120;i++){if(hostError)throw hostError;const value=await model();if(value&&predicate(value))return value;await new Promise(ok=>setTimeout(ok,100));}
  throw Error('C_AUTONOMOUS_PUBLIC_ENV_TIMEOUT '+JSON.stringify({checkpoint:await model(),providerCalls,scheduledTicks}));};
 const advance=()=>{providerNow+=300000;};
 ledger.beginBackground({browser_closed:false,session_logged_out:false});
 // API-only observer (no browser or login); only background journals are observed until the final ordinary GET.
 // No simulated device event, manager calculation, refresh button or POST.
 const initial=await wait(cp=>cp.environment_reference?.status==='WEATHER_REFERENCE_UNAVAILABLE');assert.equal(initial.state,'WAIT');if(!continuous)assert.equal(initial.reason,'PUBLIC_ENVIRONMENT_UNAVAILABLE_RECHECK');else assert(['CURRENT_SCIENCE_UNAVAILABLE','NO_APPLICABLE_CURRENT_REFERENCE_RECHECK'].includes(initial.reason),initial.reason);assert(Number.isFinite(initial.next_check_at_ms));assert.equal(providerCalls,0);
 advance();
 const first=await wait(cp=>cp.environment_reference?.status==='RETAINED_WEATHER_REFERENCE');assert.equal(first.state,'WAIT');if(!continuous)assert.equal(first.reason,'PUBLIC_ENVIRONMENT_REFERENCE_ONLY_RECHECK');else assert(['CURRENT_SCIENCE_UNAVAILABLE','NO_APPLICABLE_CURRENT_REFERENCE_RECHECK'].includes(first.reason),first.reason);assert.deepEqual(first.candidate_ids,[]);assert.equal(providerCalls,1);
 const a=first.environment_reference.trace;assert(a);assert.equal(a.program_fact_id,program_fact_id);assert.equal(a.boundary_version,String(start));assert.equal(a.season_id,scope.season_id);assert.equal(a.action_authority,false);
 advance();
 const second=await wait(cp=>cp.revision>first.revision&&cp.environment_reference?.status==='RETAINED_WEATHER_REFERENCE'&&cp.environment_reference.trace.result_sha256!==a.result_sha256);
 assert.equal(providerCalls,2);assert.equal(second.state,'WAIT');assert.equal(second.environment_reference.trace.program_fact_id,program_fact_id);
 // Independent source revocation is not a revocation of manager's program consent.
 source.status='REVOKED';owner.revision++;advance();
 const withdrawn=await wait(cp=>cp.revision>second.revision&&cp.environment_reference?.status==='WEATHER_REFERENCE_UNAVAILABLE');
 assert.equal(withdrawn.state,'WAIT');if(!continuous)assert.equal(withdrawn.reason,'PUBLIC_ENVIRONMENT_UNAVAILABLE_RECHECK');else assert(['CURRENT_SCIENCE_UNAVAILABLE','NO_APPLICABLE_CURRENT_REFERENCE_RECHECK'].includes(withdrawn.reason),withdrawn.reason);assert.equal(withdrawn.environment_reference.trace,null);assert.equal(providerCalls,2);
 ledger.endBackground();const finalRead=await call('GET');assert.equal(finalRead.state,'RUNNING');assert.equal(finalRead.checkpoint.environment_reference.status,'WEATHER_REFERENCE_UNAVAILABLE');
 assert.equal(finalRead.checkpoint.environment_reference.trace,null);assert.equal(preparations,1);assert.equal(modelInputs,0);assert.equal(modelEffects,0);
 const devices=(await query('SELECT count(*)::int AS n FROM public.device_binding_index_v1')).rows[0].n;
 const raw=(await query("SELECT count(*)::int AS n FROM public.facts WHERE record_json->>'type' IN ('raw_telemetry_v1','device_observation_v1')")).rows[0].n;
 const receipts=(await query("SELECT count(*)::int AS n FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,kind}'='RECEIPT'")).rows[0].n;
 assert.equal(devices,0);assert.equal(raw,0);assert.equal(receipts,0);
 ledger.recordManagerInputAction('STOP_AUTHORIZATION',{channel:'TEST_DRIVER_DIRECT_MANAGER_API'});
 let stopped=await call('POST',{action:'STOP',program_fact_id});
 for(let i=0;i<100&&stopped.state!=='STOPPED';i++){await new Promise(ok=>setTimeout(ok,100));stopped=await call('GET');}
 assert.equal(stopped.state,'STOPPED');
 const consentCount=(await query("SELECT count(*)::int AS n FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,event}'='CONSENT'")).rows[0].n;
 const business=ledger.summarize({observed_business_scope:'ISOLATED_EXISTING_PLAN_REFERENCE_ONLY_NOT_FULL_PRODUCTION_BUSINESS',durable_authorization_count:consentCount,business_stage_status:{observed:['EXISTING_PLAN_READ','ONE_REFERENCE_AUTHORIZATION','RETAINED_WEATHER_REFERENCE_EVOLUTION_AND_WITHDRAWAL','REFERENCE_STOP'],uncompleted:['REAL_CUSTOMER_SETUP','FULL_AGRICULTURAL_WORK_AND_RESULTS','REQUIRED_FULL_BUSINESS_HUMAN_INTERVENTIONS_NOT_ESTABLISHED']}});
 assert.equal(business.summary.authorization_count_reconciled,true);assert.equal(business.summary.manager_actions_during_background,0);assert.equal(business.summary.full_business_required_human_interventions,null);
 const evidence={status:'PASS_NORMAL_NO_DEVICE_AUTONOMOUS_PUBLIC_WEATHER_REFERENCE_WITHDRAWN_TEST_ONLY',program_fact_id,user_authorizations:business.summary.user_start_authorizations,continuous_reference:continuous,current_reference_reasons:[initial.reason,first.reason,second.reason,withdrawn.reason],manager_actions_during_background:business.summary.manager_actions_during_background,business_intervention_ledger:business,provider_calls:providerCalls,raw_device_facts:raw,device_bindings:devices,model_receipts:receipts,source_reference_only:true,no_real_source_requests:true,
  initial:initial.environment_reference.status,first_reference:a,successor_reference:second.environment_reference.trace,withdrawn:withdrawn.environment_reference,terminal_state:stopped.state,test_only:true,production_hold:true,physical_execution:false,actual_customer_acceptance:false};
 if(process.env.GEOX_TEST_PUBLIC_WEATHER_TRIAL_OUTPUT){const output=process.env.GEOX_TEST_PUBLIC_WEATHER_TRIAL_OUTPUT;await mkdir(dirname(output),{recursive:true});await writeFile(output,JSON.stringify(evidence,null,2));}
 console.log(JSON.stringify(evidence));
}
test('normal no-device product trial autonomously reads refreshed retained weather and clears it on source withdrawal',{skip:!pg,timeout:60000},t=>noDeviceTrial(t));
for(const variant of ['same','changed','revoked'])test('durable ordinary START response after expired native short read/write lease: '+variant,{skip:!pg,timeout:60000},t=>noDeviceTrial(t,variant));
