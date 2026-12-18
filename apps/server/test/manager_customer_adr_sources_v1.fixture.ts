import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fastify from 'fastify';
import {createManagerAuthorizerV1,type CustomerAdrAdminGrantV1,type VerifiedAssertion} from '../src/auth/manager_authority_v1.js';
import {registerManagerCustomerAdrSourcesV1} from '../src/routes/manager_customer_adr_sources_v1.js';

const clock=()=>Date.parse('2041-04-01T12:00:00.000Z');
const issuer='https://issuer.test.invalid';
const tenant={issuer,id:'tenant-test-a',version:'1'};
const membership={issuer,id:'membership-test-a',version:'1'};
const until='2041-04-01T12:00:42.000Z';
const user='fixture-customer-admin';
const assertion:VerifiedAssertion={issuer,subject:user,principal_kind:'HUMAN',canonical_tenant_ref:tenant,membership_ref:membership,membership_status:'ACTIVE',mapping_version:'fixture-v1',credential_ref:'a'.repeat(64),valid_until:until};
let enabled=true,fault=false,allowRead=true;
const authority=createManagerAuthorizerV1({
 identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token){
  if(token==='fixture-admin')return assertion;
  if(token==='fixture-ordinary')return {...assertion,subject:'fixture-ordinary-manager'};
  if(token==='fixture-other-tenant')return {...assertion,canonical_tenant_ref:{...tenant,id:'tenant-test-b'}};
  throw Error('BAD_TOKEN');
 },authorize(ctx){return ctx as VerifiedAssertion;},authorizeResource(){throw Error('NO_LAND_AUTHORITY');},invalidate(){}},
 canonicalTenantRef:tenant,issuer,clock,async resolveLandGrant(){throw Error('NO_LAND_AUTHORITY');},
 resolveCustomerAdrAdminGrant:resolveGrant,
});
async function resolveGrant({assertion:a,action}:{assertion:VerifiedAssertion;action:CustomerAdrAdminGrantV1['action']}):Promise<CustomerAdrAdminGrantV1|null>{
 if(!enabled||a.subject!==user||action==='READ_ORIGINAL'&&!allowRead)return null;
 return {issuer,subject:a.subject,canonical_tenant_ref:tenant,membership_ref:membership,mapping_version:a.mapping_version,source_ref:{issuer,id:'explicit-org-admin',version:'1'},organization_id:'organization-test-a',tenant_id:'tenant-test-a',status:'ACTIVE',checked_at:new Date(clock()).toISOString(),valid_until:until,action};
}
const original=JSON.stringify({schema:'GEOX_SOWING_PARAMETER_ROW_V1',source:'ISOLATED-FIXTURE'});
const originalHash='sha256:'+createHash('sha256').update(original).digest('hex');
const receipt={originalHash,byteLength:Buffer.byteLength(original),mediaType:'text/plain' as const,scientificUse:'NOT_GRANTED_BY_INTAKE' as const,internalValue:'KEEP_PRIVATE'};
let hasBytes=false,writes=0;
const app=fastify();
registerManagerCustomerAdrSourcesV1(app,authority,{mode:'TEST_ONLY',resolveGrant,
 async uploadOriginal({assertCurrent,grant,slotId,original_utf8}){
  assert.equal(grant.tenant_id,'tenant-test-a');assert.equal(grant.organization_id,'organization-test-a');assert.equal(slotId,'isolated-slot');assert.equal(original_utf8,original);
  if(fault)enabled=false;
  await assertCurrent();hasBytes=true;writes++;return receipt;
 },async readOriginal({assertCurrent,slotId}){
  await assertCurrent();
  if(!hasBytes||slotId!=='isolated-slot')throw Object.assign(Error(),{code:'PRIVATE_ORIGINAL_NOT_RETAINED'});
  return receipt;
 }});
const parent='/api/v1/manager/customer-adr-sources';
const path=parent+'/originals/isolated-slot';
const admin={authorization:'Bearer fixture-admin'};
const json={...admin,'content-type':'application/json'};
try{
 assert.equal((await app.inject({url:parent+'/admission',headers:admin})).statusCode,200);
 for(const token of ['fixture-ordinary','fixture-other-tenant'])assert.equal((await app.inject({method:'POST',url:path,headers:{...json,authorization:'Bearer '+token},payload:{original_utf8:original}})).statusCode,403);
 assert.equal((await app.inject({url:parent+'/admission'})).statusCode,401);
 assert.equal((await app.inject({url:path,headers:admin})).statusCode,404);
 assert.equal((await app.inject({url:path+'?tenant=other',headers:admin})).statusCode,400);
 for(const key of ['tenant_id','organization_id','membership_ref','grant','approved'])assert.equal((await app.inject({method:'POST',url:path,headers:json,payload:{original_utf8:original,[key]:'caller'}})).statusCode,400);
 assert.equal((await app.inject({method:'POST',url:path,headers:json,payload:{original_utf8:original+'\n'}})).statusCode,415);
 assert.equal(writes,0);
 fault=true;
 assert.equal((await app.inject({method:'POST',url:path,headers:json,payload:{original_utf8:original}})).statusCode,403);
 assert.equal(writes,0);assert.equal(hasBytes,false);enabled=true;fault=false;
 const stored=await app.inject({method:'POST',url:path,headers:json,payload:{original_utf8:original}});
 assert.equal(stored.statusCode,201);assert.equal(stored.headers['cache-control'],'no-store');
 const returned=stored.json();
 assert.deepEqual(Object.keys(returned).sort(),['byteLength','evidence_class','mediaType','originalHash','scientificUse','slotId']);
 assert.equal(returned.originalHash,originalHash);assert.equal(returned.scientificUse,'NOT_GRANTED_BY_INTAKE');
 assert.equal(writes,1);
 assert.deepEqual((await app.inject({url:path,headers:admin})).json(),returned);
 allowRead=false;
 assert.equal((await app.inject({url:path,headers:admin})).statusCode,403);
 assert.equal(writes,1);
 console.log('PASS TEST_ONLY_CUSTOMER_ADR_ADMIN_AUTHENTICATED_ORIGINAL_UPLOAD_READBACK_NO_SCIENTIFIC_AUTHORITY');
}finally{await app.close();}

