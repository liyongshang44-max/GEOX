// F-13 product-only readback of an already authorized exact Case/Plan/Task chain.
// This is not a Case resolver, display grant, receipt writer, or execution authority.
import type {Pool} from 'pg';
import {projectIrrigationOutcomeCaseV0,type FopReadSourcesV0,type FopFactV0,type FopScopeV0} from './irrigation_outcome_case_v1.js';
type Obj=Record<string,unknown>;
const obj=(x:unknown):Obj=>x&&typeof x==='object'&&!Array.isArray(x)?x as Obj:{};
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const keys=['tenant_id','project_id','group_id','field_id'] as const;
const same=(s:FopScopeV0,v:Obj,field=true)=>keys.slice(0,field?4:3).every(k=>id(s[k])&&s[k]===v[k]);
const nonformal=(p:Obj)=>[p,obj(p.meta),obj(p.business_case_source)].some(v=>v.evidence_class==='TEST_ONLY'||v.formal_eligible===false||v.physical_execution===false||v.is_simulated===true||v.source_lane==='SIMULATED_DEV_ONLY'||v.source_lane==='TEST_ONLY'||v.source==='FOP_P16_BUSINESS_DECISION_TEST_ONLY');
const require=(x:unknown)=>{if(!x)throw Error('F13_EXACT_EVIDENCE_CHAIN_UNVERIFIED');};
const ref=(x:unknown)=>x==null?null:id(x)?x:(()=>{throw Error('F13_INVALID_REFERENCE')})();
type Queue={queue_id:string;tenant_id:string;project_id:string;group_id:string;act_task_id:string;command_id:string;task_fact_id:string;outbox_fact_id:string;publish_fact_id:string|null;ack_fact_id:string|null;receipt_fact_id:string|null;state:string;dispatch_started:boolean|null;lease_until_ts:string|number|null};
type Lookup=(id:string)=>Promise<FopFactV0|null>;
export async function projectFopExecutionEvidenceReadV1(input:FopReadSourcesV0,queue:Queue|null,lookup:Lookup,at:string){
 require(Number.isFinite(Date.parse(at)));
 const scope=input.scope,projection=projectIrrigationOutcomeCaseV0(input,at);
 require(input.case_record.current===true&&!input.controlled_comparison&&!input.native_as_executed_records?.length&&input.facts.every(f=>!nonformal(f.payload)));
 require(projection.case_link.status==='EXACT_VERIFIED'&&projection.operation.operation_plan_id);
 const link=input.link_candidates.find(l=>l.source_authority_ref===projection.case_link.provenance_ref&&l.operation_plan_id===projection.operation.operation_plan_id);
 require(link&&/^sha256:[a-f0-9]{64}$/.test(input.case_record.ref.content_hash));
 const plan=input.facts.find(f=>f.fact_id===link!.operation_plan_fact_id);
 const caseRef=obj(obj(plan?.payload.business_case_source).case_ref);
 require(plan&&caseRef.kind==='CASE'&&caseRef.id===input.case_record.ref.id&&caseRef.version===input.case_record.ref.version&&caseRef.content_hash===input.case_record.ref.content_hash);
 const task=projection.operation.task_id;
 const empty={case_ref:input.case_record.ref,plan_ref:projection.operation.operation_plan_id,plan_fact_ref:plan!.fact_id,task_ref:task,queue_state:null as string|null,dispatch_intent_ref:null as string|null,outbox_ref:null as string|null,publish_ref:null as string|null,ack_ref:null as string|null,receipt_ref:projection.operation.receipt_fact_id,as_executed_ref:projection.operation.as_executed_fact_id,reconciliation_status:'NOT_ESTABLISHED' as const,lease_until_utc:null as string|null,acceptance_ref:projection.acceptance.source_fact_id,acceptance_verdict:projection.acceptance.verdict,execution_state:'UNKNOWN' as 'UNKNOWN'|'RECEIPT_RECORDED',lease_expired:null as boolean|null,dispatch_started:null as boolean|null,action_authority:false as const};
 if(!queue)return {...empty,execution_state:empty.receipt_ref?'RECEIPT_RECORDED' as const:'UNKNOWN' as const};
 require(task&&same(scope,queue as unknown as Obj,false)&&queue.act_task_id===task&&queue.command_id===task&&queue.task_fact_id===link!.task_fact_id&&['CREATED','READY','DISPATCHED','ACKED','SUCCEEDED','FAILED'].includes(queue.state)&&[true,false,null].includes(queue.dispatch_started));
 const exact=async(value:unknown,type:string,predicate:(p:Obj)=>boolean)=>{
  const r=ref(value);if(r===null)return null;
  const f=await lookup(r);require(f&&f.fact_id===r&&f.type===type&&same(scope,f.payload,false)&&!nonformal(f.payload)&&(f.payload.field_id===undefined||f.payload.field_id===scope.field_id)&&f.payload.act_task_id===task&&predicate(f.payload));return f!;
 };
 const outbox=await exact(queue.outbox_fact_id,'ao_act_dispatch_outbox_v1',p=>p.task_fact_id===link!.task_fact_id&&p.command_id===task);
 require(outbox);
 const intent=await exact(outbox!.payload.dispatch_fact_id,'ao_act_task_dispatched_v1',()=>true);
 const publish=await exact(queue.publish_fact_id,'ao_act_downlink_published_v1',p=>p.outbox_fact_id===outbox!.fact_id);
 const ack=await exact(queue.ack_fact_id,'ao_act_device_ack_received_v1',()=>true);
 // Queue references must agree with the already verified native receipt chain.
 require(queue.receipt_fact_id==null||queue.receipt_fact_id===empty.receipt_ref);
 const expires=queue.lease_until_ts===null?null:Number(queue.lease_until_ts);
 require(expires===null||Number.isSafeInteger(expires)&&expires>0&&expires<=8640000000000000);
 return {...empty,queue_state:queue.state,dispatch_intent_ref:intent?.fact_id??null,outbox_ref:outbox!.fact_id,publish_ref:publish?.fact_id??null,ack_ref:ack?.fact_id??null,dispatch_started:queue.dispatch_started,lease_until_utc:expires===null?null:new Date(expires).toISOString(),lease_expired:expires===null?null:expires<=Date.parse(at),execution_state:empty.receipt_ref?'RECEIPT_RECORDED' as const:'UNKNOWN' as const};
}
// Only call after existing Manager Case/land/display authority has produced the
// exact input. The trusted caller must recheck authority before exposing output.
export async function readFopExecutionEvidenceV1(pool:Pool,input:FopReadSourcesV0,at:string){
 require(Number.isFinite(Date.parse(at))&&input.case_record.current===true&&!input.controlled_comparison&&!input.native_as_executed_records?.length&&input.facts.every(f=>!nonformal(f.payload)));
 const verified=projectIrrigationOutcomeCaseV0(input,at);
 require(verified.case_link.status==='EXACT_VERIFIED');
 const task=verified.operation.task_id,s=input.scope,c=await pool.connect();
 try{
  await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  await c.query("SET LOCAL statement_timeout='5s'");
  const rows=task?(await c.query('SELECT queue_id,tenant_id,project_id,group_id,act_task_id,command_id,task_fact_id,outbox_fact_id,publish_fact_id,ack_fact_id,receipt_fact_id,state,dispatch_started,lease_until_ts FROM public.dispatch_queue_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND act_task_id=$4 LIMIT 2',[s.tenant_id,s.project_id,s.group_id,task])).rows:[];
  require(rows.length<=1);
  const result=await projectFopExecutionEvidenceReadV1(input,rows[0]??null,async factId=>{
   const q=await c.query("SELECT fact_id,record_json FROM public.facts WHERE fact_id=$1 AND record_json::jsonb#>>'{payload,tenant_id}'=$2 AND record_json::jsonb#>>'{payload,project_id}'=$3 AND record_json::jsonb#>>'{payload,group_id}'=$4 LIMIT 2",[factId,s.tenant_id,s.project_id,s.group_id]);
   if(q.rows.length!==1)return null;
   const row=q.rows[0],r=obj(typeof row.record_json==='string'?JSON.parse(row.record_json):row.record_json);
   return {fact_id:row.fact_id,type:String(r.type),payload:obj(r.payload)};
  },at);
  await c.query('COMMIT');return result;
 }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
}
