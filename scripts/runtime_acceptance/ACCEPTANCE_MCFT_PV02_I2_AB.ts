import assert from "node:assert/strict";
import { mkdirSync,writeFileSync } from "node:fs";
import { assimilateCustomerScalarTestV1,type CustomerScalarObservationV1,type SyntheticRootZoneOperatorV1 } from "../../apps/server/src/domain/soil_water/customer_scalar_assimilation_v1.js";
import { executeCustomerPure72hForecastV1,executePv03PersistedPredictionScenariosV1,projectCustomerNativeProductionReferenceV1,projectCustomerNativeScenarioComparisonV1,type CustomerForecastForcingPointV1 } from "../../apps/server/src/domain/twin_runtime/pure_72h_forecast_math_v1.js";
import { validateCustomerScalarRuntimeConfigV1,type CustomerScalarRuntimeConfigV1 } from "../../apps/server/src/domain/twin_runtime/customer_scalar_runtime_config_v1.js";
import { executeCustomerHourlyWaterBalanceV1,executeHourlyWaterBalanceV1,type CustomerHourlyWaterBalanceInputV1 } from "../../apps/server/src/domain/soil_water/hourly_water_balance_v1.js";
const start="2026-11-01T00:00:00.000Z",end="2026-11-01T01:00:00.000Z";
const param=(value:string,definition:string)=>({value,definition,source_ref:"test:controlled-fixture-"+definition});
const make=(depth:string,fc:string,pwp:string,sat:string):CustomerScalarRuntimeConfigV1=>({
  schema_version:"mcft_customer_scalar_runtime_config_v1",test_only:true,
  scope:{tenant_id:"test-tenant",project_id:"test-project",group_id:"test-group",field_id:"test-field",season_id:"test-season",zone_id:"test-zone"},
  effective_from:start,effective_until:"2026-11-01T03:00:00.000Z",
  crop_stage_code:"TEST_STAGE",crop_context_ref:"test:crop",kc_decimal:"1.000000",
  support:{kind:"SINGLE_EFFECTIVE_ROOT_ZONE",soil_type:"synthetic-homogeneous",support_ref:"test:root-support"},
  hydraulic:{root_depth_mm:param(depth,"effective-root-depth-mm"),field_capacity_fraction:param(fc,"fc-fraction"),wilting_point_fraction:param(pwp,"pwp-fraction"),saturation_fraction:param(sat,"saturation-fraction")},
  dynamics:{runoff_fraction:"0.100000",drainage_coefficient_per_hour:"0.200000",structural_process_stddev_mm_per_hour:"0.100000",rainfall_relative_stddev:"0.100000",crop_et_relative_stddev:"0.100000",executed_irrigation_relative_stddev:"0.100000"},
  dynamics_source_ref:"test:controlled-process-assumptions",parameter_uncertainty:"UNKNOWN_NOT_PROPAGATED"
});
function input(c:CustomerScalarRuntimeConfigV1,storage:string):CustomerHourlyWaterBalanceInputV1{
  return {customer_config:c,previous:{config_hash:validateCustomerScalarRuntimeConfigV1(c).config_hash,logical_time:start,state_ref:"test:initial-state",storage_mm:storage,storage_variance_mm2:"1.000000000000"},
    interval_start_exclusive:start,interval_end_inclusive:end,gross_rainfall_mm_decimal:"10.000000",historical_et0_mm_decimal:"1.000000",crop_stage_code:c.crop_stage_code,kc_decimal:c.kc_decimal,
    rainfall_source_ref:"test:rain",et0_source_ref:"test:et0",irrigation_zero_source_ref:"test:known-zero-irrigation"};
}
const a=make("400.000000","0.280000","0.100000","0.440000"),b=make("600.000000","0.320000","0.140000","0.460000");
const ia=input(a,"120.000000"),ib=input(b,"180.000000");
const ra=executeCustomerHourlyWaterBalanceV1(ia),rb=executeCustomerHourlyWaterBalanceV1(ib);
assert.equal(ra.published_state.root_zone_storage_mm.mean,"124.800000");
assert.equal(rb.published_state.root_zone_storage_mm.mean,"188.000000");
assert.equal(ra.published_state.root_zone_vwc_fraction.mean,"0.312000");
assert.equal(rb.published_state.root_zone_vwc_fraction.mean,"0.313333");
for(const r of [ra,rb]){assert.equal(r.mass_balance_trace.mass_balance_error_mm,"0.000000");assert.equal(r.formal_eligible,false);assert.equal(r.parameter_uncertainty,"UNKNOWN_NOT_PROPAGATED");assert.ok(Number(r.uncertainty_budget.next_storage_variance_mm2)>1);}
assert.equal(ra.computation_basis.root_zone_depth_mm,"400.000000");assert.equal(rb.computation_basis.root_zone_depth_mm,"600.000000");
assert.deepEqual(ra,executeCustomerHourlyWaterBalanceV1(ia));
assert.notEqual(ra.config_hash,rb.config_hash);
const next=executeCustomerHourlyWaterBalanceV1({...ia,interval_start_exclusive:end,interval_end_inclusive:"2026-11-01T02:00:00.000Z",previous:{config_hash:ra.config_hash,logical_time:end,state_ref:ra.state_ref,storage_mm:ra.published_state.root_zone_storage_mm.mean,storage_variance_mm2:ra.uncertainty_budget.next_storage_variance_mm2}});
assert.equal(next.computation_basis.previous_storage_mean_mm_decimal.value,"124.800000");
assert.throws(()=>validateCustomerScalarRuntimeConfigV1(make("400.000000","0.100000","0.280000","0.440000")),/HYDRAULIC_ORDER/);
assert.throws(()=>validateCustomerScalarRuntimeConfigV1(make("0.000000","0.280000","0.100000","0.440000")),/HYDRAULIC_ORDER/);
assert.throws(()=>executeCustomerHourlyWaterBalanceV1({...ia,previous:{...ia.previous,config_hash:rb.config_hash}}),/PREVIOUS_STATE_CONFIG/);
assert.throws(()=>executeCustomerHourlyWaterBalanceV1({...ia,irrigation_zero_source_ref:""}),/TEST_SOURCE_REF/);
assert.throws(()=>executeCustomerHourlyWaterBalanceV1({...ia,interval_end_inclusive:"2026-11-01T02:00:00.000Z"}),/INTERVAL_INVALID/);
const legacy=make("300.000000","0.300000","0.120000","0.450000"),il=input(legacy,"90.000000");
const old=executeHourlyWaterBalanceV1({config:validateCustomerScalarRuntimeConfigV1(legacy).math_config,interval_start_exclusive:start,interval_end_inclusive:end,previous_storage_mm_decimal:il.previous.storage_mm,previous_variance_basis:{basis_origin:"CARRIED_FROM_PREVIOUS_CONTINUATION_STATE",previous_state_ref:il.previous.state_ref,previous_storage_variance_mm2_decimal:il.previous.storage_variance_mm2},gross_rainfall_mm_decimal:il.gross_rainfall_mm_decimal,historical_et0_mm_decimal:il.historical_et0_mm_decimal,crop_stage_code:il.crop_stage_code,kc_decimal:il.kc_decimal,executed_irrigation_candidates:[]});
const same=executeCustomerHourlyWaterBalanceV1(il);
assert.deepEqual(same.published_state,old.published_state);assert.deepEqual(same.mass_balance_trace,old.mass_balance_trace);assert.deepEqual(same.uncertainty_budget,old.uncertainty_budget);

