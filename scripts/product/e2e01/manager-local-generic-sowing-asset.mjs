// Original native seeder stock + one independently admitted generic sowing
// model run. Product/ADR own scientific provenance and lot authorization.
// No real operation, actual stock/cost, physical soil observation or new
// controller/registry. The only writes are existing simulated raw telemetry
// and the original FOP typed independent run fact.
import {createHash} from 'node:crypto';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {createManagerConnectedSimulatedResourcePlanningPortV1} from '../../../apps/server/src/services/manager_simulated_device_resource_reader_v1.ts';
import {validGenericCapabilitySetPolicyV1,validGenericModeledIrrigationPolicyV1} from '../../../apps/server/src/domain/program/manager_autonomous_native_checkpoint_store_v1.ts';
import {ingestTelemetryV1} from '../../../apps/server/src/services/telemetry_ingest_service_v1.ts';
import {validatePreparedSimulatedMeasureIntegrityV1,validateObservedSimulatedMeasureReceiptIntegrityV1,validModeledSowingSourceProofV1,validModeledSowingRunProofV1,retainedModeledSowingProofV1} from '../../../apps/server/src/services/manager_simulated_measure_receipt_v1.ts';
import {validManagerLocalGenericSowingDeviceAdmissionV1,readManagerLocalSimulatedRawV1,readManagerLocalSimulatedRawBatchV1} from './manager-local-simulated-devices.mjs';
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'],same=(a,b,ks=keys)=>ks.every(k=>a?.[k]===b?.[k]&&id(a[k]));
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false};
const whole=x=>Number.isSafeInteger(x)&&x>=0,positive=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),eq=(a,b)=>digest(a)===digest(b),sha=x=>createHash('sha256').update(x).digest('hex');
const safe=x=>Object.entries(flags).every(([k,v])=>x?.[k]===v),at=x=>x instanceof Date?x.getTime():typeof x==='string'?Date.parse(x):NaN;
const source='device_simulator_v1',candidate_id='SOWING_REFERENCE',kind='SOWING';
const semantics='INDEPENDENT_MODELED_SEEDER_RUN_NOT_ACTUAL';
export function minimumModeledSeederRunMsV1(spec,quantity){
 if(!whole(quantity)||!quantity||!positive(spec?.throughput_seeds_per_h)||!whole(spec.minimum_device_run_ms)||spec.minimum_device_run_ms<=0)return null;
 const t=Math.max(spec.minimum_device_run_ms,Math.ceil(quantity*3600000/spec.throughput_seeds_per_h));
 return whole(t)&&t>0&&t<spec.duration_ms?t:null;
}
export function projectModeledSeederObservedQuantityV1(spec,before,requested,elapsed){
 if(!whole(before)||!whole(requested)||!requested||!whole(elapsed)||!positive(spec?.throughput_seeds_per_h)||elapsed<spec.minimum_device_run_ms)return null;
 const observed=Math.min(before,requested,Math.floor(spec.throughput_seeds_per_h*elapsed/3600000));
 return whole(observed)&&observed>0?observed:null;
}
export function prepareManagerLocalGenericSowingAssetV1({pool,writerPool,installation,consent,current,serviceCurrent,readAdmission,fieldSource,journal,readCombinedResources,assertPriorSpringBandEffect,jointSideBandP}){
 const initial=structuredClone(readAdmission()),d=initial?.sowing_devices,x=d?.seed,w=initial?.modeled_work,c=structuredClone(consent),p=c?.scope,{program_fact_id,...scope}=p??{},field=Object.fromEntries(keys.slice(0,4).map(k=>[k,p?.[k]])),device=d?.seed_drill_id,combined=w?.generic_capability_set_approval_ref!==undefined,band=w?.generic_spring_band_n_approval_ref!==undefined,joint=w?.generic_joint_side_band_p_approval_ref!==undefined,water=w?.generic_model_approval_ref!==undefined;
 if(process.env.NODE_ENV==='production'||!validManagerLocalGenericSowingDeviceAdmissionV1(initial)||!same(p,p)||c.test_only!==true||c.production_hold!==true||c.physical_execution!==false||(c.action_authority!==undefined&&c.action_authority!==false)||!id(c.actor_id)||c.owner_ref!==initial.approval_ref||c.generic_sowing_approval_ref!==w.generic_sowing_approval_ref||!id(c.approval_ref)||!eq(c.work_limits,w.work_limits)||c.max_model_water_m3!==w.max_model_water_m3||c.max_model_operations!==w.max_model_operations||!validGenericCapabilitySetPolicyV1(c)||
 (water?(!validGenericModeledIrrigationPolicyV1(c)||!['generic_model_approval_ref','generic_model_allowed_kinds','generic_model_max_cost','generic_model_currency'].every(k=>eq(c[k],w[k]))):c.max_model_water_m3!==0||c.max_model_operations!==0)||(combined&&!['generic_capability_set_approval_ref','generic_capability_kinds'].every(k=>eq(c[k],w[k])))||(band&&(c.generic_spring_band_n_approval_ref!==w.generic_spring_band_n_approval_ref||typeof assertPriorSpringBandEffect!=='function'||typeof readCombinedResources!=='function'))||(joint&&(c.generic_joint_side_band_p_approval_ref!==w.generic_joint_side_band_p_approval_ref||typeof readCombinedResources!=='function'||!jointSideBandP||![jointSideBandP.qualificationCurrent,jointSideBandP.assertCurrent,jointSideBandP.prepareJointRun,jointSideBandP.observeJointRun,jointSideBandP.applyModeledReceipt,jointSideBandP.confirmModeledReceiptEffect].every(fn=>typeof fn==='function')))||c.reference_only===true||!whole(c.created_at_ms)||!whole(c.valid_until_ms)||c.valid_until_ms>d.valid_until_ms||
  !pool||!writerPool||pool===writerPool||!installation||!journal||![current,serviceCurrent,readAdmission,fieldSource?.assertSourceCurrent,fieldSource?.readCurrentModeledSowingProof,fieldSource?.assertModeledSowingProofCurrent,fieldSource?.readCurrentSeedLot,fieldSource?.assertSeedLotCurrent,installation.readConnectionGrant,installation.readDeviceBinding,journal.readWorkReceiptState].every(f=>typeof f==='function'))throw Error('ISOLATED_GENERIC_SOWING_ASSET_ADMISSION_REQUIRED');
 let closed=false,serial=Promise.resolve(),queued=0,runStarted=false,issuedLot=null;
 const live=()=>{try{if(closed||current()!==true||Date.now()>=c.valid_until_ms)return false;const a=readAdmission();return validManagerLocalGenericSowingDeviceAdmissionV1(a)&&eq(a,initial)&&Date.now()<c.valid_until_ms;}catch{return false;}};
 const authorized=async()=>live()&&await serviceCurrent()===true&&live();
 const lock=fn=>{queued++;const next=serial.then(fn).finally(()=>{queued--;});serial=next.catch(()=>{});return next.catch(()=>null);};
 const resource_ref='TEST_ONLY-stock-'+sha(d.resource_approval_ref+'|SEED_STOCK').slice(0,24);
 const readLot=async()=>{
  const l=await fieldSource.readCurrentSeedLot();
  if(!l||l.lot_code!==x.lot_code||![l.seed_lot_ref,l.seed_quality_ref].every(id)||l.seed_lot_ref===l.seed_quality_ref||![l.seed_lot_sha256,l.seed_quality_sha256].every(hex)||!whole(l.valid_until_ms)||Date.now()>=l.valid_until_ms||fieldSource.assertSeedLotCurrent(l)!==true||!await authorized())return null;
  const rows=(await pool.query('SELECT fact_id,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[[l.seed_lot_ref,l.seed_quality_ref]])).rows;
  if(rows.length!==2||digest(rows.find(r=>r.fact_id===l.seed_lot_ref)?.record_json)!==l.seed_lot_sha256||digest(rows.find(r=>r.fact_id===l.seed_quality_ref)?.record_json)!==l.seed_quality_sha256||fieldSource.assertSeedLotCurrent(l)!==true||!await authorized())return null;
  return structuredClone(l);
 };
 const lotMatches=(proof,l)=>!!proof&&!!l&&['seed_lot_ref','seed_lot_sha256','seed_quality_ref','seed_quality_sha256'].every(k=>proof[k]===l[k]);
 const readBinding=async()=>{const b=await installation.readDeviceBinding(device);return b?.device_id===device&&b.template_code==='simulated_seed_drill'&&b.role==='SEED_STOCK'&&hex(b.native_binding_sha256)&&whole(b.field_bound_ts_ms)&&whole(b.admitted_since_ms)&&await authorized()?b:null;};
 const readResourceAdmission=()=>live()?{actor_id:c.actor_id,admission:{scope,program_fact_id,source,valid_until_ms:Math.min(c.valid_until_ms,d.valid_until_ms),roles:{SEED_STOCK:{resource_ref,max_age_ms:x.max_age_ms,duration_ms:x.duration_ms,windows:[{start_ms:c.created_at_ms,end_ms:c.valid_until_ms}]}},readCurrentDeviceIds:()=>live()?[device]:null}}:null;
 const native=createManagerConnectedSimulatedResourcePlanningPortV1({db:pool,scope,program_fact_id,actor_id:c.actor_id,consent_valid_until_ms:c.valid_until_ms,grantCurrent:authorized,readConnectionGrant:installation.readConnectionGrant,readResourceAdmission});
 const raw=(metric,unique=false,t=null)=>readManagerLocalSimulatedRawV1(pool,field,device,metric,unique,t);
 const metrics=[['stock_quantity','seed'],['ready','bool'],['unit_price',x.currency+'/seed'],['seed_throughput','seed/h'],['seed_lot_code','id'],['model_seed_source','sha256']];
 const target=stock=>[stock,x.ready?1:0,x.unit_price,x.throughput_seeds_per_h,x.lot_code,x.source_original_sha256];
 const ingest=async(metric,unit,value,when)=>{
  try{return await ingestTelemetryV1(writerPool,{tenant_id:p.tenant_id,device_id:device,metric,unit,value,ts_ms:when},{source,project_id:p.project_id,group_id:p.group_id,field_id:p.field_id,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});}
  catch(e){if(typeof value!=='number'&&e?.message==='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')return null;throw e;}
 };
 const loadStock=async(b,stock=null)=>{
  const rows=await readManagerLocalSimulatedRawBatchV1(pool,field,device,metrics.map(([m])=>m));
  if(!rows||rows.some(r=>!r))return null;if(rows.every(r=>r.absent))return {absent:true,rows};
  if(rows.some(r=>r.absent)||!whole(rows[0].value)||rows[0].value>x.initial_stock)return null;
  const t=rows[0].max,values=target(stock??rows[0].value);
  if(t<=b.field_bound_ts_ms||t<b.admitted_since_ms||Date.now()-t>=x.max_age_ms||rows.some((r,i)=>r.max!==t||r.unit!==metrics[i][1]||r.value!==values[i]))return null;
  return {absent:false,rows,at:t,stock:rows[0].value,pin:digest(rows.map(r=>[r.ref,r.unit,r.value,r.max]))};
 };
 const eventId=(k,suffix)=>'fop_product_model_'+digest([keys.map(k=>p[k]),c.approval_ref,k,suffix]);
 async function readWorkEvent(k,work){
  const id=eventId(k,work.receipt_id),rows=(await pool.query('SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[id])).rows,r=rows[0],v=r?.record_json?.payload,b=v?.body,e=b?.event;
  return rows.length===1&&r.fact_id===id&&r.source==='fop/autonomous/product-model/test-only/v1'&&r.record_json.type==='fop_autonomous_product_model_test_only_v1'&&same(v,p)&&same(b?.scope,p)&&v.approval_ref===c.approval_ref&&b.approval_ref===c.approval_ref&&v.kind===k&&e?.kind===k&&b.test_only===true&&b.physical_execution===false&&b.action_authority===false&&digest(b)===v.body_sha256&&eq(k==='WORK_CLAIM'?e.prepared:e.receipt,work)&&whole(at(r.occurred_at))?{committed_at_ms:at(r.occurred_at)}:null;
 }
 async function existingWork(){
  const q=await pool.query(`SELECT fact_id FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json->>'type'='fop_autonomous_product_model_test_only_v1' AND ${keys.map((k,i)=>`record_json#>>'{payload,${k}}'=$${i+1}`).join(' AND ')} AND record_json#>>'{payload,approval_ref}'=$8 AND record_json#>>'{payload,kind}' IN ('WORK_CLAIM','WORK_RECEIPT') LIMIT 1`,[...keys.map(k=>p[k]),c.approval_ref]);
  return q.rows.length>0;
 }
 const nowAfter=async(t)=>{let n=Date.now();if(n<=t){await new Promise(r=>setTimeout(r,2));n=Date.now();}return n>t?n:null;};
 async function publishStock(b,stock,when){
  if(!whole(stock)||stock>x.initial_stock||!whole(when)||when<=b.field_bound_ts_ms||when<b.admitted_since_ms||!eq(await readBinding(),b)||!await authorized())return false;
  const values=target(stock);
  for(const [i,[metric,unit]] of metrics.entries()){if(!await authorized())return false;await ingest(metric,unit,values[i],when);}
  const retained=await loadStock(b,stock);return !!retained&&!retained.absent&&retained.at===when&&eq(await readBinding(),b)&&await authorized();
 }
 async function refreshResourceState(){
  if(!await authorized()||!await readLot())return null;const b=await readBinding();if(!b)return null;
  const old=await loadStock(b);if(!old)return null;
  if(!old.absent)return old.pin;
  // Native independently admitted stock may initialize only before any
  // original work, not once a receipt or uncertain execution exists.
  if(await existingWork()||!(await raw('receipt_token'))?.absent||!(await raw('receipt_quantity'))?.absent)return null;
  const when=await nowAfter(Math.max(b.field_bound_ts_ms,b.admitted_since_ms));return when&&await publishStock(b,x.initial_stock,when)?(await loadStock(b,x.initial_stock))?.pin??null:null;
 }
 // The private pin belongs only to the enclosing seed evidence read.
 // Never let callers supply a pin, or reuse one across calls. The native
 // planner and all original independent final exact checks still run.
 async function readSeedResourceSnapshot(req,pin=null){
  if(!same(req.scope,scope,keys.slice(0,6))||req.program_fact_id!==program_fact_id||!req.candidate_ids.includes(candidate_id)||!await authorized())return null;
  const lot=pin?pin.lot:await readLot(),b=pin?pin.b:await readBinding(),stock=pin?pin.stock:b&&await loadStock(b);if(!lot||!b||!stock||stock.absent)return null;
  const r=await native.readSimulatedResources(req),row=r?.rows?.find(y=>y.candidate_id===candidate_id),expiry=Math.min(r?.valid_until_ms??0,stock.at+x.max_age_ms,lot.valid_until_ms);
  if(!row||row.resource_ref!==resource_ref||row.quantity_unit!=='SEEDS'||row.available_quantity!==stock.stock||row.duration_ms!==x.duration_ms||Date.now()>=expiry||!eq(await readBinding(),b)||!eq(await loadStock(b),stock)||!eq(await readLot(),lot)||!await authorized())return null;
  return {...r,source_ref:'sim-seed-resource-'+digest([r.source_ref,stock.pin,b.native_binding_sha256,lot.seed_lot_sha256,lot.seed_quality_sha256,d.source_approval_ref]),valid_until_ms:expiry,rows:[{...row,windows:row.windows.map(w=>({...w,end_ms:Math.min(w.end_ms,expiry)})).filter(w=>w.start_ms<w.end_ms)}]};
 }
 const planning={mode:'TEST_ONLY',readSimulatedResources:req=>readSeedResourceSnapshot(req)};
 async function readCurrentSeedResourceEvidence(){
  if(!await authorized())return null;const b=await readBinding(),lot=await readLot(),s=b&&await loadStock(b);
  if(!b||!lot||!s||s.absent)return null;
  const r=await readSeedResourceSnapshot({scope,program_fact_id,candidate_ids:[candidate_id]},{lot,b,stock:s});if(!r||!await authorized()||!eq(await readBinding(),b)||!eq(await loadStock(b),s))return null;
  const body={...flags,scope,program_fact_id,status:'READ_ONLY_MODELED_SEEDER_RESOURCE_CURRENT',semantics:'INDEPENDENT_CURRENT_MODELED_SEEDER_RESOURCE_NOT_EXECUTION',candidate_id,device_id:device,device_bound_at_ms:b.field_bound_ts_ms,resource_ref,native_resource_source_ref:r.source_ref,observed_at_ms:s.at,valid_until_ms:r.valid_until_ms,available_modeled_seeds:s.stock,source_approval_ref:d.source_approval_ref,seed_lot_ref:lot.seed_lot_ref,seed_lot_sha256:lot.seed_lot_sha256,seed_quality_ref:lot.seed_quality_ref,seed_quality_sha256:lot.seed_quality_sha256,lot_code:lot.lot_code,native_binding_sha256:b.native_binding_sha256,stock_before_ref:s.rows[0].ref};
  const fact_id='model-seeder-resource-'+digest(body),source='test-only/independent-modeled-seeder-resource-proof/v1',record_json={type:'modeled_seeder_resource_snapshot_v1',payload:body},occurred_at=new Date(s.at).toISOString();
  await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[fact_id,occurred_at,source,JSON.stringify(record_json)]);
  const rows=(await pool.query('SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE fact_id=$1 LIMIT 2',[fact_id])).rows;
  return rows.length===1&&rows[0].source===source&&at(rows[0].occurred_at)===s.at&&eq(rows[0].record_json,record_json)&&await authorized()?{capability:{fact_id,source,record_json,occurred_at},binding:b,lot,resource:r}:null;
 }
 const resourceRead=readCombinedResources??planning.readSimulatedResources;
 const requiredRun=proof=>{const seed=minimumModeledSeederRunMsV1(x,proof?.quantity);return seed?Math.max(seed,proof?.joint_side_band_p?.minimum_joint_device_run_ms??0):null;};
 const pairedCurrent=async proof=>proof?.joint_side_band_p?joint&&await jointSideBandP.qualificationCurrent(proof.joint_side_band_p):true;
 const pairedEffectCurrent=async r=>r?.joint_side_band_p?joint&&await jointSideBandP.confirmModeledReceiptEffect(r):true;
 const priorBandCurrent=async rows=>!band?rows.length===0:rows.length===1&&rows[0]?.prepared?.candidate_id==='N_BASE_REFERENCE'&&rows[0]?.prepared?.model_spring_band_n?.model_work_approval_ref===c.generic_spring_band_n_approval_ref&&await assertPriorSpringBandEffect(rows[0])===true;
 const assertModeledSowingProofCurrent=proof=>{try{return live()&&!!issuedLot&&issuedLot.proof_sha256===proof?.content_sha256&&Date.now()<issuedLot.lot.valid_until_ms&&lotMatches(proof,issuedLot.lot)&&fieldSource.assertSeedLotCurrent(issuedLot.lot)===true&&fieldSource.assertModeledSowingProofCurrent(proof)===true&&(!proof.joint_side_band_p||joint&&jointSideBandP.assertCurrent(proof.joint_side_band_p));}catch{return false;}};
 const assertSourceCurrent=async ref=>await authorized()&&await fieldSource.assertSourceCurrent(ref)===true&&await authorized();
 async function readCurrentModeledSowingProof(input){
  const proof=await fieldSource.readCurrentModeledSowingProof(input),lot=await readLot();
  if(!lotMatches(proof,lot)||!live()||fieldSource.assertModeledSowingProofCurrent(proof)!==true||proof.model_sowing_approval_ref!==c.generic_sowing_approval_ref||proof.minimum_device_run_ms!==requiredRun(proof)||!await pairedCurrent(proof)||proof.minimum_device_run_ms>=proof.minimum_execution_budget_ms||!await retainedModeledSowingProofV1(pool,proof)||!await authorized()||fieldSource.assertSeedLotCurrent(lot)!==true)return null;
  issuedLot={proof_sha256:proof.content_sha256,lot:structuredClone(lot)};return assertModeledSowingProofCurrent(proof)?proof:null;
 }
 const startFactId=work=>'model-sowing-start-'+digest([p,c.approval_ref,work.input_sha256]);
 async function readStart(work,run=null){const factRef=startFactId(work),rows=(await pool.query('SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[factRef])).rows,r=rows[0],v=r?.record_json?.payload;
  return rows.length===1&&r.fact_id===factRef&&r.source==='test-only/independent-modeled-sowing-run/v1'&&r.record_json?.type==='modeled_sowing_run_started_v1'&&same(v?.scope,p)&&v.approval_ref===c.approval_ref&&v.prepared_input_sha256===work.input_sha256&&v.source_proof_sha256===work.model_sowing_proof.content_sha256&&v.device_id===device&&v.device_bound_at_ms===work.device_bound_at_ms&&safe(v)&&whole(v.fenced_at_ms)&&at(r.occurred_at)===v.fenced_at_ms&&(!combined||(id(v.stock_before_ref)&&whole(v.stock_before)&&whole(v.stock_before_at_ms)&&v.stock_before_at_ms<=work.prepared_at_ms&&v.stock_before_at_ms>work.device_bound_at_ms&&v.stock_before===x.initial_stock&&v.stock_before>=work.quantity&&v.resource_source_ref===work.resource_source_ref))&&(!work.joint_side_band_p?!v.joint_p_pin:joint&&v.joint_p_pin?.qualification_sha256===work.joint_side_band_p.qualification.content_sha256&&id(v.joint_p_pin.stock_before_ref)&&Number.isFinite(v.joint_p_pin.stock_before)&&v.joint_p_pin.stock_before>=work.joint_side_band_p.qualification.p_quantity)&&hex(v.content_sha256)&&digest(Object.fromEntries(Object.entries(v).filter(([k])=>k!=='content_sha256')))===v.content_sha256&&(!run||run.started_at_ms>=v.fenced_at_ms)?v:null;
 }
 async function readCurrentModeledSowingRun(prepared){
  // The bounded scoped lookup validates the complete actual retained
  // envelope and uniqueness from one current snapshot (facts.fact_id is
  // the native primary key). The independent verifier and journal still
  // reread all retained source/run evidence, without cross-call caching.
  const rs=(await pool.query("SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE source='test-only/independent-modeled-sowing-run/v1' AND record_json->>'type'='modeled_sowing_run_proof_v1' AND record_json#>>'{payload,scope,tenant_id}'=$1 AND record_json#>>'{payload,prepared_input_sha256}'=$2 LIMIT 2",[p.tenant_id,prepared.input_sha256])).rows,r=rs[0],v=r?.record_json?.payload;
  return rs.length===1&&validModeledSowingRunProofV1(v,prepared,Date.now())&&r.fact_id===v.fact_id&&r.source==='test-only/independent-modeled-sowing-run/v1'&&r.record_json.type==='modeled_sowing_run_proof_v1'&&at(r.occurred_at)===v.completed_at_ms&&await pairedCurrent(prepared.model_sowing_proof)&&!!await readStart(prepared,v)&&assertModeledSowingProofCurrent(prepared.model_sowing_proof)&&await authorized()?v:null;
 }
 const binding={scope,program_fact_id,candidate_id,kind,resource_ref,device_id:device,source,max_age_ms:x.max_age_ms,capability_metric:'ready',price_metric:'unit_price',currency:x.currency,receipt_token_metric:'receipt_token',receipt_quantity_metric:'receipt_quantity'};
 async function normalizedRef(metric,unit,value,when,rawRef){
  const ref='obs_'+sha([p.tenant_id,p.field_id,device,metric,when,rawRef].join('|')),rs=(await pool.query('SELECT fact_id,source,record_json,occurred_at FROM public.facts WHERE fact_id=$1 LIMIT 2',[ref])).rows,r=rs[0],j=r?.record_json,v=j?.payload;
  return rs.length===1&&r.source==='simulator'&&at(r.occurred_at)===when&&j.type==='device_observation_v1'&&same(j.entity,field,keys.slice(0,4))&&j.entity.device_id===device&&v.source_fact_id===rawRef&&v.metric===metric&&v.unit===unit&&v.value===value&&v.observed_at_ts_ms===when&&v.source_lane==='SIMULATED_DEV_ONLY'&&v.dev_source==='DEVICE_SIMULATOR_V1'&&v.is_simulated===true&&v.formal_eligible===false&&v.evidence_level==='DEBUG'?ref:null;
 }
 async function emit(work){
  if(runStarted||!validatePreparedSimulatedMeasureIntegrityV1(work)||!work.model_sowing_proof||!validModeledSowingSourceProofV1(work.model_sowing_proof,work,Date.now(),c.generic_sowing_approval_ref)||!assertModeledSowingProofCurrent(work.model_sowing_proof)||!await assertSourceCurrent(work.source_event_ref))return null;
  const item=await journal.readWorkReceiptState({scope:p,actor_id:c.actor_id}),cp=item?.checkpoint,claim=await readWorkEvent('WORK_CLAIM',work),lot=await readLot(),b=await readBinding(),stock=b&&await loadStock(b),duration=requiredRun(work.model_sowing_proof);
  if(!item?.work_pending||!await priorBandCurrent(item.work_receipts)||!cp||cp.source_event_ref!==work.source_event_ref||cp.plan_review?.semantic_sha256!==work.plan_semantic_sha256||!claim||
   !same({...work.scope,program_fact_id:work.program_fact_id},p)||work.candidate_id!==candidate_id||work.kind!==kind||work.quantity_unit!=='SEEDS'||work.device_id!==device||work.resource_ref!==resource_ref||work.approval_ref!==c.approval_ref||work.device_bound_at_ms!==b?.field_bound_ts_ms||!lotMatches(work.model_sowing_proof,lot)||
   !stock||stock.absent||stock.stock<work.quantity||!x.ready||!duration||duration!==work.model_sowing_proof.minimum_device_run_ms||!await retainedModeledSowingProofV1(pool,work.model_sowing_proof)||!await authorized())return null;
  const joint_p_pin=work.joint_side_band_p?await jointSideBandP?.prepareJointRun(work):null;if(work.joint_side_band_p&&!joint_p_pin)return null;
  const resources=await resourceRead({scope,program_fact_id,candidate_ids:cp.plan_review.lines.map(l=>l.candidate_id)});
  if(resources?.source_ref!==work.resource_source_ref||combined&&(stock.at>work.prepared_at_ms||stock.stock!==x.initial_stock)||Date.now()+duration>=work.valid_until_ms||!(await raw('receipt_token'))?.absent||!(await raw('receipt_quantity'))?.absent||
   (await pool.query("SELECT fact_id FROM public.facts WHERE source='test-only/independent-modeled-sowing-run/v1' AND record_json#>>'{payload,prepared_input_sha256}'=$1 LIMIT 1",[work.input_sha256])).rows.length)return null;
  // Only after original durable exact claim and actual source, a real wall
  // timer drives independent virtual seeder progress. Never retry unknown.
  runStarted=true;const fenced_at_ms=Date.now();
  if(fenced_at_ms<claim.committed_at_ms||fenced_at_ms<work.prepared_at_ms||fenced_at_ms+duration>=work.valid_until_ms)return null;
  // Retain independent started fence before modeled motion/time. Unknown
  // outcome after host loss is never turned into a new run by restart.
  const startBody={...flags,scope:p,approval_ref:c.approval_ref,prepared_input_sha256:work.input_sha256,source_proof_sha256:work.model_sowing_proof.content_sha256,device_id:device,device_bound_at_ms:work.device_bound_at_ms,fenced_at_ms,...(combined?{stock_before_ref:stock.rows[0].ref,stock_before:stock.stock,stock_before_at_ms:stock.at,resource_source_ref:work.resource_source_ref}: {}),...(joint_p_pin?{joint_p_pin}:{})};const startRecord={...startBody,content_sha256:digest(startBody)};
  if(!await authorized()||!assertModeledSowingProofCurrent(work.model_sowing_proof))return null;
  const startWrite=await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[startFactId(work),new Date(fenced_at_ms).toISOString(),'test-only/independent-modeled-sowing-run/v1',JSON.stringify({type:'modeled_sowing_run_started_v1',payload:startRecord})]);
  if(startWrite.rows.length!==1||startWrite.rows[0].fact_id!==startFactId(work)||!eq(await readStart(work),startRecord)||!await authorized()||Date.now()+duration>=work.valid_until_ms)return null;
  const started_at_ms=Date.now(),targetCompletion=started_at_ms+duration;
  // A timer may wake a millisecond early. Continue the same independently
  // started model run until its actual wall budget is observed, never retry.
  while(Date.now()<targetCompletion){if(!live()||Date.now()>=work.valid_until_ms||work.joint_side_band_p&&!jointSideBandP.assertCurrent(work.joint_side_band_p.qualification))return null;await new Promise(r=>setTimeout(r,Math.max(1,Math.min(250,targetCompletion-Date.now()))));}
  const completed_at_ms=Date.now(),observed_quantity=projectModeledSeederObservedQuantityV1(x,stock.stock,work.quantity,completed_at_ms-started_at_ms);
  if(!observed_quantity||observed_quantity!==work.quantity||completed_at_ms>=work.valid_until_ms||!await authorized()||!assertModeledSowingProofCurrent(work.model_sowing_proof)||!await assertSourceCurrent(work.source_event_ref)||!eq(await readBinding(),b)||!eq(await loadStock(b),stock)||!eq(await readLot(),lot)||Date.now()>=work.valid_until_ms)return null;
  const joint_side_band_p_run=joint_p_pin?await jointSideBandP.observeJointRun(work,joint_p_pin,started_at_ms,completed_at_ms):null;if(joint_p_pin&&!joint_side_band_p_run)return null;
  const body={...flags,scope,program_fact_id,approval_ref:c.approval_ref,model_sowing_approval_ref:c.generic_sowing_approval_ref,prepared_input_sha256:work.input_sha256,source_proof_sha256:work.model_sowing_proof.content_sha256,seed_lot_ref:lot.seed_lot_ref,device_id:device,device_bound_at_ms:b.field_bound_ts_ms,started_at_ms,completed_at_ms,observed_quantity,quantity_unit:'SEEDS',...(joint_side_band_p_run?{joint_side_band_p_run}:{}),semantics};
  const content_sha256=digest(body),fact_id='model-sowing-run-'+content_sha256,run={...body,content_sha256,fact_id};
  if(!validModeledSowingRunProofV1(run,work,Date.now())||!await authorized())return null;
  await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[fact_id,new Date(completed_at_ms).toISOString(),'test-only/independent-modeled-sowing-run/v1',JSON.stringify({type:'modeled_sowing_run_proof_v1',payload:run})]);
  if(!eq(await readCurrentModeledSowingRun(work),run)||!await authorized()||Date.now()>=work.valid_until_ms)return null;
  await ingest('receipt_token','sha256',work.input_sha256,completed_at_ms);
  if(!await authorized()||!assertModeledSowingProofCurrent(work.model_sowing_proof)||Date.now()>=work.valid_until_ms)return null;
  await ingest('receipt_quantity','seed',observed_quantity,completed_at_ms);
  // Both original raw receipt writes have already completed. Read the
  // exact two metrics at the same original wall time in a fresh snapshot.
  // The original per-metric unique/raw integrity checks still apply.
  const [q,token]=await readManagerLocalSimulatedRawBatchV1(pool,field,device,['receipt_quantity','receipt_token'],true,completed_at_ms)??[];
  return q?.unit==='seed'&&q.value===observed_quantity&&token?.unit==='sha256'&&token.value===work.input_sha256&&await authorized()?normalizedRef('receipt_quantity','seed',observed_quantity,completed_at_ms,q.ref):null;
 }
 async function effectCurrent(receipt,allowPublish=false){
  if(!validateObservedSimulatedMeasureReceiptIntegrityV1(receipt)||!receipt.model_sowing_run||!receipt.prepared.model_sowing_proof||!await authorized())return null;
  const item=await journal.readWorkReceiptState({scope:p,actor_id:c.actor_id}),commit=await readWorkEvent('WORK_RECEIPT',receipt),b=await readBinding(),lot=await readLot(),work=receipt.prepared;
  if(!item||item.work_pending||item.work_receipts.length!==(band?2:1)||!eq(item.work_receipts.at(-1),receipt)||!await priorBandCurrent(item.work_receipts.slice(0,-1))||!commit||!b||b.field_bound_ts_ms!==work.device_bound_at_ms||!lotMatches(work.model_sowing_proof,lot)||!await retainedModeledSowingProofV1(pool,receipt.model_sowing_run)||!await readStart(work,receipt.model_sowing_run))return null;
  const q=receipt.simulated_observed_quantity,left=x.initial_stock-q;if(!whole(left))return null;
  const when=receipt.simulated_observed_at_ms,token=await raw('receipt_token',true,when),qty=await raw('receipt_quantity',true,when);
  if(token?.unit!=='sha256'||token.value!==work.input_sha256||qty?.unit!=='seed'||qty.value!==q||!eq(receipt.simulated_receipt_refs,[token.ref+':'+digest([token.value,token.unit,when]),qty.ref+':'+digest([qty.value,qty.unit,when])]))return null;
  const retained=async()=>{
   const stock=await loadStock(b,left),marker=await raw('placement_receipt_token'),placed=await raw('modeled_placed_seed_count');
   if(!stock||stock.absent||!marker||marker.absent||!placed||placed.absent||stock.at!==marker.max||stock.at!==placed.max||stock.at<commit.committed_at_ms||marker.unit!=='sha256'||marker.value!==digest(receipt)||placed.unit!=='seed'||placed.value!==q||!await authorized()||!eq(await readBinding(),b))return null;
   return normalizedRef('modeled_placed_seed_count','seed',q,stock.at,placed.ref);
  };
  const prior=await retained();if(prior||!allowPublish)return prior;
  // The committed original receipt is the only transfer. Absolute state
  // re-observation can recover a partial readback, never subtract twice.
  const st=await raw('stock_quantity'),marker=await raw('placement_receipt_token'),placed=await raw('modeled_placed_seed_count');
  if(!st||st.absent||st.unit!=='seed'||![x.initial_stock,left].includes(st.value)||!marker||!placed||!marker.absent&&(marker.unit!=='sha256'||marker.value!==digest(receipt))||!placed.absent&&(placed.unit!=='seed'||placed.value!==q))return null;
  const ts=await nowAfter(Math.max(st.max,marker.max,placed.max,commit.committed_at_ms,b.field_bound_ts_ms,b.admitted_since_ms));
  if(!ts||ts>=c.valid_until_ms||!await authorized()||!await publishStock(b,left,ts))return null;
  await ingest('placement_receipt_token','sha256',digest(receipt),ts);if(!await authorized())return null;
  await ingest('modeled_placed_seed_count','seed',q,ts);
  const ref=await retained();if(ref)console.log('GENERIC_SOWING_MODELED_RESOURCE_EFFECT_RETAINED',JSON.stringify({receipt_id:receipt.receipt_id,remaining_model_seed_count:left,modeled_placed_seed_count:q,placement_event_ref:ref,test_only:true,physical_execution:false,actual_quantity:null}));return ref;
 }
 // D55 settlement is a durable read-only handoff from the original
 // committed work. No water decision, action or quantity is granted here.
 const settlementSource='test-only/independent-modeled-sowing-effect/v1',settlementType='modeled_sowing_effect_proof_v1';
 const settlementRef=e=>({sowing_receipt_id:e.receipt_id,sowing_effect_ref:'model-sowing-effect-'+e.content_sha256,sowing_effect_sha256:e.content_sha256,sowing_effect_retained_at_ms:e.retained_at_ms});
 async function settlementRaw(receipt,e=null){
  if(!combined||!validateObservedSimulatedMeasureReceiptIntegrityV1(receipt)||!receipt.model_sowing_run||!receipt.prepared.model_sowing_proof||!await authorized())return null;
  const work=receipt.prepared,item=await journal.readWorkReceiptState({scope:p,actor_id:c.actor_id}),commit=await readWorkEvent('WORK_RECEIPT',receipt),b=await readBinding(),start=await readStart(work,receipt.model_sowing_run);
  if(!item||item.work_pending||item.work_receipts.length!==(band?2:1)||!eq(item.work_receipts.at(-1),receipt)||!await priorBandCurrent(item.work_receipts.slice(0,-1))||!commit||!b||b.field_bound_ts_ms!==work.device_bound_at_ms||!start||!await retainedModeledSowingProofV1(pool,receipt.model_sowing_run)||!await retainedModeledSowingProofV1(pool,work.model_sowing_proof))return null;
  const before=await raw('stock_quantity',true,start.stock_before_at_ms),q=receipt.simulated_observed_quantity;
  if(!before||before.absent||before.ref!==start.stock_before_ref||before.unit!=='seed'||before.value!==start.stock_before||before.max!==start.stock_before_at_ms||before.max>work.prepared_at_ms||!whole(q)||before.value<q)return null;
  // Once the original effect is retained, all three raw observations belong
  // to its exact timestamp. Read them in one fresh statement with the
  // original per-metric uniqueness and integrity validation.
  const exact=e?await readManagerLocalSimulatedRawBatchV1(pool,field,device,['stock_quantity','placement_receipt_token','modeled_placed_seed_count'],true,e.observed_at_ms):null;
  const after=e?exact?.[0]:await raw('stock_quantity'),time=after?.max;
  if(!after||after.absent||after.unit!=='seed'||!whole(after.value)||after.value!==before.value-q||!whole(time)||time<commit.committed_at_ms||time<receipt.simulated_observed_at_ms||time>Date.now())return null;
  const [marker,placed]=e?(exact?.slice(1)??[]):(await readManagerLocalSimulatedRawBatchV1(pool,field,device,['placement_receipt_token','modeled_placed_seed_count'],true,time)??[]);
  if(!marker||marker.absent||marker.unit!=='sha256'||marker.value!==digest(receipt)||marker.max!==time||!placed||placed.absent||placed.unit!=='seed'||placed.value!==q||placed.max!==time)return null;
  const placement=await normalizedRef('modeled_placed_seed_count','seed',q,time,placed.ref);
  if(!placement||!eq(await readBinding(),b)||!await authorized())return null;
  return {...flags,scope:p,actor_id:c.actor_id,consent_ref:c.approval_ref,model_sowing_approval_ref:c.generic_sowing_approval_ref,receipt_id:receipt.receipt_id,receipt_sha256:digest(receipt),device_id:device,device_bound_at_ms:b.field_bound_ts_ms,
   stock_before:before.value,stock_after:after.value,stock_before_ref:before.ref,stock_after_ref:after.ref,placement_token_ref:marker.ref,placed_count_ref:placed.ref,placement_event_ref:placement,observed_at_ms:time,semantics:'INDEPENDENT_MODELED_SEED_STOCK_AND_PLACEMENT_NOT_ACTUAL'};
 }
 async function readSettlementRows(receipt){return (await pool.query("SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE source=$1 AND record_json#>>'{payload,receipt_id}'=$2 LIMIT 2",[settlementSource,receipt.receipt_id])).rows;}
 async function readModeledSowingEffectProof(receipt){
  try{
   if(!combined||!await authorized()||!await pairedEffectCurrent(receipt))return null;
   const rows=await readSettlementRows(receipt),row=rows[0],e=row?.record_json?.payload;
   if(rows.length!==1||!e||row.source!==settlementSource||row.record_json.type!==settlementType||row.fact_id!=='model-sowing-effect-'+e.content_sha256||!hex(e.content_sha256)||!whole(e.retained_at_ms)||at(row.occurred_at)!==e.retained_at_ms||!whole(e.observed_at_ms)||e.retained_at_ms<e.observed_at_ms||e.retained_at_ms>Date.now())return null;
   const raw=await settlementRaw(receipt,e);if(!raw)return null;
   const body={...raw,retained_at_ms:e.retained_at_ms};
   return e.content_sha256===digest(body)&&eq(e,{...body,content_sha256:e.content_sha256})&&await authorized()?settlementRef(e):null;
  }catch{return null;}
 }
 async function retainSettlement(receipt,ref){
  const rows=await readSettlementRows(receipt);
  if(rows.length)return readModeledSowingEffectProof(receipt); // never mint a new time/hash on replay
  const raw=await settlementRaw(receipt);if(!raw||raw.placement_event_ref!==ref||!await authorized())return null;
  const retained_at_ms=Date.now(),body={...raw,retained_at_ms},content_sha256=digest(body),proof={...body,content_sha256},fact_id='model-sowing-effect-'+content_sha256;
  if(retained_at_ms>=c.valid_until_ms||!await authorized())return null;
  await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING',[fact_id,new Date(retained_at_ms).toISOString(),settlementSource,JSON.stringify({type:settlementType,payload:proof})]);
  const confirmed=await readModeledSowingEffectProof(receipt);return eq(confirmed,settlementRef(proof))?confirmed:null;
 }
 const fieldWork={ports:{db:pool,bindings:[binding,...(joint?[jointSideBandP.binding]:[])],readResources:resourceRead,readCurrentModeledSowingProof,readCurrentModeledSowingRun},assertModeledSowingProofCurrent,assertSourceCurrent,emitModeledDeviceReceipt:work=>lock(()=>emit(work)),applyModeledReceipt:receipt=>lock(async()=>{if(combined){const old=await readModeledSowingEffectProof(receipt);if(old){const r=await settlementRaw(receipt,(await readSettlementRows(receipt))[0].record_json.payload);return r?.placement_event_ref??null;}}const ref=await effectCurrent(receipt,true);if(!ref)return null;if(receipt.joint_side_band_p&&(!joint||!await jointSideBandP.applyModeledReceipt(receipt)||!await pairedEffectCurrent(receipt)))return null;return !combined||await retainSettlement(receipt,ref)?ref:null;}),confirmModeledReceiptEffect:async receipt=>combined?!!await readModeledSowingEffectProof(receipt):!!await effectCurrent(receipt),...(combined?{readModeledSowingEffectProof}: {})};
 return Object.freeze({planning,fieldWork,readCurrentSeedResourceEvidence,resourceRefreshDeferred:()=>queued>0,refreshResourceState:()=>queued>0?Promise.resolve(null):lock(refreshResourceState),readMinimumDeviceRunMs:quantity=>minimumModeledSeederRunMsV1(x,quantity),close:async()=>{closed=true;issuedLot=null;await serial;}});
}
