// Independent TEST_ONLY physical-world connection. Native onboarding writes
// the actual registration, credential and built-in template Skill facts;
// no initial binding, manager-specific protocol or capability is fabricated.
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {registerDevicesV1PrimaryRoutes} from '../src/routes/devices_v1.ts';
import {projectSkillRegistryReadV1} from '../src/projections/skill_registry_read_v1.ts';
import {ingestTelemetryV1} from '../src/services/telemetry_ingest_service_v1.ts';
import {appendSkillDefinitionFact} from '../src/domain/skill_registry/facts.ts';
import {readFile} from 'node:fs/promises';

export async function createManagerSimulatedDeviceConnectionFixtureV1({db,pool,profile,subject,expires,approvedDevices,batchRoles,installationActor='TEST_ONLY-synthetic-device-admin',installationApprovalRef='TEST_ONLY-synthetic-device-admin',connectionApprovalRef='TEST_ONLY-first-device-connection'}){
 const scope=profile.scope,field=profile.field_id;
 // Only the independent synthetic device installer chooses existing
 // templates. The ordinary manager sees approved identities, not parameters.
 const devices=approvedDevices??[{device_id:'TEST_ONLY-new-ambient-node',display_name:'TEST_ONLY 新接入气象传感器',device_template:'ambient_node'}];
 assert(Array.isArray(devices)&&devices.length>0&&devices.length<=32&&new Set(devices.map(d=>d.device_id)).size===devices.length);
 const {device_id,display_name}=devices[0];
 assert(scope&&field&&subject&&Date.parse(expires)>Date.now());
 await db.exec(`CREATE TABLE IF NOT EXISTS public.device_index_v1(tenant_id text NOT NULL,device_id text NOT NULL,display_name text NOT NULL,device_mode text NOT NULL,created_ts_ms bigint NOT NULL,last_credential_id text,last_credential_status text,PRIMARY KEY(tenant_id,device_id));
 CREATE TABLE IF NOT EXISTS public.device_credential_index_v1(tenant_id text NOT NULL,device_id text NOT NULL,credential_id text NOT NULL,credential_hash text NOT NULL,status text NOT NULL,issued_ts_ms bigint NOT NULL,revoked_ts_ms bigint,PRIMARY KEY(tenant_id,device_id,credential_id));
 CREATE TABLE IF NOT EXISTS public.device_binding_index_v1(tenant_id text NOT NULL,field_id text NOT NULL,device_id text NOT NULL,bound_ts_ms bigint NOT NULL,PRIMARY KEY(tenant_id,device_id));
 CREATE TABLE IF NOT EXISTS public.device_capability(tenant_id text NOT NULL,device_id text NOT NULL,capabilities jsonb,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id));
 CREATE TABLE IF NOT EXISTS public.device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id));`);
 await db.exec(await readFile(new URL('../db/migrations/2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../db/migrations/2026_04_30_security_audit_event_v1.sql',import.meta.url),'utf8'));
 await projectSkillRegistryReadV1(pool,scope);
 if(batchRoles)await appendSkillDefinitionFact(pool,{...scope,skill_id:'sensor_quality_inference_v1',version:'v1',display_name:'TEST_ONLY existing quality Skill',category:'OBSERVABILITY',status:'ACTIVE',scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',input_schema_digest:'a'.repeat(64),output_schema_digest:'b'.repeat(64),enabled:true,capabilities:['sensor_quality_inference_v1']});
 const adminApp=Fastify(),previous=process.env.GEOX_TOKENS_JSON,runtime=process.env.GEOX_RUNTIME_ENV;
 const token='TEST_ONLY-separately-authorized-device-onboarding';
 try{
  process.env.GEOX_RUNTIME_ENV='development';
  process.env.GEOX_TOKENS_JSON=JSON.stringify({version:'ao_act_tokens_v0',tokens:[{...scope,token,token_id:installationApprovalRef,actor_id:installationActor,role:'admin',scopes:['devices.write','devices.read','skill.binding.write','skill.definition.write'],revoked:false}]});
  registerDevicesV1PrimaryRoutes(adminApp,pool);
  for(const d of devices){
   const created=await adminApp.inject({method:'POST',url:'/api/v1/devices/onboarding/register',headers:{authorization:'Bearer '+token},payload:{...d,device_mode:'simulator'}});
   assert.equal(created.statusCode,200,JSON.stringify({error:created.json().error??null}));assert.equal(created.json().device_id,d.device_id);
  }
  // The generated synthetic device credential is deliberately not returned.
 }finally{
  if(previous===undefined)delete process.env.GEOX_TOKENS_JSON;else process.env.GEOX_TOKENS_JSON=previous;
  if(runtime===undefined)delete process.env.GEOX_RUNTIME_ENV;else process.env.GEOX_RUNTIME_ENV=runtime;
  await adminApp.close();
 }
 for(const d of devices)assert.equal((await db.query('SELECT device_id FROM device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2',[scope.tenant_id,d.device_id])).rows.length,0);
 let active=true;
 const composition={mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,resolveGrant(a){
  if(!active||Date.parse(expires)<=Date.now()||a?.field_id!==field||a.actor_id!=='fdw_'+subject||a.action!=='READ_FIELD_RESOURCES'||!Object.entries(scope).every(([k,v])=>a[k]===v))return null;
  return {...scope,field_id:field,actor_id:a.actor_id,status:'ACTIVE',mode:'TEST_ONLY',approval_ref:connectionApprovalRef,valid_until:expires,device_ids:devices.map(d=>d.device_id),...(batchRoles?{device_roles:Object.fromEntries(devices.map(d=>[d.device_id,{role:batchRoles[d.device_id],template_code:d.device_template,installation_actor_id:installationActor,installation_approval_ref:installationApprovalRef}]))}:{})};
 }};
 async function emitAfterConnection(value=23.4){
  // The external simulated world provides data, the manager's browser does
  // not set measurements or convert any technical parameters.
  const q=await db.query('SELECT field_id,bound_ts_ms FROM device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2',[scope.tenant_id,device_id]);assert.equal(q.rows.length,1);assert.equal(q.rows[0].field_id,field);
  const t=Number(q.rows[0].bound_ts_ms);while(Date.now()<=t)await new Promise(r=>setTimeout(r,2));
  return ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id,metric:'air_temperature',unit:'celsius',value,ts_ms:Date.now()},{source:'device_simulator_v1',...scope,field_id:field,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});
 }
 return {composition,emitAfterConnection,revoke(){active=false;},device_id,display_name};
}
