import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,chmodSync,rmSync,symlinkSync,renameSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import Fastify from 'fastify';
import {createCustomerDeereEquipmentDirectoryV1} from './customer-deere-equipment-directory.mjs';
import {registerManagerFieldResourcesV1} from '../../../apps/server/src/routes/manager_field_resources_v1.ts';
import {ManagerAuthorityErrorV1} from '../../../apps/server/src/auth/manager_authority_v1.ts';
import {deereEquipmentEndpointV1} from '../../../apps/server/src/adapters/external_operations/john_deere/deere_equipment_catalog_v1.ts';

const hash=b=>createHash('sha256').update(b).digest('hex');
function fixture(t){
 let now=Date.now(),checks=0;
 const root=mkdtempSync(join(tmpdir(),'geox-deere-private-fixture-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const a={actor_id:'isolated-manager',tenant_id:'t',project_id:'p',group_id:'g',field_id:'field-A',
  action:'READ_FIELD_RESOURCES',credential_ref:'TEST_ONLY',mapping_version:'fixture-v1',
  valid_until_ms:now+10_000,grant_source_ref:{issuer:'TEST_ONLY',id:'land-only',version:'1'}};
 const grant={organization_id:'12345',approval_ref:'isolated-eq1-source',valid_from_ms:now-5000,valid_until_ms:now+8000,
  endpoint:deereEquipmentEndpointV1,scope:'eq1',purpose:'TEST_ONLY_EQUIPMENT_DIRECTORY_READ',test_only:true,production_hold:true};
 // ONLY isolated bytes. Never issue or acquire a real provider approval.
 const rows=['1','2'].map(id=>({provider_equipment_id:id,provider_erid:null,
  display_name:'TEST_ONLY machine '+id,category:'Machine',make:null,model:null,
  directory_presence:'PROVIDER_REPORTED_NOT_FIELD_AVAILABILITY',actual_available_quantity:null,
  actual_available_windows:null,canonical_field_binding:null,action_authority:false}));
 const catalog={provider:'JOHN_DEERE_OPERATIONS_CENTER',source:'AUTHORIZED_EQUIPMENT_DIRECTORY_READ_ONLY',
  organization_id:grant.organization_id,approval_ref:grant.approval_ref,valid_until_ms:grant.valid_until_ms,retrieved_at_ms:now-2000,
  rows,pages:[],directory_complete:true,source_fact_id:null,actual_availability:'NOT_ESTABLISHED',action_authority:false,test_only:true,production_hold:true};
 const bytes=Buffer.from(JSON.stringify(catalog)),sha=hash(bytes);
 const file=join(root,sha+'.json');writeFileSync(file,bytes,{mode:0o600});
 const binding={status:'ACTIVE',test_only:true,production_hold:true,purpose:'READ_FIELD_EQUIPMENT_DIRECTORY',
  tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,actor_id:a.actor_id,
  organization_id:grant.organization_id,equipment_ids:['1'],source_approval_ref:grant.approval_ref,binding_version:'mapping-v1',
  catalog_sha256:sha,valid_from_ms:now-1000,valid_until_ms:now+6000};
 const base={grant,binding,mapping_approval_ref:'isolated-independent-mapping'};
 let live=base,config={mode:'TEST_ONLY',retained_directory:root},alter=null;
 const opts={config,readConfig:()=>config,resolveCurrentAuthority:()=>{checks++;if(alter)alter();return live;},clock:()=>now};
 return {a,base,catalog,bytes,file,root,opts,get checks(){return checks;},setLive:v=>live=v,setConfig:v=>config=v,setNow:v=>now=v,setAlter:v=>alter=v,
  directory:createCustomerDeereEquipmentDirectoryV1(opts)};
}

test('default disabled; opted-in private retained bytes need live separate source and mapping',t=>{
 const f=fixture(t);
 assert.equal(createCustomerDeereEquipmentDirectoryV1({}),undefined);
 assert.equal(createCustomerDeereEquipmentDirectoryV1({...f.opts,config:undefined}),undefined);
 assert.equal(createCustomerDeereEquipmentDirectoryV1({...f.opts,resolveCurrentAuthority:undefined}),undefined);
 assert.equal(f.checks,0);
 const accepted=f.directory.read(f.a);
 assert.equal(accepted.view.equipment.length,1);assert.equal(accepted.view.equipment[0].display_name,'TEST_ONLY machine 1');
 assert.equal(accepted.view.equipment[0].actual_available_quantity,null);
 assert.equal(accepted.view.equipment[0].actual_available_windows,null);assert.equal(accepted.view.action_authority,false);
 assert.equal(accepted.view.source_version,f.base.binding.catalog_sha256);assert.equal(accepted.assertCurrent(),true);
 assert.equal(f.directory.read({...f.a,field_id:'field-B'}),null);
 assert.equal(f.directory.read({...f.a,actor_id:'other'}),null);
 assert.equal(f.directory.read({...f.a,action:'READ_FIELD_PROGRAM'}),null);
 f.setLive(null);assert.equal(accepted.assertCurrent(),false);assert.equal(f.directory.read(f.a),null);
 f.setLive(f.base);f.setConfig(undefined);assert.equal(f.directory.read(f.a),null);
});

test('scope, grant and retention mismatches fail closed; grant/mapping change during read denied',t=>{
 const f=fixture(t),{grant:g,binding:b}=f.base;
 for(const v of [
  {...f.base,mapping_approval_ref:g.approval_ref},
  {...f.base,mapping_approval_ref:f.a.grant_source_ref.id},
  {...f.base,grant:{...g,scope:'ag1'}},
  {...f.base,grant:{...g,organization_id:'54321'}},
  {...f.base,grant:{...g,valid_from_ms:f.catalog.retrieved_at_ms+1}},
  {...f.base,binding:{...b,status:'REVOKED'}},
  {...f.base,binding:{...b,source_approval_ref:'different'}},
  {...f.base,binding:{...b,organization_id:'54321'}},
  {...f.base,binding:{...b,equipment_ids:['3']}},
  {...f.base,binding:{...b,valid_until_ms:g.valid_until_ms+1}},
  {...f.base,binding:{...b,catalog_sha256:'a'.repeat(64)}},
 ]){f.setLive(v);assert.equal(f.directory.read(f.a),null);}
 f.setLive(f.base);writeFileSync(f.file,Buffer.concat([f.bytes,Buffer.from('x')]));assert.equal(f.directory.read(f.a),null);
 writeFileSync(f.file,f.bytes);chmodSync(f.file,0o644);assert.equal(f.directory.read(f.a),null);
 chmodSync(f.file,0o600);renameSync(f.file,f.file+'.other');symlinkSync(f.file+'.other',f.file);
 assert.equal(f.directory.read(f.a),null);rmSync(f.file);renameSync(f.file+'.other',f.file);
 assert.ok(f.directory.read(f.a));
 let n=0;f.setAlter(()=>{if(++n===2)f.setLive({...f.base,mapping_approval_ref:'new-map'});});
 assert.equal(f.directory.read(f.a),null);f.setAlter(null);f.setLive(f.base);
 f.setNow(b.valid_until_ms);assert.equal(f.directory.read(f.a),null);
});

const pgLite=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('configured trusted retained adapter reaches actual ordinary-manager field resource GET; no writes/provider calls',
 {skip:!pgLite},async t=>{
  const f=fixture(t),{PGlite}=await import(pathToFileURL(pgLite).href),db=new PGlite(),app=Fastify();
  t.after(async()=>{await app.close();await db.close();});
  await db.exec(`CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text);
  CREATE TABLE public.device_binding_index_v1(tenant_id text,field_id text,device_id text,bound_ts_ms bigint);
  CREATE TABLE public.device_index_v1(tenant_id text,device_id text,display_name text);
  CREATE TABLE public.device_capability(tenant_id text,device_id text,capabilities jsonb,updated_ts_ms bigint);
  INSERT INTO public.field_index_v1 VALUES('t','p','g','field-A'),('t','p','g','field-B');
  INSERT INTO public.device_binding_index_v1 VALUES('t','field-A','native-1',1);
  INSERT INTO public.device_index_v1 VALUES('t','native-1','TEST_ONLY prior native device');`);
  let revoked=false,providerCalls=0;
  const fetch0=globalThis.fetch;
  globalThis.fetch=async()=>{providerCalls++;throw Error('NO_PROVIDER_CALLS');};
  t.after(()=>{globalThis.fetch=fetch0;});
  const query=async(sql,values)=>{assert.ok(!/^\s*(INSERT|UPDATE|DELETE|CREATE|DROP|ALTER)\b/i.test(sql));const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
  const pool={connect:async()=>({query,release(){}})};
  const authority={async authorize(_token,field,action){
   if(revoked||!['field-A','field-B'].includes(field)||action!=='READ_FIELD_RESOURCES')throw new ManagerAuthorityErrorV1(403,'DENIED');
   return {...f.a,field_id:field,action};
  },assertCurrent(a,field,action){if(revoked||a.field_id!==field||a.action!==action)throw new ManagerAuthorityErrorV1(403,'DENIED');}};
  registerManagerFieldResourcesV1(app,pool,authority,f.directory);
  const get=async(field='field-A',code=200)=>{
   const r=await app.inject({method:'GET',url:'/api/v1/manager/fields/'+field+'/resources',headers:{authorization:'Bearer TEST_ONLY'}});
   assert.equal(r.statusCode,code,r.body);return r.json();
  };
  const first=await get();assert.equal(first.devices[0].device_id,'native-1');
  assert.equal(first.external_equipment.equipment[0].display_name,'TEST_ONLY machine 1');
  assert.equal(first.external_equipment.equipment[0].actual_available_windows,null);assert.equal(first.external_equipment.action_authority,false);
  assert.equal((await get('field-B')).external_equipment,null);
  f.setLive(null);const withdrawn=await get();assert.equal(withdrawn.devices[0].device_id,'native-1');assert.equal(withdrawn.external_equipment,null);
  revoked=true;const checks=f.checks;await get('field-A',403);assert.equal(f.checks,checks);
  assert.equal(providerCalls,0);assert.equal((await db.query('SELECT count(*)::int AS n FROM field_index_v1')).rows[0].n,2);
  console.log('PASS_DEPLOYABLE_RETAINED_DEERE_MANAGER_GET_NO_PROVIDER_OR_WRITE_TEST_ONLY');
 });