// Distinct synthetic full-root-zone mean case, NOT the I1 150 mm point.
const fcConfig={...a,effective_until:"2026-11-05T00:00:00.000Z"};
const prior=executeCustomerHourlyWaterBalanceV1(input(fcConfig,"120.000000"));
const obs:CustomerScalarObservationV1={test_only:true,scope:fcConfig.scope,source_record_id:"test:root-mean-001",binding_id:"test:customer-binding-001",
  observed_at:end,available_at:end,value_fraction:0.313,quality_status:"PASS",support:{kind:"SYNTHETIC_ROOT_ZONE_MEAN",root_zone_depth_mm:"400.000000",support_ref:fcConfig.support.support_ref}};
const operator:SyntheticRootZoneOperatorV1={test_only:true,kind:"SYNTHETIC_ROOT_ZONE_MEAN_H1_V1",binding_id:obs.binding_id,support_ref:fcConfig.support.support_ref,
  observation_variance:0.0001,variance_source_ref:"test:controlled-root-mean-variance",effective_from:start,effective_until:fcConfig.effective_until};
const point=assimilateCustomerScalarTestV1({customer_config:fcConfig,prior,observation:{...obs,support:{kind:"POINT_SUPPORT",measurement_depth_mm:150}},operator});
assert.equal(point.reason,"POINT_TO_ROOT_ZONE_MAPPING_NOT_ESTABLISHED");assert.equal(point.applied_state,null);
const invalid=assimilateCustomerScalarTestV1({customer_config:fcConfig,prior,observation:obs,operator:{...operator,binding_id:"test:other"}});
assert.equal(invalid.applied_state,null);
const update=assimilateCustomerScalarTestV1({customer_config:fcConfig,prior,observation:obs,operator});
assert.equal(update.status,"APPLIED_SYNTHETIC_ROOT_ZONE_MEAN");assert.ok(update.applied_state);
assert.ok(update.applied_state.root_zone_vwc_fraction>0.312&&update.applied_state.root_zone_vwc_fraction<0.313);
assert.ok(Number(update.applied_state.storage_variance_mm2)<Number(prior.uncertainty_budget.next_storage_variance_mm2));
const forcing:CustomerForecastForcingPointV1[]=Array.from({length:72},(_,i)=>({
  horizon_hour:i+1,interval_start:new Date(Date.parse(end)+i*3600000).toISOString(),
  interval_end:new Date(Date.parse(end)+(i+1)*3600000).toISOString(),target_time:new Date(Date.parse(end)+(i+1)*3600000).toISOString(),
  precipitation_assumption_mm:i===5?"5.000000":"0.000000",et0_assumption_mm:"0.100000",crop_stage_code:fcConfig.crop_stage_code,kc:fcConfig.kc_decimal,
  weather_source_ref:"test:forecast-rain-"+i,et0_source_ref:"test:forecast-et0-"+i,issued_at:end,available_at:end}));
