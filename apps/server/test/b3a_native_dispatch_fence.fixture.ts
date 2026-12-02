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
const app=Fastify({logger:false});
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
 await pool.query('INSERT INTO device_index_v1 VALUES($1,$2)',[scope.tenant_id,'virtual-b3a']);
 // Real route, with bounded network fault before audit writes, not a fake receipt.
 app.addHook('preHandler',async(req,reply)=>{
   if(req.url==='/api/v1/ao-act/downlinks/published' && (req.body as any)?.act_task_id===faultTask){
     faultReached=true;return reply.code(503).send({ok:false,error:'TEST_ONLY_AUDIT_INTERRUPTED_AFTER_SEND'});
   }
 });
 registerControlPlaneV1Routes(app,pool);
 const base=await app.listen({host:'127.0.0.1',port:0});
 const call=async(path:string,body:any,who=a)=>{const r=await fetch(base+'/api/v1/ao-act/'+path,{method:'POST',headers:{authorization:'Bearer '+who.token,'content-type':'application/json'},body:JSON.stringify({...scope,...body})});return {status:r.status,body:await r.json() as any}};
 const claim=async(id:string,who=a,fenced=true)=>{const r=await call('dispatches/claim',{act_task_id:id,executor_id:who.actor_id,limit:1,lease_seconds:5,...(fenced?{dispatch_protocol:'FENCED_DISPATCH_V1'}:{})},who);assert.equal(r.status,200,JSON.stringify(r));return r.body.items as any[]};
 const start=async(item:any,who=a,overrides:any={})=>call('dispatches/state',{act_task_id:item.act_task_id,command_id:item.command_id,outbox_fact_id:item.outbox_fact_id,lease_token:item.lease_token,state:'DISPATCHED',dispatch_protocol:'FENCED_DISPATCH_V1',...overrides},who);
 const row=async(id:string)=>(await pool.query('SELECT * FROM dispatch_queue_v1 WHERE act_task_id=$1',[id])).rows[0];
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
 const args=(id:string)=>['--baseUrl',base,'--token',a.token,'--executor_id',a.actor_id,'--tenant_id',scope.tenant_id,'--project_id',scope.project_id,'--group_id',scope.group_id,'--act_task_id',id,'--limit','1'];
 const env={...process.env,DATABASE_URL:db,GEOX_MQTT_URL:broker,GEOX_EXECUTOR_TOKEN:a.token,GEOX_DISPATCH_LEASE_SECONDS:'5'};
 const run=async(id:string)=>promisify(execFile)(process.execPath,['apps/executor/dist/run_mqtt_downlink_once.js',...args(id),'--mqttUrl',broker,'--skipReceipt','true','--leaseSeconds','5'],{env,timeout:20000});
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
 console.log(JSON.stringify({status:'PASS_B3A_NATIVE_FENCE_SUBSET_TEST_ONLY',checks,physical_execution:false,device_action_count:null,device_idempotency:'UNVERIFIED',explicit_recovery:'NOT_TESTED',late_receipt:'NOT_TESTED',conflicting_receipt:'NOT_TESTED'}));
}finally{subscriber.end(true);await app.close();await pool.end()}
