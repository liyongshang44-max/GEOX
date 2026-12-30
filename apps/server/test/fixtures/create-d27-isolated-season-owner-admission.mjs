// Supervisor-only independent TEST_ONLY combined season permit. Logical day
// labels are separate from actual admission/observation times. No stage or
// selected work amount is supplied and no browser sees this private file.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const [approval,path,...extra]=process.argv.slice(2);
assert.equal(approval,'--explicit-owner-approved-TEST_ONLY-season');assert(path&&!extra.length);
const now=Date.now(),hour=3600000,H=Math.floor(now/hour)*hour+hour,expiry=now+2*hour+25*60000;
assert(H-now>10*60000,'NEED_ACTUAL_NEXT_HOUR_AND_NORMAL_UI_SETUP_TIME');
const sourceRef='TEST_ONLY-D27-seedbed-source',probe='TEST_ONLY-D27-seedbed-probe',seed='TEST_ONLY-D27-seed-drill',fert='TEST_ONLY-D27-fertilizer-applicator';
const rootProbe='TEST_ONLY-D27-rootzone-probe',weather='TEST_ONLY-D27-ambient-station',reservoir='TEST_ONLY-D27-water',rootRef='TEST_ONLY-D27-rootzone-source';
const date=n=>new Date(now+n*86400000).toISOString().slice(0,10);
const owner={schema:'geox.manager.local-isolated-autonomy.v1',mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-D27-owner',expires_at:new Date(expiry).toISOString(),max_runtime_ms:3*hour,farm_name:'TEST_ONLY D27 season farm',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,reference_only:false,simulated_weather:true,
 modeled_work:{purpose:'LIMITED_SIMULATED_PRESEASON_TEST_ONLY',preseason_work_approval_ref:'TEST_ONLY-D27-bounded-preseason-work',max_model_water_m3:0,max_model_operations:0,
  // Independent caps, not quantities or scientific timing. Existing science
  // and live resources choose any actual model work, or HOLD.
  work_limits:[{candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:10000,currency:'EUR',max_cost:20000},{candidate_id:'SOWING_REFERENCE',kind:'SOWING',quantity_unit:'SEEDS',max_quantity:2500000,currency:'EUR',max_cost:50000}],
  source:{approval_ref:sourceRef,installation_ref:'TEST_ONLY-D27-independent-seed-depth-install',device_id:probe,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,valid_until_ms:expiry,depth_cm:3.5,
   samples:[{offset_ms:0,value_c:8},{offset_ms:500,value_c:9},{offset_ms:20000,value_c:12}],
   forecast:{source_ref:'test:d27-independent-seedbed-forecast',soil_temperature_c:13,previous_soil_temperature_c:12,no_frost_risk:true,no_rain_access_risk:true,window_duration_ms:120000},
   field_conditions:{source_ref:'test:d27-independent-field-condition',sowing_observed:'NOT_SOWN',seedbed_fine:true,trafficable:true,moist_seed_zone:true}},
  science:{schema:'geox.local-owner-preseason-synthetic-science.v1',decision:'AUTHORIZE_PRESEASON_SIMULATED_SCIENCE_REFERENCE_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-D27-preseason-science',source_approval_ref:sourceRef,approved_at_ms:now,valid_until_ms:expiry,test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED',
   world:{source_ref:'test:d27-independent-historical-preseason-reference',region:'NL',texture:'HEAVY_CLAY_LOAM',seed_depth_cm:3.5,prior_slurry_m3_ha_year:50,nmin_kg_n_ha:40,depth_top_cm:0,depth_bottom_cm:30,residual_n_kg_ha:10,other_committed_effective_n_kg_ha:20,product_label:'TEST_ONLY 27% N',form:'MINERAL_SINGLE_N',n_mass_pct:27,p2o5_mass_pct:0,k2o_mass_pct:0,effective_n_fraction:1}},
  devices:{purpose:'FIELD_SIMULATED_PRESEASON_DEVICES_TEST_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-D27-device-connection',installation_approval_ref:'TEST_ONLY-D27-device-install',resource_approval_ref:'TEST_ONLY-D27-synthetic-stock',soil_probe_id:probe,seed_drill_id:seed,fertilizer_applicator_id:fert,
   seed:{initial_stock:2500000,ready:true,unit_price:0.01,currency:'EUR',duration_ms:30000,max_age_ms:120000},fertilizer:{initial_stock:10000,ready:true,unit_price:0.23,currency:'EUR',duration_ms:30000,max_age_ms:120000}}
 }};

