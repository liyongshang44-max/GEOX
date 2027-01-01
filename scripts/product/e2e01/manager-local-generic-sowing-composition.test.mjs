import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';import {join} from 'node:path';import {tmpdir} from 'node:os';
import {customerWorkspaceProfile} from './contract.mjs';
import {composeLocalCustomerAutonomousTrialV1,validLocalGenericSowingPolicyV1,currentLocalComposedModelGrantV1} from './manager-local-customer-host.mjs';
import {readIsolatedManagerAdmissionV1} from './manager-local-isolated-infrastructure.mjs';
import {createHash} from 'node:crypto';
import {prepareManagerLocalIsolatedSowingWorkV1,createManagerLocalRegisteredSowingProviderV1,readCurrentRegisteredSowingDevicesV1,combinedNativeBandSeedResourceIdentityV1,refreshCurrentSowingLaneNotificationsV1,refreshCurrentSowingObservationNotificationV1,createLocalSowingWorkJournalReadV1} from './manager-local-isolated-sowing-work.mjs';
const now=Date.now(),expiry=new Date(now+1800000).toISOString(),subject='33333333-3333-3333-3333-333333333333';
const owner={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'TEST_ONLY generic sowing',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'TEST_ONLY-owner',expires_at:expiry,field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_RESOURCES','WRITE_FIELD_PROGRAM']};
const profile=customerWorkspaceProfile(owner,subject),field={...profile.scope,field_id:profile.field_id},scope={...field,season_id:'saved-season',program_id:'saved-plan',program_fact_id:'saved-actual-plan-fact'};
const flags={mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false};
const policy={generic_sowing_approval_ref:'TEST_ONLY-independent-sowing',work_limits:[{candidate_id:'SOWING_REFERENCE',kind:'SOWING',quantity_unit:'SEEDS',max_quantity:100000,currency:'EUR',max_cost:20000}],max_model_water_m3:0,max_model_operations:0};
const admission={schema:'geox.manager.local-isolated-autonomy.v1',...flags,status:'ACTIVE',approval_ref:owner.approval_ref,expires_at:expiry,max_runtime_ms:1800000,farm_name:owner.farm_name,reference_only:false,simulated_weather:false,modeled_work:policy};
test('normal owner parser admits only separately bounded generic whole-seed work and no opaque source/device config',async t=>{
 const d=await mkdtemp(join(tmpdir(),'geox-sowing-policy-'));t.after(()=>rm(d,{recursive:true,force:true}));const path=join(d,'owner.json'),write=a=>writeFile(path,JSON.stringify(a),{mode:0o600});
 await write(admission);assert.deepEqual(readIsolatedManagerAdmissionV1(path).a.modeled_work,policy);
 for(const bad of [{generic_sowing_approval_ref:owner.approval_ref},{generic_model_approval_ref:'TEST_ONLY-water'},{generic_harvest_approval_ref:'TEST_ONLY-harvest'},{scenario_calendar:{}},{max_model_water_m3:1},{max_model_operations:1},{source:{}},{devices:{}},{work_limits:[{...policy.work_limits[0],max_quantity:1.5}]},{work_limits:[...policy.work_limits,{...policy.work_limits[0],kind:'BASE_FERTILIZATION'}]}]){
  await write({...admission,modeled_work:{...policy,...bad}});assert.throws(()=>readIsolatedManagerAdmissionV1(path),/ADMISSION_REQUIRED|ADMISSION_DENIED/);
 }
 await write({...admission,sowing_devices:{}});assert.throws(()=>readIsolatedManagerAdmissionV1(path),/ADMISSION_DENIED/);
 const absent=await prepareManagerLocalIsolatedSowingWorkV1({infrastructure:{},profile,readPolicy:()=>owner,readAdmission:()=>admission});assert.equal(absent.genericModelRuntime.readGrant(),null);assert.equal(absent.additionalAllowed('POST','/api/v1/manager/fields/'+profile.field_id+'/resources/device-connections/batch'),false);
});
test('same common trial resolver preserves exact independently scoped generic sowing cap and refuses mixed or foreign consent',async()=>{
 let grant={...flags,...policy,scope:field,actor_id:'fdw_'+subject,owner_ref:owner.approval_ref,valid_until_ms:now+1800000,max_runtime_ms:1800000,interval_ms:5000,status:'ACTIVE',action_authority:false};
 const runtime={...flags,readGrant:()=>grant,async prepareModel(c,current){assert(current());return {reader:{planning:{}},fieldWork:{},close(){}};}};
 const trial=composeLocalCustomerAutonomousTrialV1({customer:profile,pool:{},readPolicy:()=>owner,genericModelRuntime:runtime});
 assert(validLocalGenericSowingPolicyV1(grant,owner.approval_ref));assert.equal(trial.resolve({...scope,field_id:'foreign'},grant.actor_id),null);assert.equal(trial.resolve(scope,'foreign'),null);
 const exact=trial.resolve(scope,grant.actor_id);assert.deepEqual(exact.work_limits,policy.work_limits);assert.equal(exact.max_model_water_m3,0);assert.equal(exact.generic_sowing_approval_ref,policy.generic_sowing_approval_ref);
 const c={scope,actor_id:grant.actor_id,owner_ref:owner.approval_ref,approval_ref:'trial-exact',created_at_ms:now,valid_until_ms:now+1200000,interval_ms:5000,...policy,test_only:true,production_hold:true,physical_execution:false};
 for(const bad of [{work_limits:[{...policy.work_limits[0],max_quantity:100001}]},{generic_model_approval_ref:'TEST_ONLY-water'},{generic_harvest_approval_ref:'TEST_ONLY-harvest'},{scenario_calendar:{}},{preseason_work_approval_ref:'TEST_ONLY-preseason'},{physical_execution:true}])await assert.rejects(()=>trial.prepare({...c,...bad},()=>true),/CONSENT_DENIED/);
 await (await trial.prepare(c,()=>true)).close();grant={...grant,work_limits:[{...policy.work_limits[0],max_quantity:99999}]};await assert.rejects(()=>trial.prepare(c,()=>true),/CONSENT_DENIED/);
});

test('trusted seeder registration requires distinct source approvals, same independently retained lot and different model original bytes',()=>{
 const bytes=Buffer.from('TEST_ONLY independent modeled machine resource'),originalHash=createHash('sha256').update(bytes).digest('hex');
 const source={source_approval_refs:['TEST_ONLY-reference','TEST_ONLY-region','TEST_ONLY-lot','TEST_ONLY-temp','TEST_ONLY-calendar'],lot_code:'TEST_ONLY-lot-code',seed_label_sha256:'a'.repeat(64)};
 let devices={purpose:'FIELD_SIMULATED_SOWING_DEVICE_TEST_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-device',installation_approval_ref:'TEST_ONLY-install',resource_approval_ref:'TEST_ONLY-stock',source_approval_ref:'TEST_ONLY-device-model',valid_until_ms:now+1200000,seed_drill_id:'TEST_ONLY-seeder',
  seed:{lot_code:source.lot_code,initial_stock:150000,ready:true,unit_price:.2,currency:'EUR',throughput_seeds_per_h:400000,duration_ms:300000,max_age_ms:500000,minimum_device_run_ms:100,source_original_sha256:originalHash}};
 let original=bytes,sourceLive=source,originalReads=0;
 const referenceProvider={...flags,source_lane:'SIMULATED_DEV_ONLY',modeledGrantCurrent:()=>true,readIndependentModeledSourceIdentity:()=>sourceLive,prepareModeledSources(){throw Error('no actual execution in source registration')}}
 const provider=createManagerLocalRegisteredSowingProviderV1({referenceProvider,readIndependentSowingDevices:()=>devices,readRetainedDeviceModelOriginal:()=>{originalReads++;return original;}});
 assert(provider.grantCurrent(admission));const exact=structuredClone(devices);originalReads=0;assert.deepEqual(readCurrentRegisteredSowingDevicesV1(provider,admission),exact);assert.equal(originalReads,1);assert.equal(readCurrentRegisteredSowingDevicesV1({...provider,grantCurrent:()=>false},admission),null);assert.equal(originalReads,2);
 for(const bad of [{source_approval_ref:source.source_approval_refs[0]},{installation_approval_ref:source.source_approval_refs[2]},{seed:{...exact.seed,lot_code:'foreign-lot'}},{seed:{...exact.seed,source_original_sha256:source.seed_label_sha256}}]){devices={...exact,...bad};assert.equal(provider.grantCurrent(admission),false);}
 devices=exact;original=Buffer.from('tampered');assert.equal(provider.grantCurrent(admission),false);original=bytes;assert(readCurrentRegisteredSowingDevicesV1(provider,admission));sourceLive=null;assert.equal(provider.grantCurrent(admission),false);assert.equal(readCurrentRegisteredSowingDevicesV1(provider,admission),null);
});

test('same native retained sources keep composite identity through wall-clock window clipping, changed material or raw source changes identity',()=>{
 const part=(candidate_id,resource_ref,quantity_unit,available_quantity,source_ref)=>({source_ref,observed_at_ms:100,valid_until_ms:10000,rows:[{candidate_id,resource_ref,quantity_unit,available_quantity,duration_ms:1000,simulated_flow_m3_h:null,windows:[{start_ms:200,end_ms:9000}]}]});
 const parts=[part('N_BASE_REFERENCE','n-stock','KG_PRODUCT',150,'native-n-source'),part('SOWING_REFERENCE','seed-stock','SEEDS',150000,'native-seed-source')],later=structuredClone(parts);
 later[0].rows[0].windows[0].start_ms=250;later[1].rows[0].windows[0].start_ms=270;
 assert.equal(combinedNativeBandSeedResourceIdentityV1(parts),combinedNativeBandSeedResourceIdentityV1(later.reverse()));
 for(const change of [x=>x[0].source_ref='different-raw-source',x=>x[0].rows[0].available_quantity-=1,x=>x[0].rows[0].resource_ref='other-stock',x=>x[0].valid_until_ms-=1000]){const changed=structuredClone(parts);change(changed);assert.notEqual(combinedNativeBandSeedResourceIdentityV1(parts),combinedNativeBandSeedResourceIdentityV1(changed));}
});

test('normal no-water joint policy admits only same set independent N, sowing and synchronized P caps, never standalone P or foreign policy',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'geox-joint-policy-'));t.after(()=>rm(dir,{recursive:true,force:true}));const path=join(dir,'owner.json'),write=a=>writeFile(path,JSON.stringify(a),{mode:0o600});
 const q={...policy,generic_capability_set_approval_ref:'TEST_ONLY-joint-caps',generic_capability_kinds:['SOWING','SPRING_BAND_N','P_SIDE_BAND_SYNC'],generic_spring_band_n_approval_ref:'TEST_ONLY-n-work',generic_joint_side_band_p_approval_ref:'TEST_ONLY-p-joint-work',work_limits:[...policy.work_limits,{candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:150,currency:'EUR',max_cost:500},{candidate_id:'P_BASE_REFERENCE',kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:100,currency:'EUR',max_cost:500}]};
 await write({...admission,modeled_work:q});assert.deepEqual(readIsolatedManagerAdmissionV1(path).a.modeled_work,q);
 for(const bad of [{generic_joint_side_band_p_approval_ref:q.generic_spring_band_n_approval_ref},{generic_joint_side_band_p_approval_ref:owner.approval_ref},{generic_joint_side_band_p_approval_ref:undefined},{generic_capability_kinds:['SOWING','P_SIDE_BAND_SYNC']},{generic_capability_kinds:['SOWING','SPRING_BAND_N','P_SIDE_BAND_SYNC','IRRIGATION']},{work_limits:q.work_limits.filter(z=>z.candidate_id!=='N_BASE_REFERENCE')},{work_limits:q.work_limits.filter(z=>z.candidate_id!=='P_BASE_REFERENCE')},{max_model_water_m3:1},{generic_model_approval_ref:'TEST_ONLY-water'}]){await write({...admission,modeled_work:{...q,...bad}});assert.throws(()=>readIsolatedManagerAdmissionV1(path),/ADMISSION_REQUIRED|ADMISSION_DENIED/);}
 const absent=await prepareManagerLocalIsolatedSowingWorkV1({infrastructure:{},profile,readPolicy:()=>owner,readAdmission:()=>({...admission,modeled_work:q})});assert.equal(absent.genericModelRuntime.readGrant(),null);
 assert(validLocalGenericSowingPolicyV1(q,owner.approval_ref));assert(validLocalGenericSowingPolicyV1(policy,owner.approval_ref));
});

