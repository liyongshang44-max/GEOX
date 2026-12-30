async function optionalPlanInput(page,label,options){const closed=page.locator("details[data-manager-optional-plan-inputs]:not([open]) > summary");if(await closed.count()&&await closed.first().isVisible())await closed.first().click();return page.getByLabel(label,options);}
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {harvestCsvHeaderV1} from '../../web/src/features/manager/managerHarvestCsvV1.ts';
import {registerManagerPilotModuleV1} from '../src/modules/product/registerManagerPilotModuleV1.ts';
import {issuer,hash,field,tenant,membership,scope,directory,historicalProductionAllowed,managerRoute,customerWorkspaceProfile,customerWorkspaceDirectory,customerWorkspaceLiveRoute,customerHistoricalProductionAllowed} from '../../../scripts/product/e2e01/contract.mjs';
const operating=process.env.GEOX_TEST_OPERATING_HISTORY==='1';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
const dist=resolve('apps/web/.local-manager-r2-decide/dist');
const output=resolve(process.env.GEOX_TEST_FARM_OUTPUT??'/tmp/geox-fop-harvest-evidence');
test('R2 historical harvest: record, correct, reopen, read on original plan and deny revoked scope',{skip:!pg&&'requires isolated PGlite'},async t=>{
 await mkdir(output,{recursive:true});
 const {PGlite}=await import(pathToFileURL(pg).href),db=new PGlite(),app=Fastify();
 const chromium=(await import('@playwright/test')).chromium,expect=(await import('@playwright/test')).expect;
 let browser;
 t.after(async()=>{await browser?.close();await app.close();await db.close();});
 await db.exec(`
 CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,area_ha numeric,area_m2 numeric,geojson_json jsonb,
 status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint);
 CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint,
 PRIMARY KEY(tenant_id,field_id,season_id));`);
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 // PGlite uses one connection; serialize pooled transaction leases.
 let queue=Promise.resolve();
 const pool={query,connect:async()=>{const prior=queue;let release;queue=new Promise(ok=>{release=ok});await prior;return {query,release};}};
 const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',expires=new Date(Date.now()+3600000).toISOString();
 const historySeason='test-closed-corn-2024';
 const testCustomer={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'GEOX Independent Test Farm',approval_ref:'test-workspace',expires_at:expires,revision:1,status:'ACTIVE',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','CREATE_PLANNED_SEASON','READ_DECISION_BASIS','CAPTURE_DECISION_BASIS','READ_PRODUCTION_INPUTS']};
 const profile=operating?customerWorkspaceProfile(testCustomer,subject):null;
 const A=profile?.field_id??field,fieldScope=profile?.scope??scope,tenantRef=profile?.tenantRef??tenant,membershipRef=profile?.membershipRef??membership;
 const ownerLegacy={schema:'geox.local-owner-land-grants.e2e01.v1',decision:'AUTHORIZE_BOUNDED_MANAGER_INTEGRATION',subject,
  revision:1,phase:'FIELD',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','CREATE_PLANNED_SEASON',
    'READ_DECISION_BASIS','READ_PRODUCTION_INPUTS'],
  r2_historical_production:{field_id:A,season_id:historySeason,status:'ACTIVE',expires_at:expires,actions:['READ_HISTORICAL_PRODUCTION','WRITE_HISTORICAL_PRODUCTION']}};
 const owner=operating?{...testCustomer,r2_historical_production:{field_id:A,season_id:historySeason,status:'ACTIVE',approval_ref:'test-history-only',expires_at:expires,actions:['READ_HISTORICAL_PRODUCTION','WRITE_HISTORICAL_PRODUCTION','CLOSE_PRODUCTION_SEASON']}}:ownerLegacy;
 const exists=async f=>(await query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND field_id=$2',[fieldScope.tenant_id,f])).rows.length===1;
 const d=profile?customerWorkspaceDirectory(()=>owner,profile,exists):directory(()=>owner,subject,exists,Date.now,true);
 await query("INSERT INTO field_index_v1(tenant_id,project_id,group_id,field_id,name,field_name,area_ha,area_m2,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,$4,'TEST_ONLY harvest field','TEST_ONLY harvest field',20,200000,'ACTIVE',0,0)",[fieldScope.tenant_id,fieldScope.project_id,fieldScope.group_id,A]);
 // A closed, registered season is fixture setup, not a fabricated harvest receipt.
 await query("INSERT INTO field_season_index_v1 (tenant_id,field_id,season_id,name,crop,start_date,end_date,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,'TEST_ONLY closed season','CORN','2024-04-01','2024-10-31',$4,0,0)",[fieldScope.tenant_id,A,historySeason,operating?'PLANNED':'CLOSED']);
 let token=null;
 const hasSession=req=>!!token&&req.headers.cookie?.split('; ').includes('geox_whole_test='+token);
 app.addHook('onRequest',async(req,reply)=>{
  if(!req.raw.url.startsWith('/api/v1/'))return;
  if(!hasSession(req))return reply.code(401).send({ok:false});
  if(req.method!=='GET'&&req.headers['x-fdw-csrf']!==token)return reply.code(403).send({ok:false});
  if(req.raw.url.includes('/historical-production/')&&!(profile?customerWorkspaceLiveRoute(req.method,req.raw.url,profile,()=>owner):managerRoute(req.method,req.raw.url,true)))return reply.code(403).send({ok:false,error:'ROUTE_DENIED'});
  req.headers.authorization='Bearer '+token;
 });
 app.get('/api/session',(req,r)=>hasSession(req)?{authenticated:true,csrf:token}:r.code(401).send({authenticated:false}));
 app.get('/auth/login',(_req,r)=>{token=randomUUID();return r.header('set-cookie','geox_whole_test='+token+'; Path=/; HttpOnly; SameSite=Strict').redirect('/manager/decisions');});
 app.post('/auth/logout',(req,r)=>{if(!hasSession(req)||req.headers['x-fdw-csrf']!==token)return r.code(403).send();token=null;return r.header('set-cookie','geox_whole_test=; Path=/; Max-Age=0; HttpOnly').send({ok:true});});
 app.get('/manager/decisions',async(_q,r)=>r.type('text/html').send(await readFile(join(dist,'index.html'))));
 app.get('/manager-assets/assets/:name',async(req,r)=>{const f=req.params.name;if(!/^[a-zA-Z0-9_.-]+$/.test(f))return r.code(404).send();return r.type(f.endsWith('.js')?'application/javascript':'text/css').send(await readFile(join(dist,'assets',f)));});
 registerManagerPilotModuleV1(app,pool,{issuer,canonicalTenantRef:tenantRef,customerWorkspaceName:'TEST_ONLY harvest',r2DecisionWorkbench:'TEST_ONLY',r2PassiveFieldWork:'TEST_ONLY',
  identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(x){assert.equal(x,token);return x;},
   authorize(x){assert.equal(x,token);return {issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:tenantRef,membership_ref:membershipRef,
    membership_status:'ACTIVE',mapping_version:'fdw-local-mapping-v1',credential_ref:hash(x),valid_until:expires};},authorizeResource(){return {};},invalidate(){}},
  ...d,r2BasisSources:{select:()=>null,historicalProductionAllowed:(a,s)=>profile?customerHistoricalProductionAllowed(owner,a,s,subject):historicalProductionAllowed(owner,a,s,subject)}});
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

 const openField=()=>open('TEST_ONLY harvest field');
 const plan=()=>tab('生产季计划');
 await page.goto(address+'/manager/decisions');await login();await openField();await plan();
 await action('已确定玉米 · 新建计划季').click();
 await page.getByLabel('计划名称').fill('TEST_ONLY 原有玉米计划');
 await page.getByLabel('计划开始日期').fill('2041-04-01');
 await page.getByLabel('计划结束日期').fill('2041-10-31');
 await (await optionalPlanInput(page,'计划种植面积 ha')).fill('20');
 const savedPlan=apiResponse('POST','/'+A+'/programs');
 await action('保存种植方案').click();
 const program=(await (await savedPlan).json()).item;
 let accountingProgram;
 if(operating){
  const send=await page.evaluate(async ({A,historySeason})=>{
   const csrf=(await (await fetch('/api/session')).json()).csrf;
   const r=await fetch('/api/v1/manager/fields/'+A+'/programs',{method:'POST',headers:{'Content-Type':'application/json','x-fdw-csrf':csrf},body:JSON.stringify({
    name:'TEST_ONLY 原历史季计划',request_id:'test-ledger-original-program',season_id:historySeason,crop_code:'CORN',goal_profile:{yield_priority:'medium',quality_priority:'medium',water_saving_priority:'medium',cost_priority:'medium',residue_priority:'medium'},targets:{yield_kg_per_ha:null,planned_area_ha:2,seasonal_irrigation_mm:null},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null})});
   return [r.status,await r.json()];
  },{A,historySeason});
  assert.equal(send[0],200,JSON.stringify(send[1]));accountingProgram=send[1].item;
  const priorWork=await page.evaluate(async ({A,accountingProgram})=>{
   const csrf=(await (await fetch('/api/session')).json()).csrf;
   const path='/api/v1/manager/fields/'+A;const headers={'Content-Type':'application/json','x-fdw-csrf':csrf};
   const capture=await fetch(path+'/decision-bases',{method:'POST',headers,body:JSON.stringify({program_id:accountingProgram.payload.program_id,program_fact_id:accountingProgram.fact_id,request_id:'test-close-basis'})});
   const b=await capture.json();if(!capture.ok)return {status:capture.status,body:b};
   const intent={request_id:'test-work-before-close',expected_program_fact_id:accountingProgram.fact_id,basis_fact_id:b.item.fact_id,reason:'TEST_ONLY work saved before close',responsible_party:null};
   const work=await fetch(path+'/programs/'+accountingProgram.payload.program_id+'/soil-work',{method:'POST',headers,body:JSON.stringify(intent)});
   const receipt=await work.json();return {status:work.status,body:receipt,intent};
  },{A,accountingProgram});
  assert.equal(priorWork.status,200,JSON.stringify(priorWork.body));
  await page.reload();await openField();await plan();
  await page.getByLabel('已有经营计划').selectOption(accountingProgram.payload.program_id);
  const rawClose='/api/v1/manager/fields/'+A+'/historical-production/'+historySeason+'/close';
  const staleStatus=await page.evaluate(async ({rawClose,accountingProgram})=>{
   const csrf=(await (await fetch('/api/session')).json()).csrf;
   const r=await fetch(rawClose,{method:'POST',headers:{'Content-Type':'application/json','x-fdw-csrf':csrf},body:JSON.stringify({
    request_id:'stale-season-close',program_id:accountingProgram.payload.program_id,program_fact_id:accountingProgram.fact_id,
    expected_updated_ts_ms:'999',reason:'TEST_ONLY stale close must not mutate'})});
   return r.status;
  },{rawClose,accountingProgram});
  assert.equal(staleStatus,409);
  const before=(await query('SELECT status FROM public.field_season_index_v1 WHERE season_id=$1',[historySeason])).rows[0].status;
  assert.equal(before,'PLANNED');
  await page.getByLabel('作物季关闭原因',{exact:true}).fill('TEST_ONLY 生产期间结束，开始历史结转');
  const closed=apiResponse('POST','/historical-production/'+historySeason+'/close');
  await action('确认关闭作物季').click();
  const closeReceipt=(await (await closed).json()).item;
  assert.equal(closeReceipt.season_id,historySeason);assert.equal(closeReceipt.status,'CLOSED');
  await expect(page.getByText('作物季已关闭并回读确认。原计划未修改。',{exact:true})).toBeVisible();
  const fact=(await query("SELECT record_json FROM public.facts WHERE fact_id=$1",[closeReceipt.fact_id])).rows[0].record_json.payload;
  assert.equal(fact.program_fact_id,accountingProgram.fact_id);assert.equal(fact.action_authority,false);assert.equal(fact.execution_authority,false);
  console.log('PASS R2_SCOPED_ADMINISTRATIVE_SEASON_CLOSE_CAS_NO_EXECUTION_SAME_PLAN');
  // The close receipt must continue to reference the exact original program.
  // A stale client/raw write is rejected, but historical/operating corrections
  // below still use the original closed season and remain available.
  const countBefore=(await query('SELECT count(*)::int n FROM public.facts')).rows[0].n;
  const observed=await page.evaluate(async ({A,historySeason,accountingProgram,priorWork})=>{
   const csrf=(await (await fetch('/api/session')).json()).csrf;
   const path='/api/v1/manager/fields/'+A+'/programs';const headers={'Content-Type':'application/json','x-fdw-csrf':csrf};
   const p=accountingProgram.payload;const editable={goal_profile:p.goal_profile,targets:{...p.targets,yield_kg_per_ha:7000},constraints:p.constraints,budget:p.budget};
   const edit=await fetch(path+'/'+p.program_id,{method:'PUT',headers,body:JSON.stringify({...editable,expected_fact_id:accountingProgram.fact_id})});
   const create=await fetch(path,{method:'POST',headers,body:JSON.stringify({...editable,name:'TEST_ONLY unintended closed season draft',request_id:'test-closed-duplicate',season_id:historySeason,crop_code:'CORN'})});
   const read=await fetch(path+'/'+p.program_id);
   const data=(await read.json()).item;
   const workPath=path+'/'+p.program_id+'/soil-work';
   const replay=await fetch(workPath,{method:'POST',headers,body:JSON.stringify(priorWork.intent)});const replayData=await replay.json();
   const newWork=await fetch(workPath,{method:'POST',headers,body:JSON.stringify({...priorWork.intent,request_id:'test-closed-new-work'})});
   return {edit:edit.status,create:create.status,read:read.status,fact:data?.fact_id,season:data?.payload?.season_id,replay:replay.status,replayFact:replayData.item?.fact_id,newWork:newWork.status};
  },{A,historySeason,accountingProgram,priorWork});
  assert.deepEqual(observed,{edit:409,create:409,read:200,fact:accountingProgram.fact_id,season:historySeason,replay:200,replayFact:priorWork.body.item.fact_id,newWork:409});
  assert.equal((await query('SELECT count(*)::int n FROM public.facts')).rows[0].n,countBefore);
  await expect(page.getByText('已结束的生产季 · 原计划只供回看；历史实绩和经营记录仍可按权限维护。',{exact:true})).toBeVisible();
  await expect(action('编辑生产目标')).not.toBeVisible();
  await tab('生产资料');await page.getByText('高级：更正原计划已有的品种代码',{exact:true}).click();await expect(action('录入或修改品种代码')).toBeDisabled();
  await tab('生产季计划');
  await action('为已有作物季制定计划').click();
  const options=await page.getByLabel('实际作物季',{exact:true}).locator('option').evaluateAll(nodes=>nodes.map(n=>n.value));
  assert(!options.includes(historySeason));
  await page.reload();await openField();await plan();await page.getByLabel('已有经营计划').selectOption(accountingProgram.payload.program_id);
  await expect(page.getByText('已结束的生产季 · 原计划只供回看；历史实绩和经营记录仍可按权限维护。',{exact:true})).toBeVisible();
  assert.equal((await query('SELECT count(*)::int n FROM public.facts')).rows[0].n,countBefore);
  console.log('PASS CLOSED_SEASON_PLAN_CREATE_EDIT_REJECTED_EXACT_HISTORY_PRESERVED_AND_UI_ONLY_OPEN_SEASON');

 }
 await plan();
 await page.getByLabel('已有经营计划').selectOption(program.payload.program_id);
 const showHistory=async()=>{
  await action('核对实际生产资料').click();
  await action('历史生产实绩').click();
  await page.getByLabel('资料所属作物季',{exact:true}).selectOption(historySeason);
  return rect('历史生产实绩');
 };
 const hist=await showHistory();
 const path='/historical-production/'+historySeason,save=async()=>{
  const sent=apiResponse('POST',path);await hist.getByRole('button',{name:'保存资料',exact:true}).click();
  const result=await (await sent).json();await expect(hist.getByText('已保存并回读确认')).toBeVisible();return result.item.fact_id;
 };
 await hist.getByRole('button',{name:'录入资料',exact:true}).click();
 const csvRow=(name,seasonEnd='2024-10-31')=>Buffer.from('\uFEFF'+harvestCsvHeaderV1+'\r\n'+name+',2024-04-01,'+seasonEnd+',"TEST_ONLY grain, maize",2024-10-10,2,12000,kg,,2024-10-11\r\n');
 const csv=hist.getByLabel('既有收获 CSV',{exact:true});
 const upload=buffer=>csv.setInputFiles({name:'TEST_ONLY harvest.csv',mimeType:'text/csv',buffer});
 await upload(csvRow('other field'));
 await expect(hist.getByText('表中的田块或作物季与当前选择不一致，未导入。',{exact:true})).toBeVisible();
 await expect(hist.getByLabel('实际收获重量',{exact:true})).toHaveValue('');
 await upload(csvRow('TEST_ONLY harvest field','2024-10-30'));
 await expect(hist.getByText('表中的田块或作物季与当前选择不一致，未导入。',{exact:true})).toBeVisible();
 const originalCsv=csvRow('TEST_ONLY harvest field');
 const bodyLine=b=>b.toString('utf8').split('\r\n')[1];
 const multiCsv=Buffer.from('\uFEFF'+harvestCsvHeaderV1+'\r\n'+bodyLine(csvRow('not-this-field'))+'\r\n'+bodyLine(originalCsv)+'\r\n');
 const duplicated=Buffer.from(multiCsv.toString('utf8')+bodyLine(originalCsv)+'\r\n');
 await upload(duplicated);
 await expect(hist.getByText(/同一田块和作物季有多条记录/)).toBeVisible();
 await expect(hist.getByLabel('实际收获重量',{exact:true})).toHaveValue('');
 const weight=hist.getByLabel('实际收获重量',{exact:true});
 const sourceName=hist.getByLabel('资料来源或凭证名称',{exact:true});
 const preview=hist.getByRole('region',{name:'CSV 收获记录预览'});
 await weight.fill('9000');
 await sourceName.fill('TEST_ONLY existing draft');
 await upload(operating?multiCsv:originalCsv);
 await expect(preview.getByText(/12000 kg/)).toBeVisible();
 await expect(weight).toHaveValue('9000');
 await expect(sourceName).toHaveValue('TEST_ONLY existing draft');
 await expect(hist.getByRole('button',{name:'保存资料',exact:true})).toBeDisabled();
 assert.equal(Number((await query("SELECT count(*) AS n FROM public.facts WHERE source='manager/historical-production/v1'")).rows[0].n),0);
 await preview.getByRole('button',{name:'保留原草稿'}).click();
 await expect(preview).toHaveCount(0);
 await expect(weight).toHaveValue('9000');
 await upload(operating?multiCsv:originalCsv);
 await preview.getByRole('button',{name:'采用这一行到草稿'}).click();
 await expect(hist.getByText(operating?/已采用 CSV 第 3 行，尚未保存/:/已采用 CSV 第 2 行，尚未保存/)).toBeVisible();
 await expect(hist.getByLabel('实际收获商品',{exact:true})).toHaveValue('TEST_ONLY grain, maize');
 await expect(hist.getByLabel('实际收获重量',{exact:true})).toHaveValue('12000');
 await expect(hist.getByLabel('收获含水率 %',{exact:true})).toHaveValue('');
 assert.equal(Number((await query("SELECT count(*) AS n FROM public.facts WHERE source='manager/historical-production/v1'")).rows[0].n),0);
 if(operating){
  await hist.getByLabel('资料日期',{exact:true}).fill('2025-02-03');
  await hist.getByLabel('经营记录所属原计划',{exact:true}).selectOption(accountingProgram.payload.program_id);
  const add=async(i,kind,date,item,source,qty,amount)=>{
   await hist.getByRole('button',{name:'增加经营明细'}).click();
   const box=hist.getByRole('group',{name:'经营明细 '+i,exact:true});
   await box.getByLabel('记录类型').selectOption(kind);
   await box.getByLabel('业务日期').fill(date);await box.getByLabel('项目或商品').fill(item);
   await box.getByLabel('凭证编号').fill(source);await box.getByLabel('凭证行号').fill('1');
   if(qty)await box.getByLabel('数量',{exact:true}).fill(qty);
   if(amount)await box.getByLabel('凭证金额').fill(amount);
  };
  await add(1,'CONSUMPTION','2024-04-06','TEST_ONLY 肥料','TEST_ONLY 仓库凭证 A','50',null);
  await add(2,'COST','2024-04-08','TEST_ONLY 肥料支出','TEST_ONLY 成本凭证 B',null,'120.25');
  await add(3,'SALE','2025-02-03','TEST_ONLY 玉米销售','TEST_ONLY 销售凭证 C','1000','300.65');
 }
 const first=await save();
 const stored=(await query("SELECT record_json->'payload' AS p FROM public.facts WHERE fact_id=$1",[first])).rows[0].p;
 if(operating){
  assert.equal(stored.original_sha256,null);
  assert.equal(stored.intent.record.original_base64,null);
  assert.equal(stored.intent.record.source_kind,'MANAGER_TRANSCRIPTION');
  assert.equal(stored.intent.record.source_ref,'TEST_ONLY harvest.csv · CSV 第 3 行');
  assert.equal(JSON.stringify(stored).includes('not-this-field'),false);
 }else{
  assert.equal(stored.original_sha256,createHash('sha256').update(originalCsv).digest('hex'));
  assert.equal(stored.intent.record.source_kind,'RETAINED_ORIGINAL');
 }
 const caption='实收单产（按原记录，未折算含水率）：';
 const current=hist.getByRole('region',{name:'当前保存资料'});
 await expect(current.getByText(caption+'6 t/ha。',{exact:true})).toBeVisible();
 await expect(current.getByText(/含水率 未知/)).toBeVisible();
 await hist.getByRole('button',{name:'更正资料',exact:true}).click();
 await expect(csv).toHaveCount(0);
 await hist.getByLabel('实际收获重量',{exact:true}).fill('10');
 await hist.getByLabel('重量单位',{exact:true}).selectOption('t');
 await hist.getByLabel('收获含水率 %',{exact:true}).fill('15');
 await hist.getByLabel('本次更正原因',{exact:true}).fill('TEST_ONLY updated recorded weight');
 if(operating)await hist.getByRole('group',{name:'经营明细 2',exact:true}).getByLabel('凭证金额').fill('125.25');
 const corrected=await save();assert.notEqual(first,corrected);
 await expect(current.getByText(caption+'5 t/ha。',{exact:true})).toBeVisible();
 await hist.getByText('资料版本与更正历史',{exact:true}).click();
 await expect(hist.getByText(caption+'6 t/ha。',{exact:true})).toBeVisible();
 await hist.getByRole('button',{name:'返回当前生产计划',exact:true}).click();
 const o5=rect('耕种前准备计划');
 const priorOperating=o5.getByRole('region',{name:'往季经营参考',exact:true});
 await expect(priorOperating).toHaveCount(0);
 const selected=page.waitForResponse(r=>r.request().method()==='GET'&&new URL(r.url()).searchParams.get('history_season_id')===historySeason);
 await o5.getByLabel('选择参考历史作物季',{exact:true}).selectOption(historySeason);
 const projection=(await (await selected).json()).item.production_plan;
 assert.equal(projection.program_fact_id,program.fact_id);
 assert.equal(projection.sources.historical.fact_id,corrected);
 assert.equal(projection.action_authority,false);
 await expect(o5.getByText(new RegExp('5 t/ha'))).toBeVisible();
 await expect(o5.getByText(/未建立目标可比性/)).toBeVisible();
 if(operating){
  const op=projection.sources.historical.operating_reference;
  assert.equal(op.bound_program_fact_id,accountingProgram.fact_id);
  assert.deepEqual(op.years,[{year:'2024',totals:[{currency:'CNY',recorded_cost_minor:12525,recorded_sales_minor:null,recorded_difference_minor:null}]},
    {year:'2025',totals:[{currency:'CNY',recorded_cost_minor:null,recorded_sales_minor:30065,recorded_difference_minor:null}]}]);
  await expect(priorOperating.getByRole('region',{name:'2024 年往季收支'}).getByText('125.25 CNY',{exact:true})).toBeVisible();
  await expect(priorOperating.getByRole('region',{name:'2025 年往季收支'}).getByText('300.65 CNY',{exact:true})).toBeVisible();
  await expect(priorOperating.getByText(/按业务发生年份和币种分开/)).toBeVisible();
  await expect(priorOperating.getByText('待核对',{exact:true})).toHaveCount(4);
  const loadedPlan=(await query("SELECT record_json->'payload' AS p FROM public.facts WHERE fact_id=$1",[program.fact_id])).rows[0].p;
  assert.equal(loadedPlan.budget??null,program.payload.budget??null);
 }else{
  assert.equal(projection.sources.historical.operating_reference,null);
  await expect(priorOperating).toHaveCount(0);
 }

 await page.screenshot({path:join(output,'historical-harvest-original-plan.png'),fullPage:true});
 if(operating){
  await o5.getByLabel('选择参考历史作物季',{exact:true}).selectOption('');
  await expect(priorOperating).toHaveCount(0);
  await o5.getByLabel('选择参考历史作物季',{exact:true}).selectOption(historySeason);
  await expect(priorOperating.getByText('300.65 CNY',{exact:true})).toBeVisible();
  console.log('PASS R2_PRIOR_SEASON_READ_ONLY_OPERATING_TOTALS_BY_CALENDAR_YEAR');
 }

 await action('退出登录').click();await login();await openField();await plan();
 await page.getByLabel("已有经营计划").selectOption(program.payload.program_id);
 const reopened=await showHistory();
 await expect(reopened.getByRole('region',{name:'当前保存资料'}).getByText(caption+'5 t/ha。',{exact:true})).toBeVisible();
 await reopened.getByText('资料版本与更正历史',{exact:true}).click();
 await expect(reopened.getByText(caption+'6 t/ha。',{exact:true})).toBeVisible();
 const row=await query("SELECT record_json#>>'{payload,previous_fact_id}' AS prev FROM facts WHERE fact_id=$1",[corrected]);
 assert.equal(row.rows[0].prev,first);
 if(operating){
  const summaryPath='/api/v1/manager/fields/'+A+path+'/operating-summary';
  const output=await page.evaluate(async p=>(await (await fetch(p)).json()).item,summaryPath);
  assert.equal(output.fact_id,corrected);assert.equal(output.program_fact_id,accountingProgram.fact_id);
  assert.deepEqual(output.years.map(r=>r.totals),[[{currency:'CNY',recorded_cost_minor:12525,recorded_sales_minor:null,recorded_difference_minor:null}],[{currency:'CNY',recorded_cost_minor:null,recorded_sales_minor:30065,recorded_difference_minor:null}]]);
  assert.equal(output.years[0].consumption[0].quantity,50);assert.equal(output.years[1].sales[0].quantity,1000);
  await plan();
  await page.getByLabel('已有经营计划').selectOption(accountingProgram.payload.program_id);
  const settlement=page.getByRole('region',{name:'原计划经营记录'});
  await expect(settlement.getByText('125.25 CNY',{exact:true})).toBeVisible();
  await expect(settlement.getByText('300.65 CNY',{exact:true})).toBeVisible();
  await action('返回农场').click();
  await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'年度计划',exact:true}).click();
  await page.getByLabel('计划年度').fill('2025');
  const annual=page.getByRole('region',{name:'田块年度经营总结'});
  await annual.getByLabel('核对经营记录作物季').selectOption(historySeason);
  await expect(annual.getByText('300.65 CNY',{exact:true})).toBeVisible();
  await expect(annual.getByText('125.25 CNY',{exact:true})).toHaveCount(0);
  await page.getByLabel('计划年度').fill('2024');
  await expect(annual.getByText('125.25 CNY',{exact:true})).toBeVisible();
  await expect(annual.getByText(/TEST_ONLY 肥料 · 50 kg/)).toBeVisible();
  await page.screenshot({path:join(resolve(process.env.GEOX_TEST_FARM_OUTPUT??'/tmp/geox-fop-harvest-evidence'),'annual-operating-records.png'),fullPage:true});
  await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'田块',exact:true}).click();
  await openField();await plan();
  await page.getByLabel('已有经营计划').selectOption(program.payload.program_id);
  const back=await showHistory();await expect(back.getByRole('region',{name:'当前保存资料'})).toBeVisible();
  console.log('PASS R2_EXACT_PLAN_MANAGER_OPERATING_COST_CONSUMPTION_SALE_CROSS_YEAR_READBACK');
 }
 owner.revision++;owner.r2_historical_production={...owner.r2_historical_production,status:'REVOKED',actions:[]};
 const denied=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith(path)&&r.request().method()==='GET');
 await reopened.getByRole('button',{name:'重新读取资料',exact:true}).click();assert.equal((await denied).status(),403);
 await expect(reopened.getByText('当前没有此项资料的授权',{exact:true})).toBeVisible();
 await expect(reopened.getByText(/实收单产/)).toHaveCount(0);
 await plan();
 const deniedPlan=page.waitForResponse(r=>r.request().method()==='GET'&&new URL(r.url()).searchParams.get('history_season_id')===historySeason);
 await o5.getByLabel('选择参考历史作物季',{exact:true}).selectOption(historySeason);
 const scoped=(await (await deniedPlan).json()).item.production_plan;
 assert.equal(scoped.program_fact_id,program.fact_id);
 assert.equal(scoped.sources.historical,null);
 await expect(o5.getByText(/实收单产/)).toHaveCount(0);
 await expect(priorOperating).toHaveCount(0);
 const count=await query("SELECT COUNT(*) AS n FROM facts WHERE source='manager/historical-production/v1'");assert.equal(Number(count.rows[0].n),2);
 console.log('PASS R2_HISTORICAL_HARVEST_KG_T_READBACK_AND_REVOKED_HISTORY_TEST_ONLY');
});
