import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {pathToFileURL} from 'node:url';
import {createManagerAuthorizerV1} from '../src/auth/manager_authority_v1.ts';
import {registerManagerSimulatedDeviceConnectionV1} from '../src/routes/manager_simulated_device_connection_v1.ts';
import {registerFieldsV1Routes} from '../src/routes/fields_v1.ts';
import {registerManagerFieldResourcesV1} from '../src/routes/manager_field_resources_v1.ts';
import {createManagerSimulatedDeviceConnectionFixtureV1} from './manager_simulated_device_connection_fixture.mjs';
import {ingestTelemetryV1} from '../src/services/telemetry_ingest_service_v1.ts';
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
