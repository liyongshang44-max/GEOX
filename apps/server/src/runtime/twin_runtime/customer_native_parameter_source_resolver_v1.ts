// Read-only resolution of existing customer field/crop/soil/device source indexes.
// This resolver never derives FC/PWP/root depth or treats a point sensor as a root-zone mean.
import type { Pool, PoolClient, QueryResultRow } from "pg";
import type { FieldTwinScopeV1 } from "../../domain/field_twin_read_model/contracts_v1.js";
import { PostgresFieldTwinSnapshotRepositoryV1 } from "../../repositories/field_twin_read_model/postgres_field_twin_snapshot_repository_v1.js";
import { mapSoilHydraulicProfileRowV1, validateSoilHydraulicProfileV1 } from "../../projections/soil_hydraulic_profile_v1.js";
import { digest } from "../../domain/field/soil_csv_p2_v1.js";
import type { CustomerSoilMeasurementBindingV1 } from "./customer_soil_evidence_ingress_v1.js";
type Scope = FieldTwinScopeV1;
type Profile = ReturnType<typeof mapSoilHydraulicProfileRowV1>;
type CropPayload = Record<string, unknown>;
type SourceFact = { fact_id: string; occurred_at: Date | string; record_json: unknown };
export type RegionalSoilContextResolutionV1 = {
  status:"MISSING"|"MODEL_ESTIMATE_CONTEXT_ONLY"|"STALE_BOUNDARY"|"EXPIRED"|"AMBIGUOUS"|"INVALID";
  source:"ISRIC_SOILGRIDS_WCS"|null;license:"CC BY 4.0"|null;
  attribution:string|null;documentation_url:string|null;
  source_basis_fact_ref:string|null;source_basis_occurred_at:string|null;
  source_context_sha256:string|null;source_selection_sha256:string|null;source_sha256s:readonly string[];
  source_display_valid_until:string|null;boundary_sha256:string|null;boundary_version:string|null;
  query_point:{longitude:number;latitude:number}|null;native_crs:string|null;
  raw_retention:"NOT_RETAINED_DISPLAY_ONLY"|"NOT_AVAILABLE";
  spatial_support:"PUBLIC_MODEL_GRID_CELL_NOT_PARCEL_COVERAGE"|"NOT_AVAILABLE";
  field_measurement:false;root_zone_equivalence:false;calibrated_hydraulic_parameters:false;
  scientific_qualification:"NOT_ESTABLISHED";action_authority:false;
  records:readonly Record<string,unknown>[];limitations:readonly string[];
};
export type CustomerNativeParameterSourceResolutionV1 = {
  schema_version: "mcft_customer_native_parameter_source_resolution_v1";
  status: "SOURCE_CONTEXT_RESOLVED_PARAMETERS_INCOMPLETE" | "SOURCE_CONTEXT_INCOMPLETE" | "SOURCE_CONTEXT_AMBIGUOUS";
  scope: Scope; logical_time: string;
  field: { status: "EXACT" | "MISSING" | "AMBIGUOUS"; field_id: string; project_id: string; group_id: string; source: "field_index_v1" };
  crop_context: { status: "EXACT" | "MISSING" | "AMBIGUOUS" | "INVALID"; source_fact_ref: string | null; occurred_at: string | null; time_basis: "FACT_OCCURRED_AT_ONLY" | "NOT_AVAILABLE"; crop_code: string | null; variety_code: string | null; crop_stage: string | null; crop_status: string | null; source: string | null };
  regional_soil_context:RegionalSoilContextResolutionV1;
  soil_hydraulic_profiles: { status: "EXACT_SOURCE_FACTS" | "INDEX_ONLY" | "MISSING"; records: readonly {
    profile_id: string; layer_depth_cm: number; texture_class: string; theta_r: number; theta_s: number; alpha_per_kpa: number; n: number; m: number;
    parameter_source: string; calibration_status: string; confidence_level: string; confidence_score: number;
    source_fact_ref: string | null; source_fact_status: "EXACT" | "MISSING" | "NOT_VISIBLE" | "MISMATCH";
    evidence_refs: readonly string[]; updated_at: string | null; effective_interval: "NOT_DECLARED"; validation_errors: readonly string[];
  }[] };
  device_binding: { status: "EXACT_FIELD_BINDING" | "MISSING" | "MISMATCH" | "AMBIGUOUS"; device_id: string | null; binding_id: string | null;
    field_bound_ts_ms: number | null; installation_ref: string | null; installation_authority: "NOT_ESTABLISHED_IN_CURRENT_SCHEMA";
    measurement_depth_mm: number | null; measurement_depth_authority: "CALLER_SUPPLIED_NOT_VERIFIED"; effective_from: string | null; effective_until: string | null };
  parameter_availability: { root_zone_depth_mm: "MISSING"; field_capacity_fraction: "MISSING"; wilting_point_fraction: "MISSING";
    saturation_fraction: "LAYER_VALUES_ONLY_NOT_ROOT_ZONE_AGGREGATED"; crop_kc: "MISSING";
    dynamics_parameters: "TEST_ONLY_NOT_CUSTOMER_SOURCED"; zone_spatial_support: "NOT_ESTABLISHED"; installation_support: "NOT_ESTABLISHED" };
  blocking_reasons: readonly string[]; runtime_config_buildable: false; prediction_authorized_from_these_sources: false;
};
function text(value: unknown): string | null { const s=String(value??"").trim(); return s||null; }
function parseRecord(value: unknown): Record<string, unknown> | null {
  if(value&&typeof value==="object"&&!Array.isArray(value))return value as Record<string,unknown>;
  if(typeof value==="string"){try{const v=JSON.parse(value);return v&&typeof v==="object"&&!Array.isArray(v)?v:null;}catch{return null;}}
  return null;
}
function parsePayload(value: unknown): CropPayload | null { return parseRecord(parseRecord(value)?.payload); }
function iso(value: unknown): string | null { const d=value instanceof Date?value:new Date(String(value??""));return Number.isFinite(d.getTime())?d.toISOString():null; }

