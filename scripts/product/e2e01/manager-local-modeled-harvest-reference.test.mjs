import test from 'node:test';
import assert from 'node:assert/strict';
import {NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_SHA256_V1 as sourceDigest} from '../../../apps/server/src/services/manager_simulated_harvest_reference_v1.ts';
import {SIMULATED_PREHARVEST_RAW_ROLE_METRICS_V1 as roles} from '../../../apps/server/src/services/manager_simulated_harvest_raw_binding_v1.ts';
import {prepareManagerLocalModeledHarvestReferenceV1 as prepare} from './manager-local-modeled-harvest-reference.mjs';
const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'pr',program_fact_id:'pf'},actor_id='fdw_test';
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false,scientific_qualification:'NOT_ESTABLISHED'};
const devices={kernel:'meter',phenology:'camera',access:'access',weather:'weather',equipment:'combine'};
function setup(){
 let now=1000,grant=true,rawCurrent=true;
 const consent={scope,actor_id,approval_ref:'consent',owner_ref:'owner',season_work_approval_ref:'season',preseason_work_approval_ref:'preseason',created_at_ms:500,valid_until_ms:10000,...flags};
 const calendar={scope:Object.fromEntries(Object.entries(scope).filter(([k])=>k!=='program_fact_id')),program_fact_id:'pf',crop_code:'CORN',scenario_ref:'test-cal',start_day:'2027-04-01',end_day:'2027-10-01',...flags,bindings:Object.keys(roles).map(role=>({device_id:devices[role],source:'device_simulator_v1',max_age_ms:30000,modeled_day_metric:'scenario_modeled_day',calendar_sha256_metric:'scenario_calendar_sha256',observations:roles[role].map(([metric,unit])=>({metric,unit}))}))};
 const admission={scope,actor_id,schema:'geox.local-owner-harvest-reference.v1',decision:'AUTHORIZE_ISOLATED_PREHARVEST_REFERENCE_ONLY',status:'ACTIVE',approval_ref:'harvest-review',source_approval_ref:'harvest-raw',approved_at_ms:400,valid_until_ms:9000,...flags,world:{region:'NL',crop_code:'CORN',product_type:'GRAIN_MAIZE',source_manifest_sha256:sourceDigest,source_original_ref:null,source_content_sha256:null,rights_evidence_ref:null,rights_evidence_sha256:null}};
 const source={scope,approval_ref:'harvest-raw',approved_at_ms:400,valid_until_ms:9000,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,devices:{...devices},kernel_device_id:'meter',phenology_device_id:'camera',kernel_support:{representative:true,direct_measurement:true,postharvest:false},phenology_support:{representative:true,direct_observation:true,postharvest:false}};
 const program={source:'manager/field-program/v1',fact_id:'pf',payload:{...scope,crop_code:'CORN',targets:{yield_target_basis:{product_type:'GRAIN_MAIZE'}}}};
 const config={scope,consent,calendar,readAdmission:()=>admission,readHarvestSourceAdmission:()=>source,assertHarvestSourceAdmissionCurrent:()=>rawCurrent,readCurrentProgram:async()=>program,clock:()=>now,grantCurrent:()=>grant};
 return {config,admission,source,program,setNow:v=>now=v,setGrant:v=>grant=v,setCurrent:v=>rawCurrent=v};
}
process.env.MCFT_I1_TEST_ONLY='1';
test('current independently scoped modeled preharvest support does not substitute source originals or rights',async()=>{
 const f=setup(),a=prepare(f.config),r=await a.readReference();assert.equal(r.status,'HOLD');assert.equal(r.reason,'HARVEST_SOURCE_ORIGINAL_OR_RIGHTS_NOT_ESTABLISHED');assert.equal(r.scientific_qualification,'NOT_ESTABLISHED');assert.equal(r.action_authority,false);assert.equal('source' in r,false);assert.equal('support' in r,false);
 f.admission.world.source_content_sha256='a'.repeat(64);f.admission.world.rights_evidence_sha256='b'.repeat(64);
 assert.equal((await a.readReference()).reason,'HARVEST_UNVERIFIED_SOURCE_PROVENANCE_DENIED');
 a.close();assert.equal((await a.readReference()).reason,'HARVEST_REFERENCE_OWNER_ADMISSION_NOT_CURRENT');
});
test('expired/revoked, wrong actor/program/source, or duplicate/current support cannot reach source review',async()=>{
 for(const [mutate,why] of [
  [f=>f.setNow(9000),'HARVEST_REFERENCE_OWNER_ADMISSION_NOT_CURRENT'],
  [f=>f.setGrant(false),'HARVEST_REFERENCE_OWNER_ADMISSION_NOT_CURRENT'],
  [f=>f.admission.actor_id='other','HARVEST_REFERENCE_OWNER_ADMISSION_NOT_CURRENT'],
  [f=>f.admission.approval_ref=f.config.consent.owner_ref,'HARVEST_REFERENCE_OWNER_ADMISSION_NOT_CURRENT'],
  [f=>f.source.approval_ref='other','HARVEST_RAW_SUPPORT_ADMISSION_NOT_CURRENT'],
  [f=>f.source.scope={...scope,field_id:'other'},'HARVEST_RAW_SUPPORT_ADMISSION_NOT_CURRENT'],
  [f=>f.source.devices.access='weather','HARVEST_RAW_SUPPORT_ADMISSION_NOT_CURRENT'],
  [f=>f.source.kernel_support.representative=false,'HARVEST_RAW_SUPPORT_ADMISSION_NOT_CURRENT'],
  [f=>f.setCurrent(false),'HARVEST_RAW_SUPPORT_ADMISSION_NOT_CURRENT'],
  [f=>f.program.fact_id='other','HARVEST_CURRENT_PROGRAM_OR_PRODUCT_CHANGED']
 ]){const f=setup(),a=prepare(f.config);mutate(f);assert.equal((await a.readReference()).reason,why);}
 const f=setup();f.config.readCurrentProgram=async()=>{f.admission.status='REVOKED';return f.program;};assert.equal((await prepare(f.config).readReference()).reason,'HARVEST_REFERENCE_ADMISSION_CHANGED');
});
