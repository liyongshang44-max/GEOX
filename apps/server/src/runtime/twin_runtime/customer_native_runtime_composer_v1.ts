// Isolated customer composition. Uses I1 and I2 native functions, not acceptance programs.
// No scheduler, writer, production promotion, or historical canonical record impersonation.
import type { Pool } from "pg";
import { freezeCustomerSoilEvidenceV1,type CustomerSoilMeasurementBindingV1 } from "./customer_soil_evidence_ingress_v1.js";
import type { ShadowOnlineBoundaryV1 } from "./ports.js";
import { validateCustomerScalarRuntimeConfigV1,type CustomerScalarRuntimeConfigV1 } from "../../domain/twin_runtime/customer_scalar_runtime_config_v1.js";
import { buildBootstrapWaterPriorV1 } from "../../domain/soil_water/bootstrap_water_prior_v1.js";
import { executeCustomerHourlyWaterBalanceV1 } from "../../domain/soil_water/hourly_water_balance_v1.js";
import { readCustomerScalarStateV1,assimilateCustomerScalarTestV1,type CustomerScalarStateV1,type CustomerScalarObservationV1,type SyntheticRootZoneOperatorV1 } from "../../domain/soil_water/customer_scalar_assimilation_v1.js";
import { executeCustomerPure72hForecastV1,type CustomerForecastForcingPointV1 } from "../../domain/twin_runtime/pure_72h_forecast_math_v1.js";
import { semanticHashV1 } from "../../domain/twin_runtime/canonical_identity_v1.js";
import { resolveCustomerNativeParameterSourcesV1 } from "./customer_native_parameter_source_resolver_v1.js";
type HistoricalForcingV1={interval_start:string;interval_end:string;available_at:string;
  rainfall_mm:string;et0_mm:string;rainfall_source_ref:string;et0_source_ref:string;irrigation_zero_source_ref:string};