const predicted=executeCustomerPure72hForecastV1({customer_config:fcConfig,source:update.applied_state,forcing});
const openLoop=executeCustomerPure72hForecastV1({customer_config:fcConfig,source:prior,forcing});
assert.equal(predicted.points.length,72);assert.equal(openLoop.points.length,72);
assert.equal(predicted.source_state_kind,"SYNTHETIC_ROOT_ZONE_MEAN_ASSIMILATED");assert.equal(openLoop.source_state_kind,"PRIOR_DRIVEN_NO_ASSIMILATION");
for(const r of [predicted,openLoop]){assert.ok(r.points.every(p=>p.mass_balance_error_mm==="0.000000"));assert.equal(r.formal_eligible,false);}
assert.deepEqual(predicted,executeCustomerPure72hForecastV1({customer_config:fcConfig,source:update.applied_state,forcing}));
assert.throws(()=>executeCustomerPure72hForecastV1({customer_config:fcConfig,source:prior,forcing:forcing.slice(1)}),/EXACT_72_POINTS/);
assert.throws(()=>executeCustomerPure72hForecastV1({customer_config:fcConfig,source:prior,forcing:forcing.map((p,i)=>i===0?{...p,available_at:"2026-11-01T01:01:00.000Z"}:p)}),/FUTURE_KNOWLEDGE/);
assert.throws(()=>executeCustomerPure72hForecastV1({customer_config:fcConfig,source:prior,forcing:forcing.map((p,i)=>i===0?{...p,target_time:p.interval_start}:p)}),/FORCING_TIME_MISMATCH/);

