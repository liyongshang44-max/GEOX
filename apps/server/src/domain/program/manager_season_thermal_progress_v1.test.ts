import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accumulateCornBase50CalendarGduBoundsV1,projectManagerSeasonThermalProgressV1} from './manager_season_thermal_progress_v1.js';
import type {CornBase50ThermalDayV1} from '../twin_runtime/biological_stage_authority_v1.js';
const row=(local_date:string):CornBase50ThermalDayV1=>({local_date,coverage:'COMPLETE',max_temp_f:70,min_temp_f:50});
const calendar={start_date:'2026-05-01',end_date:'2026-05-03'};
test('the expected calendar identifies absent whole rows and first/last missing dates',()=>{
  const complete=accumulateCornBase50CalendarGduBoundsV1({...calendar,days:[row('2026-05-01'),row('2026-05-02'),row('2026-05-03')]});
  assert.deepEqual([complete.lower_gdu,complete.upper_gdu,complete.expected_day_count,complete.absent_date_count],[30,30,3,0]);
  const missing=accumulateCornBase50CalendarGduBoundsV1({...calendar,days:[row('2026-05-01'),row('2026-05-03')]});
  assert.deepEqual([missing.lower_gdu,missing.upper_gdu,missing.missing_or_invalid_day_count,missing.absent_dates],[20,56,1,['2026-05-02']]);
  const edges=accumulateCornBase50CalendarGduBoundsV1({...calendar,days:[row('2026-05-02')]});
  assert.deepEqual([edges.lower_gdu,edges.upper_gdu,edges.absent_dates],[10,82,['2026-05-01','2026-05-03']]);
  const explicit=accumulateCornBase50CalendarGduBoundsV1({...calendar,days:[row('2026-05-01'),{...row('2026-05-02'),coverage:'MISSING_OR_INVALID'},row('2026-05-03')]});
  assert.deepEqual([explicit.lower_gdu,explicit.upper_gdu,explicit.missing_or_invalid_day_count,explicit.absent_date_count],[20,56,1,0]);
});
test('duplicates, invalid date, outside window, invalid extrema, oversized calendar fail closed',()=>{
  assert.throws(()=>accumulateCornBase50CalendarGduBoundsV1({...calendar,days:[row('2026-05-01'),row('2026-05-01')]}),/THERMAL_DUPLICATE_SOURCE_DATE/);
  assert.throws(()=>accumulateCornBase50CalendarGduBoundsV1({...calendar,days:[row('2026-02-30')]}),/THERMAL_CALENDAR_DATE_INVALID/);
  assert.throws(()=>accumulateCornBase50CalendarGduBoundsV1({...calendar,days:[row('2026-04-30')]}),/THERMAL_SOURCE_DATE_OUTSIDE_WINDOW/);
  assert.throws(()=>accumulateCornBase50CalendarGduBoundsV1({...calendar,days:[{...row('2026-05-01'),max_temp_f:null}]}),/THERMAL_SOURCE_EXTREMA_INVALID/);
  assert.throws(()=>accumulateCornBase50CalendarGduBoundsV1({...calendar,end_date:'2030-05-01',days:[]}),/THERMAL_CALENDAR_WINDOW_INVALID/);
});
const input={crop_code:'CORN',season_start:'2026-04-01',season_end:'2026-10-01',sowing:{earliest_date:'2026-05-01',latest_date:'2026-05-02'},as_of:'2026-05-03T22:30:00.000Z',history:{local_time_zone:'Europe/Amsterdam',days:[row('2026-05-01'),row('2026-05-02'),row('2026-05-03')]}};
test('local date, range and uncertain planting day; start/end coverage independent from sparse records',()=>{
  const result=projectManagerSeasonThermalProgressV1(input);
  assert.equal(result.status,'THERMAL_REFERENCE_ONLY');
  assert.deepEqual([result.bounds?.lower_gdu,result.bounds?.upper_gdu,result.bounds?.planting_uncertain_day_count],[10,30,2]);
  assert.equal(result.stage,null);
  assert.equal(result.action_authority,false);
  assert.equal(result.science_authority,false);
  const midnightInUtc={...input,history:{...input.history,local_time_zone:'UTC',days:input.history.days.slice(0,2)}};
  assert.equal(projectManagerSeasonThermalProgressV1(midnightInUtc).bounds?.expected_day_count,2);
  assert.throws(()=>projectManagerSeasonThermalProgressV1({...input,history:{...input.history,local_time_zone:'UTC'}}),/THERMAL_SOURCE_DATE_OUTSIDE_WINDOW/);
});
test('unknown sowing, no bound history, wrong crop, all missing and wrong season stay unqualified',()=>{
  assert.equal(projectManagerSeasonThermalProgressV1({...input,sowing:null}).reason_code,'ACTUAL_SOWING_DATE_UNKNOWN');
  assert.equal(projectManagerSeasonThermalProgressV1({...input,history:null}).reason_code,'APPLICABLE_HISTORICAL_DAILY_TEMPERATURE_NOT_BOUND');
  assert.equal(projectManagerSeasonThermalProgressV1({...input,crop_code:'SOYBEAN'}).reason_code,'THERMAL_METHOD_NOT_SUPPORTED_FOR_CROP');
  assert.equal(projectManagerSeasonThermalProgressV1({...input,history:{...input.history,days:[]}}).bounds,null);
  assert.throws(()=>projectManagerSeasonThermalProgressV1({...input,season_start:'2026-05-02'}),/THERMAL_SOWING_OUTSIDE_SEASON/);
});
test('DST calendar days remain distinct, no unqualified stage or observed claim, incomplete disables model stage',()=>{
  const x=accumulateCornBase50CalendarGduBoundsV1({start_date:'2026-03-28',end_date:'2026-03-30',days:[row('2026-03-28'),row('2026-03-29'),row('2026-03-30')]});
  assert.equal(x.expected_day_count,3);
  const policy={maturity_gdu:100,conservative_r5_reference_min_remaining_gdu:95};
  const y=projectManagerSeasonThermalProgressV1({...input,applicable_policy:policy});
  assert.ok(y.stage);assert.equal(y.science_authority,false);
  const missing=projectManagerSeasonThermalProgressV1({...input,applicable_policy:policy,history:{...input.history,days:[row('2026-05-01'),row('2026-05-03')]}});
  assert.equal(missing.stage,null);assert.equal(missing.reason_code,'HISTORICAL_DATES_INCOMPLETE');
});

