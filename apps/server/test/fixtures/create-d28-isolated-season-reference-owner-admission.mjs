// Supervisor-only independent TEST_ONLY combined season permit. Logical day
// labels are separate from actual admission/observation times. No stage or
// selected work amount is supplied and no browser sees this private file.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_SHA256_V1} from '../../src/services/manager_simulated_harvest_reference_v1.ts';
const [approval,path,...extra]=process.argv.slice(2);
const modeledNTop=approval==='--explicit-owner-approved-TEST_ONLY-season-model-n-top';
assert(modeledNTop||approval==='--explicit-owner-approved-TEST_ONLY-season-references');assert(path&&!extra.length);
const now=Date.now(),hour=3600000,H=Math.floor(now/hour)*hour+hour,expiry=now+2*hour+25*60000;
assert(H-now>(modeledNTop?26:15)*60000,'NEED_ACTUAL_NEXT_HOUR_AND_NORMAL_UI_SETUP_TIME');
const sourceRef='TEST_ONLY-D28-seedbed-source',probe='TEST_ONLY-D28-seedbed-probe',seed='TEST_ONLY-D28-seed-drill',fert='TEST_ONLY-D28-fertilizer-applicator';
const rootProbe='TEST_ONLY-D28-rootzone-probe',weather='TEST_ONLY-D28-ambient-station',reservoir='TEST_ONLY-D28-water',rootRef='TEST_ONLY-D28-rootzone-source';
const date=n=>new Date(now+n*86400000).toISOString().slice(0,10);
const owner={schema:'geox.manager.local-isolated-autonomy.v1',mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-D28-owner',expires_at:new Date(expiry).toISOString(),max_runtime_ms:3*hour,farm_name:'TEST_ONLY D28 season farm',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,reference_only:false,simulated_weather:true,
 modeled_work:{purpose:'LIMITED_SIMULATED_PRESEASON_TEST_ONLY',preseason_work_approval_ref:'TEST_ONLY-D28-bounded-preseason-work',max_model_water_m3:0,max_model_operations:0,
  // Independent caps, not quantities or scientific timing. Existing science
  // and live resources choose any actual model work, or HOLD.
  work_limits:[{candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:10000,currency:'EUR',max_cost:20000},{candidate_id:'SOWING_REFERENCE',kind:'SOWING',quantity_unit:'SEEDS',max_quantity:2500000,currency:'EUR',max_cost:50000}],
  source:{approval_ref:sourceRef,installation_ref:'TEST_ONLY-D28-independent-seed-depth-install',device_id:probe,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,valid_until_ms:expiry,depth_cm:3.5,
   samples:[{offset_ms:0,value_c:8},{offset_ms:500,value_c:9},{offset_ms:20000,value_c:12}],
   forecast:{source_ref:'test:d28-independent-seedbed-forecast',soil_temperature_c:13,previous_soil_temperature_c:12,no_frost_risk:true,no_rain_access_risk:true,window_duration_ms:120000},
   field_conditions:{source_ref:'test:d28-independent-field-condition',sowing_observed:'NOT_SOWN',seedbed_fine:true,trafficable:true,moist_seed_zone:true}},
  science:{schema:'geox.local-owner-preseason-synthetic-science.v1',decision:'AUTHORIZE_PRESEASON_SIMULATED_SCIENCE_REFERENCE_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-D28-preseason-science',source_approval_ref:sourceRef,approved_at_ms:now,valid_until_ms:expiry,test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED',
   world:{source_ref:'test:d28-independent-historical-preseason-reference',region:'NL',texture:'HEAVY_CLAY_LOAM',seed_depth_cm:3.5,prior_slurry_m3_ha_year:50,nmin_kg_n_ha:40,depth_top_cm:0,depth_bottom_cm:30,residual_n_kg_ha:10,other_committed_effective_n_kg_ha:20,product_label:'TEST_ONLY 27% N',form:'MINERAL_SINGLE_N',n_mass_pct:27,p2o5_mass_pct:0,k2o_mass_pct:0,effective_n_fraction:1}},
  devices:{purpose:'FIELD_SIMULATED_PRESEASON_DEVICES_TEST_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-D28-device-connection',installation_approval_ref:'TEST_ONLY-D28-device-install',resource_approval_ref:'TEST_ONLY-D28-synthetic-stock',soil_probe_id:probe,seed_drill_id:seed,fertilizer_applicator_id:fert,
   seed:{initial_stock:2500000,ready:true,unit_price:0.01,currency:'EUR',duration_ms:30000,max_age_ms:120000},fertilizer:{initial_stock:420,ready:true,unit_price:0.23,currency:'EUR',duration_ms:30000,max_age_ms:120000}}
 }};

