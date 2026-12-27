// The noncommercial harvest reference expects independently observed inputs.
// This verifier binds each supplied scalar/window to an admitted raw-device
// event, rather than trusting a fixture's asserted harvest condition.
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import type {SimulatedHarvestTechnicalReviewInputV1} from './manager_simulated_harvest_reference_v1.js';
import {validateSimulatedScenarioHistoryIntegrityV1,type SimulatedScenarioCalendarV1,type SimulatedScenarioHistoryV1,type SimulatedScenarioRawRowV1} from './manager_simulated_scenario_calendar_v1.js';
// All strings below are explicitly defined for the independent simulator only.
// A real device skill has to separately qualify its measurement semantics.
export const SIMULATED_HARVEST_RAW_METRICS_V1=Object.freeze({
 moisture:['preharvest_kernel_moisture','percent'],uncertainty:['preharvest_kernel_uncertainty','percentage_point'],sample:['preharvest_kernel_sample_id','id'],
 phenology:['preharvest_black_layer','bool'],access:['harvest_field_trafficable','bool'],weather:['harvest_weather_access','bool'],weatherStart:['harvest_weather_start','ISO_INSTANT'],weatherEnd:['harvest_weather_end','ISO_INSTANT'],equipment:['harvest_combine_ready','bool'],equipmentStart:['harvest_combine_start','ISO_INSTANT'],equipmentEnd:['harvest_combine_end','ISO_INSTANT']
} as const);
type Binding={tenant_id:string;field_id:string;device_id:string;bound_at_ms:number};
export function verifySimulatedHarvestRawBindingV1(i:SimulatedHarvestTechnicalReviewInputV1,calendar:SimulatedScenarioCalendarV1,h:SimulatedScenarioHistoryV1,rows:SimulatedScenarioRawRowV1[],bindings:Binding[]){
 try{
 if(!validateSimulatedScenarioHistoryIntegrityV1(calendar,h)||h.admissions.at(-1)?.modeled_day!==i.logical_day||calendar.program_fact_id!==i.program_fact_id||digest(calendar.scope)!==digest(i.scope)||calendar.crop_code!==i.crop_code)return false;
 const raw=new Map(rows.map(r=>[r.fact_id,r]));if(raw.size!==rows.length)return false;
 const M=SIMULATED_HARVEST_RAW_METRICS_V1;
 const byRaw=(ref:string,metric:readonly [string,string],value:unknown)=>{
  const candidates=h.admissions.filter(a=>a.modeled_day===i.logical_day&&a.kind==='OBSERVATION'&&a.primary_raw_fact_id===ref);
  if(candidates.length!==1)return null;
  const a=candidates[0],binding=bindings.filter(b=>b.device_id===a.device_id),expected=calendar.bindings.find(b=>b.device_id===a.device_id);
  if(binding.length!==1||binding[0].tenant_id!==i.scope.tenant_id||binding[0].field_id!==i.scope.field_id||binding[0].bound_at_ms!==a.device_bound_at_ms||!expected||a.wall_observed_at_ms>i.wall_as_of_ms||i.wall_as_of_ms-a.wall_observed_at_ms>=expected.max_age_ms)return null;
  const match=(ref:string,m:readonly [string,string],v:unknown)=>{const r=raw.get(ref),j=r?.record_json as any,p=j?.payload;return !!r&&r.source===expected.source&&j.type==='raw_telemetry_v1'&&j.schema_version===1&&j.entity?.tenant_id===i.scope.tenant_id&&j.entity?.device_id===a.device_id&&p.source===expected.source&&p.source_lane==='SIMULATED_DEV_ONLY'&&p.is_simulated===true&&p.formal_eligible===false&&p.evidence_level==='DEBUG'&&p.ts_ms===a.wall_observed_at_ms&&p.metric===m[0]&&p.unit===m[1]&&p.value===v&&a.raw_refs.includes(ref+':'+digest([v,m[1],a.wall_observed_at_ms]));};
  if(!match(ref,metric,value))return null;
  const paired=(m:readonly [string,string],v:unknown)=>a.raw_refs.map(r=>r.split(':')[0]).filter(id=>match(id,m,v)).length===1;
  return {a,paired};
 };
 const samples=i.kernel.samples.map(s=>{const r=byRaw(s.raw_fact_ref,M.moisture,s.moisture_pct_wet_basis);if(!r||!r.a.raw_refs.includes(s.raw_fact_ref+':'+s.raw_fact_sha256)||!r.paired(M.uncertainty,s.absolute_uncertainty_pct)||!r.paired(M.sample,s.sample_id))return null;return r;});
 if(!samples.length||samples.some(s=>!s)||new Set(samples.map(s=>s?.a.device_id)).size!==1||samples[0]?.a.primary_raw_fact_id!==i.kernel.source_ref)return false;
 const p=byRaw(i.phenology.sample_ref,M.phenology,true),a=byRaw(i.access.source_ref,M.access,true),w=byRaw(i.weather.source_ref,M.weather,true),e=byRaw(i.equipment.source_ref,M.equipment,true);
 if(!p||!a||!w||!e||i.phenology.source_ref!==i.phenology.sample_ref||!p.a.raw_refs.includes(i.phenology.sample_ref+':'+i.phenology.sample_sha256)||!w.paired(M.weatherStart,i.weather.forecast.start)||!w.paired(M.weatherEnd,i.weather.forecast.end)||!e.paired(M.equipmentStart,i.equipment.window.start)||!e.paired(M.equipmentEnd,i.equipment.window.end))return false;
 return new Set([samples[0]?.a.device_id,p.a.device_id,a.a.device_id,w.a.device_id,e.a.device_id]).size===5;
 }catch{return false;}
}
