// Independent modeled environmental calendar for the normal host. No stage,
// work, dose or next activity is generated. Actual wall observations and the
// modeled crop day are separate. Existing journal owns chronology admission.
import {digest,sha256} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {ingestTelemetryV1} from '../../../apps/server/src/services/telemetry_ingest_service_v1.ts';
import {simulatedScenarioCalendarDigestV1,validateSimulatedScenarioHistoryIntegrityV1} from '../../../apps/server/src/services/manager_simulated_scenario_calendar_v1.ts';
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'];
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x),same=(a,b,ks=keys)=>ks.every(k=>id(a?.[k])&&a[k]===b?.[k]),iso=t=>new Date(t).toISOString();
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&iso(Date.parse(x)).slice(0,10)===x;
const ms=x=>x instanceof Date?x.getTime():typeof x==='string'?Date.parse(x):NaN;
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false},source='device_simulator_v1';
const day=86400000,dayMetric='scenario_modeled_day',hashMetric='scenario_calendar_sha256';
const validAdmission=a=>a&&a.mode==='TEST_ONLY'&&a.source_lane==='SIMULATED_DEV_ONLY'&&a.production_hold===true&&a.physical_execution===false&&id(a.approval_ref)&&id(a.scenario_ref)&&id(a.weather_device_id)&&
 date(a.start_day)&&date(a.end_day)&&a.start_day<a.end_day&&Number.isSafeInteger(a.valid_until_ms)&&a.valid_until_ms>Date.now()&&Number.isSafeInteger(a.day_interval_ms)&&a.day_interval_ms>=100&&a.day_interval_ms<=3600000&&Number.isSafeInteger(a.max_age_ms)&&a.max_age_ms>=30000&&a.max_age_ms<=86400000&&Array.isArray(a.daily_extrema)&&a.daily_extrema.length>=1&&a.daily_extrema.length<=732&&a.daily_extrema.length<=(Date.parse(a.end_day)-Date.parse(a.start_day))/day&&a.daily_extrema.every(x=>typeof x?.min_temp_f==='number'&&Number.isFinite(x.min_temp_f)&&typeof x.max_temp_f==='number'&&Number.isFinite(x.max_temp_f)&&x.min_temp_f<=x.max_temp_f&&x.min_temp_f>=-40&&x.max_temp_f<=150);
