import test from 'node:test';
import assert from 'node:assert/strict';
import {customerWorkspaceProfile} from './contract.mjs';
import {composeLocalCustomerAutonomousTrialV1} from './manager-local-customer-host.mjs';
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
