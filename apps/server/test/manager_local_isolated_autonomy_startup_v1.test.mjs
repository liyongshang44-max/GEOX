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
import {chromium,expect} from '@playwright/test';
import {createManagerBusinessInterventionLedgerV1} from './manager_business_intervention_ledger_v1.mjs';
import {readIsolatedManagerAdmissionV1} from '../../../scripts/product/e2e01/manager-local-isolated-infrastructure.mjs';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE,continuous=process.env.GEOX_TEST_D31_CONTINUOUS_REFERENCE==='1',sourceAbsent=continuous&&process.env.GEOX_TEST_D31_NO_SOURCE==='1';
const delay=ms=>new Promise(ok=>setTimeout(ok,ms));
const expires=()=>new Date(Date.now()+20*60000).toISOString();
const admission=()=>({schema:'geox.manager.local-isolated-autonomy.v1',mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'TEST_ONLY-D21-local-startup',expires_at:expires(),
 max_runtime_ms:600000,farm_name:'TEST_ONLY D21 normal customer',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,reference_only:true,simulated_weather:!sourceAbsent,...(continuous?{continuous_reference:true}:{})});
test('ordinary startup admission fails closed when authority, isolation or expiry is absent',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'geox-d21-admission-'));t.after(()=>rm(dir,{recursive:true,force:true}));const file=join(dir,'admission.json');
 const write=x=>writeFile(file,JSON.stringify(x),{mode:0o600});
 await write(admission());assert.equal(readIsolatedManagerAdmissionV1(file).a.reference_only,true);
 await write({...admission(),continuous_reference:true,reference_only:true,simulated_weather:false});assert.equal(readIsolatedManagerAdmissionV1(file).a.continuous_reference,true);
 for(const bad of [{continuous_reference:false},{continuous_reference:true,reference_only:false},{continuous_reference:true,physical_execution:true},{continuous_reference:true,external_sources_disabled:false}]){await write({...admission(),...bad});assert.throws(()=>readIsolatedManagerAdmissionV1(file),/ADMISSION_DENIED/);}
 for(const bad of [{mode:'PRODUCTION'},{physical_execution:true},{external_sources_disabled:false},{reference_only:false},{expires_at:new Date(Date.now()-1000).toISOString()},{status:'REVOKED'},{unknown:true}]){
  await write({...admission(),...bad});assert.throws(()=>readIsolatedManagerAdmissionV1(file),/ADMISSION_DENIED/);
 }
});
test('normal manager executable starts with empty admitted infrastructure, one authorization and autonomous reference after logout', {skip:!pg,timeout:continuous?590000:120000},async t=>{
 const dir=await mkdtemp(join(tmpdir(),'geox-d21-startup-'));t.after(()=>rm(dir,{recursive:true,force:true}));const file=join(dir,'admission.json');
 await writeFile(file,JSON.stringify(admission()),{mode:0o600});
 const ledger=createManagerBusinessInterventionLedgerV1({scenario:continuous?'TEST_ONLY-D31-continuous-reference-normal-executable':'TEST_ONLY-D21-normal-executable-reference'});ledger.recordEnvironmentPrerequisite('EXPLICIT_TEST_ONLY_OWNER_ADMISSION');ledger.recordTechnicalAction('START_NORMAL_MANAGER_EXECUTABLE');
 const child=spawn(process.execPath,['--import','tsx','scripts/product/e2e01/manager-local.mjs','--isolated-autonomy-test-only',file,resolve(pg)],{cwd:process.cwd(),env:{PATH:process.env.PATH,HOME:dir,NODE_ENV:'test',...(continuous&&!sourceAbsent?{GEOX_TEST_SIMULATED_WEATHER_WARMUP_MS:'90000'}:{})},stdio:['ignore','pipe','pipe']});
 let log='',ready;const readyPromise=new Promise((ok,fail)=>{let timer=setTimeout(()=>fail(Error('STARTUP_NOT_READY '+log.replace(/ticket=[a-f0-9]+/g,'ticket=REDACTED'))),20000);const seen=b=>{log+=b.toString();const m=/LOGIN_URL=(http:\/\/127\.0\.0\.1:\d+\/auth\/login\?ticket=[a-f0-9]{64})\n/.exec(log);if(m){clearTimeout(timer);ready=m[1];ok(ready);}};child.stdout.on('data',seen);child.stderr.on('data',seen);child.once('exit',(code)=>{clearTimeout(timer);fail(Error('STARTUP_EXIT_'+code+' '+log.replace(/ticket=[a-f0-9]+/g,'ticket=REDACTED')));});});
 t.after(async()=>{if(child.exitCode===null&&child.signalCode===null){child.kill('SIGTERM');await Promise.race([once(child,'exit'),delay(3000)]);if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');}});
 const login=await readyPromise,address=new URL(login).origin;
 assert.match(log,/PASS_ISOLATED_MANAGER_NORMAL_STARTUP/);
 const browser=await chromium.launch({executablePath:process.env.GEOX_TEST_MANAGER_CHROMIUM_EXECUTABLE,headless:true,args:['--no-sandbox']});t.after(()=>browser.close());
 const createContext=async()=>{const c=await browser.newContext({viewport:{width:1440,height:1000}});ledger.attachBrowserContext(c,{origin:address});await c.route('**/*',r=>new URL(r.request().url()).origin===address?r.continue():r.abort());return c;};
 const context=await createContext();let page=await context.newPage();page.setDefaultTimeout(12000);
 const action=name=>page.getByRole('button',{name,exact:true}),rect=name=>page.getByRole('region',{name,exact:true}),day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
 await page.goto(login);
 await page.getByLabel('第一块田名称').fill('TEST_ONLY D21田块');
 let registered=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/manager/fields'&&r.request().method()==='POST');
 await action('确认登记第一块田').click();assert.equal((await registered).status(),200);ledger.recordManagerInputAction('FIELD_REGISTRATION',{channel:'BROWSER_UI'});
 await action('打开首块田边界').click();const land=rect('田块档案');
 const polygon={type:'Polygon',coordinates:[[[5.2,52.1],[5.203,52.1],[5.203,52.103],[5.2,52.103],[5.2,52.1]]]};
 await land.getByLabel('选择边界文件',{exact:true}).setInputFiles({name:'TEST_ONLY-boundary.geojson',mimeType:'application/geo+json',buffer:Buffer.from(JSON.stringify(polygon))});
 ledger.recordManagerInputAction('FIELD_BOUNDARY_FILE_INPUT',{channel:'BROWSER_UI'});await land.getByRole('button',{name:'确认保存边界',exact:true}).click();await expect(land.getByText(/边界已保存并完成原生回读/)).toBeVisible();ledger.recordManagerInputAction('FIELD_BOUNDARY_SAVE',{channel:'BROWSER_UI'});
 const nav=page.getByRole('navigation',{name:'田块工作区导航'});await nav.getByRole('button',{name:'生产季计划',exact:true}).click();await action(sourceAbsent?'已确定大豆 · 新建计划季':'已确定玉米 · 新建计划季').click();
 await page.getByLabel('计划开始日期').fill(day(-1));await page.getByLabel('计划结束日期').fill(day(130));await page.getByText('补充生产目标与品种（选填）',{exact:true}).click();
 await page.getByLabel('计划收获商品',{exact:true}).selectOption(sourceAbsent?'SOYBEAN_GRAIN':'GRAIN_MAIZE');await page.getByLabel('目标产量 t/ha').fill(sourceAbsent?'3':'10');
 const planResponse=page.waitForResponse(r=>/\/programs$/.test(new URL(r.url()).pathname)&&r.request().method()==='POST');
 await action('保存种植方案').click();const response=await planResponse;assert.equal(response.status(),200);const p=(await response.json()).item;assert.equal(p.payload.targets.yield_kg_per_ha,sourceAbsent?3000:10000);assert.equal(p.payload.crop_code,sourceAbsent?'SOYBEAN':'CORN');ledger.recordManagerInputAction('PRODUCTION_PLAN_AND_SEASON_SAVE',{channel:'BROWSER_UI'});
 const prefix='/api/v1/manager/fields/'+p.payload.field_id,uri=prefix+'/programs/'+p.payload.program_id+'/autonomous-trial',seedUri=prefix+'/seasons/'+p.payload.season_id+'/production-inputs';
 await action('拍照补充种子标签').click();const seed=rect('种子资料');await seed.getByRole('button',{name:'录入资料',exact:true}).click();
 const preview=page.waitForResponse(r=>new URL(r.url()).pathname===seedUri&&r.request().method()==='POST'&&r.request().postDataJSON()?.mode==='PREVIEW_SEED_LABEL');
 await seed.getByRole('region',{name:'扫描种子标签'}).locator('input[type=file]').setInputFiles(new URL(sourceAbsent?'./fixtures/TEST_ONLY-SOYBEAN-PHONE.jpg':'./fixtures/TEST_ONLY-MAIZE-FAO-PHONE.jpg',import.meta.url).pathname);
 const observed=await preview;assert.equal(observed.status(),200);const recognized=(await observed.json()).item;assert.equal(recognized.crop_hint,sourceAbsent?'SOYBEAN':'MAIZE');ledger.recordManagerInputAction('SEED_PHOTO_INPUT',{channel:'BROWSER_UI'});
 await expect(seed.getByText('标签内容已识别，请一次核对后保存。',{exact:true})).toBeVisible();await seed.getByRole('button',{name:'保存资料',exact:true}).click();await expect(seed.getByText('已保存并回读确认')).toBeVisible();ledger.recordManagerInputAction('SEED_CONFIRMATION',{channel:'BROWSER_UI'});
 await nav.getByRole('button',{name:'生产季计划',exact:true}).click();
 const life=()=>rect('自主试运行授权与状态');
 await expect(life().getByText(/全部作业额度为零/)).toBeVisible();const start=page.waitForResponse(r=>new URL(r.url()).pathname===uri&&r.request().method()==='POST');
 await life().getByRole('button',{name:'批准并开始自主试运行',exact:true}).click();const initial=(await(await start).json()).item;assert.equal(initial.state,'RUNNING');assert.equal(initial.reference_only,true);if(continuous){assert.equal(initial.continuous_reference,true);assert.equal(initial.max_model_operations,0);assert.equal(initial.max_model_water_m3,0);}ledger.recordManagerInputAction('START_AUTHORIZATION',{channel:'BROWSER_UI'});
 const read=async()=>page.evaluate(uri=>fetch(uri).then(r=>r.json()).then(x=>x.item),uri);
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
 await expect(life().getByText(sourceAbsent?/当前公共天气参考不可用或待重新核对/:/已取得当前公共天气参考/)).toBeVisible();const stop=page.waitForResponse(r=>new URL(r.url()).pathname===uri&&r.request().method()==='POST');
 await life().getByRole('button',{name:'撤回自主运行授权',exact:true}).click();let stopped=(await(await stop).json()).item;
 for(let i=0;i<50&&stopped.state!=='STOPPED';i++){await delay(100);stopped=await read();}assert.equal(stopped.state,'STOPPED');ledger.recordManagerInputAction('STOP_AUTHORIZATION',{channel:'BROWSER_UI'});assert.equal(stopped.checkpoint?.environment_reference?.trace??null,null);
 await afterContext.close();
 const evidence=ledger.summarize({observed_business_scope:'NORMAL_EXECUTABLE_PARTIAL_REFERENCE_ONLY_SIMULATED',actual_business_complete:false,business_stage_status:{observed:[{stage:'NORMAL_MANAGER_SETUP',observed_inputs:6},{stage:'ONE_START_AUTHORIZATION',observed_inputs:1},{stage:'BACKGROUND_REFERENCE_RECHECK',observed_inputs:0},{stage:'TERMINAL_STOP',observed_inputs:1}],uncompleted:['QUALIFIED_SIMULATED_WORK','PHYSICAL_EXECUTION','ACTUAL_ECONOMICS']}});assert.equal(evidence.summary.user_start_authorizations,1);assert.equal(evidence.summary.observed_browser_business_requests_during_background,0);
 // Actual first-run 403 was the UI's automatic Basis POST with known false permission.
 assert.equal(evidence.events.filter(e=>e.kind==='DECISION_BASIS_REQUEST_TRIGGER_UNRESOLVED').length,0);
 assert.equal(evidence.summary.manager_business_rejected_or_unconfirmed,0);
 const report={status:continuous?(sourceAbsent?'PASS_D31_COMMON_CONTINUOUS_REFERENCE_EMPTY_SOURCE_WAIT_TEST_ONLY':'PASS_D31_COMMON_CONTINUOUS_REFERENCE_DYNAMIC_SOURCE_TEST_ONLY'):'PASS_D21_NORMAL_EXECUTABLE_REFERENCE_ONLY_AUTONOMY_TEST_ONLY',continuous_reference:continuous,source_absent:sourceAbsent,crop_code:p.payload.crop_code,initial_reference:before.checkpoint.environment_reference,manager_start_authorizations:1,no_plan_or_field_preseed:true,seed_original_sha256:recognized.original_sha256,background_browser_closed:true,background_session_logged_out:true,background_isolated_server_api_mutations:mutationsAfter-mutationsBefore,background_server_observation_semantics:'REDACTED_LOCAL_PROCESS_RESPONSE_EVENTS',
  checkpoint_revision_before:before.checkpoint?.recorded_revision??0,checkpoint_revision_after:after.checkpoint.recorded_revision,reference:after.checkpoint.environment_reference,terminal_state:stopped.state,physical_execution:false,actual_business_complete:false,production_hold:true,ledger:evidence};
 const output=continuous?(process.env.GEOX_TEST_D31_STARTUP_OUTPUT??process.env.GEOX_TEST_D21_STARTUP_OUTPUT):process.env.GEOX_TEST_D21_STARTUP_OUTPUT;if(output)await writeFile(output,JSON.stringify(report,null,2));
 console.log(JSON.stringify({...report,ledger:evidence.summary}));
});
