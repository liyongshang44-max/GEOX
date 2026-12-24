// Trusted in-process customer adapter for existing native A01–A08 contracts.
// This module issues no roles, source rights, review approvals or display/trace
// grants. Every operation must be admitted by the independent native provider.
import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
import {customerWorkspaceProfile} from './contract.mjs';
import {createCustomerAdrBasisTraceV1} from './customer-adr-basis-trace.mjs';
import {ManagerAuthorityErrorV1} from '../../../apps/server/src/auth/manager_authority_v1.ts';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {preparePerCropNativeReviewPlansV1} from '../../../apps/server/src/domain/agronomy/adr_native_review_workflow_v1.ts';
import {loadManagerNativeReviewBasisV1,readManagerNativeReviewJournalV1} from '../../../apps/server/src/routes/manager_native_review_v1.ts';
const fail=()=>new ManagerAuthorityErrorV1(403,'CUSTOMER_ADR_NATIVE_REVIEW_ADMISSION_REQUIRED');
const must=x=>{if(!x)throw fail();};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const fn=(...xs)=>xs.every(x=>typeof x==='function');
const fields=['tenant_id','project_id','group_id','field_id'];
const ops=new Set(['createDecisionProblem','createContextDatum','createAuthorizedContextReference','resolveContextReference','createContextManifest','executeKnowledgeRetrieval','createApplicabilityAssessment']);
const baseUrl='https://adr.customer-full-review.private.invalid';
const paths={createDecisionProblem:'/v1/decision-problems',createContextDatum:'/v1/context-data',createAuthorizedContextReference:'/v1/context-references',createContextManifest:'/v1/context-manifests',executeKnowledgeRetrieval:'/v1/knowledge-retrieval-results',createApplicabilityAssessment:'/v1/applicability-assessments'};
const pathFor=(op,request)=>op==='resolveContextReference'?'/v1/context-references/'+encodeURIComponent(request.resource.reference_ref.logical_id)+'/resolutions':paths[op];
const ident=x=>digest(x);

