async function optionalPlanInput(page,label,options){const closed=page.locator("details[data-manager-optional-plan-inputs]:not([open]) > summary");if(await closed.count()&&await closed.first().isVisible())await closed.first().click();return page.getByLabel(label,options);}
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {registerManagerPilotModuleV1} from '../src/modules/product/registerManagerPilotModuleV1.ts';
import {issuer,hash,customerWorkspaceProfile,customerWorkspaceDirectory,customerWorkspaceLiveRoute,customerHistoricalProductionAllowed} from '../../../scripts/product/e2e01/contract.mjs';
import {reviewedSowingFarmSourcesFixture} from './reviewed_sowing_farm_sources_fixture.mjs';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
const annualJourney=process.env.GEOX_TEST_ORIGINAL_PLAN_JOURNEY==='1';
const historicalNameReuse=process.env.GEOX_TEST_HISTORICAL_UPLOAD_NAME_REUSE==='1';
if(historicalNameReuse&&!annualJourney)throw Error('Historical original name reuse requires the original isolated annual fixture');
const soilCarry=process.env.GEOX_TEST_SOIL_REPORT_CARRY==='1';
const executionOnly=annualJourney||process.env.GEOX_F13_EVIDENCE_VIEW==='1';
const dist=resolve('apps/web/.local-manager-r2-decide/dist');
const output=resolve(process.env.GEOX_TEST_FARM_OUTPUT??'/tmp/geox-whole-season-evidence');
test(executionOnly?'R2 original plan: native-shaped isolated receipt, anomaly and revocation':'R2 same-season audit: scientific sowing, declared fertilizer, irrigation without evidence, field observation and revision',{skip:!pg&&'requires isolated PGlite'},async t=>{
 await mkdir(output,{recursive:true});
 const {PGlite}=await import(pathToFileURL(pg).href),db=new PGlite(),app=Fastify();
 const chromium=(await import('@playwright/test')).chromium,expect=(await import('@playwright/test')).expect;
 let browser;
 t.after(async()=>{await browser?.close();await app.close();await db.close();});
 await db.exec(`
 CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,area_ha numeric,area_m2 numeric,geojson_json jsonb,
 status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint,
 PRIMARY KEY(tenant_id,field_id,season_id));`);
 if(soilCarry){
  await db.exec('CREATE SCHEMA geox_manager_v1; CREATE ROLE geox_runtime_v1;');
  await db.exec(await readFile('apps/server/db/migrations/product/2026_11_26_manager_persistence_v1.sql','utf8'));
 }
 if(executionOnly)await db.exec(`
 CREATE TABLE public.operation_plan_index_v1(tenant_id text,project_id text,group_id text,field_id text,operation_plan_id text,status text,season_id text,program_id text,act_task_id text,receipt_fact_id text,source_fact_id text,updated_ts bigint);
 CREATE TABLE public.dispatch_queue_v1(tenant_id text,project_id text,group_id text,act_task_id text,queue_id text,command_id text,task_fact_id text,outbox_fact_id text,publish_fact_id text,ack_fact_id text,receipt_fact_id text,state text,dispatch_started bool,lease_until_ts bigint);
 `);
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rows:soilCarry?r.rows.map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,v instanceof Uint8Array&&!Buffer.isBuffer(v)?Buffer.from(v):v]))):r.rows,rowCount:r.rows.length||r.affectedRows||0};};
 // PGlite uses one connection; serialize pooled transaction leases.
 let queue=Promise.resolve();
 const pool={query,connect:async()=>{const prior=queue;let release;queue=new Promise(ok=>{release=ok});await prior;return {query,release};}};
 const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',expires=new Date(Date.now()+3600000).toISOString();
 const owner={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',
  subject,farm_name:'TEST_ONLY 同季审计',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'whole-season-fixture',expires_at:expires,
  field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','CREATE_PLANNED_SEASON','READ_FIELD_WORK_RECORD','WRITE_FIELD_WORK_RECORD',
   'READ_DECISION_BASIS','CAPTURE_DECISION_BASIS','READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS',...(soilCarry?['UPDATE_FIELD','READ_SOIL_DOCUMENT','UPLOAD_SOIL_DOCUMENT','CONFIRM_SOIL_DOCUMENT']:[])]};
 const profile=customerWorkspaceProfile(owner,subject),A=profile.field_id;
 const d=customerWorkspaceDirectory(()=>owner,profile,async f=>(await query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',
  [profile.scope.tenant_id,profile.scope.project_id,profile.scope.group_id,f])).rows.length===1);
 let token=null,caseInput=null,caseAllowed=true;
 const fscope={...profile.scope,field_id:A};
 const hasSession=req=>!!token&&req.headers.cookie?.split('; ').includes('geox_whole_test='+token);
 app.addHook('onRequest',async(req,reply)=>{
  if(!req.raw.url.startsWith('/api/v1/'))return;
  if(!hasSession(req))return reply.code(401).send({ok:false});
  if(req.method!=='GET'&&req.headers['x-fdw-csrf']!==token)return reply.code(403).send({ok:false});
  if(!customerWorkspaceLiveRoute(req.method,req.raw.url,profile,()=>owner))return reply.code(403).send({ok:false,error:'ROUTE_DENIED'});
  req.headers.authorization='Bearer '+token;
 });
 app.get('/api/session',(req,r)=>hasSession(req)?{authenticated:true,csrf:token}:r.code(401).send({authenticated:false}));
 app.get('/auth/login',(_req,r)=>{token=randomUUID();return r.header('set-cookie','geox_whole_test='+token+'; Path=/; HttpOnly; SameSite=Strict').redirect('/manager/decisions');});
 app.post('/auth/logout',(req,r)=>{if(!hasSession(req)||req.headers['x-fdw-csrf']!==token)return r.code(403).send();token=null;return r.header('set-cookie','geox_whole_test=; Path=/; Max-Age=0; HttpOnly').send({ok:true});});
 app.get('/manager/decisions',async(_q,r)=>r.type('text/html').send(await readFile(join(dist,'index.html'))));
 app.get('/manager-assets/assets/:name',async(req,r)=>{const f=req.params.name;if(!/^[a-zA-Z0-9_.-]+$/.test(f))return r.code(404).send();return r.type(f.endsWith('.js')?'application/javascript':'text/css').send(await readFile(join(dist,'assets',f)));});
 registerManagerPilotModuleV1(app,pool,{issuer,canonicalTenantRef:profile.tenantRef,customerWorkspaceName:owner.farm_name,r2DecisionWorkbench:'TEST_ONLY',r2PassiveFieldWork:'TEST_ONLY',
  identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(x){assert.equal(x,token);return x;},
   authorize(x){assert.equal(x,token);return {issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef,
    membership_status:'ACTIVE',mapping_version:'fdw-local-mapping-v1',credential_ref:hash(x),valid_until:expires};},authorizeResource(){return {};},invalidate(){}},
  ...d,...(executionOnly?{r2RecordedContext:{
   async resolveDisplay(a,kind){return kind==='plans'&&caseAllowed?{scope:fscope,actor_id:a.actor_id,credential_ref:a.credential_ref,kind,
   approval_ref:'isolated-test-execution-display',valid_until:new Date(Date.now()+15000).toISOString()}:null;},
   async resolveExecutionCase(x){assert.equal(x.credential,token);return caseAllowed&&x.plan_ref==='fixture-operation'&&x.task_ref==='fixture-task'?structuredClone(caseInput):null;}
  }}:{}),r2BasisSources:{...reviewedSowingFarmSourcesFixture({fields:[A],fieldScope:profile.scope,generation:()=>1}),
  ...(annualJourney?{historicalProductionAllowed:(a,season)=>customerHistoricalProductionAllowed(owner,a,season,subject)}:{})}});
 const address=await app.listen({host:'127.0.0.1',port:0});
 browser=await chromium.launch({executablePath:process.env.GEOX_TEST_CHROMIUM??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:1440,height:1000}});ctx.setDefaultTimeout(12000);
 await ctx.route('https://tile.openstreetmap.org/**',r=>r.abort());
 const page=await ctx.newPage();
 const action=name=>page.getByRole('button',{name,exact:true});
 const rect=name=>page.getByRole('region',{name,exact:true});
 const tab=name=>page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name,exact:true}).click();
 const open=async name=>{if(await action('返回农场').count())await action('返回农场').click();await rect('田块目录').getByRole('button',{name:new RegExp(name)}).click();};
 const login=()=>page.getByRole('link',{name:'经理登录'}).click();
 const apiResponse=(method,ends)=>page.waitForResponse(r=>r.request().method()===method&&new URL(r.url()).pathname.endsWith(ends),{timeout:10000})
  .then(async r=>{assert(r.ok(),method+' '+ends+' '+r.status()+' '+(await r.text()).slice(0,200));return r;});
 await page.goto(address+'/manager/decisions');await login();
 await page.getByLabel('第一块田名称').fill('TEST_ONLY 田块 A');
 await page.getByText('已有文档面积（可选）',{exact:true}).click();await page.getByLabel('首次田块登记面积').fill('20');
 await action('确认登记第一块田').click();await open('TEST_ONLY 田块 A');
 if(soilCarry){
  await tab('田块档案');
  const field=rect('田块档案');
  const polygon={type:'Polygon',coordinates:[[[5,52],[5.001,52],[5.001,52.001],[5,52.001],[5,52]]]};
  await field.getByLabel('选择边界文件',{exact:true}).setInputFiles({name:'TEST_ONLY-boundary.geojson',mimeType:'application/geo+json',buffer:Buffer.from(JSON.stringify(polygon))});
  const saved=apiResponse('PUT','/'+A);await field.getByRole('button',{name:'确认保存边界',exact:true}).click();await saved;
  await expect(field.getByText(/边界已保存并完成原生回读/)).toBeVisible();
 }
 const screen=name=>page.screenshot({path:join(output,name),fullPage:true});
 const planTab=()=>page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'生产季计划',exact:true}).click();
 const captureReviewedBasis=async(field,program,initial)=>{
  console.log('P18_PHASE=BASIS_'+(initial?'INITIAL':'REFRESH')+'_'+field);
  if(initial){
   await planTab();
   await page.getByLabel("已有经营计划").selectOption(program.payload.program_id);
   await action('核对实际生产资料').click();
   await action('种子资料').click();
   const form=rect('种子资料');
   await form.getByRole('button',{name:'录入资料',exact:true}).click();
   await form.getByLabel('品种正式名称').fill('TEST_ONLY_CULTIVAR');
   await form.getByLabel('供应商').fill('TEST_ONLY seed supplier');
   await form.getByLabel('种子批次').fill('GEOX-TEST-SEEDS');
   await form.getByLabel('标签版本').fill('1');
   await form.getByLabel('资料来源或凭证名称').fill('test-pack-label');
   await form.getByLabel('资料日期').fill(new Date().toISOString().slice(0,10));
   await form.locator('input[type=file]').setInputFiles({name:'test-label.txt',mimeType:'text/plain',buffer:Buffer.from('TEST_ONLY retained supplier label')});
   await expect(form.getByText('test-label.txt',{exact:true})).toBeVisible();
   const saved=apiResponse('POST','/'+program.payload.season_id+'/production-inputs');
   await form.getByRole('button',{name:'保存资料',exact:true}).click();await saved;
   await expect(form.getByText('已保存并回读确认')).toBeVisible();
   await action('返回当前生产计划').click();
  }
  console.log('P18_PHASE=SCIENCE_BUTTON');
  const generation=rect('自动生成生产候选方案');
  const basis=apiResponse('POST','/'+field+'/decision-bases');
  await generation.getByRole('button',{name:initial?'生成候选生产方案':'更新候选生产方案',exact:true}).click();
  const body=await (await basis).json();assert.equal(body.item.basis.program_fact_id,program.fact_id);
  return body.item;
 };

 await planTab();
 await action('已确定籽粒玉米 · 新建计划季').click();
 await page.getByLabel('计划名称').fill('TEST_ONLY 完整季同一玉米计划');
 await page.getByLabel('计划开始日期').fill(annualJourney?'2025-04-01':'2041-04-01');
 await page.getByLabel('计划结束日期').fill(annualJourney?'2025-10-31':'2041-10-31');
 await (await optionalPlanInput(page,'计划种植面积 ha')).fill('20');
 await (await optionalPlanInput(page,'目标产量 t/ha')).fill('10');
 await (await optionalPlanInput(page,'种子标签品种代码')).fill('TEST_ONLY_CULTIVAR');
 const pa=apiResponse('POST','/'+A+'/programs');
 await action('保存种植方案').click();const p=(await (await pa).json()).item;
 if(soilCarry){
  await planTab();await page.getByLabel('已有经营计划').selectOption(p.payload.program_id);
  await action('核对实际生产资料').click();await action('读取资料').click();
  await page.getByLabel('来源说明',{exact:true}).fill('TEST_ONLY 实验室格式原件');
  const date=new Date(Date.now()-86400000).toISOString().slice(0,10),csv=['sample_id,sampled_on,latitude_deg,longitude_deg,depth_top_cm,depth_bottom_cm,analyte,value,unit,method','A-report,'+date+',52.0005,5.0005,0,20,ph_water,6.2,pH,water_1_1',''].join('\n');
  await page.getByLabel('CSV',{exact:true}).setInputFiles({name:'test-only-A-soil.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
  const soil='/'+A+'/soil-documents',up=apiResponse('POST',soil);await action('上传原始资料').click();const u=await(await up).json();
  const card=page.getByRole('article',{name:'土壤报告版本'}).filter({hasText:'test-only-A-soil.csv'});
  const confirm=apiResponse('POST',soil+'/'+u.document_id+'/confirm');await card.getByRole('button',{name:'确认报告记录（不是科学认证）',exact:true}).click();const report=await(await confirm).json();
  await expect(page.getByText('报告确认已完成原生回读；尚非科学评价。',{exact:true})).toBeVisible();
  await planTab();
  const gen=rect('自动生成生产候选方案'),basisPost=apiResponse('POST','/'+A+'/decision-bases');await gen.getByRole('button',{name:/^(生成|更新)候选生产方案$/}).click();
  const first=(await(await basisPost).json()).item;assert.equal(first.basis.manager_soil_report.confirmation_fact_id,report.confirmation_fact_id);
  const revise=async(value)=>{await planTab();await page.getByLabel('已有经营计划').selectOption(p.payload.program_id);await action('编辑生产目标').click();await (await optionalPlanInput(page,'目标产量 t/ha')).fill(value);const put=apiResponse('PUT','/'+p.payload.program_id);await action('保存新版本').click();return (await(await put).json()).item;};
  const get=async(path)=>page.evaluate(async path=>{const r=await fetch('/api/v1/manager/fields/'+path);return{status:r.status,body:await r.json()};},path);
  const suffix=v=>A+'/programs/'+p.payload.program_id+'/versions/'+v+'/decision-bases';
  const capture=apiResponse('POST','/'+A+'/decision-bases'),next=await revise('11');const second=(await(await capture).json()).item;
  assert.equal(next.payload.revision.previous_fact_id,p.fact_id);assert.equal(second.basis.program_fact_id,next.fact_id);
  if(process.env.GEOX_TEST_SOIL_CARRY_CONTROL==='1'){assert.equal(second.basis.manager_soil_report??null,null);console.log('OLD_NORMAL_REVISION_DROPS_CONFIRMED_REPORT');return;}
  assert.equal(second.basis.manager_soil_report.confirmation_fact_id,report.confirmation_fact_id);assert.equal(second.basis.manager_soil_report.candidate_sha256,first.basis.manager_soil_report.candidate_sha256);
  await expect(action('返回农场')).toBeEnabled();
  const secondRead=await get(suffix(next.fact_id));assert.equal(secondRead.status,200);assert.equal(secondRead.body.item.basis.manager_soil_report.confirmation_fact_id,report.confirmation_fact_id);
  owner.field_grants=owner.field_grants.filter(x=>x!=='READ_SOIL_DOCUMENT');owner.revision++;
  const third=await revise('12');assert.equal(third.payload.revision.previous_fact_id,next.fact_id);
  await expect(action('返回农场')).toBeEnabled();
  const withheld=await get(suffix(third.fact_id));assert.equal(withheld.status,200);assert.equal(withheld.body.item??null,null);
  owner.field_grants.push('READ_SOIL_DOCUMENT');owner.revision++;
  const prior=await get(suffix(next.fact_id));assert.equal(prior.status,200);assert.equal(prior.body.item.basis.manager_soil_report.confirmation_fact_id,report.confirmation_fact_id);
  console.log('PASS_ORDINARY_SOIL_REPORT_CARRY_NO_RESELECTION_REVOKED_HOLD_PRIOR_EXACT');return;
 }
 if(executionOnly){
  const {program_id,season_id}=p.payload;
  if(annualJourney){
   owner.revision++;
   owner.r2_historical_production={field_id:A,season_id,status:'ACTIVE',approval_ref:'isolated-original-season-accounting',
    expires_at:expires,actions:['READ_HISTORICAL_PRODUCTION','WRITE_HISTORICAL_PRODUCTION','CLOSE_PRODUCTION_SEASON']};
   await page.reload();await open('TEST_ONLY 田块 A');
  }
  if(!historicalNameReuse){
  const ref={kind:'CASE',id:'fixture-case',version:1,content_hash:'sha256:'+'a'.repeat(64)};
  const fact=(fact_id,type,payload)=>({fact_id,type,payload:{...fscope,...payload}});
  const link={scope:fscope,case_ref:ref,server_verified:true,source_authority_ref:'native-plan:fixture-plan-fact',approval_request_fact_id:'request-fact',approval_decision_fact_id:'decision-fact',
   operation_plan_fact_id:'fixture-plan-fact',operation_plan_id:'fixture-operation',task_fact_id:'fixture-task-fact'};
  caseInput={scope:fscope,case_record:{scope:fscope,ref,current:true,decision:'APPROVE'},link_candidates:[link],facts:[
   fact('request-fact','approval_request_v1',{request_id:'fixture-approval'}),fact('decision-fact','approval_decision_v1',{request_id:'fixture-approval',decision:'APPROVE'}),
   fact('fixture-plan-fact','operation_plan_v1',{operation_plan_id:'fixture-operation',program_id,season_id,approval_request_id:'fixture-approval',approval_decision_fact_id:'decision-fact',business_case_source:{case_ref:ref}}),
   fact('fixture-task-fact','ao_act_task_v0',{operation_plan_id:'fixture-operation',act_task_id:'fixture-task'})
  ],observations:[],costs:[]};
  await query("INSERT INTO public.operation_plan_index_v1 VALUES($1,$2,$3,$4,'fixture-operation','DISPATCHED',$5,$6,'fixture-task',NULL,'fixture-transition-head',1)",[fscope.tenant_id,fscope.project_id,fscope.group_id,A,season_id,program_id]);
  await planTab();await page.getByLabel('已有经营计划').selectOption(program_id);
  await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'作业证据',exact:true}).click();
  const execution=rect('原计划作业证据核对');
  await expect(execution.getByText(/作业 1 · 待核/)).toBeVisible();
  // In-memory native-shape fixture for receiving a receipt, not live execution or a production write.
  link.receipt_fact_id='fixture-receipt';
  caseInput.facts.push(fact('fixture-receipt','ao_act_receipt_v0',{act_task_id:'fixture-task'}));
  await query("UPDATE public.operation_plan_index_v1 SET receipt_fact_id='fixture-receipt',source_fact_id='fixture-receipt',status='ACKED'");
  await expect(execution.getByText(/作业 1 · 已记录回执/)).toBeVisible({timeout:12000});
  await execution.getByText(/作业 1 · 已记录回执/).click();
  await expect(execution.getByText(/原作业编号：fixture-operation/)).toBeVisible();
  await expect(execution.getByText(/原作业计划事实：fixture-plan-fact/)).toBeVisible();
  await expect(execution.getByText(/回执：fixture-receipt/)).toBeVisible();
  await screen('原计划作业回执-TEST_ONLY.jpg');
  // A Case source linked to another program may not appear in this original plan.
  caseInput.facts[2].payload.program_id='other-program';
  await expect(execution.getByText(/暂没有可核实/)).toBeVisible({timeout:12000});
  caseInput.facts[2].payload.program_id=program_id;
  await expect(execution.getByText(/作业 1 · 已记录回执/)).toBeVisible({timeout:12000});
  caseAllowed=false;
  await expect(execution.getByText(/暂没有可核实/)).toBeVisible({timeout:12000});
  await expect(execution.getByText(/fixture-receipt/)).toHaveCount(0);
  console.log('TEST_ONLY_ORIGINAL_PROGRAM_CREATED; UNKNOWN_TO_RECEIPT; NEW_INDEX_HEAD_RETAINS_IMMUTABLE_ORIGIN; CROSS_PROGRAM_AND_REVOKED_HIDDEN');
  if(!annualJourney)return;
  }
  await planTab();if(historicalNameReuse)await page.getByLabel('已有经营计划').selectOption(program_id); // B-Line receipt review finished; administrative close is on the original FOP plan.
  await page.getByLabel('作物季关闭原因',{exact:true}).fill('TEST_ONLY 已过计划结束日，开始年度核算。');
  const closing=apiResponse('POST','/historical-production/'+season_id+'/close');
  await action('确认关闭作物季').click();await closing;
  await expect(page.getByText('作物季已关闭并回读确认。原计划未修改。',{exact:true})).toBeVisible();
  await action('核对实际生产资料').first().click();
  await action('历史生产实绩').click();
  await page.getByLabel('资料所属作物季',{exact:true}).selectOption(season_id);
  const historic=rect('历史生产实绩');
  await historic.getByRole('button',{name:'录入资料',exact:true}).click();
  await historic.getByLabel('实际收获商品',{exact:true}).fill('TEST_ONLY 玉米');
  await historic.getByLabel('实际收获日期',{exact:true}).fill('2025-10-10');
  await historic.getByLabel('实际收获面积 ha',{exact:true}).fill('20');
  await historic.getByLabel('实际收获重量',{exact:true}).fill('120');
  await historic.getByLabel('重量单位',{exact:true}).selectOption('t');
  if(historicalNameReuse){
   const fileName='TEST_ONLY-harvest-voucher.txt',bytes=Buffer.from('TEST_ONLY retained harvest document, no actual farm claim');
   const source=historic.getByLabel('资料来源或凭证名称',{exact:true}),sourceDay=historic.getByLabel('资料日期',{exact:true});
   const upload=historic.locator('input[type=file]').last(),save=historic.getByRole('button',{name:'保存资料',exact:true});
   assert.equal(await source.inputValue(),'');assert.equal(await sourceDay.inputValue(),'');
   await historic.evaluate(box=>{
    const c={source_name_input_events:0,upload_change_events:0,source_date_input_events:0,save_click_events:0};window.__historicalNameReuseCounts=c;
    for(const kind of ['input','change'])box.addEventListener(kind,e=>{if(e.target?.closest('label')?.textContent?.startsWith('资料来源或凭证名称'))c.source_name_input_events++;if(e.target?.closest('label')?.textContent?.startsWith('资料日期'))c.source_date_input_events++;});
    box.addEventListener('change',e=>{if(e.target?.type==='file')c.upload_change_events++;});
    box.addEventListener('click',e=>{if(e.target?.closest('button')?.textContent?.trim()==='保存资料')c.save_click_events++;});
   });
   await upload.setInputFiles({name:fileName,mimeType:'text/plain',buffer:bytes});
   await expect(source).toHaveValue(fileName);
   await expect(sourceDay).toHaveValue('');
   assert.equal(await sourceDay.evaluate(e=>e.required&&e.validity.valueMissing),true);
   const path='/api/v1/manager/fields/'+A+'/historical-production/'+season_id;
   const readSaved=()=>page.evaluate(async url=>(await (await fetch(url)).json()).item,path);
   const old=await readSaved();assert.equal(old.current,null);
   await sourceDay.fill('2025-11-07');
   const ack=apiResponse('POST','/historical-production/'+season_id);
   await save.click();const response=await ack;assert.equal(response.status(),200,await response.text());
   await expect(historic.getByText('已保存并回读确认')).toBeVisible();
   const saved=await readSaved(),r=saved.current.record;
   assert.equal(saved.versions.length,1);assert.equal(r.source_ref,fileName);assert.equal(r.original_name,fileName);assert.equal(r.original_base64,bytes.toString('base64'));assert.equal(r.source_date,'2025-11-07');assert.equal(r.source_kind,'RETAINED_ORIGINAL');assert.equal(r.planting_date,null);
   const posted=response.request().postDataJSON();
   const rights=[...owner.r2_historical_production.actions];owner.r2_historical_production.actions=rights.filter(x=>x!=='WRITE_HISTORICAL_PRODUCTION');owner.revision++;
   try{const denied=await page.evaluate(async({path,body})=>{
    const {csrf}=await fetch('/api/session').then(r=>r.json());const z=await fetch(path,{method:'POST',headers:{'content-type':'application/json','x-fdw-csrf':csrf},body:JSON.stringify(body)});return z.status;
   },{path,body:posted});assert.equal(denied,403);}finally{owner.r2_historical_production.actions=rights;owner.revision++;}
   assert.equal((await readSaved()).versions.length,1);
   const c=await page.evaluate(()=>window.__historicalNameReuseCounts);
   assert.equal(c.source_name_input_events,0);assert.equal(c.upload_change_events,1);assert.equal(c.source_date_input_events>0,true);assert.equal(c.save_click_events,1);
   // Existing source reference wins when adding a different original to a
   // correction draft. Leave this draft unsaved; exact existing fact remains.
   await historic.getByRole('button',{name:'更正资料',exact:true}).click();
   await expect(source).toHaveValue(fileName);
   await source.fill('TEST_ONLY independent reference already supplied');
   await upload.setInputFiles({name:'TEST_ONLY-corrected-voucher.txt',mimeType:'text/plain',buffer:Buffer.from('TEST_ONLY revised original')});
   await expect(source).toHaveValue('TEST_ONLY independent reference already supplied');
   await historic.getByRole('button',{name:'取消编辑',exact:true}).click();
   assert.equal((await readSaved()).versions.length,1);
   const result={...c,source_name_reused:fileName,source_date_required:true,explicit_existing_source_preserved:true,exact_original_readback:true,revoked_write_rejected:true,versions:1,actual_sowing_inferred:false,test_only:true};
   await writeFile(join(output,'historical-name-reuse.json'),JSON.stringify(result,null,2));console.log('PASS_HISTORICAL_ORIGINAL_NAME_REUSE',JSON.stringify(result));return;
  }
  await historic.getByLabel('资料来源或凭证名称',{exact:true}).fill('TEST_ONLY 收获账单');
  await historic.getByLabel('资料日期',{exact:true}).fill('2025-11-07');
  await historic.getByLabel('经营记录所属原计划',{exact:true}).selectOption(program_id);
  const add=async(i,kind,date,item,source,qty,amount)=>{
   await historic.getByRole('button',{name:'增加经营明细'}).click();
   const box=historic.getByRole('group',{name:'经营明细 '+i,exact:true});
   await box.getByLabel('记录类型').selectOption(kind);
   await box.getByLabel('业务日期').fill(date);await box.getByLabel('项目或商品').fill(item);await box.getByLabel('凭证编号').fill(source);await box.getByLabel('凭证行号').fill('1');
   if(qty)await box.getByLabel('数量',{exact:true}).fill(qty);
   if(amount)await box.getByLabel('凭证金额').fill(amount);
  };
  await add(1,'CONSUMPTION','2025-04-10','TEST_ONLY 肥料','TEST_ONLY 领用凭证', '50',null);
  await add(2,'COST','2025-04-10','TEST_ONLY 肥料成本','TEST_ONLY 成本凭证',null,'120.25');
  await add(3,'SALE','2025-11-07','TEST_ONLY 玉米','TEST_ONLY 销售发票','100','300.65');
  const savedAccounting=apiResponse('POST','/historical-production/'+season_id);
  await historic.getByRole('button',{name:'保存资料',exact:true}).click();const archive=(await (await savedAccounting).json()).item;
  await expect(historic.getByText('已保存并回读确认')).toBeVisible();
  const persisted=await page.evaluate(async path=>(await (await fetch(path)).json()).item.current,'/api/v1/manager/fields/'+A+'/historical-production/'+season_id);
  assert.equal(persisted.fact_id,archive.fact_id);
  assert.equal(persisted.record.operating.program_id,program_id);assert.equal(persisted.record.operating.program_fact_id,p.fact_id);
  await action('退出登录').click();await login();await open('TEST_ONLY 田块 A');await planTab();
  await page.getByLabel('已有经营计划').selectOption(program_id);
  const settlement=rect('原计划经营记录');
  await expect(settlement.getByText('120.25 CNY',{exact:true})).toBeVisible();
  await expect(settlement.getByText('300.65 CNY',{exact:true})).toBeVisible();
  await expect(settlement.getByText('180.40 CNY',{exact:true})).toBeVisible();
  await action('返回农场').click();await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'年度计划',exact:true}).click();
  await page.getByLabel('计划年度').fill('2025');
  const annual=rect('田块年度经营总结');
  await annual.getByLabel('核对经营记录作物季').selectOption(season_id);
  await expect(annual.getByText('180.40 CNY',{exact:true})).toBeVisible();
  await expect(annual.getByText(/TEST_ONLY 肥料 · 50 kg/)).toBeVisible();
  await screen('同一原计划-关闭至年度经营总结-TEST_ONLY.jpg');
  console.log('TEST_ONLY_ONE_PROGRAM_CREATED_RECEIPT_CLOSED_CONSUMPTION_COST_HARVEST_SALE_LOGOUT_ANNUAL_SAME_PROGRAM=' + program_id);
  return;
 }
 const basis=await captureReviewedBasis(A,p,true);
 const retained=rect('已保存生产措施与反馈');
 const stage=rect('耕种前准备计划');
 const preps=stage.locator('article').filter({has:page.getByText('播种方案 · 科学参考',{exact:true})});
 await expect(preps).toBeVisible();
 const saveTemplate=async(card,day,button)=>{
  await card.getByRole('button',{name:button,exact:true}).click();
  const form=card.getByRole('region',{name:'经理工作安排'});
  await form.getByLabel('经理安排开始日期').fill(day);await form.getByLabel('经理安排结束日期').fill(day);
  const ack=apiResponse('POST','/production-measures');
  await form.getByRole('button',{name:'保存候选工作草案',exact:true}).click();
  return (await (await ack).json()).item;
 };
 const sow=await saveTemplate(preps,'2041-04-15','确认候选工作草案');
 assert.equal(sow.draft.production_measure.kind,'SOWING');
 const alternate=process.env.GEOX_FOP_VIEW_ALTERNATE==='1';
 const fertilizerRate=alternate?32:25, successorDate=alternate?'2041-05-17':'2041-05-14';
 const fert=rect('声明底肥工作');
 const saveFert=async date=>{
  await fert.getByRole('button',{name:'登记声明底肥工作',exact:true}).click();
  await fert.getByLabel('底肥商品标签').fill('TEST_ONLY fertilizer');
  await fert.getByLabel('经理声明用量 kg/ha').fill(String(fertilizerRate));
  await fert.getByLabel('底肥工作日期').fill(date);
  const ack=apiResponse('POST','/production-measures');
  await fert.getByRole('button',{name:'保存声明底肥草案',exact:true}).click();
  await expect(fert.getByRole('button',{name:'保存声明底肥草案',exact:true})).toHaveCount(0);
  return (await (await ack).json()).item;
 };
 const firstFert=await saveFert('2041-04-18');
 assert.equal(firstFert.draft.production_measure_summary.declared_quantity,20*fertilizerRate);
 for(const w of [sow,firstFert]){
  assert.equal(w.draft.program_id,p.payload.program_id);assert.equal(w.draft.program_fact_id,p.fact_id);assert.equal(w.draft.basis_fact_id,basis.fact_id);
 }
 const planURL='/api/v1/manager/fields/'+A+'/programs/'+p.payload.program_id;
 const projection=()=>page.evaluate(async path=>(await (await fetch(path)).json()).item.production_plan,planURL+'?view=production-plan&fact_id='+p.fact_id);
 let summary=await projection();
 const hasIrrigationDraft=summary.planning_only_drafts.some(t=>t.measure.kind==='IRRIGATION');
 assert.equal(summary.source_bound_measure_templates.some(t=>t.measure.kind==='IRRIGATION'),false);
 const permitPlanning=process.env.GEOX_WHOLE_SEASON_EXPECT_BASELINE!=='1';
 assert(!summary.planning_only_drafts.some(t=>t.measure.kind==='SOWING'));
 assert.equal(hasIrrigationDraft,permitPlanning);
 console.log('WHOLE_SEASON_CURRENT',JSON.stringify({plan:p.payload.program_id,version:p.fact_id,basis:basis.fact_id,scientific:summary.source_bound_measure_templates.map(t=>t.measure.kind),planning:summary.planning_only_drafts.map(t=>t.measure.kind)}));
 let irrigation=null;
 if(permitPlanning){
  const card=stage.locator('article').filter({has:page.getByText('灌溉方案 · 待评价',{exact:true})}).filter({has:page.getByRole('button',{name:'确认候选工作草案',exact:true})});
  irrigation=await saveTemplate(card,'2041-05-08','确认候选工作草案');
  assert.equal(irrigation.draft.program_fact_id,p.fact_id);assert.equal(irrigation.draft.production_measure.gross_depth_mm,null);
  assert.equal(irrigation.draft.action_authority,false);
 }
 const unchangedShape=x=>({fact_id:x.fact_id,kind:x.measure.kind,window:x.window,basis:x.basis_fact_id});
 const beforeInspection=(await projection()).production_measures.map(unchangedShape);
 await screen('01-同计划已保存措施.jpg');
 const recordInspection=async(actual,title,note,{alreadyOpen=false}={})=>{
  if(!alreadyOpen)await tab('工作安排');
  const work=rect('田块独立日常工作');
  await work.getByRole('button',{name:'登记日常工作',exact:true}).click();
  const entry=rect('日常工作登记');
  await entry.getByLabel('工作名称').fill(title);
  await entry.getByLabel('工作状态').selectOption('COMPLETED');
  await entry.getByLabel('日常工作完成日期').fill(actual);
  await entry.getByLabel('日常工作结果').fill(note);
  const ack=apiResponse('POST','/work-records');
  await entry.getByRole('button',{name:'确认保存日常工作',exact:true}).click();
  const saved=(await (await ack).json()).item;
  await expect(work.getByText(title,{exact:true})).toBeVisible();
  return saved;
 };
 const inspection=await recordInspection('2041-05-08','TEST_ONLY 初次巡田','TEST_ONLY 地表偏湿，需复核；不是实测含水量。');
 const workPayload=await page.evaluate(async path=>(await (await fetch(path)).json()).item,'/api/v1/manager/fields/'+A+'/work-records');
 assert.equal(workPayload.current[0].fact_id,inspection.fact_id);
 assert.equal(workPayload.current[0].intent.program_id,undefined);
 assert.deepEqual((await projection()).production_measures.map(unchangedShape),beforeInspection);
 console.log('WHOLE_SEASON_INSPECTION_FIELD_ONLY_NO_AUTOMATIC_PLAN_REVISION',inspection.fact_id);
 await screen('02-田检事实与无计划归属.jpg');
 await planTab();await page.getByLabel('已有经营计划').selectOption(p.payload.program_id);
 const beforeFeedback=retained.locator('article').filter({hasText:'2041-04-18'}).filter({hasText:'基肥方案'});
 await beforeFeedback.getByRole('button',{name:'记录经理反馈与后继措施',exact:true}).click();
 await beforeFeedback.getByLabel('修订或维持原因').fill('TEST_ONLY 经理记录约束改变');
 await beforeFeedback.getByLabel('经理实际反馈').fill('TEST_ONLY 未实施，后继改期');
 await expect(beforeFeedback.getByRole('button',{name:'保存反馈',exact:true})).toBeDisabled();
 await expect(fert.getByRole('button',{name:'登记声明底肥工作',exact:true})).toBeDisabled();
 if(permitPlanning)await beforeFeedback.getByRole('button',{name:'取消反馈编辑',exact:true}).click();
 else{await tab('工作安排');await planTab();} // Existing workaround abandons the unsaved inputs.
 const nextFert=await saveFert('2041-04-20');
 assert.equal(nextFert.draft.program_id,p.payload.program_id);
 await beforeFeedback.getByRole('button',{name:'记录经理反馈与后继措施',exact:true}).click();
 await beforeFeedback.getByLabel('修订或维持原因').fill('TEST_ONLY 经理记录约束改变');
 await beforeFeedback.getByLabel('经理实际反馈').fill('TEST_ONLY 未实施，后继改期');
 await beforeFeedback.getByLabel('后继生产措施').selectOption(nextFert.fact_id);
 await beforeFeedback.getByLabel('反馈处理方式').selectOption('REVISE');
 const fBack=apiResponse('POST','/'+firstFert.fact_id+'/feedback');
 await beforeFeedback.getByRole('button',{name:'保存反馈',exact:true}).click();
 const feedback=(await (await fBack).json()).item;
 assert.equal(feedback.feedback.execution,'NOT_ESTABLISHED');
 assert.equal(feedback.feedback.successor_work_fact_id,nextFert.fact_id);
 const logoutAck=apiResponse('POST','/auth/logout');await action('退出登录').click();await logoutAck;
 await login();await open('TEST_ONLY 田块 A');await planTab();await page.getByLabel('已有经营计划').selectOption(p.payload.program_id);
 await expect(retained.getByText(/TEST_ONLY 未实施/)).toBeVisible();
 summary=await projection();
 assert(summary.production_measures.some(x=>x.fact_id===sow.fact_id));
 assert(summary.production_measures.some(x=>x.fact_id===firstFert.fact_id));
 assert(summary.production_measures.some(x=>x.fact_id===nextFert.fact_id));
 for(const id of [sow.fact_id,irrigation?.fact_id].filter(Boolean)){
  const old=beforeInspection.find(x=>x.fact_id===id),current=summary.production_measures.find(x=>x.fact_id===id);
  assert.deepEqual(unchangedShape(current),old);
 }
 if(irrigation)assert(summary.production_measures.some(x=>x.fact_id===irrigation.fact_id&&x.measure.gross_depth_mm===null));
 let irrigationNext=null,finalReview=null;
 if(irrigation&&process.env.GEOX_FOP_LINKED_REVIEW==='1'){
  const cardFor=(label,day)=>retained.locator('article').filter({has:page.getByText(label,{exact:true})}).filter({hasText:day});
  const detailFor=async(card)=>{
   const details=card.getByText('现场事实与本措施复核',{exact:true});
   const box=card.getByRole('region',{name:'现场事实与措施复核',exact:true});
   if(!await box.isVisible())await details.click();
   await expect(box.getByText(/措施状态：/)).toBeVisible({timeout:12000});
   return box;
  };
  const sendReview=async(card,{action,note,inspection_id,day,successor,status=200})=>{
   const f=await detailFor(card);
   await f.getByLabel('复核操作').selectOption(action);
   if(inspection_id)await f.getByLabel('关联已完成巡田').selectOption(inspection_id);
   if(day)await f.getByLabel('事实发生日期').fill(day);
   if(successor)await f.getByLabel('复核后继草案').selectOption(successor);
   await f.getByLabel('事实或决定理由').fill(note);
   const res=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname.endsWith('/review'),{timeout:12000});
   await f.getByRole('button',{name:'保存本次复核'}).click();
   const reply=await res;assert.equal(reply.status(),status,await reply.text());
   if(status===200)await expect(f.getByText(note,{exact:false}).filter({hasText:note})).toBeVisible({timeout:12000});
   return reply.json();
  };
  const selectPlan=async()=>{await planTab();await page.getByLabel('已有经营计划').selectOption(p.payload.program_id);};
  const readReview=id=>page.evaluate(async path=>(await (await fetch(path)).json()).item,planURL+'/production-measures/'+id+'/review');
  const assertOldInspectionDenied=async(workId,inspectionId,state)=>{
   const path=planURL+'/production-measures/'+workId+'/review';
   const reply=await page.evaluate(async ({path,state,inspectionId})=>{
    const {csrf}=await (await fetch('/api/session')).json();
    const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','x-fdw-csrf':csrf},body:JSON.stringify({
     action:'RECHECK',note:'TEST_ONLY previous inspection remains unselectable',request_id:crypto.randomUUID(),
     expected_event_id:state.last_id,pause_id:state.pause_id,inspection_id:inspectionId,
    })});
    return {status:response.status,body:await response.json()};
   },{path,state,inspectionId});
   assert.equal(reply.status,409,JSON.stringify(reply.body));
   assert.equal(reply.body.error,'MEASURE_RECHECK_NOT_FOR_THIS_PAUSE');
  };
  const inspectAndReturn=async(card,actual,title,note)=>{
   const box=await detailFor(card);
   await box.getByRole('button',{name:'前往田块日常工作',exact:true}).click();
   await expect(page.locator('#current-field-daily-work')).toBeFocused();
   await expect(rect('日常工作登记')).toHaveCount(0);
   const saved=await recordInspection(actual,title,note,{alreadyOpen:true});
   await rect('田块独立日常工作').getByRole('button',{name:'返回原措施复核',exact:true}).click();
   await expect(card.getByText('现场事实与本措施复核',{exact:true})).toBeFocused();
   await expect(box.getByLabel('关联已完成巡田').locator('option').filter({hasText:title})).toHaveAttribute('value',saved.fact_id);
   return saved;
  };

  const irrigationCard=cardFor('灌溉方案','2041-05-08');
  const savedSow=cardFor('播种方案','2041-04-15');
  await sendReview(savedSow,{action:'COMPLETE',note:'TEST_ONLY 经理声明完成，不是执行确权',day:'2041-04-15'});
  const sowClosed=await readReview(sow.fact_id);assert.equal(sowClosed.state.status,'COMPLETED_REPORTED');
  // The same already-saved observation is retained once. The linked
  // review only associates it to this exact measure and does not ask for
  // a second factual explanation or invent an execution acceptance.
  const linkedBox=await detailFor(irrigationCard),linkSave=linkedBox.getByRole('button',{name:'保存本次复核'});
  await linkedBox.getByLabel('复核操作').selectOption('OBSERVE');
  await linkedBox.getByLabel('事实发生日期').fill('2041-05-08');
  await expect(linkedBox.getByLabel('事实或决定理由')).toHaveValue('');
  await expect(linkSave).toBeDisabled(); // No linked source: original fact is still mandatory.
  // Count actual DOM input/change/click events over the linked-only segment.
  await linkedBox.evaluate(box=>{
   const count={note_input_events:0,source_change_events:0,save_click_events:0};
   window.__exactLinkedObserveCounter=count;
   for(const kind of ['input','change'])box.addEventListener(kind,e=>{if(e.target?.getAttribute('aria-label')==='事实或决定理由')count.note_input_events++;});
   box.addEventListener('change',e=>{if(e.target?.getAttribute('aria-label')==='关联已完成巡田')count.source_change_events++;});
   box.addEventListener('click',e=>{if(e.target?.closest('button')?.textContent?.trim()==='保存本次复核')count.save_click_events++;});
  });
  await linkedBox.getByLabel('关联已完成巡田').selectOption(inspection.fact_id);
  await expect(linkedBox.getByLabel('事实发生日期')).toHaveCount(0);
  await expect(linkedBox.getByLabel('事实或决定理由')).toHaveValue('');
  await expect(linkSave).toBeEnabled();
  const beforeLink=await readReview(irrigation.fact_id);
  const linkProbe=(inspectionId)=>page.evaluate(async ({path,inspectionId,last})=>{
   const {csrf}=await (await fetch('/api/session')).json();
   const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json','x-fdw-csrf':csrf},body:JSON.stringify({action:'OBSERVE',note:'引用已完成巡田记录',inspection_id:inspectionId,actual_on:'2041-05-08',request_id:crypto.randomUUID(),expected_event_id:last})});
   return {status:r.status,body:await r.json()};
  },{path:planURL+'/production-measures/'+irrigation.fact_id+'/review',inspectionId,last:beforeLink.state.last_id});
  const unknown=await linkProbe('foreign-or-unavailable-inspection');
  assert.equal(unknown.status,409);assert.equal(unknown.body.error,'MEASURE_REVIEW_INSPECTION_NOT_CURRENT');
  owner.field_grants=owner.field_grants.filter(x=>x!=='READ_FIELD_WORK_RECORD');
  try{assert.equal((await linkProbe(inspection.fact_id)).status,403);}finally{owner.field_grants.push('READ_FIELD_WORK_RECORD');}
  assert.deepEqual((await readReview(irrigation.fact_id)).events,beforeLink.events);
  const linkedResponse=apiResponse('POST','/review');
  await linkSave.click();
  const linkedReply=await linkedResponse;assert.equal(linkedReply.status(),200,await linkedReply.text());
  assert.equal(linkedReply.request().postDataJSON().note,'引用已完成巡田记录');
  const linkedReview=await readReview(irrigation.fact_id),linkedEvent=linkedReview.events.at(-1);
  assert.equal(linkedReview.events.length,beforeLink.events.length+1);assert.equal(linkedEvent.inspection.id,inspection.fact_id);
  assert.equal(linkedEvent.inspection.actual_on,'2041-05-08');assert.equal(linkedEvent.input.note,'引用已完成巡田记录');assert.equal(linkedReview.action_authority,false);
  assert.deepEqual((await projection()).production_measures.filter(x=>x.fact_id===irrigation.fact_id).map(unchangedShape),beforeInspection.filter(x=>x.fact_id===irrigation.fact_id));
  const linkedCounts=await page.evaluate(()=>window.__exactLinkedObserveCounter);
  assert.deepEqual(linkedCounts,{note_input_events:0,source_change_events:1,save_click_events:1});
  console.log('PASS_EXACT_LINKED_OBSERVE_REUSE',JSON.stringify({linked_inspection_id_matches:true,...linkedCounts,posted_source_ref:true,missing_link_requires_note:true,unknown_source_rejected:true,revoked_source_read_rejected:true,action_authority:false}));
  await sendReview(irrigationCard,{action:'DEFER',note:'第一次暂缓原灌溉安排'});
  if(process.env.GEOX_FOP_STATUS_VIEW==='1'&&process.env.GEOX_FOP_ONLY_RELOGIN_CHECK!=='1')await expect(irrigationCard.getByLabel('工作业务状态')).toHaveText('已暂缓');
  const hold1Res=await readReview(irrigation.fact_id);assert.equal(hold1Res.state.status,'DEFERRED');assert(hold1Res.state.pause_id);
  assert.deepEqual(hold1Res.recheck_inspections,[]);
  let checkBox=await detailFor(irrigationCard);
  await checkBox.getByLabel('复核操作').selectOption('RECHECK');
  await expect(checkBox.getByText('还没有符合本次暂缓的巡田记录。',{exact:true})).toBeVisible();
  await expect(checkBox.getByLabel('关联已完成巡田').locator('option')).toHaveCount(1);
  await assertOldInspectionDenied(irrigation.fact_id,inspection.fact_id,hold1Res.state);
  const recheck1=await inspectAndReturn(irrigationCard,'2041-05-09','TEST_ONLY 第一次暂缓后有效巡田','TEST_ONLY 已观察复查状态');
  await sendReview(irrigationCard,{action:'RECHECK',note:'第一次暂缓的复查',inspection_id:recheck1.fact_id});
  await sendReview(irrigationCard,{action:'RESUME',note:'按第一次复查恢复原草案，不发作业'});
  await sendReview(irrigationCard,{action:'OBSERVE',note:'重新观察，仍需核对灌溉安排',day:'2041-05-10'});
  await sendReview(irrigationCard,{action:'DEFER',note:'第二次暂缓，需要本次复查'});
  const hold2Res=await readReview(irrigation.fact_id);assert.notEqual(hold2Res.state.pause_id,hold1Res.state.pause_id);
  assert.deepEqual(hold2Res.recheck_inspections,[]);
  checkBox=await detailFor(irrigationCard);
  await checkBox.getByLabel('复核操作').selectOption('RECHECK');
  await expect(checkBox.getByLabel('关联已完成巡田').locator('option')).toHaveCount(1);
  await assertOldInspectionDenied(irrigation.fact_id,recheck1.fact_id,hold2Res.state);
  const still=await readReview(irrigation.fact_id);
  assert.equal(still.events.length,hold2Res.events.length);assert.equal(still.state.recheck_id,null);
  await screen('04-旧复查拒绝且本次暂缓保留.jpg');
  const recheck2=await inspectAndReturn(irrigationCard,'2041-05-11','TEST_ONLY 第二次暂缓后有效巡田','TEST_ONLY 需另核用水时点');
  console.log('PASS EXACT_MEASURE_FIELD_INSPECTION_ROUNDTRIP_AND_RECHECK_FILTER');
  await sendReview(irrigationCard,{action:'RECHECK',note:'第二次暂缓的新复查已登记',inspection_id:recheck2.fact_id});
  const template=stage.locator('article').filter({has:page.getByText('灌溉方案 · 待评价',{exact:true})}).filter({has:page.getByRole('button',{name:'确认新的后继工作草案',exact:true})});
  irrigationNext=await saveTemplate(template,successorDate,'确认新的后继工作草案');
  await (await detailFor(irrigationCard)).getByRole('button',{name:'重新读取措施复核'}).click();
  await sendReview(irrigationCard,{action:'REVISE',note:'只修订本次灌溉工作安排，不改变科学参数',successor:irrigationNext.fact_id});
  finalReview=await readReview(irrigation.fact_id);
  assert.equal(finalReview.state.status,'SUPERSEDED');
  assert.equal(finalReview.events.at(-1).input.successor_id,irrigationNext.fact_id);
  const completedRead=await readReview(sow.fact_id);
  assert.deepEqual(completedRead.state,sowClosed.state);assert.deepEqual(completedRead.events,sowClosed.events);
  const logout=apiResponse('POST','/auth/logout');await action('退出登录').click();await logout;
  await login();await open('TEST_ONLY 田块 A');await selectPlan();
  if(process.env.GEOX_FOP_STATUS_VIEW==='1'){
   const oldCard=retained.locator('article').filter({has:page.getByText('灌溉方案',{exact:true})}).filter({has:page.getByLabel('经理安排日期').filter({hasText:/^2041-05-08$/})});
   const newCard=retained.locator('article').filter({has:page.getByText('灌溉方案',{exact:true})}).filter({has:page.getByLabel('经理安排日期').filter({hasText:new RegExp('^'+successorDate+'$')})});
   await expect(oldCard.getByLabel('工作业务状态')).toHaveText('已替代');
   await expect(oldCard.getByLabel('决定原因')).toContainText('只修订本次灌溉工作安排，不改变科学参数');
   await expect(newCard.getByLabel('工作业务状态')).toHaveText('现行 · 待评价安排');
   await expect(savedSow.getByLabel('工作业务状态')).toHaveText('经理已声明完成');
   await expect(oldCard.getByLabel('后继安排日期')).toHaveText(successorDate);
   // The manager can read all four states with review details still closed.
   assert.equal(await retained.locator('details[open]').count(),0);
   await screen('06-不展开即可辨认当前与历史.jpg');
   const link=oldCard.getByRole('link',{name:'定位后继安排',exact:true});
   const target=(await link.getAttribute('href'))?.slice(1);assert(target);
   await link.click();
   await expect(page.locator('#'+target)).toBeFocused();
   await expect(page.locator('#'+target).getByLabel('经理安排日期')).toHaveText(successorDate);
   await expect(oldCard.getByText('现场事实与本措施复核',{exact:true}).locator('..')).not.toHaveAttribute('open','');
   console.log('COLLAPSED_MANAGER_STATE_AND_SUCCESSOR_FOCUS_PASS',JSON.stringify({fertilizerRate,fertilizerKg:20*fertilizerRate,oldDate:'2041-05-08',successorDate}));
  }
  await expect((await detailFor(irrigationCard)).getByText(/只修订本次灌溉工作安排/)).toBeVisible();
  const verified=await projection();
  const old=verified.production_measures.find(x=>x.fact_id===irrigation.fact_id),next=verified.production_measures.find(x=>x.fact_id===irrigationNext.fact_id);
  assert.equal(old.manager_review_status,'SUPERSEDED');assert.equal(old.window.start_date,'2041-05-08');
  assert.equal(next.measure.gross_depth_mm,null);assert.equal(next.window.start_date,successorDate);assert.equal(next.action_authority,false);
  assert.equal(verified.production_measures.find(x=>x.fact_id===sow.fact_id).manager_review_status,'COMPLETED_REPORTED');
  console.log('LINKED_REVIEW_CURRENT_PAUSE_OLD_RECHECK_REFUSED_NO_WRITE; PLAN_AND_COMPLETED_WORK_UNCHANGED');
  await screen('05-重登原措施与新修订.jpg');
  if(process.env.GEOX_FOP_STATUS_VIEW==='1'){
   await page.clock.setFixedTime(new Date(successorDate+'T12:00:00'));
   await tab('总览');
   const homeList=rect('已保存计划工作');
   await expect(homeList.getByText(/今日待核 · 待评价安排/)).toBeVisible({timeout:12000}).catch(async e=>{console.log('HOME_STATUS',await homeList.innerText().catch(()=>''));throw e;});
   await expect(homeList.getByText(/已替代 · 已有后继安排/).first()).toBeVisible();
   await expect(homeList.getByText(/经理已声明完成/)).toBeVisible();
   await screen('07-概览区分今日待核与历史.jpg');
   console.log('DAILY_OVERVIEW_MATCHES_PLAN_STATUS_PASS');
  }
 }
 await screen('03-重登原计划与后继反馈.jpg');
 await writeFile(join(output,'整季复核.json'),JSON.stringify({plan:p.payload.program_id,version:p.fact_id,season:p.payload.season_id,basis:basis.fact_id,
  seed:sow.fact_id,base_fertilizer:firstFert.fact_id,irrigation:irrigation?.fact_id??null,inspection_field_only:inspection.fact_id,
  revision:nextFert.fact_id,feedback:feedback.fact_id,irrigation_successor:irrigationNext?.fact_id??null,linked_review:finalReview?.events??[],execution:'NOT_ESTABLISHED',site:'TEST_ONLY'},null,2));
 console.log('WHOLE_SEASON_AUDIT_COMPLETE');
});
