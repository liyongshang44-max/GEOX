import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {runScientificPythonV1} from '../external_evidence/provider/run_scientific_python_v1.js';
import {validManagerPolygonV1} from '../domain/field/manager_polygon_v1.js';
import {digest,sha256} from '../domain/field/soil_csv_p2_v1.js';
export type WeatherEventType = "RAIN" | "FORECAST_RAIN" | "UNKNOWN";

export type WeatherEventV1 = {
  event_type: WeatherEventType;
  started_at: string;
  ended_at: string | null;
  rainfall_mm: number | null;
};

export type WeatherHistoryV1 = {
  status?: "ok" | "unavailable";
  source: string;
  field_id: string;
  from: string;
  to: string;
  rainfall_mm: number | null;
  confidence: number | null;
  events: WeatherEventV1[];
};

export type WeatherForecastV1 = WeatherHistoryV1;

export type WeatherProviderHistoryInput = {
  field_id: string;
  from: string;
  to: string;
  location?: WeatherLocationV1 | null;
};

export type WeatherProviderForecastInput = {
  field_id: string;
  location?: WeatherLocationV1 | null;
};

export type WeatherProviderV1 = {
  getHistory(input: WeatherProviderHistoryInput): Promise<WeatherHistoryV1>;
  getForecast(input: WeatherProviderForecastInput): Promise<WeatherForecastV1>;
};

export type WeatherLocationV1 = { latitude: number; longitude: number };

type ProviderConfig = {
  provider: string;
  apiKey: string;
  cacheTtlSeconds: number;
  defaultLocationPolicy: string;
};

type CachedValue = {
  expiresAt: number;
  payload: WeatherHistoryV1;
};

const cache = new Map<string, CachedValue>();

function resolveConfig(): ProviderConfig {
  return {
    provider: (process.env.WEATHER_PROVIDER ?? "open_meteo").trim().toLowerCase(),
    apiKey: (process.env.WEATHER_API_KEY ?? "").trim(),
    cacheTtlSeconds: Math.max(0, Number(process.env.WEATHER_CACHE_TTL_SECONDS ?? 300) || 300),
    defaultLocationPolicy: (process.env.WEATHER_DEFAULT_LOCATION_POLICY ?? "us_midwest").trim().toLowerCase(),
  };
}

function getDefaultLocation(_fieldId: string, policy: string): { latitude: number; longitude: number } {
  if (policy === "us_california") return { latitude: 36.7783, longitude: -119.4179 };
  if (policy === "us_texas") return { latitude: 31.9686, longitude: -99.9018 };
  return { latitude: 41.8781, longitude: -93.0977 };
}

function buildCacheKey(kind: string, fieldId: string, from: string, to: string): string {
  return `${kind}:${fieldId}:${from}:${to}`;
}

function getCached(key: string): WeatherHistoryV1 | null {
  const item = cache.get(key);
  if (!item) return null;
  if (Date.now() > item.expiresAt) {
    cache.delete(key);
    return null;
  }
  return item.payload;
}

function setCached(key: string, value: WeatherHistoryV1, ttlSeconds: number): void {
  if (ttlSeconds <= 0) return;
  cache.set(key, { payload: value, expiresAt: Date.now() + ttlSeconds * 1000 });
}

async function fetchOpenMeteoRainfall(params: {
  field_id: string;
  from: string;
  to: string;
  eventType: WeatherEventType;
  config: ProviderConfig;
  location?: WeatherLocationV1 | null;
}): Promise<WeatherHistoryV1> {
  const location = params.location ?? getDefaultLocation(params.field_id, params.config.defaultLocationPolicy);
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(location.latitude));
  url.searchParams.set("longitude", String(location.longitude));
  url.searchParams.set("hourly", "precipitation");
  url.searchParams.set("start_date", params.from.slice(0, 10));
  url.searchParams.set("end_date", params.to.slice(0, 10));
  url.searchParams.set("timezone", "UTC");

  const response = await fetch(url, {
    headers: params.config.apiKey ? { Authorization: `Bearer ${params.config.apiKey}` } : undefined,
  });
  if (!response.ok) {
    throw new Error(`weather provider request failed: ${response.status}`);
  }

  const data = (await response.json()) as {
    hourly?: { time?: string[]; precipitation?: number[] };
  };

  const times = data.hourly?.time ?? [];
  const precipitation = data.hourly?.precipitation ?? [];
  const events: WeatherEventV1[] = [];
  let totalRainfall = 0;

  for (let i = 0; i < Math.min(times.length, precipitation.length); i += 1) {
    const mm = Number(precipitation[i]);
    if (!Number.isFinite(mm) || mm <= 0) continue;
    totalRainfall += mm;
    events.push({
      event_type: params.eventType,
      started_at: new Date(times[i]).toISOString(),
      ended_at: new Date(new Date(times[i]).getTime() + 60 * 60 * 1000).toISOString(),
      rainfall_mm: Number(mm.toFixed(2)),
    });
  }

  return {
    status: "ok",
    source: "open_meteo_v1",
    field_id: params.field_id,
    from: params.from,
    to: params.to,
    rainfall_mm: Number(totalRainfall.toFixed(2)),
    confidence: events.length > 0 ? 0.8 : 0.6,
    events,
  };
}

