// Independent virtual coupled side-band P material source; no standalone P operation. No agronomic dose, physical
// operation or control grant is created by the resource/receipt adapter.
import {createHash} from 'node:crypto';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {readCurrentModeledBandApplicationResourceProofV1} from '../../../apps/server/src/services/manager_simulated_band_application_resource_v1.ts';
import {validGenericCapabilitySetPolicyV1,validProductGenericSowingWorkLimitsV1} from '../../../apps/server/src/domain/program/manager_autonomous_native_checkpoint_store_v1.ts';
import {validatePreparedSimulatedMeasureIntegrityV1,validateObservedSimulatedMeasureReceiptIntegrityV1,validModeledJointSideBandPQualificationV1,retainedJointSideBandPProofV1,validModeledSowingRunProofV1,retainedModeledSowingProofV1,retainedJointPRunPlacementV1} from '../../../apps/server/src/services/manager_simulated_measure_receipt_v1.ts';
import {ingestTelemetryV1} from '../../../apps/server/src/services/telemetry_ingest_service_v1.ts';
import {readManagerLocalSimulatedRawBatchV1,readManagerLocalSimulatedRawV1,validManagerLocalGenericSowingDeviceAdmissionV1} from './manager-local-simulated-devices.mjs';
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'];
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const ms=x=>Number.isSafeInteger(x)&&x>=0,num=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0,pos=x=>num(x)&&x>0;
const eq=(x,y)=>x!==undefined&&y!==undefined&&digest(x)===digest(y),safe=x=>Object.entries(flags).every(([k,v])=>x?.[k]===v),same=(a,b,ks=keys)=>ks.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const sha=x=>createHash('sha256').update(x).digest('hex'),at=x=>new Date(x).getTime();
const candidate_id='P_BASE_REFERENCE',kind='BASE_FERTILIZATION',source='device_simulator_v1';
const capSource='test-only/independent-modeled-band-resource-proof/v1',runSource='test-only/independent-modeled-sowing-run/v1',effectSource='test-only/independent-modeled-joint-side-band-p-effect/v1';
const fact=async(db,ref)=>{const rows=(await db.query('SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[ref])).rows;return rows.length===1?rows[0]:null;};
const envelope=(r)=>r&&({...r,occurred_at:new Date(r.occurred_at).toISOString()});
import {minimumModeledBandRunMsV1,projectModeledBandAppliedKgV1} from './manager-local-spring-band-n-asset.mjs';
// P's initial native stock is independent of preceding N. A completed,
// independently verified spring-band N receipt is the only admissible old
// work; any unknown claim, malformed record, paired/seed/P history or wrong
// consent still prevents initializing a fresh P stock stream.
export async function canInitializeJointPAfterPriorWorkV1({pool,journal,scope:p,actor_id,approval_ref,required_n_approval_ref}){
 try{
  const input={scope:p,actor_id};
  const readHistory=async()=> (await pool.query(`SELECT fact_id,source,record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json->>'type'='fop_autonomous_product_model_test_only_v1' AND ${keys.map((k,i)=>`record_json#>>'{payload,${k}}'=$${i+1}`).join(' AND ')} AND record_json#>>'{payload,kind}' IN ('WORK_CLAIM','WORK_RECEIPT') ORDER BY fact_id LIMIT 3`,keys.map(k=>p[k]))).rows;
  const row=await journal.readWorkReceiptState(input),history=await readHistory();
  if(row?.work_pending||row?.work_receipts?.some(r=>r.prepared?.candidate_id!=='N_BASE_REFERENCE'))return false;
  if(!required_n_approval_ref)return history.length===0&&(!row||row.work_pending===false&&row.work_receipts?.length===0);
  const r=row?.work_receipts?.[0],w=r?.prepared;
  if(!row||row.work_pending!==false||row.work_receipts?.length!==1||!r||!w||w.candidate_id!=='N_BASE_REFERENCE'||w.kind!=='BASE_FERTILIZATION'||!w.model_spring_band_n||w.model_spring_band_n.model_work_approval_ref!==required_n_approval_ref||w.approval_ref!==approval_ref||!validateObservedSimulatedMeasureReceiptIntegrityV1(r)||history.length!==2||typeof journal.readCurrentSpringBandNEffectState!=='function')return false;
  const exact=(rec,kind,value)=>{const j=rec?.record_json,v=j?.payload,b=v?.body,e=b?.event,k=kind==='WORK_CLAIM'?'prepared':'receipt';return rec?.source==='fop/autonomous/product-model/test-only/v1'&&j.type==='fop_autonomous_product_model_test_only_v1'&&keys.every(key=>v?.[key]===p[key]&&b?.scope?.[key]===p[key])&&v.approval_ref===approval_ref&&b.approval_ref===approval_ref&&v.kind===kind&&e?.kind===kind&&safe({...b,production_hold:true})&&v.body_sha256===digest(b)&&rec.fact_id==='fop_product_model_'+digest([keys.map(key=>p[key]),approval_ref,kind,r.receipt_id])&&eq(e[k],value);};
  if(history.filter(rec=>exact(rec,'WORK_CLAIM',w)).length!==1||history.filter(rec=>exact(rec,'WORK_RECEIPT',r)).length!==1)return false;
  const effect=await journal.readCurrentSpringBandNEffectState(input);
  return !!effect&&effect.receipt_id===r.receipt_id&&effect.modeled_placement_effect_verified===true&&effect.actual_consumption===false&&eq(await readHistory(),history);
 }catch{return false;}
}
export function prepareManagerLocalJointSideBandPAssetV1({pool,writerPool,installation,consent,current,serviceCurrent,readAdmission,fieldSource,journal}){
 const initial=structuredClone(readAdmission()),d=initial?.sowing_devices,x=d?.side_band_p,w=initial?.modeled_work,c=structuredClone(consent),p=c?.scope,{program_fact_id,...scope}=p??{},field=Object.fromEntries(keys.slice(0,4).map(k=>[k,p?.[k]])),device=x?.device_id;
 const limit=w?.work_limits?.find(v=>v.candidate_id===candidate_id),approval=w?.generic_joint_side_band_p_approval_ref;
 if(process.env.NODE_ENV==='production'||!pool||!writerPool||pool===writerPool||!validManagerLocalGenericSowingDeviceAdmissionV1(initial)||!same(p,p)||!id(approval)||!id(device)||typeof x?.ready!=='boolean'||!num(x.initial_stock_kg)||!num(x.unit_price)||x.currency!==limit?.currency||
 c.test_only!==true||c.production_hold!==true||c.physical_execution!==false||(c.action_authority!==undefined&&c.action_authority!==false)||c.owner_ref!==initial.approval_ref||c.generic_joint_side_band_p_approval_ref!==approval||!validGenericCapabilitySetPolicyV1(c)||!validProductGenericSowingWorkLimitsV1(c.work_limits,!!w.generic_spring_band_n_approval_ref,true)||!eq(c.work_limits,w.work_limits)||!ms(c.valid_until_ms)||c.valid_until_ms>d.valid_until_ms||
 ![current,serviceCurrent,readAdmission,installation?.readDeviceBinding,installation?.readConnectionGrant,fieldSource?.readCurrentPBandAdmission,fieldSource?.assertPBandAdmissionCurrent,fieldSource?.assertSeedPathCurrent,fieldSource?.assertJointSowingSourceCurrent,fieldSource?.assertSourceCurrent,journal?.readWorkReceiptState].every(f=>typeof f==='function'))throw Error('ISOLATED_JOINT_SIDE_BAND_P_ASSET_ADMISSION_REQUIRED');
 let closed=false,serial=Promise.resolve(),issued=null,lastHoldReason=null;
 const hold=reason=>{if(reason!==lastHoldReason){lastHoldReason=reason;console.log('LOCAL_JOINT_P_INITIALIZATION_HOLD',JSON.stringify({reason,test_only:true,action_authority:false}));}return null;};
 const live=()=>{try{if(closed||current()!==true||Date.now()>=c.valid_until_ms)return false;const a=readAdmission();return validManagerLocalGenericSowingDeviceAdmissionV1(a)&&eq(a,initial)&&Date.now()<c.valid_until_ms;}catch{return false;}};
 const authorized=async()=>live()&&await serviceCurrent()===true&&live();
 const lock=fn=>{const n=serial.then(fn);serial=n.catch(()=>{});return n.catch(()=>null);};
 const raw=(m,t=null)=>readManagerLocalSimulatedRawV1(pool,field,device,m,false,t);
 const resource_ref='TEST_ONLY-stock-'+sha(x.resource_approval_ref+'|P_STOCK').slice(0,24);
 const readBinding=async()=>{const b=await installation.readDeviceBinding(device);return b?.device_id===device&&b.template_code==='simulated_phosphorus_applicator'&&b.role==='P_STOCK'&&hex(b.native_binding_sha256)&&ms(b.field_bound_ts_ms)&&await authorized()?b:null;};
 const admission=()=>{const a=fieldSource.readCurrentPBandAdmission();return a&&safe(a)&&a.candidate_id===candidate_id&&a.device_id===device&&same({...a.scope,program_fact_id:a.program_fact_id},p)&&a.actor_id===c.actor_id&&a.approval_ref===x.approval_ref&&a.connection_approval_ref===d.approval_ref&&a.resource_ref===resource_ref&&a.source_original_sha256===x.source_original_sha256&&a.duration_ms===x.duration_ms&&a.max_age_ms===x.max_age_ms&&a.valid_until_ms<=c.valid_until_ms?a:null;};
 const ingest=async(metric,unit,value,t)=>{if(!await authorized())throw Error('MODEL_BAND_REVOKED');try{return await ingestTelemetryV1(writerPool,{tenant_id:p.tenant_id,device_id:device,metric,unit,value,ts_ms:t},{source,project_id:p.project_id,group_id:p.group_id,field_id:p.field_id,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});}catch(e){if(typeof value!=='number'&&e.message==='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')return null;throw e;}};
 const metrics=(a,stock)=>[['placement_mode','id','SIDE_BANDED_MODEL'],['band_depth','cm',x.band_depth_cm],['band_width','cm',x.band_width_cm],['band_spacing','cm',x.band_spacing_cm],['application_throughput','kg/h',x.throughput_kg_h],['application_duration','ms',x.duration_ms],['stock_quantity','kg',stock],['ready','bool',x.ready?1:0],['model_band_source_sha256','sha256',x.source_original_sha256],['product_lot_ref','id',a.product_lot_ref],['product_lot_sha256','sha256',a.product_lot_sha256],['unit_price',x.currency+'/kg',x.unit_price],['seed_row_side_offset','cm',x.band_side_offset_cm],['seed_path_ref','id',a.seed_path_ref],['seed_path_sha256','sha256',a.seed_path_sha256]];
 const assertAdmission=async a=>eq(admission(),a)&&await fieldSource.assertPBandAdmissionCurrent(a)===true&&await authorized();
 async function load(a,expected=null){const rows=await readManagerLocalSimulatedRawBatchV1(pool,field,device,metrics(a,0).map(([m])=>m));if(!rows||rows.some(r=>!r))return null;if(rows.every(r=>r.absent))return {absent:true};if(rows.some(r=>r.absent))return null;const stock=rows[6].value,t=rows[6].max,mspec=metrics(a,expected??stock);return num(stock)&&stock<=x.initial_stock_kg&&rows.every((r,i)=>r.max===t&&r.unit===mspec[i][1]&&r.value===mspec[i][2])?{stock,t,rows}:null;}
 async function retain(ref,src,type,payload,t){await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[ref,new Date(t).toISOString(),src,JSON.stringify({type,payload})]);const r=await fact(pool,ref);return r&&r.source===src&&at(r.occurred_at)===t&&eq(r.record_json,{type,payload})?envelope(r):null;}
 // Public callers always perform the original initial full check.
 // Only refresh's immediately preceding same-lock read of an already
 // existing stock can pass the private start pin. No write has occurred
 // and no pin is retained or shared across calls. Native proof and final
 // full independent source/binding/raw stock rechecks always run.
 async function readCurrentBandSourceEvidence(){return readBandSourceEvidence(null);}
 async function readBandSourceEvidence(start){try{
  if(!await authorized())return null;
  const a=start?.admission??admission(),b=start?.binding??await readBinding();
  if(!a||!b||(start?!eq(admission(),a)||!start.stock||start.stock.absent:!await assertAdmission(a)))return hold('P_ADMISSION_OR_NATIVE_BINDING_NOT_CURRENT');
  // The normal coupled host's exact independent source check has just
  // succeeded. The nested native planner's repeated liveness and seed path
  // reads use that same pin plus fresh authority; the full independent
  // admission is re-read after all native/retention work, and the exact
  // seed path is independently re-read before retention below. Never reuse
  // across calls; a different host without both pin ports keeps legacy checks.
  const scopedPins=typeof fieldSource.assertPBandPinCurrent==='function'&&typeof fieldSource.assertSeedPathPinCurrent==='function';
  const readPin=async v=>eq(v,a)&&eq(admission(),a)&&fieldSource.assertPBandPinCurrent(a)===true&&await authorized()&&eq(admission(),a)&&fieldSource.assertPBandPinCurrent(a)===true;
  const pathPin=async v=>fieldSource.assertSeedPathPinCurrent(v)===true&&await readPin(a)&&fieldSource.assertSeedPathPinCurrent(v)===true;
  const [proof,lot,s]=await Promise.all([readCurrentModeledBandApplicationResourceProofV1({db:pool,readAdmission:admission,assertSourceCurrent:scopedPins?readPin:assertAdmission,readConnectionGrant:installation.readConnectionGrant,assertSeedPathCurrent:scopedPins?pathPin:fieldSource.assertSeedPathCurrent}),fact(pool,a.product_lot_ref),start?.stock??load(a)]),cap=proof?.capability;
  if(cap?.status!=='READ_ONLY_MODELED_BAND_RESOURCE_CURRENT'||!lot||digest(lot.record_json)!==a.product_lot_sha256||!s||s.absent||s.stock!==cap.available_modeled_product_kg)return hold('P_INDEPENDENT_CAPABILITY_LOT_OR_STOCK_NOT_CURRENT');
  // Existing immutable capability: only the host with the explicit joint
  // admission/path checker can fold the two final independent source reads
  // into one. No new retention happens on this path; exact path bytes and
  // pins still checked now, and the full native/source recheck follows.
  const ref='model-band-resource-'+digest(cap),path=await fact(pool,a.seed_path_ref);
  const combinedSupported=scopedPins&&typeof fieldSource.assertPBandAndSeedPathCurrent==='function';
  const alreadyRetained=combinedSupported?await fact(pool,ref):null,combinedFinal=!!alreadyRetained;
  if(!path||path.source!=='test-only/independent-modeled-seed-path/v1'||digest(path.record_json)!==a.seed_path_sha256||!(combinedFinal?await pathPin(path.record_json.payload):await fieldSource.assertSeedPathCurrent(path.record_json.payload)))return hold('P_EXACT_SEED_PATH_NOT_CURRENT');
  // Never rewrite a conflict or duplicate INSERT. A new capability always
  // retains the original full independent path check before writing.
  const stored=await fact(pool,ref);
  if(combinedFinal&&!eq(stored,alreadyRetained))return hold('P_INDEPENDENT_CAPABILITY_LOT_OR_STOCK_NOT_CURRENT');
  const snapshot=stored?(stored.source===capSource&&at(stored.occurred_at)===cap.observed_at_ms&&eq(stored.record_json,{type:'modeled_band_resource_snapshot_v1',payload:cap})?envelope(stored):null):await retain(ref,capSource,'modeled_band_resource_snapshot_v1',cap,cap.observed_at_ms);
  // Final post-retention recheck from the original native binding and raw ledger.
  const [finalBinding,finalStock]=await Promise.all([readBinding(),load(a)]);
  if(!snapshot||!proof.snapshot||!eq(finalBinding,b)||!eq(finalStock,s))return hold('P_POST_RETENTION_NATIVE_PROOF_NOT_CURRENT');
  return snapshot&&proof.snapshot&&eq(finalBinding,b)&&eq(finalStock,s)&&(combinedFinal?eq(admission(),a)&&await fieldSource.assertPBandAndSeedPathCurrent(a,path.record_json.payload)===true&&await authorized():await assertAdmission(a))&&Date.now()<Math.min(cap.valid_until_ms,proof.snapshot.valid_until_ms)?{resource_snapshot:proof.snapshot,capability:snapshot,admission:structuredClone(a),lot:envelope(lot),seed_path:envelope(path),product_lot_sha256:a.product_lot_sha256,product_label:a.product_label,windows:structuredClone(a.windows),device_bound_at_ms:b.field_bound_ts_ms}:null;
 }catch{return null;}}
 async function refresh(){const a=admission(),b=await readBinding();if(!a||!b||!await assertAdmission(a))return hold('P_ADMISSION_OR_NATIVE_BINDING_NOT_CURRENT');const old=await load(a);if(!old)return hold('P_INDEPENDENT_RAW_STOCK_CONFLICT');if(!old.absent)return readBandSourceEvidence({admission:a,binding:b,stock:old});
  if(!await canInitializeJointPAfterPriorWorkV1({pool,journal,scope:p,actor_id:c.actor_id,approval_ref:c.approval_ref,required_n_approval_ref:w.generic_spring_band_n_approval_ref}))return hold('PRIOR_WORK_NOT_EXACTLY_SETTLED_OR_P_HISTORY_PRESENT');
  if(!await assertAdmission(a))return null;
  const t=Date.now();if(t<=b.field_bound_ts_ms||!(await raw('receipt_token'))?.absent||!(await raw('receipt_quantity'))?.absent)return null;
  for(const [m,u,v] of metrics(a,x.initial_stock_kg))await ingest(m,u,v,t);const result=await readCurrentBandSourceEvidence();if(result){lastHoldReason=null;console.log('LOCAL_JOINT_P_INITIALIZATION_RETAINED',JSON.stringify({status:'P_NATIVE_STOCK_AND_CAPABILITY_CURRENT',test_only:true,action_authority:false}));}return result;
 }
 const planning={mode:'TEST_ONLY',async readSimulatedResources(req){if(!same(req.scope,scope,keys.slice(0,6))||req.program_fact_id!==program_fact_id||!req.candidate_ids.includes(candidate_id))return null;const evidence=await readCurrentBandSourceEvidence();if(!evidence)return null;const r=evidence.resource_snapshot,cap=evidence.capability.record_json.payload;if(r?.source_ref!==cap.resource_source_ref||r.rows.length!==1||!await authorized())return null;const now=Date.now(),until=Math.min(r.valid_until_ms,cap.valid_until_ms);return now<until?{...r,valid_until_ms:until,rows:r.rows.map(row=>({...row,windows:row.windows.map(w=>({start_ms:Math.max(now,w.start_ms),end_ms:Math.min(until,w.end_ms)})).filter(w=>w.start_ms<w.end_ms)}))}:null;}};
 // The paired source is a separately approved current native model
 // capability; it is never synthesized from a scientific quantity.
 async function qualificationCurrent(q){
  try{const m=await readCurrentBandSourceEvidence(),cap=m?.capability.record_json.payload,joint=q&&await fact(pool,q.joint_source_ref),seed=await installation.readDeviceBinding(d.seed_drill_id);
   if(!m||!seed||seed.role!=='SEED_STOCK'||seed.template_code!=='simulated_seed_drill'||!hex(seed.native_binding_sha256)||!validModeledJointSideBandPQualificationV1(q,Date.now())||q.model_joint_side_band_p_approval_ref!==approval||q.approval_ref!==c.approval_ref||!same({...q.scope,program_fact_id:q.program_fact_id},p)||q.p_device_id!==device||q.seed_device_id!==d.seed_drill_id||q.p_device_bound_at_ms!==m.device_bound_at_ms||q.seed_device_bound_at_ms!==seed.field_bound_ts_ms||
    q.p_product_lot_ref!==m.lot.fact_id||q.p_product_lot_sha256!==m.product_lot_sha256||q.p_capability_ref!==m.capability.fact_id||q.p_capability_sha256!==digest(m.capability.record_json)||q.seed_path_ref!==m.seed_path.fact_id||q.seed_path_sha256!==digest(m.seed_path.record_json)||q.native_p_resource_source_ref!==cap.resource_source_ref||q.p_resource_ref!==resource_ref||q.p_quantity>cap.available_modeled_product_kg||
    !joint||joint.record_json?.payload?.source_approval_ref!==x.joint_source_approval_ref||digest(joint.record_json)!==q.joint_source_sha256||!await fieldSource.assertJointSowingSourceCurrent(envelope(joint))||!await fieldSource.assertSourceCurrent(q.source_event_ref)||!await retainedJointSideBandPProofV1(pool,q)||!await authorized())return false;
   issued={q:structuredClone(q),joint:envelope(joint)};return true;
  }catch{return false;}
 }
 const assertCurrent=q=>{try{return live()&&eq(issued?.q,q)&&Date.now()<q.valid_until_ms&&fieldSource.assertJointSowingSourceCurrent(issued.joint)===true;}catch{return false;}};
 // Only the original seeder's durable claim can acquire this P pin. No
 // second work claim, timer, command API or standalone P action exists.
 async function prepareJointRun(work){
  const q=work?.joint_side_band_p?.qualification;if(!q||!validatePreparedSimulatedMeasureIntegrityV1(work)||!await qualificationCurrent(q))return null;
  const a=admission(),b=await readBinding(),s=a&&await load(a),duration=minimumModeledBandRunMsV1(x,q.p_quantity),item=await journal.readWorkReceiptState({scope:p,actor_id:c.actor_id});
  if(!item?.work_pending||!s||s.absent||s.stock<q.p_quantity||s.t>work.prepared_at_ms||!b||b.field_bound_ts_ms!==q.p_device_bound_at_ms||!duration||q.minimum_joint_device_run_ms<duration||q.minimum_joint_device_run_ms>=q.minimum_joint_execution_budget_ms||!(await raw('receipt_token'))?.absent||!(await raw('receipt_quantity'))?.absent||!await authorized())return null;
  return {qualification_sha256:q.content_sha256,device_id:device,device_bound_at_ms:b.field_bound_ts_ms,stock_before:s.stock,stock_before_ref:s.rows[6].ref,stock_before_at_ms:s.t,native_binding_sha256:b.native_binding_sha256,minimum_device_run_ms:duration};
 }
 const fenceId=w=>'model-sowing-start-'+digest([p,c.approval_ref,w.input_sha256]);
 async function readFence(work){const r=await fact(pool,fenceId(work)),v=r?.record_json?.payload,j=v?.joint_p_pin,q=work?.joint_side_band_p?.qualification;
  if(r?.source!==runSource||r.record_json.type!=='modeled_sowing_run_started_v1'||!safe(v)||!same(v.scope,p)||v.approval_ref!==c.approval_ref||v.prepared_input_sha256!==work.input_sha256||v.source_proof_sha256!==work.model_sowing_proof.content_sha256||v.device_id!==d.seed_drill_id||v.device_bound_at_ms!==q?.seed_device_bound_at_ms||!j||j.qualification_sha256!==q.content_sha256||j.device_id!==device||j.device_bound_at_ms!==q.p_device_bound_at_ms||!id(j.stock_before_ref)||!num(j.stock_before)||j.stock_before<q.p_quantity||!ms(j.stock_before_at_ms)||j.stock_before_at_ms>work.prepared_at_ms||j.stock_before_at_ms<=q.p_device_bound_at_ms||!hex(j.native_binding_sha256)||!ms(v.fenced_at_ms)||at(r.occurred_at)!==v.fenced_at_ms)return null;
  const {content_sha256,...body}=v;return content_sha256===digest(body)?{...j,fenced_at_ms:v.fenced_at_ms}:null;
 }
 // Called exclusively by original seeder after its ONE actual shared timer.
 async function observeJointRun(work,pin,started_at_ms,completed_at_ms){
  const q=work.joint_side_band_p?.qualification,f=await readFence(work),a=admission(),b=await readBinding(),s=a&&await load(a);
  if(!q||!f||!eq({...pin,fenced_at_ms:f.fenced_at_ms},f)||!ms(started_at_ms)||!ms(completed_at_ms)||started_at_ms<f.fenced_at_ms||completed_at_ms>Date.now()||completed_at_ms>=work.valid_until_ms||completed_at_ms-started_at_ms<q.minimum_joint_device_run_ms||
   !s||s.absent||s.stock!==pin.stock_before||s.rows[6].ref!==pin.stock_before_ref||b?.native_binding_sha256!==pin.native_binding_sha256||!await qualificationCurrent(q)||!await authorized())return null;
  const observed_p_quantity=projectModeledBandAppliedKgV1(x,s.stock,q.p_quantity,completed_at_ms-started_at_ms);
  if(observed_p_quantity!==q.p_quantity||!(await raw('receipt_token'))?.absent||!(await raw('receipt_quantity'))?.absent||Date.now()>=work.valid_until_ms)return null;
  const geometry=[['modeled_placement_mode','id','SIDE_BANDED_MODEL'],['modeled_band_depth','cm',x.band_depth_cm],['modeled_band_width','cm',x.band_width_cm],['modeled_band_spacing','cm',x.band_spacing_cm],['modeled_band_side_offset','cm',x.band_side_offset_cm]],placement_raw_refs=[];
  for(const [m,u,v] of geometry){await ingest(m,u,v,completed_at_ms);const z=await raw(m,completed_at_ms);if(!z||z.absent||z.unit!==u||z.value!==v)return null;placement_raw_refs.push(z.ref+':'+digest([v,u,completed_at_ms]));}
  await ingest('receipt_token','sha256',work.input_sha256,completed_at_ms);await ingest('receipt_quantity','kg',observed_p_quantity,completed_at_ms);
  // Same exact original timestamp, independently read only after both
  // original raw writes, with per-metric duplicate refusal unchanged.
  const [token,qty]=await readManagerLocalSimulatedRawBatchV1(pool,field,device,['receipt_token','receipt_quantity'],false,completed_at_ms)??[];
  if(token?.value!==work.input_sha256||token.unit!=='sha256'||qty?.value!==observed_p_quantity||qty.unit!=='kg'||!await qualificationCurrent(q)||Date.now()>=work.valid_until_ms)return null;
  return {qualification_sha256:q.content_sha256,p_device_id:device,p_device_bound_at_ms:q.p_device_bound_at_ms,p_product_lot_ref:q.p_product_lot_ref,observed_p_quantity,quantity_unit:'KG_PRODUCT',observed_placement:'SIDE_BANDED_MODEL',observed_band_depth_cm:x.band_depth_cm,observed_band_width_cm:x.band_width_cm,observed_band_spacing_cm:x.band_spacing_cm,observed_side_offset_cm:x.band_side_offset_cm,placement_raw_refs,synchronized_operation:true};
 }
 const eventId=w=>'fop_product_model_'+digest([keys.map(k=>p[k]),c.approval_ref,'WORK_RECEIPT',w.receipt_id]);
 async function committed(r){const row=await fact(pool,eventId(r)),v=row?.record_json?.payload,b=v?.body,e=b?.event;return row?.source==='fop/autonomous/product-model/test-only/v1'&&row.record_json.type==='fop_autonomous_product_model_test_only_v1'&&same(v,p)&&same(b?.scope,p)&&v.approval_ref===c.approval_ref&&b.approval_ref===c.approval_ref&&v.kind==='WORK_RECEIPT'&&e?.kind==='WORK_RECEIPT'&&safe({...b,production_hold:true})&&v.body_sha256===digest(b)&&eq(e.receipt,r)?at(row.occurred_at):null;}
 // Independent P stock and placement reflect the same ORIGINAL joint
 // durable receipt. No success is returned before both effects verify.
 async function effect(r,write=false){
  if(!r?.joint_side_band_p||!validateObservedSimulatedMeasureReceiptIntegrityV1(r)||!await authorized())return null;
  const w=r.prepared,q=w.joint_side_band_p.qualification,run=r.model_sowing_run,commit=await committed(r),f=await readFence(w),b=await readBinding(),lot=await fact(pool,q.p_product_lot_ref);
  // Completed paired custody is history. A new scientific seed path or an
  // expired application window cannot undo an already verified exact effect.
  // Current independent owner/native connection and exact retained lot/raw
  // bytes still apply. Only a new effect write needs live source admission.
  if(!commit||!f||!b||b.field_bound_ts_ms!==q.p_device_bound_at_ms||b.native_binding_sha256!==f.native_binding_sha256||!lot||lot.source!=='test-only/independent-modeled-fertilizer-lot/v1'||digest(lot.record_json)!==q.p_product_lot_sha256||!await retainedModeledSowingProofV1(pool,run)||!await retainedJointPRunPlacementV1(pool,run)||!await authorized())return null;
  const before=f.stock_before,amount=r.joint_side_band_p.quantity,after=before-amount;if(!num(after))return null;
  const rows=(await pool.query("SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE source=$1 AND record_json#>>'{payload,receipt_id}'=$2 LIMIT 2",[effectSource,r.receipt_id])).rows;if(rows.length>1)return null;
  const existing=rows[0]?.record_json?.payload;let t=existing?.observed_at_ms;
  if(!existing){const a=admission();if(!write||!a||a.product_lot_ref!==q.p_product_lot_ref||a.product_lot_sha256!==q.p_product_lot_sha256||!await assertAdmission(a)||!(await raw('placement_receipt_token'))?.absent||!(await raw('modeled_applied_product_kg'))?.absent)return null;
   const prior=await load(a);if(!prior||prior.absent||prior.stock!==before||prior.rows[6].ref!==f.stock_before_ref)return null;
   t=Date.now();if(t<=Math.max(commit,prior.t)){await new Promise(r=>setTimeout(r,2));t=Date.now();}if(t<=commit||t<=prior.t||t>=c.valid_until_ms||!await authorized())return null;
   const fence='model-joint-side-band-p-effect-start-'+digest([p,c.approval_ref,r.receipt_id]),pin={...flags,scope:p,receipt_id:r.receipt_id,receipt_sha256:digest(r),stock_before_ref:f.stock_before_ref,observed_at_ms:t};
   const once=await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[fence,new Date(t).toISOString(),runSource,JSON.stringify({type:'modeled_joint_side_band_p_effect_started_v1',payload:pin})]);if(once.rows.length!==1||once.rows[0].fact_id!==fence)return null;
   for(const [m,u,v] of metrics(a,after))await ingest(m,u,v,t);
   await ingest('placement_receipt_token','sha256',digest(r),t);await ingest('modeled_applied_product_kg','kg',amount,t);
  }
  if(!ms(t)||t<commit)return null;
  // All three completion records share the same precise retained timestamp.
  // Use the existing per-metric exact raw validator in a single fresh SQL
  // snapshot; keep the independent before-stock read and final grant/binding.
  const old=await raw('stock_quantity',f.stock_before_at_ms);
  const [stock,marker,applied]=await readManagerLocalSimulatedRawBatchV1(pool,field,device,['stock_quantity','placement_receipt_token','modeled_applied_product_kg'],false,t)??[];
  if(!old||old.absent||old.ref!==f.stock_before_ref||old.unit!=='kg'||old.value!==before||old.max!==f.stock_before_at_ms||!stock||stock.absent||stock.unit!=='kg'||stock.value!==after||!marker||marker.absent||marker.unit!=='sha256'||marker.value!==digest(r)||!applied||applied.absent||applied.unit!=='kg'||applied.value!==amount)return null;
  const application_event_ref='obs_'+sha([p.tenant_id,p.field_id,device,'modeled_applied_product_kg',t,applied.ref].join('|')),obs=await fact(pool,application_event_ref),v=obs?.record_json?.payload;
  if(obs?.source!=='simulator'||obs.record_json.type!=='device_observation_v1'||!same(obs.record_json.entity,field,keys.slice(0,4))||obs.record_json.entity.device_id!==device||v?.source_fact_id!==applied.ref||v.metric!=='modeled_applied_product_kg'||v.value!==amount||v.unit!=='kg'||v.observed_at_ts_ms!==t||v.source_lane!=='SIMULATED_DEV_ONLY'||v.dev_source!=='DEVICE_SIMULATOR_V1'||v.is_simulated!==true||v.formal_eligible!==false||!await authorized())return null;
  const retained_at_ms=existing?.retained_at_ms??Date.now(),body={...flags,scope:p,actor_id:c.actor_id,consent_ref:c.approval_ref,model_joint_side_band_p_approval_ref:approval,receipt_id:r.receipt_id,receipt_sha256:digest(r),run_sha256:run.content_sha256,qualification_sha256:q.content_sha256,p_device_id:device,p_device_bound_at_ms:b.field_bound_ts_ms,p_product_lot_ref:q.p_product_lot_ref,placement:'SIDE_BANDED_MODEL',stock_before:before,stock_after:after,stock_before_ref:f.stock_before_ref,stock_after_ref:stock.ref,placement_token_ref:marker.ref,applied_quantity_ref:applied.ref,application_event_ref,observed_at_ms:t,retained_at_ms,semantics:'INDEPENDENT_MODELED_JOINT_SIDE_BAND_P_STOCK_PLACEMENT_NOT_ACTUAL'},content_sha256=digest(body),payload={...body,content_sha256};
  if(!ms(retained_at_ms)||retained_at_ms<t||retained_at_ms>Date.now()||!eq(await readBinding(),b)||!await authorized())return null;
  return existing?eq(existing,payload)&&rows[0].fact_id==='model-joint-side-band-p-effect-'+content_sha256&&rows[0].record_json.type==='modeled_joint_side_band_p_effect_v1'&&at(rows[0].occurred_at)===retained_at_ms?application_event_ref:null:await retain('model-joint-side-band-p-effect-'+content_sha256,effectSource,'modeled_joint_side_band_p_effect_v1',payload,retained_at_ms)?application_event_ref:null;
 }
 const binding={scope,program_fact_id,candidate_id,kind,resource_ref,device_id:device,source,max_age_ms:x.max_age_ms,capability_metric:'ready',price_metric:'unit_price',currency:x.currency,receipt_token_metric:'receipt_token',receipt_quantity_metric:'receipt_quantity'};
 return Object.freeze({planning,binding,readCurrentBandSourceEvidence,refreshResourceState:()=>lock(refresh),qualificationCurrent,assertCurrent,prepareJointRun,observeJointRun,applyModeledReceipt:r=>lock(()=>effect(r,true)),confirmModeledReceiptEffect:async r=>!!await effect(r,false),close:async()=>{closed=true;issued=null;await serial;}});
}
