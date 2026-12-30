// Specialist implementation of the existing qualified corn reference.
// Numerical kernel and source-day checks are unchanged.
import {accumulateCornBase50GduBoundsV1,classifyCornResidualToMaturityStageV1,type CornBase50ThermalDayV1,type CornResidualToMaturityStagePolicyV1} from '../twin_runtime/biological_stage_authority_v1.js';
const DAY_MS=86400000;
export function dateValue(value:string):number {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new Error('THERMAL_CALENDAR_DATE_INVALID');
  const n=Date.parse(value+'T00:00:00.000Z');
  if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==value)throw new Error('THERMAL_CALENDAR_DATE_INVALID');
  return n;
}
const isoDate=(n:number)=>new Date(n).toISOString().slice(0,10);
export const localDate=(instant:number,timeZone:string)=>{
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
export type ManagerSeasonThermalProgressInputV1={
  crop_code:string;thermal_method_id?:string|null;season_start:string;season_end:string;
  sowing:ManagerReportedSowingRangeV1|null;
  // absent means the source is not yet authorized or bound. Never infer
  // a date/timezone from the forecast, browser, or planned season.
  history:{local_time_zone:string;days:readonly CornBase50ThermalDayV1[]}|null;
  as_of:string;
  // Supplied only by an applicable, qualified cultivar-specific ADR policy.
  // No default policy can be copied from the research T4R1 field.
  applicable_policy?:CornResidualToMaturityStagePolicyV1;
};
export function projectCornThermalReferenceV1(input:ManagerSeasonThermalProgressInputV1){
  const safety={science_authority:false as const,action_authority:false as const,production_eligible:false as const};
  const unavailable=(reason_code:string)=>({...safety,status:'NOT_EVALUATED' as const,reason_code,bounds:null,stage:null});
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

