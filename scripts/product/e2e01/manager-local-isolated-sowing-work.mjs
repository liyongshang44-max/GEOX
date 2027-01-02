// Same original normal product trial and typed sowing writer. Only a separately
// registered, independently approved simulated device/source may be attached.
// An unqualified science prerequisite must keep the original work pending.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {projectManagerCurrentModeledSpringBandReferenceV1} from '../../../apps/server/src/domain/agronomy/manager-current-modeled-sowing-reference-v1.mjs';
import {validModeledSpringBandNQualificationV1} from '../../../apps/server/src/domain/program/manager_autonomous_season_plan_v1.ts';
import {createManagerLocalManitobaCoupledHostV1} from './manager-local-manitoba-coupled-host.mjs';
import {combineCurrentPlanningResourcesV1,createManagerLocalPostSowingCapabilityPortsV1,registeredPostSowingCapabilityAdmissionV1,combineCurrentNativeResourceSnapshotsV1} from './manager-local-post-sowing-capabilities.mjs';
import {createManagerAutonomousNativeReaderV1} from '../../../apps/server/src/services/manager_autonomous_native_reader_v1.ts';
import {readCurrentManagerProgramV1} from '../../../apps/server/src/domain/program/manager_field_program_v1.ts';
import {signedRetainedReader} from './manager-local-isolated-autonomy.mjs';
import {validLocalGenericSowingPolicyV1,sowingPolicyCopy,hasLocalGenericSowingCombinationV1,currentLocalComposedModelGrantV1} from './manager-local-customer-host.mjs';
import {prepareManagerLocalSowingDevicesV1,validManagerLocalGenericSowingDeviceAdmissionV1} from './manager-local-simulated-devices.mjs';
import {prepareManagerLocalGenericSowingAssetV1} from './manager-local-generic-sowing-asset.mjs';
import {createIsolatedAutonomousProductJournalV1} from '../../../apps/server/src/domain/program/manager_autonomous_native_checkpoint_store_v1.ts';
import {verifyManagerLocalI1ReaderPoolV1} from './manager-local-i1-retained-basis.mjs';
const flags={mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false};
const fieldKeys=['tenant_id','project_id','group_id','field_id'],same=(x,y)=>fieldKeys.every(k=>x?.[k]===y?.[k]);
const must=(v,c)=>{if(!v)throw Error(c);};
const id=x=>typeof x==='string'&&/^TEST_ONLY-[A-Za-z0-9_.:-]{1,100}$/.test(x);
const hash=b=>createHash('sha256').update(b).digest('hex');
// The existing normal host reads the original journal and independently
// verifies seed, P and N effects; retain that exact fresh seed proof for
// the immediately consuming post-sowing reader, not for a later invocation.
export async function readCurrentSettledSowingOriginWithProofV1({current,isJoint,isBand,readWorkReceiptState,readModeledSowingEffectProof,readModeledJointPEffectCurrent,readModeledSpringBandNEffectCurrent}){
 if(!current()||typeof readModeledSowingEffectProof!=='function')return null;
 const r=await readWorkReceiptState(),s=r?.work_receipts?.filter(v=>v.prepared.kind==='SOWING')??[];
 if(!r||r.work_pending||s.length!==1)return null;
 const seed=await readModeledSowingEffectProof(s[0]);
 if(!seed||seed.sowing_receipt_id!==s[0].receipt_id||isJoint&&await readModeledJointPEffectCurrent(s[0])!==true)return null;
 const n=r.work_receipts.filter(v=>v.prepared.candidate_id==='N_BASE_REFERENCE');
 if(isBand&&(n.length!==1||await readModeledSpringBandNEffectCurrent(n[0])!==true))return null;
 return current()?{origin:{receipt:s[0],sowing_effect_ref:seed.sowing_effect_ref,sowing_effect_sha256:seed.sowing_effect_sha256,sowing_effect_retained_at_ms:seed.sowing_effect_retained_at_ms,modeled_seed_placement_effect_verified:true,modeled_p_placement_effect_verified:isJoint?true:null,test_only:true,physical_execution:false},proof:seed}:null;
}

export {combinedNativeBandSeedResourceIdentityV1,combineCurrentNativeResourceSnapshotsV1} from './manager-local-post-sowing-capabilities.mjs';

