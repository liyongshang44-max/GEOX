// Native Commercial HTTP + real PostgreSQL, disposable hosted CI only.
// No real device, dispatch queue, or production evidence is created by this probe.
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { existsSync } from "node:fs";
import pg from "pg";

const env=process.env;
assert.equal(env.GITHUB_ACTIONS,"true");
assert.equal(env.RUNNER_ENVIRONMENT,"github-hosted");
assert.equal(env.GITHUB_REPOSITORY,"liyongshang44-max/GEOX");
assert.equal(env.GITHUB_EVENT_NAME,"pull_request");
assert.equal(env.GITHUB_BASE_REF,"main");
assert.equal(env.GEOX_RUNTIME_ENV,"pilot");
assert.equal(env.GEOX_EXECUTION_DEFAULT_DISABLED,"1");
assert.equal(env.GEOX_EXECUTION_ENABLE_EXPLICITLY,"0");
assert.equal(env.BASE_URL,"http://127.0.0.1:3001");
const db=new URL(env.DATABASE_URL!);
assert.equal(db.hostname,"127.0.0.1");
assert.equal(db.port,"5433");
assert.equal(db.pathname,"/landos");
assert.equal(db.username,"landos");
const executor=env.GEOX_W4_EXECUTOR_TOKEN!;
const admin=env.GEOX_W4_ADMIN_TOKEN!;
const client=env.GEOX_W4_READ_ONLY_TOKEN!;
assert.ok(executor&&admin&&client&&new Set([executor,admin,client]).size===3);
const pool=new pg.Pool({connectionString:db.href});
const scope={tenant_id:"tenantA",project_id:"projectA",group_id:"groupA"};
const run="w4-current-test-"+randomUUID();
const field=run+"-field",foreignField=run+"-other-field";
const failures:string[]=[];
const results:any[]=[];
async function fact(type:string,payload:object){
 const id=randomUUID();
 await pool.query("INSERT INTO facts(fact_id,occurred_at,source,record_json) VALUES($1,NOW(),$2,$3::jsonb)",[id,"w4_current_security_fixture_test_only",JSON.stringify({type,payload})]);
 return id;
}
async function call(path:string,token:string,body:object){
 const response=await fetch(env.BASE_URL+path,{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
 const bodyText=await response.text();
 let json:any;try{json=JSON.parse(bodyText)}catch{json=null}
 return {status:response.status,json};
}
async function seed(label:string,fop=false,targetKind:"field"|"area"|"path"="field",includePlanTarget=false){
 const task=run+"-"+label+"-task",plan=run+"-"+label+"-plan",other=run+"-"+label+"-other-plan",approval=run+"-"+label+"-missing-approval";
 const targetRef=targetKind==="field"?field:run+"-"+label+"-"+targetKind;
 const target={kind:targetKind,ref:targetRef};
 const taskPayload={...scope,act_task_id:task,command_id:task,operation_plan_id:plan,approval_request_id:approval,action_type:"IRRIGATE",field_id:field,target,parameter_schema:{keys:[{name:"duration_sec",type:"number"}]},parameters:{duration_sec:60},meta:{expected_evidence_requirements:[],...(fop?{source:"OPERATION_PLAN_READY_V1",recommendation_id:null,recommendation_fact_id:null}:{})}};
 await fact("ao_act_task_v0",taskPayload);
 await fact("operation_plan_v1",{...scope,operation_plan_id:plan,act_task_id:task,field_id:field,status:"DISPATCHED",...(includePlanTarget?{target}:{}),...(fop?{source:"FOP_P16_BUSINESS_DECISION_TEST_ONLY"}:{})});
 await fact("operation_plan_v1",{...scope,operation_plan_id:other,act_task_id:other+"-unrelated-task",field_id:foreignField,status:"DISPATCHED"});
 const receipt={...scope,operation_plan_id:plan,act_task_id:task,executor_id:{kind:"script",id:"tok_executor_actor",namespace:"executor_runtime_v1"},execution_time:{start_ts:Date.now()-1000,end_ts:Date.now()},execution_coverage:{kind:targetKind,ref:targetRef},resource_usage:{fuel_l:null,electric_kwh:null,water_l:null,chemical_ml:null},logs_refs:[{kind:"test_fixture",ref:run}],status:"executed",constraint_check:{violated:false,violations:[]},observed_parameters:{duration_sec:60},meta:{command_id:task,idempotency_key:run+"-"+label}};
 return {task,plan,other,approval,targetRef,receipt};
}
type Fixture=Awaited<ReturnType<typeof seed>>;
async function snapshot(f:Fixture){
 const rows=await pool.query("SELECT fact_id,source,record_json FROM facts WHERE record_json::jsonb#>>'{payload,act_task_id}'=$1 OR record_json::jsonb#>>'{payload,operation_plan_id}'=ANY($2::text[]) ORDER BY fact_id",[f.task,[f.plan,f.other]]);
 const q=await pool.query("SELECT to_regclass('public.dispatch_queue_v1') AS present");
 const queue=q.rows[0].present? (await pool.query("SELECT * FROM dispatch_queue_v1 WHERE act_task_id=$1 ORDER BY queue_id",[f.task])).rows:[];
 return JSON.stringify({rows:rows.rows,queue});
}
function summarizeSnapshot(value:string){
 const state=JSON.parse(value);
 return {sha256:createHash("sha256").update(value).digest("hex"),
   facts:state.rows.map((r:any)=>({fact_id:r.fact_id,source:r.source,type:r.record_json?.type,
     task:r.record_json?.payload?.act_task_id??null,plan:r.record_json?.payload?.operation_plan_id??null,
     field:r.record_json?.payload?.execution_coverage?.ref??r.record_json?.payload?.field_id??null,
     status:r.record_json?.payload?.status??null})),queue_count:state.queue.length};
}
async function denial(name:string,f:Fixture,path:string,token:string,body:object,expected?:string){
 const before=await snapshot(f);
 console.log(JSON.stringify({event:"W4_CURRENT_PROBE_START",name,task:f.task,plan:f.plan,other_plan:f.other,before:summarizeSnapshot(before)}));
 let res:{status:number,json:any};
 try{res=await call(path,token,body);}
 catch(e:any){
   // The DB observer is independent of HTTP. Preserve evidence even on
   // transport failure; a disconnected response never counts as denial.
   let after:string|null=null;
   let readbackError:string|null=null;
   try{after=await snapshot(f);}catch(err:any){readbackError=String(err?.message??err);}
   const result={name,status:null,error:"HTTP_TRANSPORT_FAILURE",message:String(e?.message??e),
     cause:String(e?.cause?.code??""),unchanged:after===null?null:before===after,
     before:summarizeSnapshot(before),after:after===null?null:summarizeSnapshot(after),
     readback_error:readbackError,pass:false};
   results.push(result);failures.push(name);
   console.log(JSON.stringify({event:"W4_CURRENT_PROBE_RESULT",...result}));
   throw e;
 }
 const after=await snapshot(f);
 const unchanged=before===after;
 const ok=[400,401,403,404,409].includes(res.status)&&unchanged&&(!expected||res.json?.error===expected);
 const result={name,status:res.status,error:res.json?.error??null,unchanged,pass:ok,
   before:summarizeSnapshot(before),after:summarizeSnapshot(after)};
 results.push(result);console.log(JSON.stringify({event:"W4_CURRENT_PROBE_RESULT",...result}));
 if(!ok)failures.push(name);
}
async function main(){
 for(const id of [field,foreignField]){
   const now=Date.now();
   await pool.query("INSERT INTO field_index_v1(tenant_id,field_id,name,area_ha,status,project_id,group_id,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,1,'ACTIVE',$4,$5,$6,$6)",[scope.tenant_id,id,"W4 TEST_ONLY",scope.project_id,scope.group_id,now]);
 }
 const positive=await seed("positive");
 const accepted=await call("/api/v1/actions/receipt",executor,positive.receipt);
 const bound=accepted.json?.fact_id?(await pool.query("SELECT source,record_json FROM facts WHERE fact_id=$1",[accepted.json.fact_id])).rows:[];
 const row=bound[0]?.record_json?.payload;
 const valid=accepted.status===200&&bound.length===1&&bound[0].source==="api/control/ao_act"&&bound[0].record_json.type==="ao_act_receipt_v0"&&row?.act_task_id===positive.task&&row?.operation_plan_id===positive.plan&&row?.execution_coverage?.kind==="field"&&row?.execution_coverage?.ref===positive.targetRef&&row?.executor_id?.id==="tok_executor_actor"&&row?.resource_usage?.water_l===null&&Object.entries(scope).every(([k,v])=>row?.[k]===v);
 const positiveResult={name:"NATIVE_RECEIPT_EXACT_SOURCE_POSITIVE",status:accepted.status,source:bound[0]?.source??null,pass:valid};
 results.push(positiveResult);console.log(JSON.stringify({event:"W4_CURRENT_PROBE_RESULT",...positiveResult}));
 if(!valid)failures.push("NATIVE_RECEIPT_EXACT_SOURCE_POSITIVE");
 for(const kind of ["area","path"] as const){
   const f=await seed("positive-"+kind,false,kind,true);
   const response=await call("/api/v1/actions/receipt",executor,f.receipt);
   const factRows=response.json?.fact_id?(await pool.query("SELECT source,record_json FROM facts WHERE fact_id=$1",[response.json.fact_id])).rows:[];
   const payload=factRows[0]?.record_json?.payload;
   const ok=response.status===200&&factRows.length===1&&factRows[0].source==="api/control/ao_act"&&factRows[0].record_json.type==="ao_act_receipt_v0"&&payload?.act_task_id===f.task&&payload?.operation_plan_id===f.plan&&payload?.execution_coverage?.kind===kind&&payload?.execution_coverage?.ref===f.targetRef;
   const result={name:"NATIVE_RECEIPT_"+kind.toUpperCase()+"_COVERAGE_POSITIVE",status:response.status,coverage:payload?.execution_coverage??null,pass:ok};
   results.push(result);console.log(JSON.stringify({event:"W4_CURRENT_PROBE_RESULT",...result}));
   if(!ok)failures.push(result.name);
 }
 let f=await seed("wrong-caller");
 await denial("RECEIPT_WRONG_CALLER",f,"/api/v1/actions/receipt",client,f.receipt);
 f=await seed("wrong-actor");
 await denial("RECEIPT_WRONG_EXECUTOR",f,"/api/v1/actions/receipt",executor,{...f.receipt,executor_id:{...f.receipt.executor_id,id:"foreign-actor"}},"EXECUTOR_IDENTITY_MISMATCH");
 // Complete Task/Plan/Field identity probes before the cross-tenant liveness probe.
 // The following simulator request proves the server remains responsive after the 404.
 f=await seed("wrong-plan");
 await denial("RECEIPT_OTHER_PLAN",f,"/api/v1/actions/receipt",executor,{...f.receipt,operation_plan_id:f.other},"TASK_PLAN_MISMATCH");
 f=await seed("wrong-field");
 await denial("RECEIPT_OTHER_FIELD",f,"/api/v1/actions/receipt",executor,{...f.receipt,execution_coverage:{kind:"field",ref:foreignField}},"RECEIPT_COVERAGE_MISMATCH");
 f=await seed("wrong-plan-task-link");
 await fact("operation_plan_v1",{...scope,operation_plan_id:f.plan,act_task_id:f.other+"-unrelated-task",field_id:field,status:"DISPATCHED"});
 await denial("RECEIPT_PLAN_TASK_MISMATCH",f,"/api/v1/actions/receipt",executor,f.receipt,"PLAN_TASK_MISMATCH");
 f=await seed("wrong-plan-field");
 await fact("operation_plan_v1",{...scope,operation_plan_id:f.plan,act_task_id:f.task,field_id:foreignField,status:"DISPATCHED"});
 await denial("RECEIPT_PLAN_FIELD_MISMATCH",f,"/api/v1/actions/receipt",executor,f.receipt,"TASK_PLAN_FIELD_MISMATCH");
 f=await seed("wrong-plan-target");
 await fact("operation_plan_v1",{...scope,operation_plan_id:f.plan,act_task_id:f.task,field_id:field,target:{kind:"area",ref:run+"-wrong-plan-area"},status:"DISPATCHED"});
 await denial("RECEIPT_PLAN_TARGET_MISMATCH",f,"/api/v1/actions/receipt",executor,f.receipt,"TASK_PLAN_TARGET_MISMATCH");
 f=await seed("foreign-tenant");
 await denial("RECEIPT_CROSS_TENANT",f,"/api/v1/actions/receipt",executor,{...f.receipt,tenant_id:"tenantB"},"NOT_FOUND");
 f=await seed("unapproved");
 await denial("SIMULATOR_UNAPPROVED_TASK",f,"/api/v1/simulators/irrigation/execute",executor,{...scope,task_id:f.task,command_id:f.task,field_id:field},"TASK_NOT_APPROVED");
 f=await seed("task-create");
 await denial("TASK_WITHOUT_APPROVAL",f,"/api/v1/actions/task",admin,{...scope,operation_plan_id:f.plan,approval_request_id:f.approval,field_id:field,issuer:{kind:"human",id:"actor_tenant_a_admin",namespace:"ao_act"},action_type:"IRRIGATE",target:{kind:"field",ref:field},time_window:{start_ts:Date.now(),end_ts:Date.now()+60000},parameter_schema:{keys:[{name:"duration_sec",type:"number"}]},parameters:{duration_sec:60},constraints:{}},"APPROVAL_REQUEST_NOT_APPROVED");
 f=await seed("acceptance-deny");
 await denial("EXECUTOR_CANNOT_EVALUATE_ACCEPTANCE",f,"/api/v1/acceptance/evaluate",executor,{...scope,act_task_id:f.task,operation_plan_id:f.plan});
 // FOP B2+ surfaces do not exist in the initial maintenance base. When
 // present, the current Commercial composition must reject that private lane.
 const fop=existsSync("apps/server/src/domain/controlplane/fop_b2_plan_task_contract_v0.test.ts");
 if(fop){
   f=await seed("fop-outbox",true);
   await denial("FOP_PRIVATE_OUTBOX_DENIED_IN_COMMERCIAL",f,"/api/v1/ao-act/tasks/"+f.task+"/dispatch",admin,{...scope,command_id:f.task},"FOP_OUTBOX_ISOLATED_ONLY");
   f=await seed("fop-simulator",true);
   await denial("FOP_PRIVATE_SIMULATOR_DENIED_IN_COMMERCIAL",f,"/api/v1/simulators/irrigation/execute",executor,{...scope,task_id:f.task,command_id:f.task,field_id:field},"FOP_SIMULATOR_ISOLATED_ONLY");
   f=await seed("fop-receipt",true);
   await denial("FOP_GENERIC_RECEIPT_NOT_PHYSICAL_EVIDENCE",f,"/api/v1/actions/receipt",executor,f.receipt);
 }
 console.log(JSON.stringify({status:failures.length?"FAIL_W4_CURRENT_NATIVE_SECURITY":"PASS_W4_CURRENT_NATIVE_SECURITY",checkout_sha:env.GITHUB_SHA,evidence_class:"TEST_ONLY",production_authorized:false,physical_execution:false,fop_private_lane_applicable:fop,results,failures},null,2));
 assert.deepEqual(failures,[],"W4_CURRENT_NATIVE_SECURITY_INVARIANT_FAILED");
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>pool.end());
