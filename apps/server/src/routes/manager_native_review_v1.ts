// P3P product-native assessment attempt journal in existing append-only P3P storage.
// An event is not a scientific assessment. Only exact native A08 receipts can be
// projected as assessment refs; no mutation of P3 basis or prior events.
import {randomUUID} from 'node:crypto';
import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import type {Pool,PoolClient} from 'pg';
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1,type ManagerAuthorityV1} from '../auth/manager_authority_v1.js';
import {digest,sha256} from '../domain/field/soil_csv_p2_v1.js';
import {createAdrReviewConsumerV1,AdrReviewConsumerErrorV1} from '../domain/agronomy/adr_review_consumer_v1.js';
import {prepareNativeReviewPlanV1,preparePerCropNativeReviewPlansV1,executeNativeReviewPlanV1,executePerCropNativeReviewPlansV1,CROP_ESTABLISHMENT_PURPOSE_V1,CROP_ESTABLISHMENT_DECISION_V1,type NativeReviewPlanResolverV1,type NativeReviewEventTypeV1} from '../domain/agronomy/adr_native_review_workflow_v1.js';
import {parseBoundedExecutionRequestV1,executionAuthorityIdentityV1,assertBoundedExecutionV1,guardedExecutionAuthorityV1,createBoundedExecutionConsumerV1} from '../domain/agronomy/adr_bounded_execution_v1.js';
type Obj=Record<string,any>;
export type ManagerNativeReviewConfigV1={resolvePlan:NativeReviewPlanResolverV1;consumer:Omit<Parameters<typeof createAdrReviewConsumerV1>[0],'authority'|'onPrepared'>;boundedAsyncMaxExecutionMs?:number;customerRunAdmissionIdentity?:(attempt:string,a:ManagerAuthorityV1)=>Promise<string>};
const table='geox_manager_v1.field_native_assessment_p3p_v1',reviews='geox_manager_v1.field_crop_review_p3_v1';
const where='tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4';
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const object=(v:unknown):v is Obj=>!!v&&typeof v==='object'&&!Array.isArray(v);
class Hold extends Error{constructor(public readonly status:number,code:string){super(code);}}
function requireThat(x:unknown,code:string,status=409):asserts x{if(!x)throw new Hold(status,code);}
function scope(a:ManagerAuthorityV1){return [a.tenant_id,a.project_id,a.group_id,a.field_id!];}
const attemptId=(s:string[],review:string)=>'native_'+digest({scope:s,review_id:review});
export const managerNativeReviewEventIdV1=(attempt:string,seq:number)=>attempt+':'+String(seq).padStart(4,'0');
async function tx<T>(pool:Pool,write:boolean,fn:(c:PoolClient)=>Promise<T>):Promise<T>{
 const c=await pool.connect();
 try{
  await c.query(write?'BEGIN':'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await c.query("SET LOCAL lock_timeout='5s'");await c.query("SET LOCAL statement_timeout='15s'");
  const result=await fn(c);await c.query('COMMIT');return result;
 }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
}
export async function loadManagerNativeReviewBasisV1(c:PoolClient,a:ManagerAuthorityV1,review:string,lock:boolean){
 const s=scope(a);
 const f=await c.query('SELECT field_id FROM public.field_index_v1 WHERE '+where+(lock?' FOR UPDATE':''),s);requireThat(f.rowCount===1,'NOT_FOUND',404);
 const x=(await c.query('SELECT review_id,actor_id,intent_sha256,basis,result,result_sha256,created_at FROM '+reviews+' WHERE '+where+' AND review_id=$5',[...s,review])).rows[0];
 requireThat(x,'NOT_FOUND',404);
 requireThat(object(x.basis)&&object(x.result)&&x.result.status==='PENDING_NATIVE_ASSESSMENT'&&x.result.action_authority===false&&digest(x.result)===x.result_sha256&&digest(x.basis)===x.result.basis_sha256&&digest({scope:x.basis.scope,actor_id:x.actor_id,intent:x.basis.intent})===x.intent_sha256&&digest(x.basis.scope)===digest({tenant_id:s[0],project_id:s[1],group_id:s[2],field_id:s[3]})&&x.basis.intent?.review_id===review,'ADR_REVIEW_BASIS_INTEGRITY');
 if(lock){
  requireThat(x.actor_id===a.actor_id,'ADR_REVIEW_OWNER_REQUIRED',403);
  const g=(await c.query('SELECT polygon_geojson_json,updated_ts_ms FROM public.field_polygon_v1 WHERE tenant_id=$1 AND field_id=$2 FOR SHARE',[s[0],s[3]])).rows[0];
  requireThat(g&&digest({geometry:g.polygon_geojson_json,updated_ts_ms:String(g.updated_ts_ms)})===x.basis.boundary_sha256,'ADR_REVIEW_BOUNDARY_CHANGED');
  for(const d of x.basis.documents){
   const current=(await c.query('SELECT revision,candidate_sha256,original_sha256,boundary_sha256 FROM geox_manager_v1.field_soil_document_revision_p2_v1 WHERE '+where+' AND document_id=$5 ORDER BY revision DESC LIMIT 1',[...s,d.document_id])).rows[0];
   const confirmation=(await c.query('SELECT confirmation_fact_id,candidate_sha256 FROM geox_manager_v1.field_soil_document_confirmation_p2_v1 WHERE '+where+' AND document_id=$5 AND revision=$6',[...s,d.document_id,d.revision])).rows[0];
   requireThat(current&&current.revision===d.revision&&current.candidate_sha256===d.candidate_sha256&&current.original_sha256===d.original_sha256&&current.boundary_sha256===d.boundary_sha256&&confirmation?.confirmation_fact_id===d.confirmation_fact_id&&confirmation.candidate_sha256===d.candidate_sha256,'ADR_REVIEW_DOCUMENT_CHANGED');
  }
 }
 return x;
}
export async function readManagerNativeReviewJournalV1(c:PoolClient,s:string[],review:string,basis_sha256:string){
 const attempt=attemptId(s,review);
 const rows=(await c.query('SELECT analysis_id,actor_id,result,result_sha256 FROM '+table+' WHERE '+where+' AND review_id=$5 AND left(analysis_id,$6)=$7 ORDER BY analysis_id ASC LIMIT 300',[...s,review,attempt.length+1,attempt+':'])).rows;
 let prev:string|null=null;const list:Obj[]=[];
 for(const [i,row] of rows.entries()){
  const e=row.result;
  requireThat(object(e)&&e.schema_version==='geox.native-assessment-attempt-event.v1'&&e.attempt_id===attempt&&e.review_id===review&&e.basis_sha256===basis_sha256&&e.actor_id===row.actor_id&&e.sequence===i&&row.analysis_id===managerNativeReviewEventIdV1(attempt,i)&&e.previous_sha256===prev&&digest(e)===row.result_sha256&&object(e.details)&&['STARTED','WRITE_INTENT','WRITE_PREPARED','WRITE_RECEIPT','FINISHED'].includes(e.event)&&(!i?e.event==='STARTED':e.event!=='STARTED')&&!list.some(x=>x.event==='FINISHED'),'ADR_ASSESSMENT_JOURNAL_INTEGRITY');
  if(i&&list[0].details.execution_mode==='BOUNDED_ASYNC')requireThat(e.details.execution_owner_id===list[0].details.execution_owner_id&&e.actor_id===list[0].actor_id,'ADR_ASSESSMENT_JOURNAL_OWNER');
  prev=row.result_sha256;list.push(e);
 }
 requireThat(rows.length<300,'ADR_ASSESSMENT_JOURNAL_LIMIT');
 return {attempt,events:list,prev};
}
function projection(j:{attempt:string;events:Obj[]}){
 const last=j.events.at(-1);
 const terminal=last?.event==='FINISHED'?last.details:null;
 const reservation=j.events[0]?.details;
 const bounded=reservation?.execution_mode==='BOUNDED_ASYNC';
 const withinWindow=bounded&&Number.isSafeInteger(reservation.execution_deadline_ms)&&Date.now()<reservation.execution_deadline_ms;
 const receipts=j.events.filter(e=>e.event==='WRITE_RECEIPT').map(e=>({operation:e.details.operation,ref:e.details.receipt.ref,response_sha256:e.details.receipt.response_sha256}));
 // Raw native payloads may include licensed knowledge. Do not expose them or
 // server credentials merely because the manager can read the question.
 const retrieved=j.events.find(e=>e.event==='WRITE_RECEIPT'&&e.details.operation==='executeKnowledgeRetrieval')?.details.receipt;
 const resource=retrieved?.resource;
 // Only safe operational metadata; do not expose raw candidates or licensed content.
 const perCrop=Array.isArray(j.events[0]?.details?.plans);
 const retrieval=!perCrop&&resource?.authority_class==='RETRIEVAL_EVIDENCE_NON_SCIENTIFIC'&&Array.isArray(resource.candidate_refs)?{authority_class:resource.authority_class,candidate_count:resource.candidate_refs.length,ref:retrieved.ref,runtime_profile_ref:resource.runtime_profile_ref,knowledge_release_ref:resource.knowledge_release_ref,deployment_ref:resource.deployment_ref}:null;
 const crop_results=perCrop?['CORN','SOYBEAN'].map(crop_code=>{const finished=Array.isArray(terminal?.crop_results)?terminal.crop_results.find((x:Obj)=>x.crop_code===crop_code):null;const writes=j.events.filter(e=>e.event==='WRITE_RECEIPT'&&e.details.crop_code===crop_code);const find=(op:string)=>writes.find(e=>e.details.operation===op)?.details.receipt;const ret=find('executeKnowledgeRetrieval');return {crop_code,status:finished?.status??(writes.length?'OUTCOME_RECONCILIATION_REQUIRED':'NOT_COMPLETED'),decision_problem_ref:find('createDecisionProblem')?.ref??null,context_manifest_ref:find('createContextManifest')?.ref??null,retrieval_ref:ret?.ref??null,knowledge_release_ref:ret?.resource?.knowledge_release_ref??null,assessment_refs:finished?.assessment_refs??[],scientific_result_content_display_authority:'NOT_ESTABLISHED'};}):undefined;
 return {retrieval,...(crop_results?{crop_results}:{}),attempt_id:j.attempt,status:terminal?.status??(last?(withinWindow?'NATIVE_EXECUTION_ACCEPTED':'OUTCOME_RECONCILIATION_REQUIRED'):'NOT_REQUESTED'),error_code:terminal?(terminal.error_code??null):(bounded&&!withinWindow?'ADR_BOUNDED_EXECUTION_WINDOW_ENDED':null),assessment_refs:terminal?.assessment_refs??[],receipts,action_authority:false,scientific_result_content_display_authority:'NOT_ESTABLISHED'};
}
async function insert(c:PoolClient,s:string[],a:ManagerAuthorityV1,review:string,basis:string,attempt:string,seq:number,prev:string|null,event:NativeReviewEventTypeV1,details:Obj){
 const result={schema_version:'geox.native-assessment-attempt-event.v1',attempt_id:attempt,review_id:review,basis_sha256:basis,actor_id:a.actor_id,sequence:seq,previous_sha256:prev,event,details};
 const hash=digest(result);
 await c.query('INSERT INTO '+table+'(tenant_id,project_id,group_id,field_id,analysis_id,review_id,actor_id,result,result_sha256,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,transaction_timestamp())',[...s,managerNativeReviewEventIdV1(attempt,seq),review,a.actor_id,JSON.stringify(result),hash]);
}
export type CustomerNativeReviewAvailabilityV1=(authority:ManagerAuthorityV1,review:string,basis:string,documentCount:number)=>Promise<boolean>;
export function registerManagerNativeReviewV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1,config?:ManagerNativeReviewConfigV1,customerReviewAvailable?:CustomerNativeReviewAvailabilityV1,customerReviewScope?:'A01_A08_APPLICABILITY'){
 const path='/api/v1/manager/fields/:field_id/crop-reviews/:review_id/native-assessment';
 const consumer=config?createAdrReviewConsumerV1({...config.consumer,authority}):null;
 // Durable STARTED is the non-transferable claim. Jobs are supervised only for
 // graceful shutdown; no authority or bearer is persisted or reconstructed.
 // A lost process cannot be replaced for this attempt. Expiry exposes HOLD.
 const jobs=new Set<Promise<void>>();let closing=false;
 app.addHook('onClose',async()=>{closing=true;await Promise.allSettled([...jobs]);});
 async function run(req:FastifyRequest,reply:FastifyReply,write:boolean){
  reply.header('cache-control','no-store');
  const {field_id,review_id}=req.params as any;
  if(!id(field_id)||!id(review_id))return reply.code(404).send({ok:false,error:'NOT_FOUND'});
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
  if(!token)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  const action=write?'REQUEST_CROP_REVIEW':'READ_CROP_REVIEW';
  try{
   const a=await authority.authorize(token,field_id,action),s=scope(a);
   const initial=await tx(pool,false,async c=>{
    const row=await loadManagerNativeReviewBasisV1(c,a,review_id,false);
    if(write)requireThat(row.actor_id===a.actor_id,'ADR_REVIEW_OWNER_REQUIRED',403);
    return {row,j:await readManagerNativeReviewJournalV1(c,s,review_id,row.result.basis_sha256)};
   });
   authority.assertCurrent(a,field_id,action);
   if(!write||initial.j.events.length){
    // Only status metadata. The original journal remains readable independently.
    const admission=customerReviewAvailable&&!write&&!initial.j.events.length?
     {native_request_available:!!config&&!closing&&initial.row.actor_id===a.actor_id&&await customerReviewAvailable(a,review_id,initial.row.result.basis_sha256,initial.row.basis.documents.length),native_request_scope:customerReviewScope??'A01_A07_RETRIEVAL_ONLY'}:{};
    authority.assertCurrent(a,field_id,action);
    const max=config?.boundedAsyncMaxExecutionMs;
    const offer=!write&&!initial.j.events.length&&initial.row.actor_id===a.actor_id&&!closing&&typeof max==='number'&&Number.isSafeInteger(max)&&max>=1000&&max<=300000?{bounded_async_max_execution_ms:max}:{};
    return reply.send({ok:true,...projection(initial.j),...offer,...admission});
   }
   let bounded:ReturnType<typeof parseBoundedExecutionRequestV1>;
   try{bounded=parseBoundedExecutionRequestV1(req.body,config?.boundedAsyncMaxExecutionMs);}catch(e){if(e instanceof AdrReviewConsumerErrorV1)throw new Hold(e.code==='ADR_NATIVE_REQUEST_BODY_INVALID'?400:403,e.code);throw e;}
   requireThat(!closing,'ADR_EXECUTION_SHUTTING_DOWN',503);
   if(customerReviewAvailable)requireThat(config&&await customerReviewAvailable(a,review_id,initial.row.result.basis_sha256,initial.row.basis.documents.length),'CUSTOMER_ADR_NATIVE_REVIEW_ADMISSION_REQUIRED',403);
   const execution=bounded?{execution_mode:bounded.execution_mode,execution_owner_id:randomUUID(),execution_deadline_ms:Date.now()+bounded.max_execution_ms,execution_authority_sha256:executionAuthorityIdentityV1(a)}:null;
   requireThat(config&&consumer,'ADR_FORMAL_PROVIDER_NOT_CONFIGURED',503);
   const basis_sha256=initial.row.result.basis_sha256,attempt=initial.j.attempt;
   const {credential_ref:_credential,...audit}=initial.row.basis.audit;
   const planRequest={basis_sha256,basis:{...initial.row.basis,audit},attempt_id:attempt,evaluation_time:new Date().toISOString()};
   const raw=await config.resolvePlan(structuredClone(planRequest),a);
   const perCrop=object(raw)&&(raw.use_purpose===CROP_ESTABLISHMENT_PURPOSE_V1||raw.decision_type===CROP_ESTABLISHMENT_DECISION_V1);
   const plans=perCrop?preparePerCropNativeReviewPlansV1(planRequest,raw):[prepareNativeReviewPlanV1(planRequest,raw)];
   const customerRunAdmissionIdentity=config.customerRunAdmissionIdentity?await config.customerRunAdmissionIdentity(attempt,a):null;
   requireThat(customerRunAdmissionIdentity===null||/^[a-f0-9]{64}$/.test(customerRunAdmissionIdentity),'ADR_NATIVE_CUSTOMER_ADMISSION_IDENTITY_INVALID');
   // Atomic reservation before any remote call. Second request sees journal and
   // cannot invoke; no automatic retry/resume after a crash or unknown outcome.
   const reserved=await tx(pool,true,async c=>{
    authority.assertCurrent(a,field_id,action);
    const row=await loadManagerNativeReviewBasisV1(c,a,review_id,true);requireThat(row.result.basis_sha256===basis_sha256,'ADR_REVIEW_BASIS_CHANGED');
    const j=await readManagerNativeReviewJournalV1(c,s,review_id,basis_sha256);
    if(j.events.length)return false;
    if(execution)assertBoundedExecutionV1(execution.execution_deadline_ms,closing);
    await insert(c,s,a,review_id,basis_sha256,attempt,0,null,'STARTED',{...(perCrop?{plans,plans_sha256:digest(plans)}:{plan:plans[0],plan_sha256:digest(plans[0])}),...(execution??{}),...(customerRunAdmissionIdentity?{customer_run_admission_identity:customerRunAdmissionIdentity}:{}),action_authority:false});
    return true;
   });
   if(reserved){
    let sequence=1;
    // Internal receipt persistence survives credential expiry; it cannot initiate
    // another write. All remote calls still recheck the opaque manager authority.
    const append=async(event:NativeReviewEventTypeV1,details:Obj)=>{
     await tx(pool,true,async c=>{
      const j=await readManagerNativeReviewJournalV1(c,s,review_id,basis_sha256);
      requireThat(j.events.length===sequence&&j.events[0]?.actor_id===a.actor_id&&j.events.at(-1)?.event!=='FINISHED','ADR_ASSESSMENT_JOURNAL_LEASE');
      if(execution){
       requireThat(j.events[0]?.details.execution_owner_id===execution.execution_owner_id&&j.events[0]?.details.execution_authority_sha256===execution.execution_authority_sha256,'ADR_ASSESSMENT_JOURNAL_OWNER');
       if(event==='WRITE_INTENT'||event==='WRITE_PREPARED')assertBoundedExecutionV1(execution.execution_deadline_ms,closing);
       if(event==='WRITE_PREPARED'){
        const prior=j.events.at(-1),prepared=details.prepared;
        requireThat(prior?.event==='WRITE_INTENT'&&prior.details.operation===prepared?.operation&&prior.details.request_sha256===prepared.request_sha256&&prior.details.request?.idempotency_key===prepared.idempotency_key&&typeof prepared.wire_body==='string'&&sha256(prepared.wire_body)===prepared.wire_body_sha256,'ADR_ASSESSMENT_PREPARED_INTENT_MISMATCH');
        const body=JSON.parse(prepared.wire_body),request=prior.details.request;
        requireThat(body.logical_id===request.logical_id&&body.version===request.version&&digest(body.resource)===digest(request.resource)&&digest(body.principal)===digest(prepared.principal)&&digest(body.authorization_decision_ref)===digest(prepared.authorization_ref),'ADR_ASSESSMENT_PREPARED_WIRE_MISMATCH');
        details={...details,operation:prepared.operation,...(prior.details.crop_code?{crop_code:prior.details.crop_code}:{})};
       }
       if(event==='WRITE_RECEIPT'){
        const prior=j.events.at(-2),prepared=j.events.at(-1);
        requireThat(prepared?.event==='WRITE_PREPARED'&&prepared.details.operation===details.operation&&prepared.details.crop_code===details.crop_code&&prepared.details.prepared.wire_body_sha256===details.receipt?.wire_body_sha256&&digest(prepared.details.prepared.principal)===digest(details.receipt?.principal)&&digest(prepared.details.prepared.authorization_ref)===digest(details.receipt?.authorization_ref),'ADR_ASSESSMENT_RECEIPT_PREPARED_MISMATCH');
        requireThat(prior?.event==='WRITE_INTENT'&&prior.details.operation===details.operation&&prior.details.crop_code===details.crop_code&&prior.details.request_sha256===details.receipt?.request_sha256&&prior.details.request?.idempotency_key===details.receipt?.idempotency_key&&prior.details.request?.logical_id===details.receipt?.ref?.logical_id&&prior.details.request?.version===details.receipt?.ref?.version,'ADR_ASSESSMENT_RECEIPT_INTENT_MISMATCH');
       }
      }
      await insert(c,s,a,review_id,basis_sha256,attempt,sequence,j.prev,event,{...details,...(execution?{execution_owner_id:execution.execution_owner_id}:{})});
     });sequence++;
    };
    if(execution){
     const deadline=execution.execution_deadline_ms;
     const guarded=createAdrReviewConsumerV1({...config.consumer,authority:guardedExecutionAuthorityV1(authority,deadline,()=>closing),onPrepared:prepared=>append('WRITE_PREPARED',{prepared})});
     const worker=createBoundedExecutionConsumerV1({authority,credential:token,original:a,deadline,closing:()=>closing,write:guarded.write});
     const run=async()=>{if(perCrop)await executePerCropNativeReviewPlansV1(a,plans,worker,append);else await executeNativeReviewPlanV1(a,plans[0],worker,append);};
     const job=run().catch(()=>{app.log.error('bounded native review interrupted; durable journal requires reconciliation');});
     jobs.add(job);job.then(()=>jobs.delete(job),()=>jobs.delete(job));
     authority.assertCurrent(a,field_id,action);
     return reply.code(202).send({ok:true,...projection({attempt,events:[{event:'STARTED',details:{...execution,...(perCrop?{plans}:{} )}}]})});
    }
    if(perCrop)await executePerCropNativeReviewPlansV1(a,plans,consumer,append);
    else await executeNativeReviewPlanV1(a,plans[0],consumer,append);
   }
   authority.assertCurrent(a,field_id,action);
   const result=await tx(pool,false,c=>readManagerNativeReviewJournalV1(c,s,review_id,basis_sha256));
   return reply.send({ok:true,...projection(result)});
  }catch(e){
   if(e instanceof Hold||e instanceof ManagerAuthorityErrorV1)return reply.code(e.status).send({ok:false,error:e.message});
   if(e instanceof AdrReviewConsumerErrorV1)return reply.code(409).send({ok:false,error:e.code});
   req.log.error({sqlstate:(e as any)?.code??null},'manager native assessment failed');
   return reply.code(503).send({ok:false,error:'ADR_NATIVE_ASSESSMENT_UNAVAILABLE_OR_RECONCILIATION_REQUIRED'});
  }
 }
 app.post(path,{bodyLimit:1024},(req,reply)=>run(req,reply,true));
 app.get(path,(req,reply)=>run(req,reply,false));
}