const w=owner.modeled_work,preseason=w.source,preseasonScience=w.science;
w.purpose='LIMITED_SIMULATED_SEASON_TEST_ONLY';w.season_work_approval_ref='TEST_ONLY-D28-independent-bounded-season-work';w.max_model_water_m3=100;w.max_model_operations=1;
w.source={preseason,rootzone:{mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,approval_ref:rootRef,installation_ref:'TEST_ONLY-D28-independent-full-root-model-installation',zone_id:'TEST_ONLY-D28-single-zone',device_id:rootProbe,valid_until_ms:expiry,root_zone_depth_mm:1000,area_ha:1,hourly_et0_mm:0.25,hourly_rainfall_mm:0,initial_vwc_percent:16,field_capacity_fraction:0.28,wilting_point_fraction:0.1,saturation_fraction:0.44},
 calendar:{mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,approval_ref:'TEST_ONLY-D28-independent-calendar-weather',valid_until_ms:expiry,scenario_ref:'TEST_ONLY-D28-season-model-calendar',start_day:date(0),end_day:date(130),weather_device_id:weather,day_interval_ms:300,max_age_ms:2*hour,
  // Independently declared weather trajectory. Each actual raw ingestion
  // and calendar admission must occur after verified modeled sowing. This
  // is accelerated model progression, not actual eighty days or weather.
  daily_extrema:Array.from({length:92},()=>({min_temp_f:60,max_temp_f:76}))}};
w.science={preseason:preseasonScience,season:{schema:'geox.local-owner-i1-synthetic-science.v1',decision:'AUTHORIZE_I1_SIMULATED_SCIENCE_REFERENCE_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-D28-season-science',source_approval_ref:rootRef,approved_at_ms:now,valid_until_ms:expiry,test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED',
 world:{source_ref:'test:independent-d28-world',crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:'TEST-CORN-FAO',thermal_method_id:'CORN_BASE50_DAILY_EXTREMA_CAP86_FLOOR50_V1',calendar_semantics:'SIMULATED_LOGICAL_CALENDAR_NOT_WALL_CLOCK',cultivar_policy_ref:'test:retained-d17-cultivar-policy',policy:{maturity_gdu:1600,conservative_r5_reference_min_remaining_gdu:400},water_use_ref:'test:retained-d17-water-use',mapping:{R5_DENT_OR_LATER_PRE_R6_MODEL_ESTIMATE:['LATE_SEASON']},schedule:[{stage_code:'LATE_SEASON',kc:0.6}],et0_assumption_mm_hour:'0.250000',rain_assumption_mm_hour:'0.000000',et0_semantics:'FAO56_EQUIVALENT_SIM_V1_SCENARIO_ASSUMPTION_NOT_MEASURED',hydraulic:{root_depth_mm:'1000.000000',field_capacity_fraction:'0.280000',wilting_point_fraction:'0.100000',saturation_fraction:'0.440000'}}}};
