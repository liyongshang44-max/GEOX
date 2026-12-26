import {ManagerAuthorityErrorV1,type ManagerAuthorityV1} from "../../auth/manager_authority_v1.js";
import type {ProgramFactV1} from "../program/manager_field_program_v1.js";
import {digest} from "../field/soil_csv_p2_v1.js";
import type {ProductionScienceReaderV1,ScienceSourceSelectionV1} from "./manager_production_science_v1.js";

export const reviewedSowingProjectionRole="independent.reviewed_sowing_projection";
const scopeKeys=["tenant_id","project_id","group_id","field_id"] as const;
const pinRole="sowing.reviewed_reference";
const use="CUSTOMER_INTERNAL_TEST_ONLY_SOWING_REFERENCE";
// An ordinary readProductionScienceInputs result cannot mint this authority
// by supplying a new role string. Identity is registered by this trusted factory.
const issuedReferences=new WeakMap<object,string>();
export const isIssuedReviewedSowingProjectionV1=(reference:unknown,proofSha256:string)=>!!reference&&typeof reference==="object"&&issuedReferences.get(reference)===proofSha256;
const sha=(s:unknown)=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const sameScope=(v:any,s:any)=>!!v&&scopeKeys.every(k=>typeof s[k]==="string"&&s[k]&&v[k]===s[k]);
const denied=():never=>{throw new ManagerAuthorityErrorV1(403,"PRIVATE_REVIEWED_SOWING_SOURCE_DENIED");};
type ScienceMode="CAPTURE"|"CURRENT"|"REPLAY";
type NativeAuthorityRef={kind:string;logicalId:string;version:string;semanticHash:string};
const authority=(r:any,expected:string):r is NativeAuthorityRef=>r?.kind===expected&&typeof r.logicalId==="string"&&!!r.logicalId&&typeof r.version==="string"&&!!r.version&&typeof r.semanticHash==="string"&&/^sha256:[a-f0-9]{64}$/.test(r.semanticHash);
type PdfFieldProofV2={qualifiedKnowledgeRef:NativeAuthorityRef;reviewRef:NativeAuthorityRef;claimRef:NativeAuthorityRef;locator_sha256:string};
type NativeReviewedChainV1={originalRef:NativeAuthorityRef;qualifiedKnowledgeRef:NativeAuthorityRef;reviewRef:NativeAuthorityRef};
type NativeReviewedPdfChainV2={schema:'GEOX_REVIEWED_PDF_SOWING_CHAIN_V2';originalRef:NativeAuthorityRef;fields:{density:PdfFieldProofV2;depth_cm:PdfFieldProofV2}};
const exact=(v:any,keys:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const validPdfFieldProof=(x:any)=>exact(x,['qualifiedKnowledgeRef','reviewRef','claimRef','locator_sha256'])&&authority(x.qualifiedKnowledgeRef,'QualifiedKnowledge')&&authority(x.reviewRef,'SourceFaithfulReviewDecision')&&authority(x.claimRef,'Claim')&&sha(x.locator_sha256);
function reviewedChainMatches(c:any,r:Record<string,any>){
 if(!c||!authority(c.originalRef,'SourceArtifact'))return false;
 if(c.schema==='GEOX_REVIEWED_PDF_SOWING_CHAIN_V2'){
  if(!exact(c,['schema','originalRef','fields'])||!exact(c.fields,['density','depth_cm'])||!validPdfFieldProof(c.fields.density)||!validPdfFieldProof(c.fields.depth_cm))return false;
  const {density,depth_cm}=c.fields;
  if(['qualifiedKnowledgeRef','reviewRef','claimRef'].some(k=>digest(density[k])===digest(depth_cm[k])))return false;
  const locator=typeof r.source_locator==='string'?/^pdf-page:([1-9]\d?):([1-9]\d?)$/.exec(r.source_locator):null;
  return !!locator&&Number(locator[1])<=80&&Number(locator[2])<=80&&r.review_ref==='adr-k03-pdf-pair:'+digest(c.fields);
 }
 // Legacy canonical byte-range authority unchanged; unknown discriminants cannot fall back.
 return c.schema===undefined&&authority(c.qualifiedKnowledgeRef,'QualifiedKnowledge')&&authority(c.reviewRef,'SourceFaithfulReviewDecision')&&r.review_ref==='adr-k03:'+digest(c.reviewRef);
}
type NativeReviewedProjectionV1={
 reviewed_reference:Record<string,any>;
 reviewed_reference_pin:ScienceSourceSelectionV1[number];
 common:NativeReviewedChainV1|NativeReviewedPdfChainV2;
 field_grant_ref:string;
 boundary_sha256:string;
};
type VerifiedSelection={
 // An independent source-use decision (including organization) must be
 // resolved live by the trusted port, never inferred from Manager land rights.
 usage:typeof use; organization_id:string; tenant_id:string;
 actor_id:string; credential_ref:string; field_grant_ref:string; boundary_sha256:string;
 projection:NativeReviewedProjectionV1;
};
// A native authority may positively report that this plan has no selected
// reviewed PDF. Denial, expiry, missing proof or an unavailable authority is
// not that state; null still denies. No marker can satisfy a retained pin.
type NoReviewedSourceSelected={status:'NO_REVIEWED_SOURCE_SELECTED';organization_id:string;tenant_id:string;actor_id:string;credential_ref:string;field_grant_ref:string;program_fact_id:string};
type SelectionKey={authority:ManagerAuthorityV1; program:ProgramFactV1; mode:ScienceMode; retainedProjectionSha256:string|null};

// Explicit server-only TEST_ONLY composition. The synchronous selector must
// re-resolve ADR current source-use/qualification and authorized exact saved
// context on each call, not hand back a cache of an earlier approval. Supply a
// retained selection by pin for REPLAY, never by "latest". No consumer fallback.
export function createManagerReviewedSowingReaderV1(config:{
 testOnly:true;
 resolveVerified:(key:SelectionKey)=>VerifiedSelection|NoReviewedSourceSelected|null;
 assertFieldAuthority:(authority:ManagerAuthorityV1, fieldId:string)=>void;
}):ProductionScienceReaderV1 {
 if(config?.testOnly!==true||typeof config.resolveVerified!=="function"||typeof config.assertFieldAuthority!=="function")throw Error("REVIEWED_SOWING_TRUSTED_TEST_ONLY_COMPOSITION_REQUIRED");
 return async (a,p,evidence,_trace,mode,retained)=>{
  const e=evidence as any,s=p.payload,field=a.field_id;
  if(!field||!sameScope(a,s)||!sameScope(e?.scope,s)||e?.season_id!==s.season_id||e?.program_fact_id!==p.fact_id||
    e?.crop_code!=="CORN"||s.crop_code!=="CORN"||e?.product_type!=="GRAIN_MAIZE"||s.targets?.yield_target_basis?.product_type!=="GRAIN_MAIZE"||
    !["READ_DECISION_BASIS","CAPTURE_DECISION_BASIS"].includes(a.action))return denied();
  const retainedPin=mode==="REPLAY"?retained?.find(r=>r.role===reviewedSowingProjectionRole):null;
  if(mode==="REPLAY"&&(!retainedPin||!sha(retainedPin.sha256)||retainedPin.ref!=="sha256:"+retainedPin.sha256))return denied();
  const resolve=()=>{
   config.assertFieldAuthority(a,field);
   const row=config.resolveVerified({authority:a,program:p,mode,retainedProjectionSha256:retainedPin?.sha256??null});
   if(row&&'status' in row){
    if(mode==='REPLAY'||!exact(row,['status','organization_id','tenant_id','actor_id','credential_ref','field_grant_ref','program_fact_id'])||row.status!=='NO_REVIEWED_SOURCE_SELECTED'||!row.organization_id||row.tenant_id!==a.tenant_id||row.actor_id!==a.actor_id||row.credential_ref!==a.credential_ref||row.field_grant_ref!==a.grant_source_ref.id||row.program_fact_id!==p.fact_id)return denied();
    return null;
   }
   const v=row?.projection,r=v?.reviewed_reference,k=v?.reviewed_reference_pin,c=v?.common;
   if(!row||row.usage!==use||typeof row.organization_id!=="string"||!row.organization_id||row.tenant_id!==a.tenant_id||row.actor_id!==a.actor_id||row.credential_ref!==a.credential_ref||
      row.field_grant_ref!==a.grant_source_ref.id||!sha(row.boundary_sha256)||row.boundary_sha256!==v?.boundary_sha256||row.field_grant_ref!==v?.field_grant_ref||
      !r||!sameScope(r.scope,s)||r.season_id!==s.season_id||r.schema!=="GEOX_REVIEWED_CUSTOMER_SOWING_V1"||
      !k||k.role!==pinRole||k.ref!==r.fact_id||!sha(k.sha256)||k.sha256!==r.content_sha256||
      !reviewedChainMatches(c,r)||typeof r.issued_at!=="string"||typeof e.decision_cutoff!=="string"||r.issued_at>e.decision_cutoff)return denied();
   const {content_sha256,...body}=r;
   if(digest(body)!==content_sha256)return denied();
   const projectionSha=digest({organization_id:row.organization_id,tenant_id:row.tenant_id,field_grant_ref:row.field_grant_ref,
    boundary_sha256:row.boundary_sha256,source_use:row.usage,common:c,reviewed_reference_pin:k});
   if(retainedPin&&retainedPin.sha256!==projectionSha)return denied();
   return {r,k,projectionSha};
  };
  const first=resolve();
  if(!first){config.assertFieldAuthority(a,field);if(resolve()!==null)return denied();return null;}
  const r=structuredClone(first.r);
  issuedReferences.set(r,first.projectionSha);
  const siteBody={scope:r.scope,season_id:r.season_id,fact_id:"reviewed-site:"+first.projectionSha,issued_at:r.issued_at,
   region:r.region,reference_applicability:"REFERENCE_DOMAIN_MATCHED",season_start_date:r.season_start_date,season_end_date:r.season_end_date,
   texture:r.soil_texture,high_drying_and_anchorage_risk:r.high_drying_and_anchorage_risk};
  const site={...siteBody,content_sha256:digest(siteBody)};
  const selection:ScienceSourceSelectionV1=[{role:reviewedSowingProjectionRole,ref:"sha256:"+first.projectionSha,sha256:first.projectionSha},{role:"sowing.site",ref:site.fact_id,sha256:site.content_sha256},first.k];
  if(mode==="REPLAY"&&digest(selection)!==digest(retained))return denied();
  return {inputs:{sowing:{site,reviewed_reference:r}},selection,assertCurrent:()=>{if(resolve()?.projectionSha!==first.projectionSha)denied();}};
 };
}
