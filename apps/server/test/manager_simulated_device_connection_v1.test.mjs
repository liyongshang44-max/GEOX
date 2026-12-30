import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {pathToFileURL} from 'node:url';
import {createManagerAuthorizerV1} from '../src/auth/manager_authority_v1.ts';
import {registerManagerSimulatedDeviceConnectionV1} from '../src/routes/fields_v1.ts';
import {registerFieldsV1Routes} from '../src/routes/fields_v1.ts';
import {registerManagerFieldResourcesV1} from '../src/routes/manager_field_resources_v1.ts';
import {createManagerSimulatedDeviceConnectionFixtureV1} from './manager_simulated_device_connection_fixture.mjs';
import {appendSkillDefinitionFact,appendSkillBindingFact} from '../src/domain/skill_registry/facts.ts';
import {SIMULATED_RESOURCE_READ_CAPABILITY_V1,SIMULATED_REVIEW_SOURCE_ROLES_V1,SIMULATED_REVIEW_SOURCE_READ_CAPABILITY_V1} from '../src/services/manager_simulated_device_resource_reader_v1.ts';
import {ingestTelemetryV1} from '../src/services/telemetry_ingest_service_v1.ts';
import {createNativeSimulatedDeviceBindingReaderV1} from '../../../scripts/product/e2e01/manager-local-simulated-devices.mjs';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('normal manager scoped simulated connection: native registration, one bind, original resource readback, actual fresh raw state and rejection', {skip:!pg},async t=>{
 const {PGlite}=await import(pathToFileURL(pg).href),db=new PGlite(),app=Fastify();
 t.after(async()=>{await app.close();await db.close();});
 const scope={tenant_id:'test-tenant',project_id:'test-project',group_id:'test-group'},subject='test-subject',profile={scope,field_id:'A'},actor='fdw_'+subject,expires=new Date(Date.now()+60000).toISOString();
 await db.exec(`CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE field_index_v1(tenant_id text,project_id text,group_id text,field_id text,PRIMARY KEY(tenant_id,field_id)); INSERT INTO field_index_v1 VALUES('test-tenant','test-project','test-group','A'),('test-tenant','test-project','test-group','B');`);
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 let queue=Promise.resolve();const pool={query,connect:async()=>{const prior=queue;let release;queue=new Promise(done=>{release=done;});await prior;return {query,release};}};
 const fixture=await createManagerSimulatedDeviceConnectionFixtureV1({db,pool,profile,subject,expires});
 let readAllowed=true;
 const issuer='urn:TEST_ONLY',ref={issuer,id:'tenant-ref',version:'1'},membership={issuer,id:'membership-ref',version:'1'};
 const identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token){if(token!=='manager')throw Error('denied');return {};},authorize(){return {issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:ref,membership_ref:membership,membership_status:'ACTIVE',mapping_version:'1',credential_ref:'a'.repeat(64),valid_until:expires};},authorizeResource(){throw Error('create denied');},invalidate(){}};
 const authority=createManagerAuthorizerV1({identity,canonicalTenantRef:ref,issuer,async resolveLandGrant({field_id,action}){if(!readAllowed||!['A','B'].includes(field_id)||action!=='READ_FIELD_RESOURCES')return null;return {...scope,field_id,action,actor_id:actor,status:'ACTIVE',issuer,subject,canonical_tenant_ref:ref,membership_ref:membership,mapping_version:'1',source_ref:{issuer,id:'read-field-'+field_id,version:'1'},checked_at:new Date().toISOString(),valid_until:new Date(Math.min(Date.parse(expires),Date.now()+15000)).toISOString()};}});
 registerManagerFieldResourcesV1(app,pool,authority);
 let withdrawBeforeCommit=false,grantChecks=0;
 registerManagerSimulatedDeviceConnectionV1(app,pool,authority,{...fixture.composition,resolveGrant(a){
  if(withdrawBeforeCommit&&++grantChecks===3)return null;
  return fixture.composition.resolveGrant(a);
 }});
 const path='/api/v1/manager/fields/A/resources/device-connections',headers={authorization:'Bearer manager'},device=fixture.device_id;
 const call=async(method,url,code,payload)=>{const r=await app.inject({method,url,headers,...(payload===undefined?{}:{payload})});assert.equal(r.statusCode,code,JSON.stringify({status:r.statusCode,error:r.json().error??null}));return r.json();};
 const count=async()=>Number((await db.query("SELECT count(*) n FROM facts WHERE record_json->>'type'='device_bound_to_field_v1'")).rows[0].n);
 let current=await call('GET',path,200);assert.equal(current.action_authority,false);assert.equal(current.production_eligible,false);assert.equal(current.test_only,true);assert.equal(current.devices.length,1);
 assert.equal(current.devices[0].device_id,device);assert.equal(current.devices[0].status,'AVAILABLE_TO_CONNECT');assert.equal(current.devices[0].template_code,'ambient_node');assert.equal(current.devices[0].observations.length,0);assert(current.devices[0].metrics.some(x=>x.metric==='air_temperature'&&x.unit==='°C'));assert.equal(await count(),0);
 await call('GET',path.replace('/A/','/B/'),403);await call('POST',path.replace('/A/','/B/')+'/'+device,403,{});await call('POST',path+'/unknown-device',403,{});await call('POST',path+'/'+device,400,{protocol:'mqtt'});assert.equal(await count(),0);
 withdrawBeforeCommit=true;grantChecks=0;await call('POST',path+'/'+device,403,{});assert.equal(grantChecks,3);assert.equal(await count(),0);
 assert.equal((await db.query('SELECT device_id FROM device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2',[scope.tenant_id,device])).rows.length,0);
 withdrawBeforeCommit=false;
 const connected=await call('POST',path+'/'+device,200,{});assert.equal(connected.status,'CONNECTED');assert.equal(connected.action_authority,false);assert.equal(await count(),1);
 const resources=await call('GET','/api/v1/manager/fields/A/resources',200);assert.equal(resources.devices.length,1);assert.equal(resources.devices[0].device_id,device);assert.equal(resources.devices[0].device_mode,'simulator');assert.equal(resources.action_authority,false);
 const again=await call('POST',path+'/'+device,200,{});assert.equal(again.status,'CONNECTED');assert.equal(await count(),1);
 assert.equal((await call('GET',path,200)).devices[0].observations.length,0);
 await fixture.emitAfterConnection();current=await call('GET',path,200);assert.equal(current.devices[0].observations[0].value,23.4);assert.equal(current.devices[0].observations[0].unit,'°C');
 // Unknown unit on the latest source is unknown state, not stale fallback.
 await new Promise(r=>setTimeout(r,5));await ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id:device,metric:'air_temperature',unit:'unsupported',value:12,ts_ms:Date.now()},{source:'device_simulator_v1',...scope,field_id:'A',quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});
 assert.equal((await call('GET',path,200)).devices[0].observations.length,0);
 await fixture.emitAfterConnection(26);assert.equal((await call('GET',path,200)).devices[0].observations[0].value,26);
 // Separate device status/credential denial without changing legacy permissions.
 await db.query("UPDATE device_credential_index_v1 SET status='REVOKED',revoked_ts_ms=$1 WHERE tenant_id=$2 AND device_id=$3",[Date.now(),scope.tenant_id,device]);
 assert.equal((await call('GET',path,200)).devices.length,0);await call('POST',path+'/'+device,403,{});assert.equal(await count(),1);
 fixture.revoke();await call('GET',path,403);await call('POST',path+'/'+device,403,{});assert.equal(await count(),1);
 readAllowed=false;await call('GET','/api/v1/manager/fields/A/resources',403);
 // Native operator route retains its pre-existing authorized rebind behavior.
 const operator=Fastify(),previous=process.env.GEOX_TOKENS_JSON,runtime=process.env.GEOX_RUNTIME_ENV,operatorToken='TEST_ONLY-devices-bind-native';
 try{
  process.env.GEOX_RUNTIME_ENV='development';process.env.GEOX_TOKENS_JSON=JSON.stringify({version:'ao_act_tokens_v0',tokens:[{...scope,token:operatorToken,token_id:'test-native-bind',actor_id:'TEST_ONLY-native-bind',role:'admin',scopes:['devices.bind'],revoked:false}]});
  registerFieldsV1Routes(operator,pool);
  const legacy=async(token,field_id,expected)=>{const r=await operator.inject({method:'POST',url:'/api/v1/devices/'+device+'/bind-field',headers:{authorization:'Bearer '+token},payload:{field_id}});assert.equal(r.statusCode,expected,JSON.stringify({error:r.json().error??null}));};
  await legacy('manager','B',401);await legacy(operatorToken,'A',200);await legacy(operatorToken,'B',200);await legacy(operatorToken,'B',200);
  assert.equal((await db.query('SELECT field_id FROM device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2',[scope.tenant_id,device])).rows[0].field_id,'B');assert.equal(await count(),2);
 }finally{if(previous===undefined)delete process.env.GEOX_TOKENS_JSON;else process.env.GEOX_TOKENS_JSON=previous;if(runtime===undefined)delete process.env.GEOX_RUNTIME_ENV;else process.env.GEOX_RUNTIME_ENV=runtime;await operator.close();}
 console.log('PASS_D18_NATIVE_DEVICE_CONNECTION_SCOPED',JSON.stringify({manager_binding_facts:1,precommit_withdrawal_rolled_back:true,native_operator_rebind_facts:2,ordinary_authority:'READ_FIELD_RESOURCES+independent TEST_ONLY approval',device_id:device,raw_temperature:26,production_eligible:false,action_authority:false}));
});