export function prepareCustomerAdrFullReviewV1({config,profile,readConfig,readPolicy,pool,authority,source,clock=Date.now}={}){
 must(config?.customerWorkspace==='TEST_ONLY'&&config?.r2DecisionWorkbench==='TEST_ONLY'&&config.writeAdmitted===true&&config.subject===profile?.subject&&
  source?.mode==='TEST_ONLY'&&source.scope==='A01_A08_APPLICABILITY'&&Number.isInteger(source.loopbackPort)&&source.loopbackPort>0&&source.loopbackPort<=65535&&
  fn(readConfig,readPolicy,authority,source.readRunAdmission,source.resolveBinding,source.getCredential,clock));
 const port=source.loopbackPort;
 const expected={...profile.scope,field_id:profile.field_id,actor_id:'fdw_'+profile.subject,mapping_version:'fdw-local-mapping-v1'};
 const currentPaths={subject:config.subject,ownerPolicy:config.ownerPolicy,fdwKit:config.fdwKit};
 const scoped=a=>!!a&&Object.entries(expected).every(([k,v])=>a[k]===v)&&a.valid_until_ms>clock();
 const local=(a,action)=>{
  try{
   const c=readConfig(),p=readPolicy(),fresh=customerWorkspaceProfile(p,profile.subject),now=clock();
   if(!scoped(a)||!Number.isFinite(now)||!Object.entries(currentPaths).every(([k,v])=>c[k]===v)||c.customerWorkspace!=='TEST_ONLY'||c.r2DecisionWorkbench!=='TEST_ONLY'||
      (action==='REQUEST_CROP_REVIEW'&&c.writeAdmitted!==true)||!same(fresh.scope,profile.scope)||fresh.field_id!==profile.field_id||fresh.farm_name!==profile.farm_name||!same(fresh.organizationRef,profile.organizationRef)||
      p.status!=='ACTIVE'||!p.field_grants.includes(action)||Date.parse(p.expires_at)<=now)return null;
   return {c,p};
  }catch{return null;}
 };
 const liveLocal=(a,action,snapshot)=>!!local(a,action)&&same(readConfig(),snapshot.c)&&same(readPolicy(),snapshot.p);
 const validPermit=(r,review,basis,land)=>{
  const m=r?.mapping,plan=m?.plan,t=plan?.target_ref;
  return r?.scope==='A01_A08_APPLICABILITY'&&id(r.approval_ref)&&!([land.p.approval_ref,land.c.r2CustomerAdrSourceGateway?.route_approval_ref].includes(r.approval_ref))&&
   Number.isFinite(r.valid_until_ms)&&r.valid_until_ms>clock()&&r.valid_until_ms<=Date.parse(land.p.expires_at)&&
   same(m?.manager_scope,expected)&&m.review_id===review&&m.basis_sha256===basis&&m.intent?.review_id===review&&
   Array.isArray(m.intent.documents)&&plan?.basis_sha256===basis&&plan?.decision_type==='CROP_SELECTION'&&plan?.use_purpose==='CROP_ESTABLISHMENT_APPLICABILITY'&&
   t?.organization_id===profile.organizationRef.id&&t?.tenant_id===profile.scope.tenant_id&&t?.field_id===profile.field_id&&
   plan?.use_class==='ADVISORY'&&plan?.decision_authority_mode==='RUNTIME_ONLY';
 };
 const readPermit=async(a,review,basis)=>{
  try{
   const land=local(a,'REQUEST_CROP_REVIEW');if(!land||!id(review)||!hash(basis))return null;
   const r=await source.readRunAdmission({manager_scope:structuredClone(expected),review_id:review,basis_sha256:basis});
   return validPermit(r,review,basis,land)&&liveLocal(a,'REQUEST_CROP_REVIEW',land)?structuredClone(r):null;
  }catch{return null;}
 };
 async function current(a,r){authority().assertCurrent(a,a.field_id,'REQUEST_CROP_REVIEW');must(same(await readPermit(a,r.mapping.review_id,r.mapping.basis_sha256),r));}
 async function state(a,r){
  const s=fields.map(k=>a[k]),c=await pool.connect();
  try{
   await c.query('BEGIN');await c.query("SET LOCAL statement_timeout='5s'");
   // Reuse original lock/geometry/current document verification; no source or
   // product write in this short recheck transaction.
   const row=await loadManagerNativeReviewBasisV1(c,a,r.mapping.review_id,true);
   must(row.actor_id===a.actor_id&&row.result.basis_sha256===r.mapping.basis_sha256&&same(row.basis.intent,r.mapping.intent));
   const j=await readManagerNativeReviewJournalV1(c,s,r.mapping.review_id,r.mapping.basis_sha256);
   const {credential_ref:_,...audit}=row.basis.audit;
   await c.query('COMMIT');return {j,basis:{...row.basis,audit}};
  }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
 }
 const attempts=new Map(),pending=new Map();
 const prune=()=>{for(const [k,v] of attempts)if(v.permit.valid_until_ms<=clock())attempts.delete(k);for(const [k,v] of pending)if(v.permit.valid_until_ms<=clock())pending.delete(k);};
 const checkPending=async v=>{await current(v.a,v.permit);const {j}=await state(v.a,v.permit),last=j.events.at(-1);must(last?.event==='WRITE_INTENT'&&last.details.request_sha256===v.request_sha256&&last.details.operation===v.operation&&same(last.details.request,v.request));};
 const provider={
  async customerRunAdmissionIdentity(attempt,a){
   const pin=attempts.get(attempt);must(pin&&pin.authority===a);await current(a,pin.permit);return digest(pin.permit.approval_ref);
  },
  async resolvePlan(request,a){
   const r=await readPermit(a,request.basis?.intent?.review_id,request.basis_sha256);must(r);
   await current(a,r);const {j,basis}=await state(a,r);
   must(!j.events.length&&j.attempt===request.attempt_id&&same(request.basis,basis));
   const plans=preparePerCropNativeReviewPlansV1(request,r.mapping.plan);
   // Exact bounded child plans only; the independently authorized source must
   // map every selected confirmed row. A08 may truthfully remain UNRESOLVED.
   must(plans.every(p=>p.datums.length>0));
   await current(a,r);prune();must(attempts.size<128&&!attempts.has(j.attempt));
   attempts.set(j.attempt,{permit:r,plans,authority:a});
   return structuredClone(r.mapping.plan);
  },
  consumer:{baseUrl,
   async resolveBinding(input){
    try{
     const {manager:a,operation,request_sha256,request}=input;
     must(ops.has(operation)&&request_sha256===digest({operation,request}));
     const candidates=[...attempts].filter(([key])=>request.logical_id.startsWith(key+':'));
     must(candidates.length===1);const [attempt,pin]=candidates[0];
     const r=pin.permit;must(a===pin.authority);
     await current(a,r);const {j}=await state(a,r),started=j.events[0],last=j.events.at(-1);
     must(j.attempt===attempt&&started?.event==='STARTED'&&same(started.details.plans,pin.plans)&&started.details.plans_sha256===digest(pin.plans)&&
      last?.event==='WRITE_INTENT'&&last.details.operation===operation&&last.details.request_sha256===request_sha256&&same(last.details.request,request)&&
      pin.plans.some(p=>p.crop_code===last.details.crop_code&&request.logical_id.startsWith(p.attempt_id+':')));
     const binding=await source.resolveBinding({...input,admission:structuredClone(r),crop_code:last.details.crop_code});
     if(!binding)return null;
     // Existing native consumer independently validates exact request, manager
     // scope, principal, authority ref and assigned validity before HTTP.
     must(binding.principal?.organization_id===profile.organizationRef.id&&binding.principal?.tenant_id===profile.scope.tenant_id&&binding.valid_until_ms<=r.valid_until_ms);
     await current(a,r);prune();must(pending.size<256&&!pending.has(request.logical_id));
     const key='customer-review:'+randomUUID(),value={a,permit:r,operation,request_sha256,request:structuredClone(request),binding:structuredClone(binding),key};
     pending.set(request.logical_id,value);
     return {...binding,credential_ref:key};
    }catch{return null;}
   },
   async getCredential(key){
    const v=[...pending.values()].find(x=>x.key===key);must(v);await checkPending(v);
    const token=await source.getCredential(v.binding.credential_ref,structuredClone(v.permit));
    await checkPending(v);return token;
   },
   async transport(url,init){
    const u=new URL(String(url)),wire=JSON.parse(String(init?.body??'null')),v=pending.get(wire?.logical_id);
    must(v&&u.origin===baseUrl&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname===pathFor(v.operation,v.request)&&
      init.method==='POST'&&init.redirect==='error'&&same(wire.resource,v.request.resource)&&wire.version===v.request.version&&
      same(wire.principal,v.binding.principal)&&same(wire.authorization_decision_ref,v.binding.authorization_ref)&&new Headers(init.headers).get('idempotency-key')===v.request.idempotency_key);
    try{
      await checkPending(v);
      const response=await fetch('http://127.0.0.1:'+port+u.pathname,{...init,redirect:'error'});
      const body=await response.arrayBuffer();
      // Transport may already have committed a native write. Revoke before
      // exposing its result, retaining the original unresolved WRITE_INTENT;
      // never reissue a request or infer it did not execute.
      await checkPending(v);
      return new Response([204,205,304].includes(response.status)?null:body,{status:response.status,statusText:response.statusText,headers:response.headers});
     }
    finally{pending.delete(v.request.logical_id);}
   }
  }
 };
 // Native scientific result projection retains only licensed status codes. A
 // distinct CURRENT display permission is required even after an A08 receipt.
 const resolveScientificResultDisplay=fn(source.resolveScientificResultDisplay)?async(request,a)=>{
  const land=local(a,'READ_CROP_REVIEW');if(!land||!same(request.scope,expected))return null;
  const result=await source.resolveScientificResultDisplay(request,a);
  // The original admission hash is in the immutable journal, so expiry or
  // a process restart cannot make it an independent display approval.
  let started;
  const db=await pool.connect();
  try{const j=await readManagerNativeReviewJournalV1(db,fields.map(k=>a[k]),request.review_id,request.basis_sha256);started=j.events[0];if(j.prev!==request.journal_sha256)return null;}catch{return null;}finally{db.release();}
  const prior=started?.details?.customer_run_admission_identity;
  if(!hash(prior)||prior===digest(result?.approval_ref??null))return null;
  const livePermit=await source.readRunAdmission({manager_scope:structuredClone(expected),review_id:request.review_id,basis_sha256:request.basis_sha256});
  if(!result||[livePermit?.approval_ref,land.p.approval_ref,land.c.r2CustomerAdrSourceGateway?.route_approval_ref,...[...attempts.values()].map(x=>x.permit.approval_ref)].includes(result.approval_ref))return null;
  return liveLocal(a,'READ_CROP_REVIEW',land)?result:null;
 }:undefined;
 const basisTrace=createCustomerAdrBasisTraceV1({source,local,liveLocal,expected,clock});
 return Object.freeze({adrNativeReview:provider,customerNativeReviewScope:'A01_A08_APPLICABILITY',...(basisTrace?{basisTrace}:{}),
  customerNativeReviewAvailable:async(a,review,basis,count)=>{const r=await readPermit(a,review,basis);return !!r&&r.mapping.intent.documents.length===count;},
  ...(resolveScientificResultDisplay?{resolveScientificResultDisplay}:{})
 });
}
