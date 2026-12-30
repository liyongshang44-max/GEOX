// Trusted composition of the SAME ordinary product route/native reader,
// FOP work_limits/fieldWork lifecycle and journal. Source adapters produce
// observed seedbed and stock/receipt facts; no adapter chooses a production
// stage, rate, timing, or manager authorization. No irrigation is admitted.
import {signedRetainedReader} from './manager-local-isolated-autonomy.mjs';
import {verifyManagerLocalI1ReaderPoolV1} from './manager-local-i1-retained-basis.mjs';
import {prepareManagerLocalPreseasonDevicesV1} from './manager-local-simulated-devices.mjs';
import {prepareManagerLocalPreseasonEnvironmentV1} from './manager-local-preseason-environment.mjs';
import {prepareManagerLocalPreseasonScientificSourceV1} from './manager-local-preseason-scientific-source.mjs';
import {createManagerAutonomousNativeReaderV1} from '../../../apps/server/src/services/manager_autonomous_native_reader_v1.ts';
import {readCurrentManagerProgramV1} from '../../../apps/server/src/domain/program/manager_field_program_v1.ts';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'],fieldKeys=keys.slice(0,4);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const same=(a,b,ks=keys)=>ks.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const must=(v,c)=>{if(!v)throw Error(c);};
const noAuthority={mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false};
export async function prepareManagerLocalIsolatedPreseasonWorkV1({infrastructure,profile,readPolicy,readAdmission}){
 const {pool,readerPool,writerPool,installationPool}=infrastructure,actor_id='fdw_'+profile.subject,field={...profile.scope,field_id:profile.field_id};
 const live=()=>{const a=readAdmission(),w=a?.modeled_work;return a?.reference_only===false&&w?.purpose==='LIMITED_SIMULATED_PRESEASON_TEST_ONLY'&&w.max_model_water_m3===0&&w.max_model_operations===0&&id(w.preseason_work_approval_ref)?a:null;};
 must(process.env.NODE_ENV!=='production'&&live(),'LOCAL_PRESEASON_EXPLICIT_ADMISSION_REQUIRED');
 must((await verifyManagerLocalI1ReaderPoolV1(readerPool)).status==='READER_ROLE_VERIFIED','LOCAL_PRESEASON_READ_ROLE_DENIED');
 must((await verifyManagerLocalI1ReaderPoolV1(pool)).reason==='LOCAL_I1_INDEPENDENT_READ_ONLY_ROLE_REQUIRED'&&(await verifyManagerLocalI1ReaderPoolV1(writerPool)).reason==='LOCAL_I1_INDEPENDENT_READ_ONLY_ROLE_REQUIRED','LOCAL_PRESEASON_ROLE_SEPARATION_REQUIRED');
 const devices=await prepareManagerLocalPreseasonDevicesV1({pool,writerPool,installationPool,profile,readAdmission:live});
 let closed=false;
 const resolve=(scope,actor)=>{
  const a=live(),w=a?.modeled_work;
  if(closed||!a||!same(scope,field,fieldKeys)||!keys.every(k=>id(scope[k]))||actor!==actor_id||!id(a.approval_ref))return null;
  return {scope:{...scope},actor_id,owner_ref:a.approval_ref,preseason_work_approval_ref:w.preseason_work_approval_ref,valid_until_ms:Date.parse(a.expires_at),max_runtime_ms:a.max_runtime_ms,interval_ms:1000,
   max_model_water_m3:0,max_model_operations:0,work_limits:structuredClone(w.work_limits),mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false};
 };
 const composition={...noAuthority,source_lane:'SIMULATED_DEV_ONLY',resolve,
 async prepare(consent,isCurrent){
  const current=()=>{const r=resolve(consent.scope,consent.actor_id);return isCurrent()&&!!r&&r.owner_ref===consent.owner_ref&&r.preseason_work_approval_ref===consent.preseason_work_approval_ref&&r.valid_until_ms>=consent.valid_until_ms&&
   r.max_model_water_m3===consent.max_model_water_m3&&r.max_model_operations===consent.max_model_operations&&digest(r.work_limits)===digest(consent.work_limits)&&r.interval_ms===consent.interval_ms&&Date.now()<consent.valid_until_ms;};
  must(current()&&consent.reference_only!==true&&consent.test_only===true&&consent.production_hold===true&&consent.physical_execution===false&&consent.max_model_water_m3===0&&consent.max_model_operations===0&&
   id(consent.preseason_work_approval_ref)&&consent.preseason_work_approval_ref!==consent.owner_ref&&consent.preseason_work_approval_ref!==consent.approval_ref&&!consent.multi_cycle_approval_ref&&!consent.scenario_calendar&&!consent.harvest_observation_limit,
   'LOCAL_PRESEASON_CONSENT_DENIED');
  const basis={select:()=>null,retained:()=>[]};
  const service=signedRetainedReader({pool:readerPool,profile,consent,current,basis,actor_id,source_ref:consent.owner_ref}),{authority,getCredential}=service.reader;
  let source,science,resource;
  const close=async()=>{await source?.close();science?.clear?.();await resource?.close?.();service.close();};
  try{
   const readCurrentProgram=async()=>{
    const token=await getCredential();must(token&&current(),'LOCAL_PRESEASON_SERVICE_DENIED');
    const a=await authority.authorize(token,field.field_id,'READ_FIELD_PROGRAM'),c=await readerPool.connect();
    try{
     await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const p=await readCurrentManagerProgramV1(c,a,consent.scope.program_id);
     must(p.fact_id===consent.scope.program_fact_id&&same(p.payload,consent.scope,keys.slice(0,6))&&p.source==='manager/field-program/v1'&&p.payload.crop_code==='CORN'&&!p.payload.manager_reported_sowing,'LOCAL_PRESEASON_PLAN_CHANGED');
     authority.assertCurrent(a,field.field_id,'READ_FIELD_PROGRAM');must(current(),'LOCAL_PRESEASON_REVOKED');await c.query('COMMIT');return p;
    }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
   };
   await readCurrentProgram();
   const identityReader=createManagerAutonomousNativeReaderV1(service.reader),world=live().modeled_work,scope={...consent.scope},sourceConfig=world.source;
   must(!Object.hasOwn(sourceConfig,'scope')&&!Object.hasOwn(world.science,'scope')&&!Object.hasOwn(world.science,'actor_id')&&sourceConfig.device_id===world.devices.soil_probe_id&&world.science.source_approval_ref===sourceConfig.approval_ref,'LOCAL_PRESEASON_SOURCE_SCOPE_DENIED');
   source=await prepareManagerLocalPreseasonEnvironmentV1({writerPool,readerPool,scope,approval_ref:consent.approval_ref,started_at_ms:consent.created_at_ms,valid_until_ms:consent.valid_until_ms,
    current,sourceCurrent:()=>current()&&!!live(),worldAdmission:{...sourceConfig,scope},readDeviceBinding:devices.readDeviceBinding});
   science=await prepareManagerLocalPreseasonScientificSourceV1({pool:readerPool,writerPool,profile,readPolicy,consent,current,scope,readAdmission:()=>{const w=live()?.modeled_work?.science;return w&&current()?{...w,scope,actor_id}:null;},
    readCurrentProgram,readCurrentThermalIdentity:identityReader.readCurrentThermalIdentity,readSeedbedPair:(...args)=>source.readSeedbedPair(...args),assertSeedbedPairCurrent:(...args)=>source.assertSeedbedPairCurrent(...args)===true});
   basis.readProductionScienceInputs=science.readProductionScienceInputs;
   const serviceCurrent=async()=>{const token=await getCredential();return !!token&&authority.grantCurrent(token);};
   resource=await devices.prepare(consent,current,serviceCurrent,{assertSourceCurrent:ref=>source.assertSourceCurrent(ref)});
   const old=resource.fieldWork,mustFn=fn=>typeof fn==='function';
   must(resource.planning&&old&&mustFn(old.applyModeledReceipt)&&mustFn(old.confirmModeledReceiptEffect)&&mustFn(source.applyWorkReceipt)&&mustFn(source.confirmWorkReceiptEffect),'LOCAL_PRESEASON_DURABLE_EFFECT_PORTS_REQUIRED');
   let lastScienceStatus=null,lastResource=null;
   const planning={...resource.planning,async readSimulatedResources(...args){
    const r=await resource.planning.readSimulatedResources(...args);
    if(r?.rows?.length&&r.source_ref!==lastResource){lastResource=r.source_ref;console.log('D26_NORMAL_PRESEASON_CURRENT_RESOURCE',JSON.stringify({program_fact_id:scope.program_fact_id,source_ref:r.source_ref,rows:r.rows.map(x=>({candidate_id:x.candidate_id,quantity_unit:x.quantity_unit,available_quantity:x.available_quantity})),test_only:true,action_authority:false}));}
    return r;
   }};
   const fieldWork={...old,async applyModeledReceipt(receipt){
    // Existing FOP first independently verifies and persists WORK_RECEIPT.
    // Independent resource source applies absolute simulated stock; MCFT
    // confirms matching retained receipt event and invalidates NOT_SOWN
    // only when actual modeled sowing feedback succeeds.
    if(!current())return null;const event=await old.applyModeledReceipt(receipt);
    if(!event||!current())return null;const next=await source.applyWorkReceipt(receipt,event);
    if(!next||!current())return null;
    console.log('D26_NORMAL_PRESEASON_VERIFIED_EFFECT',JSON.stringify({program_fact_id:scope.program_fact_id,candidate_id:receipt.prepared?.candidate_id,receipt_id:receipt.receipt_id,source_event_ref:event,followup_ref:typeof next==='string'?next:event,test_only:true,physical_execution:false}));
    return typeof next==='string'?next:event;
   },async confirmModeledReceiptEffect(receipt){return current()&&await old.confirmModeledReceiptEffect(receipt)&&await source.confirmWorkReceiptEffect(receipt);}};
   return {reader:{...service.reader,planning},fieldWork,close,
    async refreshRawScience(){if(!current())throw Error('LOCAL_PRESEASON_REVOKED');await resource.refreshResourceState();await source.refresh();
     const r=await science.refresh(),status=(r?.status??'UNKNOWN')+':'+(r?.reason??'');if(lastScienceStatus!==status){lastScienceStatus=status;console.log('LOCAL_PRESEASON_SCIENCE',status);}},
    ports:{clock:Date.now,virtual:{clock:Date.now,grantCurrent:async()=>false},resolveVirtualInputs:async()=>null,applyModeledReceipt:async()=>null,
     subscribe:fn=>source.subscribeRaw(fn),onOutcome(result){console.log('LOCAL_PRESEASON_OUTCOME',result?.status??'UNKNOWN');},onError(error){console.error('LOCAL_PRESEASON_HOLD',error?.code??error?.name??'Error');}}};
  }catch(e){await close();throw e;}
 }};
 return {composition,productPorts:{simulatedDeviceConnection:devices.simulatedDeviceConnection},
  additionalAllowed(method,path){const a=live(),b='/api/v1/manager/fields/'+profile.field_id+'/resources/device-connections';return !!a&&(method==='GET'&&path===b||method==='POST'&&path===b+'/batch'||method==='POST'&&[a.modeled_work.devices.soil_probe_id,a.modeled_work.devices.seed_drill_id,a.modeled_work.devices.fertilizer_applicator_id].some(d=>id(d)&&path===b+'/'+d));},
  start(){},async close(){closed=true;await devices.close?.();}};
}