test('D29 exact native batch discovers independent roles, rejects stale/mixed/withdrawn, and atomically binds once', {skip:!pg},async t=>{
 const {PGlite}=await import(pathToFileURL(pg).href),db=new PGlite(),app=Fastify();
 t.after(async()=>{await app.close();await db.close();});
 const scope={tenant_id:'test-tenant',project_id:'test-project',group_id:'test-group'},subject='test-subject',profile={scope,field_id:'A'},actor='fdw_'+subject,expires=new Date(Date.now()+120000).toISOString();
 await db.exec(`CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE field_index_v1(tenant_id text,project_id text,group_id text,field_id text,PRIMARY KEY(tenant_id,field_id)); INSERT INTO field_index_v1 VALUES('test-tenant','test-project','test-group','A'),('test-tenant','test-project','test-group','B');`);
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const pool={query,connect:async()=>({query,release(){}})};
 const approvedDevices=[{device_id:'D29-water',display_name:'独立模拟供水设备',device_template:'flow_meter'},{device_id:'D29-probe',display_name:'独立模拟根区探针',device_template:'soil_probe'},{device_id:'D29-weather',display_name:'独立模拟气象站',device_template:'ambient_node'},{device_id:'D29-unknown',display_name:'独立模拟待核探针',device_template:'soil_probe'}];
 const fixture=await createManagerSimulatedDeviceConnectionFixtureV1({db,pool,profile,subject,expires,approvedDevices,batchRoles:{'D29-water':'WATER_RESERVOIR','D29-probe':'ROOTZONE_PROBE','D29-weather':'WEATHER_STATION','D29-unknown':'UNKNOWN'}});
 const waterSkill='geox.simulated-resource.water_reservoir';
 await appendSkillDefinitionFact(pool,{...scope,skill_id:waterSkill,version:'v1',display_name:'TEST_ONLY original water resource Skill',category:'DEVICE',status:'ACTIVE',scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',input_schema_digest:'a'.repeat(64),output_schema_digest:'b'.repeat(64),enabled:true,capabilities:[SIMULATED_RESOURCE_READ_CAPABILITY_V1],binding_conditions:{simulated_resource_read_v1:{adapter:'DEVICE_SIMULATOR_V1',role:'WATER_RESERVOIR'}}});
 await appendSkillBindingFact(pool,{...scope,skill_id:waterSkill,version:'v1',category:'DEVICE',status:'ACTIVE',scope_type:'DEVICE',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',bind_target:'D29-water',changed_by_actor_id:'TEST_ONLY-synthetic-device-admin',changed_by_token_id:'TEST_ONLY-synthetic-device-admin',change_reason:'Independent isolated water source'});
 const issuer='urn:TEST_ONLY',ref={issuer,id:'tenant-ref',version:'1'},membership={issuer,id:'membership-ref',version:'1'};
 const identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(){return {};},authorize(){return {issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:ref,membership_ref:membership,membership_status:'ACTIVE',mapping_version:'1',credential_ref:'a'.repeat(64),valid_until:expires};},authorizeResource(){throw Error('create denied');},invalidate(){}};
 const authority=createManagerAuthorizerV1({identity,canonicalTenantRef:ref,issuer,async resolveLandGrant({field_id,action}){return {...scope,field_id,action,actor_id:actor,status:'ACTIVE',issuer,subject,canonical_tenant_ref:ref,membership_ref:membership,mapping_version:'1',source_ref:{issuer,id:'read-field-'+field_id,version:'1'},checked_at:new Date().toISOString(),valid_until:new Date(Math.min(Date.parse(expires),Date.now()+15000)).toISOString()};}});
 let withdraw=false,checks=0,conflict=false;
 registerManagerSimulatedDeviceConnectionV1(app,pool,authority,{...fixture.composition,resolveGrant(a){
  if(withdraw&&++checks===3)return null;
  const g=fixture.composition.resolveGrant(a);
  if(conflict&&g)g.device_roles['D29-unknown'].role='ROOTZONE_PROBE';
  return g;
 }});
 registerManagerFieldResourcesV1(app,pool,authority);
 const path='/api/v1/manager/fields/A/resources/device-connections',headers={authorization:'Bearer manager'};
 const call=async(method,url,code,payload)=>{const r=await app.inject({method,url,headers,...(payload===undefined?{}:{payload})});assert.equal(r.statusCode,code,JSON.stringify({status:r.statusCode,error:r.json().error??null}));return r.json();};
 const count=async()=>Number((await db.query("SELECT count(*) n FROM facts WHERE record_json->>'type'='device_bound_to_field_v1'")).rows[0].n);
 let response=await call('GET',path,200),proposal=response.connection_proposal;
 assert.deepEqual(proposal.device_ids,['D29-probe','D29-water','D29-weather']);assert.equal(proposal.action_authority,false);assert.equal(proposal.field_id,'A');
 assert(proposal.devices.find(x=>x.device_id==='D29-water').metrics.some(m=>m.metric==='tank_volume'&&m.unit==='m3'));
 for(const d of proposal.devices)assert.deepEqual(d.metrics,response.devices.find(x=>x.device_id===d.device_id).metrics);
 assert.equal(response.devices.some(x=>x.device_id==='D29-unknown'),false);
 assert.deepEqual(response.connection_issues,[{device_id:'D29-unknown',reason:'IDENTITY_OR_SCOPE_UNRESOLVED'}]);assert.equal(await count(),0);
 const payload={proposal_sha256:proposal.proposal_sha256,device_ids:proposal.device_ids};
 await call('POST',path+'/batch',403,{...payload,device_ids:['D29-probe','D29-unknown','D29-water','D29-weather']});assert.equal(await count(),0);
 await call('POST',path.replace('/A/','/B/')+'/batch',403,payload);await call('POST',path+'/D29-unknown',403,{});
 conflict=true;response=await call('GET',path,200);assert.deepEqual(response.connection_proposal.device_ids,['D29-water','D29-weather']);assert.equal(response.connection_issues.filter(x=>x.reason==='ROLE_CONFLICT').length,2);await call('POST',path+'/batch',403,payload);await call('POST',path+'/D29-probe',403,{});conflict=false;
 withdraw=true;checks=0;await call('POST',path+'/batch',403,payload);assert.equal(await count(),0);withdraw=false;
 let result=await call('POST',path+'/batch',200,payload);assert.deepEqual(result.device_ids,payload.device_ids);assert.equal(result.action_authority,false);assert.equal(await count(),3);
 await call('POST',path+'/batch',200,payload);assert.equal(await count(),3);
 response=await call('GET',path,200);assert.equal(response.connection_proposal,null);
 const resources=await call('GET','/api/v1/manager/fields/A/resources',200);assert.deepEqual(resources.devices.map(d=>d.device_id).sort(),payload.device_ids);
 await db.query("UPDATE device_credential_index_v1 SET status='REVOKED',revoked_ts_ms=$1 WHERE tenant_id=$2 AND device_id='D29-weather'",[Date.now(),scope.tenant_id]);
 await call('POST',path+'/batch',403,payload);assert.equal(await count(),3);
 console.log('PASS_D29_EXACT_NATIVE_BATCH',JSON.stringify({proposal_devices:3,unknown:1,one_confirmation:true,all_or_none:true,replay_count:3,cross_field_rejected:true,revoked_credential_rejected:true,action_authority:false}));
});

test('harvest route independently registered read-only DEVICE roles use one native manager proposal, no dispatch or mass inference',{skip:!pg},async t=>{
 const {PGlite}=await import(pathToFileURL(pg).href),db=new PGlite(),app=Fastify();t.after(async()=>{await app.close();await db.close();});
 const scope={tenant_id:'test-tenant',project_id:'test-project',group_id:'test-group'},subject='test-subject',profile={scope,field_id:'A'},actor='fdw_'+subject,expires=new Date(Date.now()+120000).toISOString();
 await db.exec(`CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE field_index_v1(tenant_id text,project_id text,group_id text,field_id text,PRIMARY KEY(tenant_id,field_id)); INSERT INTO field_index_v1 VALUES('test-tenant','test-project','test-group','A'),('test-tenant','test-project','test-group','B');`);
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const pool={query,connect:async()=>({query,release(){}})};
 const roles=['HARVEST_KERNEL','HARVEST_PHENOLOGY','HARVEST_ACCESS','HARVEST_WEATHER','HARVEST_EQUIPMENT','HARVEST_RISK','HARVEST_CALIBRATION','HARVEST_TRANSPORT','HARVEST_RECEPTION','HARVEST_DRYING','HARVEST_STORAGE'];
 const approvedDevices=roles.map(role=>({device_id:'TEST_ONLY-'+role,display_name:'独立模拟 '+role,device_template:'simulated_review_source'}));
 const fixture=await createManagerSimulatedDeviceConnectionFixtureV1({db,pool,profile,subject,expires,approvedDevices,batchRoles:Object.fromEntries(roles.map(role=>['TEST_ONLY-'+role,role]))});
 const installedResources=new Map();
 for(const role of roles){
  const skill_id='geox.simulated-review.'+role.toLowerCase();
  const def=await appendSkillDefinitionFact(pool,{...scope,skill_id,version:'v1',display_name:'TEST_ONLY independent '+role,category:'DEVICE',status:'ACTIVE',scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',input_schema_digest:'a'.repeat(64),output_schema_digest:'b'.repeat(64),enabled:true,capabilities:[SIMULATED_REVIEW_SOURCE_READ_CAPABILITY_V1],binding_conditions:{simulated_review_source_read_v1:{adapter:'DEVICE_SIMULATOR_V1',role}}});
  const binding=await appendSkillBindingFact(pool,{...scope,skill_id,version:'v1',category:'DEVICE',status:'ACTIVE',scope_type:'DEVICE',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',bind_target:'TEST_ONLY-'+role,changed_by_actor_id:'TEST_ONLY-synthetic-device-admin',changed_by_token_id:'TEST_ONLY-synthetic-device-admin',change_reason:'Independent isolated review'});
  installedResources.set('TEST_ONLY-'+role,{def,binding,skill:skill_id});
 }
 const issuer='urn:TEST_ONLY',ref={issuer,id:'tenant-ref',version:'1'},membership={issuer,id:'membership-ref',version:'1'};
 const identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(){return {};},authorize(){return {issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:ref,membership_ref:membership,membership_status:'ACTIVE',mapping_version:'1',credential_ref:'a'.repeat(64),valid_until:expires};},authorizeResource(){throw Error('create denied');},invalidate(){}};
 const authority=createManagerAuthorizerV1({identity,canonicalTenantRef:ref,issuer,async resolveLandGrant({field_id,action}){return {...scope,field_id,action,actor_id:actor,status:'ACTIVE',issuer,subject,canonical_tenant_ref:ref,membership_ref:membership,mapping_version:'1',source_ref:{issuer,id:'read-field-'+field_id,version:'1'},checked_at:new Date().toISOString(),valid_until:new Date(Math.min(Date.parse(expires),Date.now()+15000)).toISOString()};}});
 let conflicting=false;registerManagerSimulatedDeviceConnectionV1(app,pool,authority,{...fixture.composition,resolveGrant(a){const g=fixture.composition.resolveGrant(a);if(conflicting&&g)g.device_roles['TEST_ONLY-HARVEST_STORAGE'].role='HARVEST_TRANSPORT';return g;}});
 const path='/api/v1/manager/fields/A/resources/device-connections',headers={authorization:'Bearer manager'};
 const call=async(method,url,code,payload)=>{const r=await app.inject({method,url,headers,...(payload===undefined?{}:{payload})});assert.equal(r.statusCode,code,JSON.stringify({status:r.statusCode,error:r.json().error??null}));return r.json();};
 const count=async()=>Number((await db.query("SELECT count(*) n FROM facts WHERE record_json->>'type'='device_bound_to_field_v1'")).rows[0].n);
 const initial=await call('GET',path,200),proposal=initial.connection_proposal;assert.equal(proposal.devices.length,11);assert.equal(proposal.action_authority,false);assert.equal(await count(),0);
 for(const chosen of proposal.devices){assert.deepEqual(chosen.metrics.map(({metric,unit})=>[metric,unit]),SIMULATED_REVIEW_SOURCE_ROLES_V1[chosen.role].map(([m,u])=>[m,u]));assert.equal(chosen.template_code,'simulated_review_source');}
 const payload={proposal_sha256:proposal.proposal_sha256,device_ids:proposal.device_ids};
 conflicting=true;assert.equal((await call('GET',path,200)).connection_issues.filter(x=>x.reason==='ROLE_CONFLICT').length,2);await call('POST',path+'/batch',403,payload);conflicting=false;
 await call('POST',path.replace('/A/','/B/')+'/batch',403,payload);assert.equal(await count(),0);
 await call('POST',path+'/batch',200,payload);await call('POST',path+'/batch',200,payload);assert.equal(await count(),11);
 // Original native per-device and new batched paths must yield the
 // exact same proof bytes within the same actual transaction. No cache.
 let live=true,calls=0;
 const scoped={...scope,field_id:'A'},grant=()=>live?{device_ids:approvedDevices.map(x=>x.device_id)}:null;
 const native=createNativeSimulatedDeviceBindingReaderV1({pool,scope:scoped,actor_id:actor,d:{approval_ref:'TEST_ONLY-first-device-connection',installation_approval_ref:'TEST_ONLY-synthetic-device-admin'},installerActor:'TEST_ONLY-synthetic-device-admin',specs:approvedDevices.map((x,i)=>({...x,role:roles[i]})),installedResources,deviceIds:grant().device_ids,qualityDef:null,harvestReview:true,active:()=>live,readConnectionGrant:grant});
 const tx={query:async(...args)=>{calls++;return query(...args);}};
 await db.exec('BEGIN');
 const single=[];for(const id of grant().device_ids)single.push(await native.readDeviceBinding(id,tx));
 assert(single.every(Boolean));const singleCalls=calls;calls=0;
 const batch=await native.readDeviceBindings(grant().device_ids,tx);
 assert.deepEqual(batch,single);assert.equal(calls,3);assert(singleCalls>calls*10);
 await db.exec('COMMIT');
 const measured={original_queries:singleCalls,batch_queries:calls,devices:batch.length};
 // Scope/unknown identity, live owner and credential/Skill withdrawal are
 // independently re-read each time; never serve last good bytes.
 assert.equal(await native.readDeviceBindings([...grant().device_ids,'foreign'],tx),null);
 live=false;assert.equal(await native.readDeviceBindings(approvedDevices.map(x=>x.device_id),tx),null);live=true;
 const after=await native.readDeviceBindings(grant().device_ids,tx);assert.deepEqual(after,batch);
 let once=false;const withdrawDuringRead={query:async(...args)=>{const result=await query(...args);if(!once){once=true;live=false;}return result;}};
 assert.equal(await native.readDeviceBindings(grant().device_ids,withdrawDuringRead),null);live=true;
 await db.exec('BEGIN');
 await query('UPDATE public.device_binding_index_v1 SET field_id=$1 WHERE tenant_id=$2 AND device_id=$3',['B',scope.tenant_id,'TEST_ONLY-HARVEST_STORAGE']);
 assert.equal(await native.readDeviceBindings(grant().device_ids,tx),null);
 await db.exec('ROLLBACK');
 await db.exec('BEGIN');
 await appendSkillBindingFact(pool,{...scope,skill_id:'geox.simulated-review.harvest_storage',version:'v1',category:'DEVICE',status:'DISABLED',scope_type:'DEVICE',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',bind_target:'TEST_ONLY-HARVEST_STORAGE',changed_by_actor_id:'TEST_ONLY-synthetic-device-admin',changed_by_token_id:'TEST_ONLY-synthetic-device-admin',change_reason:'Independent revocation regression'});
 assert.equal(await native.readDeviceBindings(grant().device_ids,tx),null);
 await db.exec('ROLLBACK');
 assert.deepEqual(await native.readDeviceBindings(grant().device_ids,tx),batch);

 const device='TEST_ONLY-HARVEST_TRANSPORT',t0=Number((await db.query('SELECT bound_ts_ms FROM device_binding_index_v1 WHERE device_id=$1',[device])).rows[0].bound_ts_ms);
 while(Date.now()<=t0)await new Promise(r=>setTimeout(r,2));
 const emit=async(unit,value)=>ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id:device,metric:'harvest_transport_available_kg',unit,value,ts_ms:Date.now()},{source:'device_simulator_v1',...scope,field_id:'A',quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'});
 await emit('kg',100);let row=(await call('GET',path,200)).devices.find(x=>x.device_id===device);assert.equal(row.observations[0]?.value,100);
 await new Promise(r=>setTimeout(r,2));await emit('m3',100);row=(await call('GET',path,200)).devices.find(x=>x.device_id===device);assert.equal(row.observations.length,0);
 await db.query("UPDATE device_credential_index_v1 SET status='REVOKED',revoked_ts_ms=$1 WHERE tenant_id=$2 AND device_id=$3",[Date.now(),scope.tenant_id,device]);await call('POST',path+'/batch',403,payload);assert.equal(await native.readDeviceBindings(grant().device_ids,tx),null);
 fixture.revoke();await call('GET',path,403);assert.equal(await count(),11);
 console.log('PASS_HARVEST_REVIEW_NATIVE_BATCH',{devices:11,...measured,one_confirmation:true,old_template:true,capacity_not_mass:true,wrong_unit_hidden:true,conflict_cross_field_revoke_held:true,action_authority:false});
});
