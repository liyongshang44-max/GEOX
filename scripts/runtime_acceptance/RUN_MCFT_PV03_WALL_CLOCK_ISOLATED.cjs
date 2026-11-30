// Run on an independent local Docker engine/project. Never reuse commercial named resources.
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),net=require("node:net");
const {randomBytes}=require("node:crypto"),{spawnSync,spawn}=require("node:child_process");
const root=path.resolve(__dirname,"../.."),mode=process.argv[2];
assert.ok(mode==="--smoke"||mode==="--24h","Explicit --smoke or --24h required");
const ci=process.env.GITHUB_ACTIONS==="true";
if(ci)assert.equal(process.env.RUNNER_ENVIRONMENT,"github-hosted");
const project="pv03wall"+randomBytes(8).toString("hex");
const privateDir=fs.mkdtempSync(path.join(os.tmpdir(),project+"-"));
const out=path.join(root,"acceptance-output",project);fs.mkdirSync(out,{recursive:true});
const empty=path.join(privateDir,"empty.env"),compose=path.join(privateDir,"isolated.json");
fs.writeFileSync(empty,"");
const sys={...process.env};
// Explicitly discard ambient application credentials/configuration and Compose overrides.
for(const k of Object.keys(sys))if(/^(GEOX_|POSTGRES_|MINIO_|MQTT_|MCFT_|PV03_|COMPOSE_|DATABASE_URL$|APP_SECRET$|PUBLIC_BASE_URL$|CORS_ORIGINS$|DOCKER_HOST$)/.test(k))delete sys[k];
const run=(cmd,args,opt={})=>{
  const r=spawnSync(cmd,args,{cwd:root,env:opt.env??sys,encoding:"utf8",maxBuffer:32*1024*1024,timeout:opt.timeout??120000,windowsHide:true});
  if(r.status!==0||r.error)throw Error("PV03_NATIVE_COMMAND_FAILED:"+cmd+":"+args.slice(0,3).join(" ")+":"+(r.error?.code??r.status));
  return r.stdout;
};
const log=(x)=>{const s=JSON.stringify(x);fs.appendFileSync(path.join(out,"launcher.jsonl"),s+"\n");console.log(s)};
const sourceHead=run("git",["rev-parse","HEAD"]).trim();
assert.match(sourceHead,/^[0-9a-f]{40}$/);
assert.equal(run("git",["status","--porcelain","--untracked-files=no"]).trim(),"","PV03_TRACKED_WORKTREE_NOT_CLEAN");
const dockerContext=run("docker",["context","show"]).trim();
const contextInfo=JSON.parse(run("docker",["context","inspect",dockerContext]))[0];
assert.match(contextInfo.Endpoints.docker.Host,/^(unix:\/\/|npipe:\/\/\/\/\.\/pipe\/)/,"PV03_LOCAL_DOCKER_ONLY");
assert.equal(run("docker",["info","--format","{{.OSType}}"]).trim(),"linux");
const dcBase=["compose","--env-file",empty,"--project-name",project];
const original=path.join(root,"docker-compose.commercial_v1.yml");
const origArgs=[...dcBase,"-f",original],args=[...dcBase,"-f",compose];
const secrets=Array.from({length:5},()=>randomBytes(32).toString("hex"));
const fixture=JSON.parse(fs.readFileSync(path.join(root,"config/auth/security_acceptance_tokens.json"),"utf8"));
const admin=fixture.tokens.find(x=>x.role==="admin"&&x.scopes.includes("security.admin")&&!x.revoked);
const executor=fixture.tokens.find(x=>x.token==="executor_token"&&x.role==="executor"&&!x.revoked);
assert.ok(admin&&executor);
const env={...sys,GEOX_RUNTIME_ENV:"pilot",GEOX_TOKENS_JSON:JSON.stringify(fixture),
  POSTGRES_USER:"landos",POSTGRES_PASSWORD:secrets[0],POSTGRES_DB:"geox_pv02_i1_test",
  GEOX_MCFT_MIGRATOR_PASSWORD:secrets[1],GEOX_RUNTIME_DATABASE_PASSWORD:secrets[2],GEOX_DEPLOYMENT_SUBJECT_COMMIT:sourceHead,
  GEOX_AO_ACT_TOKEN:admin.token,GEOX_ACCEPTANCE_TENANT_ID:admin.tenant_id,GEOX_ACCEPTANCE_PROJECT_ID:admin.project_id,
  GEOX_ACCEPTANCE_GROUP_ID:admin.group_id,GEOX_ACCEPTANCE_ACTOR_ID:admin.actor_id,GEOX_EXECUTOR_TOKEN:executor.token,
  GEOX_EXECUTOR_ID:executor.actor_id,GEOX_EXECUTOR_ACTOR_ID:executor.actor_id,
  GEOX_EVIDENCE_S3_BUCKET:"pv03-wall-test",GEOX_EVIDENCE_S3_PUBLIC_ENDPOINT:"http://127.0.0.1:19000",
  MINIO_ROOT_USER:"pv03minio",MINIO_ROOT_PASSWORD:secrets[3],MQTT_AUTH_REQUIRED:"1",GEOX_MQTT_AUTH_REQUIRED:"1",
  MQTT_USERNAME:"pv03unused",MQTT_PASSWORD:secrets[4],CORS_ORIGINS:"https://pv03-test.invalid",GEOX_ALLOWED_ORIGINS:"https://pv03-test.invalid",
  APP_SECRET:secrets[4],GEOX_APP_SECRET:secrets[4],PUBLIC_BASE_URL:"https://pv03-test.invalid",GEOX_PUBLIC_BASE_URL:"https://pv03-test.invalid",
  GEOX_EXECUTION_DEFAULT_DISABLED:"1",GEOX_EXECUTION_ENABLE_EXPLICITLY:"0",
  GEOX_EXECUTION_ENABLE_REASON:"isolated-pv03-test",GEOX_DEVTOOLS_ENABLED:"0"};