type Inputs={
  pool:Pool; boundary:ShadowOnlineBoundaryV1;
  bindings:readonly CustomerSoilMeasurementBindingV1[];
  customer_config:CustomerScalarRuntimeConfigV1;
  initialization:{kind:"WEAK_BOOTSTRAP"}|{kind:"CONTINUATION";previous:CustomerScalarStateV1};
  historical:HistoricalForcingV1;
  future:readonly CustomerForecastForcingPointV1[];
  synthetic_root_mean?:{observation:CustomerScalarObservationV1;operator:SyntheticRootZoneOperatorV1};
};
function iso(t:string){return typeof t==="string"&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString()===t;}
function sameScope(a:Record<string,unknown>,b:Record<string,unknown>){
  return ["tenant_id","project_id","group_id","field_id","season_id","zone_id"].every(k=>typeof a[k]==="string"&&a[k]===b[k]);
}
export async function composeCustomerNativeRuntimeV1(input:Inputs){
  const {config,config_hash,math_config}=validateCustomerScalarRuntimeConfigV1(input.customer_config);
  const end=input.boundary.logical_time;
  if(!iso(end)||!end.endsWith(":00:00.000Z")||input.boundary.interval_seconds!==3600||
      !sameScope(config.scope,input.boundary.scope))throw Error("CUSTOMER_COMPOSER_SCOPE_OR_BOUNDARY_INVALID");
  const start=new Date(Date.parse(end)-3600000).toISOString();
  const h=input.historical;
  if(h.interval_start!==start||h.interval_end!==end||!iso(h.available_at)||h.available_at<end||h.available_at>end)
    throw Error("CUSTOMER_COMPOSER_HISTORICAL_FORCING_TIME_INVALID");
  for(const v of [h.rainfall_mm,h.et0_mm])if(typeof v!=="string"||!/^(0|[1-9][0-9]*)\.[0-9]{6}$/.test(v))
    throw Error("CUSTOMER_COMPOSER_HISTORICAL_FORCING_MISSING");
  const parameter_source_resolution=await resolveCustomerNativeParameterSourcesV1({pool:input.pool,scope:config.scope,logical_time:end,bindings:input.bindings});
  const evidence=await freezeCustomerSoilEvidenceV1({pool:input.pool,boundary:input.boundary,bindings:input.bindings,test_only:true});
  const retained=evidence.records.map(r=>{
    if(!r||r.is_simulated!==true||r.formal_eligible!==false||!sameScope(config.scope,r))throw Error("CUSTOMER_COMPOSER_EVIDENCE_SCOPE_INVALID");
    const p=r.canonical_payload as Record<string,unknown>;
    if(p.spatial_support!=="POINT_SUPPORT"||p.direct_root_zone_equivalence!==false)throw Error("CUSTOMER_COMPOSER_POINT_CONTRACT_INVALID");
    return {source_record_id:r.source_record_id,source_record_hash:r.source_record_hash,binding_id:r.binding_id,
      value_fraction:p.value,measurement_depth_mm:p.measurement_depth_mm,quality:r.quality,role_time:r.role_time,
      source_payload:r.source_payload,disposition:"RETAINED_NOT_ROOT_ZONE_ASSIMILATED" as const,
      reason:"POINT_TO_ROOT_ZONE_MAPPING_NOT_ESTABLISHED"};
  });
  let previous:{config_hash:string;logical_time:string;state_ref:string;storage_mm:string;storage_variance_mm2:string};
  let initialization;
  if(input.initialization.kind==="CONTINUATION"){
    const p=input.initialization.previous;
    if(!sameScope(config.scope,p.scope))throw Error("CUSTOMER_COMPOSER_PREVIOUS_SCOPE_INVALID");
    const s=readCustomerScalarStateV1(p,config_hash);
    if(s.logical_time!==start)throw Error("CUSTOMER_COMPOSER_PREVIOUS_TIME_MISMATCH");
    previous={config_hash,logical_time:start,state_ref:s.state_ref,storage_mm:s.storage_mm,storage_variance_mm2:s.storage_variance_mm2};
    initialization={kind:"EXACT_PREVIOUS_COMPUTED_STATE",previous_ref:s.state_ref};
  }else{
    const depth=Number(math_config.root_zone_depth_mm);
    const prior=buildBootstrapWaterPriorV1({root_zone_depth_mm:depth,
      field_capacity_fraction:Number(config.hydraulic.field_capacity_fraction.value),
      wilting_point_fraction:Number(config.hydraulic.wilting_point_fraction.value),
      saturation_fraction:Number(config.hydraulic.saturation_fraction.value)});
    initialization={kind:"WEAK_BOOTSTRAP_NOT_OBSERVED",scope:config.scope,config_hash,logical_time:start,prior};
    previous={config_hash,logical_time:start,state_ref:"test:"+semanticHashV1(initialization),
      storage_mm:(prior.mean*depth).toFixed(6),storage_variance_mm2:(prior.variance*depth**2).toFixed(12)};
  }
  const propagated=executeCustomerHourlyWaterBalanceV1({customer_config:config,previous,
    interval_start_exclusive:start,interval_end_inclusive:end,gross_rainfall_mm_decimal:h.rainfall_mm,
    historical_et0_mm_decimal:h.et0_mm,crop_stage_code:config.crop_stage_code,kc_decimal:config.kc_decimal,
    rainfall_source_ref:h.rainfall_source_ref,et0_source_ref:h.et0_source_ref,irrigation_zero_source_ref:h.irrigation_zero_source_ref});
  const update=input.synthetic_root_mean?assimilateCustomerScalarTestV1({customer_config:config,prior:propagated,...input.synthetic_root_mean}):null;
  if(input.synthetic_root_mean&&!update?.applied_state)throw Error("CUSTOMER_COMPOSER_SYNTHETIC_UPDATE_NOT_APPLIED");
  const selected:CustomerScalarStateV1=update?.applied_state??propagated;
  const forecast=executeCustomerPure72hForecastV1({customer_config:config,source:selected,forcing:input.future});
  const result={schema_version:"mcft_customer_native_runtime_composition_v1" as const,test_only:true as const,
    production:false as const,formal_eligible:false as const,scope:config.scope,config_hash,logical_time:end,
    initialization,previous,parameter_source_resolution,retained_observations:retained,excluded_observations:evidence.rejected,
    selected_evidence_refs:evidence.frozen.selected.map(r=>r.evidence_ref),
    propagated,assimilation:update,state:selected,forecast,
    persistence_status:"NOT_PERSISTED_BY_COMPOSER" as const,
    product_read_status:"NOT_READ_BY_COMPOSER" as const,
    limitations:["TEST_PARAMETER_SOURCES_ONLY","CUSTOMER_PARAMETER_SOURCES_INCOMPLETE","POINT_SUPPORT_NOT_ROOT_ZONE","PARAMETER_UNCERTAINTY_NOT_PROPAGATED","LEGACY_ET_STORAGE_LIMIT_ONLY","NO_PRODUCTION_OR_ACTION_AUTHORITY"]};
  return {...result,composition_hash:semanticHashV1(result)};
}

