import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,chmod,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readIsolatedManagerAdmissionV1} from './manager-local-isolated-infrastructure.mjs';
const now=Date.now(),until=now+600000;
const base={schema:'geox.manager.local-isolated-autonomy.v1',mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-owner',expires_at:new Date(until).toISOString(),max_runtime_ms:600000,farm_name:'TEST_ONLY independent modeled work',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,reference_only:true,simulated_weather:true};
const work={...base,reference_only:false,modeled_work:{purpose:'LIMITED_SIMULATED_IRRIGATION_TEST_ONLY',max_model_water_m3:10,max_model_operations:1,source:{approval_ref:'TEST_ONLY-source',device_id:'TEST_ONLY-soil',mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,valid_until_ms:until},science:{approval_ref:'TEST_ONLY-science',source_approval_ref:'TEST_ONLY-source',test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED',valid_until_ms:until},devices:{approval_ref:'TEST_ONLY-device',installation_approval_ref:'TEST_ONLY-install',resource_approval_ref:'TEST_ONLY-resource',work_approval_ref:'TEST_ONLY-work',soil_probe_id:'TEST_ONLY-soil'}}};
test('normal host only accepts separately approved limited simulated startup shape and preserves legacy zero-work mode',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'geox-modeled-admission-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const file=join(dir,'admission.json');const read=async(a,mode=0o600)=>{await writeFile(file,JSON.stringify(a));await chmod(file,mode);return readIsolatedManagerAdmissionV1(file,now);};
 assert.equal((await read(base)).a.reference_only,true);
 assert.equal((await read(work)).a.modeled_work.max_model_operations,1);
 // Syntactic startup acceptance is NOT source/custody, scientific or execution
 // qualification: actual specialized adapters still verify their nested inputs.
 for(const mutate of [
  a=>a.reference_only=true,a=>a.physical_execution=true,a=>a.production_hold=false,a=>a.external_sources_disabled=false,
  a=>a.modeled_work.max_model_operations=2,a=>a.modeled_work.max_model_water_m3=10001,
  a=>a.modeled_work.source.approval_ref=a.approval_ref,a=>a.modeled_work.science.source_approval_ref='TEST_ONLY-other',
  a=>a.modeled_work.science.actor_id='fdw_fake',a=>a.modeled_work.source.scope={field_id:'wrong'},
  a=>a.modeled_work.science.scientific_qualification='QUALIFIED',a=>a.modeled_work.source.physical_execution=true,
  a=>a.modeled_work.science.valid_until_ms=until+1,a=>a.modeled_work.devices.soil_probe_id='wrong',
 ]){const a=structuredClone(work);mutate(a);await assert.rejects(()=>read(a),/ISOLATED_/);}
 await assert.rejects(()=>read(work,0o644),/ISOLATED_OWNER_PRIVATE_ADMISSION_REQUIRED/);
});

test('multi-cycle mode needs the separate exact two-cycle approval and does not extend legacy authorizations',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'geox-multi-cycle-admission-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const file=join(dir,'admission.json'),end=now+2*3600000+600000;
 const a=structuredClone(work);a.expires_at=new Date(end).toISOString();a.max_runtime_ms=3*3600000;
 a.modeled_work.max_model_operations=2;a.modeled_work.multi_cycle_approval_ref='TEST_ONLY-multi-cycle';
 a.modeled_work.source.valid_until_ms=end;a.modeled_work.science.valid_until_ms=end;
 a.modeled_work.devices.efficiency_approval_ref='TEST_ONLY-efficiency';
 const read=async x=>{await writeFile(file,JSON.stringify(x));await chmod(file,0o600);return readIsolatedManagerAdmissionV1(file,now);};
 assert.equal((await read(a)).a.modeled_work.max_model_operations,2);
 for(const mutate of [
  x=>delete x.modeled_work.multi_cycle_approval_ref,x=>x.modeled_work.multi_cycle_approval_ref=x.approval_ref,
  x=>x.modeled_work.multi_cycle_approval_ref=x.modeled_work.devices.efficiency_approval_ref,
  x=>x.modeled_work.max_model_operations=1,x=>x.modeled_work.max_model_operations=3,
  x=>x.max_runtime_ms=3600000,x=>x.max_runtime_ms=3*3600000+1,
  x=>x.expires_at=new Date(now+3*3600000+1).toISOString(),
  x=>x.modeled_work.science.valid_until_ms=end+1,x=>delete x.modeled_work.devices.efficiency_approval_ref,
  x=>x.physical_execution=true,x=>x.modeled_work.source.scope={field_id:'other'}
 ]){const x=structuredClone(a);mutate(x);await assert.rejects(()=>read(x),/ISOLATED_/);}
 const legacy=structuredClone(work);legacy.expires_at=new Date(end).toISOString();legacy.max_runtime_ms=2*3600000;await assert.rejects(()=>read(legacy),/ISOLATED_/);
 const reference=structuredClone(base);reference.expires_at=new Date(end).toISOString();reference.max_runtime_ms=2*3600000;await assert.rejects(()=>read(reference),/ISOLATED_/);
});

test('separate preseason permission admits only bounded original base and sow work with zero irrigation',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'geox-preseason-admission-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const file=join(dir,'admission.json'),a=structuredClone(work),w=a.modeled_work;
 w.purpose='LIMITED_SIMULATED_PRESEASON_TEST_ONLY';w.preseason_work_approval_ref='TEST_ONLY-preseason-work';
 w.max_model_operations=0;w.max_model_water_m3=0;delete w.devices.work_approval_ref;
 w.work_limits=[{candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:1000,currency:'EUR',max_cost:5000},{candidate_id:'SOWING_REFERENCE',kind:'SOWING',quantity_unit:'SEEDS',max_quantity:250000,currency:'EUR',max_cost:5000}];
 const read=async x=>{await writeFile(file,JSON.stringify(x));await chmod(file,0o600);return readIsolatedManagerAdmissionV1(file,now);};
 assert.equal((await read(a)).a.modeled_work.max_model_operations,0);
 for(const mutate of [
  x=>delete x.modeled_work.preseason_work_approval_ref,x=>x.modeled_work.preseason_work_approval_ref=x.approval_ref,
  x=>x.modeled_work.preseason_work_approval_ref=x.modeled_work.devices.resource_approval_ref,x=>x.modeled_work.max_model_water_m3=1,x=>x.modeled_work.max_model_operations=1,
  x=>x.modeled_work.multi_cycle_approval_ref='TEST_ONLY-unrelated-multi',x=>x.modeled_work.work_limits.pop(),
  x=>x.modeled_work.work_limits[0].kind='TOP_DRESSING_SIMULATION',x=>x.modeled_work.work_limits[0].quantity_unit='SEEDS',
  x=>x.modeled_work.work_limits[0].engineering_source_ref='TEST_ONLY-engineering',
  x=>x.modeled_work.work_limits[1].candidate_id='N_BASE_REFERENCE',x=>x.modeled_work.work_limits[1].max_quantity=0.5,
  x=>x.max_runtime_ms=2*3600000,x=>x.modeled_work.science.scientific_qualification='QUALIFIED',x=>x.physical_execution=true
 ]){const x=structuredClone(a);mutate(x);await assert.rejects(()=>read(x),/ISOLATED_/);}
});

test('combined season uses the same bounded consent, exact independent calendar/source approvals, no predated sowing or added authority',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'geox-season-admission-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const file=join(dir,'admission.json'),a=structuredClone(work),old=a.modeled_work,end=now+2*3600000+600000;
 a.expires_at=new Date(end).toISOString();a.max_runtime_ms=3*3600000;
 const f=(s)=>({...s,valid_until_ms:end});
 a.modeled_work={purpose:'LIMITED_SIMULATED_SEASON_TEST_ONLY',season_work_approval_ref:'TEST_ONLY-season-work',preseason_work_approval_ref:'TEST_ONLY-preseason-work',max_model_water_m3:10,max_model_operations:1,
 work_limits:[{candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:1000,currency:'EUR',max_cost:5000},{candidate_id:'SOWING_REFERENCE',kind:'SOWING',quantity_unit:'SEEDS',max_quantity:250000,currency:'EUR',max_cost:5000}],
 source:{preseason:f(old.source),rootzone:{...f(old.source),approval_ref:'TEST_ONLY-rootzone-source',device_id:'TEST_ONLY-rootzone'},calendar:{approval_ref:'TEST_ONLY-calendar',weather_device_id:'TEST_ONLY-station',valid_until_ms:end,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false}},
 science:{preseason:f(old.science),season:{...f(old.science),approval_ref:'TEST_ONLY-season-science',source_approval_ref:'TEST_ONLY-rootzone-source',world:{calendar_semantics:'SIMULATED_LOGICAL_CALENDAR_NOT_WALL_CLOCK'}}},
 devices:{...old.devices,purpose:'FIELD_SIMULATED_SEASON_DEVICES_TEST_ONLY',efficiency_approval_ref:'TEST_ONLY-efficiency',rootzone_probe_id:'TEST_ONLY-rootzone',weather_station_id:'TEST_ONLY-station',seed_drill_id:'TEST_ONLY-drill',fertilizer_applicator_id:'TEST_ONLY-fertilizer',reservoir_id:'TEST_ONLY-reservoir'}};
 const read=async x=>{await writeFile(file,JSON.stringify(x));await chmod(file,0o600);return readIsolatedManagerAdmissionV1(file,now);};
 assert.equal((await read(a)).a.modeled_work.max_model_operations,1);
 for(const mutate of [
 x=>delete x.modeled_work.season_work_approval_ref,x=>x.modeled_work.season_work_approval_ref=x.modeled_work.preseason_work_approval_ref,
 x=>x.modeled_work.season_work_approval_ref=x.modeled_work.source.calendar.approval_ref,x=>x.modeled_work.max_model_operations=2,x=>x.modeled_work.max_model_water_m3=0,
 x=>x.modeled_work.work_limits.pop(),x=>x.modeled_work.work_limits[0].kind='TOP_DRESSING_SIMULATION',x=>x.modeled_work.source.calendar.scope={field_id:'foreign'},
 x=>x.modeled_work.science.season.actor_id='fake',x=>x.modeled_work.science.season.world.sowing_date='2026-10-08',x=>x.modeled_work.science.season.world.calendar_semantics='ACTUAL',
 x=>x.modeled_work.source.rootzone.device_id=x.modeled_work.devices.soil_probe_id,x=>x.modeled_work.devices.weather_station_id=x.modeled_work.devices.rootzone_probe_id,
 x=>x.modeled_work.source.calendar.physical_execution=true,x=>x.modeled_work.source.calendar.valid_until_ms=end+1,x=>x.modeled_work.science.season.scientific_qualification='QUALIFIED',x=>x.modeled_work.harvest_observation_limit=1,
 x=>x.max_runtime_ms=3600000,x=>x.max_runtime_ms=3*3600000+1,x=>x.physical_execution=true]){const v=structuredClone(a);mutate(v);await assert.rejects(()=>read(v),/ISOLATED_/);}
});

