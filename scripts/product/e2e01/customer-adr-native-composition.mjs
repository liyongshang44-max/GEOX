// Trusted TEST_ONLY in-process assembly. The existing manager route and native
// source authority must both admit each call. Never load a provider by URL or
// module path supplied by a customer; never bootstrap a source or role here.
import {isDeepStrictEqual} from 'node:util';
import {createCustomerAdrGuardedBackendV1} from './customer-adr-guarded-backend.mjs';
const deny=()=>{throw Error('CUSTOMER_ADR_NATIVE_SELECTION_DENIED');};
const scopes=['tenant_id','project_id','group_id','field_id'];
const useSowing='CUSTOMER_INTERNAL_TEST_ONLY_SOWING_REFERENCE';
const usePhosphorus='CUSTOMER_INTERNAL_TEST_ONLY_P_FERTILIZER_LABEL';

export function createCustomerAdrNativeCompositionV1({runtime,resolveGrant,resolveReviewedSelection,organizationId}={}){
 if(runtime?.mode!=='TEST_ONLY'||runtime.binding?.mode!=='TEST_ONLY'||typeof runtime.close!=='function'||
    typeof resolveGrant!=='function'||typeof resolveReviewedSelection!=='function'||typeof organizationId!=='string'||!organizationId||
    typeof runtime.projectSowing!=='function'||typeof runtime.projectPhosphorus!=='function')throw Error('CUSTOMER_ADR_TRUSTED_NATIVE_RUNTIME_REQUIRED');
 const binding=runtime.binding;
 const guarded=createCustomerAdrGuardedBackendV1({resolveGrant,originalPort:runtime.originalPort,
  ...(binding.pdfSlots.length?{pdfOriginalPort:runtime.pdfOriginalPort,pdfDraftPort:runtime.draftPort}:{}),
  ...(binding.sourceSelections.length?{pdfRegistrationPort:runtime.registrationPort,pdfDynamicReadback:runtime.dynamicReadback,pdfDynamicDraftPort:runtime.draftPort}:{})});
 let closed=false;
 const close=()=>{if(!closed){runtime.close();closed=true;}};
 const resolve=(key,usage)=>{
  const a=key?.authority,p=key?.program,s=p?.payload;
  if(closed||!a||!s||!scopes.every(k=>typeof a[k]==='string'&&a[k]===s[k])||
    !['CAPTURE','CURRENT','REPLAY'].includes(key.mode)||!['CAPTURE_DECISION_BASIS','READ_DECISION_BASIS'].includes(a.action)||
    typeof p.fact_id!=='string'||!p.fact_id||typeof s.season_id!=='string'||!s.season_id) return deny();
  const identity={organization_id:organizationId,tenant_id:a.tenant_id,actor_id:a.actor_id,credential_ref:a.credential_ref,field_grant_ref:a.grant_source_ref.id};
  const absent=()=>usage===useSowing?{status:'NO_REVIEWED_SOURCE_SELECTED',...identity,program_fact_id:p.fact_id}:null;
  // The explicit native route cannot select a PDF for another field. This
  // does not disable the other field's independent scientific/business inputs.
  if(a.field_id!==binding.fieldId){if(key.mode==='REPLAY')return deny();return absent();}
  const read=()=>{
   const selected=resolveReviewedSelection({...key,usage});
   if(!selected||![ 'ACTIVE','NO_REVIEWED_SOURCE_SELECTED' ].includes(selected.status)||selected.organization_id!==organizationId||
      selected.tenant_id!==a.tenant_id||selected.actor_id!==a.actor_id||selected.credential_ref!==a.credential_ref||
      selected.field_grant_ref!==a.grant_source_ref.id||selected.program_fact_id!==p.fact_id)return deny();
   return selected;
  };
  const selected={...read()};
  const snapshot=()=>{const {session,...meta}=selected;return meta;};
  const exactCurrent=()=>{const {session,...meta}=read();return Object.is(session,selected.session)&&isDeepStrictEqual(meta,snapshot());};
  if(selected.status==='NO_REVIEWED_SOURCE_SELECTED'){
   if(key.mode==='REPLAY'||!exactCurrent())return deny();
   return absent();
  }
  if(!Object.hasOwn(selected,'session')||selected.session==null||typeof selected.boundary_sha256!=='string'||!(/^[a-f0-9]{64}$/).test(selected.boundary_sha256))return deny();
  const request={scope:Object.fromEntries(scopes.map(k=>[k,a[k]])),season_id:s.season_id};
  const projection=usage===useSowing?runtime.projectSowing(selected.session,request):runtime.projectPhosphorus(selected.session,{...request,program_fact_id:p.fact_id});
  // Session remains opaque to GEOX; the host must return the same current
  // admission and native projection must confirm the exact authorized field.
  if(!exactCurrent()||!projection||projection.field_grant_ref!==identity.field_grant_ref||projection.boundary_sha256!==selected.boundary_sha256)return deny();
  return {usage,...identity,boundary_sha256:selected.boundary_sha256,projection,...(usage===usePhosphorus?{product_fact_id:projection.product_fact_id,label_version:projection.label_version}:{})};
 };
 return Object.freeze({mode:'TEST_ONLY',organizationId,binding,backend:guarded,reviewerPort:runtime.reviewerPort,
  resolveVerifiedReviewedSowing:key=>resolve(key,useSowing),
  resolveVerifiedPhosphorusPdfLabel:key=>resolve(key,usePhosphorus),close});
}
