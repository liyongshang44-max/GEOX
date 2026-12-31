// Independent simulated field observation source; not stage inference,
// agronomic permission or physical observation. Existing native DEVICE role
// admits specific raw metrics; the separately reviewed scientific consumer
// alone may decide if these observations support a water-use reference.
import {digest,sha256} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {ingestTelemetryV1} from '../../../apps/server/src/services/telemetry_ingest_service_v1.ts';
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'],id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x),same=(a,b)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false,source_lane:'SIMULATED_DEV_ONLY'};
const src='device_simulator_v1',proofSource='test-only/independent-post-settlement-phenotype/v1',proofType='modeled_post_settlement_phenotype_v1',claimType='modeled_post_settlement_phenotype_claim_v1',supportSource='test-only/independent-post-settlement-phenotype-support/v1';
const method_id='MANITOBA_DIRECT_MODEL_R1_CANOPY_FROZEN_MID_KC_V1',sourceSemantics='INDEPENDENT_MODELED_DIRECT_FIELD_OBSERVATIONS_NOT_REAL_PHENOLOGY',observationSemantics='INDEPENDENT_CURRENT_MODELED_R1_CANOPY_OBSERVATION_NOT_REAL_PHENOLOGY';
const whole=x=>Number.isSafeInteger(x)&&x>=0,hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),ms=x=>x instanceof Date?x.getTime():typeof x==='string'?Date.parse(x):NaN,iso=t=>new Date(t).toISOString();
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&iso(Date.parse(x)).slice(0,10)===x;
const seal=x=>({...x,content_sha256:digest(x)});
const checked=x=>{if(!x||!hex(x.content_sha256))return false;const {content_sha256,...b}=x;return digest(b)===content_sha256;};
const countMetrics=['sample_count','silks_visible_outside_husk_count','tassels_fully_emerged_count','dent_count','black_layer_count','senescent_leaf_count'];
const boolMetrics=['row_leaf_intermingling_observed','near_complete_soil_shading_observed','green_canopy_active','harvest_or_termination_observed'];
export const settledPhenotypeRawMetricsV1=Object.freeze([...countMetrics.map(m=>[m,'count']),...boolMetrics.map(m=>[m,'bool'])]);
const validObservation=x=>x&&Object.keys(x).every(k=>['model_logical_day','representative_model_support','model_stability_duration_ms',...countMetrics,...boolMetrics].includes(k))&&
 date(x.model_logical_day)&&whole(x.sample_count)&&x.sample_count>0&&x.sample_count<=100000&&countMetrics.every(k=>whole(x[k])&&(k==='senescent_leaf_count'||x[k]<=x.sample_count))&&boolMetrics.every(k=>typeof x[k]==='boolean')&&
 typeof x.representative_model_support==='boolean'&&whole(x.model_stability_duration_ms)&&x.model_stability_duration_ms>0&&x.model_stability_duration_ms<=7*86400000;
