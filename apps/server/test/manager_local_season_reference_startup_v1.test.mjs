// Ordinary CLI and normal manager UI, fresh dedicated isolated database.
// This observer never writes a plan, stage, source, forecast, work or receipt.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {writeFile,appendFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {createManagerBusinessInterventionLedgerV1} from './manager_business_intervention_ledger_v1.mjs';
import {connectNativeManagerDeviceSetThroughUiV1} from './manager_device_collection_browser_helper_v1.mjs';
import {readIsolatedManagerAdmissionV1} from '../../../scripts/product/e2e01/manager-local-isolated-infrastructure.mjs';
const connection=process.env.GEOX_I1_REAL_CONNECTION_FILE,file=process.env.GEOX_TEST_D28_OWNER_ADMISSION;
const hostLog=process.env.GEOX_TEST_D28_HOST_LOG,evidenceFile=process.env.GEOX_TEST_D28_EVIDENCE;
const delay=ms=>new Promise(ok=>setTimeout(ok,ms)),redact=s=>s.replace(/ticket=[a-f0-9]{64}/g,'ticket=REDACTED');
const focusedNTop=process.env.GEOX_TEST_D30_N_TOP_ADJACENT_ONLY==='1';
// Separate localized verification; the normal full-lane test below always runs its original complete assertions.
async function normalSeasonReference(t,adjacentOnly){
 const owner=readIsolatedManagerAdmissionV1(file).a,w=owner.modeled_work,modeledNTop=!!w.n_top_work_approval_ref;
 if(adjacentOnly||process.env.GEOX_TEST_D30_MODELED_N_TOP==='1')assert(modeledNTop,'EXPLICIT_D30_MODELED_N_TOP_OWNER_PERMIT_REQUIRED');
 assert.equal(w.purpose,'LIMITED_SIMULATED_SEASON_TEST_ONLY');assert(w.max_model_water_m3>0);assert.equal(w.max_model_operations,1);assert(w.season_work_approval_ref&&w.preseason_work_approval_ref);
 assert.equal(owner.reference_only,false);assert(w.nutrition&&w.harvest&&w.devices.review_sources&&w.harvest.world.source_original_ref===null&&w.harvest.world.rights_evidence_ref===null);const H=Math.floor(Date.now()/3600000)*3600000+3600000;assert(Date.parse(owner.expires_at)>Date.now()+2*3600000+600000&&H-Date.now()>(modeledNTop?24:15)*60000);assert.equal(w.source.calendar.wall_schedule.resume_at_ms,H+4*60000);
 const ledger=createManagerBusinessInterventionLedgerV1({scenario:modeledNTop?'TEST_ONLY-D30-normal-executable-season-modeled-n-top':'TEST_ONLY-D28-normal-executable-season-reviews'});
 ledger.recordEnvironmentPrerequisite('EXPLICIT_INDEPENDENT_SYNTHETIC_SEEDBED_SCIENCE_DEVICE_STOCK_AND_BOUNDED_WORK_APPROVALS');ledger.recordTechnicalAction('START_NORMAL_MANAGER_EXECUTABLE');
 let phase='STARTUP',completed=false,observedBackground=null,verifiedAdjacentReadback=null;
 t.after(async()=>{if(!completed&&evidenceFile){
 const partial=ledger.summarize({observed_business_scope:'NORMAL_EXECUTABLE_SEASON_INCOMPLETE',actual_business_complete:false,business_stage_status:{observed:[],uncompleted:['JOINT_ACCEPTANCE_NOT_COMPLETED','FULL_ACTUAL_BUSINESS_NOT_ESTABLISHED']}});
 await writeFile(evidenceFile+'.partial.json',JSON.stringify({status:'INCOMPLETE_D28_NORMAL_HOST_TEST_ONLY',failure_phase:phase,background_server_observation:observedBackground,...(adjacentOnly&&verifiedAdjacentReadback?{verified_adjacency_before_terminal:verifiedAdjacentReadback}:{}),actual_business_complete:false,production_hold:true,ledger:partial},null,2),{mode:0o600});
 }});
 try {
 const child=spawn(process.execPath,['--import','tsx','scripts/product/e2e01/manager-local.mjs','--isolated-autonomy-test-only',file,connection],{cwd:process.cwd(),env:{...process.env,NODE_ENV:'test',MCFT_I1_TEST_ONLY:'1'},stdio:['ignore','pipe','pipe']});
 let log='',loginSeen=false,offset=0,writes=Promise.resolve();const liveMarkers=process.env.GEOX_TEST_D28_LIVE_MARKERS;
 function streamMarkers(){if(!liveMarkers||!loginSeen)return;const end=log.lastIndexOf('\n')+1;if(end<=offset)return;
  const lines=log.slice(offset,end).split('\n').filter(l=>/^((?:D2[3678]|D30)_[A-Z_]+ |LOCAL_SEASON_[A-Z_]+ |\{"event":"(?:ISOLATED_API_MUTATION_RESPONSE|D26_PRESEASON_RESOURCE_EFFECT_RETAINED|D30_N_TOP_RESOURCE_EFFECT_RETAINED|D28_N_TOP_INDEPENDENT_DELIVERY_RETAINED|D28_N_TOP_STOCK_AFTER_DELIVERY|ISOLATED_SIMULATED_RESERVOIR_OBSERVED)")/.test(l));offset=end;
  if(lines.length)writes=writes.then(()=>appendFile(liveMarkers,redact(lines.join('\n')+'\n'),{mode:0o600})).catch(()=>console.warn('D28_LIVE_MARKERS_UNAVAILABLE'));
 }
 const ready=new Promise((ok,fail)=>{const timer=setTimeout(()=>fail(Error('STARTUP_NOT_READY '+redact(log))),45000);const seen=b=>{log+=b.toString();if(loginSeen){log=redact(log);streamMarkers();return;}const m=/LOGIN_URL=(http:\/\/127\.0\.0\.1:\d+\/auth\/login\?ticket=[a-f0-9]{64})\n/.exec(log);if(m){loginSeen=true;log=redact(log);streamMarkers();clearTimeout(timer);ok(m[1]);}};child.stdout.on('data',seen);child.stderr.on('data',seen);child.once('exit',code=>{clearTimeout(timer);fail(Error('STARTUP_EXIT_'+code+' '+redact(log)));});});
 t.after(async()=>{if(child.exitCode===null&&child.signalCode===null){child.kill('SIGTERM');await Promise.race([once(child,'exit'),delay(3000)]);if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');}await writes;if(hostLog)await writeFile(hostLog,redact(log),{mode:0o600});});
 const login=await ready,address=new URL(login).origin;phase='NORMAL_MANAGER_SETUP';
 assert.match(log,/PASS_ISOLATED_MANAGER_NORMAL_STARTUP \/ TEST_ONLY \/ PRODUCTION_HOLD \/ LIMITED_SEASON_MODELED_WORK/);
 assert.match(log,/"event":"PASS_ISOLATED_NATIVE_SIMULATED_DEVICE_INSTALLATION","registered":15,"bound":0/);
 ledger.recordEnvironmentPrerequisite('FIFTEEN_NATIVE_SIMULATED_DEVICES_INSTALLED_UNBOUND');
 const browser=await chromium.launch({executablePath:process.env.GEOX_TEST_MANAGER_CHROMIUM_EXECUTABLE,headless:true,args:['--no-sandbox']});t.after(()=>browser.close());
 const createContext=async()=>{const c=await browser.newContext({viewport:{width:1440,height:1000}});ledger.attachBrowserContext(c,{origin:address});await c.route('**/*',r=>new URL(r.request().url()).origin===address?r.continue():r.abort());return c;};
 const context=await createContext();let page=await context.newPage();page.setDefaultTimeout(15000);
 const action=name=>page.getByRole('button',{name,exact:true}),rect=name=>page.getByRole('region',{name,exact:true}),input=(kind,detail)=>ledger.recordManagerInputAction(kind,{channel:'BROWSER_UI',detail});
 const nav=()=>page.getByRole('navigation',{name:'田块工作区导航'});const read=async(uri)=>page.evaluate(uri=>fetch(uri).then(async r=>{if(!r.ok)throw Error('READ_'+r.status);return r.json();}),uri);
 await page.goto(login);await page.getByLabel('第一块田名称').fill('TEST_ONLY D28 计划田');
 const registered=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/manager/fields'&&r.request().method()==='POST');await action('确认登记第一块田').click();assert.equal((await registered).status(),200);input('FIELD_REGISTRATION');
 await action('打开首块田边界').click();const land=rect('田块档案'),polygon={type:'Polygon',coordinates:[[[5.2,52.1],[5.20133,52.1],[5.20133,52.101],[5.2,52.101],[5.2,52.1]]]};
 await land.getByLabel('选择边界文件',{exact:true}).setInputFiles({name:'TEST_ONLY-boundary.geojson',mimeType:'application/geo+json',buffer:Buffer.from(JSON.stringify(polygon))});input('FIELD_BOUNDARY_FILE_INPUT');
 await land.getByRole('button',{name:'确认保存边界',exact:true}).click();await expect(land.getByText(/边界已保存并完成原生回读/)).toBeVisible();input('FIELD_BOUNDARY_SAVE');

 const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
 await nav().getByRole('button',{name:'生产季计划',exact:true}).click();await action('已确定玉米 · 新建计划季').click();
 await page.getByLabel('计划开始日期').fill(day(-1));await page.getByLabel('计划结束日期').fill(w.source.calendar.end_day);
 await page.getByText('补充生产目标与品种（选填）',{exact:true}).click();await page.getByLabel('计划收获商品',{exact:true}).selectOption('GRAIN_MAIZE');
 await page.getByLabel('计划种植面积 ha',{exact:true}).fill('1');await page.getByLabel('目标产量 t/ha',{exact:true}).fill('10');
 await page.getByText('作物目标与经营约束（可选）',{exact:true}).click();await page.getByLabel('每日灌溉上限 mm',{exact:true}).fill(String(w.devices.max_depth_mm));
 const planResponse=page.waitForResponse(r=>/\/programs$/.test(new URL(r.url()).pathname)&&r.request().method()==='POST');await action('保存种植方案').click();
 const response=await planResponse;assert.equal(response.status(),200,await response.text());const p=(await response.json()).item;
 assert(!p.payload.manager_reported_sowing);assert.equal(p.payload.targets.planned_area_ha,1);assert.equal(p.payload.targets.yield_kg_per_ha,10000);input('PRODUCTION_PLAN_AND_SEASON_SAVE',{daily_irrigation_cap_mm:w.devices.max_depth_mm});
 const prefix='/api/v1/manager/fields/'+p.payload.field_id,uri=prefix+'/programs/'+p.payload.program_id+'/autonomous-trial',seedUri=prefix+'/seasons/'+p.payload.season_id+'/production-inputs';
 await action('拍照补充种子标签').click();const seed=rect('种子资料');await expect(seed.getByRole('region',{name:'扫描种子标签'}).locator('input[type=file]')).toBeVisible();
 const preview=page.waitForResponse(r=>new URL(r.url()).pathname===seedUri&&r.request().method()==='POST'&&r.request().postDataJSON()?.mode==='PREVIEW_SEED_LABEL');
 await seed.getByRole('region',{name:'扫描种子标签'}).locator('input[type=file]').setInputFiles(new URL('./fixtures/TEST_ONLY-D23-MAIZE-FAO-PHONE.jpg',import.meta.url).pathname);
 const observed=await preview;assert.equal(observed.status(),200,await observed.text());const recognized=(await observed.json()).item;assert.equal(recognized.crop_hint,'MAIZE');input('SEED_PHOTO_INPUT');
 await expect(seed.getByText('标签内容已识别，请一次核对后保存。',{exact:true})).toBeVisible();await seed.getByRole('button',{name:'保存资料',exact:true}).click();await expect(seed.getByText('已保存并回读确认')).toBeVisible();input('SEED_CONFIRMATION');
 await action('设备与供水').click();const card=rect('已获准设备连接');
 const connectionEvidence=await connectNativeManagerDeviceSetThroughUiV1({page,card,prefix,deviceIds:[w.devices.soil_probe_id,w.devices.seed_drill_id,w.devices.fertilizer_applicator_id,w.devices.rootzone_probe_id,w.devices.weather_station_id,w.devices.reservoir_id,...Object.entries(w.devices.review_sources).filter(([k])=>k.endsWith('_id')).map(([,v])=>v)],read,input});

 await nav().getByRole('button',{name:'生产季计划',exact:true}).click();
 const life=()=>rect('自主试运行授权与状态');
 await expect(life().getByText(/最多 1 项模拟灌溉/)).toBeVisible();await expect(life().getByText(/模拟播种最多一次/)).toBeVisible();await expect(life().getByText(/模拟基肥氮最多一次/)).toBeVisible();
 if(modeledNTop){await expect(life().getByText(/限定窗口模拟追肥最多一次/)).toBeVisible();await expect(life().getByText(/不建立实际田间氮检测方法等价、科学处方或真实设备执行权限/)).toBeVisible();}
 phase='NORMAL_MANAGER_START';const start=page.waitForResponse(r=>new URL(r.url()).pathname===uri&&r.request().method()==='POST');
 await life().getByRole('button',{name:'批准并开始自主试运行',exact:true}).click();const attempt=adjacentOnly?ledger.recordObservedManagerAuthorizationAttempt('START_AUTHORIZATION'):null;
 let sr;try{sr=await start;}catch(e){attempt?.observeResponse(null);throw e;}attempt?.observeResponse(sr.status());assert.equal(sr.status(),200,await sr.text());const initial=(await sr.json()).item;
 assert.equal(initial.state,'RUNNING');assert.equal(initial.reference_only,false);assert.equal(initial.max_model_operations,1);assert.equal(initial.max_model_water_m3,w.max_model_water_m3);if(modeledNTop)assert(initial.work_limits?.some(r=>r.candidate_id==='TEST_ONLY_N_TOP_WORK'&&r.model_qualification==='MODEL_N_TOP_WINDOW'&&r.real_method_qualification===false));if(attempt)attempt.confirmObservedResult();else input('START_AUTHORIZATION');
 const rows=prefix=>log.split('\n').flatMap(l=>{if(!l.startsWith(prefix+' '))return [];try{return [JSON.parse(l.slice(prefix.length+1))];}catch{return [];}});
 // A later independent delivery may re-verify the exact prior BASE receipt/effect.
 // Count unique receipts, reject any inconsistent repeated marker; the final independent
 // original journal still requires exactly two durable claims/receipts and two effects.
 const verifiedRows=()=>{const byReceipt=new Map();for(const r of rows('D27_NORMAL_PRESEASON_VERIFIED_EFFECT')){assert(typeof r.receipt_id==='string'&&r.receipt_id.length>0);const prior=byReceipt.get(r.receipt_id);if(prior)assert.deepEqual(r,prior,'CONFLICTING_PRESEASON_EFFECT_REVERIFICATION');else byReceipt.set(r.receipt_id,r);}return [...byReceipt.values()];};
 let before;for(let i=0;i<55;i++){before=(await read(uri)).item;if(before?.checkpoint?.recorded_revision>0)break;await delay(200);}
 assert.equal(before.state,'RUNNING');assert(before.checkpoint?.recorded_revision>0);assert.equal(before.work_results?.length??0,0);assert.equal(rows('D26_NORMAL_RAW_SEEDBED_OBSERVATION').some(r=>r.value_c===12),false,'MUST_LOG_OUT_BEFORE_WARM_SOURCE');
 await action('退出登录').click();await expect(page.getByRole('link',{name:'经理登录'})).toBeVisible();await context.close();await delay(100);
 const count=()=>log.split('\n').filter(l=>l.startsWith('{"event":"ISOLATED_API_MUTATION_RESPONSE"')).length;
 const mutationsBefore=count();ledger.beginBackground({browser_closed:true,session_logged_out:true});phase='AUTONOMOUS_BACKGROUND';
 const nTopVerified=()=>{const byReceipt=new Map();for(const r of rows('D30_NORMAL_MODELED_N_TOP_VERIFIED_EFFECT')){assert(typeof r.receipt_id==='string'&&r.receipt_id.length>0);const old=byReceipt.get(r.receipt_id);if(old)assert.deepEqual(r,old);else byReceipt.set(r.receipt_id,r);}return [...byReceipt.values()];};
 // Focused adjacency case uses the same original independent source schedule,
 // actual UTC validity, normal host and one manager consent. It observes only
 // the base→sow→growth→N_TOP effect/recheck boundary; it cannot PASS the full test.
 if(adjacentOnly){
  const deadline=Math.min(Date.now()+22*60000,H-5*60000);
  const {readD30NTopAdjacentEvidenceV1}=await import('./manager_local_n_top_adjacent_evidence_v1.mjs');
  const markers=()=>({verified:verifiedRows(),effects:rows('D26_SEEDBED_WORK_EFFECT_RETAINED'),top:nTopVerified(),stock:log.split('\n').flatMap(l=>{if(!/^\{"event":"(?:D26_PRESEASON_RESOURCE_EFFECT_RETAINED|D30_N_TOP_RESOURCE_EFFECT_RETAINED|D28_N_TOP_STOCK_AFTER_DELIVERY|D28_N_TOP_INDEPENDENT_DELIVERY_RETAINED)"/.test(l))return [];try{return [JSON.parse(l)];}catch{return [];}})});
  let adjacent=null;
  while(Date.now()<deadline){
   assert.equal(child.exitCode,null,'NORMAL_HOST_EXITED_IN_N_TOP_ADJACENCY');
   if(verifiedRows().length===2&&nTopVerified().length===1){
    adjacent=await readD30NTopAdjacentEvidenceV1({connectionFile:connection,owner,program:p,...markers(),final:false});
    if(adjacent)break;
   }
   await delay(1000);
  }
  assert(adjacent,'NO_ORIGINAL_DURABLE_SOW_TO_GROWTH_N_TOP_EFFECT_AND_POSTWORK_RECHECK');
  const mutationsAfter=count();assert.equal(mutationsAfter,mutationsBefore);ledger.endBackground();
  observedBackground={window_completed:true,server_mutation_responses:mutationsAfter-mutationsBefore,browser_closed:true,session_logged_out:true};verifiedAdjacentReadback=adjacent;
  phase='LOCAL_ADJACENCY_READBACK_AND_STOP';const c=await createContext();page=await c.newPage();await page.goto(login);
  const state=(await read(uri)).item;assert.equal(state.program_fact_id,p.fact_id);assert.equal(state.state,'RUNNING');assert.equal(state.work_results?.length,3);
  const top=state.work_results.find(r=>r.candidate_id==='TEST_ONLY_N_TOP_WORK');
  assert(top&&top.kind==='TOP_DRESSING_SIMULATION'&&top.model_qualification==='MODEL_N_TOP_WINDOW'&&top.real_method_qualification===false&&top.scientific_timing_established===false);
  assert.equal(top.quantity,adjacent.top_quantity);assert.equal(top.actual_quantity,null);assert.equal(top.actual_cost,null);
  await page.getByRole('navigation',{name:'GEOX 五产品导航'}).getByRole('button',{name:'FOP 生产计划与工作经营',exact:true}).click();
  await expect(life().getByText(/后台已启动/)).toBeVisible();
  const stop=page.waitForResponse(r=>new URL(r.url()).pathname===uri&&r.request().method()==='POST');await life().getByRole('button',{name:'撤回自主运行授权',exact:true}).click();
  let stopped=(await(await stop).json()).item;for(let i=0;i<80&&stopped.state!=='STOPPED';i++){await delay(200);stopped=(await read(uri)).item;}assert.equal(stopped.state,'STOPPED');input('STOP_AUTHORIZATION');await c.close();
  phase='LOCAL_ADJACENCY_DURABLE_READBACK';const durable=await readD30NTopAdjacentEvidenceV1({connectionFile:connection,owner,program:p,...markers(),final:true});assert(durable);
  assert.equal(durable.top_receipt_id,adjacent.top_receipt_id);
  const evidence=ledger.summarize({observed_business_scope:'NORMAL_EXECUTABLE_LOCAL_SOW_THERMAL_N_TOP_ADJACENCY_ONLY',actual_business_complete:false,durable_authorization_count:durable.consent_count,business_stage_status:{observed:[{stage:'NORMAL_MANAGER_SETUP'},{stage:'ONE_START_AUTHORIZATION'},{stage:'ORIGINAL_MODELED_BASE_AND_SOW'},{stage:'INDEPENDENT_MODELED_THERMAL_HISTORY'},{stage:'N_TOP_RESOURCE_HOLD_RECOVERY_AND_DURABLE_WORK'},{stage:'POSTWORK_RECHECK'},{stage:'TERMINAL_STOP'}],uncompleted:['FULL_SEASON','REAL_CLIENT','REAL_N_TOP_METHOD_QUALIFICATION','PHYSICAL_EXECUTION','ACTUAL_ECONOMICS']}});
  assert.equal(evidence.summary.user_start_authorizations,1);assert.equal(evidence.summary.user_stop_authorizations,1);assert.equal(evidence.summary.observed_browser_business_requests_during_background,0);assert.equal(evidence.summary.authorization_count_reconciled,true);
  const report={status:'PASS_NORMAL_NL_MODELED_SOW_GROWTH_N_TOP_ADJACENCY_ONLY',durable,background_isolated_api_mutations:mutationsAfter-mutationsBefore,terminal_state:stopped.state,physical_execution:false,production_hold:true,actual_business_complete:false,test_only:true,real_n_top_method_qualification:false,ledger:evidence};
  if(evidenceFile)await writeFile(evidenceFile,JSON.stringify(report,null,2),{mode:0o600});console.log(JSON.stringify({...report,ledger:evidence.summary}));completed=true;return;
 }
 const firstDeadline=Math.min(Date.now()+(modeledNTop?22:14)*60000,H-5*60000);
 while(Date.now()<firstDeadline){assert.equal(child.exitCode,null,'NORMAL_HOST_EXITED');if(verifiedRows().length===2&&(!modeledNTop||nTopVerified().length===1)&&rows('D27_NORMAL_MODELED_THERMAL_INPUT').some(r=>r.complete_days===w.source.calendar.wall_schedule.pause_after_day_offset))break;await delay(1000);}
 assert.equal(verifiedRows().length,2,'PRESEASON_BOTH_EFFECTS_REQUIRED_BEFORE_WAITING_ACTUAL_HOUR');
 if(modeledNTop){assert.equal(nTopVerified().length,1,'D30_EXACT_MODELED_N_TOP_DURABLE_EFFECT_BEFORE_ACTUAL_HOUR');assert(rows('D30_NORMAL_MODELED_N_TOP_QUALIFICATION').some(r=>r.reason==='MODEL_N_TOP_QUALIFIED'&&r.real_method_qualification===false&&r.model_qualification==='MODEL_N_TOP_WINDOW'));}
 assert(rows('D27_NORMAL_MODELED_THERMAL_INPUT').some(r=>r.complete_days===w.source.calendar.wall_schedule.pause_after_day_offset),'COMPLETE_INDEPENDENT_MODELED_DAILY_HISTORY_REQUIRED_BEFORE_ACTUAL_HOUR');
 // The independent model world advances after its predeclared actual H+4
 // wall time whether or not irrigation succeeds; the observer never sends
 // any action or changes the date. Keep collecting later preharvest HOLD.
 const deadline=H+12*60000;
 const finalDay=new Date(Date.parse(w.source.calendar.start_day)+w.source.calendar.daily_extrema.length*86400000).toISOString().slice(0,10);
 const finalReady=()=>{const m=rows('D28_MODELED_REVIEW_RAW_RETAINED').filter(r=>r.modeled_day===finalDay);return rows('D27_MODELED_DAILY_EXTREMA_RETAINED').length===w.source.calendar.daily_extrema.length&&Object.values(w.source.calendar.harvest.devices).every(d=>m.some(r=>r.device_id===d))&&m.filter(r=>r.device_id===w.source.calendar.harvest.devices.kernel).length===2;};
 while(Date.now()<deadline){assert.equal(child.exitCode,null,'NORMAL_HOST_EXITED');if(finalReady())break;await delay(2000);}
 assert(finalReady(),'ALL_LATER_INDEPENDENT_MODELED_DAYS_AND_PREHARVEST_RAW_REQUIRED');
 await delay(25000); // ordinary controller reevaluation; no app mutation or time advance
 const waterApplied=rows('D23_SIMULATED_WORLD_EFFECT_RETAINED').length===1;
 assert(rows('D23_SIMULATED_WORLD_EFFECT_RETAINED').length<=1,'AT_MOST_AUTHORIZED_ONE_MODELED_WATER_EFFECT');if(modeledNTop)assert(waterApplied,'D30_SAME_PLAN_MODELED_WATER_EFFECT_REQUIRED');
 const actualWeather=rows('D27_MODELED_DAILY_EXTREMA_RETAINED'),pause=w.source.calendar.wall_schedule.pause_after_day_offset;
 assert(actualWeather.length===w.source.calendar.daily_extrema.length);
 assert(Date.parse(actualWeather[pause-1].actual_wall_observed_at)<H&&Date.parse(actualWeather[pause].actual_wall_observed_at)>=w.source.calendar.wall_schedule.resume_at_ms);
 assert(Object.values(w.source.calendar.n_top.devices).every(d=>rows('D28_MODELED_REVIEW_RAW_RETAINED').some(r=>r.device_id===d)));
 const bound=rows('D27_NORMAL_PLAN_SINGLE_FACILITY_BOUND')[0]?.bound??null;
 if(waterApplied){
  assert.equal(rows('D23_NATIVE_SOURCE_PRECOMMITTED').length,1);assert.equal(rows('D23_NORMAL_HOST_NATIVE_PAIR_RETAINED').length,1);
  assert.equal(rows('D23_NATIVE_SOURCE_PRECOMMITTED')[0].logical,new Date(H).toISOString());assert(Date.parse(rows('D23_NATIVE_SOURCE_PRECOMMITTED')[0].actual_source_commit_ack)<H);
  assert(Date.parse(rows('D23_NORMAL_HOST_NATIVE_PAIR_RETAINED')[0].actual_published_at)>=H);assert(bound&&bound.action_authority===false);
 }
 await delay(12000);const mutationsAfter=count();assert.equal(mutationsAfter,mutationsBefore);ledger.endBackground();
 observedBackground={window_completed:true,server_mutation_responses:mutationsAfter-mutationsBefore,browser_closed:true,session_logged_out:true};
 phase='PRESEASON_JOINT_ASSERTIONS';
 const stockEffects=log.split('\n').flatMap(l=>{if(!l.startsWith('{"event":"D26_PRESEASON_RESOURCE_EFFECT_RETAINED"')&&!l.startsWith('{"event":"D30_N_TOP_RESOURCE_EFFECT_RETAINED"'))return [];try{return [JSON.parse(l)];}catch{return [];}});
 const observations=rows('D26_NORMAL_RAW_SEEDBED_OBSERVATION'),pairs=rows('D26_NORMAL_SEEDBED_SOURCE_RETAINED'),effects=rows('D26_SEEDBED_WORK_EFFECT_RETAINED'),verified=verifiedRows(),resources=rows('D27_NORMAL_PLAN_CURRENT_RESOURCES');
 assert.deepEqual(observations.map(x=>x.value_c),[8,9,12]);assert.equal(new Set(observations.map(x=>x.raw_fact_id)).size,3);
 assert(observations.every(x=>x.scope.program_fact_id===p.fact_id&&Date.parse(x.actual_commit_ack_at)>=Date.parse(x.actual_observed_at)));
 assert(pairs.length>=2);assert.equal(effects.length,2);assert.equal(verified.length,2);assert.deepEqual(effects.map(x=>x.work_kind),['BASE_FERTILIZATION','SOWING']);
 assert.deepEqual(effects.map(x=>x.field_transition),['UNCHANGED_PRE_SOWING','NOT_SOWN_TO_SIMULATED_SOWING_OBSERVED']);assert(resources.length>0);
 phase='NORMAL_MANAGER_READBACK_AND_STOP';const afterContext=await createContext();page=await afterContext.newPage();await page.goto(login);
 const after=(await read(uri)).item;assert.equal(after.program_fact_id,p.fact_id);assert.equal(after.state,'RUNNING');assert(after.checkpoint.recorded_revision>before.checkpoint.recorded_revision);assert.equal(after.physical_execution,false);
 assert.equal(after.work_results?.length,modeledNTop?3:2);if(modeledNTop){const top=after.work_results.find(x=>x.candidate_id==='TEST_ONLY_N_TOP_WORK');assert(top&&top.kind==='TOP_DRESSING_SIMULATION'&&top.model_qualification==='MODEL_N_TOP_WINDOW'&&top.real_method_qualification===false&&top.scientific_timing_established===false);}assert.equal(after.harvest_results?.length??0,0);const water=after.checkpoint.model_receipt??null;if(waterApplied)assert(water&&water.water_m3>0&&water.water_m3<=w.max_model_water_m3&&water.actual_cost===null&&water.native_receipt===false);else assert.equal(water,null);
 const progress=after.scenario_progress;assert(progress&&progress.actual_sowing_day===null&&progress.thermal_reference?.stage==='R6_OR_LATER_MODEL_ESTIMATE');
 assert.equal(progress.topdressing_schedule_established,false);assert.equal(progress.harvest_schedule_established,false);assert.equal(progress.harvest_technical_reference??null,null);
 const nutrientHolds=progress.review_holds?.filter(x=>x.review==='N_TOP')??[],harvestHolds=progress.review_holds?.filter(x=>x.review==='HARVEST')??[];
 assert(nutrientHolds.some(x=>x.reason==='N_TOP_RESOURCE_SHORTFALL'&&x.resolved_by_later_reference===true));assert(progress.topdressing_review_reference?.status==='CONDITIONAL_REVIEW_SLOT'&&progress.topdressing_review_reference.action_authority===false&&progress.topdressing_review_reference.application_schedule_established===false);
 assert(harvestHolds.some(x=>x.reason==='HARVEST_SOURCE_ORIGINAL_OR_RIGHTS_NOT_ESTABLISHED'&&x.action_authority===false&&x.resolved_by_later_reference===false));
 for(const r of after.work_results){assert(r.quantity>0&&r.modeled_cost>=0);assert.equal(r.actual_quantity,null);assert.equal(r.actual_cost,null);assert.equal(r.native_receipt,false);}
 assert(['WAIT','REVIEW_REQUIRED'].includes(after.checkpoint.state));assert(after.checkpoint.next_check_at_ms>after.checkpoint.checked_at_ms);
 await page.getByRole('navigation',{name:'GEOX 五产品导航'}).getByRole('button',{name:'FOP 生产计划与工作经营',exact:true}).click();
 await expect(life().getByText(/后台已启动/)).toBeVisible();
 const results=page.getByRole('region',{name:'模拟播种营养经营结果'});await expect(results.getByText(/模拟播种：/)).toContainText('实际数量、费用均未取得');await expect(results.getByText(/模拟基肥氮：/)).toContainText('实际数量、费用均未取得');
 if(modeledNTop){await expect(results.getByText(/限定窗口模拟追肥：/)).toContainText('实际数量、费用均未取得');await expect(results.getByText(/实际方法和农艺资格尚未建立/)).toBeVisible();}
 if(waterApplied)await expect(life().getByText(/模拟作业用水/)).toContainText('实际用水、实际费用均未取得');
 const scenario=page.getByRole('region',{name:'同一计划模拟生产季'});await expect(scenario.getByRole('region',{name:'模拟追肥条件复核'})).toBeVisible();
 await expect(scenario.getByText(/缺少已核实的科学来源原件或使用权利/).first()).toBeVisible();await expect(scenario.getByText(/不授权模拟或实际收获安排/)).toBeVisible();
 const stop=page.waitForResponse(r=>new URL(r.url()).pathname===uri&&r.request().method()==='POST');await life().getByRole('button',{name:'撤回自主运行授权',exact:true}).click();
 let stopped=(await(await stop).json()).item;for(let i=0;i<80&&stopped.state!=='STOPPED';i++){await delay(200);stopped=(await read(uri)).item;}assert.equal(stopped.state,'STOPPED');input('STOP_AUTHORIZATION');await afterContext.close();
 phase='READ_ONLY_DURABLE_JOURNAL_AND_EFFECT_VERIFICATION';ledger.recordTechnicalAction('VERIFY_ORIGINAL_MODEL_JOURNAL_AND_NATIVE_OBSERVATION_READ_ONLY');
 const {readD26PreseasonEvidenceV1}=await import('./manager_local_preseason_modeled_work_evidence_v1.mjs');
 const durable=await readD26PreseasonEvidenceV1({connectionFile:connection,owner,program:p,observed:after.work_results,status:after.checkpoint,observations,pairs,effects,verified,stockEffects,seasonReview:{waterApplied,progress,...(modeledNTop?{nTopEffects:nTopVerified()}:{}),rawMarkers:rows('D28_MODELED_REVIEW_RAW_RETAINED'),stockMarkers:log.split('\n').flatMap(l=>{if(!l.startsWith('{"event":"D28_N_TOP_'))return [];try{return [JSON.parse(l)];}catch{return [];}})}});
 const {readD24NormalModeledWorkEvidenceV1}=await import('./manager_local_i1_modeled_work_evidence_v1.mjs');
 const irrigation=waterApplied?await readD24NormalModeledWorkEvidenceV1({connectionFile:connection,owner,program:p,observed:water,status:after.checkpoint,bound,nativeMarker:rows('D23_NORMAL_HOST_NATIVE_PAIR_RETAINED')[0]}):null;
 if(irrigation)assert.equal(irrigation.consent_count,durable.consent_count);
 const evidence=ledger.summarize({observed_business_scope:'NORMAL_EXECUTABLE_MODEL_BASE_SOW_THERMAL_AND_N_TOP_PREHARVEST_REFERENCE',actual_business_complete:false,durable_authorization_count:durable.consent_count,business_stage_status:{observed:[{stage:'NORMAL_MANAGER_SETUP'},{stage:'ONE_START_AUTHORIZATION'},{stage:'COLD_WAIT_WARM_RAW_REFERENCE'},{stage:'BASE_FERTILIZATION_THEN_SOWING_MODELED_EFFECTS'},{stage:'INDEPENDENT_MODELED_THERMAL_HISTORY'},...(waterApplied?[{stage:'ACTUAL_CLOSED_HOUR_MODELED_IRRIGATION_EFFECT'}]:[]),{stage:'N_TOP_REFERENCE_RESOURCE_HOLD_AND_RECOVERY'},...(modeledNTop?[{stage:'N_TOP_BOUNDED_MODELED_WINDOW_WORK_AND_NATIVE_STOCK_EFFECT'}]:[]),{stage:'HARVEST_SCIENCE_RIGHTS_HOLD'},{stage:'TERMINAL_STOP'}],uncompleted:[...(!waterApplied?['MODELED_WATER_EFFECT_NOT_ESTABLISHED']:[]),...(modeledNTop?['N_TOP_REAL_FIELD_METHOD_QUALIFICATION_NOT_ESTABLISHED']:['N_TOP_WORK_NOT_AUTHORIZED']),'HARVEST_METHOD_RIGHTS_AND_PHYSICAL_EFFECT_NOT_ESTABLISHED','REAL_CLIENT','PHYSICAL_EXECUTION','COMPLETE_SEASON','ACTUAL_ECONOMICS']}});
 assert.equal(evidence.summary.user_start_authorizations,1);assert.equal(evidence.summary.user_stop_authorizations,1);assert.equal(evidence.summary.observed_browser_business_requests_during_background,0);assert.equal(evidence.summary.authorization_count_reconciled,true);assert.equal(evidence.summary.manager_business_rejected_or_unconfirmed,0);
 const report={status:modeledNTop?'PASS_D30_NORMAL_HOST_ONE_CONSENT_BOUNDED_MODELED_N_TOP_AND_HARVEST_HOLD':waterApplied?'PASS_D28_NORMAL_HOST_ONE_CONSENT_MODELED_SEASON_WITH_N_TOP_REFERENCE_AND_HARVEST_HOLD':'PASS_D28_NORMAL_HOST_REFERENCE_CYCLE_WITH_WATER_EFFECT_NOT_ESTABLISHED',program_fact_id:p.fact_id,no_plan_or_field_preseed:true,seed_original_sha256:recognized.original_sha256,device_connection_evidence:connectionEvidence,connected_simulated_devices:15,reference_devices:9,harvest_schedule_established:false,modeled_harvest_mass_kg:null,actual_harvest_mass_kg:null,water_applied:waterApplied,modeled_n_top_applied:modeledNTop,real_n_top_method_qualification:false,scenario_progress:progress,actual_closed_hour:new Date(H).toISOString(),manager_start_authorizations:1,background_browser_closed:true,background_logged_out:true,background_isolated_api_mutations:mutationsAfter-mutationsBefore,checkpoint_before:before.checkpoint,checkpoint_after:after.checkpoint,work_results:after.work_results,durable_model_evidence:durable,durable_water_evidence:irrigation,terminal_state:stopped.state,physical_execution:false,production_hold:true,actual_business_complete:false,ledger:evidence};
 if(evidenceFile)await writeFile(evidenceFile,JSON.stringify(report,null,2),{mode:0o600});console.log(JSON.stringify({...report,ledger:evidence.summary}));completed=true;
 }catch(e){throw Error(redact(e?.stack??String(e)));}
}

test('ordinary manager one consent: actual modeled base/sow, independent raw model calendar, real closed-hour irrigation, resource review recovery, preharvest HOLD with no harvest execution or mass',{skip:!(connection&&file),timeout:4800000},t=>normalSeasonReference(t,false));
test('localized normal manager one consent: real model sow to independent growth, N_TOP stock HOLD/recovery, durable top work and recheck (not full season)',{skip:!(connection&&file&&focusedNTop),timeout:1500000},t=>normalSeasonReference(t,true));
