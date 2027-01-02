import {recordedOperations} from '../../../apps/server/src/domain/program/manager_operating_summary_v1.ts';
// Normal-host, read-only preharvest reference admission. The modeled world
// permit is not third-party source rights and cannot replace original bytes.
// While the original source is missing, this adapter has no READY branch.
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {simulatedScenarioCalendarDigestV1} from '../../../apps/server/src/services/manager_simulated_scenario_calendar_v1.ts';
import {NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_V1 as sourceManifest,NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_SHA256_V1 as sourceDigest} from '../../../apps/server/src/services/manager_simulated_harvest_reference_v1.ts';
import {SIMULATED_PREHARVEST_RAW_ROLE_METRICS_V1 as roles} from '../../../apps/server/src/services/manager_simulated_harvest_raw_binding_v1.ts';

const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'];
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const same=(a,b,ks=keys)=>ks.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const ms=x=>Number.isSafeInteger(x)&&x>=0;
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED'};
const safe=x=>Object.entries(flags).every(([k,v])=>x?.[k]===v);
const hold=reason=>({status:'HOLD',reason,...flags});

export function prepareManagerLocalModeledHarvestReferenceV1({scope:suppliedScope,consent,calendar,readAdmission,readHarvestSourceAdmission,assertHarvestSourceAdmissionCurrent,readCurrentProgram,clock=Date.now,grantCurrent}={}){
 const scope=structuredClone(suppliedScope),model=structuredClone(consent),c=structuredClone(calendar);
 if(process.env.NODE_ENV==='production'||process.env.MCFT_I1_TEST_ONLY!=='1'||!same(scope,scope)||
  !same(model?.scope,scope)||!id(model?.actor_id)||!id(model?.approval_ref)||!id(model?.owner_ref)||model.reference_only===true||model.test_only!==true||model.production_hold!==true||model.physical_execution!==false||
  !id(model.season_work_approval_ref)||!ms(model.created_at_ms)||!ms(model.valid_until_ms)||model.created_at_ms>=model.valid_until_ms||
  !same(c?.scope,scope,keys.slice(0,6))||c.program_fact_id!==scope.program_fact_id||c.crop_code!=='CORN'||
  ![readAdmission,readHarvestSourceAdmission,assertHarvestSourceAdmissionCurrent,readCurrentProgram,clock,grantCurrent].every(f=>typeof f==='function'))
  throw Error('HARVEST_ISOLATED_REFERENCE_HOST_REQUIRED');
 const calendarHash=simulatedScenarioCalendarDigestV1(c);
 let closed=false;
 function owner(){
  if(closed||grantCurrent()!==true)return null;
  const p=structuredClone(readAdmission()),now=clock(),w=p?.world;
  if(!ms(now)||now<model.created_at_ms||now>=model.valid_until_ms||!same(p?.scope,scope)||p.actor_id!==model.actor_id||
   p.schema!=='geox.local-owner-harvest-reference.v1'||p.decision!=='AUTHORIZE_ISOLATED_PREHARVEST_REFERENCE_ONLY'||p.status!=='ACTIVE'||!safe(p)||
   !id(p.approval_ref)||!id(p.source_approval_ref)||p.approval_ref===p.source_approval_ref||
   [model.approval_ref,model.owner_ref,model.season_work_approval_ref,model.preseason_work_approval_ref].includes(p.approval_ref)||
   [model.approval_ref,model.owner_ref,model.season_work_approval_ref,model.preseason_work_approval_ref].includes(p.source_approval_ref)||
   !ms(p.approved_at_ms)||!ms(p.valid_until_ms)||p.approved_at_ms>now||p.valid_until_ms<=now||
   !w||w.region!=='NL'||w.crop_code!=='CORN'||w.product_type!=='GRAIN_MAIZE'||w.source_manifest_sha256!==sourceDigest)return null;
  return p;
 }
 function sourceCurrent(s,p,now){
  if(!s||!same(s.scope,scope)||s.approval_ref!==p.source_approval_ref||s.mode!=='TEST_ONLY'||s.source_lane!=='SIMULATED_DEV_ONLY'||
   s.production_hold!==true||s.physical_execution!==false||!ms(s.approved_at_ms)||!ms(s.valid_until_ms)||s.approved_at_ms>now||s.valid_until_ms<=now||
   s.kernel_support?.representative!==true||s.kernel_support?.direct_measurement!==true||s.kernel_support?.postharvest!==false||
   s.phenology_support?.representative!==true||s.phenology_support?.direct_observation!==true||s.phenology_support?.postharvest!==false||
   s.kernel_device_id!==s.devices?.kernel||s.phenology_device_id!==s.devices?.phenology)return false;
  const names=Object.keys(roles),ds=names.map(role=>s.devices?.[role]);
  if(!ds.every(id)||new Set(ds).size!==names.length)return false;
  return names.every(role=>{
   const b=c.bindings.filter(b=>roles[role].every(([metric,unit])=>b.observations.some(o=>o.metric===metric&&o.unit===unit)));
   return b.length===1&&b[0].device_id===s.devices[role];
  });
 }
 async function readReference(){
  try{
   const p=owner();if(!p)return hold('HARVEST_REFERENCE_OWNER_ADMISSION_NOT_CURRENT');
   const pin=digest(p),s=structuredClone(await readHarvestSourceAdmission()),now=clock();
   if(!sourceCurrent(s,p,now)||await assertHarvestSourceAdmissionCurrent(s)!==true)return hold('HARVEST_RAW_SUPPORT_ADMISSION_NOT_CURRENT');
   const program=await readCurrentProgram();
   if(program?.source!=='manager/field-program/v1'||program.fact_id!==scope.program_fact_id||
    !same(program.payload,scope,keys.slice(0,6))||program.payload.crop_code!=='CORN'||
    program.payload.targets?.yield_target_basis?.product_type!=='GRAIN_MAIZE')return hold('HARVEST_CURRENT_PROGRAM_OR_PRODUCT_CHANGED');
   const current=owner(),latest=clock();
   if(!current||digest(current)!==pin||!sourceCurrent(s,current,latest)||await assertHarvestSourceAdmissionCurrent(s)!==true||
    !owner()||digest(owner())!==pin||simulatedScenarioCalendarDigestV1(c)!==calendarHash)return hold('HARVEST_REFERENCE_ADMISSION_CHANGED');
   // The current immutable manifest expressly lacks original source bytes;
   // an owner-supplied reference/hash is never independent rights verification.
   // Do not construct SimulatedHarvestSourceAdmissionV1 or support from null
   // provenance, nor upgrade a test-world permission to a provider's rights.
   const w=p.world;
   if(w.source_original_ref!==null||w.source_content_sha256!==null||w.rights_evidence_ref!==null||w.rights_evidence_sha256!==null)
    return hold('HARVEST_UNVERIFIED_SOURCE_PROVENANCE_DENIED');
   if(sourceManifest.source_content_sha256===null)
    return hold('HARVEST_SOURCE_ORIGINAL_OR_RIGHTS_NOT_ESTABLISHED');
   // Future lawful originals require a separate verified evidence admission;
   // even changing the manifest cannot make this read-only adapter grant it.
   return hold('HARVEST_SOURCE_INDEPENDENT_RIGHTS_VERIFICATION_REQUIRED');
  }catch{return hold('HARVEST_REFERENCE_ADMISSION_READ_FAILED');}
 }
 return {readReference,close(){closed=true;}};
}

