// Cook TEST_ONLY forecast composition; explicit bounded continuation append only,
// no manager privilege or production promotion. Reuses a verified local CAP02
// result and the original GFS byte provider, GRIB decoder, ASCE and CAP04.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash,randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
import assert from 'node:assert/strict';

const work=process.cwd(),home=os.homedir(),H=3600000,base='a962c5ab18f30094ea59d6bebe8caaa05dc690f5';
const oldRun=path.join(home,'GEOX-E2E01-LOCAL','cook-native-state-20261205T130854134Z-d1e49618');
const replaySha='sha256:8ae7148eda54c98143ac6d707998c1abb1edc67e533d6d541c5fde2c5d9729a4';
const oldRef='test:sha256:62002d4bab79e5e69e7124a5edf5beb55b3ae5fca373804d488eb64ee36ea3e7';
const station={latitude:46.78373,longitude:-117.08008,elevation_m:786.384,grid_latitude:46.75,grid_longitude_native:283};
const need=(x,c)=>{if(!x)throw Error(c)};
const iso=t=>new Date(t).toISOString(),sha=b=>'sha256:'+createHash('sha256').update(b).digest('hex');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
const write=(f,o)=>fs.writeFileSync(f,JSON.stringify(o,null,2)+'\n',{flag:'wx'});
const load=p=>import(pathToFileURL(path.join(work,'apps/server/src',p)).href);
const fixed=x=>{need(Number.isFinite(x)&&x>=0,'COOK_FORECAST_NONNEGATIVE_INPUT');return x.toFixed(6)};
function gridUrl(original){
 const u=new URL(original);
 need(u.origin==='https://nomads.ncep.noaa.gov'&&u.pathname==='/cgi-bin/filter_gfs_0p25.pl','COOK_GFS_FILTER_URL');
 for(const [k,v] of Object.entries({leftlon:'282.99',rightlon:'283.01',toplat:'46.76',bottomlat:'46.74'})) {
  need(u.searchParams.has(k),'COOK_GFS_FILTER_REGION_REQUIRED');u.searchParams.set(k,v);
 }
 return u.href;
}
function horizon(old,now){
 const age=Math.ceil((now-old)/H);
 need(Number.isInteger(old/H)&&age>=0&&age<=20,'COOK_FORECAST_SAVED_STATE_TOO_OLD_FOR_BOUNDED_BRIDGE');
 return 72+age+4;
}
async function modules(){
 const [{semanticHashV1:hash},{validateCustomerScalarRuntimeConfigV1:validate},{readCustomerScalarStateV1:readState},{executeCustomerHourlyWaterBalanceV1:balance},{executeCustomerPure72hForecastV1:forecast},{COOK_AWDB_TEST_SCOPE_V1:scope}]=await Promise.all([
 load('domain/twin_runtime/canonical_identity_v1.ts'),load('domain/twin_runtime/customer_scalar_runtime_config_v1.ts'),load('domain/soil_water/customer_scalar_assimilation_v1.ts'),load('domain/soil_water/hourly_water_balance_v1.ts'),load('domain/twin_runtime/pure_72h_forecast_math_v1.ts'),load('domain/twin_runtime/cook_awdb_test_station_binding_v1.ts')]);
 return {hash,validate,readState,balance,forecast,scope};
}
function compute(m,replay,series,source,availableAt){
 const old=replay.result.final_state,original=replay.result.config;
 const oldConfig=m.validate(original),prior=m.readState(old,oldConfig.config_hash);
 need(old.state_ref===oldRef&&prior.logical_time==='2026-12-05T08:00:00.000Z'&&prior.storage_mm==='117.753065'&&Object.entries(m.scope).every(([k,v])=>original.scope[k]===v),'COOK_FORECAST_EXACT_SAVED_STATE');
 const anchor=iso(Math.ceil(Date.parse(availableAt)/H)*H);
 need(anchor>prior.logical_time&&anchor>=availableAt,'COOK_FORECAST_REFERENCE_TIME');
 const bridge=(Date.parse(anchor)-Date.parse(prior.logical_time))/H;
 need(Number.isInteger(bridge)&&bridge>=1&&bridge<=24&&series.length>=bridge+72,'COOK_FORECAST_SOURCE_WINDOW_INCOMPLETE');
 const config={...structuredClone(original),effective_until:iso(Date.parse(anchor)+72*H)};
 const checked=m.validate(config);
 need(m.hash(checked.math_config)===m.hash(oldConfig.math_config),'COOK_FORECAST_PARAMETER_CHANGE_DENIED');
 const carry={kind:'TEST_ONLY_CONFIG_WINDOW_EXTENSION_EXACT_STORAGE_TRANSFER',old_state_ref:old.state_ref,old_config_hash:oldConfig.config_hash,new_config_hash:checked.config_hash,storage_mm:prior.storage_mm,storage_variance_mm2:prior.storage_variance_mm2,source_replay_sha256:replaySha};
 let previous={config_hash:checked.config_hash,logical_time:prior.logical_time,state_ref:'test:'+m.hash(carry),storage_mm:prior.storage_mm,storage_variance_mm2:prior.storage_variance_mm2};
 const forcingRef=(row,kind)=>'test:'+m.hash({source_manifest_sha256:source.manifest_sha256,decoded_series_sha256:source.series_sha256,kind,row});
 const values=series.slice(0,bridge+72).map((row,i)=>{
  need(row.end===iso(Date.parse(prior.logical_time)+(i+1)*H)&&Number.isFinite(row.et0_signed_mm)&&Number.isFinite(row.precip_mm)&&row.precip_mm>=0,'COOK_FORECAST_SERIES_GAP_OR_VALUE');
  return {...row,precip_mm:fixed(row.precip_mm),et0_loss_mm:fixed(Math.max(0,row.et0_signed_mm)),weather_ref:forcingRef(row,'GFS_PRECIPITATION'),et0_ref:forcingRef(row,'NATIVE_ASCE_ET0_EVAPORATIVE_LOSS')};
 });
 const bridgeStates=[];
 for(const row of values.slice(0,bridge)){
  const state=m.balance({customer_config:config,previous,interval_start_exclusive:previous.logical_time,interval_end_inclusive:row.end,gross_rainfall_mm_decimal:row.precip_mm,historical_et0_mm_decimal:row.et0_loss_mm,crop_stage_code:config.crop_stage_code,kc_decimal:config.kc_decimal,rainfall_source_ref:row.weather_ref,et0_source_ref:row.et0_ref,irrigation_zero_source_ref:'test:cook-rainfed-zero-irrigation-scenario-not-executed-irrigation-fact'});
  need(state.mass_balance_trace.mass_balance_error_mm==='0.000000','COOK_FORECAST_BRIDGE_MASS_BALANCE');
  const s=m.readState(state,checked.config_hash);
  bridgeStates.push({state,forcing:row});
  previous={config_hash:checked.config_hash,logical_time:s.logical_time,state_ref:s.state_ref,storage_mm:s.storage_mm,storage_variance_mm2:s.storage_variance_mm2};
 }
 const state=bridgeStates.at(-1).state;
 const forcing=values.slice(bridge).map((row,i)=>({horizon_hour:i+1,interval_start:iso(Date.parse(row.end)-H),interval_end:row.end,target_time:row.end,precipitation_assumption_mm:row.precip_mm,et0_assumption_mm:row.et0_loss_mm,crop_stage_code:config.crop_stage_code,kc:config.kc_decimal,weather_source_ref:row.weather_ref,et0_source_ref:row.et0_ref,issued_at:iso(Date.parse(source.cycle)),available_at:availableAt}));
 const forecast=m.forecast({customer_config:config,source:state,forcing});
 need(forecast.points.length===72&&forecast.points.every((p,i)=>p.horizon_hour===i+1&&p.mass_balance_error_mm==='0.000000'),'COOK_FORECAST_MASS_BALANCE');
 return {carry,config,config_hash:checked.config_hash,bridge_hours:bridge,bridge_states:bridgeStates,state,forecast,model_reference_time:anchor,source_available_at:availableAt,reference_time_semantics:'MODEL_PROJECTED_NEXT_UTC_HOUR_NOT_OBSERVED_CURRENT_STATE',assimilation:'NOT_APPLIED_POINT_SUPPORT_NOT_ROOT_ZONE'};
}
const pythonCode=String.raw`import sys,json,math,hashlib
from datetime import datetime,timezone,timedelta
from pathlib import Path
from importlib.metadata import version
assert {k:version(k) for k in ("refet","numpy","eccodes")}=={"refet":"0.4.2","numpy":"1.26.4","eccodes":"2.47.0"}
sys.path.insert(0,sys.argv[1])
import mcft_cap09_gfs_scientific_core_v1 as c
from eccodes import codes_new_from_message,codes_grib_find_nearest,codes_release
root=Path(sys.argv[2])
manifest=json.loads((root/"SOURCE-MANIFEST.json").read_text(encoding="utf-8"))
def dt(s): return datetime.fromisoformat(s.replace("Z","+00:00"))
def raw(name):
 entry=manifest["members"][name]
 b=(root/name).read_bytes()
 assert "sha256:"+hashlib.sha256(b).hexdigest()==entry["sha256"] and len(b)==entry["bytes"],"COOK_GFS_RAW_BYTES_MISMATCH"
 return b
cycle=dt(manifest["cycle"]); target=dt(manifest["saved_state_time"])
support=manifest["support_lead"]; end=manifest["lead_end"]
first=raw("sflux-%03d.grib2"%support)
gid=codes_new_from_message(first)
try:
 n=codes_grib_find_nearest(gid,46.78373,-117.08008)[0]
 idx,lat,lon=int(n.index),float(n.lat),((float(n.lon)%360)+540)%360-180
finally: codes_release(gid)
assert abs(lat-46.78373)<0.25 and abs(lon+117.08008)<0.25,"COOK_GFS_SOLAR_NODE_TOO_DISTANT"
a=c.GfsScientificAuthorityV1(point_count=end-support,max_lead=120,pgrb2_grid_latitude=46.75,pgrb2_grid_longitude_native=283.0,wind_10m_to_2m_factor=0.747951075,station_elevation_m=786.384,station_latitude=46.78373,station_longitude=-117.08008,solar_native_index=idx,solar_native_latitude=lat,solar_native_longitude_signed=lon)
weather={};solar={}
for lead in range(support,end+1):
 weather[lead]=c.decode_pgrb2_v1(raw("pgrb2-%03d.grib2"%lead),cycle,lead,a)
 solar[lead]=c.decode_sflux_v1(raw("sflux-%03d.grib2"%lead),cycle,lead,a)
series=c.assemble_72h_scientific_series_v1(by_lead=weather,sflux=solar,cycle=cycle,target=target,authority=a,normalize_et0_decimals=12)
w=series["weather"];et=dict(series["future_et0"]);sun=dict(series["solar"])
temp=dict(w["temperature_c"]);rh=dict(w["rh_percent"]);wind=dict(w["wind_2m"]);rain=dict(w["precip_mm"])
rows=[{"end":t.isoformat(timespec="milliseconds").replace("+00:00","Z"),"temperature_c":temp[t],"rh_pct":rh[t],"wind_2m_m_s":wind[t],"solar_mj_m2":sun[t],"precip_mm":rain[t],"et0_signed_mm":et[t]} for t in series["expected"]]
print(json.dumps({"rows":rows,"solar_node":{"index":idx,"latitude":lat,"longitude":lon},"apcp_duplicate_collapses":series["apcp_semantic_duplicate_collapse_count"]},allow_nan=False))
`;
async function capture(root,old,pointCount,report,minimumCycle=null){
 const {ControlledHttpsByteClientV1}=await load('external_evidence/provider/https_external_evidence_transport_v1.ts');
 const g=await load('external_evidence/provider/gfs_nomads_live_provider_v1.ts');
 // Redirect ONLY the filter region through the existing provider's controlled
 // client. Its actual locator is retained; KBS configuration is not mutated.
 class CookByteClient extends ControlledHttpsByteClientV1 {
  async requestBytes(req){
   if(new URL(req.locator).pathname==='/cgi-bin/filter_gfs_0p25.pl')return super.requestBytes({...req,locator:gridUrl(req.locator)});
   return super.requestBytes(req);
  }
 }
 const client=new CookByteClient({user_agent:'GEOX-Cook-TEST_ONLY/1',max_raw_bytes:20000000,timeout_ms:90000});
 const provider=new g.GfsNomadsLiveProviderV1({byte_client:client});
 const cutoff=iso(Math.floor(Date.now()/H)*H),members={},rejections=[];
 let total=0;
 function retain(name,raw){
  need(!Object.hasOwn(members,name)&&/^[a-z0-9.-]+$/.test(name),'COOK_GFS_MEMBER_NAME');
  const b=Buffer.from(raw.response.bytes);
  need(sha(b)===raw.sha256&&b.length>0,'COOK_GFS_RAW_DIGEST');
  total+=b.length;need(total<=1500000000,'COOK_GFS_CAPTURE_BYTE_LIMIT');
  fs.writeFileSync(path.join(root,name),b,{flag:'wx'});
  members[name]={sha256:raw.sha256,bytes:b.length,locator:raw.response.final_locator,retrieved_at:raw.response.retrieved_at,last_modified:raw.response.response_headers['last-modified']??null,kind:raw.kind};
  fs.appendFileSync(path.join(root,'CAPTURE-RECEIPTS.ndjson'),JSON.stringify({name,...members[name]})+'\n');
  return b;
 }
 let selected=null;
 for(const cycle of g.candidateGfsCyclesV1(old)){
  if(minimumCycle&&cycle<minimumCycle)continue;
  const support=(Date.parse(old)-Date.parse(cycle))/H,leadEnd=support+pointCount;
  if(!Number.isInteger(support)||support<0||leadEnd>120)continue;
  const name='directory-'+cycle.replace(/[^0-9]/g,'')+'.html';
  try{
   const b=retain(name,await provider.fetchDirectoryRaw(cycle)),inventory=g.parseGfsDirectoryInventoryV1(b);
   for(let lead=support;lead<=leadEnd;lead++)for(const file of [...g.gfsPgrb2NamesV1(cycle,lead),...g.gfsSfluxNamesV1(cycle,lead)]){
    const rows=inventory.get(file)??[];
    need(rows.length===1&&rows[0].size_bytes>0&&Date.parse(rows[0].availability_upper_bound)<=Date.parse(cutoff),'COOK_GFS_COMPLETE_SINGLE_CYCLE_REQUIRED');
   }
   selected={cycle:iso(Date.parse(cycle)),support_lead:support,lead_end:leadEnd,directory:name};break;
  }catch(e){rejections.push({cycle,reason:String(e.message).slice(0,240)});}
 }
 report.cycle_rejections=rejections;
 need(selected,'COOK_GFS_COMPLETE_CYCLE_UNAVAILABLE');
 report.selected_cycle=selected;
 console.log('COOK_GFS_CYCLE='+JSON.stringify(selected));
 for(let lead=selected.support_lead;lead<=selected.lead_end;lead++){
  const f=String(lead).padStart(3,'0'),c=selected.cycle;
  retain('pgrb2-'+f+'.grib2',await provider.fetchPgrb2FilteredRaw(c,lead));
  const idx=retain('sflux-'+f+'.idx',await provider.fetchSfluxIndexRaw(c,lead,cutoff));
  retain('sflux-'+f+'.grib2',await provider.fetchSfluxMessageRaw(c,lead,cutoff,g.parseGfsSfluxIndexV1(idx,lead)));
  console.log('COOK_GFS_LEAD_RETAINED='+f+' / '+selected.lead_end);
 }
 const manifest={schema:'geox.cook-gfs-source-capture.v1',test_only:true,provider:'NOAA_NCEP_GFS_NOMADS',station,saved_state_time:old,cutoff_for_source_publication:cutoff,...selected,capture_finished_at:new Date().toISOString(),members,raw_bytes:total,production_authority:false};
 write(path.join(root,'SOURCE-MANIFEST.json'),manifest);return manifest;
}

