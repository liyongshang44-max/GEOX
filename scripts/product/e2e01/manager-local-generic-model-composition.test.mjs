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