// Only the exact built-in provider object's readDevices already includes
// its entire grantCurrent check. Unknown external trusted providers must
// still pass both independent callbacks. WeakSet is identity, not a grant
// cache: every invocation re-reads current source/permission/owner.
const atomicSowingProviderReaders=new WeakSet();
export function readCurrentRegisteredSowingDevicesV1(provider,owner){
 const devices=provider.readDevices(owner);
 return devices&&(atomicSowingProviderReaders.has(provider)||provider.grantCurrent(owner)===true)?devices:null;
}
export function createManagerLocalRegisteredSowingProviderV1({referenceProvider,readIndependentSowingDevices,readRetainedDeviceModelOriginal,readRetainedSpringBandDeviceModelOriginal,readRetainedSideBandPDeviceModelOriginal}){
 if(referenceProvider?.mode!=='TEST_ONLY'||referenceProvider.source_lane!=='SIMULATED_DEV_ONLY'||referenceProvider.production_hold!==true||referenceProvider.physical_execution!==false||typeof referenceProvider.prepareModeledSources!=='function'||typeof referenceProvider.modeledGrantCurrent!=='function'||typeof referenceProvider.readIndependentModeledSourceIdentity!=='function'||typeof readIndependentSowingDevices!=='function'||typeof readRetainedDeviceModelOriginal!=='function')throw Error('LOCAL_GENERIC_SOWING_TRUSTED_SOURCE_REQUIRED');
 const readDevices=owner=>{try{const d=structuredClone(readIndependentSowingDevices()),bytes=readRetainedDeviceModelOriginal(),source=referenceProvider.readIndependentModeledSourceIdentity();if(!source||d?.seed?.lot_code!==source.lot_code||d?.seed?.source_original_sha256===source.seed_label_sha256||[owner?.modeled_work?.generic_sowing_approval_ref,d?.approval_ref,d?.installation_approval_ref,d?.resource_approval_ref,d?.source_approval_ref,d?.seed_drill_id].some(r=>source.source_approval_refs.includes(r))||!Buffer.isBuffer(bytes)||!bytes.length||hash(bytes)!==d?.seed?.source_original_sha256||!referenceProvider.modeledGrantCurrent({admission:owner})||!validManagerLocalGenericSowingDeviceAdmissionV1({...owner,sowing_devices:d}))return null;
  if(d.spring_band_n){const n=d.spring_band_n,b=readRetainedSpringBandDeviceModelOriginal?.();if(!Buffer.isBuffer(b)||!b.length||hash(b)!==n.source_original_sha256||[d.seed.source_original_sha256,source.seed_label_sha256].includes(n.source_original_sha256)||[n.approval_ref,n.source_approval_ref,n.resource_approval_ref,n.device_id,owner.modeled_work.generic_spring_band_n_approval_ref,owner.modeled_work.generic_capability_set_approval_ref].some(r=>source.source_approval_refs.includes(r)))return null;}
  if(d.side_band_p){const n=d.side_band_p,b=readRetainedSideBandPDeviceModelOriginal?.();if(!Buffer.isBuffer(b)||!b.length||hash(b)!==n.source_original_sha256||[d.seed.source_original_sha256,d.spring_band_n?.source_original_sha256,source.seed_label_sha256].includes(n.source_original_sha256)||[n.approval_ref,n.source_approval_ref,n.resource_approval_ref,n.device_id,n.joint_source_approval_ref,owner.modeled_work.generic_joint_side_band_p_approval_ref].some(r=>source.source_approval_refs.includes(r)))return null;}
  return d;}catch{return null;}};
 const provider=Object.freeze({...flags,source_lane:'SIMULATED_DEV_ONLY',grantCurrent:owner=>!!readDevices(owner),readDevices,prepareSources:referenceProvider.prepareModeledSources});atomicSowingProviderReaders.add(provider);return provider;
}
// Only bind an independently registered completion scope. The existing
// notification loop retries a transient bind failure. Binding is not proof of
// completion: the original reader revalidates the full scope for each review.
export function createCompletionScopeBindingV1(provider,context,serviceCurrent){
 let bound=false;
 return async()=>{
  if(bound||!provider)return;
  try{
   if(provider.kind!=='INDEPENDENT_COMPLETE_MODELED_SCOPE'||!Object.entries(flags).every(([k,v])=>provider[k]===v)||
    provider.source_lane!=='SIMULATED_DEV_ONLY'||typeof provider.bindConsent!=='function'||!context.current()||
    provider.supportsPolicy({profile:context.profile,policy:structuredClone(context.readAdmission()?.modeled_work)})!==true||
    !await serviceCurrent()||!context.current())return;
   bound=await provider.bindConsent({...context,consent:structuredClone(context.consent)})===true&&context.current();
  }catch{console.log('LOCAL_COMPLETE_MODELED_SCOPE_REFERENCE_HOLD');}
 };
}
// Each native N/P refresh already returns its independently reread current
// resource evidence (or null). Use that exact result for notification only;
// the planning, preflight, claim and device still perform their own reads.
export async function refreshCurrentSowingLaneNotificationsV1({band,pAsset,refreshBandAdmission,refreshP,timing,deferRefresh=()=>false}){
 let bandStock=null,pStock=null;
 if(band&&!deferRefresh()){const t=performance.now();await refreshBandAdmission();bandStock=await band.refreshResourceState();if(timing)timing.band_ms=Math.ceil(performance.now()-t);}
 if(pAsset&&!deferRefresh()){const t=performance.now();await refreshP();pStock=await pAsset.refreshResourceState();if(timing)timing.p_ms=Math.ceil(performance.now()-t);}
 return {bandStock,pStock};
}
// A source event is only a notification. Every planning and work consumer
// still independently checks the exact retained source and authority.
export async function refreshCurrentSowingObservationNotificationV1({source,asset,band,pAsset,refreshBandAdmission,refreshP,current,announce,deferRefresh=()=>false}){
 if(deferRefresh())return null;
 const started=performance.now(),ref=source.latestObservationRef(),seedStart=performance.now(),stock=ref?await asset.refreshResourceState():null;
 const timing={seed_ms:Math.ceil(performance.now()-seedStart),band_ms:0,p_ms:0};
 if(deferRefresh())return null;
 const {bandStock,pStock}=await refreshCurrentSowingLaneNotificationsV1({band,pAsset,refreshBandAdmission,refreshP,timing,deferRefresh});
 if(deferRefresh())return null;
 // Lane refreshes await independent source/asset reads. Their result must
 // not be announced as an event that changed while those reads were pending.
 // The unchanged periodic subscription retries the new source with its own
 // fresh lane resources, not a reassigned old proof.
 const live=current(),sameRef=!!live&&!!ref&&source.latestObservationRef()===ref,eligible=sameRef&&!!(stock||bandStock||pStock),elapsed_ms=Math.ceil(performance.now()-started);
 // Diagnostic only: no extra source/read/authority calls; no raw identities.
 if(elapsed_ms>=1000||live&&ref&&!sameRef)console.log('LOCAL_SOWING_NOTIFICATION_TIMING',JSON.stringify({checked_at_ms:Date.now(),elapsed_ms,...timing,source_event_present:!!ref,current:!!live,source_changed:!!live&&!!ref&&!sameRef,eligible_notification:eligible,seed_resource_present:!!stock,band_resource_present:!!bandStock,p_resource_present:!!pStock,test_only:true,action_authority:false,diagnostic_only:true,independent_claim_or_outcome_proof:false}));
 if(!eligible)return null;
 const next={ref,pin:ref+':'+digest([stock,bandStock?.capability?.fact_id??null,pStock?.capability?.fact_id??null])};
 announce(next);return next;
}
// The preliminary read-only journal has no active host epoch. The settled-N
// proof must come from the actual product-bound current coupled reader, never
// from an unbound journal or a previously cached effect.
export function createLocalSowingWorkJournalReadV1({journal,scope,actor_id,current,readCurrentCoupledJournal}){
 const admitted=q=>current()===true&&q?.actor_id===actor_id&&isDeepStrictEqual(q.scope,scope);
 return Object.freeze({
  readWorkReceiptState:q=>journal.readWorkReceiptState(q),
  async readCurrentSpringBandNEffectState(q){
   if(!admitted(q))return null;
   const reader=readCurrentCoupledJournal();
   if(typeof reader?.readCurrentSpringBandNEffectState!=='function')return null;
   const proof=await reader.readCurrentSpringBandNEffectState();
   return admitted(q)&&reader===readCurrentCoupledJournal()?proof:null;
  }
 });
}
export async function prepareManagerLocalIsolatedSowingWorkV1({infrastructure,profile,readPolicy,readAdmission,registeredSowingProvider:provider,registeredCapabilityProviders,registeredCommonDeviceProvider}){
 const {pool,writerPool,readerPool,installationPool}=infrastructure,field={...profile.scope,field_id:profile.field_id},actor_id='fdw_'+profile.subject;
 let closed=false,installation=null,initialDevices=null,initialCommon=null;
 const registered=!!provider&&Object.entries(flags).every(([k,v])=>provider[k]===v)&&provider.source_lane==='SIMULATED_DEV_ONLY'&&typeof provider.grantCurrent==='function'&&typeof provider.readDevices==='function'&&typeof provider.prepareSources==='function';
 const readCombinedAdmission=()=>{try{const a=readAdmission(),p=readPolicy(),w=a?.modeled_work;
  if(closed||!registered||a?.reference_only!==false||!validLocalGenericSowingPolicyV1(w,a.approval_ref)||p.subject!==profile.subject||p.status!=='ACTIVE'||p.approval_ref!==a.approval_ref||Date.parse(p.expires_at)<=Date.now()||Date.parse(p.expires_at)<Date.parse(a.expires_at)||!p.field_grants.includes('READ_FIELD_RESOURCES') )return null;
  const combined=hasLocalGenericSowingCombinationV1(w);
  if(combined&&!registeredPostSowingCapabilityAdmissionV1(registeredCapabilityProviders,{profile,policy:w}))return null;
  let admitted=a;
  if(combined&&registeredCommonDeviceProvider){
   const common=registeredCommonDeviceProvider;
   if(common.mode!=='TEST_ONLY'||common.source_lane!=='SIMULATED_DEV_ONLY'||common.isolated_database!==true||common.production_hold!==true||common.physical_execution!==false||typeof common.readAdmission!=='function'||typeof common.readCommonGrant!=='function'||typeof common.readPartGrants!=='function')return null;
   const deviceAdmission=common.readAdmission({profile,policy:structuredClone(w)});if(!deviceAdmission||initialCommon&&!isDeepStrictEqual(deviceAdmission,initialCommon))return null;
   admitted={...a,common_device_installation:deviceAdmission};
  }
  const devices=readCurrentRegisteredSowingDevicesV1(provider,admitted);if(!devices||initialDevices&&!isDeepStrictEqual(devices,initialDevices)||!validManagerLocalGenericSowingDeviceAdmissionV1({...admitted,sowing_devices:devices}))return null;
  return {...admitted,sowing_devices:devices};
 }catch{return null;}};
 const first=readCombinedAdmission();
 if(first){
  must(process.env.NODE_ENV!=='production'&&(await verifyManagerLocalI1ReaderPoolV1(readerPool)).status==='READER_ROLE_VERIFIED'&&(await verifyManagerLocalI1ReaderPoolV1(pool)).reason==='LOCAL_I1_INDEPENDENT_READ_ONLY_ROLE_REQUIRED'&&(await verifyManagerLocalI1ReaderPoolV1(writerPool)).reason==='LOCAL_I1_INDEPENDENT_READ_ONLY_ROLE_REQUIRED','LOCAL_GENERIC_SOWING_ROLE_SEPARATION_REQUIRED');
  initialDevices=first.sowing_devices;initialCommon=first.common_device_installation??null;
  if(first.common_device_installation){const {prepareManagerLocalCommonDevicesV1}=await import('./manager-local-simulated-devices.mjs');must(typeof prepareManagerLocalCommonDevicesV1==='function','LOCAL_COMMON_DEVICE_INSTALLATION_NOT_ADMITTED');installation=await prepareManagerLocalCommonDevicesV1({pool,writerPool,installationPool,profile,readAdmission:readCombinedAdmission,readCommonGrant:()=>registeredCommonDeviceProvider.readCommonGrant({profile,readAdmission:readCombinedAdmission}),readPartGrants:registeredCommonDeviceProvider.readPartGrants({profile,readAdmission:readCombinedAdmission}),...(typeof registeredCommonDeviceProvider.readCurrentSnapshot==='function'?{readCurrentSnapshot:()=>registeredCommonDeviceProvider.readCurrentSnapshot({profile,readAdmission:readCombinedAdmission})}:{}),...(typeof registeredCommonDeviceProvider.readCurrentAdmissionSnapshot==='function'?{readCurrentAdmissionSnapshot:()=>registeredCommonDeviceProvider.readCurrentAdmissionSnapshot({profile,readAdmission:readCombinedAdmission})}:{})});}else installation=await prepareManagerLocalSowingDevicesV1({pool,writerPool,installationPool,profile,readAdmission:readCombinedAdmission});
 }
 const grant=()=>{const a=readCombinedAdmission();return installation&&a?{...flags,source_lane:'SIMULATED_DEV_ONLY',status:'ACTIVE',action_authority:false,scope:field,actor_id,owner_ref:a.approval_ref,valid_until_ms:Math.min(Date.parse(a.expires_at),a.sowing_devices.valid_until_ms),max_runtime_ms:a.max_runtime_ms,interval_ms:Math.max(5000,Math.ceil(a.max_runtime_ms/3000)),...sowingPolicyCopy(a.modeled_work),max_model_water_m3:a.modeled_work.max_model_water_m3,max_model_operations:a.modeled_work.max_model_operations}:null;};
 const genericModelRuntime={...flags,readGrant:grant,async prepareModel(consent,isCurrent){
  const current=()=>currentLocalComposedModelGrantV1(genericModelRuntime,isCurrent,grant)&&Date.now()<consent.valid_until_ms;
  must(current()&&consent.actor_id===actor_id&&same(consent.scope,field)&&validLocalGenericSowingPolicyV1(consent,consent.owner_ref),'LOCAL_GENERIC_SOWING_CONSENT_DENIED');
  const service=signedRetainedReader({pool:readerPool,profile,consent,current,basis:{select:()=>null,retained:()=>[]},actor_id,source_ref:consent.owner_ref});
  const serviceCurrent=async()=>{try{const token=await service.reader.getCredential();return !!token&&current()&&await service.reader.authority.grantCurrent(token);}catch{return false;}};
  const isJoint=!!consent.generic_joint_side_band_p_approval_ref;
  let source,asset,band,pAsset,joint,post,bindScope,timer=null,refreshing=false,ended=false,lastAnnounced=null;
  const close=async()=>{if(ended)return;ended=true;clearInterval(timer);try{await post?.close();joint?.bindJournal(null);await band?.close();await asset?.close();await pAsset?.close();await source?.close();}finally{service.close();}};
  try{
   if(isJoint)joint=createManagerLocalManitobaCoupledHostV1({pool:readerPool,writerPool,installation,consent,current,serviceCurrent,readAdmission:readCombinedAdmission,resourceIdentity:hash});
   source=await provider.prepareSources({pool:readerPool,writerPool,profile,consent,current,readPolicy,signedReader:service,...(joint?{readRetainedCoupledPrior:joint.readPrior}:{})});
   if(joint){must(typeof source?.readCurrentCoupledSources==='function'&&typeof source?.readRetainedDecisionCutoff==='function'&&typeof source?.retainVerifiedNSettlement==='function','LOCAL_GENERIC_COUPLED_SOURCE_NOT_ADMITTED');joint.setSource(source);service.reader.sources.readRetainedDecisionCutoff=source.readRetainedDecisionCutoff;}
   must(source?.fieldSource&&typeof source.latestObservationRef==='function'&&typeof source.readProductionScienceInputsInTransaction==='function'&&current(),'LOCAL_GENERIC_SOWING_SOURCE_NOT_ADMITTED');
   service.reader.sources.readProductionScienceInputsInTransaction=source.readProductionScienceInputsInTransaction;
   // Only a retained journal read handle, not a second autonomous controller.
   const journal=createIsolatedAutonomousProductJournalV1({...flags,source_lane:'SIMULATED_DEV_ONLY',pool,scope:consent.scope,actor_id,approval_ref:consent.approval_ref,valid_until_ms:consent.valid_until_ms,max_model_water_m3:consent.max_model_water_m3,max_model_operations:consent.max_model_operations,...sowingPolicyCopy(consent),interval_ms:consent.interval_ms,scenario_not_before_ms:consent.created_at_ms,require_product_consent_journal:true,grantCurrent:current,clock:Date.now});
   const isBand=!!consent.generic_spring_band_n_approval_ref,scope=Object.fromEntries(Object.entries(consent.scope).filter(([k])=>k!=='program_fact_id')),program_fact_id=consent.scope.program_fact_id;
   let activeCoupledJournal=null,activeSeasonJournal=null;
   const rawJournal=createLocalSowingWorkJournalReadV1({journal,scope:consent.scope,actor_id,current,readCurrentCoupledJournal:()=>activeCoupledJournal});
   const readCurrentProgram=async()=>{const token=await service.reader.getCredential();if(!token||!current())return null;const g=await service.reader.authority.authorize(token,field.field_id,'READ_FIELD_PROGRAM'),db=await readerPool.connect();try{await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const p=await readCurrentManagerProgramV1(db,g,consent.scope.program_id);if(p.fact_id!==consent.scope.program_fact_id||!isDeepStrictEqual(Object.fromEntries(Object.keys(scope).map(k=>[k,p.payload[k]])),scope)){await db.query('ROLLBACK');return null;}service.reader.authority.assertCurrent(g,field.field_id,'READ_FIELD_PROGRAM');await db.query('COMMIT');return current()?p:null;}catch{await db.query('ROLLBACK').catch(()=>{});return null;}finally{db.release();}};
   const readSettledSowingOriginWithProof=()=>readCurrentSettledSowingOriginWithProofV1({current,isJoint,isBand,readWorkReceiptState:()=>activeSeasonJournal?activeSeasonJournal.readWorkReceiptState():activeCoupledJournal?activeCoupledJournal.readWorkReceiptState():rawJournal.readWorkReceiptState({scope:consent.scope,actor_id}),readModeledSowingEffectProof:r=>asset?.fieldWork?.readModeledSowingEffectProof?.(r),readModeledJointPEffectCurrent:r=>pAsset?.confirmModeledReceiptEffect(r),readModeledSpringBandNEffectCurrent:r=>band?.fieldWork.readModeledSpringBandNEffectCurrent(r)});
   const readSettledSowingOrigin=async()=>(await readSettledSowingOriginWithProof())?.origin??null;
   const completeFlags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false};
   let cachedBandAdmission=null,cachedBandSources=null,issuedQualification=null;
   const deviceGrant=()=>readCombinedAdmission()?.sowing_devices;
   const readBandAdmission=()=>current()&&cachedBandAdmission&&Date.now()<cachedBandAdmission.valid_until_ms&&source.fieldSource.assertBandFieldAccessCurrent(cachedBandSources.field_access)&&source.fieldSource.assertFertilizerLotCurrent(cachedBandSources.lot)?cachedBandAdmission:null;
   async function refreshBandAdmission(){
    const admitted=deviceGrant(),d=admitted?.spring_band_n,s=await source.fieldSource.readCurrentBandSources?.();
    if(!d||!s||!current()){cachedBandAdmission=null;cachedBandSources=null;return null;}
    const f=s.field_access.record_json.payload,lot=s.lot.record_json.payload,valid_until_ms=Math.min(f.valid_until_ms,lot.valid_until_ms,consent.valid_until_ms,admitted.valid_until_ms);
    if(valid_until_ms<=Date.now()){cachedBandAdmission=null;cachedBandSources=null;return null;}
    const body={...completeFlags,scope,program_fact_id,actor_id,approval_ref:d.approval_ref,connection_approval_ref:admitted.approval_ref,status:'ACTIVE',device_id:d.device_id,candidate_id:'N_BASE_REFERENCE',resource_ref:'TEST_ONLY-stock-'+hash(d.resource_approval_ref+'|N_STOCK').slice(0,24),source:'device_simulator_v1',source_original_sha256:d.source_original_sha256,product_lot_ref:s.lot.fact_id,product_lot_sha256:digest(s.lot.record_json),product_label:lot.product_label,valid_until_ms,max_age_ms:d.max_age_ms,duration_ms:d.duration_ms,windows:[{start_ms:f.window.start_ms,end_ms:Math.min(f.window.end_ms,valid_until_ms)}],semantics:'INDEPENDENT_MODELED_BAND_MECHANICAL_SOURCE_NOT_REAL_METHOD_QUALIFICATION'};
    cachedBandSources=s;cachedBandAdmission={...body,content_sha256:digest(body)};return cachedBandAdmission;
   }
   const assertBandAdmissionCurrent=async a=>{const expected=readBandAdmission();if(!expected||!isDeepStrictEqual(a,expected))return false;const again=await source.fieldSource.readCurrentBandSources();return !!again&&isDeepStrictEqual(again.field_access,cachedBandSources?.field_access)&&isDeepStrictEqual(again.lot,cachedBandSources?.lot)&&isDeepStrictEqual(readBandAdmission(),a);};
   const assertQualificationCurrent=q=>!!issuedQualification&&current()&&isDeepStrictEqual(q,issuedQualification.q)&&Date.now()<q.valid_until_ms&&source.fieldSource.assertBandFieldAccessCurrent(issuedQualification.field_access)&&source.fieldSource.assertFertilizerLotCurrent(issuedQualification.lot)&&issuedQualification.scienceCurrent();
   const readCombinedResources=req=>readResourcesForPhase(req,false);
   const readPlanningResources=req=>readResourcesForPhase(req,true);
   async function readResourcesForPhase(req,planning){
    const selected=Array.isArray(req?.candidate_ids)?req.candidate_ids:[];
    if(!selected.length)return null; // no selected candidate, not a zero resource assertion
    if(!isBand&&!joint&&!post)return asset.planning.readSimulatedResources(req);
    const requests=[];
    if(!post?.settled()&&selected.includes('SOWING_REFERENCE'))requests.push(asset.planning.readSimulatedResources({...req,candidate_ids:['SOWING_REFERENCE']}));
    if(!post?.settled()&&isBand&&selected.includes('N_BASE_REFERENCE'))requests.push(band.planning.readSimulatedResources({...req,candidate_ids:['N_BASE_REFERENCE']}));
    if(!post?.settled()&&isJoint&&selected.includes('P_BASE_REFERENCE'))requests.push(pAsset.planning.readSimulatedResources({...req,candidate_ids:['P_BASE_REFERENCE']}));
    const parts=(await Promise.all(requests)).filter(Boolean);
    if(post?.settled())parts.push(...await post.readResources(req));
    else if(planning)return current()?combineCurrentPlanningResourcesV1(req,parts):null;
    return current()?combineCurrentNativeResourceSnapshotsV1(req,parts):null;
   }
   if(joint){const {prepareManagerLocalJointSideBandPAssetV1}=await import('./manager-local-joint-side-band-p-asset.mjs');pAsset=prepareManagerLocalJointSideBandPAssetV1({pool,writerPool,installation,consent,current,serviceCurrent,readAdmission:readCombinedAdmission,fieldSource:{...source.fieldSource,readCurrentPBandAdmission:joint.readPAdmission,assertPBandAdmissionCurrent:joint.compareP,assertPBandPinCurrent:joint.assertPBandPinCurrent,assertSeedPathPinCurrent:joint.assertSeedPathPinCurrent,assertSeedPathCurrent:joint.assertSeedPathCurrent,assertPBandAndSeedPathCurrent:joint.assertPBandAndSeedPathCurrent,assertJointSowingSourceCurrent:joint.assertJointSourceCurrent},journal:rawJournal});}
   asset=prepareManagerLocalGenericSowingAssetV1({pool,writerPool,installation,consent,current,serviceCurrent,readAdmission:readCombinedAdmission,fieldSource:joint?{...source.fieldSource,readCurrentModeledSowingProof:joint.readCurrentModeledSowingProof,assertModeledSowingProofCurrent:joint.assertSowingProofCurrent}:source.fieldSource,journal:rawJournal,...((isBand||isJoint||hasLocalGenericSowingCombinationV1(consent))?{readCombinedResources,...(isBand?{assertPriorSpringBandEffect:r=>band.fieldWork.readModeledSpringBandNEffectCurrent(r)}:{})}:{}),...(joint?{jointSideBandP:pAsset}:{})});

   if(isBand){
    must(typeof source.fieldSource.readCurrentBandSources==='function'&&typeof source.fieldSource.assertBandFieldAccessCurrent==='function'&&typeof source.fieldSource.assertFertilizerLotCurrent==='function','LOCAL_GENERIC_N_BAND_SOURCE_NOT_ADMITTED');
    const {prepareManagerLocalSpringBandNAssetV1}=await import('./manager-local-spring-band-n-asset.mjs');
    band=prepareManagerLocalSpringBandNAssetV1({pool,writerPool,installation,consent,current,serviceCurrent,readAdmission:readCombinedAdmission,fieldSource:{...source.fieldSource,readCurrentBandAdmission:readBandAdmission,assertBandAdmissionCurrent,assertBandAdmissionPinCurrent:a=>isDeepStrictEqual(readBandAdmission(),a),assertModeledSpringBandNQualificationCurrent:assertQualificationCurrent},journal:rawJournal,readCombinedResources});
   }
   joint?.setAssets({seedAsset:asset,band,pAsset});
   if(hasLocalGenericSowingCombinationV1(consent)){
    const completionScope=registeredCapabilityProviders?.COMPLETION_SCOPE;
    bindScope=createCompletionScopeBindingV1(completionScope,{profile,consent,current,readAdmission,readerPool,writerPool},serviceCurrent);
    await bindScope();
    const nativeIdentityReader=createManagerAutonomousNativeReaderV1(service.reader);
    post=createManagerLocalPostSowingCapabilityPortsV1({registry:registeredCapabilityProviders,infrastructure,profile,consent,current,serviceCurrent,readPolicy,readAdmission:readCombinedAdmission,installation,service,readSettledSowingOrigin,readSettledSowingOriginWithProof,readCurrentProgram,readCurrentThermalIdentity:source.readCurrentSettledCropIdentity??nativeIdentityReader.readCurrentThermalIdentity,readCurrentHarvestIdentity:source.readCurrentSettledCropIdentity,readCurrentPhenologyCropIdentity:source.readCurrentSettledCropIdentity?async(...a)=>{const i=await source.readCurrentSettledCropIdentity(...a);return i?{...i,scope:{...i.scope,program_fact_id:i.program_fact_id}}:null;}:undefined,readCurrentSnapshot:()=>createManagerAutonomousNativeReaderV1(service.reader).readSnapshot(),readCurrentSeasonJournal:()=>activeSeasonJournal,readCurrentSeasonResources:readCombinedResources,readModeledSowingEffectProof:r=>asset.fieldWork.readModeledSowingEffectProof(r),readModeledJointPEffectCurrent:r=>pAsset?.confirmModeledReceiptEffect(r)??Promise.resolve(false)});
    const oldBasis=service.reader.sources.basis,oldAssert=service.reader.sources.assertCurrent;
    service.reader.sources.basis={...oldBasis,select:(...a)=>post.currentWaterSources()?.basis.select(...a)??oldBasis.select(...a),retained:(...a)=>post.currentWaterSources()?.basis.retained(...a)??oldBasis.retained(...a)};
    service.reader.sources.assertCurrent=()=>oldAssert()===true&&(post.currentWaterSources()?.assertCurrent()??true)===true;
    service.reader.sources.readProductionScienceInputsInTransaction=(...a)=>post.settled()?post.currentWaterSources()?.readProductionScienceInputsInTransaction(...a)??Promise.resolve(null):source.readProductionScienceInputsInTransaction(...a);
    if(joint)service.reader.sources.readRetainedDecisionCutoff=(...a)=>post.settled()?Promise.resolve(null):source.readRetainedDecisionCutoff(...a);
   }

   const readModeledSpringBandNQualification=async(sc,programId,preview,resources,exact)=>{
    if(!isBand||!current()||programId!==program_fact_id||!isDeepStrictEqual(sc,scope)||!exact?.program||!exact?.evidence||!exact?.nitrogen||!exact?.aggregate||!exact?.plan||exact.source_input_sha256!==exact.plan.source_science_sha256||preview.input_sha256!==exact.source_input_sha256)return null;
    const [fieldSource,cap]=await Promise.all([source.fieldSource.readCurrentBandSources(),band.readCurrentBandSourceEvidence()]),source_event_ref=source.latestObservationRef();
    if(!fieldSource||source_event_ref!==fieldSource.source_event_ref||!cap||!isDeepStrictEqual(fieldSource.lot,cap.lot)||!isDeepStrictEqual(fieldSource.nitrogen,exact.nitrogen)||await source.fieldSource.assertSourceCurrent(source_event_ref)!==true||!await serviceCurrent())return null;
    const limit=consent.work_limits.find(x=>x.candidate_id==='N_BASE_REFERENCE'),body={schema:'geox.local-owner-modeled-spring-band-n-work.v1',semantics:'SEPARATE_TEST_ONLY_MODEL_WORK_AUTHORITY_NOT_REAL_METHOD',scope,program_fact_id,consent_ref:consent.approval_ref,model_work_approval_ref:consent.generic_spring_band_n_approval_ref,status:'ACTIVE',candidate_id:'N_BASE_REFERENCE',max_quantity:limit.max_quantity,approved_at_ms:consent.created_at_ms,valid_until_ms:consent.valid_until_ms,...completeFlags,real_method_qualification:false},work_admission={...body,content_sha256:digest(body)};
    const sciencePin={program:exact.program,evidence:exact.evidence,nitrogen:exact.nitrogen,aggregate:exact.aggregate,plan:exact.plan},placementPin={capability:cap.capability,lot:cap.lot,resources,device_bound_at_ms:cap.device_bound_at_ms},now=Date.now();
    const result=projectManagerCurrentModeledSpringBandReferenceV1({...sciencePin,resources,work_admission,source_event_ref,field_access:fieldSource.field_access,capability:cap.capability,lot:cap.lot,device_bound_at_ms:cap.device_bound_at_ms,qualification_at_ms:now,wall_now_ms:now,assertScienceCurrent:x=>current()&&fieldSource.assertNutritionCurrent()===true&&isDeepStrictEqual(x,sciencePin),assertFieldCurrent:x=>source.fieldSource.assertBandFieldAccessCurrent(x),assertPlacementCurrent:x=>current()&&isDeepStrictEqual(x,placementPin)&&source.fieldSource.assertFertilizerLotCurrent(x.lot)&&isDeepStrictEqual(readBandAdmission(),cap.admission),assertWorkCurrent:x=>current()&&isDeepStrictEqual(x,work_admission)});
    const q=result.qualification;if(result.status!=='MODEL_SPRING_BAND_N_REFERENCE_READY'||!validModeledSpringBandNQualificationV1(q,scope,program_fact_id,Date.now())||q.minimum_device_run_ms!==band.readMinimumDeviceRunMs(q.quantity))return null;
    const record={type:'modeled_spring_band_n_qualification_v1',payload:q};
    await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[q.fact_id,new Date(q.observed_at_ms).toISOString(),'test-only/independent-modeled-spring-band-n-qualification/v1',JSON.stringify(record)]);
    const r=(await readerPool.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[q.fact_id])).rows[0];
    if(!r||r.source!=='test-only/independent-modeled-spring-band-n-qualification/v1'||!isDeepStrictEqual(r.record_json,record)||new Date(r.occurred_at).getTime()!==q.observed_at_ms||!current()||!await serviceCurrent()||!await assertBandAdmissionCurrent(cap.admission))return null;
    issuedQualification={q,field_access:fieldSource.field_access,lot:fieldSource.lot,scienceCurrent:fieldSource.assertNutritionCurrent};return assertQualificationCurrent(q)?q:null;
   };
   service.reader.planning=isBand||joint||post?{mode:'TEST_ONLY',readSimulatedResources:readPlanningResources,...(isBand?{readModeledSpringBandNQualification}:{}),...(joint?{readCurrentWorkScience:joint.captureOriginalWorkScience,readCurrentCoupledSowingRelease:joint.readCurrentCoupledRelease}:{})}:asset.planning;
   const fieldWork=isBand?{...asset.fieldWork,ports:{...asset.fieldWork.ports,...band.fieldWork.ports,bindings:[...asset.fieldWork.ports.bindings,...band.fieldWork.ports.bindings],readResources:readCombinedResources},...(typeof band.fieldWork.preflightPreparedModeledMeasure==='function'?{preflightPreparedModeledMeasure:work=>work.candidate_id==='N_BASE_REFERENCE'?band.fieldWork.preflightPreparedModeledMeasure(work):Promise.resolve(null)}:{}),assertModeledSpringBandNQualificationCurrent:band.fieldWork.assertModeledSpringBandNQualificationCurrent,readModeledSpringBandNEffectCurrent:band.fieldWork.readModeledSpringBandNEffectCurrent,assertSourceCurrent:source.fieldSource.assertSourceCurrent,...(joint?{bindCurrentCoupledJournalReader:r=>{activeCoupledJournal=r;joint.bindJournal(r);},verifyRetainedNRecovery:joint.verifyRetainedNRecovery,assertModeledJointSideBandPQualificationCurrent:pAsset.assertCurrent,readModeledJointPEffectCurrent:pAsset.confirmModeledReceiptEffect}:{}),emitModeledDeviceReceipt:w=>(w.candidate_id==='N_BASE_REFERENCE'?band:asset).fieldWork.emitModeledDeviceReceipt(w),applyModeledReceipt:async r=>{const ref=await (r.prepared.candidate_id==='N_BASE_REFERENCE'?band:asset).fieldWork.applyModeledReceipt(r);if(joint&&ref&&r.prepared.candidate_id==='N_BASE_REFERENCE')await joint.settleN(r);return ref;},confirmModeledReceiptEffect:r=>(r.prepared.candidate_id==='N_BASE_REFERENCE'?band:asset).fieldWork.confirmModeledReceiptEffect(r)}:asset.fieldWork;
   if(!isBand&&(joint||post)){fieldWork.ports.readResources=readCombinedResources;if(joint){fieldWork.bindCurrentCoupledJournalReader=r=>{activeCoupledJournal=r;joint.bindJournal(r);};fieldWork.assertModeledJointSideBandPQualificationCurrent=pAsset.assertCurrent;fieldWork.readModeledJointPEffectCurrent=pAsset.confirmModeledReceiptEffect;}}
   if(post)fieldWork.bindCurrentSeasonJournalReader=r=>{activeSeasonJournal=r;};
   return {reader:service.reader,fieldWork,close,...(post?.harvestModel?{harvestModel:post.harvestModel}:{}),...(post?.capabilityCombination?{capabilityCombination:post.capabilityCombination}:{}),ports:{clock:Date.now,...(post?.irrigationPorts??{virtual:{clock:Date.now,grantCurrent:async()=>false},resolveVirtualInputs:async()=>null,applyModeledReceipt:async()=>{throw Error('LOCAL_GENERIC_SOWING_IRRIGATION_DENIED');}}),
    latestObservationRef:()=>post?.settled()?post.latestObservationRef():source.latestObservationRef(),subscribe(notify){
     const tick=async()=>{if(ended||refreshing||!current())return;refreshing=true;try{
      // An already claimed pre-sowing operation owns the source window.
      // Notification refreshes add no authority; defer this background
      // work until the original receipt resolves. Independent source
      // producers and work/receipt validity checks keep running normally.
      if(joint&&!post?.settled()&&activeCoupledJournal){
       if(asset.resourceRefreshDeferred()||band?.resourceRefreshDeferred()||(await activeCoupledJournal.readWorkReceiptState())?.work_pending===true)return;
      }
      if(post){await bindScope();const r=await post.refresh((ref,scienceReadyVersion)=>{if(!ended&&current()&&post.settled()){lastAnnounced=ref;notify(ref,scienceReadyVersion);}});if(post.settled()){if(r&&r!==lastAnnounced){lastAnnounced=r;notify(r);}return;}}await refreshCurrentSowingObservationNotificationV1({source,asset,band:isBand?band:null,pAsset:joint?pAsset:null,refreshBandAdmission,refreshP:()=>joint.refreshP(),deferRefresh:()=>asset.resourceRefreshDeferred()||band?.resourceRefreshDeferred(),current:()=>!ended&&current()&&!post?.settled(),announce:next=>{if(next.pin!==lastAnnounced){lastAnnounced=next.pin;notify(next.ref);}}});}catch{console.log('LOCAL_GENERIC_SOWING_RESOURCE_WAIT');}finally{refreshing=false;}};
     timer=setInterval(()=>void tick(),Math.max(1000,Math.min(consent.interval_ms,5000)));void tick();return()=>{clearInterval(timer);timer=null;};
    },onOutcome(){},onError(){console.error('LOCAL_GENERIC_SOWING_HOLD','INDEPENDENT_CURRENT_SOURCE_OR_RESOURCE_UNAVAILABLE');}}};
  }catch(error){await close();throw error;}
 }};
 return {genericModelRuntime,productPorts:installation?{simulatedDeviceConnection:installation.simulatedDeviceConnection}:{},additionalAllowed(method,path){const b='/api/v1/manager/fields/'+field.field_id+'/resources/device-connections';return !!grant()&&(method==='GET'&&path===b||method==='POST'&&(path===b+'/batch'||(installation?.device_ids??[initialDevices?.seed_drill_id,initialDevices?.spring_band_n?.device_id,initialDevices?.side_band_p?.device_id]).filter(id).some(x=>path===b+'/'+x)));},start(){if(!grant())console.log('LOCAL_GENERIC_SOWING_NOT_ADMITTED');},async close(){closed=true;await installation?.close?.();}};
}
