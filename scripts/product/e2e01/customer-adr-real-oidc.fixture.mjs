// Uses disposable Keycloak and the exact FDW/ADR qualification sources.
// This proves a private TEST_ONLY bridge; it cannot enable a customer or production use.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import Fastify from 'fastify';
import {prepareRealManagerIdentity} from './fdw-real-manager.fixture.mjs';
import {customerWorkspaceProfile,customerWorkspaceRoute,issuer} from './contract.mjs';
import {customerAdrLocalGatewayBinding,customerAdrSourceGatewayRoute,composeCustomerAdrLocalAdmission} from './customer-adr-local-admission.mjs';
import {createManagerAuthorizerV1} from '../../../apps/server/src/auth/manager_authority_v1.ts';
import {registerManagerCustomerAdrSourcesV1} from '../../../apps/server/src/routes/manager_customer_adr_sources_v1.ts';

assert.equal(process.env.GEOX_CUSTOMER_ADR_OIDC_INTEGRATION,'1');
const cfg=JSON.parse(await readFile(process.argv[2],'utf8'));
let now=Date.now();
const until=()=>new Date(Date.now()+20*60*1000).toISOString();
let policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',
 subject:cfg.site.subject,farm_name:'Disposable OIDC customer',revision:1,status:'ACTIVE',create_status:'REVOKED',
 field_grants:[],approval_ref:'fixture-workspace-only',expires_at:until()};
const profile=customerWorkspaceProfile(policy,cfg.site.subject);
assert.ok(process.env.ADR_NATIVE_SOURCE,'Exact ADR qualification source required');
const adrRoot=resolve(process.env.ADR_NATIVE_SOURCE);
assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:adrRoot,encoding:'utf8'}).trim(),'9350ac8fad06cca71df691807bb7bb6e4740825f');
const {listenCustomerOriginalToBasisFixture,qualificationFixtureFields,qualificationFixtureOriginal,qualificationFixtureSlot}=await import(pathToFileURL(join(adrRoot,'acceptance/source-materialization/customer-original-to-basis.fixture.mjs')).href);
const {openDurableCustomerSourceStateV1}=await import(pathToFileURL(join(adrRoot,'deploy/adr-pilot-host/customer-source-durable-state.mjs')).href);
const slotId=qualificationFixtureSlot;
const workspaceCfg={subject:profile.subject,r2DecisionWorkbench:'TEST_ONLY',customerWorkspace:'TEST_ONLY',writeAdmitted:true,
 r2CustomerAdrSourceGateway:{mode:'TEST_ONLY',field_id:profile.field_id,route_approval_ref:'fixture-adr-route',valid_until:policy.expires_at,slots:[slotId]}};
const actual=await prepareRealManagerIdentity(cfg,{r2:true,customerAdrWorkspace:{config:workspaceCfg,policy}});
const binding=customerAdrLocalGatewayBinding(workspaceCfg,profile,policy);
let allowAdmin=false,revokeBeforeNativeAdmission=false,nativeReceipt,fixture;
const dir=await mkdtemp(join(tmpdir(),'geox-oidc-adr-'));
const statePath=join(dir,'customer-adr-state.json');
const nativeOriginal=async(operation,{grant,slotId,original_utf8,assertCurrent})=>{
 // The private fixture maps this one verified FDW tenant/admin and exact slot
 // to its synthetic ADR tenant. Never take any mapping from a request body.
 assert.deepEqual([grant.subject,grant.organization_id,grant.tenant_id,slotId],
  [profile.subject,profile.organizationRef.id,profile.scope.tenant_id,qualificationFixtureSlot]);
 await assertCurrent();
 if(revokeBeforeNativeAdmission)allowAdmin=false;
 const response=await fetch(fixture.origin+(operation==='upload'?fixture.original:fixture.readback),{method:'POST',
  headers:{authorization:'Bearer '+fixture.uploadToken,'content-type':'application/json'},
  body:JSON.stringify(operation==='upload'?{slotId,original_utf8}:{slotId}),signal:AbortSignal.timeout(8000)});
 const value=await response.json();
 if(!response.ok)throw Object.assign(Error('ADR_NATIVE_TEST_ONLY_REJECTED'),{code:typeof value.code==='string'?value.code:'ADR_NATIVE_TEST_ONLY_UNAVAILABLE'});
 await assertCurrent();
 if(operation==='upload')nativeReceipt=value;
 return value;
};
const local=composeCustomerAdrLocalAdmission({binding,profile,readCurrentBinding:()=>customerAdrLocalGatewayBinding(workspaceCfg,profile,policy),
 backend:{mode:'TEST_ONLY',async resolveGrant({assertion:a,action}){
  if(!allowAdmin||a.subject!==profile.subject)return null;
  now=Date.now();
  return {status:'ACTIVE',issuer,subject:profile.subject,canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef,
   mapping_version:a.mapping_version,source_ref:{issuer,id:'separate-fixture-admin-grant',version:'1'},organization_id:profile.organizationRef.id,
   tenant_id:profile.scope.tenant_id,checked_at:new Date(now).toISOString(),valid_until:new Date(now+20_000).toISOString(),action};
 },uploadOriginal:input=>nativeOriginal('upload',input),readOriginal:input=>nativeOriginal('read',input)}});
