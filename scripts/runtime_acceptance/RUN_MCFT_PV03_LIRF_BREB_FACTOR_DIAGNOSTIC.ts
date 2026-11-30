// Direct execution of the existing PV03 native trajectory; no alternate model.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {executePv03ResearchScenariosV1,type Pv03ResearchForcingPointV1} from "../../apps/server/src/domain/twin_runtime/pure_72h_forecast_math_v1.js";
import {PV03_PARAMETER_UNITS_V1,type Pv03ParameterKeyV1,type Pv03ScientificConfigV1,type Pv03ScientificParameterV1,type Pv03SourceV1} from "../../apps/server/src/domain/twin_runtime/customer_scalar_runtime_config_v1.js";
const raw=readFileSync("acceptance-output/PV03_LIRF_BREB_INPUT.json"),m=JSON.parse(raw.toString("utf8"));
const digest="sha256:"+createHash("sha256").update(raw).digest("hex");
assert.equal(digest,"sha256:319c2d1e0d44f1d21de84ca65ba6a8c192dc3b7a267cad82b941d864094fb175");
assert.equal(m.cases.length,5);
const priorRaw=readFileSync("acceptance-output/PV03_LIRF_BREB_RESULT.json");
assert.equal(createHash("sha256").update(priorRaw).digest("hex"),"c48c046a84918e224057c0bd423140d99de5d18955b6f8bbb6048806f4785b8c");
const prior=JSON.parse(priorRaw.toString("utf8"));assert.equal(prior.source_manifest_sha256,digest);
const stages=JSON.parse(readFileSync("acceptance-output/PV03_LIRF_BREB_STAGE_AUDIT.json","utf8"));
assert.equal(stages.cases.length,5);
const acquired=new Date(m.acquired_at_utc).toISOString();
// All original historical bytes are already known at this explicitly rebased
// research clock. It is NOT a reconstructed issue-time forecast in 2008.
const issue=new Date(Math.ceil(Date.parse(acquired)/3600000)*3600000+3600000).toISOString();
const add=(t:string,n:number)=>new Date(Date.parse(t)+n*3600000).toISOString();
const until=add(issue,72);
// All choices are fixed, symmetric or structural boundary probes; no target optimization.
const kcs=["0.500000","0.750000","1.000000"] as const;
const storageModes=["OBSERVED_MINUS_20","OBSERVED","OBSERVED_PLUS_20","AT_PWP","ZERO_STORAGE"] as const;
const stageModes=["FIXED_LABEL","LAST_OBSERVED_LABEL"] as const;
function run(c:any,kc:string,storageMode:typeof storageModes[number],stageMode:typeof stageModes[number],stage:any){
  const storage=(storageMode==="OBSERVED"?c.initial.storage_mm:storageMode==="AT_PWP"?(Number(c.pwp_fraction)*1050).toFixed(6):storageMode==="ZERO_STORAGE"?"0.000000":(Number(c.initial.storage_mm)+(storageMode==="OBSERVED_MINUS_20"?-20:20)).toFixed(6));
  const stageCode=stageMode==="FIXED_LABEL"?"RESEARCH_FIXED_1050MM_PROFILE":"LAST_OBSERVED_"+stage.stage.replace(/[^A-Za-z0-9]+/g,"_");
  const stageRef=stageMode==="FIXED_LABEL"?"fixed-profile-no-stage-authority":"Tmnt1:"+stage.cell+":last-observed-not-proven-current";
  const label="lirf"+c.year+"-"+c.treatment,zone=label+"-0-1050mm";
  const scope={tenant_id:"research-usda",project_id:"lirf"+c.year,group_id:label,field_id:label,season_id:String(c.year),zone_id:zone};
  const support={kind:"INTERVAL" as const,top_mm:"0.000000",bottom_mm:"1050.000000"};
  const source=(ref:string,v:string,unit:string,kind:Pv03SourceV1["source_class"],limits:string[],start=issue,end=until,vertical:Pv03SourceV1["vertical_support"]=support):Pv03SourceV1=>({
    source_class:kind,source_ref:"research:usda:1254006:"+ref,source_sha256:digest,
    available_at:issue,effective_from:start,effective_until:end,spatial_support:{kind:"ZONE",ref:zone},vertical_support:vertical,
    original_value:v,original_unit:unit,transformation:"IDENTITY",applicability_limits:["DERIVED_INPUT_MANIFEST_BINDS_ORIGINAL_CELLS","REBASED_CONDITIONAL_REPLAY_NOT_HISTORICAL_AS_OF",...limits]});
  const values:Record<Pv03ParameterKeyV1,string>={root_depth_mm:"1050.000000",field_capacity_fraction:c.fc_fraction,wilting_point_fraction:c.pwp_fraction,saturation_fraction:"0.400000",kc:kc,runoff_fraction:"0.100000",drainage_coefficient_per_hour:"0.200000",rainfall_relative_stddev:"0.100000",crop_et_relative_stddev:"0.100000",executed_irrigation_relative_stddev:"0.100000",structural_process_stddev_mm_per_hour:"0.100000"};
  const parameters={} as Record<Pv03ParameterKeyV1,Pv03ScientificParameterV1>;
  for(const k of Object.keys(values) as Pv03ParameterKeyV1[]){
    const kind=k==="root_depth_mm"||k==="field_capacity_fraction"?"MODEL_ESTIMATE":"SENSITIVITY_ASSUMPTION";
    parameters[k]={status:"CANDIDATE",value:values[k],unit:PV03_PARAMETER_UNITS_V1[k],
      source:source(label+":"+k,values[k],PV03_PARAMETER_UNITS_V1[k],kind,["NOT_PROSPECTIVELY_CALIBRATED","SENSITIVITY_ASSUMPTIONS_EXPLICIT"]),
      mapping:{kind:"EXPLICIT_RESEARCH_TRANSFER",ref:zone,method:"LIRF_TREATMENT_PROFILE_RESEARCH_CONDITIONAL_ONLY"}};
  }
  const scientific_config:Pv03ScientificConfigV1={schema_version:"mcft_pv03_scientific_config_v1",test_only:true,production_eligible:false,formal_eligible:false,data_mode:"RESEARCH_SOURCE_CANDIDATE",scope,logical_time:issue,effective_until:until,
    crop_stage_code:stageCode,root_zone_support_ref:zone,context_refs:{field_ref:"research:usda:lirf-"+c.year+":treatment-profile",crop_context_ref:"research:usda:"+label+":"+stageRef,soil_profile_refs:["research:usda:"+label+":profile"],device_binding_refs:[]},parameters};
  const forcing:Pv03ResearchForcingPointV1[]=c.forcing.map((f:any,i:number)=>{
    const start=add(issue,i),end=add(issue,i+1);
    const na={kind:"NOT_APPLICABLE" as const,reason:"WEATHER_FORCING_NOT_SOIL_DEPTH"};
    return {horizon_hour:i+1,interval_start:start,interval_end:end,target_time:end,precipitation_assumption_mm:f.rain_mm,et0_assumption_mm:f.etr_nonnegative_mm,kc:values.kc,crop_stage_code:scientific_config.crop_stage_code,issued_at:issue,
      weather_source:source("Weather"+c.year+":Hourly:"+f.precip_cell,f.rain_mm,"mm","MEASUREMENT",["STATION_PRECIP_NOT_PLOT_MEASUREMENT"],start,end,na),
      et0_source:source("Weather"+c.year+":Hourly:"+f.etr_cell,f.etr_nonnegative_mm,"mm",f.etr_clipped?"SENSITIVITY_ASSUMPTION":"MODEL_ESTIMATE",["TALL_REFERENCE_ETR_PAIRED_WITH_ASSUMED_TALL_KC",f.etr_clipped?"NEGATIVE_ETR_CLIPPED_TO_ZERO_RAW_RETAINED":"SIX_DECIMAL_NORMALIZATION"],start,end,na)};
  });
  const result=executePv03ResearchScenariosV1({scientific_config,initial:{scope,logical_time:issue,storage_mm:storage,storage_variance_mm2:"1.000000000000",
    source:source(label+":E"+c.initial.row+":H"+c.initial.row+":"+storageMode,storage,"mm",storageMode==="OBSERVED"?"MEASUREMENT":"SENSITIVITY_ASSUMPTION",[storageMode==="OBSERVED"?"FOUR_REPLICATION_MEAN_PROFILE_NEAR_DRIP_ROW":"COUNTERFACTUAL_STORAGE_NOT_MEASUREMENT","PREVIOUS_DAY_MEASUREMENT_CLOCK_UNKNOWN_NEXT_MIDNIGHT_TRANSFER_ASSUMPTION"])},forcing,
    alternatives:[{scenario_id:"ASSUMED_H01_1_NOT_VALIDATION",events:[{application_time:issue,effective_irrigation_mm:"1.000000",assumption_ref:"research:unused-sensitivity"}]},{scenario_id:"ASSUMED_H24_1_NOT_VALIDATION",events:[{application_time:add(issue,23),effective_irrigation_mm:"1.000000",assumption_ref:"research:unused-sensitivity"}]}]});
  const baseline=result.options[0];
  const chosen=baseline;
  assert.equal(chosen.points.length,72);assert.ok(chosen.points.every(p=>p.mass_balance_error_mm==="0.000000"));

  const horizons=[24,48,72].map(h=>{
    const ps=chosen.points.slice(0,h),sum=(key:"actual_crop_et_mm"|"requested_crop_et_mm"|"unmet_crop_et_mm"|"drainage_mm")=>ps.reduce((a,p)=>a+Number(p[key]),0);
    const obs=c.breb_daily.slice(0,h/24).reduce((a:number,p:any)=>a+Number(p.mm),0);
    return {horizon_hours:h,actual_et_mm:sum("actual_crop_et_mm"),requested_et_mm:sum("requested_crop_et_mm"),unmet_et_mm:sum("unmet_crop_et_mm"),drainage_mm:sum("drainage_mm"),end_storage_mm:Number(ps[h-1].storage_mean_mm),min_awf:Math.min(...ps.map(p=>Number(p.available_water_fraction))),below_pwp_et_positive_hours:ps.filter(p=>Number(p.previous_storage_mm)<=Number(c.pwp_fraction)*1050&&Number(p.actual_crop_et_mm)>0).length,observed_et_mm:obs,error_mm:sum("actual_crop_et_mm")-obs};
  });
  return {kc,storage_mode:storageMode,stage_mode:stageMode,initial_mm:storage,stage_code:stageCode,horizons,config_hash:result.config_hash,forcing_hash:result.forcing_hash,trajectory_hash:chosen.trajectoryHash,points:chosen.points};
}
const results=m.cases.map((c:any,i:number)=>{
  const st=stages.cases[i];assert.equal(st.start,c.calendar_start_mst);
  const cells=kcs.flatMap(k=>storageModes.flatMap(s=>stageModes.map(t=>run(c,k,s,t,st))));
  const base=cells.find(x=>x.kc==="0.750000"&&x.storage_mode==="OBSERVED"&&x.stage_mode==="FIXED_LABEL")!;
  // Reproduce original 360 numeric points exactly; provenance/hash may differ in diagnostic wrapper.
  const numeric=(p:any)=>[p.actual_crop_et_mm,p.requested_crop_et_mm,p.unmet_crop_et_mm,p.storage_mean_mm,p.drainage_mm,p.available_water_fraction,p.mass_balance_error_mm];
  assert.deepEqual(base.points.map(numeric),prior.results[i].baseline.points.map(numeric));
  const stagePairs=cells.filter(x=>x.stage_mode==="FIXED_LABEL").map(x=>{const y=cells.find(y=>y.kc===x.kc&&y.storage_mode===x.storage_mode&&y.stage_mode==="LAST_OBSERVED_LABEL")!;assert.deepEqual(x.points.map(numeric),y.points.map(numeric));return {kc:x.kc,storage:x.storage_mode,numerically_equal:true};});
  return {year:c.year,start:c.calendar_start_mst,last_observed_stage:st,pwp_mm:Number(c.pwp_fraction)*1050,fc_mm:Number(c.fc_fraction)*1050,baseline_reproduced:true,stage_pairs:stagePairs,cells};
});
const pick=(r:typeof results[number],k:string,s:typeof storageModes[number])=>r.cells.find(x=>x.kc===k&&x.storage_mode===s&&x.stage_mode==="FIXED_LABEL")!;
const summary=[24,48,72].map((h,j)=>{
  const byKc=kcs.map(k=>{const ps=results.map(r=>pick(r,k,"OBSERVED").horizons[j]);return{kc:k,n:ps.length,bias:ps.reduce((a,p)=>a+p.error_mm,0)/ps.length,mae:ps.reduce((a,p)=>a+Math.abs(p.error_mm),0)/ps.length,rmse:Math.sqrt(ps.reduce((a,p)=>a+p.error_mm**2,0)/ps.length),mean_et:ps.reduce((a,p)=>a+p.actual_et_mm,0)/ps.length};});
  const byStorage=storageModes.map(s=>{const ps=results.map(r=>pick(r,"0.750000",s).horizons[j]);return{storage:s,mean_et_delta_from_observed:ps.reduce((a,p,i)=>a+p.actual_et_mm-pick(results[i],"0.750000","OBSERVED").horizons[j].actual_et_mm,0)/ps.length,positive_et_at_or_below_pwp_hours:ps.reduce((a,p)=>a+p.below_pwp_et_positive_hours,0),unmet_et_mm:ps.reduce((a,p)=>a+p.unmet_et_mm,0)}});
  const interactions=results.flatMap(r=>storageModes.map(s=>{const a=pick(r,"1.000000",s).horizons[j].actual_et_mm-pick(r,"0.500000",s).horizons[j].actual_et_mm;const b=pick(r,"1.000000","OBSERVED").horizons[j].actual_et_mm-pick(r,"0.500000","OBSERVED").horizons[j].actual_et_mm;return {start:r.start,storage:s,interaction_mm:a-b};}));
  return{horizon_hours:h,by_kc:byKc,by_storage:byStorage,stage_label_effect_mm:0,interaction_max_abs_by_storage:storageModes.map(s=>({storage:s,max_abs_mm:Math.max(...interactions.filter(x=>x.storage===s).map(x=>Math.abs(x.interaction_mm)))}))};
});
const receipt={status:"PASS_PV03_BREB_NATIVE_FACTOR_DIAGNOSTIC_RESEARCH_ONLY",test_only:true,formal_eligible:false,production_eligible:false,action_authorized:false,target_fit:false,model_parameter_selection:false,source_manifest_sha256:digest,prior_result_sha256:createHash("sha256").update(priorRaw).digest("hex"),design:{kc:kcs,storage:storageModes,stage:stageModes,cases:results.length,trajectories:results.length*kcs.length*storageModes.length*stageModes.length,points:results.length*kcs.length*storageModes.length*stageModes.length*72},baseline_numeric_points_reproduced:360,stage_numeric_pairs:results.reduce((a,r)=>a+r.stage_pairs.length,0),summary,results,limits:["NEIGHBOR_FIELD_BREB_NOT_SAME_PLOT","STAGE_LAST_OBSERVED_NOT_CURRENT_AUTHORITY","NATIVE_STAGE_LABEL_ONLY_NOT_STAGE_KC_MAPPING","SOURCE_KCB_KS_NOT_INDEPENDENT_GROUND_TRUTH","ZERO_AND_PWP_COUNTERFACTUAL_NOT_FIELD_OBSERVATIONS","NATIVE_STORAGE_CLIP_NOT_PHYSIOLOGICAL_STRESS","NO_CAUSAL_FRACTION_OF_OBSERVED_ERROR_IDENTIFIED","NO_PARAMETER_TUNING"]};
writeFileSync("acceptance-output/PV03_LIRF_BREB_FACTOR_RESULT.json",JSON.stringify(receipt,null,2)+"\n");
console.log(JSON.stringify({status:receipt.status,design:receipt.design,baseline_numeric_points_reproduced:360,stage_numeric_pairs:receipt.stage_numeric_pairs,summary,case_h72:results.map(r=>({start:r.start,stage:r.last_observed_stage,pwp:r.pwp_mm,fc:r.fc_mm,cells:r.cells.filter(x=>x.kc==="0.750000"&&x.stage_mode==="FIXED_LABEL").map(x=>({storage:x.storage_mode,initial:x.initial_mm,...x.horizons[2]}))})),limits:receipt.limits}));
