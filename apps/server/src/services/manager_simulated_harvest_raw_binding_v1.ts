// The noncommercial harvest reference expects independently observed inputs.
// This verifier binds each supplied scalar/window to an admitted raw-device
// event, rather than trusting a fixture's asserted harvest condition.
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import type {PoolClient} from 'pg';
import {NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_SHA256_V1,type SimulatedHarvestSourceAdmissionV1,type SimulatedHarvestTechnicalReviewInputV1} from './manager_simulated_harvest_reference_v1.js';
import type {SimulatedSowingThermalInputV1} from './manager_simulated_sowing_thermal_v1.js';
import {validateSimulatedScenarioHistoryIntegrityV1,type SimulatedScenarioCalendarV1,type SimulatedScenarioHistoryV1,type SimulatedScenarioRawRowV1,type SimulatedScenarioAdmissionV1} from './manager_simulated_scenario_calendar_v1.js';
// All strings below are explicitly defined for the independent simulator only.
// A real device skill has to separately qualify its measurement semantics.
export const SIMULATED_HARVEST_RAW_METRICS_V1=Object.freeze({
 moisture:['preharvest_kernel_moisture','percent'],uncertainty:['preharvest_kernel_uncertainty','percentage_point'],sample:['preharvest_kernel_sample_id','id'],
 phenology:['preharvest_black_layer','bool'],access:['harvest_field_trafficable','bool'],weather:['harvest_weather_access','bool'],weatherStart:['harvest_weather_start','ISO_INSTANT'],weatherEnd:['harvest_weather_end','ISO_INSTANT'],equipment:['harvest_combine_ready','bool'],equipmentStart:['harvest_combine_start','ISO_INSTANT'],equipmentEnd:['harvest_combine_end','ISO_INSTANT']
} as const);
type Binding={tenant_id:string;field_id:string;device_id:string;bound_at_ms:number};
export function verifySimulatedHarvestRawBindingV1(i:Pick<SimulatedHarvestTechnicalReviewInputV1,'scope'|'program_fact_id'|'crop_code'|'logical_day'|'wall_as_of_ms'|'kernel'|'phenology'|'access'|'weather'|'equipment'>,calendar:SimulatedScenarioCalendarV1,h:SimulatedScenarioHistoryV1,rows:SimulatedScenarioRawRowV1[],bindings:Binding[]){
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

// This contract is an independently admitted TEST_ONLY measurement-support
// description. A sensor's raw moisture metric does not itself establish that
// the measurement is representative or preharvest. The trusted caller must
// verify custody and current admission before providing it.
type Scope=SimulatedHarvestTechnicalReviewInputV1['scope'];
export type SimulatedPreharvestRawSupportV1={
 scope:Scope;program_fact_id:string;calendar_sha256:string;source_admission_sha256:string;
 semantics:'INDEPENDENT_TEST_ONLY_PREHARVEST_SUPPORT';test_only:true;production_hold:true;physical_execution:false;
 source_lane:'SIMULATED_DEV_ONLY';formal_eligible:false;
 kernel:{device_id:string;representative:true;direct_measurement:true;postharvest:false};
 phenology:{device_id:string;representative:true;direct_observation:true;postharvest:false};
 approved_at_ms:number;valid_until_ms:number;content_sha256:string;
};
type ReviewInput=Omit<SimulatedHarvestTechnicalReviewInputV1,'thermal'|'wall_as_of_ms'>&{thermal:Omit<SimulatedSowingThermalInputV1,'receipt'>};
type ReadInput={
 db:Pick<PoolClient,'query'>;calendar:SimulatedScenarioCalendarV1;history:SimulatedScenarioHistoryV1;
 thermal:ReviewInput['thermal'];source:SimulatedHarvestSourceAdmissionV1;support:SimulatedPreharvestRawSupportV1;
 wall_now_ms:number;valid_until_ms:number;grant_current:boolean;
};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(v);
const hex=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const ms=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const pct=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100;
const instant=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const signed=<T extends object>(body:T)=>({...body,content_sha256:digest(body)});
const validSigned=(r:{content_sha256:string})=>{if(!r)return false;const {content_sha256,...body}=r;return hex(content_sha256)&&digest(body)===content_sha256;};
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
const hold=(reason:string)=>({...flags,status:'HOLD' as const,reason});
// Exact role groups shared with the independent modeled device/calendar
// adapter. The first tuple is always the primary event metric. Exposing
// this vocabulary does not establish device capability, custody or rights.
export const SIMULATED_PREHARVEST_RAW_ROLE_METRICS_V1=Object.freeze({
 kernel:Object.freeze([SIMULATED_HARVEST_RAW_METRICS_V1.moisture,SIMULATED_HARVEST_RAW_METRICS_V1.uncertainty,SIMULATED_HARVEST_RAW_METRICS_V1.sample]),
 phenology:Object.freeze([SIMULATED_HARVEST_RAW_METRICS_V1.phenology]),access:Object.freeze([SIMULATED_HARVEST_RAW_METRICS_V1.access]),
 weather:Object.freeze([SIMULATED_HARVEST_RAW_METRICS_V1.weather,SIMULATED_HARVEST_RAW_METRICS_V1.weatherStart,SIMULATED_HARVEST_RAW_METRICS_V1.weatherEnd]),
 equipment:Object.freeze([SIMULATED_HARVEST_RAW_METRICS_V1.equipment,SIMULATED_HARVEST_RAW_METRICS_V1.equipmentStart,SIMULATED_HARVEST_RAW_METRICS_V1.equipmentEnd])
});
const metricGroups=SIMULATED_PREHARVEST_RAW_ROLE_METRICS_V1;
type Role=keyof typeof metricGroups;
type Metric=readonly [string,string];
type ReadEvent={a:SimulatedScenarioAdmissionV1;values:Map<string,{value:unknown;ref:string;hash:string}>};
// Read the existing admitted facts by exact IDs, discover each explicit
// simulator capability from the calendar, and build the existing technical
// review input. Only the same-program journal can persist and revalidate it.
// Missing, conflicting, stale or foreign facts produce HOLD, never a schedule.
export async function readManagerSimulatedHarvestReviewInputV1(i:ReadInput):Promise<
 ({status:'READY';input:ReviewInput}&typeof flags)|ReturnType<typeof hold>>{
 try{
 const {calendar:c,history:h,thermal:t,source:s,support:x,wall_now_ms:now,valid_until_ms:until}=i;
 const day=h?.admissions.at(-1)?.modeled_day,asOf=t?.calendar?.logical_as_of;
 if(i.grant_current!==true||!ms(now)||!ms(until)||now>=until||!validateSimulatedScenarioHistoryIntegrityV1(c,h)||!day||
 c.crop_code!=='CORN'||t.crop_code!==c.crop_code||t.program_fact_id!==c.program_fact_id||digest(t.scope)!==digest(c.scope)||
 t.test_only!==true||t.production_hold!==true||t.physical_execution!==false||t.calendar.local_time_zone!=='UTC'||!instant(asOf)||asOf.slice(0,10)!==day)
 return hold('HARVEST_RAW_SCOPE_OR_CALENDAR_NOT_CURRENT');
 const sown=h.admissions.find(a=>a.kind==='SOWING_RECEIPT');
 if(!sown||sown.modeled_day!==t.calendar.modeled_sowing_day||sown.admission_sha256!==t.calendar.sowing_admission_sha256)
 return hold('HARVEST_RAW_SOWING_NOT_ADMITTED');
 if(!validSigned(s)||digest(s.scope)!==digest(c.scope)||s.program_fact_id!==c.program_fact_id||s.crop_code!=='CORN'||s.product_type!=='GRAIN_MAIZE'||s.region!=='NL'||
 s.cultivar_id!==t.cultivar_id||!id(s.source_ref)||!hex(s.boundary_sha256)||s.test_only!==true||s.source_lane!=='SIMULATED_DEV_ONLY'||s.formal_eligible!==false||s.physical_execution!==false||
 s.semantics!=='NONCOMMERCIAL_ISOLATED_REFERENCE_ADMISSION'||s.source_manifest_sha256!==NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_SHA256_V1||s.source_rights!=='NONCOMMERCIAL_ONLY'||
 s.noncommercial_use!==true||s.rights_approved!==true||!id(s.rights_evidence_ref)||!hex(s.rights_evidence_sha256)||!ms(s.approved_at_ms)||!ms(s.valid_until_ms)||s.approved_at_ms>now||s.valid_until_ms<=now||s.valid_until_ms>until)
 return hold('HARVEST_RAW_SOURCE_ADMISSION_REQUIRED');
 if(!validSigned(x)||digest(x.scope)!==digest(c.scope)||x.program_fact_id!==c.program_fact_id||x.calendar_sha256!==h.calendar_sha256||x.source_admission_sha256!==s.content_sha256||
 x.semantics!=='INDEPENDENT_TEST_ONLY_PREHARVEST_SUPPORT'||x.test_only!==true||x.production_hold!==true||x.physical_execution!==false||x.source_lane!=='SIMULATED_DEV_ONLY'||x.formal_eligible!==false||
 !id(x.kernel?.device_id)||x.kernel.representative!==true||x.kernel.direct_measurement!==true||x.kernel.postharvest!==false||
 !id(x.phenology?.device_id)||x.phenology.representative!==true||x.phenology.direct_observation!==true||x.phenology.postharvest!==false||
 !ms(x.approved_at_ms)||!ms(x.valid_until_ms)||x.approved_at_ms>now||x.valid_until_ms<=now||x.valid_until_ms>Math.min(until,s.valid_until_ms))
 return hold('HARVEST_RAW_REPRESENTATIVE_ADMISSION_REQUIRED');
 const polygon=(await i.db.query('SELECT updated_ts_ms,polygon_geojson_json FROM public.field_polygon_v1 WHERE tenant_id=$1 AND field_id=$2',[c.scope.tenant_id,c.scope.field_id])).rows;
 const program=(await i.db.query('SELECT record_json FROM public.facts WHERE fact_id=$1',[c.program_fact_id])).rows;
 if(polygon.length!==1||digest(polygon[0])!==s.boundary_sha256||program.length!==1||
 program[0].record_json?.payload?.crop_code!==s.crop_code||program[0].record_json?.payload?.targets?.yield_target_basis?.product_type!==s.product_type)
 return hold('HARVEST_RAW_BOUNDARY_OR_PRODUCT_CHANGED');
 const groups={} as Record<Role,SimulatedScenarioAdmissionV1[]>,devices=new Set<string>();
 for(const role of Object.keys(metricGroups) as Role[]){
  const metrics=metricGroups[role];
  const candidates=c.bindings.filter(b=>metrics.every(([m,u])=>b.observations.some(x=>x.metric===m&&x.unit===u)));
  if(candidates.length!==1)return hold('HARVEST_RAW_DEVICE_CAPABILITY_MISSING_OR_AMBIGUOUS');
  const b=candidates[0];
  if(devices.has(b.device_id)||role==='kernel'&&b.device_id!==x.kernel.device_id||role==='phenology'&&b.device_id!==x.phenology.device_id)
   return hold('HARVEST_RAW_DEVICE_SUPPORT_MISMATCH');
  devices.add(b.device_id);
  const admitted=h.admissions.filter(a=>a.kind==='OBSERVATION'&&a.modeled_day===day&&a.device_id===b.device_id&&a.primary_metric===metrics[0][0]);
  // For current inspection/window states, latest admitted event wins; kernel
  // samples form a set of measurements, not a single latest observation.
  if(!admitted.length)return hold('HARVEST_RAW_SAME_DAY_OBSERVATION_REQUIRED');
  const chosen=role==='kernel'?admitted:admitted.slice(-1);
  if(chosen.length>256||chosen.some(a=>a.wall_observed_at_ms>now||now-a.wall_observed_at_ms>=b.max_age_ms||a.wall_observed_at_ms<x.approved_at_ms))
   return hold('HARVEST_RAW_OBSERVATION_STALE_OR_UNADMITTED');
  groups[role]=chosen;
 }
 const selected=Object.values(groups).flat(),ids=[...new Set(selected.flatMap(a=>a.raw_refs.map(r=>r.split(':')[0])))];
 const rows:SimulatedScenarioRawRowV1[]=(await i.db.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[ids])).rows;
 const bindings:Binding[]=(await i.db.query('SELECT tenant_id,field_id,device_id,bound_ts_ms FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=ANY($2::text[])',[c.scope.tenant_id,[...devices]])).rows.map(b=>({...b,bound_at_ms:Number(b.bound_ts_ms)}));
 if(rows.length!==ids.length||bindings.length!==devices.size)return hold('HARVEST_RAW_FACTS_OR_BINDING_NOT_CURRENT');
 const raw=new Map(rows.map(r=>[r.fact_id,r])),events={} as Record<Role,ReadEvent[]>;
 if(raw.size!==rows.length)return hold('HARVEST_RAW_OBSERVATION_AMBIGUOUS');
 for(const role of Object.keys(metricGroups) as Role[]){
  events[role]=[];
  for(const a of groups[role]){
   const b=c.bindings.find(b=>b.device_id===a.device_id)!,values=new Map<string,{value:unknown;ref:string;hash:string}>();
   for(const [metric,unit] of metricGroups[role]){
    const matches=a.raw_refs.map(ref=>raw.get(ref.split(':')[0])).filter(r=>{const j=r?.record_json as any,p=j?.payload;return r?.source===b.source&&j?.type==='raw_telemetry_v1'&&j.schema_version===1&&j.entity?.tenant_id===c.scope.tenant_id&&j.entity?.device_id===b.device_id&&p?.source===b.source&&p.source_lane==='SIMULATED_DEV_ONLY'&&p.is_simulated===true&&p.formal_eligible===false&&p.evidence_level==='DEBUG'&&p.ts_ms===a.wall_observed_at_ms&&p.metric===metric&&p.unit===unit&&a.raw_refs.includes(r.fact_id+':'+digest([p.value,unit,a.wall_observed_at_ms]));});
    if(matches.length!==1||!matches[0])return hold('HARVEST_RAW_METRIC_VALUE_UNVERIFIED');
    const r=matches[0],v=(r.record_json as any).payload.value;
    if(metric===metricGroups[role][0][0]&&r.fact_id!==a.primary_raw_fact_id)return hold('HARVEST_RAW_PRIMARY_FACT_MISMATCH');
    values.set(metric,{value:v,ref:r.fact_id,hash:digest([v,unit,a.wall_observed_at_ms])});
   }
   events[role].push({a,values});
  }
 }
 const M=SIMULATED_HARVEST_RAW_METRICS_V1,get=(e:ReadEvent,m:Metric)=>e.values.get(m[0])!,[p]=events.phenology,[a]=events.access,[w]=events.weather,[e]=events.equipment;
 const sampleRows=events.kernel.map(v=>({m:get(v,M.moisture),u:get(v,M.uncertainty),s:get(v,M.sample)}));
 if(sampleRows.some(v=>!pct(v.m.value)||!pct(v.u.value)||!id(v.s.value))||new Set(sampleRows.map(v=>v.s.value)).size!==sampleRows.length)
  return hold('HARVEST_RAW_KERNEL_SAMPLE_INVALID_OR_DUPLICATE');
 if(get(p,M.phenology).value!==true)return hold('INDEPENDENT_PREHARVEST_PHENOLOGY_REQUIRED');
 if(get(a,M.access).value!==true)return hold('FIELD_ACCESS_REFERENCE_NOT_ESTABLISHED');
 if(get(w,M.weather).value!==true)return hold('HARVEST_WEATHER_WINDOW_NOT_ESTABLISHED');
 if(get(e,M.equipment).value!==true)return hold('HARVEST_EQUIPMENT_WINDOW_NOT_ESTABLISHED');
 const ws=get(w,M.weatherStart).value,we=get(w,M.weatherEnd).value,es=get(e,M.equipmentStart).value,ee=get(e,M.equipmentEnd).value;
 // Logical day admission is an as-of observation, never a wall timestamp.
 // Evidence cannot be carried to the next modeled day; exact operating
 // intervals are independently observed, not derived or scheduled here.
 const validUntil=new Date(Date.parse(day+'T00:00:00.000Z')+86400000).toISOString();
 if(!instant(ws)||!instant(we)||!instant(es)||!instant(ee)||ws<asOf||es<asOf||ws>=we||es>=ee||we>validUntil||ee>validUntil)
  return hold('HARVEST_RAW_WINDOW_NOT_CURRENT');
 const bind={scope:c.scope,program_fact_id:c.program_fact_id,crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:t.cultivar_id,region:'NL',boundary_sha256:s.boundary_sha256,test_only:true,source_lane:'SIMULATED_DEV_ONLY',formal_eligible:false,physical_execution:false} as const;
 const logical={...bind,logical_day:day,observed_at:asOf,available_at:asOf,valid_until:validUntil};
 const kernel=signed({...logical,source_ref:sampleRows[0].m.ref,semantics:'REPRESENTATIVE_PREHARVEST_KERNEL_WET_BASIS_MOISTURE',direct_measurement:true,representative:true,postharvest:false,instrument_ref:x.kernel.device_id,instrument_support_sha256:x.content_sha256,
  samples:sampleRows.map(v=>({sample_id:v.s.value as string,raw_fact_ref:v.m.ref,raw_fact_sha256:v.m.hash,moisture_pct_wet_basis:v.m.value as number,absolute_uncertainty_pct:v.u.value as number,observed_at:asOf}))} as const);
 const input:ReviewInput={...bind,logical_day:day,production_hold:true,noncommercial_use:true,thermal:t,source:s,kernel,
  phenology:signed({...logical,source_ref:p.a.primary_raw_fact_id,semantics:'REPRESENTATIVE_PREHARVEST_KERNEL_BLACK_LAYER_INSPECTION',direct_observation:true,representative:true,postharvest:false,sample_ref:get(p,M.phenology).ref,sample_sha256:get(p,M.phenology).hash,black_layer_present:true} as const),
  access:signed({...logical,source_ref:a.a.primary_raw_fact_id,semantics:'INDEPENDENT_VIRTUAL_FIELD_HARVEST_ACCESS_INSPECTION',trafficable:true} as const),
  weather:signed({...logical,source_ref:w.a.primary_raw_fact_id,semantics:'INDEPENDENT_VIRTUAL_HARVEST_WEATHER_WINDOW',harvest_access_supported:true,forecast:{start:ws,end:we}} as const),
  equipment:signed({...logical,source_ref:e.a.primary_raw_fact_id,semantics:'INDEPENDENT_VIRTUAL_COMBINE_AVAILABILITY_WINDOW',equipment:'COMBINE_WITH_CORN_HEADER',equipment_ref:e.a.device_id,available:true,window:{start:es,end:ee}} as const)};
 if(!verifySimulatedHarvestRawBindingV1({...input,wall_as_of_ms:now},c,h,rows,bindings))return hold('HARVEST_RAW_REVALIDATION_FAILED');
 return {...flags,status:'READY',input};
 }catch{return hold('HARVEST_RAW_READER_INPUT_INVALID');}
}