test('same normal owner admits exact independently scoped sowing/water/harvest set, without per-phase source data or physical authority',async t=>{
 const d=await mkdtemp(join(tmpdir(),'geox-common-set-'));t.after(()=>rm(d,{recursive:true,force:true}));const path=join(d,'owner.json'),write=a=>writeFile(path,JSON.stringify(a),{mode:0o600});
 const p={...policy,generic_capability_set_approval_ref:'TEST_ONLY-common-set',generic_capability_kinds:['SOWING','SPRING_BAND_N','P_SIDE_BAND_SYNC','IRRIGATION','HARVEST'],generic_spring_band_n_approval_ref:'TEST_ONLY-independent-n',generic_joint_side_band_p_approval_ref:'TEST_ONLY-independent-p',generic_model_approval_ref:'TEST_ONLY-independent-water',generic_model_allowed_kinds:['IRRIGATION'],generic_model_max_cost:100,generic_model_currency:'EUR',max_model_water_m3:100,max_model_operations:3,generic_harvest_approval_ref:'TEST_ONLY-independent-harvest',generic_harvest_observation_approval_ref:'TEST_ONLY-independent-harvest-observe',generic_harvest_world_ref:'TEST_ONLY-independent-harvest-world',generic_harvest_max_operations:3,generic_harvest_max_total_kg:10000,generic_harvest_cost_semantics:'UNKNOWN_TEST_ONLY_NO_FINANCIAL_AUTHORITY',harvest_observation_limit:3,harvest_crop_code:'CORN',generic_model_combination_approval_ref:'TEST_ONLY-independent-partition',generic_model_combination_resource_policy:'SERIAL_EXACT_CURRENT_RESOURCE_PARTITION_TEST_ONLY',work_limits:[...policy.work_limits,{candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:120,max_cost:500,currency:'EUR'},{candidate_id:'P_BASE_REFERENCE',kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:100,max_cost:500,currency:'EUR'}]};
 await write({...admission,modeled_work:p});assert.deepEqual(readIsolatedManagerAdmissionV1(path).a.modeled_work,p);
 // A capability set does not assert that N is scientifically required.
 const jointOnly={...policy,generic_capability_set_approval_ref:p.generic_capability_set_approval_ref,generic_capability_kinds:['SOWING','P_SIDE_BAND_SYNC'],generic_joint_side_band_p_approval_ref:p.generic_joint_side_band_p_approval_ref,work_limits:[policy.work_limits[0],p.work_limits[2]]};
 await write({...admission,modeled_work:jointOnly});assert.deepEqual(readIsolatedManagerAdmissionV1(path).a.modeled_work,jointOnly);
 await write({...admission,modeled_work:{...jointOnly,generic_capability_kinds:['SOWING','P_SIDE_BAND_SYNC','SPRING_BAND_N']}});assert.throws(()=>readIsolatedManagerAdmissionV1(path),/ADMISSION_REQUIRED|ADMISSION_DENIED/);

 const badCases=[{generic_model_combination_approval_ref:undefined},{generic_model_combination_resource_policy:'UNKNOWN'},{generic_model_combination_approval_ref:p.generic_harvest_approval_ref},{generic_harvest_world_ref:owner.approval_ref},{generic_capability_set_approval_ref:undefined},{generic_capability_kinds:['SOWING','HARVEST']},{generic_spring_band_n_approval_ref:undefined},{max_model_operations:0},{max_model_water_m3:0},{source:{}},{science:{}},{devices:{}},{scenario_calendar:{}},{generic_harvest_max_operations:17}];
 for(const bad of badCases){await write({...admission,modeled_work:{...p,...bad}});assert.throws(()=>readIsolatedManagerAdmissionV1(path),/ADMISSION_REQUIRED|ADMISSION_DENIED/);}
 let g={...flags,...p,scope:field,actor_id:'fdw_'+subject,owner_ref:owner.approval_ref,valid_until_ms:now+1800000,max_runtime_ms:1800000,interval_ms:5000,status:'ACTIVE',action_authority:false};
 const runtime={...flags,readGrant:()=>g,async prepareModel(){throw Error('NO_TEST_PROVIDER_DISPATCH');}},trial=composeLocalCustomerAutonomousTrialV1({customer:profile,pool:{},readPolicy:()=>owner,genericModelRuntime:runtime});
 const accepted=trial.resolve(scope,g.actor_id);assert(accepted);assert.equal(accepted.generic_model_combination_approval_ref,p.generic_model_combination_approval_ref);assert.equal(accepted.generic_harvest_world_ref,p.generic_harvest_world_ref);assert.equal(accepted.max_model_operations,p.max_model_operations);assert.deepEqual(accepted.generic_capability_kinds,p.generic_capability_kinds);assert.equal(accepted.physical_execution,false);
 assert.equal(trial.resolve({...scope,field_id:'foreign'},g.actor_id),null);g={...g,generic_harvest_observation_approval_ref:p.generic_model_approval_ref};assert.equal(trial.resolve(scope,g.actor_id),null);
});

