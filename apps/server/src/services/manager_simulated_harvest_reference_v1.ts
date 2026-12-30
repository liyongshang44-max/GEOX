// Bounded non-commercial TEST_ONLY technical harvest review, not an agronomic
// optimum, crop/lab qualification, actual harvest scheduling or dispatch.
// Caller must independently resolve the exact journal receipt and retained
// source/measurement/field/forecast/equipment records, verify their custody
// and current consent. Hash validation does not issue rights or authority.
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {dateValue,localDate} from '../domain/program/manager_corn_thermal_adapter_v1.js';
import {projectManagerModeledSowingThermalV1,type SimulatedSowingThermalInputV1} from './manager_simulated_sowing_thermal_v1.js';

export const NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_V1=Object.freeze({
 source_id:'WUR-KENNISAKKER-GRAIN-MAIZE-HARVEST-2005',
 source_version:'2005-03-15',
 source_url:'https://kennisakker.nl/archief-publicaties/teelthandleiding-korrelmais-en-corn-cob-mix-ccm-oogst213',
 bibliographic_url:'https://research.wur.nl/en/publications/teelthandleiding-korrelmais-en-corn-cob-mix-ccm-oogst/',
 source_locator:'Oogsttijdstip; Bepaling drogestofgehalte van de korrel; Oogstmethode',
 attribution:'L. van den Brink and J.A.M. Groten (2005), Teelthandleiding korrelmais en Corn Cob Mix (CCM) - oogst, Kennisakker / Wageningen University & Research.',
 region:'NL',crop_code:'CORN',product_type:'GRAIN_MAIZE',
 criterion:'PREHARVEST_KERNEL_WET_BASIS_MOISTURE_PCT_STRICTLY_BELOW_35',
 moisture_upper_exclusive_pct:35,
 equipment:'COMBINE_WITH_CORN_HEADER',
 source_rights:'NONCOMMERCIAL_ONLY',rights_url:'https://kennisakker.nl/Disclaimer',rights_locator:'Commercieel gebruik',
 rights_statement:'Non-commercial use only. Commercial distribution prohibited; no commercial permission inferred.',
 artifact_status:'FACT_MANIFEST_ONLY_NOT_ORIGINAL_SOURCE_BYTES',source_content_sha256:null,
 limitation:'Mechanical feasibility reference only; field maturity, access, weather, equipment and drying remain independently required. Typical calendar periods are not a schedule; CCM and MKS excluded.'
} as const);
export const NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_SHA256_V1=digest(NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_V1);
type Scope=SimulatedSowingThermalInputV1['scope'];
type Bind={
 scope:Scope;program_fact_id:string;crop_code:'CORN';product_type:'GRAIN_MAIZE';cultivar_id:string;
 region:'NL';boundary_sha256:string;source_ref:string;content_sha256:string;
 test_only:true;source_lane:'SIMULATED_DEV_ONLY';formal_eligible:false;physical_execution:false;
};
type LogicalBind=Bind&{logical_day:string;observed_at:string;available_at:string;valid_until:string};
type RawMeasurement={raw_fact_ref:string;raw_fact_sha256:string;sample_id:string;moisture_pct_wet_basis:number;absolute_uncertainty_pct:number;observed_at:string};
export type SimulatedPreharvestKernelEvidenceV1=LogicalBind&{
 semantics:'REPRESENTATIVE_PREHARVEST_KERNEL_WET_BASIS_MOISTURE';
 direct_measurement:true;representative:true;postharvest:false;
 instrument_ref:string;instrument_support_sha256:string;
 samples:readonly RawMeasurement[];
};
export type SimulatedPreharvestPhenologyV1=LogicalBind&{
 semantics:'REPRESENTATIVE_PREHARVEST_KERNEL_BLACK_LAYER_INSPECTION';
 direct_observation:true;representative:true;postharvest:false;
 sample_ref:string;sample_sha256:string;black_layer_present:true;
};
export type SimulatedHarvestAccessV1=LogicalBind&{
 semantics:'INDEPENDENT_VIRTUAL_FIELD_HARVEST_ACCESS_INSPECTION';trafficable:true;
};
type Window={start:string;end:string};
export type SimulatedHarvestWeatherV1=LogicalBind&{
 semantics:'INDEPENDENT_VIRTUAL_HARVEST_WEATHER_WINDOW';harvest_access_supported:true;forecast:Window;
};
export type SimulatedHarvestEquipmentV1=LogicalBind&{
 semantics:'INDEPENDENT_VIRTUAL_COMBINE_AVAILABILITY_WINDOW';equipment:'COMBINE_WITH_CORN_HEADER';
 equipment_ref:string;available:true;window:Window;
};
export type SimulatedHarvestSourceAdmissionV1=Bind&{
 semantics:'NONCOMMERCIAL_ISOLATED_REFERENCE_ADMISSION';source_manifest_sha256:string;
 source_rights:'NONCOMMERCIAL_ONLY';noncommercial_use:true;rights_approved:true;
 rights_evidence_ref:string;rights_evidence_sha256:string;
 // Real authority time is not advanced with the virtual crop calendar.
 approved_at_ms:number;valid_until_ms:number;
};
export type SimulatedHarvestTechnicalReviewInputV1={
 scope:Scope;program_fact_id:string;crop_code:'CORN';product_type:'GRAIN_MAIZE';cultivar_id:string;region:'NL';boundary_sha256:string;
 wall_as_of_ms:number;logical_day:string;
 source:SimulatedHarvestSourceAdmissionV1;thermal:SimulatedSowingThermalInputV1;
 kernel:SimulatedPreharvestKernelEvidenceV1;phenology:SimulatedPreharvestPhenologyV1;
 access:SimulatedHarvestAccessV1;weather:SimulatedHarvestWeatherV1;equipment:SimulatedHarvestEquipmentV1;
 test_only:true;production_hold:true;noncommercial_use:true;physical_execution:false;
};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id'] as const;
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const same=(a:Scope,b:Scope)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const hex=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const instant=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const ms=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const pct=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100;
const safe={test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED',formal_eligible:false,production_eligible:false,actual_harvest_established:false,actual_maturity_established:false,harvest_schedule_established:false,optimal_harvest_timing_established:false,commercial_rights_established:false} as const;
type MoistureStatus='NOT_EVALUATED'|'MECHANICAL_MOISTURE_REFERENCE_MET'|'MECHANICAL_MOISTURE_REFERENCE_NOT_MET';
const hold=(reason:string,mechanical_moisture_reference:MoistureStatus='NOT_EVALUATED')=>({...safe,status:'HOLD' as const,reason,mechanical_moisture_reference});
const ref=(r:Bind)=>({source_ref:r.source_ref,content_sha256:r.content_sha256});
function bound(r:Bind,i:SimulatedHarvestTechnicalReviewInputV1){
 if(!r)return false;
 const {content_sha256,...body}=r;
 return same(r.scope,i.scope)&&r.program_fact_id===i.program_fact_id&&r.crop_code===i.crop_code&&r.product_type===i.product_type&&r.region===i.region&&r.cultivar_id===i.cultivar_id&&r.boundary_sha256===i.boundary_sha256&&id(r.source_ref)&&hex(content_sha256)&&digest(body)===content_sha256&&r.test_only===true&&r.source_lane==='SIMULATED_DEV_ONLY'&&r.formal_eligible===false&&r.physical_execution===false;
}
function logical(r:LogicalBind,i:SimulatedHarvestTechnicalReviewInputV1,asOf:string,zone:string){
 return bound(r,i)&&r.logical_day===i.logical_day&&[r.observed_at,r.available_at,r.valid_until].every(instant)&&r.observed_at<=r.available_at&&r.available_at<=asOf&&r.valid_until>asOf&&localDate(Date.parse(r.observed_at),zone)===i.logical_day;
}
function window(w:Window|undefined,asOf:string,zone:string,day:string,validUntil:string){
 // Same-day assessment and a prospective, explicitly bounded reference
 // interval. The source offers no new weather or operational thresholds.
 return !!w&&instant(w.start)&&instant(w.end)&&w.start>=asOf&&w.start<w.end&&w.end<=validUntil&&localDate(Date.parse(w.start),zone)===day&&localDate(Date.parse(w.end)-1,zone)===day;
}
export function projectManagerSimulatedHarvestTechnicalReviewV1(i:SimulatedHarvestTechnicalReviewInputV1){
 try{
  if(i.test_only!==true||i.production_hold!==true||i.noncommercial_use!==true||i.physical_execution!==false||!same(i.scope,i.scope)||!id(i.program_fact_id)||!id(i.cultivar_id)||i.crop_code!=='CORN'||i.product_type!=='GRAIN_MAIZE'||i.region!=='NL'||!hex(i.boundary_sha256)||!ms(i.wall_as_of_ms))return hold('NL_GRAIN_MAIZE_NONCOMMERCIAL_SCOPE_REQUIRED');
  const s=i.source,t=i.thermal,k=i.kernel,p=i.phenology,a=i.access,w=i.weather,e=i.equipment;
  if(!bound(s,i)||s.semantics!=='NONCOMMERCIAL_ISOLATED_REFERENCE_ADMISSION'||s.source_manifest_sha256!==NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_SHA256_V1||
   s.source_rights!=='NONCOMMERCIAL_ONLY'||s.noncommercial_use!==true||s.rights_approved!==true||!id(s.rights_evidence_ref)||!hex(s.rights_evidence_sha256)||!ms(s.approved_at_ms)||!ms(s.valid_until_ms)||s.approved_at_ms>i.wall_as_of_ms||s.valid_until_ms<=i.wall_as_of_ms)return hold('HARVEST_SOURCE_ADMISSION_OR_RIGHTS_NOT_ESTABLISHED');
  const c=t.calendar,asOf=c.logical_as_of,zone=c.local_time_zone;
  if(!same(t.scope,i.scope)||t.program_fact_id!==i.program_fact_id||t.crop_code!==i.crop_code||t.cultivar_id!==i.cultivar_id||t.test_only!==true||t.physical_execution!==false||!instant(asOf)||localDate(Date.parse(asOf),zone)!==i.logical_day||
   dateValue(i.logical_day)<dateValue(t.season_start)||dateValue(i.logical_day)>dateValue(t.season_end))return hold('HARVEST_LOGICAL_CALENDAR_OR_PROGRAM_MISMATCH');
  if(!logical(k,i,asOf,zone)||k.semantics!=='REPRESENTATIVE_PREHARVEST_KERNEL_WET_BASIS_MOISTURE'||k.direct_measurement!==true||k.representative!==true||k.postharvest!==false||!id(k.instrument_ref)||!hex(k.instrument_support_sha256)||!Array.isArray(k.samples)||!k.samples.length||k.samples.length>256)return hold('REPRESENTATIVE_PREHARVEST_KERNEL_MEASUREMENT_REQUIRED');
  const ids=new Set<string>(),raw=new Set<string>();
  for(const row of k.samples){
   if(!id(row.sample_id)||ids.has(row.sample_id)||!id(row.raw_fact_ref)||raw.has(row.raw_fact_ref)||!hex(row.raw_fact_sha256)||!pct(row.moisture_pct_wet_basis)||!pct(row.absolute_uncertainty_pct)||!instant(row.observed_at)||row.observed_at>k.observed_at||localDate(Date.parse(row.observed_at),zone)!==i.logical_day)return hold('PREHARVEST_KERNEL_SAMPLE_INVALID_OR_DUPLICATE');
   ids.add(row.sample_id);raw.add(row.raw_fact_ref);
  }
  // Strict <35, not <=35. Conservative upper measurement bound across
  // representative samples avoids hiding a wetter sample in a mean.
  const upper=Math.max(...k.samples.map(row=>row.moisture_pct_wet_basis+row.absolute_uncertainty_pct));
  if(upper>=NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_V1.moisture_upper_exclusive_pct)return hold('KERNEL_MOISTURE_REFERENCE_NOT_MET','MECHANICAL_MOISTURE_REFERENCE_NOT_MET');
  const mechanical='MECHANICAL_MOISTURE_REFERENCE_MET' as const;
  // The published moisture check does not itself require R6. The following
  // conservative test-only review guard adds independent maturity support;
  // this is not claimed as the source's own harvest timing criterion.
  const thermal=projectManagerModeledSowingThermalV1(t);
  if(thermal.status!=='SIMULATED_THERMAL_MODEL_REFERENCE'||thermal.stage.resolved_biological_stage!=='R6_OR_LATER_MODEL_ESTIMATE'||thermal.stage.candidate_biological_stages.length!==1)return hold('SIMULATED_MATURITY_MODEL_NOT_RESOLVED',mechanical);
  if(!logical(p,i,asOf,zone)||p.semantics!=='REPRESENTATIVE_PREHARVEST_KERNEL_BLACK_LAYER_INSPECTION'||p.direct_observation!==true||p.representative!==true||p.postharvest!==false||p.black_layer_present!==true||!id(p.sample_ref)||!hex(p.sample_sha256))return hold('INDEPENDENT_PREHARVEST_PHENOLOGY_REQUIRED',mechanical);
  if(!logical(a,i,asOf,zone)||a.semantics!=='INDEPENDENT_VIRTUAL_FIELD_HARVEST_ACCESS_INSPECTION'||a.trafficable!==true)return hold('FIELD_ACCESS_REFERENCE_NOT_ESTABLISHED',mechanical);
  if(!logical(w,i,asOf,zone)||w.semantics!=='INDEPENDENT_VIRTUAL_HARVEST_WEATHER_WINDOW'||w.harvest_access_supported!==true||!window(w.forecast,asOf,zone,i.logical_day,w.valid_until))return hold('HARVEST_WEATHER_WINDOW_NOT_ESTABLISHED',mechanical);
  if(!logical(e,i,asOf,zone)||e.semantics!=='INDEPENDENT_VIRTUAL_COMBINE_AVAILABILITY_WINDOW'||e.equipment!=='COMBINE_WITH_CORN_HEADER'||e.available!==true||!id(e.equipment_ref)||!window(e.window,asOf,zone,i.logical_day,e.valid_until))return hold('HARVEST_EQUIPMENT_WINDOW_NOT_ESTABLISHED',mechanical);
  const sources=[s,k,p,a,w,e].map(r=>r.source_ref);
  if(new Set(sources).size!==sources.length||sources.includes(thermal.history_reference.source_ref)||sources.includes(thermal.policy_reference.source_ref))return hold('INDEPENDENT_HARVEST_EVIDENCE_NOT_DISTINCT',mechanical);
  const start=[w.forecast.start,e.window.start].sort()[1],end=[w.forecast.end,e.window.end,k.valid_until,p.valid_until,a.valid_until].sort()[0];
  if(start>=end)return hold('NO_COMMON_TECHNICAL_REVIEW_INTERVAL',mechanical);
  const result={...safe,status:'TECHNICAL_HARVEST_REVIEW' as const,semantics:'NONCOMMERCIAL_SIMULATED_TECHNICAL_FEASIBILITY_NOT_HARVEST_SCHEDULE' as const,
   scope:structuredClone(i.scope),program_fact_id:i.program_fact_id,crop_code:i.crop_code,product_type:i.product_type,region:i.region,cultivar_id:i.cultivar_id,boundary_sha256:i.boundary_sha256,logical_day:i.logical_day,logical_as_of:asOf,
   source:NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_V1,source_manifest_sha256:NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_SHA256_V1,
   mechanical_moisture_reference:mechanical,moisture_upper_bound_pct:upper,moisture_limit_exclusive_pct:35,
   modeled_stage:thermal.stage.resolved_biological_stage,thermal_result_sha256:thermal.result_sha256,simulated_black_layer_present:true,
   technical_review_interval:{start,end},references:{source:ref(s),kernel:ref(k),phenology:ref(p),access:ref(a),weather:ref(w),equipment:ref(e)},
   limitations:['NO_CROP_HARVEST_OPTIMUM_OR_DRYING_COST_OPTIMIZATION','NO_DRYING_OR_STORAGE_READINESS','NO_LEGAL_OR_REGULATORY_COMPLIANCE','NO_REAL_FIELD_EVIDENCE_OR_ACTION_AUTHORITY'] as const};
  return {...result,result_sha256:digest(result)};
 }catch{return hold('HARVEST_TECHNICAL_REFERENCE_INPUT_INVALID');}
}

// Keep the technical-reference result and its historical digest unchanged.
// This projection deliberately has no success/dispatch branch: a mechanical
// review alone supplies neither an agronomic schedule nor a modeled harvest
// effect. The caller must retain/verify the underlying reference separately.
export function projectManagerSimulatedHarvestDecisionHoldV1(input:{
 technical_reference:ReturnType<typeof projectManagerSimulatedHarvestTechnicalReviewV1>|null;
 raw_hold_reason?:string|null;
}){
 const ref=input.technical_reference;
 let reason='HARVEST_PREHARVEST_REFERENCE_NOT_ESTABLISHED',technical_review_sha256:string|null=null;
 if(typeof input.raw_hold_reason==='string'&&/^[A-Z][A-Z0-9_]{1,127}$/.test(input.raw_hold_reason))reason=input.raw_hold_reason;
 else if(ref?.status==='HOLD'&&/^[A-Z][A-Z0-9_]{1,127}$/.test(ref.reason))reason=ref.reason;
 else if(ref?.status==='TECHNICAL_HARVEST_REVIEW'){
  const {result_sha256,...body}=ref;
  // Positive reference must still be the original no-authority result.
  if(hex(result_sha256)&&digest(body)===result_sha256&&Object.entries(safe).every(([k,v])=>body[k as keyof typeof body]===v)){
   reason='HARVEST_SCHEDULE_SCIENTIFIC_QUALIFICATION_NOT_ESTABLISHED';
   technical_review_sha256=result_sha256;
  }
 }
 return {...safe,status:'HOLD' as const,reason,technical_review_sha256,
  missing_qualifications:['APPLICABLE_INDEPENDENT_HARVEST_SCHEDULING_METHOD_AND_RIGHTS','INDEPENDENT_HARVEST_PHYSICAL_EFFECT_AND_GRAIN_MASS_MODEL'] as const,
  modeled_harvest_effect_established:false,modeled_harvest_mass_kg:null,actual_harvest_mass_kg:null};
}
