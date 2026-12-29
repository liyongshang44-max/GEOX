// Same normal manager executable/reader/FOP lifecycle and durable season journal.
// Trusted adapter composition only: independently admitted raw virtual world
// may advance modeled days, never the wall clock or choose a crop stage/dose.
import {signedRetainedReader} from './manager-local-isolated-autonomy.mjs';
import {prepareManagerLocalI1RetainedBasisV1,verifyManagerLocalI1ReaderPoolV1} from './manager-local-i1-retained-basis.mjs';
import {prepareManagerLocalPreseasonEnvironmentV1} from './manager-local-preseason-environment.mjs';
import {prepareManagerLocalPreseasonScientificSourceV1} from './manager-local-preseason-scientific-source.mjs';
import {prepareManagerLocalI1ClosedHourSimulationV1} from './manager-local-i1-closed-hour-simulation.mjs';
import {prepareManagerLocalI1ScientificSourceV1} from './manager-local-i1-scientific-source.mjs';
import {buildManagerLocalModeledCalendarV1,prepareManagerLocalModeledCalendarSourceV1} from './manager-local-modeled-calendar-source.mjs';
import {prepareManagerLocalModeledHarvestReferenceV1} from './manager-local-modeled-harvest-reference.mjs';
import {prepareManagerLocalScenarioNTopSourceV1} from './manager-local-season-n-top-source.mjs';
import {projectManagerModeledNTopQualificationV1} from '../../../apps/server/src/domain/program/manager_modeled_n_top_qualification_v1.ts';
import {prepareManagerLocalSeasonDevicesV1} from './manager-local-simulated-devices.mjs';
import {prepareManagerLocalSimulatedAssetV1} from '../../../apps/server/src/services/manager_local_simulated_asset_v1.ts';
import {createManagerAutonomousNativeReaderV1} from '../../../apps/server/src/services/manager_autonomous_native_reader_v1.ts';
import {readCurrentManagerProgramV1} from '../../../apps/server/src/domain/program/manager_field_program_v1.ts';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {validateSimulatedScenarioHistoryIntegrityV1} from '../../../apps/server/src/services/manager_simulated_scenario_calendar_v1.ts';
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'],fieldKeys=keys.slice(0,4);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const same=(a,b,ks=keys)=>ks.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const must=(v,c)=>{if(!v)throw Error(c);};
const noAuthority={mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false};
const clean=x=>structuredClone(x);
const prefixCurrent=(old,next)=>!!old&&!!next&&digest(old.calendar)===digest(next.calendar)&&
 digest(old.input)===digest(next.input)&&validateSimulatedScenarioHistoryIntegrityV1(old.calendar,old.history)&&validateSimulatedScenarioHistoryIntegrityV1(next.calendar,next.history)&&
 old.history.admissions.length<=next.history.admissions.length&&old.history.admissions.every((a,i)=>a.admission_sha256===next.history.admissions[i]?.admission_sha256)&&
 old.history.admissions.at(-1)?.modeled_day===next.history.admissions.at(-1)?.modeled_day;
