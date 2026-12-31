import test from 'node:test';
import assert from 'node:assert/strict';
import {customerWorkspaceProfile} from './contract.mjs';
import {composeLocalCustomerAutonomousTrialV1} from './manager-local-customer-host.mjs';
import {createManagerLocalHarvestRuntimeV1,prepareManagerLocalRegisteredHarvestInstallationV1} from './manager-local-isolated-modeled-work.mjs';
const now=Date.now(),subject='33333333-3333-3333-3333-333333333333';
const base={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'TEST_ONLY generic model customer',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'TEST_ONLY-current-customer',expires_at:new Date(now+8*3600000).toISOString(),field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_RESOURCES','WRITE_FIELD_PROGRAM']};
const profile=customerWorkspaceProfile(base,subject),field={...profile.scope,field_id:profile.field_id},scope={...field,season_id:'saved-season',program_id:'normal-plan',program_fact_id:'normal-plan-revision'};
const flags={mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false};
const g={status:'ACTIVE',mode:'TEST_ONLY',action_authority:false,production_hold:true,physical_execution:false,scope:field,actor_id:'fdw_'+subject,owner_ref:'TEST_ONLY-independent-runtime-owner',generic_model_approval_ref:'TEST_ONLY-independent-capability-permit',
 generic_model_allowed_kinds:['IRRIGATION'],generic_model_max_cost:900,generic_model_currency:'EUR',max_model_water_m3:150,max_model_operations:7,max_runtime_ms:5*3600000,interval_ms:6000,valid_until_ms:now+6*3600000};
test('same common host uses exact current Plan and independent generic capability caps, not predetermined crop or operation count',async()=>{
 let owner=structuredClone(base),grant=structuredClone(g),prepared=0,closed=0,assertCurrent;
 const runtime={...flags,readGrant:()=>grant,async prepareModel(consent,current){prepared++;assert(current());assertCurrent=current;return {close(){closed++;}};}};
 const common=composeLocalCustomerAutonomousTrialV1({customer:profile,pool:{},readPolicy:()=>owner,genericModelRuntime:runtime});
 const a=common.resolve(scope,g.actor_id);assert(a);assert.deepEqual(a.scope,scope);assert.equal(a.max_model_operations,7);assert.equal(a.generic_model_max_cost,900);assert.equal(a.reference_only,undefined);assert.equal(a.scenario_calendar,undefined);assert.equal(a.crop_code,undefined);assert.equal(a.generic_model_approval_ref,g.generic_model_approval_ref);
 // Plan version comes from native route, never preassigned by runtime grant.
 assert.equal(common.resolve({...scope,program_fact_id:'current-next-version'},g.actor_id).scope.program_fact_id,'current-next-version');
 assert.equal(common.resolve({...scope,field_id:'foreign'},g.actor_id),null);assert.equal(common.resolve(scope,'foreign-actor'),null);
 const c={scope,actor_id:g.actor_id,owner_ref:g.owner_ref,approval_ref:'trial-original-consent',created_at_ms:now,valid_until_ms:now+3600000,interval_ms:g.interval_ms,max_model_water_m3:g.max_model_water_m3,max_model_operations:g.max_model_operations,generic_model_approval_ref:g.generic_model_approval_ref,generic_model_allowed_kinds:['IRRIGATION'],generic_model_max_cost:g.generic_model_max_cost,generic_model_currency:g.generic_model_currency,test_only:true,production_hold:true,physical_execution:false};
 for(const bad of [{max_model_operations:8},{generic_model_max_cost:901},{generic_model_currency:'CNY'},{generic_model_allowed_kinds:['IRRIGATION','SOWING']},{generic_model_approval_ref:c.approval_ref},{scenario_calendar:{}},{reference_only:true},{continuous_reference:true},{physical_execution:true},{work_limits:[]}])await assert.rejects(()=>common.prepare({...c,...bad},()=>true),/GENERIC_MODEL_CONSENT_DENIED/);
 assert.equal(prepared,0);
 const p=await common.prepare(c,()=>true);assert.equal(prepared,1);assert(assertCurrent());grant={...grant,max_model_operations:8};assert.equal(assertCurrent(),false);
 grant=structuredClone(g);owner={...owner,field_grants:owner.field_grants.filter(x=>x!=='READ_FIELD_RESOURCES'),revision:2};assert.equal(common.resolve(scope,g.actor_id),null);assert.equal(assertCurrent(),false);
 await p.close();assert.equal(closed,1);
});
test('no inferred model authority from normal customer rights or mere provider settings',()=>{
 const p=structuredClone(base),runtime={...flags,readGrant:()=>null,prepareModel(){throw Error('must not start');}};
 assert.equal(composeLocalCustomerAutonomousTrialV1({customer:profile,pool:{},readPolicy:()=>p}),undefined);
 assert.equal(composeLocalCustomerAutonomousTrialV1({customer:profile,pool:{},readPolicy:()=>p,genericModelRuntime:runtime}).resolve(scope,g.actor_id),null);
 for(const bad of [{isolated_database:false},{external_sources_disabled:false},{production_hold:false},{physical_execution:true},{continuous_reference:true}])assert.throws(()=>composeLocalCustomerAutonomousTrialV1({customer:profile,pool:{},readPolicy:()=>p,genericModelRuntime:{...runtime,...bad}}),/TRUSTED_ISOLATED_PROVIDER_REQUIRED/);
});


const harvestPolicy={generic_harvest_approval_ref:'TEST_ONLY-independent-harvest',generic_harvest_observation_approval_ref:'TEST_ONLY-independent-observation',generic_harvest_world_ref:'TEST_ONLY-independent-world',generic_harvest_max_operations:2,generic_harvest_max_total_kg:3000,generic_harvest_cost_semantics:'UNKNOWN_TEST_ONLY_NO_FINANCIAL_AUTHORITY',harvest_crop_code:'CORN',harvest_observation_limit:2,max_model_water_m3:0,max_model_operations:0};
test('same common resolver keeps independent harvest-only grant exact, rejects mixed irrigation and unavailable provider without execution',async()=>{
 let grant={...flags,status:'ACTIVE',action_authority:false,scope:field,actor_id:g.actor_id,owner_ref:g.owner_ref,valid_until_ms:now+1800000,max_runtime_ms:1800000,interval_ms:5000,...harvestPolicy},called=0,closed=0,check;
 // Composition-contract test only: no model source, no state, no claim.
 const runtime={...flags,readGrant:()=>grant,async prepareModel(c,current){called++;check=current;return {reader:{planning:{}},harvestModel:{},close(){closed++;}};}};
 const common=composeLocalCustomerAutonomousTrialV1({customer:profile,pool:{},readPolicy:()=>base,genericModelRuntime:runtime});
 const valid=common.resolve(scope,g.actor_id);assert(valid);assert.equal(valid.max_model_water_m3,0);assert.equal(valid.max_model_operations,0);assert.equal(valid.generic_model_approval_ref,undefined);assert.equal(valid.generic_harvest_max_total_kg,3000);
 const consent={scope,actor_id:g.actor_id,owner_ref:g.owner_ref,approval_ref:'trial-harvest',created_at_ms:now,valid_until_ms:now+1200000,interval_ms:5000,test_only:true,production_hold:true,physical_execution:false,...harvestPolicy};
 for(const bad of [{generic_model_approval_ref:'TEST_ONLY-mixed'},{generic_model_allowed_kinds:['IRRIGATION']},{max_model_water_m3:10},{max_model_operations:1},{generic_harvest_max_total_kg:3001},{generic_harvest_observation_approval_ref:consent.approval_ref},{harvest_crop_code:'WHEAT'},{harvest_observation_limit:3},{work_limits:[]},{reference_only:true}])await assert.rejects(()=>common.prepare({...consent,...bad},()=>true),/GENERIC_MODEL_CONSENT_DENIED/);
 assert.equal(called,0);const p=await common.prepare(consent,()=>true);assert.equal(called,1);assert(check());
 grant={...grant,generic_harvest_world_ref:'TEST_ONLY-foreign-world'};assert.equal(check(),false);await p.close();assert.equal(closed,1);
 // Actual product loader cannot grant START based only on private policy JSON.
 const missing=createManagerLocalHarvestRuntimeV1({infrastructure:{},profile,readAdmission:()=>({reference_only:false,approval_ref:g.owner_ref,expires_at:new Date(now+1800000).toISOString(),max_runtime_ms:1800000,modeled_work:harvestPolicy})});
 assert.equal(missing.genericModelRuntime.readGrant(),null);
 assert.equal(composeLocalCustomerAutonomousTrialV1({customer:profile,pool:{},readPolicy:()=>base,genericModelRuntime:missing.genericModelRuntime}).resolve(scope,g.actor_id),null);
 await assert.rejects(()=>missing.genericModelRuntime.prepareModel(consent,()=>true),/CONSENT_DENIED/);
});

test('registered external-observed B harvest connects only exact admitted native devices and requires trusted installation before START',async()=>{
 const approval_ref=base.approval_ref,expires_at=new Date(Date.now()+1800000).toISOString(),admission={reference_only:false,approval_ref,expires_at,max_runtime_ms:1800000,modeled_work:harvestPolicy};
 let owner={...base,expires_at},current=true,installed=0,closed=0,active=admission;
 const device_ids=Array.from({length:11},(_,i)=>'TEST_ONLY-review-'+i);
 const installation={device_ids,readDeviceBinding:()=>null,close(){closed++;},simulatedDeviceConnection:{...flags,resolveGrant:()=>null}};
 const provider={...flags,source_lane:'SIMULATED_DEV_ONLY',origin_mode:'EXTERNAL_OBSERVED_B',
  grantCurrent:()=>current,async prepareInstallation(args){installed++;assert.equal(args.profile,profile);assert.equal(args.readAdmission(),active);return installation;},preparePorts(){throw Error('no execution in composition test');}};
 const config={infrastructure:{},profile,readPolicy:()=>owner,readAdmission:()=>active,registeredHarvestProvider:provider};
 assert.equal(await prepareManagerLocalRegisteredHarvestInstallationV1({...config,registeredHarvestProvider:undefined}),null);assert.equal(installed,0);
 current=false;assert.equal(await prepareManagerLocalRegisteredHarvestInstallationV1(config),null);current=true;
 owner={...owner,field_grants:owner.field_grants.filter(x=>x!=='READ_FIELD_RESOURCES')};assert.equal(await prepareManagerLocalRegisteredHarvestInstallationV1(config),null);assert.equal(installed,0);owner={...base,expires_at};
 assert.equal(createManagerLocalHarvestRuntimeV1(config).genericModelRuntime.readGrant(),null);
 const installedPort=await prepareManagerLocalRegisteredHarvestInstallationV1(config);assert.equal(installedPort,installation);assert.equal(installed,1);
 const runtime=createManagerLocalHarvestRuntimeV1({...config,installation:installedPort});
 assert(runtime.genericModelRuntime.readGrant());assert.equal(runtime.productPorts.simulatedDeviceConnection,installation.simulatedDeviceConnection);
 const b='/api/v1/manager/fields/'+profile.field_id+'/resources/device-connections';
 assert(runtime.additionalAllowed('GET',b));assert(runtime.additionalAllowed('POST',b+'/batch'));assert(runtime.additionalAllowed('POST',b+'/'+device_ids[0]));
 for(const [method,path] of [['POST',b+'/TEST_ONLY-foreign'],['POST',b+'/batch?extra=1'],['GET',b+'/'+device_ids[0]],['POST','/api/v1/manager/fields/foreign/resources/device-connections/batch'],['POST','/api/v1/manager/fields/'+profile.field_id+'/devices/dispatch']])assert.equal(runtime.additionalAllowed(method,path),false);
 owner={...owner,status:'REVOKED'};assert.equal(runtime.additionalAllowed('POST',b+'/batch'),false);owner={...base,expires_at};
 current=false;assert.equal(runtime.genericModelRuntime.readGrant(),null);assert.equal(runtime.additionalAllowed('POST',b+'/batch'),false);
 await runtime.close();assert.equal(closed,1);
 // Malformed installed IDs can never introduce an extra route or START.
 current=true;
 await assert.rejects(()=>prepareManagerLocalRegisteredHarvestInstallationV1({...config,registeredHarvestProvider:{...provider,prepareInstallation:async()=>({...installation,device_ids:[...device_ids,'foreign']})}}),/INSTALLATION_NOT_ADMITTED/);
 assert.equal(closed,2);
});


test('harvest host diagnostics expose only allowlisted internal invariants or safe SQLSTATE classification',async()=>{
 const {safeLocalGenericHarvestFailureV1:reason}=await import('./manager-local-isolated-modeled-work.mjs');
 assert.equal(reason(Object.assign(Error('canceling statement due to lock timeout secret sensitive ref'),{code:'55P03'})),'PG_LOCK_NOT_AVAILABLE');
 assert.equal(reason(Error('PRODUCT_HARVEST_CLAIM_REVOKED')),'PRODUCT_HARVEST_CLAIM_REVOKED');
 assert.equal(reason(Error('PRODUCT_HOST_EPOCH_NOT_CURRENT')),'PRODUCT_HOST_EPOCH_NOT_CURRENT');
 assert.equal(reason(Error('PRODUCT_HARVEST_CLAIM_REVOKED SECRET')),'UNCLASSIFIED_HARVEST_RUNTIME_FAILURE');
 assert.equal(reason({code:'PRIVATE_DATA',message:'token=untrusted',name:'SECRET'}),'UNCLASSIFIED_HARVEST_RUNTIME_FAILURE');
 assert.equal(reason(null),'UNCLASSIFIED_HARVEST_RUNTIME_FAILURE');
});

test('normal harvest-capable customer composition discovers and takes over only the original zero-work retained consent', {skip:!process.env.GEOX_TEST_SOWING_PGLITE_MODULE},async t=>{
 const {PGlite}=await import(process.env.GEOX_TEST_SOWING_PGLITE_MODULE),db=new PGlite();t.after(()=>db.close());
 const {digest}=await import('../../../apps/server/src/domain/field/soil_csv_p2_v1.ts');
 const {createProductHostEpochV1}=await import('../../../apps/server/src/services/manager_autonomous_product_host_epoch_v1.ts');
 const {createIsolatedAutonomousProductJournalV1}=await import('../../../apps/server/src/domain/program/manager_autonomous_native_checkpoint_store_v1.ts');
 const {createManagerAutonomousProductTrialV1}=await import('../../../apps/server/src/services/manager_autonomous_product_trial_v1.ts');
 const {createNativeAutonomousReaderFixture}=await import('../../../apps/server/test/manager_autonomous_native_authority_fixture.mjs');
 await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL); CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text); CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,status text);");
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};let queue=Promise.resolve();const pool={query,connect:async()=>{const prior=queue;let release;queue=new Promise(ok=>release=ok);await prior;return {query,release};}};
 let owner=structuredClone(base),grant={...flags,status:'ACTIVE',action_authority:false,scope:field,actor_id:g.actor_id,owner_ref:g.owner_ref,valid_until_ms:Date.now()+1800000,max_runtime_ms:1800000,interval_ms:5000,...harvestPolicy};
 const c={scope,actor_id:g.actor_id,owner_ref:g.owner_ref,approval_ref:'trial-retained-original',created_at_ms:Date.now()-60000,valid_until_ms:Date.now()+600000,interval_ms:5000,test_only:true,production_hold:true,physical_execution:false,...harvestPolicy};
 const program={fact_id:scope.program_fact_id,occurred_at:new Date(c.created_at_ms).toISOString(),source:'manager/field-program/v1',payload:{...scope,crop_code:'CORN',status:'DRAFT',created_ts:c.created_at_ms,updated_ts:c.created_at_ms,goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'}}};
 await query('INSERT INTO public.field_index_v1 VALUES($1,$2,$3,$4)',Object.values(field));
 await query("INSERT INTO public.field_season_index_v1 VALUES($1,$2,$3,'PLANNED')",[scope.tenant_id,scope.field_id,scope.season_id]);
 const putProgram=async(p,at=Date.parse(p.occurred_at))=>query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',[p.fact_id,new Date(at).toISOString(),p.source,JSON.stringify({type:'field_program_v1',payload:p.payload})]);
 await putProgram(program);
 const put=async(v,event='CONSENT')=>{const body={consent:v,event,reason:event==='TERMINAL'?'AUTHORITY_REVOKED':null},fid='fop_product_trial_'+digest([v.scope,v.approval_ref,event]);await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',[fid,'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...v.scope,approval_ref:v.approval_ref,event,body,body_sha256:digest(body)}})]);return fid;};
 // A legitimately ended previous consent is still inside its old original
 // time window, but cannot prevent recovery of the sole newer active one.
 const ended={...c,approval_ref:'trial-ended-original',created_at_ms:c.created_at_ms-1000};
 await put(ended);const endedTerminal=await put(ended,'TERMINAL');
 const currentId=await put(c);
 // Original first epoch and checkpoint; this is an isolated journal fixture,
 // not a real device or production authorization. Its old lease is expired.
 const old=createProductHostEpochV1({...flags,source_lane:'SIMULATED_DEV_ONLY',scope,approval_ref:c.approval_ref,actor_id:c.actor_id,valid_until_ms:c.valid_until_ms,lease_duration_ms:3000,pool,clock:()=>c.created_at_ms});
 assert(await old.claim());
 const j=createIsolatedAutonomousProductJournalV1({...flags,source_lane:'SIMULATED_DEV_ONLY',scope,approval_ref:c.approval_ref,actor_id:c.actor_id,valid_until_ms:c.valid_until_ms,pool,clock:()=>c.created_at_ms,scenario_not_before_ms:c.created_at_ms,interval_ms:c.interval_ms,grantCurrent:()=>true,host_epoch:old,require_product_consent_journal:true,...harvestPolicy});
 await j.checkpoint.persist(0,{scope,approval_ref:c.approval_ref,revision:1,source_event_ref:'obs-retained',program_fact_id:scope.program_fact_id,state:'REVIEW_REQUIRED',reason:'HARVEST_REFERENCE_NOT_ESTABLISHED',checked_at_ms:c.created_at_ms,next_check_at_ms:c.created_at_ms+1000,candidate_ids:[],test_only:true,production_hold:true,physical_execution:false,action_authority:false});
 let prepares=0,service,subscribed=0;
 const runtime={...flags,readGrant:()=>grant,async prepareModel(consent,current){
  prepares++;assert.deepEqual(consent,c);assert(current());
  const {program_fact_id,...bare}=scope,delegation={scope:bare,approval_ref:consent.approval_ref,principal_kind:'SERVICE',service_id:'TEST_ONLY-recovery-service',delegated_actor_id:c.actor_id,owner_subject:subject,mapping_version:'fdw-local-mapping-v1',test_only:true,production_hold:true,status:'ACTIVE',valid_until_ms:c.valid_until_ms,actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS']};
  service=createNativeAutonomousReaderFixture({pool,scope:bare,programFactId:program_fact_id,delegation,readOwner:()=>({...owner,autonomous_service_grant:{...delegation,status:current()?'ACTIVE':'REVOKED'}}),sources:{async select(){return null;},retained(){return [];}},profile});
  return {reader:{...service.readerConfig,planning:{mode:'TEST_ONLY',async readSimulatedResources(){return null;}}},harvestModel:{},close:()=>service.close(),ports:{clock:Date.now,virtual:{clock:Date.now,grantCurrent:async()=>false},resolveVirtualInputs:async()=>null,applyModeledReceipt:async()=>{throw Error('NO_ACTION');},subscribe(){subscribed++;return ()=>{};},onOutcome(){},onError(){}}};
 }};
 const common=composeLocalCustomerAutonomousTrialV1({customer:profile,pool,readPolicy:()=>owner,genericModelRuntime:runtime});
 const {recovery,...previous}=common;
 const original=createManagerAutonomousProductTrialV1(pool,previous);await original.recoverConfigured();assert.equal(prepares,0);await original.close();
 const list=()=>recovery.list();
 assert.deepEqual(await list(),[{scope,actor_id:c.actor_id}]);
 const endedFact=(await query('SELECT occurred_at,record_json FROM public.facts WHERE fact_id=$1',[endedTerminal])).rows[0],endedRow=endedFact.record_json;
 const currentRow=(await query('SELECT occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[currentId])).rows[0];
 await query('DELETE FROM public.facts WHERE fact_id=$1',[currentId]);assert.deepEqual(await list(),[]); // only ended
 await query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',[currentId,currentRow.occurred_at,currentRow.source,JSON.stringify(currentRow.record_json)]);
 const rewriteEnd=async r=>query('UPDATE public.facts SET record_json=$2::jsonb WHERE fact_id=$1',[endedTerminal,JSON.stringify(r)]);
 const badHash=structuredClone(endedRow);badHash.payload.body_sha256='0'.repeat(64);await rewriteEnd(badHash);assert.deepEqual(await list(),[]);
 const badScope=structuredClone(endedRow);badScope.payload.body.consent.actor_id='foreign';badScope.payload.body_sha256=digest(badScope.payload.body);await rewriteEnd(badScope);assert.deepEqual(await list(),[]);
 const badReason=structuredClone(endedRow);badReason.payload.body.reason='UNKNOWN';badReason.payload.body_sha256=digest(badReason.payload.body);await rewriteEnd(badReason);assert.deepEqual(await list(),[]);
 const badCompletion=structuredClone(endedRow);badCompletion.payload.body.reason='MODEL_SEASON_COMPLETION_REFERENCE';badCompletion.payload.body.model_completion_reference={status:'UNKNOWN'};badCompletion.payload.body_sha256=digest(badCompletion.payload.body);await rewriteEnd(badCompletion);assert.deepEqual(await list(),[]);
 await rewriteEnd(endedRow);
 await query("UPDATE public.facts SET occurred_at='2000-01-01' WHERE fact_id=$1",[endedTerminal]);assert.deepEqual(await list(),[]);
 await query('UPDATE public.facts SET occurred_at=$2 WHERE fact_id=$1',[endedTerminal,endedFact.occurred_at]);
 assert.deepEqual(await list(),[{scope,actor_id:c.actor_id}]);
 owner={...owner,status:'REVOKED'};assert.deepEqual(await list(),[]);owner=structuredClone(base);
 const goodGrant=grant;grant={...grant,owner_ref:'TEST_ONLY-another-owner'};assert.deepEqual(await list(),[]);grant=goodGrant;
 const foreign=await put({...c,scope:{...scope,field_id:'wrong-field'},approval_ref:'foreign'}),otherActor=await put({...c,actor_id:'wrong-actor',approval_ref:'foreign-actor'});
 assert.deepEqual(await list(),[{scope,actor_id:c.actor_id}]);await query('DELETE FROM public.facts WHERE fact_id=ANY($1::text[])',[[foreign,otherActor]]);
 const expired=await put({...c,approval_ref:'expired',valid_until_ms:Date.now()-1});assert.deepEqual(await list(),[{scope,actor_id:c.actor_id}]);await query('DELETE FROM public.facts WHERE fact_id=$1',[expired]);
 const terminal=await put(c,'TERMINAL');assert.deepEqual(await list(),[]);await query('DELETE FROM public.facts WHERE fact_id=$1',[terminal]);
 const ambiguous=await put({...c,scope:{...scope,program_id:'other-plan',program_fact_id:'other-version'},approval_ref:'ambiguous'});assert.deepEqual(await list(),[]);await query('DELETE FROM public.facts WHERE fact_id=$1',[ambiguous]);
 await putProgram({...program,fact_id:'successor'},Date.now());assert.deepEqual(await list(),[]);await query("DELETE FROM public.facts WHERE fact_id='successor'");
 await query("UPDATE public.field_season_index_v1 SET status='CLOSED'");assert.deepEqual(await list(),[]);await query("UPDATE public.field_season_index_v1 SET status='PLANNED'");
 // Use the actual existing startup route hook, without any START request or
 // recovery scope supplied by a manager. The signed source service remains
 // a no-operations fixture, not a physical harvest provider.
 const {createRequire}=await import('node:module'),require=createRequire(new URL('../../../apps/server/package.json',import.meta.url)),Fastify=require('fastify');
 const {registerManagerAutonomousProductTrialV1}=await import('../../../apps/server/src/routes/manager_autonomous_product_trial_v1.ts');
 const app=Fastify();t.after(()=>app.close());
 const manager={...field,actor_id:c.actor_id,action:'READ_FIELD_PROGRAM'},credential='TEST_ONLY-recovery-manager-read';
 registerManagerAutonomousProductTrialV1(app,pool,{async authorize(token,f,a){assert.equal(token,credential);assert.equal(f,scope.field_id);assert.equal(a,'READ_FIELD_PROGRAM');return manager;},assertCurrent(a,f,action){assert.deepEqual(a,manager);assert.equal(f,scope.field_id);assert.equal(action,'READ_FIELD_PROGRAM');}},common);
 await app.ready();assert.equal(prepares,1);assert.equal(subscribed,1);
 const response=await app.inject({method:'GET',url:'/api/v1/manager/fields/'+scope.field_id+'/programs/'+scope.program_id+'/autonomous-trial',headers:{authorization:'Bearer '+credential}});
 assert.equal(response.statusCode,200,response.body);assert.equal(response.json().item.state,'RUNNING');
 const newEpoch=await old.readLatest();assert.equal(newEpoch.ordinal,2);assert.equal(newEpoch.approval_ref,c.approval_ref);assert.notEqual(newEpoch.host_epoch_id,old.host_epoch_id);
 assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,event}'='CONSENT'")).rows[0].n,2);
 assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,event}'='CONSENT' AND record_json#>>'{payload,approval_ref}'=$1",[c.approval_ref])).rows[0].n,1);
 assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE record_json#>>'{payload,kind}' IN ('CLAIM','RECEIPT','WORK_CLAIM','WORK_RECEIPT','HARVEST_MODEL_CLAIM','HARVEST_MODEL_EFFECT','HARVEST_OBSERVATION')")).rows[0].n,0);
 console.log('NORMAL_HARVEST_ZERO_WORK_BOOT_RECOVERY',JSON.stringify({test_only:true,original_consents:2,active_original_consents:1,ended_prior_consent_skipped:true,prior_epoch:1,recovered_epoch:newEpoch.ordinal,prepared:prepares,subscribed,modeled_work_count:0,physical_execution:false}));
 await app.close();
});