test('notification uses the existing refresh proof without a second read or invented stock',async()=>{
 const actions=[],n={capability:{fact_id:'n-original'}},p={capability:{fact_id:'p-original'}};
 const asset=(kind,x)=>({async refreshResourceState(){actions.push(kind+'-actual-proof');return x;},readCurrentBandSourceEvidence(){throw Error('redundant native proof read');}});
 const r=await refreshCurrentSowingLaneNotificationsV1({band:asset('n',n),pAsset:asset('p',p),refreshBandAdmission:async()=>actions.push('n-admission'),refreshP:async()=>actions.push('p-admission')});
 assert.deepEqual(actions,['n-admission','n-actual-proof','p-admission','p-actual-proof']);assert.equal(r.bandStock,n);assert.equal(r.pStock,p);
 assert.deepEqual(await refreshCurrentSowingLaneNotificationsV1({band:asset('empty',null),refreshBandAdmission:async()=>{}}),{bandStock:null,pStock:null});
});

test('normal source notification rejects a superseded observation and wakes the latest exact current source on the next pass',async()=>{
 let ref='original-n-observation',live=true,stock=true,change=null,notified=[],last=null,passes=0,pProof='p-proof';
 const source={latestObservationRef:()=>ref};
 const asset={async refreshResourceState(){return stock?{capability:{fact_id:'seed-proof'}}:null;}};
 const band={async refreshResourceState(){return stock?{capability:{fact_id:'n-proof'}}:null;}};
 const pAsset={async refreshResourceState(){return stock?{capability:{fact_id:pProof}}:null;}};
 const run=async()=>{passes++;const next=await refreshCurrentSowingObservationNotificationV1({source,asset,band,pAsset,refreshBandAdmission:async()=>{},refreshP:async()=>{if(change){const f=change;change=null;await f();}},current:()=>live,announce:next=>{if(next.pin!==last){last=next.pin;notified.push(next.ref);}}});return next;};
 assert.equal((await run()).ref,'original-n-observation');assert.deepEqual(notified,['original-n-observation']);
 change=async()=>{await Promise.resolve();ref='current-joint-observation';pProof='new-current-p-proof';};
 assert.equal(await run(),null,'an old event must not publish after new source installation even when all lane resources are present');
 assert.equal((await run()).ref,'current-joint-observation');await run();
 assert.deepEqual(notified,['original-n-observation','current-joint-observation']);
 change=async()=>{ref=null;};assert.equal(await run(),null);assert.equal(await run(),null);
 ref='next-retained-source';change=async()=>{live=false;};assert.equal(await run(),null);
 live=true;stock=false;assert.equal(await run(),null);
 stock=true;assert.equal((await run()).ref,'next-retained-source');await run();
 assert.deepEqual(notified,['original-n-observation','current-joint-observation','next-retained-source']);
 console.log('TEST_ONLY_SOWING_SOURCE_NOTIFICATION_TRANSITION',JSON.stringify({passes,notified,stale_notifications:0,actual_work_claims:0}));
});

