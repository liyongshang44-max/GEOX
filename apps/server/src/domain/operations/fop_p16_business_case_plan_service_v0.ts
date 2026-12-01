// Isolated FOP B1 native write boundary. Not registered in production HTTP.
// Trusted server composition must supply the actual currently authorized FDW reader
// and contexts returned by native authentication, never deserialize them from a body.
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { Pool, PoolClient } from "pg";
import type { AoActAuthContextV0, AoActScopeV0 } from "../../auth/ao_act_authz_v0.js";
import { isScopeAllowedForRoleV1 } from "../auth/roles.js";
import { createApprovalRequestV1 } from "../approval/approval_request_service_v1.js";
import { upsertOperationPlanIndexV1 } from "../../projections/operation_plan_index_v1.js";
import { prepareP16NativeApprovalIntentV0, readCurrentP16BusinessCaseV0, type P16CaseInputV0 } from "../../product_projection/customer/fop_p16_native_approval_intent_v0.js";

const SOURCE="FOP_P16_BUSINESS_DECISION_TEST_ONLY";
const WRITER="fop_p16_native_control_test_only_v0";
const need=(v:unknown,code:string)=>{if(!v)throw Error(code);};
type Input=P16CaseInputV0 & {nativeAuth:AoActAuthContextV0};
type Row={fact_id:string;source:string;record_json:{type:string;payload:any}};
function auth(input:Input,cap:AoActScopeV0,roles:string[]) {
 const a=input.nativeAuth,s=input.scope;
 need(a.actor_id && a.token_id && roles.includes(a.role) && a.scopes.includes(cap) && isScopeAllowedForRoleV1(a.role,cap) &&
 a.tenant_id===s.tenant_id && a.project_id===s.project_id && a.group_id===s.group_id && a.allowed_field_ids.includes(s.field_id),"FOP_B1_NATIVE_AUTH_DENIED");
}
const scopeMatch=(p:any,s:Input["scope"])=>["tenant_id","project_id","group_id","field_id"].every(k=>p?.[k]===s[k as keyof typeof s]);
async function tx<T>(pool:Pool,input:Input,fn:(db:PoolClient)=>Promise<T>):Promise<T>{
 const db=await pool.connect();
 try{await db.query("BEGIN");
 await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",[JSON.stringify([WRITER,input.scope.tenant_id,input.scope.project_id,input.scope.group_id,input.scope.field_id,input.expected.id])]);
 const result=await fn(db);await db.query("COMMIT");return result;
 }catch(e){await db.query("ROLLBACK");throw e;}finally{db.release();}
}
async function insert(db:PoolClient,type:string,payload:any){
 const id=randomUUID();await db.query("INSERT INTO facts (fact_id, occurred_at, source, record_json) VALUES ($1,NOW(),$2,$3::jsonb)",[id,WRITER,JSON.stringify({type,payload})]);return id;
}
async function rows(db:PoolClient,type:string,key:string,value:string,input:Input):Promise<Row[]>{
 const s=input.scope;const r=await db.query("SELECT fact_id,source,record_json::jsonb AS record_json FROM facts WHERE record_json::jsonb->>'type'=$1 AND record_json::jsonb->'payload'->>$2=$3 AND record_json::jsonb#>>'{payload,tenant_id}'=$4 AND record_json::jsonb#>>'{payload,project_id}'=$5 AND record_json::jsonb#>>'{payload,group_id}'=$6 ORDER BY occurred_at,fact_id",[type,key,value,s.tenant_id,s.project_id,s.group_id]);return r.rows;
}
async function binding(db:PoolClient,input:Input,requestId:string){
 const current=await readCurrentP16BusinessCaseV0(input);
 const origins=await rows(db,"fop_p16_approval_submission_v0","request_id",requestId,input);
 need(origins.length===1&&origins[0].source===WRITER,"FOP_B1_NATIVE_SOURCE_NOT_FOUND");
 const origin=origins[0].record_json.payload;
 need(scopeMatch(origin,input.scope)&&isDeepStrictEqual(origin.case_source,current.source)&&isDeepStrictEqual(origin.time_window,input.timeWindow),"FOP_B1_APPROVED_PROPOSAL_CHANGED");
 const requests=await rows(db,"approval_request_v1","request_id",requestId,input);
 const first=requests.find(r=>r.fact_id===origin.approval_request_fact_id);
 need(first&&first.source==="api/v1/approvals/request","FOP_B1_REQUEST_FACT_NOT_FOUND");
 const pending=first!.record_json.payload;
 need(scopeMatch(pending,input.scope)&&pending.status==="PENDING"&&pending.actor_id===origin.actor_id&&pending.token_id===origin.token_id&&isDeepStrictEqual(pending.proposal,origin.proposal),"FOP_B1_REQUEST_PROVENANCE_MISMATCH");
 return {current,origin,pending,requests};
}
export async function requestP16BusinessApprovalV0(pool:Pool,input:Input){
 auth(input,"approval.request",["admin"]);
 return tx(pool,input,async db=>{
 const prepared=await prepareP16NativeApprovalIntentV0(input),body=prepared.approval_request_body;
 const existing=await rows(db,"fop_p16_approval_submission_v0","case_id",input.expected.id,input);
 const matches=existing.filter(r=>scopeMatch(r.record_json.payload,input.scope)&&r.record_json.payload.case_version===input.expected.version);
 need(matches.length<=1,"FOP_B1_DUPLICATE_SOURCE_CONFLICT");
 if(matches.length){const old=matches[0].record_json.payload;need(matches[0].source===WRITER&&old.actor_id===input.nativeAuth.actor_id&&old.token_id===input.nativeAuth.token_id,"FOP_B1_REQUEST_REPLAY_DENIED");await binding(db,input,old.request_id);return {request_id:old.request_id,fact_id:old.approval_request_fact_id,replayed:true};}
 const created=await createApprovalRequestV1(db,input.nativeAuth,body);
 const {issuer,action_type,target,time_window,parameter_schema,parameters,constraints,meta}=body;
 await insert(db,"fop_p16_approval_submission_v0",{...input.scope,case_id:input.expected.id,case_version:input.expected.version,case_source:meta.fop_case_source,time_window,request_id:created.request_id,approval_request_fact_id:created.fact_id,actor_id:input.nativeAuth.actor_id,token_id:input.nativeAuth.token_id,proposal:{issuer,action_type,target,time_window,parameter_schema,parameters,constraints,meta}});
 return {...created,replayed:false};
 });
}
export async function decideP16BusinessApprovalV0(pool:Pool,input:Input,requestId:string,decision:"APPROVED"|"REJECTED",reason:string){
 auth(input,"approval.decide",["approver","admin"]);need(["APPROVED","REJECTED"].includes(decision)&&reason.trim(),"FOP_B1_DECISION_INVALID");
 return tx(pool,input,async db=>{
 const {origin,pending,requests}=await binding(db,input,requestId),a=input.nativeAuth;
 need(a.actor_id!==origin.actor_id&&a.token_id!==origin.token_id,"FOP_B1_SELF_APPROVAL_DENIED");
 const prior=await rows(db,"approval_decision_v1","request_id",requestId,input);
 if(prior.length){need(prior.length===1&&prior[0].source===WRITER&&prior[0].record_json.payload.actor_id===a.actor_id&&prior[0].record_json.payload.token_id===a.token_id&&prior[0].record_json.payload.decision===decision&&prior[0].record_json.payload.reason===reason&&requests.length===2&&requests.some(r=>r.source===WRITER&&r.record_json.payload.approval_decision_fact_id===prior[0].fact_id),"FOP_B1_DECISION_CONFLICT");return {decision_id:prior[0].record_json.payload.decision_id,decision_fact_id:prior[0].fact_id,replayed:true};}
 need(requests.length===1,"FOP_B1_REQUEST_NOT_PENDING");
 const decision_id="apd_"+randomUUID().replace(/-/g,"");
 const decision_fact_id=await insert(db,"approval_decision_v1",{...input.scope,zone_id:null,source:SOURCE,decision_id,request_id:requestId,approval_request_id:requestId,approval_request_fact_id:origin.approval_request_fact_id,decision,reason,actor_id:a.actor_id,token_id:a.token_id,case_source:origin.case_source,auto_task_issued:false,operation_plan_created:false,task_created:false,dispatch_created:false,roi_created:false,field_memory_created:false,created_at_ts:Date.now()});
 await insert(db,"approval_request_v1",{...pending,zone_id:null,status:decision,decision_id,approval_decision_fact_id:decision_fact_id,approval_decision_created:true,operation_plan_created:false,task_created:false,dispatch_created:false,roi_created:false,field_memory_created:false});
 return {decision_id,decision_fact_id,replayed:false};
 });
}
export async function createP16BusinessOperationPlanV0(pool:Pool,input:Input,requestId:string,decisionFactId:string){
 auth(input,"operation.plan.create",["operator","admin"]);
 return tx(pool,input,async db=>{
 const {origin,pending,requests}=await binding(db,input,requestId);
 const decisions=await rows(db,"approval_decision_v1","request_id",requestId,input);
 need(decisions.length===1&&decisions[0].fact_id===decisionFactId&&decisions[0].source===WRITER,"FOP_B1_DECISION_FACT_NOT_FOUND");
 const d=decisions[0].record_json.payload;
 const transitions=requests.filter(r=>r.source===WRITER&&r.record_json.payload.status==="APPROVED"&&r.record_json.payload.approval_decision_fact_id===decisionFactId);
 need(requests.length===2&&transitions.length===1&&scopeMatch(d,input.scope)&&d.source===SOURCE&&d.decision==="APPROVED"&&d.approval_request_fact_id===origin.approval_request_fact_id&&d.actor_id!==origin.actor_id&&d.token_id!==origin.token_id&&d.auto_task_issued===false&&isDeepStrictEqual(d.case_source,origin.case_source)&&scopeMatch(transitions[0].record_json.payload,input.scope)&&isDeepStrictEqual(transitions[0].record_json.payload.proposal,pending.proposal),"FOP_B1_NATIVE_APPROVAL_REQUIRED");
 const prior=await rows(db,"operation_plan_v1","approval_request_id",requestId,input);
 if(prior.length){need(prior.length===1&&prior[0].source===WRITER&&prior[0].record_json.payload.approval_decision_fact_id===decisionFactId&&isDeepStrictEqual(prior[0].record_json.payload.business_case_source,origin.case_source),"FOP_B1_PLAN_CONFLICT");return {operation_plan_id:prior[0].record_json.payload.operation_plan_id,operation_plan_fact_id:prior[0].fact_id,replayed:true};}
 const now=Date.now(),operation_plan_id="opl_"+randomUUID().replace(/-/g,"");
 const plan={...input.scope,operation_plan_id,spatial_scope:{field_id:input.scope.field_id,zone_id:null},source:SOURCE,business_case_source:origin.case_source,recommendation_id:null,recommendation_fact_id:null,approval_request_id:requestId,approval_request_fact_id:origin.approval_request_fact_id,approval_request_transition_fact_id:transitions[0].fact_id,approval_decision:"APPROVE",approval_decision_fact_id:decisionFactId,action_type:"IRRIGATE",target:pending.proposal.target,parameters:pending.proposal.parameters,time_window:pending.proposal.time_window,irrigation_method:origin.case_source.selected_alternative.irrigation_method,operator_id:input.nativeAuth.actor_id,token_id:input.nativeAuth.token_id,status:"CREATED",act_task_id:null,receipt_fact_id:null,created_ts:now,updated_ts:now};
 const operation_plan_fact_id=await insert(db,"operation_plan_v1",plan);
 await upsertOperationPlanIndexV1(db,{...plan,zone_id:null,spatial_scope_json:plan.spatial_scope,source_fact_id:operation_plan_fact_id});
 return {operation_plan_id,operation_plan_fact_id,replayed:false};
 });
}
