// Independent TEST_ONLY modeled environment. Not the FOP scenario calendar,
// and not actual farm weather, sowing, phenology, or action authority.
import {digest,sha256} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {ingestTelemetryV1} from '../../../apps/server/src/services/telemetry_ingest_service_v1.ts';
import {validateObservedSimulatedMeasureReceiptIntegrityV1} from '../../../apps/server/src/services/manager_simulated_measure_receipt_v1.ts';
import {selectManagerSimulatedCultivarThermalPolicyV1,projectManagerModeledSowingThermalV1} from '../../../apps/server/src/services/manager_simulated_sowing_thermal_v1.ts';
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'],field=keys.slice(0,6);
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false,source_lane:'SIMULATED_DEV_ONLY'};
const semantics='INDEPENDENT_POST_SETTLEMENT_MODELED_ENVIRONMENT_NOT_ACTUAL_WEATHER';
const day=86400000,iso=t=>new Date(t).toISOString(),date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&iso(Date.parse(x)).slice(0,10)===x;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x),hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x),same=(a,b,ks=keys)=>ks.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const ms=x=>x instanceof Date?x.getTime():typeof x==='string'?Date.parse(x):NaN,whole=x=>Number.isSafeInteger(x)&&x>=0;
const rawSource='device_simulator_v1',daySource='test-only/independent-post-settlement-thermal/v1',dayType='modeled_post_settlement_thermal_day_v1',claimType='modeled_post_settlement_thermal_claim_v1',anchorType='modeled_post_settlement_thermal_anchor_v1';
const rawMetrics=[['daily_min_temp_f','degF'],['daily_max_temp_f','degF'],['modeled_source_day','ISO_DATE'],['modeled_source_context_sha256','sha256']];
const validExtrema=x=>x&&Object.keys(x).length===2&&Number.isFinite(x.min_temp_f)&&Number.isFinite(x.max_temp_f)&&x.min_temp_f>=-40&&x.max_temp_f<=150&&x.min_temp_f<=x.max_temp_f;
const allowedWorldKeys=['scope','approval_ref','approved_at_ms','valid_until_ms','mode','source_lane','test_only','production_hold','physical_execution','action_authority','formal_eligible','source_semantics','weather_device_id','model_start_day','model_end_day','day_interval_ms','max_age_ms','daily_extrema','publication_schedule'];
const validWorld=(w,s,c,now)=>w&&Object.keys(w).every(k=>allowedWorldKeys.includes(k))&&same(w.scope,s)&&w.mode==='TEST_ONLY'&&Object.entries(flags).every(([k,v])=>w[k]===v)&&w.source_semantics===semantics&&
 id(w.approval_ref)&&![c.approval_ref,c.owner_ref,c.generic_capability_set_approval_ref,c.generic_spring_band_n_approval_ref,c.generic_sowing_approval_ref,c.generic_model_approval_ref,c.generic_harvest_approval_ref,c.generic_harvest_observation_approval_ref,c.generic_harvest_world_ref,c.generic_joint_side_band_p_approval_ref].includes(w.approval_ref)&&
 whole(w.approved_at_ms)&&w.approved_at_ms<=now&&whole(w.valid_until_ms)&&w.valid_until_ms>now&&id(w.weather_device_id)&&date(w.model_start_day)&&date(w.model_end_day)&&w.model_start_day<w.model_end_day&&
 whole(w.day_interval_ms)&&w.day_interval_ms>=100&&w.day_interval_ms<=3600000&&whole(w.max_age_ms)&&w.max_age_ms>=30000&&w.max_age_ms<=86400000&&
 Array.isArray(w.daily_extrema)&&w.daily_extrema.length>0&&w.daily_extrema.length<=732&&w.daily_extrema.length<=(Date.parse(w.model_end_day)-Date.parse(w.model_start_day))/day&&
 w.daily_extrema.every(x=>x===null||validExtrema(x))&&validPublicationSchedule(w);
