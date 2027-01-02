import assert from 'node:assert/strict';
import test from 'node:test';
import {createManagerLocalRegisteredSettledI1EnvironmentV1 as create} from './manager-local-registered-settled-i1-environment.mjs';
const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pg',program_fact_id:'pf'},zone={...scope,zone_id:'z'},now=Date.now();
const consent={scope,approval_ref:'consent',owner_ref:'owner',generic_sowing_approval_ref:'sow',generic_capability_set_approval_ref:'capabilities',generic_model_approval_ref:'water',generic_model_allowed_kinds:['IRRIGATION'],max_model_water_m3:10,generic_joint_side_band_p_approval_ref:'p-band',valid_until_ms:now+3600000};
const nil=()=>null,yes=()=>true;
const worlds={rootzone:{scope:zone,approval_ref:'root',valid_until_ms:now+1000000,generic_model_approval_ref:'water',generic_settled_source_approval_ref:'ambient-owner',device_id:'soil'},phenotype:{scope,zone_id:'z',approval_ref:'phen',valid_until_ms:now+1000000,phenotype_device_id:'phen-device'},climate:{scope:zone,approval_ref:'climate',valid_until_ms:now+1000000},science:{scope:zone,approval_ref:'science',source_approval_ref:'root',valid_until_ms:now+1000000}};
const receipt={receipt_id:'r'},proof={sowing_effect_ref:'sow-effect',sowing_effect_sha256:'0'.repeat(64)};
test('no generic water authorization, unresolved P/seed settlement, or independently current ambient source cannot open scientific source',async()=>{
 let read=0,permitted=true,origin=null,pEffect=false,snapshot=null;
 const registration=create({supportsIndependentPolicy:()=>permitted,readEnvironmentAdmissions:()=>{read++;return worlds;},assertEnvironmentAdmissionCurrent:()=>false,readCurrentCropIdentity:nil,assertCurrentCropIdentity:yes,readPhenologyMethodAdmission:nil,assertPhenologyMethodAdmissionCurrent:yes,readIndependentModelClimateOriginal:nil,readReviewedFAOReferenceAdmission:nil,readFAOReferenceOriginals:nil,assertFAOReferenceAdmissionCurrent:yes});
 assert.equal(registration.requiresCurrentThermalForInitialPreparation,true);
 const args={profile:{subject:'owner'},consent,current:yes,serviceCurrent:yes,readPolicy:nil,readAdmission:()=>({modeled_work:consent}),installation:{readDeviceBinding:nil},readCurrentProgram:nil,readCurrentThermalIdentity:nil,readSettledSowingOrigin:()=>origin,readCurrentSowingReceipt:()=>receipt,readModeledSowingEffectProof:()=>proof,readModeledJointPEffectCurrent:()=>pEffect,settledThermalSource:{readCurrentSettledThermalHistory:()=>snapshot,assertCurrentSettledThermalHistory:yes}};
 assert.equal(registration.supportsPolicy({profile:args.profile,policy:consent}),true);assert.equal(registration.supportsPolicy({profile:args.profile,policy:{...consent,generic_model_approval_ref:undefined}}),false);
 assert.equal(await registration.prepareEnvironment({...args,consent:{...consent,generic_model_approval_ref:undefined}}),null);
 assert.equal(await registration.prepareEnvironment(args),null);origin={receipt,modeled_seed_placement_effect_verified:true,modeled_p_placement_effect_verified:true,...proof};assert.equal(await registration.prepareEnvironment(args),null);pEffect=true;assert.equal(await registration.prepareEnvironment(args),null);assert.equal(read,0);
 snapshot={anchor:{scope,consent_ref:'consent',source_approval_ref:'ambient-owner'},days:[{weather_device_id:'ambient'}]};assert.equal(await registration.prepareEnvironment(args),null);assert.equal(read,1);permitted=false;assert.equal(await registration.prepareEnvironment(args),null);assert.equal(read,1);
});
test('direct evidence joins the original in-flight thermal read without carrying prior snapshot or authorization',async()=>{
 const {readSettledI1DirectEvidenceV1:read}=await import('./manager-local-registered-settled-i1-environment.mjs');
 let launches=0,calls=0,active=null,release,enabled=true,change=false,identityReads=0;
 const original={content_sha256:'original'},other={content_sha256:'changed'},identity={scope:zone},source={scope:zone,program:{fact_id:zone.program_fact_id},logical_time:new Date(Math.ceil(Date.now()/3600000)*3600000).toISOString()};
 const thermal={readCurrentSettledThermalHistory(){calls++;if(active)return active;launches++;active=new Promise(r=>release=()=>r(original)).finally(()=>active=null);return active;}};
 const phenotype={async readCurrentPhenotype(){const snapshot=await thermal.readCurrentSettledThermalHistory();return {snapshot:change?other:snapshot};}};
 const args={request:source,target:zone,live:()=>enabled,serviceCurrent:()=>enabled,settledThermalSource:thermal,phenotype,getIdentity:async()=>{identityReads++;return identity;},observedCurrent:r=>enabled&&r.settledSnapshot===original&&r.phenotype.snapshot===original&&r.cropIdentity===identity};
 async function run(){const p=read(args);await Promise.resolve();await Promise.resolve();release();return p;}
 assert.deepEqual(await run(),{settledSnapshot:original,phenotype:{snapshot:original},cropIdentity:identity});assert.equal(calls,2);assert.equal(launches,1);assert.equal(identityReads,1);
 change=true;assert.equal(await run(),null);assert.equal(launches,2);change=false;
 const pending=read(args);await Promise.resolve();await Promise.resolve();enabled=false;release();assert.equal(await pending,null);enabled=true;
 const n=launches;assert.equal(await read({...args,request:{...source,scope:{...zone,zone_id:'foreign'}}}),null);assert.equal(launches,n);
 console.log('D120_DIRECT_EVIDENCE_JOIN_PROFILE',JSON.stringify({same_call_thermal_calls:2,full_thermal_launches:1,wrong_scope_denied:true,changed_snapshot_denied:true,revoked_denied:true}));
});
test('slow phenotype admission cannot split the direct read across thermal snapshots',async()=>{
 const {readSettledI1DirectEvidenceV1:read}=await import('./manager-local-registered-settled-i1-environment.mjs');
 let calls=0,revoked=false;
 const thermal={async readCurrentSettledThermalHistory(){return {ordinal:++calls};}};
 const phenotype={
  async readCurrentPhenotype(){await new Promise(resolve=>setImmediate(resolve));return {snapshot:await thermal.readCurrentSettledThermalHistory()};},
  async readCurrentPhenotypeWithSnapshot(){const value=await this.readCurrentPhenotype();return {phenotype:value,settledSnapshot:value.snapshot};}
 };
 const args={request:{scope:zone,program:{fact_id:zone.program_fact_id}},target:zone,live:()=>true,serviceCurrent:()=>true,settledThermalSource:thermal,phenotype,getIdentity:async()=>zone,observedCurrent:r=>!revoked&&r.settledSnapshot.ordinal===r.phenotype.snapshot.ordinal};
 assert.ok(await read(args));assert.equal(calls,1);
 revoked=true;assert.equal(await read(args),null);assert.equal(calls,2);
});

