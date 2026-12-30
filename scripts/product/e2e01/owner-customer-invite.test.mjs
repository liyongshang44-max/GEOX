import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,statSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {startOwnerCustomerInvite,createOwnerApprovedCustomerProvisionerV1} from './owner-customer-invite.mjs';

test('local Owner invitation rejects missing action scope and survives a failed exact opening without retrying',async t=>{
 const d=mkdtempSync(join(tmpdir(),'geox-owner-invite-boundary-')),config=join(d,'existing.json'),out=join(d,'customer');
 // Invalid existing config intentionally fails before any identity-server request.
 writeFileSync(config,'{}');
 const {server,url}=await startOwnerCustomerInvite({existingConfig:config,outputDirectory:out,approvalRef:'TEST_ONLY_BOUNDARY',expiresAt:new Date(Date.now()+3600000).toISOString(),actions:'READ_FIELD_GEOMETRY',env:{...process.env,GEOX_FDW_ADMIN_USERNAME:'isolated',GEOX_FDW_ADMIN_PASSWORD:'fixture_admin',GEOX_CUSTOMER_TEMP_PASSWORD:'fixture_temp_password'}});
 t.after(async()=>{await new Promise(ok=>server.close(ok));rmSync(d,{recursive:true,force:true});});
 const x=new URL(url),origin=x.origin,cap=x.hash.slice(1),body={username:'geox-customer-test',farmName:'TEST_ONLY farm',confirm:true};
 const post=(route,body,originHeader=origin,token=cap)=>fetch(origin+route,{method:'POST',headers:{origin:originHeader,'content-type':'application/json','x-geox-owner-capability':token},body:JSON.stringify(body)});
 assert.equal((await fetch(origin+'/scope')).status,403);
 assert.equal((await post('/open',body,'https://untrusted.example')).status,403);
 assert.equal((await post('/open',body,origin,'not-owner')).status,403);
 assert.equal((await post('/open',{...body,confirm:false})).status,400);
 assert.equal((await post('/open',{...body,actions:'WRITE_FIELD_PROGRAM'})).status,400);
 const scope=await(await fetch(origin+'/scope',{headers:{'x-geox-owner-capability':cap}})).json();assert.deepEqual(scope.scope.field_actions,['READ_FIELD_GEOMETRY']);
 const failed=await post('/open',body);assert.equal(failed.status,409);assert.equal((await failed.json()).attempted,true);
 const repeat=await post('/open',body);assert.equal(repeat.status,409);assert.equal((await repeat.json()).status,'OWNER_INVITATION_ALREADY_ATTEMPTED');
 assert.equal((await post('/verify',{})).status,409);
 assert.equal(existsSync(out),false);
});


