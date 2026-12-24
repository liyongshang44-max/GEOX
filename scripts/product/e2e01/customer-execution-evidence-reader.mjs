// TEST_ONLY native-host composition of the existing F13 ports. Neither JSON
// configuration nor land access is evidence authority. The independent source
// must perform current authenticated Case READ (using the request credential)
// and return the original exact FopReadSourcesV0; never a prefilled case or
// synthetic proof. No provider, storage, grant issuance, writer or new route.
import {customerWorkspaceProfile,customerWeatherLandCurrent,hash} from './contract.mjs';
import {projectFopExecutionEvidenceReadV1} from '../../../apps/server/src/product_projection/customer/fop_execution_evidence_read_v1.ts';

const keys=['tenant_id','project_id','group_id','field_id'];
const sameScope=(a,b)=>!!a&&!!b&&keys.every(k=>a[k]===b[k]);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const validRef=r=>r?.kind==='CASE'&&id(r.id)&&Number.isSafeInteger(r.version)&&r.version>0&&/^sha256:[a-f0-9]{64}$/.test(r.content_hash);
const sameRef=(a,b)=>validRef(a)&&validRef(b)&&a.id===b.id&&a.version===b.version&&a.content_hash===b.content_hash;

export function createCustomerExecutionEvidenceReaderV1({
 testOnly, config, profile, readConfig, readPolicy, source, clock=Date.now
}={}){
 if(config?.r2ExecutionEvidence===undefined&&source===undefined)return undefined;
 if(testOnly!==true||config?.customerWorkspace!=='TEST_ONLY'||config?.r2DecisionWorkbench!=='TEST_ONLY'||
    config?.r2ExecutionEvidence!=='TEST_ONLY'||!profile||config.subject!==profile.subject||
    typeof readConfig!=='function'||typeof readPolicy!=='function'||typeof clock!=='function'||
    typeof source?.resolveDisplay!=='function'||typeof source?.resolveExecutionCase!=='function')
  throw Error('F13_TRUSTED_READER_REQUIRED');
 // Capture initial configuration values; only an independently approved
 // deployment can enable the source. Revocation or replacement denies reads.
 const initial=Object.freeze({subject:config.subject,ownerPolicy:config.ownerPolicy,fdwKit:config.fdwKit,
  customerWorkspace:config.customerWorkspace,r2DecisionWorkbench:config.r2DecisionWorkbench,r2ExecutionEvidence:config.r2ExecutionEvidence});
 const current=a=>{
  try{
   const c=readConfig(),p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),now=clock();
   if(!Number.isSafeInteger(now)||!Object.entries(initial).every(([k,v])=>c?.[k]===v)||
      a?.action!=='READ_FIELD_GEOMETRY'||a.actor_id!=='fdw_'+profile.subject||a.mapping_version!=='fdw-local-mapping-v1'||
      !Object.entries(profile.scope).every(([k,v])=>fresh.scope[k]===v&&a[k]===v)||
      !id(a.field_id)||![profile.field_id,profile.second_field_id,...(profile.additional_field_ids??[])].includes(a.field_id)||
      !customerWeatherLandCurrent(p,fresh,a.field_id,now)||!Number.isFinite(a.valid_until_ms)||a.valid_until_ms<=now||
      a.grant_source_ref?.issuer!=='urn:geox:local-owner:customer-workspace')return false;
   const version=String(p.revision)+':'+hash(JSON.stringify(p));
   const secondary=a.field_id===profile.second_field_id;
   const sourceRef=a.grant_source_ref;
   const approvalRef=a.field_id===fresh.field_id?p.approval_ref:secondary?p.r2_farm_scope?.second_access?.approval_ref:
    p.r2_additional_field_reads?.find(x=>x.field_id===a.field_id)?.approval_ref;
   return !!approvalRef&&sourceRef.id===approvalRef&&(sourceRef.version===version||
    secondary&&typeof sourceRef.version==='string'&&sourceRef.version.startsWith(version+':'));
  }catch{return false;}
 };
 const validDisplay=(g,a)=>!!g&&sameScope(g.scope,a)&&g.kind==='plans'&&g.actor_id===a.actor_id&&
  g.credential_ref===a.credential_ref&&id(g.approval_ref)&&g.approval_ref!==a.grant_source_ref.id&&
  Number.isFinite(Date.parse(g.valid_until))&&Date.parse(g.valid_until)>clock()&&Date.parse(g.valid_until)<=clock()+60000;
 const display=async(a,kind)=>{
  if(kind!=='plans'||!current(a))return null;
  const g=structuredClone(await source.resolveDisplay(a,kind));
  return current(a)&&validDisplay(g,a)?g:null;
 };
 return Object.freeze({
  async resolveDisplay(a,kind){
   try{return await display(a,kind);}catch{return null;}
  },
  async resolveExecutionCase(q){
   try{
    const a=q?.authority;
    if(!current(a)||typeof q.credential!=='string'||!q.credential||!id(q.plan_ref)||!id(q.index_source_fact_ref)||
       !(q.task_ref===null||id(q.task_ref)))return null;
    const grant=await display(a,'plans');if(!grant)return null;
    const input=structuredClone(await source.resolveExecutionCase(q));
    if(!current(a)||!input||!sameScope(input.scope,a)||!sameScope(input.case_record?.scope,a)||
       !validRef(input.case_record?.ref)||!Array.isArray(input.link_candidates)||!Array.isArray(input.facts))return null;
    const matches=input.link_candidates.filter(x=>x.operation_plan_id===q.plan_ref);
    if(matches.length!==1||!sameScope(matches[0].scope,a)||!sameRef(matches[0].case_ref,input.case_record.ref))return null;
    // Reuse the existing formal evidence validator. It rejects simulated
    // and unqualified chains and validates immutable Case/Plan/Task links.
    // The real recorded-context route still rechecks the mutable index head,
    // current authenticated source, receipt and queue in its read-only queries.
    const projected=await projectFopExecutionEvidenceReadV1(input,null,async()=>null,new Date(clock()).toISOString());
    if(projected.plan_ref!==q.plan_ref||projected.plan_fact_ref!==matches[0].operation_plan_fact_id||
       projected.task_ref!==q.task_ref)return null;
    const latestGrant=await display(a,'plans');
    if(!current(a)||!latestGrant||latestGrant.approval_ref!==grant.approval_ref||!validDisplay(grant,a))return null;
    return input;
   }catch{return null;}
  }
 });
}
