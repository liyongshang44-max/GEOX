import test from 'node:test';
import assert from 'node:assert/strict';
import {validManagerLocalSeasonDeviceAdmissionV1,validManagerLocalPreseasonDeviceAdmissionV1,validManagerLocalSimulatedDeviceAdmissionV1} from './manager-local-simulated-devices.mjs';
const now=Date.now(),until=now+2.2*3600000;
const stock=initial_stock=>({initial_stock,ready:true,unit_price:.23,currency:'EUR',duration_ms:30000,max_age_ms:120000});
const devices={purpose:'FIELD_SIMULATED_SEASON_DEVICES_TEST_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-connect',installation_approval_ref:'TEST_ONLY-install',resource_approval_ref:'TEST_ONLY-resource',soil_probe_id:'TEST_ONLY-seedbed',rootzone_probe_id:'TEST_ONLY-root',weather_station_id:'TEST_ONLY-station',seed_drill_id:'TEST_ONLY-seed',fertilizer_applicator_id:'TEST_ONLY-fert',reservoir_id:'TEST_ONLY-tank',work_approval_ref:'TEST_ONLY-water-work',reservoir_capacity_m3:1200,initial_water_m3:1000,pump_flow_m3_h:2000,pump_ready:true,facility_ref:'TEST_ONLY-facility',valve_id:'TEST_ONLY-valve',max_area_m2:10000,max_depth_mm:10,efficiency:.8,water_price_currency:'EUR',water_price_per_m3:.23,price_ref:'TEST_ONLY-price',max_age_ms:120000,efficiency_approval_ref:'TEST_ONLY-efficiency',efficiency_source_ref:'TEST_ONLY-efficiency-source',efficiency_issued_at:new Date(now-100).toISOString(),efficiency_valid_until:new Date(until).toISOString(),seed:stock(2500000),fertilizer:stock(10000)};
const owner={mode:'TEST_ONLY',status:'ACTIVE',reference_only:false,isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,approval_ref:'TEST_ONLY-owner',expires_at:new Date(until).toISOString(),
 modeled_work:{purpose:'LIMITED_SIMULATED_SEASON_TEST_ONLY',season_work_approval_ref:'TEST_ONLY-season',preseason_work_approval_ref:'TEST_ONLY-preseason',max_model_water_m3:100,max_model_operations:1,
 work_limits:[{candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:10000,currency:'EUR',max_cost:3000},{candidate_id:'SOWING_REFERENCE',kind:'SOWING',quantity_unit:'SEEDS',max_quantity:2500000,currency:'EUR',max_cost:1000000}],
 source:{preseason:{approval_ref:'TEST_ONLY-seedbed-source',device_id:devices.soil_probe_id},rootzone:{approval_ref:'TEST_ONLY-root-source',device_id:devices.rootzone_probe_id,zone_id:'TEST_ONLY-zone'},calendar:{approval_ref:'TEST_ONLY-calendar',weather_device_id:devices.weather_station_id}},
 science:{preseason:{approval_ref:'TEST_ONLY-preseason-science',source_approval_ref:'TEST_ONLY-seedbed-source'},season:{approval_ref:'TEST_ONLY-season-science',source_approval_ref:'TEST_ONLY-root-source'}},devices}};
test('combined season source requires six distinct physical-model identities and separate exact work/stock/source approvals',()=>{
 assert.equal(validManagerLocalSeasonDeviceAdmissionV1(owner,now),true);
 assert.equal(validManagerLocalPreseasonDeviceAdmissionV1(owner,now),false);
 assert.equal(validManagerLocalSimulatedDeviceAdmissionV1(owner,now),false);
 for(const change of [
  x=>x.modeled_work.devices.rootzone_probe_id=x.modeled_work.devices.soil_probe_id,
  x=>x.modeled_work.source.rootzone.device_id=x.modeled_work.devices.soil_probe_id,
  x=>x.modeled_work.science.season.source_approval_ref=x.modeled_work.source.preseason.approval_ref,
  x=>x.modeled_work.season_work_approval_ref=x.modeled_work.preseason_work_approval_ref,
  x=>x.modeled_work.season_work_approval_ref=x.modeled_work.source.calendar.approval_ref,
  x=>x.modeled_work.max_model_operations=2,x=>x.modeled_work.max_model_water_m3=0,
  x=>x.modeled_work.devices.seed.initial_stock=1.5,x=>x.modeled_work.devices.initial_water_m3=1300,
  x=>x.modeled_work.work_limits.pop(),x=>x.modeled_work.devices.prescribed_water_mm=2,
  x=>x.modeled_work.devices.efficiency_approval_ref=x.modeled_work.devices.work_approval_ref,
  x=>x.physical_execution=true,
 ]){const v=structuredClone(owner);change(v);assert.equal(validManagerLocalSeasonDeviceAdmissionV1(v,now),false);}
});

test('D30 opt-in independently scoped applicator throughput/duration and exact third work limit; D28 remains reference only',()=>{
 const v=structuredClone(owner),w=v.modeled_work,d=w.devices;
 w.n_top_work_approval_ref='TEST_ONLY-top-work';
 w.work_limits.push({candidate_id:'TEST_ONLY_N_TOP_WORK',kind:'TOP_DRESSING_SIMULATION',quantity_unit:'KG_PRODUCT',engineering_source_ref:'TEST_ONLY-top-model-contract',max_quantity:200,currency:'EUR',max_cost:100});
 d.fertilizer.max_age_ms=360000;
 d.n_top_application={approval_ref:'TEST_ONLY-top-applicator-capability',throughput_kg_h:10000,duration_ms:240000};
 const jobs=['n_top_stage_id','n_top_sample_id','n_top_access_id','n_top_weather_id','harvest_kernel_id','harvest_phenology_id','harvest_access_id','harvest_weather_id','harvest_equipment_id'];
 d.review_sources={approval_ref:'TEST_ONLY-review-devices',...Object.fromEntries(jobs.map(x=>[x,'TEST_ONLY-'+x]))};
 d.n_top_replenishment={approval_ref:'TEST_ONLY-replenishment',source_ref:'TEST_ONLY-delivery',delivery_kg:1000,modeled_day_offset:12,delay_ms:20000};
 w.source.calendar.n_top={approval_ref:'TEST_ONLY-top-source'};w.source.calendar.harvest={approval_ref:'TEST_ONLY-harvest-source'};
 w.nutrition={approval_ref:'TEST_ONLY-top-reference'};w.harvest={approval_ref:'TEST_ONLY-harvest-reference'};
 assert.equal(validManagerLocalSeasonDeviceAdmissionV1(v,now),true);
 for(const change of [
  x=>delete x.modeled_work.n_top_work_approval_ref,x=>delete x.modeled_work.devices.n_top_application,
  x=>x.modeled_work.devices.n_top_application.approval_ref=x.modeled_work.n_top_work_approval_ref,
  x=>x.modeled_work.devices.n_top_application.duration_ms=x.modeled_work.devices.fertilizer.max_age_ms,
  x=>x.modeled_work.devices.n_top_application.throughput_kg_h=0,x=>x.modeled_work.work_limits[2].engineering_source_ref=x.modeled_work.devices.resource_approval_ref,
  x=>x.modeled_work.work_limits[2].kind='HARVEST_SIMULATION',x=>delete x.modeled_work.devices.n_top_replenishment,
 ]){const bad=structuredClone(v);change(bad);assert.equal(validManagerLocalSeasonDeviceAdmissionV1(bad,now),false);}
});
