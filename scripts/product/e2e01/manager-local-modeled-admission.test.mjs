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
