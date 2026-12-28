// Independent TEST_ONLY actual-clock environment for a normal saved plan.
import {digest,sha256} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {ingestTelemetryV1} from '../../../apps/server/src/services/telemetry_ingest_service_v1.ts';
import {resolveCurrentDeviceObservationCapabilitiesV1} from '../../../apps/server/src/routes/manager_local_device_observations_v1.ts';
import {classifyPhysicalMeasurementV1} from '../../../apps/server/src/evidence/physical_qc_v1.ts';
import {validateObservedSimulatedMeasureReceiptIntegrityV1} from '../../../apps/server/src/services/manager_simulated_measure_receipt_v1.ts';
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'],fieldKeys=keys.slice(0,4);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x),same=(a,b,ks=keys)=>ks.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const iso=n=>new Date(n).toISOString(),ms=x=>x instanceof Date?x.getTime():typeof x==='string'?Date.parse(x):NaN;
const utc=x=>typeof x==='string'&&Number.isFinite(ms(x))&&iso(ms(x))===x,numeric=x=>typeof x==='number'&&Number.isFinite(x);
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,formal_eligible:false,scientific_qualification:'NOT_ESTABLISHED',source_lane:'SIMULATED_DEV_ONLY'};
const rawSource='device_simulator_v1',pairSource='test-only/independent-seedbed-source/v1',supportSource='test-only/independent-seedbed-support/v1',forecastSource='test-only/independent-seedbed-forecast/v1',fieldSource='test-only/independent-seedbed-field/v1',effectSource='test-only/independent-seedbed-effect/v1';
const signed=b=>({...b,source_sha256:digest(b)});
const exactDigest=b=>{if(!b||typeof b.source_sha256!=='string')return false;const {source_sha256,...plain}=b;return source_sha256===digest(plain);};
const hold=reason=>({status:'HOLD',reason,...flags});
const qcTemp=(value,unit)=>{const r=classifyPhysicalMeasurementV1({metric:'soil_temperature',value,unit});return r.physical_validity==='PASS'&&r.canonical_metric==='soil_temperature'&&r.canonical_unit==='°C'&&r.numeric_value===value;};
export function prepareManagerLocalPreseasonEnvironmentV1({writerPool,readerPool,scope,approval_ref,started_at_ms,valid_until_ms,current,sourceCurrent,readDeviceBinding,worldAdmission,calendarSource}){
 const w=structuredClone(worldAdmission),target=Object.freeze({...scope}),forecast=w?.forecast,field=w?.field_conditions,samples=w?.samples;
 if(!same(target,target)||!same(w?.scope,target)||!id(approval_ref)||!id(w?.approval_ref)||w.approval_ref===approval_ref||!id(w.installation_ref)||!id(w.device_id)||
  w.mode!=='TEST_ONLY'||w.source_lane!=='SIMULATED_DEV_ONLY'||w.production_hold!==true||w.physical_execution!==false||
  !Number.isSafeInteger(started_at_ms)||!Number.isSafeInteger(valid_until_ms)||!Number.isSafeInteger(w.valid_until_ms)||
  !numeric(w.depth_cm)||w.depth_cm<=0||w.depth_cm>30||!Array.isArray(samples)||samples.length<2||samples.length>16||
  samples[0].offset_ms!==0||samples.some((s,i)=>!Number.isSafeInteger(s?.offset_ms)||s.offset_ms<0||s.offset_ms>3600000||i>0&&s.offset_ms<=samples[i-1].offset_ms||!numeric(s.value_c)||!qcTemp(s.value_c,'celsius'))||
  !id(forecast?.source_ref)||!qcTemp(forecast.soil_temperature_c,'celsius')||!qcTemp(forecast.previous_soil_temperature_c,'celsius')||
  typeof forecast.no_frost_risk!=='boolean'||typeof forecast.no_rain_access_risk!=='boolean'||!Number.isSafeInteger(forecast.window_duration_ms)||forecast.window_duration_ms<1000||forecast.window_duration_ms>72*3600000||
  !id(field?.source_ref)||field.sowing_observed!=='NOT_SOWN'||!['seedbed_fine','trafficable','moist_seed_zone'].every(k=>typeof field[k]==='boolean')||
  typeof current!=='function'||typeof sourceCurrent!=='function'||typeof readDeviceBinding!=='function'||!writerPool||!readerPool||calendarSource!==undefined&&typeof calendarSource.annotateRaw!=='function')
  throw Error('PRESEASON_INDEPENDENT_WORLD_ADMISSION_REQUIRED');
 const expires=Math.min(valid_until_ms,w.valid_until_ms),worldHash=digest(w);
 if(expires<=started_at_ms||Date.now()>=expires)throw Error('PRESEASON_SOURCE_EXPIRED');
 let closed=false,sown=false,calendarStalled=false,identityVerified=false,active=null,effectActive=null,timer=null,anchor=null,lastObs=null,latest=null,lastStatus=hold('PRESEASON_WAIT_FOR_RAW_PAIR');
 const observations=[],listeners=new Set(),valid=()=>!closed&&Date.now()<expires&&current()===true&&sourceCurrent()===true;
 const notify=ref=>{if(ref)for(const fn of listeners)try{fn(ref);}catch{}};
 const sourcePairCurrent=()=>valid()&&!sown&&!effectActive&&!!latest&&lastObs===latest.current.fact_id&&Date.now()<ms(latest.valid_until);
 async function verifyRoles(){
  const rows=await Promise.all([writerPool,readerPool].map(p=>p.query("SELECT current_database() db,session_user::text sr,current_user::text cr,rolsuper,has_schema_privilege(current_user,'public','CREATE') ddl,has_table_privilege(current_user,'public.facts','INSERT') writing FROM pg_roles WHERE rolname=current_user")));
  const a=rows[0].rows[0],b=rows[1].rows[0];
  return process.env.MCFT_I1_TEST_ONLY==='1'&&a?.db==='geox_pv02_i1_test'&&a.sr==='geox_runtime_v1'&&a.cr===a.sr&&a.rolsuper===false&&a.ddl===false&&a.writing===true&&
   b?.db===a.db&&b.sr==='geox_i1_isolated_reader_v1'&&b.cr===b.sr&&b.rolsuper===false&&b.ddl===false&&b.writing===false;
 }
 async function planAndBoundary(db){
  const p=(await db.query("SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source='manager/field-program/v1' AND record_json->>'type'='field_program_v1' AND record_json#>>'{payload,tenant_id}'=$1 AND record_json#>>'{payload,project_id}'=$2 AND record_json#>>'{payload,group_id}'=$3 AND record_json#>>'{payload,field_id}'=$4 AND record_json#>>'{payload,program_id}'=$5 ORDER BY occurred_at DESC,fact_id DESC LIMIT 2",[...fieldKeys.map(k=>target[k]),target.program_id])).rows;
  const r=p[0],x=r?.record_json?.payload;
  if(!r||r.fact_id!==target.program_fact_id||!same(x,target,keys.slice(0,6))||x.status!=='DRAFT'||x.manager_reported_sowing||ms(r.occurred_at)>started_at_ms||p[1]&&ms(p[1].occurred_at)===ms(r.occurred_at))return null;
  const s=(await db.query('SELECT crop,status,start_date::text,end_date::text FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3 LIMIT 2',[target.tenant_id,target.field_id,target.season_id])).rows;
  const b=(await db.query("SELECT p.updated_ts_ms,p.polygon_geojson_json FROM public.field_index_v1 f JOIN public.field_polygon_v1 p ON f.tenant_id=p.tenant_id AND f.field_id=p.field_id WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4 AND f.status='ACTIVE' LIMIT 2",fieldKeys.map(k=>target[k]))).rows;
  const now=iso(Date.now()).slice(0,10);
  if(s.length!==1||!['ACTIVE','PLANNED'].includes(s[0].status)||s[0].crop!==x.crop_code||now<s[0].start_date||now>s[0].end_date||b.length!==1||!b[0].polygon_geojson_json)return null;
  return {season:s[0],boundary_version:String(b[0].updated_ts_ms),boundary_sha256:digest(b[0])};
 }
 async function binding(db){
  const b=await readDeviceBinding(w.device_id);
  if(!valid()||!b||b.device_id!==w.device_id||b.template_code!=='soil_probe'||!Number.isSafeInteger(b.field_bound_ts_ms)||!id(b.binding_fact_id)||!id(b.registration_fact_id)||!Array.isArray(b.skill_refs)||!b.skill_refs.length)return null;
  const cap=await resolveCurrentDeviceObservationCapabilitiesV1(db,target,[w.device_id],[{device_id:w.device_id,bound_ts_ms:b.field_bound_ts_ms,device_mode:'simulator'}],'SIMULATED_TEST_ONLY',true);
  const a=cap[0],sort=x=>[...x].sort((l,r)=>l.skill_id.localeCompare(r.skill_id));
  if(cap.length!==1||a.registration_fact_id!==b.registration_fact_id||a.template_code!==b.template_code||digest(sort(a.skill_refs))!==digest(sort(b.skill_refs))||!a.metrics.some(m=>m.metric==='soil_temperature'&&m.unit==='°C'))return null;
  return {...b,admitted_since_ms:a.admitted_since_ms,skill_refs:sort(a.skill_refs)};
 }
 async function readRawPair(db,b,expected){
  const rows=(await db.query("SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE record_json->>'type'='raw_telemetry_v1' AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,metric}'='soil_temperature' ORDER BY occurred_at DESC,fact_id DESC LIMIT 3",[target.tenant_id,w.device_id])).rows;
  const out=[];if(rows.length<2||expected.length!==2)return null;
  for(let i=0;i<2;i++){
   const row=rows[i],raw=row.record_json,r=raw?.payload,e=expected[i],t=r?.ts_ms;
   if(row.fact_id!==e.raw_ref||row.source!==rawSource||raw?.type!=='raw_telemetry_v1'||raw.schema_version!==1||raw.entity?.tenant_id!==target.tenant_id||raw.entity?.device_id!==w.device_id||
    r?.source!==rawSource||r.metric!=='soil_temperature'||r.unit!=='celsius'||!qcTemp(r.value,r.unit)||r.dev_source!=='DEVICE_SIMULATOR_V1'||r.source_lane!==flags.source_lane||r.is_simulated!==true||r.formal_eligible!==false||r.evidence_level!=='DEBUG'||
    !Number.isSafeInteger(t)||t!==e.ts_ms||t<Math.max(started_at_ms,b.field_bound_ts_ms,b.admitted_since_ms)||t>Date.now()||Date.now()-t>=3600000||ms(row.occurred_at)!==t||ms(raw.occurred_at)!==t||rows[i+1]?.record_json?.payload?.ts_ms===t||!utc(e.actual_commit_ack_at)||ms(e.actual_commit_ack_at)<t||ms(e.actual_commit_ack_at)>Date.now())return null;
   const telemetry=sha256([target.tenant_id,w.device_id,'soil_temperature',t].join('|')),obsId='obs_'+sha256([target.tenant_id,target.field_id,w.device_id,'soil_temperature',t,row.fact_id].join('|'));
   if(row.fact_id!=='raw_'+telemetry||r.telemetry_id!==telemetry||obsId!==e.fact_id)return null;
   const obs=(await db.query("SELECT f.fact_id,f.source,f.record_json,o.observed_at_ts_ms,o.value_num,o.unit,o.confidence,o.quality_flags_json FROM public.device_observation_index_v1 o JOIN public.facts f ON o.fact_id=f.fact_id WHERE o.tenant_id=$1 AND o.project_id=$2 AND o.group_id=$3 AND o.field_id=$4 AND o.device_id=$5 AND o.metric='soil_temperature' AND o.fact_id=$6 LIMIT 2",[...fieldKeys.map(k=>target[k]),w.device_id,obsId])).rows;
   const z=obs[0],j=z?.record_json,v=j?.payload,qc=v?.ingress_physical_qc,contract=v?.contract;
   if(obs.length!==1||z.source!=='simulator'||!same(j.entity,target,fieldKeys)||j.entity.device_id!==w.device_id||j.type!=='device_observation_v1'||
    v?.source_fact_id!==row.fact_id||v.metric!=='soil_temperature'||v.unit!=='°C'||v.value!==r.value||!qcTemp(v.value,v.unit)||v.dev_source!=='DEVICE_SIMULATOR_V1'||v.source_lane!==flags.source_lane||v.is_simulated!==true||v.formal_eligible!==false||v.evidence_level!=='DEBUG'||v.observed_at_ts_ms!==t||Number(z.observed_at_ts_ms)!==t||z.value_num!==v.value||z.unit!==v.unit||z.confidence!==1||v.confidence!==1||
    !Array.isArray(v.quality_flags)||v.quality_flags.length!==1||v.quality_flags[0]!=='OK'||digest(z.quality_flags_json)!==digest(v.quality_flags)||
    qc?.schema_version!=='ingress_physical_qc_snapshot_v1'||qc.source_fact_id!==row.fact_id||qc.physical_qc?.physical_validity!=='PASS'||!qcTemp(qc.source_value,qc.source_unit)||qc.source_value!==r.value||
    contract?.observed_at!==iso(t)||!utc(contract.ingested_at)||ms(contract.ingested_at)<t||ms(contract.ingested_at)>ms(e.actual_commit_ack_at))return null;
   out.push({fact_id:obsId,ts_ms:t,value:v.value,raw_ref:row.fact_id,raw_sha256:digest(raw),content_sha256:digest(j),actual_commit_ack_at:e.actual_commit_ack_at});
  }
  return out[0].ts_ms>out[1].ts_ms?out:null;
 }
 async function append(source,type,body){
  const payload=signed(body),q=await writerPool.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",[body.source_ref,body.actual_retained_at,source,JSON.stringify({type,payload})]);
  return q.rowCount===1?payload:null;
 }
 const ref=(kind,when)=>'test:seedbed-'+kind+'-'+digest({scope:target,approval:w.approval_ref,when}).slice(0,36);
 async function retain(b,p){
  const pair=await readRawPair(readerPool,b,observations.slice(-2).reverse());
  if(!pair||!valid())return null;
  const [c,prev]=pair,when=Date.now(),start=iso(when),end=iso(Math.min(expires,when+forecast.window_duration_ms));
  if(ms(end)<=when||start.slice(0,10)<p.season.start_date||end.slice(0,10)>p.season.end_date)return null;
  const support=await append(supportSource,'simulated_seedbed_installation_support_v1',{scope:target,source_ref:ref('support',c.ts_ms),actual_retained_at:iso(Date.now()),source_approval_ref:w.approval_ref,installation_ref:w.installation_ref,depth_cm:w.depth_cm,device_id:w.device_id,binding_fact_id:b.binding_fact_id,registration_fact_id:b.registration_fact_id,field_bound_ts_ms:b.field_bound_ts_ms,skill_refs:b.skill_refs,owner_source_sha256:worldHash,boundary_version:p.boundary_version,boundary_sha256:p.boundary_sha256,semantics:'INDEPENDENT_SYNTHETIC_SEED_DEPTH_POINT_SUPPORT_NOT_REAL_CALIBRATION',...flags});
  if(!support||!valid())return null;
  const issued=iso(Date.now());
  const weather=await append(forecastSource,'simulated_seedbed_forecast_v1',{scope:target,source_ref:ref('forecast',c.ts_ms),provider_ref:forecast.source_ref,source_approval_ref:w.approval_ref,actual_retained_at:issued,issued_at:issued,start:iso(Math.max(ms(start),ms(issued))),end,valid_until:end,depth_cm:w.depth_cm,soil_temperature_c:forecast.soil_temperature_c,previous_soil_temperature_c:forecast.previous_soil_temperature_c,no_frost_risk:forecast.no_frost_risk,no_rain_access_risk:forecast.no_rain_access_risk,owner_source_sha256:worldHash,semantics:'INDEPENDENT_SYNTHETIC_FORECAST_ASSUMPTIONS_NOT_REAL_WEATHER_OR_MEASURED_SOIL',...flags});
  if(!weather||ms(weather.start)>=ms(weather.end)||!valid())return null;
  const ft=iso(Date.now());
  const condition=await append(fieldSource,'simulated_seedbed_field_state_v1',{scope:target,source_ref:ref('field',c.ts_ms),provider_ref:field.source_ref,source_approval_ref:w.approval_ref,actual_retained_at:ft,issued_at:ft,valid_until:end,sowing_observed:field.sowing_observed,seedbed_fine:field.seedbed_fine,trafficable:field.trafficable,moist_seed_zone:field.moist_seed_zone,owner_source_sha256:worldHash,semantics:'INDEPENDENT_SYNTHETIC_FIELD_STATE_NOT_REAL_INSPECTION',...flags});
  if(!condition||!valid())return null;
  const result=await append(pairSource,'simulated_seedbed_source_admission_v1',{scope:target,source_ref:ref('pair',c.ts_ms),source_approval_ref:w.approval_ref,actual_retained_at:iso(Date.now()),valid_until:end,depth_cm:w.depth_cm,source_support_ref:support.source_ref,source_support_sha256:support.source_sha256,previous:prev,current:c,forecast:weather,field:condition,boundary_version:p.boundary_version,boundary_sha256:p.boundary_sha256,owner_source_sha256:worldHash,semantics:'EXACT_SIMULATED_SEED_DEPTH_OBSERVATION_PAIR_TEST_ONLY',...flags});
  if(!result||!valid()||lastObs!==result.current.fact_id||ms(result.valid_until)<=Date.now())return null;
  latest=result;
  console.log('D26_NORMAL_SEEDBED_SOURCE_RETAINED',JSON.stringify({scope:target,source_ref:result.source_ref,source_sha256:result.source_sha256,actual_retained_at:result.actual_retained_at,previous:prev,current:c,forecast_ref:weather.source_ref,field_ref:condition.source_ref,test_only:true}));
  notify(c.fact_id);return result;
 }
 async function exactFact(db,source,type,expected){
  const r=(await db.query('SELECT occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[expected.source_ref])).rows,p=r[0]?.record_json?.payload;
  return r.length===1&&r[0].source===source&&r[0].record_json.type===type&&exactDigest(p)&&digest(p)===digest(expected)&&ms(r[0].occurred_at)===ms(p.actual_retained_at)?p:null;
 }
 async function sowReceiptExists(db){
  const rows=(await db.query("SELECT fact_id FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,approval_ref}'=$1 AND record_json#>>'{payload,program_fact_id}'=$2 AND record_json#>>'{payload,kind}'='WORK_RECEIPT' AND record_json#>>'{payload,body,event,receipt,prepared,kind}'='SOWING' LIMIT 2",[approval_ref,target.program_fact_id])).rows;
  return rows.length>0;
 }
 function assertSeedbedPairCurrent(record){
  return sourcePairCurrent()&&same(record?.scope,target)&&record.source_ref===latest.source_ref&&record.source_sha256===latest.source_sha256&&exactDigest(record)&&digest(record)===digest(latest);
 }
 async function readSeedbedPair(){
  if(!sourcePairCurrent())return null;
  const candidate=structuredClone(latest);
  try{
   if(await sowReceiptExists(readerPool))return null;
   const b=await binding(readerPool),p=await planAndBoundary(readerPool);
   if(!b||!p||candidate.boundary_version!==p.boundary_version||candidate.boundary_sha256!==p.boundary_sha256)return null;
   const rr=await readRawPair(readerPool,b,[candidate.current,candidate.previous]);
   if(!rr||digest(rr)!==digest([candidate.current,candidate.previous]))return null;
   const t=(await readerPool.query('SELECT occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[candidate.source_support_ref])).rows,s=t[0]?.record_json?.payload;
   if(t.length!==1||t[0].source!==supportSource||t[0].record_json.type!=='simulated_seedbed_installation_support_v1'||!exactDigest(s)||
    s.source_sha256!==candidate.source_support_sha256||s.source_ref!==candidate.source_support_ref||!same(s.scope,target)||s.depth_cm!==candidate.depth_cm||s.installation_ref!==w.installation_ref||s.device_id!==w.device_id||s.field_bound_ts_ms!==b.field_bound_ts_ms||s.binding_fact_id!==b.binding_fact_id||s.registration_fact_id!==b.registration_fact_id||digest(s.skill_refs)!==digest(b.skill_refs)||ms(t[0].occurred_at)!==ms(s.actual_retained_at))return null;
   if(!await exactFact(readerPool,forecastSource,'simulated_seedbed_forecast_v1',candidate.forecast)||!await exactFact(readerPool,fieldSource,'simulated_seedbed_field_state_v1',candidate.field)||!await exactFact(readerPool,pairSource,'simulated_seedbed_source_admission_v1',candidate)||!assertSeedbedPairCurrent(candidate)||await sowReceiptExists(readerPool))return null;
   const after=await binding(readerPool);
   return after&&digest(after)===digest(b)&&assertSeedbedPairCurrent(candidate)?candidate:null;
  }catch{return null;}
 }
 async function run(){
  if(!valid())return hold('PRESEASON_SOURCE_REVOKED');
  if(calendarStalled)return hold('PRESEASON_MODELED_CALENDAR_RAW_UNAVAILABLE');
  // Establish dedicated independent DB roles before reading business facts.
  if(!identityVerified){identityVerified=await verifyRoles();if(!identityVerified)return hold('PRESEASON_DEDICATED_ROLE_REQUIRED');}
  if(sown||await sowReceiptExists(readerPool))return hold('PRESEASON_SOWING_ALREADY_OBSERVED');
  if(effectActive)return hold('PRESEASON_WORK_EFFECT_PENDING');
  const now=Date.now(),ordinal=observations.length;
  if(ordinal>=samples.length)return latest&&sourcePairCurrent()?{status:'SEEDBED_PAIR_CURRENT',source_ref:latest.source_ref,...flags}:hold('PRESEASON_CURRENT_SOURCE_UNAVAILABLE');
  if(anchor!==null&&now<anchor+samples[ordinal].offset_ms)return latest&&sourcePairCurrent()?{status:'SEEDBED_PAIR_CURRENT',source_ref:latest.source_ref,...flags}:hold('PRESEASON_WAIT_FOR_RAW_PAIR');
  const b=await binding(readerPool),p=await planAndBoundary(readerPool);
  if(!b||!p||!valid()||Date.now()<=b.field_bound_ts_ms)return hold('PRESEASON_EXACT_PLAN_OR_DEVICE_UNAVAILABLE');
  const t=Date.now();if(t<started_at_ms||observations.at(-1)?.ts_ms>=t)return hold('PRESEASON_ACTUAL_SAMPLE_TIME_NOT_CURRENT');
  // A new raw observation invalidates the previous pairing before exposure.
  lastObs=null;
  const a=await ingestTelemetryV1(writerPool,{tenant_id:target.tenant_id,device_id:w.device_id,metric:'soil_temperature',value:samples[ordinal].value_c,unit:'celsius',ts_ms:t},{source:rawSource,project_id:target.project_id,group_id:target.group_id,field_id:target.field_id,quality_flags:['OK'],confidence:1,source_lane:flags.source_lane,is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});
  if(!a?.raw?.fact_id||!a?.observation?.fact_id||!valid())return hold('PRESEASON_RAW_OBSERVATION_INGRESS_UNAVAILABLE');
  if(anchor===null)anchor=t;
  const receipt={fact_id:a.observation.fact_id,raw_ref:a.raw.fact_id,ts_ms:t,actual_commit_ack_at:iso(Date.now())};
  if(calendarSource&&!await calendarSource.annotateRaw({device_id:w.device_id,wall_observed_at_ms:t,source_event_ref:receipt.fact_id,primary_raw_fact_id:receipt.raw_ref,raw_fact_ids:[receipt.raw_ref],kind:'OBSERVATION'})){
   calendarStalled=true;return hold('PRESEASON_MODELED_CALENDAR_RAW_UNAVAILABLE');
  }
  observations.push(receipt);lastObs=receipt.fact_id;
  console.log('D26_NORMAL_RAW_SEEDBED_OBSERVATION',JSON.stringify({scope:target,ordinal:ordinal+1,actual_observed_at:iso(t),actual_commit_ack_at:receipt.actual_commit_ack_at,value_c:samples[ordinal].value_c,raw_fact_id:receipt.raw_ref,observation_fact_id:receipt.fact_id,test_only:true}));
  if(observations.length<2)return hold('PRESEASON_WAIT_FOR_RAW_PAIR');
  const record=await retain(b,p);
  return record?{status:'SEEDBED_PAIR_CURRENT',source_ref:record.source_ref,...flags}:hold('PRESEASON_EXACT_PAIR_UNAVAILABLE');
 }
 function refresh(){
  if(active)return active;
  active=run().catch(e=>{console.log('D26_SEEDBED_SOURCE_ERROR',JSON.stringify({error_kind:e?.name??'Error',sqlstate:typeof e?.code==='string'&&/^[0-9A-Z]{5}$/.test(e.code)?e.code:null}));return hold('PRESEASON_SOURCE_UNAVAILABLE');}).then(result=>{if(result.status!==lastStatus.status||result.reason!==lastStatus.reason||result.source_ref!==lastStatus.source_ref)console.log('D26_SEEDBED_SOURCE_STATUS',JSON.stringify({status:result.status,reason:result.reason??null,source_ref:result.source_ref??null,at:iso(Date.now())}));lastStatus=result;return result;}).finally(()=>active=null);
  return active;
 }
 async function retainedReceipt(receipt,followup){
  if(!valid()||!id(followup)||!validateObservedSimulatedMeasureReceiptIntegrityV1(receipt)||!same(receipt.prepared.scope,target,keys.slice(0,6))||receipt.prepared.program_fact_id!==target.program_fact_id||receipt.prepared.approval_ref!==approval_ref||!['BASE_FERTILIZATION','SOWING'].includes(receipt.prepared.kind))return null;
  const rows=(await readerPool.query("SELECT fact_id,record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,kind}'='WORK_RECEIPT' AND record_json#>>'{payload,body,event,receipt,receipt_id}'=$1 LIMIT 2",[receipt.receipt_id])).rows;
  if(rows.length!==1||digest(rows[0].record_json?.payload?.body?.event?.receipt)!==digest(receipt))return null;
  const r=(await readerPool.query('SELECT source,record_json FROM public.facts WHERE fact_id=$1 LIMIT 2',[followup])).rows,o=r[0]?.record_json,v=o?.payload;
  if(r.length!==1||r[0].source!=='simulator'||o.type!=='device_observation_v1'||!same(o.entity,target,fieldKeys)||o.entity.device_id!==receipt.prepared.device_id||v?.observed_at_ts_ms!==receipt.simulated_observed_at_ms||v.value!==receipt.simulated_observed_quantity||v.dev_source!=='DEVICE_SIMULATOR_V1'||v.source_lane!==flags.source_lane||v.is_simulated!==true||v.formal_eligible!==false||
    !receipt.simulated_receipt_refs.some(x=>x.startsWith(v.source_fact_id+':')))return null;
  return {journal_fact_id:rows[0].fact_id,normalized_receipt_ref:followup,normalized_receipt_sha256:digest(o)};
 }
 const effectRef=r=>'test:seedbed-effect-'+digest({scope:target,approval_ref,receipt_id:r.receipt_id}).slice(0,36);
 async function readEffect(receipt){
  if(!valid()||!receipt?.receipt_id)return null;
  const rows=(await readerPool.query('SELECT occurred_at,source,record_json FROM public.facts WHERE fact_id=$1',[effectRef(receipt)])).rows,e=rows[0]?.record_json?.payload;
  if(rows.length!==1||rows[0].source!==effectSource||rows[0].record_json.type!=='simulated_seedbed_work_effect_v1'||!exactDigest(e)||!same(e.scope,target)||e.approval_ref!==approval_ref||e.receipt_id!==receipt.receipt_id||e.receipt_sha256!==digest(receipt)||ms(rows[0].occurred_at)!==ms(e.actual_retained_at))return null;
  const verified=await retainedReceipt(receipt,e.normalized_receipt_ref);
  if(!verified||verified.journal_fact_id!==e.journal_fact_id||verified.normalized_receipt_sha256!==e.normalized_receipt_sha256)return null;
  const pair=(await readerPool.query('SELECT source,record_json FROM public.facts WHERE fact_id=$1',[e.seedbed_source_ref])).rows,sr=pair[0]?.record_json?.payload;
  if(pair.length!==1||pair[0].source!==pairSource||!exactDigest(sr)||!same(sr.scope,target)||sr.source_sha256!==e.seedbed_source_sha256||sr.current.fact_id!==e.origin_observation_ref)return null;
  return e;
 }
 async function assertSourceCurrent(eventRef){
  const pair=await readSeedbedPair();if(!pair)return false;
  if(eventRef===pair.current.fact_id)return assertSeedbedPairCurrent(pair);
  const rows=(await readerPool.query("SELECT record_json FROM public.facts WHERE source=$1 AND record_json#>>'{payload,approval_ref}'=$2 AND record_json#>>'{payload,normalized_receipt_ref}'=$3 AND record_json#>>'{payload,seedbed_source_ref}'=$4 AND record_json#>>'{payload,work_kind}'='BASE_FERTILIZATION' LIMIT 2",[effectSource,approval_ref,eventRef,pair.source_ref])).rows,e=rows[0]?.record_json?.payload;
  if(rows.length!==1||!exactDigest(e)||e.origin_observation_ref!==pair.current.fact_id)return false;
  const rr=(await readerPool.query('SELECT source,record_json FROM public.facts WHERE fact_id=$1',[e.journal_fact_id])).rows,receipt=rr[0]?.record_json?.payload?.body?.event?.receipt;
  return rr.length===1&&rr[0].source==='fop/autonomous/product-model/test-only/v1'&&receipt?.prepared?.kind==='BASE_FERTILIZATION'&&!!await readEffect(receipt)&&assertSeedbedPairCurrent(pair);
 }
 async function applyEffect(receipt,followup){
  const prior=await readEffect(receipt);
  if(prior)return prior.normalized_receipt_ref===followup?followup:null;
  const p=latest;
  if(!valid()||!p||sown||lastObs!==p.current.fact_id||Date.now()>=ms(p.valid_until)||!await retainedReceipt(receipt,followup))return null;
  const origin=receipt.prepared.source_event_ref;
  if(origin!==p.current.fact_id){
   const rows=(await readerPool.query("SELECT record_json FROM public.facts WHERE source=$1 AND record_json#>>'{payload,seedbed_source_ref}'=$2 AND record_json#>>'{payload,normalized_receipt_ref}'=$3 AND record_json#>>'{payload,work_kind}'='BASE_FERTILIZATION' LIMIT 2",[effectSource,p.source_ref,origin])).rows;
   const e=rows[0]?.record_json?.payload,rr=e&&(await readerPool.query('SELECT source,record_json FROM public.facts WHERE fact_id=$1',[e.journal_fact_id])).rows;
   if(rows.length!==1||!exactDigest(e)||rr?.length!==1||rr[0].source!=='fop/autonomous/product-model/test-only/v1'||!await readEffect(rr[0].record_json?.payload?.body?.event?.receipt))return null;
  }
  const checked=await retainedReceipt(receipt,followup);if(!checked||!valid()||latest!==p)return null;
  const work_kind=receipt.prepared.kind;
  const effect=await append(effectSource,'simulated_seedbed_work_effect_v1',{scope:target,source_ref:effectRef(receipt),source_approval_ref:w.approval_ref,approval_ref,actual_retained_at:iso(Date.now()),seedbed_source_ref:p.source_ref,seedbed_source_sha256:p.source_sha256,origin_observation_ref:p.current.fact_id,receipt_id:receipt.receipt_id,receipt_sha256:digest(receipt),work_kind,...checked,field_transition:work_kind==='SOWING'?'NOT_SOWN_TO_SIMULATED_SOWING_OBSERVED':'UNCHANGED_PRE_SOWING',...flags});
  if(!effect||!valid())return null;
  if(work_kind==='SOWING')sown=true;
  console.log('D26_SEEDBED_WORK_EFFECT_RETAINED',JSON.stringify({scope:target,source_ref:effect.source_ref,receipt_id:receipt.receipt_id,work_kind,normalized_receipt_ref:followup,field_transition:effect.field_transition,test_only:true}));
  return followup;
 }
 function applyWorkReceipt(receipt,followup){if(effectActive)return Promise.resolve(null);effectActive=applyEffect(receipt,followup).catch(()=>null).finally(()=>effectActive=null);return effectActive;}
 async function confirmWorkReceiptEffect(receipt){const e=await readEffect(receipt);return !!e&&valid();}
 // Only an actual original durable modeled sow receipt and independently
 // retained source effect can start the separate logical environmental day.
 // No date or actual-sowing claim is supplied by this bridge.
 async function readSowingTransitionProof(){
  if(!valid()||!identityVerified)return null;
  const rows=(await readerPool.query("SELECT record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,approval_ref}'=$1 AND record_json#>>'{payload,program_fact_id}'=$2 AND record_json#>>'{payload,kind}'='WORK_RECEIPT' AND record_json#>>'{payload,body,event,receipt,prepared,kind}'='SOWING' LIMIT 2",[approval_ref,target.program_fact_id])).rows;
  if(rows.length!==1)return null;
  const receipt=rows[0].record_json?.payload?.body?.event?.receipt,e=await readEffect(receipt);
  if(!e||e.work_kind!=='SOWING'||e.field_transition!=='NOT_SOWN_TO_SIMULATED_SOWING_OBSERVED'||!valid())return null;
  return {sowing_receipt_id:receipt.receipt_id,sowing_effect_ref:e.source_ref,sowing_effect_sha256:e.source_sha256,sowing_effect_retained_at_ms:ms(e.actual_retained_at)};
 }
 timer=setInterval(()=>{void refresh();},250);timer.unref?.();void refresh();
 return {refresh,readSeedbedPair,assertSeedbedPairCurrent,assertSourceCurrent,sourceCurrent:valid,applyWorkReceipt,confirmWorkReceiptEffect,readSowingTransitionProof,latestObservationRef:()=>sourcePairCurrent()?latest.current.fact_id:null,subscribeRaw(fn){listeners.add(fn);if(sourcePairCurrent())fn(latest.current.fact_id);return()=>listeners.delete(fn);},close(){closed=true;clearInterval(timer);listeners.clear();},status:()=>lastStatus};
}
