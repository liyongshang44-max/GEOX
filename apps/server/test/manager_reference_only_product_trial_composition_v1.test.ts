import test from 'node:test';
import assert from 'node:assert/strict';
import type {Pool} from 'pg';
import {createManagerReferenceOnlyProductTrialCompositionV1,type ReferenceOnlyFieldAdmissionV1} from '../src/modules/product/manager_reference_only_product_trial_composition_v1.js';
const scope={tenant_id:'tenant',project_id:'project',group_id:'group',field_id:'field',season_id:'fresh-season',program_id:'fresh-plan',program_fact_id:'fresh-fact'};
const now=Date.now();
function fixture(){
 let prepared=0;
 let grant:ReferenceOnlyFieldAdmissionV1|null={purpose:'CURRENT_FIELD_PLAN_REFERENCE_ONLY_TEST_ONLY',status:'ACTIVE',mode:'TEST_ONLY',production_hold:true,physical_execution:false,action_authority:false,scope:{tenant_id:'tenant',project_id:'project',group_id:'group',field_id:'field'},actor_id:'actor',owner_ref:'owner',valid_until_ms:now+60000,max_runtime_ms:30000,interval_ms:1000};
 const config={mode:'TEST_ONLY' as const,isolated_database:true as const,external_sources_disabled:true as const,production_hold:true as const,physical_execution:false as const,pool:{} as Pool,readGrant:()=>grant,clock:()=>now,async prepareReader(){prepared++;throw Error('READER_SENTINEL');}};
 return {config,composition:createManagerReferenceOnlyProductTrialCompositionV1(config),revoke(){grant=null;},prepared:()=>prepared};
}
test('a field-scoped owner grant admits only the exact server-read current native scope, with zero work',()=>{
 const {composition,revoke}=fixture();
 const r=composition.resolve(scope,'actor');assert(r);assert.deepEqual(r.scope,scope);assert.equal(r.reference_only,true);assert.equal(r.max_model_operations,0);assert.equal(r.max_model_water_m3,0);
 assert.equal(composition.resolve({...scope,program_fact_id:'new-native-fact'},'actor')?.scope.program_fact_id,'new-native-fact');
 for(const key of ['tenant_id','project_id','group_id','field_id'] as const)assert.equal(composition.resolve({...scope,[key]:'other'},'actor'),null);
 assert.equal(composition.resolve(scope,'other'),null);revoke();assert.equal(composition.resolve(scope,'actor'),null);
});
test('nonzero or revoked consent fails before obtaining a reader',async()=>{
 const f=fixture(), consent={scope,actor_id:'actor',owner_ref:'owner',approval_ref:'trial',created_at_ms:now,valid_until_ms:now+30000,interval_ms:1000,max_model_water_m3:0,max_model_operations:0,reference_only:true as const,test_only:true as const,production_hold:true as const,physical_execution:false as const};
 await assert.rejects(f.composition.prepare({...consent,max_model_operations:1},()=>true),/REFERENCE_ONLY_CONSENT_DENIED/);
 await assert.rejects(f.composition.prepare({...consent,owner_ref:'untrusted'},()=>true),/REFERENCE_ONLY_CONSENT_DENIED/);
 await assert.rejects(f.composition.prepare(consent,()=>false),/REFERENCE_ONLY_CONSENT_DENIED/);
 assert.equal(f.prepared(),0);
 await assert.rejects(f.composition.prepare(consent,()=>true),/READER_SENTINEL/);
 f.revoke();await assert.rejects(f.composition.prepare(consent,()=>true),/REFERENCE_ONLY_CONSENT_DENIED/);assert.equal(f.prepared(),1);
});

test('continuous reference requires independent matching owner mode and still has no work budget',async()=>{
 const f=fixture();
 const config={...f.config,continuous_reference:true as const};
 const legacyGrant=f.config.readGrant();assert(legacyGrant);
 const invalid=createManagerReferenceOnlyProductTrialCompositionV1(config);
 assert.equal(invalid.resolve(scope,'actor'),null);
 const liveGrant={...legacyGrant,continuous_reference:true as const};
 let readGrant:ReferenceOnlyFieldAdmissionV1|null=liveGrant;
 const c=createManagerReferenceOnlyProductTrialCompositionV1({...config,readGrant:()=>readGrant});
 const r=c.resolve(scope,'actor');assert(r);assert.equal(r.continuous_reference,true);assert.equal(r.max_model_operations,0);assert.equal(r.max_model_water_m3,0);
 const consent={scope,actor_id:'actor',owner_ref:'owner',approval_ref:'trial',created_at_ms:now,valid_until_ms:now+30000,interval_ms:1000,max_model_water_m3:0,max_model_operations:0,reference_only:true as const,continuous_reference:true as const,test_only:true as const,production_hold:true as const,physical_execution:false as const};
 await assert.rejects(c.prepare({...consent,continuous_reference:undefined},()=>true),/REFERENCE_ONLY_CONSENT_DENIED/);
 await assert.rejects(c.prepare({...consent,max_model_water_m3:1},()=>true),/REFERENCE_ONLY_CONSENT_DENIED/);
 readGrant=null;await assert.rejects(c.prepare(consent,()=>true),/REFERENCE_ONLY_CONSENT_DENIED/);
 assert.equal(f.prepared(),0);
});