export function createWeatherProviderV1(): WeatherProviderV1 {
  const config = resolveConfig();

  return {
    async getHistory(input) {
      const key = buildCacheKey("history", input.field_id, input.from, input.to);
      const cached = getCached(key);
      if (cached) return cached;

      if (config.provider !== "open_meteo") throw new Error(`weather provider unsupported: ${config.provider}`);
      const result = await fetchOpenMeteoRainfall({ ...input, eventType: "RAIN", config });
      setCached(key, result, config.cacheTtlSeconds);
      return result;
    },
    async getForecast(input) {
      const now = new Date();
      const to = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      const base = { field_id: input.field_id, from: now.toISOString(), to: to.toISOString() };
      const key = buildCacheKey("forecast", base.field_id, base.from, base.to);
      const cached = getCached(key);
      if (cached) return cached;

      if (config.provider !== "open_meteo") throw new Error(`weather provider unsupported: ${config.provider}`);
      const result = await fetchOpenMeteoRainfall({ ...base, eventType: "FORECAST_RAIN", config, location: input.location });
      setCached(key, result, config.cacheTtlSeconds);
      return result;
    },
  };
}

export function computeGeometryCentroidV1(geometry: unknown): WeatherLocationV1 | null {
  const points: Array<{ lat: number; lon: number }> = [];
  const collect = (node: unknown): void => {
    if (!Array.isArray(node)) return;
    if (node.length >= 2 && typeof node[0] === "number" && typeof node[1] === "number") {
      const lon = Number(node[0]);
      const lat = Number(node[1]);
      if (Number.isFinite(lat) && Number.isFinite(lon)) points.push({ lat, lon });
      return;
    }
    for (const child of node) collect(child);
  };

  const raw = geometry as Record<string, unknown> | null;
  if (!raw || typeof raw !== "object") return null;
  if (String(raw.type ?? "").toUpperCase() === "FEATURE") {
    return computeGeometryCentroidV1(raw.geometry);
  }
  collect(raw.coordinates);
  if (points.length === 0) return null;
  const sums = points.reduce((acc, p) => ({ lat: acc.lat + p.lat, lon: acc.lon + p.lon }), { lat: 0, lon: 0 });
  return { latitude: sums.lat / points.length, longitude: sums.lon / points.length };
}

export function buildUnavailableWeatherV1(input: { field_id: string; from: string; to: string; reason: string }): WeatherHistoryV1 {
  return {
    status: "unavailable",
    source: `weather_unavailable_v1:${input.reason}`,
    field_id: input.field_id,
    from: input.from,
    to: input.to,
    rainfall_mm: null,
    confidence: null,
    events: [],
  };
}

// Exact field weather display, not a station observation or MCFT input.
// No default location, cache reuse, missing-as-zero or invented forecast issue time.
export type FieldWeatherGridPointV1={time_utc:string;temperature_c:number;precipitation_mm:number;et0_mm:number|null};
export type FieldWeatherGridV1={source:'OPEN_METEO_FORECAST_GRID';semantics:'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS';location:WeatherLocationV1;retrieved_at:string;provider_issue_time:null;past:FieldWeatherGridPointV1[];future:FieldWeatherGridPointV1[]};
export async function readExactFieldWeatherGridV1(location:WeatherLocationV1,apiKey:string,fetcher:typeof fetch=fetch,clock:()=>number=Date.now):Promise<FieldWeatherGridV1>{
 const {latitude,longitude}=location;
 if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)throw Error('FIELD_WEATHER_EXACT_LOCATION_REQUIRED');
 const h=3600000,t=Math.floor(clock()/h)*h,iso=(ms:number)=>new Date(ms).toISOString();
 if(!Number.isFinite(t))throw Error('FIELD_WEATHER_CLOCK_INVALID');
 if(typeof apiKey!=='string'||!apiKey.trim()||apiKey.length>512||/\s/.test(apiKey))throw Error('FIELD_WEATHER_LICENSED_API_KEY_REQUIRED');
 const url=new URL('https://customer-api.open-meteo.com/v1/forecast');
 url.searchParams.set('apikey',apiKey);
 for(const [k,v] of Object.entries({latitude:String(latitude),longitude:String(longitude),hourly:'temperature_2m,precipitation,et0_fao_evapotranspiration',temperature_unit:'celsius',precipitation_unit:'mm',timezone:'UTC',start_date:iso(t-24*h).slice(0,10),end_date:iso(t+25*h).slice(0,10)}))url.searchParams.set(k,v);
 const response=await fetcher(url,{signal:AbortSignal.timeout(8000),redirect:'error',headers:{accept:'application/json'}});
 if(!response.ok)throw Error('FIELD_WEATHER_PROVIDER_UNAVAILABLE');
 const d=await response.json() as {utc_offset_seconds?:unknown;hourly_units?:Record<string,unknown>;hourly?:Record<string,unknown>};
 const units=d.hourly_units,x=d.hourly;
 if(d.utc_offset_seconds!==0||!units||units.temperature_2m!=='°C'||units.precipitation!=='mm'||units.et0_fao_evapotranspiration!=='mm'||!x)throw Error('FIELD_WEATHER_PROVIDER_CONTRACT');
 const times=x.time,temps=x.temperature_2m,rains=x.precipitation,ets=x.et0_fao_evapotranspiration;
 if(!Array.isArray(times)||!Array.isArray(temps)||!Array.isArray(rains)||!Array.isArray(ets)||times.length>96||temps.length!==times.length||rains.length!==times.length||ets.length!==times.length)throw Error('FIELD_WEATHER_PROVIDER_CONTRACT');
 const byTime=new Map<number,number>();
 for(let i=0;i<times.length;i++){
  const v=times[i];if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:00$/.test(v))throw Error('FIELD_WEATHER_TIME_INVALID');
  const ms=Date.parse(v+'Z');if(!Number.isFinite(ms)||iso(ms).slice(0,16)!==v||byTime.has(ms))throw Error('FIELD_WEATHER_TIME_INVALID');byTime.set(ms,i);
 }
 const point=(ms:number):FieldWeatherGridPointV1=>{
  const i=byTime.get(ms);if(i===undefined)throw Error('FIELD_WEATHER_WINDOW_INCOMPLETE');
  const temp=temps[i],rain=rains[i],et=ets[i];
  if(typeof temp!=='number'||!Number.isFinite(temp)||typeof rain!=='number'||!Number.isFinite(rain)||rain<0||!(et===null||typeof et==='number'&&Number.isFinite(et)&&et>=0))throw Error('FIELD_WEATHER_WINDOW_INCOMPLETE');
  return {time_utc:iso(ms),temperature_c:temp,precipitation_mm:rain,et0_mm:et};
 };
 return {source:'OPEN_METEO_FORECAST_GRID',semantics:'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS',location:{latitude,longitude},retrieved_at:iso(clock()),provider_issue_time:null,past:Array.from({length:24},(_,i)=>point(t+(i-23)*h)),future:Array.from({length:24},(_,i)=>point(t+(i+2)*h))};
}