test('notification defers a busy original asset instead of queueing source lanes and resumes on next idle pass',async()=>{
 let busy=true,flip=false;const calls=[],source={latestObservationRef:()=>'original-source'},asset={async refreshResourceState(){calls.push('seed');if(flip)busy=true;return 'seed-stock';}};
 const band={async refreshResourceState(){calls.push('n');return {capability:{fact_id:'n'}};}},pAsset={async refreshResourceState(){calls.push('p');return {capability:{fact_id:'p'}};}};
 const run=()=>refreshCurrentSowingObservationNotificationV1({source,asset,band,pAsset,refreshBandAdmission:async()=>calls.push('n-admission'),refreshP:async()=>calls.push('p-admission'),current:()=>true,announce:()=>calls.push('announce'),deferRefresh:()=>busy});
 assert.equal(await run(),null);assert.deepEqual(calls,[]);
 busy=false;flip=true;assert.equal(await run(),null);assert.deepEqual(calls,['seed']);
 busy=false;flip=false;assert.equal((await run()).ref,'original-source');assert.deepEqual(calls,['seed','seed','n-admission','n','p-admission','p','announce']);
});

test('one native composed check retains a fresh final exact grant after live source policy; no duplicate third full read',async t=>{
 const {readFileSync,writeFileSync}=await import('node:fs'),d=await mkdtemp(join(tmpdir(),'geox-composed-read-'));t.after(()=>rm(d,{recursive:true,force:true}));
 const bytes=Buffer.alloc(128*1024,7),sha=b=>createHash('sha256').update(b).digest('hex'),hash=sha(bytes),paths=Array.from({length:6},(_,i)=>join(d,'source-'+i));for(const p of paths)writeFileSync(p,bytes);
 let grant={...flags,...policy,scope:field,actor_id:'fdw_'+subject,owner_ref:owner.approval_ref,valid_until_ms:now+1800000,max_runtime_ms:1800000,interval_ms:5000,status:'ACTIVE',action_authority:false},calls=0,currentFn,hook=null;
 const readGrant=()=>{calls++;return paths.every(p=>sha(readFileSync(p))===hash)?grant:null;};
 const runtime={...flags,readGrant,async prepareModel(c,current){currentFn=current;return {reader:{planning:{}},fieldWork:{},close(){}};}};
 const trial=composeLocalCustomerAutonomousTrialV1({customer:profile,pool:{},readPolicy:()=>owner,genericModelRuntime:runtime});
 const c={scope,actor_id:grant.actor_id,owner_ref:owner.approval_ref,approval_ref:'trial-exact',created_at_ms:now,valid_until_ms:now+1200000,interval_ms:5000,...policy,test_only:true,production_hold:true,physical_execution:false};
 await trial.prepare(c,()=>{const g=trial.resolve(scope,c.actor_id);hook?.();return !!g;});
 const count=120,run=(r)=>{calls=0;const begin=performance.now();for(let i=0;i<count;i++)assert(currentLocalComposedModelGrantV1(r,currentFn,readGrant));return {calls,ms:performance.now()-begin};};
 const fallback=run({}),optimized=run(runtime);assert.equal(fallback.calls,3*count);assert.equal(optimized.calls,2*count);
 console.log('TEST_ONLY_COMPOSED_NATIVE_GRANT_READ_BENCH',JSON.stringify({count,fallback,optimized,source_reads_per_native_grant:6}));
 hook=()=>writeFileSync(paths[5],Buffer.from('changed after earlier live resolve'));assert.equal(currentLocalComposedModelGrantV1(runtime,currentFn,readGrant),false);hook=null;
 writeFileSync(paths[5],bytes);assert(currentLocalComposedModelGrantV1(runtime,currentFn,readGrant));
 hook=()=>{grant={...grant,owner_ref:'TEST_ONLY-revoked-owner'};};assert.equal(currentLocalComposedModelGrantV1(runtime,currentFn,readGrant),false);
 assert.equal(currentLocalComposedModelGrantV1(runtime,()=>true,()=>null),false,'unknown current function may never omit the independent grant');
});

