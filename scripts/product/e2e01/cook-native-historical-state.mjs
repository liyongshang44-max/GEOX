// Bounded retrospective Cook TEST_ONLY input composition, not a new runtime.
// No writes to PostgreSQL/S3, no provider requests, no real-time/production forecast.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {createHash,randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const work=process.cwd(), home=os.homedir(), local=path.join(home,'GEOX-E2E01-LOCAL','cook-r1-local');
const base='a962c5ab18f30094ea59d6bebe8caaa05dc690f5';
const hour=3600000, iso=n=>new Date(n).toISOString(), fixed=n=>n.toFixed(6);
const need=(v,c)=>{if(!v)throw Error(c)};
const sha=b=>'sha256:'+createHash('sha256').update(b).digest('hex');
const load=relative=>import(pathToFileURL(path.join(work,'apps/server/src',relative)).href);
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const safeEnv=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^GEOX_|^PG|^PYTHONPATH$|^PYTHONHOME$|^NODE_TLS_REJECT_UNAUTHORIZED$/i.test(k)));
const required={TAVG:'degC',RHUM:'pct',SRADV:'W/m2',WSPDV:'m/s',PRCP:'mm'};
function hoursFrom(observations){
 const grouped=new Map(), now=Date.now();
 for(const p of observations){
  if(!Object.hasOwn(required,p.element_code)||p.ordinal!==1||p.depth_mm!==null)continue;
  const t=Date.parse(p.observed_at);
  need(Number.isSafeInteger(t)&&t%hour===0&&t<=now&&p.unit===required[p.element_code]&&Number.isFinite(p.value)&&
   typeof p.fact_id==='string'&&p.fact_id.startsWith('raw_sample:')&&/^sha256:[0-9a-f]{64}$/.test(p.source_sha256),'COOK_NATIVE_WEATHER_POINT_INVALID');
  need(p.element_code==='TAVG'?p.value>-80&&p.value<65:p.value>=0&&(p.element_code!=='RHUM'||p.value<=100),'COOK_NATIVE_WEATHER_RANGE');
  const row=grouped.get(t)??{};need(!Object.hasOwn(row,p.element_code),'COOK_NATIVE_WEATHER_DUPLICATE_CHANNEL');row[p.element_code]=p;grouped.set(t,row);
 }
 const complete=t=>Object.keys(grouped.get(t)??{}).length===Object.keys(required).length;
 const latest=[...grouped.keys()].filter(complete).sort((a,b)=>b-a)[0];
 need(Number.isFinite(latest),'COOK_NATIVE_COMPLETE_WEATHER_HOUR_MISSING');
 const out=[];for(let t=latest;out.length<24&&complete(t);t-=hour)out.unshift({end:iso(t),start:iso(t-hour),channels:grouped.get(t)});
 return out;
}
async function nativeModules(){
 const [{COOK_AWDB_TEST_SCOPE_V1:scope,isCookAwdbTestObservationV1}, {semanticHashV1:hash},
  {validateCustomerScalarRuntimeConfigV1:validate}, {buildBootstrapWaterPriorV1:bootstrap},
  {executeCustomerHourlyWaterBalanceV1:balance}, {readCustomerScalarStateV1:readState}]=await Promise.all([
  load('domain/twin_runtime/cook_awdb_test_station_binding_v1.ts'),load('domain/twin_runtime/canonical_identity_v1.ts'),
  load('domain/twin_runtime/customer_scalar_runtime_config_v1.ts'),load('domain/soil_water/bootstrap_water_prior_v1.ts'),
  load('domain/soil_water/hourly_water_balance_v1.ts'),load('domain/soil_water/customer_scalar_assimilation_v1.ts')]);
 return {scope,isCookAwdbTestObservationV1,hash,validate,bootstrap,balance,readState};
}
function configFor(scope,hours){
 const p=(value,source_ref,definition)=>({value,source_ref,definition});
 return {schema_version:'mcft_customer_scalar_runtime_config_v1',test_only:true,scope,
  effective_from:hours[0].start,effective_until:iso(Date.parse(hours.at(-1).end)+72*hour),
  crop_stage_code:'WINTER_WHEAT_TEST_INITIAL',crop_context_ref:'test:cook-winter-wheat-stage-assumption-not-current-crop',kc_decimal:'0.400000',
  support:{kind:'SINGLE_EFFECTIVE_ROOT_ZONE',soil_type:'Thatuna silt loam survey prior',support_ref:'test:cook-station-near-site-600mm-hypothesis'},
  hydraulic:{root_depth_mm:p('600.000000','test:cook-root-depth-assumption','600 mm effective root depth sensitivity assumption; not measured'),
   field_capacity_fraction:p('0.273000','test:ssurgo-mukey68483-cokey28716750-h1-33kpa','Reported SSURGO 0-990mm survey prior, not field calibrated'),
   wilting_point_fraction:p('0.118000','test:ssurgo-mukey68483-cokey28716750-h1-1500kpa','Reported SSURGO 0-990mm survey prior, not field calibrated'),
   saturation_fraction:p('0.450000','test:cook-saturation-assumption','Effective saturation sensitivity assumption, not measured')},
  dynamics:{runoff_fraction:'0.100000',drainage_coefficient_per_hour:'0.050000',rainfall_relative_stddev:'0.200000',crop_et_relative_stddev:'0.200000',executed_irrigation_relative_stddev:'0.200000',structural_process_stddev_mm_per_hour:'0.500000'},
  dynamics_source_ref:'test:cook-dynamics-and-uncertainty-sensitivity-assumptions',parameter_uncertainty:'UNKNOWN_NOT_PROPAGATED'};
}
function replay(m,hours,et0){
 need(Array.isArray(et0)&&et0.length===hours.length&&et0.every(Number.isFinite),'COOK_NATIVE_ET0_INCOMPLETE');
 const config=configFor(m.scope,hours),{config_hash,math_config}=m.validate(config),depth=Number(math_config.root_zone_depth_mm);
 const prior=m.bootstrap({root_zone_depth_mm:depth,field_capacity_fraction:Number(config.hydraulic.field_capacity_fraction.value),wilting_point_fraction:Number(config.hydraulic.wilting_point_fraction.value),saturation_fraction:Number(config.hydraulic.saturation_fraction.value)});
 const initialization={kind:'WEAK_BOOTSTRAP_NOT_OBSERVED',config_hash,logical_time:hours[0].start,prior};
 let previous={config_hash,logical_time:hours[0].start,state_ref:'test:'+m.hash(initialization),storage_mm:fixed(prior.mean*depth),storage_variance_mm2:(prior.variance*depth**2).toFixed(12)};
 const initial_storage_mm=previous.storage_mm;
 const traces=[];
 for(let i=0;i<hours.length;i++){
  const h=hours[i],c=h.channels,raw=et0[i],loss=Math.max(0,raw);
  need(h.start===previous.logical_time&&Date.parse(h.end)-Date.parse(h.start)===hour,'COOK_NATIVE_REPLAY_GAP');
  const forcing={observations:c,interval_start:h.start,interval_end:h.end,asce_signed_et0_mm:raw,evaporative_loss_et0_mm:fixed(loss),rainfall_mm:fixed(c.PRCP.value),
   transform:'TEST_ONLY_REPORTED_HOURLY_END_LABEL_AND_RADIATION_MEAN_AND_2M_WIND_ASSUMPTION; ASCE_SIGNED_ET0_TO_NONNEGATIVE_EVAPORATIVE_LOSS'};
  const state=m.balance({customer_config:config,previous,interval_start_exclusive:h.start,interval_end_inclusive:h.end,
    gross_rainfall_mm_decimal:forcing.rainfall_mm,historical_et0_mm_decimal:forcing.evaporative_loss_et0_mm,
    crop_stage_code:config.crop_stage_code,kc_decimal:config.kc_decimal,
    rainfall_source_ref:'test:'+c.PRCP.fact_id,et0_source_ref:'test:'+m.hash(forcing),
    irrigation_zero_source_ref:'test:cook-rainfed-zero-irrigation-scenario-not-executed-irrigation-fact'});
  need(state.mass_balance_trace.mass_balance_error_mm==='0.000000','COOK_NATIVE_MASS_BALANCE');
  const s=m.readState(state,config_hash);
  traces.push({forcing,state,state_ref:s.state_ref});
  previous={config_hash,logical_time:s.logical_time,state_ref:s.state_ref,storage_mm:s.storage_mm,storage_variance_mm2:s.storage_variance_mm2};
 }
 return {config,config_hash,math_config,initialization,initial_storage_mm,hours:traces.length,traces,final_state:traces.at(-1).state};
}
const py=String.raw`import json,sys,math
from datetime import datetime
from types import SimpleNamespace
from importlib.metadata import version
try:
 versions={k:version(k) for k in ("refet","numpy","eccodes")}
 if versions!={"refet":"0.4.2","numpy":"1.26.4","eccodes":"2.47.0"}:
  print(json.dumps({"status":"DEPENDENCY_VERSION_MISMATCH","versions":versions}))
  sys.exit(2)
 sys.path.insert(0,sys.argv[1])
 from mcft_cap09_gfs_scientific_core_v1 import compute_asce_short_hourly_et0_v1
except Exception as e:
 print(json.dumps({"status":"DEPENDENCY_OR_IMPORT_FAILED","error_type":type(e).__name__,"error":str(e)[:500]}))
 sys.exit(2)
try:
 a=SimpleNamespace(station_elevation_m=786.384,station_latitude=46.78373,station_longitude=-117.08008)
 out=[]
 for h in json.load(sys.stdin):
  c=h["channels"]
  t=c["TAVG"]["value"]; rh=c["RHUM"]["value"]
  ea=(rh/100.0)*0.6108*math.exp(17.27*t/(t+237.3))
  out.append(compute_asce_short_hourly_et0_v1(air_temperature_c=t,actual_vapor_pressure_kpa=ea,solar_radiation_mj_m2_h=c["SRADV"]["value"]*0.0036,wind_speed_2m=c["WSPDV"]["value"],interval_end=datetime.fromisoformat(h["end"].replace("Z","+00:00")),authority=a))
 print(json.dumps({"status":"PASS","values":out,"versions":versions},allow_nan=False))
except Exception as e:
 print(json.dumps({"status":"NATIVE_CALCULATION_FAILED","interval_end":h["end"] if "h" in locals() else None,"error_type":type(e).__name__,"error":str(e)[:500]}))
 sys.exit(3)
`;

