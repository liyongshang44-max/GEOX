// Uses actual disposable Keycloak, pinned original FDW gateway/identity adapter,
// and a stubbed TEST_ONLY receipt port. Not a durable ADR or customer rollout test.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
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
const slotId='isolated-admitted-original';
const workspaceCfg={subject:profile.subject,r2DecisionWorkbench:'TEST_ONLY',customerWorkspace:'TEST_ONLY',writeAdmitted:true,
 r2CustomerAdrSourceGateway:{mode:'TEST_ONLY',field_id:profile.field_id,route_approval_ref:'fixture-adr-route',valid_until:policy.expires_at,slots:[slotId]}};
const actual=await prepareRealManagerIdentity(cfg,{r2:true,customerAdrWorkspace:{config:workspaceCfg,policy}});
const binding=customerAdrLocalGatewayBinding(workspaceCfg,profile,policy);
let allowAdmin=false,commits=0,receipt;
const local=composeCustomerAdrLocalAdmission({binding,profile,readCurrentBinding:()=>customerAdrLocalGatewayBinding(workspaceCfg,profile,policy),
 backend:{mode:'TEST_ONLY',async resolveGrant({assertion:a,action}){
  if(!allowAdmin||a.subject!==profile.subject)return null;
  now=Date.now();
  return {status:'ACTIVE',issuer,subject:profile.subject,canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef,
   mapping_version:a.mapping_version,source_ref:{issuer,id:'separate-fixture-admin-grant',version:'1'},organization_id:profile.organizationRef.id,
   tenant_id:profile.scope.tenant_id,checked_at:new Date(now).toISOString(),valid_until:new Date(now+20_000).toISOString(),action};
 },async uploadOriginal({original_utf8,assertCurrent}){
  await assertCurrent();
  receipt={originalHash:'sha256:'+createHash('sha256').update(original_utf8).digest('hex'),byteLength:Buffer.byteLength(original_utf8),
   mediaType:'text/plain',scientificUse:'NOT_GRANTED_BY_INTAKE'};
  commits++;return receipt;
 },async readOriginal({assertCurrent}){
  await assertCurrent();if(!receipt)throw Object.assign(Error(),{code:'CUSTOMER_SOURCE_NOT_RETAINED'});return receipt;
 }}});
const authority=createManagerAuthorizerV1({identity:actual.identity,canonicalTenantRef:profile.tenantRef,issuer,async resolveLandGrant(){return null;},resolveCustomerAdrAdminGrant:local.resolveGrant});
const app=Fastify({logger:false,exposeHeadRoutes:false});
app.addHook('onRequest',(req,reply,done)=>{
 if(req.headers.host!=='127.0.0.1:14175'||!customerWorkspaceRoute(req.method,req.raw.url,profile.field_id)&&!customerAdrSourceGatewayRoute(req.method,req.raw.url,binding))return reply.code(403).send({ok:false,error:'E2E01_ROUTE_OR_SCOPE_DENIED'});
 done();
});
app.get('/api/v1/manager/fields',async(req,reply)=>reply.code(req.headers.authorization?403:401).send({ok:false,error:'NO_FIXTURE_LAND_GRANT'}));
registerManagerCustomerAdrSourcesV1(app,authority,local);
const base='/api/v1/manager/customer-adr-sources',path=base+'/originals/'+slotId;
const body={original_utf8:JSON.stringify({schema:'GEOX_SOWING_PARAMETER_ROW_V1',fixture:'REAL_KEYCLOAK_ONLY'})};
try{
 await actual.start(app);
 assert.equal((await fetch(actual.origin+path)).status,401);
 assert.equal((await actual.request('GET',base+'/admission')).statusCode,403);
 assert.equal((await actual.request('POST',path,body)).statusCode,403);
 assert.equal(commits,0);
 allowAdmin=true;
 assert.equal((await actual.request('GET',base+'/admission')).statusCode,200);
 assert.equal((await actual.request('POST',path,{...body,tenant_id:'wrong-tenant'})).statusCode,400);
 assert.equal((await actual.request('POST',base+'/originals/unbound-slot',body)).statusCode,403);
 assert.equal((await actual.request('GET',path+'?override=1')).statusCode,403);
 assert.equal((await actual.request('POST',base+'/reviewed-sowing/activate',body)).statusCode,403);
 const posted=await actual.request('POST',path,body);assert.equal(posted.statusCode,201);
 assert.equal(posted.json().scientificUse,'NOT_GRANTED_BY_INTAKE');
 assert.equal(posted.json().originalHash,receipt.originalHash);assert.equal(commits,1);
 await actual.relogin();
 assert.deepEqual((await actual.request('GET',path)).json(),posted.json());
 allowAdmin=false;
 assert.equal((await actual.request('GET',path)).statusCode,403);
 assert.equal((await actual.request('POST',path,body)).statusCode,403);
 assert.equal(commits,1);
 console.log('PASS TEST_ONLY_REAL_KEYCLOAK_CUSTOMER_ADMIN_EXACT_GATEWAY_UPLOAD_METADATA_RELOGIN_REVOKE_STUB_RECEIPT_ONLY');
}finally{await actual.close();await app.close();}