const w=owner.modeled_work,preseason=w.source,preseasonScience=w.science;
w.purpose='LIMITED_SIMULATED_SEASON_TEST_ONLY';w.season_work_approval_ref='TEST_ONLY-D27-independent-bounded-season-work';w.max_model_water_m3=100;w.max_model_operations=1;
w.source={preseason,rootzone:{mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,approval_ref:rootRef,installation_ref:'TEST_ONLY-D27-independent-full-root-model-installation',zone_id:'TEST_ONLY-D27-single-zone',device_id:rootProbe,valid_until_ms:expiry,root_zone_depth_mm:1000,area_ha:1,hourly_et0_mm:0.25,hourly_rainfall_mm:0,initial_vwc_percent:16,field_capacity_fraction:0.28,wilting_point_fraction:0.1,saturation_fraction:0.44},
 calendar:{mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,approval_ref:'TEST_ONLY-D27-independent-calendar-weather',valid_until_ms:expiry,scenario_ref:'TEST_ONLY-D27-season-model-calendar',start_day:date(0),end_day:date(130),weather_device_id:weather,day_interval_ms:300,max_age_ms:2*hour,
  // Independently declared weather trajectory. Each actual raw ingestion
  // and calendar admission must occur after verified modeled sowing. This
  // is accelerated model progression, not actual eighty days or weather.
  daily_extrema:Array.from({length:80},()=>({min_temp_f:60,max_temp_f:76}))}};
w.science={preseason:preseasonScience,season:{schema:'geox.local-owner-i1-synthetic-science.v1',decision:'AUTHORIZE_I1_SIMULATED_SCIENCE_REFERENCE_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-D27-season-science',source_approval_ref:rootRef,approved_at_ms:now,valid_until_ms:expiry,test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED',
 world:{source_ref:'test:independent-d27-world',crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:'TEST-CORN-FAO',thermal_method_id:'CORN_BASE50_DAILY_EXTREMA_CAP86_FLOOR50_V1',calendar_semantics:'SIMULATED_LOGICAL_CALENDAR_NOT_WALL_CLOCK',cultivar_policy_ref:'test:retained-d17-cultivar-policy',policy:{maturity_gdu:1600,conservative_r5_reference_min_remaining_gdu:400},water_use_ref:'test:retained-d17-water-use',mapping:{R5_DENT_OR_LATER_PRE_R6_MODEL_ESTIMATE:['LATE_SEASON']},schedule:[{stage_code:'LATE_SEASON',kc:0.6}],et0_assumption_mm_hour:'0.250000',rain_assumption_mm_hour:'0.000000',et0_semantics:'FAO56_EQUIVALENT_SIM_V1_SCENARIO_ASSUMPTION_NOT_MEASURED',hydraulic:{root_depth_mm:'1000.000000',field_capacity_fraction:'0.280000',wilting_point_fraction:'0.100000',saturation_fraction:'0.440000'}}}};
Object.assign(w.devices,{purpose:'FIELD_SIMULATED_SEASON_DEVICES_TEST_ONLY',rootzone_probe_id:rootProbe,weather_station_id:weather,reservoir_id:reservoir,work_approval_ref:'TEST_ONLY-D27-bounded-water-work',reservoir_capacity_m3:1200,initial_water_m3:1000,pump_flow_m3_h:2000,pump_ready:true,facility_ref:'TEST_ONLY-D27-irrigation',valve_id:'TEST_ONLY-D27-valve',max_area_m2:10000,max_depth_mm:10,efficiency:0.8,water_price_currency:'EUR',water_price_per_m3:0.23,price_ref:'TEST_ONLY-D27-water-price',max_age_ms:120000,efficiency_approval_ref:'TEST_ONLY-D27-independent-single-facility-efficiency-approval',efficiency_source_ref:'TEST_ONLY-D27-independent-single-facility-efficiency-source',efficiency_issued_at:new Date(now).toISOString(),efficiency_valid_until:new Date(expiry).toISOString()});
await writeFile(path,JSON.stringify(owner),{flag:'wx',mode:0o600});
console.log(JSON.stringify({event:'D27_PRIVATE_SEASON_OWNER_FIXTURE_WRITTEN',actual_approved_at:new Date(now).toISOString(),target_actual_hour:new Date(H).toISOString(),expires_at:owner.expires_at,production:false,physical_execution:false,simulated_world_only:true,modeled_calendar:true,independent_approval_count:13}));
