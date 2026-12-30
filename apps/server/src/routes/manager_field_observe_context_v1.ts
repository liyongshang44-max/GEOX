// Only existing Manager identity and exact land scope. No writer, test-only
// promotion, or implicit scientific display approval.
import type {FastifyInstance} from 'fastify';
import type {Pool,PoolClient} from 'pg';
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1,type ManagerAuthorityV1} from '../auth/manager_authority_v1.js';
import type {StationWeatherContextV1} from '../services/awdb_station_observation_store_v1.js';
import type {KnmiHourlyArchiveV1} from '../domain/agronomy/knmi_station_hourly_history_v1.js';
import {bindKnmiDailyArchiveToFieldV1,type KnmiDailyArchiveV1} from '../services/knmi_historical_weather_display_v1.js';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {validManagerPolygonV1} from '../domain/field/manager_polygon_v1.js';
import {computeGeometryCentroidV1,validExactFieldWeatherGridV1,fieldWeatherDisplayDeadlineV1,readRetainedKnmiFieldForecastV1,type FieldWeatherSourceLeaseV1,type FieldWeatherGridV1,type WeatherLocationV1,type FieldWeatherRefreshBindingV1} from '../services/weather_provider_v1.js';
import {MetForecastCooldownV1} from '../services/met_weather_forecast_v1.js';
import {PostgresCustomerProductProjectionBuilderV1} from '../product_projection/customer/customer_product_projection_builder_v1.js';
import {assertFieldSummaryProjectionV1} from '../product_projection/customer/customer_product_projection_contracts_v1.js';
type Scope={tenant_id:string;project_id:string;group_id:string;field_id:string;season_id:string;zone_id:string};
type Display={scope:Scope;source_fact_ref:string;object_ref:string;object_hash:string;approval_ref:string;valid_until:string};
export type ManagerFieldObserveContextConfigV1={
 weatherGrid?:(location:WeatherLocationV1)=>Promise<FieldWeatherGridV1>;
 // Optional exact-field source composition. The existing manager grant is not a provider grant.
 boundWeatherGrid?:(binding:FieldWeatherRefreshBindingV1,authority:ManagerAuthorityV1)=>Promise<(FieldWeatherGridV1&{source_lease?:FieldWeatherSourceLeaseV1})|{kind:'KNMI_RETAINED';raw:Buffer;sha256:string;valid_until:string}>;
 stationWeather?:{scope:Scope;read:()=>Promise<StationWeatherContextV1>};
 knmiDailyArchive?:KnmiDailyArchiveV1;
 knmiHourlyArchive?:KnmiHourlyArchiveV1;
 // Trusted composition supplies existing independent exact display permission.
 // This route never issues it, and no resolver is bound by the local runner.
 resolveCurrentConditionDisplay?:(authority:ManagerAuthorityV1)=>Promise<Display|null>;
 stateReader?:Pick<PostgresCustomerProductProjectionBuilderV1,'buildFieldSummaryV1'>;
};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(v);
const landKeys=['tenant_id','project_id','group_id','field_id'] as const;
const sameLand=(s:Scope,a:ManagerAuthorityV1)=>!!s&&landKeys.every(k=>s[k]===a[k]);
const validDisplay=(d:Display|null,a:ManagerAuthorityV1):d is Display=>!!d&&sameLand(d.scope,a)&&id(d.scope.season_id)&&id(d.scope.zone_id)&&id(d.source_fact_ref)&&id(d.object_ref)&&/^sha256:[a-f0-9]{64}$/.test(d.object_hash)&&id(d.approval_ref)&&Number.isFinite(Date.parse(d.valid_until))&&Date.parse(d.valid_until)>Date.now()&&Date.parse(d.valid_until)<=Date.now()+60000;
const sameDisplay=(a:Display,b:Display)=>a.approval_ref===b.approval_ref&&a.source_fact_ref===b.source_fact_ref&&a.object_ref===b.object_ref&&a.object_hash===b.object_hash&&landKeys.every(k=>a.scope[k]===b.scope[k])&&a.scope.season_id===b.scope.season_id&&a.scope.zone_id===b.scope.zone_id;
const unavailable=(field_id:string,reason_code:string)=>({ok:true,field_id,status:'UNAVAILABLE',reason_code,action_authority:false});
function publicWeatherFailure(error:unknown){
 const code=error instanceof Error?error.message:'';
 switch(code){
  case 'FIELD_WEATHER_BOUNDARY_CHANGED':return 'WEATHER_BOUNDARY_CHANGED';
  case 'FIELD_WEATHER_SOURCE_NOT_BOUND':return 'WEATHER_SOURCE_NOT_BOUND_FOR_FIELD';
  case 'FIELD_WEATHER_SOURCE_DISABLED':return 'WEATHER_CONNECTION_NOT_ENABLED';
  case 'FIELD_WEATHER_SOURCE_REVOKED':
  case 'FIELD_WEATHER_SOURCE_CHANGED':return 'WEATHER_SOURCE_UNAVAILABLE_OR_CHANGED';
  case 'FIELD_WEATHER_SOURCE_APPROVAL_EXPIRED':return 'WEATHER_SOURCE_APPROVAL_EXPIRED';
  case 'FIELD_WEATHER_SOURCE_BOUNDARY_BINDING_CHANGED':return 'WEATHER_SOURCE_BOUNDARY_BINDING_CHANGED';
  case 'FIELD_WEATHER_SOURCE_REGION_NOT_APPLICABLE':return 'WEATHER_SOURCE_REGION_NOT_APPLICABLE';
  case 'FIELD_WEATHER_LICENSED_API_KEY_REQUIRED':
  case 'FIELD_WEATHER_MET_TERMS_REQUIRED':
  case 'FIELD_WEATHER_MET_CONTACT_REQUIRED':return 'WEATHER_CONNECTION_CREDENTIAL_REQUIRED';
  case 'KNMI_RETAINED_SOURCE_REQUIRED':
  case 'KNMI_RETAINED_SOURCE_SIZE':
  case 'KNMI_RETAINED_SOURCE_DIGEST':return 'WEATHER_RETAINED_SOURCE_UNAVAILABLE';
  case 'FIELD_WEATHER_REFRESH_EXPIRED':
  case 'FIELD_WEATHER_REFRESH_WINDOW_CHANGED':return 'WEATHER_WINDOW_EXPIRED';
  case 'FIELD_WEATHER_REFRESH_COOLDOWN':return 'WEATHER_REFRESH_WAIT';
  case 'FIELD_WEATHER_PROVIDER_UNAVAILABLE':
  case 'FIELD_WEATHER_MET_CADENCE_REQUIRED':return 'WEATHER_SERVICE_TEMPORARILY_UNAVAILABLE';
  case 'FIELD_WEATHER_PROVIDER_CONTRACT':
  case 'FIELD_WEATHER_TIME_INVALID':
  case 'FIELD_WEATHER_WINDOW_INCOMPLETE':return 'WEATHER_DATA_INCOMPLETE';
  default:return 'WEATHER_PROVIDER_UNAVAILABLE_OR_INCOMPLETE';
 }
}
// Caller may already own the same-plan read/capture transaction. Reuse
// its reader instead of opening a nested pool lease while holding a writer.
export async function fieldWeatherLocationFromReaderV1(c:Pick<PoolClient,'query'>,a:ManagerAuthorityV1,field_id:string){
 const rows=(await c.query('SELECT p.polygon_geojson_json,p.updated_ts_ms FROM public.field_index_v1 f JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4',[a.tenant_id,a.project_id,a.group_id,field_id])).rows;
 let geometry=rows.length===1?rows[0].polygon_geojson_json:null;
 if(typeof geometry==='string')geometry=JSON.parse(geometry);
 const location=validManagerPolygonV1(geometry)?computeGeometryCentroidV1(geometry):null;
 const version=String(rows[0]?.updated_ts_ms??'');
 const binding=location&&/^\d+$/.test(version)?{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id,geometry,updated_ts_ms:version,boundary_sha256:digest({geometry,updated_ts_ms:version})}:null;
 return {location,binding};
}
export async function locationFor(pool:Pool,a:ManagerAuthorityV1,field_id:string){
 let c:PoolClient|undefined;
 try{
  c=await pool.connect();await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await c.query("SET LOCAL statement_timeout='5s'");
  const result=await fieldWeatherLocationFromReaderV1(c,a,field_id);
  await c.query('COMMIT');return result;
 }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c?.release();}
}
export function registerManagerFieldObserveContextV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1,config:ManagerFieldObserveContextConfigV1={}){
 for(const kind of ['weather-context','current-condition'] as const)app.get('/api/v1/manager/fields/:field_id/'+kind,async(req,reply)=>{
  reply.header('cache-control','no-store');
  const field_id=(req.params as {field_id:string}).field_id;
  if(!id(field_id)||Object.keys((req.query as object)??{}).length)return reply.code(400).send({ok:false,error:'MANAGER_FIELD_CONTEXT_REQUEST_INVALID'});
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
  if(!token)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  try{
   const a=await authority.authorize(token,field_id,'READ_FIELD_GEOMETRY');
   const current=()=>authority.assertCurrent(a,field_id,'READ_FIELD_GEOMETRY');current();
   if(kind==='weather-context'){
    if(config.stationWeather){
     if(!sameLand(config.stationWeather.scope,a))return reply.send(unavailable(field_id,'WEATHER_SOURCE_NOT_BOUND_FOR_FIELD'));
     const exists=await pool.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',[a.tenant_id,a.project_id,a.group_id,field_id]);current();
     if(exists.rows.length!==1)return reply.send(unavailable(field_id,'STATION_CONTEXT_NOT_BOUND'));
     const weather=await config.stationWeather.read();current();
     if(weather.source!=='USDA_AWDB_STATION_HOURLY'||weather.semantics!=='STATION_REPORTED_HOURLY_VALUE_NOT_FIELD_MEASUREMENT')throw Error('STATION_WEATHER_CONTEXT_MISMATCH');
     return reply.send({ok:true,field_id,status:'AVAILABLE',action_authority:false,weather});
    }
    if(!config.boundWeatherGrid&&!config.weatherGrid&&!config.knmiDailyArchive&&!config.knmiHourlyArchive)return reply.send(unavailable(field_id,'WEATHER_SOURCE_NOT_BOUND'));
    const {location,binding}=await locationFor(pool,a,field_id);current();
    if(!location)return reply.send(unavailable(field_id,'FIELD_GEOMETRY_REQUIRED'));
    if(!config.boundWeatherGrid&&!config.weatherGrid&&config.knmiHourlyArchive){
     try{const weather=bindKnmiDailyArchiveToFieldV1(config.knmiHourlyArchive,location);current();return reply.send({ok:true,field_id,status:'AVAILABLE',action_authority:false,weather});}catch(e){if(e instanceof ManagerAuthorityErrorV1)throw e;current();return reply.send(unavailable(field_id,'KNMI_STATION_HISTORY_UNAVAILABLE'));}
    }
    if(!config.boundWeatherGrid&&!config.weatherGrid&&config.knmiDailyArchive){
     try{const weather=bindKnmiDailyArchiveToFieldV1(config.knmiDailyArchive,location);current();return reply.send({ok:true,field_id,status:'AVAILABLE',action_authority:false,weather});}catch(e){if(e instanceof ManagerAuthorityErrorV1)throw e;current();return reply.send(unavailable(field_id,'KNMI_STATION_HISTORY_UNAVAILABLE'));}
    }
    let weather:Awaited<ReturnType<NonNullable<ManagerFieldObserveContextConfigV1['boundWeatherGrid']>>>;
    if(config.boundWeatherGrid&&!binding)return reply.send(unavailable(field_id,'FIELD_BOUNDARY_VERSION_REQUIRED'));
    try{weather=config.boundWeatherGrid?await config.boundWeatherGrid(binding!,a):await config.weatherGrid!(location);}catch(error){
     current();
     if(error instanceof MetForecastCooldownV1&&config.boundWeatherGrid&&binding){
      const next=await authority.authorize(token,field_id,'READ_FIELD_GEOMETRY');authority.assertCurrent(next,field_id,'READ_FIELD_GEOMETRY');
      if(!landKeys.every(k=>next[k]===a[k])||next.actor_id!==a.actor_id||next.credential_ref!==a.credential_ref||next.grant_source_ref.version!==a.grant_source_ref.version)return reply.send(unavailable(field_id,'WEATHER_DISPLAY_SCOPE_CHANGED'));
      const after=await locationFor(pool,next,field_id);current();
      if(after.binding?.boundary_sha256!==binding.boundary_sha256)return reply.send(unavailable(field_id,'WEATHER_BOUNDARY_CHANGED'));
      const last=error.lastForecast,rt=Date.parse(last?.retrieved_at??''),pt=Date.parse(last?.provider_updated_at??''),et=Date.parse(last?.display_expires_at??'');
      const last_forecast=last?.source==='MET_NORWAY_LOCATION_FORECAST_GRID'&&[rt,pt,et].every(Number.isFinite)&&pt<=rt&&rt<et&&et<=Date.now()?{source:last.source,retrieved_at:last.retrieved_at,provider_updated_at:last.provider_updated_at,display_expires_at:last.display_expires_at}:null;
      return reply.send({...unavailable(field_id,'WEATHER_REFRESH_WAIT'),...(last_forecast?{last_forecast,saved_boundary:{version:binding.updated_ts_ms,sha256:binding.boundary_sha256}}:{})});
     }
     return reply.send(unavailable(field_id,publicWeatherFailure(error)));
    }
    let fieldUntil=a.valid_until_ms;
    if(config.boundWeatherGrid){const next=await authority.authorize(token,field_id,'READ_FIELD_GEOMETRY');authority.assertCurrent(next,field_id,'READ_FIELD_GEOMETRY');if(!landKeys.every(k=>next[k]===a[k])||next.actor_id!==a.actor_id||next.credential_ref!==a.credential_ref||next.grant_source_ref.version!==a.grant_source_ref.version)return reply.send(unavailable(field_id,'WEATHER_DISPLAY_SCOPE_CHANGED'));fieldUntil=Math.min(fieldUntil,next.valid_until_ms);const after=await locationFor(pool,next,field_id);if(after.binding?.boundary_sha256!==binding!.boundary_sha256)return reply.send(unavailable(field_id,'WEATHER_BOUNDARY_CHANGED'));}
    current();
    if('kind' in weather&&weather.kind==='KNMI_RETAINED'){
     if(!binding||!Number.isFinite(Date.parse(weather.valid_until))||Date.parse(weather.valid_until)<=Date.now())return reply.send(unavailable(field_id,'KNMI_RETAINED_SOURCE_EXPIRED'));
     try{const retained=readRetainedKnmiFieldForecastV1(weather.raw,weather.sha256,binding,Date.now());current();const expiry=Math.min(fieldUntil,Date.parse(weather.valid_until));if(expiry<=Date.now())return reply.send(unavailable(field_id,'KNMI_RETAINED_SOURCE_EXPIRED'));return reply.send({ok:true,field_id,status:'AVAILABLE',action_authority:false,display_valid_until:new Date(expiry).toISOString(),weather:retained});}catch(e){if(e instanceof ManagerAuthorityErrorV1)throw e;return reply.send(unavailable(field_id,'KNMI_RETAINED_SOURCE_INVALID_OR_EXPIRED'));}
    }
    if(!('source' in weather)||!validExactFieldWeatherGridV1(weather,location)||weather.source==='MET_NORWAY_LOCATION_FORECAST_GRID'&&(!config.boundWeatherGrid||!weather.source_lease))throw Error('WEATHER_FIELD_BINDING_MISMATCH');
    const savedBoundary=config.boundWeatherGrid&&binding?{version:binding.updated_ts_ms,sha256:binding.boundary_sha256}:undefined;
    if(!config.boundWeatherGrid)return reply.send({ok:true,field_id,status:'AVAILABLE',action_authority:false,weather});
    const {source_lease,...grid}=weather;
    const deadline=fieldWeatherDisplayDeadlineV1(grid,fieldUntil,source_lease);
    if(deadline===null)return reply.send(unavailable(field_id,'WEATHER_WINDOW_EXPIRED'));
    return reply.send({ok:true,field_id,status:'AVAILABLE',action_authority:false,display_valid_until:new Date(deadline).toISOString(),saved_boundary:savedBoundary,weather:grid});
   }
   const resolver=config.resolveCurrentConditionDisplay;
   if(!resolver)return reply.send(unavailable(field_id,'MCFT_CURRENT_DISPLAY_SOURCE_NOT_BOUND'));
   const g=structuredClone(await resolver(a));current();
   if(!validDisplay(g,a))return reply.send(unavailable(field_id,'MCFT_CURRENT_DISPLAY_NOT_ESTABLISHED'));
   const reader=config.stateReader??new PostgresCustomerProductProjectionBuilderV1(pool);
   const p=await reader.buildFieldSummaryV1({tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,allowed_field_ids:[field_id],can_preview_all_fields:false},field_id);current();assertFieldSummaryProjectionV1(p);
   if(p.field_ref!==field_id||!landKeys.every(k=>p.envelope.subject_scope[k]===a[k]))throw Error('CURRENT_CONDITION_FIELD_MISMATCH');
   if(p.current_condition.status!=='AVAILABLE'||!p.current_condition.root_zone_water)return reply.send(unavailable(field_id,'MCFT_CURRENT_STATE_NOT_AVAILABLE'));
   const s=p.envelope.subject_scope,c=p.current_condition,ref=p.envelope.source_authority_refs.find(x=>x.ref_key===c.source_ref_key),digest=p.envelope.source_content_digests.find(x=>x.source_ref_key===c.source_ref_key&&x.digest_kind==='MCFT_DETERMINISM_HASH');
   if(s.season_id!==g.scope.season_id||s.zone_id!==g.scope.zone_id||!ref||ref.authority_domain!=='MCFT'||ref.source_fact_ref!==g.source_fact_ref||ref.exact_ref!==g.object_ref||digest?.digest!==g.object_hash)throw Error('CURRENT_CONDITION_EXACT_SOURCE_MISMATCH');
   const latest=await resolver(a);current();
   if(!validDisplay(g,a)||!validDisplay(latest,a)||!sameDisplay(g,latest))return reply.send(unavailable(field_id,'MCFT_CURRENT_DISPLAY_EXPIRED'));
   return reply.send({ok:true,field_id,status:'AVAILABLE',action_authority:false,condition:c,source:{season_id:s.season_id,zone_id:s.zone_id,object_ref:g.object_ref,source_fact_ref:g.source_fact_ref,approval_ref:g.approval_ref,object_hash:g.object_hash,valid_until:new Date(Math.min(Date.parse(g.valid_until),Date.parse(latest.valid_until),a.valid_until_ms)).toISOString()},freshness:'NOT_ESTABLISHED'});
  }catch(e){if(e instanceof ManagerAuthorityErrorV1)return reply.code(e.status).send({ok:false,error:e.message});req.log.error({kind},'manager field observe context unavailable');return reply.code(503).send({ok:false,error:'MANAGER_FIELD_CONTEXT_UNAVAILABLE'});}
 });
}
