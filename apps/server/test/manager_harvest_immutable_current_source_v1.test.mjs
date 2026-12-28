// Independent isolated TEST_ONLY fixture/source content proof. No device
// or normal host; this checks the fresh current authorization boundary.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {buildApprovedAHarvestFixtureModelV1,sealApprovedAHarvestFixtureSourceV1,createManagerLocalApprovedAHarvestFixtureRegistryV1} from './fixtures/manager_registered_a_harvest_model_sources_v1.mjs';
import {createRegisteredAHarvestImmutableSourceProofV1,readRegisteredAHarvestRawModelV1} from '../../../scripts/product/e2e01/manager-local-modeled-harvest-reference.mjs';
import {MANITOBA_GRAIN_HARVEST_SOURCE_DIGEST_V1,MANITOBA_DIRECT_MATURITY_ORIGINAL_SHA256_V1} from '../src/services/manager_simulated_manitoba_harvest_window_v1.ts';

test('identical independently approved A model original reuses only immutable content; every owner, consent and original byte read is current',()=>{
 const previous=process.env.MCFT_I1_TEST_ONLY;process.env.MCFT_I1_TEST_ONLY='1';
 try{
  let now=Date.now();const initialNow=now,until=now+4*3600000,clock=()=>now,scope={tenant_id:'A-fixture-tenant',project_id:'A-fixture-project',group_id:'A-fixture-group',field_id:'A-fixture-field'},profile={scope,field_id:scope.field_id,subject:'A-ordinary-manager'},actor_id='fdw_'+profile.subject;
  const geometry={type:'Polygon',coordinates:[[[-97.2,49.9],[-97.1,49.9],[-97.1,50],[-97.2,49.9]]]},devices=Object.fromEntries(['kernel','phenology','access','weather','equipment','risk','calibration','transport','reception','drying','storage'].map(k=>[k,'TEST_ONLY-A-harvest-'+k]));
  const policy_refs={generic_capability_set_approval_ref:'TEST_ONLY-A-capability-set',generic_harvest_approval_ref:'TEST_ONLY-A-harvest-work',generic_harvest_observation_approval_ref:'TEST_ONLY-A-harvest-observation',generic_harvest_world_ref:'TEST_ONLY-A-harvest-world'};
  const ownerInitial={approval_ref:'TEST_ONLY-A-independent-owner',subject:profile.subject,status:'ACTIVE',expires_at:new Date(until).toISOString(),modeled_work:{...policy_refs},common_device_installation:{partitions:[{kind:'HARVEST_A',source_approval_ref:'TEST_ONLY-A-native-install-source',device_ids:Object.values(devices)}]}};
  let owner=structuredClone(ownerInitial),independent=sealApprovedAHarvestFixtureSourceV1({scope,actor_id,subject:profile.subject,owner_ref:owner.approval_ref,approved_at_ms:now-1000,valid_until_ms:until,region:'CA-MB',crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:'independent-model-A-CHU',seed_label_sha256:'a'.repeat(64),geometry,season_start:'2027-05-01',season_end:'2027-10-31',devices,policy_refs,source_refs:{raw_owner:'TEST_ONLY-A-raw-owner',raw:'TEST_ONLY-A-raw',method:'TEST_ONLY-A-method',review:'TEST_ONLY-A-review',world_owner:'TEST_ONLY-A-world-owner',route:'TEST_ONLY-A-route-source'},source_digest:MANITOBA_GRAIN_HARVEST_SOURCE_DIGEST_V1,direct_maturity_source_sha256:MANITOBA_DIRECT_MATURITY_ORIGINAL_SHA256_V1,max_age_ms:300000,...buildApprovedAHarvestFixtureModelV1({devices,start:'2027-05-11',end:'2027-10-01'})});
  const independentPin=structuredClone(independent);
  let ownerReads=0,sourceReads=0,admissionReads=0,byteReads=0;
  const registry=createManagerLocalApprovedAHarvestFixtureRegistryV1({clock,readProductOwnerAdmission:()=>{ownerReads++;return owner;},readIndependentOwnerSource:()=>{sourceReads++;return independent;}});
  const consent={scope:{...scope,season_id:'actual-saved-season',program_id:'actual-saved-program',program_fact_id:'actual-saved-program-fact'},approval_ref:'actual-saved-consent',actor_id,owner_ref:owner.approval_ref,valid_until_ms:until,...policy_refs};
  const identity={scope:{...scope,season_id:consent.scope.season_id,program_id:consent.scope.program_id},program_fact_id:consent.scope.program_fact_id,boundary_version:String(now-1000),boundary_sha256:digest({geometry,updated_ts_ms:String(now-1000)}),region:'CA-MB',crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:independent.cultivar_id,seed_label_sha256:independent.seed_label_sha256,season_start:independent.season_start,season_end:independent.season_end};
  const request={profile,policy:owner.modeled_work,consent,identity};
  const admitted=registry.readScopedSourceAdmissions(request);assert(admitted);
  const rawOriginal=registry.readSourceOriginal(admitted.raw.source_original_sha256);assert(rawOriginal);
  assert.equal(createHash('sha256').update(rawOriginal).digest('hex'),admitted.raw.source_original_sha256);
  assert.equal(digest(registry.readScopedSourceAdmissions(request)),digest(admitted));
  const returned=registry.readScopedSourceAdmissions(request);returned.raw.approval_ref='changed-returned-copy';
  assert.equal(digest(registry.readScopedSourceAdmissions(request)),digest(admitted));
  const returnedBytes=registry.readSourceOriginal(admitted.raw.source_original_sha256);returnedBytes[0]^=1;
  assert.deepEqual(registry.readSourceOriginal(admitted.raw.source_original_sha256),rawOriginal);
  let tamperBytes=false,tamperAdmission=false;
  const readAdmission=()=>{admissionReads++;const a=registry.readScopedSourceAdmissions(request)?.raw;if(!a)return null;if(tamperAdmission){const {content_sha256,...body}=a;body.review_approval_ref='different-independently-unapproved-ref';return {...body,content_sha256:digest(body)};}return a;};
  const readSourceOriginal=h=>{byteReads++;const bytes=registry.readSourceOriginal(h);if(bytes&&tamperBytes)bytes[0]^=1;return bytes;};
  const proof=createRegisteredAHarvestImmutableSourceProofV1({kind:'RAW',consent,readAdmission,readSourceOriginal,clock});
  assert(proof);assert.equal(proof.initial.m.observations.length,144);
  assert.throws(()=>{proof.initial.m.observations[0].role_values.kernel[0]=99;},TypeError);
  const before=[ownerReads,sourceReads,admissionReads,byteReads];
  for(let i=0;i<5;i++)assert.equal(proof.current(),true);
  assert.equal(admissionReads-before[2],5);assert.equal(byteReads-before[3],5);assert(ownerReads>before[0]&&sourceReads>before[1]);
  // Fresh byte mutation and even a correctly resealed different admission
  // may not inherit previous verification.
  tamperBytes=true;assert.equal(proof.current(),false);tamperBytes=false;
  tamperAdmission=true;assert.equal(proof.current(),false);tamperAdmission=false;
  assert.equal(registry.readScopedSourceAdmissions({...request,identity:{...identity,seed_label_sha256:'b'.repeat(64)}}),null);
  assert.equal(registry.readScopedSourceAdmissions({...request,identity:{...identity,boundary_sha256:'b'.repeat(64)}}),null);
  assert.equal(registry.readScopedSourceAdmissions({...request,consent:{...consent,scope:{...consent.scope,field_id:'foreign'}}}),null);
  const oldExpiry=consent.valid_until_ms;consent.valid_until_ms=now-1;assert.equal(proof.current(),false);consent.valid_until_ms=oldExpiry;
  owner.status='REVOKED';assert.equal(proof.current(),false);assert.equal(registry.readSourceOriginal(admitted.raw.source_original_sha256),null);owner=structuredClone(ownerInitial);
  // The initial upstream object can be mutated/resealed in place; the
  // private verified clone must still remember exact original content.
  independent.raw_observations[0].role_values.kernel[0]+=1;
  const {content_sha256,...changed}=independent;independent.content_sha256=digest(changed);
  assert.equal(registry.supportsIndependentSourcePolicy({profile,policy:owner.modeled_work}),false);assert.equal(proof.current(),false);
  independent=structuredClone(independentPin);
  owner.common_device_installation.partitions[0].device_ids[0]='TEST_ONLY-foreign-device';assert.equal(proof.current(),false);owner=structuredClone(ownerInitial);
  now=until;assert.equal(proof.current(),false);assert.equal(registry.readSourceOriginal(admitted.raw.source_original_sha256),null);now=initialNow;
  // The full ordinary source validator and optimized content proof have
  // identical admitted original semantics, but only the latter reuses
  // immutable parsed content (not permissions).
  assert.deepEqual(readRegisteredAHarvestRawModelV1({consent,readRawAdmission:readAdmission,readSourceOriginal,clock}),proof.initial);
  console.log('A_IMMUTABLE_CONTENT_CURRENT_RECHECK',{days:144,current_checks:5,owner_reads_each_invocation:true,original_bytes_each_invocation:true,wrong_scope_reseal_bytes_expiry_revocation:'DENIED',test_only:true});
 }finally{if(previous===undefined)delete process.env.MCFT_I1_TEST_ONLY;else process.env.MCFT_I1_TEST_ONLY=previous;}
});
