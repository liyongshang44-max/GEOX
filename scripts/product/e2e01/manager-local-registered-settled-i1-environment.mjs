// Existing MCFT source composition in the normal generic post-settlement
// capability host. A single shared chronology is supplied by the host. No
// default sources, crop/date/phase/dose, facility or execution grant here.
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
const flags={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'],zone=[...keys,'zone_id'];
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x),same=(a,b,ks=keys)=>ks.every(k=>id(a?.[k])&&a[k]===b?.[k]),fn=x=>typeof x==='function';
const supported=p=>id(p?.generic_sowing_approval_ref)&&id(p?.generic_capability_set_approval_ref)&&id(p?.generic_model_approval_ref)&&Array.isArray(p.generic_model_allowed_kinds)&&p.generic_model_allowed_kinds.length===1&&p.generic_model_allowed_kinds[0]==='IRRIGATION'&&Number.isFinite(p.max_model_water_m3)&&p.max_model_water_m3>0;
// Optional preclose scientific preparation. The original root sample remains
// in its actual five-minute window and performs its full current reread.
// The horizon and lead time below are only scheduling hints, not a stage
// qualification or a different source/operation permission.
export function createSettledI1StagePreparationV1({scope,source,science,settledThermalSource,phenotypeSource,live}){
 let attempted=null;
 return async phenotype=>{try{
  const H=source.status()?.logical_time,h=Date.parse(H),now=Date.now();
  if(!live()||!same(phenotype?.scope,scope,zone)||typeof H!=='string'||!Number.isFinite(h)||new Date(h).toISOString()!==H||!H.endsWith(':00:00.000Z')||h-now<=10*60000||
   phenotype?.representative_model_support!==true||![phenotype.actual_retained_at_ms,phenotype.valid_until_ms,phenotype.stage_transition_not_before_ms].every(Number.isSafeInteger)||phenotype.actual_retained_at_ms>now||phenotype.valid_until_ms<=h||phenotype.stage_transition_not_before_ms<h+72*3600000||
   !phenotypeSource.assertPhenotypeCurrent(phenotype)||!id(phenotype.content_sha256))return null;
  const key=digest([H,phenotype.content_sha256]);if(attempted===key)return null;
  attempted=key;
  const snapshot=await settledThermalSource.readCurrentSettledThermalHistory();
  if(!snapshot||snapshot.content_sha256!==phenotype.settled_source_snapshot_sha256||!settledThermalSource.assertCurrentSettledThermalHistory(snapshot)||!phenotypeSource.assertPhenotypeCurrent(phenotype,snapshot)||!live()||source.status()?.logical_time!==H||Date.now()>=h-10*60000)return null;
  // This method retains only the existing independently approved world and
  // standard climate; its result is not consumed by the root as authority.
  return await science.readCurrentSettledStage({scope,logical_time:H,source_snapshot:snapshot});
 }catch{return null;}};
}
// The scientific reader independently performs its original fresh source and
// exact native-pair checks. If the host already has a current published hour,
// don't first invoke the full native writer again just to discover that hour.
// An existing pair may supply its hour as a routing hint even when its
// synchronous stage proof is busy. Neither that hint nor the prior
// scientific result is accepted as current evidence by this routing.
const knownContextHolds=new Set(['I1_SCIENCE_CLOSED_HOUR_OR_OWNER_NOT_CURRENT','I1_SCIENCE_STAGE_READ_IN_PROGRESS',
 'I1_SCIENCE_EXACT_PUBLISHED_PAIR_REQUIRED','I1_SCIENCE_CLOSED_HOUR_SOURCE_NOT_APPROVED_WORLD',
 'I1_SCIENCE_OWNER_OR_SOURCE_EXPIRED','I1_SCIENCE_EXACT_PUBLISHED_PAIR_NOT_CURRENT',
 'I1_SCIENCE_SOURCE_CHANGED','I1_SCIENCE_CONTEXT_SOURCE_UNAVAILABLE','I1_SCIENCE_DIRECT_MODELED_PHENOLOGY_NOT_CURRENT',
 'I1_SCIENCE_DIRECT_STANDARD_REFERENCE_NOT_CURRENT','I1_SCIENCE_DIRECT_STAGE_OR_REVIEWED_KC_UNRESOLVED']);
