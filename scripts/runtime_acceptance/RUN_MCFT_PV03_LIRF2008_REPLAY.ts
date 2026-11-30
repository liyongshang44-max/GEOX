// Direct execution of the existing PV03 native trajectory; no alternate model.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {executePv03ResearchScenariosV1,type Pv03ResearchForcingPointV1} from "../../apps/server/src/domain/twin_runtime/pure_72h_forecast_math_v1.js";
import {normalizeFixedDecimalV1} from "../../apps/server/src/domain/soil_water/fixed_point_water_decimal_v1.js";
import {integratePv03LayerProfileV1,PV03_PARAMETER_UNITS_V1,type Pv03ParameterKeyV1,type Pv03ScientificConfigV1,type Pv03ScientificParameterV1,type Pv03SourceV1} from "../../apps/server/src/domain/twin_runtime/customer_scalar_runtime_config_v1.js";
const raw=readFileSync("acceptance-output/PV03_LIRF2008_INPUT.json"),m=JSON.parse(raw.toString("utf8"));
const digest="sha256:"+createHash("sha256").update(raw).digest("hex");
assert.equal(m.cases.length,18);
const acquired=new Date(m.acquired_at_utc).toISOString();
// All original historical bytes are already known at this explicitly rebased
// research clock. It is NOT a reconstructed issue-time forecast in 2008.
const issue=new Date(Math.ceil(Date.parse(acquired)/3600000)*3600000+3600000).toISOString();
const add=(t:string,n:number)=>new Date(Date.parse(t)+n*3600000).toISOString();
const until=add(issue,72);
const results=m.cases.map((c:any)=>{
  const label="lirf2008-"+c.treatment,zone=label+"-0-1050mm";
  const scope={tenant_id:"research-usda",project_id:"lirf2008",group_id:label,field_id:label,season_id:"2008",zone_id:zone};
  const support={kind:"INTERVAL" as const,top_mm:"0.000000",bottom_mm:"1050.000000"};
  const source=(ref:string,v:string,unit:string,kind:Pv03SourceV1["source_class"],limits:string[],start=issue,end=until,vertical:Pv03SourceV1["vertical_support"]=support):Pv03SourceV1=>({
    source_class:kind,source_ref:"research:usda:1254006:"+ref,source_sha256:digest,
    available_at:issue,effective_from:start,effective_until:end,spatial_support:{kind:"ZONE",ref:zone},vertical_support:vertical,
    original_value:v,original_unit:unit,transformation:"IDENTITY",applicability_limits:["DERIVED_INPUT_MANIFEST_BINDS_ORIGINAL_CELLS","REBASED_CONDITIONAL_REPLAY_NOT_2008_AS_OF",...limits]});
  const values:Record<Pv03ParameterKeyV1,string>={root_depth_mm:"1050.000000",field_capacity_fraction:c.fc_fraction,wilting_point_fraction:c.pwp_fraction,saturation_fraction:"0.400000",kc:"0.750000",runoff_fraction:"0.100000",drainage_coefficient_per_hour:"0.200000",rainfall_relative_stddev:"0.100000",crop_et_relative_stddev:"0.100000",executed_irrigation_relative_stddev:"0.100000",structural_process_stddev_mm_per_hour:"0.100000"};
  const parameters={} as Record<Pv03ParameterKeyV1,Pv03ScientificParameterV1>;
  for(const k of Object.keys(values) as Pv03ParameterKeyV1[]){
    const kind=k==="root_depth_mm"||k==="field_capacity_fraction"?"MODEL_ESTIMATE":"SENSITIVITY_ASSUMPTION";
    parameters[k]={status:"CANDIDATE",value:values[k],unit:PV03_PARAMETER_UNITS_V1[k],
      source:source(label+":"+k,values[k],PV03_PARAMETER_UNITS_V1[k],kind,["NOT_PROSPECTIVELY_CALIBRATED","SENSITIVITY_ASSUMPTIONS_EXPLICIT"]),
      mapping:{kind:"EXPLICIT_RESEARCH_TRANSFER",ref:zone,method:"LIRF_TREATMENT_PROFILE_RESEARCH_CONDITIONAL_ONLY"}};
  }
  const scientific_config:Pv03ScientificConfigV1={schema_version:"mcft_pv03_scientific_config_v1",test_only:true,production_eligible:false,formal_eligible:false,data_mode:"RESEARCH_SOURCE_CANDIDATE",scope,logical_time:issue,effective_until:until,
    crop_stage_code:"R4_RESEARCH_FIXED",root_zone_support_ref:zone,context_refs:{field_ref:"research:usda:lirf-section-d",crop_context_ref:"research:usda:"+label+":R4",soil_profile_refs:["research:usda:"+label+":profile"],device_binding_refs:[]},parameters};
  const forcing:Pv03ResearchForcingPointV1[]=c.forcing.map((f:any,i:number)=>{
    const start=add(issue,i),end=add(issue,i+1);
    const na={kind:"NOT_APPLICABLE" as const,reason:"WEATHER_FORCING_NOT_SOIL_DEPTH"};
    return {horizon_hour:i+1,interval_start:start,interval_end:end,target_time:end,precipitation_assumption_mm:f.rain_mm,et0_assumption_mm:f.etr_nonnegative_mm,kc:values.kc,crop_stage_code:scientific_config.crop_stage_code,issued_at:issue,
      weather_source:source("Hourly:"+f.precip_cell,f.rain_mm,"mm","MEASUREMENT",["STATION_PRECIP_NOT_PLOT_MEASUREMENT"],start,end,na),
      et0_source:source("Hourly:"+f.etr_cell,f.etr_nonnegative_mm,"mm",f.etr_clipped?"SENSITIVITY_ASSUMPTION":"MODEL_ESTIMATE",["TALL_REFERENCE_ETR_PAIRED_WITH_ASSUMED_TALL_KC",f.etr_clipped?"NEGATIVE_ETR_CLIPPED_TO_ZERO_RAW_RETAINED":"SIX_DECIMAL_NORMALIZATION"],start,end,na)};
  });
  const bounds=[0,150,450,750,1050];
  const layerRows=c.initial.layer_pct_raw.map((value:string,i:number)=>({source_ref:"research:usda:1254006:LIRF_Maize_2008:"+c.treatment+":"+c.initial.cells[i],
    top_mm:bounds[i].toFixed(6),bottom_mm:bounds[i+1].toFixed(6),value:normalizeFixedDecimalV1(value,6),unit:"percent"}));
  const initialSource:Pv03SourceV1={...source(label+":E127:H127:depth_integrated",JSON.stringify(layerRows),"layer_profile","MEASUREMENT",
    ["FOUR_REPLICATION_MEAN_PROFILE_NEAR_DRIP_ROW","EXACT_MEASUREMENT_CLOCK_UNKNOWN","EXPLICIT_MEASURED_DEPTH_INTERVALS","NATIVE_FIXED_POINT_NORMALIZATION_RAW_RETAINED"]),
    transformation:"LAYER_DEPTH_INTEGRATED_STORAGE"};
  const initialStorage=integratePv03LayerProfileV1(initialSource,"1050.000000").storage_mm;
  assert.ok(Math.abs(Number(initialStorage)-Number(c.initial.storage_mm))<0.002);
  const result=executePv03ResearchScenariosV1({scientific_config,initial:{scope,logical_time:issue,storage_mm:initialStorage,storage_variance_mm2:"1.000000000000",
    source:initialSource},forcing,
    alternatives:[{scenario_id:"ASSUMED_RECORDED_DAILY_IRRIGATION",events:[{application_time:add(issue,c.assumed_application_offset_hours),effective_irrigation_mm:Number(c.assumed_effective_mm)>0?c.assumed_effective_mm:"1.000000",assumption_ref:"research:usda:"+label+":C128:daily-applied-not-effective;assume-noon-and-100-percent"}]},{scenario_id:"ASSUMED_H24_1_NOT_VALIDATION",events:[{application_time:add(issue,23),effective_irrigation_mm:"1.000000",assumption_ref:"research:unused-sensitivity"}]}]});
  const baseline=result.options[0];
  const chosen=Number(c.assumed_effective_mm)>0?result.options[1]:baseline;
  assert.equal(chosen.points.length,72);assert.ok(chosen.points.every(p=>p.mass_balance_error_mm==="0.000000"));
  const observed=Number(c.target.storage_mm),predicted=Number(chosen.points[47].storage_mean_mm),persistence=Number(initialStorage);
  return {treatment:c.treatment,nominal_measurement_hour_mst:c.nominal_measurement_hour_mst,nominal_horizon_hours:48,exact_horizon_verified:false,source_doy_initial:253,source_doy_target:255,
    initial_mm:persistence,initial_source:initialSource,initial_original_high_precision_mm:c.initial.storage_mm,initial_native_normalization_delta_mm:persistence-Number(c.initial.storage_mm),observed_mm:observed,native_prediction_mm:predicted,persistence_prediction_mm:persistence,error_mm:predicted-observed,persistence_error_mm:persistence-observed,
    irrigation_daily_cell:c.irrigation_daily_cell,irrigation_applied_mm:Number(c.irrigation_applied_mm_raw),assumed_effective_mm:Number(c.assumed_effective_mm),assumed_application_offset_hours:c.assumed_application_offset_hours,
    selected_scenario:chosen,baseline,scenario_set_hash:result.scenario_set_hash,config_hash:result.config_hash,forcing_hash:result.forcing_hash};
});
function metrics(v:number[]){return{n:v.length,bias:v.reduce((a,b)=>a+b,0)/v.length,mae:v.reduce((a,b)=>a+Math.abs(b),0)/v.length,rmse:Math.sqrt(v.reduce((a,b)=>a+b*b,0)/v.length)}}
const primary=results.filter(r=>r.nominal_measurement_hour_mst===12);
const summarize=(rows:typeof results)=>({native:metrics(rows.map(r=>r.error_mm)),persistence:metrics(rows.map(r=>r.persistence_error_mm))});
const diagnostic={no_recorded_irrigation:summarize(primary.filter(r=>r.irrigation_applied_mm===0)),recorded_daily_irrigation_assumed_effective_and_timing:summarize(primary.filter(r=>r.irrigation_applied_mm>0)),all_treatment_means_sensitivity_only:summarize(primary)};
const receipt={status:"PASS_PV03_LIRF2008_NATIVE_MEASURED_LAYER_INITIAL_STORAGE_REPLAY_RESEARCH_ONLY",source_manifest_sha256:digest,rebased_issue:issue,real_forecast_as_of:false,formal_eligible:false,production_eligible:false,
  actual_time_matched_horizons:{h24:{n:0,metrics:null},h48:{n:0,metrics:null},h72:{n:0,metrics:null}},
  nominal_48h_diagnostic:diagnostic,distinct_treatment_means:6,distinct_validation_dates:1,nominal_timing_sensitivity:[8,12,16].map(h=>({hour:h,no_recorded_irrigation:summarize(results.filter(r=>r.nominal_measurement_hour_mst===h&&r.irrigation_applied_mm===0)),recorded_daily_irrigation:summarize(results.filter(r=>r.nominal_measurement_hour_mst===h&&r.irrigation_applied_mm>0))})),
  results,limitations:m.assumptions};
writeFileSync("acceptance-output/PV03_LIRF2008_NATIVE_REPLAY.json",JSON.stringify(receipt,null,2)+"\n");
console.log(JSON.stringify({status:receipt.status,nominal_48h_diagnostic:diagnostic,sensitivity:receipt.nominal_timing_sensitivity,actual_time_matched_horizons:receipt.actual_time_matched_horizons}));