export function validExactFieldWeatherGridV1(w:FieldWeatherGridV1,location:WeatherLocationV1):boolean{
 const instant=(x:unknown):x is string=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(Date.parse(x)).toISOString()===x;
 const window=(points:FieldWeatherGridPointV1[])=>Array.isArray(points)&&points.length===24&&points.every((p,i)=>!!p&&instant(p.time_utc)&&Date.parse(p.time_utc)%3600000===0&&Number.isFinite(p.temperature_c)&&Number.isFinite(p.precipitation_mm)&&p.precipitation_mm>=0&&(p.et0_mm===null||Number.isFinite(p.et0_mm)&&p.et0_mm>=0)&&(i===0||Date.parse(p.time_utc)-Date.parse(points[i-1].time_utc)===3600000));
 return !!w&&w.source==='OPEN_METEO_FORECAST_GRID'&&w.semantics==='MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS'&&w.provider_issue_time===null&&w.location?.latitude===location.latitude&&w.location?.longitude===location.longitude&&instant(w.retrieved_at)&&window(w.past)&&window(w.future)&&Date.parse(w.future[0].time_utc)-Date.parse(w.past[23].time_utc)===7200000;
}

// Trusted composition binds one exact current field/boundary. No grant issuer,
// timer, background requests or persistence. An existing authorized host calls read.
export type FieldWeatherRefreshBindingV1={
 tenant_id:string;project_id:string;group_id:string;field_id:string;
 geometry:unknown;updated_ts_ms:string;boundary_sha256:string;
};
export function createExactFieldWeatherRefreshV1(binding:FieldWeatherRefreshBindingV1,ports:{
 assertCurrent:(binding:Readonly<FieldWeatherRefreshBindingV1>)=>void|Promise<void>;
 loadApiKey:()=>string|Promise<string>;fetcher:typeof fetch;clock?:()=>number;
}){
 const b=structuredClone(binding),hour=3600000;
 if(!b||![b.tenant_id,b.project_id,b.group_id,b.field_id].every(x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x))||
 !validManagerPolygonV1(b.geometry)||typeof b.updated_ts_ms!=='string'||!/^\d+$/.test(b.updated_ts_ms)||
 digest({geometry:b.geometry,updated_ts_ms:b.updated_ts_ms})!==b.boundary_sha256||
 typeof ports.assertCurrent!=='function'||typeof ports.loadApiKey!=='function'||typeof ports.fetcher!=='function')throw Error('FIELD_WEATHER_REFRESH_BINDING_REQUIRED');
 const location=computeGeometryCentroidV1(b.geometry);
 if(!location)throw Error('FIELD_WEATHER_EXACT_LOCATION_REQUIRED');
 const clock=ports.clock??Date.now;
 let lastNow=-Infinity;
 const now=()=>{const t=clock();if(!Number.isSafeInteger(t)||t<lastNow)throw Error('FIELD_WEATHER_REFRESH_CLOCK_INVALID');lastNow=t;return t;};
 const current=async()=>{await ports.assertCurrent(structuredClone(b));};
 let cache:{value:FieldWeatherGridV1;until:number}|null=null,retryAt=0,inFlight:Promise<FieldWeatherGridV1>|null=null;
 const refresh=async()=>{
  await current();const start=now(),key=await ports.loadApiKey();await current();
  const value=await readExactFieldWeatherGridV1(location,key,async(input,init)=>{
   await current();const r=await ports.fetcher(input,init);await current();return r;
  },now);
  await current();const end=now();
  if(!validExactFieldWeatherGridV1(value,location)||Date.parse(value.retrieved_at)<start||Date.parse(value.retrieved_at)>end||
   Date.parse(value.past[23].time_utc)!==Math.floor(start/hour)*hour||Math.floor(end/hour)!==Math.floor(start/hour))throw Error('FIELD_WEATHER_REFRESH_WINDOW_CHANGED');
  cache={value:structuredClone(value),until:Math.min(end+300000,(Math.floor(start/hour)+1)*hour)};
  retryAt=0;return value;
 };
 async function read(){
  await current();const t=now();
  if(cache&&t<cache.until){await current();if(cache&&now()<cache.until)return structuredClone(cache.value);}
  if(!inFlight){
   if(now()<retryAt)throw Error('FIELD_WEATHER_REFRESH_COOLDOWN');
   inFlight=refresh().catch(e=>{cache=null;retryAt=now()+60000;throw e;}).finally(()=>{inFlight=null;});
  }
  const value=await inFlight;await current();
  if(!cache||now()>=cache.until)throw Error('FIELD_WEATHER_REFRESH_EXPIRED');
  return structuredClone(value);
 }
 return {read};
}


