import test from 'node:test';
import assert from 'node:assert/strict';
import {createSameOrgAdrFdwRoleFixtureV1} from './same-org-adr-fdw-role.fixture.mjs';
const issuer='https://example.invalid/realms/synthetic';
const ref=id=>({issuer,id,version:'1'});
const organizationRef=ref('org'),tenantRef=ref('tenant');
const scopeKey='test-source-field-season';
const validFrom='2026-12-19T08:00:00.000Z',validUntil='2026-12-19T09:00:00.000Z';
const approvals=[
 ['uploader','INTAKE_ORIGINAL','UPLOAD_ADMIN'],['uploader','READ_ORIGINAL','UPLOAD_ADMIN'],
 ['reviewer','REVIEW_ORIGINAL','NATIVE_REVIEWER'],['approver','APPROVE_ORIGINAL_QUALIFICATION','NATIVE_APPROVER'],['manager','USE_REVIEWED_IN_PLAN','MANAGER']
];
function make() {
 const directory={mode:'TEST_ONLY',revision:1,rows:approvals.map(([subject,operation,role],i)=>({
  status:'ACTIVE',issuer,subject,role,operation,organizationRef,tenantRef,membershipRef:ref('member-'+subject),
  scopeKey,approvalRef:'approval-'+i,revision:1,validFrom,validUntil
 }))};
 const assertFor=subject=>({issuer,subject,principal_kind:'HUMAN',membership_status:'ACTIVE',
  organization_ref:organizationRef,canonical_tenant_ref:tenantRef,membership_ref:ref('member-'+subject),valid_until:validUntil});
 const config={mode:'TEST_ONLY',clock:()=>Date.parse('2026-12-19T08:30:00.000Z'),readApprovedDirectory:()=>directory,
  verifyFdwMembership:async subject=>assertFor(subject)};
 const req=operation=>({issuer,organizationRef,tenantRef,operation,scopeKey});
 return {config,directory,req,assertFor};
}
test('authentic verifier output is narrowed to distinct named approvals',async()=>{
 const {config,req}=make(), a=createSameOrgAdrFdwRoleFixtureV1(config);
 for(const [subject,op,role] of approvals)assert.equal((await a.authorize(subject,req(op))).role,role);
 assert.equal(await a.authorize('uploader',req('REVIEW_ORIGINAL')),null);
 assert.equal(await a.authorize('reviewer',req('INTAKE_ORIGINAL')),null);
 assert.equal(await a.authorize('reviewer',req('APPROVE_ORIGINAL_QUALIFICATION')),null);
 assert.equal(await a.authorize('approver',req('REVIEW_ORIGINAL')),null);
 assert.equal(await a.authorize('approver',req('USE_REVIEWED_IN_PLAN')),null);
 assert.equal(await a.authorize('manager',req('APPROVE_ORIGINAL_QUALIFICATION')),null);
 assert.equal(await a.authorize('new-same-org-user',req('USE_REVIEWED_IN_PLAN')),null);
});
test('duplicate or combined approval rejects despite valid membership',async()=>{
 const {config,directory,req}=make(), a=createSameOrgAdrFdwRoleFixtureV1(config);
 directory.rows.push({...directory.rows[0],approvalRef:'another'});
 assert.equal(await a.authorize('uploader',req('INTAKE_ORIGINAL')),null);
 directory.rows.pop();
 directory.rows.push({...directory.rows[2],subject:'uploader',membershipRef:ref('member-uploader')});
 assert.equal(await a.authorize('uploader',req('INTAKE_ORIGINAL')),null);
});
test('invalid issuer/scope, expired login, missing and revoked office grant reject',async()=>{
 const {config,directory,req,assertFor}=make();
 const a=createSameOrgAdrFdwRoleFixtureV1(config), upload=req('INTAKE_ORIGINAL');
 assert.equal(await a.authorize('uploader',{...upload,tenantRef:ref('other')}),null);
 assert.equal(await a.authorize('uploader',{...upload,organizationRef:ref('other')}),null);
 assert.equal(await a.authorize('uploader',{...upload,scopeKey:'other'}),null);
 assert.equal(await a.authorize('uploader',{...upload,issuer:'https://wrong.invalid'}),null);
 config.verifyFdwMembership=async subject=>({...assertFor(subject),valid_until:validFrom});
 assert.equal(await createSameOrgAdrFdwRoleFixtureV1(config).authorize('uploader',upload),null);
 directory.rows[0].validUntil='2026-12-19T08:15:00.000Z';
 assert.equal(await a.authorize('uploader',upload),null);
 directory.rows[0].validUntil=validUntil;directory.rows[0].status='REVOKED';
 assert.equal(await a.authorize('uploader',upload),null);
 directory.rows.shift();
 assert.equal(await a.authorize('uploader',upload),null);
});
test('directory changes during OIDC verification fail closed and production never starts',async()=>{
 const {config,directory,req,assertFor}=make();
 assert.throws(()=>createSameOrgAdrFdwRoleFixtureV1({...config,mode:'PRODUCTION'}),/CONFIGURATION_REQUIRED/);
 const a=createSameOrgAdrFdwRoleFixtureV1({...config,verifyFdwMembership:async subject=>{
  directory.revision+=1;
  return assertFor(subject);
 }});
 assert.equal(await a.authorize('uploader',req('INTAKE_ORIGINAL')),null);
});
