// One ordinary manager session/Plan, with a passive independent SQL observer.
// No background manager login, external source controls, retry, claim or edit.
import assert from 'node:assert/strict';import {writeFile} from 'node:fs/promises';import {Pool} from 'pg';import {digest} from '../../src/domain/field/soil_csv_p2_v1.ts';import {semanticHashV1} from '../../src/domain/twin_runtime/canonical_json_v1.ts';import {recordedOperations,summarizeOperatingYearsV1} from '../../src/domain/program/manager_operating_summary_v1.ts';
import {projectCoupledWorkPreclaimDiagnosticV1} from '../../src/services/manager_simulated_measure_receipt_v1.ts';
import {observedPostSettlementProgressV1} from './manager_registered_a_post_settlement_observer_v1.mjs';
const modelSource='fop/autonomous/product-model/test-only/v1',consentSource='fop/autonomous/product-consent/test-only/v1';
const event=r=>r?.record_json?.payload?.body?.event,payload=r=>r?.record_json?.payload;
const noActual=r=>r?.physical_execution===false&&r?.test_only===true;
const at=x=>new Date(x).getTime();
const eqHash=x=>!!x&&(()=>{const {content_sha256,...body}=x;return /^[a-f0-9]{64}$/.test(content_sha256)&&digest(body)===content_sha256;})();
const ref=r=>({fact_id:r.fact_id,source:r.source,occurred_at:new Date(r.occurred_at).toISOString(),content_sha256:payload(r)?.content_sha256??null});
// Independent actual read of only the original exact plan's durable CONSENT
// records. A HTTP rejection or lost response is not proof of zero consents.
// Caller holds the original dedicated read-only observer; malformed scope or
// body hashes stay unknown instead of silently dropping records.
export async function readObservedScopedDurableAuthorizationV1(db,{program,owner_ref,expected_actor_id}){
 const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'];
 try{
  const scope=Object.fromEntries(keys.map(k=>[k,k==='program_fact_id'?program?.fact_id:program?.payload?.[k]]));
  if(!keys.every(k=>typeof scope[k]==='string'&&scope[k].length>0)||typeof owner_ref!=='string'||typeof expected_actor_id!=='string'||!expected_actor_id)return null;
  const rows=(await db.query("SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE source=$1 AND "+keys.map((k,i)=>"record_json#>>'{payload,"+k+"}'=$"+(i+2)).join(' AND ')+ " ORDER BY occurred_at,fact_id",[consentSource,...keys.map(k=>scope[k])])).rows;
  const refs=[];
  for(const row of rows){const p=row.record_json?.payload,b=p?.body,c=b?.consent;
   if(row.source!==consentSource||row.record_json?.type!=='fop_autonomous_product_consent_test_only_v1'||!['CONSENT','TERMINAL'].includes(p?.event)||b?.event!==p.event||b.event==='CONSENT'&&b.reason!==null||!c||digest(c.scope)!==digest(scope)||!keys.every(k=>p[k]===scope[k])||c.actor_id!==expected_actor_id||c.owner_ref!==owner_ref||typeof c.approval_ref!=='string'||p.approval_ref!==c.approval_ref||p.body_sha256!==digest(b)||row.fact_id!=='fop_product_trial_'+digest([c.scope,c.approval_ref,b.event])||c.test_only!==true||c.production_hold!==true||c.physical_execution!==false||!Number.isSafeInteger(c.created_at_ms)||!Number.isFinite(at(row.occurred_at))||at(row.occurred_at)<c.created_at_ms)return null;
   if(b.event==='CONSENT')refs.push({fact_id:row.fact_id,body_sha256:p.body_sha256,occurred_at:new Date(row.occurred_at).toISOString()});
  }
  if(new Set(refs.map(x=>x.fact_id)).size!==refs.length)return null;
  return {status:'OBSERVED_EXACT_SCOPED_DURABLE_CONSENT_READ_ONLY',observed_at_ms:Date.now(),durable_authorization_count:refs.length,consent_fact_refs:refs};
 }catch{return null;}
}
// The independent preseason window is immutable for this fixture. Do not wait
// for the rest of the four-hour grant when this mandatory work is impossible.
export function expiredUnclaimedMandatoryBandV1(originalBand,owner,counts,wallNow){
 const deadline=originalBand?.field_access?.window?.end_ms;
 return originalBand?.schema==='geox.local-owner-manitoba-spring-band-sources.v1'&&originalBand?.status==='ACTIVE'&&originalBand?.test_only===true&&originalBand?.production_hold===true&&originalBand?.physical_execution===false&&originalBand?.workspace_approval_ref===owner?.approval_ref&&originalBand?.model_work_approval_ref===owner?.modeled_work?.generic_spring_band_n_approval_ref&&Number.isSafeInteger(deadline)&&Number.isSafeInteger(originalBand.valid_until_ms)&&deadline<=originalBand.valid_until_ms&&Number.isSafeInteger(wallNow)&&wallNow>=deadline&&(counts?.WORK_CLAIM??0)===0&&(counts?.WORK_RECEIPT??0)===0&&Number.isSafeInteger(counts?.CHECKPOINT)&&counts.CHECKPOINT>0;
}
// This stops only a known incomplete original isolated case. It neither
// changes the approved coupled window nor treats a pending claim as failure.
function immutableMandatoryCoupledWindowV1(originalCoupled,owner){
 const w=originalCoupled?.synchronized_model?.window,field=originalCoupled?.current_field?.window;
 return originalCoupled?.schema==='geox.local-owner-manitoba-coupled-sowing-model-sources.v1'&&originalCoupled?.status==='ACTIVE'&&originalCoupled?.test_only===true&&originalCoupled?.production_hold===true&&originalCoupled?.physical_execution===false&&originalCoupled?.action_authority===false&&originalCoupled?.workspace_approval_ref===owner?.approval_ref&&originalCoupled?.model_work_approval_ref===owner?.modeled_work?.generic_joint_side_band_p_approval_ref&&Number.isSafeInteger(w?.start_ms)&&Number.isSafeInteger(w?.end_ms)&&w.start_ms<w.end_ms&&Number.isSafeInteger(field?.start_ms)&&Number.isSafeInteger(field?.end_ms)&&w.start_ms>=field.start_ms&&w.end_ms<=field.end_ms&&Number.isSafeInteger(originalCoupled.valid_until_ms)&&w.end_ms<=originalCoupled.valid_until_ms?w:null;
}
export function expiredUnclaimedMandatoryCoupledV1(originalCoupled,owner,counts,wallNow){
 const w=immutableMandatoryCoupledWindowV1(originalCoupled,owner);
 return !!w&&Number.isSafeInteger(wallNow)&&wallNow>=w.end_ms&&counts?.WORK_CLAIM===1&&counts?.WORK_RECEIPT===1&&Number.isSafeInteger(counts?.CHECKPOINT)&&counts.CHECKPOINT>0;
}
// A durably claimed but unsettled operation is UNKNOWN, never a failed
// physical work, and must not be retried. In the disposable TEST_ONLY
// evidence runner only, two independently read identical journal snapshots
// after the exact immutable prepared-work deadline expires establish that this run is
// incomplete. Preserve the original claim and all raw fact counts; avoid
// waiting the remaining hours to fail the unchanged acceptance assertion.
const pendingCoupledObservationGapMs=60000;
export function expiredPendingMandatoryCoupledObservationV1(originalCoupled,owner,program,counts,rows,wallNow,previous=null){
 const originalWindow=immutableMandatoryCoupledWindowV1(originalCoupled,owner);
 if(counts?.WORK_CLAIM!==2||counts?.WORK_RECEIPT!==1||!originalWindow||!Number.isSafeInteger(wallNow)||!Number.isSafeInteger(counts?.CHECKPOINT)||counts.CHECKPOINT<=0)return null;
 const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'],scope=Object.fromEntries(keys.map(k=>[k,k==='program_fact_id'?program?.fact_id:program?.payload?.[k]]));
 if(!keys.every(k=>typeof scope[k]==='string'&&scope[k])||!Array.isArray(rows)||rows.length!==3)return null;
 const decoded=[];
 for(const row of rows){
  const p=payload(row),b=p?.body,e=b?.event,w=e?.kind==='WORK_CLAIM'?e.prepared:e?.kind==='WORK_RECEIPT'?e.receipt?.prepared:null;
  if(row.source!==modelSource||row.record_json?.type!=='fop_autonomous_product_model_test_only_v1'||!w||!keys.every(k=>scope[k]===p[k]&&scope[k]===b?.scope?.[k])||!keys.slice(0,6).every(k=>scope[k]===w.scope?.[k])||w.program_fact_id!==scope.program_fact_id||b.test_only!==true||b.action_authority!==false||b.physical_execution!==false||p.body_sha256!==digest(b)||typeof b.approval_ref!=='string'||!b.approval_ref||p.approval_ref!==b.approval_ref||w.approval_ref!==b.approval_ref||p.kind!==e.kind||typeof w.receipt_id!=='string'||!w.receipt_id||row.fact_id!=='fop_product_model_'+digest([keys.map(k=>scope[k]),b.approval_ref,e.kind,w.receipt_id])||!Number.isFinite(at(row.occurred_at))||at(row.occurred_at)>wallNow)return null;
  const {receipt_id,input_sha256,...prepared}=w;
  if(input_sha256!==digest(prepared)||w.test_only!==true||w.production_hold!==true||w.physical_execution!==false||w.action_authority!==false)return null;
  decoded.push({row,w,e,approval:b.approval_ref});
 }
 const claims=decoded.filter(z=>z.e.kind==='WORK_CLAIM'),receipts=decoded.filter(z=>z.e.kind==='WORK_RECEIPT');
 const n=claims.find(z=>z.w.candidate_id==='N_BASE_REFERENCE'),pending=claims.find(z=>z.w.candidate_id==='SOWING_REFERENCE'),r=receipts[0],q=pending?.w?.joint_side_band_p?.qualification;
 if(claims.length!==2||receipts.length!==1||!n||!pending||!q||q.model_joint_side_band_p_approval_ref!==originalCoupled.model_work_approval_ref||n.approval!==pending.approval||r.approval!==pending.approval||n.w.receipt_id===pending.w.receipt_id||digest(r.w)!==digest(n.w)||r.e.receipt?.receipt_id!==r.w.receipt_id||r.e.receipt?.input_sha256!==r.w.input_sha256||!pending.w.model_sowing_proof||!Number.isSafeInteger(pending.w.valid_until_ms)||pending.w.valid_until_ms>originalWindow.end_ms||pending.w.valid_until_ms<=originalWindow.start_ms||!Number.isSafeInteger(pending.w.prepared_at_ms)||pending.w.prepared_at_ms<originalWindow.start_ms||pending.w.prepared_at_ms>at(pending.row.occurred_at)||at(pending.row.occurred_at)>=pending.w.valid_until_ms||wallNow<pending.w.valid_until_ms)return null;
 const signature=digest(decoded.map(z=>[z.row.fact_id,payload(z.row).body_sha256]).sort((a,b)=>a[0].localeCompare(b[0])));
 const first=previous?.signature===signature&&Number.isSafeInteger(previous.first_observed_at_ms)&&previous.first_observed_at_ms<=wallNow?previous.first_observed_at_ms:wallNow;
 return {signature,first_observed_at_ms:first,observed_at_ms:wallNow,window_end_ms:originalCoupled.synchronized_model.window.end_ms,prepared_valid_until_ms:pending.w.valid_until_ms,independent_pending_work_outcome_unknown:true,test_incomplete:wallNow-first>=pendingCoupledObservationGapMs};
}
// Child stdout is captured by the test, not emitted in the Actions log.
// Retain only typed diagnostic enums, numbers, booleans and window endpoints.
const pairedReceiptHoldReasons=new Set(['PREPARED_INPUT_OR_CONSENT_CHANGED','SIMULATED_BINDING_CHANGED','DEVICE_FIELD_BINDING_CHANGED','SCOPED_SIMULATED_RECEIPT_MISSING_OR_MISMATCH','SIMULATED_RECEIPT_SCOPE_CHANGED','MODELED_SOWING_INDEPENDENT_RUN_NOT_VERIFIED','MODELED_JOINT_SIDE_BAND_P_RUN_NOT_VERIFIED','MODELED_JOINT_SIDE_BAND_P_PAIR_NOT_VERIFIED','MODELED_SOWING_SOURCE_OR_PREREQUISITE_NOT_CURRENT','SIMULATED_WORK_RECEIPT_SOURCE_OR_AUTHORITY_CHANGED','PRODUCT_WORK_RECEIPT_INVALID','PRODUCT_WORK_CLAIM_MISMATCH','PRODUCT_GENERIC_SOWING_RUN_OR_SOURCE_CHANGED','PRODUCT_GENERIC_SOWING_WINDOW_EXPIRED','MODEL_WORK_RECEIPT_JOURNAL_FAULT','NATIVE_CHECKPOINT_INTEGRITY']);
// Existing stderr uses console.error(marker,candidate,reason,{timings}).
// Recognize only its exact multi-line Node inspect layout and bounded known
// reasons; never return unrelated text, arbitrary keys, or source identities.
export function observedCoupledReceiptHoldDiagnosticsV1(log){
 const out=[],re=/^LOCAL_MODELED_WORK_RECEIPT_(HOLD|JOURNAL_HOLD) SOWING_REFERENCE ([A-Z][A-Z0-9_]{0,127}) \{\s*(?:(?:emit_elapsed_ms: (-?\d+),\s*verify_elapsed_ms: (-?\d+),)|(?:finish_elapsed_ms: (-?\d+),))\s*remaining_ms: (\d+),\s*claim_pending: true\s*\}\s*$/gm;
 for(const m of String(log??'').matchAll(re)){
  const journal=m[1]==='JOURNAL_HOLD',reason=m[2];
  if(!pairedReceiptHoldReasons.has(reason)||journal!==!!m[5])continue;
  const elapsed=journal?{finish_elapsed_ms:Number(m[5])}:{emit_elapsed_ms:Number(m[3]),verify_elapsed_ms:Number(m[4])},remaining_ms=Number(m[6]);
  if([...Object.values(elapsed),remaining_ms].some(n=>!Number.isSafeInteger(n)||n<0))continue;
  out.push({marker:journal?'LOCAL_MODELED_WORK_RECEIPT_JOURNAL_HOLD':'LOCAL_MODELED_WORK_RECEIPT_HOLD',candidate_id:'SOWING_REFERENCE',reason,...elapsed,remaining_ms,claim_pending:true,diagnostic_only:true,independent_claim_or_outcome_proof:false});
 }
 return out;
}
// The child's exact rejection class is diagnostic, never sufficient evidence
// that a pending operation may be retried or that acceptance has completed.
const sowingVerifyRejectStages=new Set(['SOURCE_OR_WINDOW','SOURCE_RETAINED','RUN_PROVIDER','RUN_INTEGRITY','RUN_RETAINED','GRANT','WINDOW']);
export function observedSowingVerifyRejectDiagnosticsV1(log){
 const out=[];
 for(const line of String(log??'').split('\n')){
  const prefix='LOCAL_MODELED_SOWING_VERIFY_REJECTED ';if(!line.startsWith(prefix))continue;
  try{const q=JSON.parse(line.slice(prefix.length));
   if(!sowingVerifyRejectStages.has(q?.stage)||q.test_only!==true||q.claim_pending!==true||![q.run_read_elapsed_ms,q.remaining_ms].every(v=>Number.isSafeInteger(v)&&v>=0))continue;
   out.push({stage:q.stage,run_read_elapsed_ms:q.run_read_elapsed_ms,remaining_ms:q.remaining_ms,claim_pending:true,test_only:true,diagnostic_only:true,independent_claim_or_outcome_proof:false});
  }catch{/* unknown */}
 }
 return out;
}
const coupledPrepareStageKeys=['initial_guard_ms','resource_ms','seed_native_ms','sowing_provider_ms','retained_proof_ms','p_native_ms','final_pair_ms','final_budget_grant_ms','final_projection_ms'];
function safeCoupledPrepareTimingV1(x){
 if(!x||typeof x!=='object'||Array.isArray(x)||!coupledPrepareStageKeys.includes(x.last_stage))return null;
 const last=coupledPrepareStageKeys.indexOf(x.last_stage),keys=coupledPrepareStageKeys.slice(0,last+1);if(keys.some(k=>!Number.isSafeInteger(x[k])||x[k]<0)||coupledPrepareStageKeys.slice(last+1).some(k=>x[k]!==undefined))return null;
 return {...Object.fromEntries(keys.map(k=>[k,x[k]])),last_stage:x.last_stage};
}
// Qualification timing is a diagnostic, not current permission or evidence.
// Strictly project its bounded numbers/flags; never generic-pick strings.
function safeEngineeringQualificationTimingV1(x){
 const fields=['pre_consent_ms','pre_origin_ms','provider_ms','post_consent_ms','post_origin_ms'];
 // Accept older rows unchanged. Never copy unvalidated provider data.
 if(x&&Object.hasOwn(x,'immaturity_ms'))fields.push('immaturity_ms');
 const ms=v=>Number.isSafeInteger(v)&&v>=0&&v<=86400000;
 if(!x||typeof x!=='object'||Array.isArray(x)||x.test_only!==true||x.diagnostic_only!==true||x.action_authority!==false||x.independent_work_outcome_proof!==false||!ms(x.elapsed_ms)||!fields.every(k=>x[k]===null||ms(x[k]))||!(x.provider_row_count===null||Number.isSafeInteger(x.provider_row_count)&&x.provider_row_count>=0&&x.provider_row_count<=32))return null;
 return {elapsed_ms:x.elapsed_ms,...Object.fromEntries(fields.map(k=>[k,x[k]])),provider_row_count:x.provider_row_count,test_only:true,diagnostic_only:true,action_authority:false,independent_work_outcome_proof:false};
}
export function sanitizedFullSeasonDiagnosticsV1(log){
 const allow=new Set(['LOCAL_AUTONOMOUS_HOST_CURRENT_DENIED','LOCAL_AUTONOMOUS_CURRENT_WORK_REFERENCES','LOCAL_AUTONOMOUS_CANDIDATE_PRECONDITION_HOLD','LOCAL_GENERIC_SPRING_BAND_N_HOLD','LOCAL_AUTONOMOUS_NATIVE_PLAN_TIMING','LOCAL_AUTONOMOUS_ENGINEERING_QUALIFICATION_TIMING','LOCAL_AUTONOMOUS_SCHEDULER_READ_TIMING','D27_COMBINED_GRANT_CURRENT_HOLD','LOCAL_AUTONOMOUS_WORK_SCHEDULING','LOCAL_AUTONOMOUS_SCHEDULER_CURRENT_STATE_HOLD','WORK_SCHEDULING','SCHEDULER_CURRENT_STATE_HOLD','LOCAL_COUPLED_N_SETTLEMENT_HOLD','LOCAL_COUPLED_N_SETTLEMENT_RETAINED','LOCAL_JOINT_P_INITIALIZATION_HOLD','LOCAL_JOINT_P_INITIALIZATION_RETAINED','LOCAL_COUPLED_SOWING_RELEASE_HOLD','LOCAL_COUPLED_WORK_REPREPARE','LOCAL_COUPLED_WORK_PRECLAIM','LOCAL_SOWING_NOTIFICATION_TIMING','REGIONAL_COUPLED_CURRENT_SOURCE_RETAINED']);
 const enumKeys=['aggregate_state','aggregate_reason','plan_status','resource_status','candidate_id','kind','status','reason','category','claim_state','phase','stage'];
 const numericKeys=['checkpoint_revision','revision','checked_at_ms','next_check_at_ms','remaining_ms','elapsed_ms','engineering_ms','exhaustion_ms','resource_ms','candidate_count','start_ms','end_ms','minimum_execution_budget_ms'];
 const boolKeys=['science_ready_wake','engineering_reference_present','spring_band_model_reference_present','coupled_reference_present','future_sowing_forecast_present','settled_reference','source_event_present','current','test_only','action_authority','physical_execution','claim_pending'];
 const pick=x=>{if(!x||typeof x!=='object'||Array.isArray(x))return{};const y={};for(const k of enumKeys)if(typeof x[k]==='string'&&/^[A-Z][A-Z0-9_]{0,127}$/.test(x[k]))y[k]=x[k];for(const k of numericKeys)if(Number.isSafeInteger(x[k]))y[k]=x[k];for(const k of boolKeys)if(typeof x[k]==='boolean')y[k]=x[k];if(x.reference_window&&typeof x.reference_window==='object')y.reference_window=Object.fromEntries(['start_ms','end_ms'].filter(k=>Number.isSafeInteger(x.reference_window[k])).map(k=>[k,x.reference_window[k]]));return y;};
 const entries=[],notificationEntries=[],retainedSourceEntries=[],engineeringQualificationEntries=[];for(const line of String(log??'').split('\n')){const i=line.indexOf(' ');if(i<1)continue;const marker=line.slice(0,i);if(!allow.has(marker))continue;try{const x=JSON.parse(line.slice(i+1));if(marker==='LOCAL_AUTONOMOUS_HOST_CURRENT_DENIED'){const reasons=['LOCAL_POLICY_OR_STATE_NOT_CURRENT','ORIGINAL_CONSENT_WINDOW_ENDED','ORIGINAL_HOST_EPOCH_UNAVAILABLE','DURABLE_LATEST_CONSENT_NOT_CURRENT','ORIGINAL_HOST_EPOCH_RENEWAL_REJECTED','HOST_OWNER_NOT_CURRENT_BEFORE_READ','HOST_OWNER_NOT_CURRENT_AFTER_READ','HOST_EPOCH_MISSING','HOST_EPOCH_REPLACED','HOST_CLOCK_INVALID','HOST_CLOCK_BEFORE_RENEWAL','HOST_LEASE_ELAPSED','HOST_LOCAL_STATE_CHANGED_AFTER_RENEWAL','READ_ONLY_CURRENT_NOT_ESTABLISHED','PRODUCT_DURABLE_CONSENT_NOT_CURRENT','PRODUCT_HOST_EPOCH_NOT_CURRENT','PRODUCT_HOST_EPOCH_EXPIRED_DURING_RENEWAL','PRODUCT_HOST_EPOCH_OWNER_REVOKED','PRODUCT_HOST_EPOCH_FIELD_LOCK','PRODUCT_HOST_EPOCH_SEQUENCE','PRODUCT_HOST_EPOCH_INTEGRITY','PRODUCT_HOST_EPOCH_CAS','PRODUCT_FIELD_WRITE_TURN_REENTRANT','PRODUCT_TRIAL_JOURNAL_INVALID','FIELD_LOCK_TIMEOUT','DATABASE_QUERY_CANCELLED','CURRENT_AUTHORITY_READ_UNAVAILABLE'];if(x?.test_only===true&&x.action_authority===false&&x.physical_execution===false&&['HOST_RENEWAL','READ_ONLY_CURRENT'].includes(x.phase)&&reasons.includes(x.reason)&&Number.isSafeInteger(x.checked_at_ms)&&Number.isSafeInteger(x.remaining_ms)&&x.remaining_ms>=0)entries.push({marker,phase:x.phase,reason:x.reason,checked_at_ms:x.checked_at_ms,remaining_ms:x.remaining_ms,test_only:true,action_authority:false,physical_execution:false,diagnostic_only:true,independent_claim_or_outcome_proof:false});continue;}if(marker==='LOCAL_AUTONOMOUS_ENGINEERING_QUALIFICATION_TIMING'){const v=safeEngineeringQualificationTimingV1(x);if(v)engineeringQualificationEntries.push({marker,...v});continue;}if(marker==='LOCAL_SOWING_NOTIFICATION_TIMING'){const fields=['checked_at_ms','elapsed_ms','seed_ms','band_ms','p_ms'],flags=['source_event_present','current','source_changed','eligible_notification','seed_resource_present','band_resource_present','p_resource_present'];if(x.test_only===true&&x.action_authority===false&&x.diagnostic_only===true&&x.independent_claim_or_outcome_proof===false&&fields.every(k=>Number.isSafeInteger(x[k])&&x[k]>=0)&&flags.every(k=>typeof x[k]==='boolean'))notificationEntries.push({marker,...Object.fromEntries([...fields,...flags].map(k=>[k,x[k]])),test_only:true,action_authority:false,diagnostic_only:true,independent_claim_or_outcome_proof:false});continue;}if(marker==='REGIONAL_COUPLED_CURRENT_SOURCE_RETAINED'){const retained=typeof x.actual_retained_at==='string'?Date.parse(x.actual_retained_at):NaN;if(x.test_only===true&&x.action_authority===false&&[0,1].includes(x.index)&&Number.isSafeInteger(x.actual_observed_at_ms)&&Number.isSafeInteger(retained)&&retained>=x.actual_observed_at_ms)retainedSourceEntries.push({marker,index:x.index,actual_observed_at_ms:x.actual_observed_at_ms,actual_retained_at_ms:retained,test_only:true,action_authority:false,diagnostic_only:true,independent_claim_or_outcome_proof:false});continue;}if(marker==='LOCAL_COUPLED_WORK_PRECLAIM'){const safe=x?.test_only===true&&x?.action_authority===false?projectCoupledWorkPreclaimDiagnosticV1(x):null;if(safe&&safe.claim_state===x.claim_state)entries.push({marker,...safe});continue;}const planTiming=marker==='LOCAL_AUTONOMOUS_NATIVE_PLAN_TIMING'&&x?.test_only===true?Object.fromEntries([...['post_resource_grant_settled_ms','n_qualification_gate_ms','coupled_release_ms','retained_checkpoint_ms','final_projection_ms','work_observer_ms'].filter(k=>Number.isSafeInteger(x[k])&&x[k]>=0).map(k=>[k,x[k]]),...['n_qualification_attempted','coupled_release_attempted','retained_checkpoint_attempted'].filter(k=>typeof x[k]==='boolean').map(k=>[k,x[k]])]):{};const reprepareTiming=marker==='LOCAL_COUPLED_WORK_REPREPARE'&&x?.test_only===true&&x?.action_authority===false?safeCoupledPrepareTimingV1(x.prepare_timing):null;entries.push({marker,...pick(x),...planTiming,...(reprepareTiming?{prepare_timing:reprepareTiming}:{}),...(Array.isArray(x.candidates)?{candidates:x.candidates.slice(0,20).map(pick)}:{})});}catch{/* never echo arbitrary text */}}
 return {observed_entries:entries.length,entries:entries.length<=600?entries:[...entries.slice(0,300),...entries.slice(-300)],engineering_qualification_timing:{observed_entries:engineeringQualificationEntries.length,entries:engineeringQualificationEntries.length<=300?engineeringQualificationEntries:[...engineeringQualificationEntries.slice(0,150),...engineeringQualificationEntries.slice(-150)]},notification_timing:{observed_entries:notificationEntries.length,entries:notificationEntries.length<=300?notificationEntries:[...notificationEntries.slice(0,150),...notificationEntries.slice(-150)]},retained_source_timing:{observed_entries:retainedSourceEntries.length,entries:retainedSourceEntries.length<=20?retainedSourceEntries:[...retainedSourceEntries.slice(0,10),...retainedSourceEntries.slice(-10)]}};
}
// Read only the independent seeded run markers for the exact original plan.
// This is presence/count evidence, not validation of the markers or proof of
// motion, receipt, settlement, authority, or permission to retry. A failed
// read is UNKNOWN, never a fabricated zero. No additional product calls.
export async function observedPendingSowingRunCountsV1(db,program,progress){
 if(progress?.counts?.WORK_CLAIM!==2||progress?.counts?.WORK_RECEIPT!==1)return null;
 const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'];
 const scope=keys.map(k=>program?.payload?.[k]);
 if(scope.some(v=>typeof v!=='string'||!v)||typeof program?.fact_id!=='string'||!program.fact_id)return null;
 const types=['modeled_sowing_run_started_v1','modeled_sowing_run_proof_v1'];
 try{
  const r=await db.query("SELECT record_json->>'type' AS type,count(*)::int AS n FROM public.facts WHERE source=$1 AND record_json->>'type'=ANY($2::text[]) AND "+keys.map((k,i)=>"record_json#>>'{payload,scope,"+k+"}'=$"+(i+3)).join(' AND ')+" AND COALESCE(record_json#>>'{payload,scope,program_fact_id}',record_json#>>'{payload,program_fact_id}')=$9 GROUP BY 1",['test-only/independent-modeled-sowing-run/v1',types,...scope,program.fact_id]);
  const rows=r.rows;if(!Array.isArray(rows)||rows.length>types.length||rows.some(x=>!types.includes(x.type)||!Number.isSafeInteger(x.n)||x.n<1)||new Set(rows.map(x=>x.type)).size!==rows.length)return null;
  return {test_only:true,production_hold:true,physical_execution:false,read_only:true,source_presence_only:true,independent_work_outcome_proof:false,observed_at_ms:Date.now(),start_fence_count:rows.find(x=>x.type===types[0])?.n??0,run_proof_count:rows.find(x=>x.type===types[1])?.n??0};
 }catch{return null;}
}
// Exact enums from the original reference loop / season plan, never arbitrary
// enum-shaped text. A field being present is NOT proof of its validity,
// currency, a released operation or independently verified P qualification.
const checkpointStates=new Set(['WAIT','REVIEW_REQUIRED','AWAITING_AUTHORIZATION','STOPPED']);
const checkpointReasons=new Set(['PROGRAM_NOT_OPEN','PUBLIC_ENVIRONMENT_REFERENCE_ONLY_RECHECK','PUBLIC_ENVIRONMENT_UNAVAILABLE_RECHECK','CURRENT_SCIENCE_UNAVAILABLE','AMBIGUOUS_IRRIGATION_REFERENCE','BELOW_REFERENCE_THRESHOLD_RECHECK','NO_APPLICABLE_CURRENT_IRRIGATION_REFERENCE','IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED','REQUIRES_VERIFIED_RESOURCE_AND_EXECUTION_AUTHORITY','HARVEST_MODEL_REFERENCE_NOT_CURRENT_RECHECK','HARVEST_MODEL_STOCK_EXHAUSTED_RECHECK_ROUTE','HARVEST_MODEL_CURRENT_WINDOW_OR_RESOURCE_NOT_ESTABLISHED','HARVEST_MODEL_CURRENT_REFERENCE_REVIEW','APPROVAL_EXPIRED','CURRENT_PLAN_REFERENCE_UNAVAILABLE','NO_APPLICABLE_CURRENT_REFERENCE_RECHECK','CURRENT_REFERENCE_CANDIDATES_READ_ONLY','CURRENT_REFERENCES_NO_WORK_NEEDED_RECHECK','CURRENT_REFERENCE_WINDOW_NOT_OPEN','CURRENT_REFERENCE_CONDITIONS_UNESTABLISHED','AUTHORITY_REVOKED','SOURCE_OR_CONNECTION_UNAVAILABLE','AUTHORITY_REVOKED_OR_WINDOW_ENDED']);
const checkpointCandidates=new Set(['N_BASE_REFERENCE','P_BASE_REFERENCE','SOWING_REFERENCE','N_TOP_REFERENCE','IRRIGATION_REVIEW','TEST_ONLY_N_TOP_WORK','TEST_ONLY_HARVEST_WORK']);
const planStatuses=new Set(['NO_WORK_NEEDED','AWAIT_QUANTITY','AWAIT_RESOURCE','HOLD_SHORTFALL','HOLD_SHARED_RESOURCE_CONFLICT','AWAIT_SCIENCE_WINDOW','HOLD_RESOURCE_WINDOW','CONDITIONAL_SCHEDULE_REFERENCE']);
const planReasons=new Set(['ZERO_REFERENCE_QUANTITY_NO_WORK','EXACT_SCIENTIFIC_MEASURE_QUANTITY_NOT_ESTABLISHED','CURRENT_SCOPED_RESOURCE_QUANTITY_NOT_ESTABLISHED','SIMULATED_RESOURCE_INSUFFICIENT','SHARED_SIMULATED_RESOURCE_REQUIRES_ALLOCATION','CURRENT_OBSERVED_COUPLED_SOWING_REFERENCE_NOT_EXECUTION','INDEPENDENT_MODEL_SPRING_BAND_N_REFERENCE_NOT_REAL_QUALIFICATION','COUPLED_OPERATION_CAPABILITY_NOT_ESTABLISHED','CURRENT_WORK_DEPENDENCY_NOT_ESTABLISHED','INDEPENDENT_PLACEMENT_WORK_CAPABILITY_NOT_ESTABLISHED','APPLICABLE_WORK_WINDOW_OR_DURATION_NOT_ESTABLISHED','EARLIEST_SUPPORTED_CONDITIONAL_WINDOW_NOT_RESERVATION','INDEPENDENT_FUTURE_SOWING_FORECAST_REFERENCE_ONLY_NOT_EXECUTION','NO_OVERLAP_IN_CURRENT_SCIENCE_AND_SIMULATED_RESOURCE_WINDOW','MODELED_N_TOP_THROUGHPUT_NOT_ESTABLISHED','ENGINEERING_INTERFACE_ONLY_NOT_AGRONOMIC','NO_OVERLAP_IN_CURRENT_ENGINEERING_AND_SIMULATED_RESOURCE_WINDOW','INDEPENDENT_MODELED_HARVEST_STOCK_EXHAUSTED_NOT_AGRONOMIC']);
const enumOrNull=(set,v)=>set.has(v)?v:null;
const boolOrNull=v=>typeof v==='boolean'?v:null;
const referenceFieldPresent=v=>v==null?false:typeof v==='object'&&!Array.isArray(v)?true:null;
export function observedCheckpointReferenceSummaryV1(progress){
 if(!Number.isSafeInteger(progress?.checkpoint_revision)||progress.checkpoint_revision<0)return null;
 const lines=Array.isArray(progress.plan_lines)?progress.plan_lines:null;
 // Unknown/duplicate candidate names must never be echoed or mistaken for
 // a complete enumeration. Keep unknown line state as null, not as HOLD.
 const candidateRows=(lines??[]).filter(l=>checkpointCandidates.has(l?.candidate_id));
 const candidates=candidateRows.filter(l=>candidateRows.filter(a=>a.candidate_id===l.candidate_id).length===1).map(l=>({
  candidate_id:l.candidate_id,status:enumOrNull(planStatuses,l.status),reason:enumOrNull(planReasons,l.reason),
  modeled_spring_band_n_present:l.candidate_id==='N_BASE_REFERENCE'?boolOrNull(l.modeled_spring_band_n_present):null,
  current_coupled_sowing_release_present:l.candidate_id==='SOWING_REFERENCE'?boolOrNull(l.current_coupled_sowing_release_present):null,
  future_sowing_forecast_only_present:l.candidate_id==='SOWING_REFERENCE'?boolOrNull(l.future_sowing_forecast_only_present):null
 }));
 return {reference_only:true,independent_qualification_or_work_outcome_proof:false,state:enumOrNull(checkpointStates,progress.state),reason:enumOrNull(checkpointReasons,progress.reason),plan_lines_observed:lines!==null,all_line_names_supported:lines===null?null:candidates.length===lines.length,independent_joint_p_qualification_observed:null,candidates};
}
// Publish counts and whitelisted checkpoint reference metadata from the
// existing independent persisted reads. No source/receipt/actor/plan or
// approval identity, raw input, credential or extra query. Never acceptance.
export function observedFullSeasonProgressSummaryV1(progress,authorization){
 const countKeys=['CHECKPOINT','WORK_CLAIM','WORK_RECEIPT','CLAIM','RECEIPT','HARVEST_MODEL_CLAIM','HARVEST_MODEL_EFFECT','HARVEST_OBSERVATION'];
 const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
 const source=progress?.counts;
 const counts=Object.fromEntries(countKeys.map(key=>[key,source&&typeof source==='object'&&!Array.isArray(source)?(Object.hasOwn(source,key)?count(source[key]):0):null]));
 return {test_only:true,production_hold:true,physical_execution:false,observed_at_ms:count(progress?.at_ms),checkpoint_revision:count(progress?.checkpoint_revision),counts,durable_authorization_count:count(authorization?.durable_authorization_count),terminal_observed:typeof progress?.terminal_reason==='string'&&progress.terminal_reason.length>0,checkpoint_reference:observedCheckpointReferenceSummaryV1(progress)};
}
// This is a child's typed diagnostic alongside the latest independently read
// counts, not proof of a specific claim, causality, or absent device motion.
// Never use it as a condition for stopping the observer.
const coupledPrepareReasons=new Set([
 'EXACT_PRODUCT_REFERENCE_REQUIRED','INDEPENDENT_WORK_DEPENDENCY_NOT_ESTABLISHED','MEASURE_QUANTITY_OR_RESOURCE_NOT_ESTABLISHED','SCIENTIFIC_TIMING_NOT_CURRENT','CURRENT_COUPLED_REFERENCE_SCOPE_NOT_CURRENT','SCOPED_SIMULATION_CONSENT_OR_BINDING_MISSING','INDEPENDENT_ENGINEERING_QUALIFICATION_NOT_CURRENT','CURRENT_SIMULATED_RESOURCE_NOT_ESTABLISHED','SIMULATED_RESOURCE_SHORTFALL','SIMULATED_DEVICE_WINDOW_NOT_CURRENT','HARVEST_MODEL_REQUIRES_STOCK_TRANSFER_JOURNAL','MODELED_N_TOP_THROUGHPUT_NOT_ESTABLISHED','SIMULATED_SHARED_RESOURCE_CONFLICT','DEVICE_FIELD_BINDING_MISSING','SIMULATED_DEVICE_OR_PRICE_EVIDENCE_MISSING','SIMULATION_INPUT_CHANGED','MODELED_SPRING_BAND_N_SOURCE_NOT_CURRENT','MODELED_SPRING_BAND_N_EXECUTION_BUDGET_NOT_CURRENT','MODELED_SOWING_SOURCE_OR_PREREQUISITE_NOT_CURRENT','MODELED_JOINT_SIDE_BAND_P_SOURCE_NOT_CURRENT','MODELED_JOINT_SIDE_BAND_P_RESOURCE_NOT_CURRENT','MODELED_JOINT_SIDE_BAND_P_BINDING_CHANGED','MODELED_JOINT_SIDE_BAND_P_COST_LIMIT_REACHED','MODELED_SOWING_EXECUTION_BUDGET_NOT_CURRENT'
]);
const coupledChangedFields=new Set(['RECEIPT_ID','BINDING','DEVICE_BOUND_TIME','RESOURCE_SOURCE','CAPABILITY_FACT','PRICE_FACT','VALID_UNTIL','ENGINEERING_QUALIFICATION','SOWING_PROOF','N_BAND_PROOF','JOINT_P_PROOF','QUANTITY','UNIT_PRICE','SCIENCE','PLAN','SCIENCE_WINDOW']);
export function observedCoupledReprepareProgressV1(diagnostics,progress,seen){
 const out=[],summary=observedFullSeasonProgressSummaryV1(progress,null);
 if(!Number.isSafeInteger(summary.observed_at_ms)||summary.counts.CHECKPOINT<=0||Object.values(summary.counts).some(x=>x===null))return out;
 for(const e of diagnostics?.entries??[]){
  if(e?.marker!=='LOCAL_COUPLED_WORK_REPREPARE'||e.test_only!==true||e.action_authority!==false)continue;
  if(!(e.category==='PREPARATION_HOLD'&&coupledPrepareReasons.has(e.reason)||e.reason==='EXACT_PREPARED_CURRENT'&&e.category==='CURRENT'||e.reason==='EXACT_PREPARED_FIELD_CHANGED'&&coupledChangedFields.has(e.category)))continue;
  const keys=['checkpoint_revision','checked_at_ms','remaining_ms','minimum_execution_budget_ms','elapsed_ms'];
  if(!keys.every(k=>Number.isSafeInteger(e[k])&&e[k]>=0)||e.minimum_execution_budget_ms===0||e.checked_at_ms>summary.observed_at_ms)continue;
  const timing=safeCoupledPrepareTimingV1(e.prepare_timing);const entry={reason:e.reason,category:e.category,...Object.fromEntries(keys.map(k=>[k,e[k]])),...(timing?{prepare_timing:timing}:{})},identity=JSON.stringify(entry);
  if(seen.has(identity))continue;
  seen.add(identity);
  out.push({test_only:true,production_hold:true,physical_execution:false,diagnostic_only:true,independent_claim_or_outcome_proof:false,...entry,durable_counts_observed_at_ms:summary.observed_at_ms,durable_counts:summary.counts});
 }
 return out;
}
// Independent observer of the opted-in modeled sale only. The expected
// contract was fixed before host start; storage qty comes from exact retained
// instrument rows, not predicted yield/manager plan. No actual accounting.
export function assertObservedFullAModeledOperatingV1({originalOperating,closure,closureFact,independentRows,consent,stored}){
 const c=originalOperating?.contract,completion=payload(closureFact),op=closure?.modeled_operating_reference;
 assert(c&&originalOperating.approval_ref&&op&&completion&&consent);
 assert.equal(op.status,'MODEL_OPERATING_REFERENCE');assert.equal(op.semantics,'MODELED_RECORDED_LINES_ONLY_NOT_ACTUAL_NOT_NET_PROFIT');assert.deepEqual(op.scope,consent.scope);
 assert.equal(op.completion_sha256,completion.content_sha256);assert.equal(op.modeled_stored_dry_kg,stored);assert.equal(op.modeled_sold_dry_kg,stored);assert.equal(op.modeled_remaining_unsold_kg,0);
 assert.equal(op.actual_revenue,null);assert.equal(op.actual_cost,null);assert.equal(op.current_season_close_authority,false);assert.equal(op.action_authority,false);assert(noActual(op));
 const rows=independentRows.filter(r=>r.source==='test-only/independent-season-operating-voucher/v1');assert.equal(rows.length,1);const row=rows[0],v=payload(row);
 assert.equal(row.record_json.type,'modeled_season_operating_voucher_v1');assert.equal(row.fact_id,op.voucher_fact_id);assert.equal(v.content_sha256,op.voucher_sha256);assert(eqHash(v));assert.match(v.buyer_source_document_sha256,/^[a-f0-9]{64}$/);assert.match(v.source_admission_sha256,/^[a-f0-9]{64}$/);assert.match(v.source_original_sha256,/^[a-f0-9]{64}$/);
 assert.equal(v.approval_ref,originalOperating.approval_ref);assert.equal(v.actor_id,consent.actor_id);assert.equal(v.consent_ref,consent.approval_ref);assert.equal(v.world_ref,completion.world_ref);assert.equal(v.model_completion_sha256,completion.content_sha256);assert.deepEqual(v.scope,consent.scope);assert.equal(v.semantics,'INDEPENDENT_MODELED_OPERATING_VOUCHER_NOT_ACTUAL');assert(noActual(v));assert.equal(v.action_authority,false);assert.equal(at(row.occurred_at),v.observed_at_ms);assert(v.observed_at_ms>=completion.observed_at_ms&&v.observed_at_ms<completion.valid_until_ms&&v.valid_until_ms<=completion.valid_until_ms);
 const parsed=recordedOperations.parse(v.records);assert.equal(parsed.program_id,consent.scope.program_id);assert.equal(parsed.program_fact_id,consent.scope.program_fact_id);assert.deepEqual(parsed.lines.filter(x=>x.kind==='COST'),c.costs);
 const sales=parsed.lines.filter(x=>x.kind==='SALE'),batches=[...completion.batches].sort((a,b)=>a.stored_at_ms-b.stored_at_ms);
 assert.equal(sales.length,batches.length);assert.equal(v.sale_allocations.length,batches.length);let observed=0;
 for(const [i,b] of batches.entries()){
  const storage=independentRows.filter(x=>x.source==='test-only/independent-harvest-route-observation/v1'&&payload(x).kind==='STORAGE_RECEIVED'&&payload(x).batch_ref===b.batch_ref);
  assert.equal(storage.length,1);const sr=storage[0],q=payload(sr);assert(eqHash(q));assert.equal(q.source_original_sha256,v.source_original_sha256);assert.deepEqual(q.scope,consent.scope);assert.equal(q.consent_ref,v.consent_ref);assert.equal(q.world_ref,v.world_ref);assert.equal(sr.fact_id,b.route_source_refs[2]);assert.equal(q.mass_kg,b.dry_mass_kg);assert.equal(q.after_state.stored_dry_kg,q.mass_kg);assert.equal(at(sr.occurred_at),b.stored_at_ms);
  const line=sales[i],a=v.sale_allocations[i];assert.equal(line.source_ref,c.buyer_source_ref);assert.equal(line.line_ref,String(i+1));assert.equal(line.unit,'kg');assert.equal(line.quantity,q.mass_kg);assert.equal(line.amount_minor,q.mass_kg*c.price_minor_per_kg);assert.equal(line.currency,c.currency);assert(line.occurred_on>=c.sale_start_day&&line.occurred_on<=c.sale_end_day);
  assert.deepEqual(a,{source_ref:line.source_ref,line_ref:line.line_ref,batch_ref:b.batch_ref,quantity_kg:q.mass_kg});observed+=q.mass_kg;
 }
 assert.equal(observed,stored);
 const years=summarizeOperatingYearsV1(parsed,null).filter(y=>y.totals.length).map(y=>({year:y.year,totals:y.totals.map(t=>({currency:t.currency,modeled_cost_minor:t.recorded_cost_minor,modeled_sales_minor:t.recorded_sales_minor,modeled_difference_minor:t.recorded_difference_minor}))}));assert.deepEqual(op.years,years);
 return {reference:structuredClone(op),voucher_fact:ref(row),buyer_source_document_sha256:v.buyer_source_document_sha256,source_original_sha256:v.source_original_sha256,source_admission_sha256:v.source_admission_sha256,operating_approval_ref:v.approval_ref,records:parsed,sale_allocations:structuredClone(v.sale_allocations),actual_cost:null,actual_revenue:null,actual_business_complete:false,actual_close_authority:false,test_only:true};
}
// Typed preclaim diagnostic, not an independent claim/readback assertion.
export function observedCoupledPreclaimProgressV1(diagnostics,progress,seen){
 const out=[],summary=observedFullSeasonProgressSummaryV1(progress,null);
 if(!Number.isSafeInteger(summary.observed_at_ms)||summary.counts.CHECKPOINT<=0||Object.values(summary.counts).some(x=>x===null))return out;
 for(const e of diagnostics?.entries??[]){
  if(e?.marker!=='LOCAL_COUPLED_WORK_PRECLAIM'||e.test_only!==true||e.action_authority!==false)continue;
  const typed=projectCoupledWorkPreclaimDiagnosticV1(e);
  if(!typed||e.claim_state!==typed.claim_state||typed.checked_at_ms>summary.observed_at_ms)continue;
  const identity=JSON.stringify(typed);if(seen.has(identity))continue;seen.add(identity);
  out.push({...typed,production_hold:true,physical_execution:false,diagnostic_only:true,independent_claim_or_outcome_proof:false,durable_counts_observed_at_ms:summary.observed_at_ms,durable_counts:summary.counts});
 }
 return out;
}
// The sole adjacent target is independently predeclared, never work-timed.
export function originalAdjacentIrrigationHourV1({template,environment,owner,program}){try{
 const t=template,e=environment,p=program?.payload,start=t.actual_start,until=Date.parse(owner.expires_at),schedule=e.model.publication_schedule;
 if(!eqHash(t)||!eqHash(e)||t.schema!=='geox.independent-full-A-model-setup.v1'||e.schema!=='geox.independent-A-settled-environment-fixture-owner.v1'||e.status!=='ACTIVE'||e.mode!=='TEST_ONLY'||!noActual(t)||!noActual(e)||t.production_hold!==true||e.production_hold!==true||e.action_authority!==false||t.owner_ref!==owner.approval_ref||e.owner_ref!==owner.approval_ref||t.owner_policy_sha256!==digest(owner.modeled_work)||t.valid_until_ms!==until||e.valid_until_ms!==until||!Number.isSafeInteger(start)||start!==t.independent_setup_approved_at_ms||e.approved_at_ms!==start||e.actor_id!==p.revision?.edited_by||!['tenant_id','project_id','group_id','field_id'].every(k=>typeof p[k]==='string'&&p[k]===e.scope[k])||!Object.entries(e.policy_refs).every(([k,v])=>owner.modeled_work[k]===v)||digest(e.model)!==digest(t.environment_model)||digest(e.source_refs)!==digest(t.environment_source_refs)||e.zone_id!==t.zone_id||schedule.semantics!=='INDEPENDENT_PREDECLARED_MODELED_DAY_PUBLICATION_NOT_WORK_TRIGGERED')return null;
 const h=schedule.resume_at_ms-600000;return Number.isSafeInteger(h)&&h===Math.ceil((start+105*60000)/3600000)*3600000&&h>start&&h<until?h:null;
 }catch{return null;}}