test('settled N effect is read only from the same active bound coupled journal and never survives unbind/revoke',async()=>{
 const actor_id='fdw_'+subject,q={scope,actor_id},proof={receipt_id:'exact-original-receipt',modeled_placement_effect_verified:true,actual_consumption:false};
 let current=true,reader=null,called=0;
 const raw={readWorkReceiptState:async()=>({work_pending:false,work_receipts:[]}),readCurrentSpringBandNEffectState:async()=>{throw Error('UNBOUND_RAW_PROOF_MUST_NOT_BE_USED')}};
 const port=createLocalSowingWorkJournalReadV1({journal:raw,scope,actor_id,current:()=>current,readCurrentCoupledJournal:()=>reader});
 assert.equal(await port.readCurrentSpringBandNEffectState(q),null);
 reader={readCurrentSpringBandNEffectState:async()=>{called++;return proof;}};
 assert.equal(await port.readCurrentSpringBandNEffectState({...q,actor_id:'foreign'}),null);
 assert.equal(await port.readCurrentSpringBandNEffectState({...q,scope:{...scope,program_fact_id:'other'}}),null);
 assert.equal(called,0);assert.equal(await port.readCurrentSpringBandNEffectState(q),proof);
 reader={readCurrentSpringBandNEffectState:async()=>{current=false;return proof;}};
 assert.equal(await port.readCurrentSpringBandNEffectState(q),null);current=true;
 reader={readCurrentSpringBandNEffectState:async()=>{reader=null;return proof;}};
 assert.equal(await port.readCurrentSpringBandNEffectState(q),null);
});

