// Native isolated PostgreSQL + Fastify + actual MQTT executor processes.
// Fixture seeds are TEST_ONLY, not agricultural observations or execution evidence.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {setTimeout as sleep} from 'node:timers/promises';
import {once} from 'node:events';
import Fastify from 'fastify';
import {Pool} from 'pg';
import mqtt from 'mqtt';
import {registerControlPlaneV1Routes} from '../src/domain/controlplane/task_service.js';
import {registerAoActV1Routes} from '../src/routes/control_ao_act.js';
import {ensureRuntimeDispatchQueueSchemaV1} from '../src/infra/runtime_dispatch_queue_bootstrap_v1.js';

const db=process.env.B3A_TEST_DATABASE_URL!;
assert.equal(process.env.B3A_NATIVE_TEST_ONLY,'1');
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
assert.equal(process.env.GITHUB_REPOSITORY,'liyongshang44-max/GEOX');
assert.equal(process.env.GITHUB_HEAD_REF,'runtime/fop-b3a-durable-hold');
const u=new URL(db);
assert.equal(u.hostname,'127.0.0.1');assert.equal(u.pathname,'/geox_b3a_test');
assert.equal(u.username,'b3a_test');
const broker='mqtt://127.0.0.1:18884';
const pool=new Pool({connectionString:db,max:8});
pool.on('error',()=>undefined);
const app=Fastify({logger:false});
let restartApp: ReturnType<typeof Fastify> | null = null;
let restartPool: Pool | null = null;
const scope={tenant_id:'b3a-test',project_id:'test',group_id:'test'};
const tok=(actor_id:string,tenant_id=scope.tenant_id)=>({...scope,tenant_id,actor_id,token_id:actor_id,token:randomBytes(32).toString('hex'),role:'executor',scopes:['action.task.dispatch','ao_act.receipt.write','ao_act.index.read'],revoked:false});
const a=tok('b3a-worker-a'),b=tok('b3a-worker-b'),foreign=tok('b3a-foreign','other');
process.env.GEOX_RUNTIME_ENV='test';
process.env.GEOX_TOKENS_JSON=JSON.stringify({version:'ao_act_tokens_v0',tokens:[a,b,foreign]});
const received:string[]=[];
const subscriber=mqtt.connect(broker,{reconnectPeriod:0,connectTimeout:5000});
let faultTask='',faultReached=false;
const checks:string[]=[];
const pass=(id:string)=>{checks.push(id);console.log('B3A_PASS '+id)};
try {
 await once(subscriber,'connect');
 await new Promise<void>((resolve,reject)=>subscriber.subscribe('/b3a/test/cmd',{qos:1},err=>err?reject(err):resolve()));
 subscriber.on('message',(_topic,payload)=>received.push(JSON.parse(payload.toString()).command_id));
 assert.equal((await pool.query("SELECT to_regclass('public.facts') AS t")).rows[0].t,null,'DISPOSABLE_EMPTY_DB_REQUIRED');
 await pool.query('CREATE TABLE facts(fact_id text PRIMARY KEY, occurred_at timestamptz NOT NULL, source text NOT NULL, record_json jsonb NOT NULL)');
 await pool.query('CREATE TABLE device_index_v1(tenant_id text NOT NULL, device_id text NOT NULL)');
 await pool.query(`CREATE TABLE security_audit_event_v1 (
   audit_event_id text PRIMARY KEY, tenant_id text NOT NULL, project_id text NOT NULL, group_id text NOT NULL,
   actor_id text, token_id text, role text, action text NOT NULL, target_type text NOT NULL, target_id text,
   field_id text, request_id text, route text, method text, result text NOT NULL, reason text, error_code text,
   source text NOT NULL, metadata jsonb NOT NULL, occurred_at bigint NOT NULL
 )`);
 await pool.query('INSERT INTO device_index_v1 VALUES($1,$2)',[scope.tenant_id,'virtual-b3a']);
 // Real route, with bounded network fault before audit writes, not a fake receipt.
 app.addHook('preHandler',async(req,reply)=>{
   if(req.url==='/api/v1/ao-act/downlinks/published' && (req.body as any)?.act_task_id===faultTask){
     faultReached=true;return reply.code(503).send({ok:false,error:'TEST_ONLY_AUDIT_INTERRUPTED_AFTER_SEND'});
   }
 });
 registerControlPlaneV1Routes(app,pool);
 registerAoActV1Routes(app,pool);
 const base=await app.listen({host:'127.0.0.1',port:0});
 const call=async(path:string,body:any,who=a)=>{const r=await fetch(base+'/api/v1/ao-act/'+path,{method:'POST',headers:{authorization:'Bearer '+who.token,'content-type':'application/json'},body:JSON.stringify({...scope,...body})});return {status:r.status,body:await r.json() as any}};
 const claim=async(id:string,who=a,fenced=true)=>{const r=await call('dispatches/claim',{act_task_id:id,executor_id:who.actor_id,limit:1,lease_seconds:5,...(fenced?{dispatch_protocol:'FENCED_DISPATCH_V1'}:{})},who);assert.equal(r.status,200,JSON.stringify(r));return r.body.items as any[]};
 const start=async(item:any,who=a,overrides:any={})=>call('dispatches/state',{act_task_id:item.act_task_id,command_id:item.command_id,outbox_fact_id:item.outbox_fact_id,lease_token:item.lease_token,state:'DISPATCHED',dispatch_protocol:'FENCED_DISPATCH_V1',...overrides},who);
 const row=async(id:string)=>(await pool.query('SELECT * FROM dispatch_queue_v1 WHERE act_task_id=$1',[id])).rows[0];
 const receiptCall=async(body:any,baseUrl=base)=>{const response=await fetch(baseUrl+'/api/v1/actions/receipt',{method:'POST',headers:{authorization:'Bearer '+a.token,'content-type':'application/json'},body:JSON.stringify({...scope,...body})});return {status:response.status,body:await response.json() as any}};
 // This is the dedicated disposable B3-A database (identity asserted above).
 // Exercise the same administrative preprovision used by Commercial, then
 // its effective Server-only guard grants. No existing task is recovered.
 await pool.query("CREATE ROLE geox_runtime_v1 NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT");
 await pool.query("REVOKE CREATE ON SCHEMA public FROM PUBLIC, geox_runtime_v1");
 await ensureRuntimeDispatchQueueSchemaV1(pool);
 const schemaReadback=await pool.query(`
   SELECT
    EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='public.dispatch_queue_v1'::regclass
      AND attname='dispatch_started' AND atttypid='boolean'::regtype
      AND NOT attnotnull AND NOT atthasdef AND NOT attisdropped) AS fence_nullable_boolean_no_default,
    to_regclass('geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1') IS NOT NULL AS receipt_guard_exists,
    has_schema_privilege('geox_runtime_v1','geox_b3a_receipt_v1','USAGE')
      AND NOT has_schema_privilege('geox_runtime_v1','geox_b3a_receipt_v1','CREATE')
      AND NOT has_schema_privilege('geox_runtime_v1','public','CREATE') AS no_runtime_ddl,
    has_table_privilege('geox_runtime_v1','geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1','SELECT')
      AND has_table_privilege('geox_runtime_v1','geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1','INSERT')
      AND NOT has_table_privilege('geox_runtime_v1','geox_b3a_receipt_v1.ao_act_receipt_task_guard_v1','UPDATE, DELETE, TRUNCATE') AS guard_append_only_acl
 `);
 assert.ok(Object.values(schemaReadback.rows[0]).every(v=>v===true),JSON.stringify(schemaReadback.rows[0]));
 console.log("B3A_ADMIN_PREPROVISION_READBACK "+JSON.stringify(schemaReadback.rows[0]));
 await claim('initialize-schema');
 const seed=async(label:string)=>{
   const id=label+'-'+randomUUID(),taskFact=randomUUID(),outbox=randomUUID();
   const payload={...scope,act_task_id:id,command_id:id,action_type:'IRRIGATE',parameters:{test_only:true},meta:{device_id:'virtual-b3a'},adapter_type:'mqtt'};
   const out={...scope,act_task_id:id,command_id:id,device_id:'virtual-b3a',downlink_topic:'/b3a/test/cmd',qos:1,retain:false};
   for(const [f,type,p] of [[taskFact,'ao_act_task_v0',payload],[outbox,'ao_act_dispatch_outbox_v1',out]])await pool.query('INSERT INTO facts VALUES($1,NOW(),$2,$3)',[f,'b3a-test-only',JSON.stringify({type,payload:p})]);
   await pool.query("INSERT INTO dispatch_queue_v1(queue_id,tenant_id,project_id,group_id,act_task_id,command_id,task_fact_id,outbox_fact_id,device_id,downlink_topic,adapter_hint,state) VALUES($1,$2,$3,$4,$5,$5,$6,$7,$8,$9,'mqtt_downlink_once_v1','READY')",[randomUUID(),scope.tenant_id,scope.project_id,scope.group_id,id,taskFact,outbox,'virtual-b3a','/b3a/test/cmd']);
   return id;
 };
 const pre=await seed('pre-send'),held=await seed('held'),legacy=await seed('legacy'),crash=await seed('audit-loss'),normal=await seed('normal');
 const receiptTask='receipt-'+randomUUID(),receiptPlan='plan-'+randomUUID();
 await pool.query('INSERT INTO facts VALUES($1,NOW(),$2,$3)',[randomUUID(),'b3a-test-only',JSON.stringify({type:'ao_act_task_v0',payload:{...scope,act_task_id:receiptTask,command_id:receiptTask,operation_plan_id:receiptPlan,action_type:'IRRIGATE',field_id:'test-field',parameter_schema:{keys:[{name:'duration_sec',type:'number'}]},meta:{expected_evidence_requirements:[]}}})]);
 await pool.query('INSERT INTO facts VALUES($1,NOW(),$2,$3)',[randomUUID(),'b3a-test-only',JSON.stringify({type:'operation_plan_v1',payload:{...scope,operation_plan_id:receiptPlan,act_task_id:receiptTask,status:'DISPATCHED'}})]);
 const receiptBody={...scope,operation_plan_id:receiptPlan,act_task_id:receiptTask,executor_id:{kind:'script',id:a.actor_id,namespace:'executor_runtime_v1'},execution_time:{start_ts:Date.now()-1000,end_ts:Date.now()},execution_coverage:{kind:'field',ref:'test-field'},resource_usage:{fuel_l:null,electric_kwh:null,water_l:12,chemical_ml:null},logs_refs:[{kind:'test_fixture',ref:'b3a-test-only'}],status:'executed',constraint_check:{violated:false,violations:[]},observed_parameters:{duration_sec:60},meta:{command_id:receiptTask,idempotency_key:'receipt-key-a'}};
 const [ca,cb]=await Promise.all([claim(pre,a),claim(pre,b)]);
 assert.equal(ca.length+cb.length,1);const preClaim=(ca[0]??cb[0]),old=ca.length?a:b,newOwner=ca.length?b:a;
 pass('CONCURRENT_CLAIM_ONE_WINNER');
 const h=(await claim(held))[0],l=(await claim(legacy,a,false))[0];
 assert.equal((await start(h,b)).status,409);
 assert.equal((await start(h,foreign)).status,404);
 assert.equal((await start(h,a,{outbox_fact_id:'wrong'})).status,409);
 assert.equal((await start(h,a,{lease_token:'wrong'})).status,409);
 pass('START_SCOPE_AND_LEASE_BINDING');
 const starts=await Promise.all([start(h),start(h)]);
 assert.deepEqual(starts.map(x=>x.status).sort(),[200,409]);
 assert.equal((await row(held)).dispatch_started,true);pass('ONE_SHOT_START_CAS');
 assert.equal((await row(legacy)).dispatch_started,null);assert.ok(l);
 await ensureRuntimeDispatchQueueSchemaV1(pool);
 assert.equal((await row(legacy)).dispatch_started,null);
 assert.equal((await row(held)).dispatch_started,true);
 assert.equal((await row(pre)).dispatch_started,false);
 pass('SUCCESSOR_ADMIN_PREPROVISION_PRESERVES_FENCE_TRISTATE');
 const args=(id:string,baseUrl=base)=>['--baseUrl',baseUrl,'--token',a.token,'--executor_id',a.actor_id,'--tenant_id',scope.tenant_id,'--project_id',scope.project_id,'--group_id',scope.group_id,'--act_task_id',id,'--limit','1'];
 const env={...process.env,DATABASE_URL:db,GEOX_MQTT_URL:broker,GEOX_EXECUTOR_TOKEN:a.token,GEOX_DISPATCH_LEASE_SECONDS:'5'};
 const run=async(id:string,baseUrl=base)=>promisify(execFile)(process.execPath,['apps/executor/dist/run_mqtt_downlink_once.js',...args(id,baseUrl),'--mqttUrl',broker,'--skipReceipt','true','--leaseSeconds','5'],{env,timeout:20000});
 faultTask=crash;let failed=false;
 try{await run(crash)}catch(e:any){assert.equal(e.code,1);assert.match(e.stderr,/503/);failed=true}
 assert.ok(failed&&faultReached);await sleep(250);
 assert.equal(received.filter(x=>x===crash).length,1);
 const cr=await row(crash);assert.equal(cr.dispatch_started,true);assert.equal(cr.publish_fact_id,null);assert.equal(cr.receipt_fact_id,null);assert.equal(cr.state,'DISPATCHED');
 pass('ACTUAL_MQTT_SEND_WITH_AUDIT_INTERRUPTED');
 faultTask='';
 await run(normal);await sleep(250);
 assert.equal(received.filter(x=>x===normal).length,1);
 const nr=await row(normal);assert.ok(nr.publish_fact_id);assert.equal(nr.receipt_fact_id,null);assert.equal(nr.state,'DISPATCHED');
 pass('NORMAL_MQTT_PUBLISH_WITHOUT_SYNTHETIC_RECEIPT');
 await sleep(5500);
 assert.equal((await pool.query('SELECT lease_expires_at < clock_timestamp() AS expired FROM dispatch_queue_v1 WHERE act_task_id=$1',[crash])).rows[0].expired,true);
 assert.equal((await claim(held,b)).length,0);assert.equal((await claim(crash,b)).length,0);assert.equal((await claim(normal,b)).length,0);assert.equal((await claim(legacy,b)).length,0);
 pass('EXPIRED_STARTED_AND_LEGACY_CLAIMS_HELD');
 const next=(await claim(pre,newOwner))[0];assert.ok(next);assert.notEqual(next.lease_token,preClaim.lease_token);
 assert.equal((await start(preClaim,old)).status,409);
 assert.equal((await start(next,newOwner)).status,200);
 assert.equal((await row(pre)).attempt_count,2);
 pass('PRE_SEND_EXPIRED_CLAIM_RECOVERED_WITH_FENCING');
 assert.equal((await start(h)).status,409);pass('UNAUTHORIZED_RESTART_DENIED');
 // Actual long-running executor: two successive process instances, no extra claim or message.
 for(let n=0;n<2;n++){
   const child=spawn(process.execPath,['apps/executor/dist/runtime_loop.js',...args(crash),'--poll_interval_ms','2000'],{env,stdio:['ignore','pipe','pipe']});
   let log='';child.stdout.on('data',d=>log+=String(d));child.stderr.on('data',d=>log+=String(d));
   const exited=once(child,'exit');
   try{const until=Date.now()+15000;while((log.match(/no claimed dispatch items found/g)||[]).length<2&&Date.now()<until){await sleep(100);if(child.exitCode!==null)break}
   assert.ok((log.match(/no claimed dispatch items found/g)||[]).length>=2,log)}
   finally{child.kill('SIGTERM');await exited}
 }
 await run(crash);await sleep(250);
 assert.equal(received.filter(x=>x===crash).length,1);assert.equal((await row(crash)).attempt_count,1);
 assert.equal((await row(crash)).receipt_fact_id,null);
 pass('EXECUTOR_LOOP_RESTART_AND_MQTT_ENTRYPOINT_NO_REDISPATCH');
 const receiptCount=(await pool.query("SELECT count(*)::int n FROM facts WHERE record_json->>'type' LIKE 'ao_act_receipt%'")).rows[0].n;
 assert.equal(receiptCount,0);pass('NO_SYNTHETIC_RECEIPT');
 // R11-R13: exercise the production Action Receipt route against an isolated task.
 // Successor regression: current authority checks must run before the atomic guard.
 const otherPlan='other-plan-'+randomUUID();
 await pool.query('INSERT INTO facts VALUES($1,NOW(),$2,$3)',[randomUUID(),'b3a-test-only',JSON.stringify({type:'operation_plan_v1',payload:{...scope,operation_plan_id:otherPlan,act_task_id:'other-task',field_id:'other-field',status:'DISPATCHED'}})]);
 const snapshot=async()=>({
   facts:(await pool.query('SELECT fact_id,record_json FROM facts ORDER BY fact_id')).rows,
   queue:(await pool.query('SELECT * FROM dispatch_queue_v1 ORDER BY queue_id')).rows,
   audit:(await pool.query('SELECT * FROM security_audit_event_v1 ORDER BY audit_event_id')).rows
 });
 const unchanged=await snapshot();
 const wrongPlan=await receiptCall({...receiptBody,operation_plan_id:otherPlan});
 assert.equal(wrongPlan.status,409);assert.equal(wrongPlan.body.error,'TASK_PLAN_MISMATCH');
 assert.deepEqual(await snapshot(),unchanged);
 pass('SUCCESSOR_WRONG_PLAN_NO_WRITE');
 const wrongField=await receiptCall({...receiptBody,execution_coverage:{kind:'field',ref:'other-field'}});
 assert.equal(wrongField.status,409);assert.equal(wrongField.body.error,'RECEIPT_COVERAGE_AUTHORITY_UNAVAILABLE');
 assert.deepEqual(await snapshot(),unchanged);
 pass('SUCCESSOR_WRONG_FIELD_NO_WRITE');
 const crossTenant=await receiptCall({...receiptBody,tenant_id:'other'});
 assert.equal(crossTenant.status,404);assert.deepEqual(await snapshot(),unchanged);
 pass('SUCCESSOR_CROSS_TENANT_NO_WRITE');
 const samePayloadOtherKey={...receiptBody,meta:{...receiptBody.meta,idempotency_key:'receipt-key-b'}};
 const firstPair=await Promise.all([receiptCall(receiptBody),receiptCall(samePayloadOtherKey)]);
 assert.equal(firstPair.filter(x=>x.status===200).length,1,JSON.stringify(firstPair));
 assert.equal(firstPair.filter(x=>x.status===409&&x.body.error==='DUPLICATE_RECEIPT').length,1,JSON.stringify(firstPair));
 const canonicalReceipt=(await pool.query("SELECT fact_id,record_json FROM facts WHERE record_json->>'type'='ao_act_receipt_v0' AND record_json#>>'{payload,act_task_id}'=$1",[receiptTask])).rows;
 assert.equal(canonicalReceipt.length,1);assert.equal(canonicalReceipt[0].record_json.payload.resource_usage.water_l,12);
 pass('R11_NORMAL_RECEIPT_CONSUMPTION');pass('SUCCESSOR_SERVER_LIVE_AFTER_DENIALS');
 const duplicate=await receiptCall(receiptBody);
 assert.equal(duplicate.status,409);assert.equal(duplicate.body.error,'DUPLICATE_RECEIPT');
 const conflict=await receiptCall({...receiptBody,resource_usage:{...receiptBody.resource_usage,water_l:99},meta:{...receiptBody.meta,idempotency_key:'receipt-conflict-key'}});
 assert.equal(conflict.status,409);assert.equal(conflict.body.error,'CONFLICTING_RECEIPT');
 const receiptFactsAfter=(await pool.query("SELECT fact_id,record_json FROM facts WHERE record_json->>'type'='ao_act_receipt_v0' AND record_json#>>'{payload,act_task_id}'=$1",[receiptTask])).rows;
 assert.equal(receiptFactsAfter.length,1);assert.equal(receiptFactsAfter[0].fact_id,canonicalReceipt[0].fact_id);
 const duplicateAudit=(await pool.query("SELECT count(*)::int n FROM facts WHERE record_json->>'type'='ao_act_receipt_duplicate_observed_v1' AND record_json#>>'{payload,act_task_id}'=$1",[receiptTask])).rows[0].n;
 const conflictAudit=(await pool.query("SELECT count(*)::int n FROM facts WHERE record_json->>'type'='ao_act_receipt_conflict_observed_v1' AND record_json#>>'{payload,act_task_id}'=$1",[receiptTask])).rows[0].n;
 assert.ok(duplicateAudit>=2);assert.equal(conflictAudit,1);
 const planTransitions=(await pool.query("SELECT count(*)::int n FROM facts WHERE record_json->>'type'='operation_plan_transition_v1' AND record_json#>>'{payload,act_task_id}'=$1",[receiptTask])).rows[0].n;
 assert.equal(planTransitions,1);
 pass('R12_DUPLICATE_RECEIPT_IDEMPOTENCY');pass('R13_CONFLICTING_RECEIPT_REJECTED_AND_AUDITED');
 // R14: restart the actual PostgreSQL service container, then re-read durable queue and receipt guards.
 const postRestartReady=await seed('ready-after-restart');
 const pgContainerId=String(process.env.B3A_POSTGRES_CONTAINER_ID??'');
 assert.match(pgContainerId,/^[0-9a-f]{12,64}$/,'POSTGRES_CONTAINER_ID_REQUIRED');
 await promisify(execFile)('docker',['exec','-u','postgres',pgContainerId,'pg_ctl','-D','/var/lib/postgresql/data','-m','fast','-w','restart'],{timeout:30000});
 // Recreate the service-side pool and HTTP runtime after the actual database restart.
 // This verifies durable state across both DB and application connection lifecycle.
 restartPool=new Pool({connectionString:db,max:8});restartPool.on('error',()=>undefined);
 let databaseReady=false,lastDatabaseError='';
 for(let i=0;i<40;i++){try{await restartPool.query('SELECT 1');databaseReady=true;break;}catch(error:any){lastDatabaseError=String(error?.message??error);await sleep(500);}}
 assert.equal(databaseReady,true,'POSTGRES_RESTART_DID_NOT_RECOVER:'+lastDatabaseError);
 restartApp=Fastify({logger:false});
 registerControlPlaneV1Routes(restartApp,restartPool);
 registerAoActV1Routes(restartApp,restartPool);
 const restartBase=await restartApp.listen({host:'127.0.0.1',port:0});
 const restartCall=async(path:string,body:any,who=a)=>{const response=await fetch(restartBase+'/api/v1/ao-act/'+path,{method:'POST',headers:{authorization:'Bearer '+who.token,'content-type':'application/json'},body:JSON.stringify({...scope,...body})});return {status:response.status,body:await response.json() as any}};
 const restartClaim=async(id:string,who=b)=>{const response=await restartCall('dispatches/claim',{act_task_id:id,executor_id:who.actor_id,limit:1,lease_seconds:5,dispatch_protocol:'FENCED_DISPATCH_V1'},who);assert.equal(response.status,200,JSON.stringify(response));return response.body.items as any[]};
 const afterRestart=(await restartPool.query('SELECT * FROM dispatch_queue_v1 WHERE act_task_id=$1',[crash])).rows[0];
 assert.equal(afterRestart.dispatch_started,true);assert.equal(afterRestart.state,'DISPATCHED');assert.equal(afterRestart.attempt_count,1);
 assert.equal((await restartClaim(crash,b)).length,0);
 const freshAfterRestart=await restartClaim(postRestartReady,b);
 assert.equal(freshAfterRestart.length,1);assert.equal(freshAfterRestart[0].act_task_id,postRestartReady);
 pass('SUCCESSOR_UNSTARTED_READY_CLAIM_AFTER_RESTART');
 await run(crash,restartBase);await sleep(250);
 assert.equal(received.filter(x=>x===crash).length,1);
 const duplicateAfterRestart=await receiptCall(receiptBody,restartBase);
 assert.equal(duplicateAfterRestart.status,409);assert.equal(duplicateAfterRestart.body.error,'DUPLICATE_RECEIPT');
 const conflictAfterRestart=await receiptCall({...receiptBody,resource_usage:{...receiptBody.resource_usage,water_l:101},meta:{...receiptBody.meta,idempotency_key:'receipt-conflict-after-restart'}},restartBase);
 assert.equal(conflictAfterRestart.status,409);assert.equal(conflictAfterRestart.body.error,'CONFLICTING_RECEIPT');
 assert.equal((await restartPool.query("SELECT count(*)::int n FROM facts WHERE record_json->>'type'='ao_act_receipt_v0' AND record_json#>>'{payload,act_task_id}'=$1",[receiptTask])).rows[0].n,1);
 pass('R14_POSTGRES_RESTART_PRESERVES_DISPATCH_FENCE_AND_RECEIPT_GUARD');
 console.log(JSON.stringify({status:'PASS_B3A_NATIVE_FENCE_RECEIPT_RESTART_TEST_ONLY',checks,physical_execution:false,device_action_count:null,device_idempotency:'UNVERIFIED',explicit_recovery:'PARKED',late_receipt:'PARKED',conflicting_receipt:'REJECTED_AND_AUDITED'}));
}finally{subscriber.end(true);if(restartApp)await restartApp.close();if(restartPool)await restartPool.end();await app.close();await pool.end()}