// The owner may independently predeclare an actual source availability gap.
// No decision, work receipt, or forecast result can move these UTC bounds.
function validPublicationSchedule(w){const x=w?.publication_schedule;return x===undefined||!!x&&Object.keys(x).length===3&&x.semantics==='INDEPENDENT_PREDECLARED_MODELED_DAY_PUBLICATION_NOT_WORK_TRIGGERED'&&whole(x.pause_after_count)&&x.pause_after_count>0&&x.pause_after_count<w.daily_extrema.length&&whole(x.resume_at_ms)&&x.resume_at_ms>=w.approved_at_ms&&x.resume_at_ms<w.valid_until_ms;}
export function settledModeledThermalDueAtV1({world,settled_at_ms,ordinal}){
 if(!whole(settled_at_ms)||!whole(ordinal)||ordinal<1||!whole(world?.day_interval_ms)||!Array.isArray(world?.daily_extrema)||ordinal>world.daily_extrema.length||!validPublicationSchedule(world))return null;
 const base=settled_at_ms+ordinal*world.day_interval_ms,x=world.publication_schedule;
 return x&&ordinal>x.pause_after_count?Math.max(base,x.resume_at_ms+(ordinal-x.pause_after_count-1)*world.day_interval_ms):base;
}
const refDay=(w,i)=>iso(Date.parse(w.model_start_day)+(i-1)*day).slice(0,10);
const sealed=x=>({...x,content_sha256:digest(x)});
const exactHash=x=>{if(!x||!hex(x.content_sha256))return false;const {content_sha256,...body}=x;return digest(body)===content_sha256;};
// A model day becomes eligible only after its independently predeclared
// elapsed interval following *actual* retained settled placement. Missing
// observations do not advance the cursor or become a temperature estimate.
export function nextSettledModeledThermalDayV1({world,settled_at_ms,retained_count,wall_now_ms}){
 if(!whole(settled_at_ms)||!whole(retained_count)||!whole(wall_now_ms)||wall_now_ms<settled_at_ms||!whole(world?.day_interval_ms)||!Array.isArray(world?.daily_extrema)||retained_count>=world.daily_extrema.length)return null;
 const ordinal=retained_count+1,due=settledModeledThermalDueAtV1({world,settled_at_ms,ordinal}),v=world.daily_extrema[retained_count];
 return due!==null&&wall_now_ms>=due&&validExtrema(v)?{ordinal,logical_day:refDay(world,ordinal),due_at_ms:due,...v}:null;
}
function rawId(scope,device,metric,t){return 'raw_'+sha256([scope.tenant_id,device,metric,t].join('|'));}
function rawMatches(row,scope,device,metric,unit,value,t){
 const j=row?.record_json,p=j?.payload;
 return row?.fact_id===rawId(scope,device,metric,t)&&row.source===rawSource&&ms(row.occurred_at)===t&&j?.type==='raw_telemetry_v1'&&j.schema_version===1&&ms(j.occurred_at)===t&&
 j.entity?.tenant_id===scope.tenant_id&&j.entity?.device_id===device&&p?.telemetry_id===row.fact_id.slice(4)&&p.source===rawSource&&p.metric===metric&&p.unit===unit&&p.value===value&&p.ts_ms===t&&
 p.source_lane==='SIMULATED_DEV_ONLY'&&p.dev_source==='DEVICE_SIMULATOR_V1'&&p.is_simulated===true&&p.formal_eligible===false&&p.evidence_level==='DEBUG';
}
const dayRef=(context,ordinal)=>'test:post-sow-thermal-'+digest([context,ordinal]).slice(0,48);
// Exact retained day and original raw bytes. No caller-provided temperature
// values enter the existing numerical projector without this readback.
export async function readSettledModeledThermalDayV1({db,scope,world,context_sha256,settled_at_ms,ordinal,binding,wall_now_ms}){
 try{
  const f=dayRef(context_sha256,ordinal),rows=(await db.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[[f+'-claim',f]])).rows;
  if(!rows.length)return {status:'MISSING'};
  const claim=rows.find(x=>x.fact_id===f+'-claim'),result=rows.find(x=>x.fact_id===f),a=claim?.record_json?.payload,r=result?.record_json?.payload;
  if(rows.length!==2||claim?.source!==daySource||result?.source!==daySource||claim.record_json.type!==claimType||result.record_json.type!==dayType||!exactHash(a)||!exactHash(r))return {status:'HOLD'};
  const {content_sha256,...ab}=a,{content_sha256:rh,...rb}=r,{actual_retained_at_ms,...body}=rb,t=ab.actual_observed_at_ms;
  const expected=nextSettledModeledThermalDayV1({world,settled_at_ms,retained_count:ordinal-1,wall_now_ms:t});
  if(!expected||digest(body)!==digest(ab)||!same(ab.scope,scope)||ab.source_context_sha256!==context_sha256||ab.source_approval_ref!==world.approval_ref||ab.weather_device_id!==world.weather_device_id||
   ab.binding_sha256!==digest(binding)||ab.ordinal!==ordinal||ab.logical_day!==expected.logical_day||ab.min_temp_f!==expected.min_temp_f||ab.max_temp_f!==expected.max_temp_f||ab.due_at_ms!==expected.due_at_ms||
   ab.source_semantics!==semantics||Object.entries(flags).some(([k,v])=>ab[k]!==v)||!whole(t)||t<=settled_at_ms||t<=binding.field_bound_ts_ms||!whole(binding.admitted_since_ms)||t<binding.admitted_since_ms||t>wall_now_ms||!whole(actual_retained_at_ms)||actual_retained_at_ms<t||actual_retained_at_ms>wall_now_ms||
   ms(claim.occurred_at)!==t||ms(result.occurred_at)!==actual_retained_at_ms)return {status:'HOLD'};
  const vals=[expected.min_temp_f,expected.max_temp_f,expected.logical_day,context_sha256],ids=rawMetrics.map(([m])=>rawId(scope,world.weather_device_id,m,t));
  if(digest(ab.raw_fact_ids)!==digest(ids))return {status:'HOLD'};
  const raw=(await db.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[ids])).rows;
  if(raw.length!==ids.length||!rawMetrics.every(([m,u],i)=>rawMatches(raw.find(x=>x.fact_id===ids[i]),scope,world.weather_device_id,m,u,vals[i],t)))return {status:'HOLD'};
  return {status:'RETAINED',record:r};
 }catch{return {status:'HOLD'};}
}
export function prepareManagerLocalSettledThermalSourceV1({writerPool,readerPool,scope,consent,current,sourceCurrent,readCurrentSowingReceipt,readCurrentSowingSettlement,readModeledSowingEffectProof,readDeviceBinding,readCurrentThermalIdentity,readOriginalModeledSowingDay,readModeledJointPEffectCurrent,readCurrentTransactionContext,worldAdmission}){
 const s=structuredClone(scope),c=structuredClone(consent),w=structuredClone(worldAdmission),until=Math.min(c?.valid_until_ms??0,w?.valid_until_ms??0);
 if(!writerPool||!readerPool||writerPool===readerPool||!same(s,c.scope)||!id(c.generic_capability_set_approval_ref)||!id(c.generic_sowing_approval_ref)||(!id(c.generic_model_approval_ref)&&!id(c.generic_harvest_approval_ref))||!id(c.approval_ref)||c.test_only!==true||c.production_hold!==true||c.physical_execution!==false||!whole(c.created_at_ms)||!whole(c.valid_until_ms)||
  !validWorld(w,s,c,Date.now())||![current,sourceCurrent,readCurrentSowingReceipt,readModeledSowingEffectProof,readDeviceBinding,readCurrentThermalIdentity].every(x=>typeof x==='function'))throw Error('SETTLED_THERMAL_INDEPENDENT_SOURCE_ADMISSION_REQUIRED');
 if(c.generic_joint_side_band_p_approval_ref!==undefined&&typeof readModeledJointPEffectCurrent!=='function'||c.generic_harvest_approval_ref!==undefined&&typeof readOriginalModeledSowingDay!=='function')throw Error('SETTLED_THERMAL_ORIGINAL_SETTLEMENT_REQUIRED');
 let closed=false,active=null,activePublish=false,queuedWriter=null,cached=null,traceSeq=0;
 const worldPin=digest(w); // private immutable cloned model, no grant cache
 const live=()=>!closed&&Date.now()<until&&current()===true&&sourceCurrent(structuredClone(w),worldPin)===true;
 async function roles(){
  const query="SELECT current_database() db,session_user::text sr,current_user::text cr,rolsuper,has_schema_privilege(current_user,'public','CREATE') ddl,has_table_privilege(current_user,'public.facts','INSERT') writing FROM pg_roles WHERE rolname=current_user";
  const [wr,rr]=await Promise.all([writerPool.query(query),readerPool.query(query)]),a=wr.rows[0],b=rr.rows[0];
  return process.env.NODE_ENV!=='production'&&process.env.MCFT_I1_TEST_ONLY==='1'&&wr.rows.length===1&&rr.rows.length===1&&a.db==='geox_pv02_i1_test'&&a.sr==='geox_runtime_v1'&&a.cr===a.sr&&a.rolsuper===false&&a.ddl===false&&a.writing===true&&b.db===a.db&&b.sr==='geox_i1_isolated_reader_v1'&&b.cr===b.sr&&b.rolsuper===false&&b.ddl===false&&b.writing===false;
 }
 async function context(db=readerPool,tx=false,request){
  if(!live())return null;
  // Only a trusted original caller-transaction proof reader may provide
  // current identity/settlement in a live journal transaction. No fallback
  // to another connection or to a writer inside that transaction.
  const ctxTx=tx&&typeof readCurrentTransactionContext==='function'?await readCurrentTransactionContext(db,request):null;
  if(tx&&!ctxTx)return null;
  const paired=!tx&&typeof readCurrentSowingSettlement==='function';
  // Registered normal-host settlement already independently verifies seed
  // placement and returns the exact proof from that same fresh call. No
  // cross-call cache; transaction readers and legacy providers are unchanged.
  const verified=paired?await readCurrentSowingSettlement():null;
  const receipt=tx?ctxTx.receipt:paired?verified?.receipt:await readCurrentSowingReceipt(),p=receipt?.prepared;
  if(!receipt||!validateObservedSimulatedMeasureReceiptIntegrityV1(receipt)||p.kind!=='SOWING'||p.candidate_id!=='SOWING_REFERENCE'||p.program_fact_id!==s.program_fact_id||!same(p.scope,s,field)||p.approval_ref!==c.approval_ref||p.model_sowing_proof?.model_sowing_approval_ref!==c.generic_sowing_approval_ref||!receipt.model_sowing_run)return null;
  const proof=tx?ctxTx.proof:paired?verified?.proof:await readModeledSowingEffectProof(receipt);
  if(!proof||proof.sowing_receipt_id!==receipt.receipt_id||!id(proof.sowing_effect_ref)||!hex(proof.sowing_effect_sha256)||!whole(proof.sowing_effect_retained_at_ms)||proof.sowing_effect_retained_at_ms<receipt.simulated_observed_at_ms||proof.sowing_effect_retained_at_ms>Date.now()||proof.sowing_effect_retained_at_ms<c.created_at_ms)return null;
  const rows=(await db.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[proof.sowing_effect_ref])).rows,r=rows[0],e=r?.record_json?.payload;
  if(rows.length!==1||r.source!=='test-only/independent-modeled-sowing-effect/v1'||r.record_json.type!=='modeled_sowing_effect_proof_v1'||!exactHash(e)||r.fact_id!=='model-sowing-effect-'+e.content_sha256||e.content_sha256!==proof.sowing_effect_sha256||
   e.retained_at_ms!==proof.sowing_effect_retained_at_ms||ms(r.occurred_at)!==e.retained_at_ms||!same(e.scope,s)||e.receipt_id!==receipt.receipt_id||e.receipt_sha256!==digest(receipt)||e.consent_ref!==c.approval_ref||e.model_sowing_approval_ref!==c.generic_sowing_approval_ref||
   e.semantics!=='INDEPENDENT_MODELED_SEED_STOCK_AND_PLACEMENT_NOT_ACTUAL'||e.test_only!==true||e.production_hold!==true||e.physical_execution!==false||e.action_authority!==false)return null;
  const committed=(await db.query(`SELECT occurred_at,record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1'
   AND record_json#>>'{payload,approval_ref}'=$1 AND record_json#>>'{payload,program_fact_id}'=$2 AND record_json#>>'{payload,kind}'='WORK_RECEIPT'
   AND record_json#>>'{payload,body,event,receipt,receipt_id}'=$3 LIMIT 2`,[c.approval_ref,s.program_fact_id,receipt.receipt_id])).rows,j=committed[0]?.record_json?.payload;
  if(committed.length!==1||!j?.body||j.body_sha256!==digest(j.body)||j.body.event?.kind!=='WORK_RECEIPT'||digest(j.body.event.receipt)!==digest(receipt)||ms(committed[0].occurred_at)>e.observed_at_ms||!live())return null;
  if(c.generic_joint_side_band_p_approval_ref!==undefined&&(tx?ctxTx.jointPEffectCurrent:await readModeledJointPEffectCurrent(receipt))!==true)return null;
  const originalDay=tx?ctxTx.modeledSowingDay:typeof readOriginalModeledSowingDay==='function'?await readOriginalModeledSowingDay(receipt,proof):undefined;
  if((typeof readOriginalModeledSowingDay==='function'||tx)&&originalDay!==w.model_start_day)return null;
  const b=tx?ctxTx.binding:await readDeviceBinding(w.weather_device_id),identity=tx?ctxTx.identity:await readCurrentThermalIdentity();
  if(!b||b.device_id!==w.weather_device_id||b.device_id===p.device_id||b.template_code!=='ambient_node'||!whole(b.field_bound_ts_ms)||!whole(b.admitted_since_ms)||!id(b.registration_fact_id)||!id(b.binding_fact_id)||!Array.isArray(b.skill_refs)||!b.skill_refs.length||
   !identity||identity.program_fact_id!==s.program_fact_id||!same(identity.scope,s,field)||!date(identity.season_start)||!date(identity.season_end)||w.model_start_day<identity.season_start||w.model_end_day>identity.season_end||!live())return null;
  const anchor={scope:s,program_fact_id:s.program_fact_id,consent_ref:c.approval_ref,source_approval_ref:w.approval_ref,world_source_sha256:worldPin,identity,weather_binding_sha256:digest(b),sowing_receipt_sha256:digest(receipt),sowing_effect_proof:proof,source_semantics:semantics,...flags};
  return {anchor,context_sha256:digest(anchor),receipt,proof,binding:b,identity};
 }
 // One deterministic immutable anchor per original owner/source approval.
 // A replacement device, changed settlement, or changed environment grant
 // cannot silently relabel already elapsed logical days after reconnect.
 async function anchorCurrent(ctx,publish,db=readerPool){
  const ref='test:post-sow-anchor-'+digest([s,c.approval_ref,w.approval_ref]).slice(0,48);
  const read=async()=>{
   const rows=(await db.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[ref])).rows,r=rows[0],p=r?.record_json?.payload;
   if(!rows.length)return undefined;
   return rows.length===1&&r.source===daySource&&r.record_json.type===anchorType&&exactHash(p)&&p.source_context_sha256===ctx.context_sha256&&digest(p.anchor)===digest(ctx.anchor)&&whole(p.actual_retained_at_ms)&&p.actual_retained_at_ms>=ctx.proof.sowing_effect_retained_at_ms&&p.actual_retained_at_ms<=Date.now()&&ms(r.occurred_at)===p.actual_retained_at_ms;
  };
  const prior=await read();if(prior!==undefined)return prior;
  if(!publish||!live())return false;
  const t=Date.now();if(!await insert(ref,anchorType,{anchor:ctx.anchor,source_context_sha256:ctx.context_sha256,actual_retained_at_ms:t},t))return false;
  return await read()===true&&live();
 }
 async function retained(ctx,sourceDb=readerPool){
  // Read exact original fact IDs in two bounded SQL operations, then reuse
  // the per-day validator. This also detects a gap before a later record.
  const ids=Array.from({length:w.daily_extrema.length},(_,i)=>dayRef(ctx.context_sha256,i+1)).flatMap(x=>[x+'-claim',x]);
  const rows=(await sourceDb.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[ids])).rows;
  const rawIds=rows.filter(x=>x.record_json?.type===claimType).flatMap(x=>Array.isArray(x.record_json?.payload?.raw_fact_ids)&&x.record_json.payload.raw_fact_ids.length===4?x.record_json.payload.raw_fact_ids:[]);
  if(rawIds.length>4*w.daily_extrema.length||!rawIds.every(id))return null;
  const raws=rawIds.length?(await sourceDb.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[rawIds])).rows:[];
  const map=new Map([...rows,...raws].map(x=>[x.fact_id,x])),db={query:async(_q,[refs])=>({rows:refs.map(x=>map.get(x)).filter(Boolean)})};
  const records=[];let missing=false;
  for(let ordinal=1;ordinal<=w.daily_extrema.length;ordinal++){
   const r=await readSettledModeledThermalDayV1({db,scope:s,world:w,context_sha256:ctx.context_sha256,settled_at_ms:ctx.proof.sowing_effect_retained_at_ms,ordinal,binding:ctx.binding,wall_now_ms:Date.now()});
   if(r.status==='HOLD')return null;
   if(r.status==='MISSING'){missing=true;continue;}
   if(missing||records.at(-1)?.actual_observed_at_ms>=r.record.actual_observed_at_ms)return null;
   records.push(r.record);
  }
  return records;
 }
 async function insert(f,type,body,when){return (await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[f,iso(when),daySource,JSON.stringify({type,payload:sealed(body)})])).rowCount===1;}
 async function publishDay(ctx,next,aggregate){
  const start=performance.now(),phases={};let prev=start,result='HOLD';const mark=k=>{const now=performance.now();phases[k]=Math.floor(now-prev);prev=now;};try{
  const t=Date.now(),f=dayRef(ctx.context_sha256,next.ordinal),values=[next.min_temp_f,next.max_temp_f,next.logical_day,ctx.context_sha256];
  if(!live()||t<=ctx.binding.field_bound_ts_ms||t<ctx.binding.admitted_since_ms||t<=ctx.proof.sowing_effect_retained_at_ms)return false;
  const body={scope:s,source_context_sha256:ctx.context_sha256,source_approval_ref:w.approval_ref,weather_device_id:w.weather_device_id,binding_sha256:digest(ctx.binding),...next,actual_observed_at_ms:t,raw_fact_ids:rawMetrics.map(([m])=>rawId(s,w.weather_device_id,m,t)),source_semantics:semantics,...flags};
  const claimed=await insert(f+'-claim',claimType,body,t);mark('claim');if(!claimed)return false;
  for(let i=0;i<rawMetrics.length;i++){
   const [metric,unit]=rawMetrics[i];if(!live())return false;
   try{await ingestTelemetryV1(writerPool,{tenant_id:s.tenant_id,device_id:w.weather_device_id,metric,unit,value:values[i],ts_ms:t},{source:rawSource,project_id:s.project_id,group_id:s.group_id,field_id:s.field_id,quality_flags:['OK'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});}
   catch(error){if(typeof values[i]!=='string'||error.message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')return false;}finally{mark('telemetry_'+i);}
  }
  if(!live()||digest(await readDeviceBinding(w.weather_device_id))!==digest(ctx.binding))return false;mark('binding');
  const retainedAt=Date.now();if(!await insert(f,dayType,{...body,actual_retained_at_ms:retainedAt},retainedAt))return false;mark('day');
  const actual=await readSettledModeledThermalDayV1({db:readerPool,scope:s,world:w,context_sha256:ctx.context_sha256,settled_at_ms:ctx.proof.sowing_effect_retained_at_ms,ordinal:next.ordinal,binding:ctx.binding,wall_now_ms:Date.now()});
  mark('reader');if(actual.status!=='RETAINED')return false;
  console.log('GENERIC_POST_SETTLEMENT_MODELED_THERMAL_DAY_RETAINED',JSON.stringify({program_fact_id:s.program_fact_id,logical_day:next.logical_day,actual_observed_at:iso(t),actual_retained_at:iso(retainedAt),source_context_sha256:ctx.context_sha256,raw_fact_ids:body.raw_fact_ids,test_only:true,actual_field_date:false}));
  result='RETAINED';return actual.record;
 }finally{for(const [k,v] of Object.entries(phases))aggregate[k]=(aggregate[k]??0)+v;aggregate.attempts=(aggregate.attempts??0)+1;if(result==='RETAINED')aggregate.completed=(aggregate.completed??0)+1;}
 }
 async function run(publish){
  cached=null;
  const start=performance.now(),wall=Date.now(),seq=++traceSeq,phases={},dayPhases={};let prev=start,initial=null,final=null,result='HOLD';const mark=k=>{const now=performance.now();phases[k]=Math.floor(now-prev);prev=now;};
  try{console.log('LOCAL_MCFT_THERMAL_SOURCE_START '+JSON.stringify({program_fact_id:s.program_fact_id,seq,started_at_ms:wall,publish,test_only:true}));}catch{}
  try{
   if(!live()||!await roles())return null;mark('roles');
   const ctx=await context();mark('context');if(!ctx||!await anchorCurrent(ctx,publish))return null;mark('anchor');
   let records=await retained(ctx);mark('retained');if(!records)return null;initial=final=records.length;
   if(publish)for(let count=0;count<8;count++){
    const next=nextSettledModeledThermalDayV1({world:w,settled_at_ms:ctx.proof.sowing_effect_retained_at_ms,retained_count:records.length,wall_now_ms:Date.now()});
    if(!next)break;
    if(records.at(-1)?.actual_observed_at_ms>=Date.now())break;
    const record=await publishDay(ctx,next,dayPhases);if(!record)return null;records.push(record);final=records.length;
   }mark('publish_total');
   // A prescribed logical day whose observation is already due but absent
   // cannot be replaced by the last day's values or a stale projection.
   const due=settledModeledThermalDueAtV1({world:w,settled_at_ms:ctx.proof.sowing_effect_retained_at_ms,ordinal:records.length+1});
   const dueMissing=records.length<w.daily_extrema.length&&(due===null||Date.now()>=due);
   if(dueMissing||!records.length||Date.now()-records.at(-1).actual_retained_at_ms>=w.max_age_ms||!live())return null;
   // Same current source and settlement after all DB reads; no restoration
   // from uncertain partial records or historical owner approvals.
   const after=await context();mark('after');if(!after||after.context_sha256!==ctx.context_sha256)return null;
   const body={anchor:ctx.anchor,source_context_sha256:ctx.context_sha256,sowing_receipt:ctx.receipt,sowing_effect_proof:ctx.proof,identity:ctx.identity,
    modeled_sowing_day:w.model_start_day,logical_as_of:iso(Date.parse(w.model_start_day)+records.length*day+12*3600000),days:records,valid_until_ms:Math.min(until,records.at(-1).actual_retained_at_ms+w.max_age_ms),source_semantics:semantics,...flags};
   if(!noDue(body))return null;
   cached=sealed(body);result='CURRENT';return structuredClone(cached);
  }catch{return null;}finally{try{console.log('LOCAL_MCFT_THERMAL_SOURCE_END '+JSON.stringify({program_fact_id:s.program_fact_id,seq,started_at_ms:wall,observed_at_ms:Date.now(),publish,initial,final,elapsed_ms:Math.ceil(performance.now()-start),phases,day_phases:dayPhases,result,test_only:true}));}catch{}}
 }
 function noDue(r){
  if(!r?.days?.length)return false;
  if(r.days.length===w.daily_extrema.length)return true;
  const due=settledModeledThermalDueAtV1({world:w,settled_at_ms:r.sowing_effect_proof?.sowing_effect_retained_at_ms,ordinal:r.days.length+1});
  return due!==null&&Date.now()<due;
 }
 function start(publish){
  activePublish=publish;
  const finish=result=>{
   active=null;activePublish=false;
   if(queuedWriter){const waiting=queuedWriter;queuedWriter=null;
    // An explicitly requested refresh which overlapped this independent
    // reader has no writer work if the just-verified exact history is still
    // current and the next source day is not due. Share this invocation's
    // result, not a prior cache. Otherwise perform the original fresh
    // writer run; its invalidation and publication guards remain unchanged.
    let unchanged=false;try{unchanged=!!result&&assertCurrentSettledThermalHistory(result);}catch{}
    waiting.resolve(unchanged?structuredClone(result):start(true));
   }
   return result;
  };
  active=run(publish).then(finish,error=>{finish(null);throw error;});
  return active;
 }
 function launch(publish){
  if(!active)return start(publish);
  if(!publish||activePublish)return active;
  if(!queuedWriter){let resolve;const promise=new Promise(ok=>{resolve=ok;});queuedWriter={promise,resolve};}
  return queuedWriter.promise;
 }
 const assertCurrentSettledThermalHistory=record=>live()&&!!cached&&Date.now()<cached.valid_until_ms&&noDue(cached)&&exactHash(record)&&digest(record)===digest(cached);
 async function readInTransaction(tx,request){
  try{
   const prior=cached;
   if(!tx||typeof tx.query!=='function'||!prior||!assertCurrentSettledThermalHistory(prior))return null;
   const ctx=await context(tx,true,request);if(!ctx||ctx.context_sha256!==prior.source_context_sha256||!await anchorCurrent(ctx,false,tx))return null;
   const records=await retained(ctx,tx);if(!records||digest(records)!==digest(prior.days))return null;
   const due=settledModeledThermalDueAtV1({world:w,settled_at_ms:ctx.proof.sowing_effect_retained_at_ms,ordinal:records.length+1});
   const dueMissing=records.length<w.daily_extrema.length&&(due===null||Date.now()>=due);
   if(dueMissing||!assertCurrentSettledThermalHistory(prior))return null;
   return structuredClone(prior);
  }catch{return null;}
 }
 return Object.freeze({refresh:()=>launch(true),readCurrentSettledThermalHistory:(tx,request)=>tx===undefined?launch(false):readInTransaction(tx,request),assertCurrentSettledThermalHistory,close(){closed=true;cached=null;}});
}
// The original numerical projector consumes this exact admitted source,
// never a fake SCENARIO_DAY history. It remains model-only and has no stage
// authority. Generic source semantics must be retained by its consumer.
export function projectManagerSettledModeledThermalReferenceV1({snapshot,catalog,wall_as_of_ms,assertCurrent}){
 try{
  const m=snapshot,i=m?.identity,r=m?.sowing_receipt,p=m?.sowing_effect_proof;
  if(!exactHash(m)||m.source_semantics!==semantics||Object.entries(flags).some(([k,v])=>m[k]!==v)||!same(i.scope,m.anchor.scope,field)||i.program_fact_id!==m.anchor.program_fact_id||
   !whole(wall_as_of_ms)||wall_as_of_ms>=m.valid_until_ms||!p||!validateObservedSimulatedMeasureReceiptIntegrityV1(r)||!r.prepared?.model_sowing_proof||!r.model_sowing_run||r.receipt_id!==p.sowing_receipt_id||
   !Array.isArray(m.days)||!m.days.length||!date(m.modeled_sowing_day)||m.anchor.sowing_receipt_sha256!==digest(r)||m.anchor.sowing_effect_proof.sowing_effect_sha256!==p.sowing_effect_sha256||m.source_context_sha256!==digest(m.anchor)||
   m.logical_as_of!==iso(Date.parse(m.modeled_sowing_day)+m.days.length*day+12*3600000)||typeof assertCurrent!=='function'||assertCurrent(m)!==true)return null;
  const days=[];
  for(let ordinal=1;ordinal<=m.days.length;ordinal++){
   const d=m.days[ordinal-1],local_date=iso(Date.parse(m.modeled_sowing_day)+(ordinal-1)*day).slice(0,10);
   if(!exactHash(d)||d.ordinal!==ordinal||d.logical_day!==local_date||!same(d.scope,m.anchor.scope)||d.source_context_sha256!==m.source_context_sha256||d.source_semantics!==semantics||!whole(d.actual_observed_at_ms)||!whole(d.actual_retained_at_ms)||d.actual_observed_at_ms<=p.sowing_effect_retained_at_ms||d.actual_retained_at_ms<d.actual_observed_at_ms||d.actual_retained_at_ms>wall_as_of_ms||!validExtrema({min_temp_f:d.min_temp_f,max_temp_f:d.max_temp_f})||!Array.isArray(d.raw_fact_ids)||d.raw_fact_ids.length!==4||!d.raw_fact_ids.every(id)||ordinal>1&&m.days[ordinal-2].actual_observed_at_ms>=d.actual_observed_at_ms)return null;
   days.push({local_date,min_temp_f:d.min_temp_f,max_temp_f:d.max_temp_f,available_at:iso(Date.parse(local_date)+day),raw_fact_ref:d.raw_fact_ids[0],raw_fact_sha256:digest([d.min_temp_f,'degF',d.actual_observed_at_ms])});
  }
  const selected=selectManagerSimulatedCultivarThermalPolicyV1({...i,logical_as_of:m.logical_as_of},catalog);
  if(selected.status!=='SIMULATED_CULTIVAR_POLICY_SELECTED')return null;
  const bind={scope:i.scope,program_fact_id:i.program_fact_id,crop_code:i.crop_code,cultivar_id:i.cultivar_id,test_only:true,source_lane:'SIMULATED_DEV_ONLY',formal_eligible:false,physical_execution:false};
  const historyBody={...bind,source_ref:'settled-thermal-history-'+digest(m.days).slice(0,48),semantics:'VIRTUAL_FIELD_COMPLETE_LOCAL_DAY_EXTREMA_F',local_time_zone:'UTC',available_at:m.logical_as_of,days};
  const input={...i,receipt:r,calendar:{semantics:'SIMULATED_LOGICAL_CALENDAR_NOT_WALL_CLOCK',local_time_zone:'UTC',logical_as_of:m.logical_as_of,modeled_sowing_day:m.modeled_sowing_day,
   sowing_admission_sha256:p.sowing_effect_sha256},history:sealed(historyBody),policy:selected.policy,test_only:true,production_hold:true,physical_execution:false};
  const result=projectManagerModeledSowingThermalV1(input);
  return result.status==='SIMULATED_THERMAL_MODEL_REFERENCE'&&assertCurrent(m)===true?{input,result,source_snapshot:structuredClone(m),sowing_anchor_semantics:'GENERIC_MODELED_SOWING_SETTLEMENT_NOT_SCENARIO_JOURNAL',...flags}:null;
 }catch{return null;}
}
