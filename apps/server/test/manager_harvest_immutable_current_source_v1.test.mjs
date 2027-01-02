// Independent isolated TEST_ONLY fixture/source content proof. No device
// or normal host; this checks the fresh current authorization boundary.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {buildApprovedAHarvestFixtureModelV1,sealApprovedAHarvestFixtureSourceV1,createManagerLocalApprovedAHarvestFixtureRegistryV1} from './fixtures/manager_registered_a_harvest_model_sources_v1.mjs';
import {createRegisteredAHarvestImmutableSourceProofV1,readRegisteredAHarvestRawModelV1,readRegisteredAIndependentImmaturityV1,deferRegisteredAImmatureHarvestRefreshV1} from '../../../scripts/product/e2e01/manager-local-modeled-harvest-reference.mjs';
import {MANITOBA_GRAIN_HARVEST_SOURCE_DIGEST_V1,MANITOBA_DIRECT_MATURITY_ORIGINAL_SHA256_V1} from '../src/services/manager_simulated_manitoba_harvest_window_v1.ts';

test('identical independently approved A model original reuses only immutable content; every owner, consent and original byte read is current',async()=>{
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
  // Explicit independently scoped sale documents are optional, never
  // automatically inherited from an ordinary harvest/route admission.
  assert.equal(admitted.world.operating_approval_ref,undefined);
  const {content_sha256:oldHash,...original}=independent;
  const operating_documents={semantics:'INDEPENDENT_EXTERNAL_MODELED_VOUCHER_DOCUMENTS_NOT_ACTUAL',costs:[{kind:'COST',source_ref:'independent-dryer',line_ref:'1',item:'modeled drying',occurred_on:'2027-10-01',amount_minor:900,currency:'USD'}],sales:[{kind:'SALE',source_ref:'independent-buyer',line_ref:'1',item:'modeled grain',occurred_on:'2027-10-01',quantity:30,unit:'kg',amount_minor:3000,currency:'USD'}]};
  const completion='TEST_ONLY-A-complete-model',operating='TEST_ONLY-A-independent-voucher';
  let financeOriginal=sealApprovedAHarvestFixtureSourceV1({...original,source_refs:{...original.source_refs,completion_scope:completion,operating},world_model:{...original.world_model,operating_documents,completion_scope:{approval_ref:completion,semantics:'INDEPENDENT_MODEL_GRAIN_CROP_PRESENCE_BY_COMPLETE_STANDING_HARVEST_AND_ROUTE_TEST_ONLY',model_scope:'CURRENT_GRAIN_PRODUCTION_MODEL_ONLY',modeled_crop_presence_before_completion:'ACTIVE_MODELED_GRAIN_CROP',modeled_crop_presence_after_verified_completion:'NO_ACTIVE_MODELED_GRAIN_CROP_REMAINS',coverage:'COMPLETE_MODEL_STANDING_GRAIN_STOCK_NOT_ACTUAL_FIELD_CENSUS'}}});
  const financeRegistry=createManagerLocalApprovedAHarvestFixtureRegistryV1({clock,readProductOwnerAdmission:()=>owner,readIndependentOwnerSource:()=>financeOriginal});
  const finance=financeRegistry.readScopedSourceAdmissions(request);assert(finance);assert.equal(finance.world.operating_approval_ref,operating);
  const financialProof=createRegisteredAHarvestImmutableSourceProofV1({kind:'WORLD',consent,readAdmission:()=>financeRegistry.readScopedSourceAdmissions(request)?.world,readSourceOriginal:financeRegistry.readSourceOriginal,clock});assert(financialProof);assert.equal(financialProof.current(),true);assert.deepEqual(financialProof.initial.m.operating_documents,operating_documents);
  // A separately approved dynamic contract is pinned as original source
  // without inventing the sale quantity before the independent scale reads.
  const {content_sha256:fixedHash,...financeBody}=financeOriginal,{operating_documents:fixedDocs,...worldBody}=financeBody.world_model;
  const dynamicOriginal=sealApprovedAHarvestFixtureSourceV1({...financeBody,world_model:{...worldBody,operating_contract:{semantics:'INDEPENDENT_PREAPPROVED_MODELED_BUYER_CONTRACT_NOT_ACTUAL',buyer_source_ref:'independent-buyer-contract',currency:'USD',price_minor_per_kg:100,sale_start_day:'2027-10-01',sale_end_day:'2027-10-31',costs:fixedDocs.costs}}});
  const dynamicRegistry=createManagerLocalApprovedAHarvestFixtureRegistryV1({clock,readProductOwnerAdmission:()=>owner,readIndependentOwnerSource:()=>dynamicOriginal});
  const dynamicProof=createRegisteredAHarvestImmutableSourceProofV1({kind:'WORLD',consent,readAdmission:()=>dynamicRegistry.readScopedSourceAdmissions(request)?.world,readSourceOriginal:dynamicRegistry.readSourceOriginal,clock});assert(dynamicProof);assert.equal(dynamicProof.current(),true);assert.equal(dynamicProof.initial.m.operating_contract.price_minor_per_kg,100);assert.equal(dynamicProof.initial.m.operating_documents,undefined);
  const {content_sha256:fh,...fb}=financeOriginal;financeOriginal=sealApprovedAHarvestFixtureSourceV1({...fb,source_refs:{...fb.source_refs,operating:fb.source_refs.route}});
  assert.equal(financeRegistry.readScopedSourceAdmissions(request),null);assert.equal(financialProof.current(),false);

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
  const flag={test_only:true,production_hold:true,action_authority:false,physical_execution:false,formal_eligible:false},anchor={scope:consent.scope,consent_ref:consent.approval_ref,...flag};
  const thermalBody={anchor,source_context_sha256:digest(anchor),identity,source_semantics:'INDEPENDENT_POST_SETTLEMENT_MODELED_ENVIRONMENT_NOT_ACTUAL_WEATHER',source_lane:'SIMULATED_DEV_ONLY',logical_as_of:'2027-07-01T12:00:00.000Z',valid_until_ms:until,...flag};
  const sealThermal=b=>({...b,content_sha256:digest(b)});
  let thermal=sealThermal(thermalBody),thermalCurrent=true,thermalReads=0,host=true,assertCalls=0;
  const read=(freshThermalSnapshot)=>readRegisteredAIndependentImmaturityV1({consent,identity,rawProof:proof,freshThermalSnapshot,settledThermalSource:{readCurrentSettledThermalHistory:async()=>{thermalReads++;return thermal;},assertCurrentSettledThermalHistory:t=>{assertCalls++;return thermalCurrent&&t===thermal;}},current:()=>host,clock});
  assert.equal(await read(),true);assert.equal(thermalReads,1);assert.equal(assertCalls,2);
  const sameTick=thermal,priorReads=thermalReads;
  assert.equal(await read(sameTick),true);assert.equal(thermalReads,priorReads,'same current host tick avoids an independent duplicate thermal read');
  thermal=sealThermal({...thermalBody,logical_as_of:'2027-09-26T12:00:00.000Z'});
  assert.equal(await read(sameTick),false,'old tick cannot suppress changed maturity');
  assert.equal(thermalReads,priorReads+1,'changed tick must fall through to fresh source');
  thermal=sameTick;

  // A second fresh check, no prior negative retained across advancing stage.
  thermal=sealThermal({...thermalBody,logical_as_of:'2027-09-26T12:00:00.000Z'});assert.equal(await read(),false);
  thermal=sealThermal({...thermalBody,logical_as_of:'2027-10-15T12:00:00.000Z'});assert.equal(await read(),false); // no approved day
  thermal=sealThermal(thermalBody);thermalCurrent=false;assert.equal(await read(),false);thermalCurrent=true;
  thermal=sealThermal({...thermalBody,valid_until_ms:now});assert.equal(await read(),false);
  thermal=sealThermal({...thermalBody,identity:{...identity,cultivar_id:'foreign'}});assert.equal(await read(),false);
  thermal=sealThermal({...thermalBody,anchor:{...anchor,consent_ref:'foreign'}});assert.equal(await read(),false);
  thermal={...sealThermal(thermalBody),logical_as_of:'2027-07-02T12:00:00.000Z'};assert.equal(await read(),false);
  thermal=sealThermal(thermalBody);owner.status='REVOKED';assert.equal(await read(),false);owner=structuredClone(ownerInitial);
  host=false;assert.equal(await read(),false);host=true;tamperBytes=true;assert.equal(await read(),false);tamperBytes=false;
  if(process.env.GEOX_I1_REAL_CONNECTION_FILE){
   const {openManagerLocalIsolatedI1DatabaseV1}=await import('../../../scripts/product/e2e01/manager-local-isolated-i1-database.mjs');
   const db=await openManagerLocalIsolatedI1DatabaseV1({connectionFile:process.env.GEOX_I1_REAL_CONNECTION_FILE});
   try{
    // Existing original immutable negative proof and actual native read-only
    // database. The records below are intentionally isolated presence
    // probes, not valid model claims/effects or simulated harvest outcomes.
    host=true;thermal=sealThermal(thermalBody);thermalCurrent=true;tamperBytes=false;
    let queried=0,negativeReads=0;
    const reader={query:async(...a)=>{queried++;return db.readerPool.query(...a);}};
    const request={db:reader,consent:{...consent,...flag},current:()=>host,readIndependentImmaturity:async()=>{negativeReads++;return read();}};
    const probe=async(kind,sc,ref)=>db.pool.query('INSERT INTO public.facts VALUES($1,clock_timestamp(),$2,$3::jsonb)',[ref,'fop/autonomous/product-model/test-only/v1',JSON.stringify({type:'fop_autonomous_product_model_test_only_v1',payload:{...sc,approval_ref:'isolated-probe-original-consent',kind}})]);
    const start=performance.now();
    assert.equal(await deferRegisteredAImmatureHarvestRefreshV1(request),true);assert.equal(queried,2);assert.equal(negativeReads,1);
    await probe('HARVEST_MODEL_CLAIM',{...consent.scope,field_id:'another-field'},'foreign-harvest-probe');
    assert.equal(await deferRegisteredAImmatureHarvestRefreshV1(request),true);
    // Preserve append-only roles. Distinct probe scopes are used for the
    // retained marker cases; no test deletes or rewrites journal rows.
    for(const kind of ['HARVEST_MODEL_CLAIM','HARVEST_MODEL_EFFECT','HARVEST_OBSERVATION']){
     const sc={...consent.scope,program_fact_id:'scope-for-'+kind};
     await probe(kind,sc,'prior-probe-'+kind);const n=negativeReads;
     assert.equal(await deferRegisteredAImmatureHarvestRefreshV1({...request,consent:{...request.consent,scope:sc}}),false,kind);assert.equal(negativeReads,n);
    }
    for(const x of [sealThermal({...thermalBody,logical_as_of:'2027-09-26T12:00:00.000Z'}),sealThermal({...thermalBody,valid_until_ms:now}),sealThermal({...thermalBody,identity:{...identity,cultivar_id:'foreign'}})]){
     thermal=x;assert.equal(await deferRegisteredAImmatureHarvestRefreshV1(request),false);
    }
    thermal=sealThermal(thermalBody);assert.equal(await deferRegisteredAImmatureHarvestRefreshV1({...request,readIndependentImmaturity:async()=>{host=false;return true;}}),false);host=true;
    assert.equal(await deferRegisteredAImmatureHarvestRefreshV1({...request,db:{query:()=>{throw Error('unavailable');}}}),false);
    assert.equal(await deferRegisteredAImmatureHarvestRefreshV1(request),true);
    // Original scoped marker arrives while negative science is running.
    assert.equal(await deferRegisteredAImmatureHarvestRefreshV1({...request,readIndependentImmaturity:async()=>{assert.equal(await read(),true);await probe('HARVEST_MODEL_CLAIM',consent.scope,'concurrent-harvest-probe');return true;}}),false);
    assert.equal(await deferRegisteredAImmatureHarvestRefreshV1(request),false,'same-scope original unknown claim remains visible on another invocation');
    console.log('A_IMMATURE_PRODUCER_DEFER_REAL_PG',JSON.stringify({guarded_negative_source:true,scoped_absence_reads:2,prior_claim_effect_observation_preserved:true,concurrent_claim_preserved:true,foreign_probe_ignored:true,mature_unknown_changed_revoked_not_deferred:true,actual_harvest:false,elapsed_ms:performance.now()-start}));
   }finally{await db.close();}
  }
  console.log('A_NEW_QUALIFICATION_IMMATURE_ONLY',{immature:true,mature_unknown_stale_wrong_scope_revoked_changed_bytes_fall_through:true,thermalReads,explicit_synthetic_thermal_test_seam:true});
  console.log('A_IMMUTABLE_CONTENT_CURRENT_RECHECK',{days:144,current_checks:5,owner_reads_each_invocation:true,original_bytes_each_invocation:true,wrong_scope_reseal_bytes_expiry_revocation:'DENIED',test_only:true});
 }finally{if(previous===undefined)delete process.env.MCFT_I1_TEST_ONLY;else process.env.MCFT_I1_TEST_ONLY=previous;}
});
