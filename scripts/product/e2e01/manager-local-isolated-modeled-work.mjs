// Use the ordinary product route, controller and journal. This composition
// only connects independently admitted synthetic sources; no stage, dose,
// plan, credential or science result is accepted from a browser request.
import {signedRetainedReader} from './manager-local-isolated-autonomy.mjs';
import {genericHarvestFields,validLocalGenericHarvestPolicyV1} from './manager-local-customer-host.mjs';
import {prepareManagerLocalI1RetainedBasisV1,verifyManagerLocalI1ReaderPoolV1} from './manager-local-i1-retained-basis.mjs';
import {prepareManagerLocalI1ClosedHourSimulationV1} from './manager-local-i1-closed-hour-simulation.mjs';
import {prepareManagerLocalI1ScientificSourceV1} from './manager-local-i1-scientific-source.mjs';
import {prepareManagerLocalSimulatedDevicesV1} from './manager-local-simulated-devices.mjs';
import {createManagerConnectedSimulatedResourcePlanningPortV1} from '../../../apps/server/src/services/manager_simulated_device_resource_reader_v1.ts';
import {prepareManagerLocalSimulatedAssetV1} from '../../../apps/server/src/services/manager_local_simulated_asset_v1.ts';
import {createManagerAutonomousNativeReaderV1} from '../../../apps/server/src/services/manager_autonomous_native_reader_v1.ts';
import {readCurrentManagerProgramV1} from '../../../apps/server/src/domain/program/manager_field_program_v1.ts';
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'],fieldKeys=keys.slice(0,4);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const same=(a,b,ks=keys)=>ks.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const must=(v,c)=>{if(!v)throw Error(c);};
const noAuthority={mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false};
// Never print arbitrary driver errors, SQL, stack traces, request content,
// or connection/credential data. Only exact internal invariant/SQLSTATE
// allowlist values are returned for the original TEST_ONLY host diagnostics.
const harvestRuntimeFaultReasons=new Set(['NATIVE_CHECKPOINT_INTEGRITY','PRODUCT_HARVEST_CLAIM_REVOKED','PRODUCT_HARVEST_EFFECT_REVOKED','PRODUCT_HARVEST_OBSERVATION_REVOKED','PRODUCT_HOST_EPOCH_NOT_CURRENT','PRODUCT_HOST_EPOCH_NOT_OWNER','PRODUCT_HOST_EPOCH_FIELD_LOCK','PRODUCT_HOST_EPOCH_INTEGRITY','PRODUCT_HOST_EPOCH_CAS','PRODUCT_HOST_EPOCH_SEQUENCE','PRODUCT_DURABLE_CONSENT_NOT_CURRENT','PRODUCT_MODEL_FIELD_LOCK','PRODUCT_MODEL_JOURNAL_CAS','PRODUCT_MODEL_JOURNAL_INTEGRITY','PRODUCT_MODEL_CHECKPOINT_CAS','PRODUCT_MODEL_SEASON_TERMINAL_CONFLICT','PRODUCT_GENERIC_HARVEST_EFFECT_INTEGRITY','PRODUCT_GENERIC_HARVEST_PLAN_LINEAGE','PRODUCT_GENERIC_HARVEST_WORLD_CAS','PRODUCT_GENERIC_HARVEST_PENDING','PRODUCT_GENERIC_HARVEST_OBSERVATION_INTEGRITY','LOCAL_GENERIC_HARVEST_IRRIGATION_DENIED']);
const harvestSqlStateReasons=new Map([['55P03','PG_LOCK_NOT_AVAILABLE'],['57014','PG_QUERY_CANCELED'],['40001','PG_SERIALIZATION_FAILURE'],['40P01','PG_DEADLOCK_DETECTED'],['42501','PG_INSUFFICIENT_PRIVILEGE'],['23505','PG_UNIQUE_VIOLATION']]);
export function safeLocalGenericHarvestFailureV1(error){
 try{
  if(harvestSqlStateReasons.has(error?.code))return harvestSqlStateReasons.get(error.code);
  if(harvestRuntimeFaultReasons.has(error?.message))return error.message;
  return 'UNCLASSIFIED_HARVEST_RUNTIME_FAILURE';
 }catch{return 'UNCLASSIFIED_HARVEST_RUNTIME_FAILURE';}
}
const bHarvestOrigin='EXTERNAL_OBSERVED_B';
const validHarvestRegistration=p=>!!p&&p.mode==='TEST_ONLY'&&p.source_lane==='SIMULATED_DEV_ONLY'&&p.isolated_database===true&&p.external_sources_disabled===true&&p.production_hold===true&&p.physical_execution===false&&
 (p.origin_mode===undefined||p.origin_mode===bHarvestOrigin&&typeof p.prepareInstallation==='function')&&typeof p.grantCurrent==='function'&&typeof p.preparePorts==='function';