test('normal sowing-capable customer composition discovers only an exact original retained consent', {skip:!process.env.GEOX_TEST_SOWING_PGLITE_MODULE},async t=>{
 const {PGlite}=await import(process.env.GEOX_TEST_SOWING_PGLITE_MODULE),db=new PGlite();t.after(()=>db.close());
 const {digest}=await import('../../../apps/server/src/domain/field/soil_csv_p2_v1.ts');
 const {createProductHostEpochV1}=await import('../../../apps/server/src/services/manager_autonomous_product_host_epoch_v1.ts');
 const {createIsolatedAutonomousProductJournalV1}=await import('../../../apps/server/src/domain/program/manager_autonomous_native_checkpoint_store_v1.ts');
 const {createManagerAutonomousProductTrialV1}=await import('../../../apps/server/src/services/manager_autonomous_product_trial_v1.ts');
 const {createNativeAutonomousReaderFixture}=await import('../../../apps/server/test/manager_autonomous_native_authority_fixture.mjs');
 await db.exec("CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL); CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text); CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,status text);");
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};let queue=Promise.resolve();const pool={query,connect:async()=>{const prior=queue;let release;queue=new Promise(ok=>release=ok);await prior;return {query,release};}};
 const sowingPolicy={generic_sowing_approval_ref:'TEST_ONLY-sowing-recover',work_limits:[{candidate_id:'SOWING_REFERENCE',kind:'SOWING',quantity_unit:'SEEDS',max_quantity:100000,currency:'EUR',max_cost:500}],max_model_water_m3:0,max_model_operations:0};
 let owner=structuredClone(base),grant={...flags,status:'ACTIVE',action_authority:false,scope:field,actor_id:g.actor_id,owner_ref:g.owner_ref,valid_until_ms:Date.now()+1800000,max_runtime_ms:1800000,interval_ms:5000,...sowingPolicy};
 const c={scope,actor_id:g.actor_id,owner_ref:g.owner_ref,approval_ref:'trial-retained-original',created_at_ms:Date.now()-60000,valid_until_ms:Date.now()+600000,interval_ms:5000,test_only:true,production_hold:true,physical_execution:false,...sowingPolicy};
 const program={fact_id:scope.program_fact_id,occurred_at:new Date(c.created_at_ms).toISOString(),source:'manager/field-program/v1',payload:{...scope,crop_code:'CORN',status:'DRAFT',created_ts:c.created_at_ms,updated_ts:c.created_at_ms,goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'}}};
 await query('INSERT INTO public.field_index_v1 VALUES($1,$2,$3,$4)',Object.values(field));
 await query("INSERT INTO public.field_season_index_v1 VALUES($1,$2,$3,'PLANNED')",[scope.tenant_id,scope.field_id,scope.season_id]);
 const putProgram=async(p,at=Date.parse(p.occurred_at))=>query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',[p.fact_id,new Date(at).toISOString(),p.source,JSON.stringify({type:'field_program_v1',payload:p.payload})]);
 await putProgram(program);
 const put=async(v,event='CONSENT')=>{const body={consent:v,event,reason:event==='TERMINAL'?'AUTHORITY_REVOKED':null},fid='fop_product_trial_'+digest([v.scope,v.approval_ref,event]);await query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',[fid,'fop/autonomous/product-consent/test-only/v1',JSON.stringify({type:'fop_autonomous_product_consent_test_only_v1',payload:{...v.scope,approval_ref:v.approval_ref,event,body,body_sha256:digest(body)}})]);return fid;};
 // A legitimately ended previous consent is still inside its old original
 // time window, but cannot prevent recovery of the sole newer active one.
 const ended={...c,approval_ref:'trial-ended-original',created_at_ms:c.created_at_ms-1000};
 await put(ended);const endedTerminal=await put(ended,'TERMINAL');
 const currentId=await put(c);
 // Original first epoch and checkpoint; this is an isolated journal fixture,
 // not a real device or production authorization. Its old lease is expired.
 const old=createProductHostEpochV1({...flags,source_lane:'SIMULATED_DEV_ONLY',scope,approval_ref:c.approval_ref,actor_id:c.actor_id,valid_until_ms:c.valid_until_ms,lease_duration_ms:3000,pool,clock:()=>c.created_at_ms});
 assert(await old.claim());
 const j=createIsolatedAutonomousProductJournalV1({...flags,source_lane:'SIMULATED_DEV_ONLY',scope,approval_ref:c.approval_ref,actor_id:c.actor_id,valid_until_ms:c.valid_until_ms,pool,clock:()=>c.created_at_ms,scenario_not_before_ms:c.created_at_ms,interval_ms:c.interval_ms,grantCurrent:()=>true,host_epoch:old,require_product_consent_journal:true,...sowingPolicy});
 await j.checkpoint.persist(0,{scope,approval_ref:c.approval_ref,revision:1,source_event_ref:'obs-retained',program_fact_id:scope.program_fact_id,state:'REVIEW_REQUIRED',reason:'HARVEST_REFERENCE_NOT_ESTABLISHED',checked_at_ms:c.created_at_ms,next_check_at_ms:c.created_at_ms+1000,candidate_ids:[],test_only:true,production_hold:true,physical_execution:false,action_authority:false});

 const common=composeLocalCustomerAutonomousTrialV1({customer:profile,pool,readPolicy:()=>owner,genericModelRuntime:{...flags,readGrant:()=>grant,prepareModel(){throw Error('NO_EXECUTION_IN_DISCOVERY_TEST');}}});
 assert.deepEqual(await common.recovery.list(),[{scope,actor_id:c.actor_id}]);
 owner={...owner,status:'REVOKED'};assert.deepEqual(await common.recovery.list(),[]);owner=structuredClone(base);
 await putProgram({...program,fact_id:'successor'},Date.now());assert.deepEqual(await common.recovery.list(),[]);
 await query("DELETE FROM public.facts WHERE fact_id='successor'");
 const second=await put({...c,approval_ref:'ambiguous'});assert.deepEqual(await common.recovery.list(),[]);
 await query('DELETE FROM public.facts WHERE fact_id=$1',[second]);
 assert.deepEqual(await common.recovery.list(),[{scope,actor_id:c.actor_id}]);
 const term=await put(c,'TERMINAL');assert.deepEqual(await common.recovery.list(),[]);
});
