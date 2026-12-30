import {ManagerAuthorityErrorV1,type ManagerAuthorityV1} from '../../auth/manager_authority_v1.js';
import type {ProgramFactV1} from '../program/manager_field_program_v1.js';
import {digest} from '../field/soil_csv_p2_v1.js';
import type {ProductionScienceReaderV1} from './manager_production_science_v1.js';
export const reviewedPhosphorusPdfLabelRole='independent.reviewed_pdf_phosphorus_label';
const labelRole='phosphorus_potassium.p_fertilizer',use='CUSTOMER_INTERNAL_TEST_ONLY_P_FERTILIZER_LABEL';
const sha=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const keys=['tenant_id','project_id','group_id','field_id'];
const sameScope=(a:any,b:any)=>a&&b&&keys.every(k=>typeof a[k]==='string'&&a[k]===b[k]);
const exact=(v:any,k:string[])=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const authority=(r:any,kind:string)=>r?.kind===kind&&typeof r.logicalId==='string'&&!!r.logicalId&&typeof r.version==='string'&&!!r.version&&typeof r.semanticHash==='string'&&/^sha256:[a-f0-9]{64}$/.test(r.semanticHash);
const issued=new WeakMap<object,string>();
export const isIssuedReviewedPhosphorusPdfLabelV1=(v:unknown,pin:string)=>!!v&&typeof v==='object'&&issued.get(v)===pin;
const deny=():never=>{throw new ManagerAuthorityErrorV1(403,'PRIVATE_REVIEWED_PHOSPHORUS_PDF_LABEL_DENIED');};
export type ReviewedPhosphorusPdfLabelSelectionV1={usage:typeof use;actor_id:string;credential_ref:string;tenant_id:string;organization_id:string;field_grant_ref:string;boundary_sha256:string;product_fact_id:string;label_version:string;projection:Record<string,any>};
// The resolver is the existing trusted native ADR authority, not a browser
// claim. This reader only supplies a label for an already established P/K basis.
export function withReviewedPdfPhosphorusLabelV1(base:ProductionScienceReaderV1,config:{testOnly:true;resolveVerified:(key:{authority:ManagerAuthorityV1;program:ProgramFactV1;mode:'CAPTURE'|'CURRENT'|'REPLAY';retainedProofSha256:string|null})=>ReviewedPhosphorusPdfLabelSelectionV1|null;assertFieldAuthority:(a:ManagerAuthorityV1,field:string)=>void;}):ProductionScienceReaderV1{
 if(typeof base!=='function'||config?.testOnly!==true||typeof config.resolveVerified!=='function'||typeof config.assertFieldAuthority!=='function')throw Error('REVIEWED_PHOSPHORUS_PDF_LABEL_TRUSTED_COMPOSITION_REQUIRED');
 return async(a,p,evidence,trace,mode,retained)=>{
  const previous=mode==='REPLAY'?retained?.find(x=>x.role===reviewedPhosphorusPdfLabelRole):null;
  if(mode==='REPLAY'&&!previous)return base(a,p,evidence,trace,mode,retained);
  if(previous&&(!sha(previous.sha256)||previous.ref!=='sha256:'+previous.sha256))return deny();
  const filtered=previous?retained?.filter(x=>x.role!==reviewedPhosphorusPdfLabelRole&&x.role!==labelRole):retained;
  const current=await base(a,p,evidence,trace,mode,filtered);if(!current?.inputs.phosphorus_potassium){if(previous)return deny();return current;}
  if(!a.field_id||!sameScope(a,p.payload)||!['READ_DECISION_BASIS','CAPTURE_DECISION_BASIS'].includes(a.action))return deny();
  const resolve=()=>{
   config.assertFieldAuthority(a,a.field_id!);const row=config.resolveVerified({authority:a,program:p,mode,retainedProofSha256:previous?.sha256??null});
   if(!row)return null;
   const v=row.projection,r=v?.p_fertilizer,k=v?.pin,c=v?.common;
   if(row.usage!==use||row.actor_id!==a.actor_id||row.credential_ref!==a.credential_ref||row.tenant_id!==a.tenant_id||!row.organization_id||row.field_grant_ref!==a.grant_source_ref.id||!sha(row.boundary_sha256)||row.boundary_sha256!==v?.boundary_sha256||row.field_grant_ref!==v?.field_grant_ref||v?.program_fact_id!==p.fact_id||typeof row.product_fact_id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(row.product_fact_id)||typeof row.label_version!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(row.label_version)||v?.product_fact_id!==row.product_fact_id||v?.label_version!==row.label_version||v?.science_use!=='LABEL_IDENTITY_ONLY_NOT_APPLICATION_AUTHORITY'||
    !exact(r,['scope','season_id','issued_at','fact_id','product_label','p2o5_mass_pct','n_mass_pct','k2o_mass_pct','content_sha256'])||!sameScope(r.scope,p.payload)||r.season_id!==p.payload.season_id||typeof r.product_label!=='string'||!r.product_label||typeof r.p2o5_mass_pct!=='number'||!(r.p2o5_mass_pct>0&&r.p2o5_mass_pct<=100)||r.n_mass_pct!==0||r.k2o_mass_pct!==0||!k||k.role!==labelRole||k.ref!==r.fact_id||k.sha256!==r.content_sha256||!sha(k.sha256)||!exact(c,['schema','originalRef','claimRef','qualifiedKnowledgeRef','reviewRef','locator_sha256'])||c.schema!=='GEOX_REVIEWED_PDF_PHOSPHORUS_LABEL_CHAIN_V1'||!authority(c.originalRef,'SourceArtifact')||!authority(c.claimRef,'Claim')||!authority(c.qualifiedKnowledgeRef,'QualifiedKnowledge')||!authority(c.reviewRef,'SourceFaithfulReviewDecision')||!sha(c.locator_sha256))return deny();
   const {content_sha256,...body}=r;if(digest(body)!==content_sha256)return deny();
   const h=digest({common:c,pin:k,program_fact_id:v.program_fact_id,field_grant_ref:row.field_grant_ref,boundary_sha256:row.boundary_sha256,product_fact_id:row.product_fact_id,label_version:row.label_version,organization_id:row.organization_id,tenant_id:row.tenant_id});
   if(previous&&previous.sha256!==h)return deny();return {r,k,h};
  };
  const proof=resolve();if(!proof){if(previous)return deny();return current;}
  if(current.inputs.phosphorus_potassium.p_fertilizer!==undefined&&current.inputs.phosphorus_potassium.p_fertilizer!==null||current.selection.some(x=>x.role===labelRole||x.role===reviewedPhosphorusPdfLabelRole))return deny();
  const r=structuredClone(proof.r);issued.set(r,proof.h);
  const result={inputs:{...current.inputs,phosphorus_potassium:{...current.inputs.phosphorus_potassium,p_fertilizer:r}},selection:[...current.selection,{role:reviewedPhosphorusPdfLabelRole,ref:'sha256:'+proof.h,sha256:proof.h},proof.k],assertCurrent(){current.assertCurrent();if(resolve()?.h!==proof.h)deny();}};
  if(previous&&digest(result.selection)!==digest(retained))return deny();return result;
 };
}