function run(exe,args,input,timeout=30000,extra={}){
 return spawnSync(exe,args,{cwd:work,env:{...safeEnv,...extra},encoding:'utf8',input,windowsHide:true,timeout,maxBuffer:8*1024*1024});
}
function discoverNativePython(parent){
 const historic=['0a48f858d90e58da','eab73223be9338f1','ef1315711e57370d'].map(n=>path.join(parent,'venvs',n,'Scripts','python.exe'));
 historic.push(path.join(parent,'capture-venvs','3d9184e2e5e33cb1','Scripts','python.exe'));
 const found=[],roots=[];
 for(const family of ['venvs','capture-venvs']){
  const root=path.join(parent,family);
  if(!fs.existsSync(root)){roots.push({root,status:'MISSING'});continue;}
  try{
   const dirs=fs.readdirSync(root,{withFileTypes:true}).filter(d=>d.isDirectory()&&/^[a-f0-9]{16}$/i.test(d.name));
   roots.push({root,status:'READ',directories:dirs.length});
   for(const d of dirs){
    const dir=path.join(root,d.name),exe=path.join(dir,'Scripts','python.exe');
    if(!fs.existsSync(exe)||!fs.existsSync(path.join(dir,'pyvenv.cfg')))continue;
    const lib=path.join(dir,'Lib','site-packages');
    const pinned=['refet-0.4.2.dist-info','numpy-1.26.4.dist-info','eccodes-2.47.0.dist-info'].every(x=>fs.existsSync(path.join(lib,x)));
    found.push({exe,pinned,mtime:fs.statSync(dir).mtimeMs});
   }
  }catch(e){roots.push({root,status:'READ_FAILED',code:e?.code??'UNKNOWN'});}
 }
 found.sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.mtime-a.mtime||a.exe.localeCompare(b.exe));
 const candidates=[...new Set([...historic.filter(x=>fs.existsSync(x)),...found.map(x=>x.exe)])];
 return {roots,historic_missing:historic.filter(x=>!fs.existsSync(x)),candidates:candidates.slice(0,24),candidate_count:candidates.length,search_limit:24};
}
function et0FromNative(hours,report){
 const parent=path.join(home,'.geox','qualification');
 const inventory=discoverNativePython(parent);
 report.asce_python={...inventory,attempts:[]};
 const nativeDir=path.join(work,'apps/server/src/external_evidence/provider/python');
 const core=path.join(nativeDir,'mcft_cap09_gfs_scientific_core_v1.py');
 need(fs.existsSync(core),'COOK_NATIVE_ASCE_CORE_MISSING');
 console.log('ASCE_EXISTING_PYTHON_CANDIDATES='+inventory.candidate_count);
 if(!inventory.candidates.length)throw Error('COOK_NATIVE_ASCE_PYTHON_NOT_FOUND');
 for(const exe of inventory.candidates){
  const result=run(exe,['-B','-c',py,nativeDir],JSON.stringify(hours),30000,{PYTHONNOUSERSITE:'1',PYTHONUTF8:'1'});
  let reply=null;
  try{reply=JSON.parse(result.stdout.trim().split(/\r?\n/).at(-1))}catch{}
  const attempt={python:exe,exit_code:result.status,signal:result.signal,spawn_error:result.error?.code??null,status:reply?.status??'PYTHON_PROCESS_OR_OUTPUT_FAILED'};
  if(reply?.versions)attempt.versions=reply.versions;
  if(reply?.error_type)attempt.error_type=reply.error_type;
  if(reply?.error)attempt.error=String(reply.error).slice(0,500);
  if(reply?.interval_end)attempt.interval_end=reply.interval_end;
  if(result.stderr)attempt.stderr_tail=result.stderr.trim().slice(-800);
  report.asce_python.attempts.push(attempt);
  if(!result.error&&result.status===0&&reply?.status==='PASS'&&Array.isArray(reply.values)&&reply.values.length===hours.length&&reply.values.every(Number.isFinite)){
   console.log('ASCE_EXISTING_PYTHON_REUSED=PASS');
   return {values:reply.values,python:exe,core_sha256:sha(fs.readFileSync(core)),versions:reply.versions};
  }
  console.log('ASCE_ATTEMPT='+JSON.stringify({python:exe,status:attempt.status,exit_code:attempt.exit_code,spawn_error:attempt.spawn_error,error_type:attempt.error_type,error:attempt.error,versions:attempt.versions}));
  if(reply?.status==='NATIVE_CALCULATION_FAILED')throw Error('COOK_NATIVE_ASCE_CALCULATION_FAILED');
  if(reply?.status==='PASS')throw Error('COOK_NATIVE_ASCE_RESULT_INVALID');
 }
 throw Error('COOK_NATIVE_ASCE_EXISTING_DEPENDENCIES_UNAVAILABLE');
}
async function selftest(){
 const m=await nativeModules(),end=Date.parse('2026-12-04T08:00:00.000Z');
 const values={TAVG:5,RHUM:80,SRADV:0,WSPDV:1,PRCP:0.1};
 const fixture=[end-hour,end].flatMap(t=>Object.entries(required).map(([element_code,unit])=>({observed_at:iso(t),element_code,unit,ordinal:1,depth_mm:null,value:values[element_code],fact_id:'raw_sample:fixture-'+element_code+'-'+t,source_sha256:'sha256:'+'a'.repeat(64)})));
 const hours=hoursFrom(fixture);assert.equal(hours.length,2);
 assert.throws(()=>hoursFrom([...fixture,fixture[0]]),/DUPLICATE_CHANNEL/);
 const result=replay(m,hours,[-0.01,0.1]);assert.equal(result.hours,2);assert.equal(result.initial_storage_mm,'117.300000');assert.equal(result.traces[0].forcing.evaporative_loss_et0_mm,'0.000000');
 assert.equal(result.final_state.mass_balance_trace.mass_balance_error_mm,'0.000000');
 console.log('PASS_COOK_NATIVE_HISTORICAL_STATE_FIXTURE_ONLY / NO_DATABASE_OR_FORECAST');
}
async function localRun(){
 need(process.platform==='win32'&&process.argv.length===2,'COOK_NATIVE_WINDOWS_LOCAL_ONLY');
 const reportRoot=path.join(home,'GEOX-E2E01-LOCAL','cook-native-state-'+new Date().toISOString().replace(/[^0-9TZ]/g,'')+'-'+randomUUID().slice(0,8));
 fs.mkdirSync(reportRoot);const receipt=path.join(reportRoot,'READBACK.json');
 const report={schema:'geox.r1.cook-native-historical-state-readback.v1',test_only:true,production:'HOLD',status:'HOLD',source_subject:base,adapter_sha256:sha(fs.readFileSync(process.argv[1])),db_mutation:false,provider_requests:0,service_restart:false,forecast:{status:'HOLD_REAL_72H_FORCING_NOT_ESTABLISHED'},native_database_persistence:'NOT_EXECUTED_PAIRED_STATE_FORECAST_REQUIRED',manager_twin_read:'NOT_EXECUTED'};
 let pool,client;
 try{
  const git=(...args)=>{const x=run('git',['-C',work,...args]);need(!x.error&&x.status===0,'COOK_NATIVE_GIT_READBACK');return x.stdout.trim()};
  need(git('rev-parse','HEAD')===base&&!git('status','--porcelain','--untracked-files=no'),'COOK_NATIVE_BASE_SOURCE_REQUIRED');
  const d=read(path.join(local,'deployment.json')),prev=read(path.join(home,'GEOX-E2E01-LOCAL','cook-r1-run-20261205T122107688Z-dfed8750','READBACK.json'));
  need(d.subject===base&&d.pg_id==='46af2e6fdd7be1a1b09ce641a7b311f99fb93c1b6ea201bd08edcc23d34d6179'&&prev.status==='PASS_LOCAL_SERVICES_READY / OWNER_LOGIN_REQUIRED','COOK_NATIVE_EXISTING_DEPLOYMENT_REQUIRED');
  const pg=run('docker',['inspect','--format','{{.Id}} {{.State.Status}}','geox-product-e2e01-postgres']);need(pg.status===0&&pg.stdout.trim()===d.pg_id+' running','COOK_NATIVE_EXISTING_PG_REQUIRED');
  const port=run('docker',['port',d.pg_id,'5432/tcp']);need(port.status===0&&port.stdout.trim()==='127.0.0.1:15435','COOK_NATIVE_EXISTING_PG_PORT');
  const sec=run('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop';$s=(Get-Content -Raw -LiteralPath $env:COOK_LOCAL_DPAPI).Trim()|ConvertTo-SecureString;$c=New-Object System.Management.Automation.PSCredential('local',$s);[Console]::Write($c.GetNetworkCredential().Password)"],undefined,30000,{COOK_LOCAL_DPAPI:path.join(local,'credentials.dpapi')});
  need(sec.status===0,'COOK_NATIVE_EXISTING_DPAPI_REQUIRED');const reader=JSON.parse(sec.stdout).reader;
  need(/^[a-f0-9]{64}$/.test(reader),'COOK_NATIVE_READER_FORMAT');
  const require=createRequire(path.join(work,'scripts/product/e2e01/manager-observe-local.mjs')),{Pool}=require('pg');
  pool=new Pool({host:'127.0.0.1',port:15435,database:'geox_cook_product_test',user:'geox_cook_test_reader',password:reader,max:1,connectionTimeoutMillis:5000,options:'-c default_transaction_read_only=on -c statement_timeout=15000'});
  client=await pool.connect();await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const identity=(await client.query("SELECT current_database() db,current_user::text role,session_user::text login,current_setting('transaction_read_only') ro,NOT has_table_privilege(current_user,'public.facts','INSERT,UPDATE,DELETE,TRUNCATE') safe")).rows[0];
  need(identity.db==='geox_cook_product_test'&&identity.role==='geox_cook_test_reader'&&identity.login===identity.role&&identity.ro==='on'&&identity.safe,'COOK_NATIVE_READER_IDENTITY');
  const m=await nativeModules(),{readAwdbStationWeatherTestV1}=await load('services/awdb_station_observation_store_v1.ts');
  const weather=await readAwdbStationWeatherTestV1(client,async()=>({status:'UNAVAILABLE'}));
  const hours=hoursFrom(weather.observations), points=hours.flatMap(h=>Object.values(h.channels));
  const facts=(await client.query('SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE fact_id=ANY($1::text[])',[points.map(p=>p.fact_id)])).rows;
  const byId=new Map(facts.map(f=>[f.fact_id,f]));
  need(facts.length===points.length&&points.every(p=>{const f=byId.get(p.fact_id),r=f?.record_json;return f?.source==='import'&&new Date(f.occurred_at).toISOString()===p.observed_at&&r?.type==='raw_sample_v1'&&r.payload?.value===p.source_value&&r.payload?.unit===p.source_unit&&r.payload?.metric==='external_station_'+p.element_code.toLowerCase()&&['tenant_id','project_id','group_id','field_id'].every(k=>r.entity?.[k]===m.scope[k]);}),'COOK_NATIVE_WEATHER_FACT_READBACK');
  const keys=['tenant_id','project_id','group_id','field_id','season_id','zone_id'];
  const soil=(await client.query("SELECT DISTINCT ON (record_json#>>'{payload,binding_id}') fact_id,record_json->'payload' p FROM public.facts WHERE source='mcft_cap09_external_formal_evidence_v1' AND record_json#>>'{payload,dataset_id}'='usda_awdb_scan_2198_hourly_v1' AND "+keys.map((k,i)=>"record_json#>>'{payload,"+k+"}'=$"+(i+1)).join(' AND ')+" AND (record_json#>>'{payload,role_time,observed_at}')::timestamptz<=$7::timestamptz ORDER BY record_json#>>'{payload,binding_id}',(record_json#>>'{payload,role_time,observed_at}')::timestamptz DESC,fact_id",[...keys.map(k=>m.scope[k]),hours.at(-1).end])).rows;
  need(soil.length===5&&soil.every(x=>m.isCookAwdbTestObservationV1(x.p)),'COOK_NATIVE_FIVE_DEPTH_FACTS_REQUIRED');
  report.inputs={database:identity,read_at:new Date().toISOString(),station:weather.station,weather_observation_count:weather.observations.length,latest_reported_at:weather.latest_observed_at,selected_hours:hours.length,first_interval_start:hours[0].start,last_interval_end:hours.at(-1).end,source_hashes:[...new Set(points.map(p=>p.source_sha256))],soil_context:soil.map(x=>({fact_id:x.fact_id,record_hash:m.hash(x.p),observed_at:x.p.role_time.observed_at,depth_mm:x.p.canonical_payload.measurement_depth_mm,value_fraction:x.p.canonical_payload.value,quality:x.p.quality,available_at:x.p.available_to_runtime_at??null,disposition:'CONTEXT_ONLY_NOT_ASSIMILATED'}))};
  await client.query('COMMIT');client.release();client=null;await pool.end();pool=null;
  const et=et0FromNative(hours,report),result=replay(m,hours,et.values);
  const statePath=path.join(reportRoot,'NATIVE-STATE-REPLAY.json');
  fs.writeFileSync(statePath,JSON.stringify({test_only:true,production_eligible:false,operational_prediction_authorized:false,retrospective_not_live:true,source_subject:base,inputs:report.inputs,et0_engine:{python:et.python,core_sha256:et.core_sha256,versions:et.versions},result,limitations:['REPORTED_SSURGO_PRIOR_NOT_RAW_SURVEY_RECEIPT_VERIFIED','SENSITIVITY_ASSUMPTIONS_NOT_CURRENT_CROP_OR_FIELD_CALIBRATION','STATION_HOURLY_END_LABEL_RADIATION_MEAN_AND_2M_EQUIVALENT_WIND_ASSUMED','NEGATIVE_ASCE_ET0_FLOORED_ONLY_FOR_EVAPORATIVE_LOSS','NO_IRRIGATION_SCENARIO_NOT_EXECUTED_IRRIGATION_EVIDENCE','RETROSPECTIVE_CURRENTLY_AVAILABLE_INPUT_NOT_HISTORICAL_AS_OF','NO_POINT_TO_ROOT_ZONE_MAPPING','NO_ACTION_AUTHORITY']},null,2)+'\n',{flag:'wx'});
  report.state={status:'NATIVE_CAP02_RETROSPECTIVE_TEST_ONLY',logical_time:result.final_state.logical_time,state_ref:result.final_state.state_ref,initial_storage_mm:result.initial_storage_mm,storage_mm:result.final_state.published_state.root_zone_storage_mm.mean,depletion_mm:result.final_state.published_state.depletion_from_field_capacity_mm,available_water_fraction:result.final_state.published_state.available_water_fraction,zero_mass_balance_error:result.traces.every(t=>t.state.mass_balance_trace.mass_balance_error_mm==='0.000000'),hours:result.hours,negative_et0_loss_floor_count:et.values.filter(x=>x<0).length,artifact:statePath,sha256:sha(fs.readFileSync(statePath))};
  report.assimilation={status:'NOT_APPLIED',reason:'POINT_TO_ROOT_ZONE_MAPPING_AND_SCIENTIFIC_QUALITY_NOT_ESTABLISHED'};
  report.status='PASS_NATIVE_CAP02_RETROSPECTIVE_TEST_ONLY / FORECAST_AND_DATABASE_STATE_HOLD';
 }catch(e){report.error=typeof e?.message==='string'&&/^[A-Z][A-Z0-9_]+$/.test(e.message)?e.message:'COOK_NATIVE_LOCAL_CALCULATION_FAILED';process.exitCode=1}
 finally{if(client){await client.query('ROLLBACK').catch(()=>{});client.release()}if(pool)await pool.end().catch(()=>{});fs.writeFileSync(receipt,JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(report.status);if(report.state)console.log(JSON.stringify(report.state));if(report.error)console.log(report.error);console.log('READBACK='+receipt)}
}
if(process.argv[2]==='--selftest'&&process.argv.length===3)await selftest();else await localRun();
