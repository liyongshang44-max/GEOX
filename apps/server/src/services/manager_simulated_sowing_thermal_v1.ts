// Pure, isolated TEST_ONLY progression of a modeled sowing receipt.
// Never persist this as actual sowing or issue a BiologicalStageAuthority.
// The calling isolated host must read the exact verified journal receipt and
// independently retained synthetic temperature/policy records; a hash alone
// does not establish custody, scientific qualification or current consent.
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {dateValue,localDate} from '../domain/program/manager_corn_thermal_adapter_v1.js';
import {projectManagerSeasonThermalProgressV1} from '../domain/program/manager_season_thermal_progress_v1.js';
import {CROP_THERMAL_METHOD_V1} from '../../../../packages/crop-skills/src/index.js';
import {validateObservedSimulatedMeasureReceiptIntegrityV1,type ObservedSimulatedMeasureReceiptV1} from './manager_simulated_measure_receipt_v1.js';
import type {CornResidualToMaturityStagePolicyV1,CornBase50ThermalDayV1} from '../domain/twin_runtime/biological_stage_authority_v1.js';
type Scope=ObservedSimulatedMeasureReceiptV1['prepared']['scope'];
type Bind={scope:Scope;program_fact_id:string;crop_code:'CORN';cultivar_id:string;source_ref:string;content_sha256:string;test_only:true;source_lane:'SIMULATED_DEV_ONLY';formal_eligible:false;physical_execution:false;};
type HistoryDay={local_date:string;min_temp_f:number;max_temp_f:number;available_at:string;raw_fact_ref:string;raw_fact_sha256:string};
export type SimulatedDailyTemperatureHistoryV1=Bind&{
 semantics:'VIRTUAL_FIELD_COMPLETE_LOCAL_DAY_EXTREMA_F';local_time_zone:string;available_at:string;days:readonly HistoryDay[];
};
export type SimulatedCultivarThermalPolicyV1=Bind&{
 semantics:'VIRTUAL_CULTIVAR_THERMAL_POLICY_NOT_FIELD_QUALIFICATION';method_id:typeof CROP_THERMAL_METHOD_V1;available_at:string;policy:CornResidualToMaturityStagePolicyV1;
};
export type SimulatedSowingThermalInputV1={
 scope:Scope;program_fact_id:string;crop_code:'CORN';thermal_method_id:typeof CROP_THERMAL_METHOD_V1;cultivar_id:string;
 season_start:string;season_end:string;receipt:ObservedSimulatedMeasureReceiptV1;
 calendar:{semantics:'SIMULATED_LOGICAL_CALENDAR_NOT_WALL_CLOCK';local_time_zone:string;logical_as_of:string;modeled_sowing_day:string;sowing_admission_sha256:string};
 history:SimulatedDailyTemperatureHistoryV1;
 policy:SimulatedCultivarThermalPolicyV1;
 test_only:true;production_hold:true;physical_execution:false;
};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'] as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const same=(a:Scope,b:Scope)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const hex=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const instant=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const safety={test_only:true,production_hold:true,physical_execution:false,action_authority:false,science_authority:false,formal_eligible:false,production_eligible:false,actual_sowing_established:false,observed_phenology:false,harvest_schedule_established:false} as const;
const hold=(reason:string)=>({...safety,status:'HOLD' as const,reason});
const DAY=86400000;
function validBinding(record:Bind,input:SimulatedSowingThermalInputV1){
 const {content_sha256,...body}=record;
 return same(record.scope,input.scope)&&record.program_fact_id===input.program_fact_id&&record.crop_code===input.crop_code&&record.cultivar_id===input.cultivar_id&&
 id(record.source_ref)&&hex(content_sha256)&&digest(body)===content_sha256&&record.test_only===true&&record.source_lane==='SIMULATED_DEV_ONLY'&&record.formal_eligible===false&&record.physical_execution===false;
}
export function projectManagerModeledSowingThermalV1(input:SimulatedSowingThermalInputV1){
 try{
  if(input.test_only!==true||input.production_hold!==true||input.physical_execution!==false||!same(input.scope,input.scope)||
   input.crop_code!=='CORN'||input.thermal_method_id!==CROP_THERMAL_METHOD_V1||!id(input.program_fact_id)||!id(input.cultivar_id)||
   input.calendar.semantics!=='SIMULATED_LOGICAL_CALENDAR_NOT_WALL_CLOCK'||!instant(input.calendar.logical_as_of)||!hex(input.calendar.sowing_admission_sha256))return hold('SIMULATED_THERMAL_SCOPE_OR_MODE_INVALID');
  const r=input.receipt,p=r.prepared,c=input.calendar,h=input.history,b=input.policy;
  if(!validateObservedSimulatedMeasureReceiptIntegrityV1(r)||p.kind!=='SOWING'||p.candidate_id!=='SOWING_REFERENCE'||r.quantity_unit!=='SEEDS'||
   !same(p.scope,input.scope)||p.program_fact_id!==input.program_fact_id)return hold('EXACT_MODELED_SOWING_RECEIPT_REQUIRED');
  const observed=r.simulated_observed_at_ms,asOf=Date.parse(c.logical_as_of),modeledDate=c.modeled_sowing_day,today=localDate(asOf,c.local_time_zone);
  // The trusted journal supplies the exact modeled date and admission hash.
  // The wall receipt timestamp is never reinterpreted as the crop calendar.
  if(!/^\d{4}-\d{2}-\d{2}$/.test(modeledDate)||new Date(dateValue(modeledDate)).toISOString().slice(0,10)!==modeledDate||dateValue(modeledDate)<dateValue(input.season_start)||dateValue(today)>dateValue(input.season_end)||dateValue(today)<=dateValue(modeledDate))return hold('SIMULATED_THERMAL_CALENDAR_OUTSIDE_SEASON_OR_RECEIPT');
  if(!validBinding(h,input)||h.semantics!=='VIRTUAL_FIELD_COMPLETE_LOCAL_DAY_EXTREMA_F'||h.local_time_zone!==c.local_time_zone||!instant(h.available_at)||h.available_at>c.logical_as_of||
   !validBinding(b,input)||b.semantics!=='VIRTUAL_CULTIVAR_THERMAL_POLICY_NOT_FIELD_QUALIFICATION'||b.method_id!==CROP_THERMAL_METHOD_V1||!instant(b.available_at)||b.available_at>c.logical_as_of||
   h.source_ref===b.source_ref||!Number.isFinite(b.policy.maturity_gdu)||!Number.isFinite(b.policy.conservative_r5_reference_min_remaining_gdu))return hold('INDEPENDENT_SIMULATED_THERMAL_SOURCE_INVALID');
  const count=(dateValue(today)-dateValue(modeledDate))/DAY;
  if(!Array.isArray(h.days)||h.days.length!==count||count<1||count>732)return hold('SIMULATED_THERMAL_HISTORY_INCOMPLETE');
  const seen=new Set<string>(),days:CornBase50ThermalDayV1[]=[];
  for(const d of h.days){
   if(typeof d.local_date!=='string'||d.local_date<modeledDate||d.local_date>=today||!instant(d.available_at)||d.available_at>h.available_at||
     localDate(Date.parse(d.available_at),c.local_time_zone)<=d.local_date||!id(d.raw_fact_ref)||!hex(d.raw_fact_sha256)||seen.has(d.raw_fact_ref)||
     !Number.isFinite(d.min_temp_f)||!Number.isFinite(d.max_temp_f)||d.min_temp_f>d.max_temp_f)return hold('SIMULATED_THERMAL_DAY_INVALID_OR_FUTURE');
   seen.add(d.raw_fact_ref);
   days.push({local_date:d.local_date,coverage:'COMPLETE',min_temp_f:d.min_temp_f,max_temp_f:d.max_temp_f});
  }
  const projection=projectManagerSeasonThermalProgressV1({crop_code:input.crop_code,thermal_method_id:input.thermal_method_id,
   season_start:input.season_start,season_end:input.season_end,sowing:{earliest_date:modeledDate,latest_date:modeledDate},
   history:{local_time_zone:c.local_time_zone,days},as_of:c.logical_as_of,applicable_policy:b.policy});
  if(projection.status!=='THERMAL_REFERENCE_ONLY'||!projection.bounds||projection.bounds.missing_or_invalid_day_count!==0||!projection.stage)return hold('SIMULATED_THERMAL_REFERENCE_NOT_ESTABLISHED');
  const result={...safety,status:'SIMULATED_THERMAL_MODEL_REFERENCE' as const,semantics:'MODELED_SOWING_AND_SIMULATED_THERMAL_HISTORY_NOT_ACTUAL_FIELD_FACT' as const,
   scope:structuredClone(input.scope),program_fact_id:input.program_fact_id,crop_code:input.crop_code,cultivar_id:input.cultivar_id,
   thermal_method_id:input.thermal_method_id,calendar:structuredClone(c),modeled_sowing_date:modeledDate,
   modeled_sowing_receipt:{receipt_id:r.receipt_id,input_sha256:r.input_sha256,receipt_sha256:digest(r),simulated_observed_at_ms:observed},
   history_reference:{source_ref:h.source_ref,content_sha256:h.content_sha256},policy_reference:{source_ref:b.source_ref,content_sha256:b.content_sha256},
   bounds:projection.bounds,stage:projection.stage,stage_authority:null,reason_code:projection.reason_code};
  return {...result,result_sha256:digest(result)};
 }catch{return hold('SIMULATED_THERMAL_INPUT_INVALID');}
}
