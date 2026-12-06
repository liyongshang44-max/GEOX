// Isolated L2 persistence for customer-native TEST_ONLY outputs.
// Uses the existing public.facts table and CAP-07 visibility trigger. This writer issues INSERT only,
// but geox_runtime_v1 has broader UPDATE/DELETE privileges; it is not a production writer authority.
// These are not CAP-09 canonical Twin objects and this writer cannot run outside the I1 test lane.
import type { Pool, PoolClient } from "pg";
import { canonicalJsonV1 } from "../../domain/twin_runtime/canonical_json_v1.js";
import { semanticHashV1 } from "../../domain/twin_runtime/canonical_identity_v1.js";
import { readCustomerScalarStateV1,type CustomerScalarStateV1 } from "../../domain/soil_water/customer_scalar_assimilation_v1.js";
import { COOK_AWDB_TEST_SCOPE_V1,COOK_AWDB_TEST_DB_V1,COOK_AWDB_TEST_ROLE_V1 } from "../../domain/twin_runtime/cook_awdb_test_station_binding_v1.js";
import { validateCustomerScalarRuntimeConfigV1, type CustomerScalarRuntimeConfigV1 } from "../../domain/twin_runtime/customer_scalar_runtime_config_v1.js";
import type { CustomerNativeParameterSourceResolutionV1 } from "../../runtime/twin_runtime/customer_native_parameter_source_resolver_v1.js";
import { executeCustomerPure72hForecastV1,type CustomerForecastForcingPointV1 } from "../../domain/twin_runtime/pure_72h_forecast_math_v1.js";
import { executeCustomerHourlyWaterBalanceV1 } from "../../domain/soil_water/hourly_water_balance_v1.js";
import { PostgresFieldTwinSnapshotRepositoryV1 } from "../../repositories/field_twin_read_model/postgres_field_twin_snapshot_repository_v1.js";
import { readCustomerNativeRuntimeSnapshotV1,type CustomerNativeExactPairV1 } from "../../repositories/field_twin_read_model/postgres_customer_native_runtime_read_repository_v1.js";
type Scope = CustomerScalarRuntimeConfigV1["scope"];
type Forecast = ReturnType<typeof executeCustomerPure72hForecastV1>;
type FactPayload = Record<string, unknown>;
type FactEnvelope = { type: string; payload: FactPayload };
type FactRow = { fact_id: string; occurred_at: Date | string; source: string; record_json: unknown };
export type CustomerNativeRuntimeRecordRefV1 = { object_ref: string; object_hash: string; source_fact_ref: string; logical_time: string };
export type PersistCustomerNativeRuntimeInputV1 = {
  pool: Pool; scope: Scope; runtime_chain_id: string; state: CustomerScalarStateV1; forecast: Forecast;
  parameter_sources: CustomerNativeParameterSourceResolutionV1; selected_evidence_refs: readonly string[];
  previous_state_record_ref: string | null; previous_state_record_hash: string | null;
  // Old facts remain readable; only new config-bound facts can support scenarios without a caller config.
  customer_config?: CustomerScalarRuntimeConfigV1;
};
export type PersistCustomerNativeRuntimeResultV1 = {
  status: "INSERTED" | "EXISTING_IDEMPOTENT_SUCCESS"; test_only: true; production_eligible: false; runtime_chain_id: string;
  state_record: CustomerNativeRuntimeRecordRefV1; forecast_record: CustomerNativeRuntimeRecordRefV1;
  previous_state_record_ref: string | null; visibility_metadata: "CAP07_FACT_INSERT_TRIGGER_VERIFIED";
  writer_authority: "TEST_ONLY_GENERAL_RUNTIME_ROLE_NOT_PRODUCTION_RESTRICTED";
  database_identity: { session_user: string; current_user: string; facts_insert: true; facts_update: boolean; facts_delete: boolean; schema_create: false; superuser: false };
};
function fail(code: string): never { throw new Error(code); }
function parseRecord(value: unknown): Record<string, unknown> | null {
  if(value&&typeof value==="object"&&!Array.isArray(value))return value as Record<string,unknown>;
  if(typeof value==="string"){try{const v=JSON.parse(value);return v&&typeof v==="object"&&!Array.isArray(v)?v:null;}catch{return null;}}
  return null;
}
function exactScope(a: Record<string, unknown>, b: Scope): boolean {
  return a.tenant_id===b.tenant_id&&a.project_id===b.project_id&&a.group_id===b.group_id&&
    a.field_id===b.field_id&&a.season_id===b.season_id&&a.zone_id===b.zone_id;
}
function iso(value: unknown): string {
  const date=value instanceof Date?value:new Date(String(value??""));
  if(!Number.isFinite(date.getTime()))fail("CUSTOMER_NATIVE_RECORD_TIME_INVALID");
  return date.toISOString();
}
function buildFact(type: string,prefix: string,semantic: FactPayload,logicalTime: string){
  const hash=semanticHashV1(semantic);const objectRef=prefix+"_"+hash.slice(7,31);
  const payload={...semantic,object_id:objectRef,determinism_hash:hash};
  return {fact_id:"fact_"+objectRef,occurred_at:logicalTime,source:"system",record_json:{type,payload} as FactEnvelope,
    ref:{object_ref:objectRef,object_hash:hash,source_fact_ref:"fact_"+objectRef,logical_time:logicalTime}};
}
function sameFact(row: FactRow,expected:{fact_id:string;occurred_at:string;source:string;record_json:FactEnvelope}):boolean{
  return row.fact_id===expected.fact_id&&iso(row.occurred_at)===expected.occurred_at&&row.source===expected.source&&
    canonicalJsonV1(parseRecord(row.record_json)??{})===canonicalJsonV1(expected.record_json);
}
async function insertExact(client:PoolClient,fact:{fact_id:string;occurred_at:string;source:string;record_json:FactEnvelope}):Promise<void>{
  const inserted=await client.query(
    `INSERT INTO public.facts(fact_id,occurred_at,source,record_json)
     VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING`,
    [fact.fact_id,fact.occurred_at,fact.source,JSON.stringify(fact.record_json)]);
  if(inserted.rowCount===1)return;
  const existing=await client.query<FactRow>(`SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=$1`,[fact.fact_id]);
  if(existing.rowCount!==1||!sameFact(existing.rows[0],fact))fail("CUSTOMER_NATIVE_FACT_IDENTITY_CONFLICT");
}
// Legacy I1 entry retains its exact role contract. The bounded Cook entry
// reuses the native pair transaction and the existing restricted writer.
export const COOK_NATIVE_RUNTIME_CHAIN_V1="test:cook-r1-native-gfs-v1" as const;
export type CookNativeLineageV1={saved_replay_sha256:string;saved_state_ref:string;forecast_artifact_sha256:string;source_manifest_sha256:string;decoded_series_sha256:string;source_cycle:string;actual_local_available_at:string;actual_computed_at:string;reference_time_semantics:"MODEL_PROJECTED_NEXT_UTC_HOUR_NOT_OBSERVED_CURRENT_STATE"};
type CookNativePersistResultV1=Omit<PersistCustomerNativeRuntimeResultV1,"writer_authority">&{writer_authority:"COOK_TEST_ONLY_APPEND_ONLY_EXISTING_ROLE"};
export async function persistCustomerNativeRuntimeTestOnlyV1(input:PersistCustomerNativeRuntimeInputV1):Promise<PersistCustomerNativeRuntimeResultV1>{
  return await persistNativePair(input,false) as PersistCustomerNativeRuntimeResultV1;
}
export async function persistCookCustomerNativeFirstPairTestOnlyV1(input:PersistCustomerNativeRuntimeInputV1&{cook_lineage:CookNativeLineageV1}):Promise<CookNativePersistResultV1>{
  if(process.env.GEOX_COOK_TEST_ONLY!=="YES"||input.runtime_chain_id!==COOK_NATIVE_RUNTIME_CHAIN_V1||Object.keys(input.scope).length!==6||!exactScope(input.scope,COOK_AWDB_TEST_SCOPE_V1)||input.previous_state_record_ref!==null||input.previous_state_record_hash!==null||!input.customer_config)
    fail("COOK_NATIVE_FIRST_PAIR_EXACT_TEST_SCOPE_REQUIRED");
  const l=input.cook_lineage,t=iso(input.state.logical_time);
  if(!l||l.reference_time_semantics!=="MODEL_PROJECTED_NEXT_UTC_HOUR_NOT_OBSERVED_CURRENT_STATE"||
    ![l.saved_replay_sha256,l.forecast_artifact_sha256,l.source_manifest_sha256,l.decoded_series_sha256].every(x=>typeof x==="string"&&/^sha256:[a-f0-9]{64}$/.test(x))||
    !/^test:sha256:[a-f0-9]{64}$/.test(l.saved_state_ref)||iso(l.source_cycle)!==l.source_cycle||iso(l.actual_local_available_at)!==l.actual_local_available_at||iso(l.actual_computed_at)!==l.actual_computed_at||
    l.source_cycle>l.actual_local_available_at||l.actual_local_available_at>t||l.actual_computed_at<l.actual_local_available_at||Date.parse(l.actual_computed_at)>Date.now()||Date.parse(t)>Date.now()||
    input.forecast.forcing.some(f=>f.issued_at!==l.source_cycle||f.available_at!==l.actual_local_available_at))
    fail("COOK_NATIVE_FIRST_PAIR_LINEAGE_OR_TIME_INVALID");
  const c=validateCustomerScalarRuntimeConfigV1(input.customer_config);
  readCustomerScalarStateV1(input.state,c.config_hash);
  const exact=executeCustomerPure72hForecastV1({customer_config:c.config,source:input.state,forcing:input.forecast.forcing});
  if(semanticHashV1(exact)!==semanticHashV1(input.forecast))fail("COOK_NATIVE_FORECAST_RECOMPUTATION_MISMATCH");
  const parameter_sources={...input.parameter_sources,cook_test_lineage:structuredClone(l)};
  return await persistNativePair({...input,parameter_sources},true) as CookNativePersistResultV1;
}
// Cook successor composition: model-only propagation of already-issued forcing
// followed by a new native CAP04 forecast. No observation or action promotion.
// The trusted local GFS capture/decoder must supply the actual retained source
// identity and decoded rows. This seam is not a raw-byte qualification service.
export type CookNativeContinuationSourceV1={
  cycle:string;available_at:string;manifest_sha256:string;series_sha256:string;
};
export type CookNativeContinuationRowV1={
  end:string;precip_mm:number;et0_signed_mm:number;
  temperature_c:number;rh_pct:number;wind_2m_m_s:number;solar_mj_m2:number;
};
export type CookNativeContinuationForcingV1={
  logical_time:string;source:CookNativeContinuationSourceV1;
  rows:readonly CookNativeContinuationRowV1[];
};
export function composeCookNativeContinuationTestOnlyV1(input:CookNativeContinuationForcingV1&{
  previous_config:CustomerScalarRuntimeConfigV1;previous_state:CustomerScalarStateV1;previous_forecast:Forecast;
}){
  const old=validateCustomerScalarRuntimeConfigV1(input.previous_config);
  const prior=readCustomerScalarStateV1(input.previous_state,old.config_hash);
  const t=iso(input.logical_time),source=input.source,H=3600000;
  if(!exactScope(old.config.scope,COOK_AWDB_TEST_SCOPE_V1)||!exactScope(input.previous_state.scope,COOK_AWDB_TEST_SCOPE_V1)||
    prior.state_kind!=="PRIOR_DRIVEN_NO_ASSIMILATION"||t!==input.logical_time||!t.endsWith(":00:00.000Z")||
    !source||iso(source.cycle)!==source.cycle||iso(source.available_at)!==source.available_at||
    ![source.manifest_sha256,source.series_sha256].every(x=>typeof x==="string"&&/^sha256:[a-f0-9]{64}$/.test(x))||
    source.cycle>source.available_at||source.available_at<=prior.logical_time||
    t!==new Date(Math.ceil(Date.parse(source.available_at)/H)*H).toISOString())
    fail("COOK_NATIVE_CONTINUATION_SOURCE_OR_SCOPE_INVALID");
  const hours=(Date.parse(t)-Date.parse(prior.logical_time))/H;
  if(!Number.isInteger(hours)||hours<1||hours>24)fail("COOK_NATIVE_CONTINUATION_BRIDGE_OUTSIDE_BOUND");
  const oldForecast=executeCustomerPure72hForecastV1({customer_config:old.config,source:input.previous_state,forcing:input.previous_forecast.forcing});
  if(semanticHashV1(oldForecast)!==semanticHashV1(input.previous_forecast)||
    oldForecast.forcing.some(f=>f.issued_at>source.cycle))
    fail("COOK_NATIVE_CONTINUATION_PREDECESSOR_FORECAST_INVALID");
  const config={...old.config,effective_until:new Date(Date.parse(t)+72*H).toISOString()};
  const checked=validateCustomerScalarRuntimeConfigV1(config);
  if(semanticHashV1(checked.math_config)!==semanticHashV1(old.math_config))fail("COOK_NATIVE_CONTINUATION_PARAMETER_CHANGE_DENIED");
  const carry={kind:"TEST_ONLY_CONFIG_WINDOW_EXTENSION_EXACT_STORAGE_TRANSFER",old_state_ref:prior.state_ref,
    old_config_hash:old.config_hash,new_config_hash:checked.config_hash,storage_mm:prior.storage_mm,
    storage_variance_mm2:prior.storage_variance_mm2,previous_forecast_hash:oldForecast.forecast_hash};
  let previous={config_hash:checked.config_hash,logical_time:prior.logical_time,state_ref:"test:"+semanticHashV1(carry),storage_mm:prior.storage_mm,storage_variance_mm2:prior.storage_variance_mm2};
  const bridge=oldForecast.forcing.slice(0,hours).map(f=>{
    const state=executeCustomerHourlyWaterBalanceV1({customer_config:config,previous,interval_start_exclusive:f.interval_start,
      interval_end_inclusive:f.interval_end,gross_rainfall_mm_decimal:f.precipitation_assumption_mm,
      historical_et0_mm_decimal:f.et0_assumption_mm,crop_stage_code:config.crop_stage_code,kc_decimal:config.kc_decimal,
      rainfall_source_ref:f.weather_source_ref,et0_source_ref:f.et0_source_ref,
      irrigation_zero_source_ref:"test:cook-rainfed-zero-irrigation-scenario-not-executed-irrigation-fact"});
    if(state.mass_balance_trace.mass_balance_error_mm!=="0.000000")fail("COOK_NATIVE_CONTINUATION_MASS_BALANCE");
    const s=readCustomerScalarStateV1(state,checked.config_hash);
    previous={config_hash:checked.config_hash,logical_time:s.logical_time,state_ref:s.state_ref,storage_mm:s.storage_mm,storage_variance_mm2:s.storage_variance_mm2};
    return {state,forcing:f};
  });
  const state=bridge[bridge.length-1].state;
  const rows=input.rows.filter(r=>r.end>t);
  if(rows.length<72)fail("COOK_NATIVE_CONTINUATION_FUTURE_INCOMPLETE");
  const forcing:CustomerForecastForcingPointV1[]=rows.slice(0,72).map((row,i)=>{
    if(row.end!==new Date(Date.parse(t)+(i+1)*H).toISOString()||
      ![row.precip_mm,row.et0_signed_mm,row.temperature_c,row.rh_pct,row.wind_2m_m_s,row.solar_mj_m2].every(Number.isFinite)||
      row.precip_mm<0||row.rh_pct<0||row.rh_pct>100||row.wind_2m_m_s<0||row.solar_mj_m2<0)
      fail("COOK_NATIVE_CONTINUATION_FUTURE_ROW_INVALID");
    const ref=(kind:string)=>"test:"+semanticHashV1({source_manifest_sha256:source.manifest_sha256,decoded_series_sha256:source.series_sha256,kind,row});
    return {horizon_hour:i+1,interval_start:new Date(Date.parse(row.end)-H).toISOString(),interval_end:row.end,target_time:row.end,
      precipitation_assumption_mm:row.precip_mm.toFixed(6),et0_assumption_mm:Math.max(0,row.et0_signed_mm).toFixed(6),
      crop_stage_code:config.crop_stage_code,kc:config.kc_decimal,weather_source_ref:ref("GFS_PRECIPITATION"),
      et0_source_ref:ref("NATIVE_ASCE_ET0_EVAPORATIVE_LOSS"),issued_at:source.cycle,available_at:source.available_at};
  });
  const forecast=executeCustomerPure72hForecastV1({customer_config:config,source:state,forcing});
  return {state,forecast,config,carry,bridge,source:structuredClone(source),
    state_semantics:"MODEL_PROPAGATED_FROM_PREVIOUS_ISSUED_FORECAST_NOT_OBSERVED" as const,
    assimilation:"NOT_APPLIED_POINT_SUPPORT_NOT_ROOT_ZONE" as const};
}
// The existing append-only Cook role reads the exact visible pair and reuses
// the same atomic writer. A concurrent advance is rejected by predecessor CAS.
// No bootstrap, automatic scheduler, authority grant or production activation.
export async function persistCookCustomerNativeContinuationTestOnlyV1(input:CookNativeContinuationForcingV1&{
  pool:Pool;previous_pair:CustomerNativeExactPairV1;
  parameter_sources:CustomerNativeParameterSourceResolutionV1;
  prepared_artifact_sha256:string;expected_state_ref:string;expected_forecast_hash:string;
}):Promise<CookNativePersistResultV1>{
  if(process.env.GEOX_COOK_TEST_ONLY!=="YES"||process.env.MCFT_I1_TEST_ONLY!=="1"||
    Date.parse(input.logical_time)>Date.now()||!/^sha256:[a-f0-9]{64}$/.test(input.prepared_artifact_sha256))fail("COOK_NATIVE_CONTINUATION_TEST_ONLY_OR_NOT_DUE");
  const old=await new PostgresFieldTwinSnapshotRepositoryV1(input.pool).withReadOnlyRequestSnapshot(COOK_AWDB_TEST_SCOPE_V1,async context=>{
    const identity=(await context.client.query("SELECT current_database() db,session_user::text login,current_user::text role")).rows[0];
    if(identity?.db!==COOK_AWDB_TEST_DB_V1||identity.login!==COOK_AWDB_TEST_ROLE_V1||identity.role!==identity.login)
      fail("COOK_NATIVE_EXISTING_APPEND_ONLY_WRITER_REQUIRED");
    return readCustomerNativeRuntimeSnapshotV1(context,COOK_NATIVE_RUNTIME_CHAIN_V1,input.previous_pair);
  });
  if(!old.scenario_config)fail("COOK_NATIVE_CONTINUATION_PREDECESSOR_CONFIG_REQUIRED");
  const run=composeCookNativeContinuationTestOnlyV1({...input,previous_config:old.scenario_config,
    previous_state:old.state as unknown as CustomerScalarStateV1,previous_forecast:old.forecast as unknown as Forecast});
  if(run.state.state_ref!==input.expected_state_ref||run.forecast.forecast_hash!==input.expected_forecast_hash)fail("COOK_NATIVE_CONTINUATION_PREPARED_RESULT_MISMATCH");
  const parameter_sources={...input.parameter_sources,cook_test_continuation_lineage:{
    prepared_artifact_sha256:input.prepared_artifact_sha256,
    previous_pair:structuredClone(input.previous_pair),previous_state_ref:old.state.state_ref,previous_forecast_hash:old.forecast.forecast_hash,
    source:run.source,carry:run.carry,bridge:run.bridge,state_semantics:run.state_semantics,assimilation:run.assimilation,
    source_verification:"CALLER_RETAINED_GFS_DECODE_IDENTITY_NOT_INDEPENDENT_RAW_QUALIFICATION"
  }};
  return await persistNativePair({pool:input.pool,scope:COOK_AWDB_TEST_SCOPE_V1,runtime_chain_id:COOK_NATIVE_RUNTIME_CHAIN_V1,
    state:run.state,forecast:run.forecast,customer_config:run.config,parameter_sources,
    selected_evidence_refs:[],previous_state_record_ref:input.previous_pair.state_record_ref,
    previous_state_record_hash:input.previous_pair.state_record_hash},true) as CookNativePersistResultV1;
}
async function persistNativePair(input:PersistCustomerNativeRuntimeInputV1,cook:boolean):Promise<PersistCustomerNativeRuntimeResultV1|CookNativePersistResultV1>{
  if(process.env.MCFT_I1_TEST_ONLY!=="1")fail("CUSTOMER_NATIVE_TEST_ONLY_PERSISTENCE_ENV_REQUIRED");
  if(!/^test:[A-Za-z0-9_.:-]{8,160}$/.test(input.runtime_chain_id))fail("CUSTOMER_NATIVE_RUNTIME_CHAIN_ID_INVALID");
  const state=input.state as unknown as Record<string,unknown>;const forecast=input.forecast as unknown as Record<string,unknown>;
  if(state.test_only!==true||state.formal_eligible!==false||state.is_simulated!==true||!exactScope((state.scope??{}) as Record<string,unknown>,input.scope))
    fail("CUSTOMER_NATIVE_STATE_NOT_TEST_ONLY_OR_SCOPE_MISMATCH");
  if(forecast.test_only!==true||forecast.formal_eligible!==false||forecast.is_simulated!==true||forecast.scenario_eligible!==false||
    !exactScope((forecast.scope??{}) as Record<string,unknown>,input.scope))fail("CUSTOMER_NATIVE_FORECAST_NOT_TEST_ONLY_OR_SCOPE_MISMATCH");
  const logicalTime=iso(state.logical_time);
  if(iso(forecast.issued_at)!==logicalTime||state.config_hash!==forecast.config_hash||
    !exactScope(input.parameter_sources.scope as unknown as Record<string,unknown>,input.scope)||
    input.parameter_sources.logical_time!==logicalTime||input.parameter_sources.runtime_config_buildable!==false)
    fail("CUSTOMER_NATIVE_STATE_FORECAST_BINDING_MISMATCH");
  if(typeof state.state_ref!=="string"||state.state_ref.length===0||forecast.source_state_ref!==state.state_ref)
    fail("CUSTOMER_NATIVE_FORECAST_SOURCE_STATE_MISMATCH");
  const points=forecast.points;
  if(!Array.isArray(points)||points.length!==72||points.some((point:any,index:number)=>point.horizon_hour!==index+1||point.mass_balance_error_mm!=="0.000000"))
    fail("CUSTOMER_NATIVE_FORECAST_72H_CONTRACT_INVALID");
  const boundConfig=input.customer_config===undefined?null:validateCustomerScalarRuntimeConfigV1(input.customer_config);
  if(boundConfig&&(boundConfig.config_hash!==state.config_hash||!exactScope(boundConfig.config.scope,input.scope)||
    boundConfig.config.effective_from>logicalTime||boundConfig.config.effective_until<new Date(Date.parse(logicalTime)+72*3600000).toISOString()))
    fail("PV03_PERSISTED_CONFIG_BINDING_MISMATCH");
  const stateSemantic:FactPayload={
    schema_version:"mcft_customer_native_state_fact_v1",object_type:"mcft_customer_native_state_fact_v1",
    scope:input.scope,runtime_chain_id:input.runtime_chain_id,logical_time:logicalTime,config_hash:state.config_hash,
    previous_state_record_ref:input.previous_state_record_ref,previous_state_record_hash:input.previous_state_record_hash,
    state:input.state,parameter_source_resolution:input.parameter_sources,selected_evidence_refs:[...input.selected_evidence_refs],
    ...(boundConfig?{scenario_config:boundConfig.config}:{}),
    test_only:true,formal_eligible:false,production_eligible:false,is_simulated:true,
  };
  const stateFact=buildFact("mcft_customer_native_state_fact_v1","mcft_customer_state",stateSemantic,logicalTime);
  const forecastSemantic:FactPayload={
    schema_version:"mcft_customer_native_forecast_fact_v1",object_type:"mcft_customer_native_forecast_fact_v1",
    scope:input.scope,runtime_chain_id:input.runtime_chain_id,logical_time:logicalTime,config_hash:forecast.config_hash,
    source_state_record_ref:stateFact.ref.object_ref,source_state_record_hash:stateFact.ref.object_hash,forecast:input.forecast,
    parameter_source_resolution:input.parameter_sources,selected_evidence_refs:[...input.selected_evidence_refs],
    test_only:true,formal_eligible:false,production_eligible:false,is_simulated:true,
  };
  const forecastFact=buildFact("mcft_customer_native_forecast_fact_v1","mcft_customer_forecast",forecastSemantic,logicalTime);
  const client=await input.pool.connect();let status:"INSERTED"|"EXISTING_IDEMPOTENT_SUCCESS"="INSERTED";
  try{
    await client.query("BEGIN");
    const identity=await client.query<{session_user:string;current_user:string;superuser:boolean;schema_create:boolean;facts_insert:boolean;facts_update:boolean;facts_delete:boolean}>(
      `SELECT session_user::text AS session_user,current_user::text AS current_user,role.rolsuper AS superuser,
        pg_catalog.has_schema_privilege(current_user,'public','CREATE') AS schema_create,
        pg_catalog.has_table_privilege(current_user,'public.facts','INSERT') AS facts_insert,
        pg_catalog.has_table_privilege(current_user,'public.facts','UPDATE') AS facts_update,
        pg_catalog.has_table_privilege(current_user,'public.facts','DELETE') AS facts_delete
       FROM pg_catalog.pg_roles role WHERE role.rolname=current_user`);
    const db=identity.rows[0];
    if(!cook){
      if(!db||db.session_user!=="geox_runtime_v1"||db.current_user!=="geox_runtime_v1"||db.superuser||db.schema_create||!db.facts_insert)
        fail("CUSTOMER_NATIVE_TEST_WRITER_ROLE_INVALID");
    }else{
      const check=await client.query(`SELECT current_database() db,
        NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls) AS safe,
        NOT EXISTS (SELECT 1 FROM pg_auth_members WHERE member=pg_roles.oid) AS no_membership,
        NOT has_table_privilege(current_user,'public.facts','TRUNCATE,TRIGGER,REFERENCES') AS no_extra_facts_privilege,
        to_regclass('public.twin_fact_visibility_epoch_v1') IS NOT NULL AND to_regclass('public.twin_fact_visibility_index_v1') IS NOT NULL AS visibility_present
        FROM pg_roles WHERE rolname=current_user`);
      const c=check.rows[0];
      if(!db||db.session_user!==COOK_AWDB_TEST_ROLE_V1||db.current_user!==COOK_AWDB_TEST_ROLE_V1||db.superuser||db.schema_create||!db.facts_insert||db.facts_update||db.facts_delete||c?.db!==COOK_AWDB_TEST_DB_V1||c.safe!==true||c.no_membership!==true||c.no_extra_facts_privilege!==true)
        fail("COOK_NATIVE_EXISTING_APPEND_ONLY_WRITER_REQUIRED");
      if(!c.visibility_present)fail("COOK_NATIVE_CAP07_VISIBILITY_REQUIRED");
      const meta=(await client.query(`SELECT bool_and(has_table_privilege(current_user,c.oid,'SELECT') AND NOT has_table_privilege(current_user,c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES')) safe,count(*)::int n FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace WHERE ns.nspname='public' AND c.relname IN ('twin_fact_visibility_epoch_v1','twin_fact_visibility_index_v1')`)).rows[0];
      if(meta?.safe!==true||meta.n!==2)fail("COOK_NATIVE_CAP07_METADATA_READONLY_REQUIRED");
    }
    const lockKey=[input.scope.tenant_id,input.scope.project_id,input.scope.group_id,input.scope.field_id,input.scope.season_id,input.scope.zone_id,input.runtime_chain_id].join("|");
    await client.query("SELECT pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended($1,0))",[lockKey]);
    const existing=await client.query<FactRow>(
      `SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])`,
      [[stateFact.fact_id,forecastFact.fact_id]]);
    if(existing.rowCount===2){
      const byId=new Map(existing.rows.map(row=>[row.fact_id,row]));
      if(!sameFact(byId.get(stateFact.fact_id)!,stateFact)||!sameFact(byId.get(forecastFact.fact_id)!,forecastFact))
        fail("CUSTOMER_NATIVE_FACT_IDENTITY_CONFLICT");
      status="EXISTING_IDEMPOTENT_SUCCESS";
    }else if(existing.rowCount!==0)fail("CUSTOMER_NATIVE_PARTIAL_FACT_PAIR_INVALID");
    else{
      const latest=await client.query<FactRow>(
        `SELECT fact_id,occurred_at,source,record_json FROM public.facts
          WHERE record_json->>'type'='mcft_customer_native_state_fact_v1'
            AND record_json#>>'{payload,runtime_chain_id}'=$1
            AND record_json#>>'{payload,scope,tenant_id}'=$2
            AND record_json#>>'{payload,scope,project_id}'=$3
            AND record_json#>>'{payload,scope,group_id}'=$4
            AND record_json#>>'{payload,scope,field_id}'=$5
            AND record_json#>>'{payload,scope,season_id}'=$6
            AND record_json#>>'{payload,scope,zone_id}'=$7
          ORDER BY (record_json#>>'{payload,logical_time}')::timestamptz DESC,fact_id ASC LIMIT 1${cook?"":" FOR UPDATE"}`,
        [input.runtime_chain_id,input.scope.tenant_id,input.scope.project_id,input.scope.group_id,input.scope.field_id,input.scope.season_id,input.scope.zone_id]);
      if(input.previous_state_record_ref===null){
        if(input.previous_state_record_hash!==null||latest.rowCount!==0)fail("CUSTOMER_NATIVE_CHAIN_INITIAL_PREDECESSOR_INVALID");
      }else{
        if(!input.previous_state_record_hash||latest.rowCount!==1)fail("CUSTOMER_NATIVE_CHAIN_PREDECESSOR_MISSING");
        const previous=parseRecord(latest.rows[0].record_json);const payload=parseRecord(previous?.payload);
        if(payload?.object_id!==input.previous_state_record_ref||payload?.determinism_hash!==input.previous_state_record_hash||
          iso(payload?.logical_time)>=logicalTime)fail("CUSTOMER_NATIVE_CHAIN_PREDECESSOR_MISMATCH");
      }
      await insertExact(client,stateFact);await insertExact(client,forecastFact);
    }
    const visibility=await client.query<{count:string}>(
      `SELECT pg_catalog.count(*)::text AS count FROM public.twin_fact_visibility_index_v1
        WHERE visibility_epoch_id=(SELECT visibility_epoch_id FROM public.twin_fact_visibility_epoch_v1 WHERE status='ACTIVE')
          AND fact_id=ANY($1::text[])`,
      [[stateFact.fact_id,forecastFact.fact_id]]);
    if(visibility.rows[0]?.count!=="2")fail("CUSTOMER_NATIVE_FACT_VISIBILITY_NOT_EXACT");
    await client.query("COMMIT");
    return {status,test_only:true,production_eligible:false,runtime_chain_id:input.runtime_chain_id,
      state_record:stateFact.ref,forecast_record:forecastFact.ref,previous_state_record_ref:input.previous_state_record_ref,
      visibility_metadata:"CAP07_FACT_INSERT_TRIGGER_VERIFIED",
      writer_authority:cook?"COOK_TEST_ONLY_APPEND_ONLY_EXISTING_ROLE":"TEST_ONLY_GENERAL_RUNTIME_ROLE_NOT_PRODUCTION_RESTRICTED",
      database_identity:{session_user:db.session_user,current_user:db.current_user,facts_insert:true,facts_update:db.facts_update,
        facts_delete:db.facts_delete,schema_create:false,superuser:false}};
  }catch(error){await client.query("ROLLBACK").catch(()=>undefined);throw error;}
  finally{client.release();}
}
