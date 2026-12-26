import {historicalCropComparisonExampleV1} from "../domain/crop/crop_planning_v1.js";
// Read existing indexes only. Recorded assertions are not qualified current state,
// asset enrollment, alert clearance or evidence of execution.
import type {FastifyInstance} from 'fastify';
import type {Pool,PoolClient} from 'pg';
import {ManagerAuthorityErrorV1,type ManagerAuthorityV1,type ManagerAuthorizerV1} from '../auth/manager_authority_v1.js';
import {sha256,digest} from '../domain/field/soil_csv_p2_v1.js';
import {validManagerPolygonV1} from '../domain/field/manager_polygon_v1.js';
import type {FieldRegionHintV1} from '../services/field_region_hint_v1.js';
import type {SoilGridsPublicReferenceV1} from '../services/soilgrids_public_reference_v1.js';
import type {RetainedS2FieldReferenceV1} from '../services/retained_s2_field_reference_v1.js';
import type {RetainedKnmiStationReferenceV1} from '../domain/agronomy/knmi_station_history_v1.js';
import {bindBroPublicSoilReferenceV1,type BroPublicSoilReferenceV1} from '../services/bro_public_soil_reference_v1.js';
import {bindPdokHistoricalCropReferenceV1,type PdokHistoricalCropBindingV1} from '../services/pdok_historical_crop_reference_v1.js';
import {readFopExecutionEvidenceV1} from '../product_projection/customer/fop_execution_evidence_read_v1.js';
import type {FopReadSourcesV0} from '../product_projection/customer/irrigation_outcome_case_v1.js';
const kinds=['crop','devices','plans'] as const;
type Kind=typeof kinds[number];
const keys=['tenant_id','project_id','group_id','field_id'] as const;
type Scope=Record<typeof keys[number],string>;
type Display={scope:Scope;actor_id:string;credential_ref:string;kind:Kind;approval_ref:string;valid_until:string};
export type ManagerRecordedFieldContextConfigV1={
 // Reuse approved source composition; no default grant and no policy writer.
 resolveDisplay:(authority:ManagerAuthorityV1,kind:Kind)=>Promise<Display|null>;
 publicHistoricalCrop?:PdokHistoricalCropBindingV1;
 publicSoilReference?:BroPublicSoilReferenceV1;
 // Only trusted runtime composition; no browser coordinates, automatic grant
 // or inference that regional routing qualifies an ADR/MCFT science source.
 resolveRegionHint?:(geometry:unknown)=>FieldRegionHintV1|null;
 resolvePublicSoilReference?:(a:ManagerAuthorityV1,b:Scope&{geometry:unknown;updated_ts_ms:string;boundary_sha256:string},region:FieldRegionHintV1)=>Promise<(BroPublicSoilReferenceV1&{source_display_valid_until:string})|null>;
 resolvePublicSoilGridReference?:(a:ManagerAuthorityV1,b:Scope&{geometry:unknown;updated_ts_ms:string;boundary_sha256:string})=>Promise<(SoilGridsPublicReferenceV1&{source_display_valid_until:string})|null>;
 publicStationHistory?:{scope:Scope;archive:RetainedKnmiStationReferenceV1};
 // Explicit test example composition, separate from the station archive.
 historicalCropComparisonExample?:{scope:Scope;example_id:string};
 // Trusted local source-use/display selection, not inferred from land permission.
 resolveS2Reference?:(authority:ManagerAuthorityV1)=>Promise<(RetainedS2FieldReferenceV1&{source_display_valid_until?:string;source_selection_sha256?:string})|null>;
 // Optional trusted existing Case reader, not a grant issuer. It must perform current
 // authenticated Case READ and return exact source records, never test-only input.
 resolveExecutionCase?:(input:{authority:ManagerAuthorityV1;credential:string;plan_ref:string;index_source_fact_ref:string;task_ref:string|null})=>Promise<FopReadSourcesV0|null>;
};
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const valid=(g:Display|null,a:ManagerAuthorityV1,k:Kind):g is Display=>!!g&&!!g.scope&&keys.every(x=>g.scope[x]===a[x])&&g.actor_id===a.actor_id&&g.credential_ref===a.credential_ref&&g.kind===k&&id(g.approval_ref)&&Number.isFinite(Date.parse(g.valid_until))&&Date.parse(g.valid_until)>Date.now()&&Date.parse(g.valid_until)<=Date.now()+60000;
const queries:Record<Kind,string>={
 crop:'SELECT season_id,status,crop_code,variety_code,crop_stage,planting_date,source,updated_at FROM public.crop_context_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 ORDER BY season_id LIMIT 101',
 devices:`SELECT d.device_id,d.status,d.last_heartbeat_ts_ms,d.last_telemetry_ts_ms,d.updated_ts_ms FROM public.device_status_index_v1 d WHERE d.tenant_id=$1 AND d.project_id=$2 AND d.group_id=$3 AND d.field_id=$4 AND EXISTS (SELECT 1 FROM public.device_binding_index_v1 b WHERE b.tenant_id=d.tenant_id AND b.device_id=d.device_id AND b.field_id=d.field_id) AND NOT EXISTS (SELECT 1 FROM public.device_binding_index_v1 b WHERE b.tenant_id=d.tenant_id AND b.device_id=d.device_id AND b.field_id IS DISTINCT FROM d.field_id) AND NOT EXISTS (SELECT 1 FROM public.field_index_v1 f WHERE f.tenant_id=d.tenant_id AND f.field_id=d.field_id AND (f.project_id IS DISTINCT FROM d.project_id OR f.group_id IS DISTINCT FROM d.group_id)) ORDER BY d.device_id LIMIT 101`,
 plans:'SELECT operation_plan_id,status,season_id,program_id,act_task_id,receipt_fact_id,source_fact_id,updated_ts FROM public.operation_plan_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 ORDER BY updated_ts DESC,operation_plan_id LIMIT 101'
};
const unavailable=(reason_code:string)=>({status:'UNAVAILABLE' as const,reason_code,records:[],more:false,valid_until:null});
const text=(v:unknown)=>v==null?null:typeof v==='string'&&v.length<=256&&v.trim()===v&&!/[\x00-\x1f]/.test(v)?v:(()=>{throw Error('RECORD_TEXT_INVALID')})();
const timestamp=(v:unknown)=>{if(v==null)return null;const n=Number(v);if(!Number.isSafeInteger(n)||n<0||n>8640000000000000)throw Error('RECORD_TIME_INVALID');return new Date(n).toISOString();};
const iso=(v:unknown)=>{if(v==null)return null;const n=Date.parse(String(v));if(!Number.isFinite(n))throw Error('RECORD_TIME_INVALID');return new Date(n).toISOString();};
function project(k:Kind,r:Record<string,unknown>){
 if(k==='crop'){if(!id(r.season_id))throw Error('CROP_SEASON_INVALID');return {record_ref:r.season_id,status:text(r.status),crop_code:text(r.crop_code),variety_code:text(r.variety_code),recorded_stage:text(r.crop_stage),planting_date:iso(r.planting_date),source:text(r.source),updated_at:iso(r.updated_at)};}
 if(k==='devices'){if(!id(r.device_id))throw Error('DEVICE_ID_INVALID');return {record_ref:r.device_id,status:text(r.status),last_heartbeat_at:timestamp(r.last_heartbeat_ts_ms),last_telemetry_at:timestamp(r.last_telemetry_ts_ms),updated_at:timestamp(r.updated_ts_ms)};}
 if(!id(r.operation_plan_id))throw Error('PLAN_ID_INVALID');return {record_ref:r.operation_plan_id,status:text(r.status),season_id:text(r.season_id),program_id:text(r.program_id),act_task_ref:text(r.act_task_id),receipt_fact_ref:text(r.receipt_fact_id),source_fact_ref:text(r.source_fact_id),updated_at:timestamp(r.updated_ts)};
}
// Shared original retained reader for both the field display and the exact
// same-plan Basis trace. No collection, writer or additional display grant.
export async function readExactManagerRetainedS2V1(pool:Pool,authority:ManagerAuthorizerV1,resolver:ManagerRecordedFieldContextConfigV1['resolveS2Reference'],a:ManagerAuthorityV1,token:string){
 const field_id=a.field_id;
 if(!resolver||!field_id||a.action!=='READ_FIELD_GEOMETRY')return null;
 const current=()=>authority.assertCurrent(a,field_id,'READ_FIELD_GEOMETRY');
 const loadBoundary=async()=>{
  const {rows}=await pool.query('SELECT p.polygon_geojson_json,p.updated_ts_ms FROM public.field_index_v1 f JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4',keys.map(k=>a[k]));
  return rows.length===1?rows[0]:null;
 };
 try{
  current();const data=await resolver(a);current();
  if(!data||!keys.every(k=>data.scope[k]===a[k])||data.test_only!==true||data.action_authority!==false||data.field_measurement!==false||data.scientific_qualification!=='NOT_ESTABLISHED')return null;
  if(data.source_selection_sha256!==undefined&&!/^[a-f0-9]{64}$/.test(data.source_selection_sha256))return null;
  const v=await loadBoundary();current();if(!v)return null;
  const geometry=typeof v.polygon_geojson_json==='string'?JSON.parse(v.polygon_geojson_json):v.polygon_geojson_json,version=String(v.updated_ts_ms);
  if(!validManagerPolygonV1(geometry)||version!==data.boundary_version||digest({geometry,updated_ts_ms:version})!==data.boundary_sha256)return null;
  const ring=geometry.coordinates[0] as number[][],xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]);
  if(JSON.stringify(data.grid.bbox)!==JSON.stringify([Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]))return null;
  const next=await authority.authorize(token,field_id,'READ_FIELD_GEOMETRY');current();authority.assertCurrent(next,field_id,'READ_FIELD_GEOMETRY');
  if(!keys.every(k=>a[k]===next[k])||a.actor_id!==next.actor_id||a.credential_ref!==next.credential_ref||a.mapping_version!==next.mapping_version)return null;
  const again=await resolver(next);current();if(!again||JSON.stringify(again)!==JSON.stringify(data))return null;
  const final=await loadBoundary();current();if(!final||String(final.updated_ts_ms)!==version)return null;
  const after=typeof final.polygon_geojson_json==='string'?JSON.parse(final.polygon_geojson_json):final.polygon_geojson_json;
  if(digest({geometry:after,updated_ts_ms:version})!==data.boundary_sha256)return null;
  const {source_display_valid_until,...reference}=data;
  const deadline=Math.min(a.valid_until_ms,next.valid_until_ms,data.sync?Date.parse(data.sync.display_valid_until):Infinity,source_display_valid_until===undefined?Infinity:Date.parse(source_display_valid_until));
  if(!Number.isFinite(deadline)||deadline<=Date.now())return null;
  return {...reference,geometry_sha256:sha256(JSON.stringify({type:geometry.type,coordinates:geometry.coordinates})),valid_until:new Date(deadline).toISOString()};
 }catch(e){if(e instanceof ManagerAuthorityErrorV1)throw e;current();return null;}
}
export function registerManagerRecordedFieldContextV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1,config?:ManagerRecordedFieldContextConfigV1){
 app.get('/api/v1/manager/fields/:field_id/recorded-context',async(req,reply)=>{
  reply.header('cache-control','no-store');
  const field_id=(req.params as {field_id:string}).field_id;
  if(!id(field_id)||Object.keys((req.query as object)??{}).length)return reply.code(400).send({ok:false,error:'RECORDED_CONTEXT_REQUEST_INVALID'});
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
  if(!token)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  try{
   const a=await authority.authorize(token,field_id,'READ_FIELD_GEOMETRY'),current=()=>authority.assertCurrent(a,field_id,'READ_FIELD_GEOMETRY');current();
   const read=async(k:Kind)=>{
    if(!config)return unavailable('DISPLAY_SOURCE_NOT_BOUND');
    let c:PoolClient|undefined;
    try{
     const g=structuredClone(await config.resolveDisplay(a,k));current();
     if(!valid(g,a,k))return unavailable('DISPLAY_NOT_ESTABLISHED');
     c=await pool.connect();await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await c.query("SET LOCAL statement_timeout='5s'");
     const rows=(await c.query(queries[k],keys.map(x=>a[x]))).rows;
     const records=rows.slice(0,100).map(row=>project(k,row));
     if(new Set(records.map(x=>x.record_ref)).size!==records.length)throw Error('AMBIGUOUS_RECORD');
     await c.query('COMMIT');current();
     const latest=await config.resolveDisplay(a,k);current();
     if(!valid(g,a,k)||!valid(latest,a,k)||g.approval_ref!==latest.approval_ref)return unavailable('DISPLAY_EXPIRED');
     return {status:'RECORDED' as const,reason_code:records.length?'RECORDED_INDEX_ONLY':'NO_MATCHING_RECORDS_IN_APPROVED_INDEX',records,more:rows.length>100,valid_until:new Date(Math.min(Date.parse(g.valid_until),Date.parse(latest.valid_until),a.valid_until_ms)).toISOString()};
    }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});if(e instanceof ManagerAuthorityErrorV1)throw e;current();return unavailable('SOURCE_READ_UNAVAILABLE');}finally{c?.release();}
   };
   const crop=await read('crop'),devices=await read('devices'),plans=await read('plans');current();
   const fresh=<T extends {valid_until:string|null}>(x:T)=>x.valid_until&&Date.parse(x.valid_until)<=Date.now()?unavailable('DISPLAY_EXPIRED'):x;
   type Execution=Awaited<ReturnType<typeof readFopExecutionEvidenceV1>>&{index_source_fact_ref:string;program_binding?:{program_id:string;season_id:string}};
   const programReadable=async()=>{
    try{
     const p=await authority.authorize(token,field_id,'READ_FIELD_PROGRAM');
     authority.assertCurrent(p,field_id,'READ_FIELD_PROGRAM');
     return keys.every(k=>a[k]===p[k])&&a.actor_id===p.actor_id&&a.credential_ref===p.credential_ref&&a.mapping_version===p.mapping_version?p:null;
    }catch(e){if(e instanceof ManagerAuthorityErrorV1&&e.status===403)return null;throw e;}
   };
   const readExecution=async()=>{
    if(!config?.resolveExecutionCase||plans.status!=='RECORDED'||!plans.valid_until||Date.parse(plans.valid_until)<=Date.now())return null;
    const g=structuredClone(await config.resolveDisplay(a,'plans'));current();if(!valid(g,a,'plans'))return null;
    const programGrant=await programReadable();
    const records:Execution[]=[],deadline=Math.min(Date.parse(plans.valid_until),Date.parse(g.valid_until),a.valid_until_ms);
    // Bounded to the first ten existing authorized plan records; never discover by field/time.
    const candidates=plans.records.slice(0,10);
    for(const plan of candidates){
     if(Date.now()>=deadline) return null;
     if(!('act_task_ref' in plan)||!id(plan.record_ref)||!id(plan.source_fact_ref)||!(plan.act_task_ref===null||id(plan.act_task_ref)))continue;
     const request={authority:a,credential:token,plan_ref:plan.record_ref,index_source_fact_ref:plan.source_fact_ref,task_ref:plan.act_task_ref};
     try{
      const input=structuredClone(await config.resolveExecutionCase(request));current();
      if(!input||!keys.every(k=>input.scope?.[k]===a[k]&&input.case_record?.scope?.[k]===a[k]))continue;
      const matches=input.link_candidates.filter(x=>x.operation_plan_id===plan.record_ref);
      // source_fact_id is a mutable index head. The Case source must pin an
      // immutable operation_plan_v1 fact; a receipt/transition head isn't it.
      if(matches.length!==1||!id(matches[0].operation_plan_fact_id))continue;
      const immutable=input.facts.filter(x=>x.fact_id===matches[0].operation_plan_fact_id&&x.type==='operation_plan_v1');
      if(immutable.length!==1)continue;
      const result=await readFopExecutionEvidenceV1(pool,input,new Date().toISOString());current();
      if(result.plan_ref!==plan.record_ref||result.plan_fact_ref!==matches[0].operation_plan_fact_id||result.task_ref!==plan.act_task_ref||result.receipt_ref!==plan.receipt_fact_ref)continue;
      const latest=await config.resolveExecutionCase(request);current();
      // Any source drift during I/O must fail closed, including revocation or changed Case.
      if(!latest||JSON.stringify(latest)!==JSON.stringify(input))continue;
      const binding=immutable[0].payload;
      const p=plan.program_id,season=plan.season_id;
      const program_binding=id(p)&&id(season)&&binding.program_id===p&&binding.season_id===season&&programGrant?{program_id:p,season_id:season}:undefined;
      records.push({...result,index_source_fact_ref:plan.source_fact_ref,...(program_binding?{program_binding}:{})});
     }catch(e){if(e instanceof ManagerAuthorityErrorV1)throw e;current();}
    }
    const latest=await config.resolveDisplay(a,'plans');current();
    if(!valid(g,a,'plans')||!valid(latest,a,'plans')||g.approval_ref!==latest.approval_ref||Date.now()>=deadline)return null;
    // Recheck the same scoped index after reads so a replaced task or receipt
    // cannot be shown next to a new head. No wider field or time discovery.
    let c:PoolClient|undefined,unchanged:Execution[];
    if(!records.length)return null;
    try{
     c=await pool.connect();
     await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await c.query("SET LOCAL statement_timeout='5s'");
     const scoped=(await c.query(queries.plans,keys.map(k=>a[k]))).rows.slice(0,100).map(row=>project('plans',row));
     unchanged=records.filter(x=>scoped.some(p=>'act_task_ref' in p&&p.record_ref===x.plan_ref&&p.source_fact_ref===x.index_source_fact_ref&&p.act_task_ref===x.task_ref&&p.receipt_fact_ref===x.receipt_ref&&(!x.program_binding||(p.program_id===x.program_binding.program_id&&p.season_id===x.program_binding.season_id))));
     await c.query('COMMIT');
    }catch{if(c)await c.query('ROLLBACK').catch(()=>{});current();return null;}finally{c?.release();}
    current();
    let until=Math.min(deadline,Date.parse(latest.valid_until));
    if(unchanged.some(r=>r.program_binding)){
     const next=await programReadable();
     const r=programGrant?.grant_source_ref,r2=next?.grant_source_ref;
     if(!programGrant||!next||!r||!r2||r.issuer!==r2.issuer||r.id!==r2.id||r.version!==r2.version||
        Math.min(programGrant.valid_until_ms,next.valid_until_ms)<=Date.now())
      unchanged=unchanged.map(({program_binding:_omit,...row})=>row);
     else until=Math.min(until,programGrant.valid_until_ms,next.valid_until_ms);
    }
    current();
    if(Date.now()>=until)return null;
    return unchanged.length?{records:unchanged,more:plans.more||plans.records.length>10,valid_until:new Date(until).toISOString()}:null;
   };
   const execution=await readExecution();current();
   // Public source is independent of private crop-context authority, and only
   // displayed for the current manager's exact recorded polygon and scope.
   const publicCrop=async()=>{
    const binding=config?.publicHistoricalCrop;
    const stationBinding=config?.publicStationHistory;
    const cropScoped=!!binding&&keys.every(k=>binding.scope[k]===a[k]);
    const stationsScoped=!!stationBinding&&keys.every(k=>stationBinding.scope[k]===a[k]);
    if(!cropScoped&&!stationsScoped)return null;
    let c:PoolClient|undefined;
    try{
     c=await pool.connect();await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await c.query("SET LOCAL statement_timeout='5s'");
     const rows=(await c.query('SELECT p.polygon_geojson_json FROM public.field_index_v1 f JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4',keys.map(k=>a[k]))).rows;
     let geometry=rows.length===1?rows[0].polygon_geojson_json:null;
     if(typeof geometry==='string')geometry=JSON.parse(geometry);
     const data=cropScoped&&binding?bindPdokHistoricalCropReferenceV1(binding,{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id},geometry):null;
     const stationData=stationsScoped&&stationBinding&&geometry?.type==='Polygon'&&sha256(JSON.stringify({type:geometry.type,coordinates:geometry.coordinates}))===stationBinding.archive.geometry_sha256?stationBinding.archive:null;
     await c.query('COMMIT');current();
     if(!data&&!stationData)return null;
     const valid_until=new Date(a.valid_until_ms).toISOString();
     const soil=data&&config?.publicSoilReference?bindBroPublicSoilReferenceV1(config.publicSoilReference,geometry):null;
     return {crop:data?{...data,valid_until}:null,soil:soil?{...soil,valid_until}:null,stations:stationData?{...stationData,valid_until}:null};
    }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});if(e instanceof ManagerAuthorityErrorV1)throw e;current();return null;}finally{c?.release();}
   };
   const historical=await publicCrop();current();
   const exampleBinding=config?.historicalCropComparisonExample;
   // The original historical source must be currently visible in this exact
   // test scope. Its presence alone never enables an economics example.
   const example=exampleBinding&&historical?.stations&&keys.every(k=>exampleBinding.scope[k]===a[k])
     ?historicalCropComparisonExampleV1(exampleBinding.example_id):null;
   const exampleGrant=example?await programReadable():null;
   const historicalExample=example&&exampleGrant&&historical?.stations?{...example,field_id,geometry_sha256:historical.stations.geometry_sha256,
    valid_until:new Date(Math.min(a.valid_until_ms,exampleGrant.valid_until_ms,Date.parse(historical.stations.valid_until))).toISOString()}:null;
   current();
   if(exampleGrant)authority.assertCurrent(exampleGrant,field_id,'READ_FIELD_PROGRAM');

   const environment=async()=>{
    if(!config?.resolveRegionHint)return null;
    const binding=async()=>{
     const rows=(await pool.query('SELECT p.polygon_geojson_json,p.updated_ts_ms FROM public.field_index_v1 f JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4',keys.map(k=>a[k]))).rows;
     if(rows.length!==1)return null;
     const row=rows[0],geometry=typeof row.polygon_geojson_json==='string'?JSON.parse(row.polygon_geojson_json):row.polygon_geojson_json,updated_ts_ms=String(row.updated_ts_ms);
     if(!validManagerPolygonV1(geometry)||!/^\d+$/.test(updated_ts_ms))return null;
     return {tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id,geometry,updated_ts_ms,boundary_sha256:digest({geometry,updated_ts_ms})};
    };
    try{
     const b=await binding();current();if(!b)return null;
     const hint=config.resolveRegionHint(b.geometry);
     if(hint&&(hint.action_authority!==false||hint.scientific_qualification!=='NOT_ESTABLISHED'))return null;
     const data=hint?.country_code==='NL'&&config.resolvePublicSoilReference?await config.resolvePublicSoilReference(a,b,hint):null;
     const grid=config.resolvePublicSoilGridReference?await config.resolvePublicSoilGridReference(a,b):null;
     current();
     const next=await binding();current();if(!next||next.boundary_sha256!==b.boundary_sha256)return null;
     const geometry_sha256=sha256(JSON.stringify({type:(b.geometry as any).type,coordinates:(b.geometry as any).coordinates}));
     const valid_until=new Date(a.valid_until_ms).toISOString();
     const region=hint?{...hint,boundary_sha256:b.boundary_sha256,boundary_version:b.updated_ts_ms,geometry_sha256,valid_until}:null;
     const soil=data&&data.action_authority===false&&data.field_measurement===false&&data.scientific_qualification==='NOT_ESTABLISHED'&&bindBroPublicSoilReferenceV1(data,b.geometry)&&Number.isFinite(Date.parse(data.source_display_valid_until))&&Date.parse(data.source_display_valid_until)>Date.now()?{...data,boundary_sha256:b.boundary_sha256,boundary_version:b.updated_ts_ms,geometry_sha256,valid_until:new Date(Math.min(Date.parse(data.source_display_valid_until),a.valid_until_ms)).toISOString()}:null;
     const soilGrid=grid&&grid.source==='ISRIC_SOILGRIDS_WCS'&&grid.action_authority===false&&grid.field_measurement===false&&grid.scientific_qualification==='NOT_ESTABLISHED'&&grid.raw_retention==='NOT_RETAINED_DISPLAY_ONLY'&&grid.spatial_support==='PUBLIC_MODEL_GRID_CELL_NOT_PARCEL_COVERAGE'&&Number.isFinite(Date.parse(grid.source_display_valid_until))&&Date.parse(grid.source_display_valid_until)>Date.now()?{...grid,boundary_sha256:b.boundary_sha256,boundary_version:b.updated_ts_ms,geometry_sha256,valid_until:new Date(Math.min(Date.parse(grid.source_display_valid_until),a.valid_until_ms)).toISOString()}:null;
     return {region,soil,soilGrid};
    }catch(e){if(e instanceof ManagerAuthorityErrorV1)throw e;current();return null;}
   };
   const env=await environment();current();
   const s2=await readExactManagerRetainedS2V1(pool,authority,config?.resolveS2Reference,a,token);current();
   const visible=execution&&Date.parse(execution.valid_until)>Date.now()?execution:null;
   const safePlans=fresh(plans);
   // The existing recorded index grant alone isn't a production-program grant.
   const publishedPlans={...safePlans,records:safePlans.records.map(r=>{
    if(!('program_id' in r))return r;
    const {program_id:_omit,...rest}=r;return rest;
   })};
   if(exampleGrant)authority.assertCurrent(exampleGrant,field_id,"READ_FIELD_PROGRAM");
   return reply.send({ok:true,field_id,action_authority:false,crop:fresh(crop),devices:fresh(devices),plans:publishedPlans,biological_stage_authority:'NOT_ESTABLISHED',alerts:'NOT_ESTABLISHED',execution_evidence:visible?'RECORDED':'NOT_ESTABLISHED',...(visible?{execution_details:visible}:{}),...(historical?.crop&&Date.parse(historical.crop.valid_until)>Date.now()?{public_historical_crop:historical.crop,...(historical.soil?{public_soil_reference:historical.soil}:{})}:{}),...(env?.region&&Date.parse(env.region.valid_until)>Date.now()?{region_context:env.region}:{}),...(env?.soil&&Date.parse(env.soil.valid_until)>Date.now()?{public_soil_reference:env.soil}:{}),...(env?.soilGrid&&Date.parse(env.soilGrid.valid_until)>Date.now()?{public_soil_grid_reference:env.soilGrid}:{}),...(historical?.stations&&Date.parse(historical.stations.valid_until)>Date.now()?{public_station_history:historical.stations}:{}),...(historicalExample&&Date.parse(historicalExample.valid_until)>Date.now()?{historical_crop_comparison_example:historicalExample}:{}),...(s2&&Date.parse(s2.valid_until)>Date.now()?{retained_s2_reference:s2}:{})});
  }catch(e){if(e instanceof ManagerAuthorityErrorV1)return reply.code(e.status).send({ok:false,error:e.message});return reply.code(503).send({ok:false,error:'RECORDED_CONTEXT_UNAVAILABLE'});}
 });
}