// A retained, exact KNMI forecast is not the Open-Meteo 24+24 window and not
// an observation. The trusted composition pins the bytes with an independent
// source selection; no filesystem/network/authority or default location here.
export function readRetainedKnmiFieldForecastV1(raw:Buffer,expectedSha256:string,b:FieldWeatherRefreshBindingV1,now:number){
 const fail=()=>{throw Error('KNMI_RETAINED_FIELD_FORECAST_INVALID');};
 if(!Buffer.isBuffer(raw)||raw.length<1||raw.length>128*1024||!(/^[a-f0-9]{64}$/.test(expectedSha256))||sha256(raw)!==expectedSha256||
 !Number.isSafeInteger(now)||!validManagerPolygonV1(b.geometry)||digest({geometry:b.geometry,updated_ts_ms:b.updated_ts_ms})!==b.boundary_sha256)fail();
 const v=JSON.parse(raw.toString('utf8'));
 const keys=['tenant_id','project_id','group_id','field_id'] as const;
 if(v?.status!=='PASS_KNMI_REAL_FIELD_POINT_WEATHER_TEST_ONLY'||v.source!=='KNMI UWCW ha43 CC BY 4.0'||v.horizon_hours!==60||v.whole_field_representative!==false||v.production_authorized!==false||
 !v.scope||Object.keys(v.scope).length!==4||!keys.every(k=>v.scope[k]===b[k])||v.boundary_sha256!==b.boundary_sha256||v.boundary_version!==b.updated_ts_ms)fail();
 const g=v.grid,finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
 if(!g||g.method!=='INTERIOR_SCANLINE_POINT_NEAREST_GRID_CENTER_ANGULAR_MATCH'||g.whole_field_representative!==false||g.datum_transform_verified!==false||
 !Number.isInteger(g.index_lat)||g.index_lat<0||g.index_lat>=390||!Number.isInteger(g.index_lon)||g.index_lon<0||g.index_lon>=390||
 ![g.field_point_lon,g.field_point_lat,g.grid_lon,g.grid_lat,g.distance_m_spherical].every(finite)||g.distance_m_spherical<0||
 g.grid_lat<49||g.grid_lat>56.002||g.grid_lon<0||g.grid_lon>11.281)fail();
 const ring=(b.geometry as {coordinates:number[][][]}).coordinates[0];let inside=false;
 for(let i=1;i<ring.length;i++){const [x1,y1]=ring[i-1],[x2,y2]=ring[i];if((y1>g.field_point_lat)!==(y2>g.field_point_lat)&&g.field_point_lon<(x2-x1)*(g.field_point_lat-y1)/(y2-y1)+x1)inside=!inside;}
 if(!inside)fail();
 const rad=Math.PI/180,dy=(g.grid_lat-g.field_point_lat)*rad,dx=(g.grid_lon-g.field_point_lon)*rad;
 const a=Math.sin(dy/2)**2+Math.cos(g.grid_lat*rad)*Math.cos(g.field_point_lat*rad)*Math.sin(dx/2)**2;
 const distance=2*6371229*Math.asin(Math.sqrt(Math.min(1,a)));
 if(Math.abs(distance-g.distance_m_spherical)>1||distance>2500)fail();
 const hour=3600000,issued=Date.parse(v.forecast_reference_time);
 const iso=(t:number)=>new Date(t).toISOString();
 if(typeof v.forecast_reference_time!=='string'||!Number.isFinite(issued)||issued%hour!==0||iso(issued).replace('.000Z','Z')!==v.forecast_reference_time||issued>now||issued+60*hour<=now)fail();
 const cycle=iso(issued).slice(0,13).replaceAll('-','');
 const expected=[['air-temperature-hagl','C','instant','air_temperature'],['rainfall-accumulation-01h-gl','mm','01h','rainfall_amount']];
 if(!Array.isArray(v.sources)||v.sources.length!==2)fail();
 const sources=expected.map(([variable,unit,window,standard],i)=>{
  const s=v.sources[i];
  if(!s||s.filename!=='uwcw-ha-det-nl-2km_'+cycle+'_'+variable+'.nc'||s.variable!==variable||s.original_units!==unit||s.time_window!==window||s.standard_name!==standard||typeof s.sha256!=='string'||!/^[a-f0-9]{64}$/.test(s.sha256))fail();
  return {filename:s.filename as string,sha256:s.sha256 as string,variable,original_units:unit,time_window:window,standard_name:standard};
 });
 if(sources[0].sha256===sources[1].sha256||!Array.isArray(v.points)||v.points.length!==60)fail();
 const points: {time_utc:string;temperature_c:number;rainfall_mm:number;et0_mm:null}[]=v.points.map((p:any,i:number)=>{
  const t=issued+(i+1)*hour;
  if(!p||p.target_time!==iso(t).replace('.000Z','Z')||!finite(p.air_temperature_c)||!finite(p.rainfall_mm)||p.rainfall_mm<0)fail();
  return {time_utc:iso(t),temperature_c:p.air_temperature_c,rainfall_mm:p.rainfall_mm,et0_mm:null};
 });
 return {source:'KNMI_UWCW_RETAINED_POINT_FORECAST' as const,semantics:'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS' as const,test_only:true as const,production_authorized:false as const,
  attribution:'KNMI UWCW ha43 CC BY 4.0',source_dataset:'uwcw-ha-det-nl-s1/1.0',source_sha256:expectedSha256,scope:Object.fromEntries(keys.map(k=>[k,b[k]])),
  boundary_sha256:b.boundary_sha256,boundary_version:b.updated_ts_ms,provider_issue_time:iso(issued),read_at:iso(now),horizon_hours:60,
  source_latest_status:'NOT_ESTABLISHED',past_observations:[],forecast_points:points,remaining_forecast_points:points.filter(p=>Date.parse(p.time_utc)>now),
  grid:{method:g.method,index_lat:g.index_lat,index_lon:g.index_lon,field_point_lon:g.field_point_lon,field_point_lat:g.field_point_lat,grid_lat:g.grid_lat,grid_lon:g.grid_lon,distance_m_spherical:g.distance_m_spherical,whole_field_representative:false,datum_transform_verified:false},
  sources,precipitation_semantics:'LIQUID_RAINFALL_01H_ACCUMULATION_INTERVAL_ENDPOINT_NOT_VERIFIED',soil_temperature_c:null,actual_effective_rain_mm:null,
  scientific_qualification:'NOT_ESTABLISHED',action_authority:false};
}


