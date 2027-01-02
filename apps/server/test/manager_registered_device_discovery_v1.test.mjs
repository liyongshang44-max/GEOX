import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {registerSkillRulesV1Routes} from '../src/routes/skills_rules_v1.ts';
import {registerDevicesV1PrimaryRoutes} from '../src/routes/devices_v1.ts';
import {registerManagerLocalCustomerHostV1,localCustomerRouteDenialV1} from '../../../scripts/product/e2e01/manager-local-customer-host.mjs';
import {customerWorkspaceProfile,customerWorkspaceDirectory,issuer} from '../../../scripts/product/e2e01/contract.mjs';
import {createManagerRegisteredDeviceDiscoveryV1} from '../src/routes/manager_registered_device_discovery_v1.ts';
import {appendSkillDefinitionFact} from '../src/domain/skill_registry/facts.ts';
import {projectSkillRegistryReadV1} from '../src/projections/skill_registry_read_v1.ts';
import {readAuthorizedDeereEquipmentCatalogV1,deereEquipmentEndpointV1} from '../src/adapters/external_operations/john_deere/deere_equipment_catalog_v1.ts';
import {createManagerDeereEquipmentFieldDirectoryV1} from '../src/adapters/external_operations/john_deere/deere_equipment_field_projection_v1.ts';
import {checkedRegisteredDeviceDiscovery} from '../../web/src/api/managerWorkspaceV1.ts';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE,sha=x=>createHash('sha256').update(x).digest('hex');
test('independent authorized directory identities and field mapping consume original real-template registry read only; unknown/conflict/revoke never bind',{skip:!pg},async t=>{
 const {PGlite}=await import(pathToFileURL(pg).href),db=new PGlite(),app=Fastify(),managerApp=Fastify();
 const now=Date.now(),until=now+120000,subject='55555555-5555-5555-5555-555555555555';
 let owner={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'TEST_ONLY ordinary discovery',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'TEST_ONLY-discovery-owner',expires_at:new Date(until).toISOString(),field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_RESOURCES']};
 const readPolicy=()=>owner,customer=customerWorkspaceProfile(owner,subject),scope=customer.scope,field=customer.field_id,fieldScope={...scope,field_id:field,actor_id:'fdw_'+subject};
 const previous=process.env.GEOX_TOKENS_JSON,runtime=process.env.GEOX_RUNTIME_ENV;
 process.env.GEOX_RUNTIME_ENV='development';process.env.GEOX_TOKENS_JSON=JSON.stringify({version:'ao_act_tokens_v0',tokens:[{...scope,token:'TEST_ONLY-installer',token_id:'TEST_ONLY-installer-id',actor_id:'TEST_ONLY-installer',role:'admin',scopes:['devices.write','skill.binding.write','skill.definition.write'],revoked:false}]});
 t.after(async()=>{if(previous===undefined)delete process.env.GEOX_TOKENS_JSON;else process.env.GEOX_TOKENS_JSON=previous;if(runtime===undefined)delete process.env.GEOX_RUNTIME_ENV;else process.env.GEOX_RUNTIME_ENV=runtime;await app.close();await managerApp.close();await db.close();});
 await db.exec(`CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz,source text,record_json jsonb);
 CREATE TABLE field_index_v1(tenant_id text,project_id text,group_id text,field_id text);
 CREATE TABLE device_index_v1(tenant_id text,device_id text,display_name text,device_mode text,created_ts_ms bigint,last_credential_id text,last_credential_status text,PRIMARY KEY(tenant_id,device_id));
 CREATE TABLE device_credential_index_v1(tenant_id text,device_id text,credential_id text,credential_hash text,status text,issued_ts_ms bigint,revoked_ts_ms bigint,PRIMARY KEY(tenant_id,device_id,credential_id));
 CREATE TABLE device_binding_index_v1(tenant_id text,field_id text,device_id text,bound_ts_ms bigint);
 CREATE TABLE device_capability(tenant_id text,device_id text,capabilities jsonb,updated_ts_ms bigint);
 `);
 await db.query('INSERT INTO field_index_v1 VALUES($1,$2,$3,$4),($1,$2,$3,$5)',[scope.tenant_id,scope.project_id,scope.group_id,field,'B']);
 await db.exec(await readFile(new URL('../db/migrations/2026_04_30_security_audit_event_v1.sql',import.meta.url),'utf8'));
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const pool={query,connect:async()=>({query,release(){}})};
 await projectSkillRegistryReadV1(pool,scope);
 await appendSkillDefinitionFact(pool,{...scope,skill_id:'sensor_quality_inference_v1',version:'v1',display_name:'TEST_ONLY existing sensor quality Skill',category:'OBSERVABILITY',status:'ACTIVE',scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',input_schema_digest:'a'.repeat(64),output_schema_digest:'b'.repeat(64),enabled:true,capabilities:['sensor_quality_inference_v1']});
 registerDevicesV1PrimaryRoutes(app,pool);registerSkillRulesV1Routes(app,pool);
 const admitted=[];
 // Native real-mode registrations in disposable SQL are TEST ONLY
 // registry fixture identities, not actual hardware or vendor accounts.
 for(const [device_id,device_template] of [['TEST_ONLY-flow','flow_meter'],['TEST_ONLY-pressure','pressure_gauge']]){
  const response=await app.inject({method:'POST',url:'/api/v1/devices/onboarding/register',headers:{authorization:'Bearer TEST_ONLY-installer'},payload:{device_id,device_mode:'real',device_template,display_name:'TEST_ONLY '+device_template}});
  assert.equal(response.statusCode,200,JSON.stringify({error:response.json().error??null}));
  const rows=(await db.query("SELECT fact_id,record_json->>'type' AS kind FROM facts WHERE source='control' AND record_json#>>'{entity,device_id}'=$1 AND record_json->>'type' IN ('device_registered_v1','device_credential_issued_v1')",[device_id])).rows;
  admitted.push({native_device_id:device_id,template_code:device_template,native_registration_fact_id:rows.find(x=>x.kind==='device_registered_v1').fact_id,native_credential_fact_id:rows.find(x=>x.kind==='device_credential_issued_v1').fact_id});
 }
 const identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(credential,tenant){assert.equal(credential,'TEST_ONLY-manager');assert.deepEqual(tenant,customer.tenantRef);return credential;},authorize(){return {issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:customer.tenantRef,membership_ref:customer.membershipRef,membership_status:'ACTIVE',mapping_version:'fdw-local-mapping-v1',credential_ref:sha('TEST_ONLY-manager'),valid_until:new Date(until).toISOString()};},authorizeResource(){throw Error('unexpected create');},invalidate(){}};
 const grants=customerWorkspaceDirectory(readPolicy,customer,async f=>(await query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',[scope.tenant_id,scope.project_id,scope.group_id,f])).rows.length===1);
 // Original Deere bounded GET parser and original exact retained
 // field-directory projection. Transport is a pure independently opted-in
 // fixture; no network, current vendor credentials or actual equipment.
 const grant={organization_id:'12345',approval_ref:'TEST_ONLY-Deere-source',valid_from_ms:now-1000,valid_until_ms:until,endpoint:deereEquipmentEndpointV1,scope:'eq1',purpose:'TEST_ONLY_EQUIPMENT_DIRECTORY_READ',test_only:true,production_hold:true};
 let activeDeere=true,transportCalls=0;
 const catalog=await readAuthorizedDeereEquipmentCatalogV1({currentGrant:()=>activeDeere?grant:null,nowMs:Date.now,category:'Machine',async transport(req){transportCalls++;assert.equal(req.method,'GET');assert.equal(new URL(req.url).searchParams.get('organizationIds'),'12345');return {status:200,body:Buffer.from(JSON.stringify({values:[{id:'123',name:'TEST_ONLY vendor identity',organization:[{id:'12345'}],archived:false,'@type':'Machine',make:{name:'TEST_ONLY'},model:{name:'TEST_ONLY model'}}],total:1,links:[]}))};}});
 const bytes=Buffer.from(JSON.stringify(catalog)),deereVersion=sha(bytes);
 const binding={...fieldScope,status:'ACTIVE',test_only:true,production_hold:true,purpose:'READ_FIELD_EQUIPMENT_DIRECTORY',organization_id:grant.organization_id,equipment_ids:['123'],source_approval_ref:grant.approval_ref,binding_version:'TEST_ONLY-provider-field-map',catalog_sha256:deereVersion,valid_from_ms:now-1000,valid_until_ms:until};
 const deere=createManagerDeereEquipmentFieldDirectoryV1({resolveCurrentBinding:()=>activeDeere?binding:null,nowMs:Date.now,readRetainedCatalog:()=>bytes});
 const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false};
 const deereSource={...fieldScope,...flags,status:'ACTIVE',provider_id:'JOHN_DEERE_OPERATIONS_CENTER',account_id:grant.organization_id,source_approval_ref:grant.approval_ref,source_version:deereVersion,valid_until_ms:until};
 const platformSource={...fieldScope,...flags,status:'ACTIVE',provider_id:'TEST_ONLY_FARM_PLATFORM',account_id:'farm-account-X',source_approval_ref:'TEST_ONLY-platform-directory',source_version:sha('independent-platform-catalog'),valid_until_ms:until};
 // Separately approved *synthetic* exact native identity mappings are
 // required even for the old Deere field-directory grant. The existing
 // directory view itself does not and cannot create this mapping.
 let deereMapping={...deereSource,mapping_approval_ref:'TEST_ONLY-Deere-native-map',mapping_version:'v1',mappings:[{...admitted[0],provider_device_id:'123',role_ref:'flow-role-A',field_evidence_ref:'TEST_ONLY-independent-directory-affiliation'}]};
 let platformMapping={...platformSource,mapping_approval_ref:'TEST_ONLY-platform-native-map',mapping_version:'v1',mappings:[{...admitted[1],provider_device_id:'serial:node-22',role_ref:'pressure-role-A',field_evidence_ref:'TEST_ONLY-platform-field-association'}]};
 let platformDirectory={...platformSource,retrieved_at_ms:now,devices:[{provider_device_id:'serial:node-22',display_name:'TEST_ONLY platform meter',metrics:[{metric:'water_pressure',unit:'kPa'}]},{provider_device_id:'serial:unknown',display_name:'TEST_ONLY unassigned meter',metrics:null}]};
 let platformCurrent=true,revokeOnRead=false,reads=0,refreshCase=null;
 const discovery=createManagerRegisteredDeviceDiscoveryV1({pool,sources:[
  {readDirectory(a){const r=deere.read(a);if(!r?.assertCurrent())return null;assert.equal(r.view.equipment[0].actual_available_quantity,null);return {...deereSource,retrieved_at_ms:r.view.retrieved_at_ms,valid_until_ms:r.view.valid_until_ms,source_version:r.view.source_version,devices:r.view.equipment.map(x=>({provider_device_id:x.provider_equipment_id,display_name:x.display_name,metrics:null}))};},readMapping:()=>activeDeere?deereMapping:null},
  {readDirectory(){if(revokeOnRead&&++reads>=2)return null;if(!platformCurrent)return null;if(!refreshCase)return platformDirectory;
   const n=++refreshCase.reads,t=now-10000+n;
   if(refreshCase.mode==='backwards')return {...platformDirectory,retrieved_at_ms:now-10000-n};
   if(refreshCase.mode==='future'&&n>=2)return {...platformDirectory,retrieved_at_ms:Date.now()+10000};
   if(refreshCase.mode==='version'&&n>=2)return {...platformDirectory,retrieved_at_ms:t,source_version:sha('new source version')};
   if(refreshCase.mode==='expiry'&&n>=2)return {...platformDirectory,retrieved_at_ms:t,valid_until_ms:until-1000};
   if(refreshCase.mode==='changed'&&n>=2)return {...platformDirectory,retrieved_at_ms:t,devices:[...platformDirectory.devices,{provider_device_id:'serial:different',display_name:'TEST_ONLY different device',metrics:null}]};
   return {...platformDirectory,retrieved_at_ms:t};},readMapping:()=>platformCurrent?(refreshCase?.mode==='mapping'&&refreshCase.reads>=2?{...platformMapping,mapping_version:'v2'}:platformMapping):null}
 ]});
 // A real-provider read cannot be supplied to the isolated simulator host.
 assert.throws(()=>registerManagerLocalCustomerHostV1(managerApp,pool,{customer,readPolicy,subject,identity,grants,autonomousProductTrial:{mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true},productPorts:{registeredDeviceDiscovery:discovery}}),/REGISTERED_DEVICE_DISCOVERY_TRUSTED_TEST_ONLY_COMPOSITION_REQUIRED/);
 let revokeManager=false;
 managerApp.addHook('onRequest',async(req,reply)=>{const denial=localCustomerRouteDenialV1({method:req.method,path:req.raw.url,customer,readPolicy});if(denial)return reply.code(403).send({ok:false,error:denial});});
 registerManagerLocalCustomerHostV1(managerApp,pool,{customer,readPolicy,subject,identity,grants,productPorts:{deereEquipmentDirectory:deere,registeredDeviceDiscovery:{mode:'TEST_ONLY',async read(a){const result=await discovery.read(a);if(revokeManager)owner={...owner,field_grants:['READ_FIELD_GEOMETRY'],revision:2};return result;}}}});
 const get=async(target=field,status=200)=>{const r=await managerApp.inject({url:'/api/v1/manager/fields/'+target+'/resources',headers:{authorization:'Bearer TEST_ONLY-manager'}});assert.equal(r.statusCode,status,JSON.stringify({error:r.json().error??null}));return r.json();};
 const count=async()=>Number((await db.query('SELECT count(*) n FROM facts')).rows[0].n),initialCount=await count();
 let view=(await get()).registered_device_discovery;
 assert.equal(checkedRegisteredDeviceDiscovery(view,field,Date.now()),view);assert.equal(checkedRegisteredDeviceDiscovery(view,'B',Date.now()),null);assert.equal(checkedRegisteredDeviceDiscovery(view,field,view.connection_proposal.valid_until_ms),null);assert.equal(checkedRegisteredDeviceDiscovery({...view,binding_authority:true},field,Date.now()),null);
 assert.equal(view.status,'PARTIAL');assert.equal(view.connection_proposal.binding_authority,false);
 assert.deepEqual(view.connection_proposal.devices.map(x=>x.provider_device_id).sort(),['123','serial:node-22']);
 assert(view.connection_proposal.devices.every(x=>x.status==='AVAILABLE_TO_REVIEW'&&x.actual_availability===null&&x.provider_observation_status==='NOT_ESTABLISHED'&&x.action_authority===false&&x.skill_refs.every(s=>s.definition_fact_id)));
 assert(view.connection_proposal.devices.find(x=>x.provider_device_id==='serial:node-22').metrics.some(x=>x.metric==='water_pressure'&&x.unit==='kPa'));
 assert.equal(view.issues[0].reason,'FIELD_OR_IDENTITY_UNRESOLVED');assert(!JSON.stringify(view).includes('native_credential_fact_id'));assert(!JSON.stringify(view).includes('mapping_approval_ref'));assert(!JSON.stringify(view).includes('credential_hash'));
 assert.equal((await get('B',403)).ok,false);
 assert.equal(await count(),initialCount);assert.equal(transportCalls,1); // original fixture catalog acquisition only
 // Ordinary provider clients may read a fresh retrieval timestamp on every
 // request even though directory content and every grant/version are identical.
 // The manager must still be able to see the same independently mapped devices.
 refreshCase={mode:'fresh',reads:0};const refreshed=(await get()).registered_device_discovery;
 assert(refreshed,'equivalent current provider refresh rejected the complete directory');
 assert.deepEqual(refreshed.connection_proposal.devices,view.connection_proposal.devices);assert.equal(refreshCase.reads,3);
 for(const mode of ['changed','backwards','future','version','mapping','expiry']){refreshCase={mode,reads:0};assert.equal((await get()).registered_device_discovery,null,mode);}
 refreshCase=null;assert.equal(await count(),initialCount);
 // Duplicate native identity or role across providers excludes both.
 const originalPlatform=structuredClone(platformMapping);
 platformMapping={...platformMapping,mappings:[{...platformMapping.mappings[0],role_ref:deereMapping.mappings[0].role_ref}]};
 view=(await get()).registered_device_discovery;assert.equal(view.connection_proposal,null);assert.equal(view.issues.filter(x=>x.reason==='IDENTITY_OR_ROLE_CONFLICT').length,2);platformMapping=originalPlatform;
 // Exact canonical metric/unit conflict is not a conversion guess.
 platformDirectory.devices[0].metrics[0].unit='psi';
 view=(await get()).registered_device_discovery;assert.equal(view.connection_proposal.devices.length,1);assert(view.issues.some(x=>x.reason==='UNIT_OR_CAPABILITY_CONFLICT'));platformDirectory.devices[0].metrics[0].unit='kPa';
 // No native link is inferred from a vendor ID, even with a live old directory grant.
 const originalDeere=deereMapping;deereMapping=null;
 view=(await get()).registered_device_discovery;assert.equal(view.connection_proposal.devices.length,1);assert(view.issues.some(x=>x.provider_device_id==='123'&&x.reason==='FIELD_OR_IDENTITY_UNRESOLVED'));deereMapping=originalDeere;
 await db.query("INSERT INTO device_binding_index_v1 VALUES($1,'B',$2,$3)",[scope.tenant_id,admitted[1].native_device_id,Date.now()-1]);
 view=(await get()).registered_device_discovery;assert.equal(view.connection_proposal.devices.length,1);assert(view.issues.some(x=>x.provider_device_id==='serial:node-22'&&x.reason==='NATIVE_REGISTRATION_OR_SKILL_UNRESOLVED'));
 await db.query("DELETE FROM device_binding_index_v1 WHERE device_id=$1",[admitted[1].native_device_id]);
 // Existing current native credential and explicit Device Skill
 // withdrawal must affect discovery, not just provider directory identity.
 await db.query("UPDATE device_credential_index_v1 SET status='REVOKED',revoked_ts_ms=$1 WHERE device_id=$2",[Date.now(),admitted[1].native_device_id]);
 view=(await get()).registered_device_discovery;assert.equal(view.connection_proposal.devices.length,1);assert(view.issues.some(x=>x.provider_device_id==='serial:node-22'&&x.reason==='NATIVE_REGISTRATION_OR_SKILL_UNRESOLVED'));
 await db.query("UPDATE device_credential_index_v1 SET status='ACTIVE',revoked_ts_ms=NULL WHERE device_id=$1",[admitted[1].native_device_id]);
 await new Promise(r=>setTimeout(r,5));
 const switched=await app.inject({method:'POST',url:'/api/v1/skills/rules/switch',headers:{authorization:'Bearer TEST_ONLY-installer'},payload:{skill_id:'sensor_quality_inference_v1',version:'v1',category:'OBSERVABILITY',enabled:false,scope:{...scope,scope_type:'DEVICE',bind_target:admitted[1].native_device_id,trigger_stage:'before_recommendation',rollout_mode:'DIRECT'},reason:'TEST_ONLY explicit withdrawal'}});
 assert.equal(switched.statusCode,200,JSON.stringify({error:switched.json().error??null}));
 const afterOperator=await count();assert(afterOperator>initialCount);
 view=(await get()).registered_device_discovery;assert.equal(view.connection_proposal.devices.length,1);assert(view.issues.some(x=>x.provider_device_id==='serial:node-22'&&x.reason==='NATIVE_REGISTRATION_OR_SKILL_UNRESOLVED'));
 revokeOnRead=true;reads=0;assert.equal((await get()).registered_device_discovery,null);revokeOnRead=false;
 revokeManager=true;assert.equal((await get(field,403)).ok,false);revokeManager=false;owner={...owner,field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_RESOURCES'],revision:3};
 activeDeere=false;platformCurrent=false;view=(await get()).registered_device_discovery;assert.equal(view.status,'SOURCE_UNAVAILABLE');assert.equal(view.connection_proposal,null);
 assert.equal(await count(),afterOperator);assert.equal(transportCalls,1);assert.equal(Number((await db.query('SELECT count(*) n FROM device_binding_index_v1')).rows[0].n),0);
 console.log('PASS_REGISTERED_DEVICE_DISCOVERY_READ_ONLY_TEST_ONLY',{provider_identity_shapes:2,native_template_types:2,exact_registered_skill:true,unknown_role_units_conflict_rejected:true,native_credential_and_skill_withdrawn:true,withdrawal_during_read_rejected:true,real_provider_calls:0,new_binding_facts:0,actual_availability:false,action_authority:false});
});