// Generic normal-host provider seam, entirely independent of the old NL
// scenario. Source/identity/world readers are separate current admissions;
// the normal product selects a candidate and owns all claims/effect custody.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {projectManitobaSimulatedHarvestWindowV1,verifyManitobaHarvestOriginalsV1,verifyManitobaDirectMaturityOriginalV1,MANITOBA_DIRECT_MATURITY_ORIGINAL_SHA256_V1,MANITOBA_HARVEST_RAW_ROLE_METRICS_V1,MANITOBA_A_HARVEST_RAW_ROLE_METRICS_V1,MANITOBA_GRAIN_HARVEST_SOURCE_DIGEST_V1} from '../../../apps/server/src/services/manager_simulated_manitoba_harvest_window_v1.ts';
import {validateObservedSimulatedMeasureReceiptIntegrityV1} from '../../../apps/server/src/services/manager_simulated_measure_receipt_v1.ts';
import {MANITOBA_GRAIN_SOWING_SOURCE_V1,MANITOBA_GRAIN_SOWING_SOURCE_DIGEST_V1} from '../../../apps/server/src/domain/agronomy/manitoba-grain-maize-sowing-source-v1.mjs';
import {validateSimulatedHarvestDeviceEffectV1,prepareSimulatedHarvestDeviceEffectV1} from '../../../apps/server/src/services/manager_simulated_harvest_device_effect_v1.ts';
import {validateSimulatedHarvestObservationIntegrityV1} from '../../../apps/server/src/services/manager_simulated_harvest_observation_v1.ts';
import {validEngineeringWorkQualificationV1} from '../../../apps/server/src/domain/program/manager_autonomous_season_plan_v1.ts';
import {ingestTelemetryV1} from '../../../apps/server/src/services/telemetry_ingest_service_v1.ts';
const mflags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false};
const same6=(a,b)=>same(a,b,keys.slice(0,6));
const sha=s=>createHash('sha256').update(s).digest('hex');
const isHash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const goodFlags=x=>Object.entries(mflags).every(([k,v])=>x?.[k]===v);
const signOk=x=>{if(!x)return false;const {content_sha256,...body}=x;return isHash(content_sha256)&&digest(body)===content_sha256;};
const signed=x=>({...x,content_sha256:digest(x)});
const whole=x=>Number.isSafeInteger(x)&&x>=0;
const queryBinding=async(db,s,device_id)=>{const q=await db.query('SELECT field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 LIMIT 2',[s.tenant_id,device_id]);const r=q.rows[0];return q.rows.length===1&&r.field_id===s.field_id&&(typeof r.bound_ts_ms==='number'||typeof r.bound_ts_ms==='string'&&/^\d+$/.test(r.bound_ts_ms))&&whole(Number(r.bound_ts_ms))?{tenant_id:s.tenant_id,field_id:s.field_id,device_id,bound_at_ms:Number(r.bound_ts_ms)}:null;};
// Verify the existing product-native record identity and hash. This is a
// read side only, not a replacement journal or a synthetic planting receipt.
async function readExistingJournalEvent(db,scope,kind,eventPath,ref){
 const query=`SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json->>'type'='fop_autonomous_product_model_test_only_v1' AND ${keys.map((k,j)=>`record_json#>>'{payload,${k}}'=$${j+1}`).join(' AND ')} AND record_json#>>'{payload,kind}'=$8 AND record_json#>>'{payload,body,event,${eventPath}}'=$9 LIMIT 2`;
 const rows=(await db.query(query,[...keys.map(k=>scope[k]),kind,ref])).rows;
 if(rows.length!==1)return null;const r=rows[0],p=r.record_json?.payload,b=p?.body,e=b?.event;
 if(!same(p,scope)||!same(b?.scope,scope)||!id(p.approval_ref)||b.approval_ref!==p.approval_ref||b.test_only!==true||b.action_authority!==false||b.physical_execution!==false||p.kind!==kind||e?.kind!==kind||p.body_sha256!==digest(b))return null;
 const suffix=kind==='WORK_RECEIPT'?e.receipt?.receipt_id:kind==='WORK_CLAIM'?e.prepared?.receipt_id:kind==='HARVEST_MODEL_EFFECT'?e.effect?.claim_ref:kind==='HARVEST_MODEL_CLAIM'?e.model?.claim?.claim_ref:null;
 if(!suffix||r.fact_id!=='fop_product_model_'+digest([keys.map(k=>scope[k]),p.approval_ref,kind,suffix]))return null;
 return {event:e,approval_ref:p.approval_ref,fact_id:r.fact_id,occurred_at_ms:new Date(r.occurred_at).getTime()};
}
// A origin is the original Product SOW claim/receipt plus independently
// settled seed AND synchronized side-band P effects, never B's external
// history or a fabricated SCENARIO_DAY. Only a read-only handoff: no maturity,
// harvest quantity, science qualification or action authority is inferred.
export async function readRegisteredASettledSowingOriginV1(db,{consent,grantCurrent,readCurrentWorkReceiptState,readCurrentJointEffectState,readModeledSowingEffectProof,readModeledJointPEffectCurrent,clock=Date.now}={}){
 try{
  const sc=consent?.scope,now=clock(),permits=[consent?.approval_ref,consent?.owner_ref,consent?.generic_capability_set_approval_ref,consent?.generic_sowing_approval_ref,consent?.generic_joint_side_band_p_approval_ref];
  if(process.env.NODE_ENV==='production'||!same(sc,sc)||!permits.every(id)||new Set(permits).size!==permits.length||consent.test_only!==true||consent.production_hold!==true||consent.physical_execution!==false||!id(consent.actor_id)||!whole(now)||now>=consent.valid_until_ms||![grantCurrent,readCurrentWorkReceiptState,readCurrentJointEffectState,readModeledSowingEffectProof,readModeledJointPEffectCurrent].every(x=>typeof x==='function')||grantCurrent()!==true)return null;
  // Dynamic existing validators deliberately fail closed on an older
  // candidate lacking the original joint receipt and placement contract.
  const verifier=await import('../../../apps/server/src/services/manager_simulated_measure_receipt_v1.ts');
  if(!['retainedModeledSowingProofV1','retainedJointSideBandPProofV1','retainedJointPRunPlacementV1','retainedJointReceiptPairsV1'].every(k=>typeof verifier[k]==='function'))return null;
  const current=()=>grantCurrent()===true&&clock()<consent.valid_until_ms;
  const request={scope:sc,actor_id:consent.actor_id},work=await readCurrentWorkReceiptState(request),sows=work?.work_receipts?.filter(r=>r.prepared?.kind==='SOWING')??[];
  if(!work||work.work_pending!==false||sows.length!==1||!current())return null;
  const r=sows[0],p=r.prepared,q=p.joint_side_band_p?.qualification,run=r.model_sowing_run;
  if(!q||!run?.joint_side_band_p_run||!r.joint_side_band_p||!validateObservedSimulatedMeasureReceiptIntegrityV1(r)||p.candidate_id!=='SOWING_REFERENCE'||!same6(p.scope,sc)||p.program_fact_id!==sc.program_fact_id||p.approval_ref!==consent.approval_ref||p.model_sowing_proof?.model_sowing_approval_ref!==consent.generic_sowing_approval_ref||q.model_joint_side_band_p_approval_ref!==consent.generic_joint_side_band_p_approval_ref||q.approval_ref!==consent.approval_ref||!same6(q.scope,sc)||q.program_fact_id!==sc.program_fact_id||run.joint_side_band_p_run.synchronized_operation!==true||r.joint_side_band_p.actual_consumption!==false)return null;
  const claim=await readExistingJournalEvent(db,sc,'WORK_CLAIM','prepared,receipt_id',r.receipt_id),receipt=await readExistingJournalEvent(db,sc,'WORK_RECEIPT','receipt,receipt_id',r.receipt_id);
  if(!claim||!receipt||claim.approval_ref!==consent.approval_ref||receipt.approval_ref!==consent.approval_ref||digest(claim.event.prepared)!==digest(p)||digest(receipt.event.receipt)!==digest(r)||!whole(claim.occurred_at_ms)||!whole(receipt.occurred_at_ms)||claim.occurred_at_ms>run.started_at_ms||receipt.occurred_at_ms<r.simulated_observed_at_ms||receipt.occurred_at_ms>clock())return null;
  if(!await verifier.retainedModeledSowingProofV1(db,p.model_sowing_proof)||!await verifier.retainedModeledSowingProofV1(db,run)||!await verifier.retainedJointSideBandPProofV1(db,q)||!await verifier.retainedJointPRunPlacementV1(db,run)||!await verifier.retainedJointReceiptPairsV1(db,r)||!current())return null;
  const seedProof=await readModeledSowingEffectProof(r),joint=await readCurrentJointEffectState(request);
  if(!seedProof||seedProof.sowing_receipt_id!==r.receipt_id||!isHash(seedProof.sowing_effect_sha256)||seedProof.sowing_effect_ref!=='model-sowing-effect-'+seedProof.sowing_effect_sha256||!joint||joint.receipt_id!==r.receipt_id||joint.modeled_seed_placement_effect_verified!==true||joint.modeled_p_placement_effect_verified!==true||joint.actual_consumption!==false||await readModeledJointPEffectCurrent(r)!==true||!current())return null;
  const effectRows=(await db.query("SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE source IN ('test-only/independent-modeled-sowing-effect/v1','test-only/independent-modeled-joint-side-band-p-effect/v1') AND record_json#>>'{payload,receipt_id}'=$1 LIMIT 3",[r.receipt_id])).rows;
  const seedRow=effectRows.find(x=>x.source==='test-only/independent-modeled-sowing-effect/v1'),pRow=effectRows.find(x=>x.source==='test-only/independent-modeled-joint-side-band-p-effect/v1'),se=seedRow?.record_json?.payload,pe=pRow?.record_json?.payload;
  const effectCurrent=(row,e,type,prefix)=>row?.record_json?.type===type&&signOk(e)&&row.fact_id===prefix+e.content_sha256&&same(e.scope,sc)&&e.actor_id===consent.actor_id&&e.consent_ref===consent.approval_ref&&e.receipt_id===r.receipt_id&&e.receipt_sha256===digest(r)&&e.test_only===true&&e.production_hold===true&&e.physical_execution===false&&e.action_authority===false&&whole(e.observed_at_ms)&&whole(e.retained_at_ms)&&e.observed_at_ms>=receipt.occurred_at_ms&&e.retained_at_ms>=e.observed_at_ms&&e.retained_at_ms<=clock()&&new Date(row.occurred_at).getTime()===e.retained_at_ms;
  if(effectRows.length!==2||!effectCurrent(seedRow,se,'modeled_sowing_effect_proof_v1','model-sowing-effect-')||!effectCurrent(pRow,pe,'modeled_joint_side_band_p_effect_v1','model-joint-side-band-p-effect-')||seedRow.fact_id!==seedProof.sowing_effect_ref||se.retained_at_ms!==seedProof.sowing_effect_retained_at_ms||se.model_sowing_approval_ref!==consent.generic_sowing_approval_ref||se.device_id!==p.device_id||se.stock_before-se.stock_after!==r.simulated_observed_quantity||pe.model_joint_side_band_p_approval_ref!==consent.generic_joint_side_band_p_approval_ref||pe.p_device_id!==q.p_device_id||pe.qualification_sha256!==q.content_sha256||pe.run_sha256!==run.content_sha256||Math.abs(pe.stock_before-pe.stock_after-r.joint_side_band_p.quantity)>1e-7||!current())return null;
  const again=await readCurrentJointEffectState(request);if(digest(again)!==digest(joint)||digest(await readModeledSowingEffectProof(r))!==digest(seedProof)||await readModeledJointPEffectCurrent(r)!==true||!current())return null;
  return signed({scope:sc,consent_ref:consent.approval_ref,model_sowing_approval_ref:consent.generic_sowing_approval_ref,model_joint_side_band_p_approval_ref:consent.generic_joint_side_band_p_approval_ref,receipt_id:r.receipt_id,receipt_sha256:digest(r),work_claim_fact_id:claim.fact_id,work_claim_at_ms:claim.occurred_at_ms,work_receipt_fact_id:receipt.fact_id,work_receipt_at_ms:receipt.occurred_at_ms,sowing_receipt:r,sowing_effect_proof:seedProof,seed_effect_ref:seedRow.fact_id,seed_effect_sha256:se.content_sha256,p_effect_ref:pRow.fact_id,p_effect_sha256:pe.content_sha256,settled_at_ms:Math.max(se.retained_at_ms,pe.retained_at_ms),valid_until_ms:consent.valid_until_ms,semantics:'ORIGINAL_A_JOINT_SOWING_AND_P_SETTLEMENT_TEST_ONLY_NOT_ACTUAL',...mflags,modeled_sowing_day:null,actual_sowing_established:false,harvest_decision_established:false});
 }catch{return null;}
}
// Adapt the original controller-bound native settlement proof to the
// existing independent receipt/seed/P read side without another journal
// connection. Caller provides the actual current original proof obtained
// in the supplied scope/transaction; the exact original rows are reread.
export async function readRegisteredAOriginFromNativeV1(db,{native,consent,grantCurrent,clock=Date.now}={}){
 try{
  const r=native?.receipt;
  if(!r||native.test_only!==true||native.physical_execution!==false||native.modeled_seed_placement_effect_verified!==true||native.modeled_p_placement_effect_verified!==true||r.prepared?.approval_ref!==consent.approval_ref||!same6(r.prepared.scope,consent.scope)||r.prepared.program_fact_id!==consent.scope.program_fact_id||typeof grantCurrent!=='function'||grantCurrent()!==true)return null;
  const seed={sowing_receipt_id:r.receipt_id,sowing_effect_ref:native.sowing_effect_ref,sowing_effect_sha256:native.sowing_effect_sha256,sowing_effect_retained_at_ms:native.sowing_effect_retained_at_ms};
  return readRegisteredASettledSowingOriginV1(db,{consent,grantCurrent,clock,readCurrentWorkReceiptState:async()=>({work_receipts:[r],work_pending:false}),readCurrentJointEffectState:async()=>({receipt_id:r.receipt_id,modeled_seed_placement_effect_verified:true,modeled_p_placement_effect_verified:true,actual_consumption:false}),readModeledSowingEffectProof:async()=>seed,readModeledJointPEffectCurrent:async()=>true});
 }catch{return null;}
}
// A independent logical-date read bridge. Current source may establish an
// observed timeline but not crop maturity; CHU metadata is not GDU policy.
// Exact previously retained pre-sow ADR originals must have been written
// BEFORE original claim; missing source/HOLD cannot be reconstructed later.
export async function readRegisteredASettledSowingDateV1(db,{settlement,consent,identity,grantCurrent,readCurrentSettlement,clock=Date.now}={}){
 try{
  const sc=consent?.scope,p=settlement?.sowing_receipt?.prepared,now=clock();
  if(!signOk(settlement)||settlement.semantics!=='ORIGINAL_A_JOINT_SOWING_AND_P_SETTLEMENT_TEST_ONLY_NOT_ACTUAL'||!goodFlags(settlement)||!same(settlement.scope,sc)||settlement.consent_ref!==consent.approval_ref||!p||identity?.region!=='CA-MB'||identity.crop_code!=='CORN'||identity.product_type!=='GRAIN_MAIZE'||!same6(identity.scope,sc)||identity.program_fact_id!==sc.program_fact_id||!id(identity.cultivar_id)||!isHash(identity.boundary_sha256)||![grantCurrent,readCurrentSettlement].every(f=>typeof f==='function')||grantCurrent()!==true||now>=settlement.valid_until_ms||digest(await readCurrentSettlement(db))!==digest(settlement))return null;
  const rows=(await db.query(`SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE source='test-only/independent-regional-sowing-reference/v1' AND record_json->>'type'='simulated_regional_sowing_source_fact_v1' AND record_json#>>'{payload,kind}'='MB_COUPLED_CURRENT_SCIENCE_REFERENCE' AND ${keys.map((k,j)=>`record_json#>>'{payload,scope,${k}}'=$${j+1}`).join(' AND ')} AND record_json#>>'{payload,consent_ref}'=$8 AND record_json#>>'{payload,coupled_reference,reference_sha256}'=$9 LIMIT 2`,[...keys.map(k=>sc[k]),consent.approval_ref,p.science_window_ref])).rows;
  const row=rows[0],v=row?.record_json?.payload,a=v?.physical_reference,b=v?.coupled_reference,refHash=x=>{const {reference_sha256,...body}=x??{};return isHash(reference_sha256)&&digest(body)===reference_sha256;};
  if(rows.length!==1||!signOk(v)||row.fact_id!==v.fact_id||!isHash(v.admission_sha256)||row.fact_id!=='regional_sowing_'+digest({scope:sc,admissionHash:v.admission_sha256,kind:'MB_COUPLED_CURRENT_SCIENCE_REFERENCE',extra:p.science_window_ref})||!same(v.scope,sc)||v.consent_ref!==consent.approval_ref||v.approval_ref!==settlement.model_joint_side_band_p_approval_ref||v.source_event_ref!==p.source_event_ref||v.region!=='CA-MB'||v.regional_method!=='MANITOBA_GRAIN_ORDINARY_TARGET_STAND_REFERENCE_V1'||v.boundary_sha256!==identity.boundary_sha256||v.semantics!=='INDEPENDENT_CURRENT_COUPLED_MODEL_REFERENCE_NOT_ACTUAL_OPERATION'||v.test_only!==true||v.production_hold!==true||v.physical_execution!==false||v.action_authority!==false||!instant(v.actual_retained_at)||Date.parse(v.actual_retained_at)!==new Date(row.occurred_at).getTime()||Date.parse(v.actual_retained_at)>settlement.work_claim_at_ms||!refHash(a)||!refHash(b)||b.reference_sha256!==p.science_window_ref||b.sowing_current_reference_sha256!==a.reference_sha256||!same(a.scope,sc)||!same(b.scope,sc)||b.consent_ref!==consent.approval_ref||b.model_joint_side_band_p_approval_ref!==settlement.model_joint_side_band_p_approval_ref||b.source_event_ref!==p.source_event_ref||b.sowing_quantity!==p.quantity||b.p_quantity!==p.joint_side_band_p.qualification.p_quantity||a.quantity!==p.quantity||a.current_science_result_sha256!==v.current_evaluator_result_sha256||b.sowing_current_evaluator_result_sha256!==v.current_evaluator_result_sha256||b.seed_lot_ref!==p.model_sowing_proof.seed_lot_ref||a.regional_method!==v.regional_method||a.model_calendar_sha256!==v.model_calendar_sha256||a.modeled_day!==v.modeled_day||!/^\d{4}-\d{2}-\d{2}$/.test(v.modeled_day)||a.whole_seed_requirement_reference?.seed_fact_id!==p.model_sowing_proof.seed_lot_ref||!isHash(v.model_calendar_sha256)||!isHash(v.current_evaluator_result_sha256)||v.source_manifest_sha256!==MANITOBA_GRAIN_SOWING_SOURCE_DIGEST_V1||v.source_version!==MANITOBA_GRAIN_SOWING_SOURCE_V1.version)return null;
  // The original current coupled Plan checkpoint (not a successor
  // reconstruction) must carry the same exact evaluator/physical source pin.
  const cps=(await db.query(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json->>'type'='fop_autonomous_product_model_test_only_v1' AND ${keys.map((k,j)=>`record_json#>>'{payload,${k}}'=$${j+1}`).join(' AND ')} AND record_json#>>'{payload,approval_ref}'=$8 AND record_json#>>'{payload,kind}'='CHECKPOINT' AND record_json#>>'{payload,body,event,checkpoint,plan_review,semantic_sha256}'=$9 AND occurred_at<=$10::timestamptz ORDER BY occurred_at DESC,fact_id DESC LIMIT 1`,[...keys.map(k=>sc[k]),consent.approval_ref,p.plan_semantic_sha256,iso(settlement.work_claim_at_ms)])).rows;
  const cpRow=cps[0],cpPayload=cpRow?.record_json?.payload,cpBody=cpPayload?.body,cpEvent=cpBody?.event,cp=cpEvent?.checkpoint,line=cp?.plan_review?.lines?.filter(l=>l.candidate_id==='SOWING_REFERENCE'),release=line?.[0]?.current_coupled_sowing_release;
  if(cps.length!==1||!same(cpPayload,sc)||!same(cpBody?.scope,sc)||cpPayload.approval_ref!==consent.approval_ref||cpBody.approval_ref!==consent.approval_ref||cpPayload.body_sha256!==digest(cpBody)||cpEvent.kind!=='CHECKPOINT'||cpEvent.revision!==cp?.revision||cpRow.fact_id!=='fop_product_model_'+digest([keys.map(k=>sc[k]),consent.approval_ref,'CHECKPOINT',cp.revision])||cp.source_event_ref!==p.source_event_ref||line?.length!==1||line[0].science_window_ref!==p.science_window_ref||release?.reference_sha256!==b.reference_sha256||release.current_evaluator_result_sha256!==v.current_evaluator_result_sha256||release.prior_checkpoint_revision!==v.prior_checkpoint_revision||release.prior_checkpoint_sha256!==v.prior_checkpoint_sha256)return null;
  // Read the original independently retained regional calendar itself,
  // not a date supplied by a caller or inferred from wall custody.
  const cal=(await db.query(`SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE source='test-only/independent-regional-sowing-reference/v1' AND record_json->>'type'='simulated_regional_sowing_source_fact_v1' AND record_json#>>'{payload,kind}'='MODEL_CALENDAR' AND record_json#>>'{payload,content_sha256}'=$1 AND ${keys.map((k,j)=>`record_json#>>'{payload,scope,${k}}'=$${j+2}`).join(' AND ')} LIMIT 2`,[v.model_calendar_sha256,...keys.map(k=>sc[k])])).rows,cr=cal[0],c=cr?.record_json?.payload;
  if(cal.length!==1||!signOk(c)||c.fact_id!==cr.fact_id||cr.fact_id!=='regional_sowing_'+digest({scope:sc,admissionHash:v.admission_sha256,kind:'MODEL_CALENDAR',extra:c.calendar})||!same(c.scope,sc)||c.admission_sha256!==v.admission_sha256||c.calendar?.semantics!=='SIMULATED_LOGICAL_CALENDAR_NOT_WALL_CLOCK'||c.calendar.modeled_day!==v.modeled_day||!instant(c.actual_retained_at)||Date.parse(c.actual_retained_at)!==new Date(cr.occurred_at).getTime()||Date.parse(c.actual_retained_at)>settlement.work_claim_at_ms)return null;
  if(grantCurrent()!==true||digest(await readCurrentSettlement(db))!==digest(settlement))return null;
  return signed({scope:sc,consent_ref:consent.approval_ref,sowing_receipt_id:settlement.receipt_id,sowing_receipt_sha256:settlement.receipt_sha256,seed_effect_sha256:settlement.seed_effect_sha256,p_effect_sha256:settlement.p_effect_sha256,settlement_sha256:settlement.content_sha256,modeled_sowing_day:v.modeled_day,model_calendar_sha256:v.model_calendar_sha256,retained_sowing_source_ref:row.fact_id,retained_sowing_source_sha256:v.content_sha256,actual_sowing_established:false,...mflags,semantics:'ORIGINAL_SETTLED_A_MODELED_SOWING_DATE_NOT_ACTUAL'});
 }catch{return null;}
}
export async function readRegisteredASettledHarvestTimelineV1(db,{settlement,consent,identity,grantCurrent,readCurrentSettlement,readCurrentSettledThermalHistory,assertCurrentSettledThermalHistory,clock=Date.now}={}){
 try{
  const sc=consent?.scope,p=settlement?.sowing_receipt?.prepared,now=clock();
  if(!signOk(settlement)||settlement.semantics!=='ORIGINAL_A_JOINT_SOWING_AND_P_SETTLEMENT_TEST_ONLY_NOT_ACTUAL'||!goodFlags(settlement)||!same(settlement.scope,sc)||settlement.consent_ref!==consent.approval_ref||!p||identity?.region!=='CA-MB'||identity.crop_code!=='CORN'||identity.product_type!=='GRAIN_MAIZE'||!same6(identity.scope,sc)||identity.program_fact_id!==sc.program_fact_id||!id(identity.cultivar_id)||!isHash(identity.boundary_sha256)||![grantCurrent,readCurrentSettlement,readCurrentSettledThermalHistory,assertCurrentSettledThermalHistory].every(f=>typeof f==='function')||grantCurrent()!==true||now>=settlement.valid_until_ms||digest(await readCurrentSettlement(db))!==digest(settlement))return null;
  const date=await readRegisteredASettledSowingDateV1(db,{settlement,consent,identity,grantCurrent,readCurrentSettlement,clock});
  if(!date)return null;
  const t=await readCurrentSettledThermalHistory(db,{settlement,date,identity}),i=t?.identity;
  if(!signOk(t)||t.source_semantics!=='INDEPENDENT_POST_SETTLEMENT_MODELED_ENVIRONMENT_NOT_ACTUAL_WEATHER'||!goodFlags(t)||t.source_lane!=='SIMULATED_DEV_ONLY'||!same(t.anchor?.scope,sc)||t.anchor.consent_ref!==consent.approval_ref||t.source_context_sha256!==digest(t.anchor)||t.anchor.sowing_receipt_sha256!==settlement.receipt_sha256||digest(t.sowing_receipt)!==settlement.receipt_sha256||digest(t.sowing_effect_proof)!==digest(settlement.sowing_effect_proof)||t.modeled_sowing_day!==date.modeled_sowing_day||!same6(i?.scope,sc)||i.program_fact_id!==sc.program_fact_id||i.crop_code!==identity.crop_code||i.cultivar_id!==identity.cultivar_id||!instant(t.logical_as_of)||t.logical_as_of.slice(0,10)<=date.modeled_sowing_day||!Array.isArray(t.days)||!t.days.length||!whole(t.valid_until_ms)||clock()>=t.valid_until_ms||assertCurrentSettledThermalHistory(t)!==true||grantCurrent()!==true)return null;
  let prior=settlement.settled_at_ms;
  for(const [j,d] of t.days.entries()){if(!signOk(d)||!same(d.scope,sc)||d.source_context_sha256!==t.source_context_sha256||d.logical_day!==iso(Date.parse(date.modeled_sowing_day)+j*86400000).slice(0,10)||d.ordinal!==j+1||!whole(d.actual_observed_at_ms)||d.actual_observed_at_ms<=prior||!whole(d.actual_retained_at_ms)||d.actual_retained_at_ms<d.actual_observed_at_ms||d.actual_retained_at_ms>clock())return null;prior=d.actual_observed_at_ms;}
  if(t.logical_as_of!==iso(Date.parse(date.modeled_sowing_day)+t.days.length*86400000+12*3600000)||assertCurrentSettledThermalHistory(t)!==true||grantCurrent()!==true||digest(await readCurrentSettlement(db))!==digest(settlement))return null;
  return signed({scope:sc,consent_ref:consent.approval_ref,region:'CA-MB',crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:identity.cultivar_id,boundary_sha256:identity.boundary_sha256,sowing_receipt_id:settlement.receipt_id,sowing_receipt_sha256:settlement.receipt_sha256,seed_effect_sha256:settlement.seed_effect_sha256,p_effect_sha256:settlement.p_effect_sha256,settlement_sha256:settlement.content_sha256,model_sowing_day:date.modeled_sowing_day,model_calendar_sha256:date.model_calendar_sha256,retained_sowing_source_ref:date.retained_sowing_source_ref,retained_sowing_source_sha256:date.retained_sowing_source_sha256,source_context_sha256:t.source_context_sha256,thermal_history_sha256:t.content_sha256,settlement_retained_at_ms:settlement.settled_at_ms,latest_thermal_retained_at_ms:t.days.at(-1).actual_retained_at_ms,logical_as_of:t.logical_as_of,valid_until_ms:Math.min(settlement.valid_until_ms,t.valid_until_ms),...mflags,semantics:'ORIGINAL_SETTLED_A_MODEL_CHRONOLOGY_TEST_ONLY_NOT_ACTUAL',actual_sowing_established:false,modeled_maturity_established:false,harvest_decision_established:false});
 }catch{return null;}
}
// Read the original durable same-consent model lineage. Never promote a
// returned capacity or an unresolved model claim into a completed batch.
export async function readRegisteredBHarvestJournalV1(db,config){
 return readRegisteredHarvestJournalChainV1(db,config,false);
}
// A uses only the original current FOP verified prior-work read. Never
// remove non-harvest rows from the B chain or conceal an unknown operation.
// The callback must be bound by the active original controller and reuse
// this exact caller transaction when one is supplied.
export async function readRegisteredAHarvestJournalV1(db,config){
 try{
  const {scope,consent,readCurrentPriorOperations,grantCurrent,transaction}=config??{};
  if(typeof readCurrentPriorOperations!=='function'||typeof grantCurrent!=='function'||grantCurrent()!==true||transaction!==undefined&&transaction!==db)return null;
  const p=await readCurrentPriorOperations(transaction);
  if(!p||p.prior_operations_verified!==true||p.modeled_seed_placement_effect_verified!==true||p.modeled_p_placement_effect_verified!==true||p.test_only!==true||p.physical_execution!==false||p.receipt?.prepared?.approval_ref!==consent.approval_ref||!same6(p.receipt?.prepared?.scope,scope)||p.receipt?.prepared?.program_fact_id!==scope.program_fact_id)return null;
  const r=await readRegisteredHarvestJournalChainV1(db,config,true);
  return r&&grantCurrent()===true&&digest(await readCurrentPriorOperations(transaction))===digest(p)?r:null;
 }catch{return null;}
}
async function readRegisteredHarvestJournalChainV1(db,{scope,consent,initial_state,clock=Date.now},aOnly){
 try{
  const events=await db.query(`SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json->>'type'='fop_autonomous_product_model_test_only_v1' AND ${keys.map((k,j)=>`record_json#>>'{payload,${k}}'=$${j+1}`).join(' AND ')} AND record_json#>>'{payload,kind}' IN ('HARVEST_MODEL_CLAIM','HARVEST_MODEL_EFFECT','HARVEST_OBSERVATION'${aOnly?'':",'WORK_CLAIM','WORK_RECEIPT','CLAIM','RECEIPT'"}) LIMIT $8`,[...keys.map(k=>scope[k]),3*consent.generic_harvest_max_operations+1]);
  if(events.rows.length>3*consent.generic_harvest_max_operations||!signOk(initial_state)||!goodFlags(initial_state)||initial_state.revision!==0||!same6(initial_state.scope,scope)||initial_state.program_fact_id!==scope.program_fact_id||!same(scope,consent.scope)||initial_state.world_ref!==consent.generic_harvest_world_ref)return null;
  const decoded=events.rows.map(r=>{const p=r.record_json?.payload,b=p?.body,e=b?.event,k=e?.kind;
   const ref=k==='HARVEST_MODEL_CLAIM'?e.model?.claim?.claim_ref:k==='HARVEST_MODEL_EFFECT'?e.effect?.claim_ref:k==='HARVEST_OBSERVATION'?e.receipt?.receipt_id:null;
   if(!ref||!same(p,scope)||!same(b?.scope,scope)||p.approval_ref!==consent.approval_ref||b.approval_ref!==consent.approval_ref||p.body_sha256!==digest(b)||p.kind!==k||b.test_only!==true||b.action_authority!==false||b.physical_execution!==false||r.fact_id!=='fop_product_model_'+digest([keys.map(k=>scope[k]),consent.approval_ref,k,ref]))throw Error('B_ORIGINAL_JOURNAL_LINEAGE');return e;});
  const claims=decoded.filter(e=>e.kind==='HARVEST_MODEL_CLAIM').map(e=>e.model).sort((a,b)=>a.before_state.revision-b.before_state.revision),
    effects=decoded.filter(e=>e.kind==='HARVEST_MODEL_EFFECT'),observations=decoded.filter(e=>e.kind==='HARVEST_OBSERVATION');
  let state=initial_state,used=0;const batches=[];let pending=false;
  if(new Set(claims.map(c=>c.claim.claim_ref)).size!==claims.length||new Set(claims.map(c=>c.source_event_ref)).size!==claims.length||new Set(effects.map(e=>e.effect.claim_ref)).size!==effects.length||new Set(observations.map(o=>o.model_claim_ref)).size!==observations.length)return null;
  for(const model of claims){
   const c=model.claim,effectRow=effects.find(e=>e.effect.claim_ref===c.claim_ref),observation=observations.find(o=>o.model_claim_ref===c.claim_ref);
   if(pending||!signOk(c)||!goodFlags(c)||!same6(c.scope,scope)||c.program_fact_id!==scope.program_fact_id||c.approval_ref!==consent.approval_ref||model.work_approval_ref!==consent.generic_harvest_approval_ref||model.observation_approval_ref!==consent.generic_harvest_observation_approval_ref||c.world_ref!==consent.generic_harvest_world_ref||c.before_state_sha256!==state.content_sha256||digest(model.before_state)!==digest(state)||!whole(c.max_transfer_kg)||used+c.max_transfer_kg>consent.generic_harvest_max_total_kg||c.started_at_ms>clock())return null;
   if(!effectRow){if(observation)return null;pending=true;continue;}
   const {effect,run}=effectRow,projected=prepareSimulatedHarvestDeviceEffectV1({state,claim:c,window:model.window,run},{grantCurrent:()=>true,windowCurrent:()=>true,claimCurrent:()=>true,stateCurrent:()=>true,runCurrent:()=>true,readCommittedEffect:()=>null});
   if(projected.status!=='SIMULATED_HARVEST_EFFECT_PREPARED'||digest(projected.effect)!==digest(effect)||!validateSimulatedHarvestDeviceEffectV1(effect)||effect.observed_at_ms>clock())return null;
   if(!observation){pending=true;continue;}
   const o=observation.receipt;
   if(!validateSimulatedHarvestObservationIntegrityV1(o)||!same6(o.scope,scope)||o.program_fact_id!==scope.program_fact_id||observation.effect_sha256!==effect.content_sha256||o.batch_ref!==effect.batch_ref||o.device_id!==effect.device_id||o.simulated_grain_mass_kg!==effect.simulated_grain_mass_kg||o.simulated_moisture_pct!==effect.simulated_grain_moisture_pct||o.simulated_observed_at_ms!==effect.observed_at_ms||o.modeled_revenue!==null)return null;
   state=effect.after_state;used+=o.simulated_grain_mass_kg;batches.push({model,effect,receipt:o});
  }
  if(effects.some(e=>!claims.some(c=>c.claim.claim_ref===e.effect.claim_ref))||observations.length!==batches.length||used>consent.generic_harvest_max_total_kg||claims.length>consent.generic_harvest_max_operations)return null;
  return {state,batches,pending,used_kg:used,operation_count:claims.length};
 }catch{return null;}
}
// Await one IN-FLIGHT model device operation. Node timers may wake before
// their requested wall interval (observed 99ms for 100ms). Never round or
// backdate an observation: both actual wall and monotonic clocks must have
// reached the independent source minimum. A current grant/deadline failure
// is terminal for this attempt and never starts another device operation.
export async function waitRegisteredBRouteDeviceElapsedV1({minimum_ms,until,clock=Date.now,monotonic=()=>performance.now(),grantCurrent,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
 const started=clock(),monoStart=monotonic();
 if(!whole(minimum_ms)||minimum_ms<=0||!whole(until)||!whole(started)||!Number.isFinite(monoStart)||typeof grantCurrent!=='function')return {status:'HOLD',reason:'ROUTE_DEVICE_TIME_INPUT_INVALID'};
 while(true){
  const wall=clock(),mono=monotonic(),elapsed=wall-started,monoElapsed=mono-monoStart;
  if(!whole(wall)||!Number.isFinite(mono)||elapsed<0||monoElapsed<0)return {status:'HOLD',reason:'ROUTE_DEVICE_CLOCK_NOT_MONOTONIC'};
  if(grantCurrent()!==true||wall>=until||monoElapsed>=until-started)return {status:'HOLD',reason:'ROUTE_DEVICE_GRANT_OR_WINDOW_ENDED',elapsed_ms:elapsed};
  if(elapsed>=minimum_ms&&monoElapsed>=minimum_ms)return {status:'OBSERVED',device_started_at_ms:started,observed_at_ms:wall};
  const remaining=Math.max(1,Math.ceil(minimum_ms-elapsed),Math.ceil(minimum_ms-monoElapsed));
  if(wall+remaining>=until||monoElapsed+remaining>=until-started)return {status:'HOLD',reason:'ROUTE_DEVICE_WINDOW_INSUFFICIENT',elapsed_ms:elapsed};
  await sleep(remaining);
 }
}
// The independent custody device model runs only against a completed exact
// original batch and current source/device proof. Each stage is observed
// after its own actual elapsed interval and retained once. It never edits
// the original canonical effect state or increases a harvest cap.
export async function retainRegisteredBHarvestRouteBatchV1(batch,{m,a,r,consent,devices,readChain,resolveBindings,assertRouteCurrent,bindingPin,readerPool,writerPool,clock,live,until,routeAttempts,origin='B',beginRouteBatch}){
   const stageKinds=['TRANSPORT_RECEIVED','DRYING_FINISHED','STORAGE_RECEIVED'];
   const routeId=(b,k)=>'modeled-harvest-route-'+digest([consent.scope,consent.approval_ref,m.world_ref,b.effect.batch_ref,k]);
   const routeState=(q=0)=>({transport_wet_kg:q,wet_receiving_wet_kg:0,dryer_dry_pending_kg:0,stored_dry_kg:0,water_removed_kg:0,reservation_wet_kg:q});
   const routeSource='test-only/independent-harvest-route-observation/v1';const routeHold=(kind,reason,elapsed_ms=null,required_ms=null)=>{console.log('REGISTERED_'+origin+'_HARVEST_ROUTE_HOLD',JSON.stringify({test_only:true,kind,reason,elapsed_ms,required_ms,physical_execution:false}));return false;};

    if(!m.route_model||!a.source_approvals.route||!live())return routeHold(null,'INDEPENDENT_ROUTE_GRANT_NOT_CURRENT');
    const {effect:e,receipt:o}=batch;if(!validateSimulatedHarvestDeviceEffectV1(e)||!validateSimulatedHarvestObservationIntegrityV1(o)||!same6(e.scope,consent.scope)||!same6(o.scope,consent.scope)||e.program_fact_id!==consent.scope.program_fact_id||o.program_fact_id!==consent.scope.program_fact_id||e.world_ref!==m.world_ref||o.batch_ref!==e.batch_ref||o.simulated_grain_mass_kg!==e.simulated_grain_mass_kg)return routeHold(null,'ORIGINAL_BATCH_SCOPE_OR_EFFECT_INVALID');const wet=e.simulated_grain_mass_kg,moist=e.simulated_grain_moisture_pct,target=m.route_model.target_moisture_pct;
    const solid=wet*(100-moist)/100,dry=moist<=target?wet:Math.floor(solid*100/(100-target));
    // Integer kg source model can represent the physical conservation only
    // where rounded mass remains at least the independent dry solids. Else
    // the route result is unknown; do not invent a quality/loss value.
    if(!whole(dry)||dry<=0||dry>wet||dry<solid||!whole(wet-dry)||wet>m.initial_state.transport_free_kg||wet>m.initial_state.wet_receiving_unreserved_kg||wet>m.initial_state.dryer_unreserved_kg||dry>m.initial_state.dry_storage_unreserved_kg)return routeHold(null,'INDEPENDENT_ROUTE_MASS_OR_CAPACITY_NOT_REPRESENTABLE');
    let prev=null,before=routeState(wet);
    for(const [j,kind] of stageKinds.entries()){
     const id=routeId(batch,kind),device_id=[devices.transport,devices.drying,devices.storage][j],minimum_device_duration_ms=m.route_model.durations_ms[kind],mass_kg=j===0?wet:dry,input_mass_kg=j===2?dry:wet;
     const after=j===0?{...routeState(),wet_receiving_wet_kg:wet,reservation_wet_kg:wet}:j===1?{...routeState(),dryer_dry_pending_kg:dry,water_removed_kg:wet-dry,reservation_wet_kg:wet}:{...routeState(),stored_dry_kg:dry,water_removed_kg:wet-dry};
     const bindings=await resolveBindings(readerPool),binding=bindings?.find(b=>b.device_id===device_id);
     if(!binding||digest(bindings)!==bindingPin||!live())return routeHold(kind,'CURRENT_NATIVE_ROUTE_BINDING_NOT_ESTABLISHED');
     const base={...mflags,scope:consent.scope,consent_ref:consent.approval_ref,approval_ref:a.source_approvals.route,world_ref:m.world_ref,batch_ref:e.batch_ref,receipt_id:o.receipt_id,effect_sha256:e.content_sha256,kind,device_id,mass_kg,quantity_unit:'kg',native_binding_sha256:binding.native_binding_sha256,source_original_sha256:r.source_sha256,previous_stage_ref:prev?.fact_id??null,previous_stage_sha256:prev?.payload.content_sha256??null,before_state:before,after_state:after,minimum_device_duration_ms,input_mass_kg,water_removed_kg:j===1?wet-dry:null};
     const read=async()=>{const rows=(await readerPool.query('SELECT source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[id])).rows;if(!rows.length)return null;const rr=rows[0],p=rr.record_json?.payload,{content_sha256,device_started_at_ms,observed_at_ms,...rest}=p??{};
      return rows.length===1&&rr.source===routeSource&&rr.record_json?.type==='modeled_harvest_route_observation_v1'&&signOk(p)&&digest(rest)===digest(base)&&whole(device_started_at_ms)&&whole(observed_at_ms)&&device_started_at_ms>=(prev?.payload.observed_at_ms??e.observed_at_ms)&&observed_at_ms-device_started_at_ms>=minimum_device_duration_ms&&observed_at_ms<until&&observed_at_ms<=clock()&&new Date(rr.occurred_at).getTime()===observed_at_ms?{fact_id:id,payload:p}:false;};
     let retained=await read();
     if(retained===false)return routeHold(kind,'RETAINED_ROUTE_OBSERVATION_CONFLICT');
     if(!retained){
      if(routeAttempts.has(id)||!await assertRouteCurrent(readerPool)||clock()+minimum_device_duration_ms>=until||!live())return routeHold(kind,'PRE_DEVICE_ROUTE_GRANT_OR_TIME_OR_ATTEMPT_NOT_CURRENT');
      const chain=await readChain(readerPool);if(!chain||chain.pending||!chain.batches.some(b=>b.effect.content_sha256===e.content_sha256&&b.receipt.receipt_id===o.receipt_id))return routeHold(kind,'PRE_DEVICE_ORIGINAL_BATCH_NOT_CURRENT');
      if(beginRouteBatch&&await beginRouteBatch(batch)!==true)return routeHold(kind,'ORIGINAL_ROUTE_BATCH_ATTEMPT_UNRESOLVED');
      routeAttempts.add(id);const timed=await waitRegisteredBRouteDeviceElapsedV1({minimum_ms:minimum_device_duration_ms,until,clock,grantCurrent:live});
      if(timed.status!=='OBSERVED')return routeHold(kind,timed.reason,timed.elapsed_ms??null,minimum_device_duration_ms);const {device_started_at_ms,observed_at_ms}=timed;
      if(observed_at_ms-device_started_at_ms<minimum_device_duration_ms||observed_at_ms>=until||!live()||!await assertRouteCurrent(readerPool)||clock()>=until)return routeHold(kind,'POST_DEVICE_CURRENT_ROUTE_OR_WINDOW_CHANGED',observed_at_ms-device_started_at_ms,minimum_device_duration_ms);
      const currentChain=await readChain(readerPool);if(!currentChain||currentChain.pending||!currentChain.batches.some(b=>b.effect.content_sha256===e.content_sha256&&b.receipt.receipt_id===o.receipt_id)||!live())return routeHold(kind,'POST_DEVICE_ORIGINAL_BATCH_NOT_CURRENT');
      const payload=signed({...base,device_started_at_ms,observed_at_ms});
      await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[id,iso(observed_at_ms),routeSource,JSON.stringify({type:'modeled_harvest_route_observation_v1',payload})]);
      retained=await read();if(!retained||digest(retained.payload)!==digest(payload))return routeHold(kind,'ROUTE_OBSERVATION_READBACK_NOT_EXACT');
      console.log('REGISTERED_'+origin+'_HARVEST_ROUTE_OBSERVED',JSON.stringify({test_only:true,kind,elapsed_ms:observed_at_ms-device_started_at_ms,mass_kg,physical_execution:false}));
     }
     prev=retained;before=after;
    }return live();
   }
// Next source event comes from an actual native raw storage observation,
// not from the prior claim ID or its proposed quantity. The caller must
// independently verify the completed original previous batch first.
export async function advanceRegisteredBHarvestWorldObservationV1(state,{worldState,prepared,devices,m,readerPool,resolveBindings,emit,clock,live,assertSourceCurrent,readChain,assertRouteComplete,origin='B'}){
    if(!live()||!prepared||state.revision!==worldState.revision+1)return false;const chain=await readChain(readerPool);if(!chain||chain.pending||digest(chain.state)!==digest(state)||digest(chain.batches.at(-1)?.effect.before_state)!==digest(worldState)||await assertRouteComplete(readerPool,chain)!==true)return false;
    const d=devices.storage,bindings=await resolveBindings(readerPool),binding=bindings?.find(b=>b.device_id===d),timestamp=clock(),old=prepared.history.admissions.at(-1);
    if(!binding||digest(bindings)!==prepared.binding_pin||timestamp<=old.wall_observed_at_ms||!live())return false;
    const metrics=MANITOBA_HARVEST_RAW_ROLE_METRICS_V1.storage,values=[state.dry_storage_unreserved_kg,m.raw_role_values.storage[1]],ids=[];
    for(const [j,[metric,unit]] of metrics.entries())ids.push(await emit(d,metric,unit,values[j],timestamp));
    const roleBinding=prepared.calendar.bindings.find(b=>b.device_id===d);if(!roleBinding)return false;ids.push(await emit(d,roleBinding.modeled_day_metric,'ISO_DATE',m.logical_day,timestamp),await emit(d,roleBinding.calendar_sha256_metric,'sha256',simulatedScenarioCalendarDigestV1(prepared.calendar),timestamp));
    const rows=(await readerPool.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[ids])).rows;
    const admitted=admitSimulatedScenarioObservationV1({calendar:prepared.calendar,expected_calendar_sha256:simulatedScenarioCalendarDigestV1(prepared.calendar),window:prepared.window,wall_now_ms:clock(),grant_current:live(),as_of_modeled_day:m.logical_day,prior:prepared.history,event:{source_event_ref:ids[0],primary_raw_fact_id:ids[0],device_id:d,modeled_day:m.logical_day,wall_observed_at_ms:timestamp,binding:{tenant_id:prepared.calendar.scope.tenant_id,field_id:prepared.calendar.scope.field_id,device_id:d,bound_at_ms:binding.field_bound_ts_ms},rows,kind:'OBSERVATION'}});
    if(admitted.status!=='ADMITTED'||!live()||!await assertSourceCurrent(readerPool,prepared)||digest(await readChain(readerPool))!==digest(chain))return false;
    const nextEvidence={...prepared,history:admitted.history};
    console.log('REGISTERED_'+origin+'_HARVEST_WORLD_ADVANCED',JSON.stringify({test_only:true,revision:state.revision,remaining_standing_wet_kg:state.recoverable_standing_wet_kg,source_event_ref:ids[0],physical_execution:false}));return {evidence:nextEvidence,state:structuredClone(state)};
   }
async function readRegisteredBCheckpoint(db,scope,consent_ref){
 const rows=(await db.query(`SELECT fact_id,record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json->>'type'='fop_autonomous_product_model_test_only_v1' AND ${keys.map((k,j)=>`record_json#>>'{payload,${k}}'=$${j+1}`).join(' AND ')} AND record_json#>>'{payload,approval_ref}'=$8 AND record_json#>>'{payload,kind}'='CHECKPOINT' ORDER BY (record_json#>>'{payload,body,event,revision}')::bigint DESC LIMIT 1`,[...keys.map(k=>scope[k]),consent_ref])).rows;
 const r=rows[0],p=r?.record_json?.payload,b=p?.body,e=b?.event;
 if(rows.length!==1||!same(p,scope)||!same(b?.scope,scope)||p.approval_ref!==consent_ref||b.approval_ref!==consent_ref||p.body_sha256!==digest(b)||e?.kind!=='CHECKPOINT'||e.revision!==e.checkpoint?.revision||r.fact_id!=='fop_product_model_'+digest([keys.map(k=>scope[k]),consent_ref,'CHECKPOINT',e.revision]))return null;
 return e.checkpoint;
}
export async function prepareManagerLocalGenericHarvestProviderV1(config){
 const {readerPool,writerPool,consent,current,readCurrentIdentity,readCurrentEvidence,readRetainedOriginals,readWorldState,readObservationPermit,runDevice,readCurrentRun,assertSourceCurrent,readExternalObservedThermal,assertExternalObservedThermalCurrent,readCurrentSourceBundle,readIndependentRunDurationMs,readCurrentHarvestAllowance,readCurrentHarvestCompletionState,seasonCompletionEvidence,readSettledHarvestOrigin,readIndependentAImmaturity}=config??{},clock=config?.clock??Date.now;
 const s=structuredClone(consent?.scope),{program_fact_id,...scope}=s??{};
 if(process.env.NODE_ENV==='production'||process.env.MCFT_I1_TEST_ONLY!=='1'||!same(s,s)||consent.test_only!==true||consent.production_hold!==true||consent.physical_execution!==false||consent.harvest_crop_code!=='CORN'||!id(consent.actor_id)||!id(consent.owner_ref)||!id(consent.approval_ref)||!id(consent.generic_harvest_approval_ref)||!id(consent.generic_harvest_observation_approval_ref)||!id(consent.generic_harvest_world_ref)||new Set([consent.approval_ref,consent.owner_ref,consent.generic_harvest_approval_ref,consent.generic_harvest_observation_approval_ref]).size!==4||!whole(consent.generic_harvest_max_total_kg)||consent.generic_harvest_max_total_kg<=0||!readerPool||!writerPool||![current,readCurrentIdentity,readCurrentEvidence,readRetainedOriginals,readWorldState,readObservationPermit,runDevice,readCurrentRun,assertSourceCurrent].every(f=>typeof f==='function'))throw Error('GENERIC_HARVEST_INDEPENDENT_HOST_REQUIRED');
 // Same role verification as existing modeled calendar source; test-only
 // transport can be injected only by an explicitly isolated host. No writer
 // is created by a manager/browser command.
 const checkRoles=async()=>{const sql="SELECT current_database() db,session_user::text sr,current_user::text cr,rolsuper,has_schema_privilege(current_user,'public','CREATE') ddl,has_table_privilege(current_user,'public.facts','INSERT') writing FROM pg_roles WHERE rolname=current_user",[w,r]=(await Promise.all([writerPool.query(sql),readerPool.query(sql)])).map(q=>q.rows[0]);return w?.db==='geox_pv02_i1_test'&&w.sr==='geox_runtime_v1'&&w.cr===w.sr&&w.rolsuper===false&&w.ddl===false&&w.writing===true&&r?.db===w.db&&r.sr==='geox_i1_isolated_reader_v1'&&r.cr===r.sr&&r.rolsuper===false&&r.ddl===false&&r.writing===false;};
 if(!await checkRoles())throw Error('GENERIC_HARVEST_DEDICATED_ROLES_REQUIRED');
 let closed=false,pin=null,listener=null,lastAnnounced=null,sourceHighMs=0,stateHighMs=0,settledSowingReader=null;
 const live=()=>!closed&&current()===true&&whole(clock())&&clock()>=consent.created_at_ms&&clock()<consent.valid_until_ms;
 const obs=structuredClone(readObservationPermit());
 const validObs=p=>!!p&&goodFlags(p)&&p.status==='ACTIVE'&&p.purpose==='GENERIC_MODELED_HARVEST_OBSERVATION_TEST_ONLY'&&same(p.scope,s)&&p.actor_id===consent.actor_id&&p.approval_ref===consent.generic_harvest_observation_approval_ref&&p.world_ref===consent.generic_harvest_world_ref&&id(p.device_id)&&typeof p.source==='string'&&p.source.length>0&&p.source.length<=256&&whole(p.approved_at_ms)&&p.approved_at_ms<=clock()&&whole(p.valid_until_ms)&&clock()<p.valid_until_ms&&whole(p.max_age_ms)&&p.max_age_ms>0&&p.max_age_ms<=86400000;
 if(!validObs(obs))throw Error('GENERIC_HARVEST_OBSERVATION_ADMISSION_REQUIRED');
 const observationCurrent=()=>{try{return live()&&validObs(obs)&&digest(readObservationPermit())===digest(obs);}catch{return false;}};
 const observation={db:readerPool,bindings:validObs(obs)?[{scope,program_fact_id,crop_code:'CORN',device_id:obs.device_id,source:obs.source,max_age_ms:obs.max_age_ms,mass_metric:'grain_mass',moisture_metric:'grain_moisture',batch_token_metric:'batch_token'}]:[]};
 async function readInputs(db,expected){
  if(!observationCurrent())return null;const bundle=typeof readCurrentSourceBundle==='function'?await readCurrentSourceBundle(db):null;
  if(typeof readCurrentSourceBundle==='function'&&!bundle)return null;const identity=bundle?bundle.identity:await readCurrentIdentity(db,s);
  if(!identity||!same6(identity.scope,scope)||identity.program_fact_id!==program_fact_id||identity.region!=='CA-MB'||identity.crop_code!=='CORN'||identity.product_type!=='GRAIN_MAIZE')return null;
  const e=bundle?bundle.evidence:await readCurrentEvidence(db,identity),now=clock();
  if(!e||!e.history?.admissions?.length||e.permit?.source_digest!==MANITOBA_GRAIN_HARVEST_SOURCE_DIGEST_V1||[consent.approval_ref,consent.owner_ref,consent.generic_harvest_approval_ref,obs.approval_ref].includes(e.permit.approval_ref)||[consent.approval_ref,consent.owner_ref,consent.generic_harvest_approval_ref,obs.approval_ref].includes(e.window?.approval_ref)||(!bundle&&await assertSourceCurrent(db,e)!==true)||!observationCurrent())return null;
  // Explicit trusted B-origin lane. No historical calendar receipt or
  // product work row is fabricated; current model observations retain the
  // original admission contract. The old prior work-receipt lane is unchanged.
  const sow=e.history.admissions.filter(a=>a.kind==='SOWING_RECEIPT'),external=e.origin_mode==='EXTERNAL_OBSERVED_B',settled=e.origin_mode==='ORIGINAL_SETTLED_A';
  if(e.external_origin!==undefined||e.settled_origin!==undefined||e.origin_mode!==undefined&&!external&&!settled||bundle&&!external&&!settled)return null;
  let settled_origin=null;
  if(settled){
   if(sow.length!==0||typeof settledSowingReader!=='function'||typeof readSettledHarvestOrigin!=='function')return null;
   const native=await settledSowingReader(db===readerPool?undefined:db);if(!native?.receipt||native.prior_operations_verified!==true||native.modeled_seed_placement_effect_verified!==true||native.modeled_p_placement_effect_verified!==true)return null;
   settled_origin=await readSettledHarvestOrigin(db,{native,identity});
   if(!signOk(settled_origin)||settled_origin.consent_ref!==consent.approval_ref||settled_origin.sowing_receipt_id!==native.receipt.receipt_id||settled_origin.sowing_receipt_sha256!==digest(native.receipt)||settled_origin.seed_effect_sha256!==native.sowing_effect_sha256||!same(settled_origin.scope,s)||settled_origin.logical_as_of!==e.logical_as_of||e.window.not_before_ms<settled_origin.latest_thermal_retained_at_ms||!observationCurrent())return null;
  }else if(external){
   if(sow.length!==0||typeof readExternalObservedThermal!=='function'||typeof assertExternalObservedThermalCurrent!=='function')return null;
   // Two origin stories for this exact Program cannot silently substitute.
   const prior=await db.query(`SELECT fact_id FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json->>'type'='fop_autonomous_product_model_test_only_v1' AND ${keys.map((k,j)=>`record_json#>>'{payload,${k}}'=$${j+1}`).join(' AND ')} AND record_json#>>'{payload,kind}'='WORK_RECEIPT' AND record_json#>>'{payload,body,event,receipt,prepared,kind}'='SOWING' LIMIT 1`,keys.map(k=>s[k]));
   if(prior.rows.length)return null;
  }else{
   if(sow.length!==1)return null;
   const planted=await readExistingJournalEvent(db,s,'WORK_RECEIPT','receipt,receipt_id',sow[0].sowing_receipt_id),r=planted?.event?.receipt;
   if(!r||!validateObservedSimulatedMeasureReceiptIntegrityV1(r)||r.prepared.kind!=='SOWING'||!same6(r.prepared.scope,scope)||r.prepared.program_fact_id!==program_fact_id||planted.approval_ref!==sow[0].approval_ref||r.prepared.approval_ref!==sow[0].approval_ref||r.prepared.device_id!==sow[0].device_id||r.simulated_observed_at_ms!==sow[0].wall_observed_at_ms||!r.simulated_receipt_refs.every(v=>sow[0].raw_refs.includes(v)))return null;
  }
  const latest=e.history.admissions.at(-1),day=latest.modeled_day,ids=new Set((sow[0]?.raw_refs??[]).map(x=>x.split(':')[0]));
  for(const a of e.history.admissions.filter(a=>a.modeled_day===day))for(const ref of a.raw_refs)ids.add(ref.split(':')[0]);
  const rows=(await db.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[[...ids]])).rows;
  if(rows.length!==ids.size)return null;
  for(const ref of sow[0]?.raw_refs??[]){const row=rows.find(x=>x.fact_id===ref.split(':')[0]),p=row?.record_json?.payload;if(!p||ref!==row.fact_id+':'+digest([p.value,p.unit,p.ts_ms]))return null;}
  const bindings=[],latestChecks=[];
  const currentMetrics=settled?MANITOBA_A_HARVEST_RAW_ROLE_METRICS_V1:MANITOBA_HARVEST_RAW_ROLE_METRICS_V1;
  const deviceIds=Object.keys(currentMetrics).map(role=>e.permit.devices?.[role]);
  if(!deviceIds.every(id)||new Set(deviceIds).size!==deviceIds.length)return null;
  const boundRows=(await db.query('SELECT device_id,field_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=ANY($2::text[])',[scope.tenant_id,deviceIds])).rows;
  if(boundRows.length!==deviceIds.length)return null;
  for(const [role,metrics] of Object.entries(currentMetrics)){
   const d=e.permit.devices[role],match=boundRows.filter(r=>r.device_id===d),r=match[0];
   if(match.length!==1||r.field_id!==scope.field_id||!(typeof r.bound_ts_ms==='number'||typeof r.bound_ts_ms==='string'&&/^\d+$/.test(r.bound_ts_ms))||!whole(Number(r.bound_ts_ms))||Number(r.bound_ts_ms)>now)return null;
   bindings.push({tenant_id:scope.tenant_id,field_id:scope.field_id,device_id:d,bound_at_ms:Number(r.bound_ts_ms)});
   const a=e.history.admissions.filter(x=>x.device_id===d&&x.modeled_day===day&&x.primary_metric===metrics[0][0]).at(-1);
   if(!a)return null;for(const [metric] of metrics)latestChecks.push({d,metric,a});
  }
  // Same latest/second row semantics as the per-metric query, with a single
  // statement snapshot for the entire independent current raw set.
  const latestRows=(await db.query(`WITH wanted AS (SELECT * FROM unnest($2::text[],$3::text[]) AS w(device_id,metric)), ranked AS (
   SELECT f.fact_id,f.record_json,w.device_id,w.metric,row_number() OVER (PARTITION BY w.device_id,w.metric ORDER BY f.occurred_at DESC,f.fact_id DESC) AS rn
   FROM wanted w JOIN public.facts f ON f.record_json#>>'{entity,device_id}'=w.device_id AND f.record_json#>>'{payload,metric}'=w.metric
   WHERE f.record_json->>'type'='raw_telemetry_v1' AND f.record_json#>>'{entity,tenant_id}'=$1)
   SELECT fact_id,record_json,device_id,metric,rn FROM ranked WHERE rn<=2`,[scope.tenant_id,latestChecks.map(x=>x.d),latestChecks.map(x=>x.metric)])).rows;
  for(const {d,metric,a} of latestChecks){const matching=latestRows.filter(r=>r.device_id===d&&r.metric===metric),first=matching.find(r=>Number(r.rn)===1),second=matching.find(r=>Number(r.rn)===2);
   if(!a.raw_refs.some(r=>r.startsWith(first?.fact_id+':'))||second?.record_json?.payload?.ts_ms===a.wall_observed_at_ms)return null;}
  if(obs.device_id!==e.permit.devices.equipment||!observationCurrent()||!bundle&&await assertSourceCurrent(db,e)!==true)return null;
  let external_origin,asOf=expected?.wall_as_of_ms??now;
  if(external){try{
   const thermal=bundle?bundle.thermal:await readExternalObservedThermal(db,identity);
   if(!thermal?.source?.external_observed_sowing||!observationCurrent())return null;
   asOf=expected?.wall_as_of_ms??clock();const thermal_input={...thermal,as_of:new Date(asOf).toISOString()};
   if(!bundle&&await assertExternalObservedThermalCurrent(db,thermal_input)!==true||!observationCurrent())return null;
   external_origin={semantics:'EXTERNAL_OBSERVED_B_ORIGIN_TEST_ONLY',thermal_input};
  }catch{return null;}}
  return {sourceEvidence:e,bundle,input:{...e,calendar:e.calendar,history:e.history,window:e.window,permit:e.permit,current_identity:identity,now_ms:asOf,rows,bindings,...(external_origin?{external_origin}:{}),...(settled_origin?{settled_origin}:{})}};
 }
 async function sourceProof(db,expected){
  const loaded=await readInputs(db,expected);if(!loaded)return null;const {input:i,sourceEvidence,bundle}=loaded;
  const originals=await readRetainedOriginals();if(!originals||!verifyManitobaHarvestOriginalsV1(originals))return null;
  const w=projectManitobaSimulatedHarvestWindowV1(i,{verifyOriginals:()=>verifyManitobaHarvestOriginalsV1(originals),permitCurrent:()=>observationCurrent(),identityCurrent:()=>observationCurrent(),grantCurrent:observationCurrent,rawCurrent:()=>observationCurrent(),...(i.external_origin?{externalOriginCurrent:o=>observationCurrent()&&digest(o)===digest(i.external_origin)}:{}),...(i.settled_origin?{verifyDirectMaturityOriginals:()=>verifyManitobaDirectMaturityOriginalV1(originals.growth),settledOriginCurrent:o=>observationCurrent()&&digest(o)===digest(i.settled_origin)}:{})});
  if(w.status!=='TEST_ONLY_CONDITIONAL_HARVEST_WINDOW'||clock()>=w.valid_until_ms||!observationCurrent()||expected&&digest(w)!==digest(expected))return null;
  if(bundle){const final=await readCurrentSourceBundle(db);if(!final||digest(final)!==digest(bundle)||!observationCurrent())return null;}
  else{if(await assertSourceCurrent(db,sourceEvidence)!==true)return null;if(i.external_origin)try{if(await assertExternalObservedThermalCurrent(db,i.external_origin.thermal_input)!==true)return null;}catch{return null;}}
  if(i.settled_origin){const native=await settledSowingReader(db===readerPool?undefined:db);if(!native||native.prior_operations_verified!==true||digest(await readSettledHarvestOrigin(db,{native,identity:i.current_identity}))!==digest(i.settled_origin)||!observationCurrent())return null;}
  return {w,i,source_event_ref:i.history.admissions.at(-1).source_event_ref};
 }
 // Conservative engineering admission from this exact current provider's
 // measured proof latency, not the field's capacity or a new science rule.
 // Each source/state check still reads current evidence; only timing maxima
 // survive across calls under this consent. No replay if a claim is unknown.
 async function source(db,expected){const t=performance.now();try{return await sourceProof(db,expected);}finally{sourceHighMs=Math.max(sourceHighMs,Math.ceil(performance.now()-t));}}
 async function world(db){const t=performance.now();try{return await readWorldState(db,s,consent.generic_harvest_world_ref);}finally{stateHighMs=Math.max(stateHighMs,Math.ceil(performance.now()-t));}}
 const timingEnabled=typeof readIndependentRunDurationMs==='function';
 function executionBudget(w,v){
  if(!timingEnabled||!observationCurrent()||sourceHighMs<=0||stateHighMs<=0)return null;
  const runMs=readIndependentRunDurationMs(w,v),proofMs=sourceHighMs+stateHighMs;
  if(!whole(runMs)||runMs<=0||!whole(proofMs)||proofMs<=0)return null;
  // Full post-claim pipeline: one pin proof, two independent model-device
  // evidence checks, and three effect transaction source/state/run checks,
  // plus durable journal/service/host IO. Conservatively reserve twelve
  // measured source+state proof intervals and a fixed 5s IO margin.
  const budget=runMs+12*proofMs+5000;
  return whole(budget)?{runMs,proofMs,budget}:null;
 }
 const timingHold=(phase,reason,remaining_ms=null,required_ms=null)=>{if(timingEnabled)console.log('REGISTERED_B_HARVEST_HOLD',JSON.stringify({test_only:true,phase,reason,remaining_ms,required_ms}));return null;};
 function validState(v,w){return !!v&&signOk(v)&&goodFlags(v)&&same6(v.scope,scope)&&v.program_fact_id===program_fact_id&&v.world_ref===consent.generic_harvest_world_ref&&v.device_id===w.equipment_device_id&&v.transport_id===w.transport_device_id&&v.wet_receiving_id===w.wet_receiving_device_id&&v.dryer_id===w.dryer_device_id&&v.dry_storage_id===w.dry_storage_device_id&&isHash(v.world_initial_source_sha256)&&v.semantics==='INDEPENDENT_VIRTUAL_RECOVERABLE_STANDING_GRAIN_STOCK_NOT_YIELD_FORECAST'&&whole(v.revision)&&whole(v.observed_at_ms)&&v.observed_at_ms<=clock()&&whole(v.valid_until_ms)&&clock()<v.valid_until_ms&&v.combine_ready===true&&Number.isFinite(v.combine_throughput_kg_per_hour)&&v.combine_throughput_kg_per_hour>0&&[v.recoverable_standing_wet_kg,v.transport_free_kg,v.transport_loaded_kg,v.wet_receiving_unreserved_kg,v.dryer_unreserved_kg,v.dry_storage_unreserved_kg,v.downstream_reserved_kg].every(whole)&&v.transport_free_kg<=w.transport_capacity_kg&&v.wet_receiving_unreserved_kg<=w.wet_receiving_capacity_kg&&v.dryer_unreserved_kg<=w.dryer_capacity_kg&&Number.isFinite(v.simulated_grain_moisture_pct)&&v.simulated_grain_moisture_pct>=0&&Number.isFinite(v.simulated_moisture_uncertainty_pct)&&v.simulated_moisture_uncertainty_pct>=0&&v.simulated_grain_moisture_pct+v.simulated_moisture_uncertainty_pct<=w.moisture_upper_bound_pct;}
 async function select(){
  try{const a=await source(readerPool),now=clock();if(!a)return null;const {w,i,source_event_ref}=a,v=await world(readerPool);if(!validState(v,w)||!observationCurrent())return null;
   const until=Math.min(consent.valid_until_ms,obs.valid_until_ms,w.valid_until_ms,v.valid_until_ms),duration=until-now;
   const allowance=typeof readCurrentHarvestAllowance==='function'?await readCurrentHarvestAllowance(readerPool,v):{remaining_kg:consent.generic_harvest_max_total_kg,remaining_ops:consent.generic_harvest_max_operations};if(!allowance||!whole(allowance.remaining_kg)||!whole(allowance.remaining_ops)||allowance.remaining_kg<=0||allowance.remaining_ops<=0)return null;
   const capacity=Math.floor(Math.min(consent.generic_harvest_max_total_kg,allowance.remaining_kg,v.recoverable_standing_wet_kg,v.transport_free_kg,v.wet_receiving_unreserved_kg,v.dryer_unreserved_kg,v.dry_storage_unreserved_kg,w.wet_route_capacity_kg,v.combine_throughput_kg_per_hour*Math.floor(duration/2)/3600000));
   if(duration<=0||capacity<=0||!whole(capacity)||!observationCurrent())return null;
   const body={scope,program_fact_id,candidate_id:'TEST_ONLY_HARVEST_WORK',kind:'HARVEST_SIMULATION',quantity:capacity,quantity_unit:'KG_HARVEST_CAPACITY',source_ref:'manitoba-'+w.source_digest,source_version:'OPENMB-1-0',review_ref:i.permit.independent_review_ref,evidence_sha256:w.result_sha256,approved_at_ms:now,valid_until_ms:until,window:{start_ms:now,end_ms:until},qualification:'ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC',model_qualification:'MODEL_HARVEST_WINDOW',real_method_qualification:false,source_event_ref,model_work_approval_ref:consent.generic_harvest_approval_ref,harvest_window_sha256:w.result_sha256,harvest_state_sha256:v.content_sha256,harvest_world_ref:v.world_ref,test_only:true,production_hold:true,physical_execution:false,action_authority:false};
   const q={...body,contract_sha256:digest(body)};if(!validEngineeringWorkQualificationV1(q,scope,program_fact_id,now))return null;return {source_event_ref,window:w,before_state:v,q};
  }catch{return null;}
 }
 let refreshing=null;
 async function refresh(){if(refreshing)return refreshing;refreshing=(async()=>{const prior=pin;if(prior&&await pinCurrent(readerPool,prior))return prior;const a=await select();if(!a){pin=null;return null;}pin=a;if(a.source_event_ref!==lastAnnounced&&listener){lastAnnounced=a.source_event_ref;listener(a.source_event_ref);}return a;})();try{return await refreshing;}finally{refreshing=null;}}
 const pinCurrent=async(db,a)=>!!a&&clock()<a.q.valid_until_ms&&observationCurrent()&&!!await source(db,a.window)&&digest(await world(db))===digest(a.before_state)&&observationCurrent();
 // Reuse exactly the existing independently verified negative check.
 // This port is never a maturity or current work qualification. Do not
 // suppress an active pinned/refreshing work or a reconciliation read.
 async function readCurrentQualificationBlockedByImmaturity(sc,p,freshThermalSnapshot){
  if(!same6(sc,scope)||p!==program_fact_id||typeof readSettledHarvestOrigin!=='function'||typeof readIndependentAImmaturity!=='function'||pin||refreshing||!observationCurrent())return false;
  let immature=false;try{immature=await readIndependentAImmaturity(freshThermalSnapshot)===true;}catch{/* unknown falls through */}
  if(!immature||pin||refreshing||!observationCurrent())return false;
  try{console.log('LOCAL_A_HARVEST_QUALIFICATION_DIAGNOSTIC',JSON.stringify({reason:'CURRENT_INDEPENDENT_PHENOLOGY_EXPLICITLY_FALSE',current_independent_phenology_false:true,no_pin_or_refresh:true,test_only:true,diagnostic_only:true,independent_work_outcome_proof:false}));}catch{/* no change to decision */}
  return true;
 }
 const harvestModel={observation,observationCurrent,...(typeof readSettledHarvestOrigin==='function'?{bindCurrentSettledSowingOriginReader(reader){if(typeof reader!=='function'||settledSowingReader||closed)throw Error('A_SETTLED_SOURCE_READER_BINDING_INVALID');settledSowingReader=reader;}}:{}),...(typeof readCurrentHarvestCompletionState==='function'?{readCurrentHarvestCompletionState,...(seasonCompletionEvidence?{seasonCompletionEvidence}:{})}:{}),current:{grantCurrent:observationCurrent,
  ...(timingEnabled?{async minimumExecutionBudgetMs(_tx,w,v){const a=pin;if(!a||digest(w)!==digest(a.window)||digest(v)!==digest(a.before_state)||!observationCurrent())return null;const timing=executionBudget(w,v);if(!timing)return timingHold('PRECLAIM','INDEPENDENT_RUN_TIMING_NOT_CURRENT');return timing.budget;}}:{}),
  async windowCurrent(tx,w){return observationCurrent()&&!!await source(tx,w);},async stateCurrent(tx,state){const v=await world(tx);return observationCurrent()&&digest(v)===digest(state);},async runCurrent(tx,run){return observationCurrent()&&signOk(run)&&goodFlags(run)&&same6(run.scope,scope)&&run.program_fact_id===program_fact_id&&digest(await readCurrentRun(tx,s,run.claim_sha256))===digest(run);}},
  readCurrentQualificationBlockedByImmaturity,
  async readCurrentQualifications(sc,p){
   if(!same6(sc,scope)||p!==program_fact_id)return [];
   if(await readCurrentQualificationBlockedByImmaturity(sc,p))return [];
   const p0=pin;if(p0&&await pinCurrent(readerPool,p0))return [p0.q];const fresh=await refresh();return fresh&&clock()<fresh.q.valid_until_ms&&observationCurrent()?[fresh.q]:[];
  },
  async readCurrentSelection(cp){const a=pin,q=cp?.plan_review?.lines?.find(l=>l.candidate_id==='TEST_ONLY_HARVEST_WORK')?.engineering_qualification;if(!a||!same6(cp?.scope,scope)||cp.program_fact_id!==program_fact_id||cp.approval_ref!==consent.approval_ref||cp.source_event_ref!==a?.source_event_ref||q?.contract_sha256!==a.q.contract_sha256||!await pinCurrent(readerPool,a))return null;return {source_event_ref:a.source_event_ref,window:a.window,before_state:a.before_state};},
  async runClaim(claim){if(!pin||!await pinCurrent(readerPool,pin))return timingHold('AFTER_CLAIM','CURRENT_SOURCE_OR_WORLD_PROOF_NOT_ESTABLISHED');if(!signOk(claim)||!goodFlags(claim)||!same6(claim.scope,scope)||claim.program_fact_id!==program_fact_id||claim.approval_ref!==consent.approval_ref||claim.world_ref!==consent.generic_harvest_world_ref||claim.window_sha256!==pin.window.result_sha256||claim.before_state_sha256!==pin.before_state.content_sha256||claim.started_at_ms>clock()||clock()>=claim.latest_finish_ms)return timingHold('AFTER_CLAIM','CLAIM_INTEGRITY_OR_TIME_WINDOW_INVALID');
   if(timingEnabled){const t=executionBudget(pin.window,pin.before_state);if(!t||clock()+t.runMs>=claim.latest_finish_ms)return timingHold('AFTER_CLAIM','INDEPENDENT_RUN_WINDOW_INSUFFICIENT',claim.latest_finish_ms-clock(),t?.runMs??null);}
   const run=await runDevice(structuredClone(claim));if(!run||timingEnabled&&(!whole(run.device_started_at_ms)||run.device_started_at_ms<claim.started_at_ms||run.device_started_at_ms>=run.completed_at_ms)||run.claim_sha256!==claim.content_sha256||run.device_id!==claim.device_id||run.started_at_ms!==claim.started_at_ms||run.completed_at_ms>clock()||run.completed_at_ms<=run.started_at_ms||run.completed_at_ms>=claim.latest_finish_ms||!await harvestModel.current.runCurrent(readerPool,run))return timingHold('AFTER_CLAIM','INDEPENDENT_DEVICE_RUN_UNRESOLVED');return run;},
  async emitCommittedRaw(raw){
   if(!observationCurrent()||!raw||raw.status!=='SIMULATED_HARVEST_RAW_READY'||raw.device_id!==obs.device_id||!id(raw.batch_ref)||!isHash(raw.effect_sha256)||!whole(raw.observed_at_ms)||raw.observed_at_ms>clock())return null;
   // Read the actual previously committed effect, not a callback's asserted
   // mass. Exact original event ID, scope, approval and effect integrity.
   const saved=await readExistingJournalEvent(readerPool,s,'HARVEST_MODEL_EFFECT','effect,content_sha256',raw.effect_sha256),e=saved?.event?.effect;
   if(!e||saved.approval_ref!==consent.approval_ref||!validateSimulatedHarvestDeviceEffectV1(e)||e.batch_ref!==raw.batch_ref||e.device_id!==raw.device_id||e.observed_at_ms!==raw.observed_at_ms||digest(raw.metrics)!==digest([{metric:'batch_token',unit:'batch_ref',value:e.batch_ref},{metric:'grain_mass',unit:'kg',value:e.simulated_grain_mass_kg},{metric:'grain_moisture',unit:'pct',value:e.simulated_grain_moisture_pct}]))return null;
   const b=await queryBinding(readerPool,scope,raw.device_id);if(!b||b.bound_at_ms>raw.observed_at_ms||!observationCurrent())return null;let followup=null;
   for(const metric of raw.metrics){if(!observationCurrent())return null;const req={tenant_id:scope.tenant_id,device_id:raw.device_id,...metric,ts_ms:raw.observed_at_ms};let out;try{out=await ingestTelemetryV1(writerPool,req,{source:obs.source,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,quality_flags:['OK'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});}catch(err){if(metric.metric!=='batch_token'||err?.message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')throw err;}
    const id='raw_'+sha([scope.tenant_id,raw.device_id,metric.metric,raw.observed_at_ms].join('|')),rows=(await readerPool.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=$1',[id])).rows,p=rows[0]?.record_json?.payload;if(rows.length!==1||rows[0].source!==obs.source||p?.value!==metric.value||p.metric!==metric.metric||p.unit!==metric.unit||p.ts_ms!==raw.observed_at_ms||p.source_lane!=='SIMULATED_DEV_ONLY'||p.formal_eligible!==false)return null;followup=out?.observation?.fact_id??id;
   }return observationCurrent()?followup:null;
  }};
 async function readSimulatedResources(db,req,transaction){const a=pin;if(!same6(req.scope,scope)||req.program_fact_id!==program_fact_id||!req.candidate_ids.includes('TEST_ONLY_HARVEST_WORK'))return null;
  if(typeof readCurrentHarvestCompletionState==='function'){const x=await readCurrentHarvestCompletionState(scope,program_fact_id,transaction);if(x)return {scope,program_fact_id,source_ref:x.resource_source_ref,observed_at_ms:x.observed_at_ms,valid_until_ms:x.valid_until_ms,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:'TEST_ONLY_HARVEST_WORK',resource_ref:x.world_ref,quantity_unit:'KG_HARVEST_CAPACITY',available_quantity:0,duration_ms:null,windows:[]}]};}
  if(!a||!await pinCurrent(db,a))return null;
  const capacityDuration=Math.ceil(a.q.quantity/a.before_state.combine_throughput_kg_per_hour*3600000),t=executionBudget(a.window,a.before_state);
  if(timingEnabled&&!t)return timingHold('PLANNING','INDEPENDENT_RUN_TIMING_NOT_CURRENT');
  // Include the pre-claim current source/selection/transaction checks in
  // the existing proposed resource window. Its end remains capped by the
  // original source/current consent; do not change the capacity quantity.
  const duration=t?Math.max(capacityDuration,t.budget+6*t.proofMs+5000):capacityDuration;
  if(t&&clock()+duration>=a.q.valid_until_ms)return timingHold('PLANNING','ORIGINAL_AUTHORIZED_WINDOW_INSUFFICIENT',a.q.valid_until_ms-clock(),duration);
  return {scope,program_fact_id,source_ref:'harvest-resource-'+a.before_state.content_sha256,observed_at_ms:a.before_state.observed_at_ms,valid_until_ms:a.q.valid_until_ms,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:'TEST_ONLY_HARVEST_WORK',resource_ref:a.before_state.world_ref,quantity_unit:'KG_HARVEST_CAPACITY',available_quantity:a.q.quantity,duration_ms:duration,windows:[a.q.window]}]};}
 const planning={mode:'TEST_ONLY',readSimulatedResources:req=>readSimulatedResources(readerPool,req),...(typeof readSettledHarvestOrigin==='function'?{readSimulatedResourcesInTransaction:(tx,req)=>tx&&tx!==readerPool?readSimulatedResources(tx,req,tx):null}:{})};
 // Subscription announces only a currently retained source event; timer is
 // an ordinary readiness check, never an operation or stage trigger.
 let timer=null,busy=false;return {harvestModel,planning,refresh,subscribe(notify){if(listener||closed)throw Error('GENERIC_HARVEST_SOURCE_SUBSCRIPTION_INVALID');listener=notify;const tick=async()=>{if(busy||closed)return;busy=true;try{if(typeof readCurrentHarvestCompletionState==='function'){const x=await readCurrentHarvestCompletionState(scope,program_fact_id);if(x){if(lastAnnounced!==x.source_event_ref){lastAnnounced=x.source_event_ref;listener?.(x.source_event_ref);}return;}}if(!pin||!await pinCurrent(readerPool,pin))await refresh();else if(lastAnnounced!==pin.source_event_ref){lastAnnounced=pin.source_event_ref;listener?.(pin.source_event_ref);}}finally{busy=false;}};timer=setInterval(()=>void tick().catch(()=>{}),Math.max(5000,consent.interval_ms));void tick().catch(()=>{});return ()=>{clearInterval(timer);listener=null;};},close(){closed=true;clearInterval(timer);listener=null;pin=null;}};
}

// Explicit independent TEST_ONLY B-world provider registration. This is the
// normal host's existing trusted in-process port, never a browser JSON mode.
// The independent model source supplies its *own* retained external event,
// daily extrema, current raw facts and standing stock. No Plan target, uptake
// science, maturity/stage result, work order or harvest quantity is accepted.
import {createCustomerAdmittedThermalHistoryV1} from './customer-admitted-thermal-history.mjs';
import {validManagerPolygonV1} from '../../../apps/server/src/domain/field/manager_polygon_v1.ts';
import {resolveFieldRegionHintV1} from '../../../apps/server/src/services/field_region_hint_v1.ts';
import {localDate,dateValue} from '../../../apps/server/src/domain/program/manager_corn_thermal_adapter_v1.ts';
import {admitSimulatedScenarioObservationV1} from '../../../apps/server/src/services/manager_simulated_scenario_calendar_v1.ts';
import {readCurrentManagerProgramV1} from '../../../apps/server/src/domain/program/manager_field_program_v1.ts';
import {currentManagerCropSkillV1} from '../../../apps/server/src/domain/program/manager_crop_skill_v1.ts';
import {cropThermalReferencesChangedV1,CROP_THERMAL_METHOD_V1} from '../../../packages/crop-skills/src/index.ts';
import {readManagerSeasonProductionInputsV1} from '../../../apps/server/src/routes/manager_production_inputs_v1.ts';
import {projectGeoxProductionEvidenceV1} from '../../../apps/server/src/domain/agronomy/production-evidence-v1.mjs';
import {selectManagerThermalCultivarIdentityV1} from '../../../apps/server/src/domain/program/manager_season_thermal_progress_v1.ts';
const registrationFlags={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false};
const sourceFlags={...mflags,native_receipt:false};
const roleNames={kernel:'HARVEST_KERNEL',phenology:'HARVEST_PHENOLOGY',access:'HARVEST_ACCESS',weather:'HARVEST_WEATHER',equipment:'HARVEST_EQUIPMENT',risk:'HARVEST_RISK',calibration:'HARVEST_CALIBRATION',transport:'HARVEST_TRANSPORT',reception:'HARVEST_RECEPTION',drying:'HARVEST_DRYING',storage:'HARVEST_STORAGE'};
const roleId=(role)=>'harvest_'+role+'_id';
const exact=(x,ks)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const instant=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const iso=n=>new Date(n).toISOString();
const positive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const sourceIds=x=>typeof x==='string'&&/^TEST_ONLY-[A-Za-z0-9_.:-]{1,100}$/.test(x);
const sourceRefValid=r=>exact(r,['source_ref','source_sha256'])&&id(r.source_ref)&&typeof r.source_sha256==='string'&&/^sha256:[a-f0-9]{64}$/.test(r.source_sha256);
// Owner source admission and original bytes are separate from the ordinary
// generic harvest consent. Strict shape prevents a target/yield/receipt or a
// manager's field notes being smuggled in as source data.
// Shared exact source-line schema; financial values are independently
// supplied originals, never derived from yield or requested transfers.
function validIndependentOperatingDocuments(docs,start,end){
 return exact(docs,['semantics','costs','sales'])&&docs.semantics==='INDEPENDENT_EXTERNAL_MODELED_VOUCHER_DOCUMENTS_NOT_ACTUAL'&&Array.isArray(docs.costs)&&docs.costs.length>0&&docs.costs.length<=20&&Array.isArray(docs.sales)&&docs.sales.length>0&&docs.sales.length<=16&&docs.costs.every(l=>l.kind==='COST')&&docs.sales.every(l=>l.kind==='SALE'&&l.unit==='kg'&&whole(l.quantity)&&l.quantity>0)&&(!start||!end||[...docs.costs,...docs.sales].every(l=>l.occurred_on>=start&&l.occurred_on<=end))&&recordedOperations.safeParse({program_id:'SCOPE_NOT_YET_BOUND',program_fact_id:'SCOPE_NOT_YET_BOUND',lines:[...docs.costs,...docs.sales]}).success;
}
const operatingDay=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&iso(Date.parse(x)).slice(0,10)===x;
function validIndependentBuyerContract(x){
 return exact(x,['semantics','buyer_source_ref','price_minor_per_kg','currency','sale_start_day','sale_end_day','costs'])&&x.semantics==='INDEPENDENT_PREAPPROVED_MODELED_BUYER_CONTRACT_NOT_ACTUAL'&&id(x.buyer_source_ref)&&whole(x.price_minor_per_kg)&&x.price_minor_per_kg>0&&['USD','GBP','CNY','EUR'].includes(x.currency)&&operatingDay(x.sale_start_day)&&operatingDay(x.sale_end_day)&&x.sale_start_day<=x.sale_end_day&&Array.isArray(x.costs)&&x.costs.length>0&&x.costs.length<=20&&x.costs.every(v=>v?.kind==='COST'&&v.currency===x.currency&&operatingDay(v.occurred_on)&&v.occurred_on<=x.sale_end_day)&&recordedOperations.safeParse({program_id:'SCOPE_NOT_YET_BOUND',program_fact_id:'SCOPE_NOT_YET_BOUND',lines:x.costs}).success;
}
// Independent modeled buyer: prices come from the immutable authorized source
// contract; quantities from the actual independent storage instrument. No
// product plan, requested transfer, predicted yield or product receipt input.
export function sealIndependentABuyerStorageContractV1(body){
 return signed({...body,...sourceFlags,mode:'TEST_ONLY',schema:'geox.independent-A-model-buyer-contract.v1',status:'ACTIVE'});
}
export async function readIndependentABuyerStorageDocumentsV1({db,readContract,expected_contract_sha256,assertContractCurrent,readCurrentEndpoint,clock=Date.now}={}){
 try{
  if(process.env.NODE_ENV==='production'||process.env.MCFT_I1_TEST_ONLY!=='1'||!db||![readContract,assertContractCurrent,readCurrentEndpoint].every(f=>typeof f==='function')||!isHash(expected_contract_sha256))return null;
  const c=readContract(),now=clock(),current=()=>{const x=readContract();return signOk(x)&&x.content_sha256===expected_contract_sha256&&isDeepStrictEqual(x,c)&&assertContractCurrent(x)===true&&clock()<x.valid_until_ms;};
  if(!exact(c,['scope','actor_id','consent_ref','world_ref','approval_ref','route_approval_ref','endpoint_approval_ref','storage_device_id','buyer_source_ref','source_original_sha256','approved_at_ms','valid_until_ms','logical_day','price_minor_per_kg','currency','costs',...Object.keys(sourceFlags),'mode','schema','status','content_sha256'])||!signOk(c)||c.content_sha256!==expected_contract_sha256||!Object.entries(sourceFlags).every(([k,v])=>c[k]===v)||c.mode!=='TEST_ONLY'||c.schema!=='geox.independent-A-model-buyer-contract.v1'||c.status!=='ACTIVE'||!same(c.scope,c.scope,keys)||
     ![c.actor_id,c.consent_ref,c.world_ref,c.approval_ref,c.route_approval_ref,c.endpoint_approval_ref,c.storage_device_id,c.buyer_source_ref].every(id)||new Set([c.consent_ref,c.world_ref,c.approval_ref,c.route_approval_ref,c.endpoint_approval_ref,c.storage_device_id,c.buyer_source_ref]).size!==7||!isHash(c.source_original_sha256)||
     !whole(c.approved_at_ms)||c.approved_at_ms>now||!whole(c.valid_until_ms)||now>=c.valid_until_ms||!operatingDay(c.logical_day)||!whole(c.price_minor_per_kg)||c.price_minor_per_kg===0||!['USD','GBP','CNY','EUR'].includes(c.currency)||!Array.isArray(c.costs)||!c.costs.length||c.costs.length>20||c.costs.some(v=>v?.kind!=='COST'||v.currency!==c.currency||!whole(v.amount_minor)||!operatingDay(v.occurred_on)||v.occurred_on>c.logical_day||![v.source_ref,v.line_ref].every(id))||!current())return null;
  const endpoint=await readCurrentEndpoint(),e=endpoint?.evidence;
  if(!id(endpoint?.fact_id)||!signOk(e)||!Object.entries(mflags).every(([k,v])=>e[k]===v)||!same(e.scope,c.scope,keys)||e.actor_id!==c.actor_id||e.consent_ref!==c.consent_ref||e.world_ref!==c.world_ref||e.approval_ref!==c.endpoint_approval_ref||e.source_original_sha256!==c.source_original_sha256||e.remaining_standing_wet_kg!==0||e.crop_presence!=='NO_ACTIVE_MODELED_GRAIN_CROP_REMAINS'||!whole(e.observed_at_ms)||e.observed_at_ms>now||!whole(e.valid_until_ms)||now>=e.valid_until_ms||!Array.isArray(e.route_source_refs)||e.route_source_refs.length<3||e.route_source_refs.length>48||e.route_source_refs.length%3||new Set(e.route_source_refs).size!==e.route_source_refs.length||!current())return null;
  const rows=(await db.query('SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE fact_id=ANY($1::text[])',[e.route_source_refs])).rows;
  if(rows.length!==e.route_source_refs.length||new Set(rows.map(r=>r.fact_id)).size!==rows.length)return null;
  const stored=[];
  // The validated endpoint is the independent coverage boundary. Check each
  // exact source original again; sale quantity comes solely from the final
  // storage instrument, never a harvest result or an expected batch size.
  for(let i=0;i<e.route_source_refs.length;i+=3){
   let prior=null,batch=null;
   for(const [j,kind] of ['TRANSPORT_RECEIVED','DRYING_FINISHED','STORAGE_RECEIVED'].entries()){
    const ref=e.route_source_refs[i+j],row=rows.find(r=>r.fact_id===ref),p=row?.record_json?.payload;
    if(!row||row.source!=='test-only/independent-harvest-route-observation/v1'||row.record_json.type!=='modeled_harvest_route_observation_v1'||!signOk(p)||!Object.entries(mflags).every(([k,v])=>p[k]===v)||!same(p.scope,c.scope,keys)||p.consent_ref!==c.consent_ref||p.approval_ref!==c.route_approval_ref||p.world_ref!==c.world_ref||p.source_original_sha256!==c.source_original_sha256||p.kind!==kind||!id(p.batch_ref)||j>0&&p.batch_ref!==batch||ref!=='modeled-harvest-route-'+digest([p.scope,p.consent_ref,p.world_ref,p.batch_ref,p.kind])||p.previous_stage_ref!==(prior?.fact_id??null)||p.previous_stage_sha256!==(prior?.payload.content_sha256??null)||!whole(p.device_started_at_ms)||!whole(p.observed_at_ms)||!whole(p.minimum_device_duration_ms)||p.minimum_device_duration_ms<=0||p.observed_at_ms<p.device_started_at_ms+p.minimum_device_duration_ms||p.observed_at_ms>now||p.observed_at_ms>=Math.min(c.valid_until_ms,e.valid_until_ms)||new Date(row.occurred_at).getTime()!==p.observed_at_ms||p.quantity_unit!=='kg'||!whole(p.mass_kg)||p.mass_kg===0||j>0&&p.device_started_at_ms<prior.payload.observed_at_ms)return null;
    batch=p.batch_ref;prior={fact_id:ref,payload:p};
    if(j===2){if(p.device_id!==c.storage_device_id||p.input_mass_kg!==p.mass_kg||p.after_state?.stored_dry_kg!==p.mass_kg||p.after_state?.reservation_wet_kg!==0||stored.some(x=>x.batch_ref===batch))return null;stored.push({batch_ref:batch,quantity:p.mass_kg,stored_at_ms:p.observed_at_ms,fact_id:ref,content_sha256:p.content_sha256});}
   }
  }
  stored.sort((a,b)=>a.stored_at_ms-b.stored_at_ms);
  if(stored.some((x,i)=>i>0&&x.stored_at_ms<=stored[i-1].stored_at_ms||!Number.isSafeInteger(x.quantity*c.price_minor_per_kg))||!current()||digest(await readCurrentEndpoint())!==digest(endpoint)||!current())return null;
  const sales=stored.map((x,i)=>({kind:'SALE',source_ref:c.buyer_source_ref,line_ref:String(i+1),item:'independent modeled dry grain',occurred_on:c.logical_day,quantity:x.quantity,unit:'kg',amount_minor:x.quantity*c.price_minor_per_kg,currency:c.currency}));
  if(!recordedOperations.safeParse({program_id:c.scope.program_id,program_fact_id:c.scope.program_fact_id,lines:[...c.costs,...sales]}).success)return null;
  return signed({...sourceFlags,semantics:'INDEPENDENT_MODEL_BUYER_STORAGE_DOCUMENT_NOT_ACTUAL',scope:c.scope,actor_id:c.actor_id,consent_ref:c.consent_ref,world_ref:c.world_ref,approval_ref:c.approval_ref,contract_sha256:expected_contract_sha256,endpoint_fact_id:endpoint.fact_id,endpoint_sha256:e.content_sha256,storage_source_refs:stored.map(({fact_id,content_sha256})=>({fact_id,content_sha256})),valid_until_ms:Math.min(c.valid_until_ms,e.valid_until_ms),operating_documents:{semantics:'INDEPENDENT_EXTERNAL_MODELED_VOUCHER_DOCUMENTS_NOT_ACTUAL',costs:structuredClone(c.costs),sales}});
 }catch{return null;}
}

export function readRegisteredBModelSourceV1({readIndependentSourceAdmission,readSourceOriginal,owner,policy,clock=Date.now}){
 try{
  const a=structuredClone(readIndependentSourceAdmission()),now=clock(),r=a?.harvest_review_devices,refs=a?.source_approvals;
  const route=Object.hasOwn(refs??{},'route'),operating=Object.hasOwn(refs??{},'operating'),names=['method','review','raw','sowing','weather_archive','thermal','world','run',...(route?['route']:[]),...(operating?['operating']:[])];
  if(operating&&!route)return null;
  if(!exact(a,['schema','decision','status','workspace_approval_ref','generic_harvest_approval_ref','generic_harvest_observation_approval_ref','generic_harvest_world_ref','approved_at_ms','valid_until_ms','model_original','source_approvals','harvest_review_devices',...Object.keys(registrationFlags)])||a.schema!=='geox.local-owner-independent-B-harvest-world.v1'||a.decision!=='AUTHORIZE_INDEPENDENT_B_MODEL_SOURCE_TEST_ONLY'||a.status!=='ACTIVE'||!Object.entries(registrationFlags).every(([k,v])=>a[k]===v)||!owner||owner.status!=='ACTIVE'||owner.reference_only!==false||!Object.entries(registrationFlags).filter(([k])=>k!=='source_lane').every(([k,v])=>owner[k]===v)||digest(owner.modeled_work)!==digest(policy)||owner.approval_ref!==a.workspace_approval_ref||a.generic_harvest_approval_ref!==policy?.generic_harvest_approval_ref||a.generic_harvest_observation_approval_ref!==policy?.generic_harvest_observation_approval_ref||a.generic_harvest_world_ref!==policy?.generic_harvest_world_ref||(!route?policy.generic_harvest_max_operations!==1:!whole(policy.generic_harvest_max_operations)||policy.generic_harvest_max_operations<1||policy.generic_harvest_max_operations>16)||!whole(a.approved_at_ms)||a.approved_at_ms>now||!whole(a.valid_until_ms)||a.valid_until_ms<=now||a.valid_until_ms>Date.parse(owner.expires_at)||!sourceRefValid(a.model_original)||!exact(refs,names)||!exact(r,['purpose','status','approval_ref','installation_approval_ref','resource_approval_ref','devices'])||r.purpose!=='FIELD_SIMULATED_HARVEST_REVIEW_DEVICES_TEST_ONLY'||r.status!=='ACTIVE'||!exact(r.devices,Object.keys(roleNames).map(roleId)))return null;
  const ids=[a.workspace_approval_ref,a.generic_harvest_approval_ref,a.generic_harvest_observation_approval_ref,a.generic_harvest_world_ref,...Object.values(refs),r.approval_ref,r.installation_approval_ref,r.resource_approval_ref,...Object.values(r.devices)];
  if(!ids.every(sourceIds)||new Set(ids).size!==ids.length)return null;
  const bytes=readSourceOriginal(a.model_original.source_sha256.slice(7));if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>1024*1024||sha(bytes)!==a.model_original.source_sha256.slice(7))return null;
  const m=JSON.parse(bytes.toString('utf8')),day=localDate(now,'America/Winnipeg');
  if(!exact(m,['schema','semantics','source_data_class','world_ref','geometry','region','crop_code','product_type','cultivar_id','season_start','season_end','logical_day','local_time_zone','external_sowing_event','daily_extrema','virtual_cultivar_policy','raw_role_values','initial_state','device_run_ms',...(route?['route_model']:[]),...(operating?['operating_documents']:[]),...Object.keys(sourceFlags)])||!Object.entries(sourceFlags).every(([k,v])=>m[k]===v)||m.schema!=='geox.independent-virtual-B-harvest-world.v1'||m.semantics!=='INDEPENDENT_EXTERNAL_MODEL_FACTS_NOT_PRODUCTION_OR_PREDICTION'||m.source_data_class!=='VIRTUAL_EXTERNAL_DEVICE_TEST_ONLY'||m.world_ref!==a.generic_harvest_world_ref||m.region!=='CA-MB'||m.crop_code!=='CORN'||m.product_type!=='GRAIN_MAIZE'||!id(m.cultivar_id)||!validManagerPolygonV1(m.geometry)||resolveFieldRegionHintV1(m.geometry)?.country_code!=='CA'||m.local_time_zone!=='America/Winnipeg'||m.logical_day!==day||m.season_start>day||m.season_end<day||dateValue(m.season_start)>dateValue(m.season_end))return null;
  const e=m.external_sowing_event,p=m.virtual_cultivar_policy,s=m.initial_state;
  if(!exact(e,['event_id','operation_kind','result_status','coverage_semantics','event_time_semantics','execution_start','execution_end','observed_at','available_at'])||!id(e.event_id)||e.operation_kind!=='SOWING'||e.result_status!=='COMPLETED'||e.coverage_semantics!=='VIRTUAL_DEVICE_OBSERVED_CURRENT_BOUNDARY_COMPLETION'||e.event_time_semantics!=='SIMULATED_MODEL_LOGICAL_TIME_NOT_ACTUAL_FIELD_TIME'||![e.execution_start,e.execution_end,e.observed_at,e.available_at].every(instant)||e.execution_start>=e.execution_end||e.execution_end>e.observed_at||e.observed_at>e.available_at||Date.parse(e.available_at)>now||localDate(Date.parse(e.execution_start),m.local_time_zone)<m.season_start||localDate(Date.parse(e.execution_end),m.local_time_zone)>=day||!exact(p,['semantics','maturity_gdu','conservative_r5_reference_min_remaining_gdu'])||p.semantics!=='INDEPENDENT_VIRTUAL_CULTIVAR_POLICY_TEST_ONLY_NOT_AGRONOMIC'||!positive(p.maturity_gdu)||!positive(p.conservative_r5_reference_min_remaining_gdu)||p.conservative_r5_reference_min_remaining_gdu>p.maturity_gdu)return null;
  const start=localDate(Date.parse(e.execution_start),m.local_time_zone),n=(dateValue(day)-dateValue(start))/86400000;
  if(!Number.isSafeInteger(n)||n<1||n>732||!Array.isArray(m.daily_extrema)||m.daily_extrema.length!==n||m.daily_extrema.some((d,i)=>!exact(d,['local_date','coverage','min_temp_f','max_temp_f'])||d.local_date!==iso(dateValue(start)+i*86400000).slice(0,10)||d.coverage!=='COMPLETE'||!Number.isFinite(d.min_temp_f)||!Number.isFinite(d.max_temp_f)||d.min_temp_f>d.max_temp_f)||!exact(m.raw_role_values,Object.keys(MANITOBA_HARVEST_RAW_ROLE_METRICS_V1)))return null;
  for(const [role,metrics] of Object.entries(MANITOBA_HARVEST_RAW_ROLE_METRICS_V1)){const v=m.raw_role_values[role];if(!Array.isArray(v)||v.length!==metrics.length||v.some((x)=>!['string','boolean','number'].includes(typeof x)||typeof x==='number'&&!Number.isFinite(x)))return null;}
  if(!exact(s,['recoverable_standing_wet_kg','simulated_grain_moisture_pct','simulated_moisture_uncertainty_pct','combine_throughput_kg_per_hour','transport_free_kg','transport_loaded_kg','wet_receiving_unreserved_kg','dryer_unreserved_kg','dry_storage_unreserved_kg','downstream_reserved_kg','combine_ready'])||![s.recoverable_standing_wet_kg,s.transport_free_kg,s.transport_loaded_kg,s.wet_receiving_unreserved_kg,s.dryer_unreserved_kg,s.dry_storage_unreserved_kg,s.downstream_reserved_kg].every(whole)||!Number.isFinite(s.simulated_grain_moisture_pct)||!Number.isFinite(s.simulated_moisture_uncertainty_pct)||s.simulated_grain_moisture_pct<0||s.simulated_grain_moisture_pct>100||s.simulated_moisture_uncertainty_pct<0||!positive(s.combine_throughput_kg_per_hour)||typeof s.combine_ready!=='boolean'||!whole(m.device_run_ms)||m.device_run_ms<100||m.device_run_ms>300000)return null;
  if(route){const d=m.route_model;
   if(!exact(d,['semantics','durations_ms','target_moisture_pct'])||d.semantics!=='INDEPENDENT_VIRTUAL_REMAINING_HARVEST_ROUTE_MODEL_TEST_ONLY'||!exact(d.durations_ms,['TRANSPORT_RECEIVED','DRYING_FINISHED','STORAGE_RECEIVED'])||!Object.values(d.durations_ms).every(v=>whole(v)&&v>=100&&v<=300000)||!Number.isFinite(d.target_moisture_pct)||d.target_moisture_pct<0||d.target_moisture_pct>15||d.target_moisture_pct!==m.raw_role_values.drying[2]||s.transport_loaded_kg!==0||s.downstream_reserved_kg!==0)return null;
  }
  if(operating&&!validIndependentOperatingDocuments(m.operating_documents,m.season_start,day))return null;
  return {a,m,source_sha256:a.model_original.source_sha256.slice(7),admission_sha256:digest(a)};
 }catch{return null;}
}
// Original independent combine model run port, shared across B and A.
// This port only reports elapsed model-device time after an original claim;
// the original FOP CAS alone computes/transfers the quantity and projects
// the verified observation. A cannot reuse B's historical window values.
export function createManagerLocalIndependentHarvestDevicePortsV1({readerPool,writerPool,scope,program_fact_id,consent,m,devices,clock=Date.now,live,runRefs=new Set(),readPrepared,readWorld,assertSourceCurrent,readEquipmentWindow,assertOriginalClaim,origin='B'}){
 const readCurrentRun=async(db,_s,claimHash)=>{try{const rows=(await db.query("SELECT record_json FROM public.facts WHERE source='test-only/independent-harvest-run/v1' AND record_json#>>'{payload,claim_sha256}'=$1 LIMIT 2",[claimHash])).rows;return live()&&rows.length===1&&same6(rows[0].record_json?.payload?.scope,scope)&&rows[0].record_json.payload.program_fact_id===program_fact_id?rows[0].record_json.payload:null;}catch{return null;}};
 const readIndependentRunDurationMs=(w,v)=>{try{
  if(!live()||!readPrepared()||!readWorld()||digest(v)!==digest(readWorld())||w?.status!=='TEST_ONLY_CONDITIONAL_HARVEST_WINDOW'||w.program_fact_id!==program_fact_id||w.equipment_device_id!==devices.equipment||!same6(w.scope,scope)||clock()>=w.valid_until_ms)return null;
  const range=readEquipmentWindow(),start=Date.parse(range?.[0]),end=Date.parse(w.logical_window.end);
  return Number.isFinite(start)&&start>=Date.parse(w.logical_window.start)&&start+m.device_run_ms<end?m.device_run_ms:null;
 }catch{return null;}};
 const deviceHold=(reason,remaining_ms=null,required_ms=null)=>{console.log('REGISTERED_'+origin+'_HARVEST_HOLD',JSON.stringify({test_only:true,phase:'INDEPENDENT_DEVICE',reason,remaining_ms,required_ms}));return null;};
 return {readIndependentRunDurationMs,readCurrentRun,async runDevice(claim){
  const p=readPrepared();if(!live()||!p||!await assertSourceCurrent(readerPool,p))return deviceHold('CURRENT_INDEPENDENT_DEVICE_SOURCE_LOST');
  if(runRefs.has(claim.claim_ref)||!signOk(claim)||claim.program_fact_id!==program_fact_id||!same6(claim.scope,scope)||claim.approval_ref!==consent.approval_ref||claim.world_ref!==m.world_ref||claim.device_id!==devices.equipment)return deviceHold('CLAIM_SCOPE_OR_REPLAY_NOT_CURRENT');
  if(origin==='A'&&(typeof assertOriginalClaim!=='function'||await assertOriginalClaim(readerPool,claim)!==true||await readCurrentRun(readerPool,scope,claim.content_sha256)))return deviceHold('ORIGINAL_A_CLAIM_NOT_CURRENT_OR_ALREADY_OBSERVED');
  if(clock()+m.device_run_ms>=claim.latest_finish_ms)return deviceHold('CURRENT_DEVICE_WINDOW_INSUFFICIENT',claim.latest_finish_ms-clock(),m.device_run_ms);
  const range=readEquipmentWindow();if(!range||!instant(range[0])||!instant(range[1]))return deviceHold('DEVICE_LOGICAL_WINDOW_ENDED');
  runRefs.add(claim.claim_ref);
  // Same strict elapsed helper used by the original custody device model;
  // at no point does the device infer quantity from the claim.
  const elapsed=await waitRegisteredBRouteDeviceElapsedV1({minimum_ms:m.device_run_ms,until:claim.latest_finish_ms,clock,grantCurrent:live});
  if(elapsed.status!=='OBSERVED')return deviceHold('POST_DEVICE_CURRENT_WINDOW_OR_SOURCE_LOST',claim.latest_finish_ms-clock(),m.device_run_ms);
  const deviceStartedAt=elapsed.device_started_at_ms,completed_at_ms=elapsed.observed_at_ms;
  const latest=readPrepared();if(!latest||digest(latest)!==digest(p)||!live()||!await assertSourceCurrent(readerPool,latest)||clock()>=claim.latest_finish_ms||digest(readEquipmentWindow())!==digest(range))return deviceHold('POST_DEVICE_CURRENT_WINDOW_OR_SOURCE_LOST',claim.latest_finish_ms-clock(),m.device_run_ms);
  if(origin==='A'&&await assertOriginalClaim(readerPool,claim)!==true)return deviceHold('ORIGINAL_A_CLAIM_NO_LONGER_CURRENT');
  const logical=iso(Date.parse(range[0])+(completed_at_ms-deviceStartedAt));if(logical>=range[1])return deviceHold('DEVICE_LOGICAL_WINDOW_ENDED');
  const run=signed({...mflags,scope,program_fact_id,claim_sha256:claim.content_sha256,device_id:claim.device_id,device_run_ref:origin+'-independent-run-'+claim.claim_ref,started_at_ms:claim.started_at_ms,device_started_at_ms:deviceStartedAt,completed_at_ms,logical_completed_at:logical});
  if(!live()||clock()>=claim.latest_finish_ms)return deviceHold('RUN_RETENTION_WINDOW_ENDED');
  await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,clock_timestamp(),$2,$3::jsonb) ON CONFLICT(fact_id) DO NOTHING',[run.device_run_ref,'test-only/independent-harvest-run/v1',JSON.stringify({type:'simulated_harvest_device_run_test_only_v1',payload:run})]);
  const exactRun=digest(await readCurrentRun(readerPool,scope,claim.content_sha256))===digest(run);if(exactRun)console.log('REGISTERED_'+origin+'_HARVEST_RUN_RETAINED',JSON.stringify({test_only:true,program_fact_id,elapsed_ms:completed_at_ms-deviceStartedAt,completed_at_ms,physical_execution:false}));return exactRun?run:null;
 }};
}
// Reuse the original route reconciliation, material accounting and durable
// closure source. No independent source can mark the original Plan complete;
// the active original journal still consumes this exact read-back evidence.
export function createManagerLocalIndependentHarvestCustodyPortsV1({m,a,r,consent,scope,program_fact_id,actor_id,devices,readerPool,writerPool,readChain,resolveBindings,assertRouteCurrent,readPrepared,readWorld,storageObservation,clock,live,until,routeAttempts=new Set(),wait=()=>null,origin='B',readCurrentPriorOperations,readCurrentCompositeResourceSnapshot,assertCompleteCurrentScope,beginRouteBatch}){
   const completeRoute=batch=>retainRegisteredBHarvestRouteBatchV1(batch,{m,a,r,consent,devices,readChain,resolveBindings,assertRouteCurrent,bindingPin:readPrepared()?.binding_pin,readerPool,writerPool,clock,live,until,routeAttempts,origin,beginRouteBatch});
   const readCurrentHarvestAllowance=async(db,v)=>{const chain=await readChain(db);return chain&&!chain.pending&&digest(chain.state)===digest(v)&&digest(v)===digest(readWorld())&&live()?{remaining_kg:consent.generic_harvest_max_total_kg-chain.used_kg,remaining_ops:consent.generic_harvest_max_operations-chain.operation_count}:null;};
   const exhausted=async(db)=>{const chain=await readChain(db);if(!chain||chain.pending||!chain.batches.length||chain.state.recoverable_standing_wet_kg!==0||digest(chain.state)!==digest(readWorld())||!await assertRouteCurrent(db))return null;
    const last=readPrepared()?.history.admissions.at(-1);if(!last||last.wall_observed_at_ms<chain.state.observed_at_ms||!live())return null;
    return signed({scope,program_fact_id,consent_ref:consent.approval_ref,model_work_approval_ref:consent.generic_harvest_approval_ref,world_ref:m.world_ref,source_event_ref:last.source_event_ref,resource_source_ref:'harvest-resource-'+readWorld().content_sha256,last_harvest_state_sha256:readWorld().content_sha256,state_revision:readWorld().revision,remaining_standing_wet_kg:0,observed_at_ms:last.wall_observed_at_ms,valid_until_ms:until,semantics:'INDEPENDENT_MODELED_HARVEST_STOCK_EXHAUSTED_NOT_AGRONOMIC',test_only:true,production_hold:true,physical_execution:false,action_authority:false});
   };
   const readCurrentHarvestCompletionState=async(sc,p,tx)=>same6(sc,scope)&&p===program_fact_id?exhausted(tx??readerPool):null;
   async function routeReview(db,chain){
    const {readManagerModeledHarvestRouteResourceV1}=await import('../../../apps/server/src/services/manager_simulated_harvest_route_resources_v1.ts');
    return readManagerModeledHarvestRouteResourceV1(db,{scope:consent.scope,consent_ref:consent.approval_ref,actor_id,world_ref:m.world_ref,approval_ref:a.source_approvals.route,source_original_sha256:r.source_sha256,effects:chain.batches.map(b=>b.effect),observations:chain.batches.map(b=>b.receipt),durations_ms:m.route_model.durations_ms,valid_until_ms:until,clock,grantCurrent:live,readDeviceBindings:async(ids,tx)=>{const bs=await resolveBindings(tx??db);return bs?ids.map(d=>bs.find(b=>b.device_id===d)):null;}});
   }
   // A independent model lifecycle endpoint. Explicit original source
   // defines complete represented grain crop presence; standing zero alone
   // (or R6) is never a termination or whole-season decision. Retain only
   // after the actual original harvest effect/observation + route chain.
   const endpointSource='test-only/independent-A-modeled-grain-crop-endpoint/v1',endpointType='modeled_A_grain_crop_endpoint_v1';
   async function endpointBody(db,expected){
    if(origin!=='A'||!live()||!m.completion_scope||m.completion_scope.approval_ref!==a.completion_scope_approval_ref||typeof readCurrentPriorOperations!=='function')return null;
    const x=await exhausted(db),chain=await readChain(db),tx=db===readerPool?undefined:db,prior=await readCurrentPriorOperations(tx);
    if(!x||expected&&digest(x)!==digest(expected)||!chain||chain.pending||chain.state.recoverable_standing_wet_kg!==0||chain.state.content_sha256!==x.last_harvest_state_sha256||prior?.prior_operations_verified!==true||!isHash(prior.prior_operations_sha256))return null;
    const rr=await routeReview(db,chain);
    if(!rr?.complete||rr.batches.length!==chain.batches.length||rr.last_harvest_state_sha256!==x.last_harvest_state_sha256||!id(rr.resource_source_ref)||!rr.batches.every(b=>Array.isArray(b.route_source_refs)&&b.route_source_refs.length===3)||!live())return null;
    const native={scope,program_fact_id,source_ref:x.resource_source_ref,observed_at_ms:x.observed_at_ms,valid_until_ms:x.valid_until_ms,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:'TEST_ONLY_HARVEST_WORK',resource_ref:x.world_ref,quantity_unit:'KG_HARVEST_CAPACITY',available_quantity:0,duration_ms:null,windows:[]}]};
    if(digest(await readCurrentPriorOperations(tx))!==digest(prior)||!live())return null;
    return {...mflags,scope:consent.scope,actor_id,consent_ref:consent.approval_ref,world_ref:m.world_ref,source_original_sha256:r.source_sha256,approval_ref:m.completion_scope.approval_ref,semantics:'INDEPENDENT_CURRENT_MODELED_GRAIN_CROP_ENDPOINT_NOT_ACTUAL',model_scope:m.completion_scope.model_scope,crop_presence:m.completion_scope.modeled_crop_presence_after_verified_completion,remaining_standing_wet_kg:0,last_harvest_state_sha256:x.last_harvest_state_sha256,state_revision:x.state_revision,exhaustion_sha256:x.content_sha256,native_harvest_resource_source_ref:native.source_ref,native_harvest_resource_snapshot_sha256:digest(native),route_resource_source_ref:rr.resource_source_ref,prior_operations_sha256:prior.prior_operations_sha256,receipt_ids:chain.batches.map(b=>b.receipt.receipt_id),effect_sha256s:chain.batches.map(b=>b.effect.content_sha256),route_source_refs:rr.batches.flatMap(b=>b.route_source_refs),actual_harvest_kg:null,actual_crop_termination_established:false,water_no_work_established:false,valid_until_ms:Math.min(x.valid_until_ms,rr.valid_until_ms)};
   }
   const endpointId=b=>'modeled-A-grain-crop-endpoint-'+digest([b.scope,b.consent_ref,b.world_ref,b.last_harvest_state_sha256,b.exhaustion_sha256,b.prior_operations_sha256,b.approval_ref]);
   async function readEndpoint(db,expected){try{
    const body=await endpointBody(db,expected);if(!body)return null;
    const id=endpointId(body),rows=(await db.query('SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[id])).rows,x=rows[0],p=x?.record_json?.payload,{content_sha256,observed_at_ms,...rest}=p??{};
    return rows.length===1&&x.source===endpointSource&&x.record_json.type===endpointType&&signOk(p)&&digest(rest)===digest(body)&&whole(observed_at_ms)&&observed_at_ms<=clock()&&clock()<body.valid_until_ms&&new Date(x.occurred_at).getTime()===observed_at_ms&&live()?{fact_id:id,evidence:p}:null;
   }catch{return null;}}
   async function retainEndpoint(){
    if(origin!=='A')return null;
    const existing=await readEndpoint(readerPool);if(existing)return existing;
    const body=await endpointBody(readerPool);if(!body||!live()||clock()>=body.valid_until_ms)return null;
    const p=signed({...body,observed_at_ms:clock()}),id=endpointId(body);
    await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[id,iso(p.observed_at_ms),endpointSource,JSON.stringify({type:endpointType,payload:p})]);return readEndpoint(readerPool);
   }
   const readCurrentModeledCropEndpoint=(tx,expected)=>tx===readerPool?null:readEndpoint(tx??readerPool,expected);
   async function completionBody(db){
    if(!m.route_model||!live())return null;const x=await exhausted(db),chain=await readChain(db),cp=await readRegisteredBCheckpoint(db,consent.scope,consent.approval_ref);
    if(!x||!chain||chain.pending||!cp||cp.state==='STOPPED'||!cp.plan_review?.lines?.length||cp.plan_review.status!=='REFERENCE_ARRANGEMENT'||cp.plan_review.resource_status!=='SIMULATED_RESOURCE_REFERENCE_CURRENT'||cp.plan_review.lines.some(l=>l.status!=='NO_WORK_NEEDED')||origin==='B'&&cp.plan_review.resource_source_ref!==x.resource_source_ref||digest(cp.plan_review.harvest_exhaustion??null)!==digest(x)||cp.source_event_ref!==x.source_event_ref||!isHash(cp.plan_review.source_science_sha256)||!isHash(cp.plan_review.semantic_sha256))return null;
    let mixed={};
    if(origin==='A'){
     const tx=db===readerPool?undefined:db;
     if(![readCurrentPriorOperations,readCurrentCompositeResourceSnapshot,assertCompleteCurrentScope].every(f=>typeof f==='function'))return null;
     const endpoint=await readEndpoint(db,x);if(!endpoint)return null;
     const prior=await readCurrentPriorOperations(tx),composite=await readCurrentCompositeResourceSnapshot(tx,consent.scope,cp),native={scope,program_fact_id,source_ref:x.resource_source_ref,observed_at_ms:x.observed_at_ms,valid_until_ms:x.valid_until_ms,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,rows:[{candidate_id:'TEST_ONLY_HARVEST_WORK',resource_ref:x.world_ref,quantity_unit:'KG_HARVEST_CAPACITY',available_quantity:0,duration_ms:null,windows:[]}]};
     if(prior?.prior_operations_verified!==true||!isHash(prior.prior_operations_sha256)||!composite||!same6(composite.scope,scope)||composite.program_fact_id!==program_fact_id||composite.source_ref!==cp.plan_review.resource_source_ref||clock()>=composite.valid_until_ms||await assertCompleteCurrentScope(tx,cp,x,endpoint)!==true)return null;
     const id=cp.plan_review.harvest_exhaustion_resource_identity;
     if(id){if(id.resource_source_ref!==composite.source_ref||id.native_harvest_resource_source_ref!==native.source_ref||id.native_harvest_resource_snapshot_sha256!==digest(native)||digest(composite.native_harvest_resource_snapshot)!==digest(native)||!composite.rows?.some(row=>digest(row)===digest(native.rows[0])))return null;
      mixed={native_harvest_resource_source_ref:id.native_harvest_resource_source_ref,native_harvest_resource_snapshot_sha256:id.native_harvest_resource_snapshot_sha256};}
     else if(digest(composite)!==digest(native)||cp.plan_review.resource_source_ref!==native.source_ref)return null;
     mixed={...mixed,prior_operations_sha256:prior.prior_operations_sha256};
     if(endpoint.evidence.prior_operations_sha256!==prior.prior_operations_sha256||digest(await readEndpoint(db,x))!==digest(endpoint))return null;
     if(digest(await readCurrentPriorOperations(tx))!==digest(prior)||digest(await readCurrentCompositeResourceSnapshot(tx,consent.scope,cp))!==digest(composite)||await assertCompleteCurrentScope(tx,cp,x,endpoint)!==true)return null;
    }
    const rr=await routeReview(db,chain);if(!rr?.complete||rr.batches.length!==chain.batches.length||!live())return null;
    return {...mixed,scope:consent.scope,actor_id,consent_ref:consent.approval_ref,world_ref:m.world_ref,approval_ref:a.source_approvals.route,checkpoint_revision:cp.revision,plan_semantic_sha256:cp.plan_review.semantic_sha256,science_sha256:cp.plan_review.source_science_sha256,resource_source_ref:cp.plan_review.resource_source_ref,last_harvest_state_sha256:x.last_harvest_state_sha256,remaining_work_status:'NO_REMAINING_SUPPORTED_WORK_IN_COMPLETE_MODEL_SCOPE',valid_until_ms:Math.min(until,rr.valid_until_ms),semantics:'INDEPENDENT_MODELED_SEASON_COMPLETION_EVIDENCE_NOT_ACTUAL',test_only:true,physical_execution:false,action_authority:false,batches:rr.batches};
   }
   const completionSource='test-only/independent-season-completion/v1',completionId=body=>'modeled-season-completion-'+digest([consent.scope,consent.approval_ref,body.checkpoint_revision,body.plan_semantic_sha256,body.last_harvest_state_sha256]);
   async function readCompletion(db){try{const body=await completionBody(db);if(!body)return null;const id=completionId(body),rows=(await db.query('SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[id])).rows,rr=rows[0],p=rr?.record_json?.payload,{content_sha256,observed_at_ms,...f}=p??{};if(rows.length!==1||rr.source!==completionSource||rr.record_json.type!=='modeled_season_completion_evidence_v1'||!signOk(p)||digest(f)!==digest(body)||!whole(observed_at_ms)||observed_at_ms>clock()||clock()>=body.valid_until_ms||new Date(rr.occurred_at).getTime()!==observed_at_ms||!live())return null;const buyerVoucher=m.operating_contract?await readOperatingForCompletion(db,p):null;if(m.operating_contract&&!buyerVoucher)return null;return {fact_id:id,evidence:p,...(buyerVoucher?{buyerVoucher}:{})};}catch{return null;}}
   // Opt-in, independently authorized TEST_ONLY external buyer/dryer
   // documents. Do not calculate a sale price or quantity from a plan target
   // or the harvest authorization. Read after the exact independent storage
   // observations, matching the external measured quantities to their batch
   // custody. No financial action or actual ledger/close write.
   const voucherSource='test-only/independent-season-operating-voucher/v1',voucherType='modeled_season_operating_voucher_v1';
   const voucherId=e=>'modeled-operating-voucher-'+digest([consent.scope,consent.approval_ref,e.content_sha256]);
   async function operatingBody(e,db){
    if(!(m.operating_documents||m.operating_contract)||!a.source_approvals.operating||!live()||clock()>=e.valid_until_ms)return null;
    let docs=m.operating_documents,buyer_source_document_sha256;
    const batches=[...e.batches].sort((x,y)=>x.stored_at_ms-y.stored_at_ms);
    if(origin==='A'){
     // Current independent A logical day, not wall UTC or a plan estimate.
     const p=readPrepared(),day=p?.history?.admissions?.at(-1)?.modeled_day,start=consent.scenario_calendar?.start_day??p?.calendar?.start_day;
     if(!start||!day)return null;
     if(m.operating_contract){
      const c=m.operating_contract;
      if(!validIndependentBuyerContract(c)||day<c.sale_start_day||day>c.sale_end_day)return null;
      // Derive the scoped view of the already approved, pinned original
      // contract. The observed logical date comes from the independent device
      // source. live() independently rechecks owner/consent and original.
      const contract=sealIndependentABuyerStorageContractV1({scope:consent.scope,actor_id,consent_ref:consent.approval_ref,world_ref:m.world_ref,approval_ref:a.source_approvals.operating,route_approval_ref:a.source_approvals.route,endpoint_approval_ref:a.completion_scope_approval_ref,storage_device_id:devices.storage,buyer_source_ref:c.buyer_source_ref,source_original_sha256:r.source_sha256,approved_at_ms:a.approved_at_ms,valid_until_ms:until,logical_day:day,price_minor_per_kg:c.price_minor_per_kg,currency:c.currency,costs:c.costs});
      const buyer=await readIndependentABuyerStorageDocumentsV1({db,readContract:()=>contract,expected_contract_sha256:contract.content_sha256,assertContractCurrent:()=>live(),readCurrentEndpoint:()=>readEndpoint(db),clock});
      if(!buyer||!signOk(buyer)||buyer.storage_source_refs.length!==batches.length||batches.some((b,i)=>buyer.storage_source_refs[i].fact_id!==b.route_source_refs[2]))return null;
      docs=buyer.operating_documents;buyer_source_document_sha256=buyer.content_sha256;
     }
     if(!validIndependentOperatingDocuments(docs,start,day))return null;
    }
    if(docs.sales.length!==batches.length||batches.some((b,i)=>b.dry_mass_kg!==docs.sales[i].quantity||i>0&&b.stored_at_ms<=batches[i-1].stored_at_ms))return null;
    return {scope:consent.scope,actor_id,consent_ref:consent.approval_ref,world_ref:m.world_ref,approval_ref:a.source_approvals.operating,model_completion_sha256:e.content_sha256,source_original_sha256:r.source_sha256,source_admission_sha256:r.admission_sha256,...(buyer_source_document_sha256?{buyer_source_document_sha256}:{}),valid_until_ms:e.valid_until_ms,records:{program_id:consent.scope.program_id,program_fact_id:consent.scope.program_fact_id,lines:[...docs.costs,...docs.sales]},sale_allocations:docs.sales.map((v,i)=>({source_ref:v.source_ref,line_ref:v.line_ref,batch_ref:batches[i].batch_ref,quantity_kg:v.quantity})),semantics:'INDEPENDENT_MODELED_OPERATING_VOUCHER_NOT_ACTUAL',test_only:true,physical_execution:false,action_authority:false};
   }
   async function readOperatingForCompletion(db,e){
    const id=voucherId(e),body=await operatingBody(e,db);if(!body)return null;
    const rows=(await db.query("SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND "+keys.map((k,i)=>"record_json#>>'{payload,scope,"+k+"}'=$"+(i+3)).join(' AND ')+" AND record_json#>>'{payload,consent_ref}'=$10 AND record_json#>>'{payload,model_completion_sha256}'=$11 LIMIT 2",[voucherSource,voucherType,...keys.map(k=>consent.scope[k]),consent.approval_ref,e.content_sha256])).rows,rr=rows[0],p=rr?.record_json?.payload,{content_sha256,observed_at_ms,...f}=p??{};
    return rows.length===1&&rr.fact_id===id&&rr.source===voucherSource&&rr.record_json.type===voucherType&&signOk(p)&&digest(f)===digest(body)&&whole(observed_at_ms)&&observed_at_ms>=e.observed_at_ms&&observed_at_ms<=clock()&&observed_at_ms<e.valid_until_ms&&new Date(rr.occurred_at).getTime()===observed_at_ms&&live()?{fact_id:id,evidence:p}:null;
   }
   const operatingVoucher=!!(m.operating_documents||m.operating_contract)&&a.source_approvals.operating?{
    readCurrent:async(db,sc,ref,completionHash)=>{try{if(!same(sc,consent.scope)||ref!==consent.approval_ref||!live())return null;const completed=await readCompletion(db);if(!completed||completed.evidence.content_sha256!==completionHash)return null;return completed.buyerVoucher??await readOperatingForCompletion(db,completed.evidence);}catch{return null;}},
    assertCurrent:async(db,id,e)=>{const x=await operatingVoucher.readCurrent(db,consent.scope,consent.approval_ref,e.model_completion_sha256);return !!x&&x.fact_id===id&&digest(x.evidence)===digest(e);}
   }:null;
   const seasonCompletionEvidence={readCurrent:(db,sc,ref)=>same(sc,consent.scope)&&ref===consent.approval_ref?readCompletion(db):null,assertCurrent:async(db,id,e)=>{const x=await readCompletion(db);return !!x&&x.fact_id===id&&digest(x.evidence)===digest(e);},...(operatingVoucher?{operatingVoucher}:{})};
   async function advanceWorld(){
    const chain=await readChain(readerPool);if(!chain||chain.pending)return;
    if(!readWorld())return;
    if(chain.state.revision>readWorld().revision){
     if(chain.state.revision!==readWorld().revision+1||!chain.batches.at(-1)||!await completeRoute(chain.batches.at(-1))||!await storageObservation(chain.state))return wait('CURRENT_INDEPENDENT_HARVEST_ROUTE_OR_WORLD_NOT_ESTABLISHED');
    }
    if(readWorld()?.recoverable_standing_wet_kg===0){
     if(origin==='A'&&!await retainEndpoint())return;
     if(await readCompletion(readerPool))return;
     const body=await completionBody(readerPool);if(!body||clock()>=body.valid_until_ms||!live())return;
     const evidence=signed({...body,observed_at_ms:clock()}),id=completionId(body),operating=await operatingBody(evidence,readerPool),v=operating?signed({...operating,observed_at_ms:clock()}):null;
     const completeRecord=JSON.stringify({type:'modeled_season_completion_evidence_v1',payload:evidence});
     if(m.operating_contract){
      // The opted-in dynamic model requires the independent buyer document.
      // One existing facts statement retains both or neither; uniqueness may
      // not orphan a voucher or cause a second simulated sale on retry.
      if(!v||!live()||clock()>=v.valid_until_ms)return wait('INDEPENDENT_MODELED_BUYER_DOCUMENT_NOT_ESTABLISHED');
      try{await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb),($5,$6,$7,$8::jsonb)',[voucherId(evidence),iso(v.observed_at_ms),voucherSource,JSON.stringify({type:voucherType,payload:v}),id,iso(evidence.observed_at_ms),completionSource,completeRecord]);}
      catch{return wait('INDEPENDENT_MODELED_BUYER_VOUCHER_NOT_RETAINED');}
     }else{
      // Preserve existing default A and fixed-source B semantics exactly.
      if(v&&live()&&clock()<v.valid_until_ms)await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[voucherId(evidence),iso(v.observed_at_ms),voucherSource,JSON.stringify({type:voucherType,payload:v})]);
      await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[id,iso(evidence.observed_at_ms),completionSource,completeRecord]);
     }
     if(await readCompletion(readerPool))console.log('REGISTERED_'+origin+'_MODELED_COMPLETION_RETAINED',JSON.stringify({test_only:true,batches:evidence.batches.length,stored_dry_kg:evidence.batches.reduce((n,b)=>n+b.dry_mass_kg,0),actual_harvest_kg:null,physical_execution:false}));
    }
   }
   return {advanceWorld,routeReview,readCurrentHarvestAllowance,readCurrentHarvestCompletionState,seasonCompletionEvidence,readCurrentModeledCropEndpoint};
}
// Explicit trusted registration; no default host/CLI registration or new
// endpoint. Installation uses the original native manager connection port.
export function createManagerLocalRegisteredBHarvestProviderV1({readProductOwnerAdmission,readIndependentSourceAdmission,readSourceOriginal,readRetainedOriginals,clock=Date.now}={}){
 if(process.env.NODE_ENV==='production'||![readProductOwnerAdmission,readIndependentSourceAdmission,readSourceOriginal,readRetainedOriginals,clock].every(f=>typeof f==='function'))throw Error('REGISTERED_B_OWNER_SOURCE_REQUIRED');
 let ownerRead=readProductOwnerAdmission,installed,profilePin,sourcePin=null,closed=false;
 const active=(profile,policy)=>{const owner=ownerRead?.(),r=readRegisteredBModelSourceV1({readIndependentSourceAdmission,readSourceOriginal,owner,policy,clock});return !closed&&r&&(!sourcePin||r.admission_sha256===sourcePin.admission_sha256&&r.source_sha256===sourcePin.source_sha256)&&(!profilePin||digest(profile.scope)===digest(profilePin.scope)&&profile.field_id===profilePin.field_id&&profile.subject===profilePin.subject)?r:null;};
 const registration={...registrationFlags,origin_mode:'EXTERNAL_OBSERVED_B',grantCurrent({profile,policy,readAdmission}){return !!active(profile,policy);},
  async prepareInstallation({infrastructure,profile,readPolicy,readAdmission}){
   if(installed||closed||typeof readAdmission!=='function'||digest(readAdmission())!==digest(readProductOwnerAdmission()))throw Error('REGISTERED_B_INSTALLATION_NOT_FRESH');ownerRead=readAdmission;profilePin=structuredClone(profile);const owner=ownerRead(),r=active(profile,owner?.modeled_work);if(!r)throw Error('REGISTERED_B_SOURCE_NOT_ADMITTED');sourcePin=r;
   const {prepareManagerLocalHarvestReviewDevicesV1}=await import('./manager-local-simulated-devices.mjs');
   installed=await prepareManagerLocalHarvestReviewDevicesV1({...infrastructure,profile,readAdmission:()=>{const a=ownerRead(),src=active(profile,a?.modeled_work);return src?{...a,harvest_review_devices:src.a.harvest_review_devices,...(src.m.route_model?{harvest_route_source_admission:{...src.a,source_approvals:Object.fromEntries(Object.entries(src.a.source_approvals).filter(([k])=>k!=='operating'))}}:{})}:null;}});
   if(!installed||!active(profile,ownerRead()?.modeled_work))throw Error('REGISTERED_B_INSTALLATION_NOT_CURRENT');return {...installed,device_ids:Object.values(r.a.harvest_review_devices.devices)};
  },
  async preparePorts({infrastructure,profile,consent,current,readPolicy,readCurrentProgram,readCurrentThermalIdentity,installation,service}){
   const {readerPool,writerPool}=infrastructure,r=active(profile,ownerRead()?.modeled_work),{program_fact_id,...scope}=consent.scope;
   if(!r||!installed||!installation||typeof installation.readDeviceBinding!=='function'||typeof service?.reader?.getCredential!=='function'||typeof service?.reader?.authority?.authorize!=='function'||typeof readPolicy!=='function'||!current())throw Error('REGISTERED_B_SOURCE_HOST_NOT_CURRENT');
   const {a,m}=r,devices=Object.fromEntries(Object.keys(roleNames).map(role=>[role,a.harvest_review_devices.devices[roleId(role)]])),until=Math.min(consent.valid_until_ms,a.valid_until_ms),actor_id=consent.actor_id;
   let released=false,prepared=null,sourceBusy=false,timer=null,thermalRow=null,thermalInput=null,worldState=null,initialWorldState=null,lastHold=null;const originals=new Map(),runRefs=new Set(),routeAttempts=new Set();
   const live=()=>!released&&current()===true&&clock()<until&&!!active(profile,ownerRead()?.modeled_work);
   const authority=service.reader.authority,credential=service.reader.getCredential,serviceToken=await credential();
   const programAuth=await authority.authorize(serviceToken,scope.field_id,'READ_FIELD_PROGRAM'),seedAuth=await authority.authorize(serviceToken,scope.field_id,'READ_PRODUCTION_INPUTS');
   const content=(ref,obj)=>{const b=Buffer.from(JSON.stringify(obj)),h=sha(b);originals.set(h,b);return {source_ref:ref,source_sha256:'sha256:'+h};};
   const geometry=async(db)=>{const q=await db.query('SELECT p.polygon_geojson_json,p.updated_ts_ms FROM public.field_index_v1 f JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4',[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id]);const b=q.rows[0],g=typeof b?.polygon_geojson_json==='string'?JSON.parse(b.polygon_geojson_json):b?.polygon_geojson_json,v=String(b?.updated_ts_ms);return q.rows.length===1&&validManagerPolygonV1(g)&&digest(g)===digest(m.geometry)&&/^\d+$/.test(v)?{boundary_version:v,boundary_sha256:digest({geometry:g,updated_ts_ms:v})}:null;};
   // Same trusted saved Program/seed identity, with exact source scope; no
   // comparison to target yield or manually declared planting chronology.
   const checkProgram=async(db,expected)=>{try{
    authority.assertCurrent(programAuth,scope.field_id,'READ_FIELD_PROGRAM');authority.assertCurrent(seedAuth,scope.field_id,'READ_PRODUCTION_INPUTS');
    const g=await geometry(db);if(!g||!live())return null;
    const program=await readCurrentManagerProgramV1(db,programAuth,scope.program_id),p=program?.payload;
    if(program?.fact_id!==program_fact_id||program.source!=='manager/field-program/v1'||!p||!same6(p,scope)||p.crop_code!==m.crop_code||p.targets?.yield_target_basis&&p.targets.yield_target_basis.product_type!==m.product_type||p.status!=='DRAFT')return null;
    const se=(await db.query('SELECT crop,status,start_date::text AS start_date,end_date::text AS end_date FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3',[scope.tenant_id,scope.field_id,scope.season_id])).rows;if(se.length!==1||se[0].status!=='ACTIVE'||se[0].crop!==m.crop_code||se[0].start_date!==m.season_start||se[0].end_date!==m.season_end)return null;
    const skill=await currentManagerCropSkillV1(db,programAuth,p.crop_code);if(!skill||!skill.products?.some(x=>x.product_type===m.product_type)||skill.thermal_method_id!==CROP_THERMAL_METHOD_V1||cropThermalReferencesChangedV1(skill,p.crop_skill_snapshot,p.crop_code))return null;
    const item=await readManagerSeasonProductionInputsV1(db,seedAuth,scope.season_id),fieldScope=Object.fromEntries(keys.slice(0,4).map(k=>[k,scope[k]])),evidence=projectGeoxProductionEvidenceV1({program,decision_cutoff:iso(clock()),mode:'CAPTURE',seasonal:{scope:fieldScope,fact_id:item.current?.fact_id??null,item}}),seed=selectManagerThermalCultivarIdentityV1(program,evidence);
    if(seed.status!=='IDENTITY_ONLY'||seed.cultivar_id!==m.cultivar_id||!live())return null;authority.assertCurrent(programAuth,scope.field_id,'READ_FIELD_PROGRAM');authority.assertCurrent(seedAuth,scope.field_id,'READ_PRODUCTION_INPUTS');
    const i={scope,program_fact_id,region:m.region,crop_code:m.crop_code,product_type:m.product_type,cultivar_id:m.cultivar_id,...g};return expected&&digest(expected)!==digest(i)?null:i;}catch{return null;}};
   const resolveBindings=async(db)=>{const result=[],batch=typeof installation.readDeviceBindings==='function'?await installation.readDeviceBindings(Object.values(devices),db===readerPool?undefined:db):undefined;if(batch!==undefined&&(!Array.isArray(batch)||batch.length!==Object.keys(devices).length))return null;for(const [role,d] of Object.entries(devices)){const b=batch?batch.find(x=>x.device_id===d):await installation.readDeviceBinding(d,db===readerPool?undefined:db);if(!b||b.device_id!==d||b.role!==roleNames[role]||!whole(b.field_bound_ts_ms)||!whole(b.admitted_since_ms)||b.field_bound_ts_ms>=clock()||!isHash(b.native_binding_sha256)||!live())return null;result.push(b);}return result;};
   let admittedIdentity=null,geometryAuth=null,thermalReader=null;
   const currentIdentity=async(db)=>{if(!admittedIdentity||!live())return null;return checkProgram(db,admittedIdentity);};
   // Existing retained source reader sees actual source bytes from this
   // independent source adapter. Current original source admission remains
   // separately required, including exact current native Plan/boundary.
   const createThermal=async(i,p)=>{
    const t={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,season_id:scope.season_id,program_fact_id,boundary_version:i.boundary_version,boundary_sha256:i.boundary_sha256},ss={...t,program_id:scope.program_id};
    const common={...sourceFlags,semantics:'EXTERNAL_OBSERVED',source_data_class:'VIRTUAL_EXTERNAL_DEVICE_TEST_ONLY',scope:ss,crop_code:m.crop_code,cultivar_id:m.cultivar_id,region_id:m.region,local_time_zone:m.local_time_zone,source_lane:'SIMULATED_DEV_ONLY'};
    const event={...common,schema:'geox.virtual-external-sowing-event.v1',provider_id:'independent-virtual-external-seeder',source_approval_ref:a.source_approvals.sowing,...m.external_sowing_event};
    const at=iso(clock()),archive={...common,schema:'geox.virtual-external-daily-extrema.v1',provider_id:'independent-virtual-weather-archive',source_approval_ref:a.source_approvals.weather_archive,sowing_event_id:event.event_id,history_semantics:'FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F',days:m.daily_extrema,observed_at:at,available_at:at};
    const observation_ref=content('B-model-source-'+r.source_sha256+'-event',event),archive_ref=content('B-model-source-'+r.source_sha256+'-archive',archive);
    const admission={...sourceFlags,schema:'geox.external-observed-sowing-admission.v1',semantics:'EXTERNAL_OBSERVED',source_data_class:'VIRTUAL_EXTERNAL_DEVICE_TEST_ONLY',scope:ss,provider_id:event.provider_id,source_approval_ref:event.source_approval_ref,archive_provider_id:archive.provider_id,archive_approval_ref:archive.source_approval_ref,observation_ref,archive_ref,valid_from:at,valid_until:iso(until)};
    const refs=(name,obj)=>content('B-model-source-'+name, {source_sha256:r.source_sha256,...obj});
    const raw={scope:t,approval_ref:a.source_approvals.thermal,history_semantics:archive.history_semantics,available_at:at,valid_until:iso(until),local_time_zone:m.local_time_zone,days:m.daily_extrema,history_ref:archive_ref,external_observed_sowing_admission:admission,cultivar_stage_policy:{cultivar_id:m.cultivar_id,policy:{maturity_gdu:m.virtual_cultivar_policy.maturity_gdu,conservative_r5_reference_min_remaining_gdu:m.virtual_cultivar_policy.conservative_r5_reference_min_remaining_gdu},...refs('policy',{policy:m.virtual_cultivar_policy})},stage_qualification:{semantics:'EXACT_FIELD_REGION_CULTIVAR_THERMAL_POLICY',zone_id:'TEST_ONLY-B-virtual-zone',region_id:m.region,crop_code:m.crop_code,cultivar_id:m.cultivar_id,boundary_sha256:i.boundary_sha256,method_id:'CORN_BASE50_DAILY_EXTREMA_CAP86_FLOOR50_V1',stage_system:'CORN_RESIDUAL_TO_MATURITY_MODEL_V1',region_ref:refs('region',{region:m.region}),cultivar_identity_ref:refs('identity',{cultivar:m.cultivar_id}),method_ref:refs('method',{policy:m.virtual_cultivar_policy.semantics}),uncertainty_ref:refs('history',{archive_ref}),available_at:at,valid_from:at,valid_until:iso(until)}};
    thermalRow={scope:t,mode:'TEST_ONLY',actor_id,mapping_version:'fdw-local-mapping-v1',approval_ref:raw.approval_ref,context_sha256:content('B-thermal-context',raw).source_sha256.slice(7),valid_from:at,valid_until:iso(until)};
    thermalReader=createCustomerAdmittedThermalHistoryV1({testOnly:true,subject:profile.subject,readPolicy,readAdmissions:()=>live()?[thermalRow]:[],readContext:h=>originals.get(h),assertAuthority:g=>{try{authority.assertCurrent(g,scope.field_id,'READ_FIELD_GEOMETRY');return live();}catch{return false;}},assertCurrentAdmission:()=>live(),assertExternalObservedSowingCurrent:(g,sc,ad,ev,ar)=>live()&&digest(sc)===digest(t)&&digest(ad)===digest(admission)&&digest(ev)===digest(event)&&digest(ar)===digest(archive),clock});
    const token=await credential();geometryAuth=await authority.authorize(token,scope.field_id,'READ_FIELD_GEOMETRY');const admitted=await thermalReader.read(geometryAuth,t);
    if(!admitted)return false;thermalInput={scope:t,crop_code:m.crop_code,cultivar_id:m.cultivar_id,season_start:m.season_start,season_end:m.season_end,manager_sowing:p.payload.manager_reported_sowing??null,source:admitted,as_of:iso(clock())};return live();
   };
   const emit=async(device_id,metric,unit,value,ts_ms)=>{
    if(!live())throw Error('REGISTERED_B_SOURCE_REVOKED');let out;try{out=await ingestTelemetryV1(writerPool,{tenant_id:scope.tenant_id,device_id,metric,unit,value,ts_ms},{source:'device_simulator_v1',project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,quality_flags:['OK'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});}catch(e){if(!['string','boolean'].includes(typeof value)||e?.message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')throw e;}return 'raw_'+sha([scope.tenant_id,device_id,metric,ts_ms].join('|'));};
   const wait=reason=>{if(lastHold!==reason){lastHold=reason;console.log('REGISTERED_B_HARVEST_SOURCE_WAIT',reason);}return null;};
   async function publish(){
    if(sourceBusy||!live())return;sourceBusy=true;
    try{if(prepared){if(m.route_model)await advanceWorld();return;}
     const p=await readCurrentProgram(),id=await readCurrentThermalIdentity(),i=await checkProgram(readerPool),bindings=await resolveBindings(readerPool);
     if(!i)return wait('CURRENT_PROGRAM_BOUNDARY_OR_SEED_IDENTITY_NOT_ESTABLISHED');if(!bindings)return wait('CURRENT_NATIVE_HARVEST_DEVICE_SET_NOT_ESTABLISHED');
     if(p.fact_id!==program_fact_id||!id||!same6(id.scope,scope)||id.program_fact_id!==program_fact_id||id.crop_code!==m.crop_code||id.cultivar_id!==m.cultivar_id||id.season_start!==m.season_start||id.season_end!==m.season_end||!live())return wait('CURRENT_THERMAL_IDENTITY_OR_SOURCE_NOT_ESTABLISHED');
     admittedIdentity=i;if(!await createThermal(i,p))return wait('EXTERNAL_OBSERVED_ORIGINAL_SOURCE_NOT_ESTABLISHED');
     const calendar={...flags,scope,program_fact_id,crop_code:m.crop_code,scenario_ref:'B-independent-current-observations-'+r.source_sha256,start_day:m.season_start,end_day:m.season_end,bindings:Object.entries(MANITOBA_HARVEST_RAW_ROLE_METRICS_V1).map(([role,metrics])=>({device_id:devices[role],source:'device_simulator_v1',max_age_ms:Math.min(3600000,until-clock()),modeled_day_metric:'scenario_modeled_day',calendar_sha256_metric:'scenario_calendar_sha256',observations:metrics.map(([metric,unit])=>({metric,unit}))}))};
     const hash=simulatedScenarioCalendarDigestV1(calendar),window={...flags,scope,program_fact_id,approval_ref:a.source_approvals.raw,not_before_ms:consent.created_at_ms,valid_until_ms:until};let history=null;
     for(const [role,metrics] of Object.entries(MANITOBA_HARVEST_RAW_ROLE_METRICS_V1)){
      const device_id=devices[role],binding=bindings.find(b=>b.device_id===device_id),ts_ms=clock(),ids=[];if(!binding||ts_ms<=binding.field_bound_ts_ms||ts_ms<binding.admitted_since_ms||!live())return wait('CURRENT_DEVICE_BOUND_TIME_NOT_ESTABLISHED');
      for(const [j,[metric,unit]] of metrics.entries())ids.push(await emit(device_id,metric,unit,m.raw_role_values[role][j],ts_ms));
      ids.push(await emit(device_id,'scenario_modeled_day','ISO_DATE',m.logical_day,ts_ms),await emit(device_id,'scenario_calendar_sha256','sha256',hash,ts_ms));
      const rows=(await readerPool.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[ids])).rows,admitted=admitSimulatedScenarioObservationV1({calendar,expected_calendar_sha256:hash,window,wall_now_ms:clock(),grant_current:live(),as_of_modeled_day:m.logical_day,prior:history,event:{source_event_ref:ids[0],primary_raw_fact_id:ids[0],device_id,modeled_day:m.logical_day,wall_observed_at_ms:ts_ms,binding:{tenant_id:scope.tenant_id,field_id:scope.field_id,device_id,bound_at_ms:binding.field_bound_ts_ms},rows,kind:'OBSERVATION'}});if(admitted.status!=='ADMITTED')return wait('CURRENT_RAW_SOURCE_ADMISSION_NOT_ESTABLISHED');history=admitted.history;
     }
     const permit=signed({...mflags,scientific_qualification:'NOT_ESTABLISHED',harvest_schedule_established:false,scope,program_fact_id,region:m.region,crop_code:m.crop_code,product_type:m.product_type,cultivar_id:m.cultivar_id,boundary_sha256:i.boundary_sha256,calendar_sha256:hash,approval_ref:a.source_approvals.method,independent_review_ref:a.source_approvals.review,source_digest:MANITOBA_GRAIN_HARVEST_SOURCE_DIGEST_V1,valid_from_ms:consent.created_at_ms,valid_until_ms:until,qualification:'TEST_ONLY_BOUNDED_TECHNICAL_OPERATION_MODEL',kernel_support:'INDEPENDENT_REPRESENTATIVE_WET_BASIS_PREHARVEST',phenology_support:'INDEPENDENT_REPRESENTATIVE_BLACK_LAYER_PREHARVEST',devices});
     worldState=signed({...mflags,scope,program_fact_id,world_ref:m.world_ref,world_initial_source_sha256:r.source_sha256,device_id:devices.equipment,transport_id:devices.transport,wet_receiving_id:devices.reception,dryer_id:devices.drying,dry_storage_id:devices.storage,semantics:'INDEPENDENT_VIRTUAL_RECOVERABLE_STANDING_GRAIN_STOCK_NOT_YIELD_FORECAST',revision:0,observed_at_ms:clock(),valid_until_ms:until,...m.initial_state});
     const latest=await resolveBindings(readerPool);if(!latest||digest(latest)!==digest(bindings)||!await currentIdentity(readerPool)||!live())return wait('CURRENT_SOURCE_OR_DEVICE_ADMISSION_CHANGED');
     initialWorldState=structuredClone(worldState);prepared={origin_mode:'EXTERNAL_OBSERVED_B',calendar,history,window,permit,logical_as_of:m.logical_day+'T12:00:00.000Z',binding_pin:digest(bindings)};
     console.log('REGISTERED_B_HARVEST_SOURCE_RETAINED',JSON.stringify({test_only:true,program_fact_id,external_event:m.external_sowing_event.event_id,independent_original_sha256:r.source_sha256,current_raw_roles:history.admissions.length,source_lane:'SIMULATED_DEV_ONLY',physical_execution:false}));
    }catch{wait('CURRENT_INDEPENDENT_SOURCE_UNAVAILABLE');}finally{sourceBusy=false;}
   }
   const readCurrentSourceBundle=async(db)=>{try{if(!live()||!prepared||!thermalInput)return null;const b=await resolveBindings(db),identity=await currentIdentity(db);if(!live()||!b||digest(b)!==prepared.binding_pin||!identity||thermalReader.assertCurrent(geometryAuth,thermalInput.scope,thermalInput.source)!==true||!live())return null;return structuredClone({identity,evidence:prepared,thermal:thermalInput});}catch{return null;}};
   const assertSourceCurrent=async(db,e)=>{const bundle=await readCurrentSourceBundle(db);return !!bundle&&digest(e)===digest(bundle.evidence);};
   const readChain=async(db)=>initialWorldState&&live()?readRegisteredBHarvestJournalV1(db,{scope:consent.scope,consent,initial_state:initialWorldState,clock}):null;
   const storageObservation=async(state)=>{const next=await advanceRegisteredBHarvestWorldObservationV1(state,{worldState,prepared,devices,m,readerPool,resolveBindings,emit,clock,live,assertSourceCurrent,readChain,assertRouteComplete:async(db,ch)=>(await routeReview(db,ch))?.complete===true});if(!next)return false;prepared=next.evidence;worldState=next.state;return true;};
   async function assertRouteCurrent(db){
    if(!prepared||!await assertSourceCurrent(db,prepared)||!live()||!verifyManitobaHarvestOriginalsV1(await readRetainedOriginals()))return false;
    // Exact latest current native raw safety/route values, including the
    // independent post-batch stock observation. A newer or altered source
    // does not inherit the prior admitted route permission.
    const checks=[];
    for(const [role,metrics] of Object.entries(MANITOBA_HARVEST_RAW_ROLE_METRICS_V1)){
     const d=devices[role],a=prepared.history.admissions.filter(x=>x.device_id===d&&x.primary_metric===metrics[0][0]).at(-1),cb=prepared.calendar.bindings.find(b=>b.device_id===d);
     if(!a||!cb||clock()-a.wall_observed_at_ms>=cb.max_age_ms)return false;for(const [metric] of metrics)checks.push({d,metric,a});
    }
    const rows=(await db.query(`WITH wanted AS (SELECT * FROM unnest($2::text[],$3::text[]) AS w(device_id,metric)), ranked AS (
      SELECT f.fact_id,f.record_json,w.device_id,w.metric,row_number() OVER(PARTITION BY w.device_id,w.metric ORDER BY f.occurred_at DESC,f.fact_id DESC) AS rn
      FROM wanted w JOIN public.facts f ON f.record_json#>>'{entity,device_id}'=w.device_id AND f.record_json#>>'{payload,metric}'=w.metric WHERE f.record_json->>'type'='raw_telemetry_v1' AND f.record_json#>>'{entity,tenant_id}'=$1)
      SELECT fact_id,record_json,device_id,metric,rn FROM ranked WHERE rn<=2`,[scope.tenant_id,checks.map(x=>x.d),checks.map(x=>x.metric)])).rows;
    for(const {d,metric,a} of checks){const rr=rows.filter(r=>r.device_id===d&&r.metric===metric),r=rr.find(r=>Number(r.rn)===1),second=rr.find(r=>Number(r.rn)===2),p=r?.record_json?.payload;
     if(!p||!a.raw_refs.includes(r.fact_id+':'+digest([p.value,p.unit,p.ts_ms]))||p.ts_ms!==a.wall_observed_at_ms||second?.record_json?.payload?.ts_ms===p.ts_ms)return false;}
    return live();
   }
   const custody=createManagerLocalIndependentHarvestCustodyPortsV1({m,a,r,consent,scope,program_fact_id,actor_id,devices,readerPool,writerPool,readChain,resolveBindings,assertRouteCurrent,readPrepared:()=>prepared,readWorld:()=>worldState,storageObservation,clock,live,until,routeAttempts,wait});
   const {advanceWorld,routeReview,readCurrentHarvestAllowance,readCurrentHarvestCompletionState,seasonCompletionEvidence}=custody;
   const observation={...mflags,scope:consent.scope,actor_id,status:'ACTIVE',purpose:'GENERIC_MODELED_HARVEST_OBSERVATION_TEST_ONLY',approval_ref:consent.generic_harvest_observation_approval_ref,world_ref:m.world_ref,device_id:devices.equipment,source:'device_simulator_v1',approved_at_ms:a.approved_at_ms,valid_until_ms:until,max_age_ms:60000};
   await publish();timer=setInterval(()=>void publish(),Math.max(5000,consent.interval_ms));
   const devicePorts=createManagerLocalIndependentHarvestDevicePortsV1({readerPool,writerPool,scope,program_fact_id,consent,m,devices,clock,live,runRefs,readPrepared:()=>prepared,readWorld:()=>worldState,assertSourceCurrent,readEquipmentWindow:()=>[m.raw_role_values.equipment[1],m.raw_role_values.equipment[2]],origin:'B'});
   const {readIndependentRunDurationMs}=devicePorts;
   return {readCurrentSourceBundle,readIndependentRunDurationMs,...(m.route_model?{readCurrentHarvestAllowance,readCurrentHarvestCompletionState,seasonCompletionEvidence}:{}),readCurrentIdentity:currentIdentity,readCurrentEvidence:async(db)=>prepared&&await assertSourceCurrent(db,prepared)?structuredClone(prepared):null,readRetainedOriginals,readWorldState:async(db)=>prepared&&await assertSourceCurrent(db,prepared)?structuredClone(worldState):null,readObservationPermit:()=>live()?structuredClone(observation):null,
    readExternalObservedThermal:async(db)=>prepared&&await assertSourceCurrent(db,prepared)?structuredClone(thermalInput):null,assertExternalObservedThermalCurrent:async(db,t)=>{try{return prepared&&await assertSourceCurrent(db,prepared)&&digest({...t,as_of:thermalInput.as_of})===digest(thermalInput)&&thermalReader.assertCurrent(geometryAuth,t.scope,t.source)===true;}catch{return false;}},assertSourceCurrent,
    ...devicePorts,

    async close(){released=true;clearInterval(timer);while(sourceBusy)await new Promise(ok=>setTimeout(ok,20));originals.clear();}};
  },close(){closed=true;installed?.close?.();}}
 return Object.freeze(registration);
}

// A raw-source binder is only a read-side identity for current independently
// acquired observations, not a new production calendar or scenario stage.
// A trusted independent source must publish the matching raw day/hash itself.
export function buildManagerSettledAHarvestRawBinderV1({consent,chronology,identity,source,clock=Date.now}={}){
 try{
  const sc=consent?.scope,now=clock(),a=source?.admission,devices=a?.devices,roleMap={...roleNames,phenology:'HARVEST_PHENOLOGY_A'},refs=[consent?.approval_ref,consent?.owner_ref,consent?.generic_harvest_approval_ref,consent?.generic_harvest_observation_approval_ref,a?.approval_ref,a?.raw_approval_ref,a?.method_approval_ref,a?.review_approval_ref];
  if(!same(sc,sc)||!same(chronology?.scope,sc)||!signOk(chronology)||!goodFlags(chronology)||chronology.consent_ref!==consent.approval_ref||!same6(identity?.scope,sc)||identity.program_fact_id!==sc.program_fact_id||identity.boundary_sha256!==chronology.boundary_sha256||identity.cultivar_id!==chronology.cultivar_id||identity.region!=='CA-MB'||identity.crop_code!=='CORN'||identity.product_type!=='GRAIN_MAIZE'||!refs.every(id)||new Set(refs).size!==refs.length||
   !signOk(a)||!goodFlags(a)||a.status!=='ACTIVE'||a.purpose!=='INDEPENDENT_A_CURRENT_HARVEST_RAW_SOURCE_TEST_ONLY'||!same(a.scope,sc)||a.actor_id!==consent.actor_id||a.consent_ref!==consent.approval_ref||a.world_ref!==consent.generic_harvest_world_ref||a.boundary_sha256!==identity.boundary_sha256||a.cultivar_id!==identity.cultivar_id||a.source_digest!==MANITOBA_GRAIN_HARVEST_SOURCE_DIGEST_V1||a.direct_maturity_source_sha256!==MANITOBA_DIRECT_MATURITY_ORIGINAL_SHA256_V1||!isHash(a.source_original_sha256)||!whole(a.approved_at_ms)||a.approved_at_ms>now||!whole(a.valid_until_ms)||!whole(a.max_age_ms)||a.max_age_ms<=0||a.max_age_ms>86400000||a.kernel_support!=='INDEPENDENT_REPRESENTATIVE_WET_BASIS_PREHARVEST'||a.phenology_support!=='INDEPENDENT_REPRESENTATIVE_BLACK_LAYER_PREHARVEST'||
   !exact(devices,Object.keys(roleMap))||!Object.values(devices).every(id)||new Set(Object.values(devices)).size!==Object.keys(roleMap).length||!instant(chronology.logical_as_of)||!whole(chronology.latest_thermal_retained_at_ms)||now<=chronology.latest_thermal_retained_at_ms)return null;
  const until=Math.min(a.valid_until_ms,chronology.valid_until_ms,consent.valid_until_ms);if(now>=until)return null;
  const {program_fact_id,...scope}=sc,f={test_only:true,production_hold:true,physical_execution:false,action_authority:false};
  const calendar={...f,scope,program_fact_id,crop_code:'CORN',scenario_ref:'A-current-raw-'+digest([a.content_sha256,chronology.content_sha256]).slice(0,48),start_day:chronology.model_sowing_day,end_day:chronology.logical_as_of.slice(0,10),bindings:Object.entries(MANITOBA_A_HARVEST_RAW_ROLE_METRICS_V1).map(([role,metrics])=>({device_id:devices[role],source:'device_simulator_v1',max_age_ms:a.max_age_ms,modeled_day_metric:'scenario_modeled_day',calendar_sha256_metric:'scenario_calendar_sha256',observations:metrics.map(([metric,unit])=>({metric,unit}))}))};
  const hash=simulatedScenarioCalendarDigestV1(calendar),window={...f,scope,program_fact_id,approval_ref:a.raw_approval_ref,not_before_ms:Math.max(a.approved_at_ms,chronology.latest_thermal_retained_at_ms),valid_until_ms:until};
  const permit=signed({...mflags,scientific_qualification:'NOT_ESTABLISHED',harvest_schedule_established:false,scope,program_fact_id,region:'CA-MB',crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:identity.cultivar_id,boundary_sha256:identity.boundary_sha256,calendar_sha256:hash,approval_ref:a.method_approval_ref,independent_review_ref:a.review_approval_ref,source_digest:a.source_digest,valid_from_ms:window.not_before_ms,valid_until_ms:until,qualification:'TEST_ONLY_BOUNDED_TECHNICAL_OPERATION_MODEL',kernel_support:a.kernel_support,phenology_support:a.phenology_support,devices});
  return {calendar,window,permit,calendar_sha256:hash,roleMap,logical_as_of:chronology.logical_as_of};
 }catch{return null;}
}

// Read the actual independently retained source observation refs. Product
// never emits a maturity fact or chooses a day based on its own work.
export async function readManagerSettledAHarvestEvidenceV1(db,{consent,chronology,identity,readCurrentIndependentSource,assertIndependentSourceCurrent,readIndependentSourceOriginal,readDeviceBindings,clock=Date.now}={}){
 try{
  if(![readCurrentIndependentSource,assertIndependentSourceCurrent,readIndependentSourceOriginal,readDeviceBindings].every(x=>typeof x==='function'))return null;
  const s=await readCurrentIndependentSource(db,{chronology,identity}),binder=buildManagerSettledAHarvestRawBinderV1({consent,chronology,identity,source:s,clock});
  if(!binder||await assertIndependentSourceCurrent(db,s)!==true||!Array.isArray(s.events)||s.events.length<11||s.events.length>266||s.chronology_sha256!==chronology.content_sha256||s.logical_day!==chronology.logical_as_of.slice(0,10))return null;
  const a=s.admission,d=a.devices,original=await readIndependentSourceOriginal(a.source_original_sha256);if(!(original instanceof Uint8Array)||!original.byteLength||sha(original)!==a.source_original_sha256)return null;
  const approvedModel=readRegisteredAHarvestRawModelV1({consent,readRawAdmission:()=>a,readSourceOriginal:()=>original,clock}),observedDay=approvedModel?.m.observations.find(x=>x.modeled_day===s.logical_day);
  if(!observedDay)return null;
  const bs=await readDeviceBindings(Object.values(d),db);
  if(!Array.isArray(bs)||bs.length!==11||Object.entries(d).some(([role,device])=>!bs.some(b=>b.device_id===device&&b.role===binder.roleMap[role]&&whole(b.field_bound_ts_ms)&&whole(b.admitted_since_ms)&&isHash(b.native_binding_sha256))))return null;
  // Current source events have bounded roles and exact raw fact identities.
  // Fetch their rows in one statement snapshot; retain every per-event
  // cardinality, identity, admission, age, binding and current-source guard.
  const eventIds=s.events.flatMap(ev=>Array.isArray(ev?.raw_fact_ids)&&Object.hasOwn(d,ev.role)&&ev.raw_fact_ids.length===MANITOBA_A_HARVEST_RAW_ROLE_METRICS_V1[ev.role].length+2?ev.raw_fact_ids:[]);
  if(!eventIds.length||eventIds.some(x=>!id(x))||new Set(eventIds).size!==eventIds.length)return null;
  const rawRows=(await db.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[eventIds])).rows,byFactId=new Map(rawRows.map(r=>[r.fact_id,r]));
  if(rawRows.length!==eventIds.length||byFactId.size!==eventIds.length)return null;
  let history=null,previous=chronology.latest_thermal_retained_at_ms;const seen=new Set(),rolesSeen=new Set();
  for(const ev of s.events){
   if(!exact(ev,['role','device_id','wall_observed_at_ms','primary_raw_fact_id','raw_fact_ids'])||!Object.hasOwn(d,ev.role)||ev.device_id!==d[ev.role]||!whole(ev.wall_observed_at_ms)||ev.wall_observed_at_ms<previous||ev.wall_observed_at_ms<=chronology.latest_thermal_retained_at_ms||ev.wall_observed_at_ms>clock()||!id(ev.primary_raw_fact_id)||!Array.isArray(ev.raw_fact_ids)||!ev.raw_fact_ids.includes(ev.primary_raw_fact_id)||ev.raw_fact_ids.some(x=>!id(x)||seen.has(x))||new Set(ev.raw_fact_ids).size!==ev.raw_fact_ids.length)return null;
   const bound=bs.find(b=>b.device_id===ev.device_id),metrics=MANITOBA_A_HARVEST_RAW_ROLE_METRICS_V1[ev.role];
   if(!bound||ev.wall_observed_at_ms<=bound.field_bound_ts_ms||ev.wall_observed_at_ms<bound.admitted_since_ms||ev.raw_fact_ids.length!==metrics.length+2)return null;
   const rows=ev.raw_fact_ids.map(id=>byFactId.get(id)).filter(Boolean);
   if(rows.length!==ev.raw_fact_ids.length||[...metrics,['scenario_modeled_day','ISO_DATE'],['scenario_calendar_sha256','sha256']].some(([metric,unit])=>rows.filter(r=>r.record_json?.payload?.metric===metric&&r.record_json?.payload?.unit===unit).length!==1))return null;
   if(ev.role==='phenology'&&metrics.some(([metric,unit],j)=>rows.find(r=>r.record_json?.payload?.metric===metric&&r.record_json?.payload?.unit===unit)?.record_json?.payload?.value!==observedDay.role_values.phenology[j]))return null;
   const read=admitSimulatedScenarioObservationV1({calendar:binder.calendar,expected_calendar_sha256:binder.calendar_sha256,window:binder.window,wall_now_ms:clock(),grant_current:true,as_of_modeled_day:s.logical_day,prior:history,event:{kind:'OBSERVATION',source_event_ref:ev.primary_raw_fact_id,primary_raw_fact_id:ev.primary_raw_fact_id,device_id:ev.device_id,modeled_day:s.logical_day,wall_observed_at_ms:ev.wall_observed_at_ms,binding:{tenant_id:consent.scope.tenant_id,field_id:consent.scope.field_id,device_id:ev.device_id,bound_at_ms:bound.field_bound_ts_ms},rows}});
   if(read.status!=='ADMITTED')return null;history=read.history;previous=ev.wall_observed_at_ms;ev.raw_fact_ids.forEach(x=>seen.add(x));rolesSeen.add(ev.role);
  }
  if(rolesSeen.size!==11||clock()>=binder.window.valid_until_ms||await assertIndependentSourceCurrent(db,s)!==true||digest(await readDeviceBindings(Object.values(d),db))!==digest(bs))return null;
  return {origin_mode:'ORIGINAL_SETTLED_A',calendar:binder.calendar,history,window:binder.window,permit:binder.permit,logical_as_of:binder.logical_as_of,binding_pin:digest(bs)};
 }catch{return null;}
}

// Compose the existing generic worker/receipt/effect/world/route ports with
// the new original-A chronology and actual independent current raw reader.
// No new runtime; no B external archive, synthetic sowing or phase trigger.
export async function prepareManagerLocalSettledAHarvestProviderV1(config){
 const {consent,readCurrentIdentity,readSettledHarvestOrigin,readCurrentIndependentSource,assertIndependentSourceCurrent,readIndependentSourceOriginal,readDeviceBindings,worldSource,clock=Date.now}=config??{};
 if(![readCurrentIdentity,readSettledHarvestOrigin,readCurrentIndependentSource,assertIndependentSourceCurrent,readIndependentSourceOriginal,readDeviceBindings].every(x=>typeof x==='function'))throw Error('A_HARVEST_INDEPENDENT_SOURCE_REQUIRED');
 let nativeReader=null;
 const readBundle=async db=>{try{
  const native=await nativeReader?.(db===config.readerPool?undefined:db),identity=await readCurrentIdentity(db,consent.scope);
  if(!native?.receipt||native.prior_operations_verified!==true||native.modeled_seed_placement_effect_verified!==true||native.modeled_p_placement_effect_verified!==true||!identity)return null;
  const chronology=await readSettledHarvestOrigin(db,{native,identity});if(!signOk(chronology)||chronology.sowing_receipt_id!==native.receipt.receipt_id||chronology.seed_effect_sha256!==native.sowing_effect_sha256)return null;
  const evidence=await readManagerSettledAHarvestEvidenceV1(db,{consent,chronology,identity,readCurrentIndependentSource,assertIndependentSourceCurrent,readIndependentSourceOriginal,readDeviceBindings:(ids,tx)=>readDeviceBindings(ids,tx===config.readerPool?undefined:tx),clock});
  if(!evidence)return null;return {identity,evidence};
 }catch{return null;}};
 const readEvidence=async db=>(await readBundle(db))?.evidence??null,assertSource=async(db,e)=>!!e&&digest(await readEvidence(db))===digest(e);
 if(worldSource&&!exact(worldSource,['readWorldAdmission','readSourceOriginal','emitStorageObservation','retainStorageObservation']))throw Error('A_HARVEST_WORLD_SOURCE_SHAPE_INVALID');
 const world=worldSource?await prepareManagerLocalSettledAHarvestWorldPortsV1({...config,readWorldAdmission:worldSource.readWorldAdmission,readSourceOriginal:worldSource.readSourceOriginal,emitStorageObservation:worldSource.emitStorageObservation,retainStorageObservation:worldSource.retainStorageObservation,readCurrentEvidence:readEvidence,assertSourceCurrent:assertSource,readCurrentPriorOperations:tx=>nativeReader?.(tx)}):null;
 const p=await prepareManagerLocalGenericHarvestProviderV1({...config,...(world??{}),readCurrentEvidence:readEvidence,assertSourceCurrent:assertSource,readCurrentSourceBundle:readBundle});
 const bind=p.harvestModel.bindCurrentSettledSowingOriginReader;
 p.harvestModel.bindCurrentSettledSowingOriginReader=reader=>{if(nativeReader||typeof reader!=='function')throw Error('A_HARVEST_CURRENT_NATIVE_ORIGIN_REQUIRED');bind(reader);nativeReader=reader;};
 const refresh=p.refresh,close=p.close;
 if(world){p.readCurrentModeledCropEndpoint=world.readCurrentModeledCropEndpoint;p.refresh=async()=>{await world.refresh();return refresh();};p.close=async()=>{await world.close();return close();};}
 return p;
}

// A independent world origin: exact current owner bytes, not a target yield,
// B archive, a planned quantity, or an expected work order. The model's
// initial standing stock is an explicit independent TEST_ONLY input.
export function readRegisteredAHarvestWorldSourceV1({consent,readWorldAdmission,readSourceOriginal,clock=Date.now}={}){
 try{
  const a=readWorldAdmission(),now=clock(),sc=consent.scope,refs=[consent.approval_ref,consent.owner_ref,...Object.entries(consent).filter(([k,v])=>k.startsWith('generic_')&&k.endsWith('_approval_ref')&&id(v)).map(([,v])=>v),a.approval_ref,a.route_approval_ref,...(a.completion_scope_approval_ref?[a.completion_scope_approval_ref]:[]),...(a.operating_approval_ref?[a.operating_approval_ref]:[])];
  if(!signOk(a)||!goodFlags(a)||a.status!=='ACTIVE'||a.purpose!=='INDEPENDENT_A_HARVEST_WORLD_TEST_ONLY'||!same(a.scope,sc)||a.actor_id!==consent.actor_id||a.consent_ref!==consent.approval_ref||a.world_ref!==consent.generic_harvest_world_ref||!refs.every(id)||new Set(refs).size!==refs.length||!exact(a.devices,Object.keys(roleNames))||!Object.values(a.devices).every(id)||new Set(Object.values(a.devices)).size!==11||!isHash(a.source_original_sha256)||!whole(a.approved_at_ms)||a.approved_at_ms>now||!whole(a.valid_until_ms)||now>=Math.min(a.valid_until_ms,consent.valid_until_ms))return null;
  const bytes=readSourceOriginal(a.source_original_sha256);if(!(bytes instanceof Uint8Array)||!bytes.byteLength||bytes.byteLength>1024*1024||sha(bytes)!==a.source_original_sha256)return null;
  const m=JSON.parse(Buffer.from(bytes).toString('utf8')),s=m.initial_state,d=m.route_model;
  if(!exact(m,['schema','semantics','scope','actor_id','consent_ref','world_ref','initial_state','device_run_ms','route_model',...(a.completion_scope_approval_ref?['completion_scope']:[]),...(a.operating_approval_ref?(Object.hasOwn(m,'operating_contract')?['operating_contract']:['operating_documents']):[]),...Object.keys(sourceFlags)])||!Object.entries(sourceFlags).every(([k,v])=>m[k]===v)||m.schema!=='geox.independent-virtual-A-harvest-world.v1'||m.semantics!=='INDEPENDENT_VIRTUAL_RECOVERABLE_STANDING_GRAIN_STOCK_NOT_YIELD_FORECAST'||!same(m.scope,sc)||m.actor_id!==consent.actor_id||m.consent_ref!==consent.approval_ref||m.world_ref!==a.world_ref)return null;
  if(!exact(s,['recoverable_standing_wet_kg','simulated_grain_moisture_pct','simulated_moisture_uncertainty_pct','combine_throughput_kg_per_hour','transport_free_kg','transport_loaded_kg','wet_receiving_unreserved_kg','dryer_unreserved_kg','dry_storage_unreserved_kg','downstream_reserved_kg','combine_ready'])||![s.recoverable_standing_wet_kg,s.transport_free_kg,s.transport_loaded_kg,s.wet_receiving_unreserved_kg,s.dryer_unreserved_kg,s.dry_storage_unreserved_kg,s.downstream_reserved_kg].every(whole)||s.recoverable_standing_wet_kg<=0||!Number.isFinite(s.simulated_grain_moisture_pct)||s.simulated_grain_moisture_pct<0||s.simulated_grain_moisture_pct>100||!Number.isFinite(s.simulated_moisture_uncertainty_pct)||s.simulated_moisture_uncertainty_pct<0||!positive(s.combine_throughput_kg_per_hour)||typeof s.combine_ready!=='boolean'||s.transport_loaded_kg!==0||s.downstream_reserved_kg!==0||!whole(m.device_run_ms)||m.device_run_ms<100||m.device_run_ms>300000)return null;
  if(!exact(d,['semantics','durations_ms','target_moisture_pct'])||d.semantics!=='INDEPENDENT_VIRTUAL_REMAINING_HARVEST_ROUTE_MODEL_TEST_ONLY'||!exact(d.durations_ms,['TRANSPORT_RECEIVED','DRYING_FINISHED','STORAGE_RECEIVED'])||!Object.values(d.durations_ms).every(v=>whole(v)&&v>=100&&v<=300000)||!Number.isFinite(d.target_moisture_pct)||d.target_moisture_pct<0||d.target_moisture_pct>15)return null;
  if(a.completion_scope_approval_ref){const c=m.completion_scope;if(!exact(c,['approval_ref','semantics','model_scope','modeled_crop_presence_before_completion','modeled_crop_presence_after_verified_completion','coverage'])||c.approval_ref!==a.completion_scope_approval_ref||c.semantics!=='INDEPENDENT_MODEL_GRAIN_CROP_PRESENCE_BY_COMPLETE_STANDING_HARVEST_AND_ROUTE_TEST_ONLY'||c.model_scope!=='CURRENT_GRAIN_PRODUCTION_MODEL_ONLY'||c.modeled_crop_presence_before_completion!=='ACTIVE_MODELED_GRAIN_CROP'||c.modeled_crop_presence_after_verified_completion!=='NO_ACTIVE_MODELED_GRAIN_CROP_REMAINS'||c.coverage!=='COMPLETE_MODEL_STANDING_GRAIN_STOCK_NOT_ACTUAL_FIELD_CENSUS')return null;}
  if(a.operating_approval_ref&&(!a.completion_scope_approval_ref||Object.values(a.devices).includes(a.operating_approval_ref)||!(m.operating_contract?validIndependentBuyerContract(m.operating_contract):validIndependentOperatingDocuments(m.operating_documents))))return null;
  return {a:{...a,source_approvals:{route:a.route_approval_ref,...(a.operating_approval_ref?{operating:a.operating_approval_ref}:{})}},m,source_sha256:a.source_original_sha256,admission_sha256:digest(a)};
 }catch{return null;}
}

// Shared low-level state/run/route ports for the normal A registered source.
// The current evidence reader is the A-only actual source wrapper, and the
// active original journal verifies every non-harvest prior operation. Raw
// storage progression is emitted and admitted by the independent source;
// it cannot be set by a Product checkpoint or requested amount.
export async function prepareManagerLocalSettledAHarvestWorldPortsV1(config){
 const {readerPool,writerPool,consent,current,readWorldAdmission,readSourceOriginal,readCurrentEvidence,assertSourceCurrent,readDeviceBindings,readCurrentPriorOperations,emitStorageObservation,retainStorageObservation,readRetainedOriginals,readCurrentCompositeResourceSnapshot,assertCompleteCurrentScope,clock=Date.now}=config??{};
 const sc=consent?.scope,{program_fact_id,...scope}=sc??{},actor_id=consent?.actor_id;
 if(process.env.NODE_ENV==='production'||process.env.MCFT_I1_TEST_ONLY!=='1'||!readerPool||!writerPool||!same(sc,sc)||![current,readWorldAdmission,readSourceOriginal,readCurrentEvidence,assertSourceCurrent,readDeviceBindings,readCurrentPriorOperations,emitStorageObservation,retainStorageObservation,readRetainedOriginals].every(f=>typeof f==='function'))throw Error('REGISTERED_A_WORLD_SOURCE_REQUIRED');
 const proof=createRegisteredAHarvestImmutableSourceProofV1({kind:'WORLD',consent,readAdmission:readWorldAdmission,readSourceOriginal,clock}),r=proof?.initial;
 if(!r)throw Error('REGISTERED_A_WORLD_ADMISSION_REQUIRED');
 const {a,m}=r,until=Math.min(a.valid_until_ms,consent.valid_until_ms);
 let closed=false,busy=false,prepared=null,worldState=null,initialWorldState=null,devices=structuredClone(a.devices),equipmentWindow=null,storageSafe=null;
 const live=()=>{try{return !closed&&current()===true&&clock()<until&&proof.current();}catch{return false;}};
 const resolveBindings=async(db)=>{if(!devices||!live())return null;const bs=await readDeviceBindings(Object.values(devices),db===readerPool?undefined:db);return Array.isArray(bs)&&bs.length===11&&Object.entries(devices).every(([role,d])=>bs.some(b=>b.device_id===d&&b.role===(role==='phenology'?'HARVEST_PHENOLOGY_A':roleNames[role])&&whole(b.field_bound_ts_ms)&&whole(b.admitted_since_ms)&&isHash(b.native_binding_sha256)))?bs:null;};
 const readChain=async db=>initialWorldState&&live()?readRegisteredAHarvestJournalV1(db,{scope:sc,consent,initial_state:initialWorldState,readCurrentPriorOperations,grantCurrent:live,clock,...(db===readerPool?{}:{transaction:db})}):null;
 async function roleValues(db,e,role){
  const d=e.permit?.devices?.[role],metrics=MANITOBA_A_HARVEST_RAW_ROLE_METRICS_V1[role],x=e.history?.admissions?.filter(v=>v.device_id===d&&v.primary_metric===metrics[0][0]).at(-1);
  if(!x)return null;const rows=(await db.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[x.raw_refs.map(v=>v.split(':')[0])])).rows,values=[];
  for(const [metric,unit] of metrics){const q=rows.filter(z=>z.record_json?.payload?.metric===metric&&z.record_json.payload.unit===unit),p=q[0]?.record_json?.payload;if(q.length!==1||q[0].source!=='device_simulator_v1'||p.ts_ms!==x.wall_observed_at_ms||!x.raw_refs.includes(q[0].fact_id+':'+digest([p.value,p.unit,p.ts_ms])))return null;values.push(p.value);}
  return values;
 }
 async function assertRouteCurrent(db){
  if(!prepared||!live()||!await assertSourceCurrent(db,prepared))return false;
  const originals=await readRetainedOriginals();if(!verifyManitobaHarvestOriginalsV1(originals)||!verifyManitobaDirectMaturityOriginalV1(originals.growth))return false;
  const checks=[];
  for(const [role,metrics] of Object.entries(MANITOBA_A_HARVEST_RAW_ROLE_METRICS_V1)){
   const d=devices[role],v=prepared.history.admissions.filter(x=>x.device_id===d&&x.primary_metric===metrics[0][0]).at(-1),b=prepared.calendar.bindings.find(x=>x.device_id===d);
   if(!v||!b||clock()-v.wall_observed_at_ms>=b.max_age_ms)return false;for(const [metric] of metrics)checks.push({d,metric,v});
  }
  const rows=(await db.query(`WITH wanted AS (SELECT * FROM unnest($2::text[],$3::text[]) AS w(device_id,metric)), ranked AS (
   SELECT f.fact_id,f.record_json,w.device_id,w.metric,row_number() OVER (PARTITION BY w.device_id,w.metric ORDER BY f.occurred_at DESC,f.fact_id DESC) AS rn
   FROM wanted w JOIN public.facts f ON f.record_json#>>'{entity,device_id}'=w.device_id AND f.record_json#>>'{payload,metric}'=w.metric
   WHERE f.record_json->>'type'='raw_telemetry_v1' AND f.record_json#>>'{entity,tenant_id}'=$1)
   SELECT fact_id,record_json,device_id,metric,rn FROM ranked WHERE rn<=2`,[scope.tenant_id,checks.map(x=>x.d),checks.map(x=>x.metric)])).rows;
  for(const {d,metric,v} of checks){const rr=rows.filter(x=>x.device_id===d&&x.metric===metric),x=rr.find(x=>Number(x.rn)===1),p=x?.record_json?.payload;if(!p||!v.raw_refs.includes(x.fact_id+':'+digest([p.value,p.unit,p.ts_ms]))||rr.find(x=>Number(x.rn)===2)?.record_json?.payload?.ts_ms===p.ts_ms)return false;}
  return live();
 }
 // Initial independent observation is retained exactly once; restarting a
 // provider cannot reset its stock or reuse a foreign Plan's original.
 let fencedWorld=false;const activeRouteBatches=new Map(),fencePolicy='INDEPENDENT_A_ROUTE_DURABLE_BATCH_START_V1';
 const initSource='test-only/independent-A-harvest-world-initial/v1',initId='modeled-A-harvest-world-'+digest([sc,consent.approval_ref,m.world_ref,r.source_sha256]);
 const initialBody=at=>({...mflags,scope,program_fact_id,world_ref:m.world_ref,world_initial_source_sha256:r.source_sha256,device_id:devices.equipment,transport_id:devices.transport,wet_receiving_id:devices.reception,dryer_id:devices.drying,dry_storage_id:devices.storage,semantics:m.semantics,revision:0,observed_at_ms:at,valid_until_ms:until,...m.initial_state});
 async function readInitial(db){
  const rows=(await db.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=$1 LIMIT 2',[initId])).rows;
  if(!rows.length)return undefined;
  const x=rows[0],p=x.record_json?.payload;
  if(rows.length!==1||x.source!==initSource||!['modeled_A_harvest_initial_state_v1','modeled_A_harvest_initial_state_v2'].includes(x.record_json?.type)||!signOk(p)||!whole(p.observed_at_ms)||p.observed_at_ms>clock()||new Date(x.occurred_at).getTime()!==p.observed_at_ms||digest(p)!==digest(signed(initialBody(p.observed_at_ms))))return null;
  const fenced=x.record_json.type==='modeled_A_harvest_initial_state_v2';
  if(!exact(x.record_json,fenced?['type','payload','route_fence_policy_sha256']:['type','payload'])||fenced&&x.record_json.route_fence_policy_sha256!==digest([p.content_sha256,fencePolicy]))return null;
  if(initialWorldState&&fenced!==fencedWorld)return null;
  fencedWorld=fenced;return p;
 }
 // New A worlds retain one exact independent route-start fence before the
 // first actual transport/drying/storage timer. A legacy initial record
 // never implies that absence of a fence means the route was not started.
 const routeFenceSource='test-only/independent-A-harvest-route-start/v1';
 const routeFenceId=batch=>'modeled-A-route-start-'+digest([sc,consent.approval_ref,m.world_ref,batch.effect.batch_ref]);
 async function routeFenceRows(batch){
  return (await readerPool.query(`SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE fact_id=$1 OR (source=$2 AND record_json#>>'{payload,scope,tenant_id}'=$3 AND record_json#>>'{payload,consent_ref}'=$4 AND record_json#>>'{payload,world_ref}'=$5 AND record_json#>>'{payload,batch_ref}'=$6) LIMIT 2`,[routeFenceId(batch),routeFenceSource,sc.tenant_id,consent.approval_ref,m.world_ref,batch.effect.batch_ref])).rows;
 }
 const routeFenceAbsent=async batch=>(await routeFenceRows(batch)).length===0;
 const exactRouteFence=(rows,id,record)=>rows.length===1&&rows[0].fact_id===id&&rows[0].source===routeFenceSource&&new Date(rows[0].occurred_at).getTime()===record.payload.fenced_at_ms&&digest(rows[0].record_json)===digest(record);
 async function beginRouteBatch(batch){
  if(!fencedWorld)return true; // original legacy behavior, no newly enabled recovery
  if(!live())return false;
  const id=routeFenceId(batch);
  const active=activeRouteBatches.get(id);if(active)return exactRouteFence(await routeFenceRows(batch),id,active)&&live();
  const chain=await readChain(readerPool);
  if(!chain||chain.pending||!chain.batches.some(b=>digest(b)===digest(batch))||!await routeFenceAbsent(batch)||!await assertRouteCurrent(readerPool)||!live())return false;
  const fenced_at_ms=clock(),body=signed({...mflags,scope:sc,consent_ref:consent.approval_ref,world_ref:m.world_ref,route_approval_ref:a.source_approvals.route,source_original_sha256:r.source_sha256,batch_ref:batch.effect.batch_ref,effect_sha256:batch.effect.content_sha256,receipt_id:batch.receipt.receipt_id,fenced_at_ms});
  const record={type:'modeled_A_harvest_route_started_v1',payload:body};
  const inserted=await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[id,iso(fenced_at_ms),routeFenceSource,JSON.stringify(record)]);
  if(inserted.rows.length!==1||inserted.rows[0].fact_id!==id)return false;
  if(!exactRouteFence(await routeFenceRows(batch),id,record)||!live())return false;
  activeRouteBatches.set(id,record);return true;
 }
 const assertOriginalClaim=async(db,c)=>{
  const saved=await readExistingJournalEvent(db,sc,'HARVEST_MODEL_CLAIM','model,claim,claim_ref',c.claim_ref),line=await readChain(db);
  return !!saved&&saved.approval_ref===consent.approval_ref&&digest(saved.event.model.claim)===digest(c)&&!!line&&line.pending&&digest(line.state)===digest(worldState)&&live();
 };
 const storageObservation=async state=>{
  const next=await advanceRegisteredBHarvestWorldObservationV1(state,{worldState,prepared,devices,m:{...m,logical_day:prepared.logical_as_of.slice(0,10),raw_role_values:{storage:[null,storageSafe]}},readerPool,resolveBindings,emit:emitStorageObservation,clock,live,assertSourceCurrent,readChain,origin:'A',assertRouteComplete:async(db,ch)=>(await custody.routeReview(db,ch))?.complete===true});
  if(!next||!live())return false;
  const last=next.evidence.history.admissions.at(-1),event={role:'storage',device_id:last.device_id,wall_observed_at_ms:last.wall_observed_at_ms,primary_raw_fact_id:last.primary_raw_fact_id,raw_fact_ids:last.raw_refs.map(x=>x.split(':')[0])};
  if(await retainStorageObservation(event,state,prepared)!==true)return false;
  const checked=await readCurrentEvidence(readerPool);
  if(!checked||digest(checked)!==digest(next.evidence)||!await assertSourceCurrent(readerPool,checked)||!live())return false;
  prepared=checked;worldState=next.state;return true;
 };
 let custody=null,devicePorts=null;
 async function refresh(){
  if(busy||!live())return null;busy=true;
  try{
   const e=await readCurrentEvidence(readerPool);if(!e||e.origin_mode!=='ORIGINAL_SETTLED_A'||!await assertSourceCurrent(readerPool,e))return null;
   const prior=await readCurrentPriorOperations();if(!prior?.prior_operations_verified||prior.modeled_seed_placement_effect_verified!==true||prior.modeled_p_placement_effect_verified!==true)return null;
   const ds=e.permit.devices;if(devices&&digest(devices)!==digest(ds))return null;devices=structuredClone(ds);
   const bs=await resolveBindings(readerPool);if(!bs||digest(bs)!==e.binding_pin)return null;
   const eq=await roleValues(readerPool,e,'equipment'),storage=await roleValues(readerPool,e,'storage'),dry=await roleValues(readerPool,e,'drying');
   if(!eq||eq[0]!==true||!instant(eq[1])||!instant(eq[2])||!storage||storage[1]!==true||!dry||dry[1]!==true||dry[2]!==m.route_model.target_moisture_pct)return null;
   if(worldState){const chain=await readChain(readerPool);if(!chain||chain.pending)return null; if(prepared&&digest(e)!==digest(prepared)&&chain.state.revision!==worldState.revision)return null;}
   if(!initialWorldState){
    let p=await readInitial(readerPool);if(p===null)return null;
    if(p===undefined){
     const transport=await roleValues(readerPool,e,'transport'),reception=await roleValues(readerPool,e,'reception'),kernel=await roleValues(readerPool,e,'kernel');
     if(!transport||transport[0]!==m.initial_state.transport_free_kg||!reception||reception[0]!==m.initial_state.wet_receiving_unreserved_kg||dry[0]!==m.initial_state.dryer_unreserved_kg||storage[0]!==m.initial_state.dry_storage_unreserved_kg||!kernel||!Number.isFinite(kernel[0])||!Number.isFinite(kernel[1])||m.initial_state.simulated_grain_moisture_pct+m.initial_state.simulated_moisture_uncertainty_pct>kernel[0]+kernel[1]||eq[0]!==m.initial_state.combine_ready)return null;
     // Root starts a new world only when the exact original harvest journal
     // has not already claimed an operation. An unresolved old run is HOLD.
     const exists=(await readerPool.query(`SELECT fact_id FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,kind}'='HARVEST_MODEL_CLAIM' AND ${keys.map((k,j)=>`record_json#>>'{payload,${k}}'=$${j+1}`).join(' AND ')} LIMIT 1`,keys.map(k=>sc[k]))).rows;
     if(exists.length||!live())return null;
     const state=signed(initialBody(clock()));await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[initId,iso(state.observed_at_ms),initSource,JSON.stringify({type:'modeled_A_harvest_initial_state_v2',payload:state,route_fence_policy_sha256:digest([state.content_sha256,fencePolicy])})]);p=await readInitial(readerPool);if(!p||digest(p)!==digest(state))return null;
    }
    initialWorldState=structuredClone(p);
   }
   prepared=structuredClone(e);equipmentWindow=[eq[1],eq[2]];storageSafe=storage[1];
   if(!custody){
    custody=createManagerLocalIndependentHarvestCustodyPortsV1({m,a,r,consent,scope,program_fact_id,actor_id,devices,readerPool,writerPool,readChain,resolveBindings,assertRouteCurrent,readPrepared:()=>prepared,readWorld:()=>worldState,storageObservation,clock,live,until,origin:'A',readCurrentPriorOperations,readCurrentCompositeResourceSnapshot,assertCompleteCurrentScope,beginRouteBatch});
    devicePorts=createManagerLocalIndependentHarvestDevicePortsV1({m,consent,scope,program_fact_id,devices,readerPool,writerPool,clock,live,readPrepared:()=>prepared,readWorld:()=>worldState,assertSourceCurrent,readEquipmentWindow:()=>equipmentWindow,assertOriginalClaim,origin:'A'});
   }
   if(await assertRouteCurrent(readerPool)!==true)return null;
   if(!worldState){
    // Only a new fenced world can distinguish a fully observed harvest
    // whose route was never attempted from an unknown partial route.
    // A completed route remains a read-only recovery, as before.
    const chain=await readChain(readerPool);
    if(!chain||chain.pending||chain.state.revision!==chain.batches.length)return null;
    let unstarted=null;
    if(chain.state.revision>0){
     const route=await custody.routeReview(readerPool,chain),last=e.history.admissions.at(-1);
     if(!route||route.last_harvest_state_sha256!==chain.state.content_sha256||!route.batches.every(b=>b.route_source_refs?.length===3))return null;
     if(route.complete){
      if(route.batches.length!==chain.batches.length||!last||last.device_id!==devices.storage||last.primary_metric!=='harvest_dry_storage_available_kg'||last.wall_observed_at_ms<Math.max(chain.state.observed_at_ms,route.observed_at_ms)||storage[0]!==chain.state.dry_storage_unreserved_kg)return null;
     }else{
      const batch=chain.batches.at(-1),before=batch?.effect.before_state,c=route.custody.at(-1);
      if(!fencedWorld||!batch||!before||before.revision!==chain.state.revision-1||route.batches.length!==before.revision||route.custody.length!==chain.batches.length||c?.batch_ref!==batch.effect.batch_ref||c.route_source_refs.length!==0||c.complete||storage[0]!==before.dry_storage_unreserved_kg||!await routeFenceAbsent(batch))return null;
      if(before.revision>0&&(!last||last.device_id!==devices.storage||last.primary_metric!=='harvest_dry_storage_available_kg'||last.wall_observed_at_ms<route.batches.at(-1).stored_at_ms))return null;
      unstarted=batch;
     }
    }
    const checked=await readChain(readerPool),initial=await readInitial(readerPool);
    if(!checked||checked.pending||digest(checked)!==digest(chain)||!initial||digest(initial)!==digest(initialWorldState)||
      !await assertRouteCurrent(readerPool)||!live())return null;
    if(unstarted){
     // Resume only the already committed batch's original route. The CAS
     // fence is checked again immediately before its first device timer.
     // No new harvest claim, invented stock, or repeated prior route.
     if(!await routeFenceAbsent(unstarted))return null;
     worldState=structuredClone(unstarted.effect.before_state);
     await custody.advanceWorld();
     return live()&&digest(worldState)===digest(chain.state)?structuredClone(worldState):null;
    }
    worldState=structuredClone(chain.state);
    return structuredClone(worldState);
   }
   await custody.advanceWorld();return live()?structuredClone(worldState):null;
  }catch{return null;}finally{busy=false;}
 }
 const readCurrentHarvestCompletionState=(s,p,tx)=>custody?.readCurrentHarvestCompletionState(s,p,tx)??null;
 return {refresh,readWorldState:async db=>{const chain=await readChain(db);return prepared&&worldState&&chain&&digest(chain.state)===digest(worldState)&&live()&&await assertSourceCurrent(db,prepared)?structuredClone(worldState):null;},
  readCurrentHarvestAllowance:(db,v)=>custody?.readCurrentHarvestAllowance(db,v)??null,readCurrentHarvestCompletionState,readCurrentModeledCropEndpoint:(tx,x)=>custody?.readCurrentModeledCropEndpoint(tx,x)??null,
  seasonCompletionEvidence:{readCurrent:(db,s,ref)=>custody?.seasonCompletionEvidence.readCurrent(db,s,ref)??null,assertCurrent:(db,id,e)=>custody?.seasonCompletionEvidence.assertCurrent(db,id,e)??false,
   ...(a.source_approvals.operating?{operatingVoucher:{readCurrent:(db,s,ref,h)=>custody?.seasonCompletionEvidence.operatingVoucher?.readCurrent(db,s,ref,h)??null,assertCurrent:(db,id,e)=>custody?.seasonCompletionEvidence.operatingVoucher?.assertCurrent(db,id,e)??false}}:{})},
  readObservationPermit:()=>devices&&live()?{...mflags,scope:sc,actor_id,status:'ACTIVE',purpose:'GENERIC_MODELED_HARVEST_OBSERVATION_TEST_ONLY',approval_ref:consent.generic_harvest_observation_approval_ref,world_ref:m.world_ref,device_id:devices.equipment,source:'device_simulator_v1',approved_at_ms:a.approved_at_ms,valid_until_ms:until,max_age_ms:60000}:null,
  readIndependentRunDurationMs:(w,v)=>devicePorts?.readIndependentRunDurationMs(w,v)??null,runDevice:c=>devicePorts?.runDevice(c)??null,readCurrentRun:(db,s,h)=>devicePorts?.readCurrentRun(db,s,h)??null,
  async close(){closed=true;while(busy)await new Promise(ok=>setTimeout(ok,20));}};
}

// Independent predeclared TEST_ONLY device-source bytes. Entries are raw
// device-supplied model observations for specific logical dates, not
// phases, a harvest readiness result or a work order. An unlisted/unknown
// observation date produces no fabricated measurement.
export function readRegisteredAHarvestRawModelV1({consent,readRawAdmission,readSourceOriginal,clock=Date.now}={}){
 try{
  const a=readRawAdmission(),now=clock(),sc=consent.scope;
  if(!signOk(a)||!goodFlags(a)||a.status!=='ACTIVE'||a.purpose!=='INDEPENDENT_A_CURRENT_HARVEST_RAW_SOURCE_TEST_ONLY'||!same(a.scope,sc)||a.actor_id!==consent.actor_id||a.consent_ref!==consent.approval_ref||a.world_ref!==consent.generic_harvest_world_ref||!isHash(a.source_original_sha256)||!isHash(a.boundary_sha256)||!id(a.cultivar_id)||!whole(a.valid_until_ms)||now>=a.valid_until_ms)return null;
  const original=readSourceOriginal(a.source_original_sha256);
  if(!(original instanceof Uint8Array)||!original.byteLength||original.byteLength>1024*1024||sha(original)!==a.source_original_sha256)return null;
  const m=JSON.parse(Buffer.from(original).toString('utf8'));
  if(!exact(m,['schema','semantics','scope','actor_id','consent_ref','world_ref','region','crop_code','product_type','cultivar_id','boundary_sha256','observations',...Object.keys(sourceFlags)])||!Object.entries(sourceFlags).every(([k,v])=>m[k]===v)||m.schema!=='geox.independent-virtual-A-current-harvest-observations.v1'||m.semantics!=='INDEPENDENT_MODEL_DEVICE_RAW_OBSERVATIONS_NOT_ACTION_DECISION'||!same(m.scope,sc)||m.actor_id!==consent.actor_id||m.consent_ref!==consent.approval_ref||m.world_ref!==a.world_ref||m.region!=='CA-MB'||m.crop_code!=='CORN'||m.product_type!=='GRAIN_MAIZE'||m.cultivar_id!==a.cultivar_id||m.boundary_sha256!==a.boundary_sha256||!Array.isArray(m.observations)||!m.observations.length||m.observations.length>732)return null;
  const roles=MANITOBA_A_HARVEST_RAW_ROLE_METRICS_V1,days=new Set();
  for(const o of m.observations){
   if(!exact(o,['modeled_day','role_values','phenology_representative_sample'])||!/^\d{4}-\d{2}-\d{2}$/.test(o.modeled_day)||iso(Date.parse(o.modeled_day)).slice(0,10)!==o.modeled_day||days.has(o.modeled_day)||!exact(o.role_values,Object.keys(roles)))return null;days.add(o.modeled_day);
   for(const [role,metrics] of Object.entries(roles)){const v=o.role_values[role];if(!Array.isArray(v)||v.length!==metrics.length||v.some((x,j)=>x!==null&&(metrics[j][1]==='bool'?typeof x!=='boolean':metrics[j][1]==='ISO_INSTANT'?!instant(x):metrics[j][1]==='id'? !id(x):!Number.isFinite(x))))return null;}
   const sample=o.phenology_representative_sample,counts=['black_layer_count','premature_frost_count','premature_disease_count','premature_death_count'];
   if(!exact(sample,['semantics','sample_count',...counts])||sample.semantics!=='INDEPENDENT_REPRESENTATIVE_MODELED_KERNEL_SAMPLE_NOT_ACTUAL'||!whole(sample.sample_count)||sample.sample_count<1||sample.sample_count>100000||counts.some(k=>!whole(sample[k])||sample[k]>sample.sample_count)||digest(o.role_values.phenology)!==digest([sample.black_layer_count===sample.sample_count,sample.premature_frost_count===0,sample.premature_disease_count===0,sample.premature_death_count===0]))return null;
  }
  return {a,m,admission_sha256:digest(a),source_sha256:a.source_original_sha256};
 }catch{return null;}
}

// A-only immutable original *content* proof. The independent admission
// and bytes are read fresh on each check; exact current consent, expiry,
// full SHA256 and byte equality are required. Only parsing/validating all
// unchanged model observation days is avoided. No permission, raw/route
// evidence or product/transaction fence result is cached.
export function createRegisteredAHarvestImmutableSourceProofV1({kind,consent,readAdmission,readSourceOriginal,clock=Date.now}={}){
 try{
  if(!['RAW','WORLD'].includes(kind)||typeof readAdmission!=='function'||typeof readSourceOriginal!=='function'||typeof clock!=='function')return null;
  const admission=structuredClone(readAdmission()),consentPin=structuredClone(consent);
  if(!admission||!isHash(admission.source_original_sha256))return null;
  const original=readSourceOriginal(admission.source_original_sha256);
  if(!(original instanceof Uint8Array)||!original.byteLength||original.byteLength>1024*1024)return null;
  const bytes=Buffer.from(original);
  if(sha(bytes)!==admission.source_original_sha256)return null;
  const readPinned=()=>structuredClone(admission),readBytes=()=>Buffer.from(bytes);
  const result=kind==='RAW'?readRegisteredAHarvestRawModelV1({consent,readRawAdmission:readPinned,readSourceOriginal:readBytes,clock}):readRegisteredAHarvestWorldSourceV1({consent,readWorldAdmission:readPinned,readSourceOriginal:readBytes,clock});
  if(!result)return null;
  const current=()=>{try{
   const now=clock(),fresh=readAdmission();
   if(!whole(now)||!whole(consent.valid_until_ms)||now>=Math.min(admission.valid_until_ms,consent.valid_until_ms)||!isDeepStrictEqual(consent,consentPin)||!isDeepStrictEqual(fresh,admission))return false;
   const reread=readSourceOriginal(admission.source_original_sha256);
   return reread instanceof Uint8Array&&reread.byteLength===bytes.byteLength&&sha(reread)===admission.source_original_sha256&&bytes.equals(Buffer.from(reread));
  }catch{return false;}};
  const freeze=x=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;};
  return current()?Object.freeze({initial:freeze(structuredClone(result)),current}):null;
 }catch{return null;}
}

// Actual native current raw-source publishing, normal host refresh only.
// No new timer. All later reads are read-only, including under FOP tx.
export function createManagerLocalAIndependentHarvestRawSourceV1({readerPool,writerPool,consent,current,readRawAdmission,readSourceOriginal,readDeviceBindings,clock=Date.now}={}){
 const proof=createRegisteredAHarvestImmutableSourceProofV1({kind:'RAW',consent,readAdmission:readRawAdmission,readSourceOriginal,clock}),pinned=proof?.initial;
 if(!pinned||![current,readDeviceBindings].every(f=>typeof f==='function'))return null;
 const {a,m}=pinned,sc=consent.scope,source='test-only/independent-A-harvest-current-raw/v1',type='modeled_A_harvest_current_raw_source_v1';let closed=false,busy=false,last=null;
 const live=()=>!closed&&current()===true&&proof.current();
 const ref=(ch,rev)=>'modeled-A-harvest-raw-'+digest([sc,consent.approval_ref,pinned.admission_sha256,ch,rev]);
 const read=async(db,ch)=>{try{
  if(!live()||!isHash(ch))return null;
  const rows=(await db.query("SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND record_json#>>'{payload,chronology_sha256}'=$3 AND record_json#>>'{payload,admission_sha256}'=$4 ORDER BY (record_json#>>'{payload,revision}')::bigint DESC LIMIT 1",[source,type,ch,pinned.admission_sha256])).rows,x=rows[0],p=x?.record_json?.payload;
  if(rows.length!==1||!signOk(p)||!goodFlags(p)||!same(p.scope,sc)||p.consent_ref!==consent.approval_ref||p.source_original_sha256!==pinned.source_sha256||x.fact_id!==ref(ch,p.revision)||!whole(p.revision)||!whole(p.actual_retained_at_ms)||p.actual_retained_at_ms>clock()||new Date(x.occurred_at).getTime()!==p.actual_retained_at_ms||!Array.isArray(p.events)||!live())return null;
  return p;
 }catch{return null;}};
 const outward=p=>p?{admission:structuredClone(a),chronology_sha256:p.chronology_sha256,logical_day:p.logical_day,events:structuredClone(p.events)}:null;
 const readCurrentIndependentSource=async(db,{chronology,identity})=>same(chronology?.scope,sc)&&identity?.boundary_sha256===a.boundary_sha256&&identity.cultivar_id===a.cultivar_id?outward(await read(db,chronology.content_sha256)):null;
 const assertIndependentSourceCurrent=async(db,e)=>!!e&&digest(outward(await read(db,e.chronology_sha256)))===digest(e)&&live();
 async function retain(ch,day,events,revision){
  if(!live())return null;
  const p=signed({...mflags,scope:sc,consent_ref:consent.approval_ref,source_original_sha256:pinned.source_sha256,admission_sha256:pinned.admission_sha256,chronology_sha256:ch,logical_day:day,revision,events,actual_retained_at_ms:clock()});
  await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[ref(ch,revision),iso(p.actual_retained_at_ms),source,JSON.stringify({type,payload:p})]);const exact=await read(readerPool,ch);return exact&&digest(exact)===digest(p)?exact:null;
 }
 const emit=async(device_id,metric,unit,value,ts_ms)=>{
  if(!live()||value===null||!Object.values(a.devices).includes(device_id))throw Error('A_INDEPENDENT_RAW_NOT_CURRENT');
  try{await ingestTelemetryV1(writerPool,{tenant_id:sc.tenant_id,device_id,metric,unit,value,ts_ms},{source:'device_simulator_v1',project_id:sc.project_id,group_id:sc.group_id,field_id:sc.field_id,quality_flags:['OK'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});}catch(e){if(!['string','boolean'].includes(typeof value)||e?.message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')throw e;}
  return 'raw_'+sha([sc.tenant_id,device_id,metric,ts_ms].join('|'));
 };
 async function publish(chronology,identity){
  if(busy||!live())return null;busy=true;
  try{
   const binder=buildManagerSettledAHarvestRawBinderV1({consent,chronology,identity,source:{admission:a},clock});if(!binder)return null;
   const ch=chronology.content_sha256,existing=await read(readerPool,ch),o=m.observations.find(x=>x.modeled_day===chronology.logical_as_of.slice(0,10));
   if(existing){last=existing;return outward(existing);}
   if(!o||Object.values(o.role_values).some(v=>v.some(x=>x===null)))return null;
   const bs=await readDeviceBindings(Object.values(a.devices));if(!Array.isArray(bs)||bs.length!==11)return null;
   const events=[];
   for(const [role,metrics] of Object.entries(MANITOBA_A_HARVEST_RAW_ROLE_METRICS_V1)){
    const d=a.devices[role],b=bs.find(x=>x.device_id===d),ts=clock(),ids=[];
    if(!b||b.role!==binder.roleMap[role]||ts<=Math.max(chronology.latest_thermal_retained_at_ms,b.field_bound_ts_ms)||ts<b.admitted_since_ms||!live())return null;
    for(const [j,[metric,unit]] of metrics.entries())ids.push(await emit(d,metric,unit,o.role_values[role][j],ts));
    ids.push(await emit(d,'scenario_modeled_day','ISO_DATE',o.modeled_day,ts),await emit(d,'scenario_calendar_sha256','sha256',binder.calendar_sha256,ts));
    events.push({role,device_id:d,wall_observed_at_ms:ts,primary_raw_fact_id:ids[0],raw_fact_ids:ids});
   }
   if(digest(await readDeviceBindings(Object.values(a.devices)))!==digest(bs)||!live())return null;
   last=await retain(ch,o.modeled_day,events,0);return outward(last);
  }catch{return null;}finally{busy=false;}
 }
 const retainStorageObservation=async(event,state,oldEvidence)=>{try{
  if(!last||!live()||event.role!=='storage'||event.device_id!==a.devices.storage||!signOk(state)||!goodFlags(state)||state.world_ref!==a.world_ref||!same6(state.scope,sc)||state.program_fact_id!==sc.program_fact_id||state.observed_at_ms>event.wall_observed_at_ms||oldEvidence.history.admissions.at(-1)?.wall_observed_at_ms>=event.wall_observed_at_ms||last.events.length!==oldEvidence.history.admissions.length)return false;
  const saved=await read(readerPool,last.chronology_sha256);if(!saved||digest(saved)!==digest(last))return false;
  const rows=(await readerPool.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[event.raw_fact_ids])).rows;
  const stock=rows.find(x=>x.fact_id===event.primary_raw_fact_id)?.record_json?.payload;
  if(rows.length!==4||stock?.metric!=='harvest_dry_storage_available_kg'||stock.value!==state.dry_storage_unreserved_kg||stock.ts_ms!==event.wall_observed_at_ms)return false;
  const next=await retain(last.chronology_sha256,last.logical_day,[...last.events,event],last.revision+1);if(!next)return false;last=next;return true;
 }catch{return false;}};
 return {publish,readCurrentIndependentSource,assertIndependentSourceCurrent,readIndependentSourceOriginal:readSourceOriginal,emitStorageObservation:emit,retainStorageObservation,close(){closed=true;last=null;}};
}

// Product's existing trusted capability registry adapter. It is only
// registered with independent owner source readers; no default browser
// path, no manager-entered model amounts, no new timer or service.
// Negative-only shortcut from the same current independent thermal
// day and immutable RAW original. Full evidence reader already requires
// the actual phenology raw values to equal this original on that exact
// logical day; the original scientific projector rejects any false
// maturity/no-premature-termination predicate. Unknown always falls
// through to ordinary qualification. No cross-call negative cache.
export async function readRegisteredAIndependentImmaturityV1({consent,identity,rawProof,settledThermalSource,current,freshThermalSnapshot,clock=Date.now}={}){
 try{
  const s=consent?.scope,a=rawProof?.initial?.a,m=rawProof?.initial?.m;
  if(!same(s,s)||!same(a?.scope,s)||a.consent_ref!==consent.approval_ref||a.cultivar_id!==identity?.cultivar_id||a.boundary_sha256!==identity?.boundary_sha256||!same6(identity?.scope,s)||identity.program_fact_id!==s.program_fact_id||identity.crop_code!=='CORN'||identity.product_type!=='GRAIN_MAIZE'||identity.region!=='CA-MB'||current()!==true||!rawProof.current())return false;
  // An exact snapshot freshly verified by this same host tick can be
  // rechecked synchronously for this negative-only hint. If it is missing,
  // stale or changed, fall through to an independent fresh read. This
  // snapshot is never saved by the worker or accepted for positive work.
  const t=freshThermalSnapshot&&settledThermalSource.assertCurrentSettledThermalHistory(freshThermalSnapshot)===true?freshThermalSnapshot:await settledThermalSource.readCurrentSettledThermalHistory();
  if(!signOk(t)||!goodFlags(t)||t.source_semantics!=='INDEPENDENT_POST_SETTLEMENT_MODELED_ENVIRONMENT_NOT_ACTUAL_WEATHER'||t.source_lane!=='SIMULATED_DEV_ONLY'||!same(t.anchor?.scope,s)||t.anchor.consent_ref!==consent.approval_ref||t.source_context_sha256!==digest(t.anchor)||digest(t.identity)!==digest(identity)||!instant(t.logical_as_of)||!whole(t.valid_until_ms)||clock()>=t.valid_until_ms||settledThermalSource.assertCurrentSettledThermalHistory(t)!==true)return false;
  const row=m.observations.find(o=>o.modeled_day===t.logical_as_of.slice(0,10)),phenology=row?.role_values?.phenology;
  if(!Array.isArray(phenology)||phenology.length!==4||!phenology.every(v=>typeof v==='boolean')||!phenology.some(v=>v===false))return false;
  return current()===true&&rawProof.current()===true&&clock()<t.valid_until_ms&&settledThermalSource.assertCurrentSettledThermalHistory(t)===true;
 }catch{return false;}
}

// Negative-only producer scheduling. No operation, outcome, quantity or
// maturity is inferred. With any original harvest history (including an
// unknown claim), preserve the entire existing reconciliation path. The
// scoped absence read is repeated after the independent current negative
// science check; this is not a cached or new authority.
export async function deferRegisteredAImmatureHarvestRefreshV1({db,consent,current,readIndependentImmaturity}={}){
 try{
  const s=consent?.scope;
  if(process.env.NODE_ENV==='production'||process.env.MCFT_I1_TEST_ONLY!=='1'||!same(s,s)||consent.test_only!==true||consent.production_hold!==true||consent.physical_execution!==false||!id(consent.approval_ref)||typeof current!=='function'||current()!==true||typeof readIndependentImmaturity!=='function'||typeof db?.query!=='function')return false;
  const untouched=async()=>{const r=await db.query(`SELECT fact_id FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1'
   AND record_json#>>'{payload,kind}' IN ('HARVEST_MODEL_CLAIM','HARVEST_MODEL_EFFECT','HARVEST_OBSERVATION')
   AND ${keys.map((k,i)=>`record_json#>>'{payload,${k}}'=$${i+1}`).join(' AND ')} LIMIT 1`,keys.map(k=>s[k]));
   return Array.isArray(r.rows)&&r.rows.length===0;};
  if(!await untouched()||current()!==true||await readIndependentImmaturity()!==true||current()!==true)return false;
  return await untouched()&&current()===true;
 }catch{return false;}
}

export function createManagerLocalRegisteredAHarvestCapabilityV1({supportsIndependentSourcePolicy,readScopedSourceAdmissions,readSourceOriginal,readRetainedOriginals,readCurrentHarvestIdentity,clock=Date.now}={}){
 if(process.env.NODE_ENV==='production'||![supportsIndependentSourcePolicy,readScopedSourceAdmissions,readSourceOriginal,readRetainedOriginals].every(x=>typeof x==='function'))throw Error('REGISTERED_A_HARVEST_TRUSTED_SOURCE_REQUIRED');
 return Object.freeze({...registrationFlags,kind:'HARVEST',requiresSettledThermalSource:true,
  supportsPolicy({profile,policy}){try{return supportsIndependentSourcePolicy({profile,policy})===true;}catch{return false;}},
  async preparePorts(context){
   const {infrastructure,profile,consent,current,serviceCurrent,readAdmission,installation,service,readSettledSowingOrigin,settledThermalSource}=context??{},readerPool=infrastructure?.readerPool,writerPool=infrastructure?.writerPool;
   if(!readerPool||!writerPool||!consent||typeof current!=='function'||typeof readSettledSowingOrigin!=='function'||typeof installation?.readDeviceBindings!=='function'||typeof settledThermalSource?.readCurrentSettledThermalHistory!=='function'||typeof settledThermalSource?.assertCurrentSettledThermalHistory!=='function'||typeof (context.readCurrentHarvestIdentity??readCurrentHarvestIdentity)!=='function'||!current())return null;
   const live=()=>{try{return current()===true&&supportsIndependentSourcePolicy({profile,policy:readAdmission()?.modeled_work})===true;}catch{return false;}};
   const nativeIdentity=async db=>{const tx=db===readerPool?undefined:db;return context.readCurrentHarvestIdentity?context.readCurrentHarvestIdentity(tx):readCurrentHarvestIdentity({profile,consent,service,transaction:tx,readCurrentProgram:context.readCurrentProgram,readCurrentThermalIdentity:context.readCurrentThermalIdentity});};
   const boundIdentity=await nativeIdentity(readerPool);
   if(!boundIdentity||!same6(boundIdentity.scope,consent.scope)||boundIdentity.program_fact_id!==consent.scope.program_fact_id||boundIdentity.region!=='CA-MB'||boundIdentity.crop_code!=='CORN'||boundIdentity.product_type!=='GRAIN_MAIZE'||!id(boundIdentity.cultivar_id)||!isHash(boundIdentity.boundary_sha256)||!live())return null;
   const identityPin=structuredClone(boundIdentity);
   const sourceAdmissions=()=>{try{return live()?readScopedSourceAdmissions({profile,consent,policy:readAdmission()?.modeled_work,identity:structuredClone(identityPin)}):null;}catch{return null;}};
   const readRawAdmission=()=>sourceAdmissions()?.raw,readWorldAdmission=()=>sourceAdmissions()?.world;
   const rawProof=createRegisteredAHarvestImmutableSourceProofV1({kind:'RAW',consent,readAdmission:readRawAdmission,readSourceOriginal,clock}),worldProof=createRegisteredAHarvestImmutableSourceProofV1({kind:'WORLD',consent,readAdmission:readWorldAdmission,readSourceOriginal,clock}),rawModel=rawProof?.initial,worldModel=worldProof?.initial;
   if(!rawModel||!worldModel||digest(rawModel.a.devices)!==digest(worldModel.a.devices)||!live())return null;
   const approvals=[consent.approval_ref,consent.owner_ref,consent.generic_harvest_world_ref,...Object.entries(consent).filter(([k,v])=>k.startsWith('generic_')&&k.endsWith('_approval_ref')&&id(v)).map(([,v])=>v),rawModel.a.approval_ref,rawModel.a.raw_approval_ref,rawModel.a.method_approval_ref,rawModel.a.review_approval_ref,worldModel.a.approval_ref,worldModel.a.route_approval_ref,...(worldModel.a.completion_scope_approval_ref?[worldModel.a.completion_scope_approval_ref]:[])];
   if(!approvals.every(id)||new Set(approvals).size!==approvals.length||rawModel.source_sha256===worldModel.source_sha256)return null;
   const original=await readRetainedOriginals();if(!verifyManitobaHarvestOriginalsV1(original)||!verifyManitobaDirectMaturityOriginalV1(original.growth))return null;
   const readIdentity=async db=>{try{const identity=await nativeIdentity(db);return live()&&identity&&digest(identity)===digest(identityPin)&&same6(identity.scope,consent.scope)&&identity.program_fact_id===consent.scope.program_fact_id&&identity.region==='CA-MB'&&identity.crop_code==='CORN'&&identity.product_type==='GRAIN_MAIZE'&&identity.cultivar_id===rawModel.a.cultivar_id&&identity.boundary_sha256===rawModel.a.boundary_sha256?identity:null;}catch{return null;}};
   const chronology=async(db,{native,identity})=>{
    if(!native?.prior_operations_verified||!live()||!identity)return null;
    const readSettlement=tx=>readRegisteredAOriginFromNativeV1(tx,{native,consent,grantCurrent:live,clock}),settlement=await readSettlement(db);
    if(!settlement)return null;
    return readRegisteredASettledHarvestTimelineV1(db,{settlement,consent,identity,grantCurrent:live,readCurrentSettlement:readSettlement,readCurrentSettledThermalHistory:(tx,request)=>tx===readerPool?settledThermalSource.readCurrentSettledThermalHistory():settledThermalSource.readCurrentSettledThermalHistory(tx,request),assertCurrentSettledThermalHistory:h=>settledThermalSource.assertCurrentSettledThermalHistory(h),clock});
   };
   const binding=(ids,tx)=>installation.readDeviceBindings(ids,tx===readerPool?undefined:tx),raw=createManagerLocalAIndependentHarvestRawSourceV1({readerPool,writerPool,consent,current:live,readRawAdmission,readSourceOriginal,readDeviceBindings:binding,clock});
   if(!raw)return null;
   let p;
   try{p=await prepareManagerLocalSettledAHarvestProviderV1({readerPool,writerPool,consent,current:live,clock,readCurrentIdentity:readIdentity,readSettledHarvestOrigin:chronology,readIndependentAImmaturity:freshThermalSnapshot=>readRegisteredAIndependentImmaturityV1({consent,identity:identityPin,rawProof,settledThermalSource,current:live,freshThermalSnapshot,clock}),readCurrentIndependentSource:raw.readCurrentIndependentSource,assertIndependentSourceCurrent:raw.assertIndependentSourceCurrent,readIndependentSourceOriginal:raw.readIndependentSourceOriginal,readDeviceBindings:binding,readRetainedOriginals,readCurrentCompositeResourceSnapshot:context.readCurrentCompositeResourceSnapshot,assertCompleteCurrentScope:context.assertCompleteCurrentScope,worldSource:{readWorldAdmission,readSourceOriginal,emitStorageObservation:raw.emitStorageObservation,retainStorageObservation:raw.retainStorageObservation}});}catch{raw.close();return null;}
   let last=null,closed=false,busy=false;
   return {...registrationFlags,kind:'HARVEST',status:'PREPARED_READER_ONLY',scope:consent.scope,approval_ref:consent.approval_ref,current:()=>!closed&&live(),planning:p.planning,harvestModel:p.harvestModel,
    async refresh(freshThermalSnapshot){if(closed||busy||!live())return null;busy=true;try{
     if(await serviceCurrent?.()!==true)return null;
     if(!last&&await deferRegisteredAImmatureHarvestRefreshV1({db:readerPool,consent,current:()=>!closed&&!last&&live(),
      readIndependentImmaturity:async()=>!!await readIdentity(readerPool)&&await p.harvestModel.readCurrentQualificationBlockedByImmaturity(consent.scope,consent.scope.program_fact_id,freshThermalSnapshot)}))return null;
     const native=await readSettledSowingOrigin(),identity=await readIdentity(readerPool),ch=await chronology(readerPool,{native,identity});if(!ch)return null;
     const e=await raw.publish(ch,identity);if(e)last=e.events.at(-1)?.primary_raw_fact_id??null;
     const next=await p.refresh();if(next?.source_event_ref)last=next.source_event_ref;return last;
    }catch{return null;}finally{busy=false;}},
    latestObservationRef:()=>!closed&&live()?last:null,readCurrentModeledCropEndpoint:(tx,x)=>!closed&&live()?p.readCurrentModeledCropEndpoint?.(tx,x)??null:null,
    // Independent partition footprint is occupancy/identity only. A young
    // crop may have no current harvest candidate and no recoverable stock.
    // Do not infer capacity, an operation or a source stage from the binding.
    async readCurrentResourcePartition(tx){
     try{
      if(closed||!live()||tx===readerPool)return null;
      const db=tx??readerPool,identity=await readIdentity(db);
      if(!identity||!rawProof.current()||!worldProof.current())return null;
      const rm=rawModel,wm=worldModel;
      const rs=['kernel','phenology','access','weather','equipment'],ids=rs.map(role=>rm.a.devices[role]),bindings=await binding(ids,tx);
      if(!Array.isArray(bindings)||bindings.length!==5||new Set(bindings.map(b=>b.device_id)).size!==5)return null;
      const device_bindings=rs.map(role=>{const d=rm.a.devices[role],b=bindings.find(x=>x.device_id===d);return b&&b.role===(role==='phenology'?'HARVEST_PHENOLOGY_A':roleNames[role])&&whole(b.field_bound_ts_ms)&&b.field_bound_ts_ms<=clock()&&whole(b.admitted_since_ms)&&isHash(b.native_binding_sha256)?{device_id:d,bound_at_ms:b.field_bound_ts_ms}:null;});
      const valid_until_ms=Math.min(consent.valid_until_ms,rm.a.valid_until_ms,wm.a.valid_until_ms);
      if(device_bindings.some(b=>!b)||clock()>=valid_until_ms||!live()||digest(await binding(ids,tx))!==digest(bindings)||!rawProof.current()||!worldProof.current())return null;
      return {harvest:{resource_ref:wm.m.world_ref,world_ref:wm.m.world_ref,device_bindings},valid_until_ms};
     }catch{return null;}
    },
    async close(){closed=true;while(busy)await new Promise(ok=>setTimeout(ok,20));await p.close();raw.close();}
   };
  }
 });
}
