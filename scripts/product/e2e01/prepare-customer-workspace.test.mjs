import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';

const script=fileURLToPath(new URL('./prepare-customer-workspace.mjs',import.meta.url));
const subject='10000000-0000-4000-8000-000000000001';
const group='20000000-0000-4000-8000-000000000002';
const username='geox-customer-march';
const farm='March Creek Farm';
const user='/users/'+subject;
const gr='/groups/'+group;
const prefix='/admin/realms/fdw-local';
const token='/realms/master/protocol/openid-connect/token';
const request=(method,path)=>method+' '+path;
const reads=[request('POST',token),request('GET',prefix+user),request('GET',prefix+gr),request('GET',prefix+user+'/groups')];
function runFixture(t){
 const dir=mkdtempSync(join(tmpdir(),'geox-open-fixture-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const original=join(dir,'legacy.json'),out=join(dir,'customer'),mock=join(dir,'transport.mjs'),events=join(dir,'events.txt'),receipt=join(out,'OPENING.json'),policy=join(out,'owner-land-grants.json');
 writeFileSync(original,JSON.stringify({fdwKit:'kit',subject:'30000000-0000-4000-8000-000000000003',migrationSubject:'a',migrationSource:'b',migrationPhysical:'c'}));
 writeFileSync(mock,`
 import assert from 'node:assert/strict';
 import {appendFileSync,readFileSync,existsSync} from 'node:fs';
 const origin='https://auth.fdw.localhost:18443', prefix=${JSON.stringify(prefix)}, token=${JSON.stringify(token)}, user=${JSON.stringify(user)}, gr=${JSON.stringify(gr)};
 const id=${JSON.stringify(subject)},gid=${JSON.stringify(group)},username=${JSON.stringify(username)},groupName='fdw-customer-'+id;
 const {OPEN_TEST_MODE:mode,OPEN_TEST_EVENTS:events,OPEN_TEST_RECEIPT:receipt}=process.env;
 let enabled=!['disabled','open','unknown-activation','wrong-location','unknown-membership','before-group'].includes(mode);
 let joined=!['open','unknown-activation','wrong-location','unknown-membership','before-group'].includes(mode);
 const member={id:gid,path:'/'+groupName};
 const h=(status,headers)=>new Response(null,{status,headers});
 globalThis.fetch=async(url,options)=>{
  const p=new URL(url);assert.equal(p.origin,origin);const path=p.pathname, method=options.method;
  assert.equal(options.redirect,'error');
  appendFileSync(events,method+' '+path+'\\n');
  if(path===token&&method==='POST')return Response.json({access_token:'fixture-token'});
  assert.equal(options.headers.authorization,'Bearer fixture-token');
  if(path===prefix+'/users'&&method==='GET')return Response.json([]);
  if(path===prefix+'/users'&&method==='POST'){
   const body=JSON.parse(options.body);assert.equal(body.enabled,false);assert.deepEqual(body.requiredActions,['UPDATE_PASSWORD']);
   assert.equal(JSON.parse(readFileSync(receipt,'utf8')).status,'OPENING_STARTED');
   return h(201,{location:origin+prefix+(mode==='wrong-location'?'/groups/'+id:user)});
  }
  if(path===prefix+user&&method==='GET')return Response.json({id,username,enabled});
  if(path===prefix+'/groups'&&method==='GET'){if(mode==='before-group')throw Error('groups temporarily unavailable');return Response.json([]);}
  if(path===prefix+'/groups'&&method==='POST')return h(201,{location:origin+prefix+gr});
  if(path===prefix+gr&&method==='GET')return Response.json(member);
  if(path===prefix+user+gr&&method==='PUT'){joined=true;if(mode==='unknown-membership')throw Error('membership response lost');return h(204);}
  if(path===prefix+user+'/groups'&&method==='GET')return Response.json(mode==='membership-drift'?[member,{id:'different'}]:joined?[member]:[]);
  if(path===prefix+user&&method==='PUT'){
   assert.equal(joined,true);assert.equal(JSON.parse(readFileSync(receipt,'utf8')).status,'CONFIG_PREPARED_USER_DISABLED');
   assert.equal(JSON.parse(options.body).enabled,true);enabled=true;
   if(mode==='unknown-activation')throw new Error('response lost after commit');
   return h(204);
  }
  throw new Error('unexpected '+method+' '+path);
 };
 `);
 const expiry=new Date(Date.now()+3600000).toISOString();
 function invoke(flag,mode,{ref='owner-approval-march',time=expiry,layout,approved='READ_FIELD_GEOMETRY,READ_FIELD_PROGRAM'}={}){
  writeFileSync(events,'');
  const r=spawnSync(process.execPath,['--import',mock,script,flag,original,out,username,farm,time,ref,approved,...(layout?['--farm-layout',layout]:[])],{encoding:'utf8',
   env:{...process.env,OPEN_TEST_MODE:mode,OPEN_TEST_EVENTS:events,OPEN_TEST_RECEIPT:receipt,GEOX_FDW_ADMIN_USERNAME:'fixture-admin',GEOX_FDW_ADMIN_PASSWORD:'fixture-admin-password',GEOX_CUSTOMER_TEMP_PASSWORD:flag==='--open'?'fixture-temporary-pass':''}});
  assert.equal(r.error,undefined);
  return {status:r.status,stdout:r.stdout,stderr:r.stderr,events:readFileSync(events,'utf8').trim().split('\n').filter(Boolean)};
 }
 const snapshot=()=>Object.fromEntries(readdirSync(out).sort().map(x=>[x,readFileSync(join(out,x),'utf8')]));
 const open=()=>{const r=invoke('--open','open');assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).status,'ACCOUNT_AND_MEMBERSHIP_OPENED_CONFIG_PREPARED');};
 return {dir,expiry,out,invoke,snapshot,open,policy,receipt};
}
test('opens arbitrary named TEST_ONLY workspace, then checks without writes or temporary password',t=>{
 const f=runFixture(t);f.open();const before=f.snapshot();
 assert.equal(JSON.parse(before['owner-land-grants.json']).farm_name,farm);
 const r=f.invoke('--verify-open','enabled');
 assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).account_enabled,true);
 assert.deepEqual(r.events,reads);assert.deepEqual(f.snapshot(),before);
});
test('recovers an uncertain activation result by reading, without repeating the write',t=>{
 const f=runFixture(t),opened=f.invoke('--open','unknown-activation');
 assert.equal(opened.status,2,opened.stderr);assert.equal(JSON.parse(opened.stderr).last_confirmed_status,'CONFIG_PREPARED_USER_DISABLED');
 const before=f.snapshot(),r=f.invoke('--verify-open','enabled');
 assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).account_enabled,true);
 assert.deepEqual(r.events,reads);assert.deepEqual(f.snapshot(),before);
});
test('distinguishes disabled from opened without reactivating it',t=>{
 const f=runFixture(t);f.open();const before=f.snapshot(),r=f.invoke('--verify-open','disabled');
 assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).status,'ACCOUNT_DISABLED_MEMBERSHIP_AND_CONFIG_VERIFIED');
 assert.deepEqual(r.events,reads);assert.deepEqual(f.snapshot(),before);
});
test('fails closed on a changed membership',t=>{
 const f=runFixture(t);f.open();const before=f.snapshot(),r=f.invoke('--verify-open','membership-drift');
 assert.equal(r.status,1);assert.match(r.stderr,/CUSTOMER_FINAL_READBACK_INVALID/);
 assert.deepEqual(r.events,reads);assert.deepEqual(f.snapshot(),before);
});
test('rejects a mismatched approval or edited policy before reading the account',t=>{
 const f=runFixture(t);f.open();
 let r=f.invoke('--verify-open','enabled',{ref:'other-approval'});assert.match(r.stderr,/CUSTOMER_PREPARED_CONFIG_MISMATCH/);assert.deepEqual(r.events,[reads[0]]);
 const p=JSON.parse(f.snapshot()['owner-land-grants.json']);p.status='REVOKED';writeFileSync(f.policy,JSON.stringify(p));
 r=f.invoke('--verify-open','enabled');assert.equal(r.status,1);assert.match(r.stderr,/CUSTOMER_PREPARED_CONFIG_MISMATCH/);assert.deepEqual(r.events,[reads[0]]);
});
test('rejects expired approval before contacting Keycloak',t=>{
 const f=runFixture(t);f.open();const r=f.invoke('--verify-open','enabled',{time:'2020-01-01T00:00:00Z'});
 assert.equal(r.status,1);assert.match(r.stderr,/CUSTOMER_APPROVAL_INVALID/);assert.deepEqual(r.events,[]);
});
test('does not proceed when creation returns another resource type or lacks a prepared receipt',t=>{
 const f=runFixture(t),opened=f.invoke('--open','wrong-location');
 assert.equal(opened.status,2);assert.equal(JSON.parse(opened.stderr).error,'FDW_ADMIN_LOCATION_INVALID');
 assert.deepEqual(opened.events,[reads[0],request('GET',prefix+'/users'),request('POST',prefix+'/users')]);
 const r=f.invoke('--verify-open','enabled');
 assert.equal(r.status,1);assert.match(r.stderr,/CUSTOMER_PREPARED_ATTEMPT_REQUIRED/);assert.deepEqual(r.events,[reads[0]]);
});

