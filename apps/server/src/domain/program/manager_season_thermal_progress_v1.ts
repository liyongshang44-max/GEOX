// Product-only calendar coverage guard. The frozen MCFT biological authority
// and its numerical algorithm remain unchanged. Incoming daily extrema must
// already be read from a verified, applicable historical source.
import {
  accumulateCornBase50GduBoundsV1,
  classifyCornResidualToMaturityStageV1,
  type CornBase50ThermalDayV1,
  type CornResidualToMaturityStagePolicyV1,
} from '../twin_runtime/biological_stage_authority_v1.js';

const DAY_MS=86400000;
function dateValue(value:string):number {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new Error('THERMAL_CALENDAR_DATE_INVALID');
  const n=Date.parse(value+'T00:00:00.000Z');
  if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==value)throw new Error('THERMAL_CALENDAR_DATE_INVALID');
  return n;
}
const isoDate=(n:number)=>new Date(n).toISOString().slice(0,10);
const localDate=(instant:number,timeZone:string)=>{
  // Use source-agreed zone, never browser or host local timezone. Date labels
  // are ordinal calendar days rather than elapsed 24-hour time (DST safe).
  if(typeof timeZone!=='string'||!timeZone||timeZone.startsWith('+')||timeZone.startsWith('-'))throw new Error('THERMAL_TIMEZONE_REQUIRED');
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(instant);
  const part=(k:string)=>parts.find(p=>p.type===k)?.value;
  return part('year')+'-'+part('month')+'-'+part('day');
};
export type ManagerReportedSowingRangeV1={earliest_date:string;latest_date:string};

export function accumulateCornBase50CalendarGduBoundsV1(input:{
  start_date:string;end_date:string;days:readonly CornBase50ThermalDayV1[];
  // A partial planting day and each earlier possible planting day may or
  // may not contribute. Even a reported calendar date is not a full day claim.
  planting_uncertain_through?:string;
}){
  const start=dateValue(input.start_date),end=dateValue(input.end_date);
  const count=(end-start)/DAY_MS+1;
  if(!Number.isSafeInteger(count)||count<1||count>732)throw new Error('THERMAL_CALENDAR_WINDOW_INVALID');
  const uncertain=input.planting_uncertain_through===undefined?null:dateValue(input.planting_uncertain_through);
  if(uncertain!==null&&(uncertain<start||uncertain>end))throw new Error('THERMAL_PLANTING_RANGE_OUTSIDE_WINDOW');
  const byDay=new Map<string,CornBase50ThermalDayV1>();
  for(const row of input.days){
    const d=dateValue(row.local_date);
    if(d<start||d>end)throw new Error('THERMAL_SOURCE_DATE_OUTSIDE_WINDOW');
    if(byDay.has(row.local_date))throw new Error('THERMAL_DUPLICATE_SOURCE_DATE');
    if(!['COMPLETE','PLANTING_DAY_UNCERTAIN','MISSING_OR_INVALID'].includes(row.coverage))throw new Error('THERMAL_SOURCE_COVERAGE_INVALID');
    if(row.coverage!=='MISSING_OR_INVALID'&&(
      typeof row.max_temp_f!=='number'||!Number.isFinite(row.max_temp_f)||
      typeof row.min_temp_f!=='number'||!Number.isFinite(row.min_temp_f)||
      row.max_temp_f<row.min_temp_f
    ))throw new Error('THERMAL_SOURCE_EXTREMA_INVALID');
    byDay.set(row.local_date,row);
  }

  const absentDates:string[]=[];
  const days=Array.from({length:count},(_,i)=>{
    const stamp=start+i*DAY_MS,date=isoDate(stamp),row=byDay.get(date);
    if(!row){
      absentDates.push(date);
      return {local_date:date,coverage:'MISSING_OR_INVALID',max_temp_f:null,min_temp_f:null} as const;
    }
    if(row.coverage==='MISSING_OR_INVALID')return {...row,max_temp_f:null,min_temp_f:null};
    return {...row,coverage:(uncertain!==null&&stamp<=uncertain?'PLANTING_DAY_UNCERTAIN':row.coverage)} as CornBase50ThermalDayV1;
  });
  return {...accumulateCornBase50GduBoundsV1(days),expected_day_count:count,absent_date_count:absentDates.length,absent_dates:absentDates};
}