test('coupled current release skips expensive source reads until both exact candidate resource rows exist',async()=>{
 const {createManagerLocalManitobaCoupledHostV1,hasCurrentCoupledResourceRowsV1}=await import('./manager-local-manitoba-coupled-host.mjs');
 const consent={scope,valid_until_ms:Date.now()+10000};let reads=0;
 const host=createManagerLocalManitobaCoupledHostV1({pool:{},writerPool:{},installation:{},consent,current:()=>true,serviceCurrent:async()=>true,readAdmission:()=>({})});
 host.bindJournal({});host.setSource({readCurrentCoupledSources:async()=>{reads++;return null;}});host.setAssets({seedAsset:{},pAsset:{},band:{}});
 const a={candidate_id:'SOWING_REFERENCE',quantity_unit:'SEEDS'},b={candidate_id:'P_BASE_REFERENCE',quantity_unit:'KG_PRODUCT'},s=Object.fromEntries(Object.entries(scope).filter(([k])=>k!=='program_fact_id'));
 for(const rows of [[],[a],[b],[a,b,b],[a,{...b,quantity_unit:'SEEDS'}]]){
  assert.equal(hasCurrentCoupledResourceRowsV1({rows}),false);
  assert.equal(await host.readCurrentCoupledRelease(s,scope.program_fact_id,{input_sha256:'test'},{rows},{source_input_sha256:'test',plan:{source_science_sha256:'test'}}),null);
 }
 assert.equal(reads,0);assert(hasCurrentCoupledResourceRowsV1({rows:[a,b]}));assert.equal(await host.readCurrentCoupledRelease(s,scope.program_fact_id,{input_sha256:'test'},{rows:[a,b]},{source_input_sha256:'test',plan:{source_science_sha256:'test'}}),null);assert.equal(reads,1);
});
test('batched exact retained coupled pins preserve independent row identity under source, bytes, occurrence and missing mutations',{skip:!process.env.GEOX_TEST_SOWING_PGLITE_MODULE},async()=>{
 const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;assert(pg,'native test module required');
 const {PGlite}=await import(pg),db=new PGlite();try{
 const {readExactCoupledRetainedPinsV1:verify}=await import('./manager-local-manitoba-coupled-host.mjs');
 await db.exec('CREATE TABLE facts(fact_id text primary key, source text, record_json jsonb, occurred_at timestamptz)');
 const pins=['lot','path','support'].map(id=>({fact_id:id,source:'test-only-'+id,record_json:{type:id,payload:{original:id}},occurred_at:new Date().toISOString()}));
 for(const p of pins)await db.query('INSERT INTO facts VALUES($1,$2,$3,$4::timestamptz)',[p.fact_id,p.source,JSON.stringify(p.record_json),p.occurred_at]);
 let calls=0;const pool={query:async(...a)=>{calls++;return db.query(...a);}};
 assert(await verify(pool,pins));assert.equal(calls,1);assert(!await verify(pool,[pins[0],pins[0],pins[2]]));
 for(const field of ['source','record_json','occurred_at']){
  await db.exec('BEGIN');await db.query('UPDATE facts SET '+field+'='+({source:"'other'",record_json:"'{\"type\":\"other\"}'::jsonb",occurred_at:"occurred_at+interval '1 second'"}[field])+' WHERE fact_id=$1',['path']);assert(!await verify(pool,pins));await db.exec('ROLLBACK');assert(await verify(pool,pins));
 }
 await db.query('DELETE FROM facts WHERE fact_id=$1',['support']);assert(!await verify(pool,pins));
 }finally{await db.close();}
});

