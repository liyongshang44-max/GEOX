// Optional, separately admitted A01/A07 HTTP review on the independent customer
// host. The PDF custody route, manager land grants and historical E2E01 permit
// do not grant this capability. Trusted host supplies an existing exact review
// admission and its credential/authorization ports, never config/browser input.
// This intentionally does not construct an A08 authorization or display grant.
import {isDeepStrictEqual} from 'node:util';
import {customerWorkspaceProfile} from './contract.mjs';
import {createBoundedNativeReviewAdmissionV1} from '../../../apps/server/src/domain/agronomy/e2e01_native_review_admission_v1.ts';
import {prepareCustomerAdrFullReviewV1} from './customer-adr-full-review.mjs';
import {createPrivateLoopbackTransport} from './adr-private-admission.mjs';
import {ManagerAuthorityErrorV1} from '../../../apps/server/src/auth/manager_authority_v1.ts';

const fail=()=>new ManagerAuthorityErrorV1(403,'CUSTOMER_ADR_NATIVE_REVIEW_ADMISSION_REQUIRED');
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const req=(...xs)=>xs.every(x=>typeof x==='function');

export function prepareCustomerAdrNativeReviewV1({config,profile,readConfig,readPolicy,pool,authority,source,clock=Date.now}={}){
 if(!profile||config?.customerWorkspace!=='TEST_ONLY'||config.r2DecisionWorkbench!=='TEST_ONLY'||config.subject!==profile.subject||
    !req(readConfig,readPolicy,authority,clock))throw fail();
 // No source means the HTTP scientific request is unavailable, not a pending
 // remote assessment, but journal reads remain available via existing land rights.
 if(source===undefined)return Object.freeze({customerNativeReviewAvailable:async()=>false});
 if(source?.scope==='A01_A08_APPLICABILITY')return prepareCustomerAdrFullReviewV1({config,profile,readConfig,readPolicy,pool,authority,source,clock});
 if(config.writeAdmitted!==true||source?.mode!=='TEST_ONLY'||!Number.isInteger(source.loopbackPort)||source.loopbackPort<1||source.loopbackPort>65535||
    !req(source.readRunAdmission,source.createA01Authorization,source.getCredential))throw fail();
 const admitted=structuredClone(source.admission);
 const m=admitted?.mapping,scope=m?.manager_scope;
 const expected={...profile.scope,field_id:profile.field_id,actor_id:'fdw_'+profile.subject,mapping_version:'fdw-local-mapping-v1'};
 const currentPaths={subject:config.subject,ownerPolicy:config.ownerPolicy,fdwKit:config.fdwKit};
 if(!isDeepStrictEqual(scope,expected)||!id(admitted.approval_ref)||!id(m.review_id)||!(/^[a-f0-9]{64}$/).test(m.basis_sha256)||
    m.target_ref?.organization_id!==profile.organizationRef.id||m.target_ref?.tenant_id!==profile.scope.tenant_id||
    m.target_ref?.field_id!==profile.field_id||m.intent?.review_id!==m.review_id||!Array.isArray(m.intent?.documents)||m.intent.documents.length||
    m.decision_type==='CROP_SELECTION'||m.use_purpose==='CROP_ESTABLISHMENT_APPLICABILITY'||!Number.isFinite(admitted.valid_until_ms))throw fail();
 const load=async()=>{
  try{
   const c=readConfig(),p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),now=clock();
   if(!Object.entries(currentPaths).every(([k,v])=>c[k]===v)||c.customerWorkspace!=='TEST_ONLY'||c.r2DecisionWorkbench!=='TEST_ONLY'||c.writeAdmitted!==true||
      !isDeepStrictEqual(profile.scope,fresh.scope)||fresh.field_id!==profile.field_id||fresh.farm_name!==profile.farm_name||!isDeepStrictEqual(fresh.organizationRef,profile.organizationRef)||
      p.status!=='ACTIVE'||!p.field_grants.includes('REQUEST_CROP_REVIEW')||!Number.isFinite(now)||
      admitted.valid_until_ms<=now||admitted.valid_until_ms>Date.parse(p.expires_at)||
      [p.approval_ref,c.r2CustomerAdrSourceGateway?.route_approval_ref].includes(admitted.approval_ref))return null;
   const current=await source.readRunAdmission();
   return isDeepStrictEqual(current,admitted)&&admitted.valid_until_ms>clock()&&
    isDeepStrictEqual(c,readConfig())&&isDeepStrictEqual(p,readPolicy())?structuredClone(admitted):null;
  }catch{return null;}
 };
 const requireCurrent=async()=>{if(!await load())throw fail();};
 const baseUrl='https://adr.customer-review.private.invalid';
 const transport=createPrivateLoopbackTransport({port:source.loopbackPort,logicalOrigin:baseUrl});
 const provider=createBoundedNativeReviewAdmissionV1({pool,authority,readRunAdmission:load,baseUrl,
  async createA01Authorization(input){await requireCurrent();const ref=await source.createA01Authorization(input);await requireCurrent();return ref;},
  async getCredential(ref){await requireCurrent();const token=await source.getCredential(ref);await requireCurrent();return token;},
  async transport(url,init){await requireCurrent();return transport(url,init);}
 });
 const customerNativeReviewAvailable=async(a,review,basis,documentCount)=>{
  if(!a||!Object.entries(expected).every(([k,v])=>a[k]===v)||review!==m.review_id||basis!==m.basis_sha256||documentCount!==0)return false;
  return !!await load();
 };
 return Object.freeze({adrNativeReview:provider,customerNativeReviewAvailable});
}
