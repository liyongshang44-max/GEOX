// I1/I2E end-to-end integration: real MQTT worker, PostgreSQL, native Evidence Ingress,
// source resolution, TEST_ONLY fact persistence and exact-scope readback. Fixtures never seed telemetry observations.
import assert from "node:assert/strict";
import Fastify from "fastify";
import { persistCustomerNativeRuntimeTestOnlyV1 } from "../../apps/server/src/persistence/twin_runtime/postgres_customer_native_runtime_repository_v1.js";
import {registerManagerCustomerNativeTwinV1,type ManagerNativeScenarioGrantV1} from "../../apps/server/src/routes/manager_customer_native_twin_v1.js";
import { PostgresMcftFieldTwinReadApiV1 } from "../../apps/server/src/services/mcft_field_twin_read_api_v1.js";
import { registerMcftFieldTwinReadRoutesV1 } from "../../apps/server/src/routes/v1/mcft_field_twin_read_v1.js";
import { composeCustomerNativeRuntimeV1,composePv03ScientificResearchScenariosV1,executeCustomerNativeRuntimeTestTickV1,runCustomerNativeRuntimeTestLoopV1 } from "../../apps/server/src/runtime/twin_runtime/customer_native_runtime_composer_v1.js";
import { spawn,execFile } from "node:child_process";
import { promisify } from "node:util";
import { createServer,createConnection,type Socket } from "node:net";
import { PV03_PARAMETER_UNITS_V1,type Pv03ParameterKeyV1,type Pv03ScientificConfigV1,type Pv03ScientificParameterV1,type Pv03SourceV1,type CustomerScalarRuntimeConfigV1 } from "../../apps/server/src/domain/twin_runtime/customer_scalar_runtime_config_v1.js";
import { bindPv03ScientificContextV1,resolveCustomerNativeParameterSourcesV1 } from "../../apps/server/src/runtime/twin_runtime/customer_native_parameter_source_resolver_v1.js";
import { digest } from "../../apps/server/src/domain/field/soil_csv_p2_v1.js";
import type { CustomerScalarObservationV1,SyntheticRootZoneOperatorV1,CustomerScalarStateV1 } from "../../apps/server/src/domain/soil_water/customer_scalar_assimilation_v1.js";
import type { CustomerForecastForcingPointV1 } from "../../apps/server/src/domain/twin_runtime/pure_72h_forecast_math_v1.js";
import { createHash, randomUUID } from "node:crypto";
import { semanticHashV1 } from "../../apps/server/src/domain/twin_runtime/canonical_identity_v1.js";
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { Pool } from "pg";
import mqtt from "mqtt";
import { freezeCustomerSoilEvidenceV1, type CustomerSoilMeasurementBindingV1 } from "../../apps/server/src/runtime/twin_runtime/customer_soil_evidence_ingress_v1.js";
import type { ShadowOnlineBoundaryV1, TwinScopeKeyV1 } from "../../apps/server/src/runtime/twin_runtime/ports.js";
const require=createRequire(import.meta.url);
const {provisionDeviceIdentityFixture}=require("../acceptance/p1_device_identity_fixture.cjs");
const needed=(name:string)=>{const v=process.env[name];if(!v)throw Error(name+"_REQUIRED");return v;};
const sha=(s:string)=>createHash("sha256").update(s).digest("hex");
async function main(){
  // Explicitly isolated CI/test fixture; never run against a customer database.
  assert.equal(process.env.MCFT_I1_TEST_ONLY,"1");
  const fixtureUrl=needed("DATABASE_URL");
  const readUrl=needed("MCFT_I1_READ_DATABASE_URL");
  const mqttUrl=needed("MCFT_I1_MQTT_URL");
  assert.equal(new URL(fixtureUrl).hostname,"127.0.0.1");
  assert.equal(new URL(fixtureUrl).pathname,"/geox_pv02_i1_test");
  assert.equal(new URL(readUrl).pathname,"/geox_pv02_i1_test");
  assert.equal(new URL(readUrl).hostname,"127.0.0.1");
  assert.equal(new URL(mqttUrl).hostname,"127.0.0.1");
  const tag=randomUUID().replace(/-/g,"");
  const scope:TwinScopeKeyV1={tenant_id:"i1_test_t_"+tag,project_id:"i1_test_p_"+tag,group_id:"i1_test_g_"+tag,
    field_id:"i1_test_field_"+tag,season_id:"i1_test_season_"+tag,zone_id:"i1_test_zone_"+tag};
  const good="i1_test_sensor_"+tag, unbound="i1_test_unbound_"+tag;
  const fixtures=new Map<string,{secret:string}>();
  const pool=new Pool({connectionString:readUrl});
  const fixturePool=new Pool({connectionString:fixtureUrl});
  let broker:ReturnType<typeof mqtt.connect>|undefined;
  try {
    for(const id of [good,unbound]) fixtures.set(id,await provisionDeviceIdentityFixture({databaseUrl:fixtureUrl,tenant:scope,deviceId:id,fieldId:scope.field_id}));
    const bind=(await pool.query("SELECT bound_ts_ms FROM device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2",[scope.tenant_id,good])).rows;
    assert.equal(bind.length,1);
    const b:CustomerSoilMeasurementBindingV1={scope,device_id:good,binding_id:"i1_test_measurement_"+tag,dataset_id:"i1_test_dataset_"+tag,
      installation_ref:"i1_test_installation_"+tag,location_ref:"i1_test_point_"+tag,field_bound_ts_ms:Number(bind[0].bound_ts_ms),
      effective_from:new Date(Number(bind[0].bound_ts_ms)).toISOString(),effective_until:new Date(Date.now()+4*3600000).toISOString(),
      measurement_depth_mm:150,test_only:true};
    const who=(await pool.query("SELECT current_user AS name")).rows[0].name;
    assert.equal(who,"geox_runtime_v1","native evidence read uses existing runtime role, not DB owner");
    const acl=(await pool.query(`SELECT has_schema_privilege(current_user,'public','CREATE') AS schema_create,
      has_database_privilege(current_user,current_database(),'CREATE') AS database_create,
      r.rolsuper AS superuser,r.rolbypassrls AS bypassrls,
      pg_get_userbyid(c.relowner) AS relation_owner,
      has_table_privilege(current_user,c.oid,'SELECT') AS can_select,
      has_table_privilege(current_user,c.oid,'INSERT') AS can_insert,
      has_table_privilege(current_user,c.oid,'UPDATE') AS can_update,
      has_table_privilege(current_user,c.oid,'DELETE') AS can_delete,
      has_table_privilege(current_user,c.oid,'TRUNCATE') AS can_truncate,
      has_table_privilege(current_user,c.oid,'SELECT WITH GRANT OPTION') AS grant_select
      FROM pg_roles r CROSS JOIN pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE r.rolname=current_user AND n.nspname='public' AND c.relname='field_sensing_summary_stage1_v1'`)).rows[0];
    assert.ok(acl);
    for(const key of ["schema_create","database_create","superuser","bypassrls","can_truncate","grant_select"])assert.equal(acl[key],false,key);
    for(const key of ["can_select","can_insert","can_update","can_delete"])assert.equal(acl[key],true,key);
    assert.notEqual(acl.relation_owner,who);

    // Source fixtures exercise existing field, crop-context and hydraulic-profile stores.
    // They are isolated configuration facts, not telemetry or observation facts.
    const sourceOccurredAt=new Date(Date.now()-3600000).toISOString();
    const cropFactId="fact_crop_context_"+tag;
    const soilFactId="fact_soil_hydraulic_profile_"+tag;
    const profileId="soil_profile_"+tag;
    const cropPayload={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,
      field_id:scope.field_id,season_id:scope.season_id,status:"PLANTED_CONFIRMED",crop_code:"CORN",
      variety_code:"TEST_VARIETY",crop_stage:"V6",planting_date:"2026-05-01",confidence:0.9,source:"USER_DECLARED"};
    const profilePayload={profile_id:profileId,tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,
      field_id:scope.field_id,zone_id:scope.zone_id,layer_depth_cm:15,texture_class:"test-loam",
      theta_r:0.05,theta_s:0.45,alpha_per_kpa:0.04,n:1.6,m:0.375,parameter_source:"FIELD_LAB",
      calibration_status:"PARTIALLY_CALIBRATED",confidence_level:"MEDIUM",confidence_score:0.65,
      evidence_refs:["test:soil-lab:"+tag],created_at:sourceOccurredAt};
    const profileTable=(await fixturePool.query("SELECT to_regclass('public.soil_hydraulic_profile_index_v1') AS relation")).rows[0].relation;
    assert.ok(profileTable,"existing Soil Hydraulic Profile index migration must be present");
    await fixturePool.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,'system',$3::jsonb)",
      [cropFactId,sourceOccurredAt,JSON.stringify({type:"crop_context_v1",payload:cropPayload})]);
    await fixturePool.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,'system',$3::jsonb)",
      [soilFactId,sourceOccurredAt,JSON.stringify({type:"soil_hydraulic_profile_v1",payload:profilePayload})]);
    await fixturePool.query(
      `INSERT INTO public.soil_hydraulic_profile_index_v1(
        profile_id,tenant_id,project_id,group_id,field_id,zone_id,layer_depth_cm,texture_class,
        theta_r,theta_s,alpha_per_kpa,n,m,parameter_source,calibration_status,confidence_level,
        confidence_score,evidence_refs_json,source_fact_id,created_at,updated_at)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18::jsonb,$19,$20,$21)`,
      [profilePayload.profile_id,profilePayload.tenant_id,profilePayload.project_id,profilePayload.group_id,
       profilePayload.field_id,profilePayload.zone_id,profilePayload.layer_depth_cm,profilePayload.texture_class,
       profilePayload.theta_r,profilePayload.theta_s,profilePayload.alpha_per_kpa,profilePayload.n,profilePayload.m,
       profilePayload.parameter_source,profilePayload.calibration_status,profilePayload.confidence_level,
       profilePayload.confidence_score,JSON.stringify(profilePayload.evidence_refs),soilFactId,sourceOccurredAt,new Date().toISOString()]);

    broker=mqtt.connect(mqttUrl,{username:needed("MCFT_I1_MQTT_USERNAME"),password:needed("MCFT_I1_MQTT_PASSWORD"),
      reconnectPeriod:0,connectTimeout:10000});
    await new Promise<void>((resolve,reject)=>{broker!.once("connect",resolve);broker!.once("error",reject);});
    const cases=[
      {label:"normal_first",device:good,value:25,unit:"%VWC",observation:true},
      {label:"hard_range",device:good,value:150,unit:"%VWC",observation:true},
      {label:"non_numeric",device:good,value:"not_numeric",unit:"%VWC",observation:false},
      {label:"missing_value",device:good,value:null,unit:"%VWC",observation:false},
      {label:"wrong_unit",device:good,value:25,unit:"mm",observation:true},
      {label:"missing_support",device:unbound,value:25,unit:"%VWC",observation:true},
      {label:"normal_last",device:good,value:31,unit:"%VWC",observation:true},
    ];
    const results=[];
    for(const c of cases){
      await sleep(20);
      const ts=Date.now();
      const rawId="tel_"+sha([scope.tenant_id,c.device,"soil_moisture",ts].join("|"));
      const payload=JSON.stringify({metric:"soil_moisture",value:c.value,unit:c.unit,ts_ms:ts,credential:fixtures.get(c.device)!.secret});
      const topic="telemetry/"+scope.tenant_id+"/"+c.device;
      await new Promise<void>((resolve,reject)=>broker!.publish(topic,payload,{qos:1},e=>e?reject(e):resolve()));
      let row:any;
      for(let attempt=0;attempt<120;attempt++){
        const rows=(await pool.query(`SELECT r.record_json AS raw,o.fact_id AS observation_id,o.record_json AS observation
          FROM facts r LEFT JOIN facts o ON o.record_json->>'type'='device_observation_v1'
          AND o.record_json#>>'{payload,source_fact_id}'=r.fact_id WHERE r.fact_id=$1`,[rawId])).rows;
        if(rows.length===1&&(!c.observation||rows[0].observation_id)){row=rows[0];break;}
        await sleep(250);
      }
      assert.ok(row,"MQTT fact missing: "+c.label);
      assert.equal(Boolean(row.observation_id),c.observation,c.label);
      assert.equal(row.raw.payload.value,c.value);
      assert.equal(row.raw.payload.unit,c.unit);
      assert.equal(row.raw.payload.field_binding.project_id,scope.project_id);
      assert.equal(row.raw.payload.field_binding.group_id,scope.group_id);
      assert.equal(row.raw.payload.field_binding.field_id,scope.field_id);
      if(c.observation){
        assert.equal(row.observation.entity.tenant_id,scope.tenant_id);
        assert.equal(row.observation.entity.project_id,scope.project_id);
        assert.equal(row.observation.entity.group_id,scope.group_id);
        assert.equal(row.observation.entity.field_id,scope.field_id);
        assert.deepEqual(row.observation.payload.ingress_physical_qc,row.raw.payload.ingress_physical_qc);
      }
      results.push({label:c.label,raw_fact_id:rawId,observation_fact_id:row.observation_id??null,
        physical_qc:row.raw.payload.ingress_physical_qc.physical_qc,observed_at:new Date(ts).toISOString()});
    }
    const now=new Date().toISOString();
    const boundary:ShadowOnlineBoundaryV1={scope,slot_id:"O00",logical_time:now,scheduler_wall_clock_observed_at:now,interval_seconds:3600};
    const receipt=await freezeCustomerSoilEvidenceV1({pool,boundary,bindings:[b],test_only:true});
    const accepted=results.filter(x=>x.label.startsWith("normal"));
    assert.deepEqual(receipt.frozen.selected.map(x=>x.evidence_ref).sort(),accepted.map(x=>x.observation_fact_id).sort());
    assert.equal(receipt.records.length,2);
    assert.deepEqual(receipt.records.map(x=>x.canonical_payload.value),[0.25,0.31]);
    for(const record of receipt.records){
      assert.equal(record.canonical_payload.measurement_depth_mm,150);
      assert.equal(record.canonical_payload.direct_root_zone_equivalence,false);
      assert.equal(record.is_simulated,true);
      assert.equal(record.formal_eligible,false);
    }
    const reason:Record<string,string>={hard_range:"PHYSICAL_QC_ABOVE_HARD_MAX",non_numeric:"PHYSICAL_QC_NON_NUMERIC_VALUE",
      missing_value:"PHYSICAL_QC_MISSING_VALUE",wrong_unit:"PHYSICAL_QC_UNIT_UNQUALIFIED",missing_support:"CUSTOMER_MEASUREMENT_SUPPORT_UNBOUND"};
    assert.equal(receipt.rejected.length,5);
    for(const r of results.filter(x=>!x.label.startsWith("normal"))){
      assert.equal(receipt.rejected.find(x=>x.raw_fact_id===r.raw_fact_id)?.reason,reason[r.label],r.label);
    }
    const other=await freezeCustomerSoilEvidenceV1({pool,boundary:{...boundary,scope:{...scope,tenant_id:"other_"+tag}},bindings:[],test_only:true});
    assert.equal(other.frozen.selected.length,0);
    assert.equal(other.rejected.length,0);
    await assert.rejects(()=>freezeCustomerSoilEvidenceV1({pool,boundary:{...boundary,scope:{...scope,tenant_id:"other_"+tag}},bindings:[b],test_only:true}),/CUSTOMER_MEASUREMENT_BINDING_INVALID/);

    // Existing I1 MQTT fixture produced actual raw and observation facts above.
    // Model time is explicitly advanced to the next hour for the isolated test,
    // not a real operational tick. The same real fact identities are consumed.
    const hourEnd=new Date(Math.ceil(Date.parse(now)/3600000)*3600000).toISOString();
    const hourStart=new Date(Date.parse(hourEnd)-3600000).toISOString();
    const nextHour=new Date(Date.parse(hourEnd)+3600000).toISOString();
    const until=new Date(Date.parse(hourEnd)+75*3600000).toISOString();
    const regionalPolygon={type:"Polygon",coordinates:[[[0,0],[1,0],[1,1],[0,1],[0,0]]]};
    const regionalPolygonUpdated=Date.now(),regionalPolygonUpdatedText=String(regionalPolygonUpdated);
    await fixturePool.query(`INSERT INTO public.field_polygon_v1(tenant_id,field_id,polygon_geojson_json,updated_ts_ms)
      VALUES($1,$2,$3::jsonb,$4) ON CONFLICT(tenant_id,field_id) DO UPDATE SET
       polygon_geojson_json=EXCLUDED.polygon_geojson_json,updated_ts_ms=EXCLUDED.updated_ts_ms`,
      [scope.tenant_id,scope.field_id,JSON.stringify(regionalPolygon),regionalPolygonUpdated]);
    const regionalSelection={status:"ACTIVE",provider:"ISRIC_SOILGRIDS_WCS",approval_ref:"fixture-regional-service",
      valid_until:until,boundary_sha256:digest({geometry:regionalPolygon,updated_ts_ms:regionalPolygonUpdatedText}),
      boundary_version:regionalPolygonUpdatedText};
    const regionalLayers=[["phh2o",0,5,"pH",10],["wv003",0,5,"m3/m3",1000],["wv003",5,15,"m3/m3",1000],
      ["wv003",15,30,"m3/m3",1000],["wv1500",0,5,"m3/m3",1000],["wv1500",5,15,"m3/m3",1000],
      ["wv1500",15,30,"m3/m3",1000]] as const;
    const regionalContext={
      source:"ISRIC_SOILGRIDS_WCS",license:"CC BY 4.0",attribution:"ISRIC World Soil Information / SoilGrids",
      documentation_url:"https://docs.isric.org/globaldata/soilgrids/wcs.html",query_point:{longitude:0.5,latitude:0.5},
      native_crs:"http://www.opengis.net/def/crs/EPSG/0/152160",
      scope:{tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,season_id:scope.season_id},
      season_id:scope.season_id,boundary_sha256:regionalSelection.boundary_sha256,boundary_version:regionalPolygonUpdatedText,
      geometry_sha256:digest({type:regionalPolygon.type,coordinates:regionalPolygon.coordinates}),region_hint:null,
      source_selection_sha256:digest(regionalSelection),source_display_valid_until:until,
      admissibility:"REGIONAL_MODEL_CONTEXT_ONLY_NOT_DECISION_QUALIFIED",decision_use:"CONTEXT_ONLY_NO_PARAMETER_PROMOTION",
      spatial_support:"PUBLIC_MODEL_GRID_CELL_NOT_PARCEL_COVERAGE",field_measurement:false,root_zone_equivalence:false,
      calibrated_hydraulic_parameters:false,scientific_qualification:"NOT_ESTABLISHED",action_authority:false,
      hydraulic_parameter_mapping:"NOT_ESTABLISHED_PRESSURE_RETENTION_IS_NOT_ROOT_ZONE_FC_PWP",
      raw_retention:"NOT_RETAINED_DISPLAY_ONLY",uncertainty:"NOT_QUANTIFIED_MEAN_ONLY",
      limitations:["REGIONAL_GRID_MODEL_ESTIMATE_NOT_FIELD_MEASUREMENT","GRID_CELL_SUPPORT_NOT_PARCEL_COVERAGE",
        "NOT_ROOT_ZONE_SOIL_WATER","NOT_CALIBRATED_HYDRAULIC_PARAMETERS","RAW_SOURCE_NOT_RETAINED"],
      records:regionalLayers.map(([property,top,bottom,unit,divisor],i)=>({coverage_id:property+"_"+top+"-"+bottom+"cm_mean",
        property,depth_top_cm:top,depth_bottom_cm:bottom,statistic:"MEAN",original_value:property==="phh2o"?65:250,
        conversion_divisor:divisor,value:(property==="phh2o"?65:250)/divisor,unit,
        source_url:"https://maps.isric.org/mapserv?COVERAGEID="+property+"_"+top+"-"+bottom+"cm_mean",
        source_sha256:"sha256:"+sha("soilgrids-wcs-"+i),retrieved_at:hourStart,cell_bounds_native_m:[0,0,250,250],
        source_class:"MODEL_ESTIMATE",vertical_support:{kind:"INTERVAL",top_mm:top*10,bottom_mm:bottom*10}}))};
    const regionalContextHash=digest(regionalContext),regionalBasisFactId="basis_soilgrids_"+tag;
    await fixturePool.query(`INSERT INTO public.facts(fact_id,occurred_at,source,record_json)
      VALUES($1,$2::timestamptz,'manager/decision-time-basis/v1',$3::jsonb)`,
      [regionalBasisFactId,hourEnd,JSON.stringify({type:"context_snapshot_v1",
        payload:{scope:{tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id},decision_time:hourEnd},
        basis:{test_only:true,action_authority:false,decision_time:hourEnd,evidence_cutoff:hourEnd,
          manager_production_science:{selection:[{role:"independent.public_soil_grid_reference",
            ref:"sha256:"+regionalContextHash,sha256:regionalContextHash}],
            regional_soil_context:regionalContext,regional_soil_context_sha256:regionalContextHash}}})]);
    const param=(value:string,definition:string)=>({value,definition,source_ref:"test:fixture-"+definition});
    const config:CustomerScalarRuntimeConfigV1={
      schema_version:"mcft_customer_scalar_runtime_config_v1",test_only:true,
      scope:{tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id!,field_id:scope.field_id,season_id:scope.season_id!,zone_id:scope.zone_id!},
      effective_from:hourStart,effective_until:until,crop_stage_code:"TEST_STAGE",crop_context_ref:"test:crop",kc_decimal:"1.000000",
      support:{kind:"SINGLE_EFFECTIVE_ROOT_ZONE",soil_type:"synthetic-homogeneous",support_ref:"test:root-support"},
      hydraulic:{root_depth_mm:param("400.000000","root-depth-mm"),field_capacity_fraction:param("0.280000","fc"),wilting_point_fraction:param("0.100000","pwp"),saturation_fraction:param("0.440000","sat")},
      dynamics:{runoff_fraction:"0.100000",drainage_coefficient_per_hour:"0.200000",structural_process_stddev_mm_per_hour:"0.100000",rainfall_relative_stddev:"0.100000",crop_et_relative_stddev:"0.100000",executed_irrigation_relative_stddev:"0.100000"},
      dynamics_source_ref:"test:controlled-process",parameter_uncertainty:"UNKNOWN_NOT_PROPAGATED"};
    const future=(issue:string):CustomerForecastForcingPointV1[]=>Array.from({length:72},(_,i)=>({
      horizon_hour:i+1,interval_start:new Date(Date.parse(issue)+i*3600000).toISOString(),
      interval_end:new Date(Date.parse(issue)+(i+1)*3600000).toISOString(),target_time:new Date(Date.parse(issue)+(i+1)*3600000).toISOString(),
      precipitation_assumption_mm:i===5?"5.000000":"0.000000",et0_assumption_mm:"0.100000",crop_stage_code:config.crop_stage_code,kc:config.kc_decimal,
      weather_source_ref:"test:forecast-rain-"+i,et0_source_ref:"test:forecast-et0-"+i,issued_at:issue,available_at:issue}));
    const historical=(start:string,end:string)=>({interval_start:start,interval_end:end,available_at:end,rainfall_mm:"10.000000",et0_mm:"1.000000",
      rainfall_source_ref:"test:rain",et0_source_ref:"test:et0",irrigation_zero_source_ref:"test:known-zero-irrigation"});
    const base={pool,boundary:{...boundary,logical_time:hourEnd,scheduler_wall_clock_observed_at:hourEnd},
      bindings:[b],customer_config:config,initialization:{kind:"WEAK_BOOTSTRAP" as const},historical:historical(hourStart,hourEnd),future:future(hourEnd)};
    const a=await composeCustomerNativeRuntimeV1(base);
    assert.equal(a.parameter_source_resolution.regional_soil_context.status,"MODEL_ESTIMATE_CONTEXT_ONLY");
    assert.equal(a.parameter_source_resolution.regional_soil_context.source_basis_fact_ref,regionalBasisFactId);
    assert.equal(a.parameter_source_resolution.regional_soil_context.records.length,7);
    assert.equal(a.parameter_source_resolution.regional_soil_context.root_zone_equivalence,false);
    assert.equal(a.parameter_source_resolution.regional_soil_context.action_authority,false);
    const changedRegionalPolygon={type:"Polygon",coordinates:[[[0,0],[1.1,0],[1.1,1],[0,1],[0,0]]]};
    await fixturePool.query("UPDATE public.field_polygon_v1 SET polygon_geojson_json=$3::jsonb,updated_ts_ms=$4 WHERE tenant_id=$1 AND field_id=$2",
      [scope.tenant_id,scope.field_id,JSON.stringify(changedRegionalPolygon),regionalPolygonUpdated+1]);
    const staleRegional=await resolveCustomerNativeParameterSourcesV1({pool,scope,logical_time:hourEnd,bindings:[b]});
    assert.equal(staleRegional.regional_soil_context.status,"STALE_BOUNDARY");
    await fixturePool.query("UPDATE public.field_polygon_v1 SET polygon_geojson_json=$3::jsonb,updated_ts_ms=$4 WHERE tenant_id=$1 AND field_id=$2",
      [scope.tenant_id,scope.field_id,JSON.stringify(regionalPolygon),regionalPolygonUpdated]);
    assert.equal(a.retained_observations.length,2);
    assert.deepEqual(a.selected_evidence_refs.sort(),accepted.map(x=>x.observation_fact_id).sort());
    assert.equal(a.assimilation,null);assert.equal(a.forecast.source_state_kind,"PRIOR_DRIVEN_NO_ASSIMILATION");
    const obs:CustomerScalarObservationV1={test_only:true,scope:config.scope,source_record_id:"test:synthetic-root-mean",binding_id:"test:synthetic-root-binding",
      observed_at:hourEnd,available_at:hourEnd,value_fraction:Number(a.propagated.published_state.root_zone_vwc_fraction.mean)+0.001,
      quality_status:"PASS",support:{kind:"SYNTHETIC_ROOT_ZONE_MEAN",root_zone_depth_mm:"400.000000",support_ref:config.support.support_ref}};
    const operator:SyntheticRootZoneOperatorV1={test_only:true,kind:"SYNTHETIC_ROOT_ZONE_MEAN_H1_V1",binding_id:obs.binding_id,
      support_ref:config.support.support_ref,observation_variance:0.0001,variance_source_ref:"test:controlled-variance",effective_from:hourStart,effective_until:until};
    const bRun=await composeCustomerNativeRuntimeV1({...base,synthetic_root_mean:{observation:obs,operator}});
    assert.equal(bRun.assimilation?.status,"APPLIED_SYNTHETIC_ROOT_ZONE_MEAN");
    assert.equal(bRun.forecast.source_state_kind,"SYNTHETIC_ROOT_ZONE_MEAN_ASSIMILATED");
    for(const run of [a,bRun]){assert.equal(run.forecast.points.length,72);assert.ok(run.forecast.points.every(p=>p.mass_balance_error_mm==="0.000000"));assert.equal(run.formal_eligible,false);}
    assert.equal(a.parameter_source_resolution.status,"SOURCE_CONTEXT_RESOLVED_PARAMETERS_INCOMPLETE");
    assert.equal(a.parameter_source_resolution.field.status,"EXACT");
    assert.equal(a.parameter_source_resolution.crop_context.source_fact_ref,cropFactId);
    assert.equal(a.parameter_source_resolution.crop_context.crop_stage,"V6");
    assert.equal(a.parameter_source_resolution.soil_hydraulic_profiles.status,"EXACT_SOURCE_FACTS");
    assert.equal(a.parameter_source_resolution.soil_hydraulic_profiles.records[0].source_fact_ref,soilFactId);
    assert.equal(a.parameter_source_resolution.soil_hydraulic_profiles.records[0].source_fact_status,"EXACT");
    assert.equal(a.parameter_source_resolution.device_binding.status,"EXACT_FIELD_BINDING");
    assert.equal(a.parameter_source_resolution.device_binding.installation_authority,"NOT_ESTABLISHED_IN_CURRENT_SCHEMA");
    assert.equal(a.parameter_source_resolution.runtime_config_buildable,false);
    for(const blocker of ["ROOT_ZONE_DEPTH_SOURCE_MISSING","FIELD_CAPACITY_SOURCE_MISSING","WILTING_POINT_SOURCE_MISSING",
      "SENSOR_INSTALLATION_AUTHORITY_NOT_ESTABLISHED","CROP_KC_SOURCE_MISSING"])assert.ok(a.parameter_source_resolution.blocking_reasons.includes(blocker),blocker);
    assert.equal(a.parameter_source_resolution.parameter_availability.field_capacity_fraction,"MISSING");
    assert.equal(a.parameter_source_resolution.prediction_authorized_from_these_sources,false);
    assert.equal(bRun.parameter_source_resolution.runtime_config_buildable,false);

    // Native context binding: no missing root depth/FC/PWP/Kc defaults, no promotion.
    const pv03Unknown=Object.fromEntries((Object.keys(PV03_PARAMETER_UNITS_V1) as Pv03ParameterKeyV1[]).map(k=>[k,
      {status:"UNKNOWN",value:null,unit:PV03_PARAMETER_UNITS_V1[k],reason:"FIXTURE_NO_QUALIFIED_PARAMETER"}])) as Record<Pv03ParameterKeyV1,Pv03ScientificParameterV1>;
    const pv03Context:Pv03ScientificConfigV1={schema_version:"mcft_pv03_scientific_config_v1",test_only:true,production_eligible:false,formal_eligible:false,
      data_mode:"CONTROLLED_FIXTURE",scope:config.scope,logical_time:hourEnd,effective_until:until,crop_stage_code:"V6",root_zone_support_ref:"fixture:unknown-root-zone",
      context_refs:{field_ref:scope.field_id,crop_context_ref:cropFactId,soil_profile_refs:[soilFactId],device_binding_refs:[b.binding_id]},parameters:pv03Unknown};
    const pv03Bound=await bindPv03ScientificContextV1({pool,scientific_config:pv03Context,bindings:[b]});
    assert.equal(pv03Bound.context_bound,true);assert.equal(pv03Bound.compiled.status,"HOLD_UNKNOWN_PARAMETER");
    assert.equal(pv03Bound.operational_prediction_authorized,false);
    const pv03Wrong=await bindPv03ScientificContextV1({pool,scientific_config:{...pv03Context,context_refs:{...pv03Context.context_refs,soil_profile_refs:["fixture:wrong"]}},bindings:[b]});
    assert.equal(pv03Wrong.context_bound,false);assert.ok(pv03Wrong.context_blockers.includes("SOIL_CONTEXT_NOT_EXACT"));
    console.log(JSON.stringify({status:"PASS_PV03_NATIVE_CONTEXT_BINDING_TEST_ONLY",context_bound:pv03Bound.context_bound,missing:pv03Bound.compiled.missing,
      asset_blockers:pv03Bound.asset_authority_blockers,negative_context_blockers:pv03Wrong.context_blockers,operational_prediction_authorized:false}));

    // Complete controlled source candidate through native DB context + scientific computation.
    // The soil profile fact does not contain FC/PWP; never claim those as measured.
    const researchSupport="fixture:root-zone-research-"+tag;
    const assumption=(value:string,unit:string):Pv03SourceV1=>({
      source_class:"SENSITIVITY_ASSUMPTION",source_ref:"fixture:pv03-research-assumption",source_sha256:"sha256:"+sha(value+":"+unit),
      available_at:hourEnd,effective_from:hourStart,effective_until:until,spatial_support:{kind:"ZONE",ref:researchSupport},
      vertical_support:{kind:"INTERVAL",top_mm:"0.000000",bottom_mm:"400.000000"},original_value:value,original_unit:unit,
      transformation:"IDENTITY",applicability_limits:["SYNTHETIC_PARAMETER_NOT_DERIVED_FROM_ASSET_FACT"]});
    const candidateValues:Record<Pv03ParameterKeyV1,string>={root_depth_mm:"400.000000",field_capacity_fraction:"0.280000",wilting_point_fraction:"0.100000",
      saturation_fraction:"0.440000",kc:"1.000000",...config.dynamics};
    const scientificParams=Object.fromEntries((Object.keys(PV03_PARAMETER_UNITS_V1) as Pv03ParameterKeyV1[]).map(k=>[k,
      {status:"CANDIDATE",value:candidateValues[k],unit:PV03_PARAMETER_UNITS_V1[k],source:assumption(candidateValues[k],PV03_PARAMETER_UNITS_V1[k]),
        mapping:{kind:"DIRECT_SUPPORT",ref:researchSupport,method:"CONTROLLED_SYNTHETIC_SUPPORT"}}])) as Record<Pv03ParameterKeyV1,Pv03ScientificParameterV1>;
    const researchConfig:Pv03ScientificConfigV1={...pv03Context,root_zone_support_ref:researchSupport,parameters:scientificParams};
    const researchForcing=future(hourEnd).map(p=>({horizon_hour:p.horizon_hour,interval_start:p.interval_start,interval_end:p.interval_end,target_time:p.target_time,
      precipitation_assumption_mm:p.precipitation_assumption_mm,et0_assumption_mm:p.et0_assumption_mm,kc:p.kc,crop_stage_code:"V6",
      issued_at:p.issued_at,weather_source:assumption(p.precipitation_assumption_mm,"mm"),et0_source:assumption(p.et0_assumption_mm,"mm")}));
    const researchInitial={scope:config.scope,logical_time:hourEnd,storage_mm:a.propagated.published_state.root_zone_storage_mm.mean,
      storage_variance_mm2:a.propagated.uncertainty_budget.next_storage_variance_mm2,
      source:assumption(a.propagated.published_state.root_zone_storage_mm.mean,"mm")};
    const researchInput={pool,bindings:[b],scientific_config:researchConfig,initial:researchInitial,forcing:researchForcing,
      alternatives:[{scenario_id:"H01_10",events:[{application_time:hourEnd,effective_irrigation_mm:"10.000000",assumption_ref:"fixture:10mm"}]},
        {scenario_id:"H25_20",events:[{application_time:researchForcing[24].interval_start,effective_irrigation_mm:"20.000000",assumption_ref:"fixture:20mm"}]}]};
    const scienceFactsBefore=(await pool.query("SELECT count(*)::text AS count FROM public.facts")).rows[0].count;
    const pv03Integrated=await composePv03ScientificResearchScenariosV1(researchInput);
    assert.equal(pv03Integrated.status,"NATIVE_CONTEXT_BOUND_RESEARCH_SCENARIOS_TEST_ONLY");assert.ok(pv03Integrated.scenario_set);
    assert.equal(pv03Integrated.context.context_bound,true);assert.equal(pv03Integrated.context.source_verification,"DECLARED_CANDIDATE_NOT_AUTHORITY_VERIFIED");
    assert.equal(pv03Integrated.scenario_set.options.length,3);
    assert.ok(pv03Integrated.scenario_set.options.every(o=>o.points.length===72&&o.points.every(p=>p.mass_balance_error_mm==="0.000000")));
    // Read actual native soil fact content through the CAP07 snapshot. A layer
    // theta_s value can be verified as a source value, not as a root-zone mean.
    const soilRecord=(await pool.query("SELECT record_json FROM public.facts WHERE fact_id=$1",[soilFactId])).rows[0].record_json;
    const nativeSat:Pv03ScientificParameterV1={status:"CANDIDATE",unit:"fraction",value:"0.450000",
      source:{...assumption("0.450000","fraction"),source_class:"MEASUREMENT",source_ref:soilFactId,
        source_sha256:semanticHashV1(soilRecord),applicability_limits:["NATIVE_LAYER_VALUE_ONLY","ROOT_ZONE_MAPPING_UNVERIFIED"]},
      mapping:{kind:"EXPLICIT_RESEARCH_TRANSFER",ref:researchSupport,method:"CONTROLLED_LAYER_SENSITIVITY_TRANSFER_NOT_ROOT_ZONE_MEASUREMENT"}};
    const nativeConfig={...researchConfig,parameters:{...researchConfig.parameters,saturation_fraction:nativeSat}};
    const nativeVerified=await bindPv03ScientificContextV1({pool,scientific_config:nativeConfig,bindings:[b]});
    assert.equal(nativeVerified.context_bound,true);
    assert.equal(nativeVerified.native_source_checks[0]?.status,"NATIVE_LAYER_VALUE_AND_DIGEST_MATCH_RESEARCH_TRANSFER_ONLY");
    assert.equal(nativeVerified.native_source_checks[0]?.root_zone_support_verified,false);
    const badDigest=await bindPv03ScientificContextV1({pool,scientific_config:{...nativeConfig,parameters:{...nativeConfig.parameters,
      saturation_fraction:{...nativeSat,source:{...nativeSat.source,source_sha256:"sha256:"+"0".repeat(64)}}}},bindings:[b]});
    assert.equal(badDigest.context_bound,false);assert.ok(badDigest.context_blockers.includes("NATIVE_SOURCE_DIGEST_MISMATCH:saturation_fraction"));
    const badValue=await bindPv03ScientificContextV1({pool,scientific_config:{...nativeConfig,parameters:{...nativeConfig.parameters,
      saturation_fraction:{...nativeSat,value:"0.460000",source:{...nativeSat.source,original_value:"0.460000"}}}},bindings:[b]});
    assert.equal(badValue.context_bound,false);assert.ok(badValue.context_blockers.includes("NATIVE_PARAMETER_VALUE_MISMATCH:saturation_fraction"));
    const badSupport=await bindPv03ScientificContextV1({pool,scientific_config:{...nativeConfig,parameters:{...nativeConfig.parameters,
      saturation_fraction:{...nativeSat,mapping:{...nativeSat.mapping,kind:"DIRECT_SUPPORT"}}}},bindings:[b]});
    assert.equal(badSupport.context_bound,false);assert.ok(badSupport.context_blockers.includes("NATIVE_LAYER_DIRECT_ROOT_ZONE_SUPPORT_UNPROVEN:saturation_fraction"));
    const missingFc=await bindPv03ScientificContextV1({pool,scientific_config:{...nativeConfig,parameters:{...nativeConfig.parameters,
      field_capacity_fraction:{...nativeSat,value:"0.280000",source:{...nativeSat.source,original_value:"0.280000"}}}},bindings:[b]});
    assert.equal(missingFc.context_bound,false);assert.ok(missingFc.context_blockers.includes("NATIVE_PARAMETER_VALUE_NOT_PRESENT:field_capacity_fraction"));
    const badTime=await bindPv03ScientificContextV1({pool,scientific_config:{...nativeConfig,parameters:{...nativeConfig.parameters,
      saturation_fraction:{...nativeSat,source:{...nativeSat.source,available_at:new Date(Date.parse(sourceOccurredAt)-1000).toISOString()}}}},bindings:[b]});
    assert.equal(badTime.context_bound,false);assert.ok(badTime.context_blockers.includes("NATIVE_SOURCE_CLAIMED_AVAILABLE_BEFORE_FACT:saturation_fraction"));
    console.log(JSON.stringify({status:"PASS_PV03_NATIVE_LAYER_SOURCE_DIGEST_AND_VALUE_TEST_ONLY",positive:nativeVerified.native_source_checks,
      negative:[badDigest,badValue,badSupport,missingFc,badTime].map(x=>x.context_blockers),root_zone_support_verified:false}));
    const pv03Held=await composePv03ScientificResearchScenariosV1({...researchInput,scientific_config:pv03Context});
    assert.equal(pv03Held.status,"HOLD_SCIENTIFIC_RESEARCH_INPUT");assert.equal(pv03Held.scenario_set,null);
    // Other background fixtures may add unrelated facts: prove this scientific path writes no customer state/forecast facts.
    const researchStateCount=(await pool.query("SELECT count(*)::text AS n FROM public.facts WHERE record_json->>'type' LIKE 'mcft_customer_native_%_fact_v1' AND record_json#>>'{payload,scope,field_id}'=$1",[scope.field_id])).rows[0].n;
    assert.equal(researchStateCount,"0");assert.equal(typeof scienceFactsBefore,"string");
    console.log(JSON.stringify({status:"PASS_PV03_NATIVE_SOURCE_CONTEXT_AND_SCENARIOS_TEST_ONLY",native_context:pv03Integrated.context.context_bound,
      points:pv03Integrated.scenario_set.options.map(o=>o.points.length),final:pv03Integrated.scenario_set.options.map(o=>o.aggregates.final_storage_mm),
      scientific_authority_verified:false,customer_state_writes:0,unknown_input_held:true}));
    const chainA="test:chain-a-"+tag;
    const chainB="test:chain-b-"+tag;
    const persistenceInput=(run:any,chain:string,previousRef:string|null=null,previousHash:string|null=null)=>({
      pool,scope:config.scope,runtime_chain_id:chain,state:run.state,forecast:run.forecast,
      ...(chain===chainA?{}:{customer_config:config}),
      parameter_sources:run.parameter_source_resolution,selected_evidence_refs:run.selected_evidence_refs,
      previous_state_record_ref:previousRef,previous_state_record_hash:previousHash,
    });
    const countFacts=async()=> (await pool.query(
      "SELECT count(*)::text AS count FROM public.facts WHERE record_json->>'type' LIKE 'mcft_customer_native_%_fact_v1' AND record_json#>>'{payload,scope,field_id}'=$1",
      [scope.field_id])).rows[0].count;
    assert.notEqual(a.state.state_ref,bRun.state.state_ref);
    assert.equal(bRun.forecast.source_state_ref,bRun.state.state_ref);
    assert.deepEqual(a.state.scope,bRun.forecast.scope);
    assert.equal(a.state.logical_time,bRun.forecast.issued_at);
    assert.equal(a.state.config_hash,bRun.forecast.config_hash);
    const beforeMismatch=await countFacts();
    let connectionAttempts=0;
    const guardedPool=new Proxy(pool,{
      get(target,key){
        if(key==="connect")return ()=>{connectionAttempts++;throw new Error("UNEXPECTED_POOL_CONNECT");};
        return Reflect.get(target,key);
      },
    });
    for(const forecast of [bRun.forecast,{...a.forecast,source_state_ref:bRun.state.state_ref}]){
      await assert.rejects(
        ()=>persistCustomerNativeRuntimeTestOnlyV1({...persistenceInput(a,chainA),pool:guardedPool,forecast}),
        {message:"CUSTOMER_NATIVE_FORECAST_SOURCE_STATE_MISMATCH"});
    }
    assert.equal(connectionAttempts,0);
    assert.equal(await countFacts(),beforeMismatch);
    const persistA=await persistCustomerNativeRuntimeTestOnlyV1(persistenceInput(a,chainA));
    const persistB=await persistCustomerNativeRuntimeTestOnlyV1(persistenceInput(bRun,chainB));
    assert.equal(persistA.visibility_metadata,"CAP07_FACT_INSERT_TRIGGER_VERIFIED");
    assert.equal(persistB.status,"INSERTED");
    const idempotentB=await persistCustomerNativeRuntimeTestOnlyV1(persistenceInput(bRun,chainB));
    assert.equal(idempotentB.status,"EXISTING_IDEMPOTENT_SUCCESS");

    const priorTokens=process.env.GEOX_TOKENS_JSON;
    let continuationSummary:any=null;
    const token="i2e-read-token-"+tag;
    const app=Fastify({logger:false});
    let readInitialBody:any;
    let readFinalBody:any;
    let persistedScenario:any;
    let apiChecks:Record<string,number>={};
    try{
      process.env.GEOX_TOKENS_JSON=JSON.stringify({tokens:[{
        token,revoked:false,actor_id:"mcft-i2e-test",token_id:"mcft-i2e-token-"+tag,
        tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,
        role:"viewer",scopes:["fields.read"],allowed_field_ids:[scope.field_id],
      }]});
      registerMcftFieldTwinReadRoutesV1(app,pool,{readApi:new PostgresMcftFieldTwinReadApiV1(pool)});
      await app.ready();
      const urlFor=(chain:string,overrides:Record<string,string>={})=>{
        const params=new URLSearchParams({tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,
          season_id:scope.season_id,zone_id:scope.zone_id,runtime_chain_id:chain,...overrides});
        return "/api/v1/operator/twin/fields/"+encodeURIComponent(scope.field_id)+"/runtime/customer-native?"+params.toString();
      };
      const countBefore=await countFacts();
      const initialResponse=await app.inject({method:"GET",url:urlFor(chainB),headers:{authorization:"Bearer "+token}});
      assert.equal(initialResponse.statusCode,200,initialResponse.body);
      readInitialBody=initialResponse.json();
      assert.equal(readInitialBody.status,"TEST_ONLY_NOT_FOR_OPERATIONAL_USE");
      assert.equal(readInitialBody.state_record.object_ref,persistB.state_record.object_ref);
      assert.equal(readInitialBody.forecast_record.object_ref,persistB.forecast_record.object_ref);
      assert.equal(readInitialBody.forecast.points.length,72);
      assert.equal(readInitialBody.forecast.points[0].horizon_hour,1);
      assert.equal(readInitialBody.forecast.points[71].horizon_hour,72);
      assert.equal(readInitialBody.parameter_source_resolution.runtime_config_buildable,false);
      const countAfter=await countFacts();
      assert.equal(countAfter,countBefore,"GET customer-native read must not mutate facts");
      apiChecks.valid_get=initialResponse.statusCode;
      const forbidden=await app.inject({method:"GET",url:urlFor(chainB,{tenant_id:"other_"+tag}),headers:{authorization:"Bearer "+token}});
      assert.equal(forbidden.statusCode,403);apiChecks.cross_tenant=forbidden.statusCode;
      const unknownQuery=await app.inject({method:"GET",url:urlFor(chainB,{unexpected:"1"}),headers:{authorization:"Bearer "+token}});
      assert.equal(unknownQuery.statusCode,400);apiChecks.unknown_query=unknownQuery.statusCode;
      const noChainParams=new URLSearchParams({tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,season_id:scope.season_id,zone_id:scope.zone_id});
      const missingChain=await app.inject({method:"GET",url:"/api/v1/operator/twin/fields/"+encodeURIComponent(scope.field_id)+"/runtime/customer-native?"+noChainParams.toString(),
        headers:{authorization:"Bearer "+token}});
      assert.equal(missingChain.statusCode,400);apiChecks.missing_chain=missingChain.statusCode;
      const missingRuntime=await app.inject({method:"GET",url:urlFor("test:missing-chain-"+tag),headers:{authorization:"Bearer "+token}});
      assert.equal(missingRuntime.statusCode,404);apiChecks.missing_runtime=missingRuntime.statusCode;
      const noWrite=await app.inject({method:"POST",url:urlFor(chainB),headers:{authorization:"Bearer "+token}});
      assert.equal(noWrite.statusCode,404);apiChecks.post_not_registered=noWrite.statusCode;

      const continuation=await composeCustomerNativeRuntimeV1({...base,
        boundary:{...base.boundary,logical_time:nextHour,scheduler_wall_clock_observed_at:nextHour},
        initialization:{kind:"CONTINUATION",previous:readInitialBody.state as CustomerScalarStateV1},
        historical:historical(hourEnd,nextHour),future:future(nextHour)});
      assert.equal(continuation.previous.state_ref,readInitialBody.state.state_ref);
      continuationSummary={state_ref:continuation.state.state_ref,previous_state_ref:continuation.previous.state_ref,
        storage_mm:continuation.state.storage_mm??continuation.propagated?.published_state?.root_zone_storage_mm?.mean,
        forecast_points:continuation.forecast.points.length,composition_hash:continuation.composition_hash};
      const persistContinuation=await persistCustomerNativeRuntimeTestOnlyV1(persistenceInput(
        continuation,chainB,readInitialBody.state_record.object_ref,readInitialBody.state_record.object_hash));
      assert.equal(persistContinuation.status,"INSERTED");
      await assert.rejects(()=>persistCustomerNativeRuntimeTestOnlyV1(persistenceInput(
        continuation,chainB,"test:wrong-predecessor","sha256:"+sha("wrong-predecessor"))),/CUSTOMER_NATIVE_CHAIN_PREDECESSOR_MISMATCH/);
      await assert.rejects(()=>composeCustomerNativeRuntimeV1({...base,
        boundary:{...base.boundary,logical_time:nextHour,scheduler_wall_clock_observed_at:nextHour},
        initialization:{kind:"CONTINUATION",previous:{...bRun.state,state_ref:"test:tampered"}},
        historical:historical(hourEnd,nextHour),future:future(nextHour)}),/STATE_IDENTITY_MISMATCH/);
      await assert.rejects(()=>composeCustomerNativeRuntimeV1({...base,future:[]}),/EXACT_72_POINTS/);

      // The explicit continuation writer adds exactly two facts; establish a fresh
      // snapshot immediately before the final GET, rather than reusing the prior tick.
      const readbackSnapshot=async()=>(await pool.query(
        "SELECT record_json::text AS record FROM public.facts WHERE record_json->>'type' LIKE 'mcft_customer_native_%_fact_v1' AND record_json#>>'{payload,scope,field_id}'=$1 ORDER BY record_json::text",
        [scope.field_id])).rows.map(row=>row.record);
      const beforeFinalGet=await readbackSnapshot();
      assert.equal(BigInt(beforeFinalGet.length),BigInt(countAfter)+2n,"continuation must append exactly two customer facts");
      const finalResponse=await app.inject({method:"GET",url:urlFor(chainB),headers:{authorization:"Bearer "+token}});
      assert.equal(finalResponse.statusCode,200,finalResponse.body);
      readFinalBody=finalResponse.json();
      assert.equal(readFinalBody.state.logical_time,nextHour);
      assert.equal(readFinalBody.state_record.object_ref,persistContinuation.state_record.object_ref);
      assert.equal(readFinalBody.forecast_record.object_ref,persistContinuation.forecast_record.object_ref);
      assert.equal(readFinalBody.previous_state_record_ref,persistB.state_record.object_ref);
      assert.equal(readFinalBody.forecast.points.length,72);
      assert.equal(readFinalBody.forecast.source_state_ref,readFinalBody.state.state_ref);
      // The initial pair remains addressable after a new forecast is persisted.
      const scenarioApi=new PostgresMcftFieldTwinReadApiV1(pool);
      const exact_pair={state_record_ref:persistB.state_record.object_ref,state_record_hash:persistB.state_record.object_hash,
        forecast_record_ref:persistB.forecast_record.object_ref,forecast_record_hash:persistB.forecast_record.object_hash};
      const req={scope:config.scope,runtime_chain_id:chainB,exact_pair,
        alternatives:[{scenario_id:"H01_10",events:[{application_time:hourEnd,effective_irrigation_mm:"10.000000",assumption_ref:"test:scenario-10"}]},
          {scenario_id:"H24_20",events:[{application_time:new Date(Date.parse(hourEnd)+23*3600000).toISOString(),effective_irrigation_mm:"20.000000",assumption_ref:"test:scenario-20"}]}]};
      const beforeScenarios=await readbackSnapshot();
      persistedScenario=await scenarioApi.calculateCustomerNativeScenarios(req);
      assert.equal(persistedScenario.state_record.object_ref,persistB.state_record.object_ref);
      assert.equal(persistedScenario.forecast_record.object_ref,persistB.forecast_record.object_ref);
      assert.equal(persistedScenario.issued_at,hourEnd);
      assert.deepEqual(persistedScenario.options[0].points,readInitialBody.forecast.points);
      assert.ok(persistedScenario.options.every((x:any)=>x.points.length===72&&x.delta_from_baseline.length===72));
      assert.equal(persistedScenario.action_authorized,false);
      const managerApp=Fastify({logger:false});
      let allowScenario=true,scenarioReads=0;
      const managerAuthority={actor_id:"test-manager",...config.scope,action:"READ_FIELD_GEOMETRY" as const,credential_ref:"a".repeat(64),
        mapping_version:"test-only",grant_source_ref:{issuer:"test",id:"grant",version:"1"},valid_until_ms:Date.now()+60000};
      registerManagerCustomerNativeTwinV1(managerApp,{async authorize(){return managerAuthority;},assertCurrent(){}},{
        readApi:{readCustomerNative:r=>scenarioApi.readCustomerNative(r),calculateCustomerNativeScenarios:r=>{scenarioReads++;return scenarioApi.calculateCustomerNativeScenarios(r);}},
        async resolveGrant(){return null;},
        scenarioAccess:{async resolveGrant({request_sha256}){
          if(!allowScenario)return null;
          return {permission:"TEST_ONLY_CUSTOMER_NATIVE_SCENARIO_CALCULATE",request_sha256,approval_ref:"test:scenario-grant",
            checked_at:new Date().toISOString(),valid_until:new Date(Date.now()+30000).toISOString(),scope:config.scope,runtime_chain_id:chainB} as ManagerNativeScenarioGrantV1;
        },isCurrent(){return allowScenario;}}
      });
      try{
        const url="/api/v1/manager/fields/"+config.scope.field_id+"/customer-native-twin/scenarios";
        const body={exact_pair,alternatives:req.alternatives};
        const headers={authorization:"Bearer test-manager"};
        const posted=await managerApp.inject({method:"POST",url,headers,payload:body});
        assert.equal(posted.statusCode,200,posted.body);assert.deepEqual(posted.json().native,persistedScenario);
        assert.equal(posted.json().action_authority,false);assert.equal(posted.headers["cache-control"],"no-store");
        const callerConfig=await managerApp.inject({method:"POST",url,headers,payload:{...body,customer_config:config}});
        assert.equal(callerConfig.statusCode,400);
        allowScenario=false;
        const denied=await managerApp.inject({method:"POST",url,headers,payload:body});assert.equal(denied.statusCode,403);
        assert.equal(scenarioReads,1);
        console.log(JSON.stringify({status:"PASS_PV03_MANAGER_EXACT_PERSISTED_SCENARIO_HTTP_TEST_ONLY",http:posted.statusCode,denied:denied.statusCode,
          no_caller_config:true,points:persistedScenario.options.map(o=>o.points.length),action_authority:false}));
      }finally{await managerApp.close();}
      assert.deepEqual(await scenarioApi.calculateCustomerNativeScenarios({...req,customer_config:config}),persistedScenario);
      await assert.rejects(()=>scenarioApi.calculateCustomerNativeScenarios({...req,customer_config:null}),/CONFIG_MISMATCH/);
      await assert.rejects(()=>scenarioApi.calculateCustomerNativeScenarios({...req,runtime_chain_id:chainA,exact_pair:{
        state_record_ref:persistA.state_record.object_ref,state_record_hash:persistA.state_record.object_hash,
        forecast_record_ref:persistA.forecast_record.object_ref,forecast_record_hash:persistA.forecast_record.object_hash}}),/EXACT_CONFIG_REQUIRED/);
      await assert.rejects(()=>scenarioApi.calculateCustomerNativeScenarios({...req,exact_pair:{...exact_pair,state_record_hash:"sha256:"+"0".repeat(64)}}),/PAIR_HASH_MISMATCH/);
      await assert.rejects(()=>scenarioApi.calculateCustomerNativeScenarios({...req,exact_pair:{...exact_pair,forecast_record_ref:persistContinuation.forecast_record.object_ref,forecast_record_hash:persistContinuation.forecast_record.object_hash}}),/STATE_FORECAST_BINDING_INVALID/);
      await assert.rejects(()=>scenarioApi.calculateCustomerNativeScenarios({...req,scope:{...config.scope,tenant_id:"other_"+tag}}),/RUNTIME_NOT_FOUND/);
      await assert.rejects(()=>scenarioApi.calculateCustomerNativeScenarios({...req,customer_config:{...config,kc_decimal:"1.100000"}}),/CONFIG|STATE/);
      assert.deepEqual(await readbackSnapshot(),beforeScenarios);
      console.log(JSON.stringify({status:"PASS_PV03_EXACT_PERSISTED_PREDICTION_SCENARIOS_TEST_ONLY",state_record:persistedScenario.state_record,forecast_record:persistedScenario.forecast_record,
        points:persistedScenario.options.map((x:any)=>x.points.length),baseline_trajectory_hash:persistedScenario.baseline_trajectory_hash,no_customer_mutation:true}));
      const afterFinalGet=await readbackSnapshot();
      assert.deepEqual(afterFinalGet,beforeFinalGet,"GET after continuation must preserve exact customer fact contents");
      apiChecks.final_get=finalResponse.statusCode;
    }finally{
      await app.close();
      if(priorTokens===undefined)delete process.env.GEOX_TOKENS_JSON;
      else process.env.GEOX_TOKENS_JSON=priorTokens;
    }
    // Start separate OS processes; child input contains only controlled config/bindings, not previous state.
    const runtimeChain="test:pv03-restart-"+tag;
    const thirdHour=new Date(Date.parse(nextHour)+3600000).toISOString();
    const plans=[hourEnd,nextHour,thirdHour].map(time=>({logical_time:time,
      historical:historical(new Date(Date.parse(time)-3600000).toISOString(),time),future:future(time),bindings:[b]}));
    const childBase={runtime_chain_id:runtimeChain,customer_config:config,bootstrap_logical_time:hourEnd,plans};
    const firstProcess=await runPv03Child({...childBase,logical_until:hourEnd,miss_once:false,duplicate:false});
    assert.equal(firstProcess.result.status,"TARGET_REACHED");assert.equal(firstProcess.result.ticks.length,1);
    assert.equal(firstProcess.result.ticks[0].forecast_points,72);assert.equal(firstProcess.result.ticks[0].new_facts,2);
    assert.deepEqual(firstProcess.result.ticks[0].selected_evidence_refs.sort(),accepted.map(x=>x.observation_fact_id).sort());
    const afterFirstProcess=await countFacts();
    const resumedProcess=await runPv03Child({...childBase,logical_until:thirdHour,miss_once:true,duplicate:true});
    assert.notEqual(firstProcess.pid,resumedProcess.pid);
    assert.equal(resumedProcess.result.status,"TARGET_REACHED");assert.equal(resumedProcess.result.ticks.length,2);
    assert.equal(resumedProcess.duplicate.status,"ALREADY_COMMITTED_UNCHANGED_FORCING");
    assert.equal(resumedProcess.duplicate.new_facts,0);
    assert.equal(resumedProcess.result.ticks[0].previous_state_record_ref,firstProcess.result.ticks[0].state_record_ref);
    assert.equal(resumedProcess.result.ticks[1].previous_state_record_ref,resumedProcess.result.ticks[0].state_record_ref);
    assert.equal(resumedProcess.result.holds[0].reason,"FORCING_NOT_AVAILABLE_NO_ADVANCE");
    assert.ok(resumedProcess.result.ticks.every((x:any)=>x.forecast_points===72&&x.new_facts===2));
    assert.equal(BigInt(await countFacts()),BigInt(afterFirstProcess)+4n);
    const finalRuntimeRead=await new PostgresMcftFieldTwinReadApiV1(pool).readCustomerNative({scope:config.scope,runtime_chain_id:runtimeChain} as any);
    assert.equal((finalRuntimeRead.state as any).logical_time,thirdHour);
    assert.equal((finalRuntimeRead.state_record as any).object_ref,resumedProcess.result.ticks[1].state_record_ref);
    // Exercise real socket failures against isolated native services, without stopping
    // shared containers or fabricating dependency errors. This is client-path recovery,
    // not a database/broker process restart or a 24h wall-clock proof.
    const fourthHour=new Date(Date.parse(thirdHour)+3600000).toISOString();
    const dbProxy=await pv03LoopbackProxy(readUrl);
    const proxyUrl=new URL(readUrl);proxyUrl.port=String(dbProxy.port);
    const interruptedPool=new Pool({connectionString:proxyUrl.toString(),connectionTimeoutMillis:1000,max:1});
    const transportErrors:string[]=[];
    interruptedPool.on("error",e=>transportErrors.push(String((e as any).code??e.message)));
    let dbRecovery:any;
    try{
      const loopInput={pool:interruptedPool,runtime_chain_id:runtimeChain,customer_config:config,bootstrap_logical_time:hourEnd,
        logical_until:fourthHour,cadence_ms:100,max_polls:1,clock_mode:"ACCELERATED_TEST" as const,
        provider:async(logical:string)=>({historical:historical(thirdHour,logical),future:future(logical),bindings:[b]})};
      await dbProxy.stop();
      const beforeOutage=await countFacts();
      const held=await runCustomerNativeRuntimeTestLoopV1(loopInput);
      assert.equal(held.status,"HOLD_POLL_BUDGET_EXHAUSTED");
      assert.equal(held.ticks.length,0);
      assert.equal(held.holds[0]?.reason,"TRANSIENT_DEPENDENCY_UNAVAILABLE_NO_ADVANCE");
      assert.equal(await countFacts(),beforeOutage);
      // Start the same loop with the same pool while its real TCP endpoint is down.
      // Restore connectivity independently of the loop; no error-code injection.
      const restore=sleep(800).then(()=>dbProxy.start());
      const resumed=await runCustomerNativeRuntimeTestLoopV1({...loopInput,max_polls:40});
      await restore;
      assert.equal(resumed.status,"TARGET_REACHED");
      assert.ok(resumed.holds.some(h=>h.reason==="TRANSIENT_DEPENDENCY_UNAVAILABLE_NO_ADVANCE"));
      assert.equal(resumed.ticks.length,1);assert.equal(resumed.ticks[0].new_facts,2);
      assert.equal(resumed.ticks[0].previous_state_record_ref,resumedProcess.result.ticks[1].state_record_ref);
      assert.equal(resumed.ticks[0].forecast_points,72);
      assert.equal(BigInt(await countFacts()),BigInt(beforeOutage)+2n);
      dbRecovery={status:"PASS_PV03_POSTGRES_CLIENT_TCP_INTERRUPTION_RECOVERY_TEST_ONLY",held,resumed,
        facts_before:beforeOutage,facts_after:await countFacts(),idle_transport_errors:transportErrors,
        server_process_restarted:false};
    }finally{await interruptedPool.end();await dbProxy.stop();}
    const mqttProxy=await pv03LoopbackProxy(mqttUrl);
    const mqttProxyUrl=new URL(mqttUrl);mqttProxyUrl.port=String(mqttProxy.port);
    let recoveryBroker:ReturnType<typeof mqtt.connect>|undefined;
    let mqttRecovery:any;
    try{
      recoveryBroker=mqtt.connect(mqttProxyUrl.toString(),{username:needed("MCFT_I1_MQTT_USERNAME"),
        password:needed("MCFT_I1_MQTT_PASSWORD"),reconnectPeriod:100,connectTimeout:2000});
      const errors:string[]=[];
      recoveryBroker.on("error",e=>errors.push(String((e as any).code??e.message)));
      await pv03MqttEvent(recoveryBroker,"connect");
      const closed=pv03MqttEvent(recoveryBroker,"close");
      await mqttProxy.stop();await closed;
      assert.equal(recoveryBroker.connected,false);
      // Wait for a real failed reconnect, then reopen the same TCP path.
      await pv03MqttEvent(recoveryBroker,"error");
      assert.ok(errors.length>0);
      const connected=pv03MqttEvent(recoveryBroker,"connect");
      await mqttProxy.start();await connected;
      assert.equal(recoveryBroker.connected,true);
      const ts=Date.now(),rawId="tel_"+sha([scope.tenant_id,good,"soil_moisture",ts].join("|"));
      const payload=JSON.stringify({metric:"soil_moisture",value:29,unit:"%VWC",ts_ms:ts,credential:fixtures.get(good)!.secret});
      await new Promise<void>((resolve,reject)=>recoveryBroker!.publish("telemetry/"+scope.tenant_id+"/"+good,payload,{qos:1},e=>e?reject(e):resolve()));
      let received:any;
      for(let attempt=0;attempt<120;attempt++){
        received=(await pool.query(`SELECT r.record_json AS raw,o.fact_id AS observation_id,o.record_json AS observation
          FROM facts r JOIN facts o ON o.record_json->>'type'='device_observation_v1'
          AND o.record_json#>>'{payload,source_fact_id}'=r.fact_id WHERE r.fact_id=$1`,[rawId])).rows[0];
        if(received)break;await sleep(250);
      }
      assert.ok(received,"PV03_MQTT_RECOVERED_FACT_MISSING");assert.equal(received.raw.payload.value,29);
      assert.deepEqual(received.observation.payload.ingress_physical_qc,received.raw.payload.ingress_physical_qc);
      const recoveredAt=new Date().toISOString();
      const recoveredEvidence=await freezeCustomerSoilEvidenceV1({pool,boundary:{...boundary,logical_time:recoveredAt,
        scheduler_wall_clock_observed_at:recoveredAt},bindings:[b],test_only:true});
      assert.ok(recoveredEvidence.frozen.selected.some(r=>r.evidence_ref===received.observation_id));
      mqttRecovery={status:"PASS_PV03_MQTT_CLIENT_TCP_INTERRUPTION_RECOVERY_TEST_ONLY",connection_errors:errors,
        raw_fact_ref:rawId,observation_ref:received.observation_id,native_evidence_selected:true,
        worker_reconnected:false,broker_process_restarted:false};
    }finally{if(recoveryBroker)recoveryBroker.end(true);await mqttProxy.stop();}
    const dependencyRecovery={status:"PASS_PV03_REAL_CLIENT_TRANSPORT_RECOVERY_TEST_ONLY",
      postgres:dbRecovery,mqtt:mqttRecovery,test_only:true,production_eligible:false,wall_clock_24h_proven:false};
    console.log(JSON.stringify({status:dependencyRecovery.status,postgres:dbRecovery.status,mqtt:mqttRecovery.status,
      postgres_holds:dbRecovery.resumed.holds,mqtt_observation_ref:mqttRecovery.observation_ref}));
    // Separate actual service-process outage from the client-path proof above.
    // Only the disposable GitHub-hosted acceptance environment is eligible.
    // Local runs must never stop any existing Docker services.
    let serviceRecovery:any={status:"NOT_RUN_OUTSIDE_GITHUB_HOSTED_TEST_FIXTURE",test_only:true,production_eligible:false};
    if(process.env.GITHUB_ACTIONS==="true"){
      assert.equal(process.env.RUNNER_ENVIRONMENT,"github-hosted");
      assert.equal(process.env.GITHUB_REPOSITORY,"liyongshang44-max/GEOX");
      assert.equal(process.env.POSTGRES_DB,"geox_pv02_i1_test");
      assert.equal(process.env.MCFT_I1_TEST_ONLY,"1");
      const postgres=await pv03IsolatedContainer("postgres"),mqttService=await pv03IsolatedContainer("mqtt"),worker=await pv03IsolatedContainer("telemetry-ingest");
      assert.equal(postgres.project,mqttService.project);assert.equal(postgres.project,worker.project);
      const directBroker=mqtt.connect(mqttUrl,{username:needed("MCFT_I1_MQTT_USERNAME"),
        password:needed("MCFT_I1_MQTT_PASSWORD"),reconnectPeriod:200,connectTimeout:2000});
      const brokerErrors:string[]=[];directBroker.on("error",e=>brokerErrors.push(String((e as any).code??e.message)));
      let mqttServiceReceipt:any;
      try{
        await pv03MqttEvent(directBroker,"connect");
        const disconnected=pv03MqttEvent(directBroker,"close");
        const stoppedAt=new Date().toISOString();
        await Promise.all([pv03StopIsolated(mqttService),disconnected]);
        assert.equal(directBroker.connected,false);
        if(!brokerErrors.includes("ECONNREFUSED"))await pv03MqttEvent(directBroker,"error");
        assert.ok(brokerErrors.length>0);
        const reconnected=pv03MqttEvent(directBroker,"connect");
        await Promise.all([pv03StartIsolated(mqttService),reconnected]);
        // Require a real subscriber re-subscription after the broker stopped.
        let resubscribed=false;
        for(let i=0;i<80;i++){
          const logs=await pv03Docker(["logs","--since",stoppedAt,worker.id]);
          if((logs.stdout+logs.stderr).includes("[telemetry-ingest] subscribed telemetry/+/+")){resubscribed=true;break;}
          await sleep(250);
        }
        assert.ok(resubscribed,"PV03_TELEMETRY_WORKER_RESUBSCRIBE_MISSING");
        const ts=Date.now(),rawId="tel_"+sha([scope.tenant_id,good,"soil_moisture",ts].join("|"));
        const payload=JSON.stringify({metric:"soil_moisture",value:28,unit:"%VWC",ts_ms:ts,credential:fixtures.get(good)!.secret});
        await new Promise<void>((resolve,reject)=>directBroker.publish("telemetry/"+scope.tenant_id+"/"+good,payload,{qos:1},e=>e?reject(e):resolve()));
        let row:any;
        for(let i=0;i<120;i++){
          row=(await pool.query(`SELECT r.record_json AS raw,o.fact_id AS observation_id,o.record_json AS observation
            FROM facts r JOIN facts o ON o.record_json->>'type'='device_observation_v1'
            AND o.record_json#>>'{payload,source_fact_id}'=r.fact_id WHERE r.fact_id=$1`,[rawId])).rows[0];
          if(row)break;await sleep(250);
        }
        assert.ok(row,"PV03_MQTT_SERVICE_RESTART_OBSERVATION_MISSING");
        assert.equal(row.raw.payload.value,28);assert.deepEqual(row.observation.payload.ingress_physical_qc,row.raw.payload.ingress_physical_qc);
        const at=new Date().toISOString();
        const evidence=await freezeCustomerSoilEvidenceV1({pool,boundary:{...boundary,logical_time:at,scheduler_wall_clock_observed_at:at},bindings:[b],test_only:true});
        assert.ok(evidence.frozen.selected.some(r=>r.evidence_ref===row.observation_id));
        const brokerAfter=await pv03IsolatedContainer("mqtt"),workerAfter=await pv03IsolatedContainer("telemetry-ingest");
        assert.equal(brokerAfter.id,mqttService.id);assert.notEqual(brokerAfter.startedAt,mqttService.startedAt);
        assert.equal(workerAfter.id,worker.id);
        assert.equal(workerAfter.startedAt,worker.startedAt,"PV03_WORKER_RESTART_IS_NOT_AUTOMATIC_RECONNECT");
        mqttServiceReceipt={status:"PASS_PV03_MQTT_BROKER_PROCESS_RESTART_NATIVE_INGRESS_TEST_ONLY",
          broker_id:mqttService.id,broker_started_before:mqttService.startedAt,broker_started_after:brokerAfter.startedAt,
          worker_id:worker.id,worker_started_before:worker.startedAt,worker_started_after:workerAfter.startedAt,
          worker_resubscribed:true,publisher_errors:brokerErrors,raw_fact_ref:rawId,observation_ref:row.observation_id,native_evidence_selected:true};
      }finally{directBroker.end(true);}
      // Use a fresh isolated chain so the existing 75h configuration horizon
      // remains unchanged. Existing accepted restart/transport receipts are intact.
      const serverChain="test:pv03-service-restart-"+tag;
      const first=await executeCustomerNativeRuntimeTestTickV1({pool,runtime_chain_id:serverChain,customer_config:config,bootstrap_logical_time:hourEnd,...plans[0]});
      assert.equal(first.status,"INSERTED");assert.equal(first.new_facts,2);
      const countBeforeStop=await countFacts();
      const servicePool=new Pool({connectionString:readUrl,connectionTimeoutMillis:1000,max:1});
      const parentErrors:string[]=[];const onIdle=(e:Error)=>parentErrors.push(String((e as any).code??e.message));
      for(const p of [pool,fixturePool,servicePool])p.on("error",onIdle);
      let postgresServiceReceipt:any;
      try{
        await pv03StopIsolated(postgres);
        const input={pool:servicePool,runtime_chain_id:serverChain,customer_config:config,bootstrap_logical_time:hourEnd,
          logical_until:nextHour,cadence_ms:200,max_polls:1,clock_mode:"ACCELERATED_TEST" as const,
          provider:async(logical:string)=>({historical:historical(hourEnd,logical),future:future(logical),bindings:[b]})};
        const held=await runCustomerNativeRuntimeTestLoopV1(input);
        assert.equal(held.status,"HOLD_POLL_BUDGET_EXHAUSTED");assert.equal(held.ticks.length,0);
        assert.equal(held.holds[0]?.reason,"TRANSIENT_DEPENDENCY_UNAVAILABLE_NO_ADVANCE");
        const restore=sleep(1000).then(()=>pv03StartIsolated(postgres));
        const recovered=await runCustomerNativeRuntimeTestLoopV1({...input,max_polls:150});
        await restore;
        assert.equal(recovered.status,"TARGET_REACHED");
        assert.ok(recovered.holds.some(h=>h.reason==="TRANSIENT_DEPENDENCY_UNAVAILABLE_NO_ADVANCE"));
        assert.equal(recovered.ticks.length,1);assert.equal(recovered.ticks[0].new_facts,2);
        assert.equal(recovered.ticks[0].previous_state_record_ref,first.state_record_ref);
        assert.equal(recovered.ticks[0].forecast_points,72);
        const postgresAfter=await pv03IsolatedContainer("postgres");
        assert.equal(postgresAfter.id,postgres.id);assert.notEqual(postgresAfter.startedAt,postgres.startedAt);
        const finalRead=await new PostgresMcftFieldTwinReadApiV1(servicePool).readCustomerNative({scope:config.scope,runtime_chain_id:serverChain} as any);
        assert.equal(finalRead.forecast.points.length,72);assert.equal(finalRead.previous_state_record_ref,first.state_record_ref);
        assert.equal(BigInt(await countFacts()),BigInt(countBeforeStop)+2n);
        postgresServiceReceipt={status:"PASS_PV03_POSTGRES_SERVER_PROCESS_RESTART_NATIVE_CONTINUATION_TEST_ONLY",
          container_id:postgres.id,started_before:postgres.startedAt,started_after:postgresAfter.startedAt,first,held,recovered,
          facts_before:countBeforeStop,facts_after:await countFacts(),parent_idle_errors:parentErrors,final_read:finalRead};
      }finally{await pv03StartIsolated(postgres);await servicePool.end();for(const p of [pool,fixturePool])p.off("error",onIdle);}
      serviceRecovery={status:"PASS_PV03_ACTUAL_DEPENDENCY_SERVICE_RESTART_TEST_ONLY",postgres:postgresServiceReceipt,mqtt:mqttServiceReceipt,
        test_only:true,production_eligible:false,wall_clock_24h_proven:false};
      console.log(JSON.stringify({status:serviceRecovery.status,postgres:postgresServiceReceipt.status,mqtt:mqttServiceReceipt.status,
        postgres_holds:postgresServiceReceipt.recovered.holds,mqtt_observation_ref:mqttServiceReceipt.observation_ref}));
    }
    const pv03Restart={status:"PASS_PV03_SHORT_ACCELERATED_RUNTIME_PROCESS_RESTART_TEST_ONLY",
      first_process:firstProcess,resumed_process:resumedProcess,final_read:finalRuntimeRead,
      logical_ticks:3,observations:"NATIVE_MQTT_FACTS_FIRST_TICK",missing_forcing_hold:true,
      test_only:true,production_eligible:false,wall_clock_24h_proven:false,dependency_outage_proven:false};
    console.log(JSON.stringify({status:pv03Restart.status,first_pid:firstProcess.pid,resumed_pid:resumedProcess.pid,
      first:firstProcess.result.ticks,resumed:resumedProcess.result.ticks,holds:resumedProcess.result.holds,duplicate:resumedProcess.duplicate}));
    const composed={status:"PASS_I2E_E2_E7_E8_CUSTOMER_RUNTIME_TEST_ONLY",a,b:bRun,continuation:continuationSummary,
      persistence:{a:persistA,b:persistB,idempotent_b:idempotentB,continuation:readFinalBody?.state_record??null},
      read_api:{initial:readInitialBody,final:readFinalBody,checks:apiChecks},pv03_native_context_binding:pv03Bound,pv03_integrated_research_scenarios:pv03Integrated,pv03_persisted_prediction_scenarios:persistedScenario,pv03_short_runtime_restart:pv03Restart,pv03_dependency_recovery:dependencyRecovery,pv03_service_recovery:serviceRecovery};
    mkdirSync("acceptance-output",{recursive: true});
    writeFileSync("acceptance-output/MCFT_PV02_I2E_NATIVE_COMPOSITION.json",JSON.stringify(composed,null,2)+"\n");
    console.log(JSON.stringify({status:composed.status,
      observations:a.retained_observations.map(x=>({ref:x.source_record_id,value:x.value_fraction,depth:x.measurement_depth_mm,reason:x.reason})),
      parameter_sources:{status:a.parameter_source_resolution.status,blockers:a.parameter_source_resolution.blocking_reasons},
      a:{storage:a.propagated.published_state.root_zone_storage_mm.mean,points:a.forecast.points.length,final:a.forecast.aggregates.final_storage_mm,hash:a.composition_hash},
      b:{storage:bRun.state.schema_version==="mcft_customer_assimilated_scalar_state_v1"?bRun.state.storage_mm:null,points:bRun.forecast.points.length,final:bRun.forecast.aggregates.final_storage_mm,hash:bRun.composition_hash},
      persistence:{a:persistA.status,b:persistB.status,idempotent:idempotentB.status,continuation:readFinalBody.state_record.object_ref},
      api_checks:apiChecks,production_eligible:false}));
    const report={status:"PASS_CUSTOMER_MQTT_TO_NATIVE_EVIDENCE_INGRESS_TEST_ONLY",scope,binding:b,read_role:who,
      cases:results,native_ingress:receipt,projection_acl:acl,other_tenant_selected:0,physical_started:false,root_zone_prediction:false};
    mkdirSync("acceptance-output",{recursive:true});
    writeFileSync("acceptance-output/MCFT_PV02_I1_NATIVE_MQTT.json",JSON.stringify(report,null,2)+"\n");
    console.log(JSON.stringify(report));
  } finally {
    if(broker)broker.end(true);
    await pool.end();
    await fixturePool.end();
  }
}
// An actual loopback TCP relay, with an explicitly closed listening socket during
// the outage. Only the test client's path is changed; native services stay intact.
const pv03Docker=async(args:string[])=>promisify(execFile)("docker",args,{timeout:30000,maxBuffer:2*1024*1024});
type Pv03ServiceIdentity={id:string;project:string;service:"postgres"|"mqtt"|"telemetry-ingest";startedAt:string};
async function pv03IsolatedContainer(service:Pv03ServiceIdentity["service"]):Promise<Pv03ServiceIdentity>{
  const r=await pv03Docker(["inspect","geox-v1-"+service]);
  const rows=JSON.parse(r.stdout);
  assert.equal(rows.length,1);
  const c=rows[0],labels=c.Config?.Labels??{};
  assert.match(c.Id,/^[a-f0-9]{64}$/);assert.equal(c.Name,"/geox-v1-"+service);
  assert.equal(labels["com.docker.compose.service"],service);
  assert.ok(typeof labels["com.docker.compose.project"]==="string"&&labels["com.docker.compose.project"]);
  assert.equal(labels["com.docker.compose.project.working_dir"],process.env.GITHUB_WORKSPACE);
  assert.equal(c.State.Running,true);
  if(service==="postgres")assert.ok(c.Config.Env.includes("POSTGRES_DB=geox_pv02_i1_test"));
  return {id:c.Id,project:labels["com.docker.compose.project"],service,startedAt:c.State.StartedAt};
}
async function pv03StopIsolated(id:Pv03ServiceIdentity){
  assert.notEqual(id.service,"telemetry-ingest");
  assert.equal((await pv03IsolatedContainer(id.service)).id,id.id);
  await pv03Docker(["stop","--time","10",id.id]);
  assert.equal((await pv03Docker(["inspect","--format","{{.State.Running}}",id.id])).stdout.trim(),"false");
}
async function pv03StartIsolated(id:Pv03ServiceIdentity){
  assert.notEqual(id.service,"telemetry-ingest");
  const r=await pv03Docker(["inspect","--format","{{json .State}}",id.id]);
  const before=JSON.parse(r.stdout);
  if(!before.Running)await pv03Docker(["start",id.id]);
  // Do not mistake docker start returning successfully for a live service.
  // Capture the exact process exit and its bounded diagnostics instead of
  // hiding a failing broker entrypoint under an MQTT event timeout.
  const after=JSON.parse((await pv03Docker(["inspect","--format","{{json .State}}",id.id])).stdout);
  if(!after.Running){
    const logs=await pv03Docker(["logs","--since",after.StartedAt,"--tail","40",id.id]);
    const raw=logs.stdout+"\n"+logs.stderr;
    // Never print passwords or arbitrary environment data. Classify only
    // service startup diagnostics, with exact state identity and exit code.
    const diagnostic=raw.split("\n").filter(l=>/error|permission|denied|owner|password.file|unable|failed|address already/i.test(l))
      .map(l=>l.replace(/[^\x20-\x7e]/g,"").slice(0,240)).filter(l=>!/(token|secret|credential|password=|postgres:\/\/)/i.test(l)).slice(-12);
    console.error(JSON.stringify({status:"PV03_DEPENDENCY_PROCESS_EXITED_AFTER_START",service:id.service,
      container_id:id.id,exit_code:after.ExitCode,started_at:after.StartedAt,finished_at:after.FinishedAt,
      diagnostic}));
    throw Error("PV03_DEPENDENCY_PROCESS_EXITED_AFTER_START:"+id.service+":"+after.ExitCode);
  }
}
async function pv03LoopbackProxy(target:string){
  const url=new URL(target);assert.equal(url.hostname,"127.0.0.1");
  assert.ok(url.port,"PV03_PROXY_PORT_REQUIRED");
  const sockets=new Set<Socket>();
  const server=createServer(client=>{
    const upstream=createConnection({host:"127.0.0.1",port:Number(url.port)});
    for(const socket of [client,upstream]){
      sockets.add(socket);socket.on("close",()=>sockets.delete(socket));
      socket.on("error",()=>{client.destroy();upstream.destroy();});
    }
    client.on("close",()=>upstream.destroy());upstream.on("close",()=>client.destroy());
    client.pipe(upstream);upstream.pipe(client);
  });
  const listen=(port:number)=>new Promise<void>((resolve,reject)=>{
    const error=(e:Error)=>{server.off("listening",ready);reject(e);};
    const ready=()=>{server.off("error",error);resolve();};
    server.once("error",error);server.once("listening",ready);server.listen(port,"127.0.0.1");
  });
  await listen(0);const address=server.address();assert.ok(address&&typeof address!=="string");
  const port=address.port;
  return {port,start:()=>listen(port),stop:async()=>{
    for(const socket of sockets)socket.destroy();
    if(server.listening)await new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()));
  }};
}
function pv03MqttEvent(client:ReturnType<typeof mqtt.connect>,event:"connect"|"close"|"error"){
  return new Promise<void>((resolve,reject)=>{
    const done=()=>{clearTimeout(timer);resolve();};
    const timer=setTimeout(()=>{client.off(event,done);reject(Error("PV03_MQTT_EVENT_TIMEOUT:"+event));},10000);
    client.once(event,done);
  });
}
async function runPv03Child(payload:unknown):Promise<any>{
  return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,["--import","tsx",process.argv[1],"--pv03-runtime-child"],{stdio:["pipe","pipe","pipe"],env:process.env});
    let stdout="",stderr="";const timer=setTimeout(()=>{child.kill("SIGKILL");reject(Error("PV03_CHILD_TIMEOUT"));},90000);
    child.stdout.setEncoding("utf8");child.stderr.setEncoding("utf8");
    child.stdout.on("data",chunk=>{stdout+=chunk;if(stdout.length>1000000)child.kill("SIGKILL");});
    child.stderr.on("data",chunk=>{stderr+=chunk;if(stderr.length>100000)child.kill("SIGKILL");});
    child.on("error",e=>{clearTimeout(timer);reject(e);});
    child.stdin.on("error",e=>{clearTimeout(timer);reject(e);});
    child.on("close",code=>{clearTimeout(timer);if(code!==0){reject(Error("PV03_CHILD_FAILED:"+code+":"+stderr.slice(0,1000)));return;}
      try{resolve(JSON.parse(stdout));}catch{reject(Error("PV03_CHILD_RECEIPT_INVALID"));}});
    child.stdin.end(JSON.stringify(payload));
  });
}
async function pv03RuntimeChild(){
  assert.equal(process.env.MCFT_I1_TEST_ONLY,"1");
  const url=needed("MCFT_I1_READ_DATABASE_URL");
  assert.equal(new URL(url).hostname,"127.0.0.1");assert.equal(new URL(url).pathname,"/geox_pv02_i1_test");
  let data="";for await(const chunk of process.stdin){data+=chunk.toString();if(data.length>2000000)throw Error("PV03_CHILD_INPUT_TOO_LARGE");}
  const input=JSON.parse(data);
  const pool=new Pool({connectionString:url,connectionTimeoutMillis:5000});
  try{
    const config={pool,runtime_chain_id:input.runtime_chain_id,customer_config:input.customer_config,bootstrap_logical_time:input.bootstrap_logical_time};
    const duplicate=input.duplicate?await executeCustomerNativeRuntimeTestTickV1({...config,...input.plans[0]}):null;
    if(input.duplicate){
      await assert.rejects(()=>executeCustomerNativeRuntimeTestTickV1({...config,...input.plans[0],historical:{...input.plans[0].historical,rainfall_mm:"999.000000"}}),/CLOSED_INTERVAL_INPUT_CONFLICT/);
      await assert.rejects(()=>executeCustomerNativeRuntimeTestTickV1({...config,...input.plans[2]}),/LOGICAL_INTERVAL_GAP_OR_STALE/);
      await assert.rejects(()=>executeCustomerNativeRuntimeTestTickV1({...config,...input.plans[1],historical:{...input.plans[1].historical,available_at:new Date(Date.parse(input.plans[1].logical_time)+60000).toISOString()}}),/HISTORICAL_FORCING_TIME_INVALID/);
    }
    let missed=false;
    const result=await runCustomerNativeRuntimeTestLoopV1({...config,logical_until:input.logical_until,cadence_ms:100,max_polls:8,clock_mode:"ACCELERATED_TEST",
      provider:async logical=>{if(input.miss_once&&!missed){missed=true;return null;}const plan=input.plans.find((p:any)=>p.logical_time===logical);return plan??null;}});
    console.log(JSON.stringify({pid:process.pid,duplicate,result,late_forcing_rejected:Boolean(input.duplicate),out_of_order_rejected:Boolean(input.duplicate)}));
  }finally{await pool.end();}
}
(process.argv.includes("--pv03-runtime-child")?pv03RuntimeChild():main()).catch(e=>{console.error(e);process.exitCode=1;});
