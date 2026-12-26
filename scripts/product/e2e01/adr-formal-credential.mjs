// Formal local credential candidate. Not an activation tool or public issuer.
import {request as httpsRequest} from 'node:https';
import {createPublicKey,verify,randomBytes,X509Certificate,createHash} from 'node:crypto';
import {canonical} from './adr-private-admission.mjs';
export const formalMode='GEOX_E2E01_FORMAL_LOCAL_PILOT';
const issuer='https://auth.fdw.localhost:18443/realms/fdw-local';
const realm='/realms/fdw-local/protocol/openid-connect/';
const checkpoint='sha256:9a89440e8d044223232dc72faca88d03ce95418881ee2c0f46a8fce44dd91b54';
const rightsEnd=Date.parse('2026-12-05T10:44:58.383Z');
const fixed=Object.freeze({
 A01:Object.freeze({clientId:'geox-adr-e2e01-a01-local-v1',subject:'7d227ff8-f193-44ca-b56e-20fec0988f7f',operations:Object.freeze(['createDecisionProblem'])}),
 A07:Object.freeze({clientId:'geox-adr-e2e01-a07-local-v1',subject:'857c0705-3019-4628-b4f8-aba6bcfe8d23',operations:Object.freeze(['executeKnowledgeRetrieval','resolveCustomerEvidence'])})
});
const principal=x=>({principalId:x.subject,type:'SERVICE_ACCOUNT',organizationId:'org_geox',tenantId:'tenant_geox_e2e01',programIds:['program_geox_e2e01']});
const principalKey=x=>JSON.stringify(principal(x));
// Only allowlisted stage/category/status may escape; never propagate provider
// messages, tokens, secrets, response bodies or nested causes.
const categories=new Set(['CHECK_DENIED','HTTP_STATUS','RESPONSE_INVALID','RESPONSE_TOO_LARGE','TRANSPORT_FAILED','TLS_DENIED','TIMEOUT','JWT_FORMAT','JWT_HEADER','JWT_SIGNATURE','JWT_ISSUER','JWT_SUBJECT','JWT_CLIENT','JWT_TIME','TOKEN_RESPONSE','INTROSPECTION_INACTIVE','INTROSPECTION_SUBJECT','INTROSPECTION_CLIENT','INTROSPECTION_ISSUER','INTROSPECTION_TIME','UNEXPECTED']);
class CredentialFault extends Error{
 constructor(category,status){super('E2E01_FORMAL_CREDENTIAL_'+category);this.category=category;this.httpStatus=Number.isInteger(status)&&status>=100&&status<=599?status:null;}
}
const need=(x,category='CHECK_DENIED')=>{if(!x)throw new CredentialFault(category);};
class StageFault extends Error{
 constructor(stage,e){const category=e instanceof CredentialFault&&categories.has(e.category)?e.category:'UNEXPECTED';const status=e instanceof CredentialFault?e.httpStatus:null;super('E2E01_FORMAL_CREDENTIAL_ADMISSION_FAILED__'+stage+'__'+category+(status?'__HTTP_'+status:''));this.stage=stage;this.category=category;this.httpStatus=status;}
}
async function atStage(stage,fn){try{return await fn();}catch(e){throw new StageFault(stage,e);}}
const hash=x=>typeof x==='string'&&/^sha256:[a-f0-9]{64}$/.test(x);
const same=(a,b)=>canonical(a)===canonical(b);
const safeSecret=x=>typeof x==='string'&&x.length>=16&&x.length<=512&&!/[\x00-\x20\x7f]/.test(x);
const sameKeys=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&same(Object.keys(x).sort(),[...keys].sort());
export function createLocalKeycloakServiceTransport(ca){
 // Production trust anchor is unchanged and cannot be supplied by a test profile.
 const cert=new X509Certificate(ca);
 need(cert.fingerprint.replaceAll(':','')==='9DDB1DE78D7FFE64A78C8FF70AD48696F8569400');
 return keycloakTransport(ca);
}
function keycloakTransport(ca){
 return (endpoint,form)=>new Promise((ok,bad)=>{
  try{
   need(['certs','token','token/introspect'].includes(endpoint)&&(endpoint==='certs'?form===undefined:!!form));
   const body=form?Buffer.from(new URLSearchParams(form).toString()):null;
   const req=httpsRequest({hostname:'127.0.0.1',port:18443,servername:'auth.fdw.localhost',path:realm+endpoint,method:body?'POST':'GET',ca,rejectUnauthorized:true,timeout:5000,headers:{host:'auth.fdw.localhost:18443',accept:'application/json',...(body?{'content-type':'application/x-www-form-urlencoded','content-length':body.length}:{})}},res=>{
    let n=0;const chunks=[];
    res.on('data',v=>{n+=v.length;if(n>262144){bad(new CredentialFault('RESPONSE_TOO_LARGE'));req.destroy();}else chunks.push(v);});
    res.on('end',()=>{try{if(res.statusCode!==200)throw new CredentialFault('HTTP_STATUS',res.statusCode);need(n<=262144,'RESPONSE_TOO_LARGE');let json;try{json=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new CredentialFault('RESPONSE_INVALID',res.statusCode);}ok(json);}catch(e){bad(e);}});
    res.on('error',()=>bad(new CredentialFault('TRANSPORT_FAILED')));
   });
   req.on('timeout',()=>{bad(new CredentialFault('TIMEOUT'));req.destroy();});req.on('error',e=>bad(new CredentialFault(['ERR_TLS_CERT_ALTNAME_INVALID','CERT_HAS_EXPIRED','DEPTH_ZERO_SELF_SIGNED_CERT','SELF_SIGNED_CERT_IN_CHAIN','UNABLE_TO_VERIFY_LEAF_SIGNATURE','UNABLE_TO_GET_ISSUER_CERT_LOCALLY'].includes(e.code)?'TLS_DENIED':'TRANSPORT_FAILED')));req.end(body??undefined);
  }catch(e){bad(e instanceof CredentialFault?e:new CredentialFault('UNEXPECTED'));}
 });
}
function jwtProof(token,jwks,client,now){
 need(typeof token==='string'&&token.length<=32768&&token.split('.').length===3,'JWT_FORMAT');
 const [h,p,s]=token.split('.');let header,claims;
 try{header=JSON.parse(Buffer.from(h,'base64url'));claims=JSON.parse(Buffer.from(p,'base64url'));}catch{throw new CredentialFault('JWT_FORMAT');}
 need(header?.alg==='RS256'&&typeof header.kid==='string'&&Array.isArray(jwks?.keys),'JWT_HEADER');
 const keys=jwks.keys.filter(k=>k.kid===header.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256')&&(!k.use||k.use==='sig'));
 need(keys.length===1&&verify('RSA-SHA256',Buffer.from(h+'.'+p),createPublicKey({key:keys[0],format:'jwk'}),Buffer.from(s,'base64url')),'JWT_SIGNATURE');
 need(claims?.iss===issuer,'JWT_ISSUER');need(claims.sub===client.subject,'JWT_SUBJECT');need(claims.azp===client.clientId,'JWT_CLIENT');
 need(Number.isInteger(claims.exp)&&Number.isInteger(claims.iat)&&claims.exp*1000>now&&claims.iat*1000<=now+10000&&claims.iat*1000>=now-60000&&(!claims.nbf||claims.nbf*1000<=now),'JWT_TIME');
 return claims.exp*1000;
}
// Only explicit trusted composition can call this. The permit must have been
// verified by an independent local run-admission loader; it is NOT the
// conditional display preparation approval. Client secrets are provided by
// the authorized local operator after activation, never read from environment.
export async function createFormalPrivateCredentialBinding({runtime,expectedPermit,readRunAdmission,clientSecrets,ca,clock=Date.now,requestJson}){
 const permit=structuredClone(expectedPermit);
 need(runtime?.ready===true&&runtime.metadata?.mode===formalMode&&runtime.metadata.runAdmissionRef===permit?.approval_ref&&runtime.tokenBindings instanceof Map&&runtime.tokenBindings.size===0&&runtime.tokenOperationPolicies instanceof Map&&runtime.tokenOperationPolicies.size===0);
 need(sameKeys(permit,['status','decision','approval_ref','checkpoint_sha256','valid_until','manager_execution_authorized','pilot_authorized','service_clients_enabled_authorized','viewer_jurisdiction'])&&permit.status==='ACTIVE'&&permit.decision==='AUTHORIZE_E2E01_FORMAL_LOCAL_RUN'&&hash(permit.approval_ref)&&permit.checkpoint_sha256===checkpoint&&permit.manager_execution_authorized===true&&permit.pilot_authorized===true&&permit.service_clients_enabled_authorized===true&&permit.viewer_jurisdiction==='CN');
 const end=Date.parse(permit.valid_until);
 need(Number.isFinite(end)&&end>clock()&&end<=rightsEnd&&end<=clock()+3600000&&typeof readRunAdmission==='function');
 need(sameKeys(clientSecrets,['A01','A07'])&&safeSecret(clientSecrets.A01)&&safeSecret(clientSecrets.A07)&&clientSecrets.A01!==clientSecrets.A07);
 const transport=requestJson??createLocalKeycloakServiceTransport(ca);
 return createCredentialSession({runtime,clientSecrets,clock,transport,end,readRunAdmission,permit,clients:fixed,toPrincipal:principal});
}
async function createCredentialSession({runtime,clientSecrets,clock,transport,end,readRunAdmission,permit,clients,toPrincipal}){
 const principalKey=x=>JSON.stringify(toPrincipal(x));
 const secrets=new Map(Object.entries(clientSecrets)),access=new Map(),issued=new Map(),timers=new Map(),tokens=runtime.tokenBindings,policies=runtime.tokenOperationPolicies;
 let closed=false,expiryTimer;
 const remove=ref=>{const token=issued.get(ref);if(token)tokens.delete(token);issued.delete(ref);clearTimeout(timers.get(ref));timers.delete(ref);};
 const close=()=>{closed=true;for(const ref of Object.keys(clients)){remove(ref);policies.delete(principalKey(clients[ref]));}access.clear();secrets.clear();clearTimeout(expiryTimer);};
 async function current(){need(!closed&&runtime.ready&&!runtime.persistenceFault&&clock()<end&&same(await readRunAdmission(),permit)&&!closed&&clock()<end);}
 async function inspect(ref,token,exp){
  const x=clients[ref],now=clock();
  const live=await transport('token/introspect',{client_id:x.clientId,client_secret:secrets.get(ref),token,token_type_hint:'access_token'});
  // Introspection identifies the same client and actual subject. No substitution
  // of a manager token, historical compiler or another service principal.
  need(live?.active===true,'INTROSPECTION_INACTIVE');need(live.sub===x.subject,'INTROSPECTION_SUBJECT');need((live.client_id??live.azp)===x.clientId,'INTROSPECTION_CLIENT');need(!live.iss||live.iss===issuer,'INTROSPECTION_ISSUER');need(Number.isInteger(live.exp)&&live.exp*1000>now&&live.exp*1000<=exp,'INTROSPECTION_TIME');
  return Math.min(exp,live.exp*1000);
 }
 async function authenticate(ref){
  await atStage('CURRENT_ADMISSION_CHECK',current);const x=clients[ref];
  const r=await atStage(ref+'_CLIENT_AUTHENTICATION',async()=>{const v=await transport('token',{grant_type:'client_credentials',client_id:x.clientId,client_secret:secrets.get(ref)});need(typeof v?.token_type==='string'&&v.token_type.toLowerCase()==='bearer'&&Number.isFinite(v.expires_in)&&v.expires_in>0,'TOKEN_RESPONSE');return v;});
  const t=r.access_token,exp=await atStage(ref+'_JWT_VERIFICATION',async()=>Math.min(jwtProof(t,await transport('certs'),x,clock()),clock()+r.expires_in*1000));
  const valid=await atStage(ref+'_TOKEN_INTROSPECTION',async()=>{const v=await inspect(ref,t,exp+1000);need(v>clock(),'INTROSPECTION_TIME');return v;});await atStage('CURRENT_ADMISSION_CHECK',current);
  access.set(ref,{token:t,exp:Math.min(exp,valid)});
 }
 try{
  await atStage('CURRENT_ADMISSION_CHECK',current);
  // Successful Keycloak client_credentials + verified exact subject on BOTH
  // clients is required before any native Host bearer is installed.
  await authenticate('A01');await authenticate('A07');await atStage('CURRENT_ADMISSION_CHECK',current);
  await atStage('PRIVATE_HOST_BINDING',async()=>{for(const x of Object.values(clients))policies.set(principalKey(x),[...x.operations]);});
  expiryTimer=setTimeout(close,Math.max(1,end-clock()));expiryTimer.unref?.();
  return Object.freeze({
   async getCredential(ref){
    try{
     need(Object.hasOwn(clients,ref));await atStage('CURRENT_ADMISSION_CHECK',current);let a=access.get(ref);
     if(!a||a.exp-clock()<15000){await authenticate(ref);a=access.get(ref);}
     const valid=await atStage(ref+'_TOKEN_INTROSPECTION',()=>inspect(ref,a.token,a.exp+1000));await atStage('CURRENT_ADMISSION_CHECK',current);
     const until=Math.min(valid,a.exp,end,clock()+15000);need(until>clock());
     remove(ref);const token=randomBytes(32).toString('base64url');tokens.set(token,toPrincipal(clients[ref]));issued.set(ref,token);
     const timer=setTimeout(()=>{if(issued.get(ref)===token)remove(ref);},Math.max(1,until-clock()));timer.unref?.();timers.set(ref,timer);return token;
    }catch(e){close();if(e instanceof StageFault)console.error(e.message);return null;}
   },
   close
  });
 }catch(e){close();throw e instanceof StageFault?e:new StageFault('PRIVATE_HOST_BINDING',e);}
}

// Only disposable GitHub-hosted pull-request infrastructure may use this entry.
// It cannot bind a formal runtime or any of the reserved production clients.
export async function createIsolatedKeycloakCredentialBinding({runtime,subjects,clientSecrets,ca,isCurrent,validUntilMs,contextIntegration=false,evidenceIntegration=false}){
 const mode='TEST_ONLY_GEOX_RUNTIME_INTEGRATION';
 need(process.env.GITHUB_ACTIONS==='true'&&process.env.RUNNER_ENVIRONMENT==='github-hosted'&&process.env.GITHUB_EVENT_NAME==='pull_request'&&process.env.GEOX_RUNTIME_INTEGRATION_TEST_ONLY==='1');
 need(runtime?.ready===true&&runtime.metadata?.mode===mode&&runtime.tokenBindings instanceof Map&&runtime.tokenBindings.size===0&&runtime.tokenOperationPolicies instanceof Map&&runtime.tokenOperationPolicies.size===0);
 need(sameKeys(subjects,['A01','A07'])&&Object.values(subjects).every(s=>typeof s==='string'&&/^[a-f0-9-]{36}$/.test(s)&&!Object.values(fixed).some(x=>x.subject===s))&&subjects.A01!==subjects.A07);
 need(sameKeys(clientSecrets,['A01','A07'])&&safeSecret(clientSecrets.A01)&&safeSecret(clientSecrets.A07)&&clientSecrets.A01!==clientSecrets.A07);
 need(Number.isFinite(validUntilMs)&&validUntilMs>Date.now()&&validUntilMs<=Date.now()+600000&&typeof isCurrent==='function');
 const cert=new X509Certificate(ca);need(cert.fingerprint.replaceAll(':','')!=='9DDB1DE78D7FFE64A78C8FF70AD48696F8569400');
 need(typeof contextIntegration==='boolean'&&typeof evidenceIntegration==='boolean');
 need(!evidenceIntegration||(contextIntegration&&process.env.GEOX_T13_DUAL_CROP_JOINT==='1'&&process.env.GITHUB_REPOSITORY==='liyongshang44-max/farm-decision-workspace'));
 const clients={A01:{clientId:'geox-runtime-integration-a01',subject:subjects.A01,operations:contextIntegration?['createDecisionProblem','createContextDatum','createAuthorizedContextReference','resolveContextReference','createContextManifest']:fixed.A01.operations},A07:{clientId:'geox-runtime-integration-a07',subject:subjects.A07,operations:contextIntegration?['executeKnowledgeRetrieval','createApplicabilityAssessment',...(evidenceIntegration?['resolveCustomerEvidence']:[])]:fixed.A07.operations}};
 const permit={status:'TEST_ONLY_GEOX_RUNTIME_INTEGRATION'};
 return createCredentialSession({runtime,clientSecrets,clock:Date.now,transport:keycloakTransport(ca),end:validUntilMs,readRunAdmission:async()=>await isCurrent()?permit:null,permit,clients,toPrincipal:x=>({principalId:x.subject,type:'SERVICE_ACCOUNT',organizationId:'org-a',tenantId:'tenant-a',programIds:['pilot-a']})});
}

// Dedicated disposable autonomous service identity. Reuses the pinned TLS,
// signature and live introspection transport above; it never exchanges or
// accepts a HUMAN token, reserved A01/A07 client, or real FDW account.
export function createIsolatedAutonomousKeycloakServiceIdentityV1({client,ca,canonicalTenantRef,membershipRef,mappingVersion,readDirectory,clock=Date.now}){
 const ownId='geox-autonomous-fop-integration',audience='geox-autonomous-fop-test-only';
 need(process.env.GITHUB_ACTIONS==='true'&&process.env.RUNNER_ENVIRONMENT==='github-hosted'&&process.env.GITHUB_EVENT_NAME==='pull_request'&&
  process.env.GITHUB_REPOSITORY==='liyongshang44-max/farm-decision-workspace'&&process.env.GITHUB_HEAD_REF==='acceptance/fop01b-native-b1-private'&&
  process.env.GEOX_RUNTIME_INTEGRATION_TEST_ONLY==='1'&&process.env.FOP_B7_NATIVE_AUTONOMOUS_TEST_ONLY==='1'&&process.env.NODE_ENV!=='production');
 need(client?.clientId===ownId&&typeof client.subject==='string'&&/^[a-f0-9-]{36}$/.test(client.subject)&&!Object.values(fixed).some(x=>x.subject===client.subject)&&safeSecret(client.secret));
 need(canonicalTenantRef?.issuer===issuer&&membershipRef?.issuer===issuer&&typeof mappingVersion==='string'&&typeof readDirectory==='function'&&typeof clock==='function');
 const cert=new X509Certificate(ca);need(cert.fingerprint.replaceAll(':','')!=='9DDB1DE78D7FFE64A78C8FF70AD48696F8569400');
 const transport=keycloakTransport(ca),clients={client_id:ownId,client_secret:client.secret};
 const tenant=structuredClone(canonicalTenantRef),membership=structuredClone(membershipRef),contexts=new WeakMap();
 let closed=false,cached=null;
 const current=()=>{
  const d=readDirectory(),end=Date.parse(d?.valid_until??'');
  need(!closed&&d?.status==='ACTIVE'&&d.issuer===issuer&&d.subject===client.subject&&d.principal_kind==='SERVICE_ACCOUNT'&&d.mapping_version===mappingVersion&&
   same(d.canonical_tenant_ref,tenant)&&same(d.membership_ref,membership)&&Number.isFinite(end)&&end>clock()&&end<=clock()+600000);
  return end;
 };
 const verifyService=async(token)=>{
  const limit=current(),now=clock();
  const exp=jwtProof(token,await transport('certs'),client,now);
  const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url'));
  const aud=Array.isArray(claims.aud)?claims.aud:[claims.aud];
  need(claims.principal_kind==='SERVICE_ACCOUNT'&&aud.includes(ownId)&&aud.includes(audience)&&!aud.includes('fdw-business')&&!aud.includes('fdw-site'),'JWT_CLIENT');
  const live=await transport('token/introspect',{...clients,token,token_type_hint:'access_token'});
  need(live?.active===true,'INTROSPECTION_INACTIVE');need(live.sub===client.subject,'INTROSPECTION_SUBJECT');
  need((live.client_id??live.azp)===ownId,'INTROSPECTION_CLIENT');need(!live.iss||live.iss===issuer,'INTROSPECTION_ISSUER');
  need(Number.isInteger(live.exp)&&live.exp*1000>clock()&&live.exp*1000<=exp+1000,'INTROSPECTION_TIME');
  const until=Math.min(limit,current(),exp,live.exp*1000);need(until>clock(),'JWT_TIME');
  return Object.freeze({issuer,subject:client.subject,principal_kind:'SERVICE_ACCOUNT',canonical_tenant_ref:structuredClone(tenant),membership_ref:structuredClone(membership),
   membership_status:'ACTIVE',mapping_version:mappingVersion,credential_ref:createHash('sha256').update(token).digest('hex'),valid_until:new Date(until).toISOString()});
 };
 const identity=Object.freeze({kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',
  async verify(token,requestedTenant){need(same(requestedTenant,tenant));const assertion=await verifyService(token);const ctx=Object.freeze({});contexts.set(ctx,assertion);return ctx;},
  authorize(ctx){const a=contexts.get(ctx);need(a&&Date.parse(a.valid_until)>clock());current();return structuredClone(a);},
  authorizeResource(){throw new CredentialFault('CHECK_DENIED');},invalidate(ctx){contexts.delete(ctx);}
 });
 return Object.freeze({identity,
  async getCredential(){
   try{
    current();
    if(!cached||cached.validUntil-clock()<15000||clock()-cached.issuedAt>45000){
     const r=await transport('token',{...clients,grant_type:'client_credentials'});
     need(r?.token_type?.toLowerCase()==='bearer'&&Number.isFinite(r.expires_in)&&r.expires_in>0,'TOKEN_RESPONSE');
     const proof=await verifyService(r.access_token);cached={token:r.access_token,validUntil:Date.parse(proof.valid_until),issuedAt:clock()};
    }
    return cached.token;
   }catch{cached=null;return null;}
  },
  close(){closed=true;cached=null;}
 });
}
