// Owner-local composition of the existing S2 producer; repeat only by explicit foreground invocation.
// No schedule registration, source grant creation/renewal, IAM mutation, DB writes,
// display publication or production activation. Independent field only.
import {readFileSync,lstatSync,fstatSync,openSync,closeSync,unlinkSync} from 'node:fs';
import {resolve,dirname,join,isAbsolute} from 'node:path';
import {homedir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {customerWorkspaceProfile,customerWeatherLandCurrent} from './contract.mjs';
import {createDatabasePool} from '../../../apps/server/src/infra/database.ts';
import {digest,sha256} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import {validManagerPolygonV1} from '../../../apps/server/src/domain/field/manager_polygon_v1.ts';
import {createCdseS2IncrementalV1} from '../../../apps/server/src/services/cdse_s2_incremental_v1.ts';
import {S3CompatiblePrivateEvidenceObjectClientV1} from '../../../apps/server/src/external_evidence/s3_compatible_private_evidence_object_client_v1.ts';
const algorithm='B08_MINUS_B04_OVER_SUM_SCL_4_5_6_POSITIVE_DENOMINATOR_NEAREST_V1';
const need=(v,c)=>{if(!v)throw Error(c);};
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(Date.parse(x)).toISOString()===x;
const read=(f,max=65536)=>{const st=lstatSync(f);need(st.isFile()&&st.size>0&&st.size<=max,'S2_LOCAL_INPUT_INVALID');const bytes=readFileSync(f);need(bytes.length===st.size,'S2_LOCAL_INPUT_CHANGED');return bytes;};
const json=b=>JSON.parse(b.toString('utf8').replace(/^\uFEFF/,''));
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export function independentS2PrefixV1(scope,boundaryHash){return 'mcft-s2-test-only-v1/'+digest(scope)+'/'+boundaryHash+'/'+digest(algorithm);}
function fieldScopeV1(profile,policy,fieldId,now){
 const fid=fieldId??profile.field_id;
 need(typeof fid==='string'&&/^field_customer_[a-f0-9]{32}$/.test(fid)&&customerWeatherLandCurrent(policy,profile,fid,now),'S2_INDEPENDENT_LAND_READ_NOT_CURRENT');
 const f=policy.r2_farm_scope,g=policy.r2_independent_farm_setup,extra=policy.r2_additional_field_reads?.find(x=>x.field_id===fid);
 const ends=[policy.expires_at];
 if(fid!==profile.field_id){ends.push(f?.valid_until);if(g)ends.push(g.valid_until);ends.push(fid===profile.second_field_id?f?.second_access?.valid_until:extra?.valid_until);}
 const until=Math.min(...ends.map(x=>Date.parse(x)));
 need(Number.isFinite(until)&&until>now,'S2_INDEPENDENT_LAND_READ_NOT_CURRENT');
 return {scope:{...profile.scope,field_id:fid},until};
}
function policyApprovalRefs(x,out=new Set()){
 if(x&&typeof x==='object')for(const [k,v] of Object.entries(x)){if(k==='approval_ref'||k==='review_ref')out.add(v);else if(v&&typeof v==='object')policyApprovalRefs(v,out);}
 return out;
}
function acquisitionPath(configPath,profile,fid){
 return join(dirname(configPath),fid===profile.field_id?'s2-acquisition-selection.json':'s2-acquisition-selection-'+fid+'.json');
}
export function validateIndependentS2AcquisitionV1(g,profile,policy,now,fieldId=profile.field_id){
 const {scope,until}=fieldScopeV1(profile,policy,fieldId,now);
 const budget=Object.hasOwn(g??{},'max_provider_cycles')||Object.hasOwn(g??{},'provider_budget_authorized_at');
 const keys=['status','test_only','production_authorized','source_processing_retention_confirmed','single_host_exclusive_confirmed','subject','scope','boundary_sha256','boundary_version','prefix','approval_ref','valid_until',...(budget?['max_provider_cycles','provider_budget_authorized_at']:[])];
 need(exact(g,keys)&&(!budget||Number.isSafeInteger(g.max_provider_cycles)&&g.max_provider_cycles>=1&&g.max_provider_cycles<=4&&iso(g.provider_budget_authorized_at)&&Date.parse(g.provider_budget_authorized_at)<=now&&Date.parse(g.valid_until)>Date.parse(g.provider_budget_authorized_at)&&Date.parse(g.valid_until)-Date.parse(g.provider_budget_authorized_at)<=72*3600000)&&g.status==='ACTIVE'&&g.test_only===true&&g.production_authorized===false&&g.source_processing_retention_confirmed===true&&g.single_host_exclusive_confirmed===true&&g.subject===profile.subject&&exact(g.scope,Object.keys(scope))&&Object.entries(scope).every(([k,v])=>g.scope[k]===v)&&hex(g.boundary_sha256)&&typeof g.boundary_version==='string'&&/^\d+$/.test(g.boundary_version)&&g.prefix===independentS2PrefixV1(scope,g.boundary_sha256)&&typeof g.approval_ref==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(g.approval_ref)&&!policyApprovalRefs(policy).has(g.approval_ref)&&iso(g.valid_until)&&Date.parse(g.valid_until)>now&&Date.parse(g.valid_until)<=until&&policy.status==='ACTIVE'&&policy.field_grants.includes('READ_FIELD_GEOMETRY'),'S2_INDEPENDENT_ACQUISITION_NOT_CURRENT');
 return g;
}
// The host uses the actual exact approved acquisition grant, never CLI maxima.
export function independentS2AttemptBudgetV1(g){
 const max=g.max_provider_cycles??1,authorized_at=g.provider_budget_authorized_at??null;
 return {key:digest([g.subject,g.approval_ref]),binding:digest([g.subject,g.approval_ref,g.scope,g.prefix,g.boundary_sha256,g.boundary_version,g.valid_until,max,authorized_at]),max,authorized_at};
}
export function validateS2ForegroundBudgetV1(grant,untilMs,maxCycles){
 need(Number.isSafeInteger(maxCycles)&&maxCycles>=1&&Number.isSafeInteger(grant.max_provider_cycles)&&maxCycles<=grant.max_provider_cycles&&iso(grant.provider_budget_authorized_at)&&untilMs<=Date.parse(grant.valid_until),'S2_FOREGROUND_EXCEEDS_GRANT');
}
const successStatuses=['UPDATED','MORE_NEW_SCENES','NO_NEW_SCENES','NOT_DUE'];
// Counters describe attempted I/O, not confirmed completion. Always emit a
// secret-free terminal receipt, including failures before producer invocation.
export async function executeIndependentS2CycleV1(configPath=process.argv[3],assertWatchCurrent=()=>{},fieldId,allowUnrelatedPolicyUpdates=false){
 const receipt={status:'HOLD_S2_LOCAL_CYCLE',stage:'INPUT',error_code:null,cleanup_error:null,test_only:true,production_authorized:false,minio_health:'NOT_CHECKED',counts:{oauth:0,catalog:0,statistics:0,process:0,s3_get:0,s3_put:0},state_sha256:null,result:null,display_published:false};
 try{await main(receipt,configPath,assertWatchCurrent,fieldId,allowUnrelatedPolicyUpdates);}catch(e){const m=String(e?.message??'');receipt.status='HOLD_S2_LOCAL_CYCLE';receipt.error_code=/^(?:S2_[A-Z0-9_]+|CUSTOMER_WORKSPACE_POLICY_INVALID|CUSTOMER_S2_SOURCE_INVALID|CUSTOMER_S2_INCREMENTAL_SOURCE_INVALID|CUSTOMER_WEATHER_SOURCE_INVALID)$/.test(m)?m:'S2_INDEPENDENT_LOCAL_CYCLE_FAILED';}
 if(receipt.cleanup_error){receipt.status='HOLD_S2_LOCAL_CYCLE';receipt.error_code??=receipt.cleanup_error;}
 return {receipt,exit_code:successStatuses.includes(receipt.status)?0:2};
}
export function validateIndependentS2ReadbackV1(state,b,result){
 need(state?.status===200&&state.body?.length>0&&state.body.length<=1_000_000,'S2_INDEPENDENT_STATE_READBACK_REQUIRED');
 const x=json(state.body),sc={tenant_id:b.tenant_id,project_id:b.project_id,group_id:b.group_id,field_id:b.field_id};
 need(x?.schema==='S2_INCREMENTAL_TEST_ONLY_V1'&&digest(x.scope)===digest(sc)&&x.boundary_sha256===b.boundary_sha256&&x.boundary_version===b.updated_ts_ms&&x.algorithm===algorithm&&Array.isArray(x.seed_receipts)&&x.seed_receipts.length===0&&Array.isArray(x.rows)&&x.rows.length<=512&&x.last_status===result.last_status&&x.next_due_ms===result.next_due_ms&&x.last_checked_at===result.last_checked_at,'S2_INDEPENDENT_STATE_READBACK_MISMATCH');
 return sha256(state.body);
}
function openIndependentDatabase(){
 const url=new URL(process.env.GEOX_E2E01_DATABASE_URL??'');
 need(['postgres:','postgresql:'].includes(url.protocol)&&url.hostname==='127.0.0.1'&&url.port==='15435'&&url.pathname==='/landos'&&url.username==='geox_runtime_v1'&&url.password&&!url.search&&!url.hash,'S2_DATABASE_BINDING');
 return createDatabasePool(url.toString());
}
async function readIndependentBoundary(pool,s){
 const c=await pool.connect();try{
  await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await c.query("SET LOCAL statement_timeout='5s'");
  const role=await c.query("SELECT current_database() db,session_user::text actor,current_user::text current_actor,NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls) safe FROM pg_roles WHERE rolname=current_user");
  need(role.rowCount===1&&role.rows[0].db==='landos'&&role.rows[0].actor==='geox_runtime_v1'&&role.rows[0].current_actor===role.rows[0].actor&&role.rows[0].safe,'S2_DATABASE_ROLE');
  const rows=(await c.query('SELECT p.polygon_geojson_json,p.updated_ts_ms FROM public.field_index_v1 f JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4',[s.tenant_id,s.project_id,s.group_id,s.field_id])).rows;
  need(rows.length===1,'S2_CURRENT_BOUNDARY_REQUIRED');
  const geometry=typeof rows[0].polygon_geojson_json==='string'?JSON.parse(rows[0].polygon_geojson_json):rows[0].polygon_geojson_json,updated_ts_ms=String(rows[0].updated_ts_ms),boundary_sha256=digest({geometry,updated_ts_ms});
  need(validManagerPolygonV1(geometry)&&/^\d+$/.test(updated_ts_ms),'S2_CURRENT_BOUNDARY_INVALID');
  await c.query('COMMIT');return {...s,geometry,updated_ts_ms,boundary_sha256};
 }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
}
function independentGrid(b){
 const ring=b.geometry.coordinates[0],xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]),bbox=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],mid=(bbox[1]+bbox[3])/2;
 const width=Math.max(1,Math.ceil((bbox[2]-bbox[0])*111320*Math.cos(mid*Math.PI/180)/10)),height=Math.max(1,Math.ceil((bbox[3]-bbox[1])*110574/10));
 return {bbox,width,height,supported:Math.abs(mid)<80&&width<=512&&height<=512};
}
function readIndependentCustomer(configPath,fieldId){
 need(process.platform==='win32'&&isAbsolute(configPath),'S2_INDEPENDENT_CUSTOMER_CONFIG_REQUIRED');
 const cfgPath=resolve(configPath),cfgBytes=read(cfgPath),cfg=json(cfgBytes);
 need(cfg.customerWorkspace==='TEST_ONLY'&&cfg.r2DecisionWorkbench==='TEST_ONLY'&&typeof cfg.ownerPolicy==='string'&&isAbsolute(cfg.ownerPolicy)&&typeof cfg.subject==='string','S2_INDEPENDENT_CUSTOMER_CONFIG_REQUIRED');
 const policyBytes=read(cfg.ownerPolicy),policy=json(policyBytes),profile=customerWorkspaceProfile(policy,cfg.subject);
 const scope=fieldScopeV1(profile,policy,fieldId,Date.now()).scope;
 const assertLand=()=>{need(sha256(read(cfgPath))===sha256(cfgBytes)&&sha256(read(cfg.ownerPolicy))===sha256(policyBytes),'S2_INDEPENDENT_SELECTION_CHANGED');fieldScopeV1(profile,policy,scope.field_id,Date.now());};
 assertLand();
 return {cfgPath,cfgBytes,cfg,policyBytes,policy,profile,scope,assertLand};
}
// Deployment-time local readback, not a source grant. No provider, object,
// credential, schedule or policy writes. Coordinates remain local.
export async function describeIndependentS2BindingV1(configPath,fieldId){
 const {cfgPath,cfg,policy,profile,scope,assertLand}=readIndependentCustomer(configPath,fieldId);
 const pool=openIndependentDatabase();
 try{
  assertLand();const b=await readIndependentBoundary(pool,scope);assertLand();
  const grid=independentGrid(b),prefix=independentS2PrefixV1(scope,b.boundary_sha256),key=digest(prefix),dir=join(homedir(),'GEOX-E2E01-LOCAL','s2-independent-test-only-v1');
  const selectionPath=acquisitionPath(cfgPath,profile,scope.field_id),suffix=scope.field_id===profile.field_id?'':'_'+scope.field_id.slice('field_customer_'.length).toUpperCase();
  return {status:'S2_INDEPENDENT_BOUNDARY_BINDING_READ_ONLY',test_only:true,production_authorized:false,source_authorization_created:false,source_access_verified:false,display_published:false,schedule_registered:false,subject:profile.subject,scope,boundary_sha256:b.boundary_sha256,boundary_version:b.updated_ts_ms,land_expires_at:new Date(fieldScopeV1(profile,policy,scope.field_id,Date.now()).until).toISOString(),acquisition_selection_path:selectionPath,prefix,local_bbox:grid.bbox,grid:{width:grid.width,height:grid.height,supported:grid.supported},binding_paths:{config:cfgPath,owner_policy:cfg.ownerPolicy,acquisition_selection:selectionPath,writer_dpapi:join(dir,key+'.store.dpapi'),source_dpapi:join(dir,key+'.source.dpapi')},required_independent_configuration:{bucket:'geox-cook-test-raw',region:'us-east-1',reader_env:['GEOX_CUSTOMER_S2_READ_ACCESS_KEY_ID'+suffix,'GEOX_CUSTOMER_S2_READ_SECRET_ACCESS_KEY'+suffix],weather_env:'GEOX_CUSTOMER_WEATHER_API_KEY',source_selection_required:true,weather_coverage_unverified:true}};
 }finally{await pool.end();}
}
async function main(receipt,configPath,assertWatchCurrent,fieldId,allowUnrelatedPolicyUpdates){
 need(process.platform==='win32'&&typeof configPath==='string'&&isAbsolute(configPath),'S2_USE_RUN_ABSOLUTE_EXISTING_CONFIG');
 assertWatchCurrent();
 const {cfgPath,cfgBytes,cfg,policyBytes,policy,profile,scope}=readIndependentCustomer(configPath,fieldId);
 // Owner-operated existing configuration directory: the script never creates
 // the selection or installs credentials. No old S2 grant or credential fallback.
 receipt.stage='ACQUISITION_SELECTION';
 const grantPath=acquisitionPath(cfgPath,profile,scope.field_id);
 const grantBytes=read(grantPath),g=json(grantBytes);
 validateIndependentS2AcquisitionV1(g,profile,policy,Date.now(),scope.field_id);
 Object.assign(receipt,{scope:g.scope,boundary_sha256:g.boundary_sha256,boundary_version:g.boundary_version,prefix:g.prefix});
 receipt.stage='LOCAL_ASSETS';
 const local=join(homedir(),'GEOX-E2E01-LOCAL'),dir=join(local,'s2-independent-test-only-v1');
 need(lstatSync(dir).isDirectory(),'S2_INDEPENDENT_LOCAL_ASSETS_REQUIRED');
 const lockPath=join(dir,digest(g.prefix)+'.lock');
 const landIdentity=selectedLandIdentityV1(policy,profile,scope.field_id);
 const unchanged=()=>{
  assertWatchCurrent();need(sha256(read(cfgPath))===sha256(cfgBytes)&&sha256(read(grantPath))===sha256(grantBytes),'S2_INDEPENDENT_SELECTION_CHANGED');
  const liveBytes=read(cfg.ownerPolicy);
  if(allowUnrelatedPolicyUpdates){
   const current=json(liveBytes),fresh=customerWorkspaceProfile(current,cfg.subject);
   need(selectedLandIdentityV1(current,fresh,scope.field_id)===landIdentity,'S2_INDEPENDENT_SELECTION_CHANGED');
   validateIndependentS2AcquisitionV1(g,fresh,current,Date.now(),scope.field_id);
  }else{
   need(sha256(liveBytes)===sha256(policyBytes),'S2_INDEPENDENT_SELECTION_CHANGED');validateIndependentS2AcquisitionV1(g,profile,policy,Date.now(),scope.field_id);
  }
 };
 receipt.stage='DATABASE_BINDING';
 const pool=openIndependentDatabase();
 let fd;
 const ownsLock=()=>{try{if(fd===undefined)return false;const a=fstatSync(fd),z=lstatSync(lockPath);return a.isFile()&&z.isFile()&&a.nlink>0&&a.dev===z.dev&&a.ino===z.ino;}catch{return false;}};
 try{
  receipt.stage='EXCLUSIVE_LOCK';unchanged();try{fd=openSync(lockPath,'wx',0o600);}catch(e){if(e?.code==='EEXIST')throw Error('S2_INDEPENDENT_CYCLE_BUSY_OR_RECOVERY_REQUIRED');throw e;}
  const boundary=async()=>{const b=await readIndependentBoundary(pool,g.scope);need(b.updated_ts_ms===g.boundary_version&&b.boundary_sha256===g.boundary_sha256,'S2_CURRENT_BOUNDARY_CHANGED');return b;};
  receipt.stage='BOUNDARY';const b=await boundary();unchanged();
  // Reject unsupported grid before OAuth, including the existing 512 limit.
  need(independentGrid(b).supported,'S2_AOI_GRID_LIMIT');
  const assertExclusive=key=>{need(ownsLock()&&key===g.prefix,'S2_INDEPENDENT_EXCLUSIVE_SCOPE');};
  const assertCurrent=async(expected)=>{need(digest(expected)===digest(b),'S2_INDEPENDENT_BOUNDARY_SCOPE');unchanged();assertExclusive(g.prefix);need(digest(await boundary())===digest(b),'S2_CURRENT_BOUNDARY_CHANGED');unchanged();};
  receipt.stage='MINIO_HEALTH';receipt.minio_health='ATTEMPTED';
  const health=await fetch('http://127.0.0.1:9000/minio/health/ready',{redirect:'error',signal:AbortSignal.timeout(5000)});need(health.status===200,'S2_MINIO_NOT_READY');await health.body?.cancel();receipt.minio_health='PASS';await assertCurrent(b);
  receipt.stage='STORE_CREDENTIALS';
  // Reuse the original Windows DPAPI mechanism. Distinct, scope-pinned writer
  // and source credential files; no credentials in args, output or GitHub.
  const secret=(name)=>{
   const raw=read(join(dir,name),65536);
   const ps="$ErrorActionPreference='Stop';$s=ConvertTo-SecureString ([Console]::In.ReadToEnd());$c=New-Object System.Management.Automation.PSCredential('local',$s);[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false);[Console]::Write($c.GetNetworkCredential().Password)";
   const x=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',ps],{input:raw.toString('utf8').trim(),encoding:'utf8',windowsHide:true,timeout:15000,maxBuffer:65536});
   need(x.status===0&&!x.error&&typeof x.stdout==='string','S2_INDEPENDENT_DPAPI_UNAVAILABLE');return JSON.parse(x.stdout);
  };
  const valid=v=>typeof v==='string'&&v.length>=1&&v.length<=512&&!/[\x00-\x20\x7f]/.test(v);
  const key=digest(g.prefix),store=secret(key+'.store.dpapi');
  need(exact(store,['prefix','bucket','region','access_key_id','secret_access_key'])&&store.prefix===g.prefix&&store.bucket==='geox-cook-test-raw'&&store.region==='us-east-1'&&valid(store.access_key_id)&&valid(store.secret_access_key),'S2_INDEPENDENT_STORE_SCOPE');
  const client=new S3CompatiblePrivateEvidenceObjectClientV1({endpoint:'http://127.0.0.1:9000',bucket:store.bucket,region:store.region,access_key_id:store.access_key_id,secret_access_key:store.secret_access_key,allow_insecure_http_for_test:true});
  const counts=receipt.counts;
  const scopeKey=k=>need(k===g.prefix+'/state.json'||k.startsWith(g.prefix+'/raw/')&&hex(k.slice((g.prefix+'/raw/').length)),'S2_OBJECT_OUTSIDE_PREFIX');
  const objects={async getObject(k,statuses){scopeKey(k);await assertCurrent(b);counts.s3_get++;const out=await client.getObject(k,statuses);await assertCurrent(b);return out;},async putObject(x){scopeKey(x.key);await assertCurrent(b);counts.s3_put++;const out=await client.putObject(x);await assertCurrent(b);return out;}};
  const realFetch=async(input,init)=>{
   await assertCurrent(b);const u=new URL(typeof input==='string'?input:input.url);need(init?.method==='POST','S2_PROVIDER_METHOD');
   const kind=u.href==='https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token'?'oauth':u.origin==='https://sh.dataspace.copernicus.eu'?{'/catalog/v1/search':'catalog','/statistics/v1':'statistics','/process/v1':'process'}[u.pathname]:null;
   need(kind&&counts[kind]<(kind==='oauth'||kind==='catalog'?1:3),'S2_PROVIDER_REQUEST_BUDGET');counts[kind]++;
   const res=await fetch(input,init);await assertCurrent(b);return res;
  };
  const service=createCdseS2IncrementalV1({objects,assertCurrent,assertExclusive,attemptBudget:independentS2AttemptBudgetV1(g),loadRetained:async()=>null,loadCredentials:async()=>{await assertCurrent(b);const x=secret(key+'.source.dpapi');need(exact(x,['prefix','clientId','clientSecret'])&&x.prefix===g.prefix&&valid(x.clientId)&&valid(x.clientSecret),'S2_INDEPENDENT_SOURCE_SCOPE');return {clientId:x.clientId,clientSecret:x.clientSecret};},fetch:realFetch});
  receipt.stage='CYCLE';const result=await service.cycle(b);receipt.result=result;await assertCurrent(b);
  receipt.stage='STATE_READBACK';const state=await objects.getObject(g.prefix+'/state.json',[200,404]);await assertCurrent(b);
  receipt.state_sha256=validateIndependentS2ReadbackV1(state,b,result);
  receipt.status=result.status;receipt.stage='COMPLETE';
 }finally{
  try{await pool.end();}catch{receipt.cleanup_error='S2_DATABASE_POOL_CLOSE_FAILED';}
  if(fd!==undefined){try{const owned=ownsLock();closeSync(fd);if(owned)unlinkSync(lockPath);else receipt.cleanup_error='S2_INDEPENDENT_LOCK_IDENTITY_CHANGED';}catch{receipt.cleanup_error='S2_INDEPENDENT_LOCK_CLEANUP_FAILED';}}
 }
}
// A successful restart probe reads retained state but is not a new provider
// cycle. Require explicit zero provider/object-write counters before preserving
// the remaining bounded foreground budget. This does not grant a new window.
const readOnlyDueProbe=out=>out?.exit_code===0&&out.receipt?.status==='NOT_DUE'&&['oauth','catalog','statistics','process','s3_put'].every(k=>out.receipt.counts?.[k]===0);
// Use the producer's persisted due time; never shorten it, retry failed
// cycles automatically, or extend the original acquisition authorization.
export async function runIndependentS2ForegroundV1({untilMs,maxCycles},{clock=Date.now,sleep=wait,assertCurrent,cycle,emit=()=>{}}){
 const start=clock();
 need(Number.isSafeInteger(start)&&Number.isSafeInteger(untilMs)&&untilMs>start&&untilMs-start<=72*3600000&&Number.isSafeInteger(maxCycles)&&maxCycles>=1&&maxCycles<=4,'S2_FOREGROUND_WINDOW_INVALID');
 let cycles=0,next=start,last=start;
 const done=(status,exit_code)=>({status,cycles,exit_code,test_only:true,production_authorized:false});
 while(cycles<maxCycles){
  const now=clock();
  if(!Number.isSafeInteger(now)||now<last)return done('HOLD_S2_FOREGROUND_CLOCK',2);
  last=now;
  if(now>=untilMs)return done('S2_FOREGROUND_WINDOW_ENDED',0);
  try{assertCurrent();}catch{return done('HOLD_S2_FOREGROUND_AUTHORITY',2);}
  if(next>=untilMs)return done('S2_FOREGROUND_NEXT_DUE_OUTSIDE_WINDOW',0);
  if(now<next){await sleep(Math.min(next-now,60000));continue;}
  const out=await cycle();if(!readOnlyDueProbe(out))cycles++;
  emit(out.receipt);
  if(out.exit_code!==0||!successStatuses.includes(out.receipt?.status))return done('HOLD_S2_FOREGROUND_CYCLE',2);
  next=out.receipt.result?.next_due_ms;
  if(!Number.isSafeInteger(next)||next<=now)return done('HOLD_S2_FOREGROUND_DUE_INVALID',2);
 }
 return done('S2_FOREGROUND_LIMIT_REACHED',0);
}
// One due queue for explicitly selected, independently approved fields.
// No parallel provider requests, acquisition grant renewal or scheduler install.
export async function runIndependentS2FarmForegroundV1({untilMs,maxCycles,fields},{clock=Date.now,sleep=wait,emit=()=>{}}){
 const start=clock();
 need(Number.isSafeInteger(start)&&Number.isSafeInteger(untilMs)&&untilMs>start&&untilMs-start<=72*3600000&&Number.isSafeInteger(maxCycles)&&maxCycles>=1&&maxCycles<=4&&Array.isArray(fields)&&fields.length>=1&&fields.length<=20&&new Set(fields.map(f=>f.field_id)).size===fields.length,'S2_FOREGROUND_WINDOW_INVALID');
 const rows=fields.map(f=>({field:f,cycles:0,next:start,status:'WAITING'}));
 let last=start;
 while(rows.some(r=>r.status==='WAITING')){
  const now=clock();
  if(!Number.isSafeInteger(now)||now<last){for(const r of rows)if(r.status==='WAITING')r.status='HOLD_S2_FOREGROUND_CLOCK';break;}last=now;
  for(const r of rows.filter(x=>x.status==='WAITING')){
   if(now>=untilMs||r.next>=untilMs){r.status='S2_FOREGROUND_WINDOW_ENDED';continue;}
   try{r.field.assertCurrent();}catch{r.status='HOLD_S2_FOREGROUND_AUTHORITY';}
  }
  const current=rows.filter(r=>r.status==='WAITING').sort((a,b)=>a.next-b.next);
  if(!current.length)break;
  const r=current[0];
  if(now<r.next){await sleep(Math.min(r.next-now,60000));continue;}
  try{
   const out=await r.field.cycle();if(!readOnlyDueProbe(out))r.cycles++;emit(r.field.field_id,out.receipt);
   if(out.exit_code!==0||!successStatuses.includes(out.receipt?.status)){r.status='HOLD_S2_FOREGROUND_CYCLE';continue;}
   const next=out.receipt.result?.next_due_ms;
   if(!Number.isSafeInteger(next)||next<=now){r.status='HOLD_S2_FOREGROUND_DUE_INVALID';continue;}
   r.next=next;if(r.cycles>=maxCycles)r.status='S2_FOREGROUND_LIMIT_REACHED';
  }catch{r.status='HOLD_S2_FOREGROUND_CYCLE';}
 }
 const results=rows.map(r=>({field_id:r.field.field_id,cycles:r.cycles,status:r.status}));
 return {status:results.some(r=>r.status.startsWith('HOLD'))?'HOLD_S2_FARM_FOREGROUND_PARTIAL':'S2_FARM_FOREGROUND_COMPLETE',fields:results,exit_code:results.some(r=>r.status.startsWith('HOLD'))?2:0,test_only:true,production_authorized:false};
}
export function selectedLandIdentityV1(p,profile,fid){
 const f=p.r2_farm_scope,g=p.r2_independent_farm_setup,extra=p.r2_additional_field_reads?.find(x=>x.field_id===fid);
 const base=[p.subject,p.approval_ref,p.status,p.expires_at,p.field_grants.includes('READ_FIELD_GEOMETRY')];
 if(fid===profile.field_id)return digest(base);
 const target=fid===profile.second_field_id?f?.second_access:extra;
 return digest([...base,f?.farm_id,f?.approval_ref,f?.status,f?.valid_until,g?.approval_ref??null,g?.status??null,g?.valid_until??null,target?.approval_ref,target?.status,target?.valid_until,fid===profile.second_field_id?target?.actions.includes('READ_FIELD_GEOMETRY'):true]);
}
function prepareFarmField(configPath,untilMs,fid,maxCycles){
 const old=readIndependentCustomer(configPath,fid),grantPath=acquisitionPath(old.cfgPath,old.profile,old.scope.field_id),raw=read(grantPath),g=json(raw);
 validateIndependentS2AcquisitionV1(g,old.profile,old.policy,Date.now(),fid);
 validateS2ForegroundBudgetV1(g,untilMs,maxCycles);
 const identity=selectedLandIdentityV1(old.policy,old.profile,fid);
 const assertCurrent=()=>{
  need(Date.now()<untilMs,'S2_FOREGROUND_WINDOW_ENDED');
  const next=readIndependentCustomer(configPath,fid);
  need(sha256(next.cfgBytes)===sha256(old.cfgBytes)&&selectedLandIdentityV1(next.policy,next.profile,fid)===identity&&sha256(read(grantPath))===sha256(raw),'S2_INDEPENDENT_SELECTION_CHANGED');
  validateIndependentS2AcquisitionV1(g,next.profile,next.policy,Date.now(),fid);
 };
 return {field_id:fid,approval_ref:g.approval_ref,assertCurrent,cycle:()=>executeIndependentS2CycleV1(old.cfgPath,assertCurrent,fid,true)};
}
async function startFarmForeground(configPath,validUntil,maxText,fieldText){
 need(iso(validUntil)&&/^[1-4]$/.test(maxText)&&typeof fieldText==='string','S2_FOREGROUND_WINDOW_INVALID');
 const ids=fieldText.split(',');need(ids.length>=1&&ids.length<=20&&new Set(ids).size===ids.length&&ids.every(x=>/^field_customer_[a-f0-9]{32}$/.test(x)),'S2_FOREGROUND_FIELD_SELECTION_INVALID');
 const untilMs=Date.parse(validUntil);
 const denied=fid=>({field_id:fid,assertCurrent(){throw Error('S2_INDEPENDENT_ACQUISITION_NOT_CURRENT');},cycle(){throw Error('S2_INDEPENDENT_ACQUISITION_NOT_CURRENT');}});
 const prepared=ids.map(fid=>{try{return prepareFarmField(configPath,untilMs,fid,Number(maxText));}catch{return denied(fid);}});
 const counts=new Map();for(const f of prepared)if(f.approval_ref)counts.set(f.approval_ref,(counts.get(f.approval_ref)??0)+1);
 const fields=prepared.map(f=>f.approval_ref&&counts.get(f.approval_ref)!==1?denied(f.field_id):f);
 return runIndependentS2FarmForegroundV1({untilMs,maxCycles:Number(maxText),fields},{emit:(field_id,r)=>console.log(JSON.stringify({field_id,receipt:r}))});
}
async function startForeground(configPath,validUntil,maxText,fieldId){
 need(iso(validUntil)&&/^[1-4]$/.test(maxText),'S2_FOREGROUND_WINDOW_INVALID');
 const {cfgPath,policy,profile,scope,assertLand}=readIndependentCustomer(configPath,fieldId);
 const grantPath=acquisitionPath(cfgPath,profile,scope.field_id),raw=read(grantPath),g=json(raw),untilMs=Date.parse(validUntil);
 validateIndependentS2AcquisitionV1(g,profile,policy,Date.now(),scope.field_id);
 validateS2ForegroundBudgetV1(g,untilMs,Number(maxText));
 const assertCurrent=()=>{need(Date.now()<untilMs,'S2_FOREGROUND_WINDOW_ENDED');assertLand();need(sha256(read(grantPath))===sha256(raw),'S2_INDEPENDENT_SELECTION_CHANGED');validateIndependentS2AcquisitionV1(g,profile,policy,Date.now(),scope.field_id);};
 return runIndependentS2ForegroundV1({untilMs,maxCycles:Number(maxText)},{assertCurrent,cycle:()=>executeIndependentS2CycleV1(cfgPath,assertCurrent,scope.field_id),emit:r=>console.log(JSON.stringify(r))});
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 if(['--binding','--binding-field'].includes(process.argv[2])){
  try{need(process.argv.length===(process.argv[2]==='--binding-field'?5:4),'S2_USE_BINDING_ABSOLUTE_EXISTING_CONFIG');console.log(JSON.stringify(await describeIndependentS2BindingV1(process.argv[3],process.argv[4])));}catch(e){const m=String(e?.message??'');console.log(JSON.stringify({status:'HOLD_S2_INDEPENDENT_BINDING',error_code:/^(?:S2_[A-Z0-9_]+|CUSTOMER_[A-Z0-9_]+)$/.test(m)?m:'S2_INDEPENDENT_BINDING_FAILED',test_only:true,production_authorized:false,source_authorization_created:false,source_access_verified:false}));process.exitCode=2;}
 }else if(process.argv[2]==='--foreground-farm'){
  try{need(process.argv.length===7,'S2_FOREGROUND_ARGUMENTS_INVALID');const result=await startFarmForeground(...process.argv.slice(3));console.log(JSON.stringify(result));process.exitCode=result.exit_code;}
  catch{console.log(JSON.stringify({status:'HOLD_S2_FARM_FOREGROUND_PREFLIGHT',test_only:true,production_authorized:false}));process.exitCode=2;}
 }else if(['--foreground','--foreground-field'].includes(process.argv[2])){
  try{need(process.argv.length===(process.argv[2]==='--foreground-field'?7:6),'S2_FOREGROUND_ARGUMENTS_INVALID');const result=await startForeground(...process.argv.slice(3));console.log(JSON.stringify(result));process.exitCode=result.exit_code;}
  catch{console.log(JSON.stringify({status:'HOLD_S2_FOREGROUND_PREFLIGHT',test_only:true,production_authorized:false}));process.exitCode=2;}
 }else{const runField=process.argv.length===5&&process.argv[2]==='--run-field';const {receipt,exit_code}=await executeIndependentS2CycleV1(runField||process.argv.length===4&&process.argv[2]==='--run'?process.argv[3]:null,()=>{},runField?process.argv[4]:undefined);console.log(JSON.stringify(receipt));process.exitCode=exit_code;}
}