const adjacentRootSource='test-only/independent-source-admission/v1';
async function readAdjacentIrrigationSourceV1(db,planId,h){
 const rows=(await db.query("SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'='simulated_environment_source_admission_v1' AND record_json#>>'{payload,scope,program_fact_id}'=$2 AND record_json#>>'{payload,logical_time}'=$3 LIMIT 2",[adjacentRootSource,planId,new Date(h).toISOString()])).rows;
 return rows.length===1?rows[0]:null;
}
async function exactAdjacentRootPairV1(db,r,planId,h,sourceApprovalRef,zoneId){
 const cycle=r.cycle_proof,z=await readAdjacentIrrigationSourceV1(db,planId,h),p=payload(z),{content_sha256,...body}=p??{};
 assert(z&&p&&cycle&&Date.parse(cycle.logical_time)===h&&z.fact_id===cycle.source_ref&&p.scope.program_fact_id===planId&&p.scope.zone_id===zoneId&&p.source_approval_ref===sourceApprovalRef&&['tenant_id','project_id','group_id','field_id','season_id','program_id'].every(k=>p.scope[k]===r.scope[k])&&noActual(p)&&p.production_hold===true&&content_sha256===semanticHashV1(body)&&at(z.occurred_at)===at(p.actual_retained_at)&&at(p.actual_retained_at)<h,'ORIGINAL_H_ROOT_SOURCE_NOT_PRECOMMITTED');
 const obs=p.observation_receipt;assert(obs&&obs.observation_fact_id===cycle.source_event_ref&&at(obs.actual_commit_ack_at)<h&&at(obs.actual_commit_ack_at)>=h-300000,'ORIGINAL_H_RAW_OBSERVATION_ACK_MISSING');
 const stateRows=(await db.query("SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=$1 LIMIT 2",['fact_'+cycle.state_record_ref])).rows;assert.equal(stateRows.length,1);const chain=payload(stateRows[0])?.runtime_chain_id;
 const {PostgresFieldTwinSnapshotRepositoryV1}=await import('../../src/repositories/field_twin_read_model/postgres_field_twin_snapshot_repository_v1.ts'),{readCustomerNativeRuntimeSnapshotV1}=await import('../../src/repositories/field_twin_read_model/postgres_customer_native_runtime_read_repository_v1.ts');
 const scope=Object.fromEntries(['tenant_id','project_id','group_id','field_id','season_id','zone_id'].map(k=>[k,p.scope[k]]));const pair=await new PostgresFieldTwinSnapshotRepositoryV1(db).withReadOnlyRequestSnapshot(scope,ctx=>readCustomerNativeRuntimeSnapshotV1(ctx,chain,{state_record_ref:cycle.state_record_ref,state_record_hash:cycle.state_record_hash,forecast_record_ref:cycle.forecast_record_ref,forecast_record_hash:cycle.forecast_record_hash}));
 assert.equal(pair.status,'TEST_ONLY_NOT_FOR_OPERATIONAL_USE');assert.equal(Date.parse(pair.state_record.logical_time),h);assert.equal(Date.parse(pair.forecast_record.logical_time),h);assert(pair.selected_evidence_refs.includes(z.fact_id)&&pair.selected_evidence_refs.includes(cycle.source_event_ref),'ORIGINAL_H_NATIVE_PAIR_SOURCE_BINDING_REQUIRED');
 return {logical_hour_ms:h,source_fact_id:z.fact_id,source_retained_at_ms:at(p.actual_retained_at),raw_commit_ack_at_ms:at(obs.actual_commit_ack_at),state_record_ref:pair.state_record.object_ref,forecast_record_ref:pair.forecast_record.object_ref,receipt_id:r.receipt_id,test_only:true,physical_execution:false};
}
export async function observeFullRegisteredAModelSeasonV1({connection,privateBytes,owner,initial,p,partial,output,ledger,child,originalBand,originalCoupled,originalOperating,irrigationAdjacent=null,log,mutations,before,open,uri,readSession,expect,delay}){
 const conn=JSON.parse(privateBytes(connection,4096));assert.equal(conn.database,'geox_pv02_i1_test');assert.equal(conn.host,'127.0.0.1');assert.equal(conn.port,55480);
 const observer=new Pool({host:conn.host,port:conn.port,database:conn.database,user:'geox_i1_isolated_reader_v1',password:conn.secrets.geox_i1_isolated_reader_v1,max:1});
 const loggedOutAt=Date.now(),limit=Math.min(initial.valid_until_ms,Date.parse(owner.expires_at))-1000,planId=p.fact_id;
 const counts=()=>observer.query("SELECT record_json#>>'{payload,kind}' AS kind,count(*)::int n FROM public.facts WHERE source=$1 AND record_json#>>'{payload,program_fact_id}'=$2 GROUP BY 1",[modelSource,planId]).then(r=>Object.fromEntries(r.rows.map(z=>[z.kind,z.n])));
 const sources=['test-only/independent-modeled-spring-band-n-run/v1','test-only/independent-modeled-spring-band-n-effect/v1','test-only/independent-modeled-sowing-run/v1','test-only/independent-modeled-sowing-effect/v1','test-only/independent-modeled-joint-side-band-p-effect/v1','test-only/independent-source-effect/v1','test-only/independent-harvest-run/v1','test-only/independent-harvest-route-observation/v1','test-only/independent-season-completion/v1','test-only/independent-capability-resource-partition/v1',...(originalOperating?['test-only/independent-season-operating-voucher/v1']:[])];
 const q=()=>observer.query("SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE source IN ($1,$2) AND record_json#>>'{payload,program_fact_id}'=$3 ORDER BY occurred_at,fact_id",[modelSource,consentSource,planId]).then(r=>r.rows);
 const independent=()=>observer.query("SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE source=ANY($1::text[]) AND (record_json#>>'{payload,scope,program_fact_id}'=$2 OR record_json#>>'{payload,program_fact_id}'=$2) ORDER BY occurred_at,fact_id",[sources,planId]).then(r=>r.rows);
 const getTerminal=()=>observer.query("SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE source=$1 AND record_json#>>'{payload,program_fact_id}'=$2 AND record_json#>>'{payload,event}'='TERMINAL' ORDER BY occurred_at DESC LIMIT 2",[consentSource,planId]).then(r=>r.rows);
 const getCheckpoint=()=>observer.query("SELECT record_json#>'{payload,body,event,checkpoint}' AS cp FROM public.facts WHERE source=$1 AND record_json#>>'{payload,program_fact_id}'=$2 AND record_json#>>'{payload,kind}'='CHECKPOINT' ORDER BY (record_json#>>'{payload,body,event,revision}')::int DESC LIMIT 1",[modelSource,planId]).then(r=>r.rows[0]?.cp??null);
 let adjacentMissRead=0,adjacentReady=false,adjacentStopped=false;
 let terminal,retained=[],independentRows=[],last=null,lastSave=0,pendingCoupledObservation=null,lastPendingRead=0;const reportedCoupledDiagnostics=new Set(),reportedCoupledPreclaim=new Set(),reportedCoupledReceiptHolds=new Set(),reportedSowingVerifyRejects=new Set();let lastPendingSowingCounts=null;
 const saveProgress=async()=>{
  const observed=await readObservedScopedDurableAuthorizationV1(observer,{program:p,owner_ref:owner.approval_ref,expected_actor_id:p.payload.revision?.edited_by});
  if(observed)partial.durable_authorization_observation=observed;
  partial.durable_authorization_last_read_status=observed?'OBSERVED_EXACT_SCOPED_DURABLE_CONSENT_READ_ONLY':partial.durable_authorization_observation?'READ_UNCONFIRMED_PREVIOUS_OBSERVATION_RETAINED':'READ_UNCONFIRMED_UNKNOWN';
  const captured=log();partial.sanitized_child_diagnostics=sanitizedFullSeasonDiagnosticsV1(captured);partial.coupled_receipt_hold_diagnostics=observedCoupledReceiptHoldDiagnosticsV1(captured);partial.sowing_verify_reject_diagnostics=observedSowingVerifyRejectDiagnosticsV1(captured);partial.post_settlement_diagnostics=observedPostSettlementProgressV1(captured,planId);
  if(output)await writeFile(output+'.partial.json',JSON.stringify({...partial,phase:'ONE_PLAN_AUTONOMOUS_FULL_MODEL',ledger:ledger.summarize({durable_authorization_count:partial.durable_authorization_observation?.durable_authorization_count??null,actual_business_complete:false})},null,2),{mode:0o600});
  return observed;
 };
 if(irrigationAdjacent)assert(Number.isSafeInteger(irrigationAdjacent.targetHour)&&irrigationAdjacent.targetHour%3600000===0&&typeof irrigationAdjacent.sourceApprovalRef==='string'&&typeof irrigationAdjacent.zoneId==='string'&&typeof irrigationAdjacent.stop==='function'&&process.env.NODE_ENV==='test'&&process.env.MCFT_I1_TEST_ONLY==='1','A_IRRIGATION_ADJACENT_SCOPE_REQUIRED');
 try{
  const role=(await observer.query("SELECT current_database() db,current_user role")).rows[0];assert.deepEqual(role,{db:'geox_pv02_i1_test',role:'geox_i1_isolated_reader_v1'});
  // Watch original durable source/journal, never call a production mutation
  // or activate phases. The only manager action after START is final readback.
  while(Date.now()<limit){
   assert.equal(child.exitCode,null,'NORMAL_FULL_A_HOST_EXITED');const [c,cp,terms]=await Promise.all([counts(),getCheckpoint(),getTerminal()]);assert(terms.length<=1);terminal=terms[0]??null;
   const progress={at_ms:Date.now(),counts:c,checkpoint_revision:cp?.revision??null,reason:cp?.reason??null,state:cp?.state??null,source_event_ref:cp?.source_event_ref??null,terminal_reason:payload(terminal)?.body?.reason??null,plan_lines:Array.isArray(cp?.plan_review?.lines)?cp.plan_review.lines.map(l=>({candidate_id:l?.candidate_id,status:l?.status,reason:l?.reason,modeled_spring_band_n_present:referenceFieldPresent(l?.modeled_spring_band_n),modeled_sowing_proof_present:!!l?.modeled_sowing_proof,current_coupled_sowing_release_present:referenceFieldPresent(l?.current_coupled_sowing_release),future_sowing_forecast_only_present:referenceFieldPresent(l?.future_sowing_forecast_only)})):null};
   const trace=partial.full_background_progress??(partial.full_background_progress=[]);if(!last||Object.keys(progress).filter(k=>k!=='at_ms'&&k!=='counts'&&k!=='plan_lines').some(k=>progress[k]!==last[k])||JSON.stringify(progress.counts)!==JSON.stringify(last.counts)||JSON.stringify(progress.plan_lines)!==JSON.stringify(last.plan_lines)){trace.push(progress);if(trace.length>240)trace.shift();last=progress;}
   if(terminal||Date.now()-lastSave>=60000){lastSave=Date.now();partial.latest_durable_progress=progress;if(c.WORK_CLAIM===2&&c.WORK_RECEIPT===1){const pending=await observedPendingSowingRunCountsV1(observer,p,progress);partial.pending_sowing_run_last_observation=pending;const signature=JSON.stringify(pending?{start_fence_count:pending.start_fence_count,run_proof_count:pending.run_proof_count}:null);if(signature!==lastPendingSowingCounts){lastPendingSowingCounts=signature;console.log('TEST_ONLY_FULL_SEASON_PENDING_SOWING_RUN_COUNTS '+JSON.stringify(pending));}}const observed=await saveProgress();for(const diagnostic of partial.coupled_receipt_hold_diagnostics){const key=JSON.stringify(diagnostic);if(!reportedCoupledReceiptHolds.has(key)){reportedCoupledReceiptHolds.add(key);console.log('TEST_ONLY_FULL_SEASON_COUPLED_RECEIPT_HOLD '+key);}}for(const diagnostic of partial.sowing_verify_reject_diagnostics){const key=JSON.stringify(diagnostic);if(!reportedSowingVerifyRejects.has(key)){reportedSowingVerifyRejects.add(key);console.log('TEST_ONLY_FULL_SEASON_SOWING_VERIFY_REJECTED '+key);}}console.log('TEST_ONLY_FULL_SEASON_DURABLE_PROGRESS '+JSON.stringify(observedFullSeasonProgressSummaryV1(progress,observed)));if((progress.counts?.WORK_RECEIPT??0)>=2)console.log('TEST_ONLY_FULL_SEASON_POST_SETTLEMENT_DIAGNOSTIC '+JSON.stringify(partial.post_settlement_diagnostics));for(const diagnostic of observedCoupledReprepareProgressV1(partial.sanitized_child_diagnostics,progress,reportedCoupledDiagnostics))console.log('TEST_ONLY_FULL_SEASON_COUPLED_REPREPARE_DIAGNOSTIC '+JSON.stringify(diagnostic));for(const diagnostic of observedCoupledPreclaimProgressV1(partial.sanitized_child_diagnostics,progress,reportedCoupledPreclaim))console.log('TEST_ONLY_FULL_SEASON_COUPLED_PRECLAIM_DIAGNOSTIC '+JSON.stringify(diagnostic));}
   if(terminal)break;
   if(expiredUnclaimedMandatoryBandV1(originalBand,owner,c,Date.now())){partial.observer_early_failure={reason:'IMMUTABLE_MANDATORY_N_WINDOW_EXPIRED_WITHOUT_ANY_WORK_CLAIM_OR_RECEIPT',observed_at_ms:Date.now(),window_end_ms:originalBand.field_access.window.end_ms,source_valid_until_ms:originalBand.valid_until_ms,counts:c};break;}
   if(expiredUnclaimedMandatoryCoupledV1(originalCoupled,owner,c,Date.now())){partial.observer_early_failure={reason:'IMMUTABLE_MANDATORY_COUPLED_WINDOW_EXPIRED_WITH_ONLY_ONE_SETTLED_WORK',observed_at_ms:Date.now(),window_end_ms:originalCoupled.synchronized_model.window.end_ms,source_valid_until_ms:originalCoupled.valid_until_ms,counts:c};break;}
   if(c.WORK_CLAIM===2&&c.WORK_RECEIPT===1&&(partial.coupled_receipt_hold_diagnostics?.length>0||expiredUnclaimedMandatoryCoupledV1(originalCoupled,owner,{...c,WORK_CLAIM:1},Date.now()))&&Date.now()-lastPendingRead>=60000){
    lastPendingRead=Date.now();
    const rows=await observer.query("SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE source=$1 AND record_json#>>'{payload,program_fact_id}'=$2 AND record_json#>>'{payload,kind}' IN ('WORK_CLAIM','WORK_RECEIPT') ORDER BY occurred_at,fact_id",[modelSource,planId]).then(r=>r.rows).catch(()=>null);
    pendingCoupledObservation=expiredPendingMandatoryCoupledObservationV1(originalCoupled,owner,p,c,rows,Date.now(),pendingCoupledObservation);
    if(pendingCoupledObservation?.test_incomplete){const {signature,...safe}=pendingCoupledObservation;partial.observer_early_failure={reason:'IMMUTABLE_MANDATORY_COUPLED_PREPARED_DEADLINE_EXPIRED_WITH_UNRESOLVED_CLAIM',...safe,counts:c,test_only:true,production_hold:true,physical_execution:false,read_only:true,retry_authority:false};await saveProgress();break;}
   }else if(c.WORK_CLAIM!==2||c.WORK_RECEIPT!==1){pendingCoupledObservation=null;lastPendingRead=0;}
   if(irrigationAdjacent&&c.WORK_CLAIM===2&&c.WORK_RECEIPT===2){
    const h=irrigationAdjacent.targetHour,now=Date.now();
    if(c.CLAIM===1&&c.RECEIPT===1){const a=await q(),e=await independent(),r=a.find(z=>payload(z)?.kind==='RECEIPT');const receipt=event(r)?.receipt,matching=e.filter(z=>z.source==='test-only/independent-source-effect/v1'&&payload(z)?.receipt_id===receipt?.receipt_id);if(receipt&&Date.parse(receipt.cycle_proof?.logical_time)===h&&matching.length===2&&matching.some(z=>z.record_json.type==='simulated_environment_effect_result_v1'&&payload(z).receipt_sha256===semanticHashV1(receipt))){adjacentReady=true;break;}}
    // No arbitrary later hour. Confirm no exact retained source after close
    // on two independent reads; otherwise wait only the original H cycle.
    if(now>=h+10000){const source=await readAdjacentIrrigationSourceV1(observer,planId,h);if(!source){if(!adjacentMissRead)adjacentMissRead=now;else if(now>adjacentMissRead){partial.observer_early_failure={reason:'ORIGINAL_ADJACENT_H_ROOT_SOURCE_NOT_EXACT_UNIQUE',target_hour_ms:h,observed_at_ms:now,counts:c,read_only:true};await saveProgress();break;}}else adjacentMissRead=0;}
    if(now>=h+3600000){partial.observer_early_failure={reason:'ORIGINAL_ADJACENT_H_CYCLE_EXPIRED_WITHOUT_EXACT_WATER_RECEIPT_EFFECT',target_hour_ms:h,observed_at_ms:now,counts:c,read_only:true};await saveProgress();break;}
   }
   await delay(10000);
  }
  ledger.endBackground();assert.equal(mutations(),before,'NO_BACKGROUND_MANAGER_MUTATIONS');retained=await q();independentRows=await independent();
  const by=k=>retained.filter(r=>payload(r)?.kind===k),consents=retained.filter(r=>payload(r)?.event==='CONSENT');
  partial.original_counts=Object.fromEntries(['WORK_CLAIM','WORK_RECEIPT','CLAIM','RECEIPT','HARVEST_MODEL_CLAIM','HARVEST_MODEL_EFFECT','HARVEST_OBSERVATION','SCENARIO_DAY'].map(k=>[k,by(k).length]));partial.independent_facts=independentRows.map(ref);partial.terminal=terminal?{...ref(terminal),reason:payload(terminal)?.body?.reason}:null;const qualificationRows=(await observer.query("SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'='modeled_spring_band_n_qualification_v1' AND record_json#>>'{payload,program_fact_id}'=$2 ORDER BY occurred_at DESC LIMIT 20",['test-only/independent-modeled-spring-band-n-qualification/v1',planId])).rows;
  partial.modeled_n_qualification_observation=qualificationRows.map(row=>{const v=payload(row);const {fact_id,content_sha256,...body}=v??{};return {...ref(row),payload_fact_id_matches:fact_id===row.fact_id,payload_digest_matches:digest(body)===content_sha256,candidate_id:v?.candidate_id??null,quantity:v?.quantity??null,source_event_ref:v?.source_event_ref??null,valid_until_ms:v?.valid_until_ms??null,minimum_device_run_ms:v?.minimum_device_run_ms??null,minimum_execution_budget_ms:v?.minimum_execution_budget_ms??null,capability_ref:v?.capability_ref??null,native_band_resource_source_ref:v?.native_band_resource_source_ref??null};});const finalAuthorizationObservation=await saveProgress();
  partial.observed_preseason_work=by('WORK_RECEIPT').map(row=>{const r=event(row)?.receipt,work=r?.prepared,effects=independentRows.filter(x=>payload(x)?.receipt_id===r?.receipt_id&&payload(x)?.receipt_sha256===digest(r)&&eqHash(payload(x)));return {candidate_id:work?.candidate_id??null,quantity:r?.simulated_observed_quantity??null,quantity_unit:r?.quantity_unit??null,receipt_id:r?.receipt_id??null,actual_consumption:r?.actual_consumption??null,actual_cost:r?.actual_cost??null,model_run_elapsed_ms:r?.model_spring_band_n_run?r.model_spring_band_n_run.completed_at_ms-r.model_spring_band_n_run.started_at_ms:r?.model_sowing_run?r.model_sowing_run.completed_at_ms-r.model_sowing_run.started_at_ms:null,verified_effects:effects.map(x=>({source:x.source,fact_id:x.fact_id,stock_before:payload(x)?.stock_before??null,stock_after:payload(x)?.stock_after??null}))};});
  await saveProgress();
  assert.equal(consents.length,1,'ONE_DURABLE_CONSENT_REQUIRED');assert.equal(finalAuthorizationObservation?.durable_authorization_count,1,'SCOPED_DURABLE_CONSENT_READBACK_REQUIRED');assert.equal(by('SCENARIO_DAY').length,0,'NO_OLD_SCENARIO_SCHEDULE');
  assert.equal(by('WORK_CLAIM').length,2,'ONE_N_AND_ONE_COUPLED_SOWING_CLAIM');assert.equal(by('WORK_RECEIPT').length,2,'NO_UNRESOLVED_OR_DUPLICATE_WORK');
  const nr=by('WORK_RECEIPT').map(r=>event(r).receipt).find(r=>r.prepared?.candidate_id==='N_BASE_REFERENCE'),sr=by('WORK_RECEIPT').map(r=>event(r).receipt).find(r=>r.prepared?.candidate_id==='SOWING_REFERENCE'),consentRef=nr?.prepared?.approval_ref;
  assert(nr&&sr&&nr.prepared.model_spring_band_n&&sr.prepared.model_sowing_proof&&sr.prepared.joint_side_band_p&&sr.joint_side_band_p);assert.equal(sr.prepared.approval_ref,consentRef);
  for(const r of [nr,sr]){assert.equal(r.prepared.program_fact_id,planId);assert.equal(r.prepared.scope.season_id,p.payload.season_id);assert.equal(r.prepared.scope.program_id,p.payload.program_id);assert(noActual(r));assert.equal(r.actual_consumption,false);assert.equal(r.native_receipt,false);assert.equal(r.formal_eligible,false);assert.equal(r.actual_cost,null);const claims=by('WORK_CLAIM').filter(z=>event(z).prepared?.receipt_id===r.receipt_id);assert.equal(claims.length,1);assert.deepEqual(event(claims[0]).prepared,r.prepared);}
  const nRun=nr.model_spring_band_n_run,nQ=nr.prepared.model_spring_band_n;assert(nRun&&nRun.completed_at_ms-nRun.started_at_ms>=nQ.minimum_device_run_ms);assert.equal(nr.simulated_observed_quantity,nQ.quantity);
  const sRun=sr.model_sowing_run,jRun=sRun?.joint_side_band_p_run;assert(sRun&&jRun&&jRun.synchronized_operation===true);assert(sRun.completed_at_ms-sRun.started_at_ms>=Math.max(sr.prepared.model_sowing_proof.minimum_device_run_ms,sr.prepared.joint_side_band_p.qualification.minimum_joint_device_run_ms));assert.equal(jRun.observed_p_quantity,sr.joint_side_band_p.quantity);assert(Number.isSafeInteger(sr.simulated_observed_quantity));assert.equal(sr.simulated_observed_quantity,sr.prepared.model_sowing_proof.quantity);assert.equal(sr.joint_side_band_p.actual_consumption,false);
  const exactEffect=(source,r)=>{const rs=independentRows.filter(x=>x.source===source&&payload(x)?.receipt_id===r.receipt_id);assert.equal(rs.length,1,source);const v=payload(rs[0]);assert(eqHash(v));assert.equal(v.receipt_sha256,digest(r));assert(noActual(v)&&v.action_authority===false);return {...ref(rs[0]),payload:v};};
  const nEffect=exactEffect('test-only/independent-modeled-spring-band-n-effect/v1',nr),seedEffect=exactEffect('test-only/independent-modeled-sowing-effect/v1',sr),pEffect=exactEffect('test-only/independent-modeled-joint-side-band-p-effect/v1',sr);assert(at(nEffect.occurred_at)<=sRun.started_at_ms);assert.equal(seedEffect.payload.stock_before-seedEffect.payload.stock_after,sr.simulated_observed_quantity);
  partial.work_model={n_quantity:nr.simulated_observed_quantity,n_actual_elapsed_ms:nRun.completed_at_ms-nRun.started_at_ms,sowing_quantity:sr.simulated_observed_quantity,paired_p_quantity:sr.joint_side_band_p.quantity,synchronized_elapsed_ms:sRun.completed_at_ms-sRun.started_at_ms,receipt_ids:[nr.receipt_id,sr.receipt_id],effect_refs:[nEffect.fact_id,seedEffect.fact_id,pEffect.fact_id]};
  if(irrigationAdjacent)assert(adjacentReady,'ORIGINAL_ADJACENT_H_IRRIGATION_NOT_ESTABLISHED');
  const water=by('RECEIPT').map(r=>event(r).receipt);assert(water.length>=1,'NO_ACTUAL_CURRENT_CLOSED_H_IRRIGATION_MODEL_RECEIPT');assert.equal(by('CLAIM').length,water.length,'NO_UNRESOLVED_OR_DUPLICATED_WATER_CLAIM');assert(water.length<=owner.modeled_work.max_model_operations);let waterTotal=0,costTotal=0;const hours=new Set();
  for(const r of water){assert.equal(r.approval_ref,consentRef);assert.equal(r.program_fact_id,planId);assert(noActual(r)&&r.actual_consumption===false);assert.equal(r.simulation.actual_metered_volume_l,null);assert.equal(r.cost.actual_cost,null);assert.equal(r.generic_sowing_effect_proof.sowing_receipt_id,sr.receipt_id);assert.equal(r.generic_sowing_effect_proof.sowing_effect_ref,seedEffect.fact_id);const H=Date.parse(r.cycle_proof.logical_time);assert(Number.isSafeInteger(H)&&H%3600000===0&&H>=at(seedEffect.occurred_at)&&H<=r.simulation.approved_window.start_ts);assert(!hours.has(H));hours.add(H);waterTotal+=r.cost.modeled_water_m3;costTotal+=r.cost.modeled_total;const e=independentRows.filter(x=>x.source==='test-only/independent-source-effect/v1'&&payload(x)?.receipt_id===r.receipt_id);assert.equal(e.length,2);assert(e.some(x=>x.record_json.type==='simulated_environment_effect_result_v1'&&payload(x).receipt_sha256===semanticHashV1(r)));}
  assert(waterTotal<=owner.modeled_work.max_model_water_m3+1e-7);assert(costTotal<=owner.modeled_work.generic_model_max_cost+1e-7);partial.model_water={receipts:water.map(r=>r.receipt_id),closed_hours:[...hours].map(x=>new Date(x).toISOString()),water_m3:waterTotal,modeled_cost:costTotal,currency:owner.modeled_work.generic_model_currency};
  if(irrigationAdjacent){
   assert.equal(water.length,1);const h=irrigationAdjacent.targetHour;assert.equal(Date.parse(water[0].cycle_proof.logical_time),h);partial.adjacent_native_root_pair=await exactAdjacentRootPairV1(observer,water[0],planId,h,irrigationAdjacent.sourceApprovalRef,irrigationAdjacent.zoneId);
   const beforeStop=await counts();for(const k of ['HARVEST_MODEL_CLAIM','HARVEST_MODEL_EFFECT','HARVEST_OBSERVATION'])assert.equal(beforeStop[k]??0,0,'ADJACENT_TEST_MUST_NOT_ENTER_HARVEST');partial.adjacent_stop=await irrigationAdjacent.stop();adjacentStopped=true;assert.equal(partial.adjacent_stop.state,'STOPPED');assert.equal(partial.adjacent_stop.stop_requested,true);const afterStop=await counts();for(const k of ['WORK_CLAIM','WORK_RECEIPT','CLAIM','RECEIPT','HARVEST_MODEL_CLAIM','HARVEST_MODEL_EFFECT','HARVEST_OBSERVATION'])assert.equal(afterStop[k]??0,beforeStop[k]??0,'ADJACENT_STOP_MUST_NOT_ADD_WORK');
   const terms=await getTerminal();assert.equal(terms.length,1,'ADJACENT_STOP_DURABLE_TERMINAL_REQUIRED');assert.equal(payload(terms[0])?.body?.reason,'AUTHORITY_REVOKED');partial.adjacent_stop_terminal={...ref(terms[0]),reason:payload(terms[0])?.body?.reason};await saveProgress();
   const evidence={...partial,status:'PASS_ONE_NORMAL_A_SAME_PLAN_IRRIGATION_ADJACENT_TEST_ONLY_NOT_COMPLETE_SEASON',one_farm:true,one_field:true,one_season:true,one_plan:true,one_consent:true,source_setup_isolated_only:true,actual_business_complete:false,real_customer_self_provisioning_established:false,background_isolated_server_api_mutations:0,actual_operating_result:null,actual_consumption:null,physical_execution:false,production_hold:true,ledger:ledger.summarize({observed_business_scope:'ONE_NEW_A_MODEL_N_SOW_P_AND_ONE_ORIGINAL_H_WATER_ONLY',durable_authorization_count:finalAuthorizationObservation.durable_authorization_count,actual_business_complete:false})};
   if(output)await writeFile(output,JSON.stringify(evidence,null,2),{mode:0o600});console.log(JSON.stringify({...evidence,full_background_progress:undefined,independent_facts:undefined,ledger:evidence.ledger.summary}));return evidence;
  }
  const claims=by('HARVEST_MODEL_CLAIM').map(r=>event(r).model).sort((a,b)=>a.before_state.revision-b.before_state.revision),effects=by('HARVEST_MODEL_EFFECT').map(r=>event(r).effect).sort((a,b)=>a.before_state.revision-b.before_state.revision),receipts=by('HARVEST_OBSERVATION').map(r=>event(r).receipt);
  assert(claims.length>0&&claims.length<=owner.modeled_work.generic_harvest_max_operations);assert.equal(effects.length,claims.length);assert.equal(receipts.length,claims.length);assert.equal(new Set(claims.map(x=>x.claim.claim_ref)).size,claims.length);
  let standing=claims[0].before_state.recoverable_standing_wet_kg,total=0,stored=0;const batches=[];
  for(const [i,m] of claims.entries()){const e=effects[i],r=receipts.find(x=>x.batch_ref===e.batch_ref);assert(r&&e.claim_ref===m.claim.claim_ref);assert.equal(m.window.original_sowing_receipt_id,sr.receipt_id);assert(m.window.original_settled_origin_sha256);assert.equal(m.window.external_observed_origin,undefined);assert.equal(e.before_state.recoverable_standing_wet_kg,standing);if(i)assert.deepEqual(e.before_state,effects[i-1].after_state);assert(e.simulated_grain_mass_kg>0&&e.simulated_grain_mass_kg<=standing);standing-=e.simulated_grain_mass_kg;total+=e.simulated_grain_mass_kg;assert.equal(e.after_state.recoverable_standing_wet_kg,standing);assert.equal(r.simulated_grain_mass_kg,e.simulated_grain_mass_kg);assert.equal(r.actual_harvest_kg,null);assert.equal(r.actual_revenue,null);assert.equal(e.actual_cost,null);
   const run=independentRows.find(z=>z.source==='test-only/independent-harvest-run/v1'&&payload(z).claim_sha256===m.claim.content_sha256);assert(run&&payload(run).content_sha256===e.device_run_sha256);assert(payload(run).completed_at_ms>payload(run).device_started_at_ms);const route=independentRows.filter(z=>z.source==='test-only/independent-harvest-route-observation/v1'&&payload(z).batch_ref===e.batch_ref);assert.equal(route.length,3);let prior=e.observed_at_ms;
   for(const k of ['TRANSPORT_RECEIVED','DRYING_FINISHED','STORAGE_RECEIVED']){const x=route.find(z=>payload(z).kind===k),v=payload(x);assert(x&&v.effect_sha256===e.content_sha256&&v.receipt_id===r.receipt_id&&v.device_started_at_ms>=prior&&v.observed_at_ms>v.device_started_at_ms);assert.equal(at(x.occurred_at),v.observed_at_ms);prior=v.observed_at_ms;}
   const dry=payload(route.find(z=>payload(z).kind==='DRYING_FINISHED')),storage=payload(route.find(z=>payload(z).kind==='STORAGE_RECEIVED'));assert.equal(storage.mass_kg,dry.mass_kg);assert.equal(storage.mass_kg+dry.water_removed_kg,e.simulated_grain_mass_kg);stored+=storage.mass_kg;batches.push({wet_kg:e.simulated_grain_mass_kg,stored_dry_kg:storage.mass_kg,water_removed_kg:dry.water_removed_kg,actual_device_elapsed_ms:payload(run).completed_at_ms-payload(run).device_started_at_ms,route_refs:route.map(z=>z.fact_id)});
  }
  partial.model_harvest={receipts:receipts.map(r=>r.receipt_id),model_wet_kg:total,model_stored_dry_kg:stored,remaining_standing_wet_kg:standing,batches};await saveProgress();assert.equal(standing,0);assert(total<=owner.modeled_work.generic_harvest_max_total_kg);
  assert(terminal&&payload(terminal).body.reason==='MODEL_SEASON_COMPLETION_REFERENCE','ORIGINAL_AUTONOMOUS_MODEL_SEASON_TERMINAL_NOT_ESTABLISHED');
  const closure=payload(terminal).body.model_completion_reference;assert.equal(closure.status,'MODEL_SEASON_COMPLETION_REFERENCE');assert.equal(closure.actual_harvest_kg,null);assert.equal(closure.actual_cost,null);assert.equal(closure.actual_revenue,null);assert.equal(closure.current_season_close_authority,false);assert.equal(closure.modeled_stored_dry_grain_kg,stored);const closureFact=independentRows.find(r=>r.source==='test-only/independent-season-completion/v1'&&payload(r).content_sha256===closure.modeled_completion_evidence_sha256);assert(closureFact);const finalCP=by('CHECKPOINT').find(r=>event(r).revision===payload(closureFact).checkpoint_revision)?.record_json.payload.body.event.checkpoint;assert(finalCP?.plan_review?.lines.length&&finalCP.plan_review.lines.every(l=>l.status==='NO_WORK_NEEDED'));assert.equal(finalCP.plan_review.semantic_sha256,payload(closureFact).plan_semantic_sha256);
  if(originalOperating){
   const actualConsent=payload(terminal).body.consent;
   partial.observed_modeled_operating_voucher=assertObservedFullAModeledOperatingV1({originalOperating,closure,closureFact,independentRows,consent:actualConsent,stored});
   const actualLedger=(await observer.query("SELECT count(*)::int AS n FROM public.facts WHERE source IN ('manager/season-operating/v1','manager/historical-production/v1')")).rows[0].n;assert.equal(actualLedger,0);
   const realSeason=(await observer.query("SELECT status FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3",[actualConsent.scope.tenant_id,actualConsent.scope.field_id,actualConsent.scope.season_id])).rows;assert.equal(realSeason.length,1);assert(['PLANNED','ACTIVE'].includes(realSeason[0].status));
   partial.observed_modeled_operating_voucher.actual_ledger_writes=actualLedger;partial.observed_modeled_operating_voucher.actual_season_status=realSeason[0].status;await saveProgress();
  }
  // Original ordinary UI readback only; no second START or manual STOP to
  // manufacture a terminal. A real customer production season is not closed.
  const after=await open(),r=await readSession(after.p,uri);assert.equal(r.status,200);assert.equal(r.item.program_fact_id,planId);assert.equal(r.item.reason,'MODEL_SEASON_COMPLETION_REFERENCE');assert.equal(r.item.work_results.length,2);assert(r.item.work_results.every(x=>x.actual_quantity===null&&x.actual_cost===null));assert.equal(r.item.harvest_results.length,receipts.length);assert.equal(r.item.season_completion_review.modeled_completion_evidence_sha256,closure.modeled_completion_evidence_sha256);if(originalOperating){assert.deepEqual(r.item.season_completion_review.modeled_operating_reference,closure.modeled_operating_reference);partial.observed_modeled_operating_voucher.original_manager_readback_verified=true;}await after.c.close();ledger.recordTechnicalAction('ORDINARY_MANAGER_FINAL_READ_ONLY_REOPEN',{no_new_authority:true});
  const evidence={...partial,status:'PASS_ONE_NORMAL_A_SAME_PLAN_COMPLETE_MODELED_SCOPE_TEST_ONLY_NOT_REAL_PRODUCTION',one_farm:true,one_field:true,one_season:true,one_plan:true,one_consent:true,source_setup_isolated_only:true,actual_business_complete:false,real_customer_self_provisioning_established:false,background_isolated_server_api_mutations:0,actual_operating_result:null,actual_consumption:null,physical_execution:false,production_hold:true,model_completion_reference:closure,ledger:ledger.summarize({observed_business_scope:'ONE_NEW_A_MODEL_FULL_SUPPORTED_SCOPE_NOT_ACTUAL_BUSINESS',durable_authorization_count:finalAuthorizationObservation.durable_authorization_count,actual_business_complete:false,business_stage_status:{observed:['NORMAL_NEW_FIELD','INTENT_AND_BOUND_PERIOD','ONE_NATIVE_DEVICE_COLLECTION','ONE_MODEL_AUTHORIZATION','SAME_PLAN_N_AND_SYNCHRONIZED_SEED_P','TRUE_NATIVE_H_WATER_RECEIPT_EFFECT','ORIGINAL_HARVEST_RUN_ROUTE_AND_MODEL_TERMINAL',...(originalOperating?['INDEPENDENT_MODELED_STORAGE_SALE_AND_OPERATING_VOUCHER']:[]),'ORDINARY_FINAL_READBACK'],uncompleted:['ACTUAL_REAL_PRODUCTION','FORMAL_REAL_CUSTOMER_PROVISIONING','REAL_FINANCIAL_AND_SCIENTIFIC_QUALIFICATION']}})};
  if(output)await writeFile(output,JSON.stringify(evidence,null,2),{mode:0o600});console.log(JSON.stringify({...evidence,full_background_progress:undefined,independent_facts:undefined,ledger:evidence.ledger.summary}));return evidence;
 }catch(error){if(irrigationAdjacent&&!adjacentStopped){try{partial.adjacent_stop=await irrigationAdjacent.stop();adjacentStopped=true;await saveProgress();}catch{partial.adjacent_stop={state:'STOP_UNCONFIRMED'};await saveProgress().catch(()=>{});}}throw error;}finally{await observer.end();}
}