async function readExistingPersistenceBoundary(operation=null,role='reader'){
 need(role==='reader'||(role==='writer'&&operation&&process.env.GEOX_COOK_TEST_ONLY==='YES'&&process.env.MCFT_I1_TEST_ONLY==='1'),'COOK_CONTINUATION_ROLE_DENIED');
 const local=path.join(home,'GEOX-E2E01-LOCAL','cook-r1-local'),d=read(path.join(local,'deployment.json'));
 need(d.subject===base&&d.pg_id==='46af2e6fdd7be1a1b09ce641a7b311f99fb93c1b6ea201bd08edcc23d34d6179','COOK_FORECAST_EXISTING_DB_BINDING');
 const port=spawnSync('docker',['port',d.pg_id,'5432/tcp'],{encoding:'utf8',windowsHide:true,timeout:15000});
 need(port.status===0&&port.stdout.trim()==='127.0.0.1:15435','COOK_FORECAST_DB_PORT');
 const sec=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop';$s=(Get-Content -Raw -LiteralPath $env:COOK_LOCAL_DPAPI).Trim()|ConvertTo-SecureString;$c=New-Object System.Management.Automation.PSCredential('local',$s);[Console]::Write($c.GetNetworkCredential().Password)"],{encoding:'utf8',windowsHide:true,timeout:30000,env:{...process.env,COOK_LOCAL_DPAPI:path.join(local,'credentials.dpapi')}});
 need(sec.status===0,'COOK_FORECAST_EXISTING_DPAPI');
 const password=JSON.parse(sec.stdout)[role];
 need(/^[a-f0-9]{64}$/.test(password),'COOK_FORECAST_READER_FORMAT');
 const require=createRequire(path.join(work,'scripts/product/e2e01/manager-observe-local.mjs')),{Pool}=require('pg');
 const pool=new Pool({host:'127.0.0.1',port:15435,database:'geox_cook_product_test',user:'geox_cook_test_'+role,password,max:1,connectionTimeoutMillis:5000,options:'-c default_transaction_read_only='+(role==='reader'?'on':'off')+' -c statement_timeout=15000'});
 try{
  const id=(await pool.query("SELECT current_database() db,session_user::text login,current_user::text role,current_setting('transaction_read_only') ro")).rows[0];
  need(id.db==='geox_cook_product_test'&&id.login==='geox_cook_test_'+role&&id.role===id.login&&id.ro===(role==='reader'?'on':'off'),'COOK_FORECAST_EXISTING_READER_REQUIRED');
  if(operation)return await operation(pool);
  const tables=(await pool.query("SELECT to_regclass('public.twin_fact_visibility_epoch_v1')::text epoch,to_regclass('public.twin_fact_visibility_index_v1')::text visibility_index,to_regclass('public.geox_schema_migration_ledger_v1')::text ledger,to_regprocedure('public.digest(bytea,text)')::text digest")).rows[0];
  const roles=(await pool.query("SELECT rolname,rolcanlogin,rolsuper,rolinherit FROM pg_roles WHERE rolname IN ('geox_mcft_migration_owner_v1','geox_mcft_migrator_v1','geox_runtime_v1','geox_cook_test_writer','geox_cook_test_reader') ORDER BY rolname")).rows;
  const acl=(await pool.query("SELECT has_table_privilege('geox_cook_test_writer','public.facts','INSERT') writer_insert,has_table_privilege('geox_cook_test_writer','public.facts','UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES') writer_extra,has_table_privilege('geox_cook_test_reader','public.facts','INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES') reader_extra")).rows[0];
  let visibility=null;
  if(tables.epoch&&tables.visibility_index&&tables.ledger){
   visibility=(await pool.query("SELECT (SELECT count(*)::int FROM public.twin_fact_visibility_epoch_v1 WHERE status='ACTIVE') active_epochs,(SELECT count(*)::int FROM public.facts) facts,(SELECT count(*)::int FROM public.facts f WHERE NOT EXISTS(SELECT 1 FROM public.twin_fact_visibility_index_v1 v JOIN public.twin_fact_visibility_epoch_v1 e ON e.visibility_epoch_id=v.visibility_epoch_id WHERE e.status='ACTIVE' AND v.fact_id=f.fact_id)) missing")).rows[0];
  }
  return {identity:id,tables,roles,acl,visibility,db_mutation:false};
 }finally{await pool.end()}
}