test('early interrupted opening reads only the exact disabled subject and cannot activate it',t=>{
 const f=runFixture(t),attempt=f.invoke('--open','before-group');
 assert.equal(attempt.status,2,attempt.stderr);
 assert.equal(JSON.parse(attempt.stderr).last_confirmed_status,'DISABLED_USER_CREATED');
 const before=f.snapshot(),r=f.invoke('--verify-open','before-group');
 assert.equal(r.status,2,r.stderr);
 const result=JSON.parse(r.stdout);
 assert.equal(result.status,'ACCOUNT_DISABLED_PREPARATION_INCOMPLETE');
 assert.equal(result.configuration_verified,false);
 assert.equal(result.actual_identity_and_membership_verified,false);
 assert.deepEqual(r.events,[reads[0],reads[1],reads[3]]);assert.deepEqual(f.snapshot(),before);
 const mismatch=f.invoke('--verify-open','before-group',{ref:'mismatched'});
 assert.equal(mismatch.status,1);assert.deepEqual(mismatch.events,[reads[0]]);
 const unexpectedlyEnabled=f.invoke('--verify-open','enabled');
 assert.equal(unexpectedlyEnabled.status,1);assert.match(unexpectedlyEnabled.stderr,/CUSTOMER_DISABLED_USER_READBACK_INVALID/);
 assert.deepEqual(unexpectedlyEnabled.events,reads.slice(0,2));assert.deepEqual(f.snapshot(),before);
});
test('lost membership response reconciles an existing link but leaves partial opening on hold',t=>{
 const f=runFixture(t),attempt=f.invoke('--open','unknown-membership');
 assert.equal(attempt.status,2,attempt.stderr);
 assert.equal(JSON.parse(attempt.stderr).last_confirmed_status,'GROUP_CREATED');
 const before=f.snapshot(),r=f.invoke('--verify-open','disabled');
 assert.equal(r.status,2,r.stderr);
 const result=JSON.parse(r.stdout);
 assert.equal(result.status,'ACCOUNT_DISABLED_PREPARATION_INCOMPLETE');
 assert.equal(result.actual_identity_and_membership_verified,true);
 assert.equal(result.configuration_verified,false);
 assert.deepEqual(r.events,[reads[0],reads[1],reads[3],reads[2]]);
 assert.deepEqual(f.snapshot(),before);
});

