import test from 'node:test';
import assert from 'node:assert/strict';
import {createManagerAutonomousServiceAuthorityV1,type AutonomousNativeDelegationV1} from './manager_autonomous_service_authority_v1.js';
import type {VerifiedAssertion} from './manager_authority_v1.js';
function fixture(){
 let now=1000000,invalidated=0,verified=0;
 const ref={issuer:'isolated-test',id:'tenant-identity',version:'1'},membership={issuer:'isolated-test',id:'service-membership',version:'1'};
 const d:AutonomousNativeDelegationV1={purpose:'AUTONOMOUS_REFERENCE_READ_TEST_ONLY',status:'ACTIVE',test_only:true,production_hold:true,
 scope:{tenant_id:'tenant1',project_id:'project1',group_id:'group1',field_id:'field1',season_id:'season1',program_id:'program1',program_fact_id:'program-fact-1'},
 owner_actor_id:'owner-actor',service_subject:'service-subject',service_issuer:ref.issuer,principal_kind:'SERVICE_ACCOUNT',
 canonical_tenant_ref:ref,membership_ref:membership,mapping_version:'mapping1',approval_ref:'approval1',grant_source_ref:{issuer:'owner-test-directory',id:'grant1',version:'1'},
 valid_until_ms:now+60000,actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY']};
 let live:AutonomousNativeDelegationV1|null=structuredClone(d);
 let assertion:VerifiedAssertion={issuer:ref.issuer,subject:d.service_subject,principal_kind:'SERVICE_ACCOUNT',canonical_tenant_ref:ref,membership_ref:membership,membership_status:'ACTIVE',
 mapping_version:d.mapping_version,credential_ref:'a'.repeat(64),valid_until:new Date(now+30000).toISOString()};
 const authority=createManagerAutonomousServiceAuthorityV1({delegation:d,readCurrentDelegation:()=>live,clock:()=>now,
 identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token,tenant){verified++;assert.equal(token,'service-proof');assert.deepEqual(tenant,ref);return structuredClone(assertion);},
 authorize(ctx){return ctx as VerifiedAssertion;},authorizeResource(){throw Error('CREATE_FORBIDDEN');},invalidate(){invalidated++;}}});
 return {authority,d,live:()=>live,updateLive:(f:(x:AutonomousNativeDelegationV1)=>void)=>{if(live)f(live);},revoke:()=>{live=null;},
 updateAssertion:(f:(x:VerifiedAssertion)=>void)=>f(assertion),advance:(ms:number)=>{now+=ms;},stats:()=>({verified,invalidated})};
}
test('exact separately verified service delegation, owner attribution, no writes or cross-field/forged grants',async()=>{
 const f=fixture(),a=f.authority;
 const grant=await a.authorize('service-proof','field1','READ_FIELD_PROGRAM');
 assert.equal(grant.actor_id,'owner-actor');assert.equal(grant.credential_ref,'a'.repeat(64));assert.equal(grant.field_id,'field1');
 a.assertCurrent(grant,'field1','READ_FIELD_PROGRAM');
 assert.throws(()=>a.assertCurrent({...grant},'field1','READ_FIELD_PROGRAM'),/DELEGATION_DENIED/);
 await assert.rejects(a.authorize('service-proof','other-field','READ_FIELD_PROGRAM'),/DELEGATION_DENIED/);
 await assert.rejects(a.authorize('service-proof','field1','WRITE_FIELD_PROGRAM'),/DELEGATION_DENIED/);
 await assert.rejects(a.authorize('human-cookie','field1','READ_FIELD_PROGRAM'),/DELEGATION_DENIED/);
 assert.equal(await a.grantCurrent('service-proof'),true);
 assert.equal(f.stats().verified,5);assert.equal(f.stats().invalidated,4);
});
test('a HUMAN assertion, wrong subject, membership or mapping cannot become a service grant',async()=>{
 for(const mutate of [(a:VerifiedAssertion)=>{a.principal_kind='HUMAN';},(a:VerifiedAssertion)=>{a.subject='different-service';},
 (a:VerifiedAssertion)=>{a.membership_ref={...a.membership_ref,id:'other'};},(a:VerifiedAssertion)=>{a.mapping_version='new';}]){
  const f=fixture();f.updateAssertion(mutate);await assert.rejects(f.authority.authorize('service-proof','field1','READ_FIELD_PROGRAM'),/DELEGATION_DENIED/);
  assert.equal(await f.authority.grantCurrent('service-proof'),false);assert.equal(f.stats().invalidated,2);
 }
});
test('live scope, grant version, revocation and expiry fail closed; no prior credential reused',async()=>{
 for(const update of [(f:ReturnType<typeof fixture>)=>f.updateLive(x=>{x.scope.program_fact_id='different-program';}),
 (f:ReturnType<typeof fixture>)=>f.updateLive(x=>{x.grant_source_ref.version='2';}),
 (f:ReturnType<typeof fixture>)=>f.updateLive(x=>{x.actions=x.actions.filter(a=>a!=='READ_DECISION_BASIS');}),
 (f:ReturnType<typeof fixture>)=>f.revoke(),(f:ReturnType<typeof fixture>)=>f.advance(70000)]){
  const f=fixture(),g=await f.authority.authorize('service-proof','field1','READ_DECISION_BASIS');update(f);
  assert.throws(()=>f.authority.assertCurrent(g,'field1','READ_DECISION_BASIS'),/DELEGATION_DENIED/);
  assert.equal(await f.authority.grantCurrent('service-proof'),false);
 }
});