import {projectRetainedManagerThermalSourceV1,type ManagerRetainedThermalSourceV1,type ManagerThermalReadScopeV1} from './manager_season_thermal_progress_v1.js';
const scope:ManagerThermalReadScopeV1={tenant_id:'t',project_id:'p',group_id:'g',field_id:'field_A',season_id:'season_A',program_fact_id:'program_A',boundary_version:'123',boundary_sha256:'a'.repeat(64)};
const ref={source_ref:'retained-temperature',source_sha256:'sha256:'+'b'.repeat(64)};
const retained:ManagerRetainedThermalSourceV1={scope,history_semantics:'FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F',approval_ref:'fixture-only-source-approval',available_at:'2026-05-03T22:10:00.000Z',valid_until:'2026-05-05T00:00:00.000Z',history_ref:ref,local_time_zone:'Europe/Amsterdam',days:input.history.days};
const qualifiedInput={scope,crop_code:input.crop_code,cultivar_id:null,season_start:input.season_start,season_end:input.season_end,manager_sowing:input.sowing,as_of:input.as_of,source:retained};
test('existing independent retained source may yield exact-scope GDU reference, not scientific authority',()=>{
 const result=projectRetainedManagerThermalSourceV1(qualifiedInput);
 assert.equal(result.status,'THERMAL_REFERENCE_ONLY');assert.equal(result.bounds?.upper_gdu,30);
 assert.equal(result.stage,null);assert.equal(result.science_authority,false);
 for(const [key,value] of [['tenant_id','other'],['field_id','field_B'],['season_id','season_B'],['program_fact_id','other_program'],['boundary_version','124'],['boundary_sha256','f'.repeat(64)]]){
  assert.throws(()=>projectRetainedManagerThermalSourceV1({...qualifiedInput,source:{...retained,scope:{...scope,[key]:value}}}),/THERMAL_RETAINED_SOURCE_SCOPE_OR_RIGHTS_INVALID/);
 }
 assert.throws(()=>projectRetainedManagerThermalSourceV1({...qualifiedInput,source:{...retained,valid_until:input.as_of}}),/THERMAL_RETAINED_SOURCE_SCOPE_OR_RIGHTS_INVALID/);
 assert.throws(()=>projectRetainedManagerThermalSourceV1({...qualifiedInput,source:{...retained,available_at:'2026-05-04T00:00:00.000Z'}}),/THERMAL_RETAINED_SOURCE_SCOPE_OR_RIGHTS_INVALID/);
 assert.throws(()=>projectRetainedManagerThermalSourceV1({...qualifiedInput,source:{...retained,available_at:'2026-05-03T21:00:00.000Z'}}),/THERMAL_RETAINED_SOURCE_DATE_AFTER_AVAILABILITY/);
});
test('retained exact sowing fact takes precedence over an absent declaration; conflict requires review',()=>{
 const actual_sowing={earliest_date:'2026-05-02',latest_date:'2026-05-02',source_ref:'actual-sowing-ref',source_sha256:'sha256:'+'c'.repeat(64)};
 const source={...retained,actual_sowing,days:retained.days.slice(1)};
 const actual=projectRetainedManagerThermalSourceV1({...qualifiedInput,source,manager_sowing:null});
 assert.equal(actual.bounds?.expected_day_count,2);
 assert.equal(actual.bounds?.lower_gdu,10);
 const conflict=projectRetainedManagerThermalSourceV1({...qualifiedInput,source,manager_sowing:{earliest_date:'2026-05-01',latest_date:'2026-05-01'}});
 assert.equal(conflict.reason_code,'ACTUAL_SOWING_SOURCE_CONFLICT');
 assert.equal(conflict.bounds,null);
});