// The Asset adapter below is exclusively the irrigation lane. Its current
// source must not be overwritten by another independent measure's trigger.
// The N_TOP notification and qualification/phenotype checks stay separate.
export function readManagerLocalSeasonWaterObservationRefV1({rootSource}){
 return rootSource?.latestObservationRef()??null;
}
// The original thermal projection binds actual immutable temperature custody.
// A later same-day soil observation can extend the journal without changing
// the already-bound thermal input. A new modeled day or any correction
// invalidates earlier projected proof; never silently reuse another H.
export async function prepareManagerLocalIsolatedSeasonWorkV1({infrastructure,profile,readPolicy,readAdmission}){
 const {pool,readerPool,writerPool,installationPool}=infrastructure,actor_id='fdw_'+profile.subject,field={...profile.scope,field_id:profile.field_id};
 const live=()=>{const a=readAdmission(),w=a?.modeled_work;return a?.reference_only===false&&w?.purpose==='LIMITED_SIMULATED_SEASON_TEST_ONLY'&&w.max_model_operations===1&&w.max_model_water_m3>0&&id(w.preseason_work_approval_ref)&&id(w.season_work_approval_ref)?a:null;};
 must(process.env.NODE_ENV!=='production'&&live(),'LOCAL_SEASON_EXPLICIT_ADMISSION_REQUIRED');
 must((await verifyManagerLocalI1ReaderPoolV1(readerPool)).status==='READER_ROLE_VERIFIED','LOCAL_SEASON_READ_ROLE_DENIED');
 must((await verifyManagerLocalI1ReaderPoolV1(pool)).reason==='LOCAL_I1_INDEPENDENT_READ_ONLY_ROLE_REQUIRED'&&(await verifyManagerLocalI1ReaderPoolV1(writerPool)).reason==='LOCAL_I1_INDEPENDENT_READ_ONLY_ROLE_REQUIRED','LOCAL_SEASON_ROLE_SEPARATION_REQUIRED');
 const devices=await prepareManagerLocalSeasonDevicesV1({pool,writerPool,installationPool,profile,readAdmission:live});
 let closed=false;
 const resolve=(scope,actor)=>{
  const a=live(),w=a?.modeled_work;
  if(closed||!a||!same(scope,field,fieldKeys)||!keys.every(k=>id(scope[k]))||actor!==actor_id||!id(a.approval_ref))return null;
  try{
   const d=w.devices,scenario_calendar=buildManagerLocalModeledCalendarV1({scope,crop_code:'CORN',admission:w.source.calendar,deviceIds:{seedbed:d.soil_probe_id,rootzone:d.rootzone_probe_id,weather:d.weather_station_id,seed:d.seed_drill_id,fertilizer:d.fertilizer_applicator_id,...(d.review_sources?{review_sources:d.review_sources}:{})}});
   return {scope:{...scope},actor_id,owner_ref:a.approval_ref,season_work_approval_ref:w.season_work_approval_ref,preseason_work_approval_ref:w.preseason_work_approval_ref,
    ...(w.n_top_work_approval_ref?{n_top_work_approval_ref:w.n_top_work_approval_ref}:{}),
    valid_until_ms:Date.parse(a.expires_at),max_runtime_ms:a.max_runtime_ms,interval_ms:5000,max_model_water_m3:w.max_model_water_m3,max_model_operations:1,
    work_limits:clean(w.work_limits),scenario_calendar,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false};
  }catch{return null;}
 };
 const composition={...noAuthority,source_lane:'SIMULATED_DEV_ONLY',resolve,
 async prepare(consent,isCurrent){
  const current=()=>{const r=resolve(consent.scope,consent.actor_id);return isCurrent()&&!!r&&r.owner_ref===consent.owner_ref&&r.preseason_work_approval_ref===consent.preseason_work_approval_ref&&r.season_work_approval_ref===consent.season_work_approval_ref&&r.n_top_work_approval_ref===consent.n_top_work_approval_ref&&
   r.valid_until_ms>=consent.valid_until_ms&&r.max_model_water_m3===consent.max_model_water_m3&&r.max_model_operations===consent.max_model_operations&&digest(r.work_limits)===digest(consent.work_limits)&&digest(r.scenario_calendar)===digest(consent.scenario_calendar)&&r.interval_ms===consent.interval_ms&&Date.now()<consent.valid_until_ms;};
  must(current()&&consent.reference_only!==true&&consent.test_only===true&&consent.production_hold===true&&consent.physical_execution===false&&consent.max_model_water_m3>0&&consent.max_model_operations===1&&
   consent.scenario_calendar&&!consent.multi_cycle_approval_ref&&!consent.harvest_observation_limit&&consent.valid_until_ms-consent.created_at_ms>=2*3600000,
   'LOCAL_SEASON_CONSENT_DENIED');
  const basis={select:()=>null,retained:()=>[]};
  const service=signedRetainedReader({pool:readerPool,profile,consent,current,basis,actor_id,source_ref:consent.owner_ref}),{authority,getCredential}=service.reader;
  const listeners=new Set(),notify=ref=>{if(id(ref))for(const fn of listeners)try{fn(ref);}catch{}};
  let seedSource,seedScience,calendarSource,rootSource,rootScience,nTopSource,harvestSource,resource,asset,unsubscribeSeed,unsubscribeRoot,journal,latestThermal=null,latestCalendar=null,rootActivated=false;
  const pins=new Map(),close=async()=>{unsubscribeSeed?.();unsubscribeRoot?.();listeners.clear();asset?.close();await rootSource?.close();await seedSource?.close();await nTopSource?.close?.();await harvestSource?.close?.();await calendarSource?.close?.();seedScience?.clear();rootScience?.clear();await resource?.close();service.close();};
  try{
   const readCurrentProgram=async()=>{
    const token=await getCredential();must(token&&current(),'LOCAL_SEASON_SERVICE_DENIED');
    const a=await authority.authorize(token,field.field_id,'READ_FIELD_PROGRAM'),c=await readerPool.connect();
    try{
     await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const p=await readCurrentManagerProgramV1(c,a,consent.scope.program_id);
     must(p.fact_id===consent.scope.program_fact_id&&same(p.payload,consent.scope,keys.slice(0,6))&&p.source==='manager/field-program/v1'&&p.payload.crop_code==='CORN'&&!p.payload.manager_reported_sowing,'LOCAL_SEASON_PLAN_CHANGED');
     authority.assertCurrent(a,field.field_id,'READ_FIELD_PROGRAM');must(current(),'LOCAL_SEASON_REVOKED');await c.query('COMMIT');return p;
    }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
   };
   await readCurrentProgram();
   const identityReader=createManagerAutonomousNativeReaderV1(service.reader),world=live().modeled_work,scope={...consent.scope},rootScope={...scope,zone_id:world.source.rootzone.zone_id},calendar=consent.scenario_calendar;
   const readAdmission=()=>live()?.modeled_work,admission=(kind,target)=>{const x=readAdmission()?.science?.[kind];return x&&current()?{...x,scope:target,actor_id}:null;};
   const serviceCurrent=async()=>{const token=await getCredential();return !!token&&authority.grantCurrent(token);};
   calendarSource=await prepareManagerLocalModeledCalendarSourceV1({writerPool,readerPool,scope,approval_ref:consent.approval_ref,calendar,admission:world.source.calendar,started_at_ms:consent.created_at_ms,valid_until_ms:consent.valid_until_ms,
    current,sourceCurrent:()=>current()&&!!live(),readDeviceBinding:devices.readDeviceBinding,readSowingTransitionProof:()=>seedSource?.readSowingTransitionProof()??null});
   seedSource=await prepareManagerLocalPreseasonEnvironmentV1({writerPool,readerPool,scope,approval_ref:consent.approval_ref,started_at_ms:consent.created_at_ms,valid_until_ms:consent.valid_until_ms,
    current,sourceCurrent:()=>current()&&!!live(),worldAdmission:{...world.source.preseason,scope},readDeviceBinding:devices.readDeviceBinding,calendarSource});
   seedScience=await prepareManagerLocalPreseasonScientificSourceV1({pool:readerPool,writerPool,profile,readPolicy,consent,current,scope,readAdmission:()=>admission('preseason',scope),
    readCurrentProgram,readCurrentThermalIdentity:identityReader.readCurrentThermalIdentity,readSeedbedPair:(...args)=>seedSource.readSeedbedPair(...args),assertSeedbedPairCurrent:(...args)=>seedSource.assertSeedbedPairCurrent(...args)===true});
   const modeledNTop=!!consent.n_top_work_approval_ref;
   const nTopReviewDay=()=>{const h=latestCalendar?.history,day=latestCalendar?.modeled_day;return !!h&&['leaf_collar_count','sample_nmin','n_top_trafficable','n_top_weather_access'].every(metric=>h.admissions.some(a=>a.kind==='OBSERVATION'&&a.modeled_day===day&&a.primary_metric===metric));};
   resource=await devices.prepare(consent,current,serviceCurrent,{assertSourceCurrent:async ref=>await seedSource.assertSourceCurrent(ref)||modeledNTop&&await calendarSource.assertNTopTriggerCurrent(ref)===true,...(modeledNTop?{assertNTopSourceCurrent:ref=>calendarSource.assertNTopPhenotypeSourceCurrent(ref)===true}:{}),recordRawEvent:async x=>{const annotated=await calendarSource.annotateRaw(x);if(!annotated)return false;return modeledNTop&&x.expected_modeled_day?!!journal&&await calendarSource.flush(journal):true;},...(world.nutrition?{readCurrentModeledDay:()=>calendarSource.readCurrentModeledDay()}: {})});
   if(world.nutrition){try{
    nTopSource=await prepareManagerLocalScenarioNTopSourceV1({writerPool,pool:readerPool,profile,readPolicy,consent,current,calendar,
     readAdmission:()=>{const p=readAdmission()?.nutrition;return p&&current()?{...p,scope,actor_id}:null;},readSourceAdmission:()=>calendarSource.readNTopSourceAdmission(),assertSourceAdmissionCurrent:r=>calendarSource.assertNTopSourceAdmissionCurrent(r)===true,
     readPreseasonAdmission:()=>admission('preseason',scope),readCurrentProgram,readCurrentThermalIdentity:identityReader.readCurrentThermalIdentity});
    console.log('D28_NORMAL_N_TOP_REFERENCE_SOURCE_RETAINED',JSON.stringify({program_fact_id:scope.program_fact_id,proof:nTopSource.proof,test_only:true,action_authority:false}));
   }catch(e){if(!modeledNTop&&e?.message!=='LOCAL_N_TOP_INDEPENDENT_REFERENCE_NOT_CURRENT')throw e;console.log('D28_NORMAL_N_TOP_REFERENCE_SOURCE_HOLD',JSON.stringify({program_fact_id:scope.program_fact_id,reason:e?.message==='LOCAL_N_TOP_INDEPENDENT_REFERENCE_NOT_CURRENT'?e.message:'MODEL_N_TOP_REFERENCE_SOURCE_UNAVAILABLE',test_only:true,action_authority:false}));}}
   const currentModeledNTopAdmission=()=>{const p=readAdmission()?.n_top_modeled_work;return modeledNTop&&p&&current()?{...p,scope,actor_id,consent_approval_ref:consent.approval_ref}:null;};
   let lastNTopStatus=null,issuedNTopQualification=null;
   const reportNTop=(reason,extra={})=>{if(lastNTopStatus!==reason){lastNTopStatus=reason;console.log('D30_NORMAL_MODELED_N_TOP_QUALIFICATION',JSON.stringify({program_fact_id:scope.program_fact_id,reason,...extra,test_only:true,physical_execution:false,action_authority:false}));}};
   // Consume the original journal's current retained N_TOP review and the
   // independent phenotype interval. No new reference/quantity is minted
   // by the product host. Missing/revoked/late inputs leave ordinary WAIT.
   const assertModeledNTopQualificationCurrent=q=>{
    try{const issued=issuedNTopQualification;
     return !!issued&&!!q&&current()&&nTopReviewDay()&&digest(q)===digest(issued.qualification)&&digest(currentModeledNTopAdmission())===digest(issued.permit)&&
      Date.now()<q.valid_until_ms&&Date.now()<q.window.end_ms&&calendarSource.assertNTopPhenotypeProofCurrent(issued.proof)===true&&nTopSource.assertCurrent();
    }catch{return false;}
   };
   const readEngineeringQualifications=async(reqScope,program)=>{
    if(!modeledNTop||!current()||!same(reqScope,scope,keys.slice(0,6))||program!==scope.program_fact_id||!journal||!nTopSource||!nTopReviewDay())return [];
    try{
     const proof=await calendarSource.readNTopPhenotypeProof(),record=await journal.readCurrentNTopReviewRecord(),permit=currentModeledNTopAdmission();
     if(!proof||!record||!permit||!current()||!nTopSource.assertCurrent()){reportNTop('CURRENT_REVIEW_OR_PHENOTYPE_OR_OWNER_SOURCE_UNAVAILABLE');return [];}
     const nutrition_source={approval_ref:world.nutrition.approval_ref,raw_source_approval_ref:world.source.calendar.n_top.approval_ref,proof:nTopSource.proof,sample_support:nTopSource.context.sample_support};
     const result=projectManagerModeledNTopQualificationV1({review:record.review,review_input:record.review_input,consent,admission:permit,nutrition_source,phenotype:proof,wall_now_ms:Date.now(),
      assertReviewCurrent:(review,review_input)=>current()&&nTopReviewDay()&&digest(review)===digest(record.review)&&digest(review_input)===digest(record.review_input)&&calendarSource.assertNTopPhenotypeProofCurrent(proof)===true,
      assertPhenotypeCurrent:r=>calendarSource.assertNTopPhenotypeProofCurrent(r)===true,
      assertAdmissionCurrent:r=>current()&&digest(r)===digest(currentModeledNTopAdmission()),assertNutritionCurrent:()=>current()&&nTopSource.assertCurrent()});
     if(result?.status!=='MODEL_N_TOP_QUALIFIED'||!result.qualification){reportNTop(result?.reason??'MODEL_N_TOP_REFERENCE_NOT_CURRENT');return [];}
     const q=result.qualification;issuedNTopQualification={qualification:clean(q),permit:clean(permit),proof:clean(proof)};if(!assertModeledNTopQualificationCurrent(q))return [];
     reportNTop('MODEL_N_TOP_QUALIFIED',{contract_sha256:q.contract_sha256,review_sha256:q.review_sha256,phenotype_proof_sha256:q.phenotype_proof_sha256,source_event_ref:q.source_event_ref,model_qualification:q.model_qualification,real_method_qualification:q.real_method_qualification});
     return [q];
    }catch(e){reportNTop('MODEL_N_TOP_SOURCE_RECHECK_UNAVAILABLE');return [];}
   };
   if(world.harvest){
    // Current reviewed source manifest is fact-only and original rights are
    // absent; the independent adapter returns exact reason rather than an
    // invented source or technical capability. No execution/quantity route.
    harvestSource=await prepareManagerLocalModeledHarvestReferenceV1({scope,consent,calendar,
     readAdmission:()=>{const p=readAdmission()?.harvest;return p&&current()?{...p,scope,actor_id}:null;},
     readHarvestSourceAdmission:()=>calendarSource.readHarvestSourceAdmission(),
     assertHarvestSourceAdmissionCurrent:r=>calendarSource.assertHarvestSourceAdmissionCurrent(r),
     readCurrentProgram,clock:Date.now,grantCurrent:current});
   }
   const readCurrentModel=async({scope:s,logical_time:H})=>{
    if(!current()||!same(s,rootScope,[...keys,'zone_id'])||!latestThermal||!id(H))return null;
    const actual=await calendarSource.readCalendarState(),candidate=latestThermal;latestCalendar=actual;
    if(!actual?.source_current||!actual.sowing_transition_proof||digest(actual.history)!==digest(candidate.history)||!current())return null;
    const existing=pins.get(H);if(existing)return prefixCurrent(existing,candidate)?clean(existing):null;
    pins.set(H,clean(candidate));return clean(candidate);
   };
   const assertCurrentModel=record=>current()&&!!latestThermal&&!!latestCalendar?.source_current&&!!latestCalendar?.sowing_transition_proof&&
    [...pins.values()].some(p=>digest(p)===digest(record)&&prefixCurrent(p,latestThermal))&&prefixCurrent(record,{...latestThermal,history:latestCalendar.history});
   rootScience=await prepareManagerLocalI1ScientificSourceV1({pool:readerPool,writerPool,profile,readPolicy,consent,current,scope:rootScope,readAdmission:()=>admission('season',rootScope),
    readCurrentProgram,readCurrentThermalIdentity:identityReader.readCurrentThermalIdentity,readModeledThermal:readCurrentModel,assertModeledThermalCurrent:assertCurrentModel,
    readClosedHourSource:(...args)=>rootSource?.readClosedHourSource(...args)??null,readPublishedPair:(...args)=>rootSource?.readPublishedPair(...args)??null,assertPublishedPairCurrent:(...args)=>rootSource?.assertPublishedPairCurrent(...args)===true,
    readSingleFacilitySupport:resource.readSingleFacilitySupport,assertSingleFacilitySupportCurrent:resource.assertSingleFacilitySupportCurrent});
   const thermal_catalog=await rootScience.readModeledThermalCatalog();must(Array.isArray(thermal_catalog)&&thermal_catalog.length>0,'LOCAL_SEASON_MODELED_POLICY_NOT_ADMITTED');
   const native=await prepareManagerLocalI1RetainedBasisV1({...noAuthority,pool:readerPool,profile,readPolicy,consent,current,authority,getCredential,source:rootScience});
   must(native.status==='PREPARED_READER_ONLY','LOCAL_SEASON_NATIVE_READER_DENIED');
   const nativeBasis=native.readerConfig.sources.basis;
   basis.select=(...args)=>rootActivated?nativeBasis.select(...args):null;
   basis.retained=(...args)=>rootActivated?nativeBasis.retained(...args):[];
   basis.readProductionScienceInputs=(a,p,e,tr,mode,pins)=>rootActivated?nativeBasis.readProductionScienceInputs(a,p,e,tr,mode,pins):seedScience.readProductionScienceInputs(a,p,e,tr,mode,pins);
   const reader=service.reader;let snapshotReader,loggedBound=false,loggedReference=false,loggedStage=null;
   asset=prepareManagerLocalSimulatedAssetV1({pool,consent,current,serviceCurrent,readConnectionGrant:devices.readConnectionGrant,...resource,
    readCurrentSeasonResources:resource.planning.readSimulatedResources,
    readSnapshot:async()=>{const s=await snapshotReader.readSnapshot(),p=s.production_plan.sources.current_science_preview;
     if(!loggedReference&&p.results?.irrigation?.status==='REFERENCE_EVALUATED'){loggedReference=true;console.log('D27_NORMAL_PLAN_IRRIGATION_REFERENCE',JSON.stringify({program_fact_id:s.program_fact_id,status:p.results.irrigation.status,reference_summary:p.reference_summary?.irrigation_days??null,test_only:true,action_authority:false}));}
     if(!loggedBound&&p.irrigation_single_facility_refill_bound){loggedBound=true;console.log('D27_NORMAL_PLAN_SINGLE_FACILITY_BOUND',JSON.stringify({program_fact_id:s.program_fact_id,bound:p.irrigation_single_facility_refill_bound,test_only:true,action_authority:false}));}return s;},
    latestObservationRef:()=>readManagerLocalSeasonWaterObservationRefV1({rootSource}),applyWaterEffect:r=>rootSource?.applyWaterEffect(r)??null,subscribeRaw:fn=>{listeners.add(fn);return()=>listeners.delete(fn);},
    readCycleProof:ref=>rootSource?.readCycleProof(ref)??null,readSowingTransitionProof:()=>seedSource.readSowingTransitionProof(),
    onOutcome(r){console.log('LOCAL_SEASON_OUTCOME',r?.status??'UNKNOWN',r?.reason??null);},onError(e){console.error('LOCAL_SEASON_HOLD',e?.code??e?.name??'Error');}});
   let lastResource=null;
   const planning={...resource.planning,async readSimulatedResources(...args){const r=await resource.planning.readSimulatedResources(...args);
    if(r?.rows?.length&&r.source_ref!==lastResource){lastResource=r.source_ref;console.log('D27_NORMAL_PLAN_CURRENT_RESOURCES',JSON.stringify({program_fact_id:scope.program_fact_id,source_ref:r.source_ref,rows:r.rows.map(x=>({candidate_id:x.candidate_id,quantity_unit:x.quantity_unit,available_quantity:x.available_quantity})),test_only:true,action_authority:false}));}return r;}};
   reader.planning=planning;snapshotReader=createManagerAutonomousNativeReaderV1(reader);
   const old=resource.fieldWork;
   must(old&&typeof old.applyModeledReceipt==='function'&&typeof old.confirmModeledReceiptEffect==='function','LOCAL_SEASON_DURABLE_WORK_EFFECT_REQUIRED');
   const fieldWork={...old,...(modeledNTop?{ports:{...old.ports,readEngineeringQualifications},assertModeledNTopQualificationCurrent}:{}),async applyModeledReceipt(receipt){
    if(!current()||!journal)return null;
    const event=await old.applyModeledReceipt(receipt);if(!event||!current())return null;
    // This is a native simulated nutrient applicator result, not a seedbed
    // change. Its independent stock+normalized native receipt is verified by
    // Asset; calendar admission remains original and no phenotype changed.
    if(modeledNTop&&receipt.prepared.candidate_id==='TEST_ONLY_N_TOP_WORK'&&receipt.prepared.kind==='TOP_DRESSING_SIMULATION'){
     if(!await calendarSource.flush(journal)||!current()||!await old.confirmModeledReceiptEffect(receipt))return null;
     console.log('D30_NORMAL_MODELED_N_TOP_VERIFIED_EFFECT',JSON.stringify({program_fact_id:scope.program_fact_id,receipt_id:receipt.receipt_id,followup_ref:event,test_only:true,physical_execution:false,actual_quantity:null}));
     return event;
    }
    const next=await seedSource.applyWorkReceipt(receipt,event);if(!next||!current())return null;
    await calendarSource.flush(journal);if(!current())return null;
    console.log('D27_NORMAL_PRESEASON_VERIFIED_EFFECT',JSON.stringify({program_fact_id:scope.program_fact_id,candidate_id:receipt.prepared.candidate_id,receipt_id:receipt.receipt_id,followup_ref:next,test_only:true,physical_execution:false}));
    return next;
   },async confirmModeledReceiptEffect(receipt){return current()&&await old.confirmModeledReceiptEffect(receipt)&&(modeledNTop&&receipt.prepared.candidate_id==='TEST_ONLY_N_TOP_WORK'&&receipt.prepared.kind==='TOP_DRESSING_SIMULATION'||await seedSource.confirmWorkReceiptEffect(receipt));}};
   unsubscribeSeed=seedSource.subscribeRaw(notify);
   const scenarioScience={thermal_catalog,...(world.harvest?{harvest_decision_review:true,harvest_reference_reader:()=>harvestSource.readReference()}:{}),
    async refreshPreseason(){await seedScience.refresh();},
    setModeledThermal(value){
     if(!current()||!value||!validateSimulatedScenarioHistoryIntegrityV1(calendar,value.history)||digest(value.calendar)!==digest(calendar)||value.input.program_fact_id!==scope.program_fact_id){latestThermal=null;pins.clear();rootScience.clear();return;}
     latestThermal=clean(value);
     for(const [h,p] of pins)if(!prefixCurrent(p,latestThermal))pins.delete(h);
     const modeled=value.input.calendar.logical_as_of;if(modeled!==loggedStage){loggedStage=modeled;console.log('D27_NORMAL_MODELED_THERMAL_INPUT',JSON.stringify({program_fact_id:scope.program_fact_id,logical_as_of:modeled,complete_days:value.input.history.days.length,history_sha256:value.history.history_sha256,sowing_receipt_id:value.input.receipt.receipt_id,test_only:true,actual_sowing_established:false}));}
    },
    async refreshIrrigation({observation,modeledThermal}){must(current()&&rootActivated&&latestThermal&&prefixCurrent(modeledThermal,latestThermal)&&rootSource?.latestObservationRef()===observation.fact_id,'LOCAL_SEASON_CURRENT_SOIL_ADMISSION_REQUIRED');},
    clearIrrigation(){rootScience.clear();}
   };
   let lastScience=null,lastSource=null,lastNTopTrigger=null;
   return {reader,fieldWork,scenarioScience,close,ports:asset.ports,...(world.nutrition?{scenarioNutritionReview:true,...(nTopSource?{scenarioNutrition:nTopSource.context,scenarioNutritionCurrent:nTopSource.assertCurrent}:{})}:{}),
    async refreshRawScience(j){
     must(current(),'LOCAL_SEASON_REVOKED');journal=j;
     await resource.refreshResourceState();
     if(!rootActivated){await seedSource.refresh();await seedScience.refresh();}
     await calendarSource.refresh(j);latestCalendar=await calendarSource.readCalendarState();
     if(modeledNTop&&nTopReviewDay()){
      const ref=await calendarSource.readCurrentNTopTriggerRef().catch(()=>null);
      if(ref&&ref!==lastNTopTrigger){lastNTopTrigger=ref;notify(ref);}
     }
     if(nTopSource&&(!modeledNTop||nTopReviewDay())){if(modeledNTop){try{await nTopSource.refresh();}catch{reportNTop('MODEL_N_TOP_REFERENCE_SOURCE_RECHECK_UNAVAILABLE');}}else await nTopSource.refresh();}if(harvestSource)await harvestSource.refresh?.();
     if(!rootActivated&&latestCalendar?.sowing_transition_proof&&latestCalendar.source_current&&latestCalendar.complete_daily_count>0){
      // Transition only after two independently read durable proofs: MCFT
      // actual sow effect and original FOP calendar sowing receipt. No
      // manually supplied date, manager handoff or preselected stage.
      const sow=await seedSource.readSowingTransitionProof();
      if(sow&&digest(sow)===digest(latestCalendar.sowing_transition_proof)&&current()){
       rootSource=await prepareManagerLocalI1ClosedHourSimulationV1({writerPool,readerPool,scope:rootScope,approval_ref:consent.approval_ref,
        started_at_ms:consent.created_at_ms,valid_until_ms:consent.valid_until_ms,current,sourceCurrent:()=>current()&&!!latestCalendar?.source_current&&!!latestCalendar.sowing_transition_proof,
        worldAdmission:{...world.source.rootzone,scope:rootScope,season_work_approval_ref:consent.season_work_approval_ref},readStageKc:rootScience.readStageKc,readDeviceBinding:devices.readDeviceBinding,calendarSource});
       rootActivated=true;seedScience.clear();unsubscribeRoot=rootSource.subscribeRaw(notify);
       console.log('D27_NORMAL_SEASON_SOURCE_ACTIVATED',JSON.stringify({program_fact_id:scope.program_fact_id,sowing_transition_proof:sow,test_only:true,actual_sowing_established:false}));
      }
     }
     if(rootActivated){
      const r=await rootSource.refresh();latestCalendar=await calendarSource.readCalendarState();
      const st=r?.status+':'+(r?.reason??'');if(st!==lastSource){lastSource=st;console.log('LOCAL_SEASON_I1_SOURCE',st);}
      if(r?.status==='NATIVE_PAIR_RETAINED'){
       const H=rootSource.readCurrentLogicalHour();must(typeof H==='string'&&Date.parse(H)<=Date.now()&&Date.parse(H)%3600000===0,'LOCAL_SEASON_ACTUAL_CLOSED_HOUR_REQUIRED');
       const sci=await rootScience.refresh({logical_time:H}),state=sci?.status+':'+(sci?.reason??'');if(state!==lastScience){lastScience=state;console.log('LOCAL_SEASON_I1_SCIENCE',state,H);}
      }
     }
    }};
  }catch(e){await close();throw e;}
 }};
 return {composition,productPorts:{simulatedDeviceConnection:devices.simulatedDeviceConnection},
  additionalAllowed(method,path){const a=live(),b='/api/v1/manager/fields/'+profile.field_id+'/resources/device-connections',d=a?.modeled_work?.devices;return !!d&&(method==='GET'&&path===b||method==='POST'&&path===b+'/batch'||method==='POST'&&[d.soil_probe_id,d.rootzone_probe_id,d.weather_station_id,d.seed_drill_id,d.fertilizer_applicator_id,d.reservoir_id,...Object.entries(d.review_sources??{}).filter(([k])=>k.endsWith('_id')).map(([,v])=>v)].some(v=>id(v)&&path===b+'/'+v));},
  start(){},async close(){closed=true;await devices.close?.();}};
}
