// Dedicated TEST_ONLY model-world/preseason fixture permit. No manager,
// source or equipment is treated as real; never imported by product code.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const [approval,path,...extra]=process.argv.slice(2);
assert.equal(approval,'--explicit-owner-approved-TEST_ONLY-preseason');assert(path&&!extra.length);
const now=Date.now(),expiry=now+20*60000,sourceRef='TEST_ONLY-D26-seedbed-source',probe='TEST_ONLY-D26-seedbed-probe',seed='TEST_ONLY-D26-seed-drill',fert='TEST_ONLY-D26-fertilizer-applicator';
const owner={schema:'geox.manager.local-isolated-autonomy.v1',mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-D26-owner',expires_at:new Date(expiry).toISOString(),max_runtime_ms:10*60000,farm_name:'TEST_ONLY D26 preseason farm',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,reference_only:false,simulated_weather:true,
 modeled_work:{purpose:'LIMITED_SIMULATED_PRESEASON_TEST_ONLY',preseason_work_approval_ref:'TEST_ONLY-D26-bounded-preseason-work',max_model_water_m3:0,max_model_operations:0,
  // Independent caps, not quantities or scientific timing. Existing science
  // and live resources choose any actual model work, or HOLD.
  work_limits:[{candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:10000,currency:'EUR',max_cost:20000},{candidate_id:'SOWING_REFERENCE',kind:'SOWING',quantity_unit:'SEEDS',max_quantity:2500000,currency:'EUR',max_cost:50000}],
  source:{approval_ref:sourceRef,installation_ref:'TEST_ONLY-D26-independent-seed-depth-install',device_id:probe,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,valid_until_ms:expiry,depth_cm:3.5,
   samples:[{offset_ms:0,value_c:8},{offset_ms:500,value_c:9},{offset_ms:20000,value_c:12}],
   forecast:{source_ref:'test:d26-independent-seedbed-forecast',soil_temperature_c:13,previous_soil_temperature_c:12,no_frost_risk:true,no_rain_access_risk:true,window_duration_ms:120000},
   field_conditions:{source_ref:'test:d26-independent-field-condition',sowing_observed:'NOT_SOWN',seedbed_fine:true,trafficable:true,moist_seed_zone:true}},
  science:{schema:'geox.local-owner-preseason-synthetic-science.v1',decision:'AUTHORIZE_PRESEASON_SIMULATED_SCIENCE_REFERENCE_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-D26-preseason-science',source_approval_ref:sourceRef,approved_at_ms:now,valid_until_ms:expiry,test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED',
   world:{source_ref:'test:d26-independent-historical-preseason-reference',region:'NL',texture:'HEAVY_CLAY_LOAM',seed_depth_cm:3.5,prior_slurry_m3_ha_year:50,nmin_kg_n_ha:40,depth_top_cm:0,depth_bottom_cm:30,residual_n_kg_ha:10,other_committed_effective_n_kg_ha:20,product_label:'TEST_ONLY 27% N',form:'MINERAL_SINGLE_N',n_mass_pct:27,p2o5_mass_pct:0,k2o_mass_pct:0,effective_n_fraction:1}},
  devices:{purpose:'FIELD_SIMULATED_PRESEASON_DEVICES_TEST_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-D26-device-connection',installation_approval_ref:'TEST_ONLY-D26-device-install',resource_approval_ref:'TEST_ONLY-D26-synthetic-stock',soil_probe_id:probe,seed_drill_id:seed,fertilizer_applicator_id:fert,
   seed:{initial_stock:2500000,ready:true,unit_price:0.01,currency:'EUR',duration_ms:30000,max_age_ms:120000},fertilizer:{initial_stock:10000,ready:true,unit_price:0.23,currency:'EUR',duration_ms:30000,max_age_ms:120000}}
 }};
await writeFile(path,JSON.stringify(owner,null,2),{flag:'wx',mode:0o600});
console.log(JSON.stringify({event:'D26_PRIVATE_PRESEASON_OWNER_FIXTURE_WRITTEN',actual_approved_at:new Date(now).toISOString(),expires_at:owner.expires_at,production:false,physical_execution:false,independent_approval_count:7,irrigation_operations:0}));