// Do not determine R1, Kc, suitability or threshold here. An adverse,
// ambiguous or non-representative set of raw observations is retained as-is.
export function selectIndependentModeledPhenotypeObservationV1(world,settledSnapshot){
 if(!settledSnapshot||!checked(settledSnapshot)||!Array.isArray(world?.observations)||!world.observations.every(validObservation)||new Set(world.observations.map(v=>v.model_logical_day)).size!==world.observations.length)return null;
 const day=settledSnapshot.logical_as_of?.slice(0,10);
 return date(day)?structuredClone(world.observations.find(x=>x.model_logical_day===day)??null):null;
}
const rawId=(s,d,m,t)=>'raw_'+sha256([s.tenant_id,d,m,t].join('|'));
function rawMatches(row,s,d,m,u,v,t){
 const j=row?.record_json,p=j?.payload;
 return row?.fact_id===rawId(s,d,m,t)&&row.source===src&&ms(row.occurred_at)===t&&j?.type==='raw_telemetry_v1'&&j.schema_version===1&&ms(j.occurred_at)===t&&j.entity?.tenant_id===s.tenant_id&&j.entity?.device_id===d&&
 p?.telemetry_id===row.fact_id.slice(4)&&p.source===src&&p.metric===m&&p.unit===u&&p.value===v&&p.ts_ms===t&&p.source_lane==='SIMULATED_DEV_ONLY'&&p.dev_source==='DEVICE_SIMULATOR_V1'&&p.is_simulated===true&&p.formal_eligible===false&&p.evidence_level==='DEBUG';
}
// Exact current source record readback. Raw values may be adverse; the
// observer does not decide a biological stage even if all bytes are present.
export async function readSettledPhenotypeRawEvidenceV1({db,scope,device,observation,context_sha256,settled_at_ms,model_day_retained_at_ms,binding,claim,wall_now_ms}){
 try{
  if(!validObservation(observation)||!id(device)||!whole(settled_at_ms)||!whole(model_day_retained_at_ms)||!whole(binding?.field_bound_ts_ms)||!whole(binding?.admitted_since_ms)||!whole(wall_now_ms))return null;
  const t=claim.actual_observed_at_ms,metrics=[...settledPhenotypeRawMetricsV1,['modeled_source_day','ISO_DATE'],['modeled_source_context_sha256','sha256']],values=[...settledPhenotypeRawMetricsV1.map(([m])=>observation[m]),observation.model_logical_day,context_sha256],ids=metrics.map(([m])=>rawId(scope,device,m,t));
  if(claim.context_sha256!==context_sha256||!whole(t)||t<=settled_at_ms||t<=model_day_retained_at_ms||t<=binding.field_bound_ts_ms||t<binding.admitted_since_ms||t>wall_now_ms||digest(ids)!==digest(claim.raw_fact_ids))return null;
  const rows=(await db.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[ids])).rows;
  if(rows.length!==ids.length||!metrics.every(([m,u],n)=>rawMatches(rows.find(r=>r.fact_id===ids[n]),scope,device,m,u,values[n],t)))return null;
  return ids.map(ref=>({ref,sha256:digest(rows.find(r=>r.fact_id===ref).record_json)}));
 }catch{return null;}
}
const permitted=(w,s,c)=>w&&Object.keys(w).every(k=>['scope','zone_id','approval_ref','mode','source_semantics','phenotype_device_id','approved_at_ms','valid_until_ms','max_age_ms','observations',...Object.keys(flags)].includes(k))&&same(w.scope,s)&&id(w.zone_id)&&id(w.approval_ref)&&![c.approval_ref,c.owner_ref,c.generic_capability_set_approval_ref,c.generic_sowing_approval_ref,c.generic_spring_band_n_approval_ref,c.generic_model_approval_ref].includes(w.approval_ref)&&
 w.mode==='TEST_ONLY'&&Object.entries(flags).every(([k,v])=>w[k]===v)&&w.source_semantics===sourceSemantics&&id(w.phenotype_device_id)&&whole(w.approved_at_ms)&&w.approved_at_ms<=Date.now()&&whole(w.valid_until_ms)&&w.valid_until_ms>Date.now()&&whole(w.max_age_ms)&&w.max_age_ms>=30000&&w.max_age_ms<=86400000&&
 Array.isArray(w.observations)&&w.observations.length>0&&w.observations.length<=732&&w.observations.every(validObservation)&&new Set(w.observations.map(x=>x.model_logical_day)).size===w.observations.length;
// Both original proof pairs use one native read per pair. Keep their
// original order: claim/proof before raw telemetry, support after it.
 // No early support snapshot is retained across the raw observation read.