export async function refreshCurrentSettledI1ContextV1({source,science,live,program_fact_id}){
 const record=(logical_time,status,fresh)=>{
  if(!program_fact_id)return;
  try{console.log('LOCAL_I1_CONTEXT_RESULT',JSON.stringify({program_fact_id,logical_time,status,fresh,
   observed_at_ms:Date.now(),test_only:true,action_authority:false}));}catch{/* diagnostic only */}
 };
 if(!live()){science.clear();return null;}
 let logical=source.readCurrentLogicalHour()??source.readPublishedLogicalHour?.(),freshPublication=null;
 if(!logical){
  const r=await source.refresh();logical=source.readCurrentLogicalHour();
  if(r?.status!=='NATIVE_PAIR_RETAINED'||!logical||r.logical_time!==logical){science.clearContext();return null;}
  freshPublication=r;
 }
 if(!live()){science.clear();return null;}
 let evaluated;
 try{evaluated=await science.refresh({logical_time:logical,...(freshPublication?{freshPublication}:{})});}
 catch(error){record(logical,'CONTEXT_EXCEPTION',!!freshPublication);throw error;}
 const sameHour=live()&&source.readCurrentLogicalHour()===logical;
 if(sameHour&&evaluated?.status==='SCIENTIFIC_CONTEXT_CURRENT_REFERENCE_ONLY'){
  record(logical,'CONTEXT_READY',!!freshPublication);return evaluated;
 }
 science.clearContext();
 record(logical,knownContextHolds.has(evaluated?.reason)?evaluated.reason:
  !sameHour?'CONTEXT_RECHECK_FAILED':'CONTEXT_OTHER_HOLD',!!freshPublication);
 return null;
}
// The native phenotype provider reads thermal history after its DB role checks.
// Use that exact snapshot even when those checks outlast a separate read.
// Older providers still require both reads and the same final proof.
export async function readSettledI1DirectEvidenceV1({request,target,live,serviceCurrent,settledThermalSource,phenotype,getIdentity,observedCurrent}){
 if(!same(request?.scope,target,zone)||request.program?.fact_id!==target.program_fact_id||!live()||!await serviceCurrent())return null;
 const start=performance.now();
 let settledSnapshot,phen;
 if(typeof phenotype.readCurrentPhenotypeWithSnapshot==='function'){
  const pair=await phenotype.readCurrentPhenotypeWithSnapshot();
  if(!pair?.settledSnapshot||!pair.phenotype)return null;
  settledSnapshot=pair.settledSnapshot;phen=pair.phenotype;
 }else [settledSnapshot,phen]=await Promise.all([settledThermalSource.readCurrentSettledThermalHistory(),phenotype.readCurrentPhenotype()]);
 const parallelEnd=performance.now(),cropIdentity=await getIdentity(),identityEnd=performance.now();
 const out={settledSnapshot,phenotype:phen,cropIdentity};let current=observedCurrent(out);
 // An independently scheduled thermal refresh can begin while the exact
 // crop identity is being checked. The source correctly fails closed while
 // that read is active. Join/re-read it once, accepting only the identical
 // current snapshot and the original complete final evidence check.
 if(!current&&settledSnapshot&&phen&&cropIdentity&&live()&&typeof settledThermalSource.assertCurrentSettledThermalHistory==='function'&&!settledThermalSource.assertCurrentSettledThermalHistory(settledSnapshot)&&await serviceCurrent()){
  const fresh=await settledThermalSource.readCurrentSettledThermalHistory();
  current=!!fresh&&digest(fresh)===digest(settledSnapshot)&&live()&&await serviceCurrent()&&observedCurrent(out)===true;
 }
 const end=performance.now();
 if(end-start>=1000)console.log('LOCAL_ADR_DIRECT_EVIDENCE_TIMING',JSON.stringify({scope:target,program_fact_id:target.program_fact_id,logical_time:request.logical_time,observed_at_ms:Date.now(),elapsed_ms:Math.ceil(end-start),parallel_thermal_phenotype_ms:Math.floor(parallelEnd-start),identity_ms:Math.floor(identityEnd-parallelEnd),final_current_ms:Math.floor(end-identityEnd),current:current===true,test_only:true,action_authority:false}));
 return current?out:null;
}
export function createManagerLocalRegisteredSettledI1EnvironmentV1({supportsIndependentPolicy,readEnvironmentAdmissions,assertEnvironmentAdmissionCurrent,readCurrentCropIdentity,assertCurrentCropIdentity,readPhenologyMethodAdmission,assertPhenologyMethodAdmissionCurrent,readIndependentModelClimateOriginal,readReviewedFAOReferenceAdmission,readFAOReferenceOriginals,assertFAOReferenceAdmissionCurrent}={}){
 if(![supportsIndependentPolicy,readEnvironmentAdmissions,assertEnvironmentAdmissionCurrent,readCurrentCropIdentity,assertCurrentCropIdentity,readPhenologyMethodAdmission,assertPhenologyMethodAdmissionCurrent,readIndependentModelClimateOriginal,readReviewedFAOReferenceAdmission,readFAOReferenceOriginals,assertFAOReferenceAdmissionCurrent].every(fn))throw Error('SETTLED_I1_INDEPENDENT_PROVIDER_PORTS_REQUIRED');
 const supportsPolicy=({profile,policy})=>{try{return process.env.NODE_ENV!=='production'&&supported(policy)&&supportsIndependentPolicy({profile,policy:structuredClone(policy)})===true;}catch{return false;}};
 async function prepareEnvironment(args){
  let closed=false,source,phenotype,climate,science,active=null;
  const close=()=>{closed=true;source?.close?.();phenotype?.close?.();climate?.close?.();science?.clear?.();};
  try{
   const {infrastructure,profile,consent,current,serviceCurrent,readPolicy,readAdmission,installation,service,readCurrentProgram,readCurrentThermalIdentity,readSettledSowingOrigin,readCurrentSowingReceipt,readModeledSowingEffectProof,readModeledJointPEffectCurrent,settledThermalSource,resource}=args??{};
   const scoped=consent?.scope;
   const currentPolicy=()=>!closed&&current()===true&&Date.now()<consent.valid_until_ms&&supportsPolicy({profile,policy:readAdmission()?.modeled_work});
   if(!supported(consent)||!same(scoped,scoped)||!currentPolicy()||!await serviceCurrent()||![readPolicy,readSettledSowingOrigin,readCurrentProgram,readCurrentThermalIdentity,readCurrentSowingReceipt,readModeledSowingEffectProof,installation?.readDeviceBinding,settledThermalSource?.readCurrentSettledThermalHistory,settledThermalSource?.assertCurrentSettledThermalHistory].every(fn))return null;
   const origin=await readSettledSowingOrigin(),receipt=await readCurrentSowingReceipt(),proof=receipt&&await readModeledSowingEffectProof(receipt);
   if(!origin||!receipt||!proof||origin.modeled_seed_placement_effect_verified!==true||origin.receipt?.receipt_id!==receipt.receipt_id||origin.sowing_effect_ref!==proof.sowing_effect_ref||origin.sowing_effect_sha256!==proof.sowing_effect_sha256||consent.generic_joint_side_band_p_approval_ref&&(origin.modeled_p_placement_effect_verified!==true||!fn(readModeledJointPEffectCurrent)||await readModeledJointPEffectCurrent(receipt)!==true)||!currentPolicy()||!await serviceCurrent())return null;
   const snapshot=await settledThermalSource.readCurrentSettledThermalHistory();
   if(!snapshot||!same(snapshot.anchor?.scope,scoped)||snapshot.anchor?.consent_ref!==consent.approval_ref||!settledThermalSource.assertCurrentSettledThermalHistory(snapshot))return null;
   const ownerContext={scope:scoped,profile,consent,installation,service,infrastructure,current:currentPolicy,serviceCurrent,readCurrentThermalIdentity,readCurrentProgram,readAdmission,readCurrentSowingReceipt,readModeledSowingEffectProof,readModeledJointPEffectCurrent,readCurrentPhenologyCropIdentity:args.readCurrentPhenologyCropIdentity,readCurrentHarvestIdentity:args.readCurrentHarvestIdentity,readCurrentOriginalHarvestOrigin:args.readCurrentOriginalHarvestOrigin,readCurrentSeasonJournal:args.readCurrentSeasonJournal};
   const admission=structuredClone(await readEnvironmentAdmissions(ownerContext)),w=admission?.rootzone,p=admission?.phenotype,c=admission?.climate,a=admission?.science;
   const refs=[consent.approval_ref,consent.owner_ref,consent.generic_model_approval_ref,consent.generic_sowing_approval_ref,consent.generic_capability_set_approval_ref,consent.generic_joint_side_band_p_approval_ref,consent.generic_spring_band_n_approval_ref,consent.generic_harvest_approval_ref,snapshot.anchor.source_approval_ref,w?.approval_ref,p?.approval_ref,c?.approval_ref,a?.approval_ref].filter(x=>x!==undefined);
   const target=w?.scope;
   if(!w||!p||!c||!a||!same(target,scoped)||!id(target.zone_id)||!same(p.scope,scoped)||p.zone_id!==target.zone_id||!same(c.scope,target,zone)||!same(a.scope,target,zone)||[w,p,c,a].some(x=>!id(x.approval_ref)||!Number.isSafeInteger(x.valid_until_ms)||x.valid_until_ms<=Date.now()||x.valid_until_ms>consent.valid_until_ms)||refs.some(x=>!id(x))||new Set(refs).size!==refs.length||
    w.generic_model_approval_ref!==consent.generic_model_approval_ref||w.generic_settled_source_approval_ref!==snapshot.anchor.source_approval_ref||a.source_approval_ref!==w.approval_ref||w.device_id===p.phenotype_device_id||w.device_id===snapshot.days.at(-1)?.weather_device_id||p.phenotype_device_id===snapshot.days.at(-1)?.weather_device_id)return null;
   const worlds={rootzone:w,phenotype:p,climate:c,science:a},pins=Object.fromEntries(Object.entries(worlds).map(([k,v])=>[k,digest(v)]));
   const worldCurrent=(kind,val=worlds[kind],hash=pins[kind])=>{try{return currentPolicy()&&hash===pins[kind]&&digest(val)===hash&&Date.now()<val.valid_until_ms&&assertEnvironmentAdmissionCurrent({kind,admission:structuredClone(val),admission_sha256:hash,...ownerContext})===true;}catch{return false;}};
   const live=()=>Object.keys(worlds).every(k=>worldCurrent(k));
   if(!live()||!await serviceCurrent())return null;
   // Import the existing providers only after exact scope/permission/settled
   // proof. Their own native writer/reader/identity/source guards still apply.
   const [{prepareManagerLocalSettledPhenotypeSourceV1},{prepareManagerLocalStandardModelClimateSourceV1},{prepareManagerLocalI1ScientificSourceV1},{prepareManagerLocalI1ClosedHourSimulationV1},{prepareManagerLocalI1RetainedBasisV1}]=await Promise.all([
    import('./manager-local-settled-phenotype-source.mjs'),import('./manager-local-standard-model-climate-source.mjs'),import('./manager-local-i1-scientific-source.mjs'),import('./manager-local-i1-closed-hour-simulation.mjs'),import('./manager-local-i1-retained-basis.mjs')]);
   const {writerPool,readerPool}=infrastructure;
   let identity=null;
   const getIdentity=async()=>{const i=await readCurrentCropIdentity({...ownerContext,scope:target,readCurrentThermalIdentity,readCurrentProgram});identity=i&&assertCurrentCropIdentity(i,ownerContext)===true?structuredClone(i):null;return identity&&structuredClone(identity);};
   const identityCurrent=i=>!!identity&&digest(i)===digest(identity)&&live()&&assertCurrentCropIdentity(i,ownerContext)===true;
   phenotype=prepareManagerLocalSettledPhenotypeSourceV1({writerPool,readerPool,scope:scoped,consent,current:live,worldAdmission:p,sourceCurrent:(v,h)=>worldCurrent('phenotype',v,h),settledThermalSource,readDeviceBinding:d=>installation.readDeviceBinding(d),readCurrentPhenologyCropIdentity:getIdentity,readPhenologyMethodAdmission:()=>readPhenologyMethodAdmission(ownerContext),assertPhenologyMethodAdmissionCurrent:(m,i)=>identityCurrent(i)&&assertPhenologyMethodAdmissionCurrent(m,i,ownerContext)===true});
   climate=prepareManagerLocalStandardModelClimateSourceV1({writerPool,readerPool,scope:target,consent,current:live,worldAdmission:c,sourceCurrent:(v,h)=>worldCurrent('climate',v,h),settledThermalSource,phenotypeSource:phenotype,readCurrentCropIdentity:getIdentity,assertCurrentCropIdentity:identityCurrent,readIndependentModelClimateOriginal:()=>readIndependentModelClimateOriginal(ownerContext),readReviewedFAOReferenceAdmission:()=>readReviewedFAOReferenceAdmission(ownerContext),readFAOReferenceOriginals:r=>readFAOReferenceOriginals(r,ownerContext),assertFAOReferenceAdmissionCurrent:r=>live()&&assertFAOReferenceAdmissionCurrent(r,ownerContext)===true,assertWaterUseSourceCurrent:u=>science?.assertDirectWaterUseCurrent?.(u)===true});
   const observedCurrent=r=>!!r&&live()&&settledThermalSource.assertCurrentSettledThermalHistory(r.settledSnapshot)===true&&phenotype.assertPhenotypeCurrent(r.phenotype,r.settledSnapshot)===true&&identityCurrent(r.cropIdentity);
   const readDirectObservedEvidence=request=>readSettledI1DirectEvidenceV1({request,target,live,serviceCurrent,settledThermalSource,phenotype,getIdentity,observedCurrent});
   const readDirectStandardReference=async request=>{if(!same(request?.scope,target,zone)||!live())return null;const H=Date.parse(request.logical_time);return Number.isFinite(H)&&Date.now()<H?climate.prepareCurrentStandardReference(request):climate.readCurrentStandardReference(request);};
   science=prepareManagerLocalI1ScientificSourceV1({writerPool,pool:readerPool,profile,readPolicy,consent,current:live,scope:target,readAdmission:()=>worldCurrent('science')?structuredClone(a):null,readCurrentProgram,readCurrentThermalIdentity,
    readDirectObservedEvidence,assertDirectObservedEvidenceCurrent:observedCurrent,readDirectStandardReference,assertDirectStandardReferenceCurrent:(ref,u)=>climate.assertStandardModelClimateCurrent(ref,u),
    readClosedHourSource:(...r)=>source?.readClosedHourSource(...r)??null,readPublishedPair:(...r)=>source?.readPublishedPair(...r)??null,assertPublishedPairCurrent:r=>source?.assertPublishedPairCurrent(r)===true,
    ...(fn(resource?.readSingleFacilitySupport)&&fn(resource?.assertSingleFacilitySupportCurrent)?{readSingleFacilitySupport:resource.readSingleFacilitySupport,assertSingleFacilitySupportCurrent:resource.assertSingleFacilitySupportCurrent}:{})});
   // Do not fall back to the legacy thermal adapter if direct exact method
   // proof/current-water-use methods haven't actually been integrated.
   if(![science?.readCurrentSettledStage,science?.assertCurrentSettledStage,science?.assertDirectWaterUseCurrent,science?.clearContext].every(fn)){close();return null;}
   source=prepareManagerLocalI1ClosedHourSimulationV1({writerPool,readerPool,scope:target,approval_ref:consent.approval_ref,started_at_ms:consent.created_at_ms,valid_until_ms:consent.valid_until_ms,current:live,sourceCurrent:()=>worldCurrent('rootzone'),readStageKc:science.readStageKc,worldAdmission:w,settledThermalSource,readCurrentSettledStage:science.readCurrentSettledStage,assertCurrentSettledStage:science.assertCurrentSettledStage,readDeviceBinding:d=>installation.readDeviceBinding(d)});
   const basis=await prepareManagerLocalI1RetainedBasisV1({...flags,pool:readerPool,profile,readPolicy,consent,current:live,authority:service.reader.authority,getCredential:service.reader.getCredential,source:science});
   if(basis.status!=='PREPARED_READER_ONLY'||!live()){close();return null;}
   const {readProductionScienceInputs,...originalBasis}=basis.readerConfig.sources.basis;
   if(!fn(readProductionScienceInputs)){close();return null;}
   const sources={...basis.readerConfig.sources,basis:originalBasis,readProductionScienceInputsInTransaction:(_tx,...r)=>readProductionScienceInputs(...r)};
   const prepareStage=createSettledI1StagePreparationV1({scope:target,source,science,settledThermalSource,phenotypeSource:phenotype,live});
   const run=async()=>{
    if(!live()||!await serviceCurrent()){science.clear();return null;}
    const observed=await phenotype.refresh();await prepareStage(observed);
    return refreshCurrentSettledI1ContextV1({source,science,live,program_fact_id:target.program_fact_id});
   };
   return Object.freeze({...flags,kind:'IRRIGATION_ENVIRONMENT',status:'PREPARED_READER_ONLY',scope:structuredClone(scoped),approval_ref:consent.approval_ref,current:live,sources,
    refresh:()=>active??(active=run().catch(()=>{if(live())science.clearContext();else science.clear();return null;}).finally(()=>active=null)),latestObservationRef:()=>live()?source.latestObservationRef():null,subscribeRaw:source.subscribeRaw,readCycleProof:source.readCycleProof,applyWaterEffect:source.applyWaterEffect,confirmWaterEffect:source.confirmWaterEffect,confirmModeledReceiptEffect:source.confirmModeledReceiptEffect,close});
  }catch{close();return null;}
 }
 // This specific existing prepareEnvironment rejects an absent current
 // thermal snapshot before constructing downstream sources. Hint only.
 return Object.freeze({...flags,kind:'IRRIGATION_ENVIRONMENT',requiresCurrentThermalForInitialPreparation:true,supportsPolicy,prepareEnvironment});
}
