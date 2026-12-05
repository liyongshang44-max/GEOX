// Isolated wall-clock acceptance. Reuse native MQTT, binding, tick, persistence and snapshot read.
// No real weather, agronomic qualification, action or production authority.
import assert from "node:assert/strict";
import {randomUUID,createHash} from "node:crypto";
import {createRequire} from "node:module";
import {spawn} from "node:child_process";
import {performance} from "node:perf_hooks";
import {appendFileSync,writeFileSync,mkdirSync} from "node:fs";
import {join} from "node:path";
import {setTimeout as sleep} from "node:timers/promises";
import {Pool} from "pg";
import mqtt from "mqtt";
import {runCustomerNativeRuntimeTestLoopV1} from "../../apps/server/src/runtime/twin_runtime/customer_native_runtime_composer_v1.js";
import {PostgresMcftFieldTwinReadApiV1} from "../../apps/server/src/services/mcft_field_twin_read_api_v1.js";
import type {CustomerScalarRuntimeConfigV1} from "../../apps/server/src/domain/twin_runtime/customer_scalar_runtime_config_v1.js";
import type {CustomerForecastForcingPointV1} from "../../apps/server/src/domain/twin_runtime/pure_72h_forecast_math_v1.js";
import type {CustomerSoilMeasurementBindingV1} from "../../apps/server/src/runtime/twin_runtime/customer_soil_evidence_ingress_v1.js";
const require=createRequire(import.meta.url);
const {provisionDeviceIdentityFixture}=require("../acceptance/p1_device_identity_fixture.cjs");
const needed=(k:string)=>{const v=process.env[k];if(!v)throw Error(k+"_REQUIRED");return v};
const sha=(s:string)=>createHash("sha256").update(s).digest("hex");
const HOUR=3600000;
const iso=(t:number)=>new Date(t).toISOString();
const add=(t:string,n:number)=>iso(Date.parse(t)+n*HOUR);
function admission(){
  assert.equal(process.env.MCFT_I1_TEST_ONLY,"1");
  assert.match(needed("PV03_ISOLATED_PROJECT"),/^pv03wall[a-f0-9]{16}$/);
  for(const name of ["DATABASE_URL","MCFT_I1_READ_DATABASE_URL"]){
    const u=new URL(needed(name));
    assert.equal(u.hostname,"127.0.0.1");assert.equal(u.port,"15433");assert.equal(u.pathname,"/geox_pv02_i1_test");
  }
  const mq=new URL(needed("MCFT_I1_MQTT_URL"));
  assert.equal(mq.hostname,"127.0.0.1");assert.equal(mq.port,"11883");
}
function forcing(config:CustomerScalarRuntimeConfigV1,logical:string){
  const future:CustomerForecastForcingPointV1[]=Array.from({length:72},(_,i)=>({
    horizon_hour:i+1,interval_start:add(logical,i),interval_end:add(logical,i+1),target_time:add(logical,i+1),
    precipitation_assumption_mm:i===5?"5.000000":"0.000000",et0_assumption_mm:"0.100000",
    crop_stage_code:config.crop_stage_code,kc:config.kc_decimal,
    weather_source_ref:"test:pv03-wall-forecast-rain-"+i,et0_source_ref:"test:pv03-wall-forecast-et0-"+i,
    issued_at:logical,available_at:logical}));
  return {future,historical:{interval_start:add(logical,-1),interval_end:logical,available_at:logical,
    rainfall_mm:"0.100000",et0_mm:"0.100000",rainfall_source_ref:"test:pv03-wall-rain",
    et0_source_ref:"test:pv03-wall-et0",irrigation_zero_source_ref:"test:pv03-wall-no-irrigation"}};
}
type ChildInput={config:CustomerScalarRuntimeConfigV1;binding:CustomerSoilMeasurementBindingV1;chain:string;
  first:string;logical:string;observation_ref:string;mode:"ACCELERATED_TEST"|"WALL_CLOCK_TEST";not_due:boolean};