test('already-current native hour goes straight to the fresh scientific consumer, while absent, changed and revoked inputs remain blocked',async()=>{
 const {refreshCurrentSettledI1ContextV1:refresh}=await import('./manager-local-registered-settled-i1-environment.mjs');
 const H='2027-01-01T13:00:00.000Z',N='2027-01-01T14:00:00.000Z';
 let logical=H,enabled=true,writer=0,reader=0,cleared=0,returned='NATIVE_PAIR_RETAINED',result='SCIENTIFIC_CONTEXT_CURRENT_REFERENCE_ONLY',change=false,actualPublication=null,seenPublication=null;
 const source={readCurrentLogicalHour:()=>logical,async refresh(){writer++;if(returned==='NATIVE_PAIR_RETAINED')logical=H;return actualPublication={status:returned,logical_time:H};}};
 const science={async refresh({logical_time,freshPublication}){reader++;assert.equal(logical_time,H);seenPublication=freshPublication;if(change)logical=N;return {status:result};},clear(){cleared++;},clearContext(){cleared++;}};
 const args={source,science,live:()=>enabled};
 assert.equal((await refresh(args))?.status,result);assert.equal(writer,0);assert.equal(reader,1);assert.equal(seenPublication,undefined);
 logical=null;assert.equal((await refresh(args))?.status,result);assert.equal(writer,1);assert.equal(reader,2);assert.equal(seenPublication,actualPublication);
 logical=null;returned='HOLD';assert.equal(await refresh(args),null);assert.equal(writer,2);assert.equal(reader,2);
 logical=H;result='HOLD';assert.equal(await refresh(args),null);assert.equal(reader,3);
 result='SCIENTIFIC_CONTEXT_CURRENT_REFERENCE_ONLY';change=true;assert.equal(await refresh(args),null);assert.equal(reader,4);
 enabled=false;assert.equal(await refresh(args),null);assert.equal(writer,2);assert.equal(reader,4);assert.equal(cleared,4);
});

test('retained hour is a routing hint only: skip redundant native writer while busy, require final current exact hour',async()=>{
 const {refreshCurrentSettledI1ContextV1:refresh}=await import('./manager-local-registered-settled-i1-environment.mjs');
 const H='2027-01-01T13:00:00.000Z',N='2027-01-01T14:00:00.000Z';
 let current=null,live=true,writer=0,reader=0,clears=0,mode='ready';
 const source={readCurrentLogicalHour:()=>current,readPublishedLogicalHour:()=>H,async refresh(){writer++;throw Error('unnecessary duplicate native refresh');}};
 const science={async refresh({logical_time}){reader++;assert.equal(logical_time,H);
  if(mode==='ready')current=H;
  if(mode==='change')current=N;
  if(mode==='withdraw')live=false;
  return {status:mode==='hold'?'HOLD':'SCIENTIFIC_CONTEXT_CURRENT_REFERENCE_ONLY'};
 },clear(){clears++;},clearContext(){clears++;}};
 const args={source,science,live:()=>live};
 assert.equal((await refresh(args))?.status,'SCIENTIFIC_CONTEXT_CURRENT_REFERENCE_ONLY');
 for(const m of ['hold','change','withdraw','not-current']){
  live=true;current=null;mode=m;assert.equal(await refresh(args),null,m);
 }
 assert.equal(writer,0);assert.equal(reader,5);assert.equal(clears,4);
});
