import assert from 'node:assert/strict';
import test from 'node:test';
import {modeledNTopPhenotypeIntervalV1 as interval,buildManagerLocalModeledCalendarV1 as build} from './manager-local-modeled-calendar-source.mjs';
const n={phenotype_hold_ms:90000,dwell_ms:120000,approved_at_ms:1000,valid_until_ms:200000};
const args={n_top:n,max_age_ms:120000,observed_at_ms:2000,retained_at_ms:2300,lease_until_ms:200000};
test('predeclared independent stability and raw time bounded actual interval',()=>assert.deepEqual(interval(args),{next_change_not_before_ms:92000,valid_until_ms:92000}));
test('owner source and operation lease independently shorten validity',()=>assert.deepEqual(interval({...args,lease_until_ms:50000}),{next_change_not_before_ms:92000,valid_until_ms:50000}));
test('no claimed extra stability beyond independent dwell/raw lifetime',()=>{
 assert.equal(interval({...args,n_top:{...n,phenotype_hold_ms:120001}}),null);
 assert.equal(interval({...args,max_age_ms:89999}),null);
 assert.equal(interval({...args,n_top:{...n,phenotype_hold_ms:undefined}}),null);
});
test('pre-approval, impossible future custody, expired and exact equality hold',()=>{
 assert.equal(interval({...args,observed_at_ms:999}),null);
 assert.equal(interval({...args,retained_at_ms:1999}),null);
 assert.equal(interval({...args,retained_at_ms:92000}),null);
 assert.equal(interval({...args,retained_at_ms:92001}),null);
});
test('builder preserves legacy and rejects unknown or excessive phenotype duration',()=>{
 const now=Date.now(),scope=Object.fromEntries(['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'].map(k=>[k,k]));
 const admission={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,approval_ref:'calendar-owner',scenario_ref:'simulation',weather_device_id:'ambient',start_day:'2026-03-01',end_day:'2026-04-01',valid_until_ms:now+300000,day_interval_ms:100,max_age_ms:120000,daily_extrema:[{min_temp_f:60,max_temp_f:76}],n_top:{...n,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,approval_ref:'n-top-owner',approved_at_ms:now-1000,valid_until_ms:now+250000,modeled_day_offset:1,devices:{stage:'stage',sample:'lab',access:'access',weather:'forecast'},stage:{leaf_collar_count:4,exceptionally_cold_wet_spring:true,low_mineralization_concern:true},sample:{sample_nmin:80,sample_depth_top:0,sample_depth_bottom:60,sample_row_distance:18},access:{n_top_trafficable:true},weather:{n_top_weather_access:true,window_duration_ms:120000}}};
 const deviceIds={seedbed:'seedbed',rootzone:'rootzone',weather:'ambient',seed:'seed',fertilizer:'fert',review_sources:{n_top_stage_id:'stage',n_top_sample_id:'lab',n_top_access_id:'access',n_top_weather_id:'forecast'}};
 const input={scope,crop_code:'CORN',admission,deviceIds};
 assert.equal(build(input).bindings.length,9);
 const old=structuredClone(input);delete old.admission.n_top.phenotype_hold_ms;
 assert.deepEqual(build(old),build(input));
 const excessive=structuredClone(input);excessive.admission.n_top.phenotype_hold_ms=120001;
 assert.throws(()=>build(excessive),/MODELED_CALENDAR_INDEPENDENT_SOURCE_ADMISSION_REQUIRED/);
});
