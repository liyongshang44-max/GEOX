// Product-only TEST_ONLY composition. The caller independently admits all
// retained input bytes; this pure adapter never grants authority or acquires
// sources. No point sensor is promoted into effective root-zone support.
import {projectRetainedManagerThermalSourceV1} from '../program/manager_season_thermal_progress_v1.js';
import {mapBiologicalAuthorityToWaterUseStageV1,resolveCropWaterUseKcFromFrozenScheduleV1,type BiologicalToWaterUseStageMappingV1,type CropWaterUseKcScheduleEntryV1} from '../twin_runtime/biological_stage_authority_v1.js';
import {validateCustomerScalarRuntimeConfigV1,type CustomerScalarRuntimeConfigV1} from '../twin_runtime/customer_scalar_runtime_config_v1.js';
import {executeCustomerHourlyWaterBalanceV1} from '../soil_water/hourly_water_balance_v1.js';
import {semanticHashV1} from '../twin_runtime/canonical_identity_v1.js';
type Scope=CustomerScalarRuntimeConfigV1['scope'];
type Ref={ref:string;hash:string};
type Thermal=Parameters<typeof projectRetainedManagerThermalSourceV1>[0];
export type RawIrrigationInputV1={
 program:{fact_id:string;payload:Record<string,any>};thermal:Thermal;
 soil:Omit<CustomerScalarRuntimeConfigV1,'crop_stage_code'|'crop_context_ref'|'kc_decimal'>&{ref:Ref};
 observation:{scope:Scope;observed_at:string;vwc_fraction:number;vwc_stddev:number;support_ref:string;semantics:'ROOT_ZONE_EFFECTIVE_VWC_FRACTION';ref:Ref};
 weather:{scope:Scope;available_at:string;valid_until:string;semantics:'FAO56_GRASS_PM_HOURLY_ET0_RAIN_MM';ref:Ref;hours:readonly {end:string;et0_mm:number;rain_mm:number}[]};
 waterUse:{scope:Scope;available_at:string;valid_until:string;ref:Ref;mapping:BiologicalToWaterUseStageMappingV1;schedule:readonly CropWaterUseKcScheduleEntryV1[]};
 methodComparison?:Record<string,any>;
};
const keys=['tenant_id','project_id','group_id','field_id','season_id','zone_id'] as const;
const same=(a:any,b:any)=>keys.every(k=>typeof a?.[k]==='string'&&a[k]&&a[k]===b?.[k]);
const ref=(r:Ref)=>typeof r?.ref==='string'&&r.ref.startsWith('test:')&&r.ref.length>5&&/^sha256:[0-9a-f]{64}$/.test(r.hash);
const num=(v:number,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const instant=(v:string)=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const derived=(v:unknown):Ref=>{const hash=semanticHashV1(v);return {ref:'test:'+hash.slice(7),hash};};
const six=(v:number)=>v.toFixed(6),twelve=(v:number)=>v.toFixed(12);
export function composeManagerRawIrrigationV1(input:RawIrrigationInputV1){
 try{
  const {program,thermal,soil,observation:o,weather:w,waterUse:u}=input;
  const scope=soil.scope,asOf=thermal.as_of;
  if(thermal.crop_code!=='CORN'||program.payload.crop_code!=='CORN'||program.payload.targets?.yield_target_basis?.product_type!=='GRAIN_MAIZE'||
    thermal.scope.program_fact_id!==program.fact_id||!keys.slice(0,5).every(k=>scope[k]===thermal.scope[k as Exclude<typeof k,'zone_id'>]&&program.payload[k]===scope[k])||
    !same(scope,o.scope)||!same(scope,w.scope)||!same(scope,u.scope)||!ref(o.ref)||!ref(w.ref)||!ref(u.ref)||!ref(soil.ref)||
    !instant(asOf)||!asOf.endsWith(':00:00.000Z')||!instant(o.observed_at)||o.observed_at<asOf||Date.parse(o.observed_at)>=Date.parse(asOf)+3600000||o.support_ref!==soil.support.support_ref||
    o.semantics!=='ROOT_ZONE_EFFECTIVE_VWC_FRACTION'||!num(o.vwc_fraction,0,1)||!num(o.vwc_stddev,0.000001,1)||
    w.semantics!=='FAO56_GRASS_PM_HOURLY_ET0_RAIN_MM'||![w.available_at,w.valid_until,u.available_at,u.valid_until].every(instant)||
    w.available_at>asOf||u.available_at>asOf||w.hours.length!==72)return null;
  const start=new Date(Date.parse(asOf)+3600000).toISOString(),until=new Date(Date.parse(start)+3*86400000).toISOString();
  if(w.valid_until<until||u.valid_until<until||soil.effective_from>asOf||soil.effective_until<until)return null;
  const th=projectRetainedManagerThermalSourceV1(thermal);
  const stage='stage_authority' in th?th.stage_authority:null;
  if(!stage||stage.valid_from>asOf||stage.valid_until<until||!same(scope,stage.scope)||!stage.resolved_biological_stage)return null;
  const resolved=mapBiologicalAuthorityToWaterUseStageV1(stage,u.mapping);
  const kc=resolveCropWaterUseKcFromFrozenScheduleV1(resolved.resolved_water_use_stage,u.schedule);
  if(!num(kc.kc,0.01,2))return null;
  const stageRef=derived(stage),kcRef=derived({stage:stageRef,water_use:u.ref,resolved,kc});
  const {ref:soilRef,...rest}=soil;
  const config:CustomerScalarRuntimeConfigV1={...rest,crop_stage_code:kc.stage_code,crop_context_ref:stageRef.ref,kc_decimal:six(kc.kc)};
  const valid=validateCustomerScalarRuntimeConfigV1(config),depth=Number(valid.math_config.root_zone_depth_mm);
  if(!num(o.vwc_fraction,Number(soil.hydraulic.wilting_point_fraction.value),Number(soil.hydraulic.saturation_fraction.value)))return null;
  const state={scope,logical_time:asOf,forecast_initial_condition_at:start,observation:o.ref,observed_at:o.observed_at,alignment_semantics:'CURRENT_HOUR_SAMPLE_INITIAL_CONDITION_AT_NEXT_HOUR_TEST_ONLY',config_hash:valid.config_hash,storage_mm:six(o.vwc_fraction*depth),storage_variance_mm2:twelve((o.vwc_stddev*depth)**2)};
  const stateRef=derived(state);
  let previous={config_hash:valid.config_hash,logical_time:start,state_ref:stateRef.ref,storage_mm:state.storage_mm,storage_variance_mm2:state.storage_variance_mm2};
  let et=0;const trajectory:{end:string;horizon_hour:number;state_ref:string;depletion:string;mass_balance_error_mm:string}[]=[],daily:{day_start:string;day_end:string;et0_mm_day:number;depletion_mm:number}[]=[];let endState:ReturnType<typeof executeCustomerHourlyWaterBalanceV1>|null=null;
  for(const [i,h] of w.hours.entries()){
   const end=new Date(Date.parse(start)+(i+1)*3600000).toISOString();
   if(h.end!==end||!num(h.et0_mm,0,30)||!num(h.rain_mm,0,1000))return null;
   et+=h.et0_mm;
   endState=executeCustomerHourlyWaterBalanceV1({customer_config:config,previous,interval_start_exclusive:previous.logical_time,interval_end_inclusive:end,
    gross_rainfall_mm_decimal:six(h.rain_mm),historical_et0_mm_decimal:six(h.et0_mm),crop_stage_code:kc.stage_code,kc_decimal:config.kc_decimal,
    rainfall_source_ref:w.ref.ref,et0_source_ref:w.ref.ref,irrigation_zero_source_ref:'test:no-action-forecast-assumption'});
   trajectory.push({end,horizon_hour:i+1,state_ref:endState.state_ref,depletion:endState.published_state.depletion_from_field_capacity_mm,mass_balance_error_mm:endState.mass_balance_trace.mass_balance_error_mm});
   if((i+1)%24===0){if(et>30)return null;daily.push({day_start:new Date(Date.parse(end)-86400000).toISOString(),day_end:end,et0_mm_day:Number(six(et)),depletion_mm:Number(endState.published_state.depletion_from_field_capacity_mm)});et=0;}
   previous={config_hash:valid.config_hash,logical_time:end,state_ref:endState.state_ref,storage_mm:endState.computation_basis.storage_mean_mm_decimal.value,storage_variance_mm2:endState.computation_basis.storage_variance_mm2_decimal.value};
  }
  if(!endState)return null;
  const taw=Number(valid.math_config.field_capacity_storage_mm)-Number(valid.math_config.wilting_point_storage_mm);
  const depletion=Number(endState.published_state.depletion_from_field_capacity_mm);
  if(!num(depletion,0,taw))return null;
  const forecastRef=derived({state:stateRef,weather:w.ref,config:valid.config_hash,trajectory});
  const ds=daily.slice(0,2).map(point=>({scope,day_start:point.day_start,day_end:point.day_end,hydraulic_support_hash:soilRef.hash,stage_ref:stageRef,kc_ref:kcRef,et0_ref:w.ref,depletion_ref:derived({forecast:forecastRef,point}),stage_status:'RESOLVED',stage_code:kc.stage_code,stage_valid_from:stage.valid_from,stage_valid_until:stage.valid_until,et0_semantics:'FAO56_GRASS_PM_DAILY_MM',kc_semantics:'RESOLVED_STAGE_SINGLE_CROP_COEFFICIENT',depletion_time_role:'END_OF_DAY_NO_ACTION_FORECAST',et0_mm_day:point.et0_mm_day,kc:kc.kc,depletion_mm:point.depletion_mm}));
  if(ds.some(d=>!num(d.depletion_mm,0,taw)))return null;
  const context={scope,program_fact_id:program.fact_id,science_reference_applicability:'FAO56_STANDARD_REFERENCE_MATCHED',evidence_kind:'ISOLATED_FIXTURE',state_ref:stateRef,forecast_ref:forecastRef,hydraulic_support_ref:soilRef,issued_at:asOf,valid_until:until,depletion_semantics:'DEPLETION_FROM_FIELD_CAPACITY_MM',capacity_semantics:'FC_MINUS_PWP_TOTAL_AVAILABLE_WATER_MM',taw_mm:Number(six(taw)),root_depth_cm:depth/10,daily_points:ds,...(input.methodComparison?{method_comparison:input.methodComparison}:{})};
  const rs:Record<string,Ref>={'state_ref':stateRef,'forecast_ref':forecastRef,'hydraulic_support_ref':soilRef};
  for(const [i,d] of ds.entries())for(const k of ['stage_ref','kc_ref','et0_ref','depletion_ref'] as const)rs['daily.'+i+'.'+k]=d[k];
  const selection=Object.entries(rs).map(([k,x])=>({role:'irrigation.'+k,ref:x.ref,sha256:x.hash}));
  if(input.methodComparison)selection.push({role:'irrigation.method_comparison',ref:input.methodComparison.fact_id,sha256:input.methodComparison.content_sha256});
  return {context,selection,trace:{mcft:{scope,state_record:{object_ref:stateRef.ref,object_hash:stateRef.hash},forecast_record:{object_ref:forecastRef.ref,object_hash:forecastRef.hash}}},state,trajectory,stage,kc,thermal_bounds:th.bounds,thermal_history_reference:("history_reference" in th?th.history_reference:null)};
 }catch{return null;}
}
