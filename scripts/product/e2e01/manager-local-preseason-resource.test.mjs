import test from 'node:test';
import assert from 'node:assert/strict';
import {validManagerLocalPreseasonDeviceAdmissionV1} from './manager-local-simulated-devices.mjs';
import {readCurrentSimulatedStockCapabilityV1,SIMULATED_RESOURCE_READ_CAPABILITY_V1} from '../../../apps/server/src/services/manager_simulated_device_resource_reader_v1.ts';
import {lockDeviceTemplateForRegistrationV1} from '../../../apps/server/src/domain/device_templates/registered_device_template_v1.ts';
const now=Date.now(),until=now+600000,scope={tenant_id:'T',project_id:'P',group_id:'G'};
const stock=(initial_stock)=>({initial_stock,ready:true,unit_price:.23,currency:'EUR',duration_ms:30000,max_age_ms:120000});
const owner={mode:'TEST_ONLY',status:'ACTIVE',reference_only:false,isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,
 approval_ref:'TEST_ONLY-owner',expires_at:new Date(until).toISOString(),modeled_work:{purpose:'LIMITED_SIMULATED_PRESEASON_TEST_ONLY',max_model_water_m3:0,max_model_operations:0,preseason_work_approval_ref:'TEST_ONLY-approved',
 work_limits:[{candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:2000,max_cost:1000,currency:'EUR'},{candidate_id:'SOWING_REFERENCE',kind:'SOWING',quantity_unit:'SEEDS',max_quantity:200000,max_cost:2000,currency:'EUR'}],
 devices:{purpose:'FIELD_SIMULATED_PRESEASON_DEVICES_TEST_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-connect',installation_approval_ref:'TEST_ONLY-install',resource_approval_ref:'TEST_ONLY-stock',soil_probe_id:'TEST_ONLY-soil',seed_drill_id:'TEST_ONLY-seed',fertilizer_applicator_id:'TEST_ONLY-n',seed:stock(2500000),fertilizer:stock(10000)}}};
test('preseason source accepts only independent two stock contracts and zero water/operations',()=>{
 assert.equal(validManagerLocalPreseasonDeviceAdmissionV1(owner,now),true);
 for(const change of [x=>x.physical_execution=true,x=>x.modeled_work.max_model_operations=1,x=>x.modeled_work.max_model_water_m3=1,
  x=>x.modeled_work.preseason_work_approval_ref=x.approval_ref,x=>x.modeled_work.devices.seed.initial_stock=1.5,x=>x.modeled_work.devices.seed.duration_ms=130000,x=>x.modeled_work.work_limits.pop(),
  x=>x.modeled_work.devices.seed.scientific_dose=100,x=>x.modeled_work.devices.seed_drill_id=x.modeled_work.devices.soil_probe_id]){
  const copy=structuredClone(owner);change(copy);assert.equal(validManagerLocalPreseasonDeviceAdmissionV1(copy,now),false);
 }
});
test('stock templates cannot register real equipment; current exact resource skill determines unit without sensor capability',async()=>{
 const noDb={query(){throw Error('unexpected DB access');}};
 await assert.rejects(()=>lockDeviceTemplateForRegistrationV1(noDb,scope,'simulated_seed_drill','real'),/SIMULATED_RESOURCE_TEMPLATE_TEST_ONLY/);
 const t=await lockDeviceTemplateForRegistrationV1(noDb,scope,'simulated_seed_drill','simulator');assert.deepEqual(t.observation_metrics,[]);assert.equal(t.simulated_resource_role,'SEED_STOCK');
 const mk=(fact_id,payload)=>({fact_id,occurred_at:new Date(now-1000),record_json:{payload}});
 let role='SEED_STOCK',state='ACTIVE',second=false,template='simulated_seed_drill',mode='simulator';
 const db={async query(sql,values){
  if(sql.includes("device_registered_v1"))return {rows:[mk('reg',{device_mode:mode,device_template:template})]};
  if(sql.includes("skill_binding_v1"))return {rows:[mk('bind',{...scope,skill_id:'skill',version:'v1',status:state,category:'DEVICE',rollout_mode:'DIRECT',trigger_stage:'before_recommendation'}),...(second?[mk('conflict',{...scope,skill_id:'skill',version:'v1',status:'DISABLED',category:'DEVICE',rollout_mode:'DIRECT',trigger_stage:'before_recommendation'})]:[])]};
  if(sql.includes("skill_definition_v1"))return {rows:[mk('def',{...scope,skill_id:'skill',version:'v1',category:'DEVICE',status:'ACTIVE',enabled:true,scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',capabilities:[SIMULATED_RESOURCE_READ_CAPABILITY_V1],binding_conditions:{simulated_resource_read_v1:{adapter:'DEVICE_SIMULATOR_V1',role}}})]};
  throw Error(sql);
 }};
 const read=()=>readCurrentSimulatedStockCapabilityV1(db,scope,'D',now);
 let r=await read();assert.equal(r.role,'SEED_STOCK');assert.equal(r.metrics[0].unit,'seed');assert.equal(r.skill_refs[0].definition_fact_id,'def');
 role='N_STOCK';assert.equal(await read(),null);template='simulated_fertilizer_applicator';r=await read();assert.equal(r.metrics[0].unit,'kg');
 state='DISABLED';assert.equal(await read(),null);state='ACTIVE';second=true;assert.equal(await read(),null);second=false;
 mode='real';assert.equal(await read(),null);mode='simulator';template='flow_meter';assert.equal(await read(),null);
});