// Pure downstream projection, never issued as BiologicalStageAuthority.
// The caller must supply an already-qualified field/season temperature
// source; the display-only KNMI near-station archive is not such a source.
export function projectManagerSeasonThermalProgressV1(input:{
  crop_code:string;season_start:string;season_end:string;
  sowing:ManagerReportedSowingRangeV1|null;
  // absent means the source is not yet authorized or bound. Never infer
  // a date/timezone from the forecast, browser, or planned season.
  history:{local_time_zone:string;days:readonly CornBase50ThermalDayV1[]}|null;
  as_of:string;
  // Supplied only by an applicable, qualified cultivar-specific ADR policy.
  // No default policy can be copied from the research T4R1 field.
  applicable_policy?:CornResidualToMaturityStagePolicyV1;
}){
  const safety={science_authority:false as const,action_authority:false as const,production_eligible:false as const};
  const unavailable=(reason_code:string)=>({...safety,status:'NOT_EVALUATED' as const,reason_code,bounds:null,stage:null});
  if(!['CORN','MAIZE'].includes(input.crop_code))return unavailable('THERMAL_METHOD_NOT_SUPPORTED_FOR_CROP');
  if(!input.sowing)return unavailable('ACTUAL_SOWING_DATE_UNKNOWN');
  const seasonStart=dateValue(input.season_start),seasonEnd=dateValue(input.season_end);
  const start=dateValue(input.sowing.earliest_date),latest=dateValue(input.sowing.latest_date);
  if(seasonStart>seasonEnd||start<seasonStart||latest>seasonEnd||latest<start)throw new Error('THERMAL_SOWING_OUTSIDE_SEASON');
  if(!input.history)return unavailable('APPLICABLE_HISTORICAL_DAILY_TEMPERATURE_NOT_BOUND');
  const time=Date.parse(input.as_of);
  if(!Number.isFinite(time)||new Date(time).toISOString()!==input.as_of)throw new Error('THERMAL_AS_OF_INVALID');
  const today=dateValue(localDate(time,input.history.local_time_zone));
  // Only complete local days through the selected season and the prior day.
  // We do not include today's partial extrema or any future date.
  const cutoff=Math.min(seasonEnd,today-DAY_MS);
  if(latest>cutoff)return unavailable('COMPLETE_POST_SOWING_LOCAL_DAY_REQUIRED');
  const bounds=accumulateCornBase50CalendarGduBoundsV1({
    start_date:input.sowing.earliest_date,end_date:isoDate(cutoff),
    planting_uncertain_through:input.sowing.latest_date,days:input.history.days,
  });
  if(!bounds.complete_day_count&&!bounds.planting_uncertain_day_count)return unavailable('HISTORICAL_DAILY_TEMPERATURE_NOT_AVAILABLE');
  // A missing day is uncertainty, not zero. The existing narrow R5/R6
  // classifier is only invoked on applicable policy and complete temperature
  // coverage; no generic VE/VT stages or observed claim are generated.
  const stage=input.applicable_policy&&bounds.missing_or_invalid_day_count===0?
    classifyCornResidualToMaturityStageV1(bounds,input.applicable_policy):null;
  return {...safety,status:'THERMAL_REFERENCE_ONLY' as const,
    reason_code:stage?'MODEL_ESTIMATE_NOT_FIELD_OBSERVATION':bounds.missing_or_invalid_day_count?'HISTORICAL_DATES_INCOMPLETE':'CULTIVAR_STAGE_POLICY_NOT_ESTABLISHED',
    sowing:input.sowing,as_of_local_date:isoDate(cutoff),local_time_zone:input.history.local_time_zone,
    bounds,stage};
}