async function child(){
  admission();
  let s="";for await(const chunk of process.stdin){s+=chunk.toString();if(s.length>1000000)throw Error("PV03_WALL_CHILD_INPUT_LIMIT")}
  const x:ChildInput=JSON.parse(s);
  const pool=new Pool({connectionString:needed("MCFT_I1_READ_DATABASE_URL"),connectionTimeoutMillis:5000});
  pool.on("error",()=>{});
  try{
    let withheld=false;
    const result=await runCustomerNativeRuntimeTestLoopV1({pool,customer_config:x.config,runtime_chain_id:x.chain,
      bootstrap_logical_time:x.first,logical_until:x.logical,cadence_ms:200,max_polls:x.not_due?3:100,clock_mode:x.mode,
      provider:async logical=>{
        if(!withheld){withheld=true;return null;}
        if(logical!==x.logical)throw Error("PV03_WALL_UNEXPECTED_LOGICAL_TIME");
        const r=await pool.query("SELECT occurred_at FROM public.facts WHERE fact_id=$1 AND record_json->>'type'='device_observation_v1'",[x.observation_ref]);
        if(r.rowCount!==1)return null;
        if(Date.parse(String(r.rows[0].occurred_at))>Date.parse(logical))throw Error("PV03_WALL_OBSERVATION_AFTER_BOUNDARY");
        return {...forcing(x.config,logical),bindings:[x.binding]};
      }});
    if(x.not_due){
      assert.equal(result.status,"HOLD_POLL_BUDGET_EXHAUSTED");assert.equal(result.ticks.length,0);
      assert.ok(result.holds.every(h=>h.reason==="NOT_DUE"));
      process.stdout.write(JSON.stringify({pid:process.pid,result}));return;
    }
    assert.equal(result.status,"TARGET_REACHED");assert.equal(result.ticks.length,1);
    assert.equal(result.ticks[0].logical_time,x.logical);assert.equal(result.ticks[0].new_facts,2);
    assert.equal(result.ticks[0].forecast_points,72);
    assert.ok(result.ticks[0].selected_evidence_refs.includes(x.observation_ref),"PV03_WALL_OBSERVATION_NOT_SELECTED");
    assert.ok(result.holds.some(h=>h.reason==="FORCING_NOT_AVAILABLE_NO_ADVANCE"));
    const read=await new PostgresMcftFieldTwinReadApiV1(pool).readCustomerNative({scope:x.config.scope,runtime_chain_id:x.chain});
    process.stdout.write(JSON.stringify({pid:process.pid,result,read}));
  }finally{await pool.end();}
}
async function launch(input:ChildInput):Promise<any>{
  return new Promise((resolve,reject)=>{
    const p=spawn(process.execPath,["--import","tsx",process.argv[1],"--child"],{stdio:["pipe","pipe","pipe"],env:process.env});
    let out="",err="";const timer=setTimeout(()=>{p.kill();reject(Error("PV03_WALL_CHILD_TIMEOUT"))},120000);
    p.stdout.setEncoding("utf8");p.stderr.setEncoding("utf8");
    p.stdout.on("data",s=>{out+=s;if(out.length>5000000)p.kill()});p.stderr.on("data",s=>{err+=s;if(err.length>50000)p.kill()});
    p.on("error",e=>{clearTimeout(timer);reject(e)});p.stdin.on("error",e=>{clearTimeout(timer);reject(e)});
    p.on("close",code=>{clearTimeout(timer);if(code!==0)reject(Error("PV03_WALL_CHILD_EXIT:"+code+":"+err.slice(0,500)));else try{resolve(JSON.parse(out))}catch{reject(Error("PV03_WALL_CHILD_RECEIPT_INVALID"))}});
    p.stdin.end(JSON.stringify(input));
  });
}
async function waitUntil(t:number){
  while(Date.now()<t)await sleep(Math.min(1000,t-Date.now()));
}
async function main(){
  admission();
  const mode=process.argv[2];assert.ok(mode==="--smoke"||mode==="--24h");
  const smoke=mode==="--smoke",out=needed("PV03_OUTPUT_DIRECTORY");
  mkdirSync(out,{recursive:true});
  const log=(event:unknown)=>{const l=JSON.stringify(event);appendFileSync(join(out,"events.jsonl"),l+"\n");console.log(l)};
  const tag=randomUUID().replace(/-/g,""),scope={tenant_id:"i1_test_t_"+tag,project_id:"i1_test_p_"+tag,group_id:"i1_test_g_"+tag,
    field_id:"i1_test_field_"+tag,season_id:"i1_test_season_"+tag,zone_id:"i1_test_zone_"+tag};
  const chain="test:pv03-wall-"+tag,device="i1_test_sensor_"+tag;
  const pool=new Pool({connectionString:needed("MCFT_I1_READ_DATABASE_URL"),connectionTimeoutMillis:5000});
  pool.on("error",()=>{});
  const broker=mqtt.connect(needed("MCFT_I1_MQTT_URL"),{username:needed("MCFT_I1_MQTT_USERNAME"),password:needed("MCFT_I1_MQTT_PASSWORD"),reconnectPeriod:500,connectTimeout:10000});
  broker.on("error",()=>{});
  try{
    const fixture=await provisionDeviceIdentityFixture({databaseUrl:needed("DATABASE_URL"),tenant:scope,deviceId:device,fieldId:scope.field_id});
    const bind=(await pool.query("SELECT bound_ts_ms FROM device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2",[scope.tenant_id,device])).rows;
    assert.equal(bind.length,1);
    if(!broker.connected)await new Promise<void>((resolve,reject)=>{const t=setTimeout(()=>reject(Error("PV03_WALL_BROKER_CONNECT_TIMEOUT")),15000);broker.once("connect",()=>{clearTimeout(t);resolve()})});
    // Start at a real future UTC hour, never backdate a sensor observation.
    let firstMs=Math.ceil(Date.now()/HOUR)*HOUR;
    if(firstMs-Date.now()<45000){await waitUntil(firstMs+1000);firstMs+=HOUR;}
    const first=iso(firstMs),last=add(first,23);
    const binding:CustomerSoilMeasurementBindingV1={scope,device_id:device,binding_id:"test_wall_binding_"+tag,dataset_id:"test_wall_dataset_"+tag,
      installation_ref:"test_wall_installation_"+tag,location_ref:"test_wall_point_"+tag,field_bound_ts_ms:Number(bind[0].bound_ts_ms),
      effective_from:iso(Number(bind[0].bound_ts_ms)),effective_until:add(last,2),measurement_depth_mm:150,test_only:true};
    const p=(value:string,definition:string)=>({value,definition,source_ref:"test:wall-"+definition});
    const config:CustomerScalarRuntimeConfigV1={schema_version:"mcft_customer_scalar_runtime_config_v1",test_only:true,scope,
      effective_from:add(first,-1),effective_until:add(last,72),crop_stage_code:"TEST_STAGE",crop_context_ref:"test:wall-crop",kc_decimal:"1.000000",
      support:{kind:"SINGLE_EFFECTIVE_ROOT_ZONE",soil_type:"synthetic-homogeneous",support_ref:"test:wall-root-support"},
      hydraulic:{root_depth_mm:p("400.000000","depth"),field_capacity_fraction:p("0.280000","fc"),wilting_point_fraction:p("0.100000","pwp"),saturation_fraction:p("0.440000","sat")},
      dynamics:{runoff_fraction:"0.100000",drainage_coefficient_per_hour:"0.200000",structural_process_stddev_mm_per_hour:"0.100000",rainfall_relative_stddev:"0.100000",crop_et_relative_stddev:"0.100000",executed_irrigation_relative_stddev:"0.100000"},
      dynamics_source_ref:"test:wall-process",parameter_uncertainty:"UNKNOWN_NOT_PROPAGATED"};
    const started=Date.now(),mono=performance.now(),receipts:any[]=[];
    log({status:"PV03_WALL_STARTED",mode,project:needed("PV03_ISOLATED_PROJECT"),chain,started_at:iso(started),first,last,test_only:true,forcing:"CONTROLLED_SYNTHETIC"});
    const publish=async(logical:string,index:number)=>{
      const ts=Date.now();assert.ok(ts>Date.parse(add(logical,-1))&&ts<Date.parse(logical),"PV03_WALL_OBSERVATION_WINDOW_MISSED");
      const raw="tel_"+sha([scope.tenant_id,device,"soil_moisture",ts].join("|"));
      await new Promise<void>((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error("PV03_WALL_MQTT_PUBLISH_TIMEOUT_NO_ADVANCE")),10000);
        broker.publish("telemetry/"+scope.tenant_id+"/"+device,JSON.stringify({metric:"soil_moisture",value:25+index%5,unit:"%VWC",ts_ms:ts,credential:fixture.secret}),{qos:1},e=>{clearTimeout(timeout);e?reject(e):resolve()});
      });
      for(let i=0;i<100;i++){
        const r=await pool.query("SELECT o.fact_id,o.record_json#>>'{payload,contract,ingested_at}' AS ingested_at FROM public.facts o WHERE o.record_json->>'type'='device_observation_v1' AND o.record_json#>>'{payload,source_fact_id}'=$1",[raw]);
        if(r.rowCount===1){assert.ok(Date.parse(r.rows[0].ingested_at)<=Date.parse(logical));return {raw_fact_ref:raw,observation_ref:r.rows[0].fact_id,observed_at:iso(ts),ingested_at:r.rows[0].ingested_at}}
        await sleep(200);
      }
      throw Error("PV03_WALL_NATIVE_OBSERVATION_MISSING");
    };
    for(let i=0;i<(smoke?1:24);i++){
      const logical=add(first,i);
      if(!smoke)await waitUntil(Date.parse(logical)-30000);
      const observation=await publish(logical,i);
      log({status:"PV03_WALL_MQTT_OBSERVED",logical,...observation});
      if(!smoke)await waitUntil(Date.parse(logical));
      const r=await launch({config,binding,chain,first,logical,observation_ref:observation.observation_ref,mode:smoke?"ACCELERATED_TEST":"WALL_CLOCK_TEST",not_due:false});
      const tick=r.result.ticks[0],prior=receipts.at(-1)?.child.result.ticks[0];
      assert.equal(tick.previous_state_record_ref,prior?.state_record_ref??null);
      if(prior)assert.notEqual(r.pid,receipts.at(-1).child.pid);
      assert.equal(r.read.forecast.points.length,72);assert.equal(r.read.state_record.object_ref,tick.state_record_ref);
      assert.equal(r.read.forecast_record.object_ref,tick.forecast_record_ref);
      assert.ok(r.read.forecast.points.every((p:any)=>p.mass_balance_error_mm==="0.000000"));
      receipts.push({logical,observation,child:r,completed_at:iso(Date.now())});
      writeFileSync(join(out,"ticks.json"),JSON.stringify(receipts,null,2));
      log({status:"PV03_WALL_TICK_COMMITTED",logical,pid:r.pid,state_record_ref:tick.state_record_ref,forecast_record_ref:tick.forecast_record_ref,previous_state_record_ref:tick.previous_state_record_ref,forecast_points:72});
    }
    if(smoke){
      const held=await launch({config,binding,chain,first,logical:add(first,1),observation_ref:receipts[0].observation.observation_ref,mode:"WALL_CLOCK_TEST",not_due:true});
      assert.notEqual(held.pid,receipts[0].child.pid);
      const result={status:"PASS_PV03_ISOLATED_WALL_CLOCK_RUNNER_STARTUP_SMOKE_TEST_ONLY",mode,chain,started_at:iso(started),finished_at:iso(Date.now()),wall_clock_24h_proven:false,accelerated_ticks:1,wall_clock_not_due:held,test_only:true,production_eligible:false};
      writeFileSync(join(out,"final.json"),JSON.stringify(result,null,2));log(result);return;
    }
    await waitUntil(started+24*HOUR);
    const elapsed=Date.now()-started,monotonic=performance.now()-mono;
    assert.ok(elapsed>=24*HOUR&&monotonic>=24*HOUR-1000&&Math.abs(elapsed-monotonic)<30000,"PV03_WALL_DURATION_NOT_PROVEN");
    const facts=await pool.query("SELECT count(*)::text AS n FROM public.facts WHERE record_json#>>'{payload,runtime_chain_id}'=$1 AND record_json->>'type' IN ('mcft_customer_native_state_fact_v1','mcft_customer_native_forecast_fact_v1')",[chain]);
    assert.equal(facts.rows[0].n,"48");
    const result={status:"PASS_PV03_WALL_CLOCK_24H_NATIVE_RUNTIME_TEST_ONLY",mode,chain,started_at:iso(started),finished_at:iso(Date.now()),wall_elapsed_ms:elapsed,monotonic_elapsed_ms:monotonic,logical_ticks:receipts.length,forecast_points:receipts.length*72,persisted_facts:48,process_restart_proven:true,wall_clock_24h_proven:true,test_only:true,production_eligible:false};
    writeFileSync(join(out,"final.json"),JSON.stringify(result,null,2));log(result);
  }finally{broker.end(true);await pool.end();}
}
(process.argv.includes("--child")?child():main()).catch(e=>{console.error(e instanceof Error?e.message:"PV03_WALL_UNKNOWN_ERROR");process.exitCode=1});
