// Direct execution of the existing PV03 native trajectory; no alternate model.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {executePv03ResearchScenariosV1,type Pv03ResearchForcingPointV1} from "../../apps/server/src/domain/twin_runtime/pure_72h_forecast_math_v1.js";
import {PV03_PARAMETER_UNITS_V1,type Pv03ParameterKeyV1,type Pv03ScientificConfigV1,type Pv03ScientificParameterV1,type Pv03SourceV1} from "../../apps/server/src/domain/twin_runtime/customer_scalar_runtime_config_v1.js";
const raw=readFileSync("acceptance-output/PV03_LIRF_BREB_INPUT.json"),m=JSON.parse(raw.toString("utf8"));
const digest="sha256:"+createHash("sha256").update(raw).digest("hex");
assert.ok(m.cases.length>0);
const acquired=new Date(m.acquired_at_utc).toISOString();
// All original historical bytes are already known at this explicitly rebased
// research clock. It is NOT a reconstructed issue-time forecast in 2008.
const issue=new Date(Math.ceil(Date.parse(acquired)/3600000)*3600000+3600000).toISOString();
const add=(t:string,n:number)=>new Date(Date.parse(t)+n*3600000).toISOString();
const until=add(issue,72);
const results=m.cases.map((c:any)=>{
  const label="lirf"+c.year+"-"+c.treatment,zone=label+"-0-1050mm";
  const scope={tenant_id:"research-usda",project_id:"lirf"+c.year,group_id:label,field_id:label,season_id:String(c.year),zone_id:zone};
  const support={kind:"INTERVAL" as const,top_mm:"0.000000",bottom_mm:"1050.000000"};
  const source=(ref:string,v:string,unit:string,kind:Pv03SourceV1["source_class"],limits:string[],start=issue,end=until,vertical:Pv03SourceV1["vertical_support"]=support):Pv03SourceV1=>({
    source_class:kind,source_ref:"research:usda:1254006:"+ref,source_sha256:digest,
    available_at:issue,effective_from:start,effective_until:end,spatial_support:{kind:"ZONE",ref:zone},vertical_support:vertical,
    original_value:v,original_unit:unit,transformation:"IDENTITY",applicability_limits:["DERIVED_INPUT_MANIFEST_BINDS_ORIGINAL_CELLS","REBASED_CONDITIONAL_REPLAY_NOT_HISTORICAL_AS_OF",...limits]});
  const values:Record<Pv03ParameterKeyV1,string>={root_depth_mm:"1050.000000",field_capacity_fraction:c.fc_fraction,wilting_point_fraction:c.pwp_fraction,saturation_fraction:"0.400000",kc:"0.750000",runoff_fraction:"0.100000",drainage_coefficient_per_hour:"0.200000",rainfall_relative_stddev:"0.100000",crop_et_relative_stddev:"0.100000",executed_irrigation_relative_stddev:"0.100000",structural_process_stddev_mm_per_hour:"0.100000"};
  const parameters={} as Record<Pv03ParameterKeyV1,Pv03ScientificParameterV1>;
  for(const k of Object.keys(values) as Pv03ParameterKeyV1[]){
    const kind=k==="root_depth_mm"||k==="field_capacity_fraction"?"MODEL_ESTIMATE":"SENSITIVITY_ASSUMPTION";
    parameters[k]={status:"CANDIDATE",value:values[k],unit:PV03_PARAMETER_UNITS_V1[k],
      source:source(label+":"+k,values[k],PV03_PARAMETER_UNITS_V1[k],kind,["NOT_PROSPECTIVELY_CALIBRATED","SENSITIVITY_ASSUMPTIONS_EXPLICIT"]),
      mapping:{kind:"EXPLICIT_RESEARCH_TRANSFER",ref:zone,method:"LIRF_TREATMENT_PROFILE_RESEARCH_CONDITIONAL_ONLY"}};
  }
  const scientific_config:Pv03ScientificConfigV1={schema_version:"mcft_pv03_scientific_config_v1",test_only:true,production_eligible:false,formal_eligible:false,data_mode:"RESEARCH_SOURCE_CANDIDATE",scope,logical_time:issue,effective_until:until,
    crop_stage_code:"RESEARCH_FIXED_1050MM_PROFILE",root_zone_support_ref:zone,context_refs:{field_ref:"research:usda:lirf-"+c.year+":treatment-profile",crop_context_ref:"research:usda:"+label+":fixed-profile-no-stage-authority",soil_profile_refs:["research:usda:"+label+":profile"],device_binding_refs:[]},parameters};
  const forcing:Pv03ResearchForcingPointV1[]=c.forcing.map((f:any,i:number)=>{
    const start=add(issue,i),end=add(issue,i+1);
    const na={kind:"NOT_APPLICABLE" as const,reason:"WEATHER_FORCING_NOT_SOIL_DEPTH"};
    return {horizon_hour:i+1,interval_start:start,interval_end:end,target_time:end,precipitation_assumption_mm:f.rain_mm,et0_assumption_mm:f.etr_nonnegative_mm,kc:values.kc,crop_stage_code:scientific_config.crop_stage_code,issued_at:issue,
      weather_source:source("Weather"+c.year+":Hourly:"+f.precip_cell,f.rain_mm,"mm","MEASUREMENT",["STATION_PRECIP_NOT_PLOT_MEASUREMENT"],start,end,na),
      et0_source:source("Weather"+c.year+":Hourly:"+f.etr_cell,f.etr_nonnegative_mm,"mm",f.etr_clipped?"SENSITIVITY_ASSUMPTION":"MODEL_ESTIMATE",["TALL_REFERENCE_ETR_PAIRED_WITH_ASSUMED_TALL_KC",f.etr_clipped?"NEGATIVE_ETR_CLIPPED_TO_ZERO_RAW_RETAINED":"SIX_DECIMAL_NORMALIZATION"],start,end,na)};
  });
  const result=executePv03ResearchScenariosV1({scientific_config,initial:{scope,logical_time:issue,storage_mm:c.initial.storage_mm,storage_variance_mm2:"1.000000000000",
    source:source(label+":E"+c.initial.row+":H"+c.initial.row+":depth_integrated",c.initial.storage_mm,"mm","MEASUREMENT",["FOUR_REPLICATION_MEAN_PROFILE_NEAR_DRIP_ROW","PREVIOUS_DAY_MEASUREMENT_CLOCK_UNKNOWN_NEXT_MIDNIGHT_TRANSFER_ASSUMPTION"])},forcing,
    alternatives:[{scenario_id:"ASSUMED_H01_1_NOT_VALIDATION",events:[{application_time:issue,effective_irrigation_mm:"1.000000",assumption_ref:"research:unused-sensitivity"}]},{scenario_id:"ASSUMED_H24_1_NOT_VALIDATION",events:[{application_time:add(issue,23),effective_irrigation_mm:"1.000000",assumption_ref:"research:unused-sensitivity"}]}]});
  const baseline=result.options[0];
  const chosen=baseline;
  assert.equal(chosen.points.length,72);assert.ok(chosen.points.every(p=>p.mass_balance_error_mm==="0.000000"));
  const horizons=[24,48,72].map(h=>{
    const predicted=chosen.points.slice(0,h).reduce((a,p)=>a+Number(p.actual_crop_et_mm),0);
    const observed=c.breb_daily.slice(0,h/24).reduce((a:number,p:any)=>a+Number(p.mm),0);
    const persistence=Number(c.breb_previous_day_mm)*h/24;
    const reference=c.forcing.slice(0,h).reduce((a:number,p:any)=>a+Number(p.etr_nonnegative_mm),0);
    assert([predicted,observed,persistence,reference].every(Number.isFinite));
    return {horizon_hours:h,observed_et_mm:observed,native_et_mm:predicted,previous_day_et_baseline_mm:persistence,reference_etr_baseline_mm:reference,error_mm:predicted-observed,persistence_error_mm:persistence-observed,reference_error_mm:reference-observed};
  });
  return {year:c.year,calendar_start_mst:c.calendar_start_mst,calendar_end_mst:c.calendar_end_mst,initial:c.initial,fc_fraction:c.fc_fraction,breb_daily:c.breb_daily,breb_previous_day_mm:c.breb_previous_day_mm,horizons,baseline:chosen,scenario_set_hash:result.scenario_set_hash,config_hash:result.config_hash,forcing_hash:result.forcing_hash};
});
function metrics(v:number[]){assert(v.length>0);return{n:v.length,bias:v.reduce((a,b)=>a+b,0)/v.length,mae:v.reduce((a,b)=>a+Math.abs(b),0)/v.length,rmse:Math.sqrt(v.reduce((a,b)=>a+b*b,0)/v.length)}}
const summary=[24,48,72].map(h=>{const rows=results.flatMap(r=>r.horizons.filter(x=>x.horizon_hours===h));return {horizon_hours:h,native:metrics(rows.map(r=>r.error_mm)),previous_day_et:metrics(rows.map(r=>r.persistence_error_mm)),reference_etr:metrics(rows.map(r=>r.reference_error_mm))}});
const receipt={status:"PASS_PV03_LIRF_BREB_NATIVE_DAILY_ET_CONDITIONAL_COMPARATOR_RESEARCH_ONLY",source_manifest_sha256:digest,rebased_issue:issue,native_points:results.length*72,nonoverlap_windows:results.length,distinct_years:new Set(results.map(r=>r.year)).size,exact_horizon_time_verified:false,same_plot_verified:false,formal_eligible:false,production_eligible:false,real_forecast_as_of:false,root_zone_absolute_validation:false,summary,results,limitations:m.assumptions};
writeFileSync("acceptance-output/PV03_LIRF_BREB_RESULT.json",JSON.stringify(receipt,null,2)+"\n");
console.log(JSON.stringify({status:receipt.status,native_points:receipt.native_points,nonoverlap_windows:receipt.nonoverlap_windows,distinct_years:receipt.distinct_years,exact_horizon_time_verified:false,same_plot_verified:false,summary,windows:results.map(r=>({year:r.year,start:r.calendar_start_mst,horizons:r.horizons}))}));