// Bounded adapter for the existing Manager source composition. It issues no
// grant, obtains no external data, and never accepts a browser-supplied source.
// The composition must independently admit and revalidate an existing source;
// absent composition means the projection is unavailable.
export type ManagerThermalReadScopeV1={
  tenant_id:string;project_id:string;group_id:string;field_id:string;season_id:string;
  program_fact_id:string;boundary_version:string;boundary_sha256:string;
};
type SourceRefV1={source_ref:string;source_sha256:string};
export type ManagerRetainedThermalSourceV1={
  scope:ManagerThermalReadScopeV1;history_semantics:'FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F';
  approval_ref:string;available_at:string;valid_until:string;history_ref:SourceRefV1;
  local_time_zone:string;days:readonly CornBase50ThermalDayV1[];
  // Use a qualified exact retained fact if already available. Never treat a
  // work plan or generic work-note title as an actual sowing fact.
  actual_sowing?:ManagerReportedSowingRangeV1&SourceRefV1;
  // Optional independently applicable cultivar policy. Caller must match the
  // exact cultivar and source at authorization; absent means GDU only.
  cultivar_stage_policy?:{cultivar_id:string;policy:CornResidualToMaturityStagePolicyV1}&SourceRefV1;
};
const safeRef=(v:SourceRefV1|undefined)=>!!v&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(v.source_ref)&&/^sha256:[a-f0-9]{64}$/.test(v.source_sha256);
const exactInstant=(s:string)=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const scopeKeys=['tenant_id','project_id','group_id','field_id','season_id','program_fact_id','boundary_version','boundary_sha256'] as const;

export function projectRetainedManagerThermalSourceV1(input:{
  scope:ManagerThermalReadScopeV1;crop_code:string;cultivar_id:string|null;season_start:string;season_end:string;
  manager_sowing:ManagerReportedSowingRangeV1|null;source:ManagerRetainedThermalSourceV1;as_of:string;
}){
  const {source:s,scope,as_of}=input;
  if(!scopeKeys.every(k=>typeof scope[k]==='string'&&scope[k].length>0&&s.scope?.[k]===scope[k])||
     !/^\d+$/.test(scope.boundary_version)||! /^[a-f0-9]{64}$/.test(scope.boundary_sha256)||
     s.history_semantics!=='FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F'||
     !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(s.approval_ref)||
     ![as_of,s.available_at,s.valid_until].every(exactInstant)||s.available_at>as_of||s.valid_until<=as_of||
     !safeRef(s.history_ref)||s.actual_sowing&&!safeRef(s.actual_sowing)||s.cultivar_stage_policy&&!safeRef(s.cultivar_stage_policy))
    throw new Error('THERMAL_RETAINED_SOURCE_SCOPE_OR_RIGHTS_INVALID');
  // Retained daily extrema cannot be available before the complete local day
  // ends; this is independent from the decision as-of cutoff.
  const sourceLocalDay=dateValue(localDate(Date.parse(s.available_at),s.local_time_zone));
  if(s.days.some(d=>dateValue(d.local_date)>=sourceLocalDay))throw new Error('THERMAL_RETAINED_SOURCE_DATE_AFTER_AVAILABILITY');
  const sowing=s.actual_sowing?{earliest_date:s.actual_sowing.earliest_date,latest_date:s.actual_sowing.latest_date}:input.manager_sowing;
  // Preserve a conflicting manager declaration separately; do not silently
  // discard it or promote a disputed start into a scientific result.
  if(s.actual_sowing&&input.manager_sowing&&(
    s.actual_sowing.earliest_date<input.manager_sowing.earliest_date||
    s.actual_sowing.latest_date>input.manager_sowing.latest_date))
    return {science_authority:false as const,action_authority:false as const,production_eligible:false as const,
      status:'NOT_EVALUATED' as const,reason_code:'ACTUAL_SOWING_SOURCE_CONFLICT',bounds:null,stage:null};
  const policy=s.cultivar_stage_policy&&input.cultivar_id&&s.cultivar_stage_policy.cultivar_id===input.cultivar_id?s.cultivar_stage_policy.policy:undefined;
  const result=projectManagerSeasonThermalProgressV1({
    crop_code:input.crop_code,season_start:input.season_start,season_end:input.season_end,sowing,
    history:{local_time_zone:s.local_time_zone,days:s.days},as_of,applicable_policy:policy,
  });
  return {...result,history_reference:s.history_ref,approval_ref:s.approval_ref,
    sowing_reference:s.actual_sowing?{source_ref:s.actual_sowing.source_ref,source_sha256:s.actual_sowing.source_sha256}:null,
    sowing_semantics:s.actual_sowing?'RETAINED_ACTUAL_SOWING_FACT' as const:'MANAGER_REPORTED_SOWING_ONLY' as const,
    display_valid_until:s.valid_until};
}