// One bounded provider check for an existing authorized collector, not a timer,
// grant issuer, or display publication. The caller owns durable cadence/lease,
// original retention and the actual NetCDF decoder. No automatic retries.
type KnmiFileV1={filename:string;size:number};
type KnmiCyclePairV1={issue_ms:number;files:[KnmiFileV1,KnmiFileV1]};
const knmiHourV1=3600000,knmiMaxFileV1=64*1024*1024;
const knmiVariablesV1=['air-temperature-hagl','rainfall-accumulation-01h-gl'] as const;
export function selectKnmiCompleteForecastPairV1(catalog:unknown,now:number):KnmiCyclePairV1|null{
 const files=(catalog as {files?:unknown})?.files;
 if(!Number.isSafeInteger(now)||!Array.isArray(files)||files.length>100)throw Error('KNMI_CATALOG_INVALID');
 const groups=new Map<number,Map<string,KnmiFileV1>>();
 for(const row of files){
  const m=typeof row?.filename==='string'?/^uwcw-ha-det-nl-2km_(\d{8}T\d{2})_(air-temperature-hagl|rainfall-accumulation-01h-gl)\.nc$/.exec(row.filename):null;
  if(!m)continue;
  const c=m[1],iso=c.slice(0,4)+'-'+c.slice(4,6)+'-'+c.slice(6,8)+'T'+c.slice(9,11)+':00:00.000Z',issue=Date.parse(iso);
  if(!Number.isFinite(issue)||new Date(issue).toISOString()!==iso||!Number.isSafeInteger(row.size)||row.size<=0||row.size>knmiMaxFileV1)throw Error('KNMI_CATALOG_FILE_INVALID');
  if(issue>now||issue+60*knmiHourV1<=now)continue;
  const g=groups.get(issue)??new Map<string,KnmiFileV1>();
  if(g.has(m[2]))throw Error('KNMI_CATALOG_DUPLICATE');
  g.set(m[2],{filename:row.filename,size:row.size});groups.set(issue,g);
 }
 for(const issue of [...groups.keys()].sort((a,b)=>b-a)){
  const g=groups.get(issue)!,a=g.get(knmiVariablesV1[0]),b=g.get(knmiVariablesV1[1]);
  if(a&&b)return {issue_ms:issue,files:[a,b]};
 }
 return null;
}
type KnmiOriginalV1={file:KnmiFileV1;raw:Buffer;sha256:string};
export async function acquireNextKnmiFieldForecastV1(input:{binding:FieldWeatherRefreshBindingV1;last_check_ms:number;last_issue_ms:number},ports:{
 clock:()=>number;assertCurrent:()=>void|Promise<void>;loadApiKey:()=>string|Promise<string>;fetcher:typeof fetch;
 readOriginal:(file:KnmiFileV1)=>Promise<Buffer|null>;
 retainOriginal:(original:KnmiOriginalV1)=>Promise<void>;
 decodePair:(originals:readonly KnmiOriginalV1[],binding:FieldWeatherRefreshBindingV1,issue_ms:number)=>Promise<Buffer>;
}){
 const b=structuredClone(input.binding),start=ports.clock();
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(input.last_check_ms)||!Number.isSafeInteger(input.last_issue_ms)||input.last_check_ms<0||input.last_issue_ms<0||input.last_check_ms>start||input.last_issue_ms>start||
 !validManagerPolygonV1(b.geometry)||digest({geometry:b.geometry,updated_ts_ms:b.updated_ts_ms})!==b.boundary_sha256)throw Error('KNMI_CYCLE_BINDING_INVALID');
 let last=start;
 const current=async()=>{await ports.assertCurrent();const now=ports.clock();if(!Number.isSafeInteger(now)||now<last)throw Error('KNMI_CYCLE_CLOCK_INVALID');last=now;};
 await current();
 if(start-input.last_check_ms<knmiHourV1)return {status:'NOT_DUE' as const,checked_at_ms:null};
 const key=await ports.loadApiKey();await current();
 if(typeof key!=='string'||key.length<21||key.length>1024||/\s/.test(key))throw Error('KNMI_REGISTERED_KEY_REQUIRED');
 const endpoint='https://api.dataplatform.knmi.nl/open-data/v1/datasets/uwcw-ha-det-nl-s1/versions/1.0/files';
 const json=async(url:string)=>{await current();const r=await ports.fetcher(url,{headers:{Authorization:key},redirect:'error',signal:AbortSignal.timeout(30000)});await current();
  if(r.status!==200)throw Error('KNMI_API_HTTP_'+r.status);const data=await r.json();await current();return data;};
 const catalog=await json(endpoint+'?maxKeys=100&orderBy=filename&sorting=desc');
 const pair=selectKnmiCompleteForecastPairV1(catalog,last);
 if(!pair||pair.issue_ms<=input.last_issue_ms)return {status:'NO_NEW_COMPLETE_PAIR' as const,checked_at_ms:start};
 const originals:KnmiOriginalV1[]=[];
 const verify=(file:KnmiFileV1,raw:Buffer)=>{
  if(!Buffer.isBuffer(raw)||raw.length!==file.size||!raw.subarray(0,8).equals(Buffer.from([137,72,68,70,13,10,26,10])))throw Error('KNMI_ORIGINAL_INVALID');
  return {file,raw,sha256:sha256(raw)};
 };
 for(const file of pair.files){
  await current();let raw=await ports.readOriginal(file);await current();
  if(raw===null){
   const data=await json(endpoint+'/'+encodeURIComponent(file.filename)+'/url'),u=new URL(data?.temporaryDownloadUrl);
   if(u.protocol!=='https:'||u.username||u.password)throw Error('KNMI_DOWNLOAD_URL_INVALID');
   await current();const response=await ports.fetcher(u,{redirect:'error',signal:AbortSignal.timeout(600000)});await current();
   if(response.status!==200||!response.body)throw Error('KNMI_DOWNLOAD_HTTP_'+response.status);
   const reader=response.body.getReader();const chunks:Buffer[]=[];let count=0;
   try{for(;;){const v=await reader.read();if(v.done)break;count+=v.value.byteLength;if(count>file.size)throw Error('KNMI_DOWNLOAD_SIZE_EXCEEDED');chunks.push(Buffer.from(v.value));}}catch(e){await reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
   await current();raw=Buffer.concat(chunks,count);
   const original=verify(file,raw);await current();await ports.retainOriginal(original);await current();
   const retained=await ports.readOriginal(file);await current();
   if(retained===null||verify(file,retained).sha256!==original.sha256)throw Error('KNMI_ORIGINAL_READBACK_MISMATCH');
   raw=retained;
  }
  originals.push(verify(file,raw));
 }
 await current();const raw=await ports.decodePair(originals,b,pair.issue_ms);await current();
 const hash=sha256(raw),result=readRetainedKnmiFieldForecastV1(raw,hash,b,last);
 if(Date.parse(result.provider_issue_time)!==pair.issue_ms||!result.sources.every((s,i)=>s.filename===originals[i].file.filename&&s.sha256===originals[i].sha256))throw Error('KNMI_DECODE_SOURCE_MISMATCH');
 await current();
 return {status:'NEW_RETAINED_PAIR_CANDIDATE' as const,checked_at_ms:start,issue_ms:pair.issue_ms,raw,sha256:hash};
}


