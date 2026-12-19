// Disposable acceptance only; not a runtime authority issuer or customer directory.
// In a live fixture, inject a trusted verifier that calls FDW formal credential
// verification and authorization for the exact tenant/field/season; pass its
// full freshly verified assertion, not an IdP role, caller claim, or fake row.
// An approval directory cannot mint membership, and cannot replace that path.
import {isDeepStrictEqual as eq} from 'node:util';
const operationRole=new Map([
 ['INTAKE_ORIGINAL','UPLOAD_ADMIN'],['READ_ORIGINAL','UPLOAD_ADMIN'],
 ['REVIEW_ORIGINAL','NATIVE_REVIEWER'],['APPROVE_ORIGINAL_QUALIFICATION','NATIVE_APPROVER'],
 ['USE_REVIEWED_IN_PLAN','MANAGER']
]);
const label=v=>typeof v==='string'&&/^[A-Za-z0-9._:-]{1,192}$/.test(v);
const date=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v?Date.parse(v):NaN;
const exactKeys=(o,k)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.hasOwn(o,x));
const validRef=(r,issuer)=>exactKeys(r,['issuer','id','version'])&&r.issuer===issuer&&label(r.id)&&label(r.version);
const keys=['status','issuer','subject','organizationRef','tenantRef','membershipRef','operation','role','scopeKey','approvalRef','revision','validFrom','validUntil'];
const sameActor=(a,b)=>a.issuer===b.issuer&&a.subject===b.subject;
export function createSameOrgAdrFdwRoleFixtureV1({mode,verifyFdwMembership,readApprovedDirectory,clock=Date.now}={}){
 if(mode!=='TEST_ONLY'||typeof verifyFdwMembership!=='function'||typeof readApprovedDirectory!=='function'||typeof clock!=='function')throw Error('ADR_SAME_ORG_TEST_ONLY_CONFIGURATION_REQUIRED');
 function select(directory,q,a,now){
  if(!exactKeys(directory,['mode','revision','rows'])||directory.mode!=='TEST_ONLY'||!Number.isSafeInteger(directory.revision)||directory.revision<1||!Array.isArray(directory.rows))return null;
  const seen=new Set(),roles=new Map();
  for(const r of directory.rows){
   if(!exactKeys(r,keys)||!['ACTIVE','REVOKED'].includes(r.status)||r.issuer!==q.issuer||!label(r.subject)||
    !validRef(r.organizationRef,r.issuer)||!validRef(r.tenantRef,r.issuer)||!validRef(r.membershipRef,r.issuer)||
    !eq(r.organizationRef,q.organizationRef)||!eq(r.tenantRef,q.tenantRef)||!operationRole.has(r.operation)||operationRole.get(r.operation)!==r.role||
    !label(r.scopeKey)||!label(r.approvalRef)||!Number.isSafeInteger(r.revision)||r.revision<1||
    !(date(r.validFrom)<date(r.validUntil)))return null;
   const identity=JSON.stringify([r.issuer,r.subject]), key=JSON.stringify([identity,r.operation,r.scopeKey]);
   if(seen.has(key)||(roles.has(identity)&&roles.get(identity)!==r.role))return null;
   seen.add(key);roles.set(identity,r.role);
  }
  const matches=directory.rows.filter(r=>sameActor(r,a)&&eq(r.membershipRef,a.membership_ref)&&r.operation===q.operation&&r.scopeKey===q.scopeKey);
  if(matches.length!==1)return null;
  const r=matches[0];
  return r.status==='ACTIVE'&&date(r.validFrom)<=now&&now<date(r.validUntil)?{directoryRevision:directory.revision, row:r}:null;
 }
 return Object.freeze({async authorize(credential,requested){
  try{
   const q=structuredClone(requested);
   if(!exactKeys(q,['issuer','organizationRef','tenantRef','operation','scopeKey'])||typeof q.issuer!=='string'||!q.issuer.startsWith('https://')||
    !validRef(q.organizationRef,q.issuer)||!validRef(q.tenantRef,q.issuer)||!operationRole.has(q.operation)||!label(q.scopeKey))return null;
   const beforeDirectory=structuredClone(readApprovedDirectory());
   const a=await verifyFdwMembership(credential,q.tenantRef);
   const now=clock();
   if(!a||a.issuer!==q.issuer||!label(a.subject)||a.principal_kind!=='HUMAN'||a.membership_status!=='ACTIVE'||
    !eq(a.organization_ref,q.organizationRef)||!eq(a.canonical_tenant_ref,q.tenantRef)||!validRef(a.membership_ref,a.issuer)||
    !Number.isFinite(now)||!(now<date(a.valid_until)))return null;
   const before=select(beforeDirectory,q,a,now),after=select(structuredClone(readApprovedDirectory()),q,a,now);
   if(!before||!after||!eq(before,after))return null;
   return Object.freeze({mode:'TEST_ONLY',issuer:a.issuer,subject:a.subject,organizationRef:Object.freeze(q.organizationRef),tenantRef:Object.freeze(q.tenantRef),
    role:after.row.role,operation:q.operation,scopeKey:q.scopeKey,approvalRef:after.row.approvalRef,
    revision:after.row.revision,directoryRevision:after.directoryRevision,
    validUntil:new Date(Math.min(date(after.row.validUntil),date(a.valid_until))).toISOString()});
  }catch{return null;}
 }});
}