test('opening binds explicitly approved farm slots to new identity without copying existing field or source',t=>{
 const f=runFixture(t),layout=join(f.dir,'approved-layout.json'),expires=f.expiry,ref=(approval_ref)=>({status:'ACTIVE',approval_ref,valid_until:expires});
 const approved='READ_FIELD_GEOMETRY,READ_FIELD_PROGRAM,WRITE_FIELD_PROGRAM,UPDATE_FIELD,CREATE_PLANNED_SEASON,READ_FIELD_WORK_RECORD,WRITE_FIELD_WORK_RECORD';
 const template={r2_farm_scope:{farm_id:'farm-new',revision:1,status:'ACTIVE',approval_ref:'new-farm',valid_until:expires,field_ids:['PRIMARY','SECONDARY'],second_access:{...ref('read-second'),actions:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM']}},r2_independent_farm_setup:{mode:'TEST_ONLY',...ref('farm-setup'),actions:['READ_SETUP','CONFIRM_FARM_DIRECTORY']},r2_additional_field_reads:[{field_id:'FIELD_3',farm_id:'farm-new',...ref('read-third'),registration:ref('create-third'),boundary_write:ref('boundary-third'),plan_write:ref('plan-third'),first_season_write:ref('season-third'),work_access:ref('work-third')},{field_id:'FIELD_4',farm_id:'farm-new',...ref('read-fourth')}]};
 writeFileSync(layout,JSON.stringify(template));
 const opened=f.invoke('--open','open',{layout,approved});assert.equal(opened.status,0,opened.stderr);
 const result=JSON.parse(opened.stdout),p=JSON.parse(f.snapshot()['owner-land-grants.json']);
 assert.equal(result.status,'ACCOUNT_AND_MEMBERSHIP_OPENED_CONFIG_PREPARED');
 assert.equal(p.subject,subject);assert.equal(p.r2_farm_scope.field_ids[0],result.field_id);
 assert(p.r2_farm_scope.field_ids.every(x=>/^field_customer_[a-f0-9]{32}$/.test(x)));
 assert.equal(p.r2_additional_field_reads.length,2);assert.equal(new Set([...p.r2_farm_scope.field_ids,...p.r2_additional_field_reads.map(x=>x.field_id)]).size,4);
 assert.equal(result.configured_registration_slots.length,1);assert.equal(result.configured_registration_slots[0],p.r2_additional_field_reads[0].field_id);
 assert.equal(p.r2_additional_field_reads[1].plan_write,undefined);assert.equal(p.r2_additional_field_reads[0].resource_access,undefined);
 assert.equal(p.r2_production_science_sources,undefined);assert.equal(p.r2_historical_production,undefined);
 const before=f.snapshot(),checked=f.invoke('--verify-open','enabled',{layout,approved});
 assert.equal(checked.status,0,checked.stderr);assert.deepEqual(checked.events,reads);assert.deepEqual(f.snapshot(),before);
 writeFileSync(layout,JSON.stringify({...template,r2_additional_field_reads:[{...template.r2_additional_field_reads[0],approval_ref:'different'}]}));
 const changed=f.invoke('--verify-open','enabled',{layout,approved});assert.equal(changed.status,1);assert.match(changed.stderr,/CUSTOMER_PREPARED_ATTEMPT_REQUIRED/);assert.deepEqual(f.snapshot(),before);
});
test('opening rejects an unapproved new source, history or unsupported symbolic scope before contacting Keycloak',t=>{
 const f=runFixture(t),layout=join(f.dir,'invalid-layout.json'),expires=f.expiry;
 const template={r2_farm_scope:{farm_id:'farm-new',revision:1,status:'ACTIVE',approval_ref:'new-farm',valid_until:expires,field_ids:['PRIMARY','SECONDARY'],second_access:{status:'ACTIVE',approval_ref:'second',valid_until:expires,actions:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM']}},r2_independent_farm_setup:{mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'setup',valid_until:expires,actions:['CONFIRM_FARM_DIRECTORY']},r2_additional_field_reads:[{field_id:'FIELD_3',farm_id:'farm-new',status:'ACTIVE',approval_ref:'read-third',valid_until:expires}]};
 for(const bad of [{...template,r2_additional_field_reads:[{...template.r2_additional_field_reads[0],history_access:{}}]},{...template,r2_additional_field_reads:[{...template.r2_additional_field_reads[0],field_id:'PRIMARY'}]},{...template,r2_independent_farm_setup:{...template.r2_independent_farm_setup,actions:['CONFIRM_FARM_DIRECTORY','REGISTER_SHARED_STOCK']}},{...template,r2_additional_field_reads:[{...template.r2_additional_field_reads[0],soil_access:{status:'ACTIVE',approval_ref:'test-soil',valid_until:expires}}]}]){
  writeFileSync(layout,JSON.stringify(bad));const r=f.invoke('--open','open',{layout});assert.equal(r.status,1,r.stderr);assert.deepEqual(r.events,[]);assert.match(r.stderr,/CUSTOMER_FARM_LAYOUT_SCOPE_INVALID/);
 }
});
