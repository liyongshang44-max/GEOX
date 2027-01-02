import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";
import {registerAuthV1Routes} from "../src/routes/auth_v1.ts";
import Fastify from "fastify";
import {Pool} from "pg";
import {registerCoreModule} from "../src/modules/core/registerCoreModule.ts";
import {registerHumanExecutorV1Routes} from "../src/routes/human_executors_v1.ts";
import {registerAoActV1Routes} from "../src/routes/control_ao_act.ts";
const connection=process.env.GEOX_TEST_WORKER_SCOPE_PG_URL;
test("independent worker uses original own-assignment read, accept, arrival and guarded receipt; foreign scope is denied",{skip:!connection,timeout:90000},async t=>{
 assert.equal(process.env.NODE_ENV,"test");assert.equal(process.env.GEOX_RUNTIME_ENV,"test");
 const u=new URL(connection);assert.equal(u.hostname,"127.0.0.1");assert.equal(u.pathname,"/geox_worker_scope_test");
 const pool=new Pool({connectionString:connection,max:5});const app=Fastify();t.after(async()=>{await app.close();await pool.end();});
 await pool.query("CREATE TABLE facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL)");
 await pool.query("CREATE SCHEMA geox_b3a_receipt_v1");
 await pool.query(await readFile(new URL("../db/migrations/2026_04_30_security_audit_event_v1.sql",import.meta.url),"utf8"));
 const scope={tenant_id:"test-tenant",project_id:"test-project",group_id:"test-group"};
 const mk=(role,actor,scopes,fields=["field-a"],over={})=>({token:"test-token-"+actor+"-"+role+"-"+(over.project_id??"same"),token_id:"test-token-id-"+actor+"-"+role,actor_id:actor,role,revoked:false,...scope,...over,allowed_field_ids:fields,scopes});
 const workScopes=["action.read","action.task.dispatch","action.receipt.submit","ao_act.receipt.write"];
 const tokens=[mk("admin","manager",["devices.write","ao_act.task.write","ao_act.index.read"]),mk("operator","worker-a",workScopes),mk("executor","worker-b",workScopes),mk("operator","worker-c",workScopes),mk("operator","worker-a",workScopes,["field-a"],{project_id:"foreign-project"}),mk("operator","worker-a",workScopes,[],{token:"test-no-fields"}),mk("viewer","viewer",["action.read"])];
 const prior=process.env.GEOX_TOKENS_JSON;const refresh=()=>process.env.GEOX_TOKENS_JSON=JSON.stringify({version:"ao_act_tokens_v0",tokens});refresh();t.after(()=>{if(prior===undefined)delete process.env.GEOX_TOKENS_JSON;else process.env.GEOX_TOKENS_JSON=prior;});
 registerCoreModule(app);registerHumanExecutorV1Routes(app,pool);registerAoActV1Routes(app,pool);registerAuthV1Routes(app);
 const req=async(i,method,url,payload)=>{const r=await app.inject({method,url,headers:{authorization:"Bearer "+tokens[i].token},...(payload===undefined?{}:{payload})});return {status:r.statusCode,body:r.json()};};
 const good=async(...a)=>{const r=await req(...a);assert.equal(r.status,200,JSON.stringify(r.body));return r.body;};
 for(const id of ["worker-a","worker-b","worker-c"]) await good(0,"POST","/api/v1/human-executors",{executor_id:id,display_name:id,capabilities:["SOWING"],status:"ACTIVE"});
 async function task(id,field,executor,over={}){
  const base={...scope,...over,act_task_id:"task-"+id,operation_plan_id:"plan-"+id,field_id:field,target:{kind:"field",ref:field}};
  await pool.query("INSERT INTO facts VALUES($1,NOW(),'test-fixture',$2::jsonb)",["task-fact-"+id,{type:"ao_act_task_v0",payload:{...base,action_type:"SOWING",required_capabilities:["SOWING"],parameter_schema:{keys:[{name:"duration_sec",type:"number",min:1}]}}}]);
  await pool.query("INSERT INTO facts VALUES($1,NOW(),'test-fixture',$2::jsonb)",["plan-fact-"+id,{type:"operation_plan_v1",payload:{...base,status:"ACKED"}}]);
  // Original dispatcher can create the scoped assignment; fixture does not send or execute it.
  await good(0,"POST","/api/v1/work-assignments",{assignment_id:id,act_task_id:base.act_task_id,executor_id:executor,required_capabilities:["SOWING"]});
 }
 await task("own-a","field-a","worker-a");await task("other","field-a","worker-b");await task("other-field","field-b","worker-a");await task("other-project","field-a","worker-a",{project_id:"foreign-project"});await task("other-group","field-a","worker-a",{group_id:"foreign-group"});
 const url="/api/v1/work-assignments";
 const listed=await good(1,"GET",url);assert.deepEqual(listed.items.map(x=>x.assignment_id),["own-a"]);
 assert.deepEqual((await good(1,"GET",url+"?executor_id=worker-b")).items,[]);
 assert.deepEqual((await good(2,"GET",url)).items.map(x=>x.assignment_id),["other"]);
 for(const id of ["other","other-field","other-project","other-group"]){
  for(const [method,tail] of [["GET",""],["POST","/accept"],["POST","/arrive"],["POST","/submit"]]){
   const r=await req(1,method,url+"/"+id+tail,method==="POST"?{}:undefined);assert.equal(r.status,404,JSON.stringify(r.body));
  }
 }
 assert.deepEqual((await good(4,"GET",url)).items.map(x=>x.assignment_id),["other-project"]);assert.equal((await req(4,"GET",url+"/own-a")).status,404);
 assert.equal((await req(5,"GET",url)).status,403);
 assert.equal((await req(6,"GET",url)).status,403);
 assert.equal((await req(1,"POST",url+"/own-a/cancel",{})).status,403);
 assert.equal((await req(1,"POST",url+"/own-a/reassign",{executor_id:"worker-b"})).status,403);
 assert.equal((await req(1,"GET",url+"/sla-summary")).status,403);assert.equal((await req(1,"GET","/api/v1/human-executors")).status,403);
 assert.equal((await req(1,"POST",url,{assignment_id:"forged"})).status,403);
 assert.equal((await req(1,"POST",url,{assignment_id:"forged",origin_ref_id:"fop_measure_"+"a".repeat(64)})).status,409); // No isolated original FOP port in normal registration.
 const detail=await good(1,"GET",url+"/own-a");assert.equal(detail.assignment.own_task.field_id,"field-a");assert.equal(detail.assignment.own_task.action_type,"SOWING");
 await good(1,"POST",url+"/own-a/accept",{});
 assert.equal((await req(1,"POST",url+"/own-a/accept",{})).status,400);
 await good(1,"POST",url+"/own-a/arrive",{});
 await task("race","field-a","worker-c");
 // Simulate an independent dispatcher reassignment just before worker CAS.
 const rawQuery=pool.query.bind(pool);let raceUpdated=false;
 pool.query=async(sql,params)=>{const result=await rawQuery(sql,params);if(!raceUpdated&&String(sql).includes("SELECT assignment_id, act_task_id, executor_id, status, accept_deadline_ts")&&params?.[1]==="race"){
  raceUpdated=true;await rawQuery("UPDATE work_assignment_index_v1 SET executor_id='worker-b' WHERE assignment_id='race'");
 }return result;};
 try{assert.equal((await req(3,"POST",url+"/race/accept",{})).status,409);}finally{pool.query=rawQuery;}
 assert.equal(raceUpdated,true);
 const race=await pool.query("SELECT status,executor_id FROM work_assignment_index_v1 WHERE assignment_id='race'");assert.deepEqual(race.rows,[{status:"ASSIGNED",executor_id:"worker-b"}]);
 const receipt={execution_time:{start_ts:Date.now()-60000,end_ts:Date.now()-1000},execution_coverage:{kind:"field",ref:"field-a"},labor:{duration_minutes:1,worker_count:1},resource_usage:{fuel_l:0},logs_refs:[{kind:"human_submission",ref:"test-only-evidence"}],observed_parameters:{duration_sec:59},status:"executed",meta:{idempotency_key:"test-own-a"}};
 // Wrong actor, revoked exact token and disabled executor are all denied before receipt write.
 assert.equal((await req(2,"POST",url+"/own-a/submit",receipt)).status,404);
 tokens[1].revoked=true;refresh();assert.equal((await req(1,"POST",url+"/own-a/submit",receipt)).status,403);tokens[1].revoked=false;refresh();
 await pool.query("UPDATE human_executor_index_v1 SET status='DISABLED' WHERE tenant_id=$1 AND executor_id=$2",[scope.tenant_id,"worker-a"]);
 assert.equal((await req(1,"POST",url+"/own-a/submit",receipt)).status,404);
 await pool.query("UPDATE human_executor_index_v1 SET status='ACTIVE' WHERE tenant_id=$1 AND executor_id=$2",[scope.tenant_id,"worker-a"]);
 const result=await req(1,"POST",url+"/own-a/submit",receipt);assert.equal(result.status,200,JSON.stringify(result.body));
 assert.equal((await req(1,"POST",url+"/own-a/submit",receipt)).status,400);
 const facts=await pool.query("SELECT record_json FROM facts WHERE record_json->>'type'='ao_act_receipt_v0'");assert.equal(facts.rows.length,1);assert.equal(facts.rows[0].record_json.payload.resource_usage.water_l,null);
 assert.deepEqual(facts.rows[0].record_json.payload.executor_id,{kind:"human",id:"worker-a",namespace:"operator_auth_v1"});
 const status=await pool.query("SELECT assignment_id,status FROM work_assignment_index_v1 ORDER BY assignment_id");assert.equal(status.rows.find(x=>x.assignment_id==="own-a").status,"SUBMITTED");assert(status.rows.filter(x=>x.assignment_id!=="own-a").every(x=>x.status==="ASSIGNED"));
 if(process.env.GEOX_TEST_WORKER_BROWSER==="1"){
  await task("browser","field-a","worker-a");
  // Existing normal commercial web entry and ordinary user login.
  const api=await app.listen({host:"127.0.0.1",port:0});
  const root=fileURLToPath(new URL("../../../",import.meta.url));
  const web=fileURLToPath(new URL("../../../apps/web/",import.meta.url));
  const compiled=process.env.GEOX_TEST_WORKER_COMPILED_BROWSER==="1";
  const proc=spawn(process.execPath,[web+"node_modules/vite/bin/vite.js",...(compiled?["preview"]:[]),"--config",web+"vite.config.ts","--host","127.0.0.1","--port","5179","--strictPort"],{cwd:root,env:{...process.env,GEOX_WEB_PROXY_TARGET:api,...(!compiled?{VITE_API_BASE_URL:"http://127.0.0.1:5179"}:{})},stdio:"ignore"});
  t.after(()=>proc.kill("SIGTERM"));
  const base="http://127.0.0.1:5179";
  for(let i=0;i<60;i++){try{if((await fetch(base)).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
  const {chromium}=await import("@playwright/test");
  const browser=await chromium.launch({headless:true,executablePath:process.env.GEOX_TEST_MANAGER_CHROMIUM_EXECUTABLE,args:["--no-sandbox"]});t.after(()=>browser.close());
  const page=await browser.newPage();const forbidden=[];const rejected=[];
  await page.route("**/*",r=>r.request().url().startsWith(base)?r.continue():r.abort());
  page.on("request",r=>{if(r.url().includes("/api/v1/human-executors")||r.url().includes("/work-assignments/sla-summary"))forbidden.push(r.url());});
  page.on("response",r=>{if(r.url().includes("/work-assignments")&&r.status()>=400)rejected.push(r.status());});
  await page.goto(base+"/login");await page.locator("#token-input").fill(tokens[1].token);
  const loginApi=page.waitForRequest(r=>new URL(r.url()).pathname.startsWith("/api/"));
  await page.locator('button[type="submit"]').click();
  const actualOrigin=new URL((await loginApi).url()).origin;assert.equal(actualOrigin,base,"ordinary browser API must use the existing same-origin gateway");
  await page.waitForURL(u=>!u.pathname.includes("/login"));
  await page.goto(base+"/human-assignments");await page.getByText("任务 browser",{exact:true}).waitFor();
  assert.equal(await page.getByText("任务 other",{exact:true}).count(),0);
  assert.equal(await page.getByRole("button",{name:"改派",exact:true}).count(),0);
  // A dispatcher assigns work while the worker is already looking at the inbox.
  // This is an independently authorized assignment, not a browser dispatch or
  // a simulated claim of external delivery. No worker refresh gesture is used.
  const inboxWrites=[];
  const collectInboxWrite=r=>{if(r.method()!=="GET"&&r.url().includes("/work-assignments"))inboxWrites.push(r.url());};
  page.on("request",collectInboxWrite);
  await task("while-open","field-a","worker-a");
  await task("foreign-while-open","field-b","worker-a");
  await page.getByText("任务 while-open",{exact:true}).waitFor({timeout:22000});
  assert.equal(await page.getByText("任务 foreign-while-open",{exact:true}).count(),0);
  assert.deepEqual(inboxWrites,[]);
  page.off("request",collectInboxWrite);
  console.log("PASS_WORKER_INBOX_NEW_ASSIGNMENT_WITHOUT_MANUAL_REFRESH");
  await page.locator('a[href="/human-assignments/browser"]').click();
  await page.getByRole("button",{name:"接单",exact:true}).click();
  const arrival=page.waitForResponse(r=>r.request().method()==="POST"&&r.url().endsWith("/work-assignments/browser/arrive"));
  await page.getByRole("button",{name:"开始执行",exact:true}).click();
  const arrivalBody=await (await arrival).json();
  const actualStart=Date.parse(arrivalBody.changed_at);assert(Number.isSafeInteger(actualStart));
  await page.getByRole("button",{name:"提交",exact:true}).waitFor();
  assert.equal(await page.getByPlaceholder("覆盖范围引用（必填）").inputValue(),"field-a");
  await page.getByPlaceholder("每行一条引用（如 bucket://path/to/object 或外部证据ID）").fill("test-only-browser-evidence");
  await page.getByRole("button",{name:"提交",exact:true}).click();
  await page.getByText("异常：请至少填写一项耗材/能耗字段，不能仅提交文本备注",{exact:true}).waitFor();
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM facts WHERE record_json->>'type'='ao_act_receipt_v0' AND record_json#>>'{payload,act_task_id}'='task-browser'")).rows[0].n,0);
  await page.getByPlaceholder("燃油(L)",{exact:true}).fill("0");
  const workSubmission=page.waitForRequest(r=>r.method()==="POST"&&r.url().endsWith("/work-assignments/browser/submit"));
  await page.getByRole("button",{name:"提交",exact:true}).click();
  const sentWork=(await workSubmission).postDataJSON();
  await page.getByText("当前状态：SUBMITTED",{exact:true}).waitFor({timeout:15000});
  assert.deepEqual(forbidden,[]);assert.deepEqual(rejected,[]);
  const browserEvidence=await pool.query("SELECT record_json FROM facts WHERE record_json->>'type'='ao_act_receipt_v0' AND record_json#>>'{payload,act_task_id}'='task-browser'");
  assert.equal(browserEvidence.rows.length,1);assert.equal(browserEvidence.rows[0].record_json.payload.executor_id.id,"worker-a");
  // Explicit zero is a fact; untouched optional usage fields are unknown.
  const browserReceipt=browserEvidence.rows[0].record_json.payload;
  console.log("WORKER_RECORDED_TIME",JSON.stringify({actual_start:actualStart,receipt_start:browserReceipt.execution_time.start_ts,receipt_end:browserReceipt.execution_time.end_ts,declared_labor_minutes:sentWork.labor.duration_minutes,canonical_labor:browserReceipt.labor??null}));
  assert.equal(browserReceipt.execution_time.start_ts,actualStart,"receipt start must use actual own start fact, not invented duration");
  assert.equal(sentWork.labor.duration_minutes,Math.max(1,Math.ceil((browserReceipt.execution_time.end_ts-actualStart)/60000)));
  const usage=browserReceipt.resource_usage;
  assert.equal(usage.fuel_l,0);
  assert.equal(usage.electric_kwh,null);
  assert.equal(usage.water_l,null);
  assert.equal(usage.chemical_ml,null);
  await task("browser-photo","field-a","worker-a");
  await page.goto(base+"/human-assignments/browser-photo");
  await page.getByRole("button",{name:"接单",exact:true}).click();
  const photoArrival=page.waitForResponse(r=>r.request().method()==="POST"&&r.url().endsWith("/work-assignments/browser-photo/arrive"));
  await page.getByRole("button",{name:"开始执行",exact:true}).click();
  const photoStart=Date.parse((await (await photoArrival).json()).changed_at);
  await page.getByRole("button",{name:"提交",exact:true}).waitFor();
  await page.reload();
  await page.getByRole("button",{name:"提交",exact:true}).waitFor();
  await page.getByRole("button",{name:"提交",exact:true}).click();
  await page.getByText("异常：请确认实际开始、完成时间及工时；未取得原开始记录时须如实补报。",{exact:true}).waitFor();
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM facts WHERE record_json->>'type'='ao_act_receipt_v0' AND record_json#>>'{payload,act_task_id}'='task-browser-photo'")).rows[0].n,0);
  const localStart=await page.evaluate(ts=>{const d=new Date(ts);return new Date(ts-d.getTimezoneOffset()*60000).toISOString().slice(0,-1);},photoStart);
  await page.locator("#own-work-started").fill(localStart);
  console.log("PASS_REOPENED_WORKER_REQUIRES_ACTUAL_START_NOT_FAKE_DEFAULT");
  await page.getByText("本入口尚不支持上传照片原件，请填写已有证据引用。GEOX 不会把本地文件名当作已保存的图片。",{exact:true}).waitFor();
  assert.equal(await page.locator('input[type="file"]').count(),0);
  await page.getByPlaceholder("燃油(L)",{exact:true}).fill("0");
  await page.getByRole("button",{name:"提交",exact:true}).click();
  await page.getByText("异常：请至少填写一条已有证据引用",{exact:true}).waitFor();
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM facts WHERE record_json->>'type'='ao_act_receipt_v0' AND record_json#>>'{payload,act_task_id}'='task-browser-photo'")).rows[0].n,0);
  await page.getByPlaceholder("每行一条引用（如 bucket://path/to/object 或外部证据ID）").fill("test-only-existing-reference");
  const submit=page.waitForRequest(r=>r.method()==="POST"&&r.url().endsWith("/work-assignments/browser-photo/submit"));
  await page.getByRole("button",{name:"提交",exact:true}).click();
  const sentBody=(await submit).postDataJSON();
  await page.getByText("当前状态：SUBMITTED",{exact:true}).waitFor({timeout:15000});
  assert.equal(sentBody.evidence_meta,undefined);
  assert.deepEqual(sentBody.logs_refs,[{kind:"manual_ref",ref:"test-only-existing-reference"}]);
  assert.equal(sentBody.execution_time.start_ts,photoStart);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM facts WHERE record_json->>'type'='ao_act_receipt_v0' AND record_json#>>'{payload,act_task_id}'='task-browser-photo'")).rows[0].n,1);
  console.log("PASS_EXISTING_REFERENCE_ONLY_NO_PRETEND_PHOTO_UPLOAD");
  await task("browser-not-executed","field-a","worker-a");
  await page.goto(base+"/human-assignments/browser-not-executed");
  await page.getByRole("button",{name:"接单",exact:true}).click();
  await page.getByRole("button",{name:"开始执行",exact:true}).click();
  await page.getByRole("button",{name:"提交",exact:true}).waitFor();
  // External fact: the worker reached the task, then weather prohibited
  // any field work. No physical execution, no invented evidence/usage.
  await page.locator("select").filter({has:page.locator('option[value="WEATHER"]')}).selectOption("WEATHER");
  await page.getByPlaceholder("异常码（可选）").fill("WEATHER_STOP");
  await page.getByPlaceholder("补充说明（可选，不可替代结构化字段）").fill("因天气停止，未开展田间作业");
  await page.getByPlaceholder("燃油(L)",{exact:true}).fill("0");
  await page.getByPlaceholder("每行一条引用（如 bucket://path/to/object 或外部证据ID）").fill("test-only-weather-reference");
  const outcome=page.locator("#own-work-outcome");
  const hasOutcome=await outcome.count();
  if(hasOutcome){
   await page.getByRole("button",{name:"提交",exact:true}).click();
   await page.getByText("异常：有异常时请确认本次实际作业结果。",{exact:true}).waitFor();
   assert.equal((await pool.query("SELECT count(*)::int AS n FROM facts WHERE record_json->>'type'='ao_act_receipt_v0' AND record_json#>>'{payload,act_task_id}'='task-browser-not-executed'")).rows[0].n,0);
   await outcome.selectOption("not_executed");
  }
  const failedSubmission=page.waitForRequest(r=>r.method()==="POST"&&r.url().endsWith("/work-assignments/browser-not-executed/submit"));
  await page.getByRole("button",{name:"提交",exact:true}).click();
  const actualOutcome=(await failedSubmission).postDataJSON();
  await page.getByText("当前状态：SUBMITTED",{exact:true}).waitFor({timeout:15000});
  const unsuccessful=(await pool.query("SELECT record_json FROM facts WHERE record_json->>'type'='ao_act_receipt_v0' AND record_json#>>'{payload,act_task_id}'='task-browser-not-executed'")).rows;
  assert.equal(unsuccessful.length,1);
  const finalStatus=unsuccessful[0].record_json.payload;
  console.log("WORKER_DECLARED_NO_WORK_ACTUAL_RECEIPT",JSON.stringify({outcome_selector:!!hasOutcome,submitted_status:actualOutcome.status,stored_status:finalStatus.status,violation:finalStatus.constraint_check,actual_agricultural_execution:false}));
  assert.equal(finalStatus.status,"not_executed","explicit weather-obstructed non-execution must not persist a completed receipt");
  assert.equal(actualOutcome.status,"not_executed");
  assert.equal(finalStatus.constraint_check.violated,true);
  assert.equal(finalStatus.resource_usage.fuel_l,0);assert.equal(finalStatus.resource_usage.water_l,null);

  console.log("PASS_OWN_ASSIGNMENT_BROWSER",{ordinary_login:true,manager_writes:0,own_task_receipt:1,privileged_directory_requests:0,physical_execution:false});
  await browser.close();
 }
 console.log("PASS_OWN_ASSIGNMENT_ORIGINAL_NATIVE_RECEIPT",JSON.stringify({list:1,foreign_denials:17,cas_reassignment_denied:true,role_matrix_unchanged:true,actual_receipts:1,worker:"operator",manager_feedback_writes:0,test_only:true,physical_execution:false}));
});
