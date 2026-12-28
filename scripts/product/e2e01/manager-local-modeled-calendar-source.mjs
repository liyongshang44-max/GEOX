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
// Explicit independent owner-permitted modeled review raw roles. These are
// not real calibrated sensors; no stage, suitability, quantity, or work
// decision is inferred by these schemas. They only name original raw inputs.
const nMetrics={stage:[['leaf_collar_count','count'],['exceptionally_cold_wet_spring','bool'],['low_mineralization_concern','bool']],
 sample:[['sample_nmin','kg_N/ha'],['sample_depth_top','cm'],['sample_depth_bottom','cm'],['sample_row_distance','cm']],
 access:[['n_top_trafficable','bool']],weather:[['n_top_weather_access','bool'],['n_top_window_start','epoch_ms'],['n_top_window_end','epoch_ms']]};
const hMetrics={kernel:[['preharvest_kernel_moisture','percent'],['preharvest_kernel_uncertainty','percentage_point'],['preharvest_kernel_sample_id','id']],
 phenology:[['preharvest_black_layer','bool']],access:[['harvest_field_trafficable','bool']],weather:[['harvest_weather_access','bool'],['harvest_weather_start','ISO_INSTANT'],['harvest_weather_end','ISO_INSTANT']],
 equipment:[['harvest_combine_ready','bool'],['harvest_combine_start','ISO_INSTANT'],['harvest_combine_end','ISO_INSTANT']]};
const roleIds=(p,metrics)=>Object.keys(metrics).map(k=>p?.devices?.[k]),has=(p,k,metrics)=>roleIds(p,metrics).includes(k);
const number=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const bool=v=>typeof v==='boolean';
const dayOffset=(x,a)=>Number.isSafeInteger(x)&&x>=1&&x<=a.daily_extrema.length;
const dwell=x=>Number.isSafeInteger(x)&&x>=1000&&x<=3600000;
const window=w=>w&&Number.isSafeInteger(w.start_minute_utc)&&Number.isSafeInteger(w.end_minute_utc)&&w.start_minute_utc>=0&&w.start_minute_utc<w.end_minute_utc&&w.end_minute_utc<=1440;
const permit=(v,a,metrics)=>v&&v.mode==='TEST_ONLY'&&v.source_lane==='SIMULATED_DEV_ONLY'&&v.production_hold===true&&v.physical_execution===false&&id(v.approval_ref)&&v.approval_ref!==a.approval_ref&&
 Number.isSafeInteger(v.approved_at_ms)&&v.approved_at_ms<=Date.now()&&Number.isSafeInteger(v.valid_until_ms)&&v.valid_until_ms>Date.now()&&v.valid_until_ms<=a.valid_until_ms&&
 !!v.devices&&Object.keys(v.devices).length===Object.keys(metrics).length&&roleIds(v,metrics).every(id)&&new Set(roleIds(v,metrics)).size===Object.keys(metrics).length;