test('independent reference source permits cannot widen the combined season work grant and remain valid after scheduled wall resume',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'geox-season-reference-admission-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const file=join(dir,'admission.json'),a=structuredClone(work),old=a.modeled_work,end=now+2*3600000+600000;
 a.expires_at=new Date(end).toISOString();a.max_runtime_ms=3*3600000;
 const f=(s)=>({...s,valid_until_ms:end});
 a.modeled_work={purpose:'LIMITED_SIMULATED_SEASON_TEST_ONLY',season_work_approval_ref:'TEST_ONLY-season-work',preseason_work_approval_ref:'TEST_ONLY-preseason-work',max_model_water_m3:10,max_model_operations:1,
 work_limits:[{candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:1000,currency:'EUR',max_cost:5000},{candidate_id:'SOWING_REFERENCE',kind:'SOWING',quantity_unit:'SEEDS',max_quantity:250000,currency:'EUR',max_cost:5000}],
 source:{preseason:f(old.source),rootzone:{...f(old.source),approval_ref:'TEST_ONLY-rootzone-source',device_id:'TEST_ONLY-rootzone'},calendar:{approval_ref:'TEST_ONLY-calendar',weather_device_id:'TEST_ONLY-station',valid_until_ms:end,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false}},
 science:{preseason:f(old.science),season:{...f(old.science),approval_ref:'TEST_ONLY-season-science',source_approval_ref:'TEST_ONLY-rootzone-source',world:{calendar_semantics:'SIMULATED_LOGICAL_CALENDAR_NOT_WALL_CLOCK'}}},
 devices:{...old.devices,purpose:'FIELD_SIMULATED_SEASON_DEVICES_TEST_ONLY',efficiency_approval_ref:'TEST_ONLY-efficiency',rootzone_probe_id:'TEST_ONLY-rootzone',weather_station_id:'TEST_ONLY-station',seed_drill_id:'TEST_ONLY-drill',fertilizer_applicator_id:'TEST_ONLY-fertilizer',reservoir_id:'TEST_ONLY-reservoir'}};
 const w=a.modeled_work,d=w.devices,raw={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,approved_at_ms:now,valid_until_ms:end};
 const ref={status:'ACTIVE',approved_at_ms:now,valid_until_ms:end,test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED'};
 d.review_sources={approval_ref:'TEST_ONLY-review-devices',n_top_stage_id:'TEST_ONLY-review-stage',n_top_sample_id:'TEST_ONLY-review-sample',n_top_access_id:'TEST_ONLY-review-access',n_top_weather_id:'TEST_ONLY-review-weather',harvest_kernel_id:'TEST_ONLY-review-kernel',harvest_phenology_id:'TEST_ONLY-review-phenology',harvest_access_id:'TEST_ONLY-review-h-access',harvest_weather_id:'TEST_ONLY-review-h-weather',harvest_equipment_id:'TEST_ONLY-review-equipment'};
 const v=d.review_sources;
 d.n_top_replenishment={approval_ref:'TEST_ONLY-delivery',source_ref:'TEST_ONLY-independent-logistics',delivery_kg:1000,modeled_day_offset:12,delay_ms:20000};
 w.source.calendar.daily_extrema=Array.from({length:92},()=>({min_temp_f:60,max_temp_f:76}));
 w.source.calendar.wall_schedule={pause_after_day_offset:80,resume_at_ms:now+600000};
 w.source.calendar.n_top={...raw,approval_ref:'TEST_ONLY-raw-ntop',devices:{stage:v.n_top_stage_id,sample:v.n_top_sample_id,access:v.n_top_access_id,weather:v.n_top_weather_id}};
 w.source.calendar.harvest={...raw,approval_ref:'TEST_ONLY-raw-harvest',devices:{kernel:v.harvest_kernel_id,phenology:v.harvest_phenology_id,access:v.harvest_access_id,weather:v.harvest_weather_id,equipment:v.harvest_equipment_id}};
 w.nutrition={...ref,approval_ref:'TEST_ONLY-ref-ntop',source_approval_ref:'TEST_ONLY-raw-ntop'};
 w.harvest={...ref,approval_ref:'TEST_ONLY-ref-harvest',source_approval_ref:'TEST_ONLY-raw-harvest'};
 const read=async(x,at=now)=>{await writeFile(file,JSON.stringify(x));await chmod(file,0o600);return readIsolatedManagerAdmissionV1(file,at);};
 assert.equal((await read(a)).a.modeled_work.max_model_operations,1);
 const resumed=await read(a,now+600001);assert.equal(resumed.a.modeled_work.source.calendar.wall_schedule.resume_at_ms,now+600000);
 for(const mutate of [
 x=>delete x.modeled_work.harvest,x=>delete x.modeled_work.nutrition,x=>x.modeled_work.harvest.approval_ref=x.modeled_work.nutrition.approval_ref,
 x=>x.modeled_work.harvest.source_approval_ref=x.modeled_work.nutrition.source_approval_ref,x=>x.modeled_work.harvest.scientific_qualification='QUALIFIED',
 x=>x.modeled_work.harvest.action_authority=true,x=>x.modeled_work.nutrition.scope={field_id:'other'},x=>x.modeled_work.source.calendar.n_top.physical_execution=true,
 x=>x.modeled_work.source.calendar.harvest.devices.equipment=x.modeled_work.devices.review_sources.harvest_weather_id,
 x=>x.modeled_work.devices.review_sources.harvest_kernel_id=x.modeled_work.devices.soil_probe_id,x=>x.modeled_work.devices.n_top_replenishment.approval_ref=x.modeled_work.devices.resource_approval_ref,
 x=>x.modeled_work.devices.n_top_replenishment.delivery_kg=-1,x=>x.modeled_work.source.calendar.wall_schedule.resume_at_ms=now-1,x=>x.modeled_work.source.calendar.wall_schedule.resume_at_ms=end+1,
 x=>x.modeled_work.work_limits.push({...x.modeled_work.work_limits[0],candidate_id:'N_TOP_REFERENCE'}),x=>x.modeled_work.harvest_observation_limit=1
 ]){const x=structuredClone(a);mutate(x);await assert.rejects(()=>read(x),/ISOLATED_/);}
 // The old independent reference lane remains exactly two work limits.
 // D30 requires new owner-selected caps and live independent model source,
 // never a manager/injected scope or reused D28 permit.
 const m=structuredClone(a),mw=m.modeled_work;
 mw.n_top_work_approval_ref='TEST_ONLY-model-ntop-work';
 const limit={candidate_id:'TEST_ONLY_N_TOP_WORK',kind:'TOP_DRESSING_SIMULATION',quantity_unit:'KG_PRODUCT',engineering_source_ref:'TEST_ONLY-model-ntop-source',max_quantity:1000,max_cost:1000,currency:'EUR'};
 mw.work_limits.push(limit);
 mw.n_top_modeled_work={...ref,schema:'geox.local-owner-n-top-modeled-work.v1',decision:'AUTHORIZE_N_TOP_MODELED_WORK_ONLY',approval_ref:mw.n_top_work_approval_ref,engineering_source_ref:limit.engineering_source_ref,source_version:'CBGV2026-DIRECT_MODEL_N_TOP_V1',source_pdf_sha256:'a'.repeat(64),source_rights:'ADVICE_REUSE_ALLOWED_WITH_ATTRIBUTION',source_approval_ref:mw.source.calendar.n_top.approval_ref,science_approval_ref:mw.nutrition.approval_ref,nmin_semantics:'DIRECT_MODELED_MINERAL_N_INVENTORY_NO3_N_PLUS_NH4_N_KG_N_HA',real_method_qualification:false,max_quantity:limit.max_quantity,max_cost:limit.max_cost,currency:limit.currency};
 mw.devices.fertilizer={max_age_ms:360000};
 mw.devices.n_top_application={approval_ref:'TEST_ONLY-independent-applicator-window',throughput_kg_h:10000,duration_ms:240000};
 mw.source.calendar.n_top.phenotype_hold_ms=420000;mw.source.calendar.n_top.dwell_ms=480000;
 assert.equal((await read(m)).a.modeled_work.work_limits.length,3);
 for(const mutate of [
  w=>delete w.n_top_work_approval_ref,w=>delete w.n_top_modeled_work,w=>delete w.devices.n_top_application,w=>delete w.source.calendar.n_top.phenotype_hold_ms,
  w=>w.n_top_modeled_work.scope={field_id:'fake'},w=>w.n_top_modeled_work.actor_id='manager',w=>w.n_top_modeled_work.consent_approval_ref='trial-other',
  w=>w.n_top_modeled_work.approval_ref=w.nutrition.approval_ref,w=>w.n_top_work_approval_ref=w.season_work_approval_ref,
  w=>w.n_top_modeled_work.source_approval_ref=w.source.calendar.harvest.approval_ref,w=>w.n_top_modeled_work.science_approval_ref=w.harvest.approval_ref,
  w=>w.n_top_modeled_work.real_method_qualification=true,w=>w.n_top_modeled_work.scientific_qualification='QUALIFIED',
  w=>w.n_top_modeled_work.action_authority=true,w=>w.n_top_modeled_work.physical_execution=true,w=>w.n_top_modeled_work.valid_until_ms=end+1,
  w=>w.n_top_modeled_work.engineering_source_ref=w.n_top_work_approval_ref,w=>w.devices.n_top_application.approval_ref=w.n_top_work_approval_ref,
  w=>w.devices.n_top_application.throughput_kg_h=0,w=>w.devices.n_top_application.duration_ms=w.devices.fertilizer.max_age_ms,
  w=>w.source.calendar.n_top.phenotype_hold_ms=w.source.calendar.n_top.dwell_ms+1,
  w=>w.work_limits[2].max_quantity+=1,w=>w.work_limits[2].candidate_id='N_TOP_REFERENCE',w=>w.work_limits[2].kind='HARVEST_SIMULATION',
  w=>w.work_limits.push({...w.work_limits[2]}),w=>w.max_model_operations=2,w=>w.harvest_observation_limit=1
 ]){const x=structuredClone(m);mutate(x.modeled_work);await assert.rejects(()=>read(x),/ISOLATED_/);}

});

