// End-to-end ordinary executable test, not an injected product composition.
// The child receives only a bounded isolated Owner admission and pinned
// infrastructure module. Browser enters the normal R2 product as a manager.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {lstatSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {startIsolatedManagerInfrastructureV1} from '../../../scripts/product/e2e01/manager-local-isolated-infrastructure.mjs';
import {createManagerLocalIndependentManualEffectProviderV1} from '../../../scripts/product/e2e01/manager-local-independent-manual-effect.mjs';
import {chromium,expect} from '@playwright/test';
import {createManagerBusinessInterventionLedgerV1} from './manager_business_intervention_ledger_v1.mjs';
import {d40ManualSowingOwnerAdmission} from './manager_local_manual_sowing_admission_fixture.mjs';
import {readIsolatedManagerAdmissionV1} from '../../../scripts/product/e2e01/manager-local-isolated-infrastructure.mjs';
const nativeManual=process.env.GEOX_TEST_C_NATIVE_MANUAL_HOST==='1';
const nativeRecovery=process.env.GEOX_TEST_C_NATIVE_MANUAL_RECOVERY==='1';if(nativeRecovery&&!nativeManual)throw Error('NATIVE_MANUAL_RECOVERY_REQUIRES_ISOLATION');
const effectMode=process.env.GEOX_TEST_C_MANUAL_EFFECT==='1',effectRestart=process.env.GEOX_TEST_C_MANUAL_EFFECT_RESTART==='1';if(nativeManual&&(!effectMode||effectRestart||process.env.NODE_ENV!=='test'||process.env.GEOX_RUNTIME_ENV!=='test'))throw Error('NATIVE_MANUAL_REFERENCE_TEST_BOUNDARY');if(effectRestart&&!effectMode)throw Error('MANUAL_EFFECT_RESTART_REQUIRES_ORIGINAL_EFFECT_TEST');
const intentMode=process.env.GEOX_TEST_D36_PENDING_INTENT==='1',observationMode=process.env.GEOX_TEST_D37_OBSERVATION==='1',manualMode=effectMode||process.env.GEOX_TEST_D40_MANUAL_SOWING==='1';
if([intentMode,observationMode,manualMode].filter(Boolean).length>1)throw Error('SEPARATE_INDEPENDENT_CUSTOMER_SCENARIOS_REQUIRED');
const stopFromPlan=process.env.GEOX_TEST_D45_STOP_FROM_PLAN==='1';
if(stopFromPlan&&(intentMode||observationMode||manualMode||process.env.GEOX_TEST_D31_CONTINUOUS_REFERENCE!=='1'||process.env.GEOX_TEST_D31_NO_SOURCE!=='1'))throw Error('D45_SEPARATE_EMPTY_SOURCE_REFERENCE_STOP_REQUIRED');
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE,continuous=intentMode||observationMode||manualMode||process.env.GEOX_TEST_D31_CONTINUOUS_REFERENCE==='1',sourceAbsent=continuous&&(intentMode||observationMode||manualMode||process.env.GEOX_TEST_D31_NO_SOURCE==='1'),soybean=sourceAbsent&&!observationMode&&!manualMode;
const independentPeriod=intentMode?{start_date:process.env.GEOX_TEST_D36_PERIOD_START,end_date:process.env.GEOX_TEST_D36_PERIOD_END}:null;
const canonicalDay=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
if(intentMode&&(!canonicalDay(independentPeriod.start_date)||!canonicalDay(independentPeriod.end_date)||independentPeriod.start_date>=independentPeriod.end_date))throw Error('D36_EXPLICIT_INDEPENDENT_TEST_ONLY_BUSINESS_PERIOD_REQUIRED');
const delay=ms=>new Promise(ok=>setTimeout(ok,ms));
const expires=()=>new Date(Date.now()+20*60000).toISOString();
const admission=()=>{if(manualMode)return d40ManualSowingOwnerAdmission(effectMode?{lead_ms:75000,window_ms:180000,duration_ms:90000}:{lead_ms:240000});const now=Date.now(),end=now+10*60000,flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false};return {schema:'geox.manager.local-isolated-autonomy.v1',mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-D21-local-startup',expires_at:expires(),
 max_runtime_ms:600000,farm_name:'TEST_ONLY D21 normal customer',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,reference_only:true,simulated_weather:!sourceAbsent,...(continuous?{continuous_reference:true}:{}),
 ...(observationMode?{observation_reference:{schema:'geox.local-owner-observation-reference.v1',status:'ACTIVE',approval_ref:'TEST_ONLY-D37-observation-request',valid_until_ms:end,human_support:{method_ref:'TEST_ONLY-visual-seedbed-method',access_ref:'TEST_ONLY-independent-human-access',valid_until_ms:end},source:{approval_ref:'TEST_ONLY-D37-independent-model-source',source_ref:'test:seedbed-world',version:'v1',valid_until_ms:end,world:{crop_code:'CORN',region:'NL',texture:'HEAVY_CLAY_LOAM',forecast:{start_at_ms:now+420000,end_at_ms:now+540000,depth_cm:3.5,soil_temperature_c:13,previous_soil_temperature_c:12,trafficable:true,moist_seed_zone:true,no_frost_risk:true,no_rain_access_risk:true},seedbed_observations:[{available_at_ms:now-100,seedbed_fine:null},{available_at_ms:now+180000,seedbed_fine:true}]}},...flags}}:{})};};