// The following mock transport verifies the exact existing Keycloak custody
// contract. It is not an actual identity server or a customer account.
function approvedRequestFixture(t,{revokeDuringMembership=false}={}){
 const d=mkdtempSync(join(tmpdir(),'geox-approved-request-')),config=join(d,'original.json'),out=join(d,'customer');
 t.after(()=>rmSync(d,{recursive:true,force:true}));
 writeFileSync(config,JSON.stringify({fdwKit:'kit',subject:'30000000-0000-4000-8000-000000000003',migrationSubject:'a',migrationSource:'b',migrationPhysical:'c'}));
 const sha=x=>createHash('sha256').update(x).digest('hex'),request={request_id:'TEST_ONLY-request-exact',username:'geox-customer-approved',farmName:'TEST_ONLY approved farm'};
 const approval={schema:'geox.local-owner-customer-invitation.v1',mode:'TEST_ONLY',status:'ACTIVE',request_id:request.request_id,username:request.username,farm_name:request.farmName,
  approval_ref:'TEST_ONLY-owner-invitation',expires_at:new Date(Date.now()+3600000).toISOString(),field_actions:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM'],
  existing_config_sha256:sha(readFileSync(config)),farm_layout_sha256:null,output_directory_sha256:sha(out),production_hold:true,physical_execution:false};
 let current=approval,created=false,joined=false,enabled=false;const events=[];
 const subject='10000000-0000-4000-8000-000000000001',group='20000000-0000-4000-8000-000000000002',prefix='/admin/realms/fdw-local',userPath=prefix+'/users/'+subject,groupPath=prefix+'/groups/'+group;
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   const loc=new URL(url),path=loc.pathname,m=options.method;assert.equal(loc.origin,'https://auth.fdw.localhost:18443');assert.equal(options.redirect,'error');events.push(m+' '+path);
   const resp=(code,headers)=>new Response(null,{status:code,headers});
   if(path==='/realms/master/protocol/openid-connect/token')return Response.json({access_token:'fixture-admin-token'});
   assert.equal(options.headers.authorization,'Bearer fixture-admin-token');
   if(path===prefix+'/users'&&m==='GET')return Response.json(created?[{id:subject,username:request.username,enabled}]:[]);
   if(path===prefix+'/users'&&m==='POST'){assert.equal(JSON.parse(options.body).enabled,false);created=true;return resp(201,{location:loc.origin+userPath});}
   if(path===userPath&&m==='GET')return Response.json({id:subject,username:request.username,enabled});
   if(path===prefix+'/groups'&&m==='GET')return Response.json([]);
   if(path===prefix+'/groups'&&m==='POST')return resp(201,{location:loc.origin+groupPath});
   if(path===groupPath&&m==='GET')return Response.json({id:group,path:'/fdw-customer-'+subject});
   if(path===userPath+'/groups/'+group&&m==='PUT'){joined=true;if(revokeDuringMembership)current={...approval,status:'REVOKED'};return resp(204);}
   if(path===userPath+'/groups'&&m==='GET')return Response.json(joined?[{id:group,path:'/fdw-customer-'+subject}]:[]);
   if(path===userPath&&m==='PUT'){assert.equal(joined,true);assert.equal(JSON.parse(readFileSync(join(out,'OPENING.json'),'utf8')).status,'CONFIG_PREPARED_USER_DISABLED');enabled=true;return resp(204);}
   throw Error('unexpected '+m+' '+path);
 });
 const env={...process.env,GEOX_FDW_ADMIN_USERNAME:'fixture-admin',GEOX_FDW_ADMIN_PASSWORD:'fixture-password',GEOX_CUSTOMER_TEMP_PASSWORD:'fixture-temp-password'};
 const create=(reader=id=>id===request.request_id?current:null,envOverride=env)=>createOwnerApprovedCustomerProvisionerV1({existingConfig:config,outputDirectory:out,env:envOverride,readApproval:reader});
 return {create,request,approval,events,out,config,subject,group,env,update:x=>{current=x;},enabled:()=>enabled};
}
test('trusted preapproved exact request uses original opening and read-only verify; mismatch, duplicate and extra authority are refused',async t=>{
 const f=approvedRequestFixture(t),p=f.create();
 for(const forged of [{...f.request,farmName:'different'},{...f.request,username:'geox-customer-different'},{...f.request,request_id:'different-id'},{...f.request,field_actions:['WRITE_FIELD_PROGRAM']}])await assert.rejects(p.open(forged),/APPROVAL_NOT_CURRENT/);
 f.update(null);await assert.rejects(p.open(f.request),/APPROVAL_NOT_CURRENT/);
 f.update({...f.approval,expires_at:'2020-01-01T00:00:00Z'});await assert.rejects(p.open(f.request),/APPROVAL_NOT_CURRENT/);
 f.update({...f.approval,physical_execution:true});await assert.rejects(p.open(f.request),/APPROVAL_NOT_CURRENT/);
 assert.deepEqual(f.events,[]);assert.equal(existsSync(f.out),false);f.update(f.approval);
 const opened=await p.open(f.request);assert.equal(opened.exitCode,0);assert.equal(opened.receipt.status,'ACCOUNT_AND_MEMBERSHIP_OPENED_CONFIG_PREPARED');assert.equal(opened.receipt.opening_request_id,f.request.request_id);assert.equal(opened.receipt.subject,f.subject);assert.match(opened.receipt.field_id,/^field_customer_[a-f0-9]{32}$/);assert.equal(opened.receipt.service_started,false);assert.equal(opened.receipt.database_written,false);
 const policy=JSON.parse(readFileSync(join(f.out,'owner-land-grants.json'),'utf8'));assert.equal(policy.subject,f.subject);assert.deepEqual(policy.field_grants,f.approval.field_actions);assert.equal(policy.r2_production_science_sources,undefined);assert.equal(policy.r2_historical_production,undefined);assert.equal(policy.r2_local_device_display,undefined);
 if(process.platform!=='win32')for(const x of ['owner-land-grants.json','config.json','OPENING.json'])assert.equal(statSync(join(f.out,x)).mode&0o777,0o600);
 const n=f.events.length;await assert.rejects(p.open(f.request),/ALREADY_ATTEMPTED/);assert.equal(f.events.length,n);
 const before=readFileSync(join(f.out,'OPENING.json'),'utf8'),verify=await p.verify(f.request);assert.equal(verify.exitCode,0);assert.equal(verify.receipt.account_enabled,true);assert(f.events.slice(n+1).every(x=>x.startsWith('GET ')));assert.equal(readFileSync(join(f.out,'OPENING.json'),'utf8'),before);
});
test('revoked live admission during exact remote opening stops before configuration and activation; no retry',async t=>{
 const f=approvedRequestFixture(t,{revokeDuringMembership:true}),p=f.create(),result=await p.open(f.request);
 assert.equal(result.exitCode,2);assert.equal(result.receipt.status,'HOLD_READ_BACK_EXISTING_ATTEMPT');assert.equal(result.receipt.error,'CUSTOMER_PROVISIONING_APPROVAL_NOT_CURRENT');
 assert.equal(f.enabled(),false);assert.equal(existsSync(join(f.out,'owner-land-grants.json')),false);assert.equal(existsSync(join(f.out,'config.json')),false);
 const n=f.events.length;await assert.rejects(p.verify(f.request),/APPROVAL_NOT_CURRENT/);assert.equal(f.events.length,n);
 f.update(f.approval);await assert.rejects(p.open(f.request),/ALREADY_ATTEMPTED/);assert.equal(f.events.length,n);
});
test('trusted function rejects missing administrator or changed configuration before any identity request',async t=>{
 const f=approvedRequestFixture(t);
 assert.throws(()=>f.create(undefined,{...f.env,GEOX_FDW_ADMIN_PASSWORD:''}),/OWNER_LOCAL_INVITE_INPUT_REQUIRED/);
 const p=f.create();writeFileSync(f.config,'{}');await assert.rejects(p.open(f.request),/APPROVAL_NOT_CURRENT/);assert.deepEqual(f.events,[]);assert.equal(existsSync(f.out),false);
});