async function main(){
 need(process.platform==='win32'&&process.argv.length===2,'COOK_FORECAST_WINDOWS_LOCAL_ONLY');
 const root=path.join('D:\\gptdown','GEOX-Cook-GFS-'+new Date().toISOString().replace(/[^0-9TZ]/g,'')+'-'+randomUUID().slice(0,8));
 fs.mkdirSync(root);
 const report={schema:'geox.cook-native-forecast-local-readback.v1',test_only:true,production:'HOLD',status:'HOLD',db_mutation:false,services_restarted:false,saved_state_ref:oldRef,saved_replay_sha256:replaySha};
 try{
  const git=(...args)=>{const x=spawnSync('git',['-C',work,...args],{encoding:'utf8',windowsHide:true});need(x.status===0,'COOK_FORECAST_GIT');return x.stdout.trim()};
  need(git('rev-parse','HEAD')===base&&!git('status','--porcelain','--untracked-files=no'),'COOK_FORECAST_ORIGINAL_WORKTREE_REQUIRED');
  const bytes=fs.readFileSync(path.join(oldRun,'NATIVE-STATE-REPLAY.json')),receipt=read(path.join(oldRun,'READBACK.json'));
  need(sha(bytes)===replaySha&&receipt.state?.sha256===replaySha&&receipt.state?.state_ref===oldRef&&receipt.status==='PASS_NATIVE_CAP02_RETROSPECTIVE_TEST_ONLY / FORECAST_AND_DATABASE_STATE_HOLD','COOK_FORECAST_SAVED_REPLAY_BYTES');
  const replay=JSON.parse(bytes),m=await modules();
  const old=replay.result.final_state,checked=m.validate(replay.result.config);
  need(replay.source_subject===base&&replay.test_only===true&&old.state_ref===oldRef&&m.readState(old,checked.config_hash).storage_mm==='117.753065','COOK_FORECAST_SAVED_NATIVE_STATE');
  const count=horizon(Date.parse(old.logical_time),Date.now());
  const python=path.join(home,'.geox','qualification','venvs','c001a5ce00000001','Scripts','python.exe'),nativeDir=path.join(work,'apps/server/src/external_evidence/provider/python');
  const check=spawnSync(python,['-I','-B','-c','import sys;sys.path.insert(0,sys.argv[1]);import mcft_cap09_gfs_scientific_core_v1;from importlib.metadata import version;assert (version("refet"),version("numpy"),version("eccodes"))==("0.4.2","1.26.4","2.47.0")',nativeDir],{encoding:'utf8',windowsHide:true,timeout:30000});
  need(check.status===0,'COOK_FORECAST_EXISTING_ASCE_ENV_REQUIRED');
  try{report.persistence_preflight=await readExistingPersistenceBoundary();console.log('COOK_NATIVE_PERSISTENCE_PREFLIGHT='+JSON.stringify(report.persistence_preflight))}catch(e){report.persistence_preflight={status:'HOLD',reason:/^[A-Z0-9_]+$/.test(e?.message??'')?e.message:'COOK_NATIVE_METADATA_READ_UNAVAILABLE'};console.log('COOK_NATIVE_PERSISTENCE_PREFLIGHT='+JSON.stringify(report.persistence_preflight))}
  const manifest=await capture(root,old.logical_time,count,report);
  const decoded=spawnSync(python,['-I','-B','-c',pythonCode,nativeDir,root],{encoding:'utf8',windowsHide:true,timeout:900000,maxBuffer:8*1024*1024});
  if(decoded.status!==0){report.decoder_error=String(decoded.stderr??decoded.error?.message??'UNKNOWN').slice(-2500);throw Error('COOK_GFS_NATIVE_DECODE_FAILED')}
  const series=JSON.parse(decoded.stdout);
  need(Array.isArray(series.rows)&&series.rows.length===count,'COOK_GFS_DECODE_POINT_COUNT');
  const seriesPath=path.join(root,'NATIVE-GFS-FORCING.json');write(seriesPath,series);
  const availableAt=new Date().toISOString();
  const source={cycle:manifest.cycle,manifest_sha256:sha(fs.readFileSync(path.join(root,'SOURCE-MANIFEST.json'))),series_sha256:sha(fs.readFileSync(seriesPath)),actual_local_available_at:availableAt,solar_node:series.solar_node};
  const result=compute(m,replay,series.rows,source,availableAt);
  const out=path.join(root,'NATIVE-STATE-FORECAST.json');
  write(out,{test_only:true,production_eligible:false,formal_eligible:false,actual_computed_at:new Date().toISOString(),source_subject:base,saved_replay_sha256:replaySha,saved_state_ref:oldRef,source,station,result,limitations:['GFS_GRID_MODEL_NOT_FIELD_OBSERVATION','MODEL_BRIDGE_NOT_OBSERVED_STATE','REFERENCE_TIME_ROUNDED_UP_TO_NEXT_UTC_HOUR','NEGATIVE_ET0_LOSS_FLOOR_TEST_ONLY','UNCHANGED_TEST_CROP_AND_HYDRAULIC_PARAMETERS','NO_POINT_ASSIMILATION','NO_ACTION_AUTHORITY']});
  report.status='PASS_NATIVE_GFS_CAP04_TEST_ONLY / DATABASE_AND_MANAGER_HOLD';
  report.result={artifact:out,sha256:sha(fs.readFileSync(out)),computed_at:new Date().toISOString(),source_cycle:source.cycle,source_available_at:availableAt,model_reference_time:result.model_reference_time,bridge_hours:result.bridge_hours,state_ref:result.state.state_ref,storage_mm:result.state.published_state.root_zone_storage_mm.mean,depletion_mm:result.state.published_state.depletion_from_field_capacity_mm,forecast_hash:result.forecast.forecast_hash,forecast_points:72,last_point:result.forecast.points.at(-1),zero_mass_balance_error:true};
 }catch(e){report.error=String(e?.message??e).slice(0,500);process.exitCode=1}
 finally{write(path.join(root,'READBACK.json'),report);console.log(report.status);if(report.result)console.log(JSON.stringify(report.result));if(report.error)console.log(report.error);console.log('READBACK='+path.join(root,'READBACK.json'))}
}
// Explicit read-only preparation: latest CAP07 pair, existing public GFS
// capture and native decoder. No automatic write or process activation.
// Use the existing PostgreSQL advisory-lock mechanism on a separate reader
// session for the bounded local runner. It is not an AWDB lease or a new
// canonical scheduler. The writer's existing transactional CAS remains final.
async function withCookContinuationRunLock(operation){
 return readExistingPersistenceBoundary(async pool=>{
  const client=await pool.connect(),key='cook-native-test-only-runner|test:cook-r1-native-gfs-v1';
  let lost=false,locked=false;
  const onError=()=>{lost=true;};
  client.on('error',onError);
  try{
   const row=(await client.query('SELECT pg_try_advisory_lock(pg_catalog.hashtextextended($1,0)) AS locked',[key])).rows[0];
   need(row?.locked===true,'COOK_CONTINUATION_RUNNER_ALREADY_ACTIVE');
   locked=true;
   const check=async()=>{
    need(!lost,'COOK_CONTINUATION_RUNNER_SESSION_LOST');
    await client.query('SELECT 1');
    need(!lost,'COOK_CONTINUATION_RUNNER_SESSION_LOST');
   };
   return await operation(check);
  }finally{
   if(locked&&!lost)await client.query('SELECT pg_advisory_unlock(pg_catalog.hashtextextended($1,0))',[key]).catch(()=>{lost=true;});
   client.removeListener('error',onError);client.release(lost);
  }
 });
}
function checkUnresolvedPredecessor(pair){
 const parent=path.resolve('D:\\gptdown');
 for(const dir of fs.readdirSync(parent,{withFileTypes:true})){
  if(!dir.isDirectory()||!dir.name.startsWith('GEOX-Cook-Continuation-'))continue;
  const root=path.join(parent,dir.name);
  for(const entry of fs.readdirSync(root,{withFileTypes:true})){
   if(!entry.isFile()||!/^WRITE-INTENT-[a-f0-9]{8}\.json$/.test(entry.name))continue;
   const intent=read(path.join(root,entry.name));
   if(intent.previous_pair?.state_record_ref===pair.state_record_ref&&intent.previous_pair?.state_record_hash===pair.state_record_hash)
    throw Error('COOK_CONTINUATION_UNRESOLVED_PRIOR_WRITE_INTENT:'+path.join(root,entry.name));
  }
 }
}
function assertContinuationSubject(subject){
 need(process.platform==='win32'&&process.env.GEOX_COOK_TEST_ONLY==='YES','COOK_CONTINUATION_EXPLICIT_LOCAL_TEST_ONLY');
 need(/^[a-f0-9]{40}$/.test(subject),'COOK_CONTINUATION_EXACT_SUBJECT_REQUIRED');
 const git=(...args)=>{const x=spawnSync('git',['-C',work,...args],{encoding:'utf8',windowsHide:true});need(x.status===0,'COOK_FORECAST_GIT');return x.stdout.trim()};
 need(git('rev-parse','HEAD')===subject&&!git('status','--porcelain','--untracked-files=no'),'COOK_CONTINUATION_CLEAN_EXACT_WORKTREE_REQUIRED');
}
async function prepareContinuation(subject){
 assertContinuationSubject(subject);
 const root=path.join('D:\\gptdown','GEOX-Cook-Continuation-'+new Date().toISOString().replace(/[^0-9TZ]/g,'')+'-'+randomUUID().slice(0,8));
 fs.mkdirSync(root);
 const report={schema:'geox.cook-native-continuation-preparation.v1',test_only:true,production:'HOLD',subject,status:'HOLD',db_mutation:false,services_restarted:false};
 try{
  const m=await modules();
  const {PostgresFieldTwinSnapshotRepositoryV1}=await load('repositories/field_twin_read_model/postgres_field_twin_snapshot_repository_v1.ts');
  const {readCustomerNativeRuntimeSnapshotV1}=await load('repositories/field_twin_read_model/postgres_customer_native_runtime_read_repository_v1.ts');
  const {COOK_NATIVE_RUNTIME_CHAIN_V1,composeCookNativeContinuationTestOnlyV1}=await load('persistence/twin_runtime/postgres_customer_native_runtime_repository_v1.ts');
  const {resolveCustomerNativeParameterSourcesV1}=await load('runtime/twin_runtime/customer_native_parameter_source_resolver_v1.ts');
  await readExistingPersistenceBoundary(async pool=>{
   const getLatest=()=>new PostgresFieldTwinSnapshotRepositoryV1(pool).withReadOnlyRequestSnapshot(m.scope,async context=>{
    const latest=await readCustomerNativeRuntimeSnapshotV1(context,COOK_NATIVE_RUNTIME_CHAIN_V1);
    const pair={state_record_ref:latest.state_record.object_ref,state_record_hash:latest.state_record.object_hash,forecast_record_ref:latest.forecast_record.object_ref,forecast_record_hash:latest.forecast_record.object_hash};
    const exact=await readCustomerNativeRuntimeSnapshotV1(context,COOK_NATIVE_RUNTIME_CHAIN_V1,pair);
    need(exact.scenario_config,'COOK_CONTINUATION_PERSISTED_CONFIG_REQUIRED');
    return {pair,exact};
   });
   const {pair,exact}=await getLatest(),old=m.readState(exact.state,m.validate(exact.scenario_config).config_hash);
   need(old.state_kind==='PRIOR_DRIVEN_NO_ASSIMILATION','COOK_CONTINUATION_PRIOR_KIND');
   horizon(Date.parse(old.logical_time),Date.now());
   const previousForecast=m.forecast({customer_config:exact.scenario_config,source:exact.state,forcing:exact.forecast.forcing});
   need(m.hash(previousForecast)===m.hash(exact.forecast),'COOK_CONTINUATION_PREVIOUS_FORECAST_HASH');
   checkUnresolvedPredecessor(pair);
   report.previous_pair=pair;report.previous_logical_time=old.logical_time;
   const previewTime=new Date().toISOString();
   const preview=await resolveCustomerNativeParameterSourcesV1({pool,scope:m.scope,logical_time:previewTime,bindings:[]});
   write(path.join(root,'PARAMETER-SOURCE-PREVIEW.json'),{status:'READ_ONLY_PREVIEW_NOT_PERSISTENCE_INPUT',result:preview});
   const python=path.join(home,'.geox','qualification','venvs','c001a5ce00000001','Scripts','python.exe'),nativeDir=path.join(work,'apps/server/src/external_evidence/provider/python');
   const check=spawnSync(python,['-I','-B','-c','import sys;sys.path.insert(0,sys.argv[1]);import mcft_cap09_gfs_scientific_core_v1;from importlib.metadata import version;assert (version("refet"),version("numpy"),version("eccodes"))==("0.4.2","1.26.4","2.47.0")',nativeDir],{encoding:'utf8',windowsHide:true,timeout:30000});
   need(check.status===0,'COOK_FORECAST_EXISTING_ASCE_ENV_REQUIRED');
   const captureStart=iso(Math.floor(Date.now()/H)*H),count=76;
   const minimumCycle=previousForecast.forcing.map(f=>f.issued_at).sort().at(-1);
   report.capture_window_start=captureStart;
   const manifest=await capture(root,captureStart,count,report,minimumCycle);
   const decoded=spawnSync(python,['-I','-B','-c',pythonCode,nativeDir,root],{encoding:'utf8',windowsHide:true,timeout:900000,maxBuffer:8*1024*1024});
   if(decoded.status!==0){report.decoder_error=String(decoded.stderr??decoded.error?.message??'UNKNOWN').slice(-2500);throw Error('COOK_GFS_NATIVE_DECODE_FAILED')}
   const series=JSON.parse(decoded.stdout);
   need(Array.isArray(series.rows)&&series.rows.length===count,'COOK_GFS_DECODE_POINT_COUNT');
   const seriesPath=path.join(root,'NATIVE-GFS-FORCING.json');write(seriesPath,series);
   const availableAt=new Date().toISOString(),logicalTime=iso(Math.ceil(Date.parse(availableAt)/H)*H);
   const source={cycle:manifest.cycle,available_at:availableAt,manifest_sha256:sha(fs.readFileSync(path.join(root,'SOURCE-MANIFEST.json'))),series_sha256:sha(fs.readFileSync(seriesPath))};
   const input={logical_time:logicalTime,source,rows:series.rows};
   const result=composeCookNativeContinuationTestOnlyV1({...input,previous_config:exact.scenario_config,previous_state:exact.state,previous_forecast:previousForecast});
   // Never prepare an append over a chain that advanced during capture.
   const latest=await getLatest();
   need(m.hash(latest.pair)===m.hash(pair),'COOK_CONTINUATION_PREDECESSOR_ADVANCED_DURING_CAPTURE');
   const artifact=path.join(root,'NATIVE-CONTINUATION-PREPARED.json');
   write(artifact,{schema:'geox.cook-native-continuation-prepared.v1',subject,test_only:true,production_eligible:false,formal_eligible:false,previous_pair:pair,input,result,source_manifest_decode_window_start:captureStart,parameter_sources:'RESOLVE_AT_DUE_WRITE_NOT_PREVIEW',db_mutation:false});
   report.status='PASS_COOK_NATIVE_CONTINUATION_PREPARED_TEST_ONLY / WRITE_NOT_EXECUTED';
   report.result={artifact,sha256:sha(fs.readFileSync(artifact)),logical_time:logicalTime,source_cycle:source.cycle,source_available_at:availableAt,bridge_hours:result.bridge.length,state_ref:result.state.state_ref,forecast_hash:result.forecast.forecast_hash,forecast_points:result.forecast.points.length};
  });
 }catch(e){report.error=String(e?.message??e).slice(0,500);process.exitCode=1}
 finally{write(path.join(root,'READBACK.json'),report);console.log(report.status);if(report.result)console.log(JSON.stringify(report.result));if(report.error)console.log(report.error);console.log('READBACK='+path.join(root,'READBACK.json'))}
 return report.result??null;
}
// Validate local retained source bytes and original artifact identity before
// requesting a write. This is a TEST_ONLY local evidence check, not formal
// provider qualification or an independently signed acquisition receipt.
function verifyPreparedEnvelope(subject,file,expectedSha){
 need(/^sha256:[a-f0-9]{64}$/.test(expectedSha),'COOK_PREPARED_SHA_REQUIRED');
 const root=path.dirname(path.resolve(file)),actualFile=path.join(root,'NATIVE-CONTINUATION-PREPARED.json');
 need(path.resolve(file)===actualFile&&path.dirname(root).toLowerCase()===path.resolve('D:\\gptdown').toLowerCase()&&path.basename(root).startsWith('GEOX-Cook-Continuation-'),'COOK_PREPARED_DIRECTORY_REQUIRED');
 const bytes=fs.readFileSync(actualFile);
 need(sha(bytes)===expectedSha,'COOK_PREPARED_BYTES_MISMATCH');
 const prepared=JSON.parse(bytes),receipt=read(path.join(root,'READBACK.json'));
 need(prepared.schema==='geox.cook-native-continuation-prepared.v1'&&prepared.subject===subject&&prepared.test_only===true&&prepared.production_eligible===false&&prepared.formal_eligible===false&&prepared.db_mutation===false&&receipt.subject===subject&&receipt.status==='PASS_COOK_NATIVE_CONTINUATION_PREPARED_TEST_ONLY / WRITE_NOT_EXECUTED'&&receipt.result?.sha256===expectedSha,'COOK_PREPARED_RECEIPT_MISMATCH');
 return {root,prepared,receipt};
}
function verifyRetainedManifest(root,prepared){
 const source=prepared.input.source,manifestFile=path.join(root,'SOURCE-MANIFEST.json'),seriesFile=path.join(root,'NATIVE-GFS-FORCING.json');
 const mb=fs.readFileSync(manifestFile),sb=fs.readFileSync(seriesFile);
 need(sha(mb)===source.manifest_sha256&&sha(sb)===source.series_sha256,'COOK_PREPARED_SOURCE_DIGEST_MISMATCH');
 const manifest=JSON.parse(mb),series=JSON.parse(sb);
 need(manifest.schema==='geox.cook-gfs-source-capture.v1'&&manifest.provider==='NOAA_NCEP_GFS_NOMADS'&&manifest.test_only===true&&manifest.production_authority===false&&manifest.cycle===source.cycle&&manifest.saved_state_time===prepared.source_manifest_decode_window_start&&Object.keys(station).every(k=>manifest.station?.[k]===station[k]),'COOK_PREPARED_MANIFEST_SCOPE');
 need(Number.isInteger(manifest.support_lead)&&manifest.support_lead>=0&&Number.isInteger(manifest.lead_end)&&manifest.lead_end<=120&&manifest.lead_end-manifest.support_lead===76&&Date.parse(manifest.saved_state_time)-Date.parse(manifest.cycle)===manifest.support_lead*H,'COOK_PREPARED_MANIFEST_WINDOW');
 need(Array.isArray(series.rows)&&series.rows.length===76&&JSON.stringify(series.rows)===JSON.stringify(prepared.input.rows),'COOK_PREPARED_SERIES_MISMATCH');
 let total=0;
 const entries=Object.entries(manifest.members??{});
 need(entries.length>=3*77+1&&entries.length<=3*77+20,'COOK_PREPARED_MEMBER_COUNT');
 const receipts=fs.readFileSync(path.join(root,'CAPTURE-RECEIPTS.ndjson'),'utf8').trim().split(/\r?\n/).map(JSON.parse);
 need(receipts.length===entries.length&&new Set(receipts.map(r=>r.name)).size===entries.length,'COOK_PREPARED_CAPTURE_RECEIPT_COUNT');
 for(const [name,entry] of entries){
  need(/^(directory-[0-9]+\.html|pgrb2-\d{3}\.grib2|sflux-\d{3}\.(idx|grib2))$/.test(name),'COOK_PREPARED_MEMBER_NAME');
  const member=path.join(root,name),stat=fs.lstatSync(member);
  need(stat.isFile()&&!stat.isSymbolicLink()&&stat.size===entry.bytes&&stat.size>0&&stat.size<=20000000,'COOK_PREPARED_MEMBER_SIZE');
  const locator=new URL(entry.locator);
  need(locator.protocol==='https:'&&locator.hostname==='nomads.ncep.noaa.gov'&&Number.isFinite(Date.parse(entry.retrieved_at))&&entry.retrieved_at<=source.available_at,'COOK_PREPARED_MEMBER_SOURCE_TIME');
  const rec=receipts.find(r=>r.name===name);
  need(rec&&Object.keys(entry).every(k=>rec[k]===entry[k])&&sha(fs.readFileSync(member))===entry.sha256,'COOK_PREPARED_MEMBER_DIGEST');
  total+=stat.size;need(total<=1500000000,'COOK_PREPARED_BYTE_LIMIT');
 }
 need(total===manifest.raw_bytes&&Object.hasOwn(manifest.members,manifest.directory)&&Date.parse(manifest.capture_finished_at)<=Date.parse(source.available_at),'COOK_PREPARED_MANIFEST_TOTAL_TIME');
 for(let lead=manifest.support_lead;lead<=manifest.lead_end;lead++){
  const f=String(lead).padStart(3,'0');
  for(const name of ['pgrb2-'+f+'.grib2','sflux-'+f+'.idx','sflux-'+f+'.grib2'])need(Object.hasOwn(manifest.members,name),'COOK_PREPARED_MEMBER_MISSING');
 }
 const python=path.join(home,'.geox','qualification','venvs','c001a5ce00000001','Scripts','python.exe'),nativeDir=path.join(work,'apps/server/src/external_evidence/provider/python');
 const decoded=spawnSync(python,['-I','-B','-c',pythonCode,nativeDir,root],{encoding:'utf8',windowsHide:true,timeout:900000,maxBuffer:8*1024*1024});
 need(decoded.status===0,'COOK_PREPARED_NATIVE_REDECODE_FAILED');
 return {series,redecoded:JSON.parse(decoded.stdout)};
}
function exactPairRef(read){
 return {state_record_ref:read.state_record.object_ref,state_record_hash:read.state_record.object_hash,forecast_record_ref:read.forecast_record.object_ref,forecast_record_hash:read.forecast_record.object_hash};
}
async function continuationRead(exactPair=null){
 const m=await modules();
 const {PostgresFieldTwinSnapshotRepositoryV1}=await load('repositories/field_twin_read_model/postgres_field_twin_snapshot_repository_v1.ts');
 const {readCustomerNativeRuntimeSnapshotV1}=await load('repositories/field_twin_read_model/postgres_customer_native_runtime_read_repository_v1.ts');
 const {COOK_NATIVE_RUNTIME_CHAIN_V1}=await load('persistence/twin_runtime/postgres_customer_native_runtime_repository_v1.ts');
 return readExistingPersistenceBoundary(pool=>new PostgresFieldTwinSnapshotRepositoryV1(pool).withReadOnlyRequestSnapshot(m.scope,async context=>{
  const latest=await readCustomerNativeRuntimeSnapshotV1(context,COOK_NATIVE_RUNTIME_CHAIN_V1);
  const exact=await readCustomerNativeRuntimeSnapshotV1(context,COOK_NATIVE_RUNTIME_CHAIN_V1,exactPair??exactPairRef(latest));
  const clock=(await context.client.query('SELECT clock_timestamp() AS now')).rows[0].now;
  return {latest,exact,database_now:iso(Date.parse(clock))};
 }));
}
function matchesCommittedPrepared(m,latest,prepared,digest){
 const l=latest.parameter_source_resolution?.cook_test_continuation_lineage;
 return latest.previous_state_record_ref===prepared.previous_pair.state_record_ref&&latest.state.state_ref===prepared.result.state.state_ref&&latest.forecast.forecast_hash===prepared.result.forecast.forecast_hash&&latest.state_record.logical_time===prepared.input.logical_time&&
  l?.prepared_artifact_sha256===digest&&m.hash(l.previous_pair)===m.hash(prepared.previous_pair)&&m.hash(l.source)===m.hash(prepared.input.source);
}
async function commitContinuation(subject,file,digest,{verifyOnly=false,guard=null}={}){
 assertContinuationSubject(subject);
 const {root,prepared}=verifyPreparedEnvelope(subject,file,digest);
 const reportPath=path.join(root,(verifyOnly?'VERIFY-':'COMMIT-')+new Date().toISOString().replace(/[^0-9TZ]/g,'')+'-'+randomUUID().slice(0,8)+'.json');
 const report={schema:'geox.cook-native-continuation-commit-readback.v1',subject,test_only:true,production:'HOLD',prepared_sha256:digest,previous_pair:prepared.previous_pair,status:'HOLD',db_mutation:false,services_restarted:false,provider_requests:0};
 let m;
 try{
  m=await modules();
  const before=await continuationRead(prepared.previous_pair);
  if(matchesCommittedPrepared(m,before.latest,prepared,digest)){
   report.status='PASS_COOK_NATIVE_CONTINUATION_ALREADY_COMMITTED_READBACK_TEST_ONLY';
   report.result={pair:exactPairRef(before.latest),logical_time:before.latest.state_record.logical_time,state_ref:before.latest.state.state_ref,forecast_hash:before.latest.forecast.forecast_hash,forecast_points:before.latest.forecast.points.length,new_facts:0};
   return report;
  }
  need(!verifyOnly,'COOK_CONTINUATION_VERIFIED_COMMIT_NOT_FOUND');
  need(typeof guard==='function','COOK_CONTINUATION_RUNNER_LOCK_REQUIRED');
  need(m.hash(exactPairRef(before.latest))===m.hash(prepared.previous_pair),'COOK_CONTINUATION_PREDECESSOR_ADVANCED');
  checkUnresolvedPredecessor(prepared.previous_pair);
  const {series,redecoded}=verifyRetainedManifest(root,prepared);
  need(m.hash(series)===m.hash(redecoded),'COOK_PREPARED_NATIVE_REDECODE_MISMATCH');
  const {composeCookNativeContinuationTestOnlyV1,persistCookCustomerNativeContinuationTestOnlyV1}=await load('persistence/twin_runtime/postgres_customer_native_runtime_repository_v1.ts');
  const {resolveCustomerNativeParameterSourcesV1}=await load('runtime/twin_runtime/customer_native_parameter_source_resolver_v1.ts');
  const {runCustomerNativeBoundedPollV1}=await load('runtime/twin_runtime/customer_native_runtime_composer_v1.ts');
  const recomputed=composeCookNativeContinuationTestOnlyV1({...prepared.input,previous_config:before.exact.scenario_config,previous_state:before.exact.state,previous_forecast:before.exact.forecast});
  need(m.hash(recomputed)===m.hash(prepared.result),'COOK_CONTINUATION_PREPARED_RECOMPUTATION_MISMATCH');
  const logical=Date.parse(prepared.input.logical_time);
  const due=await runCustomerNativeBoundedPollV1({max_polls:62,cadence_ms:60000,step:async()=>{
   const current=await continuationRead(prepared.previous_pair);
   need(m.hash(exactPairRef(current.latest))===m.hash(prepared.previous_pair),'COOK_CONTINUATION_PREDECESSOR_ADVANCED_WHILE_WAITING');
   const now=Date.parse(current.database_now);
   if(now<logical){console.log('COOK_CONTINUATION_NOT_DUE='+prepared.input.logical_time);return undefined;}
   need(now<logical+H&&Date.now()>=logical&&Date.now()<logical+H,'COOK_CONTINUATION_DUE_WINDOW_EXPIRED');
   return current.database_now;
  }});
  need(due,'COOK_CONTINUATION_DUE_POLL_BUDGET');
  const parameter_sources=await readExistingPersistenceBoundary(pool=>resolveCustomerNativeParameterSourcesV1({pool,scope:m.scope,logical_time:prepared.input.logical_time,bindings:[]}));
  const resolution_at=new Date().toISOString();
  need(Date.parse(resolution_at)>=logical&&Date.parse(resolution_at)<logical+H,'COOK_CONTINUATION_PARAMETER_RESOLUTION_LATE');
  // Unknown installation/point mapping remains explicit; resolution is a
  // present-time context read, not proof of historical source availability.
  write(path.join(root,'PARAMETER-SOURCES-DUE-'+randomUUID().slice(0,8)+'.json'),{resolution_at,parameter_sources,time_semantics:'RESOLVED_AT_COMMIT_NOT_HISTORICAL_AVAILABILITY'});
  need(process.env.MCFT_I1_TEST_ONLY==='1','COOK_CONTINUATION_WRITE_TEST_ONLY_ENV_REQUIRED');
  await guard();
  checkUnresolvedPredecessor(prepared.previous_pair);
  write(path.join(root,'WRITE-INTENT-'+randomUUID().slice(0,8)+'.json'),{schema:'geox.cook-native-continuation-write-intent.v1',subject,prepared_sha256:digest,previous_pair:prepared.previous_pair,logical_time:prepared.input.logical_time,issued_at:new Date().toISOString(),test_only:true,write_outcome:'UNKNOWN_UNTIL_NATIVE_READBACK'});
  report.db_mutation='UNKNOWN';
  let persisted;
  try{
   persisted=await readExistingPersistenceBoundary(async pool=>{
    const time=(await pool.query('SELECT clock_timestamp() AS now')).rows[0].now;
    need(Date.parse(time)>=logical&&Date.parse(time)<logical+H,'COOK_CONTINUATION_DUE_WINDOW_EXPIRED');
    await guard();
    return persistCookCustomerNativeContinuationTestOnlyV1({...prepared.input,pool,previous_pair:prepared.previous_pair,
     parameter_sources:{...parameter_sources,cook_parameter_resolution_at:resolution_at,cook_parameter_resolution_time_semantics:'RESOLVED_AT_COMMIT_NOT_HISTORICAL_AVAILABILITY'},
     prepared_artifact_sha256:digest,expected_state_ref:prepared.result.state.state_ref,expected_forecast_hash:prepared.result.forecast.forecast_hash});
   },'writer');
  }catch(e){
   report.write_error=String(e?.message??e).slice(0,500);
   // Never retry a possibly committed transaction. Reconcile only by the
   // independent reader and exact persisted prepared identity.
   const recovered=await continuationRead(prepared.previous_pair);
   need(matchesCommittedPrepared(m,recovered.latest,prepared,digest),'COOK_CONTINUATION_WRITE_OUTCOME_UNKNOWN_NO_RETRY');
   report.db_mutation=true;report.status='PASS_COOK_NATIVE_CONTINUATION_RECOVERED_READBACK_TEST_ONLY';
   report.result={pair:exactPairRef(recovered.latest),logical_time:recovered.latest.state_record.logical_time,state_ref:recovered.latest.state.state_ref,forecast_hash:recovered.latest.forecast.forecast_hash,forecast_points:72,new_facts:'UNKNOWN_RECOVERED_COMMITTED_PAIR'};
   return report;
  }
  report.db_mutation=persisted.status==='INSERTED';
  const pair=exactPairRef(persisted),after=await continuationRead(pair);
  need(matchesCommittedPrepared(m,after.latest,prepared,digest)&&m.hash(exactPairRef(after.exact))===m.hash(pair),'COOK_CONTINUATION_POSTWRITE_READBACK_MISMATCH');
  report.status='PASS_COOK_NATIVE_CONTINUATION_AND_READBACK_TEST_ONLY';
  report.result={pair,logical_time:after.latest.state_record.logical_time,state_ref:after.latest.state.state_ref,forecast_hash:after.latest.forecast.forecast_hash,forecast_points:72,new_facts:persisted.status==='INSERTED'?2:0,writer_status:persisted.status,visibility_metadata:persisted.visibility_metadata,writer_authority:persisted.writer_authority};
  return report;
 }catch(e){report.error=String(e?.message??e).slice(0,500);process.exitCode=1;return report}
 finally{write(reportPath,report);console.log(report.status);if(report.result)console.log(JSON.stringify(report.result));if(report.error)console.log(report.error);console.log('COMMIT_READBACK='+reportPath)}
}
async function runContinuation(subject,count,guard){
 assertContinuationSubject(subject);
 need(Number.isInteger(count)&&count>=1&&count<=2,'COOK_CONTINUATION_BOUNDED_PAIR_COUNT');
 const {runCustomerNativeBoundedPollV1}=await load('runtime/twin_runtime/customer_native_runtime_composer_v1.ts');
 // One or two sequential foreground pairs, independent of Manager/HTTP.
 // A stopped process is resumed by explicit prepared artifact or fresh latest
 // read, not by resetting state. No Collector/service activation.
 let committed=0,nextAt=0;
 const result=await runCustomerNativeBoundedPollV1({max_polls:422,cadence_ms:60000,step:async()=>{
  if(Date.now()<nextAt)return undefined;
  await guard();
  const p=await prepareContinuation(subject);
  if(!p)return 'HOLD_PREPARE_NO_ADVANCE';
  const done=await commitContinuation(subject,p.artifact,p.sha256,{guard});
  if(!done.status.startsWith('PASS_'))return 'HOLD_COMMIT_READBACK_REQUIRED';
  committed++;
  if(committed===count){
   // A fresh read-only path proves the retained artifact can be reconciled
   // without another provider request or another append.
   const check=await commitContinuation(subject,p.artifact,p.sha256,{verifyOnly:true});
   return check.status==='PASS_COOK_NATIVE_CONTINUATION_ALREADY_COMMITTED_READBACK_TEST_ONLY'?'PASS_COOK_NATIVE_BOUNDED_RUNTIME_TEST_ONLY':'HOLD_FINAL_READBACK';
  }
  nextAt=Date.parse(done.result.logical_time)+6*H;
  return undefined;
 }});
 console.log((result??'HOLD_POLL_BUDGET_EXHAUSTED')+' committed_pairs='+committed);
 if(result!=='PASS_COOK_NATIVE_BOUNDED_RUNTIME_TEST_ONLY')process.exitCode=1;
}
if(process.argv[2]==='--selftest'){
 assert.equal(horizon(Date.parse('2026-12-05T08:00:00Z'),Date.parse('2026-12-05T13:10:00Z')),82);
 const u=new URL(gridUrl('https://nomads.ncep.noaa.gov/cgi-bin/filter_gfs_0p25.pl?file=f&leftlon=274.74&rightlon=274.76&toplat=42.51&bottomlat=42.49'));
 assert.equal(u.searchParams.get('leftlon'),'282.99');assert.equal(u.searchParams.get('file'),'f');
 assert.throws(()=>gridUrl('https://example.org/cgi-bin/filter_gfs_0p25.pl'));
 const m=await modules();
 const {composeCookNativeContinuationTestOnlyV1:continueCook}=await load('persistence/twin_runtime/postgres_customer_native_runtime_repository_v1.ts');
 const p=(value)=>({value,source_ref:'test:fixture',definition:'fixture only'});
 const start='2026-12-05T13:00:00.000Z',end=iso(Date.parse(start)+H);
 const config={schema_version:'mcft_customer_scalar_runtime_config_v1',test_only:true,scope:m.scope,effective_from:start,effective_until:iso(Date.parse(end)+72*H),
  crop_stage_code:'TEST',crop_context_ref:'test:fixture',kc_decimal:'0.400000',support:{kind:'SINGLE_EFFECTIVE_ROOT_ZONE',soil_type:'fixture',support_ref:'test:fixture'},
  hydraulic:{root_depth_mm:p('600.000000'),field_capacity_fraction:p('0.273000'),wilting_point_fraction:p('0.118000'),saturation_fraction:p('0.450000')},
  dynamics:{runoff_fraction:'0.100000',drainage_coefficient_per_hour:'0.050000',rainfall_relative_stddev:'0.200000',crop_et_relative_stddev:'0.200000',executed_irrigation_relative_stddev:'0.200000',structural_process_stddev_mm_per_hour:'0.500000'},
  dynamics_source_ref:'test:fixture',parameter_uncertainty:'UNKNOWN_NOT_PROPAGATED'};
 const checked=m.validate(config);
 const state=m.balance({customer_config:config,previous:{config_hash:checked.config_hash,logical_time:start,state_ref:'test:fixture',storage_mm:'121.000000',storage_variance_mm2:'10.000000000000'},
  interval_start_exclusive:start,interval_end_inclusive:end,gross_rainfall_mm_decimal:'0.000000',historical_et0_mm_decimal:'0.100000',
  crop_stage_code:config.crop_stage_code,kc_decimal:config.kc_decimal,rainfall_source_ref:'test:fixture-rain',et0_source_ref:'test:fixture-et0',irrigation_zero_source_ref:'test:fixture-zero'});
 const oldForcing=Array.from({length:72},(_,i)=>({horizon_hour:i+1,interval_start:iso(Date.parse(end)+i*H),interval_end:iso(Date.parse(end)+(i+1)*H),target_time:iso(Date.parse(end)+(i+1)*H),
  precipitation_assumption_mm:'0.000000',et0_assumption_mm:'0.100000',crop_stage_code:config.crop_stage_code,kc:config.kc_decimal,weather_source_ref:'test:fixture-rain',et0_source_ref:'test:fixture-et0',issued_at:start,available_at:start}));
 const previous_forecast=m.forecast({customer_config:config,source:state,forcing:oldForcing});
 const target=iso(Date.parse(end)+2*H),source={cycle:end,available_at:iso(Date.parse(target)-1000),manifest_sha256:'sha256:'+'a'.repeat(64),series_sha256:'sha256:'+'b'.repeat(64)};
 const rows=Array.from({length:72},(_,i)=>({end:iso(Date.parse(target)+(i+1)*H),precip_mm:0,et0_signed_mm:0.1,temperature_c:10,rh_pct:50,wind_2m_m_s:1,solar_mj_m2:0}));
 const input={previous_config:config,previous_state:state,previous_forecast,logical_time:target,source,rows};
 const next=continueCook(input),prior=m.readState(state,checked.config_hash);
 assert.equal(next.carry.storage_mm,prior.storage_mm);assert.equal(next.carry.storage_variance_mm2,prior.storage_variance_mm2);
 assert.equal(next.bridge.length,2);assert.equal(next.state.logical_time,target);assert.equal(next.forecast.points.length,72);
 assert.equal(next.bridge[0].forcing.available_at,start);assert.equal(next.state_semantics,'MODEL_PROPAGATED_FROM_PREVIOUS_ISSUED_FORECAST_NOT_OBSERVED');
 assert.equal(next.assimilation,'NOT_APPLIED_POINT_SUPPORT_NOT_ROOT_ZONE');assert.equal(next.forecast.forcing[0].available_at,source.available_at);
 assert.deepEqual(continueCook(input),next);
 assert.throws(()=>continueCook({...input,rows:rows.slice(0,71)}),/FUTURE_INCOMPLETE/);
 assert.throws(()=>continueCook({...input,source:{...source,available_at:iso(Date.parse(target)+H)}}),/SOURCE_OR_SCOPE/);
 assert.throws(()=>continueCook({...input,previous_forecast:{...previous_forecast,forecast_hash:'bad'}}),/PREDECESSOR_FORECAST/);
 const {runCustomerNativeBoundedPollV1}=await load('runtime/twin_runtime/customer_native_runtime_composer_v1.ts');
 let polls=0;
 assert.equal(await runCustomerNativeBoundedPollV1({max_polls:3,cadence_ms:50,step:async()=>++polls===2?'DONE':undefined}),'DONE');
 assert.equal(polls,2);
 await assert.rejects(()=>runCustomerNativeBoundedPollV1({max_polls:0,cadence_ms:50,step:async()=>undefined}),/BOUNDED_LOOP_REQUIRED/);
 const preparedFixture={previous_pair:{state_record_ref:'old',state_record_hash:'hash',forecast_record_ref:'old-f',forecast_record_hash:'hash-f'},input:{logical_time:target,source},result:next};
 const digest='sha256:'+'c'.repeat(64);
 const latestFixture={previous_state_record_ref:'old',state:next.state,forecast:next.forecast,state_record:{logical_time:target},parameter_source_resolution:{cook_test_continuation_lineage:{prepared_artifact_sha256:digest,previous_pair:preparedFixture.previous_pair,source}}};
 assert.equal(matchesCommittedPrepared(m,latestFixture,preparedFixture,digest),true);
 assert.equal(matchesCommittedPrepared(m,{...latestFixture,previous_state_record_ref:'wrong'},preparedFixture,digest),false);
 assert.equal(matchesCommittedPrepared(m,latestFixture,preparedFixture,'sha256:'+'d'.repeat(64)),false);
 console.log('PASS_COOK_NATIVE_BOUNDED_RUNTIME_AND_RECOVERY_IDENTITY_FIXTURE');
 console.log('PASS_COOK_NATIVE_CONTINUATION_MODEL_ONLY_FIXTURE');
 console.log('PASS_COOK_FORECAST_CAPTURE_BOUNDARY_FIXTURE_ONLY');
}else if(process.argv[2]==='--prepare-continuation'&&process.argv.length===4)await prepareContinuation(process.argv[3]);
else if(process.argv[2]==='--run-continuation'&&process.argv.length===5)await withCookContinuationRunLock(guard=>runContinuation(process.argv[3],Number(process.argv[4]),guard));
else if(process.argv[2]==='--commit-continuation'&&process.argv.length===6)
 await withCookContinuationRunLock(guard=>commitContinuation(process.argv[3],process.argv[4],process.argv[5],{guard}));
else if(process.argv[2]==='--verify-continuation'&&process.argv.length===6)
 await commitContinuation(process.argv[3],process.argv[4],process.argv[5],{verifyOnly:true});
else await main();