Object.assign(w.devices,{purpose:'FIELD_SIMULATED_SEASON_DEVICES_TEST_ONLY',rootzone_probe_id:rootProbe,weather_station_id:weather,reservoir_id:reservoir,work_approval_ref:'TEST_ONLY-D28-bounded-water-work',reservoir_capacity_m3:1200,initial_water_m3:1000,pump_flow_m3_h:2000,pump_ready:true,facility_ref:'TEST_ONLY-D28-irrigation',valve_id:'TEST_ONLY-D28-valve',max_area_m2:10000,max_depth_mm:10,efficiency:0.8,water_price_currency:'EUR',water_price_per_m3:0.23,price_ref:'TEST_ONLY-D28-water-price',max_age_ms:120000,efficiency_approval_ref:'TEST_ONLY-D28-independent-single-facility-efficiency-approval',efficiency_source_ref:'TEST_ONLY-D28-independent-single-facility-efficiency-source',efficiency_issued_at:new Date(now).toISOString(),efficiency_valid_until:new Date(expiry).toISOString()});
// D28 grants only review access. The independent virtual observations and
// resource delivery are predeclared; neither a scientific result nor a
// receipt decides when the remaining world dates occur.
const reviewIds={approval_ref:'TEST_ONLY-D28-independent-review-device-connections',n_top_stage_id:'TEST_ONLY-D28-leaf-collar-source',n_top_sample_id:'TEST_ONLY-D28-nmin-sample-source',n_top_access_id:'TEST_ONLY-D28-n-top-access-source',n_top_weather_id:'TEST_ONLY-D28-n-top-weather-source',
 harvest_kernel_id:'TEST_ONLY-D28-preharvest-kernel-source',harvest_phenology_id:'TEST_ONLY-D28-preharvest-phenology-source',harvest_access_id:'TEST_ONLY-D28-preharvest-access-source',harvest_weather_id:'TEST_ONLY-D28-preharvest-weather-source',harvest_equipment_id:'TEST_ONLY-D28-preharvest-equipment-source'};
