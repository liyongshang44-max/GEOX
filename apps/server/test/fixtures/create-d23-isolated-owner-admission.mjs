// Test supervisor only: write an EXPLICIT owner-approved synthetic permit
// to a fresh local private file. Never imported by the product. No real
// account/field/provider/device or scientific qualification is created.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const [approval,path,mode,...extra]=process.argv.slice(2);
assert.equal(approval,'--explicit-owner-approved-TEST_ONLY');
assert(path&&!extra.length&&(mode===undefined||mode==='--D24-independent-single-facility-efficiency'||mode==='--D25-two-actual-closed-hours'||mode==='--D32-generic-cumulative-model'));
const generic=mode==='--D32-generic-cumulative-model',d25=mode==='--D25-two-actual-closed-hours',rolling=generic||d25,singleFacility=mode!==undefined,tag=generic?'D32':d25?'D25':singleFacility?'D24':'D23';
const now=Date.now(),hour=3600000,H=Math.floor(now/hour)*hour+hour,H2=H+hour;
const expiry=generic?now+3*hour:rolling?Math.min(now+3*hour,Math.max(H2+600000,now+2*hour+15*60000)):Math.min(now+hour,H+600000);
assert(!rolling||expiry>H2+240000&&expiry-now>=2*hour+600000,'TWO_ACTUAL_HOURS_REQUIRE_SUFFICIENT_OWNER_LEASE');
assert(expiry>H+180000&&H-now>600000,'NEED_ACTUAL_NEXT_HOUR_AND_NORMAL_UI_SETUP_TIME');
const source_ref=`TEST_ONLY-${tag}-source`,soil=`TEST_ONLY-${tag}-soil`,reservoir=`TEST_ONLY-${tag}-water`;
const owner={schema:'geox.manager.local-isolated-autonomy.v1',mode:'TEST_ONLY',status:'ACTIVE',approval_ref:`TEST_ONLY-${tag}-owner`,expires_at:new Date(expiry).toISOString(),max_runtime_ms:rolling?3*hour:hour,farm_name:`TEST_ONLY ${tag} independent farm`,isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,reference_only:false,simulated_weather:true,
 modeled_work:{purpose:'LIMITED_SIMULATED_IRRIGATION_TEST_ONLY',max_model_water_m3:100,max_model_operations:generic?3:d25?2:1,...(d25?{multi_cycle_approval_ref:'TEST_ONLY-D25-independent-two-real-hours'}:{}),
 source:{mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,approval_ref:source_ref,installation_ref:`TEST_ONLY-${tag}-full-root-model-installation`,zone_id:`TEST_ONLY-${tag}-single-zone`,device_id:soil,valid_until_ms:expiry,
 root_zone_depth_mm:1000,area_ha:1,hourly_et0_mm:0.25,hourly_rainfall_mm:0,initial_vwc_percent:16,field_capacity_fraction:0.28,wilting_point_fraction:0.1,saturation_fraction:0.44},
 science:{schema:'geox.local-owner-i1-synthetic-science.v1',decision:'AUTHORIZE_I1_SIMULATED_SCIENCE_REFERENCE_ONLY',status:'ACTIVE',approval_ref:`TEST_ONLY-${tag}-science`,source_approval_ref:source_ref,approved_at_ms:now,valid_until_ms:expiry,test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED',
 world:{source_ref:`test:independent-${tag.toLowerCase()}-world`,crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:'TEST-CORN-FAO',sowing_date:'2026-10-08',thermal_method_id:'CORN_BASE50_DAILY_EXTREMA_CAP86_FLOOR50_V1',daily_extrema_ref:`test:${tag.toLowerCase()}-virtual-daily-extrema`,min_temp_f:60,max_temp_f:76,cultivar_policy_ref:'test:retained-d17-cultivar-policy',policy:{maturity_gdu:1600,conservative_r5_reference_min_remaining_gdu:400},water_use_ref:'test:retained-d17-water-use',mapping:{R5_DENT_OR_LATER_PRE_R6_MODEL_ESTIMATE:['LATE_SEASON']},schedule:[{stage_code:'LATE_SEASON',kc:0.6}],et0_assumption_mm_hour:'0.250000',rain_assumption_mm_hour:'0.000000',et0_semantics:'FAO56_EQUIVALENT_SIM_V1_SCENARIO_ASSUMPTION_NOT_MEASURED',hydraulic:{root_depth_mm:'1000.000000',field_capacity_fraction:'0.280000',wilting_point_fraction:'0.100000',saturation_fraction:'0.440000'}}},
 devices:{purpose:'FIELD_SIMULATED_DEVICES_TEST_ONLY',status:'ACTIVE',approval_ref:`TEST_ONLY-${tag}-connection`,installation_approval_ref:`TEST_ONLY-${tag}-install`,resource_approval_ref:`TEST_ONLY-${tag}-resource`,work_approval_ref:`TEST_ONLY-${tag}-work`,soil_probe_id:soil,reservoir_id:reservoir,reservoir_capacity_m3:1200,initial_water_m3:1000,pump_flow_m3_h:2000,pump_ready:true,facility_ref:`TEST_ONLY-${tag}-irrigation`,valve_id:`TEST_ONLY-${tag}-valve`,max_area_m2:10000,max_depth_mm:10,efficiency:0.8,water_price_currency:'EUR',water_price_per_m3:0.23,price_ref:`TEST_ONLY-${tag}-price`,max_age_ms:120000}
 }};
// Explicit distinct TEST_ONLY facility engineering evidence, not a new
// agronomic method, second facility, manager-entered dose or real licence.
// The native Asset source must independently verify and pin actual current
// connection, discovered Skill and raw resources at runtime.
if(singleFacility){
 owner.farm_name='TEST_ONLY '+tag+' independent farm';
 const devices=owner.modeled_work.devices;
 devices.efficiency_approval_ref='TEST_ONLY-'+tag+'-independent-single-facility-efficiency-approval';
 devices.efficiency_source_ref='TEST_ONLY-'+tag+'-independent-single-facility-efficiency-source';
 devices.efficiency_issued_at=new Date(now).toISOString();
 devices.efficiency_valid_until=new Date(expiry).toISOString();
}
if(generic){
 // Independent cumulative capability permit; no purpose, preset phase,
 // work amount, required number of operations or calendar instruction.
 delete owner.modeled_work.purpose;
 Object.assign(owner.modeled_work,{generic_model_approval_ref:'TEST_ONLY-D32-independent-generic-modeled-work-capability',
  generic_model_allowed_kinds:['IRRIGATION'],generic_model_max_cost:25,generic_model_currency:'EUR'});
}
await writeFile(path,JSON.stringify(owner,null,2),{flag:'wx',mode:0o600});
console.log(JSON.stringify({event:tag+'_PRIVATE_OWNER_FIXTURE_WRITTEN',actual_approved_at:new Date(now).toISOString(),target_actual_hour:new Date(H).toISOString(),...(rolling?{second_actual_hour:new Date(H2).toISOString()}:{}),expires_at:owner.expires_at,production:false,simulated_world_only:true,independent_approval_count:rolling?9:singleFacility?8:7,generic_cumulative_model:generic}));