const dc=(more,opt={})=>run("docker",[...args,...more],{env,...opt});
let started=false;
const ports={postgres:[15433,5432],mqtt:[11883,1883],server:[13001,3000]};
const expectedServices=["postgres","commercial-principal-secret-init","database-platform-bootstrap","mcft-cap07-migration",
  "bline-commercial-principal-bootstrap","mqtt","minio","minio-init","server","telemetry-ingest"];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function checkPort(p){
  await new Promise((resolve,reject)=>{const s=net.createServer();s.once("error",()=>reject(Error("PV03_ISOLATED_PORT_OCCUPIED:"+p)));s.listen(p,"127.0.0.1",()=>s.close(resolve))});
}
async function main(){
  for(const [published] of Object.values(ports))await checkPort(published);
  for(const [object,list] of [["ps",["-aq"]],["volume",["ls","-q"]],["network",["ls","-q"]]]){
    assert.equal(run("docker",[object,...list,"--filter","label=com.docker.compose.project="+project]).trim(),"","PV03_PROJECT_ALREADY_EXISTS");
  }
  const baseline=JSON.parse(run("docker",[...origArgs,"config","--format","json"],{env}));
  const doc=JSON.parse(run("docker",[...origArgs,"config","--no-interpolate","--format","json"],{env}));
  const chosen={};for(const k of expectedServices){assert.ok(doc.services[k]);chosen[k]=doc.services[k]}
  doc.services=chosen;doc.name=project;
  for(const [k,s] of Object.entries(doc.services)){
    delete s.container_name;delete s.ports;
    if(ports[k])s.ports=[{host_ip:"127.0.0.1",target:ports[k][1],published:String(ports[k][0]),protocol:"tcp",mode:"ingress"}];
    // Compose may build distinct service targets concurrently even when their
    // Dockerfiles match. Never export several targets to the same image tag.
    if(s.build)s.image=project+"/"+k+":local";
    if(k==="minio")s.image="ghcr.io/datalens-tech/minio:25.09@sha256:14cea493d9a34af32f524e538b8346cf79f3321eff8e708c1e2960462bd8936e";
    if(k==="minio-init")s.image="docker.io/apecloud/mc:RELEASE.2025-08-13T08-35-41Z@sha256:a7fe349ef4bd8521fb8497f55c6042871b2ae640607cf99d9bede5e9bdf11727";
    assert.ok(!s.privileged&&!s.network_mode&&!s.pid&&!s.devices&&!s.volumes_from&&!s.external_links,"PV03_UNSAFE_SERVICE");
    assert.ok(Object.keys(s.depends_on??{}).every(d=>expectedServices.includes(d)));
    for(const v of s.volumes??[]){
      assert.ok(v.type==="volume"||(v.type==="bind"&&v.read_only===true&&path.resolve(v.source)===path.join(root,"docker","postgres","init")),"PV03_UNEXPECTED_BIND_MOUNT");
    }
  }
  assert.ok(Object.keys(doc.volumes).sort().join(",")===["geox_v1_executor_credentials","geox_v1_jobs_credentials","geox_v1_minio_data","geox_v1_pgdata","geox_v1_telemetry_credentials"].sort().join(","));
  for(const [k,v] of Object.entries(doc.volumes)){assert.ok(!v.external&&!v.driver&&!v.driver_opts);doc.volumes[k]={name:project+"_"+k}}
  assert.deepEqual(Object.keys(doc.networks),["default"]);doc.networks={default:{name:project+"_default"}};
  fs.writeFileSync(compose,JSON.stringify(doc,null,2),{mode:0o600});
  // Images may declare implicit VOLUME paths (e.g. Mosquitto's stock
  // directories). Make each one explicitly project-owned before creating any
  // container. Do not weaken the post-start mount identity check.
  const buildImages=Object.entries(doc.services).filter(([,s])=>s.build).map(([service,s])=>({service,image:s.image}));
  assert.equal(new Set(buildImages.map(x=>x.image)).size,buildImages.length,"PV03_DUPLICATE_BUILD_IMAGE_TAG");
  assert.ok(buildImages.every(x=>x.image===project+"/"+x.service+":local"),"PV03_BUILD_IMAGE_NOT_PROJECT_OWNED");
  log({status:"PV03_BUILD_IMAGE_PLAN",project,buildImages});
  dc(["build"],{timeout:900000});
  dc(["pull","--ignore-buildable"],{timeout:900000});
  const pre=JSON.parse(dc(["config","--format","json"]));
  const extra=[];
  for(const [k,service] of Object.entries(pre.services)){
    const image=JSON.parse(run("docker",["image","inspect",service.image]))[0];
    const mounted=new Set((service.volumes??[]).map(v=>v.target));
    let n=0;
    for(const target of Object.keys(image.Config.Volumes??{}).sort()){
      if(mounted.has(target))continue;
      assert.ok(target.startsWith("/")&&!target.includes(".."),"PV03_IMAGE_VOLUME_TARGET_INVALID");
      const key="image_"+k.replaceAll("-","_")+"_"+(++n);
      assert.ok(!doc.volumes[key]);doc.volumes[key]={name:project+"_"+key};
      (doc.services[k].volumes??=[]).push({type:"volume",source:key,target});
      extra.push({service:k,target,volume:project+"_"+key});
    }
  }
  fs.writeFileSync(compose,JSON.stringify(doc,null,2),{mode:0o600});
  log({status:"PV03_IMAGE_IMPLICIT_VOLUMES_ISOLATED",project,extra});
  const rendered=JSON.parse(dc(["config","--format","json"]));
  assert.equal(rendered.name,project);
  for(const [k,s] of Object.entries(rendered.services)){
    assert.deepEqual(s.command,baseline.services[k].command,"PV03_COMMAND_RENDER_DRIFT:"+k);
    assert.deepEqual(s.entrypoint,baseline.services[k].entrypoint,"PV03_ENTRYPOINT_RENDER_DRIFT:"+k);
    assert.deepEqual(s.environment,baseline.services[k].environment,"PV03_ENVIRONMENT_RENDER_DRIFT:"+k);
    assert.equal(s.container_name,undefined);assert.ok((s.ports??[]).every(p=>p.host_ip==="127.0.0.1"));
  }
  for(const [k,v] of Object.entries(rendered.volumes))assert.equal(v.name,project+"_"+k);
  log({status:"PV03_ISOLATED_COMPOSE_RENDER_PASS",project,sourceHead,mode,ports,volumes:Object.values(rendered.volumes).map(v=>v.name),services:expectedServices});
  // Start only this random project. Never run prune or operate on fixed container names.
  started=true;
  dc(["up","-d","--no-build","postgres","mqtt","server","telemetry-ingest"],{timeout:900000});
  let healthy=false;
  for(let i=0;i<180;i++){
    try{
      const r=await fetch("http://127.0.0.1:13001/api/health",{signal:AbortSignal.timeout(2000)});
      if(r.ok&&dc(["logs","--tail","100","telemetry-ingest"]).includes("[telemetry-ingest] subscribed telemetry/+/+")){healthy=true;break}
    }catch{}
    await sleep(1000);
  }
  assert.ok(healthy,"PV03_ISOLATED_RUNTIME_STARTUP_FAILED");
  const ids=dc(["ps","-a","-q"]).trim().split(/\s+/).filter(Boolean);
  assert.ok(ids.length>=expectedServices.length);
  const info=JSON.parse(run("docker",["inspect",...ids]));
  for(const x of info){
    assert.equal(x.Config.Labels["com.docker.compose.project"],project);
    const mountSummary=x.Mounts.map(m=>({type:m.Type,name:m.Name??null,target:m.Destination,read_only:!m.RW}));
    log({status:"PV03_CONTAINER_MOUNT_READBACK",service:x.Config.Labels["com.docker.compose.service"],mounts:mountSummary});
    assert.ok(x.Mounts.every(m=>m.Type==="bind"?m.RW===false:m.Type==="volume"&&m.Name.startsWith(project+"_")),"PV03_ACTUAL_MOUNT_NOT_PROJECT_OWNED");
  }
  const mqttPassword=dc(["exec","-T","mqtt","cat","/run/geox/executor/mqtt_password"]).trim();
  assert.match(mqttPassword,/^[a-f0-9]{64}$/);secrets.push(mqttPassword);
  const runtimeEnv={...env,PV03_ISOLATED_PROJECT:project,PV03_OUTPUT_DIRECTORY:out,
    MCFT_I1_TEST_ONLY:"1",DATABASE_URL:"postgres://landos:"+secrets[0]+"@127.0.0.1:15433/geox_pv02_i1_test",
    MCFT_I1_READ_DATABASE_URL:"postgres://geox_runtime_v1:"+secrets[2]+"@127.0.0.1:15433/geox_pv02_i1_test",
    MCFT_I1_MQTT_URL:"mqtt://127.0.0.1:11883",MCFT_I1_MQTT_USERNAME:"geox_executor_v1",MCFT_I1_MQTT_PASSWORD:mqttPassword};
  log({status:"PV03_ISOLATED_NATIVE_SERVICES_READY",project,containers:info.map(x=>({id:x.Id,service:x.Config.Labels["com.docker.compose.service"],running:x.State.Running}))});
  await new Promise((resolve,reject)=>{
    const p=spawn(process.execPath,["--import","tsx",path.join(__dirname,"RUN_MCFT_PV03_WALL_CLOCK_TEST.ts"),mode],{cwd:root,env:runtimeEnv,stdio:"inherit",windowsHide:true});
    p.once("error",reject);p.once("close",code=>code===0?resolve():reject(Error("PV03_NATIVE_RUNNER_EXIT:"+code)));
  });
  // Capture the entire retained service log stream, not merely its tail.
  // All application secrets here are newly generated isolated fixture values.
  let serviceLog=dc(["logs","--no-color","postgres","mqtt","server","telemetry-ingest"],{timeout:120000});
  for(const v of secrets)serviceLog=serviceLog.split(v).join("[REDACTED_TEST_SECRET]");
  for(const t of fixture.tokens)if(t.token)serviceLog=serviceLog.split(t.token).join("[REDACTED_TEST_TOKEN]");
  serviceLog=serviceLog.replace(/p1_smoke_secret_[A-Za-z0-9_-]+/g,"[REDACTED_TEST_DEVICE_SECRET]");
  fs.writeFileSync(path.join(out,"services-complete.log"),serviceLog);
  const final=JSON.parse(fs.readFileSync(path.join(out,"final.json"),"utf8"));
  assert.equal(final.status,mode==="--smoke"?"PASS_PV03_ISOLATED_WALL_CLOCK_RUNNER_STARTUP_SMOKE_TEST_ONLY":"PASS_PV03_WALL_CLOCK_24H_NATIVE_RUNTIME_TEST_ONLY");
  log({status:"PV03_LAUNCHER_COMPLETE",project,mode,sourceHead,receipt:final.status,output:out});
}
main().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>{
  if(started){
    try{let logs=dc(["logs","--no-color","--tail","200","postgres","mqtt","server","telemetry-ingest"]);for(const v of secrets)logs=logs.split(v).join("[REDACTED_TEST_SECRET]");for(const t of fixture.tokens)if(t.token)logs=logs.split(t.token).join("[REDACTED_TEST_TOKEN]");fs.writeFileSync(path.join(out,"services.log"),logs)}catch{}
    // Only the random disposable project; CI removes its own volumes, local runs retain volumes for investigation.
    try{dc(["down",...(ci?["-v"]:[])],{timeout:120000});log({status:"PV03_PROJECT_STOPPED",project,volumes_retained:!ci})}catch(e){console.error("PV03_PROJECT_CLEANUP_FAILED",project);process.exitCode=1}
  }
  fs.rmSync(privateDir,{recursive:true,force:true});
});
