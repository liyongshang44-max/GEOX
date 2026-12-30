// Product-only TEST_ONLY composition. The caller independently admits all
// retained input bytes; this pure adapter never grants authority or acquires
// sources. No point sensor is promoted into effective root-zone support.
import {createHash} from 'node:crypto';
import {buildIngressPhysicalQcSnapshotV1} from '../../evidence/ingress_physical_qc_snapshot_v1.js';
import type {CustomerScalarObservationV1,SyntheticRootZoneOperatorV1} from '../soil_water/customer_scalar_assimilation_v1.js';
import {projectRetainedManagerThermalSourceV1} from '../program/manager_season_thermal_progress_v1.js';
import {projectManagerModeledSowingThermalV1,type SimulatedSowingThermalInputV1} from '../../services/manager_simulated_sowing_thermal_v1.js';
import {validateSimulatedScenarioHistoryIntegrityV1,type SimulatedScenarioCalendarV1,type SimulatedScenarioHistoryV1} from '../../services/manager_simulated_scenario_calendar_v1.js';
import {resolveBiologicalStageAuthorityV1,mapBiologicalAuthorityToWaterUseStageV1,resolveCropWaterUseKcFromFrozenScheduleV1,type BiologicalToWaterUseStageMappingV1,type CropWaterUseKcScheduleEntryV1} from '../twin_runtime/biological_stage_authority_v1.js';
import {validateCustomerScalarRuntimeConfigV1,type CustomerScalarRuntimeConfigV1} from '../twin_runtime/customer_scalar_runtime_config_v1.js';
import {executeCustomerHourlyWaterBalanceV1} from '../soil_water/hourly_water_balance_v1.js';
import {semanticHashV1} from '../twin_runtime/canonical_identity_v1.js';
type Scope=CustomerScalarRuntimeConfigV1['scope'];
type Ref={ref:string;hash:string};
type Thermal=Parameters<typeof projectRetainedManagerThermalSourceV1>[0];
type ModeledThermal={input:SimulatedSowingThermalInputV1;calendar:SimulatedScenarioCalendarV1;history:SimulatedScenarioHistoryV1;wall_as_of:string};
export type RawIrrigationInputV1={
 program:{fact_id:string;payload:Record<string,any>};thermal:Thermal;
 soil:Omit<CustomerScalarRuntimeConfigV1,'crop_stage_code'|'crop_context_ref'|'kc_decimal'>&{ref:Ref};
 observation:ManagerRawIrrigationObservationEvidenceV1;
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
// The installation/operator description is supplied by the existing trusted
// source admission, separately from telemetry. A device or metric name cannot
// establish its spatial or vertical support. No real point -> root-zone
// transfer is qualified by this TEST_ONLY adapter.
type RootZoneSupportBindingV1={
 scope:Scope;device_id:string;field_bound_ts_ms:number;binding_id:string;
 test_only:true;support:CustomerScalarObservationV1['support'];operator:SyntheticRootZoneOperatorV1|null;
};
export type ManagerRawRootZoneDeviceCapabilityV1={
 scope:Scope;device_id:string;bound_ts_ms:number;registration_fact_id:string;template_code:string;descriptor_version:string;
 skill_refs:readonly {skill_id:string;version:string;binding_fact_id:string;definition_fact_id:string}[];
 installation_ref:string;source_admission_ref:string;source_admission_sha256:string;ref:Ref;
};
export type ManagerRawIrrigationObservationEvidenceV1={
 raw_fact_id:string;raw_record:Record<string,any>;
 observation_fact_id:string;observation_record:Record<string,any>;
 current_binding:{device_id:string;field_id:string;bound_ts_ms:number};
 admitted_support:RootZoneSupportBindingV1&{ref:Ref};
 // A retained read of the current registry is an additional provenance pin;
 // the hash alone is never a registration/installation/science grant.
 admitted_device_capability?:ManagerRawRootZoneDeviceCapabilityV1;
};
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const testRef=(s:unknown)=>typeof s==='string'&&s.startsWith('test:')&&s.length>5;
export function resolveManagerRawRootZoneObservationV1(
 e:ManagerRawIrrigationObservationEvidenceV1,
 soil:RawIrrigationInputV1['soil'],
){
 try{
  const {ref:bindingRef,...binding}=e.admitted_support;
  const c=e.current_binding,scope=soil.scope,op=binding.operator;
  const raw=e.raw_record,r=raw.payload,obs=e.observation_record,o=obs.payload;
  const ts=o.observed_at_ts_ms,device=binding.device_id;
  if(soil.test_only!==true||!same(scope,binding.scope)||binding.test_only!==true||!testRef(binding.binding_id)||
     typeof device!=='string'||!device||!ref(bindingRef)||bindingRef.hash!==semanticHashV1(binding)||
     !Number.isSafeInteger(binding.field_bound_ts_ms)||binding.field_bound_ts_ms<=0||
     !c||c.device_id!==device||c.field_id!==scope.field_id||c.bound_ts_ms!==binding.field_bound_ts_ms||
     !Number.isSafeInteger(ts)||ts<c.bound_ts_ms||
     raw.type!=='raw_telemetry_v1'||raw.schema_version!==1||obs.type!=='device_observation_v1'||
     raw.entity?.tenant_id!==scope.tenant_id||raw.entity?.device_id!==device||obs.entity?.device_id!==device||
     !keys.slice(0,4).every(k=>obs.entity?.[k]===scope[k])||
     r.ts_ms!==ts||!instant(raw.occurred_at)||Date.parse(raw.occurred_at)!==ts||
     r.metric!=='soil_moisture'||o.metric!=='soil_moisture'||o.unit!=='%VWC'||
     ![r,o].every(p=>p.source_lane==='SIMULATED_DEV_ONLY'&&p.is_simulated===true&&p.formal_eligible===false&&p.evidence_level==='DEBUG')||
     !num(o.value,0,100)||r.value!==o.value||!Array.isArray(o.quality_flags)||!o.quality_flags.length||!o.quality_flags.every((v:unknown)=>v==='OK'))return null;
  const rawId='raw_'+sha([scope.tenant_id,device,'soil_moisture',ts].join('|'));
  if(e.raw_fact_id!==rawId||r.telemetry_id!==rawId.slice(4)||o.source_fact_id!==rawId||
     e.observation_fact_id!=='obs_'+sha([scope.tenant_id,scope.field_id,device,'soil_moisture',ts,rawId].join('|')))return null;
  // A compatibility-normalized observation can have canonical %VWC even
  // when its source unit was unknown. Recheck the retained ingress snapshot
  // using the existing catalog and require the actual source QC to pass.
  const snapshot=buildIngressPhysicalQcSnapshotV1({source_fact_id:rawId,metric:r.metric,value:r.value,unit:r.unit});
  const qc=snapshot.physical_qc;
  if(semanticHashV1(o.ingress_physical_qc)!==semanticHashV1(snapshot)||
     qc.measurement_health!=='VALID'||qc.physical_validity!=='PASS'||qc.canonical_unit!=='%VWC'||qc.numeric_value!==o.value)return null;
  const observed_at=new Date(ts).toISOString(),support=binding.support;
  if(support.kind!=='SYNTHETIC_ROOT_ZONE_MEAN'||!op||op.test_only!==true||op.kind!=='SYNTHETIC_ROOT_ZONE_MEAN_H1_V1'||
     op.binding_id!==binding.binding_id||!testRef(op.variance_source_ref)||!testRef(op.support_ref)||
     soil.support.kind!=='SINGLE_EFFECTIVE_ROOT_ZONE'||support.support_ref!==soil.support.support_ref||op.support_ref!==support.support_ref||
     support.root_zone_depth_mm!==soil.hydraulic.root_depth_mm.value||
     !num(op.observation_variance,0.000000000001,1)||!instant(op.effective_from)||!instant(op.effective_until)||
     op.effective_from>observed_at||op.effective_until<=observed_at)return null;
  let capabilityRef:Ref|null=null;
  if(e.admitted_device_capability){
   const {ref:cap,...body}=e.admitted_device_capability;
   if(!ref(cap)||cap.hash!==semanticHashV1(body)||!same(body.scope,scope)||body.device_id!==device||
    body.bound_ts_ms!==c.bound_ts_ms||!/^sha256:[0-9a-f]{64}$/.test(body.source_admission_sha256)||
    ![body.registration_fact_id,body.template_code,body.descriptor_version,body.installation_ref,body.source_admission_ref].every(v=>typeof v==='string'&&v.length>0)||
    !Array.isArray(body.skill_refs)||!body.skill_refs.length||!body.skill_refs.every(r=>[r.skill_id,r.version,r.binding_fact_id,r.definition_fact_id].every(v=>typeof v==='string'&&v.length>0)))return null;
   capabilityRef=cap;
  }
  return {scope,observed_at,vwc_fraction:o.value/100,vwc_stddev:Math.sqrt(op.observation_variance),
   support_ref:support.support_ref,semantics:'ROOT_ZONE_EFFECTIVE_VWC_FRACTION' as const,
   ref:{ref:'test:'+e.observation_fact_id,hash:semanticHashV1(obs)},raw_ref:{ref:'test:'+rawId,hash:semanticHashV1(raw)},support_binding_ref:bindingRef,
   ...(capabilityRef?{device_capability_ref:capabilityRef}:{})};
 }catch{return null;}
}

// Shared existing stage/Kc reference projection, extracted unchanged from the
// raw-observation forecast composer. Native I1 can consume the same
// calculated stage and Kc before producing its own forecast, without running
// a second water-balance or claiming actual sowing. The retained source
// custody and current approvals remain duties of the trusted caller.
export function resolveManagerIrrigationStageKcV1({program,scope,asOf,until,observedAt,thermal,modeled,waterUse:u}:{
 program:RawIrrigationInputV1['program'];scope:Scope;asOf:string;until:string;observedAt:string;
 thermal:Thermal|null;modeled:ModeledThermal|null;waterUse:RawIrrigationInputV1['waterUse'];
}){
 try{
  const crop=modeled?.input.crop_code??thermal?.crop_code,thermalScope=modeled?.input.scope??thermal?.scope;
  if(!!thermal===!!modeled||crop!=='CORN'||program.payload.crop_code!=='CORN'||program.payload.targets?.yield_target_basis?.product_type!=='GRAIN_MAIZE'||
    (modeled?.input.program_fact_id??thermal?.scope.program_fact_id)!==program.fact_id||
    !keys.slice(0,5).every(k=>scope[k]===thermalScope?.[k as Exclude<typeof k,'zone_id'>]&&program.payload[k]===scope[k])||
    !same(scope,u.scope)||!ref(u.ref)||![asOf,until,observedAt,u.available_at,u.valid_until].every(instant)||
    !asOf.endsWith(':00:00.000Z')||until<=asOf||u.available_at>asOf||u.valid_until<until||
    (modeled?modeled.wall_as_of!==asOf:thermal!.as_of!==asOf))return null;
  const th=thermal?projectRetainedManagerThermalSourceV1(thermal):null;
  let stage=th&&'stage_authority' in th?th.stage_authority:null;
  let modelResult:ReturnType<typeof projectManagerModeledSowingThermalV1>|null=null;
  if(modeled){
   const m=modeled.input,h=modeled.history;
   if(program.payload.manager_reported_sowing||!validateSimulatedScenarioHistoryIntegrityV1(modeled.calendar,h)||modeled.calendar.program_fact_id!==program.fact_id||modeled.calendar.crop_code!==program.payload.crop_code||m.scope.program_id!==program.payload.program_id||!keys.slice(0,5).every(k=>modeled.calendar.scope[k as Exclude<typeof k,'zone_id'>]===scope[k]))return null;
   const logicalDay=m.calendar.logical_as_of.slice(0,10),sown=h.admissions.find(a=>a.kind==='SOWING_RECEIPT');
   if(!sown||sown.sowing_receipt_id!==m.receipt.receipt_id||sown.wall_observed_at_ms!==m.receipt.simulated_observed_at_ms||sown.modeled_day!==m.calendar.modeled_sowing_day||sown.admission_sha256!==m.calendar.sowing_admission_sha256||h.admissions.at(-1)?.modeled_day!==logicalDay||h.admissions.some(a=>a.modeled_day>logicalDay||a.wall_observed_at_ms>Date.parse(observedAt))||
    !m.history.days.every(d=>h.admissions.some(a=>a.kind==='OBSERVATION'&&(a.primary_raw_fact_id===d.raw_fact_ref||a.source_event_ref===d.raw_fact_ref)&&a.modeled_day>d.local_date&&a.modeled_day<=logicalDay&&a.wall_observed_at_ms<=Date.parse(observedAt)&&a.raw_refs.some(r=>r===d.raw_fact_ref+':'+d.raw_fact_sha256))))return null;
   const projected=projectManagerModeledSowingThermalV1(m);modelResult=projected;
   if(projected.status!=='SIMULATED_THERMAL_MODEL_REFERENCE'||!projected.stage.resolved_biological_stage)return null;
   // The biological descriptor is model-only with the logical crop calendar.
   // It stays private to this synthetic forecast and is never published as a
   // retained actual-sowing stage authority.
   const evidence=[{ref:'test:modeled-thermal:'+projected.result_sha256,hash:'sha256:'+projected.result_sha256,occurred_at:null,available_at:m.calendar.logical_as_of},{ref:'test:scenario-history:'+h.history_sha256,hash:'sha256:'+h.history_sha256,occurred_at:null,available_at:m.calendar.logical_as_of}];
   stage=resolveBiologicalStageAuthorityV1({authority_id:'test:modeled-calendar:'+projected.result_sha256,authority_version:'TEST_ONLY-modeled-calendar-v1',scope,crop_code:m.crop_code,cultivar_or_hybrid_id:m.cultivar_id,as_of_logical_time:m.calendar.logical_as_of,valid_from:m.calendar.logical_as_of,valid_until:new Date(Date.parse(m.calendar.logical_as_of)+4*86400000).toISOString(),epistemic_class:'THERMAL_MODEL_DERIVED',biological_stage_system:'CORN_RESIDUAL_TO_MATURITY_MODEL_V1',candidate_biological_stages:projected.stage.candidate_biological_stages,observed_biological_stage_claimed:false,evidence,method_ref:m.policy.source_ref,method_hash:'sha256:'+m.policy.content_sha256,uncertainty_contract_ref:'test:modeled-temperature-uncertainty',uncertainty_contract_hash:'sha256:'+projected.result_sha256,limitation_codes:['TEST_ONLY_SIMULATED_CROP_CALENDAR','NOT_ACTUAL_SOWING_OR_MATURITY','WALL_RELATIVE_SIMULATION_FORECAST','NO_ACTION_AUTHORITY']});
  }
  if(!stage||!same(scope,stage.scope)||!stage.resolved_biological_stage||!modeled&&(stage.valid_from>asOf||stage.valid_until<until))return null;
  const resolved=mapBiologicalAuthorityToWaterUseStageV1(stage,u.mapping);
  const kc=resolveCropWaterUseKcFromFrozenScheduleV1(resolved.resolved_water_use_stage,u.schedule);
  if(!num(kc.kc,0.01,2))return null;
  const modeledReference=modelResult?.status==='SIMULATED_THERMAL_MODEL_REFERENCE'?{semantics:'SIMULATED_LOGICAL_CROP_CALENDAR_WALL_RELATIVE_FORECAST_ONLY',logical_as_of:modelResult.calendar.logical_as_of,model_result_sha256:modelResult.result_sha256,history_sha256:modeled!.history.history_sha256,actual_sowing_established:false,test_only:true}:null;
  const stageRef=derived(modeledReference?{stage,modeled_reference:modeledReference}:stage),kcRef=derived({stage:stageRef,water_use:u.ref,resolved,kc});
  return {stage,kc,stageRef,kcRef,th,modeledReference,modelResult};
 }catch{return null;}
}

export function composeManagerRawIrrigationV1(input:RawIrrigationInputV1){return compose(input);}
export function composeManagerModeledCalendarIrrigationV1(input:Omit<RawIrrigationInputV1,'thermal'>&{modeledThermal:ModeledThermal}){
 return compose(input);
}
// The forecast interval remains wall-relative simulation transport time; the
// synthetic crop age is a separately pinned calendar input. Neither is an
// actual field maturity or future observation. The old actual-sowing path
// keeps its existing authority checks and cannot accept this overlay.
function compose(input:RawIrrigationInputV1|Omit<RawIrrigationInputV1,'thermal'>&{modeledThermal:ModeledThermal}){
 try{
  const {program,soil,weather:w,waterUse:u}=input;
  const o=resolveManagerRawRootZoneObservationV1(input.observation,soil);
  if(!o)return null;
  const modeled='modeledThermal' in input?input.modeledThermal:null;
  const thermal='thermal' in input?input.thermal:null;
  const scope=soil.scope,asOf=modeled?modeled.wall_as_of:thermal!.as_of;
  const crop=modeled?.input.crop_code??thermal?.crop_code,thermalScope=modeled?.input.scope??thermal?.scope;
  if(crop!=='CORN'||program.payload.crop_code!=='CORN'||program.payload.targets?.yield_target_basis?.product_type!=='GRAIN_MAIZE'||
    (modeled?.input.program_fact_id??thermal?.scope.program_fact_id)!==program.fact_id||!keys.slice(0,5).every(k=>scope[k]===thermalScope?.[k as Exclude<typeof k,'zone_id'>]&&program.payload[k]===scope[k])||
    !same(scope,o.scope)||!same(scope,w.scope)||!same(scope,u.scope)||!ref(o.ref)||!ref(w.ref)||!ref(u.ref)||!ref(soil.ref)||
    !instant(asOf)||!asOf.endsWith(':00:00.000Z')||!instant(o.observed_at)||o.observed_at<asOf||Date.parse(o.observed_at)>=Date.parse(asOf)+3600000||o.support_ref!==soil.support.support_ref||
    o.semantics!=='ROOT_ZONE_EFFECTIVE_VWC_FRACTION'||!num(o.vwc_fraction,0,1)||!num(o.vwc_stddev,0.000001,1)||
    w.semantics!=='FAO56_GRASS_PM_HOURLY_ET0_RAIN_MM'||![w.available_at,w.valid_until,u.available_at,u.valid_until].every(instant)||
    w.available_at>asOf||u.available_at>asOf||w.hours.length!==72)return null;
  const start=new Date(Date.parse(asOf)+3600000).toISOString(),until=new Date(Date.parse(start)+3*86400000).toISOString();
  if(w.valid_until<until||u.valid_until<until||soil.effective_from>asOf||soil.effective_until<until)return null;
  const stageResult=resolveManagerIrrigationStageKcV1({program,scope,asOf,until,observedAt:o.observed_at,thermal,modeled,waterUse:u});
  if(!stageResult)return null;
  const {stage,kc,stageRef,th,modeledReference,modelResult,kcRef}=stageResult;
  const {ref:soilRef,...rest}=soil;
  const config:CustomerScalarRuntimeConfigV1={...rest,crop_stage_code:kc.stage_code,crop_context_ref:stageRef.ref,kc_decimal:six(kc.kc)};
  const valid=validateCustomerScalarRuntimeConfigV1(config),depth=Number(valid.math_config.root_zone_depth_mm);
  if(!num(o.vwc_fraction,Number(soil.hydraulic.wilting_point_fraction.value),Number(soil.hydraulic.saturation_fraction.value)))return null;
  const state={scope,logical_time:asOf,forecast_initial_condition_at:start,observation:o.ref,raw_observation_origin:o.raw_ref,observation_support_binding:o.support_binding_ref,...(o.device_capability_ref?{observation_device_capability:o.device_capability_ref}:{}),observed_at:o.observed_at,alignment_semantics:'CURRENT_HOUR_SAMPLE_INITIAL_CONDITION_AT_NEXT_HOUR_TEST_ONLY',...(modeledReference?{modeled_calendar_reference:modeledReference}:{}),config_hash:valid.config_hash,storage_mm:six(o.vwc_fraction*depth),storage_variance_mm2:twelve((o.vwc_stddev*depth)**2)};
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
  const ds=daily.slice(0,2).map(point=>({scope,day_start:point.day_start,day_end:point.day_end,hydraulic_support_hash:soilRef.hash,stage_ref:stageRef,kc_ref:kcRef,et0_ref:w.ref,depletion_ref:derived({forecast:forecastRef,point}),stage_status:'RESOLVED',stage_code:kc.stage_code,stage_valid_from:modeledReference?asOf:stage.valid_from,stage_valid_until:modeledReference?until:stage.valid_until,et0_semantics:'FAO56_GRASS_PM_DAILY_MM',kc_semantics:'RESOLVED_STAGE_SINGLE_CROP_COEFFICIENT',depletion_time_role:'END_OF_DAY_NO_ACTION_FORECAST',et0_mm_day:point.et0_mm_day,kc:kc.kc,depletion_mm:point.depletion_mm}));
  if(ds.some(d=>!num(d.depletion_mm,0,taw)))return null;
  const context={scope,program_fact_id:program.fact_id,science_reference_applicability:'FAO56_STANDARD_REFERENCE_MATCHED',evidence_kind:'ISOLATED_FIXTURE',state_ref:stateRef,forecast_ref:forecastRef,hydraulic_support_ref:soilRef,issued_at:asOf,valid_until:until,depletion_semantics:'DEPLETION_FROM_FIELD_CAPACITY_MM',capacity_semantics:'FC_MINUS_PWP_TOTAL_AVAILABLE_WATER_MM',taw_mm:Number(six(taw)),root_depth_cm:depth/10,daily_points:ds,...(modeledReference?{modeled_calendar_reference:modeledReference}:{}),...(input.methodComparison?{method_comparison:input.methodComparison}:{})};
  const rs:Record<string,Ref>={'state_ref':stateRef,'forecast_ref':forecastRef,'hydraulic_support_ref':soilRef};
  for(const [i,d] of ds.entries())for(const k of ['stage_ref','kc_ref','et0_ref','depletion_ref'] as const)rs['daily.'+i+'.'+k]=d[k];
  const selection=Object.entries(rs).map(([k,x])=>({role:'irrigation.'+k,ref:x.ref,sha256:x.hash}));
  if(input.methodComparison)selection.push({role:'irrigation.method_comparison',ref:input.methodComparison.fact_id,sha256:input.methodComparison.content_sha256});
  return {context,selection,trace:{mcft:{scope,state_record:{object_ref:stateRef.ref,object_hash:stateRef.hash},forecast_record:{object_ref:forecastRef.ref,object_hash:forecastRef.hash}}},state,trajectory,stage,kc,thermal_bounds:modelResult?.status==='SIMULATED_THERMAL_MODEL_REFERENCE'?modelResult.bounds:th?.bounds??null,thermal_history_reference:modelResult?.status==='SIMULATED_THERMAL_MODEL_REFERENCE'?modelResult.history_reference:th&&'history_reference' in th?th.history_reference:null,...(modeledReference?{simulated_calendar_reference:modeledReference}:{})};
 }catch{return null;}
}