const rawPermit={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,approved_at_ms:now,valid_until_ms:expiry};
const referencePermit={status:'ACTIVE',approved_at_ms:now,valid_until_ms:expiry,test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED'};
w.devices.review_sources=reviewIds;
w.devices.n_top_replenishment={approval_ref:'TEST_ONLY-D28-independent-stock-delivery',source_ref:'TEST_ONLY-D28-virtual-stock-delivery-source',delivery_kg:1000,modeled_day_offset:12,delay_ms:20000};
w.source.calendar.wall_schedule={pause_after_day_offset:80,resume_at_ms:H+4*60000};
w.source.calendar.n_top={...rawPermit,approval_ref:'TEST_ONLY-D28-independent-n-top-raw-source',modeled_day_offset:12,dwell_ms:120000,
 devices:{stage:reviewIds.n_top_stage_id,sample:reviewIds.n_top_sample_id,access:reviewIds.n_top_access_id,weather:reviewIds.n_top_weather_id},
 stage:{leaf_collar_count:4,exceptionally_cold_wet_spring:true,low_mineralization_concern:true},sample:{sample_nmin:80,sample_depth_top:0,sample_depth_bottom:60,sample_row_distance:17},access:{n_top_trafficable:true},weather:{n_top_weather_access:true,window_duration_ms:180000}};
const harvestObservations=[{modeled_day_offset:91,moisture:[36,34]},{modeled_day_offset:92,moisture:[33,34]}].map(x=>({modeled_day_offset:x.modeled_day_offset,dwell_ms:60000,kernel_samples:x.moisture.map((v,i)=>({sample_id:'TEST_ONLY-D28-preharvest-'+x.modeled_day_offset+'-'+i,moisture_pct_wet_basis:v,absolute_uncertainty_pct:0.3})),black_layer:true,trafficable:true,weather_access:true,weather_window:{start_minute_utc:13*60,end_minute_utc:16*60},combine_ready:true,equipment_window:{start_minute_utc:14*60,end_minute_utc:17*60}}));
w.source.calendar.harvest={...rawPermit,approval_ref:'TEST_ONLY-D28-independent-preharvest-raw-source',devices:{kernel:reviewIds.harvest_kernel_id,phenology:reviewIds.harvest_phenology_id,access:reviewIds.harvest_access_id,weather:reviewIds.harvest_weather_id,equipment:reviewIds.harvest_equipment_id},
 kernel_support:{representative:true,direct_measurement:true,postharvest:false},phenology_support:{representative:true,direct_observation:true,postharvest:false},observations:harvestObservations};
w.nutrition={...referencePermit,schema:'geox.local-owner-ntop-synthetic-reference.v1',decision:'AUTHORIZE_N_TOP_SIMULATED_REFERENCE_ONLY',approval_ref:'TEST_ONLY-D28-independent-n-top-reference',source_approval_ref:w.source.calendar.n_top.approval_ref,world:{source_ref:'test:d28-n-top-historical-reference',site:{region:'NL',reference_applicability:'MAIZE_BROADCAST_REFERENCE_CONFIRMED'},sample_device_id:reviewIds.n_top_sample_id,fertilizer:{product_label:'TEST_ONLY 27% N',form:'MINERAL_SINGLE_N',n_mass_pct:27,p2o5_mass_pct:0,k2o_mass_pct:0,effective_n_fraction:1},credit_history:{basis:'BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA',complete:true,excludes_sampled_n:true,residual_n_kg_ha:0,other_committed_effective_n_kg_ha:0}}};
w.harvest={...referencePermit,schema:'geox.local-owner-harvest-reference.v1',decision:'AUTHORIZE_ISOLATED_PREHARVEST_REFERENCE_ONLY',approval_ref:'TEST_ONLY-D28-independent-preharvest-reference',source_approval_ref:w.source.calendar.harvest.approval_ref,
 world:{region:'NL',crop_code:'CORN',product_type:'GRAIN_MAIZE',source_manifest_sha256:NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_SHA256_V1,
  source_original_ref:null,source_content_sha256:null,rights_evidence_ref:null,rights_evidence_sha256:null}};
if(modeledNTop){
 // Independent machine model and phenotype/meteorological windows. All
 // are fixed before normal START; actual raw entry and expiry use UTC.
 // The ADR model selects reference quantity, never these resource caps.
 w.n_top_work_approval_ref='TEST_ONLY-D30-independent-bounded-n-top-work';
 const engineering_source_ref='TEST_ONLY-D30-independent-modeled-n-top-qualification-source';
 const limit={candidate_id:'TEST_ONLY_N_TOP_WORK',kind:'TOP_DRESSING_SIMULATION',quantity_unit:'KG_PRODUCT',engineering_source_ref,max_quantity:1000,currency:'EUR',max_cost:1000};
 w.work_limits.push(limit);
 w.n_top_modeled_work={...referencePermit,schema:'geox.local-owner-n-top-modeled-work.v1',decision:'AUTHORIZE_N_TOP_MODELED_WORK_ONLY',approval_ref:w.n_top_work_approval_ref,engineering_source_ref,
  source_version:'CBGV2026-DIRECT_MODEL_N_TOP_V1',source_pdf_sha256:'39fed62a2d9edeb8287e61aa8b4c8279f24eb3b245f363654e22742ea4dd68ec',source_rights:'ADVICE_REUSE_ALLOWED_WITH_ATTRIBUTION',
  source_approval_ref:w.source.calendar.n_top.approval_ref,science_approval_ref:w.nutrition.approval_ref,nmin_semantics:'DIRECT_MODELED_MINERAL_N_INVENTORY_NO3_N_PLUS_NH4_N_KG_N_HA',
  real_method_qualification:false,max_quantity:limit.max_quantity,max_cost:limit.max_cost,currency:limit.currency};
 Object.assign(w.source.calendar.n_top,{phenotype_hold_ms:420000,dwell_ms:480000});
 w.source.calendar.n_top.weather.window_duration_ms=480000;
 w.devices.n_top_application={approval_ref:'TEST_ONLY-D30-independent-applicator-throughput',throughput_kg_h:10000,duration_ms:240000};
 w.devices.fertilizer.max_age_ms=360000;
 owner.farm_name='TEST_ONLY D30 bounded modeled N_TOP season farm';
}
await writeFile(path,JSON.stringify(owner),{flag:'wx',mode:0o600});
console.log(JSON.stringify({event:modeledNTop?'D30_PRIVATE_SEASON_OWNER_FIXTURE_WRITTEN':'D28_PRIVATE_SEASON_OWNER_FIXTURE_WRITTEN',actual_approved_at:new Date(now).toISOString(),target_actual_hour:new Date(H).toISOString(),expires_at:owner.expires_at,production:false,physical_execution:false,simulated_world_only:true,modeled_calendar:true,independent_approval_count:modeledNTop?22:19,reference_only_reviews:!modeledNTop,modeled_n_top_only:modeledNTop,harvest_execution:false,harvest_mass:null}));
