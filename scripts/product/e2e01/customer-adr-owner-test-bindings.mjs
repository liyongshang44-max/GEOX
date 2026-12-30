// Trusted host-side adapter for the existing owner-approved, single-source
// TEST_ONLY native source authority and verified FDW identities. No identity,
// scientific grant, source grant, or checkpoint is created here.
import {isDeepStrictEqual} from 'node:util';
import {createCustomerAdrNativeRouteGuardV1} from './customer-adr-local-admission.mjs';
const actions=new Set(['REGISTER_PDF_ORIGINAL','READ_PDF_ORIGINAL','DRAFT_PDF_CLAIMS']);
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const fail=code=>Object.assign(Error(code),{code});
const scope=(p,org,tenant)=>p?.type==='USER'&&p.organizationId===org&&p.tenantId===tenant;
export function createOwnerApprovedAdrTestBindingsV1({
 testOnly,config,profile,readConfig,readPolicy,authorization,readCurrentAuthorization,refs,nativeTestAuthority,reviewerIdentity,clock=Date.now
}={}){
 if(testOnly!==true||authorization?.mode!=='TEST_ONLY'||authorization.status!=='ACTIVE_OWNER_APPROVED_SOURCE_FAITHFUL_TEST_ONLY'||
    !profile||typeof readCurrentAuthorization!=='function'||nativeTestAuthority?.mode!=='TEST_ONLY'||typeof nativeTestAuthority.current!=='function'||
    !nativeTestAuthority.authority||reviewerIdentity?.kind!=='FORMAL_PROVIDER_NEUTRAL_IDENTITY')throw fail('CUSTOMER_ADR_OWNER_TEST_BINDINGS_REQUIRED');
 const a=structuredClone(authorization),guard=createCustomerAdrNativeRouteGuardV1({config,profile,readConfig,readPolicy,clock});
 const {organizationRef,tenantRef,membershipRef,scope:land}=profile,manager=a.manager,reviewer=a.reviewer;
 if(!scope(manager,organizationRef.id,land.tenant_id)||manager.principalId!==profile.subject||
    !scope(reviewer,organizationRef.id,land.tenant_id)||!uuid.test(reviewer.principalId)||reviewer.principalId===manager.principalId||
    a.fieldId!==guard.route.fieldId||a.approvalRef===guard.route.approvalRef||guard.route.structuredSlots.length||guard.route.pdfSlots.length||
    !isDeepStrictEqual(guard.route.sourceSelections,[a.sourceSelection])||nativeTestAuthority.sourceSelection!==a.sourceSelection||
    !isDeepStrictEqual(nativeTestAuthority.binding,{approvalRef:a.approvalRef,fieldId:a.fieldId,sourceSelection:a.sourceSelection,originalHash:a.originalHash,managerPrincipalId:manager.principalId,reviewerPrincipalId:reviewer.principalId,orgId:manager.organizationId,tenantId:manager.tenantId,managerGrantRef:refs?.managerGrantRef})||
    !Number.isFinite(Date.parse(a.validUntil))||Date.parse(a.validUntil)>Date.parse(guard.route.validUntil)||
    typeof refs?.managerGrantRef?.logicalId!=='string'||refs.managerGrantRef.kind!=='RightsGrant'||refs.managerGrantRef.version!=='1')
  throw fail('CUSTOMER_ADR_OWNER_TEST_SCOPE_MISMATCH');
 const reviewerGroup='/fdw-adr-reviewer-'+reviewer.principalId;
 const reviewerMembership={issuer:tenantRef.issuer,id:'group:'+reviewerGroup,version:'1'};
 const live=()=>{try{return guard.assertRouteAdmission(guard.route)&&nativeTestAuthority.current()&&isDeepStrictEqual(a,readCurrentAuthorization())&&
    Date.parse(a.validFrom)<=clock()&&Date.parse(a.validUntil)>clock();}catch{return false;}};
 if(!live())throw fail('CUSTOMER_ADR_OWNER_TEST_NOT_CURRENT');
 const currentAssertion=(assertion,person,membership)=>live()&&assertion?.issuer===tenantRef.issuer&&assertion.subject===person.principalId&&
    assertion.principal_kind==='HUMAN'&&assertion.membership_status==='ACTIVE'&&isDeepStrictEqual(assertion.canonical_tenant_ref,tenantRef)&&
    isDeepStrictEqual(assertion.membership_ref,membership)&&typeof assertion.mapping_version==='string'&&assertion.mapping_version.length>0&&
    /^(?:sha256:)?[a-f0-9]{64}$/.test(assertion.credential_ref)&&Date.parse(assertion.valid_until)>clock();
 const resolveGrant=async({assertion,action})=>{
  if(!actions.has(action)||!currentAssertion(assertion,manager,membershipRef))return null;
  const now=clock(),end=Math.min(now+15000,Date.parse(assertion.valid_until),Date.parse(a.validUntil),Date.parse(guard.route.validUntil));
  if(end<=now)return null;
  return {status:'ACTIVE',issuer:assertion.issuer,subject:assertion.subject,canonical_tenant_ref:structuredClone(tenantRef),membership_ref:structuredClone(membershipRef),mapping_version:assertion.mapping_version,
   source_ref:{issuer:tenantRef.issuer,id:refs.managerGrantRef.logicalId,version:refs.managerGrantRef.version},organization_id:manager.organizationId,tenant_id:manager.tenantId,checked_at:new Date(now).toISOString(),valid_until:new Date(end).toISOString(),action};
 };
 const resolvePrincipal=async assertion=>{
  if(!currentAssertion(assertion,reviewer,reviewerMembership))return null;
  const end=Math.min(Date.parse(assertion.valid_until),Date.parse(a.validUntil),Date.parse(guard.route.validUntil));
  return {status:'ACTIVE',issuer:assertion.issuer,subject:assertion.subject,canonical_tenant_ref:structuredClone(tenantRef),membership_ref:structuredClone(reviewerMembership),mapping_version:assertion.mapping_version,valid_until:new Date(end).toISOString(),principal:structuredClone(reviewer)};
 };
 // Private source-faithful review is NOT qualified for scientific consumption.
 // Provide the existing explicit no-selected-source result; never silently turn
 // a reviewed candidate into sowing/nutrient input or suppress other sources.
 const resolveReviewedSelection=key=>{
  const h=key?.authority,p=key?.program;
  if(!live()||h?.actor_id!==manager.principalId||h.tenant_id!==land.tenant_id||h.field_id!==a.fieldId||!p?.fact_id||!h.grant_source_ref?.id||!h.credential_ref)return null;
  return {status:'NO_REVIEWED_SOURCE_SELECTED',organization_id:manager.organizationId,tenant_id:manager.tenantId,actor_id:h.actor_id,credential_ref:h.credential_ref,field_grant_ref:h.grant_source_ref.id,program_fact_id:p.fact_id};
 };
 const reviewerPolicyKey=JSON.stringify({principalId:reviewer.principalId,type:reviewer.type,organizationId:reviewer.organizationId,tenantId:reviewer.tenantId,programIds:[]});
 const tokenOperationPolicies=new Map([[reviewerPolicyKey,['workbench','listOriginals','listCompilations','listCandidates','reviewCandidate'].map(x=>'customerSourcePdfReviewer:'+x)]]);
 return Object.freeze({mode:'TEST_ONLY',managerPrincipal:structuredClone(manager),reviewerGroup,resolveGrant,resolveReviewedSelection,
  reviewerIdentity:{identity:reviewerIdentity,issuer:tenantRef.issuer,canonicalTenantRef:tenantRef,organizationId:reviewer.organizationId,tenantId:reviewer.tenantId,managerPrincipalId:manager.principalId,resolvePrincipal,clock},
  nativeAuthority:nativeTestAuthority.authority,tokenOperationPolicies});
}