// Actual decoder callback for the above collector. Reuse the existing isolated
// scientific subprocess runner; never pass provider credentials to Python.
// Files here are disposable private scratch copies, not retained originals.
export function createKnmiNetcdfPairDecoderV1(config:{python_executable:string;decoder_path?:string}){
 if(!config.python_executable?.trim())throw Error('KNMI_DECODER_INTERPRETER_REQUIRED');
 const executable=config.python_executable;
 const driver=path.resolve(config.decoder_path??'apps/server/src/external_evidence/provider/python/mcft_knmi_netcdf_pair_decoder_v1.py');
 return async(originals:readonly KnmiOriginalV1[],b:FieldWeatherRefreshBindingV1,issue_ms:number):Promise<Buffer>=>{
  if(!Number.isSafeInteger(issue_ms)||issue_ms%knmiHourV1!==0||originals.length!==2||!validManagerPolygonV1(b.geometry)||digest({geometry:b.geometry,updated_ts_ms:b.updated_ts_ms})!==b.boundary_sha256)throw Error('KNMI_DECODER_INPUT_INVALID');
  const cycle=new Date(issue_ms).toISOString().slice(0,13).replaceAll('-','');
  for(const [i,o] of originals.entries()){
   if(o.file.filename!=='uwcw-ha-det-nl-2km_'+cycle+'_'+knmiVariablesV1[i]+'.nc'||!Buffer.isBuffer(o.raw)||o.raw.length!==o.file.size||o.raw.length<1||o.raw.length>knmiMaxFileV1||sha256(o.raw)!==o.sha256)throw Error('KNMI_DECODER_ORIGINAL_INVALID');
  }
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'mcft-knmi-point-decode-'));
  try{
   const boundary=path.join(temp,'BOUNDARY.json'),out=path.join(temp,'WEATHER_PAIR.json');
   fs.writeFileSync(boundary,JSON.stringify({tenant_id:b.tenant_id,project_id:b.project_id,group_id:b.group_id,field_id:b.field_id,geometry:b.geometry,boundary_sha256:b.boundary_sha256,boundary_version:b.updated_ts_ms}),{mode:0o600,flag:'wx'});
   const files=originals.map(o=>{const p=path.join(temp,o.file.filename);fs.writeFileSync(p,o.raw,{mode:0o600,flag:'wx'});return p;});
   try{await runScientificPythonV1(executable,[driver,boundary,String(issue_ms),files[0],originals[0].sha256,files[1],originals[1].sha256,out],{cwd:temp,maxBuffer:128*1024,timeout:60000});}
   catch{throw Error('KNMI_NETCDF_PAIR_DECODE_FAILED');}
   const stat=fs.statSync(out);
   if(!stat.isFile()||stat.size<1||stat.size>128*1024)throw Error('KNMI_DECODER_OUTPUT_INVALID');
   return fs.readFileSync(out);
  }finally{fs.rmSync(temp,{recursive:true,force:true});}
 };
}