test('normal coupled installed P pin refresh rereads independent source exactly once and never bypasses native current pins',{skip:!process.env.GEOX_TEST_SOWING_PGLITE_MODULE},async()=>{
 const {PGlite}=await import(process.env.GEOX_TEST_SOWING_PGLITE_MODULE),db=new PGlite();try{
 const {createManagerLocalManitobaCoupledHostV1:create}=await import('./manager-local-manitoba-coupled-host.mjs');
 await db.exec('CREATE TABLE facts(fact_id text primary key, source text, record_json jsonb, occurred_at timestamptz)');
 const now=Date.now(),until=now+600000,lab={fact_id:'lab',content_sha256:'lab-hash',product_label:'P',n_mass_pct:0,p2o5_mass_pct:40,k2o_mass_pct:0,s_mass_pct:0,valid_until:new Date(until).toISOString()};
 const d={seed_drill_id:'seed',seed:{source_original_sha256:'seed-original'},approval_ref:'connection',valid_until_ms:until,side_band_p:{device_id:'p',source_original_sha256:'p-original',approval_ref:'p-approval',resource_approval_ref:'p-resource',max_age_ms:100000,duration_ms:1000}};
 const a={valid_until_ms:until,p_lot:{lot_code:'lot',approval_ref:'lot-approval',valid_until_ms:until,original_sha256:'p-original',label:lab},synchronized_model:{seed_device_id:'seed',p_device_id:'p',seed_original_sha256:'seed-original',p_original_sha256:'p-original',valid_until_ms:until,window:{start_ms:now-1000,end_ms:until},seed_path_approval_ref:'path',pair_operation_ref:'pair',row_spacing_cm:50,seed_depth_cm:4,approval_ref:'sync',execution_verification_reserve_ms:1000,execution_verification_reserve_semantics:'fixture-only'}};
 let live=true,sourceLive=true,serviceLive=true,sourceReads=0,sourceSqlReads=0,sqlReads=0,sqlWrites=0,revision=1,bindingLive=true,missing=false,eventRef="current-source",changeEventDuringGrant=false;
 const pins={seed:{device_id:'seed',field_bound_ts_ms:now-2000},p:{device_id:'p',field_bound_ts_ms:now-2000}};
 const v={source_event_ref:"current-source",admission:a,condition:{fact_id:'condition',valid_until:new Date(until).toISOString()},syncRaw:{fact_id:'sync-raw',content_sha256:'sync-hash'},lotRaw:{fact_id:'lot-raw',content_sha256:'lot-hash'},assertCurrent:()=>sourceLive&&live&&revision===1,nutrition:{settled_n:{receipt:'n'},inputs:{phosphorus_potassium:{p_fertilizer:lab}},assertCurrent:()=>sourceLive&&live&&revision===1}};
 const pool={query:async(sql,args)=>{sqlReads++;return db.query(sql,args);}},writerPool={query:async(sql,args)=>{sqlWrites++;return db.query(sql,args);}};
 const host=create({pool,writerPool,installation:{readDeviceBinding:async k=>bindingLive?pins[k]:null},consent:{scope,approval_ref:'consent',actor_id:'actor',valid_until_ms:until},current:()=>live,serviceCurrent:async()=>{if(changeEventDuringGrant)eventRef="new-source";return serviceLive;},readAdmission:()=>({sowing_devices:d}),resourceIdentity:x=>x});
 const rawSource={scope,original:'synthetic independent source fixture only',revision:1};
 await db.query('INSERT INTO facts VALUES($1,$2,$3,$4)', ['source-fixture','test-only/source-fixture',JSON.stringify(rawSource),new Date(now).toISOString()]);
 host.bindJournal({});host.setSource({latestObservationRef:()=>eventRef,readCurrentCoupledSources:async()=>{sourceReads++;sourceSqlReads++;const rows=(await db.query('SELECT record_json FROM facts WHERE fact_id=$1',['source-fixture'])).rows;return missing||rows.length!==1||!Object.keys(scope).every(k=>rows[0].record_json.scope?.[k]===scope[k])||rows[0].record_json.original!==rawSource.original||rows[0].record_json.revision!==1?null:v;}});
 const first=await host.refreshP();assert(first);assert.equal(sqlWrites,3);assert.equal(sourceReads,1);
 const before={sourceReads,sourceSqlReads,sqlReads,sqlWrites},start=performance.now();for(let i=0;i<8;i++)assert.equal(await host.refreshP(),first);
 const result={source_reads:sourceReads-before.sourceReads,source_fixture_sql_reads:sourceSqlReads-before.sourceSqlReads,retained_pin_sql_reads:sqlReads-before.sqlReads,sql_writes:sqlWrites-before.sqlWrites,elapsed_ms:performance.now()-start};
 console.log('D115_COUPLED_INSTALLED_P_REFRESH_PROFILE',JSON.stringify(result));assert.equal(result.source_reads,8,'one complete source read per idle valid installed P pin refresh');assert.equal(result.source_fixture_sql_reads,8);assert.equal(result.retained_pin_sql_reads,8);assert.equal(result.sql_writes,0);
 console.log('PASS_D115_COUPLED_INSTALLED_P_REFRESH_PROFILE',JSON.stringify(result));
 // Original actual host comparator versus the combined final comparator.
 // Source is a synthetic retained SQL fixture, not a same-18-device run.
 const profile=async(fn)=>{const before={sourceReads,sourceSqlReads,sqlReads,sqlWrites};const t=performance.now();assert(await fn());return {source_reads:sourceReads-before.sourceReads,source_sql:sourceSqlReads-before.sourceSqlReads,pin_sql:sqlReads-before.sqlReads,writes:sqlWrites-before.sqlWrites,elapsed_ms:performance.now()-t};};
 const oldCompare=await profile(async()=>await host.assertSeedPathCurrent(first.path.record_json.payload)&&await host.compareP(first.admission));
 const combinedCompare=await profile(()=>host.assertPBandAndSeedPathCurrent(first.admission,first.path.record_json.payload));
 assert.equal(oldCompare.source_reads,2);assert.equal(oldCompare.source_sql,2);assert.equal(oldCompare.pin_sql,2);assert.equal(combinedCompare.source_reads,1);assert.equal(combinedCompare.source_sql,1);assert.equal(combinedCompare.pin_sql,1);assert.equal(oldCompare.writes,0);assert.equal(combinedCompare.writes,0);
 console.log('D118_ACTUAL_HOST_COMPARATOR_PROFILE',JSON.stringify({old:oldCompare,combined:combinedCompare,source_fixture_only:true}));
 // The original proof provider needs both P pins and exactly the current
 // source event. One independent source read supplies both, not a cache.
 const exactCombined=await profile(()=>host.assertPAndCoupledSourceCurrent(first.admission,"current-source"));
 assert.equal(exactCombined.source_reads,1);assert.equal(exactCombined.pin_sql,1);assert.equal(exactCombined.writes,0);
 assert.equal(await host.assertPAndCoupledSourceCurrent(first.admission,"old-source"),false);
 eventRef="new-source";assert.equal(await host.assertPAndCoupledSourceCurrent(first.admission,"current-source"),false);eventRef="current-source";
 changeEventDuringGrant=true;assert.equal(await host.assertPAndCoupledSourceCurrent(first.admission,"current-source"),false);changeEventDuringGrant=false;eventRef="current-source";
 sourceLive=false;assert.equal(await host.assertPAndCoupledSourceCurrent(first.admission,"current-source"),false);sourceLive=true;
 serviceLive=false;assert.equal(await host.assertPAndCoupledSourceCurrent(first.admission,"current-source"),false);serviceLive=true;
 console.log("COUPLED_EXACT_SOURCE_COMPARATOR_PROFILE",JSON.stringify(exactCombined));

 assert.equal(await host.assertPBandAndSeedPathCurrent(first.admission,{...first.path.record_json.payload,seed_depth_cm:999}),false);
 await db.query("UPDATE facts SET record_json=$1::jsonb WHERE fact_id=$2",[JSON.stringify({type:'corrupt'}),first.path.fact_id]);assert.equal(await host.assertPBandAndSeedPathCurrent(first.admission,first.path.record_json.payload),false);await db.query("UPDATE facts SET record_json=$1::jsonb WHERE fact_id=$2",[JSON.stringify(first.path.record_json),first.path.fact_id]);
 serviceLive=false;assert.equal(await host.assertPBandAndSeedPathCurrent(first.admission,first.path.record_json.payload),false);serviceLive=true;

 for(const mutation of [{...rawSource,scope:{...scope,field_id:'foreign'}},{...rawSource,revision:2},{...rawSource,original:'changed'}]){
  await db.query("UPDATE facts SET record_json=$1::jsonb WHERE fact_id='source-fixture'",[JSON.stringify(mutation)]);assert.equal(await host.refreshP(),null);
 }
 await db.query("UPDATE facts SET record_json=$1::jsonb WHERE fact_id='source-fixture'",[JSON.stringify(rawSource)]);assert.equal(await host.refreshP(),first);
 missing=true;assert.equal(await host.refreshP(),null);missing=false;
 sourceLive=false;assert.equal(await host.refreshP(),null);sourceLive=true;
 bindingLive=false;assert.equal(await host.refreshP(),null);bindingLive=true;
 revision=2;assert.equal(await host.refreshP(),null);revision=1;
 const snapshot=first.lot.record_json;await db.query("UPDATE facts SET record_json=$1::jsonb WHERE fact_id=$2",[JSON.stringify({type:'corrupt'}),first.lot.fact_id]);assert.equal(await host.compareP(first.admission),false);await db.query("UPDATE facts SET record_json=$1::jsonb WHERE fact_id=$2",[JSON.stringify(snapshot),first.lot.fact_id]);
 serviceLive=false;assert.equal(await host.compareP(first.admission),false);serviceLive=true;
 live=false;assert.equal(await host.refreshP(),null);assert.equal(await host.compareP(first.admission),false);
 }finally{await db.close();}
});