const authority=createManagerAuthorizerV1({identity:actual.identity,canonicalTenantRef:profile.tenantRef,issuer,async resolveLandGrant(){return null;},resolveCustomerAdrAdminGrant:local.resolveGrant});
const app=Fastify({logger:false,exposeHeadRoutes:false});
app.addHook('onRequest',(req,reply,done)=>{
 if(req.headers.host!=='127.0.0.1:14175'||!customerWorkspaceRoute(req.method,req.raw.url,profile.field_id)&&!customerAdrSourceGatewayRoute(req.method,req.raw.url,binding))return reply.code(403).send({ok:false,error:'E2E01_ROUTE_OR_SCOPE_DENIED'});
 done();
});
app.get('/api/v1/manager/fields',async(req,reply)=>reply.code(req.headers.authorization?403:401).send({ok:false,error:'NO_FIXTURE_LAND_GRANT'}));
registerManagerCustomerAdrSourcesV1(app,authority,local);
const base='/api/v1/manager/customer-adr-sources',path=base+'/originals/'+slotId;
const body={original_utf8:qualificationFixtureOriginal};
try{
 fixture=await listenCustomerOriginalToBasisFixture({
  openState:(bootstrapLedger,beforePublish)=>openDurableCustomerSourceStateV1({statePath,bootstrapLedger,beforePublish}),
  reopenState:beforePublish=>openDurableCustomerSourceStateV1({statePath,beforePublish}),
  hasCurrentAdmin:()=>allowAdmin
 });
 const initial=fixture.counts();
 await actual.start(app);
 assert.equal((await fetch(actual.origin+path)).status,401);
 assert.equal((await actual.request('GET',base+'/admission')).statusCode,403);
 assert.equal((await actual.request('POST',path,body)).statusCode,403);
 assert.deepEqual(fixture.counts(),initial);
 allowAdmin=true;
 await fixture.assertPreflight();
 assert.equal((await actual.request('GET',base+'/admission')).statusCode,200);
 assert.equal((await actual.request('POST',path,{...body,tenant_id:'wrong-tenant'})).statusCode,400);
 assert.equal((await actual.request('POST',base+'/originals/unbound-slot',body)).statusCode,403);
 assert.equal((await actual.request('GET',path+'?override=1')).statusCode,403);
 assert.equal((await actual.request('POST',base+'/reviewed-sowing/activate',body)).statusCode,403);
 revokeBeforeNativeAdmission=true;
 assert.equal((await actual.request('POST',path,body)).statusCode,403);
 assert.deepEqual(fixture.counts(),initial);
 revokeBeforeNativeAdmission=false;allowAdmin=true;
 fixture.injectFailedPublish();
 assert.equal((await actual.request('POST',path,body)).statusCode,503);
 await fixture.restart();
 assert.deepEqual(fixture.counts(),initial);
 assert.equal((await fixture.read()).status,404);
 const posted=await actual.request('POST',path,body);assert.equal(posted.statusCode,201);
 assert.equal(posted.json().scientificUse,'NOT_GRANTED_BY_INTAKE');
 assert.equal(posted.json().originalHash,'sha256:'+createHash('sha256').update(body.original_utf8).digest('hex'));
 assert.equal(fixture.counts().objects,1);
 await fixture.restart();
 await actual.relogin();
 assert.deepEqual((await actual.request('GET',path)).json(),posted.json());
 await fixture.admitAndQualify(nativeReceipt);
 await fixture.restart();
 for(const field of qualificationFixtureFields)await fixture.confirmActivation(field);
 assert.deepEqual((await actual.request('GET',path)).json(),posted.json());
 const persisted=fixture.counts();
 allowAdmin=false;
 assert.equal((await actual.request('GET',path)).statusCode,403);
 assert.equal((await actual.request('POST',path,body)).statusCode,403);
 assert.deepEqual(fixture.counts(),persisted);
 await fixture.revokeScientificUse();
 console.log('PASS TEST_ONLY_REAL_KEYCLOAK_CUSTOMER_ADMIN_EXACT_GATEWAY_DURABLE_ORIGINAL_RELOGIN_ROLLBACK_REVIEW_REVOKE');
}finally{
 try{await actual.close();}finally{
  try{await app.close();}finally{
   try{await fixture?.close();}finally{await rm(dir,{recursive:true,force:true});}
  }
 }
}