if(process.argv.includes('--C-independent-human-effect-host')){
 const dir=process.env.HOME;assert(effectMode&&dir&&pg);
 const privateJson=name=>{try{const path=join(dir,name),st=lstatSync(path);if(!st.isFile()||st.isSymbolicLink()||(st.mode&0o077)!==0||st.size>16384)return null;return JSON.parse(readFileSync(path,'utf8'));}catch{return null;}};
 const registeredManualEffectProvider=createManagerLocalIndependentManualEffectProviderV1({readIndependentEffectAdmission:()=>privateJson('effect-admission.json'),readIndependentAcceptance:()=>privateJson('effect-acceptance.json'),...(effectRestart||nativeRecovery?{
  // Test-only independent source custody, written by the effect provider
  // only after the original observation completed; never by the manager.
  retainIndependentCompletion:proof=>{const out=join(dir,'effect-completion.json');writeFileSync(out+'.tmp',JSON.stringify(proof),{mode:0o600,flag:'wx'});renameSync(out+'.tmp',out);},
  readIndependentCompletion:()=>privateJson('effect-completion.json')
 }: {})});
 await startIsolatedManagerInfrastructureV1({admissionPath:join(dir,'admission.json'),pglitePath:nativeRecovery?join(dir,'native-connection.json'):resolve(pg),root:process.cwd(),registeredManualEffectProvider,registeredManualEffectRestartFixture:effectRestart,registeredNativeManualReference:nativeRecovery});
}else{
test('ordinary startup admission fails closed when authority, isolation or expiry is absent',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'geox-d21-admission-'));t.after(()=>rm(dir,{recursive:true,force:true}));const file=join(dir,'admission.json');
 const write=x=>writeFile(file,JSON.stringify(x),{mode:0o600});
 const {observation_reference:unused,...baseAdmission}=admission();await write(baseAdmission);assert.equal(readIsolatedManagerAdmissionV1(file).a.reference_only,true);
 await write({...baseAdmission,continuous_reference:true,reference_only:true,simulated_weather:false});assert.equal(readIsolatedManagerAdmissionV1(file).a.continuous_reference,true);
 for(const bad of [{continuous_reference:false},{continuous_reference:true,reference_only:false},{continuous_reference:true,physical_execution:true},{continuous_reference:true,external_sources_disabled:false}]){await write({...baseAdmission,...bad});assert.throws(()=>readIsolatedManagerAdmissionV1(file),/ADMISSION_DENIED/);}
 for(const bad of [{mode:'PRODUCTION'},{physical_execution:true},{external_sources_disabled:false},{reference_only:false},{expires_at:new Date(Date.now()-1000).toISOString()},{status:'REVOKED'},{unknown:true}]){
  await write({...baseAdmission,...bad});assert.throws(()=>readIsolatedManagerAdmissionV1(file),/ADMISSION_DENIED/);
 }
 if(observationMode||manualMode){
  const candidate=admission();await write(candidate);assert.equal(readIsolatedManagerAdmissionV1(file).a.observation_reference.approval_ref,candidate.observation_reference.approval_ref);
  for(const bad of [{...candidate,continuous_reference:undefined},{...candidate,simulated_weather:true},{...candidate,observation_reference:{...candidate.observation_reference,approval_ref:candidate.approval_ref}},{...candidate,observation_reference:{...candidate.observation_reference,physical_execution:true}}]){
   await write(bad);assert.throws(()=>readIsolatedManagerAdmissionV1(file),/ADMISSION_DENIED/);
  }
  if(manualMode){
   const a=candidate.observation_reference,m=a.manual_sowing;
   for(const bad of [{...m,science_approval_ref:m.human.approval_ref},{...m,physical_execution:true},{...m,current_environment:{...m.current_environment,current_available_at_ms:a.source.world.forecast.start_at_ms-1}},{...m,human:{...m.human,throughput_seeds_per_hour:0}}]){
    await write({...candidate,observation_reference:{...a,manual_sowing:bad}});assert.throws(()=>readIsolatedManagerAdmissionV1(file),/ADMISSION_DENIED/);
   }
   await write({...candidate,observation_reference:{...a,manual_sowing:{...m,current_environment:null}}});assert.equal(readIsolatedManagerAdmissionV1(file).a.observation_reference.manual_sowing.current_environment,null);
  }
 }
});
test('normal manager executable starts with empty admitted infrastructure, one authorization and autonomous reference after logout', {skip:!pg,timeout:manualMode?1800000:continuous?590000:120000},async t=>{
 const dir=nativeRecovery?process.env.GEOX_TEST_C_NATIVE_RECOVERY_DIR:await mkdtemp(join(tmpdir(),'geox-d21-startup-'));if(nativeRecovery){const st=lstatSync(dir);assert(st.isDirectory()&&!st.isSymbolicLink()&&(st.mode&0o077)===0);}else t.after(()=>rm(dir,{recursive:true,force:true}));const file=join(dir,'admission.json');
 const approved=admission();await writeFile(file,JSON.stringify(approved),{mode:0o600});
 let effectAdmission;
 if(effectMode){const a=approved.observation_reference,m=a.manual_sowing;effectAdmission={schema:'geox.local-owner-independent-manual-effect-model.v1',status:'ACTIVE',workspace_approval_ref:approved.approval_ref,manual_request_approval_ref:a.approval_ref,effect_approval_ref:'TEST_ONLY-C-independent-effect-approval',source_ref:'TEST_ONLY-C-external-human-model-source',source_version:'v1',operation_ref:'TEST_ONLY-C-external-human-operation',material_approval_ref:m.material.approval_ref,human_approval_ref:m.human.approval_ref,seed_quality_approval_ref:m.seed_quality.approval_ref,approved_at_ms:Date.now(),valid_until_ms:a.valid_until_ms-10000,test_only:true,production_hold:true,physical_execution:false,action_authority:false};await writeFile(join(dir,'effect-admission.json'),JSON.stringify(effectAdmission),{mode:0o600});}
 const ledger=createManagerBusinessInterventionLedgerV1({scenario:manualMode?'TEST_ONLY-D40-independent-current-modeled-human-work':observationMode?'TEST_ONLY-D37-independent-observation-request':intentMode?'TEST_ONLY-D36-pending-target-real-period-normal-executable':continuous?'TEST_ONLY-D31-continuous-reference-normal-executable':'TEST_ONLY-D21-normal-executable-reference'});ledger.recordEnvironmentPrerequisite('EXPLICIT_TEST_ONLY_OWNER_ADMISSION');if(observationMode)ledger.recordEnvironmentPrerequisite('INDEPENDENT_MODELED_SOURCE_AND_HUMAN_OBSERVATION_ADMISSION', 'COMPLETED',{source_schedule_predeclared:true,no_device:true,actual_customer:false});if(manualMode)ledger.recordEnvironmentPrerequisite('INDEPENDENT_MODELED_FORECAST_CURRENT_ENVIRONMENT_SEED_LOT_MATERIAL_HUMAN_WORK_ADMISSION','COMPLETED',{predeclared_source_schedule:true,no_smart_device:true,actual_customer:false,capacity_not_dose:true});ledger.recordTechnicalAction('START_NORMAL_MANAGER_EXECUTABLE');
 let child,log='',login,address,nativeHost,nativeDb,nativeAcceptance=null;
 const launch=async()=>{
  if(nativeManual){
   const connectionFile=join(dir,'native-connection.json');
   const {bootstrapManagerLocalIsolatedI1DatabaseV1,openManagerLocalIsolatedI1DatabaseV1}=await import('../../../scripts/product/e2e01/manager-local-isolated-i1-database.mjs');
   await bootstrapManagerLocalIsolatedI1DatabaseV1({adminPassword:readFileSync(process.env.GEOX_NATIVE_REF_ADMIN_PASSWORD_FILE,'utf8').trim(),connectionFile,root:process.cwd(),referenceManual:true});
   nativeDb=await openManagerLocalIsolatedI1DatabaseV1({connectionFile,referenceManual:true});
   t.after(()=>nativeDb.close());
   const originalLog=console.log;console.log=(...xs)=>{log+=xs.join(' ')+'\n';if(!String(xs[0]).startsWith('LOGIN_URL='))originalLog(...xs);};
   t.after(()=>{console.log=originalLog;});
   const registeredManualEffectProvider=createManagerLocalIndependentManualEffectProviderV1({readIndependentEffectAdmission:()=>effectAdmission,readIndependentAcceptance:()=>nativeAcceptance,...(nativeRecovery?{
    retainIndependentCompletion:proof=>{const out=join(dir,'effect-completion.json');writeFileSync(out+'.tmp',JSON.stringify(proof),{mode:0o600,flag:'wx'});renameSync(out+'.tmp',out);},
    readIndependentCompletion:()=>{try{return JSON.parse(readFileSync(join(dir,'effect-completion.json'),'utf8'));}catch{return null;}}
   }:{})});
   nativeHost=await startIsolatedManagerInfrastructureV1({admissionPath:file,pglitePath:connectionFile,root:process.cwd(),registeredNativeManualReference:true,registeredManualEffectProvider});
   t.after(()=>nativeHost.stop());
   login=/LOGIN_URL=(http:\/\/127\.0\.0\.1:\d+\/auth\/login\?ticket=[a-f0-9]{64})\n/.exec(log)?.[1];assert(login);address=new URL(login).origin;return;
  }
  const proc=spawn(process.execPath,effectMode?['--import','tsx',new URL(import.meta.url).pathname,'--C-independent-human-effect-host']:['--import','tsx','scripts/product/e2e01/manager-local.mjs','--isolated-autonomy-test-only',file,resolve(pg)],{cwd:process.cwd(),env:{PATH:process.env.PATH,HOME:dir,NODE_ENV:'test',...(effectMode?{GEOX_TEST_C_MANUAL_EFFECT:'1',GEOX_TEST_SOWING_PGLITE_MODULE:pg,...(effectRestart?{GEOX_TEST_C_MANUAL_EFFECT_RESTART:'1'}:{})}:{}),GEOX_TEST_ISOLATED_MANAGER_EPHEMERAL_PORT:'1',...(continuous&&!sourceAbsent?{GEOX_TEST_SIMULATED_WEATHER_WARMUP_MS:'90000'}:{})},stdio:['ignore','pipe','pipe']});
  child=proc;let local='';
  const readyPromise=new Promise((ok,fail)=>{const timer=setTimeout(()=>fail(Error('STARTUP_NOT_READY '+local.replace(/ticket=[a-f0-9]+/g,'ticket=REDACTED'))),20000);const seen=b=>{local+=b.toString();log+=b.toString();const m=/LOGIN_URL=(http:\/\/127\.0\.0\.1:\d+\/auth\/login\?ticket=[a-f0-9]{64})\n/.exec(local);if(m){clearTimeout(timer);ok(m[1]);}};proc.stdout.on('data',seen);proc.stderr.on('data',seen);proc.once('exit',(code)=>{clearTimeout(timer);fail(Error('STARTUP_EXIT_'+code+' '+local.replace(/ticket=[a-f0-9]+/g,'ticket=REDACTED')));});});
  t.after(async()=>{if(proc.exitCode===null&&proc.signalCode===null){proc.kill('SIGTERM');await Promise.race([once(proc,'exit'),delay(3000)]);if(proc.exitCode===null&&proc.signalCode===null)proc.kill('SIGKILL');}});
  login=await readyPromise;address=new URL(login).origin;assert.match(local,/PASS_ISOLATED_MANAGER_NORMAL_STARTUP/);
 };
 await launch();
 const browser=await chromium.launch({executablePath:process.env.GEOX_TEST_MANAGER_CHROMIUM_EXECUTABLE,headless:true,args:['--no-sandbox']});t.after(()=>browser.close());
 // Read-only network observation distinguishes an actual rejected/stalled
 // native read from an assertion that starts while the existing screen loads.
 // Never retain response bodies, request URLs with arbitrary query or tickets.
 const readTrace=[];
 const traceRead=(request,status,error=null)=>{
  if(!manualMode||request.method()!=='GET')return;
  const u=new URL(request.url());if(u.origin!==address||!u.pathname.startsWith('/api/v1/manager/'))return;
  const timing=request.timing();
  readTrace.push({at_ms:Date.now(),path:u.pathname,view:u.searchParams.get('view')==='production-plan'?'production-plan':null,
   fact_id:u.searchParams.get('fact_id')??null,status,error:error?'READ_REQUEST_FAILED':null,
   response_start_ms:timing.responseStart>=0?Math.round(timing.responseStart):null});
  if(readTrace.length>500)readTrace.shift();
 };
 const createContext=async()=>{const c=await browser.newContext({viewport:{width:1440,height:1000},...(manualMode?{timezoneId:"UTC"}:{})});ledger.attachBrowserContext(c,{origin:address});if(manualMode){c.on('response',r=>traceRead(r.request(),r.status()));c.on('requestfailed',r=>traceRead(r,null,true));}await c.route('**/*',r=>new URL(r.request().url()).origin===address?r.continue():r.abort());return c;};
 let context=await createContext();let page=await context.newPage();page.setDefaultTimeout(12000);
 const action=name=>page.getByRole('button',{name,exact:true}),rect=name=>page.getByRole('region',{name,exact:true}),day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
 await page.goto(login);
 await page.getByLabel('第一块田名称').fill('TEST_ONLY D21田块');
 let registered=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/manager/fields'&&r.request().method()==='POST');
 await action('确认登记第一块田').click();const registration=await registered;assert.equal(registration.status(),200);const registeredField=(await registration.json()).field_id;ledger.recordManagerInputAction('FIELD_REGISTRATION',{channel:'BROWSER_UI'});
 await action('打开首块田边界').click();const land=rect('田块档案');
 const dx=effectMode?0.00015:0.003,dy=effectMode?0.0001:0.003;const polygon={type:'Polygon',coordinates:[[[5.2,52.1],[5.2+dx,52.1],[5.2+dx,52.1+dy],[5.2,52.1+dy],[5.2,52.1]]]};
 await land.getByLabel('选择边界文件',{exact:true}).setInputFiles({name:'TEST_ONLY-boundary.geojson',mimeType:'application/geo+json',buffer:Buffer.from(JSON.stringify(polygon))});
 ledger.recordManagerInputAction('FIELD_BOUNDARY_FILE_INPUT',{channel:'BROWSER_UI'});await land.getByRole('button',{name:'确认保存边界',exact:true}).click();await expect(land.getByText(/边界已保存并完成原生回读/)).toBeVisible();ledger.recordManagerInputAction('FIELD_BOUNDARY_SAVE',{channel:'BROWSER_UI'});
 const nav=()=>page.getByRole('navigation',{name:'田块工作区导航'});await nav().getByRole('button',{name:'生产季计划',exact:true}).click();await action(soybean?'已确定大豆 · 新建计划季':'已确定玉米 · 新建计划季').click();
 if(!intentMode){await page.getByLabel('计划开始日期').fill(day(-1));await page.getByLabel('计划结束日期').fill(day(130));}
 await page.getByText('补充生产目标与品种（选填）',{exact:true}).click();
 await page.getByLabel('计划收获商品',{exact:true}).selectOption(soybean?'SOYBEAN_GRAIN':'GRAIN_MAIZE');await page.getByLabel('目标产量 t/ha').fill(soybean?'3':'10');if(observationMode||manualMode)await page.getByLabel('计划种植面积 ha').fill(effectMode?'0.01':'1');
 let p,intentEvidence=null;
 if(intentMode){
  assert.equal(await page.getByLabel('计划开始日期').inputValue(),'');assert.equal(await page.getByLabel('计划结束日期').inputValue(),'');
  ledger.recordManagerInputAction('PRODUCTION_GOAL_INPUT',{channel:'BROWSER_UI',detail:{crop:'SOYBEAN',yield_target_basis:'SOYBEAN_GRAIN',date_known:false}});
  const targetResponse=page.waitForResponse(r=>/\/programs$/.test(new URL(r.url()).pathname)&&r.request().method()==='POST'&&r.request().postDataJSON()?.intent_only===true);
  await page.evaluate(()=>{window.__pendingTargetActions={save_clicks:0,continue_clicks:0,date_input_events:0};document.addEventListener('click',e=>{const name=e.target instanceof Element?e.target.closest('button')?.textContent?.trim():null;if(name==='先保存生产目标（日期待定）')window.__pendingTargetActions.save_clicks++;if(name==='继续这份生产目标')window.__pendingTargetActions.continue_clicks++;},true);for(const event of ['input','change'])document.addEventListener(event,e=>{if(e.target instanceof HTMLInputElement&&['计划开始日期','计划结束日期'].includes(e.target.getAttribute('aria-label')))window.__pendingTargetActions.date_input_events++;},true);});
  const intentWrites=[];const intentWriteObserver=r=>{if(/\/programs(?:\/[^/]+)?$/.test(new URL(r.url()).pathname)&&['POST','PUT'].includes(r.method()))intentWrites.push({method:r.method(),payload:r.postDataJSON()});};page.on('request',intentWriteObserver);
  await action('先保存生产目标（日期待定）').click();
  const target=await targetResponse;assert.equal(target.status(),200);const submitted=target.request().postDataJSON(),intent=(await target.json()).item;
  assert.equal(Object.hasOwn(submitted,'season_id'),false);assert.equal(Object.hasOwn(submitted,'planned_season_period'),false);assert.equal(Object.hasOwn(submitted,'active_season_intake'),false);
  assert.equal(intent.payload.status,'INTENT_ONLY');assert.equal(intent.payload.field_id,registeredField);assert.equal(intent.payload.crop_code,'SOYBEAN');assert.equal(intent.payload.targets.yield_kg_per_ha,3000);assert.equal(Object.hasOwn(intent.payload,'season_id'),false);assert.equal(intent.payload.action_authority,false);
  ledger.recordManagerInputAction('PRODUCTION_TARGET_INTENT_SAVE',{channel:'BROWSER_UI'});
  const catalogUri='/api/v1/manager/fields/'+registeredField+'/programs',workUri=catalogUri+'/'+intent.payload.program_id;
  const readCatalog=()=>page.evaluate(path=>fetch(path).then(async r=>({status:r.status,item:(await r.json()).item})),catalogUri);
  const assertUnbound=async()=>{
   const read=await readCatalog();assert.equal(read.status,200);assert.deepEqual(read.item.programs,[]);assert.deepEqual(read.item.seasons,[]);
   assert.equal(read.item.pending_intents.length,1);assert.equal(read.item.pending_intents[0].fact_id,intent.fact_id);assert.equal(read.item.pending_intents[0].payload.program_id,intent.payload.program_id);
   assert.equal(await page.evaluate(path=>fetch(path).then(r=>r.status),workUri),404);
   assert.equal(await page.evaluate(path=>fetch(path).then(r=>r.status),workUri+'/autonomous-trial'),404);
   await expect(action('批准并开始自主试运行')).toHaveCount(0);
  };
  await expect(rect('已保存待确定作物季的生产目标')).toBeVisible();await assertUnbound();
  await expect(page.getByText(/目标不需要重复录入/)).toBeVisible();await expect(page.getByLabel('目标产量 t/ha')).toHaveCount(0);
  await expect(page.getByLabel('计划开始日期')).toHaveValue('');await expect(page.getByLabel('计划结束日期')).toHaveValue('');await expect(action('保存种植方案')).toBeDisabled();
  const pendingTargetActions=await page.evaluate(()=>window.__pendingTargetActions);assert.deepEqual(pendingTargetActions,{save_clicks:1,continue_clicks:0,date_input_events:0});
  assert.deepEqual(intentWrites.map(x=>[x.method,x.payload.intent_only]),[['POST',true]]);page.off('request',intentWriteObserver);
  console.log('PASS_IMMEDIATE_RETAINED_TARGET_NO_CONTINUE_CLICK_OR_BIND',JSON.stringify({...pendingTargetActions,posts:1,puts:0}));
  await action('退出登录').click();await expect(page.getByRole('link',{name:'经理登录'})).toBeVisible();await context.close();
  ledger.recordTechnicalAction('REOPEN_ORDINARY_MANAGER_TO_VERIFY_PENDING_TARGET',{no_runtime_started:true});
  context=await createContext();page=await context.newPage();page.setDefaultTimeout(12000);await page.goto(login);
  await page.getByRole('navigation',{name:'GEOX 五产品导航'}).getByRole('button',{name:'FOP 生产计划与工作经营',exact:true}).click();
  await nav().getByRole('button',{name:'生产季计划',exact:true}).click();
  await expect(rect('已保存待确定作物季的生产目标')).toBeVisible();await assertUnbound();
  await expect(page.getByText(/目标不需要重复录入/)).toHaveCount(0);
  await rect('已保存待确定作物季的生产目标').getByRole('button',{name:'继续这份生产目标',exact:true}).click();
  await expect(page.getByText(/目标不需要重复录入/)).toBeVisible();await expect(page.getByLabel('目标产量 t/ha')).toHaveCount(0);
  // Known TEST_ONLY business period independently supplied before run by owner/test fixture.
  // It is not a planting or harvesting date, not obtained from a model or guessed by the manager.
  ledger.recordEnvironmentPrerequisite('INDEPENDENT_TEST_ONLY_BUSINESS_PERIOD','COMPLETED',{period:independentPeriod,actual_sowing_date_known:false,real_customer_period:false});
  await page.getByLabel('计划开始日期').fill(independentPeriod.start_date);await page.getByLabel('计划结束日期').fill(independentPeriod.end_date);
  ledger.recordManagerInputAction('BUSINESS_PERIOD_INPUT',{channel:'BROWSER_UI',detail:{independently_supplied:true,scientific_sowing_date:false}});
  const bindResponse=page.waitForResponse(r=>new URL(r.url()).pathname===workUri&&r.request().method()==='PUT'&&r.request().postDataJSON()?.bind_intent===true);
  await action('保存种植方案').click();const bind=await bindResponse;assert.equal(bind.status(),200);
  const command=bind.request().postDataJSON();assert.equal(command.expected_fact_id,intent.fact_id);assert.deepEqual(command.planned_season_period,independentPeriod);assert.equal(Object.hasOwn(command,'goal_profile'),false);assert.equal(Object.hasOwn(command,'manager_reported_sowing'),false);
  p=(await bind.json()).item;assert.equal(p.payload.program_id,intent.payload.program_id);assert.equal(p.payload.intent_predecessor_fact_id,intent.fact_id);assert.equal(p.payload.status,'DRAFT');assert.notEqual(p.fact_id,intent.fact_id);assert.deepEqual(p.payload.targets,intent.payload.targets);assert.deepEqual(p.payload.execution_policy,{mode:'approval_required',auto_execute_allowed_task_types:[]});
  ledger.recordManagerInputAction('PRODUCTION_TARGET_BIND_REAL_SEASON',{channel:'BROWSER_UI'});
  await expect(rect('已保存待确定作物季的生产目标')).toHaveCount(0);
  const bound=await readCatalog();assert.equal(bound.status,200);assert.deepEqual(bound.item.pending_intents,[]);assert.equal(bound.item.programs.length,1);assert.equal(bound.item.programs[0].fact_id,p.fact_id);assert.equal(bound.item.seasons.length,1);assert.equal(bound.item.seasons[0].season_id,p.payload.season_id);assert.equal(bound.item.seasons[0].start_date,independentPeriod.start_date);assert.equal(bound.item.seasons[0].end_date,independentPeriod.end_date);
  intentEvidence={immediate_retained_target_actions:pendingTargetActions,explicit_continue_after_relogin:true,no_immediate_bind_request:true,pending_readback_before_and_after_relogin:true,no_actual_program_or_season_before_binding:true,no_runtime_start_before_binding:true,pending_program_id:intent.payload.program_id,pending_fact_id:intent.fact_id,actual_program_id:p.payload.program_id,actual_program_fact_id:p.fact_id,intent_predecessor_fact_id:p.payload.intent_predecessor_fact_id,real_test_business_period:independentPeriod,actual_sowing_claim:false,browser_readback_actual_programs_after_binding:1,browser_readback_actual_seasons_after_binding:1};
 }else{
  const planResponse=page.waitForResponse(r=>/\/programs$/.test(new URL(r.url()).pathname)&&r.request().method()==='POST');
  await action('保存种植方案').click();const response=await planResponse;assert.equal(response.status(),200);p=(await response.json()).item;
  ledger.recordManagerInputAction('PRODUCTION_PLAN_AND_SEASON_SAVE',{channel:'BROWSER_UI'});
 }
 assert.equal(p.payload.targets.yield_kg_per_ha,soybean?3000:10000);assert.equal(p.payload.crop_code,soybean?'SOYBEAN':'CORN');
 const prefix='/api/v1/manager/fields/'+p.payload.field_id,uri=prefix+'/programs/'+p.payload.program_id+'/autonomous-trial',seedUri=prefix+'/seasons/'+p.payload.season_id+'/production-inputs';
 await action('拍照补充种子标签').click();const seed=rect('种子资料');await expect(seed.getByRole('region',{name:'扫描种子标签'}).locator('input[type=file]')).toBeVisible();
 const preview=page.waitForResponse(r=>new URL(r.url()).pathname===seedUri&&r.request().method()==='POST'&&r.request().postDataJSON()?.mode==='PREVIEW_SEED_LABEL');
 await seed.getByRole('region',{name:'扫描种子标签'}).locator('input[type=file]').setInputFiles(new URL(soybean?'./fixtures/TEST_ONLY-SOYBEAN-PHONE.jpg':'./fixtures/TEST_ONLY-MAIZE-FAO-PHONE.jpg',import.meta.url).pathname);
 const observed=await preview;assert.equal(observed.status(),200);const recognized=(await observed.json()).item;assert.equal(recognized.crop_hint,soybean?'SOYBEAN':'MAIZE');ledger.recordManagerInputAction('SEED_PHOTO_INPUT',{channel:'BROWSER_UI'});
 await expect(seed.getByText('标签内容已识别，请一次核对后保存。',{exact:true})).toBeVisible();await seed.getByRole('button',{name:'保存资料',exact:true}).click();await expect(seed.getByText('已保存并回读确认')).toBeVisible();ledger.recordManagerInputAction('SEED_CONFIRMATION',{channel:'BROWSER_UI'});
 await nav().getByRole('button',{name:'生产季计划',exact:true}).click();
 const life=()=>rect('自主试运行授权与状态');
 await expect(life().getByText(manualMode?/全部自动作业额度为零/:/全部作业额度为零/)).toBeVisible();if(manualMode)await expect(life().locator('[aria-label="本次人工工作请求范围"]')).toBeVisible();const start=page.waitForResponse(r=>new URL(r.url()).pathname===uri&&r.request().method()==='POST');
 await life().getByRole('button',{name:'批准并开始自主试运行',exact:true}).click();const initial=(await(await start).json()).item;assert.equal(initial.state,'RUNNING');assert.equal(initial.reference_only,true);if(continuous){assert.equal(initial.continuous_reference,true);assert.equal(initial.max_model_operations,0);assert.equal(initial.max_model_water_m3,0);}ledger.recordManagerInputAction('START_AUTHORIZATION',{channel:'BROWSER_UI'});
 const read=async()=>page.evaluate(uri=>fetch(uri).then(r=>r.json()).then(x=>x.item),uri);
 if(manualMode){
  const partial={status:'INCOMPLETE_D40_NORMAL_MANUAL_WORK_REQUEST_TEST_ONLY',program_fact_id:p.fact_id,
   stage:'START_ACKNOWLEDGED',start_state:initial.state,feedback_observed:false,terminal_state:null,
   action_authority:false,physical_execution:false,actual_effect:null,actual_consumption:null,actual_operating_result:null,production_hold:true,test_only:true};
  const partialPath=process.env.GEOX_TEST_D40_STARTUP_OUTPUT?process.env.GEOX_TEST_D40_STARTUP_OUTPUT+'.partial.json':null;
  const savePartial=async()=>{if(partialPath)await writeFile(partialPath,JSON.stringify({...partial,
   read_trace:readTrace,ledger:ledger.summarize({observed_business_scope:'PARTIAL_NORMAL_EXECUTABLE_CURRENT_MODELED_HUMAN_WORK',actual_business_complete:false})},null,2),{mode:0o600});};
  try{
  assert.equal(initial.manual_work_request,true);assert.equal(initial.max_model_operations,0);assert.equal(initial.max_model_water_m3,0);
  await savePartial();
  const workPath=prefix+'/programs/'+p.payload.program_id+'/production-measures',world=approved.observation_reference.manual_sowing,forecast=approved.observation_reference.source.world.forecast;
  const markers=kind=>log.split('\n').filter(line=>line.startsWith(kind+' ')).map(line=>JSON.parse(line.slice(kind.length+1))).filter(r=>r.program_fact_id===p.fact_id);
  const until=async(fn,deadline,reason)=>{while(Date.now()<deadline){const v=await fn();if(v)return v;await delay(500);}throw Error(reason);};
  const readWorks=()=>page.evaluate(path=>fetch(path).then(async r=>({status:r.status,item:(await r.json()).item})),workPath);
  const before=await until(async()=>{const q=await read();return q?.manual_request_review?.retained_sowing_arrangement?q:null;},forecast.start_at_ms-15000,'D40_NO_RETAINED_ORIGINAL_FUTURE_ARRANGEMENT');
  assert.equal(before.manual_request_review.work_ids.length,0);assert.equal(before.manual_request_review.action_authority,false);assert.equal((await readWorks()).status,200);assert.equal((await readWorks()).item.length,0);
  const priorBasis=before.manual_request_review.retained_sowing_arrangement;
  Object.assign(partial,{stage:'RETAINED_FUTURE_ARRANGEMENT',prior_basis:priorBasis,prior_review:before.manual_request_review});await savePartial();
  await action('退出登录').click();await expect(page.getByRole('link',{name:'经理登录'})).toBeVisible();await context.close();
  const mutationCount=()=>log.split('\n').filter(l=>l.startsWith('{"event":"ISOLATED_API_MUTATION_RESPONSE"')).length,closedBefore=mutationCount();
  ledger.beginBackground({browser_closed:true,session_logged_out:true});
  const current=await until(async()=>markers('D40_MANUAL_CURRENT_REFERENCE_READY').find(r=>r.prior_basis_fact_id===priorBasis.basis_fact_id),forecast.start_at_ms+60000,'D40_NO_INDEPENDENT_CURRENT_REFERENCE');
  assert.equal(current.action_authority,false);assert.equal(current.test_only,true);assert.equal(mutationCount(),closedBefore);
  const rawSources=markers('D40_MANUAL_MODEL_SOURCE_RETAINED');assert.deepEqual(rawSources.map(x=>x.tag).sort(),['CURRENT_ENVIRONMENT','CURRENT_NORMALIZED','HUMAN','MATERIAL','PREVIOUS_NORMALIZED','PREVIOUS_TEMPERATURE','SEED_LOT']);assert.equal(new Set(rawSources.map(x=>x.fact_id)).size,7);assert(rawSources.every(x=>x.test_only===true&&x.action_authority===false&&/^[a-f0-9]{64}$/.test(x.content_sha256)));
  assert(rawSources.find(x=>x.tag==='PREVIOUS_TEMPERATURE').observed_at_ms<forecast.start_at_ms);assert(rawSources.find(x=>x.tag==='CURRENT_ENVIRONMENT').observed_at_ms>=world.current_environment.current_available_at_ms);ledger.endBackground();
  Object.assign(partial,{stage:'INDEPENDENT_CURRENT_SOURCE_RETAINED',independent_sources:rawSources,current_reference:current,background_isolated_server_api_mutations:mutationCount()-closedBefore});await savePartial();
  const open=async()=>{context=await createContext();page=await context.newPage();page.setDefaultTimeout(20000);await page.goto(login);};
  if(nativeManual){
   // Independent observer only reads the original system-generated request.
   // The manager logs out before this point and does not reopen to relay it.
   const work=await until(async()=>{const rows=(await nativeDb.readerPool.query("SELECT fact_id,record_json FROM public.facts WHERE source='manager/field-program/production-measure/v1' AND record_json#>>'{payload,work_draft,program_fact_id}'=$1",[p.fact_id])).rows;return rows.length===1?rows[0]:null;},forecast.start_at_ms+90000,'NATIVE_C_ORIGINAL_WORK_NOT_PUBLISHED');
   const draft=work.record_json.payload.work_draft,origin=draft.autonomous_creation,m=origin.manual_request,workId=work.fact_id;
   assert.equal(draft.action_authority,false);assert.equal(m.requested_quantity,current.quantity);assert.equal(m.release.reference_sha256,current.reference_sha256);assert.equal(origin.basis_fact_id,priorBasis.basis_fact_id);
   const {default:Fastify}=await import('fastify'),{registerCoreModule}=await import('../src/modules/core/registerCoreModule.ts'),{registerHumanExecutorV1Routes}=await import('../src/routes/human_executors_v1.ts'),{registerAoActV1Routes}=await import('../src/routes/control_ao_act.ts'),{registerApprovalRequestV1Routes}=await import('../src/routes/control_approval_request_v1.ts'),{registerAuthV1Routes}=await import('../src/routes/auth_v1.ts');
   const control=Fastify();t.after(()=>control.close());registerCoreModule(control);
   const scope=Object.fromEntries(['tenant_id','project_id','group_id','field_id','season_id','program_id'].map(k=>[k,p.payload[k]]));
   const actor=(role,id,scopes)=>({token:'native-c-isolated-token-'+id,token_id:'native-c-isolated-id-'+id,actor_id:id,role,revoked:false,tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,allowed_field_ids:[scope.field_id],scopes});
   const tokens=[actor('admin','directory-owner',['devices.write']),actor('agronomist','requester',['prescription.submit_approval']),actor('approver','independent-approver',['approval.decide']),actor('operator','authorized-dispatcher',['action.task.create','action.task.dispatch']),actor('operator','named-worker',['action.read','action.task.dispatch','ao_act.receipt.write','action.receipt.submit'])];
   const oldJson=process.env.GEOX_TOKENS_JSON,oldInternal=process.env.GEOX_INTERNAL_TASK_ISSUER_TOKEN;
   process.env.GEOX_TOKENS_JSON=JSON.stringify({version:'ao_act_tokens_v0',tokens});process.env.GEOX_INTERNAL_TASK_ISSUER_TOKEN=tokens[3].token;
   t.after(()=>{if(oldJson===undefined)delete process.env.GEOX_TOKENS_JSON;else process.env.GEOX_TOKENS_JSON=oldJson;if(oldInternal===undefined)delete process.env.GEOX_INTERNAL_TASK_ISSUER_TOKEN;else process.env.GEOX_INTERNAL_TASK_ISSUER_TOKEN=oldInternal;});
   registerHumanExecutorV1Routes(control,nativeDb.writerPool,nativeHost.manualAssignmentPort);registerAoActV1Routes(control,nativeDb.writerPool);registerApprovalRequestV1Routes(control,nativeDb.writerPool);registerAuthV1Routes(control);
   const base=await control.listen({host:'127.0.0.1',port:0});
   const request=async(i,method,url,payload)=>{const r=await fetch(base+url,{method,headers:{authorization:'Bearer '+tokens[i].token,'content-type':'application/json'},...(payload===undefined?{}:{body:JSON.stringify(payload)})});return {statusCode:r.status,body:await r.text()};};
   const good=async(...args)=>{const r=await request(...args);assert.equal(r.statusCode,200,r.body);return JSON.parse(r.body);};
   await good(0,'POST','/api/v1/human-executors',{executor_id:'named-worker',display_name:'isolated worker',status:'ACTIVE',capabilities:['SOWING']});
   const proof=await nativeHost.manualAssignmentPort.readCurrent(workId);assert(proof,'NORMAL_HOST_CURRENT_MANUAL_ASSIGNMENT_PROOF');assert.equal(proof.lease.permit.isolated_principal,'geox_i1_isolated_manager_v1');assert.equal(proof.qualification_sha256,m.qualification_sha256);
   const assignment_id='fop_wa_'+createHash('sha256').update(workId).digest('hex'),link={work_fact_id:workId,program_fact_id:p.fact_id,qualification_sha256:m.qualification_sha256,executor_id:'named-worker'},path='/api/v1/work-assignments',window=origin.conditional_window;
   const proposed={...scope,issuer:{kind:'human',id:'requester',namespace:'fixture'},action_type:'SEED',target:{kind:'field',ref:scope.field_id},time_window:{start_ts:window.start_ms,end_ts:window.end_ms},parameter_schema:{keys:[{name:'seed_count',type:'number'}]},parameters:{seed_count:m.requested_quantity},constraints:{},meta:{program_id:scope.program_id,season_id:scope.season_id,field_id:scope.field_id,allow_auto_task_issue:true,fop_manual_work_ref:link}};
   const pending=await good(1,'POST','/api/v1/approvals/request',proposed);
   const body={assignment_id,act_task_id:'not-yet-approved',executor_id:'named-worker',origin_ref_id:workId};assert.equal((await request(3,'POST',path,body)).statusCode,409);
   const approvedTask=await good(2,'POST','/api/v1/approvals/approve',{request_id:pending.request_id,program_id:scope.program_id,season_id:scope.season_id,field_id:scope.field_id,decision:'APPROVE'});
   assert(approvedTask.act_task_id);body.act_task_id=approvedTask.act_task_id;
   const answer=await good(3,'POST',path,body);assert.equal(answer.assignment.executor_id,'named-worker');
   assert.equal((await good(4,'POST','/api/v1/auth/login',{token:tokens[4].token})).actor_id,'named-worker');
   await good(4,'POST',path+'/'+assignment_id+'/accept',{});assert.equal((await good(3,'POST',path,body)).assignment.status,'ACCEPTED');await good(4,'POST',path+'/'+assignment_id+'/arrive',{});
   const worker=await good(4,'GET',path+'/'+assignment_id);assert.equal(worker.assignment.status,'ARRIVED');
   const started=worker.assignment.updated_ts_ms;assert(Number.isSafeInteger(started));
   nativeAcceptance={schema:'geox.independent-modeled-human-acceptance.v1',approval_ref:effectAdmission.effect_approval_ref,operation_ref:effectAdmission.operation_ref,program_fact_id:p.fact_id,work_id:workId,request_qualification_sha256:m.qualification_sha256,accepted_at_ms:Date.now(),test_only:true,production_hold:true,physical_execution:false,action_authority:false};
   if(nativeRecovery)await writeFile(join(dir,'effect-acceptance.json'),JSON.stringify(nativeAcceptance),{mode:0o600,flag:'wx'});
   const independent=await until(()=>markers('C_INDEPENDENT_MODELED_HUMAN_EFFECT_RETAINED').find(x=>x.work_id===workId),window.end_ms-15000,'NATIVE_C_INDEPENDENT_EFFECT_NOT_RETAINED');
   const completed=Date.parse(independent.completed_at),quantity=independent.placed_seeds;
   const submitted=await good(4,'POST',path+'/'+assignment_id+'/submit',{status:'executed',execution_time:{start_ts:started,end_ts:completed},execution_coverage:{kind:'field',ref:scope.field_id},labor:{duration_minutes:Math.max(1,Math.ceil((completed-started)/60000)),worker_count:1},resource_usage:{consumables:[{name:'种子',amount:quantity,unit:'SEEDS'}]},observed_parameters:{seed_count:quantity},logs_refs:[{kind:'manual_ref',ref:'isolated-worker-observation'}],exception:{type:'NONE'}});
   assert(submitted.receipt_fact_id);assert.equal(submitted.status,'SUBMITTED');
   const readCheckpoint=async()=>{const rows=(await nativeDb.readerPool.query("SELECT record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,program_fact_id}'=$1 AND record_json#>>'{payload,kind}'='CHECKPOINT' ORDER BY (record_json#>>'{payload,body,event,revision}')::int DESC LIMIT 1",[p.fact_id])).rows;return rows[0]?.record_json?.payload?.body?.event?.checkpoint;};
   const settled=await until(async()=>{const cp=await readCheckpoint();const e=cp?.draft_result?.verified_modeled_effects?.[0];return e?.worker_receipt?.receipt_fact_id===submitted.receipt_fact_id?{cp,e}:null;},window.end_ms,'NATIVE_C_NORMAL_HOST_DID_NOT_CONSUME_WORKER_RECEIPT');
   assert.equal(settled.e.modeled_quantity,quantity);assert.equal(settled.e.source_facts.length,3);assert.equal(settled.e.actual_quantity,null);assert.equal(settled.cp.draft_result.work_ids.length,0);assert.equal(mutationCount(),closedBefore);
   const next=await until(async()=>{const cp=await readCheckpoint();return cp?.revision>settled.cp.revision&&cp.draft_result?.verified_modeled_effects?.[0]?.effect_sha256===settled.e.effect_sha256?cp:null;},window.end_ms,'NATIVE_C_NEXT_AUTONOMOUS_RECHECK_NOT_PROVED');
   assert.equal(next.draft_result.work_ids.length,0);const managerBackgroundMutations=mutationCount()-closedBefore;assert.equal(managerBackgroundMutations,0);
   assert.equal((await nativeDb.readerPool.query("SELECT count(*)::int n FROM public.facts WHERE source='manager/field-program/production-measure-review/v1'")).rows[0].n,0);
   await open();const final=await read();assert.equal(final.program_fact_id,p.fact_id);assert.equal(final.manual_request_review.verified_modeled_effects[0].worker_receipt.receipt_fact_id,submitted.receipt_fact_id);
   const reviewPath=workPath+'/'+workId+'/review',view=await page.evaluate(path=>fetch(path).then(r=>r.json()).then(x=>x.item),reviewPath);assert.equal(view.worker_assignment_status,'SUBMITTED');assert.equal(view.editable,false);
   const result={status:'PASS_NORMAL_NATIVE_REFERENCE_HOST_WORKER_EFFECT_NEXT_RECHECK_TEST_ONLY',actual_manager_start_authorizations:1,manager_feedback:0,manager_background_mutations:managerBackgroundMutations,work_id:workId,worker_receipt:submitted.receipt_fact_id,quantity,source_facts:3,verified_revision:settled.cp.revision,next_revision:next.revision,actual_quantity:null,physical_execution:false,actual_business_complete:false};
   console.log(JSON.stringify(result));if(process.env.GEOX_TEST_C_NATIVE_RESULT)await writeFile(process.env.GEOX_TEST_C_NATIVE_RESULT,JSON.stringify(result,null,2));
   if(nativeRecovery){
    // A separate recovery process must see the same original source custody
    // and database, never an orderly STOP or a fresh START authorization.
    await browser.close();
    await writeFile(join(dir,'crash-proof.json'),JSON.stringify({...result,process_id:process.pid}),{mode:0o600,flag:'wx'});
    process.kill(process.pid,'SIGKILL');
   }
   return;
  }
  await open();
  const published=await until(async()=>{const x=await readWorks();assert.equal(x.status,200);const w=x.item.find(r=>r.draft?.autonomous_creation?.manual_request?.release);return w?{w,count:x.item.length}:null;},forecast.start_at_ms+90000,'D40_NO_ORIGINAL_MANUAL_WORK_REQUEST');
  const w=published.w,origin=w.draft.autonomous_creation,m=origin.manual_request;
  assert.equal(published.count,1);assert.equal(origin.program_fact_id,p.fact_id);assert.equal(origin.basis_fact_id,priorBasis.basis_fact_id);assert.equal(m.release.reference_sha256,current.reference_sha256);assert.equal(m.requested_quantity,current.quantity);if(effectMode)assert.equal(m.requested_quantity,875);assert.equal(m.quantity_unit,'SEEDS');assert.equal(w.draft.action_authority,false);assert.equal(m.physical_execution,false);
  const reviewPath=workPath+'/'+w.fact_id+'/review';
  Object.assign(partial,{stage:'SYSTEM_RELEASED_REQUEST_READ_BACK',request_fact_id:w.fact_id,work_count:published.count,requested_quantity:m.requested_quantity,quantity_unit:m.quantity_unit,release:m.release,window:origin.conditional_window,request_action_authority:w.draft.action_authority});await savePartial();
  const openManualCard=async()=>{
   // Navigation to this exact existing work opens the original scoped plan.
   // Wait for its actual response, not a longer blind locator timeout.
   const expectedPlan=page.waitForResponse(r=>{const u=new URL(r.url());return u.origin===address&&r.request().method()==='GET'&&u.pathname===workPath.slice(0,-'/production-measures'.length)&&u.searchParams.get('view')==='production-plan'&&u.searchParams.get('fact_id')===p.fact_id;},{timeout:30000});
   await action('查看系统人工执行请求').click();
   const response=await expectedPlan,body=await response.json().catch(()=>null),plan=body?.item?.production_plan,measure=plan?.production_measures?.find(x=>x.fact_id===w.fact_id);
   partial.plan_read={status:response.status(),program_fact_id:plan?.program_fact_id??null,season_id:plan?.season_id??null,
    work_count:Array.isArray(plan?.production_measures)?plan.production_measures.length:null,request_matched:!!measure,
    manual_request:!!measure?.manual_request,autonomous_reference:!!measure?.autonomous_reference,action_authority:measure?.action_authority??null};
   await savePartial();
   assert.equal(response.status(),200,'D40_ORIGINAL_PLAN_READ_HTTP_FAILED');
   assert.equal(plan?.program_fact_id,p.fact_id,'D40_ORIGINAL_PLAN_READ_SCOPE_MISMATCH');
   assert.equal(plan?.season_id,p.payload.season_id);
   assert.equal(measure?.manual_request?.release?.reference_sha256,m.release.reference_sha256,'D40_ORIGINAL_PLAN_DOES_NOT_PROJECT_EXACT_RELEASED_WORK');
   assert.equal(measure?.autonomous_reference??null,null);assert.equal(measure.action_authority,false);
   const region=page.getByRole('region',{name:'耕种前准备计划',exact:true});
   await expect(region.locator(':scope > p[role=status]')).toHaveText('已读取当前计划及已授权来源',{timeout:10000});
   const card=page.locator('[aria-label="系统请求人工执行"]').filter({hasText:'系统请求人工执行：播种方案'});
   await expect(card).toBeVisible();
   partial.stage='SYSTEM_RELEASED_REQUEST_CARD_VISIBLE';await savePartial();
   return card;
  };
  // Ordinary manager enters the existing farm work list, not a hidden new route.
  const card=await openManualCard();
  const reviewPanel=card.locator('details').filter({hasText:'报告人工执行或异常'});if(!await reviewPanel.evaluate(d=>d.open))await reviewPanel.locator('summary').click();
  await expect(card.getByLabel('实际执行数量',{exact:true})).toHaveValue('');await expect(card.getByLabel('实际执行完成时间',{exact:true})).toHaveValue('');
  ledger.recordTechnicalAction('READ_SYSTEM_RELEASED_MANUAL_WORK_REQUEST',{independent_current_reference:true,no_manager_planning:true});
  // The human actor must not claim instant completion: wait actual wall time
  // implied by the independently admitted modeled machine speed and exact
  // system request quantity. This is a TEST_ONLY simulated declaration, not
  // real agricultural work or verified effect.
  const minimumElapsed=Math.ceil(m.requested_quantity/world.human.throughput_seeds_per_hour*3600000),earliest=m.release.released_at_ms+minimumElapsed;
  assert(earliest+4000<origin.conditional_window.end_ms,'D40_INDEPENDENT_HUMAN_CAPACITY_WINDOW_INSUFFICIENT');
  if(effectMode){
   const acceptance={schema:'geox.independent-modeled-human-acceptance.v1',approval_ref:effectAdmission.effect_approval_ref,operation_ref:effectAdmission.operation_ref,program_fact_id:p.fact_id,work_id:w.fact_id,request_qualification_sha256:m.qualification_sha256,accepted_at_ms:Date.now(),test_only:true,production_hold:true,physical_execution:false,action_authority:false};assert(acceptance.accepted_at_ms+minimumElapsed+25000<origin.conditional_window.end_ms,'C_INDEPENDENT_MODEL_WINDOW_INSUFFICIENT_OBSERVER_MARGIN');await writeFile(join(dir,'effect-acceptance.json'),JSON.stringify(acceptance),{mode:0o600});partial.independent_human_execution_acceptance=acceptance;partial.observed_external_model_operator_actions=1;ledger.recordTechnicalAction('INDEPENDENT_HUMAN_MODEL_EXECUTION_ACCEPTANCE',{business_human_intervention:true,not_manager_http:true,real_execution:false});await savePartial();
  }
  await action('退出登录').click();await expect(page.getByRole('link',{name:'经理登录'})).toBeVisible();await context.close();
  const waitingBefore=mutationCount();ledger.recordTechnicalAction('SECOND_BROWSER_CLOSED_ACTUAL_MODELED_HUMAN_DURATION_WAIT',{browser_closed:true,session_logged_out:true});
  let independentEffect=null;
  if(effectMode){independentEffect=await until(()=>markers('C_INDEPENDENT_MODELED_HUMAN_EFFECT_RETAINED').find(x=>x.work_id===w.fact_id),origin.conditional_window.end_ms-20000,'C_INDEPENDENT_MODELED_HUMAN_EFFECT_NOT_RETAINED');assert.equal(independentEffect.placed_seeds,m.requested_quantity);assert.equal(independentEffect.stock_before-independentEffect.stock_after,independentEffect.placed_seeds);assert.equal(independentEffect.actual_quantity,null);assert.equal(independentEffect.physical_execution,false);assert.equal(independentEffect.source_facts.length,3);assert(Date.parse(independentEffect.completed_at)-independentEffect.started_at_ms>=minimumElapsed);assert(independentEffect.source_facts.every(x=>x.retained_at_ms<=Date.now()));partial.independent_model_effect=independentEffect;await savePartial();}
  else await delay(Math.max(0,earliest-Date.now())+2000);assert.equal(mutationCount(),waitingBefore);ledger.recordTechnicalAction('SECOND_BROWSER_CLOSED_WAIT_VERIFIED',{observed_isolated_server_api_mutations:0,actual_wall_elapsed_ms:Date.now()-m.release.released_at_ms});
  await open();const c=await openManualCard(),panel=c.locator('details').filter({hasText:'报告人工执行或异常'});
  await expect(c).toBeVisible();if(!await panel.evaluate(d=>d.open))await panel.locator('summary').click();
  await expect(c.getByLabel('实际执行数量',{exact:true})).toBeVisible();
  const completion=effectMode?independentEffect.completed_at.slice(0,19):await page.evaluate(()=>new Date().toISOString().slice(0,19));
  assert(Date.parse(completion+'Z')>=earliest&&Date.parse(completion+'Z')<origin.conditional_window.end_ms);
  await c.getByLabel('实际执行完成时间',{exact:true}).fill(completion);await c.getByLabel('实际执行数量',{exact:true}).fill(String(effectMode?independentEffect.placed_seeds:m.requested_quantity));await c.getByLabel('实际执行证据来源',{exact:true}).fill(effectMode?'TEST_ONLY independent human-model source observation '+independentEffect.operation_ref:'TEST_ONLY independent modeled human operator declaration; no verified physical effect');
  const post=page.waitForResponse(r=>new URL(r.url()).pathname===reviewPath&&r.request().method()==='POST');
  await c.getByRole('button',{name:'保存本次复核',exact:true}).click();const response=await post;assert.equal(response.status(),200,await response.text());
  partial.feedback_observed=true;partial.feedback_http_status=response.status();partial.stage='MANUAL_DECLARATION_HTTP_ACKNOWLEDGED';await savePartial();
  const feedback=response.request().postDataJSON(),reportedAt=Date.parse(feedback.manual_execution_evidence.completed_at);assert.equal(feedback.action,'COMPLETE');assert.equal(feedback.manual_execution_evidence.quantity_unit,m.quantity_unit);assert.equal(feedback.manual_execution_evidence.actual_quantity,m.requested_quantity);assert(reportedAt>=earliest&&reportedAt<=Date.now()&&reportedAt<origin.conditional_window.end_ms);
  ledger.recordManagerInputAction('MANUAL_WORK_EXECUTION_DECLARATION',{channel:'BROWSER_UI',detail:{test_only:true,actual_wall_elapsed_ms:reportedAt-m.release.released_at_ms,physical_execution:false}});
  const reported=await page.evaluate(path=>fetch(path).then(r=>r.json()).then(x=>x.item),reviewPath);assert.equal(reported.state.status,'COMPLETED_REPORTED');assert.equal(reported.actual_consumption,null);assert.equal(reported.actual_operating_result,null);
  Object.assign(partial,{stage:'COMPLETED_REPORTED_READ_BACK',declared_completed_at:feedback.manual_execution_evidence.completed_at,declared_quantity:feedback.manual_execution_evidence.actual_quantity,minimum_modeled_wall_elapsed_ms:minimumElapsed,actual_declaration_elapsed_ms:reportedAt-m.release.released_at_ms,review_state:reported.state.status});await savePartial();
  const held=await until(async()=>{const q=await read();return q?.manual_request_review?.holds?.some(h=>h.reason===(effectMode?'MANUAL_REQUEST_MODELED_EFFECT_VERIFIED_NOT_ACTUAL':'MANUAL_REQUEST_COMPLETION_REPORTED_EFFECT_UNVERIFIED'))?q:null;},origin.conditional_window.end_ms,effectMode?'C_INDEPENDENT_EFFECT_NOT_VERIFIED':'D40_NO_AUTOMATIC_EFFECT_UNVERIFIED_RECHECK');
  assert.equal(held.manual_request_review.actual_consumption,null);assert.equal(held.manual_request_review.actual_operating_result,null);assert.equal((await readWorks()).item.length,1);
  if(effectMode){const verified=held.manual_request_review.verified_modeled_effects;assert.equal(verified.length,1);assert.equal(verified[0].work_id,w.fact_id);assert.equal(verified[0].modeled_quantity,independentEffect.placed_seeds);assert.deepEqual(verified[0].source_facts.map(x=>x.fact_id).sort(),independentEffect.source_facts.map(x=>x.fact_id).sort());assert.equal(verified[0].actual_quantity,null);assert.equal(verified[0].actual_cost,null);assert.equal(verified[0].actual_operating_fact_written,false);const next=await until(async()=>{const q=await read();return q?.manual_request_review?.checkpoint_revision>held.manual_request_review.checkpoint_revision&&q.manual_request_review.verified_modeled_effects?.length===1?q:null;},origin.conditional_window.end_ms,'C_NO_SAME_PLAN_NEXT_RECHECK_AFTER_EFFECT');assert.equal(next.program_fact_id,p.fact_id);assert(next.manual_request_review.next_check_at_ms!==null);assert.equal((await readWorks()).item.length,1);partial.next_same_plan_recheck=next.manual_request_review;await expect(page.getByText(/独立模型效果已核对/).first()).toBeVisible({timeout:10000});}
  Object.assign(partial,{stage:effectMode?'MODELED_EFFECT_VERIFIED_RECHECK_READ_BACK':'EFFECT_UNVERIFIED_RECHECK_READ_BACK',declared_completed_at:feedback.manual_execution_evidence.completed_at,declared_quantity:feedback.manual_execution_evidence.actual_quantity,minimum_modeled_wall_elapsed_ms:minimumElapsed,actual_declaration_elapsed_ms:reportedAt-m.release.released_at_ms,review_state:reported.state.status,effect_hold:held.manual_request_review});await savePartial();
  if(effectRestart){
   const prior=partial.next_same_plan_recheck,oldPid=child.pid,priorMutationCount=mutationCount();
   await action('退出登录').click();await expect(page.getByRole('link',{name:'经理登录'})).toBeVisible();await context.close();
   ledger.recordTechnicalAction('SETTLED_MANUAL_RECOVERY_BROWSER_CLOSED',{browser_closed:true,session_logged_out:true});
   const exited=once(child,'exit');child.kill('SIGKILL');assert.equal((await exited)[1],'SIGKILL');
   await launch();assert.notEqual(child.pid,oldPid);
   // The original host owns epoch takeover (30s); the test never calls
   // START, re-issues the work or recreates independent effects.
   await delay(35000);assert.equal(mutationCount(),priorMutationCount);ledger.recordTechnicalAction('SETTLED_MANUAL_RECOVERY_BROWSER_CLOSED_VERIFIED',{observed_isolated_server_api_mutations:0});
   await open();
   const recovered=await until(async()=>{const q=await read();return q?.state==='RUNNING'&&q.manual_request_review?.checkpoint_revision>prior.checkpoint_revision&&q.manual_request_review?.verified_modeled_effects?.length===1?q:null;},Math.min(initial.valid_until_ms-3000,Date.now()+30000),'C_NO_SETTLED_MANUAL_SIGKILL_RECOVERY');
   assert.equal(recovered.program_fact_id,p.fact_id);assert.equal(recovered.valid_until_ms,initial.valid_until_ms);
   assert.equal(recovered.manual_request_review.verified_modeled_effects[0].effect_sha256,prior.verified_modeled_effects[0].effect_sha256);
   const after=await readWorks();assert.equal(after.status,200);assert.equal(after.item.length,1);assert.equal(after.item[0].fact_id,w.fact_id);
   assert.equal(markers('C_INDEPENDENT_MODELED_HUMAN_STARTED').length,1);assert.equal(markers('C_INDEPENDENT_MODELED_HUMAN_EFFECT_RETAINED').length,1);
   partial.actual_process_restart={old_pid:oldPid,resumed_pid:child.pid,prior_checkpoint_revision:prior.checkpoint_revision,resumed_checkpoint_revision:recovered.manual_request_review.checkpoint_revision,original_work_id:w.fact_id,consent_expiry_unchanged:true,original_effect_sha256:prior.verified_modeled_effects[0].effect_sha256,background_api_mutations:0};await savePartial();
   console.log('PASS_C_SETTLED_MANUAL_SIGKILL_RECOVERY',JSON.stringify(partial.actual_process_restart));
   await openManualCard();
  }
  // The existing original work card opens the production-plan panel, whose
  // current-plan authorization region already contains STOP. The farm-home
  // navigation does not exist in this panel; do not leave the work or
  // authorize/submit it again merely to revoke the current trial.
  await expect(nav().getByRole('button',{name:'生产季计划',exact:true})).toHaveAttribute('aria-pressed','true');
  const stopButton=life().getByRole('button',{name:'撤回自主运行授权',exact:true});
  await expect(stopButton).toBeEnabled();
  const stop=page.waitForResponse(r=>new URL(r.url()).pathname===uri&&r.request().method()==='POST'&&r.request().postDataJSON()?.action==='STOP');
  await stopButton.click();const stoppedResponse=await stop;assert.equal(stoppedResponse.status(),200);
  partial.stop_http_status=stoppedResponse.status();partial.stage='STOP_HTTP_ACKNOWLEDGED';await savePartial();
  const stopped=await until(async()=>{const q=await read();return q?.state==='STOPPED'?q:null;},Date.now()+15000,'D40_STOP_NOT_CONFIRMED');partial.terminal_state=stopped.state;partial.stage='STOPPED';await savePartial();ledger.recordManagerInputAction('STOP_AUTHORIZATION',{channel:'BROWSER_UI'});await context.close();
  const evidence=ledger.summarize({observed_business_scope:'NORMAL_EXECUTABLE_INDEPENDENT_CURRENT_MODELED_HUMAN_WORK',actual_business_complete:false,business_stage_status:{observed:[{stage:'NORMAL_MANAGER_SETUP'},{stage:'ONE_START_AUTHORIZATION'},{stage:'FUTURE_BASIS_NO_RELEASE'},{stage:'INDEPENDENT_CURRENT_MODELED_SOURCE'},{stage:'SYSTEM_RELEASED_MANUAL_WORK'},{stage:'ACTUAL_WALL_DURATION_TEST_ONLY_HUMAN_DECLARATION'},{stage:effectMode?'MODEL_EFFECT_VERIFIED_AND_NEXT_CHECK':'EFFECT_UNVERIFIED_RECHECK'},{stage:'TERMINAL_STOP'}],uncompleted:['REAL_CLIENT','REAL_EXECUTION',...(effectMode?[]:['INDEPENDENT_EFFECT']),'ACTUAL_CONSUMPTION_COST_YIELD']}});
  assert.equal(evidence.summary.user_start_authorizations,1);assert.equal(evidence.summary.observed_browser_business_requests_during_background,0);assert.equal(evidence.events.filter(e=>e.category==='HTTP_REQUEST'&&e.kind==='MANUAL_WORK_EXECUTION_DECLARATION'&&e.outcome==='HTTP_SUCCESS').length,1);
  const report={status:effectMode?'PASS_C_NORMAL_INDEPENDENT_MODELED_HUMAN_EFFECT_TEST_ONLY':'PASS_D40_NORMAL_MANUAL_WORK_REQUEST_TEST_ONLY',...(effectMode?{independent_modeled_effect:independentEffect,external_modeled_human_operator_actions:1,next_same_plan_recheck:partial.next_same_plan_recheck,...(effectRestart?{actual_process_restart:partial.actual_process_restart}:{})}:{}),program_fact_id:p.fact_id,prior_basis_fact_id:priorBasis.basis_fact_id,request_fact_id:w.fact_id,requested_quantity:m.requested_quantity,minimum_modeled_wall_elapsed_ms:minimumElapsed,actual_declaration_elapsed_ms:reportedAt-m.release.released_at_ms,independent_sources:markers('D40_MANUAL_MODEL_SOURCE_RETAINED'),effect_hold:held.manual_request_review,terminal_state:stopped.state,background_isolated_server_api_mutations:0,actual_effect:null,actual_consumption:null,actual_operating_result:null,physical_execution:false,production_hold:true,ledger:evidence};
  if(process.env.GEOX_TEST_D40_STARTUP_OUTPUT)await writeFile(process.env.GEOX_TEST_D40_STARTUP_OUTPUT,JSON.stringify(report,null,2),{mode:0o600});console.log(JSON.stringify({...report,ledger:evidence.summary}));if(partialPath)await rm(partialPath,{force:true});return;
  }catch(error){
   // No cleanup is represented as a successful STOP or feedback. Observe only
   // an authenticated already-open page, with bounded reads; never relogin,
   // execute a request or mutate the original work on failure.
   partial.failure_stage=partial.stage;partial.independent_effect_diagnostic=log.split('\n').filter(x=>/^C_INDEPENDENT_MODELED_HUMAN_(STARTED|EFFECT_RETAINED) /.test(x)).map(x=>{try{return JSON.parse(x.slice(x.indexOf(' ')+1));}catch{return null;}}).filter(x=>x&&x.program_fact_id===p.fact_id);
   if(!page.isClosed()){
    const safe=await Promise.race([page.evaluate(async({trialPath,workPath})=>{
     const read=async path=>{try{const r=await fetch(path,{signal:AbortSignal.timeout(2500)}),x=await r.json();return {status:r.status,item:x.item};}catch{return {status:null,item:null};}};
     const t=await read(trialPath),w=await read(workPath);
     return {trial_status:t.status,trial_state:t.item?.state??null,checkpoint_revision:t.item?.checkpoint?.recorded_revision??null,
       work_status:w.status,work_count:Array.isArray(w.item)?w.item.length:null,work_ids:Array.isArray(w.item)?w.item.map(x=>x.fact_id):[],
       loading_statuses:[...document.querySelectorAll('[role=status]')].map(x=>x.textContent?.trim()).filter(x=>x&&x.length<160&&/读取|核对|服务端|保存|权限/.test(x)).slice(0,12)};
    },{trialPath:uri,workPath:prefix+'/programs/'+p.payload.program_id+'/production-measures'}).catch(()=>null),delay(6000).then(()=>null)]);
    partial.last_native_read=safe;
   }
   await savePartial();
   throw error;
  }
 }
 if(observationMode){
  const homepagePriority=process.env.GEOX_TEST_D37_HOME_PRIORITY==="1";let homepageEvidence=null;
  assert.equal(initial.manual_work_request,true);assert.equal(initial.max_model_operations,0);assert.equal(initial.max_model_water_m3,0);
  const recordsPath=prefix+'/work-records',readWork=()=>page.evaluate(path=>fetch(path).then(async r=>({status:r.status,item:(await r.json()).item})),recordsPath);
  const markers=kind=>log.split('\n').filter(line=>line.startsWith(kind+' ')).map(line=>JSON.parse(line.slice(kind.length+1)));
  const sourceMarkers=()=>markers('LOCAL_OBSERVATION_MODEL_SOURCE_RETAINED').filter(r=>r.program_fact_id===p.fact_id),scienceMarkers=()=>markers('LOCAL_OBSERVATION_NATIVE_SCIENCE_REFERENCE').filter(r=>r.program_fact_id===p.fact_id);
  const restoreAt=approved.observation_reference.source.world.seedbed_observations[1].available_at_ms;
  const until=async(fn,deadline,reason)=>{while(Date.now()<deadline){const r=await fn();if(r)return r;await delay(250);}throw Error(reason);};
  const requested=await until(async()=>{const w=await readWork();assert.equal(w.status,200);return w.item.current.find(r=>r.observation_status==='REQUEST_CURRENT');},Math.min(restoreAt-20000,Date.now()+45000),'D37_NO_CURRENT_NECESSARY_OBSERVATION');
  assert.equal(requested.intent.status,'PLANNED');assert.equal(requested.observation_request.scope.program_fact_id,p.fact_id);assert.equal(requested.observation_request.dependency_code,'SEEDBED_UNKNOWN');assert.equal(requested.observation_request.action_authority,false);
  assert.equal((await readWork()).item.current.length,1);
  const missing=await until(async()=>scienceMarkers().find(r=>r.sowing_readiness==='WAIT_OR_CHECK'&&r.condition_reasons?.includes('SEEDBED_UNKNOWN')),Math.min(restoreAt-10000,Date.now()+15000),'D37_NO_ORIGINAL_SCIENCE_MISSING_CONDITION');
  const initialSource=sourceMarkers().find(r=>r.index===0&&r.seedbed_fine===null);assert(initialSource);assert.equal(missing.source_ref,initialSource.source_ref);
  const trialBefore=await read();assert.equal(trialBefore.state,'RUNNING');assert(trialBefore.checkpoint.next_check_at_ms>trialBefore.checkpoint.checked_at_ms);
  await nav().getByRole('button',{name:'工作安排',exact:true}).click();const daily=rect('田块独立日常工作');
  await expect(daily.getByText('系统请求：观察苗床是否细碎',{exact:true})).toBeVisible({timeout:20000});
  if(homepagePriority){
   // Three real original-route manager work records deliberately compete with
   // the older current observation. They are regression setup, not required
   // customer inputs. No source times or original authority are modified.
   for(let i=0;i<3;i++){
    await daily.getByRole('button',{name:'登记日常工作',exact:true}).click();
    await daily.getByLabel('工作名称',{exact:true}).fill('TEST_ONLY competing ordinary inspection '+i);
    await daily.getByLabel('日常工作计划日期',{exact:true}).fill(requested.intent.planned_on);
    const posted=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===recordsPath);
    await daily.getByRole('button',{name:'确认保存日常工作',exact:true}).click();assert.equal((await posted).status(),200);
    await expect(daily.getByText('工作已保存并回读确认',{exact:true})).toBeVisible();
   }
   const crowded=(await readWork()).item.current;assert.equal(crowded.length,4);assert.equal(crowded.filter(w=>!w.observation_request&&w.intent.status==='PLANNED'&&w.intent.planned_on===requested.intent.planned_on&&w.occurred_at>requested.occurred_at).length,3);
   const home=async()=>{await action('返回农场').click();await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'农场总览',exact:true}).click();return page.getByRole('region',{name:/^农场日常工作：/});};
   const homeDaily=await home();await expect(homeDaily.getByText('系统请求：观察苗床是否细碎',{exact:true})).toHaveCount(1);
   await expect(homeDaily.getByText(/当前需要实际观察/)).toHaveCount(1);
   assert.match(await homeDaily.locator('article').first().innerText(),/当前需要实际观察/);
   await expect(homeDaily.locator('article')).toHaveCount(3);
   homepageEvidence={ordinary_competing_records:3,current_observation_request_first:true,current_observation_render_count:1,original_work_id:requested.intent.work_id};
   console.log('PASS_CURRENT_OBSERVATION_HOMEPAGE_PRIORITY',JSON.stringify(homepageEvidence));
   await homeDaily.getByRole('button',{name:'查看或登记日常工作',exact:true}).click();
   await expect(daily.getByRole('button',{name:'报告实际苗床观察',exact:true})).toBeVisible();
  }
  await daily.getByRole('button',{name:'报告实际苗床观察',exact:true}).click();
  await daily.getByRole('button',{name:'现在观察到苗床不细碎',exact:true}).click();
  await daily.getByLabel('苗床观察证据来源',{exact:true}).fill('TEST_ONLY independent human modeled observation note');
  const observationResponse=page.waitForResponse(r=>new URL(r.url()).pathname===recordsPath&&r.request().method()==='POST');
  await daily.getByRole('button',{name:'确认保存日常工作',exact:true}).click();const declaration=await observationResponse;assert.equal(declaration.status(),200,await declaration.text());const body=declaration.request().postDataJSON(),declarationFact=(await declaration.json()).item.fact_id;
  assert.equal(body.expected_fact_id,requested.fact_id);assert.equal(body.work_id,requested.intent.work_id);assert.equal(body.observation_declaration.seedbed_fine,false);assert.equal(body.observation_declaration.unit,'BOOLEAN');
  assert.equal(body.title,requested.intent.title);assert.equal(body.kind,requested.intent.kind);
  ledger.recordManagerInputAction('NECESSARY_OBSERVATION_DECLARATION',{channel:'BROWSER_UI',detail:{simulated_human_observation:true,not_sensor_or_science:true}});
  await expect(daily.getByText(/经理观察已声明，尚未独立核验/)).toBeVisible();
  const declarationTime=Date.parse(body.observation_declaration.observed_at),declarationAckAt=Date.now();assert(declarationTime<=declarationAckAt&&declarationAckAt<restoreAt);
  const stillWaiting=await until(async()=>scienceMarkers().find(r=>Date.parse(r.observed_at)>declarationAckAt&&r.sowing_readiness==='WAIT_OR_CHECK'&&r.source_ref===initialSource.source_ref),Math.min(restoreAt-500,Date.now()+12000),'D37_DECLARATION_MUST_NOT_CURE_MISSING_SCIENCE');
  assert.equal((await readWork()).item.current.find(w=>w.intent.work_id===requested.intent.work_id).observation_status,'MANAGER_DECLARED_UNVERIFIED');
  if(homepagePriority){
   await action('返回农场').click();await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'农场总览',exact:true}).click();
   const homeDaily=page.getByRole('region',{name:/^农场日常工作：/});
   await expect(homeDaily.getByText('TEST_ONLY competing ordinary inspection 2',{exact:true})).toBeVisible();
   await expect(homeDaily.getByText(/经理观察已声明，尚未独立核验/)).toBeVisible();
   await expect(homeDaily.getByText(/当前需要实际观察/)).toHaveCount(0);
   homepageEvidence.declared_unverified_no_longer_pending_on_home=true;
  }
  await action('退出登录').click();await expect(page.getByRole('link',{name:'经理登录'})).toBeVisible();await context.close();await delay(100);
  assert(Date.now()<restoreAt,'D37_RESTORE_MUST_OCCUR_AFTER_BROWSER_CLOSED');
  const countMutations=()=>log.split('\n').filter(l=>l.startsWith('{"event":"ISOLATED_API_MUTATION_RESPONSE"')).length,mBefore=countMutations();ledger.beginBackground({browser_closed:true,session_logged_out:true});
  const recovered=await until(async()=>{const src=sourceMarkers().find(r=>r.index===1&&r.seedbed_fine===true);const evaluation=scienceMarkers().find(r=>r.source_ref===src?.source_ref&&r.sowing_readiness==='CONDITIONAL_WINDOW_AVAILABLE');return src&&evaluation?{src,evaluation}:null;},approved.observation_reference.source.world.forecast.start_at_ms-10000,'D37_NO_INDEPENDENT_SOURCE_RESTORE');
  assert(Date.parse(recovered.src.retained_at)>=restoreAt);assert.notEqual(recovered.src.source_ref,initialSource.source_ref);assert.notEqual(recovered.src.source_sha256,initialSource.source_sha256);assert.equal(new Set(sourceMarkers().map(r=>r.source_ref)).size,2);assert.equal(recovered.evaluation.action_authority,false);assert.equal(countMutations(),mBefore);ledger.endBackground();
  const afterContext=await createContext();page=await afterContext.newPage();page.setDefaultTimeout(12000);await page.goto(login);
  const after=await until(async()=>{const q=await read();return q?.checkpoint?.recorded_revision>trialBefore.checkpoint.recorded_revision?q:null;},Date.now()+10000,'D37_NO_BACKGROUND_CHECKPOINT');
  assert.equal(after.state,'RUNNING');assert.equal(after.max_model_operations,0);assert.equal(after.max_model_water_m3,0);assert.equal(after.work_results?.length??0,0);assert.equal(after.harvest_results?.length??0,0);
  const finalWork=(await readWork()).item;assert.equal(finalWork.current.length,homepagePriority?4:1);assert.equal(finalWork.versions.length,homepagePriority?5:2);const finalObservation=finalWork.current.find(w=>w.intent.work_id===requested.intent.work_id);assert.equal(finalObservation.fact_id,declarationFact);assert.equal(finalObservation.observation_status,'MANAGER_DECLARED_UNVERIFIED');
  await page.getByRole('navigation',{name:'GEOX 五产品导航'}).getByRole('button',{name:'FOP 生产计划与工作经营',exact:true}).click();
  const stop=page.waitForResponse(r=>new URL(r.url()).pathname===uri&&r.request().method()==='POST');await life().getByRole('button',{name:'撤回自主运行授权',exact:true}).click();let stopped=(await(await stop).json()).item;
  stopped=await until(async()=>{const q=await read();return q?.state==='STOPPED'?q:null;},Date.now()+10000,'D37_STOP_NOT_CONFIRMED');ledger.recordManagerInputAction('STOP_AUTHORIZATION',{channel:'BROWSER_UI'});
  await afterContext.close();
  const evidence=ledger.summarize({observed_business_scope:'NORMAL_EXECUTABLE_INDEPENDENT_MODELED_NECESSARY_OBSERVATION',actual_business_complete:false,business_stage_status:{observed:[{stage:'NORMAL_MANAGER_SETUP'},{stage:'ONE_START_AUTHORIZATION'},{stage:'SYSTEM_GENERATED_NECESSARY_OBSERVATION'},{stage:'ONE_HUMAN_OBSERVATION_DECLARATION'},{stage:'INDEPENDENT_SOURCE_RESTORE_REFERENCE_ONLY'},{stage:'TERMINAL_STOP'}],uncompleted:['REAL_CLIENT','REAL_SENSOR_VALIDATION','PHYSICAL_WORK','ACTUAL_ECONOMICS']}});
  assert.equal(evidence.summary.user_start_authorizations,1);assert.equal(evidence.events.filter(e=>e.category==='HTTP_REQUEST'&&e.kind==='NECESSARY_OBSERVATION_DECLARATION'&&e.outcome==='HTTP_SUCCESS').length,1);assert.equal(evidence.summary.observed_browser_business_requests_during_background,0);assert.equal(evidence.summary.manager_business_rejected_or_unconfirmed,0);assert.equal(evidence.events.filter(e=>e.category==='HTTP_REQUEST'&&e.kind==='MANUAL_WORK_OR_FEEDBACK').length,homepagePriority?3:0);
  const report={status:'PASS_D37_NORMAL_NO_DEVICE_NECESSARY_OBSERVATION_REFERENCE_TEST_ONLY',homepage_priority:homepageEvidence,program_fact_id:p.fact_id,reference_only:true,manual_work_request:true,user_start_authorizations:1,observation_work_id:requested.intent.work_id,declaration_fact_id:declarationFact,declaration_remains_unverified:true,initial_source:initialSource,initial_science:missing,science_after_declaration_before_independent_restore:stillWaiting,independent_restore:recovered,background_isolated_server_api_mutations:0,actual_operations:0,actual_business_complete:false,production_hold:true,terminal_state:stopped.state,ledger:evidence};
  if(process.env.GEOX_TEST_D37_STARTUP_OUTPUT)await writeFile(process.env.GEOX_TEST_D37_STARTUP_OUTPUT,JSON.stringify(report,null,2),{mode:0o600});
  console.log(JSON.stringify({...report,ledger:evidence.summary}));return;
 }

 let before;for(let i=0;i<120;i++){before=await read();if(before?.checkpoint?.environment_reference?.status===(continuous?'WEATHER_REFERENCE_UNAVAILABLE':'RETAINED_WEATHER_REFERENCE'))break;await delay(200);}
 assert.equal(before.state,'RUNNING');assert.equal(before.checkpoint.environment_reference.status,continuous?'WEATHER_REFERENCE_UNAVAILABLE':'RETAINED_WEATHER_REFERENCE');
 if(continuous){assert.equal(before.checkpoint.state,'WAIT');assert(before.checkpoint.next_check_at_ms>before.checkpoint.checked_at_ms);assert.equal(before.work_results?.length??0,0);assert.equal(before.harvest_results?.length??0,0);}
 await action('退出登录').click();await expect(page.getByRole('link',{name:'经理登录'})).toBeVisible();await context.close();await delay(100);const countApiMutations=()=>log.split('\n').filter(l=>l.startsWith('{"event":"ISOLATED_API_MUTATION_RESPONSE"')).length;const mutationsBefore=countApiMutations();ledger.beginBackground({browser_closed:true,session_logged_out:true});
 // No browser, no API calls, no test-driven world events. The ordinary child
 // has its own independent simulator wall timer and original product timer.
 // Independent provider's original 5-minute source cadence is preserved
 // after catch-up; once its simulated 90s outage ends, an ordinary new
 // retained read can arrive at the next real cadence. No API/clock driving.
 await delay(continuous&&!sourceAbsent?360000:12000);const mutationsAfter=countApiMutations();assert.equal(mutationsAfter,mutationsBefore);ledger.endBackground();
 const afterContext=await createContext();page=await afterContext.newPage();await page.goto(login);
 // A concurrent source refresh may correctly clear the retained trace temporarily.
 // Continue read-only observation through one accelerated provider refresh; do not
 // authorize a second run, request a refresh, or accept the old retained hash.
 let after,transientUnavailable=0;const recheckDeadline=Date.now()+(continuous?35000:20000);
 while(Date.now()<recheckDeadline){after=await read();const ref=after?.checkpoint?.environment_reference;
  if(ref?.status===(sourceAbsent?'WEATHER_REFERENCE_UNAVAILABLE':'RETAINED_WEATHER_REFERENCE')&&(sourceAbsent||ref.trace?.result_sha256!==before.checkpoint.environment_reference.trace?.result_sha256)&&after.checkpoint.recorded_revision>before.checkpoint.recorded_revision)break;
  if(ref?.status==='WEATHER_REFERENCE_UNAVAILABLE')transientUnavailable++;
  await delay(200);
 }
 if(transientUnavailable)ledger.recordException('RETAINED_WEATHER_TEMPORARILY_UNAVAILABLE',{observations:transientUnavailable,automatic_read_only_recheck:true});
 assert.equal(after?.state,'RUNNING');assert.equal(after?.reference_only,true);assert.equal(after.checkpoint.environment_reference.status,sourceAbsent?'WEATHER_REFERENCE_UNAVAILABLE':'RETAINED_WEATHER_REFERENCE');if(!sourceAbsent){assert.equal(after.checkpoint.environment_reference.trace.program_fact_id,p.fact_id);assert.equal(after.checkpoint.environment_reference.trace.action_authority,false);}else assert.equal(after.checkpoint.environment_reference.trace,null);assert(after.checkpoint.recorded_revision>(before.checkpoint?.recorded_revision??0));
 if(!sourceAbsent)assert.notEqual(after.checkpoint.environment_reference.trace.result_sha256,before.checkpoint.environment_reference.trace?.result_sha256);assert.equal(after.work_results?.length??0,0);assert.equal(after.harvest_results?.length??0,0);assert.equal(after.max_model_operations,0);
 await page.getByRole('navigation',{name:'GEOX 五产品导航'}).getByRole('button',{name:'FOP 生产计划与工作经营',exact:true}).click();
 if(stopFromPlan){
  await nav().getByRole('button',{name:'生产季计划',exact:true}).click();
  await expect(nav().getByRole('button',{name:'生产季计划',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('navigation',{name:'GEOX 五产品导航'})).toHaveCount(0);
  await expect(life().getByRole('button',{name:'撤回自主运行授权',exact:true})).toBeEnabled();
 }
 await expect(life().getByText(sourceAbsent?/当前公共天气参考不可用或待重新核对/:/已取得当前公共天气参考/)).toBeVisible();const stop=page.waitForResponse(r=>new URL(r.url()).pathname===uri&&r.request().method()==='POST'&&r.request().postDataJSON()?.action==='STOP');
 await life().getByRole('button',{name:'撤回自主运行授权',exact:true}).click();let stopped=(await(await stop).json()).item;
 for(let i=0;i<50&&stopped.state!=='STOPPED';i++){await delay(100);stopped=await read();}assert.equal(stopped.state,'STOPPED');ledger.recordManagerInputAction('STOP_AUTHORIZATION',{channel:'BROWSER_UI'});assert.equal(stopped.checkpoint?.environment_reference?.trace??null,null);
 await afterContext.close();
 const evidence=ledger.summarize({observed_business_scope:'NORMAL_EXECUTABLE_PARTIAL_REFERENCE_ONLY_SIMULATED',actual_business_complete:false,business_stage_status:{observed:[{stage:'NORMAL_MANAGER_SETUP',observed_inputs:intentMode?9:6},{stage:'ONE_START_AUTHORIZATION',observed_inputs:1},{stage:'BACKGROUND_REFERENCE_RECHECK',observed_inputs:0},{stage:'TERMINAL_STOP',observed_inputs:1}],uncompleted:['QUALIFIED_SIMULATED_WORK','PHYSICAL_EXECUTION','ACTUAL_ECONOMICS']}});assert.equal(evidence.summary.user_start_authorizations,1);assert.equal(evidence.summary.observed_browser_business_requests_during_background,0);
 // Actual first-run 403 was the UI's automatic Basis POST with known false permission.
 assert.equal(evidence.events.filter(e=>e.kind==='DECISION_BASIS_REQUEST_TRIGGER_UNRESOLVED').length,0);
 assert.equal(evidence.summary.manager_business_rejected_or_unconfirmed,0);if(intentMode){assert.equal(evidence.events.filter(e=>e.category==='HTTP_REQUEST'&&e.kind==='PRODUCTION_TARGET_INTENT_SAVE'&&e.outcome==='HTTP_SUCCESS').length,1);assert.equal(evidence.events.filter(e=>e.category==='HTTP_REQUEST'&&e.kind==='PRODUCTION_TARGET_BIND_REAL_SEASON'&&e.outcome==='HTTP_SUCCESS').length,1);}
 const report={...(stopFromPlan?{same_production_plan_stop_navigation_verified:true,manual_work_published:false,manual_work_declared:false}:{}),status:stopFromPlan?'PASS_D45_EXISTING_PRODUCTION_PLAN_STOP_REFERENCE_ONLY_TEST_ONLY':intentMode?'PASS_D36_PENDING_TARGET_REAL_PERIOD_NORMAL_MANAGER_REFERENCE_TEST_ONLY':continuous?(sourceAbsent?'PASS_D31_COMMON_CONTINUOUS_REFERENCE_EMPTY_SOURCE_WAIT_TEST_ONLY':'PASS_D31_COMMON_CONTINUOUS_REFERENCE_DYNAMIC_SOURCE_TEST_ONLY'):'PASS_D21_NORMAL_EXECUTABLE_REFERENCE_ONLY_AUTONOMY_TEST_ONLY',continuous_reference:continuous,source_absent:sourceAbsent,...(intentMode?{intent_evidence:intentEvidence}:{}),crop_code:p.payload.crop_code,initial_reference:before.checkpoint.environment_reference,manager_start_authorizations:1,no_plan_or_field_preseed:true,seed_original_sha256:recognized.original_sha256,background_browser_closed:true,background_session_logged_out:true,background_isolated_server_api_mutations:mutationsAfter-mutationsBefore,background_server_observation_semantics:'REDACTED_LOCAL_PROCESS_RESPONSE_EVENTS',
  checkpoint_revision_before:before.checkpoint?.recorded_revision??0,checkpoint_revision_after:after.checkpoint.recorded_revision,reference:after.checkpoint.environment_reference,terminal_state:stopped.state,physical_execution:false,actual_business_complete:false,production_hold:true,ledger:evidence};
 const output=intentMode?process.env.GEOX_TEST_D36_STARTUP_OUTPUT:continuous?(process.env.GEOX_TEST_D31_STARTUP_OUTPUT??process.env.GEOX_TEST_D21_STARTUP_OUTPUT):process.env.GEOX_TEST_D21_STARTUP_OUTPUT;if(output)await writeFile(output,JSON.stringify(report,null,2));
 console.log(JSON.stringify({...report,ledger:evidence.summary}));
});
}
