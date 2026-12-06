// Station-reported weather belongs to Apple I raw observations. Do not
// reinterpret a reported value as MCFT qualified rainfall/ET0 or field truth.
import type {Pool} from 'pg';
import {createHash} from 'node:crypto';
import {appendRawSampleV1,readRawSamplesV1,RawSampleFactEnvelopeErrorV1} from '../domain/sensing/raw_sample_fact_envelope_v1.js';
import {COOK_AWDB_TEST_SCOPE_V1 as scope,COOK_AWDB_TEST_DB_V1 as db,COOK_AWDB_TEST_ROLE_V1 as writerRole} from '../domain/twin_runtime/cook_awdb_test_station_binding_v1.js';
import {AWDB_HOST,AWDB_SOURCE_POLICY,parseAwdbHourlyRowsV1,standardizeAwdbWeatherRowV1,type AwdbStationBindingV1,type AwdbHourlyRowV1} from '../external_evidence/provider/usda_awdb_hourly_provider_v1.js';
import {ControlledHttpsByteClientV1} from '../external_evidence/provider/https_external_evidence_transport_v1.js';
import type {CollectedRetainedRawEvidenceV1,VerifiedRawEvidenceProvenanceV1} from '../external_evidence/mcft_cap09_external_collector_canonicalizer_v1.js';
import type {RawEvidenceRetentionVerificationPortV1} from '../external_evidence/s3_compatible_raw_evidence_retention_adapter_v1.js';
import {semanticHashV1} from '../domain/twin_runtime/canonical_identity_v1.js';
const binding:AwdbStationBindingV1={stationTriplet:'2198:WA:SCAN',offsetHours:-8,latitude:46.78373,longitude:-117.08008,depthInches:[2,4,8,20,40]};
const codes=['TAVG','TMAX','TMIN','PRCP','RHUM','SRADV','WSPDV','WDIRV','DPTP','STO'];
const metrics=codes.map(c=>'external_station_'+c.toLowerCase());
const check=(v:unknown,code:string)=>{if(!v)throw Error(code);};
const proof=(p:VerifiedRawEvidenceProvenanceV1)=>({retention_ref:p.retention_ref,retained_sha256:p.raw_sha256,retained_bytes:p.raw_bytes});
function observation(row:AwdbHourlyRowV1){
 const e=row.element,x=standardizeAwdbWeatherRowV1(row);
 check(codes.includes(e.elementCode)&&e.durationName==='HOURLY'&&Number.isInteger(e.ordinal),'STATION_WEATHER_CHANNEL');
 if(e.elementCode==='STO')check(typeof e.heightDepth==='number'&&binding.depthInches.includes(-e.heightDepth)&&[1,2].includes(e.ordinal),'STATION_SOIL_TEMPERATURE_DEPTH');
 else check(e.ordinal===1,'STATION_WEATHER_ORDINAL');
 const sensor='awdb:'+binding.stationTriplet+':'+e.elementCode+':'+e.ordinal+':'+(e.heightDepth??'surface');
 const sample_id='awdb_'+createHash('sha256').update(JSON.stringify([scope,sensor,row.observed_at])).digest('hex');
 return {sample_id,sensor,metric:'external_station_'+e.elementCode.toLowerCase(),ts_ms:Date.parse(row.observed_at),reported:row,standardized:x};
}
export async function appendAwdbStationWeatherTestV1(pool:Pool,raw:CollectedRetainedRawEvidenceV1,retention:RawEvidenceRetentionVerificationPortV1){
 const p=raw.provenance,u=new URL(p.final_locator);
 const role=(await pool.query("SELECT current_database() db,current_user::text role,session_user::text session_role,rolsuper,rolcreatedb,rolcreaterole,rolbypassrls,rolreplication FROM pg_roles WHERE rolname=current_user")).rows[0];
 check(role?.db===db&&role.role===writerRole&&role.session_role===writerRole&&['rolsuper','rolcreatedb','rolcreaterole','rolbypassrls','rolreplication'].every(k=>role[k]===false),'STATION_WEATHER_TEST_WRITER_REQUIRED');
 check(p.provider_id==='USDA_NRCS_AWDB'&&p.source_family==='SCAN_HOURLY_STATION'&&p.use_policy_ref===AWDB_SOURCE_POLICY&&u.origin==='https://'+AWDB_HOST&&u.pathname==='/awdbRestApi/services/v1/data'&&u.searchParams.get('stationTriplets')===binding.stationTriplet&&u.searchParams.get('duration')==='HOURLY'&&u.searchParams.get('returnFlags')==='true'&&u.searchParams.get('elements')==='TAVG,TMAX,TMIN,PRCP,RHUM,SRADV,WSPDV,WDIRV,DPTP,STO:*','STATION_WEATHER_PROVENANCE');
 check(raw.raw_bytes.byteLength===p.raw_bytes&&'sha256:'+createHash('sha256').update(raw.raw_bytes).digest('hex')===p.raw_sha256,'STATION_WEATHER_RAW_DIGEST');
 await retention.verifyRetainedRawEvidence(proof(p));
 const rows=parseAwdbHourlyRowsV1(raw.raw_bytes,binding,p.retrieved_at).map(observation);
 let inserted=0,existing=0;
 const verified=new Set([p.retention_ref+'|'+p.raw_sha256]);
 for(const row of rows){
  const metadata={station_triplet:binding.stationTriplet,station_latitude:binding.latitude,station_longitude:binding.longitude,source_utc_offset_hours:binding.offsetHours,season_id:scope.season_id,zone_id:scope.zone_id,reported:row.reported,standardized:row.standardized,semantic_role:'STATION_REPORTED_HOURLY_VALUE_NOT_FIELD_MEASUREMENT',scientific_qualification:'NOT_ESTABLISHED',test_only:true,formal_eligible:false};
  const payload={station_weather:metadata,raw_provenance:p};
  try{
   await appendRawSampleV1(pool,{sample_id:row.sample_id,sensor_id:row.sensor,metric:row.metric,ts_ms:row.ts_ms,value:row.standardized.source_value,unit:row.standardized.source_unit,field_id:scope.field_id,project_id:scope.project_id,group_id:scope.group_id,source:'import',qc_quality:'unknown',payload},scope);
   inserted++;
  }catch(e){
   if(!(e instanceof RawSampleFactEnvelopeErrorV1)||e.code!=='RAW_SAMPLE_ALREADY_EXISTS_APPEND_ONLY')throw e;
   const previous=(await pool.query("SELECT s.*,f.source AS fact_source,f.record_json AS fact FROM public.raw_samples s JOIN public.facts f ON f.fact_id='raw_sample:'||s.sample_id WHERE s.sample_id=$1",[row.sample_id])).rows;
   check(previous.length===1,'STATION_WEATHER_EXISTING_FACT_REQUIRED');
   const old=previous[0],m=old.payload_json;
   check(old.sensor_id===row.sensor&&old.metric===row.metric&&Number(old.ts_ms)===row.ts_ms&&old.value===row.standardized.source_value&&old.source==='import'&&old.fact_source==='import'&&old.fact?.type==='raw_sample_v1'&&old.fact?.payload?.sample_id===row.sample_id&&old.fact?.payload?.value===old.value&&old.fact?.payload?.unit===row.standardized.source_unit&&m?.tenant_id===scope.tenant_id&&m?.project_id===scope.project_id&&m?.group_id===scope.group_id&&m?.field_id===scope.field_id&&old.fact?.entity?.tenant_id===scope.tenant_id&&old.fact?.entity?.field_id===scope.field_id&&semanticHashV1(m.station_weather)===semanticHashV1(metadata),'STATION_WEATHER_SOURCE_REVISION_OR_IDENTITY_CONFLICT');
   const prior=m.raw_provenance as VerifiedRawEvidenceProvenanceV1;
   check(prior?.provider_id===p.provider_id&&prior?.use_policy_ref===p.use_policy_ref&&typeof prior.retention_ref==='string'&&/^sha256:[0-9a-f]{64}$/.test(prior.raw_sha256)&&Number.isSafeInteger(prior.raw_bytes)&&prior.raw_bytes>0,'STATION_WEATHER_PRIOR_RAW_PROVENANCE');
   const key=prior.retention_ref+'|'+prior.raw_sha256;
   if(!verified.has(key)){await retention.verifyRetainedRawEvidence(proof(prior));verified.add(key);}
   existing++;
  }
 }
 return {fetched:rows.length,inserted,existing,source_sha256:p.raw_sha256};
}
type WeatherPoint=ReturnType<typeof standardizeAwdbWeatherRowV1>&{fact_id:string;source_sha256:string};
export type StationWeatherContextV1={source:'USDA_AWDB_STATION_HOURLY';semantics:'STATION_REPORTED_HOURLY_VALUE_NOT_FIELD_MEASUREMENT';station:{station_id:string;latitude:number;longitude:number;utc_offset_hours:number};retrieved_at:string;latest_observed_at:string|null;observations:WeatherPoint[];forecast:{status:'UNAVAILABLE'}|{status:'AVAILABLE';source:'NOAA_NWS_HOURLY';generated_at:string;retrieved_at:string;periods:{start_utc:string;end_utc:string;temperature_c:number;precipitation_probability_pct:number|null;short_forecast:string}[]};scientific_qualification:'NOT_ESTABLISHED'};
export async function readNoaaStationHourlyWeatherV1():Promise<StationWeatherContextV1['forecast']>{
 const client=new ControlledHttpsByteClientV1({user_agent:'GEOX-TEST-AWDB/1',max_raw_bytes:4000000,timeout_ms:15000});
 const get=async(locator:string)=>client.requestBytes({locator,allowed_final_hosts:['api.weather.gov'],expected_statuses:[200],expected_content_type_prefixes:['application/json','application/geo+json'],max_bytes:4000000,error_prefix:'NOAA'});
 const point=JSON.parse(Buffer.from((await get('https://api.weather.gov/points/46.7837,-117.0801')).bytes).toString('utf8')).properties;
 check(point?.gridId==='OTX'&&point.gridX===144&&point.gridY===47,'NOAA_STATION_GRID_MISMATCH');
 const response=await get('https://api.weather.gov/gridpoints/OTX/144,47/forecast/hourly');
 const f=JSON.parse(Buffer.from(response.bytes).toString('utf8')).properties;
 check(f&&Number.isFinite(Date.parse(f.generatedAt))&&Array.isArray(f.periods)&&f.periods.length>0&&f.periods.length<=200,'NOAA_HOURLY_CONTRACT');
 const periods=f.periods.map((q:any)=>{
  const start=Date.parse(q.startTime),end=Date.parse(q.endTime),t=q.temperature,pop=q.probabilityOfPrecipitation?.value??null;
  check(Number.isFinite(start)&&end-start===3600000&&Number.isFinite(t)&&['F','C'].includes(q.temperatureUnit)&&(pop===null||Number.isFinite(pop)&&pop>=0&&pop<=100)&&typeof q.shortForecast==='string'&&q.shortForecast.length<=500,'NOAA_HOURLY_PERIOD');
  return {start_utc:new Date(start).toISOString(),end_utc:new Date(end).toISOString(),temperature_c:q.temperatureUnit==='F'?(t-32)*5/9:t,precipitation_probability_pct:pop,short_forecast:q.shortForecast};
 });
 check(periods.every((q:any,i:number)=>i===0||q.start_utc===periods[i-1].end_utc),'NOAA_HOURLY_SEQUENCE');
 return {status:'AVAILABLE',source:'NOAA_NWS_HOURLY',generated_at:new Date(f.generatedAt).toISOString(),retrieved_at:new Date().toISOString(),periods};
}
// Only the optional public Cook forecast uses this in-process display cache.
// Authorized reads trigger at most one refresh; no scheduler, DB writes or
// scientific promotion. A slow/failed provider never delays stored observations.
export function createNoaaStationHourlyDisplayReaderV1(
 load:()=>Promise<StationWeatherContextV1['forecast']>=readNoaaStationHourlyWeatherV1,
 clock:()=>number=Date.now,
):()=>Promise<StationWeatherContextV1['forecast']>{
 type Available=Extract<StationWeatherContextV1['forecast'],{status:'AVAILABLE'}>;
 let cached:Available|null=null,pending=false,nextAttemptAt=0;
 const usable=(value:Available,now:number):Available|null=>{
  const retrieved=Date.parse(value.retrieved_at),generated=Date.parse(value.generated_at);
  if(value.source!=='NOAA_NWS_HOURLY'||!Number.isFinite(retrieved)||!Number.isFinite(generated)||generated>retrieved||retrieved>now||now-retrieved>300000)return null;
  const periods=value.periods.filter(p=>Date.parse(p.end_utc)>now);
  return periods.length?{...value,periods}:null;
 };
 return async()=>{
  const now=clock(),current=cached?usable(cached,now):null;
  if(current)return current;
  cached=null;
  if(!pending&&now>=nextAttemptAt){
   pending=true;
   void Promise.resolve().then(load).then(value=>{
    if(value.status==='AVAILABLE')cached=usable(value,clock());
   }).catch(()=>{cached=null;}).finally(()=>{
    nextAttemptAt=clock()+60000;
    pending=false;
   });
  }
  return {status:'UNAVAILABLE'};
 };
}
export async function readAwdbStationWeatherTestV1(pool:Pool,forecastReader=readNoaaStationHourlyWeatherV1):Promise<StationWeatherContextV1>{
 const identity=(await pool.query('SELECT current_database() db,current_user::text role')).rows[0];
 check(identity?.db===db&&identity.role==='geox_cook_test_reader','STATION_WEATHER_TEST_READER_REQUIRED');
 const end=Date.now(),samples=await readRawSamplesV1(pool,{...scope,metrics,start_ts_ms:end-8*86400000,end_ts_ms:end,limit:4000});
 const observations:WeatherPoint[]=samples.map(s=>{
  const m=s.payload_json.station_weather,p=s.payload_json.raw_provenance;
  check(s.project_id===scope.project_id&&s.group_id===scope.group_id&&s.field_id===scope.field_id&&s.source==='import'&&s.qc_quality==='unknown'&&m?.station_triplet===binding.stationTriplet&&m.season_id===scope.season_id&&m.zone_id===scope.zone_id&&m.test_only===true&&m.formal_eligible===false&&p?.provider_id==='USDA_NRCS_AWDB'&&p.use_policy_ref===AWDB_SOURCE_POLICY&&/^sha256:[0-9a-f]{64}$/.test(p.raw_sha256),'STATION_WEATHER_READ_SCOPE');
  const row=observation(m.reported);
  check(row.sample_id===s.sample_id&&row.metric===s.metric&&row.sensor===s.sensor_id&&row.ts_ms===s.ts_ms&&row.standardized.source_value===s.value&&row.standardized.source_unit===s.unit&&semanticHashV1(row.standardized)===semanticHashV1(m.standardized),'STATION_WEATHER_READ_IDENTITY');
  return {...row.standardized,fact_id:s.fact_id,source_sha256:p.raw_sha256};
 });
 let forecast:StationWeatherContextV1['forecast']={status:'UNAVAILABLE'};
 try{forecast=await forecastReader();}catch{/* observations stay available if forecast fails */}
 return {source:'USDA_AWDB_STATION_HOURLY',semantics:'STATION_REPORTED_HOURLY_VALUE_NOT_FIELD_MEASUREMENT',station:{station_id:binding.stationTriplet,latitude:binding.latitude,longitude:binding.longitude,utc_offset_hours:binding.offsetHours},retrieved_at:new Date().toISOString(),latest_observed_at:observations.at(-1)?.observed_at??null,observations,forecast,scientific_qualification:'NOT_ESTABLISHED'};
}
