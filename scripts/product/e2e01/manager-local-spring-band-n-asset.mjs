// Independent virtual spring-band applicator. No agronomic dose, physical
// operation or control grant is created by the resource/receipt adapter.
import {createHash} from 'node:crypto';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {readCurrentModeledBandApplicationResourceProofV1} from '../../../apps/server/src/services/manager_simulated_band_application_resource_v1.ts';
import {validModeledSpringBandNQualificationV1} from '../../../apps/server/src/domain/program/manager_autonomous_season_plan_v1.ts';
import {validGenericCapabilitySetPolicyV1,validProductGenericSowingWorkLimitsV1} from '../../../apps/server/src/domain/program/manager_autonomous_native_checkpoint_store_v1.ts';
import {validatePreparedSimulatedMeasureIntegrityV1,validateObservedSimulatedMeasureReceiptIntegrityV1,validModeledSpringBandNRunProofV1,retainedModeledSpringBandNProofV1} from '../../../apps/server/src/services/manager_simulated_measure_receipt_v1.ts';
import {ingestTelemetryV1} from '../../../apps/server/src/services/telemetry_ingest_service_v1.ts';
import {readManagerLocalSimulatedRawBatchV1,readManagerLocalSimulatedRawV1,validManagerLocalGenericSowingDeviceAdmissionV1} from './manager-local-simulated-devices.mjs';
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'];
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>=0,num=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0,pos=x=>num(x)&&x>0;
const eq=(x,y)=>x!==undefined&&y!==undefined&&digest(x)===digest(y),safe=x=>Object.entries(flags).every(([k,v])=>x?.[k]===v),same=(a,b,ks=keys)=>ks.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const sha=x=>createHash('sha256').update(x).digest('hex'),at=x=>new Date(x).getTime();
const candidate_id='N_BASE_REFERENCE',kind='BASE_FERTILIZATION',source='device_simulator_v1';
const capSource='test-only/independent-modeled-band-resource-proof/v1',runSource='test-only/independent-modeled-spring-band-n-run/v1',effectSource='test-only/independent-modeled-spring-band-n-effect/v1';
const fact=async(db,ref)=>{const rows=(await db.query('SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[ref])).rows;return rows.length===1?rows[0]:null;};
const envelope=(r)=>r&&({...r,occurred_at:new Date(r.occurred_at).toISOString()});
export function minimumModeledBandRunMsV1(s,quantity){
 if(!pos(quantity)||!pos(s?.throughput_kg_h)||!ms(s.minimum_device_run_ms)||!s.minimum_device_run_ms)return null;
 const n=Math.max(s.minimum_device_run_ms,Math.ceil(quantity*3600000/s.throughput_kg_h));return ms(n)&&n<s.duration_ms?n:null;
}
export function projectModeledBandAppliedKgV1(s,before,quantity,elapsed){
 if(!num(before)||!pos(quantity)||!ms(elapsed)||!pos(s?.throughput_kg_h)||elapsed<s.minimum_device_run_ms)return null;
 const q=Math.min(before,quantity,s.throughput_kg_h*elapsed/3600000);return pos(q)?q:null;
}
export function prepareManagerLocalSpringBandNAssetV1({pool,writerPool,installation,consent,current,serviceCurrent,readAdmission,fieldSource,journal,readCombinedResources,onDiagnostic}){
 const initial=structuredClone(readAdmission()),d=initial?.sowing_devices,x=d?.spring_band_n,w=initial?.modeled_work,c=structuredClone(consent),p=c?.scope,{program_fact_id,...scope}=p??{},field=Object.fromEntries(keys.slice(0,4).map(k=>[k,p?.[k]])),device=x?.device_id;
 const limit=w?.work_limits?.find(v=>v.candidate_id===candidate_id),approval=w?.generic_spring_band_n_approval_ref;
 if(process.env.NODE_ENV==='production'||!pool||!writerPool||pool===writerPool||!validManagerLocalGenericSowingDeviceAdmissionV1(initial)||!same(p,p)||!id(approval)||!id(device)||x?.ready!==true||!pos(x.initial_stock_kg)||!num(x.unit_price)||x.currency!==limit?.currency||
 c.test_only!==true||c.production_hold!==true||c.physical_execution!==false||(c.action_authority!==undefined&&c.action_authority!==false)||c.owner_ref!==initial.approval_ref||c.generic_spring_band_n_approval_ref!==approval||!validGenericCapabilitySetPolicyV1(c)||c.generic_sowing_approval_ref!==w.generic_sowing_approval_ref||c.generic_capability_set_approval_ref!==w.generic_capability_set_approval_ref||!eq(c.generic_capability_kinds,w.generic_capability_kinds)||c.max_model_water_m3!==w.max_model_water_m3||c.max_model_operations!==w.max_model_operations||c.generic_joint_side_band_p_approval_ref!==w.generic_joint_side_band_p_approval_ref||!validProductGenericSowingWorkLimitsV1(c.work_limits,true,c.generic_joint_side_band_p_approval_ref!==undefined)||!eq(c.work_limits,w.work_limits)||!ms(c.valid_until_ms)||c.valid_until_ms>d.valid_until_ms||
 ![current,serviceCurrent,readAdmission,installation?.readDeviceBinding,installation?.readConnectionGrant,fieldSource?.readCurrentBandAdmission,fieldSource?.assertBandAdmissionCurrent,fieldSource?.assertModeledSpringBandNQualificationCurrent,fieldSource?.assertSourceCurrent,journal?.readWorkReceiptState].every(f=>typeof f==='function'))throw Error('ISOLATED_SPRING_BAND_N_ASSET_ADMISSION_REQUIRED');
 let closed=false,serial=Promise.resolve(),issued=null,started=false;
 const live=()=>{try{if(closed||current()!==true||Date.now()>=c.valid_until_ms)return false;const a=readAdmission();return validManagerLocalGenericSowingDeviceAdmissionV1(a)&&eq(a,initial)&&Date.now()<c.valid_until_ms;}catch{return false;}};
 const authorized=async()=>live()&&await serviceCurrent()===true&&live();
 const diag=(phase,reason,work)=>{try{const payload={phase,reason,remaining_ms:ms(work?.valid_until_ms)?work.valid_until_ms-Date.now():null};if(typeof onDiagnostic==='function')onDiagnostic(payload);else console.log('LOCAL_GENERIC_SPRING_BAND_N_HOLD',JSON.stringify(payload));}catch{}return null;};
 // Background notifications must not queue behind execution or compete
 // with preflight. Independent work reads and journal checks stay live.
 let queued=0,preflights=0;
 const resourceRefreshDeferred=()=>closed||queued>0||preflights>0;
 const lock=fn=>{queued++;const n=serial.then(fn).finally(()=>{queued--;});serial=n.catch(()=>{});return n.catch(()=>null);};
 const guardedPreflight=async w=>{preflights++;try{return await preflight(w);}finally{preflights--;}};
 const raw=(m,t=null)=>readManagerLocalSimulatedRawV1(pool,field,device,m,false,t);
 const resource_ref='TEST_ONLY-stock-'+sha(x.resource_approval_ref+'|N_STOCK').slice(0,24);
 const readBinding=async()=>{const b=await installation.readDeviceBinding(device);return b?.device_id===device&&b.template_code==='simulated_fertilizer_applicator'&&b.role==='N_STOCK'&&hex(b.native_binding_sha256)&&ms(b.field_bound_ts_ms)&&await authorized()?b:null;};
 const admission=()=>{const a=fieldSource.readCurrentBandAdmission();return a&&safe(a)&&a.candidate_id===candidate_id&&a.device_id===device&&same({...a.scope,program_fact_id:a.program_fact_id},p)&&a.actor_id===c.actor_id&&a.approval_ref===x.approval_ref&&a.connection_approval_ref===d.approval_ref&&a.resource_ref===resource_ref&&a.source_original_sha256===x.source_original_sha256&&a.duration_ms===x.duration_ms&&a.max_age_ms===x.max_age_ms&&a.valid_until_ms<=c.valid_until_ms?a:null;};
 const ingest=async(metric,unit,value,t)=>{if(!await authorized())throw Error('MODEL_BAND_REVOKED');try{return await ingestTelemetryV1(writerPool,{tenant_id:p.tenant_id,device_id:device,metric,unit,value,ts_ms:t},{source,project_id:p.project_id,group_id:p.group_id,field_id:p.field_id,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});}catch(e){if(typeof value!=='number'&&e.message==='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')return null;throw e;}};
 const metrics=(a,stock)=>[['placement_mode','id','SPRING_BANDED_MODEL'],['band_depth','cm',x.band_depth_cm],['band_width','cm',x.band_width_cm],['band_spacing','cm',x.band_spacing_cm],['application_throughput','kg/h',x.throughput_kg_h],['application_duration','ms',x.duration_ms],['stock_quantity','kg',stock],['ready','bool',1],['model_band_source_sha256','sha256',x.source_original_sha256],['product_lot_ref','id',a.product_lot_ref],['product_lot_sha256','sha256',a.product_lot_sha256],['unit_price',x.currency+'/kg',x.unit_price]];
 const assertAdmission=async a=>eq(admission(),a)&&await fieldSource.assertBandAdmissionCurrent(a)===true&&await authorized();
 async function load(a,expected=null){const rows=await readManagerLocalSimulatedRawBatchV1(pool,field,device,metrics(a,0).map(([m])=>m));if(!rows||rows.some(r=>!r))return null;if(rows.every(r=>r.absent))return {absent:true};if(rows.some(r=>r.absent))return null;const stock=rows[6].value,t=rows[6].max,mspec=metrics(a,expected??stock);return num(stock)&&stock<=x.initial_stock_kg&&rows.every((r,i)=>r.max===t&&r.unit===mspec[i][1]&&r.value===mspec[i][2])?{stock,t,rows}:null;}
 async function retain(ref,src,type,payload,t){await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[ref,new Date(t).toISOString(),src,JSON.stringify({type,payload})]);const r=await fact(pool,ref);return r&&r.source===src&&at(r.occurred_at)===t&&eq(r.record_json,{type,payload})?envelope(r):null;}
 async function readCurrentBandSourceEvidence(){try{
  if(!await authorized())return null;const a=admission();if(!a||!await assertAdmission(a))return null;
  // The normal host's independent field-access and fertilizer-lot source
  // was fully re-read above. Within this one native projection use its
  // exact current identity plus a fresh service grant at each nested
  // liveness check. The original native binding/raw/lot reads and full
  // independent source re-read below still fence the result. No pin is
  // reused across invocations; other hosts keep the original full checks.
  const scopedPin=typeof fieldSource.assertBandAdmissionPinCurrent==='function';
  const readPin=async v=>eq(v,a)&&eq(admission(),a)&&fieldSource.assertBandAdmissionPinCurrent(a)===true&&await authorized()&&eq(admission(),a)&&fieldSource.assertBandAdmissionPinCurrent(a)===true;
  const [b,proof,lot,s]=await Promise.all([readBinding(),readCurrentModeledBandApplicationResourceProofV1({db:pool,readAdmission:admission,assertSourceCurrent:scopedPin?readPin:assertAdmission,readConnectionGrant:installation.readConnectionGrant}),fact(pool,a.product_lot_ref),load(a)]),cap=proof.capability;
  if(!b||cap.status!=='READ_ONLY_MODELED_BAND_RESOURCE_CURRENT'||!lot||digest(lot.record_json)!==a.product_lot_sha256||!s||s.absent||s.stock!==cap.available_modeled_product_kg)return null;
  // A fresh current resource projection is still mandatory on every read.
  // Identical immutable already-retained proof need not be INSERTed again.
  const ref='model-band-resource-'+digest(cap),stored=await fact(pool,ref),snapshot=stored?(stored.source===capSource&&at(stored.occurred_at)===cap.observed_at_ms&&eq(stored.record_json,{type:'modeled_band_resource_snapshot_v1',payload:cap})?envelope(stored):null):await retain(ref,capSource,'modeled_band_resource_snapshot_v1',cap,cap.observed_at_ms);
  // Final post-retention recheck from the original native binding and raw ledger.
  const [finalBinding,finalStock]=await Promise.all([readBinding(),load(a)]);
  return snapshot&&proof.snapshot&&eq(finalBinding,b)&&eq(finalStock,s)&&await assertAdmission(a)&&Date.now()<Math.min(cap.valid_until_ms,proof.snapshot.valid_until_ms)?{resource_snapshot:proof.snapshot,capability:snapshot,admission:structuredClone(a),lot:envelope(lot),product_lot_sha256:a.product_lot_sha256,product_label:a.product_label,windows:structuredClone(a.windows),device_bound_at_ms:b.field_bound_ts_ms}:null;
 }catch{return null;}}
 async function refresh(){const a=admission(),b=await readBinding();if(!a||!b||!await assertAdmission(a))return null;const old=await load(a);if(!old)return null;if(!old.absent)return readCurrentBandSourceEvidence();
  const row=await journal.readWorkReceiptState({scope:p,actor_id:c.actor_id});if(row?.work_pending||row?.work_receipts?.some(r=>r.prepared?.candidate_id===candidate_id))return null;
  // A missing checkpoint is legitimate before first plan projection, not
  // evidence that a prior unknown work claim is absent.
  const history=await pool.query(`SELECT fact_id FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json->>'type'='fop_autonomous_product_model_test_only_v1' AND ${keys.map((k,i)=>`record_json#>>'{payload,${k}}'=$${i+1}`).join(' AND ')} AND record_json#>>'{payload,approval_ref}'=$8 AND record_json#>>'{payload,kind}' IN ('WORK_CLAIM','WORK_RECEIPT') LIMIT 1`,[...keys.map(k=>p[k]),c.approval_ref]);if(history.rows.length)return null;
  const t=Date.now();if(t<=b.field_bound_ts_ms||!(await raw('receipt_token'))?.absent||!(await raw('receipt_quantity'))?.absent)return null;
  for(const [m,u,v] of metrics(a,x.initial_stock_kg))await ingest(m,u,v,t);return readCurrentBandSourceEvidence();
 }
 const planning={mode:'TEST_ONLY',async readSimulatedResources(req){if(!same(req.scope,scope,keys.slice(0,6))||req.program_fact_id!==program_fact_id||!req.candidate_ids.includes(candidate_id))return null;const evidence=await readCurrentBandSourceEvidence();if(!evidence)return null;const r=evidence.resource_snapshot,cap=evidence.capability.record_json.payload;if(r?.source_ref!==cap.resource_source_ref||r.rows.length!==1||!await authorized())return null;const now=Date.now(),until=Math.min(r.valid_until_ms,cap.valid_until_ms);return now<until?{...r,valid_until_ms:until,rows:r.rows.map(row=>({...row,windows:row.windows.map(w=>({start_ms:Math.max(now,w.start_ms),end_ms:Math.min(until,w.end_ms)})).filter(w=>w.start_ms<w.end_ms)}))}:null;}};
 const resources=readCombinedResources??planning.readSimulatedResources;
 async function currentQualification(q){if(!validModeledSpringBandNQualificationV1(q,scope,program_fact_id,Date.now())||q.model_work_approval_ref!==approval||q.consent_ref!==c.approval_ref||q.device_id!==device||q.minimum_device_run_ms!==minimumModeledBandRunMsV1(x,q.quantity))return false;
  const [evidence,retained,sourceCurrent]=await Promise.all([readCurrentBandSourceEvidence(),retainedModeledSpringBandNProofV1(pool,q),fieldSource.assertSourceCurrent(q.source_event_ref)]),cap=evidence?.capability.record_json.payload;
  if(!evidence||!retained||sourceCurrent!==true||q.device_bound_at_ms!==evidence.device_bound_at_ms||q.product_lot_ref!==evidence.lot.fact_id||q.product_lot_sha256!==evidence.product_lot_sha256||q.capability_ref!==evidence.capability.fact_id||q.capability_sha256!==digest(evidence.capability.record_json)||q.native_band_resource_source_ref!==cap.resource_source_ref||q.quantity>cap.available_modeled_product_kg||!await authorized()||!validModeledSpringBandNQualificationV1(q,scope,program_fact_id,Date.now())||fieldSource.assertModeledSpringBandNQualificationCurrent(q)!==true)return false;issued=structuredClone(q);return true;}
 const assertModeledSpringBandNQualificationCurrent=q=>{try{return live()&&eq(issued,q)&&Date.now()<q.valid_until_ms&&fieldSource.assertModeledSpringBandNQualificationCurrent(q)===true;}catch{return false;}};
 const readCurrentModeledSpringBandNQualification=async ({plan,source_event_ref})=>{const q=plan?.lines?.find(l=>l.candidate_id===candidate_id)?.modeled_spring_band_n;return q?.source_event_ref===source_event_ref&&await currentQualification(q)?q:null;};
 const eventId=(k,w)=>'fop_product_model_'+digest([keys.map(k=>p[k]),c.approval_ref,k,w.receipt_id]);
 async function retainedWork(k,w){const r=await fact(pool,eventId(k,w)),v=r?.record_json?.payload,b=v?.body,e=b?.event;return r?.source==='fop/autonomous/product-model/test-only/v1'&&r.record_json.type==='fop_autonomous_product_model_test_only_v1'&&same(v,p)&&same(b?.scope,p)&&v.approval_ref===c.approval_ref&&b.approval_ref===c.approval_ref&&v.kind===k&&e?.kind===k&&b.test_only===true&&b.physical_execution===false&&b.action_authority===false&&v.body_sha256===digest(b)&&eq(k==='WORK_CLAIM'?e.prepared:e.receipt,w)?at(r.occurred_at):null;}
 const fenceId=w=>'model-spring-band-n-start-'+digest([p,c.approval_ref,w.input_sha256]);
 async function readFence(w){const r=await fact(pool,fenceId(w)),b=r?.record_json?.payload;if(!b||r.source!==runSource||r.record_json.type!=='modeled_spring_band_n_started_v1'||!safe(b)||!same(b.scope,p)||b.consent_ref!==c.approval_ref||b.prepared_input_sha256!==w.input_sha256||b.qualification_sha256!==w.model_spring_band_n?.content_sha256||b.device_id!==device||b.device_bound_at_ms!==w.device_bound_at_ms||b.resource_source_ref!==w.resource_source_ref||!num(b.stock_before)||b.stock_before<w.quantity||!id(b.stock_before_ref)||!ms(b.fenced_at_ms)||at(r.occurred_at)!==b.fenced_at_ms)return null;const {content_sha256,...body}=b;return digest(body)===content_sha256?b:null;}
 // Before the original durable claim, exercise the same costly independent
 // current qualification/binding/stock/resource proof without writing any
 // motion fence, receipt or debit. FOP measures this actual elapsed time,
 // reserves it *in addition* to the independent minimum execution budget,
 // and still requires the original fresh after-claim read.
 async function preflight(w){try{
  const q=w?.model_spring_band_n;
  if(started||!q||!validatePreparedSimulatedMeasureIntegrityV1(w)||w.device_id!==device||w.resource_ref!==resource_ref||w.quantity_unit!=='KG_PRODUCT'||w.kind!==kind )return diag('PREFLIGHT','MODEL_PREPARED_INTEGRITY_OR_BINDING',w);if(!await currentQualification(q))return diag('PREFLIGHT','MODEL_QUALIFICATION_NOT_CURRENT',w);
  const a=admission(),[item,claim,b,s]=await Promise.all([journal.readWorkReceiptState({scope:p,actor_id:c.actor_id}),fact(pool,eventId('WORK_CLAIM',w)),readBinding(),a?load(a):null]),cp=item?.checkpoint,duration=minimumModeledBandRunMsV1(x,w.quantity);
  if(!item||item.work_pending||item.work_receipts.length||!cp||cp.source_event_ref!==w.source_event_ref||cp.plan_review?.semantic_sha256!==w.plan_semantic_sha256||claim||!s||s.absent||s.stock<w.quantity||s.t>w.prepared_at_ms||b?.field_bound_ts_ms!==w.device_bound_at_ms||!duration||duration!==q.minimum_device_run_ms)return diag('PREFLIGHT','MODEL_JOURNAL_OR_BOUND_STOCK_NOT_CURRENT',w);
  const [r,priorFence,priorToken,priorQuantity]=await Promise.all([resources({scope,program_fact_id,candidate_ids:cp.plan_review.lines.map(l=>l.candidate_id)}),fact(pool,fenceId(w)),raw('receipt_token'),raw('receipt_quantity')]);
  if(r?.source_ref!==w.resource_source_ref||priorFence||!priorToken?.absent||!priorQuantity?.absent||!await authorized())return diag('PREFLIGHT','MODEL_RESOURCE_SOURCE_OR_PRIOR_FENCE_NOT_CURRENT',w);
  const observed_at_ms=Date.now(),valid_until_ms=Math.min(w.valid_until_ms,q.valid_until_ms,a.valid_until_ms,c.valid_until_ms,r.valid_until_ms);
  if(!ms(valid_until_ms)||valid_until_ms!==w.valid_until_ms||observed_at_ms+q.minimum_execution_budget_ms>=valid_until_ms||!assertModeledSpringBandNQualificationCurrent(q))return diag('PREFLIGHT','MODEL_EXECUTION_BUDGET_OR_QUALIFICATION_NOT_CURRENT',w);
  const body={...flags,prepared_input_sha256:w.input_sha256,receipt_id:w.receipt_id,source_event_ref:w.source_event_ref,resource_source_ref:w.resource_source_ref,binding_sha256:w.binding_sha256,model_qualification_sha256:q.content_sha256,observed_at_ms,valid_until_ms,semantics:'INDEPENDENT_TEST_ONLY_MODELED_WORK_PREFLIGHT_NOT_EXECUTION'};
  return {...body,content_sha256:digest(body)};
 }catch{return diag('PREFLIGHT','MODEL_PREFLIGHT_READ_UNRESOLVED',w);}}
 async function emit(w){const q=w?.model_spring_band_n;if(started||!q||!validatePreparedSimulatedMeasureIntegrityV1(w)||w.device_id!==device||w.resource_ref!==resource_ref||w.quantity_unit!=='KG_PRODUCT'||w.kind!==kind)return diag('BEFORE_FENCE','MODEL_WORK_NOT_CURRENT',w);if(!await currentQualification(q))return diag('BEFORE_FENCE','MODEL_QUALIFICATION_NOT_CURRENT',w);
  const a=admission(),[item,claim,b,s]=await Promise.all([journal.readWorkReceiptState({scope:p,actor_id:c.actor_id}),retainedWork('WORK_CLAIM',w),readBinding(),a?load(a):null]),cp=item?.checkpoint,duration=minimumModeledBandRunMsV1(x,w.quantity);
  if(!item?.work_pending||item.work_receipts.length||!cp||cp.source_event_ref!==w.source_event_ref||cp.plan_review?.semantic_sha256!==w.plan_semantic_sha256||!claim||!s||s.absent||s.stock<w.quantity||s.t>w.prepared_at_ms||b?.field_bound_ts_ms!==w.device_bound_at_ms||!duration||duration!==q.minimum_device_run_ms)return diag('BEFORE_FENCE','MODEL_CLAIM_OR_RESOURCE_NOT_CURRENT',w);
  const [r,priorFence,priorToken,priorQuantity]=await Promise.all([resources({scope,program_fact_id,candidate_ids:cp.plan_review.lines.map(l=>l.candidate_id)}),fact(pool,fenceId(w)),raw('receipt_token'),raw('receipt_quantity')]);
  if(r?.source_ref!==w.resource_source_ref||priorFence||!priorToken?.absent||!priorQuantity?.absent||!await authorized())return diag('BEFORE_FENCE','MODEL_SOURCE_OR_UNKNOWN_PRIOR_FENCE',w);
  if(Date.now()+q.minimum_execution_budget_ms>=w.valid_until_ms)return diag('BEFORE_FENCE','MODEL_FULL_EXECUTION_BUDGET_EXHAUSTED',w);
  started=true;const fenced_at_ms=Date.now(),body={...flags,scope:p,consent_ref:c.approval_ref,prepared_input_sha256:w.input_sha256,qualification_sha256:q.content_sha256,device_id:device,device_bound_at_ms:w.device_bound_at_ms,resource_source_ref:w.resource_source_ref,stock_before:s.stock,stock_before_ref:s.rows[6].ref,fenced_at_ms};
  if(fenced_at_ms<claim||!await authorized())return diag('BEFORE_FENCE','MODEL_CLAIM_NOT_CURRENT',w);if(Date.now()+q.minimum_execution_budget_ms>=w.valid_until_ms)return diag('BEFORE_FENCE','MODEL_FULL_EXECUTION_BUDGET_EXHAUSTED',w);
  const inserted=await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[fenceId(w),new Date(fenced_at_ms).toISOString(),runSource,JSON.stringify({type:'modeled_spring_band_n_started_v1',payload:{...body,content_sha256:digest(body)}})]);
  if(inserted.rows.length!==1||inserted.rows[0].fact_id!==fenceId(w))return diag('BEFORE_MOTION','MODEL_FENCE_NOT_CURRENT',w);
  const [fence,qualification]=await Promise.all([readFence(w),currentQualification(q)]);if(!fence||!qualification||!await authorized())return diag('BEFORE_MOTION','MODEL_QUALIFICATION_OR_FENCE_NOT_CURRENT',w);
  const started_at_ms=Date.now();if(started_at_ms+q.minimum_execution_budget_ms>=w.valid_until_ms)return diag('BEFORE_MOTION','MODEL_FULL_EXECUTION_BUDGET_EXHAUSTED',w);
  while(Date.now()-started_at_ms<duration){await new Promise(r=>setTimeout(r,Math.min(250,duration-(Date.now()-started_at_ms))));if(!live()||Date.now()>=w.valid_until_ms)return null;}
  const [postQualification,postBinding,postStock]=await Promise.all([currentQualification(q),readBinding(),load(a)]);if(!postQualification||!eq(postBinding,b)||!eq(postStock,s)||!await authorized())return diag('AFTER_MOTION','MODEL_CURRENT_SOURCE_OR_STOCK_CHANGED',w);
  const completed_at_ms=Date.now(),observed_quantity=projectModeledBandAppliedKgV1(x,s.stock,w.quantity,completed_at_ms-started_at_ms);if(observed_quantity!==w.quantity||completed_at_ms>=w.valid_until_ms)return diag('AFTER_MOTION','MODEL_COMPLETION_WINDOW_OR_QUANTITY_UNRESOLVED',w);
  const observed=[['modeled_placement_mode','id','SPRING_BANDED_MODEL'],['modeled_band_depth','cm',x.band_depth_cm],['modeled_band_width','cm',x.band_width_cm],['modeled_band_spacing','cm',x.band_spacing_cm]],placement_raw_refs=[];
  for(const [m,u,v] of observed)await ingest(m,u,v,completed_at_ms);
  const retainedGeometry=await Promise.all(observed.map(([m])=>raw(m,completed_at_ms)));
  for(const [i,[m,u,v]] of observed.entries()){const z=retainedGeometry[i];if(!z||z.absent||z.unit!==u||z.value!==v)return diag('RAW_RUN','MODEL_PLACEMENT_RAW_NOT_RETAINED',w);placement_raw_refs.push(z.ref+':'+digest([v,u,completed_at_ms]));}
  const runBody={...flags,scope,program_fact_id,approval_ref:c.approval_ref,model_work_approval_ref:approval,prepared_input_sha256:w.input_sha256,qualification_sha256:q.content_sha256,product_lot_ref:q.product_lot_ref,device_id:device,device_bound_at_ms:w.device_bound_at_ms,started_at_ms,completed_at_ms,observed_quantity,quantity_unit:'KG_PRODUCT',observed_placement:'SPRING_BANDED_MODEL',observed_band_depth_cm:x.band_depth_cm,observed_band_width_cm:x.band_width_cm,observed_band_spacing_cm:x.band_spacing_cm,placement_raw_refs,semantics:'INDEPENDENT_MODELED_SPRING_BAND_N_RUN_NOT_ACTUAL'};
  const content_sha256=digest(runBody),fact_id='model-spring-band-n-run-'+content_sha256,run={...runBody,content_sha256,fact_id};
  if(!validModeledSpringBandNRunProofV1(run,w,Date.now())||!await retain(fact_id,runSource,'modeled_spring_band_n_run_v1',run,completed_at_ms))return null;
  await ingest('receipt_token','sha256',w.input_sha256,completed_at_ms);await ingest('receipt_quantity','kg',observed_quantity,completed_at_ms);
  const [token,qty,retainedRun,qualNow]=await Promise.all([raw('receipt_token',completed_at_ms),raw('receipt_quantity',completed_at_ms),retainedModeledSpringBandNProofV1(pool,run),currentQualification(q)]);
  if(token?.value!==w.input_sha256||token.unit!=='sha256'||qty?.value!==observed_quantity||qty.unit!=='kg'||!retainedRun||!qualNow)return diag('FINAL_RAW','MODEL_RECEIPT_SOURCE_NOT_CURRENT',w);
  if(Date.now()>=w.valid_until_ms)return diag('FINAL_RAW','MODEL_WORK_WINDOW_EXHAUSTED',w);
  const ref='obs_'+sha([p.tenant_id,p.field_id,device,'receipt_quantity',completed_at_ms,qty.ref].join('|')),obs=await fact(pool,ref),v=obs?.record_json?.payload;
  return obs?.source==='simulator'&&obs.record_json.type==='device_observation_v1'&&same(obs.record_json.entity,field,keys.slice(0,4))&&obs.record_json.entity.device_id===device&&v?.source_fact_id===qty.ref&&v.metric==='receipt_quantity'&&v.unit==='kg'&&v.value===observed_quantity&&v.observed_at_ts_ms===completed_at_ms&&v.source_lane==='SIMULATED_DEV_ONLY'&&v.dev_source==='DEVICE_SIMULATOR_V1'&&v.is_simulated===true&&v.formal_eligible===false&&await authorized()&&Date.now()<w.valid_until_ms?ref:diag('FINAL_RAW','MODEL_NORMALIZED_RECEIPT_NOT_CURRENT',w);
 }
 async function readRun(w){if(Date.now()>=w.valid_until_ms)return diag('VERIFY_RUN','MODEL_WORK_WINDOW_EXHAUSTED',w);
  const [result,b,qualification]=await Promise.all([pool.query("SELECT record_json FROM public.facts WHERE source=$1 AND record_json->>'type'='modeled_spring_band_n_run_v1' AND record_json#>>'{payload,prepared_input_sha256}'=$2 LIMIT 2",[runSource,w.input_sha256]),readFence(w),currentQualification(w.model_spring_band_n)]),rows=result.rows,r=rows[0]?.record_json?.payload;
  if(rows.length!==1||!b||r?.started_at_ms<b.fenced_at_ms||!validModeledSpringBandNRunProofV1(r,w,Date.now())||!qualification||!await retainedModeledSpringBandNProofV1(pool,r)||!await authorized()||!assertModeledSpringBandNQualificationCurrent(w.model_spring_band_n))return diag('VERIFY_RUN','MODEL_RUN_OR_CURRENT_QUALIFICATION_UNRESOLVED',w);
  return Date.now()<w.valid_until_ms?r:diag('VERIFY_RUN','MODEL_WORK_WINDOW_EXHAUSTED',w);
 }
 async function effect(r,write=false){const w=r?.prepared,q=w?.model_spring_band_n,run=r?.model_spring_band_n_run;if(!q||!run||!validateObservedSimulatedMeasureReceiptIntegrityV1(r)||!await authorized()||!await retainedModeledSpringBandNProofV1(pool,run))return null;
  const committed=await retainedWork('WORK_RECEIPT',r),claim=await retainedWork('WORK_CLAIM',w),f=await readFence(w),b=await readBinding(),lot=await fact(pool,q.product_lot_ref);
  // A completed exact N effect is history, not a fresh work qualification.
  // Old work-window/source expiry cannot erase it. Native connection and
  // owner/service permission must still be current, and every retained
  // original claim/run/receipt/lot/raw byte must still match.
  if(!committed||!claim||!f||f.fenced_at_ms<claim||run.started_at_ms<f.fenced_at_ms||committed<run.completed_at_ms||!b||b.field_bound_ts_ms!==w.device_bound_at_ms||!lot||lot.source!=='test-only/independent-modeled-fertilizer-lot/v1'||digest(lot.record_json)!==q.product_lot_sha256||!await retainedModeledSpringBandNProofV1(pool,q)||!await authorized())return null;
  const receiptTime=r.simulated_observed_at_ms,[receiptToken,receiptQuantity]=await readManagerLocalSimulatedRawBatchV1(pool,field,device,['receipt_token','receipt_quantity'],false,receiptTime)??[];
  if(!receiptToken||receiptToken.absent||receiptToken.unit!=='sha256'||receiptToken.value!==w.input_sha256||!receiptQuantity||receiptQuantity.absent||receiptQuantity.unit!=='kg'||receiptQuantity.value!==r.simulated_observed_quantity||!eq(r.simulated_receipt_refs,[receiptToken.ref+':'+digest([receiptToken.value,receiptToken.unit,receiptTime]),receiptQuantity.ref+':'+digest([receiptQuantity.value,receiptQuantity.unit,receiptTime])]))return null;
  const before=f.stock_before,after=before-r.simulated_observed_quantity;if(!num(after))return null;
  const rows=(await pool.query("SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE source=$1 AND record_json#>>'{payload,receipt_id}'=$2 LIMIT 2",[effectSource,r.receipt_id])).rows;
  if(rows.length>1)return null;
  let existing=rows[0]?.record_json?.payload,t=existing?.observed_at_ms;
  if(!existing){
   const a=admission();
   if(!write||!a||a.product_lot_ref!==q.product_lot_ref||a.product_lot_sha256!==q.product_lot_sha256||Date.now()>=a.valid_until_ms||!await assertAdmission(a)||!(await raw('placement_receipt_token'))?.absent||!(await raw('modeled_applied_product_kg'))?.absent)return null;
   const prior=await load(a);if(!prior||prior.absent||prior.stock!==before||prior.rows[6].ref!==f.stock_before_ref)return null;
   t=Date.now();if(t<=committed||t<=prior.t||t>=c.valid_until_ms||t>=a.valid_until_ms||!await assertAdmission(a))return null;
   const effectFence='model-spring-band-n-effect-start-'+digest([p,c.approval_ref,r.receipt_id]),pin={...flags,scope:p,receipt_id:r.receipt_id,receipt_sha256:digest(r),stock_before_ref:f.stock_before_ref,observed_at_ms:t};
   const once=await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[effectFence,new Date(t).toISOString(),runSource,JSON.stringify({type:'modeled_spring_band_n_effect_started_v1',payload:pin})]);if(once.rows.length!==1||once.rows[0].fact_id!==effectFence)return null;
   for(const [m,u,v] of metrics(a,after))await ingest(m,u,v,t);
   await ingest('placement_receipt_token','sha256',digest(r),t);await ingest('modeled_applied_product_kg','kg',r.simulated_observed_quantity,t);
  }
  if(!ms(t)||t<committed)return null;
  const oldFact=await fact(pool,f.stock_before_ref),old=oldFact&&await raw('stock_quantity',at(oldFact.occurred_at)),[stock,marker,applied]=await readManagerLocalSimulatedRawBatchV1(pool,field,device,['stock_quantity','placement_receipt_token','modeled_applied_product_kg'],false,t)??[];
  if(!old||old.absent||old.ref!==f.stock_before_ref||old.unit!=='kg'||old.value!==before||old.max>w.prepared_at_ms||old.max<=w.device_bound_at_ms||!stock||stock.absent||stock.unit!=='kg'||stock.value!==after||!marker||marker.absent||marker.unit!=='sha256'||marker.value!==digest(r)||!applied||applied.absent||applied.unit!=='kg'||applied.value!==r.simulated_observed_quantity)return null;
  const application_event_ref='obs_'+sha([p.tenant_id,p.field_id,device,'modeled_applied_product_kg',t,applied.ref].join('|')),obs=await fact(pool,application_event_ref),ov=obs?.record_json?.payload;if(obs?.source!=='simulator'||obs.record_json.type!=='device_observation_v1'||!same(obs.record_json.entity,field,keys.slice(0,4))||obs.record_json.entity.device_id!==device||at(obs.occurred_at)!==t||ov?.source_fact_id!==applied.ref||ov.metric!=='modeled_applied_product_kg'||ov.source_lane!=='SIMULATED_DEV_ONLY'||ov.dev_source!=='DEVICE_SIMULATOR_V1'||ov.value!==r.simulated_observed_quantity||ov.unit!=='kg'||ov.observed_at_ts_ms!==t||ov.is_simulated!==true||ov.formal_eligible!==false||!await authorized())return null;
  const retained_at_ms=existing?.retained_at_ms??Date.now(),body={...flags,scope:p,actor_id:c.actor_id,consent_ref:c.approval_ref,model_work_approval_ref:approval,receipt_id:r.receipt_id,receipt_sha256:digest(r),run_sha256:run.content_sha256,device_id:device,device_bound_at_ms:b.field_bound_ts_ms,product_lot_ref:q.product_lot_ref,placement:'SPRING_BANDED_MODEL',stock_before:before,stock_after:after,stock_before_ref:f.stock_before_ref,stock_after_ref:stock.ref,placement_token_ref:marker.ref,applied_quantity_ref:applied.ref,application_event_ref,observed_at_ms:t,retained_at_ms,semantics:'INDEPENDENT_MODELED_SPRING_BAND_N_STOCK_PLACEMENT_NOT_ACTUAL'},content_sha256=digest(body),payload={...body,content_sha256};
  if(!ms(retained_at_ms)||retained_at_ms<t||retained_at_ms>Date.now()||!eq(await readBinding(),b)||!await authorized())return null;
  return existing?eq(existing,payload)&&rows[0].fact_id==='model-spring-band-n-effect-'+content_sha256&&rows[0].record_json.type==='modeled_spring_band_n_effect_v1'&&at(rows[0].occurred_at)===retained_at_ms?application_event_ref:null:await retain('model-spring-band-n-effect-'+content_sha256,effectSource,'modeled_spring_band_n_effect_v1',payload,retained_at_ms)?application_event_ref:null;
 }
 const binding={scope,program_fact_id,candidate_id,kind,resource_ref,device_id:device,source,max_age_ms:x.max_age_ms,capability_metric:'ready',price_metric:'unit_price',currency:x.currency,receipt_token_metric:'receipt_token',receipt_quantity_metric:'receipt_quantity'};
 return Object.freeze({planning,readCurrentBandSourceEvidence,resourceRefreshDeferred,refreshResourceState:()=>resourceRefreshDeferred()?Promise.resolve(null):lock(refresh),readMinimumDeviceRunMs:q=>minimumModeledBandRunMsV1(x,q),fieldWork:{preflightPreparedModeledMeasure:guardedPreflight,ports:{db:pool,bindings:[binding],readResources:resources,readCurrentModeledSpringBandNQualification,readCurrentModeledSpringBandNRun:readRun},assertModeledSpringBandNQualificationCurrent,assertSourceCurrent:async ref=>await authorized()&&await fieldSource.assertSourceCurrent(ref)===true&&await authorized(),emitModeledDeviceReceipt:w=>lock(()=>emit(w)),applyModeledReceipt:r=>lock(()=>effect(r,true)),confirmModeledReceiptEffect:async r=>!!await effect(r,false),readModeledSpringBandNEffectCurrent:async r=>!!await effect(r,false)},close:async()=>{closed=true;issued=null;await serial;}});
}