const validHarvestInstallation=x=>!!x&&Array.isArray(x.device_ids)&&x.device_ids.length===11&&x.device_ids.every(v=>id(v)&&v.startsWith('TEST_ONLY-'))&&new Set(x.device_ids).size===x.device_ids.length&&
 typeof x.readDeviceBinding==='function'&&typeof x.close==='function'&&!!x.simulatedDeviceConnection&&x.simulatedDeviceConnection.mode==='TEST_ONLY'&&x.simulatedDeviceConnection.isolated_database===true&&x.simulatedDeviceConnection.external_sources_disabled===true&&x.simulatedDeviceConnection.production_hold===true&&x.simulatedDeviceConnection.physical_execution===false&&typeof x.simulatedDeviceConnection.resolveGrant==='function';
// Registration, not a manager request or the owner JSON, supplies the native
// B device installation. No default provider is imported by the normal CLI.
export async function prepareManagerLocalRegisteredHarvestInstallationV1({infrastructure,profile,readPolicy,readAdmission,registeredHarvestProvider:provider}){
 const isAdmitted=()=>{try{const a=readAdmission(),p=readPolicy(),w=a?.modeled_work;return process.env.NODE_ENV!=='production'&&validHarvestRegistration(provider)&&provider.origin_mode===bHarvestOrigin&&a?.reference_only===false&&validLocalGenericHarvestPolicyV1(w,a.approval_ref)&&
  p?.subject===profile.subject&&p.status==='ACTIVE'&&p.approval_ref===a.approval_ref&&Date.parse(p.expires_at)>=Date.parse(a.expires_at)&&Date.parse(a.expires_at)>Date.now()&&p.field_grants?.includes('READ_FIELD_RESOURCES')&&provider.grantCurrent({profile,policy:structuredClone(w)})===true;}catch{return false;}};
 if(!isAdmitted())return null;
 let x;
 try{x=await provider.prepareInstallation({infrastructure,profile,readPolicy,readAdmission});
  must(validHarvestInstallation(x)&&isAdmitted(),'LOCAL_GENERIC_HARVEST_INSTALLATION_NOT_ADMITTED');return x;
 }catch(error){await x?.close?.();throw error;}
}
// Same native host and service identity. The independent harvest capability
// must be registered by a trusted local provider, not by a manager request,
// owner JSON, or by selecting the existing irrigation adapter.
export function createManagerLocalHarvestRuntimeV1({infrastructure,profile,readPolicy,readAdmission,registeredHarvestProvider,installation=null}){
 const {pool,readerPool,writerPool}=infrastructure,field={...profile.scope,field_id:profile.field_id},actor_id='fdw_'+profile.subject,provider=registeredHarvestProvider;
 const validRegistration=()=>validHarvestRegistration(provider)&&(provider.origin_mode!==bHarvestOrigin||validHarvestInstallation(installation));
 const deviceIds=validHarvestInstallation(installation)?Object.freeze([...installation.device_ids]):null;
 let closed=false;
 const grant=()=>{try{
  const a=readAdmission(),w=a?.modeled_work;
  if(closed||!a||a.reference_only!==false||!validLocalGenericHarvestPolicyV1(w,a.approval_ref)||!validRegistration()||provider.grantCurrent({profile,policy:structuredClone(w)})!==true)return null;
  if(provider.origin_mode===bHarvestOrigin){const p=readPolicy?.();if(!p||p.subject!==profile.subject||p.status!=='ACTIVE'||p.approval_ref!==a.approval_ref||Date.parse(p.expires_at)<Date.parse(a.expires_at)||Date.parse(p.expires_at)<=Date.now()||!p.field_grants?.includes('READ_FIELD_RESOURCES'))return null;}
  return {...noAuthority,status:'ACTIVE',action_authority:false,scope:field,actor_id,owner_ref:a.approval_ref,valid_until_ms:Date.parse(a.expires_at),max_runtime_ms:a.max_runtime_ms,interval_ms:Math.max(5000,Math.ceil(a.max_runtime_ms/3000)),
    ...Object.fromEntries(genericHarvestFields.map(k=>[k,w[k]])),max_model_water_m3:0,max_model_operations:0};
 }catch{return null;}};
 const genericModelRuntime={...noAuthority,readGrant:grant,async prepareModel(consent,isCurrent){
  const current=()=>isCurrent()&&!!grant()&&Date.now()<consent.valid_until_ms;
  must(current()&&consent.actor_id===actor_id&&same(consent.scope,field,fieldKeys)&&validLocalGenericHarvestPolicyV1(consent,consent.owner_ref),'LOCAL_GENERIC_HARVEST_CONSENT_DENIED');
  must((await verifyManagerLocalI1ReaderPoolV1(readerPool)).status==='READER_ROLE_VERIFIED'&&(await verifyManagerLocalI1ReaderPoolV1(pool)).reason==='LOCAL_I1_INDEPENDENT_READ_ONLY_ROLE_REQUIRED'&&(await verifyManagerLocalI1ReaderPoolV1(writerPool)).reason==='LOCAL_I1_INDEPENDENT_READ_ONLY_ROLE_REQUIRED','LOCAL_GENERIC_HARVEST_ROLE_SEPARATION_REQUIRED');
  const service=signedRetainedReader({pool:readerPool,profile,consent,current,basis:{select:()=>null,retained:()=>[]},actor_id,source_ref:consent.owner_ref});
  let adapter,ports;
  const close=async()=>{try{await adapter?.close?.();await ports?.close?.();}finally{service.close();}};
  try{
   const {authority,getCredential}=service.reader;
   const readCurrentProgram=async()=>{
    const token=await getCredential();must(token&&current(),'LOCAL_GENERIC_HARVEST_SERVICE_DENIED');
    const a=await authority.authorize(token,field.field_id,'READ_FIELD_PROGRAM'),db=await readerPool.connect();
    try{await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const p=await readCurrentManagerProgramV1(db,a,consent.scope.program_id);
     must(p.fact_id===consent.scope.program_fact_id&&same(p.payload,consent.scope,keys.slice(0,6))&&p.source==='manager/field-program/v1'&&p.payload.crop_code===consent.harvest_crop_code,'LOCAL_GENERIC_HARVEST_PLAN_SCOPE_DENIED');
     authority.assertCurrent(a,field.field_id,'READ_FIELD_PROGRAM');must(current(),'LOCAL_GENERIC_HARVEST_REVOKED');await db.query('COMMIT');return p;
    }catch(e){await db.query('ROLLBACK').catch(()=>{});throw e;}finally{db.release();}
   };
   await readCurrentProgram();
   const identityReader=createManagerAutonomousNativeReaderV1(service.reader);
   ports=await provider.preparePorts({infrastructure,profile,consent,current,readPolicy,installation,service:{reader:{authority,getCredential}},readCurrentProgram,readCurrentThermalIdentity:identityReader.readCurrentThermalIdentity});
   must(ports&&['readCurrentIdentity','readCurrentEvidence','readRetainedOriginals','readWorldState','readObservationPermit','runDevice','readCurrentRun','assertSourceCurrent'].every(k=>typeof ports[k]==='function')&&current(),'LOCAL_GENERIC_HARVEST_PROVIDER_INPUTS_NOT_ADMITTED');
   // Provider owns independently retained evidence and model resource state.
   // Only its typed allowlisted ports, never an opaque owner-file object or
   // a user payload, are forwarded. Missing actual evidence remains HOLD.
   const {prepareManagerLocalGenericHarvestProviderV1}=await import('./manager-local-modeled-harvest-reference.mjs');
   const {readCurrentIdentity,readCurrentEvidence,readRetainedOriginals,readWorldState,readObservationPermit,runDevice,readCurrentRun,assertSourceCurrent,readExternalObservedThermal,assertExternalObservedThermalCurrent,readCurrentSourceBundle,readIndependentRunDurationMs,readCurrentHarvestAllowance,readCurrentHarvestCompletionState,seasonCompletionEvidence}=ports;
   const bThermal=typeof readExternalObservedThermal==='function'&&typeof assertExternalObservedThermalCurrent==='function';
   must((readExternalObservedThermal===undefined&&assertExternalObservedThermalCurrent===undefined||bThermal)&&
    (provider.origin_mode!==bHarvestOrigin||bThermal),'LOCAL_GENERIC_HARVEST_EXTERNAL_OBSERVED_THERMAL_PAIR_REQUIRED');
   adapter=await prepareManagerLocalGenericHarvestProviderV1({readerPool,writerPool,consent,current,readCurrentIdentity,readCurrentEvidence,readRetainedOriginals,readWorldState,readObservationPermit,runDevice,readCurrentRun,assertSourceCurrent,...(bThermal?{readExternalObservedThermal,assertExternalObservedThermalCurrent}:{}),...(provider.origin_mode===bHarvestOrigin&&typeof readCurrentSourceBundle==='function'?{readCurrentSourceBundle,...(typeof readIndependentRunDurationMs==='function'?{readIndependentRunDurationMs}:{}),...(typeof readCurrentHarvestAllowance==='function'&&typeof readCurrentHarvestCompletionState==='function'&&typeof seasonCompletionEvidence?.readCurrent==='function'&&typeof seasonCompletionEvidence?.assertCurrent==='function'?{readCurrentHarvestAllowance,readCurrentHarvestCompletionState,seasonCompletionEvidence}:{})}:{})});
   must(adapter?.harvestModel&&adapter.planning&&current(),'LOCAL_GENERIC_HARVEST_PROVIDER_NOT_ADMITTED');
   service.reader.planning=adapter.planning;
   return {reader:service.reader,harvestModel:adapter.harvestModel,close,ports:{clock:Date.now,virtual:{clock:Date.now,grantCurrent:async()=>false},resolveVirtualInputs:async()=>null,
    applyModeledReceipt:async()=>{throw Error('LOCAL_GENERIC_HARVEST_IRRIGATION_DENIED');},subscribe:adapter.subscribe??(()=>()=>{}),onOutcome(){},onError(e){console.error('LOCAL_GENERIC_HARVEST_HOLD',safeLocalGenericHarvestFailureV1(e));}}};
  }catch(e){await close();throw e;}
 }};
 return {genericModelRuntime,productPorts:deviceIds?{simulatedDeviceConnection:installation.simulatedDeviceConnection}:{},
  additionalAllowed(method,path){const b='/api/v1/manager/fields/'+profile.field_id+'/resources/device-connections';return !!deviceIds&&!!grant()&&(method==='GET'&&path===b||method==='POST'&&(path===b+'/batch'||deviceIds.some(d=>path===b+'/'+d)));},
  start(){if(!grant())console.log('LOCAL_GENERIC_HARVEST_NOT_ADMITTED','INDEPENDENT_HARVEST_PROVIDER_OR_GRANT_NOT_CURRENT');},
  async close(){closed=true;try{await provider?.close?.();}finally{await installation?.close?.();}}};
}
export async function prepareManagerLocalIsolatedModeledWorkV1({infrastructure,profile,readPolicy,readAdmission,generic=false,harvest=false,registeredHarvestProvider}){
 if(harvest){must(!generic,'LOCAL_GENERIC_HARVEST_IRRIGATION_DENIED');
  const installation=await prepareManagerLocalRegisteredHarvestInstallationV1({infrastructure,profile,readPolicy,readAdmission,registeredHarvestProvider});
  return createManagerLocalHarvestRuntimeV1({infrastructure,profile,readPolicy,readAdmission,registeredHarvestProvider,installation});}

 const {pool,readerPool,writerPool,installationPool}=infrastructure,actor_id='fdw_'+profile.subject,field={...profile.scope,field_id:profile.field_id};
 const live=()=>{const a=readAdmission(),w=a?.modeled_work;return a?.reference_only===false&&(generic?id(w?.generic_model_approval_ref)&&!Object.hasOwn(w,'purpose'):w?.purpose==='LIMITED_SIMULATED_IRRIGATION_TEST_ONLY')?a:null;};
 must(process.env.NODE_ENV!=='production'&&live(),'LOCAL_MODELED_WORK_EXPLICIT_ADMISSION_REQUIRED');
 must((await verifyManagerLocalI1ReaderPoolV1(readerPool)).status==='READER_ROLE_VERIFIED','LOCAL_MODELED_WORK_READ_ROLE_DENIED');
 must((await verifyManagerLocalI1ReaderPoolV1(pool)).reason==='LOCAL_I1_INDEPENDENT_READ_ONLY_ROLE_REQUIRED'&&(await verifyManagerLocalI1ReaderPoolV1(writerPool)).reason==='LOCAL_I1_INDEPENDENT_READ_ONLY_ROLE_REQUIRED','LOCAL_MODELED_WORK_ROLE_SEPARATION_REQUIRED');
 const devices=live()?.modeled_work?.devices?await prepareManagerLocalSimulatedDevicesV1({pool,writerPool,installationPool,profile,readAdmission:live}):null;
 must(generic||devices,'LOCAL_MODELED_WORK_DEVICE_ADMISSION_REQUIRED');
 let closed=false;
 const resolve=(scope,actor)=>{
  const a=live(),w=a?.modeled_work;
  if(closed||!a||!same(scope,field,fieldKeys)||!keys.every(k=>id(scope[k]))||actor!==actor_id||!id(a.approval_ref))return null;
  return {scope:{...scope},actor_id,owner_ref:a.approval_ref,valid_until_ms:Date.parse(a.expires_at),max_runtime_ms:a.max_runtime_ms,interval_ms:w.multi_cycle_approval_ref?5000:1000,
   max_model_water_m3:w.max_model_water_m3,max_model_operations:w.max_model_operations,...(w.multi_cycle_approval_ref?{multi_cycle_approval_ref:w.multi_cycle_approval_ref}:{}),mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false};
 };
 async function prepare(consent,isCurrent){
  const current=()=>{if(generic)return isCurrent()&&!!live()&&!closed&&Date.now()<consent.valid_until_ms;const r=resolve(consent.scope,consent.actor_id);return isCurrent()&&!!r&&r.owner_ref===consent.owner_ref&&r.valid_until_ms>=consent.valid_until_ms&&r.max_model_water_m3===consent.max_model_water_m3&&r.max_model_operations===consent.max_model_operations&&r.multi_cycle_approval_ref===consent.multi_cycle_approval_ref&&r.interval_ms===consent.interval_ms&&Date.now()<consent.valid_until_ms;};
  must(current()&&consent.reference_only!==true&&consent.test_only===true&&consent.production_hold===true&&consent.physical_execution===false&&(generic?id(consent.generic_model_approval_ref)&&consent.generic_model_approval_ref===live().modeled_work.generic_model_approval_ref:consent.max_model_operations===1&&!consent.multi_cycle_approval_ref||consent.max_model_operations===2&&id(consent.multi_cycle_approval_ref)&&consent.multi_cycle_approval_ref!==consent.owner_ref&&consent.multi_cycle_approval_ref!==consent.approval_ref)&&consent.max_model_water_m3>0,'LOCAL_MODELED_WORK_CONSENT_DENIED');
  const service=signedRetainedReader({pool:readerPool,profile,consent,current,basis:{select:()=>null,retained:()=>[]},actor_id,source_ref:consent.owner_ref});
  const {authority,getCredential}=service.reader;
  let science,source,asset,resource;
  const close=async()=>{asset?.close();await source?.close();await science?.close?.();await resource?.close?.();service.close();};
  try{
   const readCurrentProgram=async()=>{
    const token=await getCredential();must(token&&current(),'LOCAL_MODELED_WORK_SERVICE_DENIED');
    const a=await authority.authorize(token,field.field_id,'READ_FIELD_PROGRAM'),c=await readerPool.connect();
    try{
     await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
     const p=await readCurrentManagerProgramV1(c,a,consent.scope.program_id);
     must(p.fact_id===consent.scope.program_fact_id&&same(p.payload,consent.scope,keys.slice(0,6))&&p.source==='manager/field-program/v1','LOCAL_MODELED_WORK_PLAN_CHANGED');
     authority.assertCurrent(a,field.field_id,'READ_FIELD_PROGRAM');must(current(),'LOCAL_MODELED_WORK_REVOKED');await c.query('COMMIT');return p;
    }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
   };
   const identityReader=createManagerAutonomousNativeReaderV1(service.reader),world=live().modeled_work,sourceConfig=world.source;
   await readCurrentProgram();
   const serviceCurrent=async()=>{const token=await getCredential();return !!token&&authority.grantCurrent(token);};
   // Existing native Device Skill reader/connection adapter furnishes only
   // currently bound admitted resource facts. An admitted generic model
   // operation may wait without equipment/science; no fake resource, skill
   // or dose is substituted, and the original native Plan reader continues.
   const waitingRuntime=reason=>{
    const reader=service.reader,{program_fact_id,...scope}=consent.scope;
    reader.planning=resource?createManagerConnectedSimulatedResourcePlanningPortV1({db:pool,scope,program_fact_id,actor_id,consent_valid_until_ms:consent.valid_until_ms,
      grantCurrent:async()=>current()&&await serviceCurrent(),readConnectionGrant:devices.readConnectionGrant,readResourceAdmission:resource.readResourceAdmission}):{mode:'TEST_ONLY',readSimulatedResources:async()=>null};
    const clock=Date.now;
    console.log('LOCAL_GENERIC_MODEL_PROVIDER_WAIT',reason);
    return {reader,close,ports:{clock,virtual:{clock,grantCurrent:async()=>false},resolveVirtualInputs:async()=>null,
      applyModeledReceipt:async()=>{throw Error('GENERIC_MODELED_PROVIDER_NOT_CURRENT');},confirmModeledReceiptEffect:async()=>false,
      subscribe(){return ()=>{};},onOutcome(){},onError(e){console.error('LOCAL_GENERIC_MODEL_HOLD',e?.code??e?.name??'Error');}},
     async refreshRawScience(){if(!current())return;try{await resource?.refreshResourceState();}catch{console.log('LOCAL_GENERIC_MODEL_PROVIDER_WAIT','CURRENT_RESOURCE_UNAVAILABLE');}}};
   };
   if(generic&&(!devices||!sourceConfig||!world.science)){
    try{if(devices)resource=await devices.prepare(consent,current,serviceCurrent);}catch{resource=undefined;}
    return waitingRuntime(!devices?'CURRENT_DEVICE_PROVIDER_UNAVAILABLE':!sourceConfig?'CURRENT_NATIVE_SOURCE_UNAVAILABLE':'CURRENT_SCIENCE_PROVIDER_UNAVAILABLE');
   }
   try{
   const scope={...consent.scope,zone_id:sourceConfig.zone_id};
   const H=new Date(Math.floor(consent.created_at_ms/3600000)*3600000+3600000).toISOString();
   const multi=!generic&&consent.max_model_operations===2&&!!consent.multi_cycle_approval_ref,rolling=generic||multi;
   // A subsequent logical hour is learned only from the current genuine
   // publisher. The initial expected hour is a fallback for legacy one-shot
   // source status; it never manufactures a new source or advances wall time.
   let currentLogicalHour=null;
   // The owner admitted the model installation/source and science permit for
   // this fresh workspace before the plan existed. Only the verified current
   // native consent scope may bind these isolated source approvals.
   must(id(sourceConfig.zone_id)&&!Object.hasOwn(sourceConfig,'scope')&&!Object.hasOwn(world.science,'scope')&&!Object.hasOwn(world.science,'actor_id')&&sourceConfig.device_id===world.devices.soil_probe_id&&world.science.source_approval_ref===sourceConfig.approval_ref,'LOCAL_MODELED_WORK_SOURCE_SCOPE_DENIED');
   // The independent native device/resource adapter owns facility evidence.
   // It is prepared before science so the latter can consume the current
   // exact facility proof, without inventing a comparison or a dose.
   resource=await devices.prepare(consent,current,serviceCurrent);
   // Science derives stage and coefficient from independently retained model
   // history. MCFT owns actual observation/custody and true-hour publication.
   science=await prepareManagerLocalI1ScientificSourceV1({pool:readerPool,writerPool,profile,readPolicy,consent,current,scope,readAdmission:()=>{const w=live()?.modeled_work?.science;return w&&current()?{...w,scope,actor_id}:null;},
    readCurrentProgram,readCurrentThermalIdentity:identityReader.readCurrentThermalIdentity,
    readClosedHourSource:(...args)=>source?.readClosedHourSource(...args)??null,readPublishedPair:(...args)=>source?.readPublishedPair(...args)??null,
    assertPublishedPairCurrent:(...args)=>source?.assertPublishedPairCurrent(...args)===true,
    readSingleFacilitySupport:resource.readSingleFacilitySupport,assertSingleFacilitySupportCurrent:resource.assertSingleFacilitySupportCurrent});
   source=await prepareManagerLocalI1ClosedHourSimulationV1({writerPool,readerPool,scope,approval_ref:consent.approval_ref,
    started_at_ms:consent.created_at_ms,valid_until_ms:consent.valid_until_ms,current,sourceCurrent:()=>current()&&!!live(),worldAdmission:{...sourceConfig,scope,...(generic?{generic_model_approval_ref:consent.generic_model_approval_ref}:multi?{multi_cycle_approval_ref:consent.multi_cycle_approval_ref,cycle_limit:2}:{})},
    readStageKc:science.readStageKc,readDeviceBinding:devices.readDeviceBinding});
   const native=await prepareManagerLocalI1RetainedBasisV1({...noAuthority,pool:readerPool,profile,readPolicy,consent,current,authority,getCredential,source:science});
   must(native.status==='PREPARED_READER_ONLY','LOCAL_MODELED_WORK_NATIVE_SOURCE_ADMISSION_DENIED');
   const reader=native.readerConfig;let snapshotReader;
   asset=prepareManagerLocalSimulatedAssetV1({pool,consent,current,serviceCurrent,
    readConnectionGrant:devices.readConnectionGrant,...resource,readSnapshot:async()=>{const s=await snapshotReader.readSnapshot(),p=s.production_plan.sources.current_science_preview;
     if(rolling&&currentLogicalHour&&p.results?.irrigation?.status==='REFERENCE_EVALUATED'&&!loggedHourPreview.has(currentLogicalHour)){
      loggedHourPreview.add(currentLogicalHour);console.log(generic?'D32_NORMAL_PLAN_IRRIGATION_REFERENCE':'D25_NORMAL_PLAN_IRRIGATION_REFERENCE',JSON.stringify({program_fact_id:s.program_fact_id,logical_time:currentLogicalHour,status:p.results.irrigation.status,reference_summary:p.reference_summary?.irrigation_days??null,method_comparison:p.irrigation_method_comparison??null,test_only:true,action_authority:false}));
     }
     if(rolling&&currentLogicalHour&&p.irrigation_single_facility_refill_bound){
      const b=p.irrigation_single_facility_refill_bound,key=currentLogicalHour+':'+b.support_sha256;
      if(!loggedHourBounds.has(key)){loggedHourBounds.add(key);console.log(generic?'D32_NORMAL_PLAN_SINGLE_FACILITY_BOUND':'D25_NORMAL_PLAN_SINGLE_FACILITY_BOUND',JSON.stringify({program_fact_id:s.program_fact_id,logical_time:currentLogicalHour,bound:b,test_only:true,action_authority:false}));}
     }
     if(!loggedPreview&&p.results?.irrigation?.status==='REFERENCE_EVALUATED'){loggedPreview=true;console.log('D23_NORMAL_PLAN_IRRIGATION_REFERENCE',JSON.stringify({program_fact_id:s.program_fact_id,status:p.results.irrigation.status,reference_summary:p.reference_summary?.irrigation_days??null,method_comparison:p.irrigation_method_comparison??null,single_facility_refill_bound:p.irrigation_single_facility_refill_bound??null,test_only:true,action_authority:false}));}
     if(!loggedSingleFacility&&p.irrigation_single_facility_refill_bound){loggedSingleFacility=true;console.log('D24_NORMAL_PLAN_SINGLE_FACILITY_BOUND',JSON.stringify({program_fact_id:s.program_fact_id,bound:p.irrigation_single_facility_refill_bound,test_only:true,action_authority:false}));}return s;},latestObservationRef:source.latestObservationRef,
    applyWaterEffect:source.applyWaterEffect,subscribeRaw:source.subscribeRaw,...(rolling?{readCycleProof:source.readCycleProof}:{}),...(generic?{confirmWaterEffect:source.confirmWaterEffect}:{}),
    onOutcome(result){console.log('LOCAL_MODELED_WORK_OUTCOME',result?.status??'UNKNOWN',typeof result?.reason==='string'&&/^[A-Z0-9_]{1,128}$/.test(result.reason)?result.reason:null);},onError(error){console.error('LOCAL_MODELED_WORK_HOLD',error?.code??error?.name??'Error');}});
   let loggedResource=false,loggedPreview=false,loggedSingleFacility=false;const loggedHourPreview=new Set(),loggedHourBounds=new Set(),loggedHourResources=new Set();
   const planning={...asset.planning,async readSimulatedResources(...args){
    const r=await asset.planning.readSimulatedResources(...args);
    if(rolling&&currentLogicalHour&&r?.rows?.length&&!loggedHourResources.has(currentLogicalHour+':'+r.source_ref)){
     loggedHourResources.add(currentLogicalHour+':'+r.source_ref);console.log(generic?'D32_NORMAL_PLAN_CURRENT_SIMULATED_RESOURCE':'D25_NORMAL_PLAN_CURRENT_SIMULATED_RESOURCE',JSON.stringify({program_fact_id:consent.scope.program_fact_id,logical_time:currentLogicalHour,source_ref:r.source_ref,rows:r.rows.map(x=>({candidate_id:x.candidate_id,quantity_unit:x.quantity_unit,available_quantity:x.available_quantity})),test_only:true,action_authority:false}));
    }
    if(r?.rows?.length&&!loggedResource){loggedResource=true;console.log('D23_NORMAL_PLAN_CURRENT_SIMULATED_RESOURCE',JSON.stringify({program_fact_id:consent.scope.program_fact_id,source_ref:r.source_ref,rows:r.rows.map(x=>({candidate_id:x.candidate_id,quantity_unit:x.quantity_unit,available_quantity:x.available_quantity})),test_only:true,action_authority:false}));}
    return r;
   }};
   reader.planning=planning;snapshotReader=createManagerAutonomousNativeReaderV1(reader);

   let lastSourceStatus=null,lastScienceStatus=null;
   return {reader,ports:asset.ports,close,async refreshRawScience(){
    if(!current())throw Error('LOCAL_MODELED_WORK_REVOKED');
    try{await asset.refreshResourceState();}catch(e){if(!generic)throw e;science.clear();currentLogicalHour=null;return;}
    const result=await source.refresh().catch(e=>{if(!generic)throw e;return {status:'HOLD',reason:'CURRENT_NATIVE_SOURCE_UNAVAILABLE'};}),sourceStatus=result?.status+':'+(result?.reason??'');
    if(lastSourceStatus!==sourceStatus){lastSourceStatus=sourceStatus;console.log('LOCAL_MODELED_WORK_SOURCE',sourceStatus);}
    if(result?.status==='NATIVE_PAIR_RETAINED'){
     const reported=generic?source.readCurrentLogicalHour():multi?result.logical_time:H,now=Date.now(),ts=Date.parse(reported??'');
     const actualHour=Number.isFinite(ts)&&ts%3600000===0&&ts<=now&&(!rolling||source.readCurrentLogicalHour()===reported&&(!multi||[Date.parse(H),Date.parse(H)+3600000].includes(ts)));
     if(generic&&!actualHour){science.clear();currentLogicalHour=null;return;}must(actualHour,'LOCAL_MODELED_WORK_CURRENT_NATIVE_HOUR_REQUIRED');
     currentLogicalHour=reported;
     const r=await science.refresh({logical_time:reported}).catch(e=>{if(!generic)throw e;science.clear();return {status:'HOLD',reason:'CURRENT_SCIENCE_PROVIDER_UNAVAILABLE'};}),scienceStatus=r?.status+':'+(r?.reason??''),sciencePin=(rolling?reported+':':'')+scienceStatus;
     if(lastScienceStatus!==sciencePin){lastScienceStatus=sciencePin;console.log('LOCAL_MODELED_WORK_SCIENCE',scienceStatus,...(rolling?[reported]:[]));}
    }else if(rolling){if(currentLogicalHour!==null){currentLogicalHour=null;science.clear();}}
    else if(Date.now()>=Date.parse(H)){science.clear();}
   }};
   }catch(e){
    if(!generic||!current())throw e;
    // Independently admitted provider that cannot open on this current Plan
    // is not a host startup failure or execution permission. Keep original
    // reference reader + available resource port, with no capable action.
    asset?.close();asset=undefined;await source?.close();source=undefined;await science?.close?.();science=undefined;
    return waitingRuntime('CURRENT_INDEPENDENT_PROVIDER_NOT_APPLICABLE');
   }
  }catch(e){await close();throw e;}
 }
 const composition=generic?undefined:{...noAuthority,source_lane:'SIMULATED_DEV_ONLY',resolve,prepare};
 const genericModelRuntime=generic?{...noAuthority,
  readGrant(){const a=live(),w=a?.modeled_work;return a?{status:'ACTIVE',mode:'TEST_ONLY',production_hold:true,physical_execution:false,action_authority:false,scope:field,actor_id,owner_ref:a.approval_ref,valid_until_ms:Date.parse(a.expires_at),max_runtime_ms:a.max_runtime_ms,interval_ms:Math.max(5000,Math.ceil(a.max_runtime_ms/3000)),
    generic_model_approval_ref:w.generic_model_approval_ref,generic_model_allowed_kinds:w.generic_model_allowed_kinds,generic_model_max_cost:w.generic_model_max_cost,generic_model_currency:w.generic_model_currency,max_model_water_m3:w.max_model_water_m3,max_model_operations:w.max_model_operations}:null;},
  prepareModel:prepare}:undefined;
 return {...(generic?{genericModelRuntime}:{composition}),productPorts:devices?{simulatedDeviceConnection:devices.simulatedDeviceConnection}:{},
  additionalAllowed(method,path){const b='/api/v1/manager/fields/'+profile.field_id+'/resources/device-connections',d=live()?.modeled_work?.devices;return !!devices&&!!d&&(method==='GET'&&path===b||method==='POST'&&path===b+'/batch'||method==='POST'&&[d.soil_probe_id,d.reservoir_id].some(d=>id(d)&&path===b+'/'+d));},
  start(){},async close(){closed=true;await devices?.close?.();}};
}
