// Actual conventional manager executable, independently initialized isolated
// DB/owner, no model work or pre-bound device. Run once for 6 and once for 15
// physically simulated registered devices using the existing owner fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {writeFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {createManagerBusinessInterventionLedgerV1} from './manager_business_intervention_ledger_v1.mjs';
import {connectNativeManagerDeviceSetThroughUiV1,summarizeDeviceDirectoryForAcceptanceV1} from './manager_device_collection_browser_helper_v1.mjs';
import {readIsolatedManagerAdmissionV1} from '../../../scripts/product/e2e01/manager-local-isolated-infrastructure.mjs';
const connection=process.env.GEOX_I1_REAL_CONNECTION_FILE,file=process.env.GEOX_TEST_D29_OWNER_ADMISSION;
const hostLog=process.env.GEOX_TEST_D29_HOST_LOG,evidenceFile=process.env.GEOX_TEST_D29_EVIDENCE,expected=Number(process.env.GEOX_TEST_D29_EXPECTED_DEVICE_COUNT),lose=process.env.GEOX_TEST_D29_LOSE_BATCH_RESPONSE==='1';
const delay=ms=>new Promise(ok=>setTimeout(ok,ms)),redact=s=>s.replace(/ticket=[a-f0-9]{64}/g,'ticket=REDACTED');
test('ordinary manager confirms one exact resolved simulator collection without a per-device write or automatic replay',{skip:!(connection&&file),timeout:240000},async t=>{
 assert([6,15].includes(expected));const owner=readIsolatedManagerAdmissionV1(file).a,w=owner.modeled_work,d=w.devices;
 assert.equal(w.purpose,'LIMITED_SIMULATED_SEASON_TEST_ONLY');assert.equal(owner.physical_execution,false);assert.equal(owner.production_hold,true);
 const deviceIds=[d.soil_probe_id,d.rootzone_probe_id,d.weather_station_id,d.seed_drill_id,d.fertilizer_applicator_id,d.reservoir_id,...Object.entries(d.review_sources??{}).filter(([k])=>k.endsWith('_id')).map(([,v])=>v)];
 assert.equal(deviceIds.length,expected);assert.equal(new Set(deviceIds).size,expected);
 const ledger=createManagerBusinessInterventionLedgerV1({scenario:'TEST_ONLY-D29-ordinary-device-collection-'+expected+(lose?'-lost-response':'')});
 ledger.recordEnvironmentPrerequisite('INDEPENDENT_OWNER_SIMULATED_DEVICE_INSTALLATION_NOT_REAL_NETWORK_DISCOVERY','COMPLETED',{device_count:expected});ledger.recordTechnicalAction('START_ORDINARY_MANAGER_EXECUTABLE');
 let phase='STARTUP',completed=false;
 t.after(async()=>{if(!completed&&evidenceFile){const partial=ledger.summarize({observed_business_scope:'DEVICE_COLLECTION_INCOMPLETE',actual_business_complete:false});await writeFile(evidenceFile+'.partial.json',JSON.stringify({status:'INCOMPLETE_D29_DEVICE_COLLECTION_TEST_ONLY',failure_phase:phase,ledger:partial},null,2),{mode:0o600});}});
 try{
 const child=spawn(process.execPath,['--import','tsx','scripts/product/e2e01/manager-local.mjs','--isolated-autonomy-test-only',file,connection],{cwd:process.cwd(),env:{...process.env,NODE_ENV:'test',MCFT_I1_TEST_ONLY:'1'},stdio:['ignore','pipe','pipe']});
 let log='',loginSeen=false;
 const ready=new Promise((ok,fail)=>{const timer=setTimeout(()=>fail(Error('STARTUP_NOT_READY '+redact(log))),45000);const seen=b=>{log+=b.toString();if(loginSeen){log=redact(log);return;}const m=/LOGIN_URL=(http:\/\/127\.0\.0\.1:\d+\/auth\/login\?ticket=[a-f0-9]{64})\n/.exec(log);if(m){loginSeen=true;log=redact(log);clearTimeout(timer);ok(m[1]);}};child.stdout.on('data',seen);child.stderr.on('data',seen);child.once('exit',code=>{clearTimeout(timer);fail(Error('STARTUP_EXIT_'+code+' '+redact(log)));});});
 t.after(async()=>{if(child.exitCode===null&&child.signalCode===null){child.kill('SIGTERM');await Promise.race([once(child,'exit'),delay(3000)]);if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');}if(hostLog)await writeFile(hostLog,redact(log),{mode:0o600});});
 const login=await ready,address=new URL(login).origin;assert.match(log,/PASS_ISOLATED_MANAGER_NORMAL_STARTUP \/ TEST_ONLY \/ PRODUCTION_HOLD \/ LIMITED_SEASON_MODELED_WORK/);
 const installation=log.split('\n').flatMap(l=>{if(!l.startsWith('{"event":"PASS_ISOLATED_NATIVE_SIMULATED_DEVICE_INSTALLATION"'))return [];try{return [JSON.parse(l)];}catch{return [];}});
 assert.equal(installation.length,1);assert.equal(installation[0].registered,expected);assert.equal(installation[0].bound,0);assert.equal(installation[0].production,false);
 const browser=await chromium.launch({executablePath:process.env.GEOX_TEST_MANAGER_CHROMIUM_EXECUTABLE,headless:true,args:['--no-sandbox']});t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:1440,height:1000}});ledger.attachBrowserContext(context,{origin:address});await context.route('**/*',r=>new URL(r.request().url()).origin===address?r.continue():r.abort());
 const page=await context.newPage();page.setDefaultTimeout(20000);
 const action=name=>page.getByRole('button',{name,exact:true}),input=(kind,detail)=>ledger.recordManagerInputAction(kind,{channel:'BROWSER_UI',detail}),read=uri=>page.evaluate(uri=>fetch(uri).then(async r=>{if(!r.ok)throw Error('READ_'+r.status);return r.json();}),uri);
 phase='FIRST_NORMAL_FIELD';await page.goto(login);await page.getByLabel('第一块田名称').fill('TEST_ONLY D29 '+expected+' 设备田');
 const registered=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/manager/fields'&&r.request().method()==='POST');await action('确认登记第一块田').click();const registeredResponse=await registered;assert.equal(registeredResponse.status(),200);const field=(await registeredResponse.json()).field_id;assert.equal(typeof field,'string');input('FIELD_REGISTRATION');
 await action('打开首块田边界').click();
 // A normal field and legitimate current workspace are sufficient for
 // connection; no plan, crop decision or production authority is preseeded.
 // Observe the actual ordinary component GET after navigation, independently
 // of the helper's later explicit readback. Do not log body or credentials.
 let directoryGets=0;
 const directoryPath='/api/v1/manager/fields/'+field+'/resources/device-connections';
 const observeDirectory=async response=>{
  if(response.request().method()!=='GET'||new URL(response.url()).pathname!==directoryPath||directoryGets>=4)return;
  const ordinal=++directoryGets;const value=await response.json().catch(()=>null);
  console.log('D29_BROWSER_NATIVE_DIRECTORY_GET',JSON.stringify({ordinal,...summarizeDeviceDirectoryForAcceptanceV1(value,response.status())}));
 };
 page.on('response',observeDirectory);t.after(()=>page.off('response',observeDirectory));
 await action('设备与供水').click();
 const card=page.getByRole('region',{name:'已获准设备连接'}),prefix='/api/v1/manager/fields/'+field;
 phase='ONE_COLLECTION_CONFIRMATION';
 const result=await connectNativeManagerDeviceSetThroughUiV1({page,card,prefix,deviceIds,read,input,requireCollection:true,loseResponse:lose});
 assert.equal(result.manager_connection_inputs,1);assert.equal(result.manager_connection_posts,1);assert.equal(result.automatic_post_retries,0);
 // Remount the ordinary device view and confirm the set remains connected, never asks
 // for re-authorization just because a response was lost or UI remounted.
 const postCount=()=>log.split('\n').filter(l=>l.startsWith('{"event":"ISOLATED_API_MUTATION_RESPONSE"')).length;
 const beforeReload=postCount();await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'生产季计划',exact:true}).click();await action('设备与供水').click();
 await expect(card.getByText('已读取当前关联设备；无需重复连接。',{exact:true})).toBeVisible({timeout:90000});await expect(card.getByRole('button',{name:'一次确认全部已匹配设备',exact:true})).toHaveCount(0);
 assert.equal(postCount(),beforeReload,'READBACK_REMOUNT_MUST_NOT_MUTATE');
 const after=await read(prefix+'/resources/device-connections');assert.deepEqual(after.devices.filter(x=>x.status==='CONNECTED').map(x=>x.device_id).sort(),[...deviceIds].sort());
 const evidence=ledger.summarize({observed_business_scope:'ORDINARY_DEVICE_COLLECTION_CONNECTION_ONLY',actual_business_complete:false,business_stage_status:{observed:[{stage:'NORMAL_FIELD_REGISTRATION'},{stage:'ONE_DEVICE_COLLECTION_AUTHORIZATION',device_count:expected},{stage:'INDEPENDENT_CURRENT_BINDING_READBACK'}],uncompleted:['REAL_DEVICE_DISCOVERY','FULL_ACTUAL_BUSINESS_NOT_ESTABLISHED','MODEL_WORK_NOT_RUN_IN_THIS_FOCUSED_ACCEPTANCE']}});
 const stats=evidence.summary;assert.equal(stats.observed_device_connection_collection_ui_inputs,1);assert.equal(stats.device_connection_collection_attempts,1);assert.equal(stats.device_connection_collection_http_success,lose?0:1);assert.equal(stats.device_connection_collection_failed_or_unconfirmed,lose?1:0);assert.equal(stats.device_connection_collection_repeated_exact_proposal_attempts,0);assert.equal(stats.user_start_authorizations,0);
 await context.close();
 const report={status:'PASS_D29_ONE_NORMAL_COLLECTION_AUTHORIZATION_'+expected+'_TEST_ONLY',production_hold:true,physical_execution:false,device_count:expected,actual_network_discovery:false,discovery_basis:'INDEPENDENT_PRE_REGISTERED_SIMULATED_DEVICE_PERMIT_AND_CURRENT_NATIVE_SKILL_MATCH',manual_technical_fields:0,result,ledger:evidence};
 if(evidenceFile)await writeFile(evidenceFile,JSON.stringify(report,null,2),{mode:0o600});
 console.log(JSON.stringify({...report,ledger:stats}));completed=true;
 }catch(e){throw Error(redact(e?.stack??String(e)));}
});