test('independent generic model cap admits any bounded operation count without a fixture purpose or prebound scientific source',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'geox-generic-model-admission-'));t.after(()=>rm(dir,{recursive:true,force:true}));const file=join(dir,'admission.json');
 const a=structuredClone(work);a.expires_at=new Date(now+6*3600000).toISOString();a.max_runtime_ms=5*3600000;a.simulated_weather=false;
 a.modeled_work={generic_model_approval_ref:'TEST_ONLY-independent-generic-work',generic_model_allowed_kinds:['IRRIGATION'],generic_model_max_cost:500,generic_model_currency:'EUR',max_model_water_m3:90,max_model_operations:7};
 const read=async x=>{await writeFile(file,JSON.stringify(x));await chmod(file,0o600);return readIsolatedManagerAdmissionV1(file,now);};
 assert.equal((await read(a)).a.modeled_work.max_model_operations,7);
 for(const mutate of [
  x=>x.modeled_work.purpose='LIMITED_SIMULATED_IRRIGATION_TEST_ONLY',x=>delete x.modeled_work.generic_model_approval_ref,x=>x.modeled_work.generic_model_approval_ref=x.approval_ref,
  x=>x.modeled_work.generic_model_allowed_kinds=['IRRIGATION','HARVEST'],x=>x.modeled_work.generic_model_max_cost=-1,x=>x.modeled_work.generic_model_currency='USD',
  x=>x.modeled_work.max_model_operations=33,x=>x.modeled_work.max_model_operations=0,x=>x.modeled_work.max_model_water_m3=0,x=>x.modeled_work.multi_cycle_approval_ref='TEST_ONLY-legacy-two',
  x=>x.modeled_work.crop_code='CORN',x=>x.modeled_work.program_fact_id='preseeded',x=>x.modeled_work.scenario_calendar={},
  x=>x.modeled_work.science={source_approval_ref:'missing-source'},x=>x.modeled_work.source={scope:{field_id:'foreign'}},x=>x.modeled_work.devices={approval_ref:x.approval_ref},
  x=>x.continuous_reference=true,x=>x.reference_only=true,x=>x.physical_execution=true,x=>x.max_runtime_ms=24*3600000+1
 ]){const x=structuredClone(a);mutate(x);await assert.rejects(()=>read(x),/ISOLATED_/);}
});