const production=projectCustomerNativeProductionReferenceV1({customer_config:fcConfig,state:update.applied_state,original_forecast:predicted});
assert.equal(production.modeled_no_irrigation.gross_rain_assumption_mm,"5.000000");
assert.equal(production.modeled_no_irrigation.effective_rain_model_mm,"4.500000");
assert.equal(production.modeled_no_irrigation.et0_assumption_mm,"7.200000");
assert.equal(production.modeled_no_irrigation.terminal_storage_mm,predicted.points[71].storage_mean_mm);
assert.equal(production.current_water.depletion_mm,"0.000000");
assert.equal(production.actual_field.net_irrigation_requirement_mm,null);
assert.equal(production.crop_stage.epistemic_status,"ASSUMED_TEST_CONTEXT");
assert.equal(production.spatial_support.whole_field_representative,false);
const referenceInput={customer_config:fcConfig,state:update.applied_state,original_forecast:predicted};
assert.deepEqual(projectCustomerNativeProductionReferenceV1(referenceInput),production);
assert.throws(()=>projectCustomerNativeProductionReferenceV1({...referenceInput,original_forecast:{...predicted,forecast_hash:"invalid"}}),/BASELINE_MISMATCH/);
const scenarios=executePv03PersistedPredictionScenariosV1({...referenceInput,alternatives:[
 {scenario_id:"EARLY",events:[{application_time:end,effective_irrigation_mm:"10.000000",assumption_ref:"test:equal-dose"}]},
 {scenario_id:"LATE",events:[{application_time:new Date(Date.parse(end)+23*3600000).toISOString(),effective_irrigation_mm:"10.000000",assumption_ref:"test:equal-dose"}]},
 {scenario_id:"DIFFERENT",events:[{application_time:new Date(Date.parse(end)+23*3600000).toISOString(),effective_irrigation_mm:"20.000000",assumption_ref:"test:different-dose"}]}
]});
const comparison=projectCustomerNativeScenarioComparisonV1(scenarios);
assert.equal(comparison.delay_comparisons.length,1);assert.equal(comparison.delay_comparisons[0].delay_hours,23);
assert.equal(comparison.delay_comparisons[0].same_assumed_effective_irrigation_mm,"10.000000");
assert.equal(comparison.actual_gross_irrigation_mm,null);assert.equal(comparison.action_authorized,false);
assert.deepEqual(comparison.options[0].modeled,production.modeled_no_irrigation);
mkdirSync("acceptance-output",{recursive:true});
writeFileSync("acceptance-output/MCFT_FOP_NATIVE_PRODUCTION_REFERENCE.json",JSON.stringify({status:"PASS_MCFT_FOP_NATIVE_PRODUCTION_REFERENCE_TEST_ONLY",production,comparison},null,2)+"\n");
console.log(JSON.stringify({status:"PASS_MCFT_FOP_NATIVE_PRODUCTION_REFERENCE_TEST_ONLY",production,comparison}));
const receipt={status:"PASS",test_only:true,production:false,model:"CUSTOMER_SCALAR_V1",results:[ra,rb],continuation:next,legacy_numerical_equivalence:true,negative_cases:5,customer_assimilation:{point,invalid,update},customer_forecast:{predicted,open_loop:openLoop},forecast_negative_cases:3};
writeFileSync("acceptance-output/MCFT_PV02_I2_AB.json",JSON.stringify(receipt,null,2)+"\n");
console.log(JSON.stringify({status:receipt.status,test_only:true,results:receipt.results,continuation:receipt.continuation,legacy_numerical_equivalence:true,negative_cases:5,customer_assimilation:receipt.customer_assimilation,
forecast_summary:{predicted:{count:predicted.points.length,first:predicted.points[0],last:predicted.points[71],aggregates:predicted.aggregates,hash:predicted.forecast_hash},open_loop:{count:openLoop.points.length,first:openLoop.points[0],last:openLoop.points[71],aggregates:openLoop.aggregates,hash:openLoop.forecast_hash}},forecast_negative_cases:3}));

// PV03 independent fixture: never presented as real observations or calibrated parameters.
import { compilePv03ScientificConfigV1,PV03_PARAMETER_UNITS_V1,type Pv03ScientificConfigV1,type Pv03ScientificParameterV1,type Pv03SourceV1,type Pv03ParameterKeyV1 } from "../../apps/server/src/domain/twin_runtime/customer_scalar_runtime_config_v1.js";
import { executePv03ResearchScenariosV1,type Pv03ResearchForcingPointV1 } from "../../apps/server/src/domain/twin_runtime/pure_72h_forecast_math_v1.js";
const pv03Issued=end,pv03Until="2026-11-05T00:00:00.000Z",pv03Support="fixture:zone-support";
const pv03Source=(value:string,unit:string):Pv03SourceV1=>({
  source_class:"SENSITIVITY_ASSUMPTION",source_ref:"fixture:pv03-controlled",source_sha256:"sha256:"+"1".repeat(64),
  available_at:pv03Issued,effective_from:start,effective_until:pv03Until,
  spatial_support:{kind:"ZONE",ref:pv03Support},vertical_support:{kind:"INTERVAL",top_mm:"0.000000",bottom_mm:"400.000000"},
  original_value:value,original_unit:unit,transformation:"IDENTITY",applicability_limits:["CONTROLLED_FIXTURE_NOT_FIELD_DATA"],
});
const pv03Values:Record<Pv03ParameterKeyV1,string>={root_depth_mm:"400.000000",field_capacity_fraction:"0.280000",wilting_point_fraction:"0.100000",
  saturation_fraction:"0.440000",kc:"1.000000",...fcConfig.dynamics};