// Bounded single-cycle adapter for the existing local TEST_ONLY acquisition
// host. No timer, provider entitlement, Manager grant, publication or production
// activation. The trusted host supplies a private existing retention directory
// and an independent current acquisition-authority check. Do not use a display
// grant or the S2 grant here. A crashed lock is deliberately not stolen.
export async function runKnmiLocalForecastCycleV1(input:{
 binding:FieldWeatherRefreshBindingV1;retention_directory:string;
},ports:Pick<Parameters<typeof acquireNextKnmiFieldForecastV1>[1],'clock'|'assertCurrent'|'loadApiKey'|'fetcher'|'decodePair'>){
 const b=structuredClone(input.binding),dir=path.resolve(input.retention_directory);
 if(!validManagerPolygonV1(b.geometry)||digest({geometry:b.geometry,updated_ts_ms:b.updated_ts_ms})!==b.boundary_sha256||
 !fs.lstatSync(dir).isDirectory())throw Error('KNMI_LOCAL_BINDING_OR_RETENTION_INVALID');
 const bindingKey=digest({tenant_id:b.tenant_id,project_id:b.project_id,group_id:b.group_id,field_id:b.field_id,boundary_sha256:b.boundary_sha256,updated_ts_ms:b.updated_ts_ms});
 const lockPath=path.join(dir,'KNMI-CYCLE.LOCK'),statePath=path.join(dir,'KNMI-CURSOR-'+bindingKey+'.json');
 const read=(name:string,max:number):Buffer|null=>{
  let st:fs.Stats;try{st=fs.lstatSync(name);}catch(e){if((e as NodeJS.ErrnoException).code==='ENOENT')return null;throw e;}
  if(!st.isFile()||st.size<1||st.size>max)throw Error('KNMI_LOCAL_RETAINED_FILE_INVALID');
  const data=fs.readFileSync(name);if(data.length!==st.size)throw Error('KNMI_LOCAL_RETAINED_FILE_CHANGED');return data;
 };
 const replace=(name:string,data:Buffer)=>{
  const scratch=fs.mkdtempSync(path.join(dir,'.knmi-write-'));
  try{const f=path.join(scratch,'data'),fd=fs.openSync(f,'wx',0o600);
   try{fs.writeFileSync(fd,data);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
   fs.renameSync(f,name);
  }finally{fs.rmSync(scratch,{recursive:true,force:true});}
  if(!read(name,data.length)?.equals(data))throw Error('KNMI_LOCAL_WRITE_READBACK_MISMATCH');
 };
 const immutable=(name:string,data:Buffer)=>{
  const old=read(name,data.length);if(old!==null){if(!old.equals(data))throw Error('KNMI_LOCAL_IMMUTABLE_CONFLICT');return;}
  replace(name,data);
 };
 const originalPaths=(file:KnmiFileV1)=>{
  if(!/^uwcw-ha-det-nl-2km_\d{8}T\d{2}_(air-temperature-hagl|rainfall-accumulation-01h-gl)\.nc$/.test(file.filename))throw Error('KNMI_LOCAL_ORIGINAL_FILENAME');
  const f=path.join(dir,file.filename);return {f,manifest:f+'.sha256'};
 };
 const readOriginal=async(file:KnmiFileV1)=>{
  const {f,manifest}=originalPaths(file),raw=read(f,knmiMaxFileV1),hash=read(manifest,64);
  if(raw===null&&hash===null)return null;
  if(raw===null||hash===null||raw.length!==file.size||hash.toString('ascii')!==sha256(raw))throw Error('KNMI_LOCAL_ORIGINAL_INTEGRITY');
  return raw;
 };
 const retainOriginal=async(o:KnmiOriginalV1)=>{
  const {f,manifest}=originalPaths(o.file);
  if(sha256(o.raw)!==o.sha256||o.raw.length!==o.file.size)throw Error('KNMI_LOCAL_ORIGINAL_INTEGRITY');
  immutable(f,o.raw);immutable(manifest,Buffer.from(o.sha256,'ascii'));
 };
 type Cursor={binding_sha256:string;last_check_ms:number;last_issue_ms:number;source_sha256:string|null};
 const save=(c:Cursor)=>replace(statePath,Buffer.from(JSON.stringify(c)));
 await ports.assertCurrent();
 let fd:number;
 try{fd=fs.openSync(lockPath,'wx',0o600);}catch(e){if((e as NodeJS.ErrnoException).code==='EEXIST')throw Error('KNMI_LOCAL_CYCLE_BUSY_OR_RECOVERY_REQUIRED');throw e;}
 try{
  await ports.assertCurrent();const now=ports.clock(),old=read(statePath,4096);
  const c:Cursor=old?JSON.parse(old.toString('utf8')):{binding_sha256:bindingKey,last_check_ms:0,last_issue_ms:0,source_sha256:null};
  if(c.binding_sha256!==bindingKey||!Number.isSafeInteger(now)||!Number.isSafeInteger(c.last_check_ms)||!Number.isSafeInteger(c.last_issue_ms)||
   c.last_check_ms<0||c.last_issue_ms<0||c.last_issue_ms>c.last_check_ms||c.last_check_ms>now||
   (c.last_issue_ms===0?c.source_sha256!==null:typeof c.source_sha256!=='string'||!/^[a-f0-9]{64}$/.test(c.source_sha256)))throw Error('KNMI_LOCAL_CURSOR_INVALID');
  const candidatePath=(hash:string)=>path.join(dir,'KNMI-FIELD-'+bindingKey+'-'+hash+'.json');
  if(c.source_sha256!==null){
   const prior=read(candidatePath(c.source_sha256),128*1024);
   if(!prior||sha256(prior)!==c.source_sha256)throw Error('KNMI_LOCAL_CANDIDATE_INTEGRITY');
   // Check the last retained receipt at its original issue, not against today's
   // expiry. Expiry still applies at the existing display reader.
   const verified=readRetainedKnmiFieldForecastV1(prior,c.source_sha256,b,c.last_issue_ms);
   if(Date.parse(verified.provider_issue_time)!==c.last_issue_ms)throw Error('KNMI_LOCAL_CANDIDATE_ISSUE');
  }
  if(now-c.last_check_ms<knmiHourV1)return {status:'NOT_DUE' as const,checked_at_ms:null};
  // Persist the attempted check BEFORE provider I/O. A failure cannot reset
  // cadence on restart; partial originals fail closed, never silently redownload.
  await ports.assertCurrent();save({...c,last_check_ms:now});await ports.assertCurrent();
  const result=await acquireNextKnmiFieldForecastV1({binding:b,last_check_ms:c.last_check_ms,last_issue_ms:c.last_issue_ms},{...ports,readOriginal,retainOriginal});
  await ports.assertCurrent();
  if(result.status!=='NEW_RETAINED_PAIR_CANDIDATE')return result;
  const retained=candidatePath(result.sha256);
  immutable(retained,result.raw);await ports.assertCurrent();
  save({binding_sha256:bindingKey,last_check_ms:now,last_issue_ms:result.issue_ms,source_sha256:result.sha256});
  await ports.assertCurrent();
  return {...result,retained_candidate_path:retained};
 }finally{fs.closeSync(fd);fs.unlinkSync(lockPath);}
}