const regionalSoilLimitationsV1=[
 "REGIONAL_GRID_MODEL_ESTIMATE_NOT_FIELD_MEASUREMENT","GRID_CELL_SUPPORT_NOT_PARCEL_COVERAGE",
 "NOT_ROOT_ZONE_SOIL_WATER","NOT_CALIBRATED_HYDRAULIC_PARAMETERS","RAW_SOURCE_NOT_RETAINED",
] as const;
const validShaTextV1=(v:unknown)=>typeof v==="string"&&/^(sha256:)?[a-f0-9]{64}$/.test(v);
const canonicalTimeV1=(v:unknown)=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
function regionalSoilMissingV1(status:RegionalSoilContextResolutionV1["status"]="MISSING"):RegionalSoilContextResolutionV1{
 return {status,source:null,license:null,attribution:null,documentation_url:null,source_basis_fact_ref:null,source_basis_occurred_at:null,
  source_context_sha256:null,source_selection_sha256:null,source_sha256s:[],source_display_valid_until:null,
  boundary_sha256:null,boundary_version:null,query_point:null,native_crs:null,raw_retention:"NOT_AVAILABLE",
  spatial_support:"NOT_AVAILABLE",field_measurement:false,root_zone_equivalence:false,calibrated_hydraulic_parameters:false,
  scientific_qualification:"NOT_ESTABLISHED",action_authority:false,records:[],limitations:regionalSoilLimitationsV1};
}
async function readRegionalSoilGridContextV1(client:PoolClient,snapshot:{database_visibility_epoch_id:string;pg_snapshot_token:string},
 scope:Scope,logicalTime:string):Promise<RegionalSoilContextResolutionV1>{
 const result=await client.query<SourceFact>(
  `SELECT f.fact_id,f.occurred_at,f.record_json FROM public.facts f
    JOIN public.twin_fact_visibility_index_v1 v ON v.fact_id=f.fact_id
   JOIN public.facts pf ON pf.fact_id=f.record_json#>>'{basis,program_fact_id}'
   JOIN public.twin_fact_visibility_index_v1 pv ON pv.fact_id=pf.fact_id AND pv.visibility_epoch_id=$1
     AND pg_catalog.pg_visible_in_snapshot(pv.visibility_anchor_xid8,$2::pg_snapshot)
   WHERE v.visibility_epoch_id=$1 AND pg_catalog.pg_visible_in_snapshot(v.visibility_anchor_xid8,$2::pg_snapshot)
     AND f.source='manager/decision-time-basis/v1' AND f.record_json->>'type'='context_snapshot_v1'
     AND f.record_json#>>'{basis,test_only}'='true' AND f.record_json#>>'{basis,action_authority}'='false'
     AND f.record_json#>>'{payload,scope,tenant_id}'=$3 AND f.record_json#>>'{payload,scope,project_id}'=$4
     AND f.record_json#>>'{payload,scope,group_id}'=$5 AND f.record_json#>>'{payload,scope,field_id}'=$6
     AND pf.record_json#>>'{payload,season_id}'=$7
     AND f.occurred_at<=$8::timestamptz
   ORDER BY f.occurred_at DESC,f.fact_id ASC LIMIT 20`,
  [snapshot.database_visibility_epoch_id,snapshot.pg_snapshot_token,scope.tenant_id,scope.project_id,
   scope.group_id,scope.field_id,scope.season_id,logicalTime]);
 const candidates=result.rows.map(row=>{
  const record=parseRecord(row.record_json),basis=parseRecord(record?.basis),science=parseRecord(basis?.manager_production_science);
  const context=parseRecord(science?.regional_soil_context);
  return {row,record,basis,science,context};
 }).filter(x=>x.record?.type==="context_snapshot_v1");
 if(!candidates.length)return regionalSoilMissingV1();
 const latestTime=iso(candidates[0].row.occurred_at);
 if(!latestTime)return regionalSoilMissingV1("INVALID");
 const latest=candidates.filter(x=>iso(x.row.occurred_at)===latestTime);
 const latestContexts=latest.map(x=>x.context);
 if(latestContexts.some(x=>x===null)){
  return latestContexts.every(x=>x===null)?regionalSoilMissingV1():regionalSoilMissingV1("AMBIGUOUS");
 }
 const hashes=new Set(latestContexts.map(x=>digest(x)));
 if(hashes.size!==1)return regionalSoilMissingV1("AMBIGUOUS");
 const chosen=latest[0],ctx=chosen.context!,basis=chosen.basis!,science=chosen.science!;
 if(!basis||!science)return regionalSoilMissingV1("INVALID");
 const contextHash=digest(ctx);
 const selection=Array.isArray(science.selection)?science.selection as Record<string,unknown>[]:[];
 const pin=selection.find(x=>x.role==="independent.public_soil_grid_reference");
 const contextScope=parseRecord(ctx.scope);
 const expectedScope={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,season_id:scope.season_id};
 const records=Array.isArray(ctx.records)?ctx.records as Record<string,unknown>[]:[];
 const expectedLayers=[
  ["phh2o",0,5,"pH",10],["wv003",0,5,"m3/m3",1000],["wv003",5,15,"m3/m3",1000],
  ["wv003",15,30,"m3/m3",1000],["wv1500",0,5,"m3/m3",1000],["wv1500",5,15,"m3/m3",1000],
  ["wv1500",15,30,"m3/m3",1000],
 ] as const;
 const recordsValid=records.length===expectedLayers.length&&records.every((x,i)=>{
  const [property,top,bottom,unit,divisor]=expectedLayers[i];
  const bounds=x.cell_bounds_native_m,vertical=parseRecord(x.vertical_support),raw=x.original_value;
  return x.coverage_id===property+"_"+top+"-"+bottom+"cm_mean"&&x.property===property&&
   x.depth_top_cm===top&&x.depth_bottom_cm===bottom&&x.statistic==="MEAN"&&x.unit===unit&&
   x.conversion_divisor===divisor&&typeof raw==="number"&&Number.isFinite(raw)&&
   typeof x.value==="number"&&Number.isFinite(x.value)&&x.value===raw/divisor&&
   typeof x.source_url==="string"&&x.source_url.startsWith("https://maps.isric.org/mapserv?")&&
   validShaTextV1(x.source_sha256)&&canonicalTimeV1(x.retrieved_at)&&Date.parse(String(x.retrieved_at))<=Date.parse(logicalTime)&&
   x.source_class==="MODEL_ESTIMATE"&&Array.isArray(bounds)&&bounds.length===4&&bounds.every(v=>typeof v==="number"&&Number.isFinite(v))&&
   Math.abs(Number(bounds[2])-Number(bounds[0])-250)<0.001&&Math.abs(Number(bounds[3])-Number(bounds[1])-250)<0.001&&
   vertical?.kind==="INTERVAL"&&vertical.top_mm===top*10&&vertical.bottom_mm===bottom*10;
 });
 const sourceDisplayUntil=ctx.source_display_valid_until,queryPoint=parseRecord(ctx.query_point);
 const valid=basis.test_only===true&&basis.action_authority===false&&basis.decision_time===latestTime&&basis.evidence_cutoff===latestTime&&
  science.regional_soil_context_sha256===contextHash&&pin?.ref==="sha256:"+contextHash&&pin?.sha256===contextHash&&
  ctx.source==="ISRIC_SOILGRIDS_WCS"&&ctx.license==="CC BY 4.0"&&
  ctx.attribution==="ISRIC World Soil Information / SoilGrids"&&
  ctx.documentation_url==="https://docs.isric.org/globaldata/soilgrids/wcs.html"&&
  ctx.admissibility==="REGIONAL_MODEL_CONTEXT_ONLY_NOT_DECISION_QUALIFIED"&&
  ctx.decision_use==="CONTEXT_ONLY_NO_PARAMETER_PROMOTION"&&ctx.raw_retention==="NOT_RETAINED_DISPLAY_ONLY"&&
  ctx.spatial_support==="PUBLIC_MODEL_GRID_CELL_NOT_PARCEL_COVERAGE"&&
  ctx.field_measurement===false&&ctx.root_zone_equivalence===false&&ctx.calibrated_hydraulic_parameters===false&&
  ctx.scientific_qualification==="NOT_ESTABLISHED"&&ctx.action_authority===false&&
  ctx.hydraulic_parameter_mapping==="NOT_ESTABLISHED_PRESSURE_RETENTION_IS_NOT_ROOT_ZONE_FC_PWP"&&
  ctx.uncertainty==="NOT_QUANTIFIED_MEAN_ONLY"&&
  validShaTextV1(ctx.boundary_sha256)&&validShaTextV1(ctx.geometry_sha256)&&validShaTextV1(ctx.source_selection_sha256)&&
  typeof ctx.boundary_version==="string"&&ctx.boundary_version.length>0&&
  contextScope!==null&&Object.keys(contextScope).length===Object.keys(expectedScope).length&&
  Object.entries(expectedScope).every(([k,v])=>contextScope[k]===v)&&ctx.season_id===scope.season_id&&
  queryPoint!==null&&typeof queryPoint.longitude==="number"&&Number.isFinite(queryPoint.longitude)&&
  typeof queryPoint.latitude==="number"&&Number.isFinite(queryPoint.latitude)&&
  ctx.native_crs==="http://www.opengis.net/def/crs/EPSG/0/152160"&&
  canonicalTimeV1(sourceDisplayUntil)&&recordsValid;
 const metadata={source_basis_fact_ref:chosen.row.fact_id,source_basis_occurred_at:latestTime,
  source_context_sha256:contextHash,source_selection_sha256:validShaTextV1(ctx.source_selection_sha256)?String(ctx.source_selection_sha256):null,
  source_sha256s:records.map(x=>String(x.source_sha256??"")),source_display_valid_until:canonicalTimeV1(sourceDisplayUntil)?String(sourceDisplayUntil):null,
  boundary_sha256:validShaTextV1(ctx.boundary_sha256)?String(ctx.boundary_sha256):null,
  boundary_version:typeof ctx.boundary_version==="string"?ctx.boundary_version:null};
 if(!valid)return {...regionalSoilMissingV1("INVALID"),...metadata};
 if(Date.parse(String(sourceDisplayUntil))<=Date.parse(logicalTime))return {...regionalSoilMissingV1("EXPIRED"),...metadata};
 const polygon=await client.query<{polygon_geojson_json:unknown;updated_ts_ms:string|number}>(
  `SELECT p.polygon_geojson_json,p.updated_ts_ms FROM public.field_index_v1 f
    JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id
   WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4
     AND upper(f.status)='ACTIVE'`,
  [scope.tenant_id,scope.project_id,scope.group_id,scope.field_id]);
 if(polygon.rows.length!==1)return {...regionalSoilMissingV1("STALE_BOUNDARY"),...metadata};
 const geometry=parseRecord(polygon.rows[0].polygon_geojson_json),updated=String(polygon.rows[0].updated_ts_ms);
 if(!geometry||!/^\d+$/.test(updated)||digest({geometry,updated_ts_ms:updated})!==ctx.boundary_sha256||
    updated!==ctx.boundary_version||digest({type:geometry.type,coordinates:geometry.coordinates})!==ctx.geometry_sha256)
  return {...regionalSoilMissingV1("STALE_BOUNDARY"),...metadata};
 return {status:"MODEL_ESTIMATE_CONTEXT_ONLY",source:"ISRIC_SOILGRIDS_WCS",license:"CC BY 4.0",
  attribution:String(ctx.attribution),documentation_url:String(ctx.documentation_url),
  source_basis_fact_ref:chosen.row.fact_id,source_basis_occurred_at:latestTime,source_context_sha256:contextHash,
  source_selection_sha256:String(ctx.source_selection_sha256),source_sha256s:records.map(x=>String(x.source_sha256)),
  source_display_valid_until:String(sourceDisplayUntil),boundary_sha256:String(ctx.boundary_sha256),boundary_version:String(ctx.boundary_version),
  query_point:queryPoint as {longitude:number;latitude:number},native_crs:String(ctx.native_crs),
  raw_retention:"NOT_RETAINED_DISPLAY_ONLY",spatial_support:"PUBLIC_MODEL_GRID_CELL_NOT_PARCEL_COVERAGE",
  field_measurement:false,root_zone_equivalence:false,calibrated_hydraulic_parameters:false,
  scientific_qualification:"NOT_ESTABLISHED",action_authority:false,records,limitations:regionalSoilLimitationsV1};
}
function sameProfilePayload(p: CropPayload, x: Profile): boolean {
  return p.profile_id===x.profile_id&&p.tenant_id===x.tenant_id&&p.project_id===x.project_id&&p.group_id===x.group_id&&
    p.field_id===x.field_id&&p.zone_id===x.zone_id&&Number(p.layer_depth_cm)===x.layer_depth_cm&&
    Number(p.theta_r)===x.theta_r&&Number(p.theta_s)===x.theta_s&&Number(p.alpha_per_kpa)===x.alpha_per_kpa&&
    Number(p.n)===x.n&&Number(p.m)===x.m;
}
// PostgreSQL marks a transaction aborted after a failed SELECT. Optional
// indexes may be unavailable, but CAP07 and required evidence reads must
// never continue inside that failed transaction or hide unrelated errors.
export async function readCustomerOptionalSourceIndexV1<Row extends QueryResultRow>(
  client:PoolClient,index:"field_index_v1"|"device_binding_index_v1"|"soil_hydraulic_profile_index_v1",
  blockers:Set<string>,read:()=>Promise<{rows:Row[]}>,
):Promise<{rows:Row[]}>{
  await client.query("SAVEPOINT customer_native_optional_index");
  let result:{rows:Row[]};
  try{
    result=await read();
  }catch(error){
    await client.query("ROLLBACK TO SAVEPOINT customer_native_optional_index");
    await client.query("RELEASE SAVEPOINT customer_native_optional_index");
    const code=(error as {code?:unknown}|null)?.code;
    if(code!=="42P01"&&code!=="42703"&&code!=="42501")throw error;
    blockers.add("OPTIONAL_SOURCE_INDEX_UNAVAILABLE:"+index+":"+code);
    return {rows:[]};
  }
  await client.query("RELEASE SAVEPOINT customer_native_optional_index");
  return result;
}
export async function resolveCustomerNativeParameterSourcesV1(input:{
  pool:Pool;scope:Scope;logical_time:string;bindings:readonly CustomerSoilMeasurementBindingV1[];
}):Promise<CustomerNativeParameterSourceResolutionV1>{
  const targetMs=Date.parse(input.logical_time);
  if(!Number.isFinite(targetMs)||new Date(targetMs).toISOString()!==input.logical_time)throw Error("CUSTOMER_PARAMETER_SOURCE_LOGICAL_TIME_INVALID");
  const blockers=new Set<string>();
  return new PostgresFieldTwinSnapshotRepositoryV1(input.pool).withReadOnlyRequestSnapshot(input.scope,async context=>{
    const scope=context.scope;
    const fieldRows=await readCustomerOptionalSourceIndexV1(context.client,"field_index_v1",blockers,()=>context.client.query<Record<string,unknown>>(
      `SELECT tenant_id,project_id,group_id,field_id,status FROM public.field_index_v1
        WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 ORDER BY field_id`,
      [scope.tenant_id,scope.project_id,scope.group_id,scope.field_id],
    ));
    const fieldStatus=fieldRows.rows.length===1&&fieldRows.rows[0].tenant_id===scope.tenant_id&&
      fieldRows.rows[0].project_id===scope.project_id&&fieldRows.rows[0].group_id===scope.group_id&&
      fieldRows.rows[0].field_id===scope.field_id&&String(fieldRows.rows[0].status??"").toUpperCase()==="ACTIVE"?"EXACT":
      fieldRows.rows.length>1?"AMBIGUOUS":"MISSING";
    if(fieldStatus!=="EXACT")blockers.add("FIELD_IDENTITY_NOT_EXACT");
    const bindings=input.bindings.filter(b=>b.scope.tenant_id===scope.tenant_id&&b.scope.project_id===scope.project_id&&
      b.scope.group_id===scope.group_id&&b.scope.field_id===scope.field_id&&b.scope.season_id===scope.season_id&&b.scope.zone_id===scope.zone_id);
    const binding=bindings.length===1?bindings[0]:null;
    if(bindings.length!==1)blockers.add(bindings.length===0?"CUSTOMER_DEVICE_BINDING_NOT_SUPPLIED":"CUSTOMER_DEVICE_BINDING_AMBIGUOUS");
    let deviceStatus:"EXACT_FIELD_BINDING"|"MISSING"|"MISMATCH"|"AMBIGUOUS"="MISSING";
    let boundTs:number|null=null;
    if(binding){
      const rows=await readCustomerOptionalSourceIndexV1(context.client,"device_binding_index_v1",blockers,()=>context.client.query<{tenant_id:string;device_id:string;field_id:string;bound_ts_ms:string|number}>(
        `SELECT tenant_id,device_id,field_id,bound_ts_ms FROM public.device_binding_index_v1
          WHERE tenant_id=$1 AND device_id=$2 ORDER BY field_id,bound_ts_ms DESC`,
        [scope.tenant_id,binding.device_id],
      ));
      if(rows.rows.length>1)deviceStatus="AMBIGUOUS";
      else if(rows.rows.length===1){boundTs=Number(rows.rows[0].bound_ts_ms);
        deviceStatus=rows.rows[0].field_id===scope.field_id&&boundTs===Number(binding.field_bound_ts_ms)?"EXACT_FIELD_BINDING":"MISMATCH";}
    }
    if(deviceStatus!=="EXACT_FIELD_BINDING")blockers.add("DEVICE_TO_FIELD_BINDING_NOT_EXACT");
    if(binding){
      const effectiveFrom=Date.parse(binding.effective_from);
      const effectiveUntil=Date.parse(binding.effective_until);
      if(!Number.isFinite(effectiveFrom)||!Number.isFinite(effectiveUntil)||targetMs<effectiveFrom||targetMs>=effectiveUntil)
        blockers.add("DEVICE_BINDING_NOT_EFFECTIVE_AT_LOGICAL_TIME");
    }
    if(!binding||!Number.isFinite(Number(binding.measurement_depth_mm))||Number(binding.measurement_depth_mm)<=0)blockers.add("MEASUREMENT_DEPTH_NOT_VERIFIED");
    else blockers.add("MEASUREMENT_DEPTH_CALLER_SUPPLIED_NOT_INSTALLATION_VERIFIED");
    blockers.add("SENSOR_INSTALLATION_AUTHORITY_NOT_ESTABLISHED");
    const cropResult=await context.client.query<SourceFact>(
      `SELECT f.fact_id,f.occurred_at,f.record_json FROM public.facts f
        JOIN public.twin_fact_visibility_index_v1 v ON v.fact_id=f.fact_id
        WHERE v.visibility_epoch_id=$1 AND pg_catalog.pg_visible_in_snapshot(v.visibility_anchor_xid8,$2::pg_snapshot)
          AND f.record_json->>'type'='crop_context_v1'
          AND f.record_json#>>'{payload,tenant_id}'=$3 AND f.record_json#>>'{payload,project_id}'=$4
          AND f.record_json#>>'{payload,group_id}'=$5 AND f.record_json#>>'{payload,field_id}'=$6
          AND f.record_json#>>'{payload,season_id}'=$7 AND f.occurred_at<=$8::timestamptz
        ORDER BY f.occurred_at DESC,f.fact_id ASC LIMIT 20`,
      [context.canonical_visibility_snapshot.database_visibility_epoch_id,context.canonical_visibility_snapshot.pg_snapshot_token,
       scope.tenant_id,scope.project_id,scope.group_id,scope.field_id,scope.season_id,input.logical_time],
    );
    const candidates=cropResult.rows.map(row=>({row,payload:parsePayload(row.record_json)})).filter(x=>x.payload!==null);
    let cropStatus:"EXACT"|"MISSING"|"AMBIGUOUS"|"INVALID"="MISSING";
    let cropRow:SourceFact|null=null;let cropPayload:CropPayload|null=null;
    if(candidates.length){
      const latestTime=iso(candidates[0].row.occurred_at);
      const latest=candidates.filter(x=>iso(x.row.occurred_at)===latestTime);
      const signatures=new Set(latest.map(x=>JSON.stringify([x.payload?.crop_code??null,x.payload?.variety_code??null,x.payload?.crop_stage??null,x.payload?.status??null])));
      if(signatures.size>1)cropStatus="AMBIGUOUS";
      else{cropStatus=text(latest[0].payload?.crop_code)&&text(latest[0].payload?.crop_stage)?"EXACT":"INVALID";cropRow=latest[0].row;cropPayload=latest[0].payload;}
    }
    if(cropStatus!=="EXACT")blockers.add(cropStatus==="AMBIGUOUS"?"CROP_CONTEXT_AMBIGUOUS":"EXACT_SEASON_CROP_STAGE_NOT_AVAILABLE");
    if(cropRow)blockers.add("CROP_CONTEXT_EFFECTIVE_INTERVAL_NOT_DECLARED");
    const cropContext={
      status:cropStatus,source_fact_ref:cropRow?.fact_id??null,occurred_at:cropRow?iso(cropRow.occurred_at):null,
      time_basis:cropRow?"FACT_OCCURRED_AT_ONLY" as const:"NOT_AVAILABLE" as const,
      crop_code:text(cropPayload?.crop_code),variety_code:text(cropPayload?.variety_code),crop_stage:text(cropPayload?.crop_stage),
      crop_status:text(cropPayload?.status),source:text(cropPayload?.source),
    };
    const regionalSoilContext=await readRegionalSoilGridContextV1(context.client,context.canonical_visibility_snapshot,scope,input.logical_time);
    const profileResult=await readCustomerOptionalSourceIndexV1(context.client,"soil_hydraulic_profile_index_v1",blockers,()=>context.client.query<Record<string,unknown>>(
      `SELECT profile_id,tenant_id,project_id,group_id,field_id,zone_id,layer_depth_cm,texture_class,theta_r,theta_s,
        alpha_per_kpa,n,m,parameter_source,calibration_status,confidence_level,confidence_score,evidence_refs_json,
        source_fact_id,created_at,updated_at FROM public.soil_hydraulic_profile_index_v1
        WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 AND zone_id=$5
        ORDER BY layer_depth_cm ASC,profile_id ASC`,
      [scope.tenant_id,scope.project_id,scope.group_id,scope.field_id,scope.zone_id],
    ));
    const profiles=profileResult.rows.map(mapSoilHydraulicProfileRowV1);
    if(!profiles.length)blockers.add("SOIL_HYDRAULIC_PROFILE_NOT_FOUND_FOR_EXACT_ZONE");
    const factIds=profiles.map(p=>p.source_fact_id).filter((v):v is string=>Boolean(v));
    const sourceRows=factIds.length?await context.client.query<SourceFact>(
      `SELECT f.fact_id,f.occurred_at,f.record_json FROM public.facts f
        JOIN public.twin_fact_visibility_index_v1 v ON v.fact_id=f.fact_id
        WHERE v.visibility_epoch_id=$1 AND pg_catalog.pg_visible_in_snapshot(v.visibility_anchor_xid8,$2::pg_snapshot)
          AND f.fact_id=ANY($3::text[])`,
      [context.canonical_visibility_snapshot.database_visibility_epoch_id,context.canonical_visibility_snapshot.pg_snapshot_token,factIds],
    ):{rows:[] as SourceFact[]};
    const sourceFacts=new Map(sourceRows.rows.map(row=>[row.fact_id,row]));
    const profileRecords=profiles.map(profile=>{
      const errors=validateSoilHydraulicProfileV1(profile);
      const source=profile.source_fact_id?sourceFacts.get(profile.source_fact_id):undefined;
      const sourceRecord=source?parseRecord(source.record_json):null;
      const sourcePayload=parsePayload(source?.record_json);
      let sourceStatus:"EXACT"|"MISSING"|"NOT_VISIBLE"|"MISMATCH"="MISSING";
      if(!profile.source_fact_id)sourceStatus="MISSING";
      else if(!source)sourceStatus="NOT_VISIBLE";
      else if(sourceRecord?.type!=="soil_hydraulic_profile_v1"||!sourcePayload||!sameProfilePayload(sourcePayload,profile))sourceStatus="MISMATCH";
      else if(!iso(source.occurred_at)||Date.parse(String(source.occurred_at))>targetMs)sourceStatus="MISMATCH";
      else sourceStatus="EXACT";
      if(sourceStatus!=="EXACT")blockers.add("SOIL_HYDRAULIC_PROFILE_SOURCE_FACT_NOT_EXACT");
      if(errors.length)blockers.add("SOIL_HYDRAULIC_PROFILE_INVALID");
      if(profile.calibration_status!=="CALIBRATED")blockers.add("SOIL_HYDRAULIC_PROFILE_NOT_FIELD_CALIBRATED");
      if(profile.updated_at&&Date.parse(profile.updated_at)>targetMs)blockers.add("SOIL_HYDRAULIC_PROFILE_NOT_AVAILABLE_AT_LOGICAL_TIME");
      return {profile_id:profile.profile_id,layer_depth_cm:profile.layer_depth_cm,texture_class:profile.texture_class,
        theta_r:profile.theta_r,theta_s:profile.theta_s,alpha_per_kpa:profile.alpha_per_kpa,n:profile.n,m:profile.m,
        parameter_source:profile.parameter_source,calibration_status:profile.calibration_status,confidence_level:profile.confidence_level,
        confidence_score:profile.confidence_score,source_fact_ref:profile.source_fact_id,source_fact_status:sourceStatus,
        evidence_refs:profile.evidence_refs,updated_at:profile.updated_at??null,effective_interval:"NOT_DECLARED" as const,validation_errors:errors};
    });
    const profileStatus=!profiles.length?"MISSING" as const:
      profileRecords.every(r=>r.source_fact_status==="EXACT"&&r.validation_errors.length===0)?"EXACT_SOURCE_FACTS" as const:"INDEX_ONLY" as const;
    blockers.add("SOIL_PROFILE_EFFECTIVE_INTERVAL_NOT_DECLARED");
    blockers.add("ROOT_ZONE_DEPTH_SOURCE_MISSING");
    blockers.add("FIELD_CAPACITY_SOURCE_MISSING");
    blockers.add("WILTING_POINT_SOURCE_MISSING");
    blockers.add("ROOT_ZONE_SATURATION_AGGREGATION_NOT_ESTABLISHED");
    blockers.add("CROP_KC_SOURCE_MISSING");
    blockers.add("DYNAMICS_PARAMETERS_NOT_CUSTOMER_SOURCED");
    blockers.add("ZONE_SPATIAL_SUPPORT_NOT_ESTABLISHED");
    const completeContext=fieldStatus==="EXACT"&&deviceStatus==="EXACT_FIELD_BINDING"&&cropStatus==="EXACT"&&profileStatus==="EXACT_SOURCE_FACTS";
    return {
      schema_version:"mcft_customer_native_parameter_source_resolution_v1",
      status:completeContext?"SOURCE_CONTEXT_RESOLVED_PARAMETERS_INCOMPLETE":
        cropStatus==="AMBIGUOUS"||deviceStatus==="AMBIGUOUS"?"SOURCE_CONTEXT_AMBIGUOUS":"SOURCE_CONTEXT_INCOMPLETE",
      scope,logical_time:input.logical_time,
      field:{status:fieldStatus,field_id:scope.field_id,project_id:scope.project_id,group_id:scope.group_id,source:"field_index_v1"},
      crop_context:cropContext,regional_soil_context:regionalSoilContext,soil_hydraulic_profiles:{status:profileStatus,records:profileRecords},
      device_binding:{status:deviceStatus,device_id:binding?.device_id??null,binding_id:binding?.binding_id??null,
        field_bound_ts_ms:Number.isFinite(boundTs)?boundTs:null,installation_ref:binding?.installation_ref??null,
        installation_authority:"NOT_ESTABLISHED_IN_CURRENT_SCHEMA",
        measurement_depth_mm:binding&&Number.isFinite(Number(binding.measurement_depth_mm))?Number(binding.measurement_depth_mm):null,
        measurement_depth_authority:"CALLER_SUPPLIED_NOT_VERIFIED",effective_from:binding?.effective_from??null,effective_until:binding?.effective_until??null},
      parameter_availability:{root_zone_depth_mm:"MISSING",field_capacity_fraction:"MISSING",wilting_point_fraction:"MISSING",
        saturation_fraction:"LAYER_VALUES_ONLY_NOT_ROOT_ZONE_AGGREGATED",crop_kc:"MISSING",
        dynamics_parameters:"TEST_ONLY_NOT_CUSTOMER_SOURCED",zone_spatial_support:"NOT_ESTABLISHED",installation_support:"NOT_ESTABLISHED"},
      blocking_reasons:[...blockers].sort(),runtime_config_buildable:false,prediction_authorized_from_these_sources:false,
    };
  });
}

