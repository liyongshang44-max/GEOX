// Disposable signed service-identity fixture for the native internal reader.
// Not a real FDW issuer, client provisioning mechanism or production grant.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign,verify,randomUUID} from 'node:crypto';
import {createManagerAutonomousServiceAuthorityV1} from '../src/auth/manager_autonomous_service_authority_v1.ts';
import {createManagerAutonomousNativeReaderV1} from '../src/services/manager_autonomous_native_reader_v1.ts';
export function createNativeAutonomousReaderFixture({pool,scope,programFactId,delegation,readOwner,sources,profile}){
 const exact={...scope,program_fact_id:programFactId};
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const membership={issuer:profile.tenantRef.issuer,id:'TEST_ONLY-autonomous-service-membership',version:'1'};
 const serviceDelegation={
  purpose:'AUTONOMOUS_REFERENCE_READ_TEST_ONLY',status:'ACTIVE',test_only:true,production_hold:true,scope:exact,
  owner_actor_id:delegation.delegated_actor_id,service_subject:delegation.service_id,service_issuer:profile.tenantRef.issuer,principal_kind:'SERVICE_ACCOUNT',
  canonical_tenant_ref:profile.tenantRef,membership_ref:membership,mapping_version:delegation.mapping_version,
  approval_ref:delegation.approval_ref,grant_source_ref:{issuer:'TEST_ONLY-owner-directory',id:delegation.approval_ref,version:'1'},valid_until_ms:delegation.valid_until_ms,actions:delegation.actions
 };
 let active=true,identityReads=0;
 const assertion={issuer:serviceDelegation.service_issuer,subject:serviceDelegation.service_subject,principal_kind:'SERVICE_ACCOUNT',canonical_tenant_ref:profile.tenantRef,membership_ref:membership,
  membership_status:'ACTIVE',mapping_version:delegation.mapping_version,valid_until:new Date(delegation.valid_until_ms).toISOString(),nonce:randomUUID()};
 const body=Buffer.from(JSON.stringify(assertion)),credential=body.toString('base64url')+'.'+sign(null,body,privateKey).toString('base64url');
 const identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token,tenant){
  identityReads++;assert(active);assert.deepEqual(tenant,profile.tenantRef);
  const parts=token.split('.');assert.equal(parts.length,2);
  const content=Buffer.from(parts[0],'base64url');assert(verify(null,content,publicKey,Buffer.from(parts[1],'base64url')));
  return {...JSON.parse(content.toString('utf8')),credential_ref:createHash('sha256').update(token).digest('hex')};
 },authorize(ctx){return structuredClone(ctx);},authorizeResource(){throw Error('SERVICE_CANNOT_CREATE');},invalidate(){}};
 const readCurrentDelegation=()=>{
  const o=readOwner(),g=o?.autonomous_service_grant;
  if(!active||o?.status!=='ACTIVE'||!Number.isFinite(Date.parse(o.expires_at))||Date.parse(o.expires_at)<=Date.now()||
    g?.status!=='ACTIVE'||g.approval_ref!==delegation.approval_ref||g.service_id!==delegation.service_id||g.principal_kind!=='SERVICE'||
    g.owner_subject!==delegation.owner_subject||g.delegated_actor_id!==delegation.delegated_actor_id||g.mapping_version!==delegation.mapping_version||
    g.test_only!==true||g.production_hold!==true||!Object.keys(scope).every(k=>g.scope?.[k]===scope[k])||!Number.isSafeInteger(g.valid_until_ms))return null;
  return {...structuredClone(serviceDelegation),valid_until_ms:Math.min(g.valid_until_ms,Date.parse(o.expires_at)),
   actions:serviceDelegation.actions.filter(x=>g.actions.includes(x)&&o.field_grants.includes(x))};
 };
 const authority=createManagerAutonomousServiceAuthorityV1({delegation:serviceDelegation,identity,readCurrentDelegation});
 const readerConfig={pool,authority,getCredential:async()=>active?credential:null,
  sources:{mode:'TEST_ONLY',retained_only:true,basis:sources,assertCurrent(){if(!active)throw Error('SOURCE_CLOSED');return true;}}};
 const reader=createManagerAutonomousNativeReaderV1(readerConfig);
 return {...reader,readerConfig,credentialRef:createHash('sha256').update(credential).digest('hex'),identityReads:()=>identityReads,
  async assertRejections(managerSession){
   await assert.rejects(authority.authorize(managerSession,scope.field_id,'READ_FIELD_PROGRAM'),/DELEGATION_DENIED/);
   await assert.rejects(authority.authorize(credential,'other-field','READ_FIELD_PROGRAM'),/DELEGATION_DENIED/);
   await assert.rejects(authority.authorize(credential,scope.field_id,'WRITE_FIELD_PROGRAM'),/DELEGATION_DENIED/);
  },
  async close(){active=false;}
 };
}