const pv03Params=Object.fromEntries((Object.keys(PV03_PARAMETER_UNITS_V1) as Pv03ParameterKeyV1[]).map(k=>[k,{
  status:"CANDIDATE",value:pv03Values[k],unit:PV03_PARAMETER_UNITS_V1[k],source:pv03Source(pv03Values[k],PV03_PARAMETER_UNITS_V1[k]),
  mapping:{kind:"DIRECT_SUPPORT",ref:pv03Support,method:"CONTROLLED_FIXTURE"}}])) as Record<Pv03ParameterKeyV1,Pv03ScientificParameterV1>;
const pv03Config:Pv03ScientificConfigV1={schema_version:"mcft_pv03_scientific_config_v1",test_only:true,production_eligible:false,formal_eligible:false,
  data_mode:"CONTROLLED_FIXTURE",scope:fcConfig.scope,logical_time:pv03Issued,effective_until:pv03Until,crop_stage_code:fcConfig.crop_stage_code,
  root_zone_support_ref:pv03Support,context_refs:{field_ref:"fixture:field",crop_context_ref:"fixture:crop",soil_profile_refs:["fixture:soil"],device_binding_refs:[]},parameters:pv03Params};
const built=compilePv03ScientificConfigV1(pv03Config);
assert.equal(built.status,"RESEARCH_CALCULATION_CANDIDATE");assert.deepEqual(built.math_config,validateCustomerScalarRuntimeConfigV1(fcConfig).math_config);
const converted=structuredClone(pv03Config);const cp=converted.parameters.field_capacity_fraction;
if(cp.status!=="CANDIDATE")throw Error("FIXTURE_INVALID");
cp.source.original_value="28";cp.source.original_unit="percent";cp.source.transformation="PERCENT_TO_FRACTION";
assert.equal(compilePv03ScientificConfigV1(converted).math_config?.field_capacity_storage_mm,"112.000000");
cp.source.original_value="29";assert.throws(()=>compilePv03ScientificConfigV1(converted),/TRANSFORMED_VALUE_MISMATCH/);
const layered=structuredClone(pv03Config),lp=layered.parameters.field_capacity_fraction;if(lp.status!=="CANDIDATE")throw Error("FIXTURE_INVALID");
lp.source.source_class="SURVEY_PRIOR";lp.source.spatial_support={kind:"MAP_UNIT",ref:"fixture:survey"};lp.mapping={kind:"EXPLICIT_RESEARCH_TRANSFER",ref:"fixture:transfer",method:"HYPOTHETICAL_PROFILE"};
lp.source.original_unit="layer_profile";lp.source.transformation="LAYER_DEPTH_WEIGHTED";
lp.source.original_value=JSON.stringify([{source_ref:"fixture:layer1",top_mm:"0",bottom_mm:"200",unit:"percent",value:"24"},{source_ref:"fixture:layer2",top_mm:"200",bottom_mm:"400",unit:"percent",value:"32"}]);
assert.equal(compilePv03ScientificConfigV1(layered).math_config?.field_capacity_storage_mm,"112.000000");
lp.source.original_value=JSON.stringify([{source_ref:"fixture:gap",top_mm:"10",bottom_mm:"400",unit:"percent",value:"28"}]);
assert.throws(()=>compilePv03ScientificConfigV1(layered),/LAYER_GAP/);
const pv03Forcing: Pv03ResearchForcingPointV1[]=forcing.map(p=>({...p,weather_source:pv03Source(p.precipitation_assumption_mm,"mm"),et0_source:pv03Source(p.et0_assumption_mm,"mm")}));
const pv03Input={scientific_config:pv03Config,initial:{scope:fcConfig.scope,logical_time:pv03Issued,storage_mm:prior.published_state.root_zone_storage_mm.mean,
  storage_variance_mm2:prior.uncertainty_budget.next_storage_variance_mm2,source:pv03Source(prior.published_state.root_zone_storage_mm.mean,"mm")},forcing:pv03Forcing,
  alternatives:[{scenario_id:"EARLY_15",events:[{application_time:pv03Issued,effective_irrigation_mm:"15.000000",assumption_ref:"fixture:early"}]},
    {scenario_id:"LATE_25",events:[{application_time:forcing[23].interval_start,effective_irrigation_mm:"25.000000",assumption_ref:"fixture:late"}]}]};