test('generic harvest cap is independent and cannot admit irrigation, opaque source input or a calendar',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'geox-generic-harvest-admission-'));t.after(()=>rm(dir,{recursive:true,force:true}));const file=join(dir,'admission.json');
 const a=structuredClone(work);a.expires_at=new Date(now+3600000).toISOString();a.max_runtime_ms=1800000;a.simulated_weather=false;
 a.modeled_work={generic_harvest_approval_ref:'TEST_ONLY-harvest-work',generic_harvest_observation_approval_ref:'TEST_ONLY-harvest-observation',generic_harvest_world_ref:'TEST_ONLY-harvest-world',generic_harvest_max_operations:2,generic_harvest_max_total_kg:2000,generic_harvest_cost_semantics:'UNKNOWN_TEST_ONLY_NO_FINANCIAL_AUTHORITY',harvest_observation_limit:2,harvest_crop_code:'CORN',max_model_water_m3:0,max_model_operations:0};
 const read=async x=>{await writeFile(file,JSON.stringify(x));await chmod(file,0o600);return readIsolatedManagerAdmissionV1(file,now);};
 assert.deepEqual((await read(a)).a.modeled_work,a.modeled_work);
 for(const mutate of [
  x=>x.modeled_work.generic_harvest_approval_ref=x.approval_ref,x=>x.modeled_work.generic_harvest_observation_approval_ref=x.modeled_work.generic_harvest_approval_ref,
  x=>delete x.modeled_work.generic_harvest_world_ref,x=>x.modeled_work.generic_harvest_max_operations=3,x=>x.modeled_work.generic_harvest_max_total_kg=0,
  x=>x.modeled_work.generic_harvest_cost_semantics='ACTUAL_COST',x=>x.modeled_work.harvest_crop_code='',x=>x.modeled_work.max_model_water_m3=100,x=>x.modeled_work.max_model_operations=1,
  x=>x.modeled_work.generic_model_approval_ref='TEST_ONLY-irrigation',x=>x.modeled_work.generic_model_allowed_kinds=['IRRIGATION'],x=>x.modeled_work.purpose='LIMITED_SIMULATED_IRRIGATION_TEST_ONLY',
  x=>x.modeled_work.source={scope:{field_id:'other'},actual_grain_kg:100},x=>x.modeled_work.harvest_provider={runDevice:'untrusted'},x=>x.modeled_work.scenario_calendar={},x=>x.modeled_work.work_limits=[],
  x=>x.reference_only=true,x=>x.continuous_reference=true,x=>x.simulated_weather=true,x=>x.physical_execution=true,x=>x.max_runtime_ms=3600001
 ]){const x=structuredClone(a);mutate(x);await assert.rejects(()=>read(x),/ISOLATED_/);}
});
