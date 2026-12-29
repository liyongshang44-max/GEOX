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
const connection=process.env.GEOX_I1_REAL_CONNECTION_FILE,d23file=process.env.GEOX_TEST_D23_OWNER_ADMISSION,d24file=process.env.GEOX_TEST_D24_OWNER_ADMISSION,d25file=process.env.GEOX_TEST_D25_OWNER_ADMISSION,d32file=process.env.GEOX_TEST_D32_OWNER_ADMISSION;
const generic=!!d32file,d25=!!d25file,d24=!!d24file,rolling=generic||d25,modeled=d24||rolling,file=d32file??d25file??d24file??d23file;
const hostLog=generic?process.env.GEOX_TEST_D32_HOST_LOG:d25?process.env.GEOX_TEST_D25_HOST_LOG:d24?process.env.GEOX_TEST_D24_HOST_LOG:process.env.GEOX_TEST_D23_HOST_LOG;
const evidenceFile=generic?process.env.GEOX_TEST_D32_EVIDENCE:d25?process.env.GEOX_TEST_D25_EVIDENCE:d24?process.env.GEOX_TEST_D24_EVIDENCE:process.env.GEOX_TEST_D23_EVIDENCE;
const delay=ms=>new Promise(ok=>setTimeout(ok,ms)),redact=s=>s.replace(/ticket=[a-f0-9]{64}/g,'ticket=REDACTED');
test(generic?'normal common host generic bounded capability responds to distinct actual native source occurrences':d25?'normal manager executable completes two actual closed-hour modeled operations under one consent':d24?'normal manager executable completes one bounded single-facility modeled irrigation after actual closed hour':'normal manager executable continues actual closed-hour source, same-plan science and model decision without manager mutation',{skip:!(connection&&file),timeout:rolling?11400000:3700000},async t=>{
 assert.equal([d23file,d24file,d25file,d32file].filter(Boolean).length,1,'EXACTLY_ONE_OWNER_TEST_SCENARIO_REQUIRED');
 const owner=readIsolatedManagerAdmissionV1(file).a,w=owner.modeled_work,world=w.science.world;
 if(modeled){
  // Only explicit independent synthetic efficiency evidence enables this
  // case. No UI field, no manual dose, and never an inferred grant.
  assert(w.devices.efficiency_approval_ref&&w.devices.efficiency_source_ref);
  assert(Date.parse(w.devices.efficiency_issued_at)<=Date.now()&&Date.parse(w.devices.efficiency_valid_until)>Date.now());
 }
 const H=Math.floor(Date.now()/3600000)*3600000+3600000,H2=H+3600000,hours=d25?[new Date(H).toISOString(),new Date(H2).toISOString()]:[new Date(H).toISOString()];
 if(generic){assert.equal(w.max_model_operations,3);assert.deepEqual(w.generic_model_allowed_kinds,['IRRIGATION']);assert(!w.purpose&&!w.multi_cycle_approval_ref);assert.equal(w.max_model_water_m3,100);assert.equal(w.generic_model_max_cost,25);assert.equal(w.generic_model_currency,'EUR');}
 if(d25){assert.equal(w.max_model_operations,2);assert(w.multi_cycle_approval_ref&&Date.parse(owner.expires_at)-Date.now()>2*3600000+600000);}
 assert.equal(owner.reference_only,false);assert(Date.parse(owner.expires_at)>(rolling?H2+240000:H+(d24?240000:180000))&&Date.now()<H-600000);
 const ledger=createManagerBusinessInterventionLedgerV1({scenario:generic?'TEST_ONLY-D32-generic-capability-distinct-actual-source-occurrences':d25?'TEST_ONLY-D25-one-consent-two-actual-hours':d24?'TEST_ONLY-D24-normal-executable-single-facility-modeled-work':'TEST_ONLY-D23-normal-executable-actual-hour-modeled-work'});
 ledger.recordEnvironmentPrerequisite('EXPLICIT_INDEPENDENT_SYNTHETIC_OWNER_SOURCE_SCIENCE_DEVICE_RESOURCE_ADMISSIONS');ledger.recordTechnicalAction('START_NORMAL_MANAGER_EXECUTABLE');
 let phase='STARTUP',completed=false,observedBackground=null;
 // Always keep the observed partial ledger, even when a later scientific
 // assertion fails. Never claim durable consent count or full completion
 // without the corresponding source/receipt/terminal verification.
 t.after(async()=>{if(!completed&&evidenceFile){
  const partial=ledger.summarize({observed_business_scope:'NORMAL_EXECUTABLE_INCOMPLETE_TEST_ONLY',actual_business_complete:false,business_stage_status:{observed:[],uncompleted:['JOINT_ACCEPTANCE_NOT_COMPLETED','FULL_ACTUAL_BUSINESS_NOT_ESTABLISHED']}});
  await writeFile(evidenceFile+'.partial.json',JSON.stringify({status:generic?'INCOMPLETE_D32_NORMAL_HOST_GENERIC_MODEL_TEST_ONLY':d25?'INCOMPLETE_D25_NORMAL_HOST_TEST_ONLY':d24?'INCOMPLETE_D24_NORMAL_HOST_TEST_ONLY':'INCOMPLETE_D23_NORMAL_HOST_TEST_ONLY',failure_phase:phase,background_server_observation:observedBackground,actual_business_complete:false,production_hold:true,ledger:partial},null,2),{mode:0o600});
 }});
 try{
 const child=spawn(process.execPath,['--import','tsx','scripts/product/e2e01/manager-local.mjs','--isolated-autonomy-test-only',file,connection],{cwd:process.cwd(),env:{...process.env,NODE_ENV:'test',MCFT_I1_TEST_ONLY:'1'},stdio:['ignore','pipe','pipe']});
 let log='',loginSeen=false;
 // Optional supervisor-only live diagnostics, never login URL, credential
 // or arbitrary response body. Full private host log remains written as before.
 const liveMarkers=generic?process.env.GEOX_TEST_D32_LIVE_MARKERS:d25?process.env.GEOX_TEST_D25_LIVE_MARKERS:undefined;
 let scanOffset=0,markerWrites=Promise.resolve();
 function streamMarkers(){
  if(!liveMarkers||!loginSeen)return;
  const end=log.lastIndexOf('\n')+1;if(end<=scanOffset)return;
  const selected=log.slice(scanOffset,end).split('\n').filter(l=>/^(D23_NATIVE_SOURCE_PRECOMMITTED |D23_NORMAL_HOST_NATIVE_PAIR_RETAINED |D23_SIMULATED_WORLD_EFFECT_RETAINED |D23_WORLD_SOURCE_STATUS |(?:D25|D32)_NORMAL_PLAN_|LOCAL_GENERIC_MODEL_PROVIDER_WAIT |LOCAL_MODELED_WORK_SOURCE |LOCAL_MODELED_WORK_SCIENCE |LOCAL_MODELED_WORK_OUTCOME |\{"event":"ISOLATED_(?:API_MUTATION_RESPONSE|SIMULATED_RESERVOIR_OBSERVED)")/.test(l));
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
 const omitUnknownStage=process.env.GEOX_TEST_D36_UNKNOWN_STAGE==='1';
 if(omitUnknownStage)assert.equal(await page.getByLabel('经理自报生育阶段',{exact:true}).inputValue(),'');
 else await action('暂不清楚').click();
 await page.getByLabel('实际播种日',{exact:true}).fill(world.sowing_date);
 input('ACTIVE_SEASON_HANDOFF',{manager_stage:omitUnknownStage?'NOT_DECLARED':'EXPLICIT_UNKNOWN',declared_sowing_date:world.sowing_date});

 await page.getByText('补充生产目标与品种（选填）',{exact:true}).click();await page.getByLabel('计划收获商品',{exact:true}).selectOption('GRAIN_MAIZE');
 await page.getByLabel('计划种植面积 ha',{exact:true}).fill(String(w.source.area_ha));await page.getByLabel('目标产量 t/ha',{exact:true}).fill('10');
 await page.getByText('作物目标与经营约束（可选）',{exact:true}).click();await page.getByLabel('每日灌溉上限 mm',{exact:true}).fill(String(w.devices.max_depth_mm));
 const planResponse=page.waitForResponse(r=>/\/programs$/.test(new URL(r.url()).pathname)&&r.request().method()==='POST');await action('保存种植方案').click();
 const response=await planResponse;assert.equal(response.status(),200,await response.text());const p=(await response.json()).item;
 assert.equal(p.payload.manager_reported_sowing.earliest_date,world.sowing_date);assert.equal(p.payload.manager_reported_sowing.latest_date,world.sowing_date);
 assert.equal(p.payload.targets.planned_area_ha,w.source.area_ha);assert.equal(p.payload.targets.yield_kg_per_ha,10000);input('PRODUCTION_PLAN_AND_SEASON_SAVE',{daily_irrigation_cap_mm:w.devices.max_depth_mm});
 const prefix='/api/v1/manager/fields/'+p.payload.field_id,uri=prefix+'/programs/'+p.payload.program_id+'/autonomous-trial',seedUri=prefix+'/seasons/'+p.payload.season_id+'/production-inputs';
 if(omitUnknownStage){
  assert.equal(Object.hasOwn(response.request().postDataJSON().active_season_intake,'manager_reported_stage'),false);
  const readback=(await read(prefix+'/programs')).item;
  assert.equal(readback.active_season_declarations?.[p.payload.season_id],undefined);
  assert.deepEqual(readback.active_season_sowing_dates?.[p.payload.season_id],p.payload.manager_reported_sowing);
 }

 await action('拍照补充种子标签').click();const seed=rect('种子资料');await expect(seed.getByRole('region',{name:'扫描种子标签'}).locator('input[type=file]')).toBeVisible();
 const preview=page.waitForResponse(r=>new URL(r.url()).pathname===seedUri&&r.request().method()==='POST'&&r.request().postDataJSON()?.mode==='PREVIEW_SEED_LABEL');
 await seed.getByRole('region',{name:'扫描种子标签'}).locator('input[type=file]').setInputFiles(new URL('./fixtures/TEST_ONLY-D23-MAIZE-FAO-PHONE.jpg',import.meta.url).pathname);
 const observed=await preview;assert.equal(observed.status(),200,await observed.text());const recognized=(await observed.json()).item;assert.equal(recognized.crop_hint,'MAIZE');input('SEED_PHOTO_INPUT');
 await expect(seed.getByText('标签内容已识别，请一次核对后保存。',{exact:true})).toBeVisible();await seed.getByRole('button',{name:'保存资料',exact:true}).click();await expect(seed.getByText('已保存并回读确认')).toBeVisible();input('SEED_CONFIRMATION');
 await action('设备与供水').click();const card=rect('已获准设备连接');
 const connectionEvidence=await connectNativeManagerDeviceSetThroughUiV1({page,card,prefix,deviceIds:[w.devices.soil_probe_id,w.devices.reservoir_id],read,input});

 await nav().getByRole('button',{name:'生产季计划',exact:true}).click();
 const life=()=>rect('自主试运行授权与状态');
 await expect(life().getByText(generic?/独立通用模拟灌溉许可/:d25?/最多 2 项模拟灌溉/:/最多 1 项模拟灌溉/)).toBeVisible();
 if(generic)await expect(life().getByText(/累计模拟成本上限.*25.*EUR.*最多 3 次/)).toBeVisible();
 phase='NORMAL_MANAGER_START';const start=page.waitForResponse(r=>new URL(r.url()).pathname===uri&&r.request().method()==='POST');
 await life().getByRole('button',{name:'批准并开始自主试运行',exact:true}).click();const sr=await start;assert.equal(sr.status(),200,await sr.text());const initial=(await sr.json()).item;assert.equal(initial.state,'RUNNING',JSON.stringify(initial));assert.equal(initial.reference_only,false);assert.equal(initial.max_model_operations,generic?3:d25?2:1);if(generic){assert.equal(initial.generic_modeled_irrigation,true);assert.equal(initial.generic_model_max_cost,w.generic_model_max_cost);assert.equal(initial.generic_model_currency,w.generic_model_currency);}input('START_AUTHORIZATION');
 assert(Date.now()<H-300000,'NORMAL_SETUP_MISSED_ACTUAL_CLOSED_HOUR');
 let before;for(let i=0;i<100;i++){before=(await read(uri)).item;if(before?.checkpoint?.recorded_revision>0)break;await delay(200);}
 assert.equal(before.state,'RUNNING');assert(before.checkpoint?.recorded_revision>0);
 await action('退出登录').click();await expect(page.getByRole('link',{name:'经理登录'})).toBeVisible();await context.close();await delay(100);
 const count=()=>log.split('\n').filter(l=>l.startsWith('{"event":"ISOLATED_API_MUTATION_RESPONSE"')).length;const mutationsBefore=count();ledger.beginBackground({browser_closed:true,session_logged_out:true});phase='AUTONOMOUS_BACKGROUND';
 // Real wall-clock only, no manager or test-driver API/device actions.
 const deadline=generic?Math.min(Date.parse(owner.expires_at)-60000,initial.valid_until_ms-60000):d25?H2+180000:H+(d24?180000:90000);
 const rows=(prefix)=>log.split('\n').flatMap(l=>{
  if(!l.startsWith(prefix+' '))return [];
  try{return [JSON.parse(l.slice(prefix.length+1))];}catch{return [];}
 });
 const reservoirEffects=()=>log.split('\n').flatMap(l=>{
  if(!l.startsWith('{"event":"ISOLATED_SIMULATED_RESERVOIR_OBSERVED"'))return [];
  try{const x=JSON.parse(l);return x.receipt_effect?[x]:[];}catch{return [];}
 });
 const cycles=()=>({sources:rows('D23_NATIVE_SOURCE_PRECOMMITTED'),pairs:rows('D23_NORMAL_HOST_NATIVE_PAIR_RETAINED'),
  previews:rows(generic?'D32_NORMAL_PLAN_IRRIGATION_REFERENCE':'D25_NORMAL_PLAN_IRRIGATION_REFERENCE'),bounds:rows(generic?'D32_NORMAL_PLAN_SINGLE_FACILITY_BOUND':'D25_NORMAL_PLAN_SINGLE_FACILITY_BOUND'),resources:rows(generic?'D32_NORMAL_PLAN_CURRENT_SIMULATED_RESOURCE':'D25_NORMAL_PLAN_CURRENT_SIMULATED_RESOURCE'),
  effects:rows('D23_SIMULATED_WORLD_EFFECT_RETAINED'),reservoirEffects:reservoirEffects()});
 const firstApplied=()=>{const c=cycles(),h=hours[0];return c.sources.some(x=>x.logical===h)&&c.pairs.some(x=>x.logical===h)&&c.previews.some(x=>x.logical_time===h)&&c.bounds.some(x=>x.logical_time===h)&&c.resources.some(x=>x.logical_time===h)&&c.effects.some(x=>x.logical===h)&&c.reservoirEffects.length>=1;};
 const actualGenericOccurrences=()=>{
  const c=cycles(),byReceipt=new Map();for(const effect of c.effects){const previous=byReceipt.get(effect.receipt);if(previous)assert.deepEqual(effect,previous);else byReceipt.set(effect.receipt,effect);}
  const effects=[...byReceipt.values()].sort((a,b)=>Date.parse(a.logical)-Date.parse(b.logical)),actualHours=effects.map(e=>e.logical);
  const sources=actualHours.map(h=>c.sources.find(x=>x.logical===h)),pairs=actualHours.map(h=>c.pairs.find(x=>x.logical===h));
  return {...c,effects,sources,pairs,actualHours,allSourceHours:c.sources.map(x=>x.logical),ready:effects.length>=2&&new Set(actualHours).size===effects.length&&actualHours.every((h,i)=>sources[i]&&pairs[i]&&c.previews.some(x=>x.logical_time===h)&&c.bounds.some(x=>x.logical_time===h)&&c.resources.some(x=>x.logical_time===h))&&c.reservoirEffects.length>=effects.length};
 };
 const twoApplied=()=>{const c=cycles();return hours.every(h=>c.sources.some(x=>x.logical===h)&&c.pairs.some(x=>x.logical===h)&&c.previews.some(x=>x.logical_time===h)&&c.bounds.some(x=>x.logical_time===h)&&c.resources.some(x=>x.logical_time===h))&&new Set(c.effects.map(x=>x.receipt)).size===2&&c.reservoirEffects.length>=2;};
 const actualJoint=()=>/LOCAL_MODELED_WORK_SCIENCE SCIENTIFIC_CONTEXT_CURRENT_REFERENCE_ONLY/.test(log)&&/D23_NORMAL_PLAN_IRRIGATION_REFERENCE/.test(log)&&/D23_NORMAL_PLAN_CURRENT_SIMULATED_RESOURCE/.test(log);
 const applied=()=>/D24_NORMAL_PLAN_SINGLE_FACILITY_BOUND/.test(log)&&/D23_SIMULATED_WORLD_EFFECT_RETAINED/.test(log)&&log.split('\n').some(l=>{
  if(!l.startsWith('{"event":"ISOLATED_SIMULATED_RESERVOIR_OBSERVED"'))return false;
  try{return JSON.parse(l).receipt_effect===true;}catch{return false;}
 });
 while(Date.now()<deadline){assert.equal(child.exitCode,null,'NORMAL_HOST_EXITED '+redact(log));if(d25&&Date.now()>=H+180000)assert(firstApplied(),'FIRST_ACTUAL_HOUR_MODELED_EFFECT_NOT_ESTABLISHED_DO_NOT_WAIT_SECOND_HOUR');await delay(Math.min(5000,deadline-Date.now()));if(generic?actualGenericOccurrences().ready:d25?Date.now()>H2+10000&&twoApplied():Date.now()>H+10000&&actualJoint()&&(!d24||applied()))break;}
 if(modeled)await delay(rolling?12000:7000); // observed followup recheck while still logged out, not a test-directed action
 await delay(3000);
 const mutationsAfter=count();assert.equal(mutationsAfter,mutationsBefore);ledger.endBackground();observedBackground={window_completed:true,server_mutation_responses:mutationsAfter-mutationsBefore,browser_closed:true,session_logged_out:true};phase='NATIVE_SCIENCE_JOINT_ASSERTIONS';
 assert.match(log,/D23_NATIVE_SOURCE_PRECOMMITTED/);assert.match(log,/D23_NORMAL_HOST_NATIVE_PAIR_RETAINED/);assert.match(log,/LOCAL_MODELED_WORK_SCIENCE SCIENTIFIC_CONTEXT_CURRENT_REFERENCE_ONLY/);assert.match(log,/D23_NORMAL_PLAN_IRRIGATION_REFERENCE/);assert.match(log,/D23_NORMAL_PLAN_CURRENT_SIMULATED_RESOURCE/);
 phase='NORMAL_MANAGER_READBACK_AND_STOP';const afterContext=await createContext();page=await afterContext.newPage();await page.goto(login);
 const after=(await read(uri)).item;assert.equal(after.program_fact_id,p.fact_id);assert.equal(after.state,'RUNNING');assert(after.checkpoint.recorded_revision>before.checkpoint.recorded_revision);assert.equal(after.physical_execution,false);
 assert.equal(after.work_results?.length??0,0);assert.equal(after.harvest_results?.length??0,0);
 const receipt=after.checkpoint.model_receipt??null;let currentBound=null;
 if(generic){
  const c=actualGenericOccurrences();assert(c.ready,'D32_AT_LEAST_TWO_DISTINCT_CURRENT_NATIVE_SOURCE_EFFECTS_REQUIRED');
  assert(c.effects.length<=w.max_model_operations);assert(c.actualHours.every((h,i)=>!i||Date.parse(h)>Date.parse(c.actualHours[i-1])));
  for(let i=0;i<c.effects.length;i++){
   const src=c.sources[i],pair=c.pairs[i],effect=c.effects[i],h=c.actualHours[i];assert.equal(src.scope.program_fact_id,p.fact_id);assert.equal(pair.scope.program_fact_id,p.fact_id);
   assert.equal(effect.logical,h);assert(Date.parse(src.actual_source_commit_ack)<Date.parse(h)&&Date.parse(pair.actual_published_at)>=Date.parse(h));assert(Date.parse(effect.actual_observed_at)>=Date.parse(h));
   assert(c.previews.some(x=>x.logical_time===h&&x.program_fact_id===p.fact_id&&x.status==='REFERENCE_EVALUATED'&&x.method_comparison===null));
  }
  assert.equal(new Set(c.sources.map(x=>x.source)).size,c.effects.length);assert.equal(new Set(c.pairs.map(x=>x.native_pair.state_record_ref)).size,c.effects.length);assert.equal(new Set(c.pairs.map(x=>x.native_pair.forecast_record_ref)).size,c.effects.length);assert.equal(new Set(c.effects.map(x=>x.observation)).size,c.effects.length);
  assert(receipt&&receipt.water_m3>0&&receipt.water_m3<=w.max_model_water_m3&&receipt.currency===w.generic_model_currency&&receipt.estimated_cost<=w.generic_model_max_cost&&receipt.actual_cost===null&&receipt.native_receipt===false);
  assert.equal(receipt.operation_count,c.effects.length);assert(['WAIT','REVIEW_REQUIRED','AWAITING_AUTHORIZATION'].includes(after.checkpoint.state)&&after.checkpoint.next_check_at_ms>after.checkpoint.checked_at_ms);
  currentBound=c;
 }else if(d25){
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
  const verify=rolling?readD25NormalModeledWorkEvidenceV1:readD24NormalModeledWorkEvidenceV1;
  durable=await verify({connectionFile:connection,owner,program:p,observed:receipt,status:after.checkpoint,bound:currentBound});
 }
 phase='FINAL_EVIDENCE';const evidence=ledger.summarize({observed_business_scope:generic?'NORMAL_EXECUTABLE_GENERIC_CAPABILITY_DISTINCT_ACTUAL_SOURCE_OCCURRENCES':d25?'NORMAL_EXECUTABLE_TWO_ACTUAL_CLOSED_HOURS_SINGLE_CONSENT':d24?'NORMAL_EXECUTABLE_REAL_CLOSED_HOUR_SINGLE_FACILITY_MODELED_OPERATION':'NORMAL_EXECUTABLE_REAL_CLOSED_HOUR_SYNTHETIC_SAME_PLAN',actual_business_complete:false,durable_authorization_count:durable?.consent_count??null,business_stage_status:{observed:[{stage:'NORMAL_MANAGER_SETUP'},{stage:'ONE_START_AUTHORIZATION'},{stage:'ACTUAL_HOUR_AUTONOMOUS_SCIENCE_AND_RESOURCE_DECISION'},...(durable?[{stage:generic?'GENERIC_DISTINCT_MODELED_IRRIGATION_OCCURRENCES_AND_NATIVE_EFFECTS':d25?'TWO_MODELED_IRRIGATIONS_AND_TWO_NATIVE_RAW_OBSERVATIONS':'ONE_MODELED_IRRIGATION_AND_NEXT_NATIVE_RAW_OBSERVATION'}]:[]),{stage:'TERMINAL_STOP'}],uncompleted:[...(receipt?[]:['QUALIFIED_SIMULATED_IRRIGATION_DOSE_OR_EXECUTION']),'REAL_CLIENT','PHYSICAL_EXECUTION','COMPLETE_SEASON','ACTUAL_ECONOMICS']}});
 assert.equal(evidence.summary.user_start_authorizations,1);assert.equal(evidence.summary.observed_browser_business_requests_during_background,0);assert.equal(evidence.summary.manager_business_rejected_or_unconfirmed,0);if(modeled){
  assert.equal(evidence.summary.authorization_count_reconciled,true);
  assert.equal(evidence.summary.user_stop_authorizations,1);
  assert.equal(evidence.summary.observed_test_manager_ui_business_inputs,connectionEvidence.mode==='COLLECTION'?10:11);
  assert.equal(evidence.summary.manager_business_http_success,connectionEvidence.mode==='COLLECTION'?8:9);
 }
 const report={status:generic?'PASS_D32_NORMAL_COMMON_GENERIC_MODEL_DISTINCT_NATIVE_SOURCE_OCCURRENCES':d25?'PASS_D25_NORMAL_HOST_TWO_ACTUAL_HOURS_ONE_CONSENT_MODELED_RESULTS':d24?'PASS_D24_NORMAL_HOST_BOUND_SINGLE_FACILITY_MODEL_RESULT':'PASS_D23_NORMAL_HOST_CURRENT_REFERENCE_HOLD_NO_WORK',program_fact_id:p.fact_id,no_plan_or_field_preseed:true,...(omitUnknownStage?{manager_stage_declaration_absent_verified:true,independent_known_sowing_date_preserved:true}:{}),actual_closed_hour:new Date(H).toISOString(),...(generic?{actual_closed_hours:currentBound.actualHours,all_observed_source_hours:currentBound.allSourceHours,generic_model_cap:{max_operations:w.max_model_operations,max_water_m3:w.max_model_water_m3,max_cost:w.generic_model_max_cost,currency:w.generic_model_currency},cap_is_safety_limit_not_execution_target:true}:d25?{actual_closed_hours:hours}:{}),seed_original_sha256:recognized.original_sha256,device_connection_evidence:connectionEvidence,connected_simulated_devices:2,manager_start_authorizations:1,background_browser_closed:true,background_logged_out:true,background_isolated_api_mutations:mutationsAfter-mutationsBefore,checkpoint_before:before.checkpoint,checkpoint_after:after.checkpoint,references:after.references,outcome:after.outcome,model_receipt:receipt,...(durable?{durable_model_evidence:durable}:{}),terminal_state:stopped.state,physical_execution:false,production_hold:true,actual_business_complete:false,ledger:evidence};
 if(evidenceFile)await writeFile(evidenceFile,JSON.stringify(report,null,2),{mode:0o600});
 console.log(JSON.stringify({...report,ledger:evidence.summary}));completed=true;
 }catch(e){
  // Playwright errors may contain the actual login navigation URL. Discard
  // raw AssertionError.actual and other enumerable error fields; rethrow
  // only sanitized text while retaining the observed failure.
  throw Error(redact(e?.stack??String(e)));
 }
});