test('normal notification retries failed scope binding and reopened simulation manifest retains original custody',{skip:!process.env.GEOX_TEST_SOWING_PGLITE_MODULE},async t=>{
 const {PGlite}=await import(process.env.GEOX_TEST_SOWING_PGLITE_MODULE),db=new PGlite();t.after(()=>db.close());
 const {createCompletionScopeBindingV1:bind}=await import('./manager-local-isolated-sowing-work.mjs');
 const {retainExactCompletionManifestV1:retain}=await import('../../../apps/server/test/fixtures/manager_registered_a_full_model_workspace_v1.mjs');
 const {digest}=await import('../../../apps/server/src/domain/field/soil_csv_p2_v1.ts');
 await db.exec('CREATE TABLE facts(fact_id text primary key,occurred_at timestamptz,source text,record_json jsonb)');
 const now=Date.now(),consent={scope,actor_id:'test-actor',owner_ref:'test-owner',approval_ref:'test-consent',generic_capability_set_approval_ref:'test-set',created_at_ms:now,valid_until_ms:now+30000};
 const body={scope,actor_id:consent.actor_id,owner_ref:consent.owner_ref,consent_ref:consent.approval_ref,capability_set_approval_ref:'test-set',status:'ACTIVE',approved_at_ms:now,valid_until_ms:consent.valid_until_ms,test_only:true,production_hold:true,action_authority:false,physical_execution:false,formal_eligible:false};
 const record={type:'modeled_complete_grain_scope_manifest_v1',payload:{...body,content_sha256:digest(body)}},fact_id='modeled-complete-grain-scope-'+digest(body);
 let writes=0,tries=0,live=true,service=true,first;
 const context={consent,current:()=>live,readAdmission:()=>({modeled_work:{}}),readerPool:db,writerPool:{query(...args){writes++;return db.query(...args);}}};
 const provider={kind:'INDEPENDENT_COMPLETE_MODELED_SCOPE',mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,supportsPolicy:()=>true,async bindConsent(v){
  if(++tries===1)return false;
  const pin=await retain({...v,record,fact_id});assert(pin);first??=pin;assert.deepEqual(pin,first);return true;
 }};
 const open=()=>bind(provider,context,async()=>service);
 const run=open();await run();service=false;await run();service=true;assert.equal(tries,1);
 await run();await run();assert.equal(tries,2);assert.equal(writes,1);assert(first);
 await new Promise(resolve=>setTimeout(resolve,10));
 const again=await retain({...context,record,fact_id});assert.deepEqual(again,first);assert.equal(writes,1);
 await open()();assert.equal(tries,3);assert.equal(writes,1);
 await db.exec("UPDATE facts SET occurred_at=occurred_at+interval '1 day'");assert.equal(await retain({...context,record,fact_id}),null);
 await db.query("UPDATE facts SET occurred_at=$1,source='foreign'",[first.actual_retained_at]);assert.equal(await retain({...context,record,fact_id}),null);
 await db.exec('DELETE FROM facts');assert.equal(await retain({...context,record,fact_id,prior:first}),null);
 live=false;await open()();assert.equal(tries,3);assert.equal(writes,1);
});