// PV03 scientific research path: bind native context before computing. This is
// deliberately NOT the PV02 persistence writer or a production state promotion.
import { bindPv03ScientificContextV1 } from "./customer_native_parameter_source_resolver_v1.js";
import { executePv03ResearchScenariosV1 } from "../../domain/twin_runtime/pure_72h_forecast_math_v1.js";
export async function composePv03ScientificResearchScenariosV1(input:Parameters<typeof executePv03ResearchScenariosV1>[0]&{
  pool:Pool;bindings:readonly CustomerSoilMeasurementBindingV1[];
}){
  const bound=await bindPv03ScientificContextV1({pool:input.pool,scientific_config:input.scientific_config,bindings:input.bindings});
  if(!bound.context_bound||bound.compiled.status!=="RESEARCH_CALCULATION_CANDIDATE")
    return {status:"HOLD_SCIENTIFIC_RESEARCH_INPUT" as const,context:bound,scenario_set:null,test_only:true as const,production_eligible:false as const};
  const scenario_set=executePv03ResearchScenariosV1({scientific_config:bound.compiled.config,initial:input.initial,forcing:input.forcing,alternatives:input.alternatives});
  return {status:"NATIVE_CONTEXT_BOUND_RESEARCH_SCENARIOS_TEST_ONLY" as const,context:bound,scenario_set,
    context_hash:semanticHashV1(bound.native_context),test_only:true as const,production_eligible:false as const,
    formal_eligible:false as const,operational_prediction_authorized:false as const};
}