const validPhenotypeDuration=(n,maxAge)=>dwell(n.phenotype_hold_ms)&&n.phenotype_hold_ms<=n.dwell_ms&&n.phenotype_hold_ms<=maxAge;
// Explicit source-world stability is bounded by raw observation custody and
// the admitted wall lease; no leaf threshold or thermal estimate is supplied.
export function modeledNTopPhenotypeIntervalV1({n_top:n,max_age_ms,observed_at_ms:t,retained_at_ms:r,lease_until_ms:lease}){
 if(!n||!validPhenotypeDuration(n,max_age_ms)||![t,r,lease,n.approved_at_ms,n.valid_until_ms,max_age_ms].every(Number.isSafeInteger)||t<n.approved_at_ms||r<t)return null;
 const next=t+n.phenotype_hold_ms,valid=Math.min(next,n.valid_until_ms,lease,t+max_age_ms);
 return Number.isSafeInteger(next)&&valid>r?{next_change_not_before_ms:next,valid_until_ms:valid}:null;
}
function validReviews(a){
 if(a.wall_schedule!==undefined&&(!a.wall_schedule||Object.keys(a.wall_schedule).length!==2||!dayOffset(a.wall_schedule.pause_after_day_offset,a)||a.wall_schedule.pause_after_day_offset>=a.daily_extrema.length||
   !Number.isSafeInteger(a.wall_schedule.resume_at_ms)||a.wall_schedule.resume_at_ms>=a.valid_until_ms))return false;
 const n=a.n_top,h=a.harvest;
 if(n?.phenotype_hold_ms!==undefined&&!validPhenotypeDuration(n,a.max_age_ms))return false;
 if(n!==undefined&&(!permit(n,a,nMetrics)||!dayOffset(n.modeled_day_offset,a)||!dwell(n.dwell_ms)||
   !Number.isSafeInteger(n.stage?.leaf_collar_count)||!number(n.stage.leaf_collar_count,0,100)||!bool(n.stage.exceptionally_cold_wet_spring)||!bool(n.stage.low_mineralization_concern)||
   !number(n.sample?.sample_nmin,0,100000)||!number(n.sample.sample_depth_top,0,1000)||!number(n.sample.sample_depth_bottom,0,1000)||n.sample.sample_depth_bottom<=n.sample.sample_depth_top||!number(n.sample.sample_row_distance,0,1000)||
   !bool(n.access?.n_top_trafficable)||!bool(n.weather?.n_top_weather_access)||!dwell(n.weather.window_duration_ms)))return false;
 if(h!==undefined&&(!permit(h,a,hMetrics)||h.kernel_support?.representative!==true||h.kernel_support?.direct_measurement!==true||h.kernel_support?.postharvest!==false||
   h.phenology_support?.representative!==true||h.phenology_support?.direct_observation!==true||h.phenology_support?.postharvest!==false||!Array.isArray(h.observations)||!h.observations.length||h.observations.length>16||
   h.observations.some((v,i)=>!dayOffset(v.modeled_day_offset,a)||i>0&&v.modeled_day_offset<=h.observations[i-1].modeled_day_offset||!dwell(v.dwell_ms)||
     !Array.isArray(v.kernel_samples)||!v.kernel_samples.length||v.kernel_samples.length>256||new Set(v.kernel_samples.map(x=>x.sample_id)).size!==v.kernel_samples.length||
     v.kernel_samples.some(x=>!id(x.sample_id)||!number(x.moisture_pct_wet_basis,0,100)||!number(x.absolute_uncertainty_pct,0,100))||
     !bool(v.black_layer)||!bool(v.trafficable)||!bool(v.weather_access)||!window(v.weather_window)||!bool(v.combine_ready)||!window(v.equipment_window))))return false;
 return !(n&&h&&(n.approval_ref===h.approval_ref||h.observations.some(v=>v.modeled_day_offset===n.modeled_day_offset)));
}
export function buildManagerLocalModeledCalendarV1({scope,crop_code,admission,deviceIds}){
 const a=admission,d=deviceIds;
 if(!same(scope,scope)||!id(crop_code)||!validAdmission(a)||!validReviews(a)||!d||![d.seedbed,d.rootzone,d.weather,d.seed,d.fertilizer].every(id)||new Set([d.seedbed,d.rootzone,d.weather,d.seed,d.fertilizer]).size!==5||d.weather!==a.weather_device_id)throw Error('MODELED_CALENDAR_INDEPENDENT_SOURCE_ADMISSION_REQUIRED');
 const review=d.review_sources;
 const exactRole=(p,metrics,prefix)=>Object.keys(metrics).every(k=>review?.[prefix+'_'+k+'_id']===p.devices[k]);
 const extras=[...(a.n_top?roleIds(a.n_top,nMetrics):[]),...(a.harvest?roleIds(a.harvest,hMetrics):[])];
 // An owner raw permit does not itself install a device or authorize the
 // role; IDs must also be the admitted native connection identities.
 if(a.n_top&&!exactRole(a.n_top,nMetrics,'n_top')||a.harvest&&!exactRole(a.harvest,hMetrics,'harvest')||
   new Set([d.seedbed,d.rootzone,d.weather,d.seed,d.fertilizer,...extras]).size!==5+extras.length)throw Error('MODELED_CALENDAR_REVIEW_DEVICE_ROLE_MISMATCH');
 const bind=(device_id,observations)=>({device_id,source,max_age_ms:a.max_age_ms,modeled_day_metric:dayMetric,calendar_sha256_metric:hashMetric,observations:observations.map(([metric,unit])=>({metric,unit}))});
 const calendar={scope:Object.fromEntries(keys.slice(0,6).map(k=>[k,scope[k]])),program_fact_id:scope.program_fact_id,crop_code,scenario_ref:a.scenario_ref,start_day:a.start_day,end_day:a.end_day,bindings:[
   bind(d.seedbed,[['soil_temperature','celsius']]),bind(d.rootzone,[['soil_moisture','%VWC']]),bind(d.weather,[['daily_min_temp_f','degF'],['daily_max_temp_f','degF']]),
   bind(d.seed,[['receipt_token','sha256'],['receipt_quantity','seed']]),bind(d.fertilizer,[['receipt_token','sha256'],['receipt_quantity','kg'],...(a.n_top?[['stock_delivery_token','id'],['stock_delivery_quantity','kg']]:[])]),
   ...(a.n_top?Object.keys(nMetrics).map(k=>bind(a.n_top.devices[k],nMetrics[k])):[]),
   ...(a.harvest?Object.keys(hMetrics).map(k=>bind(a.harvest.devices[k],hMetrics[k])):[])],...flags};
 simulatedScenarioCalendarDigestV1(calendar);return calendar;
}
export function prepareManagerLocalModeledCalendarSourceV1({writerPool,readerPool,scope,approval_ref,calendar,admission,started_at_ms,valid_until_ms,current,sourceCurrent,readDeviceBinding,readSowingTransitionProof}){
 const a=structuredClone(admission),c=structuredClone(calendar),s=Object.freeze({...scope}),hash=simulatedScenarioCalendarDigestV1(c);
 if(!same(s,s)||!same(c.scope,s,keys.slice(0,6))||c.program_fact_id!==s.program_fact_id||!validAdmission(a)||!validReviews(a)||a.scenario_ref!==c.scenario_ref||a.start_day!==c.start_day||a.end_day!==c.end_day||!id(approval_ref)||approval_ref===a.approval_ref||
  !Number.isSafeInteger(started_at_ms)||!Number.isSafeInteger(valid_until_ms)||typeof current!=='function'||typeof sourceCurrent!=='function'||typeof readDeviceBinding!=='function'||typeof readSowingTransitionProof!=='function'||!writerPool||!readerPool)
  throw Error('MODELED_CALENDAR_SCOPE_OR_MODE_INVALID');
 if([a.n_top?.approval_ref,a.harvest?.approval_ref].includes(approval_ref)||a.wall_schedule&&a.wall_schedule.resume_at_ms<=started_at_ms)throw Error('MODELED_CALENDAR_REVIEW_OWNER_TIME_OR_REF_INVALID');
 const until=Math.min(a.valid_until_ms,valid_until_ms),pending=[],seen=new Map();
 if(a.wall_schedule&&a.wall_schedule.resume_at_ms>=until)throw Error('MODELED_CALENDAR_REVIEW_OUTSIDE_OWNER_LEASE');
 const roleBindingValid=(p,metrics)=>Object.keys(metrics).every(k=>{const b=c.bindings.find(x=>x.device_id===p.devices[k]);return !!b&&digest(b.observations)===digest(metrics[k].map(([metric,unit])=>({metric,unit})))&&b.source===source;});
 if(a.n_top&&!roleBindingValid(a.n_top,nMetrics)||a.harvest&&!roleBindingValid(a.harvest,hMetrics))throw Error('MODELED_CALENDAR_REVIEW_BINDING_NOT_ADMITTED');
 let closed=false,stalled=false,verified=false,checking=null,active=null,draining=null,journalRef=null,modeled_day=c.start_day,complete=0,anchor=null,sowing=null,history=null,dwellUntil=0,nPermit=null,hPermit=null,phenotype=null,phenotypeVerified=false;
 const reviewed=new Set();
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
  catch(e){if(!['string','boolean'].includes(typeof value)||e.message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')throw e;}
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
 // Actual current native installation and exact independent permit, not
 // a measurement qualification inferred from its display/template.
 async function readReviewPermit(kind){
  const n=kind==='N_TOP',p=n?a.n_top:a.harvest,m=n?nMetrics:hMetrics;
  const clear=()=>{if(n)nPermit=null;else hPermit=null;return null;};
  if(!live()||!p||!permit(p,a,m)||!await roles())return clear();
  for(const k of Object.keys(m)){
   const b=await readDeviceBinding(p.devices[k]);
   if(!b||b.device_id!==p.devices[k]||b.template_code!=='simulated_review_source'||b.role!==kind+'_'+k.toUpperCase()||!Number.isSafeInteger(b.field_bound_ts_ms)||!id(b.registration_fact_id)||!id(b.binding_fact_id)||!Array.isArray(b.skill_refs)||!b.skill_refs.length||!live())return clear();
  }
  const common={scope:structuredClone(s),approval_ref:p.approval_ref,approved_at_ms:p.approved_at_ms,valid_until_ms:Math.min(p.valid_until_ms,until),mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false};
  const normalized=n?{...common,sample_device_id:p.devices.sample}:{...common,kernel_device_id:p.devices.kernel,phenology_device_id:p.devices.phenology,devices:structuredClone(p.devices),kernel_support:structuredClone(p.kernel_support),phenology_support:structuredClone(p.phenology_support)};
  if(!live()||normalized.valid_until_ms<=Date.now())return clear();
  if(n)nPermit=normalized;else hPermit=normalized;
  return structuredClone(normalized);
 }
 const readNTopSourceAdmission=()=>readReviewPermit('N_TOP'),readHarvestSourceAdmission=()=>readReviewPermit('HARVEST');
 const currentPermit=(record,cache)=>live()&&!!cache&&cache.valid_until_ms>Date.now()&&same(record?.scope,s)&&digest(record)===digest(cache);
 const assertNTopSourceAdmissionCurrent=record=>currentPermit(record,nPermit);
 const assertHarvestSourceAdmissionCurrent=record=>currentPermit(record,hPermit);
 async function emitReviewGroup(role,owner,metrics,values,journal){
  const device=owner.devices[role],b=await readDeviceBinding(device);
  if(!live()||!b||b.device_id!==device||b.template_code!=='simulated_review_source'||!Number.isSafeInteger(b.field_bound_ts_ms))throw Error('MODELED_REVIEW_NATIVE_ROLE_NOT_CURRENT');
  // Actual distinct event times, not future fabricated timestamps.
  while(Date.now()<=Math.max(b.field_bound_ts_ms,history?.admissions.at(-1)?.wall_observed_at_ms??-1)){
   assertLive();await new Promise(r=>setTimeout(r,2));
  }
  const t=Date.now(),raw=[];
  if(metrics.length!==values.length)throw Error('MODELED_REVIEW_RAW_GROUP_MISMATCH');
  for(let i=0;i<metrics.length;i++)raw.push(await emit(device,metrics[i][0],values[i],metrics[i][1],t));
  if(!await annotateRaw({device_id:device,wall_observed_at_ms:t,source_event_ref:raw[0].obs,primary_raw_fact_id:raw[0].raw,raw_fact_ids:raw.map(r=>r.raw),kind:'OBSERVATION'})||!await flush(journal))throw Error('MODELED_REVIEW_RAW_ADMISSION_UNAVAILABLE');
  console.log('D28_MODELED_REVIEW_RAW_RETAINED',JSON.stringify({role,device_id:device,modeled_day,actual_wall_observed_at:iso(t),raw_fact_ids:raw.map(r=>r.raw),calendar_sha256:hash,test_only:true,actual_field_date:false}));
  return history.admissions.find(x=>x.source_event_ref===raw[0].obs);
 }
 // An optional independently specified model-world phenotype envelope.
 // The original stage observation is retained first; the source never infers
 // future biological dates, a threshold, or a permissible operation.
 const phenotypeSource='test-only/independent-n-top-phenotype/v1',phenotypeType='simulated_n_top_phenotype_interval_v1';
 const stageSemantics='INDEPENDENT_DIRECT_MODELED_LEAF_STAGE_STABLE_NOT_REAL_PHENOLOGY_QUALIFICATION';
 function phenotypeCurrent(record){
  if(!live()||!phenotypeVerified||!phenotype||!record||!currentPermit(nPermit,nPermit)||Date.now()>=phenotype.valid_until_ms||
   modeled_day!==phenotype.modeled_day||complete!==a.n_top?.modeled_day_offset||!same(record.scope,s))return false;
  const {proof_sha256,...body}=record;return proof_sha256===digest(body)&&digest(record)===digest(phenotype);
 }
 async function readNTopPhenotypeProof(){
  phenotypeVerified=false;const p=phenotype;
  if(!p||!live()||Date.now()>=p.valid_until_ms||modeled_day!==p.modeled_day||complete!==a.n_top?.modeled_day_offset||!journalRef)return null;
  try{
   if(!await readNTopSourceAdmission())return null;
   const b=await readDeviceBinding(p.stage_device_id),h=await journalRef.readCalendarHistory();
   if(!b||b.role!=='N_TOP_STAGE'||b.field_bound_ts_ms!==p.device_bound_at_ms||b.binding_fact_id!==p.binding_fact_id||b.registration_fact_id!==p.registration_fact_id||digest(b.skill_refs)!==digest(p.skill_refs)||
     !h||!validateSimulatedScenarioHistoryIntegrityV1(c,h)||h.admissions.at(-1)?.modeled_day!==p.modeled_day)return null;
   const st=h.admissions.filter(e=>e.device_id===p.stage_device_id&&e.modeled_day===p.modeled_day&&e.kind==='OBSERVATION').at(-1);
   if(!st||st.admission_sha256!==p.stage_admission_sha256||st.source_event_ref!==p.source_event_ref||st.wall_observed_at_ms!==p.actual_observed_at_ms||st.primary_raw_fact_id!==p.primary_raw_fact_id||digest(st.raw_refs)!==digest(p.raw_refs))return null;
   const rr=(await readerPool.query('SELECT occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[p.source_ref])).rows,r=rr[0];
   if(rr.length!==1||r.source!==phenotypeSource||r.record_json.type!==phenotypeType||ms(r.occurred_at)!==p.actual_retained_at_ms||digest(r.record_json.payload)!==digest(p))return null;
   const rawRows=(await readerPool.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[p.raw_fact_ids])).rows,
    rawValues=[a.n_top.stage.leaf_collar_count,a.n_top.stage.exceptionally_cold_wet_spring,a.n_top.stage.low_mineralization_concern,p.modeled_day,hash],
    metrics=[...nMetrics.stage,[dayMetric,'ISO_DATE'],[hashMetric,'sha256']];
   if(rawRows.length!==metrics.length||!metrics.every(([metric,unit],i)=>{
    const f=rawRows.find(x=>x.fact_id==='raw_'+sha256([s.tenant_id,p.stage_device_id,metric,p.actual_observed_at_ms].join('|'))),j=f?.record_json,v=j?.payload;
    return f?.source===source&&ms(f.occurred_at)===p.actual_observed_at_ms&&j?.type==='raw_telemetry_v1'&&j.entity?.tenant_id===s.tenant_id&&j.entity?.device_id===p.stage_device_id&&
     v?.source===source&&v.metric===metric&&v.unit===unit&&v.value===rawValues[i]&&v.ts_ms===p.actual_observed_at_ms&&v.source_lane==='SIMULATED_DEV_ONLY'&&v.is_simulated===true&&v.formal_eligible===false&&p.raw_refs.includes(f.fact_id+':'+digest([v.value,unit,v.ts_ms]));
   }))return null;
   phenotypeVerified=true;
   return phenotypeCurrent(p)?structuredClone(p):null;
  }catch{return null;}
 }
 async function retainPhenotype(stage){
  const n=a.n_top;if(n.phenotype_hold_ms===undefined)return;
  const b=await readDeviceBinding(n.devices.stage);
  if(!b||b.role!=='N_TOP_STAGE'||!stage||stage.modeled_day!==modeled_day||stage.device_id!==n.devices.stage||
    stage.device_bound_at_ms!==b.field_bound_ts_ms||!await readNTopSourceAdmission())throw Error('MODELED_N_TOP_PHENOTYPE_SOURCE_NOT_CURRENT');
  const observed=stage.wall_observed_at_ms,retained=Date.now(),interval=modeledNTopPhenotypeIntervalV1({n_top:n,max_age_ms:binding(n.devices.stage).max_age_ms,observed_at_ms:observed,retained_at_ms:retained,lease_until_ms:until});
  if(!interval||!live())return;
  const body={scope:structuredClone(s),calendar_sha256:hash,modeled_day,source_event_ref:stage.source_event_ref,primary_raw_fact_id:stage.primary_raw_fact_id,raw_fact_ids:stage.raw_refs.map(r=>r.split(':')[0]),
   stage_admission_sha256:stage.admission_sha256,raw_refs:stage.raw_refs,leaf_collar_count:n.stage.leaf_collar_count,actual_observed_at_ms:observed,actual_retained_at_ms:retained,...interval,
   source_approval_ref:n.approval_ref,stage_device_id:n.devices.stage,device_bound_at_ms:b.field_bound_ts_ms,binding_fact_id:b.binding_fact_id,registration_fact_id:b.registration_fact_id,skill_refs:b.skill_refs,
   owner_source_sha256:digest(n),stage_semantics:stageSemantics,source_lane:'SIMULATED_DEV_ONLY',formal_eligible:false,...flags,
   source_ref:'test:ntop-phenotype-'+digest([s,n.approval_ref,stage.source_event_ref]).slice(0,48)};
  const signed={...body,proof_sha256:digest(body)};
  const q=await writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[signed.source_ref,iso(retained),phenotypeSource,JSON.stringify({type:phenotypeType,payload:signed})]);
  if(q.rowCount!==1)throw Error('MODELED_N_TOP_PHENOTYPE_RETAIN_UNAVAILABLE');
  phenotype=signed;
  const actual=await readNTopPhenotypeProof();
  if(!actual)throw Error('MODELED_N_TOP_PHENOTYPE_READBACK_UNAVAILABLE');
  console.log('D30_N_TOP_INDEPENDENT_PHENOTYPE_INTERVAL_RETAINED',JSON.stringify({source_ref:actual.source_ref,proof_sha256:actual.proof_sha256,source_event_ref:actual.source_event_ref,actual_observed_at_ms:actual.actual_observed_at_ms,valid_until_ms:actual.valid_until_ms,next_change_not_before_ms:actual.next_change_not_before_ms,modeled_day:actual.modeled_day,test_only:true,action_authority:false}));
 }
 async function emitNTop(journal){
  const n=a.n_top;
  if(!await readNTopSourceAdmission()){console.log('D28_N_TOP_RAW_SUPPORT_UNAVAILABLE');return false;}
  const st=n.stage,lab=n.sample,access=n.access,weather=n.weather;
  const stage=await emitReviewGroup('stage',n,nMetrics.stage,[st.leaf_collar_count,st.exceptionally_cold_wet_spring,st.low_mineralization_concern],journal);
  await retainPhenotype(stage);
  await emitReviewGroup('sample',n,nMetrics.sample,[lab.sample_nmin,lab.sample_depth_top,lab.sample_depth_bottom,lab.sample_row_distance],journal);
  await emitReviewGroup('access',n,nMetrics.access,[access.n_top_trafficable],journal);
  const start=Date.now(),end=Math.min(start+weather.window_duration_ms,n.valid_until_ms,until);
  if(end<=start)throw Error('MODELED_N_TOP_SOURCE_WINDOW_EXPIRED');
  await emitReviewGroup('weather',n,nMetrics.weather,[weather.n_top_weather_access,start,end],journal);
  return true;
 }
 async function emitHarvest(v,journal){
  const h=a.harvest;
  if(!await readHarvestSourceAdmission()){console.log('D28_HARVEST_RAW_SUPPORT_UNAVAILABLE');return false;}
  for(const k of v.kernel_samples)await emitReviewGroup('kernel',h,hMetrics.kernel,[k.moisture_pct_wet_basis,k.absolute_uncertainty_pct,k.sample_id],journal);
  await emitReviewGroup('phenology',h,hMetrics.phenology,[v.black_layer],journal);
  await emitReviewGroup('access',h,hMetrics.access,[v.trafficable],journal);
  // The owner supplies model-day window offsets independently; the original
  // technical review, not this source, determines whether they overlap.
  const logicalTime=minute=>iso(Date.parse(modeled_day+'T00:00:00.000Z')+minute*60000);
  await emitReviewGroup('weather',h,hMetrics.weather,[v.weather_access,logicalTime(v.weather_window.start_minute_utc),logicalTime(v.weather_window.end_minute_utc)],journal);
  await emitReviewGroup('equipment',h,hMetrics.equipment,[v.combine_ready,logicalTime(v.equipment_window.start_minute_utc),logicalTime(v.equipment_window.end_minute_utc)],journal);
  return true;
 }
 async function reviewDay(journal){
  const n=a.n_top,h=a.harvest?.observations.find(x=>x.modeled_day_offset===complete);
  const kind=n?.modeled_day_offset===complete?'N_TOP':h?'HARVEST':null;
  if(!kind)return false;
  const key=kind+':'+complete;
  if(reviewed.has(key))return false;
  // Before new independent review observations, claim this actual modeled
  // day once. Incomplete raw ingress stays visible as missing, never replayed.
  reviewed.add(key);const result=kind==='N_TOP'?await emitNTop(journal):await emitHarvest(h,journal);
  dwellUntil=Date.now()+(kind==='N_TOP'?n.dwell_ms:h.dwell_ms);
  console.log('D28_MODELED_REVIEW_SOURCE_DWELL',JSON.stringify({kind,modeled_day,actual_wall_observed_at:iso(Date.now()),raw_support_retained:result,dwell_until:iso(dwellUntil),test_only:true,action_authority:false}));
  return true;
 }
 const dueAt=ordinal=>a.wall_schedule&&ordinal>a.wall_schedule.pause_after_day_offset?
  a.wall_schedule.resume_at_ms+(ordinal-a.wall_schedule.pause_after_day_offset)*a.day_interval_ms:anchor+ordinal*a.day_interval_ms;
 async function run(journal){
  if(!live()||!await flush(journal))return false;
  const proof=await readSowingTransitionProof();
  const admitted=history?.admissions.find(x=>x.kind==='SOWING_RECEIPT');
  if(!proof||!admitted)return true; // pre-sowing raw observations only
  if(!sowing||digest(proof)!==digest(sowing)||admitted.sowing_receipt_id!==proof.sowing_receipt_id)return false;
  // No phase or threshold drives this progression. Independent owner world
  // supplies one complete modeled observation day at a real elapsed cadence.
  if(anchor===null)anchor=Date.now();
  // Raw group and source dwell are independently timed. No evaluation result,
  // work receipt, or resource availability controls weather progression.
  if(a.n_top&&complete===a.n_top.modeled_day_offset&&reviewed.has('N_TOP:'+complete)){await readNTopSourceAdmission();if(phenotype)await readNTopPhenotypeProof();}
  if(a.harvest&&reviewed.has('HARVEST:'+complete))await readHarvestSourceAdmission();
  if(Date.now()<dwellUntil)return true;
  // Catch up only owner-scheduled logical days whose independent wall
  // interval has already elapsed. Actual ingress timestamps are never
  // backdated; cap per refresh to avoid monopolizing the native scheduler.
  for(let emitted=0;emitted<8&&complete<a.daily_extrema.length&&Date.now()>=dueAt(complete+1);emitted++){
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
    if(await reviewDay(journal))break;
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
 async function readCurrentModeledDay(){
  const state=await readCalendarState();
  if(!state)return null;
  const first=state.history.admissions.find(x=>x.modeled_day===state.modeled_day),sown=state.history.admissions.find(x=>x.kind==='SOWING_RECEIPT');
  return first&&sown?{modeled_day:state.modeled_day,modeled_sowing_day:sown.modeled_day,actual_wall_observed_at_ms:first.wall_observed_at_ms,complete_daily_count:state.complete_daily_count,calendar_sha256:hash}:null;
 }
 // Trigger custody is separate from fixed stage evidence. The latest genuine
 // original calendar event may be access/weather or independent delivery.
 // Receipt feedback is not accepted as a new authority-bearing trigger.
 async function readCurrentNTopTriggerRef(){
  const p=await readNTopPhenotypeProof();
  if(!p)return null;
  const state=await readCalendarState(),e=state?.history.admissions.at(-1);
  if(!state||!e||e.modeled_day!==p.modeled_day||e.kind!=='OBSERVATION'||e.wall_observed_at_ms<p.actual_observed_at_ms||
   !(Object.entries(nMetrics).some(([role,metrics])=>e.device_id===a.n_top.devices[role]&&e.primary_metric===metrics[0][0])||
     c.bindings.some(b=>b.device_id===e.device_id&&b.observations.some(m=>m.metric==='stock_delivery_quantity'&&m.unit==='kg'))&&e.primary_metric==='stock_delivery_quantity'))return null;
  const b=await readDeviceBinding(e.device_id),rows=(await readerPool.query('SELECT occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[e.primary_raw_fact_id])).rows,r=rows[0],v=r?.record_json?.payload,contract=binding(e.device_id);
  if(!b||!contract||b.field_bound_ts_ms!==e.device_bound_at_ms||Date.now()-e.wall_observed_at_ms>=contract.max_age_ms||
    rows.length!==1||r.source!==source||ms(r.occurred_at)!==e.wall_observed_at_ms||r.record_json.type!=='raw_telemetry_v1'||r.record_json.entity?.tenant_id!==s.tenant_id||r.record_json.entity?.device_id!==e.device_id||
    v?.metric!==e.primary_metric||v.ts_ms!==e.wall_observed_at_ms||v.source_lane!=='SIMULATED_DEV_ONLY'||v.is_simulated!==true||v.formal_eligible!==false||
    !e.raw_refs.includes(e.primary_raw_fact_id+':'+digest([v.value,v.unit,v.ts_ms]))||!phenotypeCurrent(p))return null;
  const after=await journalRef.readCalendarHistory();
  return after?.history_sha256===state.history.history_sha256&&phenotypeCurrent(p)?e.source_event_ref:null;
 }
 const assertNTopTriggerCurrent=async ref=>id(ref)&&await readCurrentNTopTriggerRef()===ref;
 return {calendar:structuredClone(c),annotateRaw,flush,refresh,readCalendarState,readSowingTransitionProof,readCurrentModeledDay,
  readNTopSourceAdmission,assertNTopSourceAdmissionCurrent,readNTopPhenotypeProof,assertNTopPhenotypeProofCurrent:phenotypeCurrent,readCurrentNTopTriggerRef,assertNTopTriggerCurrent,assertNTopPhenotypeSourceCurrent:ref=>!!phenotype&&phenotype.source_event_ref===ref&&phenotypeCurrent(phenotype),readHarvestSourceAdmission,assertHarvestSourceAdmissionCurrent,close(){closed=true;nPermit=null;hPermit=null;}};
}