export async function readSettledPhenotypeRetainedBundleV1({db,ref,phase}){
 if(!id(ref)||!['claim','support'].includes(phase))return null;
 const expected=phase==='claim'?[[ref+'-claim',proofSource,claimType],[ref,proofSource,proofType]]:[[ref+'-representative',supportSource,'modeled_phenotype_representative_support_v1'],[ref+'-stability',supportSource,'modeled_phenotype_stability_support_v1']];
 const rows=(await db.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[expected.map(x=>x[0])])).rows,now=Date.now();
 if(!Array.isArray(rows)||rows.length>expected.length||new Set(rows.map(r=>r.fact_id)).size!==rows.length||rows.some(r=>!expected.some(([key])=>key===r.fact_id)))return null;
 return expected.map(([key,source,type])=>{const r=rows.find(x=>x.fact_id===key),p=r?.record_json?.payload;
  if(!r)return undefined;
  return r.source===source&&r.record_json.type===type&&checked(p)&&ms(r.occurred_at)===p.actual_retained_at_ms&&p.actual_retained_at_ms<=now?p:null;
 });
}
export function prepareManagerLocalSettledPhenotypeSourceV1({writerPool,readerPool,scope,consent,current,sourceCurrent,settledThermalSource,readDeviceBinding,readCurrentPhenologyCropIdentity,readPhenologyMethodAdmission,assertPhenologyMethodAdmissionCurrent,worldAdmission}){
 const s=structuredClone(scope),c=structuredClone(consent),w=structuredClone(worldAdmission);
 if(!writerPool||!readerPool||writerPool===readerPool||!same(s,c.scope)||!id(c.approval_ref)||!id(c.generic_capability_set_approval_ref)||!id(c.generic_sowing_approval_ref)||!id(c.generic_model_approval_ref)||c.test_only!==true||c.production_hold!==true||c.physical_execution!==false||!whole(c.valid_until_ms)||!permitted(w,s,c)||
 ![current,sourceCurrent,settledThermalSource?.readCurrentSettledThermalHistory,settledThermalSource?.assertCurrentSettledThermalHistory,readDeviceBinding,readCurrentPhenologyCropIdentity,readPhenologyMethodAdmission,assertPhenologyMethodAdmissionCurrent].every(x=>typeof x==='function'))throw Error('SETTLED_PHENOTYPE_INDEPENDENT_SOURCE_ADMISSION_REQUIRED');
 let closed=false,active=null,activePublish=false,queuedWriter=null,cached=null;
 const zscope={...s,zone_id:w.zone_id},until=Math.min(c.valid_until_ms,w.valid_until_ms),live=()=>!closed&&Date.now()<until&&current()===true&&sourceCurrent(structuredClone(w),digest(w))===true;
 async function roles(){
  const query="SELECT current_database() db,session_user::text sr,current_user::text cr,rolsuper,has_schema_privilege(current_user,'public','CREATE') ddl,has_table_privilege(current_user,'public.facts','INSERT') writing FROM pg_roles WHERE rolname=current_user";
  const [wr,rr]=await Promise.all([writerPool.query(query),readerPool.query(query)]),a=wr.rows[0],b=rr.rows[0];
  return process.env.NODE_ENV!=='production'&&process.env.MCFT_I1_TEST_ONLY==='1'&&wr.rows.length===1&&rr.rows.length===1&&a.db==='geox_pv02_i1_test'&&a.sr==='geox_runtime_v1'&&a.cr===a.sr&&a.rolsuper===false&&a.ddl===false&&a.writing===true&&b.db===a.db&&b.sr==='geox_i1_isolated_reader_v1'&&b.cr===b.sr&&b.rolsuper===false&&b.ddl===false&&b.writing===false;
 }
 async function context(){
  if(!live())return null;
  const snap=await settledThermalSource.readCurrentSettledThermalHistory(),o=selectIndependentModeledPhenotypeObservationV1(w,snap);
  if(!snap||!o||!same(snap.anchor?.scope,s)||snap.anchor?.consent_ref!==c.approval_ref||snap.anchor?.source_approval_ref===w.approval_ref||!settledThermalSource.assertCurrentSettledThermalHistory(snap)||!whole(snap.sowing_effect_proof?.sowing_effect_retained_at_ms)||!snap.days?.length)return null;
  const [b,i,m]=await Promise.all([readDeviceBinding(w.phenotype_device_id),readCurrentPhenologyCropIdentity(),readPhenologyMethodAdmission()]);
  // The model device role and field/label identity originate in the current
  // registered provider, not an owner-set crop/cultivar/manager stage label.
  if(!b||b.device_id!==w.phenotype_device_id||b.template_code!=='simulated_review_source'||b.role!=='IRRIGATION_PHENOLOGY'||(b.device_id===snap.sowing_receipt?.prepared?.device_id||b.device_id===snap.days.at(-1)?.weather_device_id)||
    !whole(b.field_bound_ts_ms)||!whole(b.admitted_since_ms)||!id(b.registration_fact_id)||!id(b.binding_fact_id)||!Array.isArray(b.skill_refs)||!b.skill_refs.length||
    !i||!same(i.scope,s)||i.program_fact_id!==undefined&&i.program_fact_id!==s.program_fact_id||i.cultivar_id!==snap.identity?.cultivar_id||i.crop_code!==snap.identity?.crop_code||i.product_type!=='GRAIN_MAIZE'||i.region!=='CA-MB'||!id(i.seed_fact_id)||!hex(i.seed_label_sha256)||!id(i.maturity_system)||!id(i.maturity_value)||
    !m||m.source_method_id!==method_id||!id(m.approval_ref)||[w.approval_ref,c.approval_ref,c.owner_ref,c.generic_sowing_approval_ref,c.generic_model_approval_ref,snap.anchor.source_approval_ref].includes(m.approval_ref)||m.mb_phenology_source_sha256!=='d97f99709fa5db8c6b2b49f1420c9b8d57de4af9aed677576b61ba84edaa99e2'||m.cap09_mapping_sha256!=='ffda0cb23c0e0ec81b04288a269b219b2383048c2fad13397d44a526e6ab0b7b'||assertPhenologyMethodAdmissionCurrent(m,i)!==true||!live()||!settledThermalSource.assertCurrentSettledThermalHistory(snap))return null;
  return {snap,o,b,i,m,pin:digest({scope:s,world_sha256:digest(w),snapshot_sha256:snap.content_sha256,observation:o,binding_sha256:digest(b),identity:i,method_admission:m})};
 }
 const refFor=ctx=>'test:post-sow-phenotype-'+digest([s,c.approval_ref,w.approval_ref,ctx.o.model_logical_day]).slice(0,48);
 async function put(ref,source,type,body,t){return (await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[ref,iso(t),source,JSON.stringify({type,payload:seal(body)})])).rowCount===1;}
 const readRaw=(ctx,claim)=>readSettledPhenotypeRawEvidenceV1({db:readerPool,scope:s,device:w.phenotype_device_id,observation:ctx.o,context_sha256:ctx.pin,settled_at_ms:ctx.snap.sowing_effect_proof.sowing_effect_retained_at_ms,model_day_retained_at_ms:ctx.snap.days.at(-1).actual_retained_at_ms,binding:ctx.b,claim,wall_now_ms:Date.now()});
 async function retain(ctx){
  const ref=refFor(ctx),t=Date.now(),metrics=[...settledPhenotypeRawMetricsV1,['modeled_source_day','ISO_DATE'],['modeled_source_context_sha256','sha256']],values=[...settledPhenotypeRawMetricsV1.map(([m])=>ctx.o[m]),ctx.o.model_logical_day,ctx.pin],ids=metrics.map(([m])=>rawId(s,w.phenotype_device_id,m,t));
  if(!live()||t<=ctx.snap.sowing_effect_proof.sowing_effect_retained_at_ms||t<=ctx.snap.days.at(-1).actual_retained_at_ms||t<=ctx.b.field_bound_ts_ms||t<ctx.b.admitted_since_ms)return false;
  const claim={scope:s,context_sha256:ctx.pin,source_approval_ref:w.approval_ref,device_id:w.phenotype_device_id,source_snapshot_sha256:ctx.snap.content_sha256,model_logical_day:ctx.o.model_logical_day,actual_observed_at_ms:t,actual_retained_at_ms:t,raw_fact_ids:ids,source_semantics:sourceSemantics,...flags};
  if(!await put(ref+'-claim',proofSource,claimType,claim,t))return false;
  for(let i=0;i<metrics.length;i++){
   const [metric,unit]=metrics[i];if(!live())return false;
   try{await ingestTelemetryV1(writerPool,{tenant_id:s.tenant_id,device_id:w.phenotype_device_id,metric,unit,value:values[i],ts_ms:t},{source:src,project_id:s.project_id,group_id:s.group_id,field_id:s.field_id,quality_flags:['OK'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});}
   catch(e){if((typeof values[i]!=='string'&&typeof values[i]!=='boolean')||e.message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')return false;}
  }
  const raw=await readRaw(ctx,claim);if(!raw||!live())return false;
  const after=await context();if(!after||after.pin!==ctx.pin)return false;
  // Independent owner model assumptions, NOT biological predictions. Their
  // separate retained records and actual time are pinned in the source;
  // missing/negative representative support remains visible, not promoted.
  const rt=Date.now(),st=ctx.o.model_stability_duration_ms,next=t+st;
  const representative={scope:zscope,source_ref:ref+'-representative',source_approval_ref:w.approval_ref,context_sha256:ctx.pin,actual_retained_at_ms:rt,source_semantics:'INDEPENDENT_MODELED_REPRESENTATIVE_SUPPORT_NOT_REAL_FIELD_QUALIFICATION',representative_model_support:ctx.o.representative_model_support,sample_count:ctx.o.sample_count,...flags};
  const stability={scope:zscope,source_ref:ref+'-stability',source_approval_ref:w.approval_ref,context_sha256:ctx.pin,actual_retained_at_ms:rt,source_semantics:'INDEPENDENT_MODELED_RAW_CONDITION_STABILITY_ASSUMPTION_NOT_REAL_FORECAST',observed_at_ms:t,stage_transition_not_before_ms:next,...flags};
  if(!await put(representative.source_ref,supportSource,'modeled_phenotype_representative_support_v1',representative,rt)||!await put(stability.source_ref,supportSource,'modeled_phenotype_stability_support_v1',stability,rt)||!live())return false;
  const actual=Date.now(),validUntil=Math.min(until,ctx.snap.valid_until_ms,t+w.max_age_ms,next);
  if(validUntil<=actual)return false;
  const body={...ctx.i,program_fact_id:s.program_fact_id,scope:zscope,semantics:observationSemantics,settled_source_snapshot_sha256:ctx.snap.content_sha256,sowing_effect_ref:ctx.snap.sowing_effect_proof.sowing_effect_ref,sowing_effect_sha256:ctx.snap.sowing_effect_proof.sowing_effect_sha256,source_ref:ref,source_approval_ref:w.approval_ref,source_evidence_sha256:digest({claim,raw}),source_method_id:method_id,mb_phenology_source_sha256:ctx.m.mb_phenology_source_sha256,cap09_mapping_sha256:ctx.m.cap09_mapping_sha256,
   model_logical_day:ctx.o.model_logical_day,actual_observed_at_ms:t,actual_retained_at_ms:actual,valid_until_ms:validUntil,stage_transition_not_before_ms:next,representative_support_ref:representative.source_ref,representative_support_sha256:digest(representative),representative_model_support:ctx.o.representative_model_support,
   stability_support_ref:stability.source_ref,stability_support_sha256:digest(stability),raw_refs:raw,...Object.fromEntries(settledPhenotypeRawMetricsV1.map(([m])=>[m,ctx.o[m]])),source_semantics:sourceSemantics,...flags};
  return await put(ref,proofSource,proofType,body,actual);
 }
 async function read(ctx){
  const ref=refFor(ctx),bundle=await readSettledPhenotypeRetainedBundleV1({db:readerPool,ref,phase:'claim'});if(!bundle)return null;const [claim,p]=bundle;
  if(claim===undefined&&p===undefined)return undefined;
  if(!claim||!p||claim.context_sha256!==ctx.pin||p.source_ref!==ref||p.settled_source_snapshot_sha256!==ctx.snap.content_sha256||p.actual_observed_at_ms!==claim.actual_observed_at_ms||p.actual_retained_at_ms<claim.actual_observed_at_ms||p.valid_until_ms<=Date.now()||p.valid_until_ms>until||
    !same(p.scope,s)||p.scope.zone_id!==w.zone_id||p.semantics!==observationSemantics||p.model_logical_day!==ctx.o.model_logical_day||p.sowing_effect_ref!==ctx.snap.sowing_effect_proof.sowing_effect_ref||p.sowing_effect_sha256!==ctx.snap.sowing_effect_proof.sowing_effect_sha256||p.program_fact_id!==s.program_fact_id||!['region','crop_code','product_type','cultivar_id','seed_fact_id','seed_label_sha256','maturity_system','maturity_value'].every(k=>p[k]===ctx.i[k])||p.source_approval_ref!==w.approval_ref||p.source_method_id!==method_id||p.mb_phenology_source_sha256!==ctx.m.mb_phenology_source_sha256||p.cap09_mapping_sha256!==ctx.m.cap09_mapping_sha256||Object.entries(flags).some(([k,v])=>p[k]!==v)||
    settledPhenotypeRawMetricsV1.some(([m])=>p[m]!==ctx.o[m]))return null;
  const raw=await readRaw(ctx,claim),supports=await readSettledPhenotypeRetainedBundleV1({db:readerPool,ref,phase:'support'});if(!supports)return null;const [representative,stability]=supports;
  if(!raw||!representative||!stability||digest(raw)!==digest(p.raw_refs)||p.source_evidence_sha256!==digest({claim:Object.fromEntries(Object.entries(claim).filter(([k])=>k!=='content_sha256')),raw})||
   representative.content_sha256!==p.representative_support_sha256||stability.content_sha256!==p.stability_support_sha256||representative.context_sha256!==ctx.pin||stability.context_sha256!==ctx.pin||!same(representative.scope,s)||!same(stability.scope,s)||representative.scope.zone_id!==w.zone_id||stability.scope.zone_id!==w.zone_id||
   representative.source_ref!==p.representative_support_ref||stability.source_ref!==p.stability_support_ref||representative.source_approval_ref!==w.approval_ref||stability.source_approval_ref!==w.approval_ref||representative.representative_model_support!==ctx.o.representative_model_support||p.representative_model_support!==ctx.o.representative_model_support||representative.sample_count!==ctx.o.sample_count||
   stability.observed_at_ms!==p.actual_observed_at_ms||p.stage_transition_not_before_ms!==stability.stage_transition_not_before_ms||p.stage_transition_not_before_ms!==p.actual_observed_at_ms+ctx.o.model_stability_duration_ms||
   p.valid_until_ms!==Math.min(until,ctx.snap.valid_until_ms,p.actual_observed_at_ms+w.max_age_ms,p.stage_transition_not_before_ms)||
   digest(ctx.i)!==digest(await readCurrentPhenologyCropIdentity())||digest(ctx.b)!==digest(await readDeviceBinding(w.phenotype_device_id))||!live()||!settledThermalSource.assertCurrentSettledThermalHistory(ctx.snap)||assertPhenologyMethodAdmissionCurrent(ctx.m,ctx.i)!==true)return null;
  return p;
 }
 async function run(publish){
  cached=null;
  try{
   if(!live()||!await roles())return null;
   const ctx=await context();if(!ctx)return null;
   let p=await read(ctx);
   if(p===undefined&&publish){if(!await retain(ctx))return null;p=await read(ctx);}
   if(!p||!live())return null;
   cached={p,ctx};return structuredClone(p);
  }catch{return null;}
 }
 // As with the original settled thermal source, a read-only invocation
 // cannot fulfill an explicit publication request if the observation is
 // still absent. Queue exactly one fresh guarded writer, not a manual
 // observation or a second publication of already verified raw custody.
 function retainedCurrent(p,snapshot){try{return live()&&!!cached&&checked(p)&&digest(p)===digest(cached.p)&&p.valid_until_ms>Date.now()&&(snapshot??cached.ctx.snap)?.content_sha256===cached.ctx.snap.content_sha256&&settledThermalSource.assertCurrentSettledThermalHistory(cached.ctx.snap)&&assertPhenologyMethodAdmissionCurrent(cached.ctx.m,cached.ctx.i)===true;}catch{return false;}}
 function start(publish){
  activePublish=publish;
  const finish=result=>{
   active=null;activePublish=false;
   if(queuedWriter){
    const waiting=queuedWriter;queuedWriter=null;
    // Existing independently retained observation (including an adverse
    // raw one) needs no additional write. Never use a pre-read cache.
    waiting.resolve(result&&retainedCurrent(result)?structuredClone(result):start(true));
   }
   return result;
  };
  active=run(publish).then(finish,error=>{finish(null);throw error;});return active;
 }
 function launch(publish){
  if(!active)return start(publish);
  if(!publish||activePublish)return active;
  if(!queuedWriter){let resolve;const promise=new Promise(ok=>{resolve=ok;});queuedWriter={promise,resolve};}
  return queuedWriter.promise;
 }
 // Return only the snapshot validated by this invocation. Concurrent
 // invalidation must never fall back to a previously successful read.
 async function readCurrentPhenotypeWithSnapshot(){
  const phenotype=await launch(false),record=cached;
  if(!phenotype||!record||!live()||digest(phenotype)!==digest(record.p)||
   !settledThermalSource.assertCurrentSettledThermalHistory(record.ctx.snap))return null;
  return {phenotype,settledSnapshot:structuredClone(record.ctx.snap)};
 }
 return Object.freeze({refresh:()=>launch(true),readCurrentPhenotypeWithSnapshot,readCurrentPhenotype:()=>launch(false),assertPhenotypeCurrent(p,snapshot){return p?.representative_model_support===true&&retainedCurrent(p,snapshot);},close(){closed=true;cached=null;}});
}