// PV03 context binding uses the existing visibility-safe field/crop/soil/device resolver.
// It verifies context identity, NOT that an external source artifact or a parameter value is authoritative.
import { compilePv03ScientificConfigV1,type Pv03ScientificConfigV1,type Pv03ParameterKeyV1 } from "../../domain/twin_runtime/customer_scalar_runtime_config_v1.js";
import { semanticHashV1 } from "../../domain/twin_runtime/canonical_identity_v1.js";
export async function bindPv03ScientificContextV1(input:{
  pool:Pool; scientific_config:Pv03ScientificConfigV1; bindings:readonly CustomerSoilMeasurementBindingV1[];
}){
  const compiled=compilePv03ScientificConfigV1(input.scientific_config),c=compiled.config;
  const native=await resolveCustomerNativeParameterSourcesV1({pool:input.pool,scope:c.scope,logical_time:c.logical_time,bindings:input.bindings});
  const reasons:string[]=[];
  if(native.field.status!=="EXACT"||native.field.field_id!==c.context_refs.field_ref)reasons.push("FIELD_CONTEXT_NOT_EXACT");
  if(native.crop_context.status!=="EXACT"||native.crop_context.source_fact_ref!==c.context_refs.crop_context_ref||
     native.crop_context.crop_stage!==c.crop_stage_code)reasons.push("CROP_CONTEXT_NOT_EXACT");
  const soilRefs=new Set(native.soil_hydraulic_profiles.records.filter(r=>r.source_fact_status==="EXACT"&&!r.validation_errors.length&&
    r.updated_at!==null&&r.updated_at<=c.logical_time).map(r=>r.source_fact_ref));
  if(!c.context_refs.soil_profile_refs.length||new Set(c.context_refs.soil_profile_refs).size!==c.context_refs.soil_profile_refs.length||
     c.context_refs.soil_profile_refs.some(ref=>!soilRefs.has(ref)))reasons.push("SOIL_CONTEXT_NOT_EXACT");
  if(c.context_refs.device_binding_refs.length&&(c.context_refs.device_binding_refs.length!==1||
     native.device_binding.status!=="EXACT_FIELD_BINDING"||native.device_binding.binding_id!==c.context_refs.device_binding_refs[0]||
     native.blocking_reasons.includes("DEVICE_BINDING_NOT_EFFECTIVE_AT_LOGICAL_TIME")))
    reasons.push("DEVICE_CONTEXT_NOT_EXACT");
  // A matching context reference does not authenticate a candidate parameter.
  // For the existing native fact references, independently read their actual
  // visible content, bind the canonical-record digest, and check the only
  // available numeric field (layer theta_s). Never infer root-zone support.
  // External sources remain unverified; no arbitrary source fetch or registry.
  const exactNativeRefs=new Set<string>([...c.context_refs.soil_profile_refs,c.context_refs.crop_context_ref]);
  const nativeCandidates=(Object.entries(c.parameters) as [Pv03ParameterKeyV1,Pv03ScientificConfigV1["parameters"][Pv03ParameterKeyV1]][])
    .filter(([,p])=>p.status==="CANDIDATE"&&exactNativeRefs.has(p.source.source_ref));
  const nativeSourceChecks=await new PostgresFieldTwinSnapshotRepositoryV1(input.pool).withReadOnlyRequestSnapshot(c.scope,async context=>{
    const refs=[...new Set(nativeCandidates.flatMap(([,p])=>p.status==="CANDIDATE"?[p.source.source_ref]:[]))];
    const rows=refs.length?await context.client.query<SourceFact>(
      `SELECT f.fact_id,f.occurred_at,f.record_json FROM public.facts f
        JOIN public.twin_fact_visibility_index_v1 v ON v.fact_id=f.fact_id
        WHERE v.visibility_epoch_id=$1 AND pg_catalog.pg_visible_in_snapshot(v.visibility_anchor_xid8,$2::pg_snapshot)
          AND f.fact_id=ANY($3::text[]) AND f.occurred_at<=$4::timestamptz
          AND f.record_json#>>'{payload,tenant_id}'=$5 AND f.record_json#>>'{payload,project_id}'=$6
          AND f.record_json#>>'{payload,group_id}'=$7 AND f.record_json#>>'{payload,field_id}'=$8
          AND ((f.record_json->>'type'='crop_context_v1' AND f.record_json#>>'{payload,season_id}'=$9)
            OR (f.record_json->>'type'='soil_hydraulic_profile_v1' AND f.record_json#>>'{payload,zone_id}'=$10))`,
      [context.canonical_visibility_snapshot.database_visibility_epoch_id,context.canonical_visibility_snapshot.pg_snapshot_token,refs,c.logical_time,
       c.scope.tenant_id,c.scope.project_id,c.scope.group_id,c.scope.field_id,c.scope.season_id,c.scope.zone_id]
    ):{rows:[] as SourceFact[]};
    return nativeCandidates.map(([key,p])=>{
      if(p.status!=="CANDIDATE")throw Error("PV03_NATIVE_SOURCE_CANDIDATE_REQUIRED");
      const ref=p.source.source_ref,found=rows.rows.filter(r=>r.fact_id===ref);
      const row=found.length===1?found[0]:null,record=parseRecord(row?.record_json),payload=parsePayload(row?.record_json);
      const expectedType=ref===c.context_refs.crop_context_ref?"crop_context_v1":"soil_hydraulic_profile_v1";
      const scoped=Boolean(payload&&record?.type===expectedType&&
        (["tenant_id","project_id","group_id","field_id"] as const).every(k=>payload[k]===c.scope[k])&&
        (expectedType==="crop_context_v1"?payload.season_id===c.scope.season_id:payload.zone_id===c.scope.zone_id));
      const observedDigest=scoped&&record?semanticHashV1(record):null;
      const baseCheck={parameter:key,source_ref:ref,digest_basis:"CANONICAL_NATIVE_FACT_RECORD_JSON_V1",
        declared_sha256:p.source.source_sha256,observed_sha256:observedDigest,
        source_occurred_at:scoped&&row?iso(row.occurred_at):null,source_availability_verified:false as const,
        root_zone_support_verified:false as const,scientific_authority_verified:false as const};
      if(!scoped||!observedDigest)return {...baseCheck,status:"NATIVE_SOURCE_NOT_VISIBLE_OR_SCOPE_MISMATCH"};
      if(observedDigest!==p.source.source_sha256)return {...baseCheck,status:"NATIVE_SOURCE_DIGEST_MISMATCH"};
      if(!baseCheck.source_occurred_at||p.source.available_at<baseCheck.source_occurred_at)
        return {...baseCheck,status:"NATIVE_SOURCE_CLAIMED_AVAILABLE_BEFORE_FACT"};
      // The current soil profile has theta_s at a layer depth, but not an
      // interval supporting a root-zone aggregate. The other requested
      // parameter values are not supplied by these native context facts.
      if(key!=="saturation_fraction"||expectedType!=="soil_hydraulic_profile_v1"||typeof payload?.theta_s!=="number")
        return {...baseCheck,status:"NATIVE_PARAMETER_VALUE_NOT_PRESENT"};
      if(p.source.original_unit!=="fraction"||p.source.transformation!=="IDENTITY"||
         Number(p.source.original_value)!==payload.theta_s||Number(p.value)!==payload.theta_s)
        return {...baseCheck,status:"NATIVE_PARAMETER_VALUE_MISMATCH"};
      if(p.mapping.kind!=="EXPLICIT_RESEARCH_TRANSFER")return {...baseCheck,status:"NATIVE_LAYER_DIRECT_ROOT_ZONE_SUPPORT_UNPROVEN"};
      return {...baseCheck,status:"NATIVE_LAYER_VALUE_AND_DIGEST_MATCH_RESEARCH_TRANSFER_ONLY",
        native_layer_depth_cm:payload.layer_depth_cm,native_theta_s:payload.theta_s};
    });
  });
  for(const check of nativeSourceChecks){
    if(check.status!=="NATIVE_LAYER_VALUE_AND_DIGEST_MATCH_RESEARCH_TRANSFER_ONLY")reasons.push(check.status+":"+check.parameter);
  }
  const bound=reasons.length===0;
  return {status:bound?"NATIVE_CONTEXT_BOUND_RESEARCH_CANDIDATE":"HOLD_NATIVE_CONTEXT_UNBOUND",
    test_only:true as const,formal_eligible:false as const,production_eligible:false as const,context_bound:bound,
    source_verification:"DECLARED_CANDIDATE_NOT_AUTHORITY_VERIFIED" as const,compiled,native_context:native,
    context_blockers:reasons,native_source_checks:nativeSourceChecks,external_source_authority_verified:false as const,
    asset_authority_blockers:native.blocking_reasons,operational_prediction_authorized:false as const};
}