export function buildManagerLocalModeledCalendarV1({scope,crop_code,admission,deviceIds}){
 const a=admission,d=deviceIds;
 if(!same(scope,scope)||!id(crop_code)||!validAdmission(a)||!d||![d.seedbed,d.rootzone,d.weather,d.seed,d.fertilizer].every(id)||new Set([d.seedbed,d.rootzone,d.weather,d.seed,d.fertilizer]).size!==5||d.weather!==a.weather_device_id)throw Error('MODELED_CALENDAR_INDEPENDENT_SOURCE_ADMISSION_REQUIRED');
 const bind=(device_id,observations)=>({device_id,source,max_age_ms:a.max_age_ms,modeled_day_metric:dayMetric,calendar_sha256_metric:hashMetric,observations:observations.map(([metric,unit])=>({metric,unit}))});
 const calendar={scope:Object.fromEntries(keys.slice(0,6).map(k=>[k,scope[k]])),program_fact_id:scope.program_fact_id,crop_code,scenario_ref:a.scenario_ref,start_day:a.start_day,end_day:a.end_day,bindings:[
   bind(d.seedbed,[['soil_temperature','celsius']]),bind(d.rootzone,[['soil_moisture','%VWC']]),bind(d.weather,[['daily_min_temp_f','degF'],['daily_max_temp_f','degF']]),
   bind(d.seed,[['receipt_token','sha256'],['receipt_quantity','seed']]),bind(d.fertilizer,[['receipt_token','sha256'],['receipt_quantity','kg']])],...flags};
 simulatedScenarioCalendarDigestV1(calendar);return calendar;
}
export function prepareManagerLocalModeledCalendarSourceV1({writerPool,readerPool,scope,approval_ref,calendar,admission,started_at_ms,valid_until_ms,current,sourceCurrent,readDeviceBinding,readSowingTransitionProof}){
 const a=structuredClone(admission),c=structuredClone(calendar),s=Object.freeze({...scope}),hash=simulatedScenarioCalendarDigestV1(c);
 if(!same(s,s)||!same(c.scope,s,keys.slice(0,6))||c.program_fact_id!==s.program_fact_id||!validAdmission(a)||a.scenario_ref!==c.scenario_ref||a.start_day!==c.start_day||a.end_day!==c.end_day||!id(approval_ref)||approval_ref===a.approval_ref||
  !Number.isSafeInteger(started_at_ms)||!Number.isSafeInteger(valid_until_ms)||typeof current!=='function'||typeof sourceCurrent!=='function'||typeof readDeviceBinding!=='function'||typeof readSowingTransitionProof!=='function'||!writerPool||!readerPool)
  throw Error('MODELED_CALENDAR_SCOPE_OR_MODE_INVALID');
 const until=Math.min(a.valid_until_ms,valid_until_ms),pending=[],seen=new Map();
 let closed=false,stalled=false,verified=false,checking=null,active=null,draining=null,journalRef=null,modeled_day=c.start_day,complete=0,anchor=null,sowing=null,history=null;
 const live=()=>!closed&&!stalled&&Date.now()<until&&current()===true&&sourceCurrent()===true;
 const assertLive=()=>{if(!live())throw Error('MODELED_CALENDAR_SOURCE_NOT_CURRENT');};
 async function roles(){
  if(verified)return true;
  if(checking)return checking;
  checking=Promise.all([writerPool,readerPool].map(p=>p.query("SELECT current_database() db,session_user::text sr,current_user::text cr,rolsuper,has_schema_privilege(current_user,'public','CREATE') ddl,has_table_privilege(current_user,'public.facts','INSERT') writing FROM pg_roles WHERE rolname=current_user"))).then(rr=>{
   const w=rr[0].rows[0],r=rr[1].rows[0];verified=process.env.MCFT_I1_TEST_ONLY==='1'&&w?.db==='geox_pv02_i1_test'&&w.sr==='geox_runtime_v1'&&w.cr===w.sr&&w.rolsuper===false&&w.ddl===false&&w.writing===true&&r?.db===w.db&&r.sr==='geox_i1_isolated_reader_v1'&&r.cr===r.sr&&r.rolsuper===false&&r.ddl===false&&r.writing===false;return verified;
  }).finally(()=>checking=null);
  return checking;
 }
 const binding=d=>c.bindings.find(x=>x.device_id===d);
 async function emit(device_id,metric,value,unit,t){
  assertLive();
  const req={tenant_id:s.tenant_id,device_id,metric,value,unit,ts_ms:t};
  let out;
  try{out=await ingestTelemetryV1(writerPool,req,{source,project_id:s.project_id,group_id:s.group_id,field_id:s.field_id,quality_flags:['OK'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});}
  catch(e){if(typeof value!=='string'||e.message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')throw e;}
  const raw='raw_'+sha256([s.tenant_id,device_id,metric,t].join('|'));
  const actual=(await readerPool.query('SELECT occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[raw])).rows,r=actual[0],p=r?.record_json?.payload;
  if(actual.length!==1||r.source!==source||ms(r.occurred_at)!==t||r.record_json.type!=='raw_telemetry_v1'||p?.metric!==metric||p.unit!==unit||p.value!==value||p.ts_ms!==t||p.source_lane!=='SIMULATED_DEV_ONLY'||p.is_simulated!==true||p.formal_eligible!==false)throw Error('MODELED_CALENDAR_RAW_NOT_RETAINED');
  return {raw,obs:out?.observation?.fact_id??raw};
 }
 async function annotateRaw(event){
  try{
   assertLive();if(!await roles())throw Error('MODELED_CALENDAR_DEDICATED_ROLE_REQUIRED');
   const e=structuredClone(event),b=binding(e.device_id),t=e.wall_observed_at_ms,atDay=modeled_day;
   if(!b||!Number.isSafeInteger(t)||t<started_at_ms||t>Date.now()||Date.now()-t>=b.max_age_ms||!id(e.source_event_ref)||!id(e.primary_raw_fact_id)||!Array.isArray(e.raw_fact_ids)||!e.raw_fact_ids.includes(e.primary_raw_fact_id)||!e.raw_fact_ids.every(id)||new Set(e.raw_fact_ids).size!==e.raw_fact_ids.length||!['OBSERVATION','SOWING_RECEIPT'].includes(e.kind))return false;
   const key=digest([e,atDay]),prior=seen.get(e.source_event_ref);
   if(prior!==undefined)return prior===key;
   const d=await readDeviceBinding(e.device_id);if(!d||d.device_id!==e.device_id||!Number.isSafeInteger(d.field_bound_ts_ms)||t<=d.field_bound_ts_ms||!live())return false;
   const rows=(await readerPool.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[e.raw_fact_ids])).rows;
   if(rows.length!==e.raw_fact_ids.length||rows.some(r=>{const j=r.record_json,p=j?.payload;return r.source!==source||j.type!=='raw_telemetry_v1'||j.entity?.tenant_id!==s.tenant_id||j.entity?.device_id!==e.device_id||p?.ts_ms!==t||p.source!==source||p.source_lane!=='SIMULATED_DEV_ONLY'||p.is_simulated!==true||p.formal_eligible!==false||!b.observations.some(m=>m.metric===p.metric&&m.unit===p.unit);}))return false;
   // Same actual device event timestamp, attached contemporaneously before
   // work feedback is returned. These are metadata, not biological dates.
   const dm=await emit(e.device_id,dayMetric,atDay,'ISO_DATE',t),hm=await emit(e.device_id,hashMetric,hash,'sha256',t);
   if(!live()||atDay!==modeled_day)return false;
   pending.push({...e,modeled_day:atDay,raw_fact_ids:[...e.raw_fact_ids,dm.raw,hm.raw]});
   seen.set(e.source_event_ref,key);return true;
  }catch{stalled=true;return false;}
 }
 async function flush(journal=journalRef){
  if(draining)return draining;
  if(!live()||!journal||typeof journal.admitCalendarEvents!=='function'||typeof journal.readCalendarHistory!=='function')return false;
  journalRef=journal;
  draining=(async()=>{
   try{
    if(!await roles())return false;
    while(pending.length){
     assertLive();const e=pending[0];
     if(e.kind==='SOWING_RECEIPT'){
      const proof=await readSowingTransitionProof();if(!proof)return false;
      if(!id(proof.sowing_receipt_id)||!id(proof.sowing_effect_ref)||typeof proof.sowing_effect_sha256!=='string'||!Number.isSafeInteger(proof.sowing_effect_retained_at_ms)||proof.sowing_effect_retained_at_ms<e.wall_observed_at_ms||proof.sowing_effect_retained_at_ms>Date.now())return false;
      sowing=structuredClone(proof);
     }
     const h=await journal.admitCalendarEvents([e],e.modeled_day);
     if(!h||!validateSimulatedScenarioHistoryIntegrityV1(c,h)||!h.admissions.some(x=>x.source_event_ref===e.source_event_ref&&x.modeled_day===e.modeled_day&&x.wall_observed_at_ms===e.wall_observed_at_ms))throw Error('MODELED_CALENDAR_EVENT_NOT_ADMITTED');
     if(e.kind==='SOWING_RECEIPT'&&!h.admissions.some(x=>x.kind==='SOWING_RECEIPT'&&x.sowing_receipt_id===sowing.sowing_receipt_id&&x.source_event_ref===e.source_event_ref))throw Error('MODELED_CALENDAR_SOWING_RECEIPT_MISMATCH');
     pending.shift();history=h;
    }
    const h=await journal.readCalendarHistory();if(h&&!validateSimulatedScenarioHistoryIntegrityV1(c,h))throw Error('MODELED_CALENDAR_HISTORY_INVALID');
    history=h;return live();
   }catch(e){console.log('D27_MODELED_CALENDAR_HOLD',JSON.stringify({reason:typeof e?.message==='string'&&/^[A-Z0-9_]+$/.test(e.message)?e.message:'MODELED_CALENDAR_ADMISSION_UNAVAILABLE'}));stalled=true;return false;}
  })().finally(()=>draining=null);
  return draining;
 }
 async function run(journal){
  if(!live()||!await flush(journal))return false;
  const proof=await readSowingTransitionProof();
  const admitted=history?.admissions.find(x=>x.kind==='SOWING_RECEIPT');
  if(!proof||!admitted)return true; // pre-sowing raw observations only
  if(!sowing||digest(proof)!==digest(sowing)||admitted.sowing_receipt_id!==proof.sowing_receipt_id)return false;
  // No phase or threshold drives this progression. Independent owner world
  // supplies one complete modeled observation day at a real elapsed cadence.
  if(anchor===null)anchor=Date.now();
  // Catch up only owner-scheduled logical days whose independent wall
  // interval has already elapsed. Actual ingress timestamps are never
  // backdated; cap per refresh to avoid monopolizing the native scheduler.
  for(let emitted=0;emitted<8&&complete<a.daily_extrema.length&&Date.now()>=anchor+(complete+1)*a.day_interval_ms;emitted++){
   const w=a.weather_device_id,b=await readDeviceBinding(w);
   if(!b||b.device_id!==w||b.template_code!=='ambient_node'||!live())return false;
   const t=Date.now(),next=iso(Date.parse(c.start_day)+(complete+1)*day).slice(0,10),x=a.daily_extrema[complete];
   if(t<=b.field_bound_ts_ms||next>c.end_day)return false;
   if(history.admissions.at(-1)?.wall_observed_at_ms>=t)break;
   try{
    modeled_day=next;
    const min=await emit(w,'daily_min_temp_f',x.min_temp_f,'degF',t),max=await emit(w,'daily_max_temp_f',x.max_temp_f,'degF',t);
    if(!await annotateRaw({device_id:w,wall_observed_at_ms:t,source_event_ref:min.obs,primary_raw_fact_id:min.raw,raw_fact_ids:[min.raw,max.raw],kind:'OBSERVATION'})||!await flush(journal))throw Error('MODELED_DAILY_RAW_ADMISSION_UNAVAILABLE');
    complete++;
    console.log('D27_MODELED_DAILY_EXTREMA_RETAINED',JSON.stringify({modeled_day,actual_wall_observed_at:iso(t),daily_ordinal:complete,min_raw:min.raw,max_raw:max.raw,calendar_sha256:hash,test_only:true,actual_field_date:false}));
   }catch{stalled=true;return false;}
  }
  return true;
 }
 function refresh(journal){if(active)return active;active=run(journal).catch(()=>false).finally(()=>active=null);return active;}
 async function readCalendarState(){
  if(!live()||pending.length||!journalRef)return null;
  const h=await journalRef.readCalendarHistory();
  if(!h||!validateSimulatedScenarioHistoryIntegrityV1(c,h)||!history||h.history_sha256!==history.history_sha256)return null;
  const proof=await readSowingTransitionProof(),sown=h.admissions.find(x=>x.kind==='SOWING_RECEIPT');
  if(!proof||!sowing||digest(proof)!==digest(sowing)||sown?.sowing_receipt_id!==proof.sowing_receipt_id)return null;
  const count=h.admissions.filter(x=>x.device_id===a.weather_device_id&&x.kind==='OBSERVATION'&&['daily_min_temp_f','daily_max_temp_f'].includes(x.primary_metric)).length;
  if(count!==complete||h.admissions.at(-1)?.modeled_day!==modeled_day)return null;
  return {calendar:structuredClone(c),history:structuredClone(h),modeled_day,sowing_transition_proof:structuredClone(proof),complete_daily_count:count,source_current:live(),complete_schedule:count===a.daily_extrema.length};
 }
 return {calendar:structuredClone(c),annotateRaw,flush,refresh,readCalendarState,readSowingTransitionProof,close(){closed=true;}};
}
