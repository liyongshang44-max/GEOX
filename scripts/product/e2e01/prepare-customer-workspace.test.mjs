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
 function invoke(flag,mode,{ref='owner-approval-march',time=expiry}={}){
  writeFileSync(events,'');
  const r=spawnSync(process.execPath,['--import',mock,script,flag,original,out,username,farm,time,ref,'READ_FIELD_GEOMETRY,READ_FIELD_PROGRAM'],{encoding:'utf8',
   env:{...process.env,OPEN_TEST_MODE:mode,OPEN_TEST_EVENTS:events,OPEN_TEST_RECEIPT:receipt,GEOX_FDW_ADMIN_USERNAME:'fixture-admin',GEOX_FDW_ADMIN_PASSWORD:'fixture-admin-password',GEOX_CUSTOMER_TEMP_PASSWORD:flag==='--open'?'fixture-temporary-pass':''}});
  assert.equal(r.error,undefined);
  return {status:r.status,stdout:r.stdout,stderr:r.stderr,events:readFileSync(events,'utf8').trim().split('\n').filter(Boolean)};
 }
 const snapshot=()=>Object.fromEntries(readdirSync(out).sort().map(x=>[x,readFileSync(join(out,x),'utf8')]));
 const open=()=>{const r=invoke('--open','open');assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).status,'ACCOUNT_AND_MEMBERSHIP_OPENED_CONFIG_PREPARED');};
 return {out,invoke,snapshot,open,policy,receipt};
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
