// Disposable actual Keycloak TLS and native Host integration. No formal clients,
// formal checkpoint, Owner OIDC, business permit, or production credentials.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {request} from 'node:https';
import {once} from 'node:events';
import {createIsolatedKeycloakCredentialBinding} from './adr-formal-credential.mjs';
assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');assert.equal(process.env.GITHUB_EVENT_NAME,'pull_request');assert.equal(process.env.GEOX_RUNTIME_INTEGRATION_TEST_ONLY,'1');
const cfg=JSON.parse(readFileSync(process.argv[2],'utf8')),ca=readFileSync(cfg.ca);
const ids={A01:'geox-runtime-integration-a01',A07:'geox-runtime-integration-a07'};
const root=resolve(process.env.ADR_NATIVE_SOURCE??'');
const imp=p=>import(pathToFileURL(join(root,p)).href);

assert.ok(!process.env.ADR_PILOT_TOKEN_BINDINGS_JSON&&!process.env.ADR_PILOT_BOOTSTRAP_PACKAGE_B64&&!process.env.ADR_PILOT_SYNTHETIC_BOOTSTRAP);
function call(path,{method='GET',token,form,json}={}){
 return new Promise((ok,bad)=>{
  const body=form?new URLSearchParams(form).toString():json?JSON.stringify(json):undefined;
  const req=request({hostname:'127.0.0.1',port:18443,servername:'auth.fdw.localhost',ca,rejectUnauthorized:true,path,method,timeout:10000,headers:{host:'auth.fdw.localhost:18443',...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':form?'application/x-www-form-urlencoded':'application/json','content-length':Buffer.byteLength(body)}:{})}},res=>{
   let s='';res.on('data',v=>{s+=v;if(s.length>262144)req.destroy();});res.on('end',()=>{try{assert.ok([200,201,204].includes(res.statusCode),'KEYCLOAK_ADMIN_HTTP_'+res.statusCode);ok(s?JSON.parse(s):null);}catch{bad(Error('KEYCLOAK_ADMIN_HTTP_'+res.statusCode));}});res.on('error',()=>bad(Error('KEYCLOAK_ADMIN_RESPONSE_FAILED')));
  });req.on('error',()=>bad(Error('KEYCLOAK_ADMIN_TRANSPORT_FAILED')));req.on('timeout',()=>req.destroy());req.end(body);
 });
}
const admin=(await call('/realms/master/protocol/openid-connect/token',{method:'POST',form:{grant_type:'password',client_id:'admin-cli',username:'integration-admin',password:cfg.admin}})).access_token;
// This dedicated private test signs in through the real Manager; the legacy
// service-account/ADR smoke below is a different acceptance lane.
if(process.env.GEOX_ACTUAL_ISOLATED_MANAGER==='1'){
 assert.equal(process.env.GITHUB_REPOSITORY,'liyongshang44-max/farm-decision-workspace');
 assert.equal(process.env.P6_TEST_ONLY,'1');
 assert.equal(process.env.GEOX_REAL_MANAGER_INTEGRATION,'1');
 assert.notEqual(process.env.GEOX_CUSTOMER_ADR_OIDC_INTEGRATION,'1');
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
 assert.equal(typeof admin,'string','ISOLATED_ACTUAL_MANAGER_ADMIN_TOKEN_REQUIRED');
 assert.equal(cfg.site?.username,'fdw-integration-manager');
 const base='/admin/realms/fdw-local';
 const users=await call(base+'/users?username='+encodeURIComponent(cfg.site.username)+'&exact=true',{token:admin});
 assert.equal(users.length,1,'ISOLATED_ACTUAL_MANAGER_UNIQUE_USER_REQUIRED');
 const u=users[0];
 assert.ok(u.username===cfg.site.username&&u.enabled===true&&typeof u.id==='string'&&uuid.test(u.id),'ISOLATED_ACTUAL_MANAGER_ENABLED_UID_REQUIRED');
 const membership=base+'/users/'+u.id+'/groups';
 const previous=await call(membership,{token:admin});
 assert.ok(previous.length===1&&previous[0].path==='/fdw-manager-a','ISOLATED_ACTUAL_MANAGER_INITIAL_GROUP_MISMATCH');
 console.log('ISOLATED_ACTUAL_MANAGER_AUTHENTICATED_ADMIN_USER_READY');
 const name='fdw-customer-'+u.id,path='/'+name;
 await call(base+'/groups',{method:'POST',token:admin,json:{name}});
 const known=await call(base+'/groups?search='+encodeURIComponent(name)+'&exact=true',{token:admin});
 const matches=known.filter(g=>g.name===name&&g.path===path);
 assert.ok(matches.length===1&&typeof matches[0].id==='string'&&uuid.test(matches[0].id),'ISOLATED_ACTUAL_MANAGER_EXACT_GROUP_MISSING');
 const group=matches[0];
 await call(membership+'/'+group.id,{method:'PUT',token:admin});
 const assigned=await call(membership,{token:admin});
 assert.ok(assigned.length===2&&assigned.some(g=>g.path==='/fdw-manager-a')&&assigned.some(g=>g.path===path&&g.id===group.id),'ISOLATED_ACTUAL_MANAGER_EXACT_GROUP_NOT_ASSIGNED');
 writeFileSync(process.argv[2],JSON.stringify({...cfg,subjects:{},site:{...cfg.site,subject:u.id}}),{mode:0o600});
 console.log('ISOLATED_ACTUAL_MANAGER_EXACT_GROUP_READY');
 process.exit(0);
}
// B1 needs actual manager identity only. Never launch ADR or reopen science.
if(process.env.FOP_B1_NATIVE_TEST_ONLY==='1'&&process.env.GITHUB_REPOSITORY==='liyongshang44-max/farm-decision-workspace'&&process.env.GITHUB_HEAD_REF==='acceptance/fop01b-native-b1-private'){
 assert.ok(cfg.site);
 const users=await call('/admin/realms/fdw-local/users?username='+cfg.site.username+'&exact=true',{token:admin});assert.equal(users.length,1);assert.equal(users[0].enabled,true);
 const groups=await call('/admin/realms/fdw-local/users/'+users[0].id+'/groups',{token:admin});assert.ok(groups.some(g=>g.path==='/fdw-manager-a'));
 writeFileSync(process.argv[2],JSON.stringify({...cfg,subjects:{},site:{...cfg.site,subject:users[0].id}}),{mode:0o600});
 console.log('ISOLATED_B1_REAL_MANAGER_IDENTITY_READY_NO_ADR');process.exit(0);
}
const {createDeploymentEnvironment}=await imp('acceptance/deployment/fixture.mjs');
const {createAuthorityRecoveryCheckpoint,restoreAuthorityRecoveryCheckpoint}=await imp('packages/recovery-operations/src/index.mjs');
const {initializePilotRuntime,createPilotHttpServer}=await imp('deploy/adr-pilot-host/server.mjs');
const subjects={},clients={};
for(const ref of Object.keys(ids)){
 const xs=await call('/admin/realms/fdw-local/clients?clientId='+ids[ref],{token:admin});assert.equal(xs.length,1);assert.equal(xs[0].clientId,ids[ref]);assert.equal(xs[0].enabled,true);assert.equal(xs[0].serviceAccountsEnabled,true);
 clients[ref]=xs[0];const u=await call('/admin/realms/fdw-local/clients/'+xs[0].id+'/service-account-user',{token:admin});assert.equal(u.enabled,true);subjects[ref]=u.id;
}
// Reproduce the actual version's audience enforcement with no compatibility
// override. Read only booleans into logs, never JWT or complete responses.
const tokenPath='/realms/fdw-local/protocol/openid-connect/';
async function audienceProbe(ref){
 const form={client_id:ids[ref],client_secret:cfg.secrets[ref]};
 const r=await call(tokenPath+'token',{method:'POST',form:{...form,grant_type:'client_credentials'}});
 const claims=JSON.parse(Buffer.from(r.access_token.split('.')[1],'base64url'));
 assert.equal(claims.sub,subjects[ref]);assert.equal(claims.azp,ids[ref]);
 const aud=Array.isArray(claims.aud)?claims.aud:[claims.aud];
 const live=await call(tokenPath+'token/introspect',{method:'POST',form:{...form,token:r.access_token,token_type_hint:'access_token'}});
 return {ownAudience:aud.includes(ids[ref]),otherAudience:aud.includes(ids[ref==='A01'?'A07':'A01']),active:live.active===true};
}
for(const ref of Object.keys(ids)){
 const before=await audienceProbe(ref);
 assert.deepEqual(before,{ownAudience:false,otherAudience:false,active:false},'BASELINE_AUDIENCE_DENIAL_NOT_REPRODUCED_'+ref);
 console.log(JSON.stringify({status:'ACTUAL_KEYCLOAK_SELF_AUDIENCE_MISSING_INTROSPECTION_DENIED',ref,...before}));
 // Only the test client's own audience. No compatibility flag or broad audience.
 await call('/admin/realms/fdw-local/clients/'+clients[ref].id+'/protocol-mappers/models',{method:'POST',token:admin,json:{name:'self-introspection-audience',protocol:'openid-connect',protocolMapper:'oidc-audience-mapper',config:{'included.client.audience':ids[ref],'access.token.claim':'true','id.token.claim':'false','introspection.token.claim':'true'}}});
 const after=await audienceProbe(ref);
 assert.deepEqual(after,{ownAudience:true,otherAudience:false,active:true},'SELF_AUDIENCE_CORRECTION_NOT_ESTABLISHED_'+ref);
 console.log(JSON.stringify({status:'ACTUAL_KEYCLOAK_SELF_AUDIENCE_CORRECTION_PASS',ref,...after}));
}
const env=createDeploymentEnvironment('runtime-integration-test');
const initial=createAuthorityRecoveryCheckpoint({ledger:env.ledger,capturedAt:new Date().toISOString()});
for(let round=1;round<=2;round++){
 const dir=mkdtempSync(join(tmpdir(),'geox-isolated-keycloak-')),statePath=join(dir,'state.json'),snapshotDir=join(dir,'snapshots');let host,binding,active=true;
 try{
  writeFileSync(statePath,JSON.stringify({checkpoint:initial,metadata:{mode:'TEST_ONLY_GEOX_RUNTIME_INTEGRATION',idempotency:{},workbenchAccess:{}}}),{flag:'wx'});
  const native=await initializePilotRuntime({statePath,snapshotDir,allowSyntheticBootstrap:false});
  binding=await createIsolatedKeycloakCredentialBinding({runtime:native,subjects,clientSecrets:cfg.secrets,ca,isCurrent:async()=>active,validUntilMs:Date.now()+120000});
  assert.equal(native.tokenBindings.size,0);
  host=createPilotHttpServer(native);host.listen(0,'127.0.0.1');await once(host,'listening');const origin='http://127.0.0.1:'+host.address().port;
  assert.equal((await fetch(origin+'/healthz')).status,200);
  const before=await fetch(origin+'/ready');assert.equal(before.status,503);assert.equal((await before.json()).reason,'TOKEN_BINDINGS_REQUIRED');
  const a=await binding.getCredential('A01'),b=await binding.getCredential('A07');assert.ok(a&&b&&a!==b);assert.equal(native.tokenBindings.get(a).principalId,subjects.A01);assert.equal(native.tokenBindings.get(b).principalId,subjects.A07);
  assert.equal((await fetch(origin+'/ready')).status,200);
  const denied=await fetch(origin+'/v1/decision-problems',{method:'POST',headers:{authorization:'Bearer '+b,'content-type':'application/json'},body:'{}'});assert.equal(denied.status,404);assert.equal((await denied.json()).code,'HTTP_OPERATION_NOT_ALLOWED');
  if(round===2){
   // Actual client disabled on the isolated Keycloak server, not a mock.
   await call('/admin/realms/fdw-local/clients/'+clients.A07.id,{method:'PUT',token:admin,json:{...clients.A07,enabled:false}});
   const readback=await call('/admin/realms/fdw-local/clients/'+clients.A07.id,{token:admin});assert.equal(readback.enabled,false);
   assert.equal(await binding.getCredential('A07'),null);assert.equal(native.tokenBindings.size,0);
  }else{active=false;assert.equal(await binding.getCredential('A07'),null);assert.equal(native.tokenBindings.size,0);}
  assert.equal(native.tokenOperationPolicies.size,0);assert.equal((await fetch(origin+'/ready')).status,503);
  const restored=restoreAuthorityRecoveryCheckpoint(JSON.parse(readFileSync(statePath,'utf8')).checkpoint);assert.equal(restored.report.recordCount,initial.snapshot.records.length);
  console.log(JSON.stringify({status:'REAL_KEYCLOAK_NATIVE_HOST_TEST_ONLY_PASS',round,tls:true,actual_client_credentials:true,jwt:true,introspection:true,private_binding:true,readiness_without_binding:503,readiness_with_binding:200,revocation:true,business_writes:0}));
 }finally{binding?.close();if(host)await new Promise(ok=>host.close(ok));rmSync(dir,{recursive:true,force:true});}
}

// Only the disposable service account is re-enabled for subsequent isolated
// business fixture runs; no formal identity is reachable here.
await call('/admin/realms/fdw-local/clients/'+clients.A07.id,{method:'PUT',token:admin,json:{...clients.A07,enabled:true}});
assert.equal((await call('/admin/realms/fdw-local/clients/'+clients.A07.id,{token:admin})).enabled,true);
let site;
if(cfg.site){
 const siteUsers=await call('/admin/realms/fdw-local/users?username='+cfg.site.username+'&exact=true',{token:admin});
 assert.equal(siteUsers.length,1);assert.equal(siteUsers[0].enabled,true);
 const membership=await call('/admin/realms/fdw-local/users/'+siteUsers[0].id+'/groups',{token:admin});
 assert.ok(membership.some(g=>g.path==='/fdw-manager-a'));
 site={...cfg.site,subject:siteUsers[0].id};
}
writeFileSync(process.argv[2],JSON.stringify({...cfg,subjects,...(site?{site}:{})}),{mode:0o600});
console.log('ISOLATED_SERVICE_IDENTITIES_READY_FOR_NATIVE_BUSINESS_FIXTURE');
