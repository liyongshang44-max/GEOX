// Pure, isolated TEST_ONLY progression of a modeled sowing receipt.
// Never persist this as actual sowing or issue a BiologicalStageAuthority.
// The calling isolated host must read the exact verified journal receipt and
// independently retained synthetic temperature/policy records; a hash alone
// does not establish custody, scientific qualification or current consent.
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {dateValue,localDate} from '../domain/program/manager_corn_thermal_adapter_v1.js';
import {projectManagerSeasonThermalProgressV1} from '../domain/program/manager_season_thermal_progress_v1.js';
import {CROP_THERMAL_METHOD_V1,resolveReviewedCropMethodV1} from '../../../../packages/crop-skills/src/index.js';
import {validateObservedSimulatedMeasureReceiptIntegrityV1,type ObservedSimulatedMeasureReceiptV1} from './manager_simulated_measure_receipt_v1.js';
import {validateSimulatedScenarioHistoryIntegrityV1,type SimulatedScenarioCalendarV1,type SimulatedScenarioHistoryV1,type SimulatedScenarioRawRowV1} from './manager_simulated_scenario_calendar_v1.js';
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
type ThermalPolicyIdentityV1=Pick<SimulatedSowingThermalInputV1,'scope'|'program_fact_id'|'crop_code'|'cultivar_id'|'thermal_method_id'>;
export type SimulatedCurrentThermalIdentityV1=ThermalPolicyIdentityV1&Pick<SimulatedSowingThermalInputV1,'season_start'|'season_end'>;
function validBinding(record:Bind,input:ThermalPolicyIdentityV1){
 const {content_sha256,...body}=record;
 return same(record.scope,input.scope)&&record.program_fact_id===input.program_fact_id&&record.crop_code===input.crop_code&&record.cultivar_id===input.cultivar_id&&
 id(record.source_ref)&&hex(content_sha256)&&digest(body)===content_sha256&&record.test_only===true&&record.source_lane==='SIMULATED_DEV_ONLY'&&record.formal_eligible===false&&record.physical_execution===false;
}
// Current, independently retained TEST_ONLY policy entries supplied by the
// trusted source reader. Not browser/OCR data, not a new knowledge registry,
// and not licensed field qualification. The source reader must verify custody
// and current admission before returning its complete current catalogue.
export type SimulatedCultivarThermalCatalogEntryV1={
 policy:SimulatedCultivarThermalPolicyV1;
 version:string;
 status:'ACTIVE'|'DISABLED';
 valid_from:string;
 valid_until:string;
 content_sha256:string;
};
// Identity originates in the current saved seed/Program record and the
// reviewed active crop Skill, never from the selected policy itself. A
// mismatch in cultivar identity, even if FAO/maturity labels are similar,
// must not provide a stage-sensitive model estimate.
export function selectManagerSimulatedCultivarThermalPolicyV1(
 input:ThermalPolicyIdentityV1&{logical_as_of:string},
 catalog:readonly SimulatedCultivarThermalCatalogEntryV1[]){
 try{
  if(!same(input.scope,input.scope)||!id(input.program_fact_id)||!id(input.cultivar_id)||
    !instant(input.logical_as_of)||!resolveReviewedCropMethodV1('thermal_method_id',input.thermal_method_id,input.crop_code)||
    input.crop_code!=='CORN'||input.thermal_method_id!==CROP_THERMAL_METHOD_V1||!Array.isArray(catalog)||catalog.length>256)
   return hold('SIMULATED_CULTIVAR_POLICY_SELECTION_INVALID');
  // Foreign scope, crop, method or cultivar never takes part in selection.
  // A matching but invalid/disabled/expired/ambiguous record cannot trigger
  // fallback to a previous or different cultivar, nor can array order select it.
  const exact=catalog.filter(e=>same(e?.policy?.scope,input.scope)&&e.policy.program_fact_id===input.program_fact_id&&
   e.policy.crop_code===input.crop_code&&e.policy.cultivar_id===input.cultivar_id&&e.policy.method_id===input.thermal_method_id);
  if(exact.length===0)return hold('SIMULATED_CULTIVAR_POLICY_MISSING');
  if(exact.length!==1)return hold('SIMULATED_CULTIVAR_POLICY_AMBIGUOUS');
  const entry=exact[0],{content_sha256,...body}=entry,p=entry.policy;
  if(!id(entry.version)||!hex(content_sha256)||digest(body)!==content_sha256||
   !['ACTIVE','DISABLED'].includes(entry.status)||!instant(entry.valid_from)||!instant(entry.valid_until)||entry.valid_from>=entry.valid_until||
   !validBinding(p,input)||p.semantics!=='VIRTUAL_CULTIVAR_THERMAL_POLICY_NOT_FIELD_QUALIFICATION'||
   !instant(p.available_at)||p.available_at>entry.valid_from||
   !Number.isFinite(p.policy?.maturity_gdu)||!Number.isFinite(p.policy?.conservative_r5_reference_min_remaining_gdu)||
   p.policy.maturity_gdu<=0||p.policy.conservative_r5_reference_min_remaining_gdu<=0||
   p.policy.conservative_r5_reference_min_remaining_gdu>=p.policy.maturity_gdu)
   return hold('SIMULATED_CULTIVAR_POLICY_INVALID');
  if(entry.status!=='ACTIVE'||entry.valid_from>input.logical_as_of||entry.valid_until<=input.logical_as_of)
   return hold('SIMULATED_CULTIVAR_POLICY_NOT_CURRENT');
  return {...safety,status:'SIMULATED_CULTIVAR_POLICY_SELECTED' as const,policy:structuredClone(p),
   catalog_reference:{version:entry.version,content_sha256,source_ref:p.source_ref,policy_sha256:p.content_sha256}};
 }catch{return hold('SIMULATED_CULTIVAR_POLICY_INVALID');}
}
// Assemble the original projection input from admitted calendar history and
// exact current crop identity. The simulator supplies raw facts/catalogue only;
// it does not pick a station, logical phase, cultivar or a GDU policy. The
// existing journal revalidates raw references and consent before it persists
// the numerical result. The returned value itself gives no authority.
export async function prepareManagerModeledThermalInputFromAdmittedHistoryV1({
 identity,calendar,history,catalog,readRawFacts
}:{
 identity:SimulatedCurrentThermalIdentityV1|null;calendar:SimulatedScenarioCalendarV1;history:SimulatedScenarioHistoryV1|null;
 catalog:readonly SimulatedCultivarThermalCatalogEntryV1[];
 readRawFacts:(ids:readonly string[])=>Promise<readonly SimulatedScenarioRawRowV1[]>;
}){
 try{
  if(!identity||!history||!same(identity.scope,calendar.scope)||identity.program_fact_id!==calendar.program_fact_id||
    identity.crop_code!==calendar.crop_code||!validateSimulatedScenarioHistoryIntegrityV1(calendar,history))
   return hold('SIMULATED_THERMAL_CURRENT_IDENTITY_OR_HISTORY_REQUIRED');
  const current=history.admissions.at(-1),sowing=history.admissions.find(a=>a.kind==='SOWING_RECEIPT');
  if(!current||!sowing||current.modeled_day<=sowing.modeled_day)return hold('SIMULATED_THERMAL_WAIT_COMPLETE_DAY');
  const logical_as_of=current.modeled_day+'T12:00:00.000Z';
  const selected=selectManagerSimulatedCultivarThermalPolicyV1({...identity,logical_as_of},catalog);
  if(selected.status==='HOLD')return selected;
  // A unique admitted source must expose both daily extrema. Choosing one of
  // several sources by device ID, order or label would manufacture a science
  // decision; until an independent source/support selection exists hold.
  const bindings=calendar.bindings.filter(b=>['daily_min_temp_f','daily_max_temp_f'].every(metric=>b.observations.some(m=>m.metric===metric&&m.unit==='degF')));
  if(bindings.length!==1)return hold('SIMULATED_THERMAL_DAILY_SOURCE_MISSING_OR_AMBIGUOUS');
  const binding=bindings[0],days:HistoryDay[]=[];
  const observed=history.admissions.filter(a=>a.kind==='OBSERVATION'&&a.device_id===binding.device_id&&a.modeled_day>sowing.modeled_day&&a.modeled_day<=current.modeled_day);
  for(const admission of observed){
   const ids=admission.raw_refs.map(r=>r.split(':')[0]),rows=await readRawFacts(ids);
   if(rows.length!==ids.length||new Set(rows.map(r=>r.fact_id)).size!==ids.length||rows.some(r=>!ids.includes(r.fact_id)))return hold('SIMULATED_THERMAL_RAW_SOURCE_MISMATCH');
   const values=rows.map(row=>({row,j:row.record_json as any,p:(row.record_json as any)?.payload}));
   const valid=values.every(({row,j,p})=>row.source===binding.source&&j?.type==='raw_telemetry_v1'&&j.schema_version===1&&
    j.entity?.tenant_id===identity.scope.tenant_id&&j.entity?.device_id===binding.device_id&&p?.source===binding.source&&
    p.source_lane==='SIMULATED_DEV_ONLY'&&p.is_simulated===true&&p.formal_eligible===false&&p.evidence_level==='DEBUG'&&
    p.ts_ms===admission.wall_observed_at_ms&&Date.parse(j.occurred_at)===p.ts_ms&&
    admission.raw_refs.includes(row.fact_id+':'+digest([p.value,p.unit,p.ts_ms])));
   const min=values.filter(v=>v.p?.metric==='daily_min_temp_f'),max=values.filter(v=>v.p?.metric==='daily_max_temp_f');
   if(!valid||min.length!==1||max.length!==1||min[0].row.fact_id!==admission.primary_raw_fact_id||
    min[0].p.unit!=='degF'||max[0].p.unit!=='degF'||!Number.isFinite(min[0].p.value)||!Number.isFinite(max[0].p.value)||min[0].p.value>max[0].p.value)
    return hold('SIMULATED_THERMAL_RAW_SOURCE_MISMATCH');
   days.push({local_date:new Date(Date.parse(admission.modeled_day)-DAY).toISOString().slice(0,10),available_at:admission.modeled_day+'T00:00:00.000Z',
    min_temp_f:min[0].p.value,max_temp_f:max[0].p.value,raw_fact_ref:min[0].row.fact_id,raw_fact_sha256:digest([min[0].p.value,'degF',admission.wall_observed_at_ms])});
  }
  const count=(Date.parse(current.modeled_day)-Date.parse(sowing.modeled_day))/DAY;
  if(count<1||count>732||days.length!==count||new Set(days.map(d=>d.local_date)).size!==count)return hold('SIMULATED_THERMAL_HISTORY_INCOMPLETE');
  const bind={scope:identity.scope,program_fact_id:identity.program_fact_id,crop_code:identity.crop_code,cultivar_id:identity.cultivar_id,
    test_only:true as const,source_lane:'SIMULATED_DEV_ONLY' as const,formal_eligible:false as const,physical_execution:false as const};
  const h={...bind,semantics:'VIRTUAL_FIELD_COMPLETE_LOCAL_DAY_EXTREMA_F' as const,source_ref:'simulated-thermal-history-'+history.calendar_sha256,
    local_time_zone:'UTC',available_at:logical_as_of,days};
  const input:Omit<SimulatedSowingThermalInputV1,'receipt'>={...identity,calendar:{semantics:'SIMULATED_LOGICAL_CALENDAR_NOT_WALL_CLOCK',
    local_time_zone:'UTC',logical_as_of,modeled_sowing_day:sowing.modeled_day,sowing_admission_sha256:sowing.admission_sha256},
    history:{...h,content_sha256:digest(h)},policy:selected.policy,test_only:true,production_hold:true,physical_execution:false};
  return {...safety,status:'SIMULATED_THERMAL_INPUT_READY' as const,input,catalog_reference:selected.catalog_reference};
 }catch{return hold('SIMULATED_THERMAL_ASSEMBLY_INVALID');}
}
// Catalogue-driven entry: only the singleton selected by the exact current
// identity enters the original numerical projector. Its old hash-bound
// result remains reconstructible from the retained originally selected
// policy; a newly disabled catalogue edition cannot generate new results.
export function projectManagerModeledSowingThermalFromCatalogV1(input:Omit<SimulatedSowingThermalInputV1,'policy'>,
 catalog:readonly SimulatedCultivarThermalCatalogEntryV1[]){
 const selected=selectManagerSimulatedCultivarThermalPolicyV1({...input,logical_as_of:input.calendar?.logical_as_of},catalog);
 if(selected.status==='HOLD')return selected;
 return projectManagerModeledSowingThermalV1({...input,policy:selected.policy});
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
