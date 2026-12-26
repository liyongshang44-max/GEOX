import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startOwnerCustomerInvite} from './owner-customer-invite.mjs';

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
