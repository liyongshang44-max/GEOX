// Ordinary CLI and normal manager UI, fresh dedicated isolated database.
// This observer never writes a plan, stage, source, forecast, work or receipt.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {writeFile,appendFile} from 'node:fs/promises';
import {chromium,expect} from '@playwright/test';
import {createManagerBusinessInterventionLedgerV1} from './manager_business_intervention_ledger_v1.mjs';
import {readIsolatedManagerAdmissionV1} from '../../../scripts/product/e2e01/manager-local-isolated-infrastructure.mjs';
const connection=process.env.GEOX_I1_REAL_CONNECTION_FILE,d23file=process.env.GEOX_TEST_D23_OWNER_ADMISSION,d24file=process.env.GEOX_TEST_D24_OWNER_ADMISSION,d25file=process.env.GEOX_TEST_D25_OWNER_ADMISSION;
const d25=!!d25file,d24=!!d24file,modeled=d24||d25,file=d25file??d24file??d23file;
const hostLog=d25?process.env.GEOX_TEST_D25_HOST_LOG:d24?process.env.GEOX_TEST_D24_HOST_LOG:process.env.GEOX_TEST_D23_HOST_LOG;
const evidenceFile=d25?process.env.GEOX_TEST_D25_EVIDENCE:d24?process.env.GEOX_TEST_D24_EVIDENCE:process.env.GEOX_TEST_D23_EVIDENCE;
const delay=ms=>new Promise(ok=>setTimeout(ok,ms)),redact=s=>s.replace(/ticket=[a-f0-9]{64}/g,'ticket=REDACTED');
test(d25?'normal manager executable completes two actual closed-hour modeled operations under one consent':d24?'normal manager executable completes one bounded single-facility modeled irrigation after actual closed hour':'normal manager executable continues actual closed-hour source, same-plan science and model decision without manager mutation',{skip:!(connection&&file),timeout:d25?11000000:3700000},async t=>{
 assert.equal([d23file,d24file,d25file].filter(Boolean).length,1,'EXACTLY_ONE_OWNER_TEST_SCENARIO_REQUIRED');
 const owner=readIsolatedManagerAdmissionV1(file).a,w=owner.modeled_work,world=w.science.world;
 if(modeled){
  // Only explicit independent synthetic efficiency evidence enables this
  // case. No UI field, no manual dose, and never an inferred grant.
  assert(w.devices.efficiency_approval_ref&&w.devices.efficiency_source_ref);
  assert(Date.parse(w.devices.efficiency_issued_at)<=Date.now()&&Date.parse(w.devices.efficiency_valid_until)>Date.now());
 }
 const H=Math.floor(Date.now()/3600000)*3600000+3600000,H2=H+3600000,hours=d25?[new Date(H).toISOString(),new Date(H2).toISOString()]:[new Date(H).toISOString()];
 if(d25){assert.equal(w.max_model_operations,2);assert(w.multi_cycle_approval_ref&&Date.parse(owner.expires_at)-Date.now()>2*3600000+600000);}
 assert.equal(owner.reference_only,false);assert(Date.parse(owner.expires_at)>(d25?H2+240000:H+(d24?240000:180000))&&Date.now()<H-600000);
 const ledger=createManagerBusinessInterventionLedgerV1({scenario:d25?'TEST_ONLY-D25-one-consent-two-actual-hours':d24?'TEST_ONLY-D24-normal-executable-single-facility-modeled-work':'TEST_ONLY-D23-normal-executable-actual-hour-modeled-work'});
 ledger.recordEnvironmentPrerequisite('EXPLICIT_INDEPENDENT_SYNTHETIC_OWNER_SOURCE_SCIENCE_DEVICE_RESOURCE_ADMISSIONS');ledger.recordTechnicalAction('START_NORMAL_MANAGER_EXECUTABLE');
 let phase='STARTUP',completed=false,observedBackground=null;
 // Always keep the observed partial ledger, even when a later scientific
 // assertion fails. Never claim durable consent count or full completion
 // without the corresponding source/receipt/terminal verification.
 t.after(async()=>{if(!completed&&evidenceFile){
  const partial=ledger.summarize({observed_business_scope:'NORMAL_EXECUTABLE_INCOMPLETE_TEST_ONLY',actual_business_complete:false,business_stage_status:{observed:[],uncompleted:['JOINT_ACCEPTANCE_NOT_COMPLETED','FULL_ACTUAL_BUSINESS_NOT_ESTABLISHED']}});
  await writeFile(evidenceFile+'.partial.json',JSON.stringify({status:d25?'INCOMPLETE_D25_NORMAL_HOST_TEST_ONLY':d24?'INCOMPLETE_D24_NORMAL_HOST_TEST_ONLY':'INCOMPLETE_D23_NORMAL_HOST_TEST_ONLY',failure_phase:phase,background_server_observation:observedBackground,actual_business_complete:false,production_hold:true,ledger:partial},null,2),{mode:0o600});
 }});
 try{
 const child=spawn(process.execPath,['--import','tsx','scripts/product/e2e01/manager-local.mjs','--isolated-autonomy-test-only',file,connection],{cwd:process.cwd(),env:{...process.env,NODE_ENV:'test',MCFT_I1_TEST_ONLY:'1'},stdio:['ignore','pipe','pipe']});
 let log='',loginSeen=false;
 // Optional supervisor-only live diagnostics, never login URL, credential
 // or arbitrary response body. Full private host log remains written as before.
 const liveMarkers=d25?process.env.GEOX_TEST_D25_LIVE_MARKERS:undefined;
 let scanOffset=0,markerWrites=Promise.resolve();
 function streamMarkers(){
  if(!liveMarkers||!loginSeen)return;
  const end=log.lastIndexOf('\n')+1;if(end<=scanOffset)return;
  const selected=log.slice(scanOffset,end).split('\n').filter(l=>/^(D23_NATIVE_SOURCE_PRECOMMITTED |D23_NORMAL_HOST_NATIVE_PAIR_RETAINED |D23_SIMULATED_WORLD_EFFECT_RETAINED |D23_WORLD_SOURCE_STATUS |D25_NORMAL_PLAN_|LOCAL_MODELED_WORK_SOURCE |LOCAL_MODELED_WORK_SCIENCE |LOCAL_MODELED_WORK_OUTCOME |\{"event":"ISOLATED_(?:API_MUTATION_RESPONSE|SIMULATED_RESERVOIR_OBSERVED)")/.test(l));
  scanOffset=end;if(selected.length)markerWrites=markerWrites.then(()=>appendFile(liveMarkers,redact(selected.join('\n')+'\n'),{mode:0o600})).catch(()=>{console.warn('D25_LIVE_MARKERS_UNAVAILABLE');});
 }
 const ready=new Promise((ok,fail)=>{const timer=setTimeout(()=>fail(Error('STARTUP_NOT_READY '+redact(log))),45000);const seen=b=>{log+=b.toString();if(loginSeen){log=redact(log);streamMarkers();return;}const m=/LOGIN_URL=(http:\/\/127\.0\.0\.1:\d+\/auth\/login\?ticket=[a-f0-9]{64})\n/.exec(log);if(m){loginSeen=true;log=redact(log);streamMarkers();clearTimeout(timer);ok(m[1]);}};child.stdout.on('data',seen);child.stderr.on('data',seen);child.once('exit',code=>{clearTimeout(timer);fail(Error('STARTUP_EXIT_'+code+' '+redact(log)));});});
 t.after(async()=>{if(child.exitCode===null&&child.signalCode===null){child.kill('SIGTERM');await Promise.race([once(child,'exit'),delay(3000)]);if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');}await markerWrites;if(hostLog)await writeFile(hostLog,redact(log),{mode:0o600});});
 const login=await ready,address=new URL(login).origin;phase='NORMAL_MANAGER_SETUP';
 assert.match(log,/PASS_ISOLATED_MANAGER_NORMAL_STARTUP \/ TEST_ONLY \/ PRODUCTION_HOLD \/ LIMITED_MODELED_WORK/);
 assert.match(log,/"event":"PASS_ISOLATED_NATIVE_SIMULATED_DEVICE_INSTALLATION","registered":2,"bound":0/);
 ledger.recordEnvironmentPrerequisite('TWO_NATIVE_SIMULATED_DEVICES_INSTALLED_UNBOUND');
 const browser=await chromium.launch({executablePath:process.env.GEOX_TEST_MANAGER_CHROMIUM_EXECUTABLE,headless:true,args:['--no-sandbox']});t.after(()=>browser.close());
 const createContext=async()=>{const c=await browser.newContext({viewport:{width:1440,height:1000}});ledger.attachBrowserContext(c,{origin:address});await c.route('**/*',r=>new URL(r.request().url()).origin===address?r.continue():r.abort());return c;};
 const context=await createContext();let page=await context.newPage();page.setDefaultTimeout(15000);
 const action=name=>page.getByRole('button',{name,exact:true}),rect=name=>page.getByRole('region',{name,exact:true}),input=(kind,detail)=>ledger.recordManagerInputAction(kind,{channel:'BROWSER_UI',detail});
 const nav=()=>page.getByRole('navigation',{name:'田块工作区导航'});const read=async(uri)=>page.evaluate(uri=>fetch(uri).then(async r=>{if(!r.ok)throw Error('READ_'+r.status);return r.json();}),uri);
 await page.goto(login);await page.getByLabel('第一块田名称').fill(d25?'TEST_ONLY D25 中途接手田':d24?'TEST_ONLY D24 中途接手田':'TEST_ONLY D23 中途接手田');
 const registered=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/manager/fields'&&r.request().method()==='POST');await action('确认登记第一块田').click();assert.equal((await registered).status(),200);input('FIELD_REGISTRATION');
 await action('打开首块田边界').click();const land=rect('田块档案'),polygon={type:'Polygon',coordinates:[[[5.2,52.1],[5.20133,52.1],[5.20133,52.101],[5.2,52.101],[5.2,52.1]]]};
 await land.getByLabel('选择边界文件',{exact:true}).setInputFiles({name:'TEST_ONLY-boundary.geojson',mimeType:'application/geo+json',buffer:Buffer.from(JSON.stringify(polygon))});input('FIELD_BOUNDARY_FILE_INPUT');
 await land.getByRole('button',{name:'确认保存边界',exact:true}).click();await expect(land.getByText(/边界已保存并完成原生回读/)).toBeVisible();input('FIELD_BOUNDARY_SAVE');
 await nav().getByRole('button',{name:'生产季计划',exact:true}).click();await action('登记在产作物季').click();
 await page.getByLabel('在产作物',{exact:true}).selectOption('CORN');
 await page.getByLabel('实际作物季开始日期').fill(world.sowing_date);await page.getByLabel('预计作物季结束日期').fill('2027-01-31');
 // Handoff does not claim a scientific stage; the independently retained
 // modeled history and existing Skill must derive actual test-world stage.
 await action('暂不清楚').click();await page.getByLabel('实际播种日',{exact:true}).fill(world.sowing_date);
 input('ACTIVE_SEASON_HANDOFF',{manager_stage:'UNKNOWN',declared_sowing_date:world.sowing_date});
 await page.getByText('补充生产目标与品种（选填）',{exact:true}).click();await page.getByLabel('计划收获商品',{exact:true}).selectOption('GRAIN_MAIZE');
 await page.getByLabel('计划种植面积 ha',{exact:true}).fill(String(w.source.area_ha));await page.getByLabel('目标产量 t/ha',{exact:true}).fill('10');
 await page.getByText('作物目标与经营约束（可选）',{exact:true}).click();await page.getByLabel('每日灌溉上限 mm',{exact:true}).fill(String(w.devices.max_depth_mm));
 const planResponse=page.waitForResponse(r=>/\/programs$/.test(new URL(r.url()).pathname)&&r.request().method()==='POST');await action('保存种植方案').click();
 const response=await planResponse;assert.equal(response.status(),200,await response.text());const p=(await response.json()).item;
 assert.equal(p.payload.manager_reported_sowing.earliest_date,world.sowing_date);assert.equal(p.payload.manager_reported_sowing.latest_date,world.sowing_date);
 assert.equal(p.payload.targets.planned_area_ha,w.source.area_ha);assert.equal(p.payload.targets.yield_kg_per_ha,10000);input('PRODUCTION_PLAN_AND_SEASON_SAVE',{daily_irrigation_cap_mm:w.devices.max_depth_mm});
 const prefix='/api/v1/manager/fields/'+p.payload.field_id,uri=prefix+'/programs/'+p.payload.program_id+'/autonomous-trial',seedUri=prefix+'/seasons/'+p.payload.season_id+'/production-inputs';
 await action('拍照补充种子标签').click();const seed=rect('种子资料');await seed.getByRole('button',{name:'录入资料',exact:true}).click();
 const preview=page.waitForResponse(r=>new URL(r.url()).pathname===seedUri&&r.request().method()==='POST'&&r.request().postDataJSON()?.mode==='PREVIEW_SEED_LABEL');
 await seed.getByRole('region',{name:'扫描种子标签'}).locator('input[type=file]').setInputFiles(new URL('./fixtures/TEST_ONLY-D23-MAIZE-FAO-PHONE.jpg',import.meta.url).pathname);
 const observed=await preview;assert.equal(observed.status(),200,await observed.text());const recognized=(await observed.json()).item;assert.equal(recognized.crop_hint,'MAIZE');input('SEED_PHOTO_INPUT');
 await expect(seed.getByText('标签内容已识别，请一次核对后保存。',{exact:true})).toBeVisible();await seed.getByRole('button',{name:'保存资料',exact:true}).click();await expect(seed.getByText('已保存并回读确认')).toBeVisible();input('SEED_CONFIRMATION');
 await action('设备与供水').click();const card=rect('已获准设备连接');
 for(const device of [w.devices.soil_probe_id,w.devices.reservoir_id]){
  const select=card.getByLabel('可连接设备',{exact:true});await expect(select).toBeVisible();await select.selectOption(device);
  await expect(card.getByText(/系统已识别能力/)).toBeVisible();assert.equal(await card.locator('input,textarea').count(),0);
  const post=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===prefix+'/resources/device-connections/'+device);
  await card.getByRole('button',{name:'确认连接到本田',exact:true}).click();const ack=await post;assert.equal(ack.status(),200,await ack.text());const body=await ack.json();assert.equal(body.field_id,p.payload.field_id);assert.equal(body.device_id,device);assert.equal(body.action_authority,false);input('DEVICE_CONNECTION_CONFIRMATION');
  await expect(card.getByText('已确认连接到本田，系统正在重新读取设备能力和观测。',{exact:true})).toBeVisible({timeout:15000});
 }
 const directory=await read(prefix+'/resources/device-connections');assert.equal(directory.devices.filter(d=>d.status==='CONNECTED').length,2);
 await nav().getByRole('button',{name:'生产季计划',exact:true}).click();
 const life=()=>rect('自主试运行授权与状态');
 await expect(life().getByText(d25?/最多 2 项模拟灌溉/:/最多 1 项模拟灌溉/)).toBeVisible();
 phase='NORMAL_MANAGER_START';const start=page.waitForResponse(r=>new URL(r.url()).pathname===uri&&r.request().method()==='POST');
 await life().getByRole('button',{name:'批准并开始自主试运行',exact:true}).click();const sr=await start;assert.equal(sr.status(),200,await sr.text());const initial=(await sr.json()).item;assert.equal(initial.state,'RUNNING',JSON.stringify(initial));assert.equal(initial.reference_only,false);assert.equal(initial.max_model_operations,d25?2:1);input('START_AUTHORIZATION');
 assert(Date.now()<H-300000,'NORMAL_SETUP_MISSED_ACTUAL_CLOSED_HOUR');
 let before;for(let i=0;i<100;i++){before=(await read(uri)).item;if(before?.checkpoint?.recorded_revision>0)break;await delay(200);}
 assert.equal(before.state,'RUNNING');assert(before.checkpoint?.recorded_revision>0);
 await action('退出登录').click();await expect(page.getByRole('link',{name:'经理登录'})).toBeVisible();await context.close();await delay(100);
 const count=()=>log.split('\n').filter(l=>l.startsWith('{"event":"ISOLATED_API_MUTATION_RESPONSE"')).length;const mutationsBefore=count();ledger.beginBackground({browser_closed:true,session_logged_out:true});phase='AUTONOMOUS_BACKGROUND';
 // Real wall-clock only, no manager or test-driver API/device actions.
 const deadline=d25?H2+180000:H+(d24?180000:90000);
 const rows=(prefix)=>log.split('\n').flatMap(l=>{
  if(!l.startsWith(prefix+' '))return [];
  try{return [JSON.parse(l.slice(prefix.length+1))];}catch{return [];}
 });
 const reservoirEffects=()=>log.split('\n').flatMap(l=>{
  if(!l.startsWith('{"event":"ISOLATED_SIMULATED_RESERVOIR_OBSERVED"'))return [];
  try{const x=JSON.parse(l);return x.receipt_effect?[x]:[];}catch{return [];}
 });
 const cycles=()=>({sources:rows('D23_NATIVE_SOURCE_PRECOMMITTED'),pairs:rows('D23_NORMAL_HOST_NATIVE_PAIR_RETAINED'),
  previews:rows('D25_NORMAL_PLAN_IRRIGATION_REFERENCE'),bounds:rows('D25_NORMAL_PLAN_SINGLE_FACILITY_BOUND'),resources:rows('D25_NORMAL_PLAN_CURRENT_SIMULATED_RESOURCE'),
  effects:rows('D23_SIMULATED_WORLD_EFFECT_RETAINED'),reservoirEffects:reservoirEffects()});
 const firstApplied=()=>{const c=cycles(),h=hours[0];return c.sources.some(x=>x.logical===h)&&c.pairs.some(x=>x.logical===h)&&c.previews.some(x=>x.logical_time===h)&&c.bounds.some(x=>x.logical_time===h)&&c.resources.some(x=>x.logical_time===h)&&c.effects.some(x=>x.logical===h)&&c.reservoirEffects.length>=1;};
 const twoApplied=()=>{const c=cycles();return hours.every(h=>c.sources.some(x=>x.logical===h)&&c.pairs.some(x=>x.logical===h)&&c.previews.some(x=>x.logical_time===h)&&c.bounds.some(x=>x.logical_time===h)&&c.resources.some(x=>x.logical_time===h))&&new Set(c.effects.map(x=>x.receipt)).size===2&&c.reservoirEffects.length>=2;};
 const actualJoint=()=>/LOCAL_MODELED_WORK_SCIENCE SCIENTIFIC_CONTEXT_CURRENT_REFERENCE_ONLY/.test(log)&&/D23_NORMAL_PLAN_IRRIGATION_REFERENCE/.test(log)&&/D23_NORMAL_PLAN_CURRENT_SIMULATED_RESOURCE/.test(log);
 const applied=()=>/D24_NORMAL_PLAN_SINGLE_FACILITY_BOUND/.test(log)&&/D23_SIMULATED_WORLD_EFFECT_RETAINED/.test(log)&&log.split('\n').some(l=>{
  if(!l.startsWith('{"event":"ISOLATED_SIMULATED_RESERVOIR_OBSERVED"'))return false;
  try{return JSON.parse(l).receipt_effect===true;}catch{return false;}
 });
 while(Date.now()<deadline){assert.equal(child.exitCode,null,'NORMAL_HOST_EXITED '+redact(log));if(d25&&Date.now()>=H+180000)assert(firstApplied(),'FIRST_ACTUAL_HOUR_MODELED_EFFECT_NOT_ESTABLISHED_DO_NOT_WAIT_SECOND_HOUR');await delay(Math.min(5000,deadline-Date.now()));if(d25?Date.now()>H2+10000&&twoApplied():Date.now()>H+10000&&actualJoint()&&(!d24||applied()))break;}
 if(modeled)await delay(d25?12000:7000); // observed followup recheck while still logged out, not a test-directed action
 await delay(3000);
 const mutationsAfter=count();assert.equal(mutationsAfter,mutationsBefore);ledger.endBackground();observedBackground={window_completed:true,server_mutation_responses:mutationsAfter-mutationsBefore,browser_closed:true,session_logged_out:true};phase='NATIVE_SCIENCE_JOINT_ASSERTIONS';
 assert.match(log,/D23_NATIVE_SOURCE_PRECOMMITTED/);assert.match(log,/D23_NORMAL_HOST_NATIVE_PAIR_RETAINED/);assert.match(log,/LOCAL_MODELED_WORK_SCIENCE SCIENTIFIC_CONTEXT_CURRENT_REFERENCE_ONLY/);assert.match(log,/D23_NORMAL_PLAN_IRRIGATION_REFERENCE/);assert.match(log,/D23_NORMAL_PLAN_CURRENT_SIMULATED_RESOURCE/);
 phase='NORMAL_MANAGER_READBACK_AND_STOP';const afterContext=await createContext();page=await afterContext.newPage();await page.goto(login);
 const after=(await read(uri)).item;assert.equal(after.program_fact_id,p.fact_id);assert.equal(after.state,'RUNNING');assert(after.checkpoint.recorded_revision>before.checkpoint.recorded_revision);assert.equal(after.physical_execution,false);
 assert.equal(after.work_results?.length??0,0);assert.equal(after.harvest_results?.length??0,0);
 const receipt=after.checkpoint.model_receipt??null;let currentBound=null;
 if(d25){
  const c=cycles();assert(twoApplied(),'TWO_ACTUAL_CLOSED_HOUR_MODELED_EFFECTS_REQUIRED');
  assert.equal(c.sources.length,2);assert.equal(c.pairs.length,2);assert.equal(c.effects.length,2);
  assert.deepEqual(c.sources.map(x=>x.logical),hours);assert.deepEqual(c.pairs.map(x=>x.logical),hours);
  for(let i=0;i<2;i++){
   const src=c.sources[i],pair=c.pairs[i],effect=c.effects[i];
   assert.equal(src.scope.program_fact_id,p.fact_id);assert.equal(pair.scope.program_fact_id,p.fact_id);assert.equal(src.cycle_ordinal,i+1);assert.equal(pair.cycle_ordinal,i+1);assert.equal(effect.cycle_ordinal,i+1);assert.equal(effect.logical,hours[i]);
   assert(Date.parse(src.actual_source_commit_ack)<Date.parse(hours[i])&&Date.parse(pair.actual_published_at)>=Date.parse(hours[i]));
   assert(Date.parse(effect.actual_observed_at)>=Date.parse(hours[i]));if(i===0)assert(Date.parse(effect.actual_observed_at)<H2);
   assert(c.previews.some(x=>x.logical_time===hours[i]&&x.program_fact_id===p.fact_id&&x.status==='REFERENCE_EVALUATED'&&x.method_comparison===null));
  }
  assert.notEqual(c.sources[0].source,c.sources[1].source);assert.notEqual(c.pairs[0].native_pair.state_record_ref,c.pairs[1].native_pair.state_record_ref);assert.notEqual(c.pairs[0].native_pair.forecast_record_ref,c.pairs[1].native_pair.forecast_record_ref);assert.notEqual(c.effects[0].observation,c.effects[1].observation);
  assert(receipt&&receipt.water_m3>0&&receipt.water_m3<=w.max_model_water_m3);
  if(receipt.operation_count!==undefined)assert.equal(receipt.operation_count,2);assert.equal(receipt.actual_cost,null);assert.equal(receipt.native_receipt,false);
  assert(['WAIT','REVIEW_REQUIRED'].includes(after.checkpoint.state));assert(after.checkpoint.next_check_at_ms>after.checkpoint.checked_at_ms);
  currentBound=c;
 }else if(d24){
  assert(applied(),'ACTUAL_MODELED_EFFECT_OBSERVATION_AND_RESOURCE_REDUCTION_REQUIRED');
  assert(receipt&&receipt.water_m3>0&&receipt.water_m3<=w.max_model_water_m3);
  if(receipt.operation_count!==undefined)assert.equal(receipt.operation_count,1);assert.equal(receipt.actual_cost,null);assert.equal(receipt.native_receipt,false);
  // The post-work observation invalidates the old closed-hour pair. The
  // next native hour has not yet happened. Do not fabricate another pair,
  // expect no second operation, and keep ordinary autonomous rechecking.
  assert(['WAIT','REVIEW_REQUIRED'].includes(after.checkpoint.state));
  assert(after.checkpoint.next_check_at_ms>after.checkpoint.checked_at_ms);
  const line=log.split('\n').find(l=>l.startsWith('D23_NORMAL_PLAN_IRRIGATION_REFERENCE '));
  const preview=JSON.parse(line.slice('D23_NORMAL_PLAN_IRRIGATION_REFERENCE '.length));
  assert.equal(preview.program_fact_id,p.fact_id);assert.equal(preview.status,'REFERENCE_EVALUATED');
  assert.equal(preview.method_comparison,null);
  const boundLine=log.split('\n').find(l=>l.startsWith('D24_NORMAL_PLAN_SINGLE_FACILITY_BOUND '));
  assert(boundLine,'CURRENT_INDEPENDENT_SINGLE_FACILITY_BOUND_REQUIRED');
  const pin=JSON.parse(boundLine.slice('D24_NORMAL_PLAN_SINGLE_FACILITY_BOUND '.length));
  assert.equal(pin.program_fact_id,p.fact_id);assert.equal(pin.action_authority,false);assert.equal(pin.test_only,true);
  const bound=pin.bound;currentBound=bound;
  assert.equal(bound.semantics,'SINGLE_FACILITY_MODEL_GROSS_REFILL_UPPER_BOUND_NOT_PRESCRIPTION');
  assert.equal(bound.facility_ref,w.devices.facility_ref);assert.equal(bound.efficiency,w.devices.efficiency);
  assert(Number.isFinite(bound.gross_upper_bound_mm)&&bound.gross_upper_bound_mm>0);
  assert(receipt.water_m3<=bound.gross_upper_bound_m3+1e-7);

 }else{
 // Independently approved ONE facility, no hypothetical second method. The
 // original scientific reference is evaluated but admissible gross dosage is
 // not established. This exact condition must wait, never create a receipt.
 assert.equal(receipt,null);
 assert.equal(after.checkpoint.state,'REVIEW_REQUIRED');assert.equal(after.checkpoint.reason,'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED');
 assert(after.checkpoint.next_check_at_ms>after.checkpoint.checked_at_ms);
 const irrigation=after.references?.find(x=>x.candidate_id==='IRRIGATION_REVIEW');
 assert.equal(irrigation?.status,'AWAIT_QUANTITY');assert.equal(irrigation.action_authority,false);
 }
 await page.getByRole('navigation',{name:'GEOX 五产品导航'}).getByRole('button',{name:'FOP 生产计划与工作经营',exact:true}).click();
 await expect(life().getByText(/后台已启动/)).toBeVisible();
 if(modeled){const actual=life().getByText(/模拟作业用水/);await expect(actual).toBeVisible();await expect(actual).toContainText('实际用水、实际费用均未取得');}
 else await expect(life().getByText(/灌溉复核：科学剂量尚不明确/)).toBeVisible();const stop=page.waitForResponse(r=>new URL(r.url()).pathname===uri&&r.request().method()==='POST');await life().getByRole('button',{name:'撤回自主运行授权',exact:true}).click();
 let stopped=(await(await stop).json()).item;for(let i=0;i<80&&stopped.state!=='STOPPED';i++){await delay(200);stopped=(await read(uri)).item;}assert.equal(stopped.state,'STOPPED');input('STOP_AUTHORIZATION');await afterContext.close();
 let durable=null;
 if(modeled){
  phase='READ_ONLY_DURABLE_JOURNAL_AND_EFFECT_VERIFICATION';ledger.recordTechnicalAction('VERIFY_ORIGINAL_MODEL_JOURNAL_AND_NATIVE_OBSERVATION_READ_ONLY');
  const {readD24NormalModeledWorkEvidenceV1,readD25NormalModeledWorkEvidenceV1}=await import('./manager_local_i1_modeled_work_evidence_v1.mjs');
  const verify=d25?readD25NormalModeledWorkEvidenceV1:readD24NormalModeledWorkEvidenceV1;
  durable=await verify({connectionFile:connection,owner,program:p,observed:receipt,status:after.checkpoint,bound:currentBound});
 }
 phase='FINAL_EVIDENCE';const evidence=ledger.summarize({observed_business_scope:d25?'NORMAL_EXECUTABLE_TWO_ACTUAL_CLOSED_HOURS_SINGLE_CONSENT':d24?'NORMAL_EXECUTABLE_REAL_CLOSED_HOUR_SINGLE_FACILITY_MODELED_OPERATION':'NORMAL_EXECUTABLE_REAL_CLOSED_HOUR_SYNTHETIC_SAME_PLAN',actual_business_complete:false,durable_authorization_count:durable?.consent_count??null,business_stage_status:{observed:[{stage:'NORMAL_MANAGER_SETUP'},{stage:'ONE_START_AUTHORIZATION'},{stage:'ACTUAL_HOUR_AUTONOMOUS_SCIENCE_AND_RESOURCE_DECISION'},...(durable?[{stage:d25?'TWO_MODELED_IRRIGATIONS_AND_TWO_NATIVE_RAW_OBSERVATIONS':'ONE_MODELED_IRRIGATION_AND_NEXT_NATIVE_RAW_OBSERVATION'}]:[]),{stage:'TERMINAL_STOP'}],uncompleted:[...(receipt?[]:['QUALIFIED_SIMULATED_IRRIGATION_DOSE_OR_EXECUTION']),'REAL_CLIENT','PHYSICAL_EXECUTION','COMPLETE_SEASON','ACTUAL_ECONOMICS']}});
 assert.equal(evidence.summary.user_start_authorizations,1);assert.equal(evidence.summary.observed_browser_business_requests_during_background,0);assert.equal(evidence.summary.manager_business_rejected_or_unconfirmed,0);if(modeled){
  assert.equal(evidence.summary.authorization_count_reconciled,true);
  assert.equal(evidence.summary.user_stop_authorizations,1);
  assert.equal(evidence.summary.observed_test_manager_ui_business_inputs,11);
  assert.equal(evidence.summary.manager_business_http_success,9);
 }
 const report={status:d25?'PASS_D25_NORMAL_HOST_TWO_ACTUAL_HOURS_ONE_CONSENT_MODELED_RESULTS':d24?'PASS_D24_NORMAL_HOST_BOUND_SINGLE_FACILITY_MODEL_RESULT':'PASS_D23_NORMAL_HOST_CURRENT_REFERENCE_HOLD_NO_WORK',program_fact_id:p.fact_id,no_plan_or_field_preseed:true,actual_closed_hour:new Date(H).toISOString(),...(d25?{actual_closed_hours:hours}:{}),seed_original_sha256:recognized.original_sha256,connected_simulated_devices:2,manager_start_authorizations:1,background_browser_closed:true,background_logged_out:true,background_isolated_api_mutations:mutationsAfter-mutationsBefore,checkpoint_before:before.checkpoint,checkpoint_after:after.checkpoint,references:after.references,outcome:after.outcome,model_receipt:receipt,...(durable?{durable_model_evidence:durable}:{}),terminal_state:stopped.state,physical_execution:false,production_hold:true,actual_business_complete:false,ledger:evidence};
 if(evidenceFile)await writeFile(evidenceFile,JSON.stringify(report,null,2),{mode:0o600});
 console.log(JSON.stringify({...report,ledger:evidence.summary}));completed=true;
 }catch(e){
  // Playwright errors may contain the actual login navigation URL. Discard
  // raw AssertionError.actual and other enumerable error fields; rethrow
  // only sanitized text while retaining the observed failure.
  throw Error(redact(e?.stack??String(e)));
 }
});