const pv03=executePv03ResearchScenariosV1(pv03Input);
assert.equal(pv03.options.length,3);assert.deepEqual(pv03.options[0].points,openLoop.points);
assert.deepEqual(pv03.options[0].pointTraces,openLoop.point_traces);assert.deepEqual(pv03.options[0].aggregates,openLoop.aggregates);
assert.equal(pv03.options[1].points[0].assumed_irrigation_mm,"15.000000");assert.equal(pv03.options[2].points[23].assumed_irrigation_mm,"25.000000");
assert.deepEqual(pv03.options[2].points.slice(0,23),pv03.options[0].points.slice(0,23));
for(const o of pv03.options){assert.equal(o.points.length,72);assert.equal(o.pointTraces.length,72);assert.ok(o.points.every(p=>p.mass_balance_error_mm==="0.000000"));}
assert.equal(pv03.action_authorized,false);assert.deepEqual(pv03,executePv03ResearchScenariosV1(pv03Input));
const unknownConfig=structuredClone(pv03Config);unknownConfig.parameters.kc={status:"UNKNOWN",unit:"fraction",value:null,reason:"NO_SOURCE"};
assert.equal(compilePv03ScientificConfigV1(unknownConfig).status,"HOLD_UNKNOWN_PARAMETER");
assert.throws(()=>executePv03ResearchScenariosV1({...pv03Input,scientific_config:unknownConfig}),/CONFIG_INCOMPLETE/);
assert.throws(()=>compilePv03ScientificConfigV1({...pv03Config,data_mode:"RESEARCH_SOURCE_CANDIDATE"}),/FIXTURE_FORBIDDEN/);
const futureConfig=structuredClone(pv03Config);const future= futureConfig.parameters.kc;if(future.status!=="CANDIDATE")throw Error("FIXTURE_INVALID");future.source.available_at="2026-11-01T02:00:00.000Z";
assert.throws(()=>compilePv03ScientificConfigV1(futureConfig),/SOURCE_TIME_NOT_APPLICABLE/);
const pointConfig=structuredClone(pv03Config);const pointParam=pointConfig.parameters.field_capacity_fraction;if(pointParam.status!=="CANDIDATE")throw Error("FIXTURE_INVALID");pointParam.source.spatial_support.kind="POINT";
assert.throws(()=>compilePv03ScientificConfigV1(pointConfig),/DIRECT_SUPPORT_MISMATCH/);
assert.throws(()=>executePv03ResearchScenariosV1({...pv03Input,initial:{...pv03Input.initial,source:{...pv03Input.initial.source,spatial_support:{kind:"POINT",ref:pv03Support}}}}),/INITIAL_ROOT_ZONE_SUPPORT/);
assert.throws(()=>executePv03ResearchScenariosV1({...pv03Input,alternatives:[pv03Input.alternatives[0],pv03Input.alternatives[0]]}),/SCENARIO_ID/);
assert.throws(()=>executePv03ResearchScenariosV1({...pv03Input,forcing:pv03Forcing.slice(1)}),/EXACT_72/);
writeFileSync("acceptance-output/MCFT_PV03_RESEARCH_SCENARIOS.json",JSON.stringify(pv03,null,2)+"\n");
// Keep the exact frozen PV02 raw schema and validator contract; append PV03 evidence as a named extra member.
writeFileSync("acceptance-output/MCFT_PV02_I2_AB.json",JSON.stringify({...receipt,pv03_research_scenarios:pv03},null,2)+"\n");
console.log(JSON.stringify({status:"PASS_PV03_RESEARCH_SCENARIOS_TEST_ONLY",hash:pv03.scenario_set_hash,options:pv03.options.map(o=>({id:o.scenario_id,points:o.points.length,first:o.points[0],last:o.points[71],aggregates:o.aggregates})),source_verification:pv03.source_verification,production_eligible:false,formal_eligible:false}));