// PV03 bounded, isolated TEST_ONLY continuous runtime. No caller/production route.
import { PostgresFieldTwinSnapshotRepositoryV1 } from "../../repositories/field_twin_read_model/postgres_field_twin_snapshot_repository_v1.js";
import { readCustomerNativeRuntimeSnapshotV1 } from "../../repositories/field_twin_read_model/postgres_customer_native_runtime_read_repository_v1.js";
import { persistCustomerNativeRuntimeTestOnlyV1 } from "../../persistence/twin_runtime/postgres_customer_native_runtime_repository_v1.js";
import { setTimeout as waitPv03V1 } from "node:timers/promises";
type TickConfigV1={pool:Pool;runtime_chain_id:string;customer_config:CustomerScalarRuntimeConfigV1;bootstrap_logical_time:string};
type TickForcingV1={historical:HistoricalForcingV1;future:readonly CustomerForecastForcingPointV1[];bindings:readonly CustomerSoilMeasurementBindingV1[]};
function checkedHourPv03V1(t:string){
  if(!iso(t)||!t.endsWith(":00:00.000Z"))throw Error("PV03_LOGICAL_HOUR_INVALID");
  return t;
}
const nextHourPv03V1=(t:string)=>new Date(Date.parse(checkedHourPv03V1(t))+3600000).toISOString();
async function requireIsolatedRuntimePv03V1(input:TickConfigV1){
  if(process.env.MCFT_I1_TEST_ONLY!=="1"||!/^test:[A-Za-z0-9_.:-]{8,160}$/.test(input.runtime_chain_id))
    throw Error("PV03_ISOLATED_TEST_RUNTIME_REQUIRED");
  validateCustomerScalarRuntimeConfigV1(input.customer_config);
  checkedHourPv03V1(input.bootstrap_logical_time);
  const id=(await input.pool.query("SELECT current_database() AS db,session_user::text AS session_user,current_user::text AS current_user")).rows[0];
  if(!id||id.db!=="geox_pv02_i1_test"||id.session_user!=="geox_runtime_v1"||id.current_user!=="geox_runtime_v1")
    throw Error("PV03_ISOLATED_TEST_DATABASE_REQUIRED");
}
async function latestPv03V1(input:TickConfigV1){
  const scope=input.customer_config.scope;
  const {config_hash}=validateCustomerScalarRuntimeConfigV1(input.customer_config);
  return new PostgresFieldTwinSnapshotRepositoryV1(input.pool).withReadOnlyRequestSnapshot(scope,async context=>{
    let read:Awaited<ReturnType<typeof readCustomerNativeRuntimeSnapshotV1>>;
    try{read=await readCustomerNativeRuntimeSnapshotV1(context,input.runtime_chain_id);}
    catch(error){
      if(!(error instanceof Error)||error.message!=="CUSTOMER_NATIVE_RUNTIME_NOT_FOUND")throw error;
      // Missing paired read is not permission to bootstrap over a partial or invisible pair.
      const result=await context.client.query<{n:string}>(
        `SELECT count(*)::text AS n FROM public.facts WHERE
         record_json->>'type' IN ('mcft_customer_native_state_fact_v1','mcft_customer_native_forecast_fact_v1')
         AND record_json#>>'{payload,runtime_chain_id}'=$1 AND record_json#>>'{payload,scope,tenant_id}'=$2
         AND record_json#>>'{payload,scope,project_id}'=$3 AND record_json#>>'{payload,scope,group_id}'=$4
         AND record_json#>>'{payload,scope,field_id}'=$5 AND record_json#>>'{payload,scope,season_id}'=$6
         AND record_json#>>'{payload,scope,zone_id}'=$7`,
        [input.runtime_chain_id,scope.tenant_id,scope.project_id,scope.group_id,scope.field_id,scope.season_id,scope.zone_id]);
      if(result.rows[0]?.n!=="0")throw Error("PV03_INCOMPLETE_OR_INVISIBLE_CHAIN");
      return null;
    }
    const state=read.state as unknown as CustomerScalarStateV1;
    const checked=readCustomerScalarStateV1(state,config_hash);
    if(!sameScope(scope,state.scope)||typeof read.state_record.object_ref!=="string"||typeof read.state_record.object_hash!=="string"||
       checked.logical_time< input.bootstrap_logical_time)throw Error("PV03_RECOVERY_STATE_INVALID");
    return {state,logical_time:checked.logical_time,record_ref:read.state_record.object_ref,record_hash:read.state_record.object_hash,
      forecast_hash:read.forecast.forecast_hash,forcing_hash:read.forecast.forcing_hash,forecast_record_ref:read.forecast_record.object_ref};
  });
}
export async function executeCustomerNativeRuntimeTestTickV1(input:TickConfigV1 & TickForcingV1 & {logical_time:string}){
  await requireIsolatedRuntimePv03V1(input);
  const end=checkedHourPv03V1(input.logical_time),latest=await latestPv03V1(input);
  if(latest&&end===latest.logical_time){
    // Closed intervals are immutable; altered forcing or historical inputs are not an idempotent replay.
    const state=latest.state;
    if(state.schema_version!=="mcft_customer_hourly_water_balance_result_v1"||
      latest.forcing_hash!==semanticHashV1(input.future)||
      input.historical.interval_end!==end||input.historical.interval_start!==new Date(Date.parse(end)-3600000).toISOString()||
      input.historical.available_at!==end||
      state.input_sources.rainfall!==input.historical.rainfall_source_ref||state.input_sources.et0!==input.historical.et0_source_ref||
      state.input_sources.irrigation_zero!==input.historical.irrigation_zero_source_ref||
      state.mass_balance_trace.gross_rainfall_mm!==input.historical.rainfall_mm||
      state.mass_balance_trace.reference_et0_mm!==input.historical.et0_mm)throw Error("PV03_CLOSED_INTERVAL_INPUT_CONFLICT");
    return {status:"ALREADY_COMMITTED_UNCHANGED_FORCING" as const,logical_time:end,state_record_ref:latest.record_ref,forecast_record_ref:latest.forecast_record_ref,
      selected_evidence_refs:[],new_facts:0,closed_interval_reopened:false,test_only:true as const};
  }
  const expected=latest?nextHourPv03V1(latest.logical_time):input.bootstrap_logical_time;
  if(end!==expected)throw Error("PV03_LOGICAL_INTERVAL_GAP_OR_STALE");
  const slots:readonly ShadowOnlineBoundaryV1["slot_id"][]=["O00","O01","O02","O03","O04","O05","O06","O07","O08","O09","O10","O11","O12","O13","O14","O15","O16","O17","O18","O19","O20","O21","O22","O23"];
  const slot=slots[(Date.parse(end)-Date.parse(input.bootstrap_logical_time))/3600000];
  if(!slot)throw Error("PV03_TEST_SLOT_OUTSIDE_BOUNDED_WINDOW");
  const run=await composeCustomerNativeRuntimeV1({pool:input.pool,customer_config:input.customer_config,bindings:input.bindings,
    boundary:{scope:input.customer_config.scope,slot_id:slot,logical_time:end,scheduler_wall_clock_observed_at:new Date().toISOString(),interval_seconds:3600},
    initialization:latest?{kind:"CONTINUATION",previous:latest.state}:{kind:"WEAK_BOOTSTRAP"},historical:input.historical,future:input.future});
  const persisted=await persistCustomerNativeRuntimeTestOnlyV1({pool:input.pool,scope:input.customer_config.scope,runtime_chain_id:input.runtime_chain_id,
    state:run.state,forecast:run.forecast,customer_config:input.customer_config,parameter_sources:run.parameter_source_resolution,selected_evidence_refs:run.selected_evidence_refs,
    previous_state_record_ref:latest?.record_ref??null,previous_state_record_hash:latest?.record_hash??null});
  return {status:persisted.status,logical_time:end,state_record_ref:persisted.state_record.object_ref,forecast_record_ref:persisted.forecast_record.object_ref,
    previous_state_record_ref:latest?.record_ref??null,selected_evidence_refs:run.selected_evidence_refs,forecast_points:run.forecast.points.length,
    new_facts:persisted.status==="INSERTED"?2:0,closed_interval_reopened:false,test_only:true as const};
}
function transientPv03V1(e:unknown){
  const code=(e as {code?:unknown})?.code;
  // node-postgres may surface a severed pooled socket without a SQLSTATE/code.
  // Only this exact driver message is treated as transient; other unclassified
  // database errors remain fatal and cannot advance the logical cursor.
  return (typeof code==="string"&&["ECONNREFUSED","ECONNRESET","ETIMEDOUT","EPIPE","57P01","57P02","57P03","08001","08006"].includes(code))||
    (e instanceof Error&&e.message==="Connection terminated unexpectedly");
}
// Shared bounded polling only; caller owns database, due-time, and authority.
export async function runCustomerNativeBoundedPollV1<T>(input:{
  max_polls:number;cadence_ms:number;step:()=>Promise<T|undefined>;
}):Promise<T|undefined>{
  if(!Number.isInteger(input.max_polls)||input.max_polls<1||input.max_polls>100000||
     !Number.isInteger(input.cadence_ms)||input.cadence_ms<50||input.cadence_ms>3600000)
    throw Error("PV03_BOUNDED_LOOP_REQUIRED");
  for(let poll=0;poll<input.max_polls;poll++){
    const result=await input.step();
    if(result!==undefined)return result;
    if(poll+1<input.max_polls)await waitPv03V1(input.cadence_ms);
  }
  return undefined;
}
export async function runCustomerNativeRuntimeTestLoopV1(input:TickConfigV1 & {
  logical_until:string;cadence_ms:number;max_polls:number;clock_mode:"ACCELERATED_TEST"|"WALL_CLOCK_TEST";
  provider:(logicalTime:string)=>Promise<TickForcingV1|null>;
}){
  checkedHourPv03V1(input.logical_until);checkedHourPv03V1(input.bootstrap_logical_time);
  if(Date.parse(input.logical_until)-Date.parse(input.bootstrap_logical_time)>23*3600000||
    input.logical_until<input.bootstrap_logical_time||!Number.isInteger(input.max_polls)||input.max_polls<1||input.max_polls>100000||
    !Number.isInteger(input.cadence_ms)||input.cadence_ms<50||input.cadence_ms>3600000||
    !["ACCELERATED_TEST","WALL_CLOCK_TEST"].includes(input.clock_mode))throw Error("PV03_BOUNDED_LOOP_REQUIRED");
  const ticks:Awaited<ReturnType<typeof executeCustomerNativeRuntimeTestTickV1>>[]=[];
  const holds:{reason:string;logical_time:string|null;observed_at:string}[]=[];
  const started_at=new Date().toISOString();
  const completed=await runCustomerNativeBoundedPollV1({max_polls:input.max_polls,cadence_ms:input.cadence_ms,step:async()=>{
    let logical:string|null=null;
    try{
      await requireIsolatedRuntimePv03V1(input);
      const latest=await latestPv03V1(input);
      if(latest&&latest.logical_time>=input.logical_until)return {status:"TARGET_REACHED" as const,started_at,finished_at:new Date().toISOString(),
        clock_mode:input.clock_mode,ticks,holds,recovered_state_record_ref:latest.record_ref,latest_logical_time:latest.logical_time,test_only:true as const,production_eligible:false as const};
      logical=latest?nextHourPv03V1(latest.logical_time):input.bootstrap_logical_time;
      if(input.clock_mode==="WALL_CLOCK_TEST"&&Date.parse(logical)>Date.now())holds.push({reason:"NOT_DUE",logical_time:logical,observed_at:new Date().toISOString()});
      else{
        const values=await input.provider(logical);
        if(values===null)holds.push({reason:"FORCING_NOT_AVAILABLE_NO_ADVANCE",logical_time:logical,observed_at:new Date().toISOString()});
        else {
          const tick=await executeCustomerNativeRuntimeTestTickV1({...input,...values,logical_time:logical});ticks.push(tick);
          if(logical===input.logical_until)return {status:"TARGET_REACHED" as const,started_at,finished_at:new Date().toISOString(),
            clock_mode:input.clock_mode,ticks,holds,recovered_state_record_ref:tick.state_record_ref,latest_logical_time:logical,test_only:true as const,production_eligible:false as const};
        }
      }
    }catch(error){
      if(!transientPv03V1(error))throw error;
      holds.push({reason:"TRANSIENT_DEPENDENCY_UNAVAILABLE_NO_ADVANCE",logical_time:logical,observed_at:new Date().toISOString()});
    }
    return undefined;
  }});
  if(completed!==undefined)return completed;
  return {status:"HOLD_POLL_BUDGET_EXHAUSTED" as const,started_at,finished_at:new Date().toISOString(),
    clock_mode:input.clock_mode,ticks,holds,test_only:true as const,production_eligible:false as const};
}
