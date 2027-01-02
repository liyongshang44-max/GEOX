// Read-only verification of independently retained TEST_ONLY manual-work
// source facts. This is not a Task/Receipt writer, a manager declaration, a
// stock posting or an actual operating event. No new service or store.
import type {PoolClient} from 'pg';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {digest} from '../field/soil_csv_p2_v1.js';
import type {ManualWorkRequestPermitV1} from '../../auth/manager_autonomous_draft_authority_v1.js';
import type {readPreseasonSoilWorkV1} from './preseason_soil_work_store_v1.js';
import type {MeasureReviewEventV1} from './manager_measure_review_v1.js';
type Scope=ManualWorkRequestPermitV1['scope'];
type Work=Awaited<ReturnType<typeof readPreseasonSoilWorkV1>>[number];
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'] as const;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const hash=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const ms=(v:unknown):v is number=>Number.isSafeInteger(v)&&Number(v)>0;
const qty=(v:unknown):v is number=>Number.isSafeInteger(v)&&Number(v)>=0&&Number(v)<=1e9;
const same=(a:Scope,b:Scope)=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
const source='test-only/independent-manual-modeled-effect/v1',type='independent_manual_modeled_effect_observation_v1';
const kinds=['STOCK_BEFORE','STOCK_AFTER','FIELD_SEED_PLACEMENT'] as const;
type Kind=typeof kinds[number];
export type ManualModeledEffectPermitV1=typeof flags&{
 purpose:'READ_INDEPENDENT_MANUAL_MODELED_EFFECT_TEST_ONLY';status:'ACTIVE';scope:Scope;owner_actor_id:string;manual_request_approval_ref:string;effect_approval_ref:string;source_ref:string;source_version:string;operation_ref:string;
 work_id:string;request_qualification_sha256:string;resource_source_ref:string;seed_lot_code:string;seed_label_sha256:string;seed_quality_source_sha256:string;valid_until_ms:number;
};
export type ManualModeledEffectRawV1=typeof flags&{
 scope:Scope;owner_actor_id:string;work_id:string;request_qualification_sha256:string;manual_request_approval_ref:string;effect_approval_ref:string;source_ref:string;source_version:string;operation_ref:string;resource_source_ref:string;seed_lot_code:string;seed_label_sha256:string;seed_quality_source_sha256:string;
 kind:Kind;unit:'SEEDS';quantity:number;observed_at_ms:number;retained_at_ms:number;operation_completed_at_ms:number|null;
 semantics:'INDEPENDENT_MODEL_ONLY_EXACT_WORK_TRANSFER_NO_OTHER_MOVEMENTS';actual_quantity:null;content_sha256:string;
};
export type ManualModeledEffectPortsV1={
 readCurrentPermit:(tx:Pick<PoolClient,'query'>,scope:Scope,work_id:string)=>Promise<ManualModeledEffectPermitV1|null>;
 assertCurrent:(tx:Pick<PoolClient,'query'>,permit:ManualModeledEffectPermitV1,rows:readonly ManualModeledEffectRawV1[])=>Promise<boolean>;
};
export type VerifiedManualModeledEffectV1=typeof flags&{
 status:'MODELED_EFFECT_VERIFIED_NOT_ACTUAL';semantics:'INDEPENDENT_MODELED_MANUAL_WORK_EFFECT_NOT_ACTUAL_OPERATING_FACT';scope:Scope;owner_actor_id:string;
 work_id:string;review_event_id?:string;worker_receipt?:WorkerReceiptProofV1;request_qualification_sha256:string;manual_request_approval_ref:string;effect_approval_ref:string;source_ref:string;source_version:string;operation_ref:string;resource_source_ref:string;seed_lot_code:string;seed_label_sha256:string;
 source_facts:{kind:Kind;fact_id:string;sha256:string}[];operation_completed_at_ms:number;modeled_quantity:number;quantity_unit:'SEEDS';actual_quantity:null;actual_cost:null;actual_operating_fact_written:false;effect_sha256:string;
};
type WorkerReceiptProofV1={receipt_fact_id:string;assignment_id:string;worker_actor_id:string;proof_sha256:string};
type WorkerCompletionV1={kind:'WORKER_RECEIPT';proof:WorkerReceiptProofV1;completed:number;reported:number;quantity:number};
type WorkerReadV1={status:'ABSENT'|'PENDING'|'CONFLICT'|'EXCEPTION'}|{status:'COMPLETED';completion:WorkerCompletionV1};
const workerProof=(v:unknown):v is WorkerReceiptProofV1=>!!v&&typeof v==='object'&&id((v as WorkerReceiptProofV1).receipt_fact_id)&&id((v as WorkerReceiptProofV1).assignment_id)&&id((v as WorkerReceiptProofV1).worker_actor_id)&&hash((v as WorkerReceiptProofV1).proof_sha256);
// Consume only the original isolated linked assignment and its canonical
// receipt + original assignment submit audit. The reference itself grants
// neither execution nor any right to fabricate a manager review.
async function readBoundWorkerAssignmentV1(tx:Pick<PoolClient,'query'>,scope:Scope,work:Work,manualPermit?:ManualWorkRequestPermitV1){
 if(process.env.NODE_ENV!=='test'||process.env.GEOX_RUNTIME_ENV!=='test'||(manualPermit&&!/^geox_[a-z0-9_]*test[a-z0-9_]*$/.test(manualPermit.isolated_database_name)))return {status:'ABSENT' as const};
 const conflict=()=>({status:'CONFLICT' as const});
 try{
  if(!manualPermit&&!/^geox_[a-z0-9_]*test[a-z0-9_]*$/.test((await tx.query("SELECT current_database() AS db")).rows[0]?.db??""))return {status:"ABSENT" as const};
  const iso=(await tx.query("SELECT current_database() AS db,current_user AS principal,host(inet_server_addr()) AS addr,pg_catalog.has_schema_privilege(current_user,'public','CREATE') AS can_create,to_regclass('public.work_assignment_index_v1') AS assignments")).rows[0];
  if(!/^geox_[a-z0-9_]*test[a-z0-9_]*$/.test(iso?.db??''))return {status:'ABSENT' as const};
  if((manualPermit&&(iso?.db!==manualPermit.isolated_database_name||iso?.principal!==manualPermit.isolated_principal))||iso?.can_create!==false||!['127.0.0.1','::1'].includes(iso?.addr))return conflict();
  if(!iso.assignments)return {status:'ABSENT' as const};
  const origin=work.draft.autonomous_creation,m=origin?.manual_request,w=origin?.conditional_window;
  if(!m||!m.release||!w||!same({...work.draft.scope,program_id:work.draft.program_id,season_id:work.draft.season_id,program_fact_id:work.draft.program_fact_id},scope)||(manualPermit&&(!same(scope,manualPermit.scope)||origin.approval_ref!==manualPermit.approval_ref))||m.quantity_unit!=='SEEDS')return conflict();
  const linked=(await tx.query("SELECT assignment_id,act_task_id,executor_id,status,origin_ref_id FROM public.work_assignment_index_v1 WHERE tenant_id=$1 AND origin_ref_id=$2 LIMIT 2",[scope.tenant_id,work.fact_id])).rows;
  if(!linked.length)return {status:'ABSENT' as const};
  const a=linked[0],expected='fop_wa_'+createHash('sha256').update(work.fact_id).digest('hex');
  if(linked.length!==1||a.assignment_id!==expected||!id(a.act_task_id)||!id(a.executor_id))return conflict();
  if(!['ASSIGNED','ACCEPTED','ARRIVED','SUBMITTED','CANCELLED','EXPIRED'].includes(a.status))return conflict();
  const find=async(type:string,key:string,value:string)=>(await tx.query("SELECT fact_id,source,record_json FROM public.facts WHERE record_json->>'type'=$1 AND record_json#>>ARRAY['payload',$2]=$3 AND record_json#>>'{payload,tenant_id}'=$4 AND record_json#>>'{payload,project_id}'=$5 AND record_json#>>'{payload,group_id}'=$6 ORDER BY occurred_at DESC,fact_id DESC LIMIT 1",[type,key,value,scope.tenant_id,scope.project_id,scope.group_id])).rows[0];
  const taskRow=await find('ao_act_task_v0','act_task_id',a.act_task_id),task=taskRow?.record_json?.payload;
  const planRow=await find('operation_plan_v1','operation_plan_id',String(task?.operation_plan_id??'')),plan=planRow?.record_json?.payload;
  const reqRow=await find('approval_request_v1','request_id',String(task?.approval_request_id??'')),request=reqRow?.record_json?.payload,proposal=request?.proposal;
  const expectedLink={work_fact_id:work.fact_id,program_fact_id:scope.program_fact_id,qualification_sha256:m.qualification_sha256,executor_id:a.executor_id};
  const exact=(v:any)=>keys.slice(0,6).every(k=>v?.[k]===scope[k]);
  if(taskRow?.source!=='api/control/ao_act'||!['api/control/ao_act','api/v1/approvals/approve'].includes(planRow?.source)||reqRow?.source!=='api/v1/approvals/approve'||
    !exact(task)||!exact(plan)||!exact(request)||task?.action_type!=='SEED'||plan?.action_type!=='SEED'||proposal?.action_type!=='SEED'||
    !isDeepStrictEqual(task.meta?.fop_manual_work_ref,expectedLink)||!isDeepStrictEqual(proposal.meta?.fop_manual_work_ref,expectedLink)||
    request.status!=='APPROVED'||plan.approval_request_id!==task.approval_request_id||plan.approval_decision!=='APPROVE'||
    task.parameters?.seed_count!==m.requested_quantity||!isDeepStrictEqual(task.parameters,proposal.parameters)||!isDeepStrictEqual(plan.parameters,proposal.parameters)||
    ![task.target,plan.target,proposal.target].every(t=>t?.kind==='field'&&t?.ref===scope.field_id)||
    !isDeepStrictEqual(task.time_window,proposal.time_window)||!ms(task.time_window?.start_ts)||!ms(task.time_window?.end_ts)||
    task.time_window.start_ts<w.start_ms||task.time_window.end_ts>w.end_ms)return conflict();
  const decision=(await tx.query("SELECT source,record_json FROM public.facts WHERE fact_id=$1",[plan.approval_decision_fact_id])).rows[0];
  const d=decision?.record_json?.payload;
  if(decision?.source!=='api/v1/approvals/approve'||decision?.record_json?.type!=='approval_decision_v1'||!['APPROVE','APPROVED'].includes(d?.decision)||d?.approval_request_id!==request.request_id||
    d?.actor_id!==request.approved_by_actor_id||request.actor_id===d.actor_id||request.token_id===d.token_id||!keys.slice(0,3).every(k=>d?.[k]===scope[k]))return conflict();
  return {status:'LINKED' as const,assignment:a,taskRow,planRow,reqRow,decision};
 }catch{return conflict();}
}
// The ordinary manager may read only this work's confirmed assignment state.
// This is not action authority or a claim of delivery or verified effect.
export async function readBoundWorkerAssignmentStatusV1(tx:Pick<PoolClient,'query'>,scope:Scope,work:Work){
 const result=await readBoundWorkerAssignmentV1(tx,scope,work);
 if(result.status==='ABSENT')return null;
 if(result.status!=='LINKED')return 'UNCONFIRMED';
 const a=result.assignment,status=String(a.status) as 'ASSIGNED'|'ACCEPTED'|'ARRIVED'|'SUBMITTED'|'CANCELLED'|'EXPIRED';
 // A status row alone cannot prove the named person actually accepted or
 // reported. Read the original actor-attributed transition fact and audit.
 if(status==='ACCEPTED'||status==='ARRIVED'||status==='SUBMITTED'){
  try{
   const expectedFrom=status==='ACCEPTED'?'ASSIGNED':status==='ARRIVED'?'ACCEPTED':'ARRIVED';
   const type=status==='SUBMITTED'?'work_assignment_submitted_v1':'work_assignment_status_changed_v1';
   const evidence=(await tx.query("SELECT a.audit_id,a.actor_id,a.token_id,a.executor_id,a.act_task_id,a.from_status,a.to_status,a.note,f.record_json FROM work_assignment_audit_v1 a JOIN facts f ON f.record_json#>>'{payload,audit_id}'=a.audit_id AND f.record_json#>>'{entity,tenant_id}'=a.tenant_id AND f.source='api/human_executor_v1' AND f.record_json->>'type'=$4 WHERE a.tenant_id=$1 AND a.assignment_id=$2 AND a.status=$3 LIMIT 2",[scope.tenant_id,a.assignment_id,status,type])).rows;
   const ev=evidence[0],p=ev?.record_json?.payload;
   if(evidence.length!==1||ev.actor_id!==a.executor_id||ev.executor_id!==a.executor_id||ev.act_task_id!==a.act_task_id||
     ev.from_status!==expectedFrom||ev.to_status!==status||!p||p.actor_id!==ev.actor_id||p.token_id!==ev.token_id||p.act_task_id!==a.act_task_id||
     p.assignment_id!==a.assignment_id||p.status!==status||p.from_status!==expectedFrom||p.to_status!==status||
     (status==='SUBMITTED'&&(!id(p.receipt_fact_id)||ev.note!=='RECEIPT_FACT:'+p.receipt_fact_id)))return 'UNCONFIRMED';
  }catch{return 'UNCONFIRMED';}
 }
 return status;
}
export async function readBoundWorkerManualCompletionV1(tx:Pick<PoolClient,'query'>,scope:Scope,manualPermit:ManualWorkRequestPermitV1,work:Work):Promise<WorkerReadV1>{
 const conflict=():WorkerReadV1=>({status:'CONFLICT'});
 try{
  const linked=await readBoundWorkerAssignmentV1(tx,scope,work,manualPermit);
  if(linked.status==='ABSENT')return {status:'ABSENT'};
  if(linked.status!=='LINKED')return conflict();
  const {assignment:a,taskRow,planRow,reqRow,decision}=linked,task=taskRow.record_json.payload,plan=planRow.record_json.payload;
  const m=work.draft.autonomous_creation!.manual_request!;
  if(['CANCELLED','EXPIRED'].includes(a.status))return {status:'EXCEPTION'};
  if(a.status!=='SUBMITTED')return {status:'PENDING'};
  if(planRow.source!=='api/control/ao_act'||!id(plan.receipt_fact_id))return conflict();
  const receipts=(await tx.query("SELECT fact_id,source,record_json FROM public.facts WHERE record_json->>'type'='ao_act_receipt_v0' AND record_json#>>'{payload,tenant_id}'=$1 AND record_json#>>'{payload,project_id}'=$2 AND record_json#>>'{payload,group_id}'=$3 AND record_json#>>'{payload,act_task_id}'=$4 LIMIT 2",[scope.tenant_id,scope.project_id,scope.group_id,a.act_task_id])).rows;
  const rr=receipts[0],r=rr?.record_json?.payload;
  if(receipts.length!==1||rr.source!=='api/control/ao_act'||rr.fact_id!==plan.receipt_fact_id||plan.act_task_id!==a.act_task_id||
    r.operation_plan_id!==task.operation_plan_id||r.executor_id?.kind!=='human'||r.executor_id?.namespace!=='operator_auth_v1'||r.executor_id?.id!==a.executor_id||
    r.meta?.assignment_id!==a.assignment_id||r.meta?.submit_source!=='api/v1/work-assignments/:assignmentId/submit'||
    r.execution_coverage?.kind!=='field'||r.execution_coverage?.ref!==scope.field_id)return conflict();
  const guards=(await tx.query("SELECT receipt_fact_id,receipt_sha256 FROM geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND act_task_id=$4",[scope.tenant_id,scope.project_id,scope.group_id,a.act_task_id])).rows;
  if(guards.length!==1||guards[0].receipt_fact_id!==rr.fact_id||!hash(guards[0].receipt_sha256))return conflict();
  // Reuse the original canonical stable receipt digest; the server-added
  // evidence trace and idempotency key were not part of the guarded digest.
  const canonicalMeta=Object.fromEntries(Object.entries(r.meta??{}).filter(([k])=>k!=='idempotency_key'&&k!=='evidence_trace'));
  const canonical={tenant_id:r.tenant_id,project_id:r.project_id,group_id:r.group_id,operation_plan_id:r.operation_plan_id,act_task_id:r.act_task_id,
    executor_id:r.executor_id,execution_time:r.execution_time,execution_coverage:r.execution_coverage,resource_usage:r.resource_usage,
    evidence_refs:r.evidence_refs,logs_refs:r.logs_refs,status:r.status??null,constraint_check:r.constraint_check,observed_parameters:r.observed_parameters,
    device_refs:r.device_refs??null,meta:canonicalMeta};
  if(digest(canonical)!==guards[0].receipt_sha256)return conflict();
  const submitted=(await tx.query("SELECT fact_id,record_json FROM public.facts WHERE source='api/human_executor_v1' AND record_json->>'type'='work_assignment_submitted_v1' AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{payload,assignment_id}'=$2 LIMIT 2",[scope.tenant_id,a.assignment_id])).rows;
  const sub=submitted[0]?.record_json?.payload;
  if(submitted.length!==1||sub.act_task_id!==a.act_task_id||sub.actor_id!==a.executor_id||sub.executor_id!==a.executor_id||
    sub.status!=='SUBMITTED'||sub.from_status!=='ARRIVED'||sub.receipt_fact_id!==rr.fact_id||!id(sub.audit_id))return conflict();
  const audits=(await tx.query("SELECT audit_id,actor_id,token_id,executor_id,act_task_id,from_status,to_status,note FROM work_assignment_audit_v1 WHERE tenant_id=$1 AND assignment_id=$2 AND audit_id=$3 LIMIT 2",[scope.tenant_id,a.assignment_id,sub.audit_id])).rows;
  const audit=audits[0];
  if(audits.length!==1||audit.actor_id!==a.executor_id||audit.token_id!==sub.token_id||audit.executor_id!==a.executor_id||audit.act_task_id!==a.act_task_id||
    audit.from_status!=='ARRIVED'||audit.to_status!=='SUBMITTED'||audit.note!=='RECEIPT_FACT:'+rr.fact_id)return conflict();
  const started=r.execution_time?.start_ts,completed=r.execution_time?.end_ts,reported=Date.parse(sub.changed_at),quantity=r.observed_parameters?.seed_count;
  if(!ms(started)||!ms(completed)||!ms(reported)||started<m.release!.released_at_ms||started<task.time_window.start_ts||completed<started||completed>=task.time_window.end_ts||reported<completed||reported>Date.now()||
    !qty(quantity)||quantity>m.requested_quantity)return conflict();
  if(r.status!=='executed'||plan.status!=='SUCCEEDED'||r.constraint_check?.violated!==false||quantity===0)return {status:'EXCEPTION'};
  const proof={receipt_fact_id:rr.fact_id,assignment_id:a.assignment_id,worker_actor_id:a.executor_id,proof_sha256:digest([a,taskRow,planRow,reqRow,decision,rr,guards[0],submitted[0],audit])};
  return {status:'COMPLETED',completion:{kind:'WORKER_RECEIPT',proof,completed,reported,quantity}};
 }catch{return conflict();}
}
export const manualModeledEffectFactIdV1=(p:Pick<ManualModeledEffectRawV1,'scope'|'source_ref'|'operation_ref'|'kind'>)=>'manual_model_effect_'+digest([p.scope.tenant_id,p.source_ref,p.operation_ref,p.kind]);
const hold=(reason:string)=>({status:'HOLD' as const,reason,actual_quantity:null,actual_cost:null,actual_operating_fact_written:false,...flags});
export function validVerifiedManualModeledEffectV1(e:VerifiedManualModeledEffectV1|undefined,scope:Scope,actor:string,approval:string):e is VerifiedManualModeledEffectV1{
 try{if(!e)return false;const {effect_sha256,...body}=e;
  return same(e.scope,scope)&&e.owner_actor_id===actor&&e.manual_request_approval_ref===approval&&[e.work_id,e.effect_approval_ref,e.source_ref,e.source_version,e.operation_ref,e.resource_source_ref].every(id)&&((id(e.review_event_id)&&e.worker_receipt===undefined)||(e.review_event_id===undefined&&workerProof(e.worker_receipt)))&&[e.request_qualification_sha256,e.seed_label_sha256,effect_sha256].every(hash)&&effect_sha256===digest(body)&&e.effect_approval_ref!==approval&&typeof e.seed_lot_code==='string'&&e.seed_lot_code.length>0&&e.status==='MODELED_EFFECT_VERIFIED_NOT_ACTUAL'&&e.semantics==='INDEPENDENT_MODELED_MANUAL_WORK_EFFECT_NOT_ACTUAL_OPERATING_FACT'&&e.quantity_unit==='SEEDS'&&qty(e.modeled_quantity)&&e.modeled_quantity>0&&ms(e.operation_completed_at_ms)&&Array.isArray(e.source_facts)&&e.source_facts.length===3&&kinds.every(k=>e.source_facts.filter(x=>x.kind===k&&id(x.fact_id)&&hash(x.sha256)&&x.fact_id===manualModeledEffectFactIdV1({...e,kind:k})).length===1)&&e.actual_quantity===null&&e.actual_cost===null&&e.actual_operating_fact_written===false&&e.test_only===true&&e.production_hold===true&&e.physical_execution===false&&e.action_authority===false;
 }catch{return false;}
}
export async function verifyManagerManualModeledEffectV1(tx:Pick<PoolClient,'query'>,i:{
 scope:Scope;owner_actor_id:string;manualPermit:ManualWorkRequestPermitV1;work:Work;completion:MeasureReviewEventV1|WorkerCompletionV1;
 seed_lot_code:string;seed_label_sha256:string;ports:ManualModeledEffectPortsV1;clock:()=>number;check:()=>void;
}){
 try{
  const {scope,owner_actor_id,manualPermit,work,completion,ports}=i,origin=work.draft.autonomous_creation,m=origin?.manual_request,release=m?.release,w=origin?.conditional_window,now=i.clock();
  const worker='kind' in completion&&completion.kind==='WORKER_RECEIPT'?completion:null,review=worker?null:completion as MeasureReviewEventV1;
  if(!m||!release||!w||(!worker&&(review?.input.action!=='COMPLETE'||!review.input.manual_execution_evidence?.completed_at))||!same(scope,manualPermit.scope)||manualPermit.owner_actor_id!==owner_actor_id||manualPermit.approval_ref!==origin.approval_ref||manualPermit.status!=='ACTIVE'||manualPermit.purpose!=='AUTONOMOUS_MANUAL_WORK_REQUEST_TEST_ONLY'||manualPermit.valid_until_ms<=now||work.draft.program_fact_id!==scope.program_fact_id||work.draft.program_id!==scope.program_id||work.draft.season_id!==scope.season_id||!keys.slice(0,4).every(k=>work.draft.scope[k as keyof typeof work.draft.scope]===scope[k])||work.draft.prepared_for_actor_id!==owner_actor_id||work.draft.production_measure?.kind!=='SOWING'||m.quantity_unit!=='SEEDS'||!qty(m.requested_quantity)||m.requested_quantity<=0||(!worker&&(review?.work_id!==work.fact_id||review.program_fact_id!==scope.program_fact_id||review.season_id!==scope.season_id||review.basis_fact_id!==origin.basis_fact_id||!id(review.id)))||!id(origin.resource_source_ref)||!hash(i.seed_label_sha256)||typeof i.seed_lot_code!=='string'||!i.seed_lot_code.length)return hold('MANUAL_REQUEST_INDEPENDENT_EFFECT_NOT_ESTABLISHED');
  const reviewInput=review?.input,declared=reviewInput?.action==='COMPLETE'?reviewInput.manual_execution_evidence:undefined,completed=worker?.completed??Date.parse(declared!.completed_at!),reportAt=worker?.reported??Date.parse(review!.at),actualQuantity=worker?.quantity??declared!.actual_quantity;
  if(!ms(completed)||!ms(reportAt)||completed<release.released_at_ms||completed<w.start_ms||completed>=w.end_ms||completed>reportAt||reportAt>now||
     (!worker&&(reviewInput?.action!=='COMPLETE'||reviewInput.actual_on!==declared!.completed_at!.slice(0,10)||declared!.quantity_unit!=='SEEDS'))||!qty(actualQuantity)||actualQuantity<=0)return hold('MANUAL_REQUEST_DECLARED_EFFECT_CONFLICT');
  i.check();const permit=structuredClone(await ports.readCurrentPermit(tx,scope,work.fact_id));
  if(!permit||permit.status!=='ACTIVE'||permit.purpose!=='READ_INDEPENDENT_MANUAL_MODELED_EFFECT_TEST_ONLY'||!same(permit.scope,scope)||permit.owner_actor_id!==owner_actor_id||permit.manual_request_approval_ref!==manualPermit.approval_ref||permit.effect_approval_ref===manualPermit.approval_ref||permit.effect_approval_ref===m.source_ref||permit.work_id!==work.fact_id||permit.request_qualification_sha256!==m.qualification_sha256||permit.resource_source_ref!==origin.resource_source_ref||permit.seed_lot_code!==i.seed_lot_code||permit.seed_label_sha256!==i.seed_label_sha256||permit.seed_quality_source_sha256!==release.seed_quality_source_sha256||![permit.effect_approval_ref,permit.source_ref,permit.source_version,permit.operation_ref].every(id)||!ms(permit.valid_until_ms)||permit.valid_until_ms<=now||permit.valid_until_ms>manualPermit.valid_until_ms||permit.test_only!==true||permit.production_hold!==true||permit.physical_execution!==false||permit.action_authority!==false)return hold('MANUAL_REQUEST_INDEPENDENT_EFFECT_PERMISSION_NOT_CURRENT');
  // Find *all* rows for this independently issued operation identity. A
  // conflicting duplicate/other scope is not filtered away into a success.
  const result=await tx.query("SELECT fact_id,source,occurred_at,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND record_json#>>'{payload,scope,tenant_id}'=$3 AND ((record_json#>>'{payload,source_ref}'=$4 AND record_json#>>'{payload,operation_ref}'=$5) OR record_json#>>'{payload,work_id}'=$6) LIMIT 4",[source,type,scope.tenant_id,permit.source_ref,permit.operation_ref,work.fact_id]);
  if(result.rows.length!==3)return hold('MANUAL_REQUEST_INDEPENDENT_EFFECT_NOT_ESTABLISHED');
  const observations:ManualModeledEffectRawV1[]=[],source_facts:VerifiedManualModeledEffectV1['source_facts']=[];
  for(const row of result.rows){
   const p=row.record_json?.payload as ManualModeledEffectRawV1|undefined;
   if(!p)return hold('MANUAL_REQUEST_INDEPENDENT_EFFECT_NOT_ESTABLISHED');
   const {content_sha256,...body}=p;
   if(row.source!==source||row.record_json?.type!==type||!kinds.includes(p.kind)||observations.some(x=>x.kind===p.kind)||row.fact_id!==manualModeledEffectFactIdV1(p)||!hash(content_sha256)||digest(body)!==content_sha256||!same(p.scope,scope)||p.owner_actor_id!==owner_actor_id||p.work_id!==work.fact_id||p.request_qualification_sha256!==m.qualification_sha256||p.manual_request_approval_ref!==manualPermit.approval_ref||p.effect_approval_ref!==permit.effect_approval_ref||p.source_ref!==permit.source_ref||p.source_version!==permit.source_version||p.operation_ref!==permit.operation_ref||p.resource_source_ref!==permit.resource_source_ref||p.seed_lot_code!==permit.seed_lot_code||p.seed_label_sha256!==permit.seed_label_sha256||p.seed_quality_source_sha256!==permit.seed_quality_source_sha256||p.semantics!=='INDEPENDENT_MODEL_ONLY_EXACT_WORK_TRANSFER_NO_OTHER_MOVEMENTS'||p.unit!=='SEEDS'||!qty(p.quantity)||!ms(p.observed_at_ms)||!ms(p.retained_at_ms)||p.observed_at_ms>p.retained_at_ms||p.retained_at_ms>now||new Date(row.occurred_at).getTime()!==p.retained_at_ms||(p.kind==='STOCK_BEFORE'?p.operation_completed_at_ms!==null:p.operation_completed_at_ms!==completed)||p.actual_quantity!==null||p.test_only!==true||p.production_hold!==true||p.physical_execution!==false||p.action_authority!==false)return hold('MANUAL_REQUEST_INDEPENDENT_EFFECT_CONFLICT');
   observations.push(p);source_facts.push({kind:p.kind,fact_id:row.fact_id,sha256:content_sha256});
  }
  const before=observations.find(x=>x.kind==='STOCK_BEFORE')!,after=observations.find(x=>x.kind==='STOCK_AFTER')!,field=observations.find(x=>x.kind==='FIELD_SEED_PLACEMENT')!,delta=before.quantity-after.quantity;
  if(before.observed_at_ms<release.released_at_ms||before.observed_at_ms>=completed||before.retained_at_ms>completed||after.observed_at_ms<completed||field.observed_at_ms<completed||!qty(delta)||delta<=0||delta!==field.quantity||delta>m.requested_quantity)return hold('MANUAL_REQUEST_INDEPENDENT_EFFECT_CONFLICT');
  if(delta!==actualQuantity)return hold('MANUAL_REQUEST_DECLARED_EFFECT_CONFLICT');
  // The live provider controls custody independently; it may revoke between
  // source read and projection. Re-read exact permit and source assertion.
  if(!await ports.assertCurrent(tx,permit,structuredClone(observations))||digest(await ports.readCurrentPermit(tx,scope,work.fact_id))!==digest(permit)||i.clock()>=permit.valid_until_ms)return hold('MANUAL_REQUEST_INDEPENDENT_EFFECT_PERMISSION_NOT_CURRENT');
  if(worker){const current=await readBoundWorkerManualCompletionV1(tx,scope,manualPermit,work);if(current.status!=='COMPLETED'||!isDeepStrictEqual(current.completion,worker))return hold('MANUAL_REQUEST_DECLARED_EFFECT_CONFLICT');}
  i.check();
  const body:Omit<VerifiedManualModeledEffectV1,'effect_sha256'>={status:'MODELED_EFFECT_VERIFIED_NOT_ACTUAL',semantics:'INDEPENDENT_MODELED_MANUAL_WORK_EFFECT_NOT_ACTUAL_OPERATING_FACT',scope,owner_actor_id,work_id:work.fact_id,...(worker?{worker_receipt:worker.proof}:{review_event_id:review!.id}),request_qualification_sha256:m.qualification_sha256,manual_request_approval_ref:manualPermit.approval_ref,effect_approval_ref:permit.effect_approval_ref,source_ref:permit.source_ref,source_version:permit.source_version,operation_ref:permit.operation_ref,resource_source_ref:permit.resource_source_ref,seed_lot_code:permit.seed_lot_code,seed_label_sha256:permit.seed_label_sha256,source_facts:source_facts.sort((a,b)=>kinds.indexOf(a.kind)-kinds.indexOf(b.kind)),operation_completed_at_ms:completed,modeled_quantity:delta,quantity_unit:'SEEDS',actual_quantity:null,actual_cost:null,actual_operating_fact_written:false,...flags};
  const effect={...body,effect_sha256:digest(body)};return validVerifiedManualModeledEffectV1(effect,scope,owner_actor_id,manualPermit.approval_ref)?{status:'MODELED_EFFECT_VERIFIED_NOT_ACTUAL' as const,effect}:hold('MANUAL_REQUEST_INDEPENDENT_EFFECT_CONFLICT');
 }catch{return hold('MANUAL_REQUEST_INDEPENDENT_EFFECT_UNAVAILABLE');}
}
