async function optionalPlanInput(page,label,options){const closed=page.locator("details[data-manager-optional-plan-inputs]:not([open]) > summary");if(await closed.count()&&await closed.first().isVisible())await closed.first().click();return page.getByLabel(label,options);}
// TEST_ONLY: real product web build + real manager API/PG, injected identity and ADR wire.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {chromium} from '@playwright/test';

// Run the same administrator upload used by the two-field native fixture. The
// returned receipt comes from the Manager POST, not from a separate test upload.
export function submitCustomerAdrOriginalThroughManagerBrowser(app,{token,slotId,originalUtf8}){
 assert.ok(typeof token==='string'&&token&&typeof slotId==='string'&&slotId&&typeof originalUtf8==='string');
 return exerciseManagerBrowserRecovery(app,'p6_native_f',null,{r2:{},adrAdmin:{token,slotId,originalUtf8}});
}

export async function exerciseManagerBrowserRecovery(app,field,nativePath,joint,followup){
 assert.equal(process.env.P6_TEST_ONLY,'1');
 assert.equal(process.env.GITHUB_ACTIONS,'true');
 assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
 assert.equal(process.env.GITHUB_EVENT_NAME,'pull_request');
 const secondCustomer=joint?.r2?.secondCustomer===true;
 if(secondCustomer)assert.ok(!joint.realGateway && !joint.r2.singleCrop);
 assert.equal(field,secondCustomer?'w1-second-customer':joint?.r2?.singleCrop===true?'w1-browser-independent-fixture':joint?.realGateway||joint?.climate?'field_geox_e2e01_001':'p6_native_f');
 const customerCapture=joint?.r2?.singleCrop===true&&!!process.env.P6_KNMI_HISTORY_SOURCE&&!!process.env.RUNNER_TEMP&&!joint?.realGateway;
 const r2Bundle=customerCapture||!!joint?.adrAdmin;
 const dist=resolve(r2Bundle?'apps/web/.local-manager-r2-decide/dist':'apps/web/.local-manager-e2e01/dist');
 // The retained-climate E2E02 context selects the R2 bundle after the default
 // workflow build step. Prepare both existing test bundles here, without editing
 // the workflow or touching production Runtime.
 if(r2Bundle)execFileSync(process.execPath,[resolve('scripts/product/e2e01/build-web.mjs'),'--customer-capture'],{stdio:'inherit'});
 const buildCode=customerCapture?'R2_DECIDE_TEST_BUILD_MISSING':'E2E01_TEST_BUILD_MISSING';
 let html;
 try{html=await readFile(resolve(dist,'index.html'),'utf8');}catch{throw Error(buildCode+'_INDEX');}
 const refs=[...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(x=>x[1].split('?')[0]);
 const assets=refs.filter(x=>x.startsWith('/manager-assets/assets/'));
 if(!assets.some(x=>x.endsWith('.js')))throw Error(buildCode+'_ENTRY_ASSET');
 for(const ref of assets){
  try{await readFile(resolve(dist,ref.slice('/manager-assets/'.length)));}catch{throw Error(buildCode+'_ASSET');}
 }
 console.log(customerCapture?'PASS R2_DECIDE_TEST_BUILD_ARTIFACTS_READY':'PASS E2E01_TEST_BUILD_ARTIFACTS_READY');
 const sessions=new Map();
 const json=(res,status,body)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(body));};
 const server=joint?.realGateway?null:createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://localhost');
   const path=url.pathname,method=req.method;
   const sid=(req.headers.cookie??'').split(/; */).find(s=>s.startsWith('p6sid='))?.slice(6);
   const csrf=sessions.get(sid);
   if(method==='GET'&&path==='/api/session')return json(res,200,csrf?{authenticated:true,csrf}:{authenticated:false});
   if(method==='GET'&&path==='/auth/login'){
    if(sid)sessions.delete(sid);
    const next=randomUUID();sessions.set(next,randomUUID());
    res.writeHead(303,{'set-cookie':'p6sid='+next+'; HttpOnly; SameSite=Strict; Path=/','location':'/manager'});return res.end();
   }
   if(method==='POST'&&path==='/auth/logout'){
    if(!csrf||req.headers['x-fdw-csrf']!==csrf)return json(res,403,{error:'TEST_SESSION_REQUIRED'});
    sessions.delete(sid);res.writeHead(200,{'content-type':'application/json','set-cookie':'p6sid=; Max-Age=0; HttpOnly; SameSite=Strict; Path=/','cache-control':'no-store'});return res.end('{}');
   }
   if(path.startsWith('/api/v1/manager/')||/^\/api\/v1\/fields\/[A-Za-z0-9_-]+\/soil-documents(?:\/[A-Za-z0-9_-]+\/confirm)?$/.test(path)){
    if(!csrf)return json(res,401,{error:'TEST_SESSION_REQUIRED'});
    if(method!=='GET'&&req.headers['x-fdw-csrf']!==csrf)return json(res,403,{error:'TEST_CSRF_REQUIRED'});
    if(!['GET','POST',...(joint?.r2?['PUT']:[])].includes(method))return json(res,405,{error:'TEST_METHOD_DENIED'});
    let payload; if(method==='POST'||method==='PUT'){const chunks=[];for await(const chunk of req)chunks.push(chunk);payload=Buffer.concat(chunks).toString('utf8');}
    const response=await app.inject({method,url:path+url.search,headers:{authorization:joint?.adrAdmin?'Bearer '+joint.adrAdmin.token:secondCustomer?'Bearer fixture-second':'Bearer fixture-native',...(method!=='GET'?{'content-type':'application/json'}:{})},...(payload===undefined?{}:{payload})});
    res.writeHead(response.statusCode,{'content-type':'application/json','cache-control':'no-store'});return res.end(response.body);
   }
   if(method==='GET'&&(path==='/manager'||path==='/'||(joint?.r2&&path==='/manager/decisions'))){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});return res.end(await readFile(resolve(dist,'index.html')));}
   if(method==='GET'&&/^\/manager-assets\/assets\/[A-Za-z0-9_.-]+\.(js|css)$/.test(path)){
    const name=path.split('/').at(-1);const bytes=await readFile(resolve(dist,'assets',name));
    res.writeHead(200,{'content-type':name.endsWith('.js')?'text/javascript':'text/css'});return res.end(bytes);
   }
   return json(res,404,{error:'TEST_ROUTE_DENIED'});
  }catch{if(!res.headersSent)json(res,500,{error:'TEST_BRIDGE_FAILURE'});else res.end();}
 });
 if(server)await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
 const origin=joint?.realGateway?.origin??('http://127.0.0.1:'+server.address().port);
 let browser;
 try{
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext();
  await context.route('**/*',route=>(joint?.realGateway?joint.realGateway.allowed(route.request().url()):new URL(route.request().url()).origin===origin)?route.continue():route.abort());
  const page=await context.newPage();page.setDefaultTimeout(20000);
  if(joint?.r2?.planS2?.advanceCheck)await page.clock.install();
  if(joint?.adrAdmin){
   const {slotId,originalUtf8}=joint.adrAdmin;
   const originalPath='/api/v1/manager/customer-adr-sources/originals/'+encodeURIComponent(slotId);
   const login=async()=>{
    await page.goto(origin+'/manager/decisions');
    await page.getByRole('link',{name:'经理登录'}).click();
    await page.getByRole('button',{name:'退出登录',exact:true}).waitFor();
    await page.getByText('客户管理员 · 农艺资料（仅测试）',{exact:true}).click();
   };
   const chooseSlot=async()=>page.getByLabel('资料编号',{exact:true}).fill(slotId);
   await login();
   await chooseSlot();
   await page.getByLabel('结构化 UTF-8 原件',{exact:true}).setInputFiles({name:'sowing-parameters.json',mimeType:'application/json',buffer:Buffer.from(originalUtf8,'utf8')});
   const postPromise=page.waitForResponse(r=>new URL(r.url()).pathname===originalPath&&r.request().method()==='POST');
   await page.getByRole('button',{name:'上传原件',exact:true}).click();
   const uploaded=await postPromise;
   assert.equal(uploaded.status(),201,await uploaded.text());
   const receipt=await uploaded.json();
   await page.getByText('已保存原件，未取得科学使用资格。',{exact:true}).waitFor();
   await page.getByRole('button',{name:'退出登录',exact:true}).click();
   await login();
   await chooseSlot();
   const getPromise=page.waitForResponse(r=>new URL(r.url()).pathname===originalPath&&r.request().method()==='GET');
   await page.getByRole('button',{name:'读回元数据',exact:true}).click();
   const readback=await getPromise;
   assert.equal(readback.status(),200,await readback.text());
   assert.deepEqual(await readback.json(),receipt);
   await page.getByText('已读回原件元数据。',{exact:true}).waitFor();
   console.log('PASS CUSTOMER_ADR_ADMIN_BROWSER_UPLOAD_LOGOUT_RELOGIN_METADATA_READBACK_TEST_ONLY');
   return receipt;
  }
  const open=async()=>{
   if(joint?.realGateway)await joint.realGateway.login(page);else await page.getByRole('link',{name:'经理登录'}).click();
   await page.getByRole('button',{name:'退出登录',exact:true}).waitFor();
   const legacy=page.getByText('研发验收辅助（非经理常规入口）',{exact:true});
   if(await legacy.isVisible()){await legacy.click();await page.getByRole('button',{name:'打开旧验收工具',exact:true}).click();}
   await page.getByRole('button',{name:'打开土地档案',exact:true}).click();
   await page.getByText('已有确认边界',{exact:true}).waitFor();
   await page.getByRole('button',{name:'农业问题',exact:true}).click();
  };
  const selectReview=()=>page.locator('article').filter({has:page.getByRole('heading',{name:'review-no-soil',exact:true})}).getByRole('button',{name:'查看评价进度'}).click();
  const receipt=async()=>{
   await page.getByText('已取得原生知识检索回执，缺少土壤上下文，未执行科学适用性评价',{exact:true}).waitFor();
   await page.getByText('原生评价引用数: 0',{exact:true}).waitFor();
   await page.getByText('知识候选数（非科学适用性结论）: 1',{exact:true}).waitFor();
   await page.getByText('原生引用及诊断',{exact:true}).click();
   const a=await page.getByText(/^createDecisionProblem · /).innerText();
   const b=await page.getByText(/^executeKnowledgeRetrieval · /).innerText();
   assert.equal(await page.getByRole('button',{name:'申请原生科学评价'}).isDisabled(),true);
   await page.getByRole('button',{name:'查看农业知识证据'}).click();
   if(joint){
    await page.getByRole('heading',{name:joint.item.source_title}).waitFor();
    await page.getByText(joint.item.summary,{exact:true}).waitFor();
    await page.getByText(joint.item.publication.attribution,{exact:true}).waitFor();
    await page.getByText(joint.item.publication.modification_notice,{exact:true}).waitFor();
    assert.equal(await page.getByRole('link',{name:'CC BY 4.0',exact:true}).getAttribute('href'),'https://creativecommons.org/licenses/by/4.0/');
    await page.getByText('大豆知识尚未纳入本次发布；双作物证据不完整。',{exact:true}).waitFor();
    const evidence=await page.evaluate(p=>fetch(p).then(r=>r.json()),nativePath.replace('/native-assessment','/knowledge-evidence'));
    assert.equal(evidence.display_status,'AUTHORIZED_RECORDED_EVIDENCE');assert.deepEqual(evidence.items[0].knowledge_ref,joint.item.knowledge_ref);
    return [a,b,evidence.retrieval_ref,evidence.knowledge_release_ref,evidence.items[0].knowledge_ref];
   }
   await page.getByRole('heading',{name:'TEST_ONLY soybean source'}).waitFor();
   await page.getByText('TEST_ONLY bounded source assertion',{exact:true}).waitFor();
   await page.getByText('TEST_ONLY regional model limitation',{exact:true}).waitFor();
   await page.getByText('玉米知识尚未纳入本次发布；双作物证据不完整。',{exact:true}).waitFor();
   return [a,b];
  };
  if(joint?.r2){
   const root='/api/v1/manager/fields/'+field;
   const decisions=origin+'/manager/decisions';
   const observations=[];
   page.on('response',r=>{if(r.url()===origin+'/api/v1/manager/fields'||r.url()===origin+root+'/programs')observations.push({path:new URL(r.url()).pathname,status:r.status()});});
   const enterField=async()=>{await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'田块',exact:true}).click();await page.getByRole('button',{name:'打开所选田块',exact:true}).waitFor();await page.getByLabel('已授权土地',{exact:true}).selectOption(field);await page.getByRole('button',{name:'打开所选田块',exact:true}).click();await page.getByRole('navigation',{name:'田块工作区导航'}).waitFor();};
   const farmGo=async(name)=>{const back=page.getByRole('button',{name:'返回农场',exact:true});if(await back.isVisible())await back.click();await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name,exact:true}).click();assert.equal(await page.getByRole('navigation',{name:'田块工作区导航'}).isVisible(),false);};
   const begin=async(openPlan=true)=>{
    await page.goto(origin+'/manager');
    if(joint.realGateway)await joint.realGateway.login(page);else await page.getByRole('link',{name:'经理登录'}).click();
    // The explicit R2 build opens the farm workspace directly after OIDC callback.
    await page.getByRole('button',{name:'退出登录',exact:true}).waitFor();
    if((joint.realGateway?.r2===true||customerCapture)&&!await page.getByRole('heading',{name:'登录已恢复',exact:true}).isVisible()){
     await page.getByRole('heading',{name:'农场工作区',exact:true}).waitFor();
     assert.equal(await page.getByLabel('田块标识',{exact:true}).isVisible(),false);
     console.log('PASS PRODUCT_R2_LOGIN_FARM_ENTRY_TEST_ONLY');
    }
    await page.goto(decisions);
    await enterField();
    if(openPlan)await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'生产季计划',exact:true}).click();
    try{await page.getByLabel('已有经营计划',{exact:true}).waitFor();}
    catch(e){console.log('R2_BROWSER_INPUT_READ_DIAGNOSTIC',JSON.stringify({responses:observations,alerts:await page.getByRole('alert').allTextContents()}));throw e;}
    assert.ok(observations.some(x=>x.path===root+'/programs'&&x.status===200),'R2_PROGRAM_INPUT_HTTP_NOT_OBSERVED');
   };
   const receive=async(method,path,click)=>{
    const pending=page.waitForResponse(r=>r.url()===origin+path&&r.request().method()===method);
    await click();const response=await pending;assert.equal(response.status(),200,await response.text());return (await response.json()).item;
   };
   const tab=async(name,edit=true)=>{const menu=page.getByRole('button',{name:'工作区菜单'});if(await menu.isVisible()&&await menu.getAttribute('aria-expanded')!=='true')await menu.click();const labels={"计划":"生产季计划","科学":"科学评估","工作":"工作安排","资料":"生产资料","资源":"资源约束"};const b=page.getByRole("navigation",{name:"田块工作区导航"}).getByRole("button",{name:labels[name]??name,exact:true});await b.waitFor();if(await b.getAttribute("aria-pressed")!=="true")await b.click();if(name==="计划"&&edit&&!await page.getByLabel("目标产量 t/ha",{exact:true}).isVisible())await page.getByRole("button",{name:"编辑生产目标",exact:true}).click();};
   const compare=async()=>{await tab('计划',false);await page.getByRole("button",{name:"需要比较作物",exact:true}).click();};
   const constraints=async()=>{const detail=page.getByText("作物目标与经营约束（可选）",{exact:true});if(!await page.getByLabel("产量",{exact:true}).isVisible())await detail.click();};
   if(secondCustomer){
    const login=async()=>{
     await page.goto(origin+'/manager');
     await page.getByRole('link',{name:'经理登录'}).click();
     await page.getByRole('button',{name:'退出登录',exact:true}).waitFor();
     await page.goto(decisions);
     await page.getByRole('navigation',{name:'农场导航'}).waitFor();
     const session=await page.evaluate(()=>fetch('/api/session').then(r=>r.json()));
     assert.ok(session.authenticated&&session.csrf);
     return session.csrf;
    };
    const firstSession=await login();
    const fields='/api/v1/manager/fields',name='TEST_ONLY second farm draft';
    const fieldForm=page.getByRole('region',{name:'登记第一块田',exact:true});
    await fieldForm.getByLabel('第一块田名称',{exact:true}).fill('TEST_ONLY second farm');
    const creation=page.waitForResponse(r=>r.url()===origin+fields&&r.request().method()==='POST');
    await fieldForm.getByRole('button',{name:'确认登记第一块田',exact:true}).click();
    const response=await creation;
    assert.equal(response.status(),200,await response.text());
    const receipt=await response.json();
    assert.equal(receipt.field_id,field);
    assert.equal(receipt.field_access_grant_issued,false);
    await fieldForm.waitFor({state:'hidden'});
    await joint.r2.registered();
    await enterField();await tab('计划',false);
    await page.getByLabel('已有经营计划',{exact:true}).waitFor();
    await page.getByRole('button',{name:'已确定玉米 · 新建计划季',exact:true}).click();
    await page.getByLabel('计划名称',{exact:true}).fill(name);
    await page.getByLabel('计划开始日期',{exact:true}).fill('2040-04-01');
    await page.getByLabel('计划结束日期',{exact:true}).fill('2040-10-31');
    for(const label of ['计划种植面积 ha','目标产量 t/ha'])assert.equal(await page.getByLabel(label,{exact:true}).inputValue(),'');
    const saved=await receive('POST',root+'/programs',()=>page.getByRole('button',{name:'保存种植方案',exact:true}).click());
    assert.equal(saved.payload.crop_code,'CORN');assert.ok(saved.payload.season_id&&saved.fact_id);
    const path=root+'/programs/'+saved.payload.program_id;
    const visible=()=>page.getByRole('region',{name:'现在可以做什么',exact:true}).getByText(name,{exact:true}).waitFor();
    await visible();
    await page.getByRole('button',{name:'退出登录',exact:true}).click();
    await page.getByRole('link',{name:'经理登录'}).waitFor();
    const status=p=>page.evaluate(url=>fetch(url).then(r=>r.status),p);
    assert.equal(await status(path),401);
    const writes=[];
    const readOnlyWatch=r=>{if(r.url().startsWith(origin+'/api/v1/')&&r.method()!=='GET')writes.push(r.method());};
    page.on('request',readOnlyWatch);
    assert.notEqual(await login(),firstSession);
    await enterField();await tab('计划',false);
    const picker=page.getByLabel('已有经营计划',{exact:true});
    await picker.selectOption(saved.payload.program_id);
    assert.ok(!(await picker.locator('option').evaluateAll(opts=>opts.map(o=>o.value))).includes(joint.r2.firstProgram));
    await tab('总览',false);await visible();
    const reopened=await page.evaluate(url=>fetch(url).then(r=>r.json()).then(x=>x.item),path);
    assert.equal(reopened.fact_id,saved.fact_id);
    assert.deepEqual(reopened.payload,saved.payload);
    assert.equal(await status(fields+'/'+joint.r2.firstField+'/programs/'+joint.r2.firstProgram),403);
    assert.deepEqual(writes,[]);
    console.log('PASS PRODUCT_SECOND_CUSTOMER_BROWSER_REGISTER_CORN_LOGOUT_RELOGIN_NO_WRITE_TEST_ONLY');
    page.off('request',readOnlyWatch);
    await joint.r2.enableInventory();
    await tab('计划');
    await (await optionalPlanInput(page,'计划收获商品',{exact:true})).selectOption('GRAIN_MAIZE');
    await (await optionalPlanInput(page,'计划种植面积 ha',{exact:true})).fill('20');
    await (await optionalPlanInput(page,'目标产量 t/ha',{exact:true})).fill('10');
    await (await optionalPlanInput(page,'种子标签品种代码',{exact:true})).fill('TEST-ONLY-B-CORN');
    await page.getByLabel('修订理由',{exact:true}).fill('TEST_ONLY add second farm production targets');
    const baseline=await receive('PUT',path,()=>page.getByRole('button',{name:'保存新版本',exact:true}).click());
    assert.equal(baseline.payload.season_id,saved.payload.season_id);
    assert.equal(baseline.payload.program_id,saved.payload.program_id);
    assert.equal(baseline.payload.revision.previous_fact_id,saved.fact_id);
    const day=new Date().toISOString().slice(0,10),lot='TEST-ONLY-B-LOT',variety='TEST_ONLY B corn',label='TEST-ONLY-B-LABEL';
    await tab('资料',false);
    const intake=page.getByRole('region',{name:'生产资料录入'});
    await intake.getByRole('button',{name:'种子资料',exact:true}).click();
    const seed=intake.getByRole('region',{name:'种子资料',exact:true});
    await seed.getByRole('button',{name:'录入资料',exact:true}).click();
    for(const [title,value] of [['品种正式名称',variety],['种子批次',lot],['标签版本',label],['资料来源或凭证名称','TEST_ONLY second farm seed label'],['资料日期',day]])await seed.getByLabel(title,{exact:true}).fill(value);
    const seedLabel=await receive('POST',root+'/seasons/'+saved.payload.season_id+'/production-inputs',()=>seed.getByRole('button',{name:'保存资料',exact:true}).click());
    assert.ok(seedLabel.fact_id);
    await seed.getByText('已保存并回读确认',{exact:true}).waitFor();
    await farmGo('资源资产');
    const resources=page.getByRole('region',{name:'人员设备库存供水档案',exact:true}),stockPath=root+'/shared-resources';
    await resources.getByRole('button',{name:'登记资源',exact:true}).click();
    await resources.getByLabel('资源类型',{exact:true}).selectOption('STOCK');
    await resources.getByText('补充资源资料（可选）',{exact:true}).click();
    await resources.getByLabel('库存商品类别',{exact:true}).selectOption('SEED');
    await resources.getByLabel('库存单位',{exact:true}).selectOption('count');
    await resources.getByLabel('计数依据',{exact:true}).selectOption('SEED');
    for(const [title,value] of [['资源名称','TEST_ONLY second farm seed stock'],['资源具体说明','TEST_ONLY corn stock'],['声明资源数量','800000'],['批次号',lot],['品种名称',variety],['作物代码（与生产季一致）','CORN'],['商品标签版本',label],['资源资料来源','TEST_ONLY second farm stock ledger'],['资源资料日期',day]])await resources.getByLabel(title,{exact:true}).fill(value);
    const snapshot={source_ref:'TEST_ONLY second farm export',version:'stock-v1',as_of:day,valid_until:'2040-10-31',lot_ref:lot,crop_code:'CORN',variety_name:variety,label_version:label,basis:'ON_HAND',unit:'seed',seeds_per_bag:null,quantity:850000,reserved:50000,consumed:0,unavailable:0};
    await resources.getByLabel('导入种子库存快照',{exact:true}).setInputFiles({name:'stock-v1.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(snapshot))});
    await resources.getByLabel('已核实来源、批次、数量口径及有效期',{exact:true}).check();
    const inventory=await receive('POST',stockPath,()=>resources.getByRole('button',{name:'确认保存资源',exact:true}).click());
    await resources.getByText('资源登记已保存并回读确认',{exact:true}).waitFor();
    await resources.getByText(/实际可用量：800000 粒（经理确认的库存快照）/).waitFor();
    const ledger=await page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),stockPath);
    assert.equal(ledger.current.fact_id,inventory.fact_id);
    assert.deepEqual(ledger.implementation_inputs.resources[0].actual_available_quantity,{quantity:800000,unit:'seed'});
    assert.equal(ledger.current.intent.resources[0].seed_balance.version,'stock-v1');
    assert.equal((await page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),path)).fact_id,baseline.fact_id);
    console.log('PASS PRODUCT_SECOND_CUSTOMER_SAME_DRAFT_TARGETS_AND_FIRST_CONFIRMED_STOCK_TEST_ONLY');
    const reopen=async()=>{
     await enterField();await tab('计划',false);
     await page.getByLabel('已有经营计划',{exact:true}).selectOption(baseline.payload.program_id);
    };
    const get=p=>page.evaluate(async p=>{const r=await fetch(p,{cache:'no-store'});return {status:r.status,body:await r.json()};},p);
    // This uses the manager's actual Basis and the existing explicit planning route.
    // 50,000 seeds/ha is TEST_ONLY declared input, never a qualified agronomic recommendation.
    await reopen();
    const plan=page.getByRole('region',{name:'耕种前准备计划',exact:true});
    const generated=plan.getByRole('region',{name:'自动生成生产候选方案',exact:true});
    const basis=await receive('POST',root+'/decision-bases',()=>generated.getByRole('button',{name:/^(生成|更新)候选生产方案$/}).click());
    assert.equal(basis.basis.program_fact_id,baseline.fact_id);
    assert.equal(basis.basis.manager_production_evidence.selection.seasonal_fact_id,seedLabel.fact_id);
    const measurePath=path+'/production-measures';
    const post=async(p,body)=>{
     const response=await page.evaluate(async({p,body})=>{
      const session=await fetch('/api/session',{cache:'no-store'}).then(r=>r.json());
      if(!session.authenticated||!session.csrf)throw Error('TEST_SESSION_REQUIRED');
      const r=await fetch(p,{method:'POST',headers:{'content-type':'application/json','x-fdw-csrf':session.csrf},body:JSON.stringify(body)});
      return {status:r.status,data:await r.json()};
     },{p,body});
     assert.equal(response.status,200,JSON.stringify(response.data));
     return response.data.item;
    };
    const declare=(stockFact,day,reason)=>post(measurePath,{request_id:randomUUID(),expected_program_fact_id:baseline.fact_id,basis_fact_id:basis.fact_id,reason,responsible_party:null,declared_work_window:{start_date:day,end_date:day},resource_anchor_field_id:field,resource_source_fact_id:stockFact,production_measure:{kind:'SOWING',area_ha:20,condition:'TEST_ONLY verify local sowing conditions',seed_rate_seeds_per_ha:50000,depth_cm:null}});
    const firstWork=await declare(inventory.fact_id,'2040-04-15','TEST_ONLY defer until verified stock covers seed need');
    assert.equal(firstWork.draft.action_authority,false);
    const getView=async()=>{
     const x=await get(path+'?view=production-plan&fact_id='+baseline.fact_id);
     assert.equal(x.status,200,JSON.stringify(x.body));
     assert.equal(x.body.item.fact_id,baseline.fact_id);
     assert.equal(x.body.item.production_plan.action_authority,false);
     return x.body.item.production_plan;
    };
    const comparison=(p,id)=>p.production_measures.find(x=>x.fact_id===id)?.resource_comparison?.seed_comparison;
    const firstView=await getView(),before=comparison(firstView,firstWork.fact_id);
    assert.equal(before.required_seeds,1000000);
    assert.equal(before.actual_available_seeds,800000);
    assert.equal(before.actual_gap_seeds,200000);
    assert.equal(before.inventory_evidence.version,'stock-v1');
    await plan.getByRole('button',{name:'刷新生产方案',exact:true}).click();
    const measures=plan.getByRole('region',{name:'已保存生产措施与反馈',exact:true});
    await measures.getByText(/实际缺口 200000 粒/).waitFor();
    assert.equal(await measures.getByRole('button',{name:'按已确认库存调整原播种工作',exact:true}).count(),0);
    await farmGo('资源资产');
    const card=resources.getByRole('article').filter({hasText:'TEST_ONLY second farm seed stock'});
    await card.getByRole('button',{name:'更正资源',exact:true}).click();
    const correction=resources.getByRole('region',{name:'更正资源声明',exact:true});
    await correction.getByText('补充资源资料（可选）',{exact:true}).click();
    await correction.getByLabel('本次资源更正原因',{exact:true}).fill('TEST_ONLY new warehouse snapshot');
    await correction.getByLabel('声明资源数量',{exact:true}).fill('1200000');
    await correction.getByLabel('导入种子库存快照',{exact:true}).setInputFiles({name:'stock-v2.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...snapshot,version:'stock-v2',quantity:1250000}))});
    await correction.getByLabel('已核实来源、批次、数量口径及有效期',{exact:true}).check();
    const nextStock=await receive('POST',stockPath,()=>correction.getByRole('button',{name:'确认保存资源',exact:true}).click());
    await card.getByText(/实际可用量：1200000 粒/).waitFor();
    assert.notEqual(nextStock.fact_id,inventory.fact_id);
    const afterStock=(await get(stockPath)).body.item;
    assert.equal(afterStock.current.intent.expected_fact_id,inventory.fact_id);
    assert.equal(afterStock.current.intent.resources[0].resource_id,ledger.current.intent.resources[0].resource_id);
    assert.deepEqual(afterStock.versions.map(v=>v.fact_id),[inventory.fact_id,nextStock.fact_id]);
    await reopen();
    const revisedView=await getView(),after=comparison(revisedView,firstWork.fact_id);
    assert.equal(revisedView.production_measures.length,firstView.production_measures.length);
    assert.equal(after.required_seeds,1000000);
    assert.equal(after.actual_available_seeds,1200000);
    assert.equal(after.actual_gap_seeds,0);
    assert.equal(after.actual_available_seeds-after.required_seeds,200000);
    assert.equal(after.inventory_evidence.version,'stock-v2');
    await measures.getByText(/实际缺口 0 粒/).waitFor();
    await measures.getByText(/资源版本核对：资源资料版本已变化/).waitFor();
    const original=measures.getByRole('article').filter({hasText:/资源版本核对：资源资料版本已变化/});
    await original.getByRole('button',{name:'按已确认库存调整原播种工作',exact:true}).click();
    const adjustment=original.getByRole('region',{name:'调整原播种工作',exact:true});
    const saveAdjustment=adjustment.getByRole('button',{name:'保存调整后的工作草案',exact:true});
    assert.equal(await saveAdjustment.isEnabled(),false);
    await adjustment.getByLabel('调整后开始日期',{exact:true}).fill('2040-04-17');
    await adjustment.getByLabel('调整后结束日期',{exact:true}).fill('2040-04-17');
    const nextWork=await receive('POST',measurePath,()=>saveAdjustment.click());
    await adjustment.waitFor({state:'hidden'});
    assert.deepEqual(nextWork.draft.production_measure,firstWork.draft.production_measure);
    assert.deepEqual(nextWork.draft.declared_work_window,{start_date:'2040-04-17',end_date:'2040-04-17'});
    assert.notEqual(nextWork.fact_id,firstWork.fact_id);
    assert.equal(nextWork.draft.resource_source_fact_id,nextStock.fact_id);
    assert.equal(nextWork.draft.program_fact_id,baseline.fact_id);
    assert.equal(nextWork.draft.action_authority,false);
    await plan.getByRole('button',{name:'刷新生产方案',exact:true}).click();
    await original.getByRole('button',{name:'记录经理反馈与后继措施',exact:true}).click();
    await original.getByLabel('后继生产措施',{exact:true}).selectOption(nextWork.fact_id);
    await original.getByLabel('反馈处理方式',{exact:true}).selectOption('REVISE');
    await original.getByLabel('修订或维持原因',{exact:true}).fill('TEST_ONLY verified inventory now covers seed need');
    await original.getByLabel('经理实际反馈',{exact:true}).fill('TEST_ONLY rescheduled planned sowing only; not executed');
    const feedbackPath=measurePath+'/'+firstWork.fact_id+'/feedback';
    const confirmed=await receive('POST',feedbackPath,()=>original.getByRole('button',{name:'保存反馈',exact:true}).click());
    assert.equal(confirmed.feedback.successor_work_fact_id,nextWork.fact_id);
    assert.equal(confirmed.feedback.resource_source_fact_id,nextStock.fact_id);
    assert.equal(confirmed.feedback.execution,'NOT_ESTABLISHED');
    await page.getByRole('button',{name:'退出登录',exact:true}).click();
    await page.getByRole('link',{name:'经理登录'}).waitFor();
    assert.equal(await status(feedbackPath),401);
    await login();
    page.on('request',readOnlyWatch);
    await reopen();
    const final=await getView(),callbacks=(await get(feedbackPath)).body.item;
    assert.deepEqual(callbacks.feedback,confirmed.feedback);
    assert.ok(final.production_measures.some(x=>x.fact_id===firstWork.fact_id&&x.resource_source_fact_id===inventory.fact_id));
    assert.ok(final.production_measures.some(x=>x.fact_id===nextWork.fact_id&&x.resource_source_fact_id===nextStock.fact_id));
    assert.deepEqual((await get(path+'/versions/'+saved.fact_id)).body.item,saved);
    assert.equal((await get(path)).body.item.fact_id,baseline.fact_id);
    assert.equal(await status(fields+'/'+joint.r2.firstField+'/programs/'+joint.r2.firstProgram),403);
    assert.deepEqual(writes,[]);
    page.off('request',readOnlyWatch);
    console.log('PASS PRODUCT_SECOND_CUSTOMER_STOCK_CHANGE_WORK_FEEDBACK_RELOGIN_TEST_ONLY',JSON.stringify({season_id:saved.payload.season_id,program_id:baseline.payload.program_id,original_program_version:saved.fact_id,program_version_before_inventory:baseline.fact_id,program_version_after_feedback:baseline.fact_id,stock_versions:[inventory.fact_id,nextStock.fact_id],demand:1000000,net_stock:[800000,1200000],gaps:[200000,0],work_versions:[firstWork.fact_id,nextWork.fact_id],feedback_id:confirmed.fact_id??confirmed.feedback.fact_id??null,first_work_creation:'NATIVE_DECLARED_TEST_FIXTURE',successor_work_creation:'BROWSER_CONFIRMATION',manager_feedback:'BROWSER_CONFIRMATION',program_revised_by_inventory:false,execution:'NOT_ESTABLISHED'}));

    // A single distinct scientific plan owns all new measure, inventory and revision writes below.
    // The older declared-work scenario above remains a separate negative/reference regression.
    const firstSowingName='TEST_ONLY first numerical sowing';
    await page.getByRole('button',{name:'已确定籽粒玉米 · 新建计划季',exact:true}).click();
    for(const [title,value] of [['计划名称',firstSowingName],['计划开始日期','2041-04-01'],['计划结束日期','2041-10-31'],['计划种植面积 ha','20'],['目标产量 t/ha','10']])await (await optionalPlanInput(page,title,{exact:true})).fill(value);
    const sowProgram=await receive('POST',root+'/programs',()=>page.getByRole('button',{name:'保存种植方案',exact:true}).click());
    assert.notEqual(sowProgram.payload.season_id,saved.payload.season_id);
    const sowPath=root+'/programs/'+sowProgram.payload.program_id,sowMeasures=sowPath+'/production-measures';
    const sowView=sowPath+'?view=production-plan&fact_id='+sowProgram.fact_id;
    assert.deepEqual((await get(sowView)).body.item.production_plan.production_measures,[]);
    await tab('资料',false);
    await intake.getByRole('button',{name:'种子资料',exact:true}).click();
    await seed.getByRole('button',{name:'录入资料',exact:true}).click();
    for(const [title,value] of [['品种正式名称','TEST_ONLY isolated maize'],['供应商','TEST_ONLY synthetic supplier'],['种子批次','TEST-ONLY-FIRST-2041'],['标签版本','TEST-ONLY-LABEL-2041'],['熟期体系','FAO'],['熟期值','220'],['资料来源或凭证名称','TEST_ONLY retained seed label'],['资料日期',day]])await seed.getByLabel(title,{exact:true}).fill(value);
    await seed.getByLabel('原始凭证（种子照片最大4 MiB）').setInputFiles({name:'test-only-seed-label.txt',mimeType:'text/plain',buffer:Buffer.from('TEST_ONLY original maize label; FAO 220; TEST-ONLY-FIRST-2041')});
    await seed.getByText('test-only-seed-label.txt',{exact:true}).waitFor();
    const originalSeed=await receive('POST',root+'/seasons/'+sowProgram.payload.season_id+'/production-inputs',()=>seed.getByRole('button',{name:'保存资料',exact:true}).click());
    await seed.getByText('已保存并回读确认',{exact:true}).waitFor();
    const reopenSowing=async()=>{
     await enterField();await tab('计划',false);
     await page.getByLabel('已有经营计划',{exact:true}).selectOption(sowProgram.payload.program_id);
    };
    // Use the exact batch from the first scientific measure's own season.
    const sowLot='TEST-ONLY-FIRST-2041',sowVariety='TEST_ONLY isolated maize',sowLabel='TEST-ONLY-LABEL-2041';
    const sowSnapshot={...snapshot,source_ref:'TEST_ONLY scientific-plan warehouse',version:'science-stock-v1',valid_until:'2041-10-31',lot_ref:sowLot,variety_name:sowVariety,label_version:sowLabel,quantity:1550000};
    const uploadSowSnapshot=async(panel,snap)=>{
     await panel.getByLabel('导入种子库存快照',{exact:true}).setInputFiles({name:snap.version+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(snap))});
     await panel.getByLabel('已核实来源、批次、数量口径及有效期',{exact:true}).check();
    };
    await farmGo('资源资产');
    await resources.getByRole('button',{name:'登记资源',exact:true}).click();
    await resources.getByLabel('资源类型',{exact:true}).selectOption('STOCK');
    await resources.getByText('补充资源资料（可选）',{exact:true}).click();
    await resources.getByLabel('库存商品类别',{exact:true}).selectOption('SEED');
    await resources.getByLabel('库存单位',{exact:true}).selectOption('count');
    await resources.getByLabel('计数依据',{exact:true}).selectOption('SEED');
    const sowStockName='TEST_ONLY scientific-plan seed stock';
    for(const [title,value] of [['资源名称',sowStockName],['资源具体说明','TEST_ONLY exact sowing batch'],['声明资源数量','1500000'],['批次号',sowLot],['品种名称',sowVariety],['作物代码（与生产季一致）','CORN'],['商品标签版本',sowLabel],['资源资料来源',sowSnapshot.source_ref],['资源资料日期',day]])await resources.getByLabel(title,{exact:true}).fill(value);
    await uploadSowSnapshot(resources,sowSnapshot);
    const sowStock=await receive('POST',stockPath,()=>resources.getByRole('button',{name:'确认保存资源',exact:true}).click());
    const sowStockCard=resources.getByRole('article').filter({hasText:sowStockName});
    await sowStockCard.getByText(/实际可用量：1500000 粒/).waitFor();
    await reopenSowing();
    const sowPanel=page.getByRole('region',{name:'耕种前准备计划',exact:true}), generate=sowPanel.getByRole('region',{name:'自动生成生产候选方案',exact:true});
    const captured=await receive('POST',root+'/decision-bases',()=>generate.getByRole('button',{name:/^(生成|更新)候选生产方案$/}).click());
    assert.equal(captured.basis.program_fact_id,sowProgram.fact_id);
    assert.equal(captured.basis.manager_production_evidence.selection.seasonal_fact_id,originalSeed.fact_id);
    const scientific=captured.basis.manager_production_science.result.candidates.find(x=>x.candidate_id==='SOWING_REFERENCE');
    assert.ok(scientific);
    assert.deepEqual([scientific.measure.kind,scientific.measure.area_ha,scientific.measure.seed_rate_seeds_per_ha,scientific.measure.depth_cm],['SOWING',20,87500,3.5]);
    assert.equal(captured.basis.manager_production_science.result.results.sowing.sowing_readiness,'WAIT_OR_CHECK');
    const candidate=generate.locator('article').filter({hasText:/播种密度 87,500/});
    await candidate.getByText(/计划用种 1,750,000 粒；深度 3\.5 cm/).waitFor();
    await candidate.getByRole('button',{name:'确认候选工作草案',exact:true}).click();
    const schedule=candidate.getByRole('region',{name:'经理工作安排',exact:true});
    await schedule.getByLabel('经理安排开始日期',{exact:true}).fill('2041-04-15');
    await schedule.getByLabel('经理安排结束日期',{exact:true}).fill('2041-04-15');
    const request=page.waitForRequest(r=>r.url()===origin+sowMeasures&&r.method()==='POST');
    const firstSowing=await receive('POST',sowMeasures,()=>schedule.getByRole('button',{name:'保存候选工作草案',exact:true}).click());
    const write=(await request).postDataJSON();
    assert.equal(write.production_measure,undefined);
    assert.equal(write.science_candidate_id,'SOWING_REFERENCE');
    assert.equal(firstSowing.draft.basis_fact_id,captured.fact_id);
    assert.equal(firstSowing.draft.program_fact_id,sowProgram.fact_id);
    assert.deepEqual(firstSowing.draft.production_measure,scientific.measure);
    assert.equal(firstSowing.draft.action_authority,false);
    assert.deepEqual(firstSowing.draft.declared_work_window,{start_date:'2041-04-15',end_date:'2041-04-15'});
    assert.equal(firstSowing.draft.resource_source_fact_id,sowStock.fact_id);
    const getSowPlan=async()=>{
     const response=await get(sowView);
     assert.equal(response.status,200,JSON.stringify(response.body));
     const row=response.body.item,view=row.production_plan;
     assert.deepEqual([row.fact_id,row.payload.field_id,row.payload.program_id,row.payload.season_id],[sowProgram.fact_id,field,sowProgram.payload.program_id,sowProgram.payload.season_id]);
     assert.equal(view.action_authority,false);
     return view;
    };
    const sowFirst=await getSowPlan(),sowBefore=comparison(sowFirst,firstSowing.fact_id);
    assert.equal(sowFirst.production_measures.length,1);
    assert.deepEqual([sowBefore.seasonal_fact_id,sowBefore.required_seeds,sowBefore.actual_available_seeds,sowBefore.actual_gap_seeds,sowBefore.inventory_evidence.version],[originalSeed.fact_id,1750000,1500000,250000,'science-stock-v1']);
    const sowWorks=sowPanel.getByRole('region',{name:'已保存生产措施与反馈',exact:true});
    await sowWorks.getByText(/实际缺口 250000 粒/).waitFor();
    await farmGo('资源资产');
    await sowStockCard.getByRole('button',{name:'更正资源',exact:true}).click();
    const sowCorrection=resources.getByRole('region',{name:'更正资源声明',exact:true});
    await sowCorrection.getByText('补充资源资料（可选）',{exact:true}).click();
    await sowCorrection.getByLabel('本次资源更正原因',{exact:true}).fill('TEST_ONLY current exact-batch warehouse balance');
    await sowCorrection.getByLabel('声明资源数量',{exact:true}).fill('1800000');
    await uploadSowSnapshot(sowCorrection,{...sowSnapshot,version:'science-stock-v2',quantity:1850000});
    const sowStockNext=await receive('POST',stockPath,()=>sowCorrection.getByRole('button',{name:'确认保存资源',exact:true}).click());
    await sowStockCard.getByText(/实际可用量：1800000 粒/).waitFor();
    assert.notEqual(sowStockNext.fact_id,sowStock.fact_id);
    const sowLedger=(await get(stockPath)).body.item;
    assert.equal(sowLedger.current.intent.expected_fact_id,sowStock.fact_id);
    assert.ok(sowLedger.versions.some(v=>v.fact_id===sowStock.fact_id));
    await reopenSowing();
    const sowCompared=await getSowPlan(),sowAfter=comparison(sowCompared,firstSowing.fact_id);
    assert.deepEqual(sowCompared.production_measures.map(w=>w.fact_id),[firstSowing.fact_id]);
    assert.deepEqual([sowAfter.seasonal_fact_id,sowAfter.resource_id,sowAfter.required_seeds,sowAfter.actual_available_seeds,sowAfter.actual_gap_seeds,sowAfter.inventory_evidence.version],[originalSeed.fact_id,sowBefore.resource_id,1750000,1800000,0,'science-stock-v2']);
    await sowWorks.getByText(/实际缺口 0 粒/).waitFor();
    const sowOriginal=sowWorks.getByRole('article').filter({hasText:/资源版本核对：资源资料版本已变化/});
    await sowOriginal.getByRole('button',{name:'按当前资源创建后继工作草案',exact:true}).click();
    await schedule.getByLabel('经理安排开始日期',{exact:true}).fill('2041-04-17');
    await schedule.getByLabel('经理安排结束日期',{exact:true}).fill('2041-04-17');
    const nextRequest=page.waitForRequest(r=>r.url()===origin+sowMeasures&&r.method()==='POST');
    const sowNext=await receive('POST',sowMeasures,()=>schedule.getByRole('button',{name:'保存候选工作草案',exact:true}).click());
    const nextWrite=(await nextRequest).postDataJSON();
    assert.equal(nextWrite.production_measure,undefined);
    assert.equal(nextWrite.science_candidate_id,'SOWING_REFERENCE');
    assert.notEqual(sowNext.fact_id,firstSowing.fact_id);
    assert.equal(sowNext.draft.basis_fact_id,captured.fact_id);
    assert.equal(sowNext.draft.program_fact_id,sowProgram.fact_id);
    assert.equal(sowNext.draft.resource_source_fact_id,sowStockNext.fact_id);
    assert.deepEqual(sowNext.draft.production_measure,scientific.measure);
    assert.deepEqual(sowNext.draft.declared_work_window,{start_date:'2041-04-17',end_date:'2041-04-17'});
    assert.equal(sowNext.draft.action_authority,false);
    await sowPanel.getByRole('button',{name:'刷新生产方案',exact:true}).click();
    await sowOriginal.getByRole('button',{name:'记录经理反馈与后继措施',exact:true}).click();
    await sowOriginal.getByLabel('后继生产措施',{exact:true}).selectOption(sowNext.fact_id);
    await sowOriginal.getByLabel('反馈处理方式',{exact:true}).selectOption('REVISE');
    await sowOriginal.getByLabel('修订或维持原因',{exact:true}).fill('TEST_ONLY confirmed inventory now covers the same scientific requirement');
    await sowOriginal.getByLabel('经理实际反馈',{exact:true}).fill('TEST_ONLY planned date revised; no sowing executed');
    const sowFeedbackPath=sowMeasures+'/'+firstSowing.fact_id+'/feedback';
    const sowFeedback=await receive('POST',sowFeedbackPath,()=>sowOriginal.getByRole('button',{name:'保存反馈',exact:true}).click());
    assert.equal(sowFeedback.feedback.successor_work_fact_id,sowNext.fact_id);
    assert.equal(sowFeedback.feedback.resource_source_fact_id,sowStockNext.fact_id);
    assert.equal(sowFeedback.feedback.execution,'NOT_ESTABLISHED');
    await page.getByRole('button',{name:'退出登录',exact:true}).click();
    await page.getByRole('link',{name:'经理登录'}).waitFor();
    assert.equal(await status(sowFeedbackPath),401);
    await login();
    page.on('request',readOnlyWatch);
    await reopenSowing();
    const persisted=await getSowPlan(),oldWork=persisted.production_measures.find(w=>w.fact_id===firstSowing.fact_id),newWork=persisted.production_measures.find(w=>w.fact_id===sowNext.fact_id);
    assert.equal(persisted.production_measures.length,2);
    for(const [w,stockId,dd] of [[oldWork,sowStock.fact_id,'2041-04-15'],[newWork,sowStockNext.fact_id,'2041-04-17']]){
     assert.equal(w.program_fact_id,sowProgram.fact_id);
     assert.equal(w.basis_fact_id,captured.fact_id);
     assert.equal(w.resource_source_fact_id,stockId);
     assert.deepEqual(w.measure,scientific.measure);
     assert.deepEqual(w.window,{start_date:dd,end_date:dd});
     assert.equal(w.action_authority,false);
     assert.equal(w.actual_result,null);
    }
    assert.deepEqual((await get(sowFeedbackPath)).body.item.feedback,sowFeedback.feedback);
    assert.equal(await status(fields+'/'+joint.r2.firstField+'/programs/'+joint.r2.firstProgram),403);
    assert.deepEqual(writes,[]);
    page.off('request',readOnlyWatch);
    console.log('PASS PRODUCT_SCIENTIFIC_SOWING_STOCK_FEEDBACK_SAME_PLAN_BROWSER_TEST_ONLY',JSON.stringify({field_id:field,program_id:sowProgram.payload.program_id,program_fact_id:sowProgram.fact_id,season_id:sowProgram.payload.season_id,seed_label_fact_id:originalSeed.fact_id,basis_fact_id:captured.fact_id,work_versions:[firstSowing.fact_id,sowNext.fact_id],stock_versions:[sowStock.fact_id,sowStockNext.fact_id],feedback_id:sowFeedback.fact_id??sowFeedback.feedback.fact_id??null,measure:scientific.measure,seed_requirement:1750000,net_stock:[1500000,1800000],gaps:[250000,0],dates:['2041-04-15','2041-04-17'],scientific_window:'NOT_ESTABLISHED',first_work_and_revision:'MANAGER_UI',relogin_readback:true,action_authority:false}));
    // Keep the existing #3905 matrix above independent. On that same plan,
    // correct a genuine scientific input through the Manager UI; a new Basis
    // must compare demand before a third work or any replacement is saved.
    await tab('资料',false);
    await intake.getByRole('button',{name:'种子资料',exact:true}).click();
    await seed.getByRole('button',{name:'更正资料',exact:true}).click();
    await seed.getByLabel('熟期值',{exact:true}).fill('180');
    await seed.getByLabel('本次更正原因',{exact:true}).fill('TEST_ONLY corrected maturity transcription; same seed lot');
    await seed.getByLabel('原始凭证（种子照片最大4 MiB）').setInputFiles({name:'test-only-seed-label-corrected.txt',mimeType:'text/plain',buffer:Buffer.from('TEST_ONLY corrected maize label; FAO 180; TEST-ONLY-FIRST-2041')});
    await seed.getByText('test-only-seed-label-corrected.txt',{exact:true}).waitFor();
    const correctedSeed=await receive('POST',root+'/seasons/'+sowProgram.payload.season_id+'/production-inputs',()=>seed.getByRole('button',{name:'保存资料',exact:true}).click());
    assert.notEqual(correctedSeed.fact_id,originalSeed.fact_id);
    await seed.getByText('已保存并回读确认',{exact:true}).waitFor();
    await tab('计划',false);
    await page.getByLabel('已有经营计划',{exact:true}).selectOption(sowProgram.payload.program_id);
    const correctedBasis=await receive('POST',root+'/decision-bases',()=>generate.getByRole('button',{name:/^(生成|更新)候选生产方案$/}).click());
    assert.notEqual(correctedBasis.fact_id,captured.fact_id);
    const newScientific=correctedBasis.basis.manager_production_science.result.candidates.find(x=>x.candidate_id==='SOWING_REFERENCE');
    assert.equal(newScientific.measure.seed_rate_seeds_per_ha,92500);
    const updatedSowingStockLabel=sowWorks.getByText(/新候选按原工作日期 2041-04-17/);
    await updatedSowingStockLabel.waitFor();
    assert.match(await updatedSowingStockLabel.innerText(),/需求 1,850,000 粒；实际可用 1,800,000 粒；实际缺口 50,000 粒/);
    const preSave=await getSowPlan(),priorWork=preSave.production_measures.find(w=>w.fact_id===sowNext.fact_id);
    assert.equal(preSave.production_measures.length,2);
    assert.equal(priorWork.basis_fact_id,captured.fact_id);
    assert.deepEqual(priorWork.measure,scientific.measure);
    const candidateComparison=priorWork.current_sowing_candidate_comparison;
    assert.equal(candidateComparison.basis_fact_id,correctedBasis.fact_id);
    assert.equal(candidateComparison.resource_source_fact_id,sowStockNext.fact_id);
    assert.equal(candidateComparison.seed_comparison.seasonal_fact_id,correctedSeed.fact_id);
    assert.deepEqual([candidateComparison.seed_comparison.required_seeds,candidateComparison.seed_comparison.actual_available_seeds,candidateComparison.seed_comparison.actual_gap_seeds],[1850000,1800000,50000]);
    assert.equal(candidateComparison.action_authority,false);
    console.log('PASS PRODUCT_CURRENT_SOWING_CANDIDATE_EXACT_STOCK_PRE_SAVE_BROWSER_TEST_ONLY',JSON.stringify({program_fact_id:sowProgram.fact_id,original_basis_fact_id:captured.fact_id,current_basis_fact_id:correctedBasis.fact_id,stock_fact_id:sowStockNext.fact_id,work_versions:preSave.production_measures.map(w=>w.fact_id),comparison_window:candidateComparison.window,required_seeds:1850000,net_stock:1800000,gap_seeds:50000,action_authority:false}));
    // Same 2041 exact scientific sowing plan; explicit human declaration, no preseed.
    const fertName='TEST_ONLY browser fertilizer inventory',fertLabel='TEST_ONLY browser exact fertilizer',
     fertLot='TEST-ONLY-FERT-BATCH-2041',fertLabelVersion='TEST-ONLY-FERT-LABEL-2041',fertDay='2041-04-12',laterFertDay='2041-04-14',fertPerson='TEST_ONLY fertilizer operator';
    const fertWorks=sowWorks,manual=sowPanel.getByRole('region',{name:'声明底肥工作'});
    const saveFert=async(date)=>{
     await manual.getByRole('button',{name:'登记声明底肥工作',exact:true}).click();
     for(const [title,value] of [['底肥商品标签',fertLabel],['经理声明用量 kg/ha','25'],['底肥工作日期',date],['底肥负责人（可选）',fertPerson]])await manual.getByLabel(title,{exact:true}).fill(value);
     const result=await receive('POST',sowMeasures,()=>manual.getByRole('button',{name:'保存声明底肥草案',exact:true}).click());
     await manual.getByRole('button',{name:'保存声明底肥草案',exact:true}).waitFor({state:'hidden'});
     return result;
    };
    const fertOriginal=await saveFert(fertDay);
    assert.equal(fertOriginal.draft.program_fact_id,sowProgram.fact_id);
    assert.equal(fertOriginal.draft.basis_fact_id,correctedBasis.fact_id);
    assert.equal(fertOriginal.draft.production_source_binding,undefined);
    assert.equal(fertOriginal.draft.action_authority,false);
    assert.equal(fertOriginal.draft.production_measure_summary.declared_quantity,500);
    const fertCard=fertWorks.locator('article').filter({hasText:'2041-04-12'}).filter({hasText:'基肥方案'});
    await farmGo('资源资产');
    await resources.getByRole('button',{name:'登记资源',exact:true}).click();
    await resources.getByLabel('资源类型',{exact:true}).selectOption('PERSONNEL');
    await resources.getByText('补充资源资料（可选）',{exact:true}).click();
    for(const [title,value] of [['资源名称',fertPerson],['资源资料来源','TEST_ONLY staff roster'],['资源资料日期',day],['已有承诺开始时间','2041-04-12T08:00'],['已有承诺结束时间','2041-04-12T11:00'],['已有承诺资料来源','TEST_ONLY existing work']])await resources.getByLabel(title,{exact:true}).fill(value);
    const personnelAsset=await receive('POST',stockPath,()=>resources.getByRole('button',{name:'确认保存资源',exact:true}).click());
    await resources.getByText('资源登记已保存并回读确认',{exact:true}).waitFor();
    await resources.getByRole('button',{name:'登记资源',exact:true}).click();
    await resources.getByLabel('资源类型',{exact:true}).selectOption('STOCK');
    await resources.getByText('补充资源资料（可选）',{exact:true}).click();
    await resources.getByLabel('库存商品类别',{exact:true}).selectOption('FERTILIZER');
    await resources.getByLabel('库存单位',{exact:true}).selectOption('kg');
    const fertExport={source_ref:'TEST_ONLY manager fertilizer export',version:'fert-browser-v1',as_of:day,valid_until:'2041-10-31',
     lot_ref:fertLot,product_label:fertLabel,label_version:fertLabelVersion,basis:'ON_HAND',unit:'kg',
     quantity:350,reserved:40,consumed:20,unavailable:10};
    for(const [title,value] of [['资源名称',fertName],['资源具体说明',fertLabel],['声明资源数量','450'],['批次号',fertLot],
     ['商品标签版本',fertLabelVersion]])await resources.getByLabel(title,{exact:true}).fill(value);
    await resources.getByLabel('导入肥料库存快照',{exact:true}).setInputFiles({name:'fertilizer-browser-v1.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fertExport))});
    const fertConfirmation=resources.getByLabel('已核实肥料快照来源、批次、数量口径及有效期',{exact:true});
    await fertConfirmation.waitFor();
    await resources.getByRole('button',{name:'采用表中已有批次资料',exact:true}).click();
    assert.equal(await resources.getByLabel('资源资料来源',{exact:true}).inputValue(),fertExport.source_ref);
    assert.equal(await resources.getByLabel('资源资料日期',{exact:true}).inputValue(),day);
    assert.equal(await fertConfirmation.isChecked(),false);
    await fertConfirmation.check();
    // A normal CSV stock export reuses the exact original manager confirmation and save path.
    const csvHeader='来源,版本,盘点日,有效截止日,批次,商品,标签版本,数量口径,单位,在库量,未释放预留,已消耗,其他不可用';
    const csvRow=Object.values(fertExport).map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',');
    await resources.getByLabel('导入肥料库存快照',{exact:true}).setInputFiles({name:'fertilizer-browser-v1.csv',mimeType:'text/csv',buffer:Buffer.from('\uFEFF'+csvHeader+'\r\n'+csvRow+'\r\n')});
    await fertConfirmation.waitFor();
    assert.equal(await fertConfirmation.isChecked(),false);
    await fertConfirmation.check();
    const fertAsset=await receive('POST',stockPath,()=>resources.getByRole('button',{name:'确认保存资源',exact:true}).click());
    await resources.getByText('资源登记已保存并回读确认',{exact:true}).waitFor();
    const fertAssetCard=resources.getByRole('article').filter({hasText:fertName});
    await fertAssetCard.getByText(/实际可用量：300 kg（经理确认的库存快照）/).waitFor();
    await reopenSowing();
    const fertComparisonText=/肥料库存比较：.*需求 500 kg；申报库存 450 kg.*实际可用量：300 kg；实际差额：200 kg/;
    await fertCard.getByText(fertComparisonText).waitFor();
    const fertRead=async()=>{
     const v=await getSowPlan(),w=v.production_measures.find(x=>x.fact_id===fertOriginal.fact_id);
     assert.equal(w.program_fact_id,sowProgram.fact_id);assert.equal(w.basis_fact_id,correctedBasis.fact_id);
     assert.equal(w.resource_comparison.source_fact_id,fertAsset.fact_id);
     assert.equal(w.actual_result,null);assert.equal(w.action_authority,false);
     const k=w.resource_comparison.stock_comparison;
     assert.deepEqual([k.required_kg,k.declared_count_kg,k.actual_available_kg,k.actual_gap_kg],[500,450,300,200]);
     assert.equal(k.availability_status,'MANAGER_CONFIRMED_EXPORT');
     assert.equal(k.inventory_evidence.version,fertExport.version);
     return w;
    };
    const fertBefore=await fertRead();
    assert.equal(fertBefore.resource_comparison.personnel_equipment_candidates.find(x=>x.name===fertPerson).window_status,'DECLARED_COMMITMENT_OVERLAP');
    await fertCard.getByText(/已声明时间冲突/).waitFor();
    const fertNext=await saveFert(laterFertDay);
    await fertCard.getByRole('button',{name:'记录经理反馈与后继措施',exact:true}).click();
    await fertCard.getByLabel('后继生产措施',{exact:true}).selectOption(fertNext.fact_id);
    await fertCard.getByLabel('反馈处理方式',{exact:true}).selectOption('REVISE');
    const fertReason='TEST_ONLY 移到不重叠日期，仍缺 200 kg';
    await fertCard.getByLabel('修订或维持原因',{exact:true}).fill(fertReason);
    await fertCard.getByLabel('经理实际反馈',{exact:true}).fill('TEST_ONLY 未作业，库存缺口仍存在');
    const fertFeedback=await receive('POST',sowMeasures+'/'+fertOriginal.fact_id+'/feedback',()=>fertCard.getByRole('button',{name:'保存反馈',exact:true}).click());
    assert.equal(fertFeedback.feedback.successor_work_fact_id,fertNext.fact_id);
    await fertCard.getByText(/经理修订：TEST_ONLY 移到不重叠日期/).waitFor();
    const fertBeforeLogout=await fertRead();
    await page.getByRole('button',{name:'退出登录',exact:true}).click();
    await page.getByRole('link',{name:'经理登录'}).waitFor();
    assert.equal(await status(stockPath),401);
    await login();
    const fertWrites=[];const fertReadOnly=r=>{if(r.url().startsWith(origin+'/api/v1/manager/')&&r.method()!=='GET')fertWrites.push(r.url());};
    page.on('request',fertReadOnly);
    try{
     await farmGo('资源资产');
     await fertAssetCard.getByText(/实际可用量：300 kg（经理确认的库存快照）/).waitFor();
     const readAsset=await get(stockPath);assert.equal(readAsset.status,200);assert.equal(readAsset.body.item.current.fact_id,fertAsset.fact_id);
     const exactStock=readAsset.body.item.current.intent.resources.find(r=>r.name===fertName);
     assert.deepEqual(exactStock.fertilizer_balance,{...fertExport,confirmed:true});
     await reopenSowing();
     await fertCard.getByText(fertComparisonText).waitFor();
     assert.deepEqual(await fertRead(),fertBeforeLogout);
     const unified=await getSowPlan(),newFert=unified.production_measures.find(x=>x.fact_id===fertNext.fact_id);
     assert.equal(unified.production_measures.length,4);
     assert.ok(unified.production_measures.some(x=>x.fact_id===firstSowing.fact_id));
     assert.ok(unified.production_measures.some(x=>x.fact_id===sowNext.fact_id));
     assert.equal(newFert.resource_comparison.stock_comparison.actual_gap_kg,200);
     assert.deepEqual(newFert.resource_comparison.personnel_equipment_candidates.find(x=>x.name===fertPerson).declared_commitment_overlaps,[]);
     assert.equal((await fertRead()).feedback.reason,fertReason);
     assert.equal(await status(fields+'/'+joint.r2.firstField+'/programs/'+joint.r2.firstProgram),403);
     assert.deepEqual(fertWrites,[]);
    }finally{page.off('request',fertReadOnly);}
    console.log('PASS PRODUCT_SCIENCE_SOWING_AND_DECLARED_FERTILIZER_CONFLICT_REVISION_SAME_PLAN_TEST_ONLY',JSON.stringify({program_fact_id:sowProgram.fact_id,basis_fact_id:correctedBasis.fact_id,work_fact_id:fertOriginal.fact_id,resource_fact_id:fertAsset.fact_id,requirement_kg:500,declared_stock_kg:450,net_available_kg:300,gap_kg:200,work_setup:'MANAGER_UI_DECLARATION_NOT_RECOMMENDATION',intake:'MANAGER_UI',relogin_readback:true,action_authority:false}));
    return {season:saved.payload.season_id,version:saved.fact_id,baseline:baseline.fact_id,stock:inventory.fact_id,nextStock:nextStock.fact_id,firstSowingProgram:sowProgram.payload.program_id,sowStocks:[sowStock.fact_id,sowStockNext.fact_id],fertilizerAsset:fertAsset.fact_id,personnelAsset:personnelAsset.fact_id};
   }
   await begin();
   const farmNav=page.getByRole('navigation',{name:'农场导航'}),fieldNav=page.getByRole('navigation',{name:'田块工作区导航'});
   assert.equal(await fieldNav.locator('[data-product-entry]').count(),5);assert.equal(await fieldNav.locator('.gxFieldSubpages button').count(),12);
   await farmGo('农场总览');
   assert.equal(await farmNav.getByRole('button').count(),4);
   await page.getByRole('region',{name:'农场总览'}).waitFor();
   await page.getByRole('region',{name:'田块目录'}).waitFor();await page.getByText(/块已显示/).waitFor();
   await farmGo('田块');await enterField();
   assert.equal(await farmNav.isVisible(),false);
   await fieldNav.getByRole('button',{name:'总览',exact:true}).click();assert.equal(await page.getByRole('button',{name:'已确定玉米 · 新建计划季',exact:true}).isVisible(),false);
   if(joint.r2.firstMap){
    // Mock public tile transport only; Leaflet, native PUT and PG readback remain actual.
    const tilePattern='https://tile.openstreetmap.org/**';
    const tile=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=','base64');
    const provideTile=route=>route.fulfill({status:200,contentType:'image/png',body:tile});
    await page.route(tilePattern,provideTile);
    await page.getByRole('button',{name:'登记田块边界',exact:true}).click();
    const archive=page.getByRole('region',{name:'田块档案',exact:true}),first=archive.getByRole('region',{name:'首次地图登记',exact:true});
    await first.getByRole('button',{name:'打开地图并绘制边界',exact:true}).click();
    await first.getByText('请放大至田块附近后绘制。',{exact:true}).waitFor();
    const searchUrl='https://photon.komoot.io/api/**',imageryUrl='https://tiles.maps.eox.at/**';
    let searchCalls=0;const placeFixture=route=>{searchCalls++;assert.equal(new URL(route.request().url()).searchParams.get('q'),'Fixture public place');return route.fulfill({status:200,headers:{'access-control-allow-origin':'*'},json:{type:'FeatureCollection',features:[{type:'Feature',geometry:{type:'Point',coordinates:[-75.495,39.005]},properties:{name:'Fixture public place'}}]}});};
    await page.route(searchUrl,placeFixture);await page.route(imageryUrl,provideTile);
    try{
     await first.getByLabel('公开地址或地名',{exact:true}).fill('Fixture public place');assert.equal(searchCalls,0);
     await first.getByRole('button',{name:'搜索地点',exact:true}).click();await first.getByRole('button',{name:'Fixture public place',exact:true}).click();assert.equal(searchCalls,1);
     await first.getByRole('button',{name:'全球历史卫星图（2016）',exact:true}).click();await first.getByText('2016 年历史影像仅供定位参考，切换普通地图或适用航拍后绘制。',{exact:true}).waitFor();
     const historic=first.getByLabel('首次田块绘制地图',{exact:true});await historic.click({position:{x:120,y:120}});await first.getByText(/已绘制 0 个顶点/).waitFor();
     await first.getByRole('button',{name:'普通地图',exact:true}).click();await first.getByText('底图已加载，点击田块边缘绘制，拖动顶点可调整。',{exact:true}).waitFor();
     console.log('PASS PRODUCT_PUBLIC_PLACE_SEARCH_HISTORICAL_BASEMAP_NO_BOUNDARY_WRITE_TEST_ONLY');
     const naipUrl='https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?**';
     let naipCalls=0;const naipFixture=route=>{const u=new URL(route.request().url());assert.equal(u.searchParams.get('bboxSR'),'3857');assert.equal(u.searchParams.get('imageSR'),'3857');assert.equal(u.searchParams.get('size'),'256,256');assert.equal(u.searchParams.get('f'),'image');const b=u.searchParams.get('bbox').split(',').map(Number);assert.equal(b.length,4);assert.ok(b.every(Number.isFinite)&&b[0]<b[2]&&b[1]<b[3]);naipCalls++;return provideTile(route);};
     await page.route(naipUrl,naipFixture);
     try{await first.getByRole('button',{name:'美国高清航拍（NAIP）',exact:true}).click();await first.getByText('底图已加载，点击田块边缘绘制，拖动顶点可调整。',{exact:true}).waitFor();assert.ok(naipCalls>0);await first.getByRole('button',{name:'普通地图',exact:true}).click();await first.getByText('底图已加载，点击田块边缘绘制，拖动顶点可调整。',{exact:true}).waitFor();}finally{await page.unroute(naipUrl,naipFixture);}
     console.log('PASS PRODUCT_NAIP_FIXED_MERCATOR_REGIONAL_LAYER_TEST_ONLY');
    }finally{await page.unroute(searchUrl,placeFixture);await page.unroute(imageryUrl,provideTile);}
    await first.getByText('按坐标定位（可选）',{exact:true}).click();await first.getByLabel('地图定位纬度',{exact:true}).fill('39.005');await first.getByLabel('地图定位经度',{exact:true}).fill('-75.495');
    await first.getByRole('button',{name:'定位地图',exact:true}).click();
    await first.getByText('底图已加载，点击田块边缘绘制，拖动顶点可调整。',{exact:true}).waitFor();
    const map=first.getByLabel('首次田块绘制地图',{exact:true});await map.scrollIntoViewIfNeeded();
    const size=await map.boundingBox();assert.ok(size&&size.width>200&&size.height>200);
    let writes=0;const watch=r=>{if(r.url()===origin+root&&r.method()==='PUT')writes++;};page.on('request',watch);
    for(const [x,y] of [[.30,.30],[.65,.30],[.65,.65],[.30,.65]])await map.click({position:{x:Math.floor(size.width*x),y:Math.floor(size.height*y)}});
    await first.getByText(/已绘制 4 个顶点/).waitFor();await first.getByRole('button',{name:'撤销顶点',exact:true}).click();await first.getByText(/已绘制 3 个顶点/).waitFor();
    await map.click({position:{x:Math.floor(size.width*.30),y:Math.floor(size.height*.65)}});await first.getByText(/已绘制 4 个顶点/).waitFor();
    await first.getByRole('button',{name:'完成绘制并预览',exact:true}).click();await archive.getByRole('region',{name:'待确认边界预览'}).waitFor();assert.equal(writes,0);
    const firstWeatherRead=page.waitForRequest(r=>r.url()===origin+root+'/weather-context'&&r.method()==='GET');
    await archive.getByRole('button',{name:'确认保存边界',exact:true}).click();await archive.getByText(/边界已保存并完成原生回读/).waitFor();assert.equal(writes,1);
    await fieldNav.getByRole('button',{name:'田块监测',exact:true}).click();await firstWeatherRead; // Existing authorized weather read begins after saved geometry, without another manager action.
    await page.getByRole('region',{name:'田块天气预报',exact:true}).waitFor();
    assert.equal(writes,1);
    const saved=await page.evaluate(p=>fetch(p).then(r=>r.json()),root+'/geometry');assert.equal(saved.geometry.type,'Polygon');assert.equal(saved.geometry.coordinates[0].length,5);assert.ok(saved.derived_boundary_area?.area_ha>0);
    await farmGo('田块');await enterField();await fieldNav.getByRole('button',{name:'田块档案',exact:true}).click();await page.getByRole('region',{name:'已登记边界预览'}).waitFor();
    const reread=await page.evaluate(p=>fetch(p).then(r=>r.json()),root+'/geometry');assert.deepEqual(reread.geometry,saved.geometry);assert.equal(reread.field_updated_ts_ms,saved.field_updated_ts_ms);assert.equal(writes,1);
    const savedMap=page.getByRole('region',{name:'已登记边界预览'});
    await savedMap.locator('[data-basemap-status="ready"]').waitFor();
    await savedMap.getByLabel('交互田块地图',{exact:true}).waitFor();
    await savedMap.getByRole('button',{name:'定位田块',exact:true}).click();
    await savedMap.getByRole('button',{name:'仅显示田块边界',exact:true}).click();
    assert.equal(await savedMap.getByLabel('交互田块地图',{exact:true}).count(),0);assert.equal(writes,1);page.off('request',watch);
    console.log('PASS PRODUCT_FIRST_FIELD_MAP_DRAW_NATIVE_SAVE_REOPEN_TEST_ONLY');
    await page.unroute(tilePattern,provideTile);
    // Restore the original precise synthetic fixture for all existing downstream tests.
    await joint.r2.firstMap.restoreOriginal();await page.getByRole('button',{name:'重新读取田块档案',exact:true}).click();await tab('总览',false);
   }
   if(joint.r2.weather){
    await tab('田块监测',false);const weather=page.getByRole('region',{name:'田块天气预报',exact:true}),url=origin+root+'/weather-context';
    await weather.getByText(/来源：Open-Meteo/).waitFor();
    await weather.getByText('12.0 °C',{exact:true}).waitFor();
    await weather.getByText(/逐小时预报（UTC，剩余 24 点）/).click();
    await weather.getByRole('cell',{name:'0.25',exact:true}).first().waitFor();
    joint.r2.weather.revoke();
    const revoked=page.waitForResponse(r=>r.url()===url&&r.request().method()==='GET');
    await weather.getByRole('button',{name:'刷新天气资料',exact:true}).click();
    assert.equal((await (await revoked).json()).status,'UNAVAILABLE');
    await weather.getByText('当前田块天气来源未授权、未配置、过期或暂不可用。',{exact:true}).waitFor();
    assert.equal(await weather.getByText('12.0 °C',{exact:true}).count(),0);
    joint.r2.weather.restore();
    await weather.getByRole('button',{name:'刷新天气资料',exact:true}).click();
    await weather.getByText(/来源：Open-Meteo/).waitFor();
    for(const [reason,message,fault] of [["WEATHER_BOUNDARY_CHANGED","田块边界已变化，请重新打开田块。","FIELD_WEATHER_BOUNDARY_CHANGED"],["WEATHER_WINDOW_EXPIRED","预报或来源授权已失效，请刷新天气资料。","FIELD_WEATHER_REFRESH_WINDOW_CHANGED"],["WEATHER_SERVICE_TEMPORARILY_UNAVAILABLE","天气服务暂不可用，请稍后刷新。","FIELD_WEATHER_PROVIDER_UNAVAILABLE"],["WEATHER_DATA_INCOMPLETE","天气资料不完整，请稍后刷新。","FIELD_WEATHER_WINDOW_INCOMPLETE"]]){
     joint.r2.weather.fault(fault);
     try{
      const response=page.waitForResponse(r=>r.url()===url&&r.request().method()==='GET');
      await weather.getByRole('button',{name:'刷新天气资料',exact:true}).click();
      const data=await (await response).json();
      assert.equal(data.reason_code,reason);assert.equal(data.weather,undefined);
      await weather.getByText(message,{exact:true}).waitFor();
      assert.equal(await weather.getByText('12.0 °C',{exact:true}).count(),0);
     }finally{joint.r2.weather.restore();}
     await weather.getByRole('button',{name:'刷新天气资料',exact:true}).click();
     await weather.getByText('12.0 °C',{exact:true}).waitFor();
    }
    console.log('PASS P0_WEATHER_PUBLIC_REASON_CLEAR_RESTORE');
    console.log('PASS PRODUCT_NO_SEASON_FIELD_WEATHER_NATIVE_READ_AND_SOURCE_REVOKE_TEST_ONLY');
   }
   if(joint.r2.passiveWork){
    const passivePath=root+'/work-records',work=page.getByRole('region',{name:'田块独立日常工作',exact:true});
    await tab('工作',false);await work.getByText('当前无日常工作读取权限。',{exact:true}).waitFor();
    assert.equal(await work.getByRole('button',{name:'登记日常工作',exact:true}).count(),0);
    joint.r2.passiveWork.enable();
    try{
     assert.equal(await joint.r2.passiveWork.noSeason(),true);
     await work.getByRole('button',{name:'刷新日常工作',exact:true}).click();
     await work.getByText('授权范围内尚无日常工作记录',{exact:true}).waitFor();
     await work.getByRole('button',{name:'登记日常工作',exact:true}).click();
     await work.getByLabel('工作名称',{exact:true}).fill('TEST_ONLY ordinary field inspection');
     await work.getByLabel('日常工作计划日期',{exact:true}).fill('2026-01-02');
     await work.getByLabel('日常工作负责人',{exact:true}).fill('fixture manager');
     const first=await receive('POST',passivePath,()=>work.getByRole('button',{name:'确认保存日常工作',exact:true}).click());
     assert.ok(first.fact_id);
     const row=work.locator('article').filter({hasText:'TEST_ONLY ordinary field inspection'});await row.getByText('巡田检查 · 待完成 · 计划日期 2026-01-02 · 负责人 fixture manager',{exact:true}).waitFor();
     await row.getByRole('button',{name:'更新工作记录',exact:true}).click();
     await work.getByLabel('工作状态',{exact:true}).selectOption('COMPLETED');
     await work.getByLabel('日常工作完成日期',{exact:true}).fill('2026-01-02');
     await work.getByLabel('日常工作结果',{exact:true}).fill('TEST_ONLY manager declared observation');
     await work.getByLabel('日常工作更新原因',{exact:true}).fill('actual observation recorded');
     const next=await receive('POST',passivePath,()=>work.getByRole('button',{name:'确认保存日常工作',exact:true}).click());
     assert.notEqual(next.fact_id,first.fact_id);
     await row.getByText('巡田检查 · 已记录完成 · 计划日期 2026-01-02 · 负责人 fixture manager',{exact:true}).waitFor();await row.getByText('经理记录完成：2026-01-02 · TEST_ONLY manager declared observation',{exact:true}).waitFor();
     await row.getByText('历史版本',{exact:true}).click();await row.locator('details').getByText(/ · 待完成 · 首次登记$/).waitFor();await row.locator('details').getByText(/ · 已记录完成 · actual observation recorded · TEST_ONLY manager declared observation · 实际完成 2026-01-02$/).waitFor();
     assert.equal(await joint.r2.passiveWork.noSeason(),true);
     await tab('总览',false);const summary=page.getByRole('region',{name:'田块独立日常工作摘要',exact:true});await summary.getByText('TEST_ONLY ordinary field inspection',{exact:true}).waitFor();
     await tab('工作',false);
    }finally{joint.r2.passiveWork.revoke();}
    await work.getByRole('button',{name:'刷新日常工作',exact:true}).click();await work.getByText('当前无日常工作读取权限。',{exact:true}).waitFor();assert.equal(await work.locator('article').count(),0);
    await tab('总览',false);
    console.log('PASS PRODUCT_PASSIVE_FIELD_WORK_NO_SEASON_NATIVE_BROWSER_REVISION_AND_REVOKE_TEST_ONLY');
   }
   await fieldNav.getByRole('button',{name:'田块档案',exact:true}).click();
   const archive=page.getByRole('region',{name:'田块档案',exact:true});
   await archive.waitFor();
   // Transport fault only: distinguish denied reads from an authorized empty record.
   const geometryUrl=origin+root+'/geometry';
   const deniedGeometry=route=>route.fulfill({status:403,json:{ok:false,error:'TEST_ONLY_GEOMETRY_READ_DENIED'}});
   await page.route(geometryUrl,deniedGeometry);
   await archive.getByRole('button',{name:'重新读取田块档案',exact:true}).click();
   await archive.getByText(/边界：当前无读取权限/).waitFor();
   await page.unroute(geometryUrl,deniedGeometry);
   await archive.getByRole('button',{name:'重新读取田块档案',exact:true}).click();
   await archive.getByText(/边界：已有登记边界|边界：待登记边界/).waitFor();
   if(joint.r2.singleCrop){
    const before=await page.evaluate(p=>fetch(p).then(r=>r.json()),root+'/geometry');
    await archive.getByRole('region',{name:'已登记边界预览'}).waitFor();
    const candidate={type:'Polygon',coordinates:[before.geometry.coordinates[0].map(([x,y])=>[x===-75.4895?-75.4894:x,y])]};
    const upload=archive.getByLabel('选择边界文件',{exact:true});
    let writes=0;const watch=r=>{if(r.url()===origin+root&&r.method()==='PUT')writes++;};
    page.on('request',watch);
    await upload.setInputFiles({name:'field.geojson',mimeType:'application/geo+json',buffer:Buffer.from(JSON.stringify(candidate))});
    await archive.getByRole('region',{name:'待确认边界预览'}).waitFor();
    assert.equal(writes,0);
    await archive.getByRole('button',{name:'确认保存边界',exact:true}).click();
    await archive.getByText(/边界已保存并完成原生回读/).waitFor();
    assert.equal(writes,1);page.off('request',watch);
    const after=await page.evaluate(p=>fetch(p).then(r=>r.json()),root+'/geometry');
    assert.deepEqual(after.geometry,candidate);assert.ok(after.field_updated_ts_ms>before.field_updated_ts_ms);
    console.log('PASS PRODUCT_FIELD_BOUNDARY_IMPORT_NATIVE_VERSION_READBACK_TEST_ONLY');
    await archive.getByRole('button',{name:'绘制边界草案',exact:true}).click();
    const svg=archive.getByLabel('边界绘制图',{exact:true});await svg.waitFor();
    let drawWrites=0;const drawWatch=r=>{if(r.url()===origin+root&&r.method()==='PUT')drawWrites++;};page.on('request',drawWatch);
    await svg.scrollIntoViewIfNeeded();
    for(const [x,y] of [[160,80],[650,90],[640,330],[170,320]]){await svg.evaluate((el,[x,y])=>{const p=el.createSVGPoint();p.x=x;p.y=y;const q=p.matrixTransform(el.getScreenCTM());el.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:q.x,clientY:q.y}));},[x,y]);}
    await archive.getByText('已绘制 4 个顶点',{exact:true}).waitFor();
    await archive.getByRole('button',{name:'撤销顶点',exact:true}).click();await archive.getByText('已绘制 3 个顶点',{exact:true}).waitFor();
    await archive.getByRole('button',{name:'完成绘制并预览',exact:true}).click();await archive.getByRole('region',{name:'待确认边界预览'}).waitFor();
    assert.equal(drawWrites,0);await archive.getByRole('button',{name:'取消导入',exact:true}).click();assert.equal(drawWrites,0);
    const unchanged=await page.evaluate(p=>fetch(p).then(r=>r.json()),root+'/geometry');assert.deepEqual(unchanged.geometry,after.geometry);assert.equal(unchanged.field_updated_ts_ms,after.field_updated_ts_ms);page.off('request',drawWatch);
    console.log('PASS PRODUCT_EXISTING_BOUNDARY_DRAW_PREVIEW_CANCEL_NO_WRITE_TEST_ONLY');
    await archive.getByRole('button',{name:'编辑田块基本信息',exact:true}).click();
    await archive.getByLabel('田块名称',{exact:true}).fill('TEST_ONLY independent 100 ha corn plan · verified archive');
    await archive.getByText('已有文档面积（可选）',{exact:true}).click();
    await archive.getByLabel('登记面积（ha，可留空）',{exact:true}).fill('110');
    await archive.getByRole('button',{name:'确认保存田块基本信息',exact:true}).click();
    await archive.getByText(/田块名称及登记面积已保存并完成原生回读/).waitFor();
    const savedLand=(await page.evaluate(()=>fetch('/api/v1/manager/fields').then(r=>r.json()))).fields.find(f=>f.field_id===field);
    assert.equal(savedLand.name,'TEST_ONLY independent 100 ha corn plan · verified archive');assert.equal(savedLand.area_ha,110);
    const afterLand=await page.evaluate(p=>fetch(p).then(r=>r.json()),root+'/geometry');assert.deepEqual(afterLand.geometry,after.geometry);assert.equal(afterLand.geometry_updated_ts_ms,after.geometry_updated_ts_ms);assert.equal(afterLand.field_updated_ts_ms,savedLand.field_updated_ts_ms);
    assert.equal(savedLand.area_ha,110);
    console.log('PASS PRODUCT_FIELD_ARCHIVE_NAME_REGISTERED_AREA_NATIVE_READBACK_TEST_ONLY');
    if(joint.r2.intake){
     joint.r2.intake.enableArchive();
     const longArchive=page.getByRole('region',{name:'长期田块档案',exact:true});
     await longArchive.getByRole('button',{name:'重新读取长期档案',exact:true}).click();
     await longArchive.getByText('历史文档维护（不参与本季默认计划）',{exact:true}).click();
     await longArchive.getByRole('button',{name:'录入长期可耕面积',exact:true}).click();
     await longArchive.getByLabel('长期实际可耕面积 ha',{exact:true}).fill('98');
     await longArchive.getByLabel('长期面积资料来源',{exact:true}).fill('TEST_ONLY long-term survey');
     await longArchive.getByLabel('长期面积资料日期',{exact:true}).fill('2026-01-01');
     const longPath=root+'/asset-archive';
     const first=await receive('POST',longPath,()=>longArchive.getByRole('button',{name:'保存长期档案',exact:true}).click());assert.ok(first.fact_id);
     await longArchive.getByText('长期档案已保存并回读确认',{exact:true}).waitFor();
     await longArchive.getByText('已有可耕面积声明',{exact:true}).click();
     await longArchive.getByRole('region',{name:'当前长期档案'}).getByText('实际可耕面积：98 ha',{exact:true}).waitFor();
     await longArchive.getByText('历史文档维护（不参与本季默认计划）',{exact:true}).click();
     await longArchive.getByRole('button',{name:'更正长期可耕面积',exact:true}).click();
     await longArchive.getByLabel('长期实际可耕面积 ha',{exact:true}).fill('97');
     await longArchive.getByLabel('长期档案更正原因',{exact:true}).fill('TEST_ONLY correction');
     const next=await receive('POST',longPath,()=>longArchive.getByRole('button',{name:'保存长期档案',exact:true}).click());assert.notEqual(next.fact_id,first.fact_id);
     assert.equal((await page.evaluate(p=>fetch(p).then(r=>r.json()),longPath)).item.current.intent.arable.area_ha,97);
     let archiveEditor=longArchive;
     const saveArchive=async(source,reason)=>{await archiveEditor.getByLabel('长期资料来源',{exact:true}).fill(source);await archiveEditor.getByLabel('长期资料日期',{exact:true}).fill('2026-01-01');await archiveEditor.getByLabel('长期档案更正原因',{exact:true}).fill(reason);const x=await receive('POST',longPath,()=>archiveEditor.getByRole('button',{name:'保存长期档案',exact:true}).click());assert.ok(x.fact_id);await archiveEditor.getByText('长期档案已保存并回读确认',{exact:true}).waitFor();return x;};
     await archiveEditor.getByText('历史文档维护（不参与本季默认计划）',{exact:true}).click();
     await archiveEditor.getByRole('button',{name:'录入土地使用资料',exact:true}).click();
     await archiveEditor.getByLabel('土地使用类型',{exact:true}).selectOption('LEASED');await archiveEditor.getByLabel('土地使用凭证名称或编号',{exact:true}).fill('TEST_ONLY lease');
     await archiveEditor.getByLabel('土地使用开始日期',{exact:true}).fill('2026-01-01');await archiveEditor.getByLabel('土地使用结束日期',{exact:true}).fill('2030-12-31');
     await archiveEditor.getByLabel('长期资料原件',{exact:true}).setInputFiles({name:'lease.txt',mimeType:'text/plain',buffer:Buffer.from('TEST_ONLY lease original')});await archiveEditor.getByText('lease.txt',{exact:true}).waitFor();
     await saveArchive('TEST_ONLY lease declaration','TEST_ONLY add land use');
     await archiveEditor.getByRole('button',{name:'录入测绘资料',exact:true}).click();await archiveEditor.getByLabel('测绘方式',{exact:true}).selectOption('GNSS');await archiveEditor.getByLabel('测绘日期',{exact:true}).fill('2026-01-01');await archiveEditor.getByLabel('声明测绘精度 m',{exact:true}).fill('0.2');
     await saveArchive('TEST_ONLY GNSS survey','TEST_ONLY add survey');
     await fieldNav.getByRole('button',{name:'设备与供水',exact:true}).click();
     archiveEditor=page.getByRole('region',{name:'供水设施',exact:true});
     await archiveEditor.getByRole('button',{name:'录入供水设施',exact:true}).click();await archiveEditor.getByLabel('设施供水来源或名称',{exact:true}).fill('TEST_ONLY supply');await archiveEditor.getByLabel('设施声明流量 m³/h',{exact:true}).fill('200');await archiveEditor.getByLabel('供水许可凭证',{exact:true}).fill('TEST_ONLY permit');await archiveEditor.getByLabel('声明配额 m³',{exact:true}).fill('30000');await archiveEditor.getByLabel('配额开始日期',{exact:true}).fill('2028-01-01');await archiveEditor.getByLabel('配额结束日期',{exact:true}).fill('2028-12-31');await saveArchive('TEST_ONLY supply declaration','TEST_ONLY add facility');
     const beforeFacility=(await page.evaluate(p=>fetch(p).then(r=>r.json()),longPath)).item;
     await archiveEditor.getByRole('button',{name:'更正供水设施 1 · TEST_ONLY supply',exact:true}).click();await archiveEditor.getByLabel('声明配额 m³',{exact:true}).fill('31000');await saveArchive('TEST_ONLY supply declaration','TEST_ONLY correct facility');
     const full=(await page.evaluate(p=>fetch(p).then(r=>r.json()),longPath)).item;assert.equal(full.current.intent.arable.area_ha,97);assert.equal(full.current.intent.land_use.use_kind,'LEASED');assert.equal(full.current.intent.land_use.reference,'TEST_ONLY lease');assert.equal(full.current.intent.land_use.document.original.base64,Buffer.from('TEST_ONLY lease original').toString('base64'));assert.equal(full.current.intent.boundary_survey.method,'GNSS');assert.equal(full.current.intent.boundary_survey.reported_accuracy_m,0.2);assert.equal(full.survey_boundary_current,true);assert.equal(full.current.intent.water_facilities.length,1);assert.equal(full.current.intent.water_facilities[0].facility_ref,beforeFacility.current.intent.water_facilities[0].facility_ref);assert.equal(full.current.intent.water_facilities[0].reported_quota_m3,31000);assert.equal(full.versions.find(v=>v.fact_id===beforeFacility.current.fact_id).intent.water_facilities[0].reported_quota_m3,30000);assert.equal(full.legal_entitlement,'NOT_VERIFIED');assert.equal(full.measured_water_availability,'NOT_ESTABLISHED');
     const raw=await page.evaluate(p=>fetch(p).then(r=>r.json()),root+'/programs');assert.equal(raw.item.seasons.length,0);
     console.log('PASS PRODUCT_LONG_TERM_ARABLE_WITHOUT_SEASON_SAVE_CORRECT_READ_TEST_ONLY');console.log('PASS PRODUCT_LONG_TERM_LAND_SURVEY_FACILITY_ORIGINAL_AND_REVISION_WITHOUT_SEASON_TEST_ONLY');
    }
   }
   await fieldNav.getByRole('button',{name:'生产资料',exact:true}).click();
   await page.getByRole('heading',{name:'土壤检测报告',exact:true}).waitFor();
   const sourceCatalog=page.getByRole('region',{name:'本季农业资料与科学评价',exact:true});
   await sourceCatalog.getByText('已掌握的田块条件',{exact:true}).waitFor();
   assert.equal(await page.getByRole('region',{name:'生产资料来源目录',exact:true}).count(),0);
   assert.equal(await page.getByText('客户读面待接入',{exact:true}).count(),0);
   if(joint.r2.singleCrop||joint.r2.preseason)await page.getByRole('region',{name:'生产资料录入'}).getByText('尚无可选作物季；长期可耕面积可在田块档案录入。',{exact:true}).waitFor();
   await fieldNav.getByRole('button',{name:'田块档案',exact:true}).click();
   await page.getByRole('region',{name:'田块档案',exact:true}).waitFor();
   const authorizedCatalog=await page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),root+'/programs');
   const selectedBeforeScience=await page.getByLabel('已有经营计划',{exact:true}).inputValue();
   await fieldNav.getByRole('button',{name:'科学评估',exact:true}).click();
   const activeCatalogSeasons=authorizedCatalog.seasons.filter(s=>s.status==='ACTIVE');
   const eligiblePlans=activeCatalogSeasons.length===1?authorizedCatalog.programs.filter(p=>p.payload.season_id===activeCatalogSeasons[0].season_id):activeCatalogSeasons.length===0?authorizedCatalog.programs:[];
   if(selectedBeforeScience||eligiblePlans.length===1){
    const expectedId=selectedBeforeScience||eligiblePlans[0].payload.program_id;
    assert.ok(authorizedCatalog.programs.some(p=>p.payload.program_id===expectedId));
    await page.waitForFunction(id=>document.querySelector('select[aria-label="已有经营计划"]')?.value===id,expectedId);
    await page.getByRole('region',{name:'当前计划决策依据',exact:true}).waitFor();
   }else await page.getByText(/尚未选择生产计划，不能关联当前决策依据/).waitFor();
   const rememberedSciencePlan=await page.getByLabel('已有经营计划',{exact:true}).inputValue();
   console.log('PASS PRODUCT_SOURCE_CATALOG_BEFORE_PROGRAM_TEST_ONLY');
   const automaticResource=joint.r2.resources?page.waitForResponse(r=>r.url()===origin+root+'/resources'&&r.request().method()==='GET'):null;
   await farmGo('资源资产');
   assert.equal(await page.getByRole('region',{name:'资源约束'}).isVisible(),false);
   if(automaticResource)assert.equal((await automaticResource).status(),200);
   if(joint.r2.s2)await page.getByRole('region',{name:'卫星数据连接'}).getByText(/本次已处理部分场景，仍有待处理.*最近检查：2025-11-05.*最近有效影像：2025-11-03/).waitFor();
   if(joint.r2.resources){
    const panel=page.getByRole('region',{name:'田块设备档案'}),url=origin+root+'/resources';
    let writes=0;const watch=r=>{if(r.url().startsWith(origin+'/api/v1/manager/')&&r.method()!=='GET')writes++;};page.on('request',watch);
    const refresh=async(status)=>{const pending=page.waitForResponse(r=>r.url()===url&&r.request().method()==='GET');await panel.getByRole('button',{name:'刷新设备档案',exact:true}).click();const response=await pending;assert.equal(response.status(),status);return response;};
    const got=await refresh(200);const native=await got.json();assert.equal(native.field_id,field);assert.equal(native.action_authority,false);assert.equal(native.devices[0].device_id,'w1-browser-resource-device');
    await panel.getByText('TEST_ONLY browser sprayer',{exact:true}).waitFor();await panel.getByText('SPRAY',{exact:true}).waitFor();assert.equal(await panel.getByText('FIXTURE_SECRET_NOT_DISPLAYED',{exact:true}).count(),0);
    joint.r2.resources.revoke();await refresh(403);await panel.getByText('当前无设备档案读取权限',{exact:true}).waitFor();assert.equal(await panel.getByRole('article',{name:'已绑定设备'}).count(),0);
    joint.r2.resources.restore();await refresh(200);await panel.getByText('TEST_ONLY browser sprayer',{exact:true}).waitFor();
    await joint.r2.resources.empty();await refresh(200);await panel.getByText('授权范围内未返回当前绑定设备。',{exact:true}).waitFor();assert.equal(await panel.getByRole('article',{name:'已绑定设备'}).count(),0);
    assert.equal(writes,0);page.off('request',watch);console.log('PASS PRODUCT_NATIVE_DEVICE_RESOURCE_BROWSER_READ_REVOKE_EMPTY_NO_WRITE_TEST_ONLY');
   }
   if(joint.r2.sharedResources){
    const panel=page.getByRole('region',{name:'人员设备库存供水档案',exact:true}),url=origin+root+'/shared-resources';
    const refresh=async(code)=>{const response=page.waitForResponse(r=>r.url()===url&&r.request().method()==='GET');await panel.getByRole('button',{name:'刷新资源档案',exact:true}).click();const got=await response;assert.equal(got.status(),code);return got;};
    await refresh(403);await panel.getByText('当前没有此项资料的授权',{exact:true}).waitFor();assert.equal(await panel.getByRole('button',{name:'登记资源',exact:true}).count(),0);
    joint.r2.sharedResources.enable();
    let writes=0;const watch=r=>{if(r.url()===url&&r.method()==='POST')writes++;};page.on('request',watch);
    try{
     const initial=await refresh(200);assert.equal((await initial.json()).item.current,null);
     await panel.getByText('授权范围内尚无资源登记',{exact:true}).waitFor();
     await panel.getByRole('button',{name:'登记资源',exact:true}).click();
     await panel.getByLabel('资源类型',{exact:true}).selectOption('STOCK');
     await panel.getByLabel('资源名称',{exact:true}).fill('TEST_ONLY browser inventory');
     await panel.getByLabel('资源具体说明',{exact:true}).fill('TEST_ONLY seed');
     await panel.getByLabel('声明资源数量',{exact:true}).fill('2');
     await panel.getByLabel('库存单位',{exact:true}).selectOption('t');
     await panel.getByLabel('资源资料来源',{exact:true}).fill('TEST_ONLY synthetic count');
     await panel.getByLabel('资源资料日期',{exact:true}).fill('2026-01-01');
     assert.equal(writes,0);
     const receipt=page.waitForResponse(r=>r.url()===url&&r.request().method()==='POST');
     await panel.getByRole('button',{name:'确认保存资源',exact:true}).click();
     const saved=await receipt;assert.equal(saved.status(),200);const fact=(await saved.json()).item.fact_id;
     await panel.getByText('资源登记已保存并回读确认',{exact:true}).waitFor();
     await panel.getByText('声明换算量：2000 kg',{exact:true}).waitFor();
     const read=await refresh(200),actual=(await read.json()).item;assert.equal(actual.current.fact_id,fact);
     assert.equal(actual.current.intent.resources[0].field_refs[0],field);assert.equal(actual.implementation_inputs.resources[0].actual_available_quantity,null);
     assert.equal(actual.current.intent.resources[0].quantity,2);assert.equal(writes,1);
     await panel.getByRole('button',{name:'登记资源',exact:true}).click();
     await panel.getByLabel('资源类型',{exact:true}).selectOption('STOCK');
     await panel.getByLabel('资源名称',{exact:true}).fill('TEST_ONLY browser seed lot');
     await panel.getByLabel('资源具体说明',{exact:true}).fill('TEST_ONLY packaged seed');
     await panel.getByLabel('声明资源数量',{exact:true}).fill('2');
     await panel.getByLabel('库存单位',{exact:true}).selectOption('bag');
     await panel.getByText('补充资源资料（可选）',{exact:true}).click();
     await panel.getByLabel('库存商品类别',{exact:true}).selectOption('SEED');
     await panel.getByLabel('批次号',{exact:true}).fill('TEST_ONLY-L01');
     await panel.getByLabel('品种名称',{exact:true}).fill('TEST_ONLY seed');
     await panel.getByLabel('每包实际数量',{exact:true}).fill('1000');
     await panel.getByLabel('每包数量单位',{exact:true}).selectOption('seed');
     // A new declaration starts with its own manager declaration and current date,
     // not the preceding inventory's provenance. Explicitly cleared provenance still blocks saving.
     assert.equal(await panel.getByLabel('资源资料来源',{exact:true}).inputValue(),'经理登记声明');
     assert.ok([new Date().toISOString().slice(0,10),new Date(Date.now()-60000).toISOString().slice(0,10)].includes(await panel.getByLabel('资源资料日期',{exact:true}).inputValue()));
     await panel.getByLabel('资源资料来源',{exact:true}).fill('');
     assert.equal(await panel.getByRole('button',{name:'确认保存资源',exact:true}).isEnabled(),false);
     await panel.getByLabel('资源资料来源',{exact:true}).fill('TEST_ONLY independent seed count');
     await panel.getByLabel('资源资料日期',{exact:true}).fill('2026-01-02');
     const seedReceipt=page.waitForResponse(r=>r.url()===url&&r.request().method()==='POST');
     await panel.getByRole('button',{name:'确认保存资源',exact:true}).click();
     const seedSaved=await seedReceipt;assert.equal(seedSaved.status(),200);
     await panel.getByText('资源登记已保存并回读确认',{exact:true}).waitFor();
     await panel.getByText('声明换算量：2000 seed',{exact:true}).waitFor();
     const seedRead=(await (await refresh(200)).json()).item;
     const seedRow=seedRead.current.intent.resources.find(r=>r.name==='TEST_ONLY browser seed lot');
     assert.equal(seedRow.source_ref,'TEST_ONLY independent seed count');assert.equal(seedRow.source_date,'2026-01-02');
     assert.equal(seedRow.lot_ref,'TEST_ONLY-L01');assert.equal(seedRow.implementation.product_kind,'SEED');assert.deepEqual(seedRow.implementation.package_content,{quantity:1000,unit:'seed'});
     assert.equal(seedRead.implementation_inputs.resources.find(r=>r.resource_id===seedRow.resource_id).actual_available_quantity,null);
     assert.equal(writes,2);
     const seedCard=panel.getByRole('article').filter({hasText:'TEST_ONLY browser seed lot'});
     await seedCard.getByRole('button',{name:'更正资源',exact:true}).click();
     const correction=panel.getByRole('region',{name:'更正资源声明',exact:true});
     await correction.getByText('补充资源资料（可选）',{exact:true}).click();
     assert.equal(await correction.getByLabel('声明资源数量',{exact:true}).inputValue(),'2');
     assert.equal(await correction.getByLabel('批次号',{exact:true}).inputValue(),'TEST_ONLY-L01');
     assert.equal(await correction.getByLabel('每包实际数量',{exact:true}).inputValue(),'1000');
     assert.equal(await correction.getByRole('button',{name:'确认保存资源',exact:true}).isEnabled(),false);
     await correction.getByLabel('声明资源数量',{exact:true}).fill('3');
     await correction.getByLabel('本次资源更正原因',{exact:true}).fill('TEST_ONLY verified new count');
     const correctedReceipt=page.waitForResponse(r=>r.url()===url&&r.request().method()==='POST');
     await correction.getByRole('button',{name:'确认保存资源',exact:true}).click();
     const corrected=await correctedReceipt;assert.equal(corrected.status(),200);
     await panel.getByText('资源更正已保存并回读确认',{exact:true}).waitFor();
     await seedCard.getByText('声明换算量：3000 seed',{exact:true}).waitFor();
     const newer=(await (await refresh(200)).json()).item;
     assert.notEqual(newer.current.fact_id,seedRead.current.fact_id);
     assert.equal(newer.current.intent.expected_fact_id,seedRead.current.fact_id);
     assert.equal(newer.current.intent.resources.length,2);
     assert.deepEqual(newer.current.intent.resources.find(r=>r.resource_id!==seedRow.resource_id),seedRead.current.intent.resources.find(r=>r.resource_id!==seedRow.resource_id));
     const same=newer.current.intent.resources.find(r=>r.resource_id===seedRow.resource_id);assert.equal(same.quantity,3);assert.deepEqual(same.implementation,seedRow.implementation);
     assert.ok(newer.versions.some(v=>v.fact_id===seedRead.current.fact_id));
     const projection=newer.implementation_inputs.resources.find(r=>r.resource_id===seedRow.resource_id);
     assert.deepEqual(projection.declared_quantity,{quantity:3000,unit:'seed'});
     assert.equal(projection.actual_available_quantity,null);assert.equal(projection.reserved_quantity,null);assert.equal(projection.actual_consumed_quantity,null);assert.equal(writes,3);
     // A second authorized writer updates the same existing resource while the correction form is open.
     await seedCard.getByRole('button',{name:'更正资源',exact:true}).click();
     await correction.getByLabel('声明资源数量',{exact:true}).fill('5');
     await correction.getByLabel('本次资源更正原因',{exact:true}).fill('TEST_ONLY stale correction');
     const external=await page.evaluate(async({url,body})=>{
       const session=await fetch('/api/session',{cache:'no-store'}).then(r=>r.json());if(!session.authenticated||!session.csrf)throw Error('TEST_SESSION_REQUIRED');
       const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json','x-fdw-csrf':session.csrf},body:JSON.stringify(body)});return {status:r.status,data:await r.json()};
     },{url,body:{request_id:randomUUID(),expected_fact_id:newer.current.fact_id,correction_reason:'TEST_ONLY concurrent count',resources:newer.current.intent.resources.map(r=>r.resource_id===seedRow.resource_id?{...r,quantity:4}:r)}});
     assert.equal(external.status,200,JSON.stringify(external.data));
     await refresh(200);
     await correction.getByText('资源版本已变化，请取消编辑并重新核对当前登记。',{exact:true}).waitFor();
     assert.equal(await correction.getByRole('button',{name:'确认保存资源',exact:true}).isEnabled(),false);
     await correction.getByRole('button',{name:'取消登记',exact:true}).click();
     await seedCard.getByText('声明换算量：4000 seed',{exact:true}).waitFor();
     assert.equal(writes,4); // one external write; zero stale-form writes
     console.log('PASS PRODUCT_SHARED_RESOURCE_CORRECTION_CAS_PRESERVES_IDENTITY_AND_UNKNOWN_ACTUALS_TEST_ONLY');
    }finally{page.off('request',watch);joint.r2.sharedResources.revoke();}
    await refresh(403);await panel.getByText('当前没有此项资料的授权',{exact:true}).waitFor();assert.equal(await panel.getByText('TEST_ONLY browser inventory',{exact:true}).count(),0);
    console.log('PASS PRODUCT_NO_SEASON_SHARED_RESOURCE_MANAGER_SAVE_READBACK_REVOKE_TEST_ONLY');
   }
   await farmGo('年度计划');
   await page.getByRole('region',{name:'年度生产计划'}).waitFor();
   await farmGo('田块');await enterField();
   const workCatalog=await page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),root+'/programs');
   const rememberedAuthorized=rememberedSciencePlan&&workCatalog.programs.some(p=>p.payload.program_id===rememberedSciencePlan)?rememberedSciencePlan:'';
   // Returning from the farm may asynchronously restore the previously opened plan.
   // Wait for that exact remembered context, never infer it from a sole future plan.
   if(rememberedAuthorized)await page.waitForFunction(id=>document.querySelector('select[aria-label="已有经营计划"]')?.value===id,rememberedAuthorized);
   const selectedBeforeWork=await page.getByLabel('已有经营计划',{exact:true}).inputValue();
   assert.equal(selectedBeforeWork,rememberedAuthorized);
   await fieldNav.getByRole('button',{name:'工作安排',exact:true}).click();
   if(selectedBeforeWork){
    const expectedId=selectedBeforeWork;
    assert.ok(workCatalog.programs.some(p=>p.payload.program_id===expectedId));
    await page.waitForFunction(id=>document.querySelector('select[aria-label="已有经营计划"]')?.value===id,expectedId);
    await page.getByRole('heading',{name:'生产准备工作与修订反馈',exact:true}).waitFor();
   }else{await page.getByText(/尚未选择已保存的生产计划，不能查询/).waitFor();assert.equal(await page.getByLabel('已有经营计划',{exact:true}).inputValue(),'');}
   await fieldNav.getByRole('button',{name:'总览',exact:true}).click();
   console.log('PASS PRODUCT_L1_L2_NAVIGATION_BEFORE_PROGRAM_TEST_ONLY');
   if(joint.r2.s2){
    await tab('田块监测',false);const monitor=page.getByRole('region',{name:'田块天气和卫星监测'}),s2=monitor.getByRole('region',{name:'Sentinel-2 历史卫星参考'});
    await monitor.getByRole('button',{name:'重新核对监测资料',exact:true}).click();
    await s2.getByText('同步状态与来源',{exact:true}).click();
    await s2.getByText(/同步状态：本次已处理部分场景，仍有待处理/).waitFor();
    await s2.getByText(/最近完成目录检查：2025-11-05T12:00:00.000Z/).waitFor();
    await s2.getByText(/最近有效影像：2025-11-03T00:00:00.000Z/).waitFor();
    await s2.getByLabel('卫星观测日期').selectOption({label:'2025-11-04 · 无有效观测'});
    await s2.getByText(/该日期无可显示的有效地图/).waitFor();
    await s2.getByLabel('卫星观测日期').selectOption({label:'2025-11-03 · 有效地图'});
    await s2.getByText(/NDVI：0.6000；有效覆盖率：100.0%/).waitFor();
    await s2.getByText(/原始 RGB 地图已解码/).waitFor();
    await s2.getByLabel('卫星观测日期').selectOption({label:'2025-11-02 · 有效地图'});
    await s2.getByText(/NDVI：0.4000；有效覆盖率：100.0%/).waitFor();
    await s2.getByText(/原始 RGB 地图已解码/).waitFor();
    await s2.getByLabel('卫星观测日期').selectOption({label:'2025-11-01 · 无有效观测'});
    await s2.getByText(/该日期无可显示的有效地图/).waitFor();assert.equal(await s2.getByLabel('Sentinel-2 RGB 田块地图').count(),0);
    joint.r2.s2.revoke();await monitor.getByRole('button',{name:'重新核对监测资料',exact:true}).click();await monitor.getByText(/尚无可展示的当前边界参考/).waitFor();assert.equal(await s2.count(),0);
    joint.r2.s2.restore();await monitor.getByRole('button',{name:'重新核对监测资料',exact:true}).click();await s2.getByText(/NDVI：0.6000/).waitFor();await s2.getByText(/原始 RGB 地图已解码/).waitFor();
    console.log('PASS PRODUCT_S2_RETAINED_DATES_NO_DATA_REVOKE_BROWSER_TEST_ONLY');
    console.log('PASS PRODUCT_S2_INCREMENTAL_STATUS_LATEST_VALID_AND_HISTORY_BROWSER_TEST_ONLY');
    // Existing authorized retained reader is reachable from the actual field archive,
    // not just the overview or a saved plan snapshot.
    await fieldNav.getByRole('button',{name:'田块档案',exact:true}).click();
    await page.getByRole('link',{name:'查看本田最新留存卫星影像与天气',exact:true}).click();
    const archiveMonitor=page.getByRole('region',{name:'田块天气和卫星监测'});
    const archiveS2=archiveMonitor.getByRole('region',{name:'Sentinel-2 历史卫星参考'});
    await archiveS2.getByText(/NDVI：0.6000/).waitFor();
    await archiveS2.getByText(/原始 RGB 地图已解码/).waitFor();
    joint.r2.s2.revoke();
    await archiveMonitor.getByRole('button',{name:'重新核对监测资料',exact:true}).click();
    await archiveMonitor.getByText(/尚无可展示的当前边界参考/).waitFor();
    assert.equal(await archiveS2.count(),0);
    joint.r2.s2.restore();
    await archiveMonitor.getByRole('button',{name:'重新核对监测资料',exact:true}).click();
    await archiveS2.getByText(/原始 RGB 地图已解码/).waitFor();
    await fieldNav.getByRole('button',{name:'田块监测',exact:true}).click();
    await s2.getByText(/原始 RGB 地图已解码/).waitFor();
    console.log('PASS PRODUCT_FIELD_ARCHIVE_RETAINED_S2_DIRECT_READ_REVOKE_TEST_ONLY');
    // Browser-only transformation of a genuine fixture response: verify the
    // zero-observation display independently of the producer's storage test.
    const retainedUrl=origin+root+'/recorded-context';
    const emptyScenes=async route=>{
     const response=await route.fetch();const body=await response.json();
     if(body.retained_s2_reference){
      const sat=body.retained_s2_reference;
      body.retained_s2_reference={...sat,receipt_sha256s:[],rows:[],sync:{...sat.sync,last_status:'NO_NEW_SCENES',history_count:0,incremental_count:0}};
     }
     await route.fulfill({response,json:body});
    };
    let emptyWrites=0;const watchEmpty=r=>{if(r.url().startsWith(origin+'/api/v1/manager/')&&r.method()!=='GET')emptyWrites++;};
    page.on('request',watchEmpty);await page.route(retainedUrl,emptyScenes);
    try{
     await monitor.getByRole('button',{name:'重新核对监测资料',exact:true}).click();
     await s2.getByText('当前没有可展示的观测场景。检查状态不代表取得有效影像。',{exact:true}).waitFor();
     await s2.getByText(/最近有效影像 · 暂无.*本次检查无新场景/).waitFor();
     assert.equal(await s2.getByLabel('卫星观测日期').count(),0);assert.equal(await s2.getByLabel('Sentinel-2 RGB 田块地图').count(),0);
     assert.equal(emptyWrites,0);
    }finally{await page.unroute(retainedUrl,emptyScenes);page.off('request',watchEmpty);}
    await monitor.getByRole('button',{name:'重新核对监测资料',exact:true}).click();
    await s2.getByText(/NDVI：0.6000/).waitFor();await s2.getByText(/原始 RGB 地图已解码/).waitFor();
    console.log('PASS PRODUCT_S2_EMPTY_SYNC_STATUS_NO_IMAGE_NO_WRITE_BROWSER_TEST_ONLY');
   }
   assert.equal(await page.locator("article.r2Candidate").count(),0,"comparison must be opt-in");
   if(joint.r2.singleCrop){
    await tab('总览',false);const newPlanStart=page.getByRole('region',{name:'现在可以做什么'});let entryWrites=0;const entryWatch=r=>{if(r.url().startsWith(origin+'/api/v1/manager/')&&r.method()!=='GET')entryWrites++;};page.on('request',entryWatch);await newPlanStart.getByRole('button',{name:'制定籽粒玉米生产计划',exact:true}).click();await page.getByLabel('计划开始日期',{exact:true}).waitFor();assert.equal(entryWrites,0);page.off('request',entryWatch);console.log('PASS PRODUCT_MANAGER_DIRECT_NEW_CORN_FORM_NO_WRITE_TEST_ONLY');
    await page.getByLabel('计划开始日期',{exact:true}).fill('2028-04-01');
    await page.getByLabel('计划结束日期',{exact:true}).fill('2028-10-01');
    await (await optionalPlanInput(page,'计划种植面积 ha',{exact:true})).fill('100');
    await (await optionalPlanInput(page,'种子标签品种代码',{exact:true})).fill('TEST_ONLY-CORN-VAR-01');
    await (await optionalPlanInput(page,'目标产量 t/ha',{exact:true})).fill('10');
    let navWrites=0;const navWatch=r=>{if(r.url().startsWith(origin+'/api/v1/manager/')&&r.method()!=='GET')navWrites++;};page.on('request',navWatch);await farmGo('资源资产');await farmGo('田块');await enterField();assert.equal(await page.getByLabel('目标产量 t/ha',{exact:true}).inputValue(),'10');assert.equal(navWrites,0);page.off('request',navWatch);console.log('PASS PRODUCT_EXCLUSIVE_NAVIGATION_RETAINS_DRAFT_NO_WRITE_TEST_ONLY');
    assert.equal(await page.getByLabel('计划收获商品',{exact:true}).inputValue(),'GRAIN_MAIZE');
    assert.equal(await page.getByLabel('计划计量含水率 %',{exact:true}).inputValue(),'');
    await constraints();for(const label of ['产量','品质','残留控制','节水','成本'])await page.getByLabel(label,{exact:true}).selectOption('medium');
    await page.getByText('目标总产量：1,000 t（经理声明目标，非科学预测）',{exact:true}).waitFor();
    // Explicit browser transport fault: no real POST reaches the server on the first attempt.
    const programUrl=origin+root+'/programs',save=()=>page.getByRole('button',{name:'保存种植方案',exact:true}).click();
    let rejected=0,firstIntent;
    const expired=async route=>{
     if(route.request().method()!=='POST')return route.continue();
     rejected++;firstIntent=route.request().postDataJSON();
     return route.fulfill({status:401,json:{ok:false,error:'SESSION_REQUIRED'}});
    };
    await page.route(programUrl,expired);await save();
    await page.getByRole('link',{name:'经理登录',exact:true}).waitFor();
    await page.getByRole('alert').filter({hasText:'登录已失效'}).waitFor();
    assert.equal(rejected,1);
    await page.unroute(programUrl,expired);
    // Underlying fixture session is intentionally unchanged: this is a 401 UI recovery
    // test, not a claim to reproduce the Owner's exact session expiry.
    await page.goto(origin+'/manager');
    await page.getByRole('link',{name:'返回生产计划',exact:true}).click();await enterField();
    await page.getByRole('button',{name:'恢复上次草案',exact:true}).click();
    assert.equal(await page.getByLabel('计划种植面积 ha',{exact:true}).inputValue(),'100');
    assert.equal(await page.getByLabel('目标产量 t/ha',{exact:true}).inputValue(),'10');
    assert.equal(await page.getByLabel('计划开始日期',{exact:true}).inputValue(),'2028-04-01');
    assert.equal(await page.getByLabel('计划计量含水率 %',{exact:true}).inputValue(),'');
    let secondIntent,interrupted=false;
    const lostRead=async route=>{
     if(route.request().method()==='POST'){secondIntent=route.request().postDataJSON();return route.continue();}
     if(secondIntent&&!interrupted){interrupted=true;return route.fulfill({status:401,json:{ok:false,error:'SESSION_REQUIRED'}});}
     return route.continue();
    };
    await page.route(programUrl,lostRead);
    const auto=page.waitForResponse(r=>r.url()===origin+root+'/decision-bases'&&r.request().method()==='POST');
    const program=await receive('POST',root+'/programs',save);
    assert.equal(secondIntent.request_id,firstIntent.request_id);assert.equal(secondIntent.season_id,firstIntent.season_id);
    assert.equal(program.payload.crop_code,'CORN');assert.equal(program.payload.crop_selection,undefined);
    assert.equal(program.payload.targets.planned_area_ha,100);assert.equal(program.payload.targets.yield_kg_per_ha,10000);assert.equal(program.payload.variety_code,'TEST_ONLY-CORN-VAR-01');
    assert.equal(program.payload.targets.yield_target_basis.moisture_pct,null);
    const ar=await auto;assert.equal(ar.status(),200,await ar.text());const basis=(await ar.json()).item;
    const goal=basis.snapshot.assertions.find(x=>x.kind==='CUSTOMER_GOAL').value;
    assert.deepEqual(goal,program.payload.goal_profile);
    assert.equal(goal.declared_target_total_kg,undefined);
    assert.equal(goal.targets,undefined);
    const saved=basis.basis.manager_program_snapshot;
    assert.equal(saved.program_fact_id,program.fact_id);
    assert.deepEqual(saved.payload.targets,program.payload.targets);
    assert.equal(saved.declared_target_total_kg,1000000);
    assert.equal(basis.basis.status,'PARTIAL');assert.equal(basis.basis.action_authority,false);
    await page.getByRole('link',{name:'经理登录',exact:true}).waitFor();assert.equal(interrupted,true);
    await page.unroute(programUrl,lostRead);
    let recoveryWrites=0;const observeRecovery=r=>{if(r.url()===programUrl&&r.method()==='POST')recoveryWrites++;};
    page.on('request',observeRecovery);
    await page.reload();await enterField();
    await page.getByText('已找到上次保存的计划，未重复创建。',{exact:true}).waitFor();
    await page.getByText('已保存计划及当前版本的决策资料。科学或资源依据可能仍不完整。',{exact:true}).waitFor();
    if(joint.r2.weather){
     const ref=basis.basis.weather_reference;
     assert.equal(ref.source,'OPEN_METEO_FORECAST_GRID');
     assert.equal(ref.program_fact_id,program.fact_id);
     assert.equal(ref.season_id,program.payload.season_id);
     assert.equal(ref.field_id,field);
     assert.equal(ref.action_authority,false);
     assert.equal(ref.season_overlap,'OUTSIDE');
     const readWeatherBasis=()=>page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item.basis),root+'/decision-bases/'+basis.fact_id);
     assert.deepEqual((await readWeatherBasis()).weather_reference,ref);
     joint.r2.weather.revoke();
     try{const hidden=await readWeatherBasis();assert.equal(hidden.weather_reference,undefined);assert.equal(hidden.weather_reference_status,'UNAVAILABLE_OR_CHANGED');}
     finally{joint.r2.weather.restore();}
     assert.deepEqual((await readWeatherBasis()).weather_reference,ref);
     for(const change of [()=>joint.r2.weather.revise(),()=>joint.r2.weather.fault('FIELD_WEATHER_REFRESH_EXPIRED')]){
      change();
      try{
       const changed=await readWeatherBasis();
       assert.equal(changed.weather_reference,undefined);
       assert.equal(changed.weather_reference_status,'UNAVAILABLE_OR_CHANGED');
      }finally{joint.r2.weather.restore();}
      assert.deepEqual((await readWeatherBasis()).weather_reference,ref);
     }
     console.log('PASS P0_GRID_BASIS_REVISION_EXPIRY_RESTORE');
     console.log('PASS P0_GRID_BASIS_CAPTURE_REOPEN_REVOKE_RESTORE');
    }
    const recoveredList=await page.evaluate(p=>fetch(p).then(r=>r.json()),root+'/programs');
    assert.equal(recoveredList.item.programs.filter(p=>p.payload.season_id===secondIntent.season_id).length,1);assert.equal(recoveredList.item.programs.find(p=>p.payload.season_id===secondIntent.season_id).payload.variety_code,'TEST_ONLY-CORN-VAR-01');
    assert.equal(recoveryWrites,0);page.off('request',observeRecovery);
    console.log('PASS PRODUCT_SESSION_401_DRAFT_RECOVERY_AND_COMMITTED_PLAN_READBACK_NO_REPLAY_TEST_ONLY');
    const farm=page.getByRole('navigation',{name:'农场导航'});
    await farmGo('年度计划');
    const annual=page.getByRole('region',{name:'授权田块年度计划清单'});
    await annual.getByLabel('计划年度',{exact:true}).fill('2028');
    let overviewWrites=0;const overviewWatch=r=>{if(r.url().startsWith(origin+'/api/v1/manager/')&&r.method()!=='GET')overviewWrites++;};page.on('request',overviewWatch);
    await annual.getByRole('button',{name:'刷新计划',exact:true}).click();
    const row=annual.getByRole('region',{name:'已保存田块计划'});
    await row.getByText('1,000 t',{exact:true}).waitFor();
    await row.getByText('100 ha',{exact:true}).waitFor();
    await annual.getByLabel('计划年度',{exact:true}).fill('2027');
    await annual.getByText('本次读取未返回该年度或日期待确认的计划。',{exact:true}).waitFor();
    await annual.getByLabel('计划年度',{exact:true}).fill('2028');
    await row.getByRole('button',{name:'打开此田块计划',exact:true}).click();
    await page.getByText('计划版本与历史',{exact:true}).waitFor();
    await tab('田块监测',false);const spatial=page.getByRole('region',{name:'当前计划空间资料',exact:true});
    await spatial.getByText('已登记',{exact:true}).waitFor();
    await spatial.getByText('100 ha',{exact:true}).waitFor();
    await spatial.getByText('当前边界版本与资料来源',{exact:true}).click();
    const currentGeometry=await page.evaluate(p=>fetch(p).then(r=>r.json()),root+'/geometry');
    await spatial.getByText('边界版本：'+currentGeometry.geometry_updated_ts_ms+' · 摘要：'+currentGeometry.derived_boundary_area.geometry_sha256,{exact:true}).waitFor();
    if(joint.r2.weather){await page.getByRole('region',{name:'田块天气预报',exact:true}).getByText(/来源：Open-Meteo/).waitFor();}
    await spatial.getByText(/当前天气及卫星参考不等于已捕获的科学决策依据/).waitFor();
    await spatial.getByRole('button',{name:'核对当前空间资料',exact:true}).click();
    await spatial.getByText('已登记',{exact:true}).waitFor();
    assert.equal(overviewWrites,0);
    console.log('PASS PRODUCT_CURRENT_PLAN_SPATIAL_CONTEXT_NATIVE_READ_NO_WRITE_TEST_ONLY');
    assert.equal(await fieldNav.getByRole('button',{name:'田块监测',exact:true}).getAttribute('aria-pressed'),'true');
    await tab('计划',false);
    await farmGo('资源资产');
    const resources=page.getByRole('region',{name:'已保存资源声明清单'});
    await resources.getByRole('button',{name:'刷新计划',exact:true}).click();
    const resRow=resources.getByRole('region',{name:'已保存田块计划'});
    await resRow.getByText('预算上限',{exact:true}).waitFor();
    await resRow.getByRole('button',{name:'查看此计划的资源约束',exact:true}).click();
    await page.getByRole('region',{name:'资源约束',exact:true}).waitFor();
    await farmGo('资源资产');
    await page.getByRole('region',{name:'John Deere 数据连接'}).getByText(/未连接 · 最近成功时间未知/).waitFor();
    await page.getByRole('region',{name:'连接与数据来源'}).getByRole('button',{name:'打开所选田块的资料来源',exact:true}).click();
    const seasonArchive=page.getByRole('region',{name:'作物季档案与历史生产资料'});
    await seasonArchive.getByRole('button',{name:'重新读取作物季档案',exact:true}).click();
    await seasonArchive.getByText('查看已登记作物季与历史计划',{exact:true}).click();
    await seasonArchive.getByRole('region',{name:'已保存季节生产目标'}).filter({hasText:'TEST_ONLY-CORN-VAR-01'}).getByText(/计划面积 100 ha · 目标单产 10 t\/ha/).waitFor();
    await seasonArchive.getByText(/历史实收可在下方按原作物季补录/).waitFor();
    await seasonArchive.getByText('查看已登记作物季与历史计划',{exact:true}).click();
    await tab('总览');
    assert.equal(overviewWrites,0);
    console.log('PASS PRODUCT_FARM_SOURCE_AND_REGISTERED_SEASON_READ_NO_WRITE_TEST_ONLY');page.off('request',overviewWatch);
    console.log('PASS PRODUCT_FARM_ANNUAL_AND_RESOURCE_NATIVE_PLAN_READ_NO_WRITE_TEST_ONLY');
    await page.getByRole('region',{name:'已保存生产目标'}).getByText('1,000 t',{exact:true}).waitFor();
    await page.getByRole('button',{name:'查看整季生产方案',exact:true}).click();
    await page.getByRole('region',{name:'耕种前准备计划'}).getByText('土壤检测',{exact:true}).waitFor();
    await tab('计划',false);
    assert.equal(await page.getByLabel('目标产量 t/ha',{exact:true}).count(),0);
    await page.getByRole('heading',{name:'生产计划 · 阶段与工作',exact:true}).waitFor();
    await tab('总览');
    if(process.env.P6_KNMI_HISTORY_SOURCE&&process.env.RUNNER_TEMP)await page.screenshot({path:resolve(process.env.RUNNER_TEMP,'manager-preseason-overview.png'),fullPage:true});
    assert.equal(await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'总览',exact:true}).getAttribute('aria-pressed'),'true');
    assert.equal(await page.getByLabel('季节蒸散参考情景').isVisible(),false);
    await page.getByRole('button',{name:'退出登录',exact:true}).click();
    if(joint.realGateway)await page.waitForURL(origin+'/auth/logged-out');
    await begin(false);
    await tab('总览',false);
    const start=page.getByRole('region',{name:'现在可以做什么'});const continuePlan=start.getByRole('button',{name:/^(继续此计划|打开当前计划)$/});await continuePlan.waitFor();
    let customerNavWrites=0;const customerNavWatch=r=>{if(r.url().startsWith(origin+'/api/v1/manager/')&&r.method()!=='GET')customerNavWrites++;};page.on('request',customerNavWatch);
    await continuePlan.click();
    await page.getByRole('region',{name:'已保存生产目标'}).getByText('1,000 t',{exact:true}).waitFor();
    assert.equal(await page.getByLabel('已有经营计划',{exact:true}).inputValue(),program.payload.program_id);
    const currentContext=page.getByRole('region',{name:'当前生产计划'});await currentContext.getByRole('button',{name:'查看计划工作',exact:true}).click();
    await page.getByRole('heading',{name:'生产准备工作与修订反馈',exact:true}).waitFor();
    await currentContext.getByRole('button',{name:'返回当前计划',exact:true}).click();
    await page.getByText('计划版本与历史',{exact:true}).waitFor();const nextActions=page.getByRole('region',{name:'当前计划下一步'});await nextActions.getByRole('button',{name:'核对实际生产资料',exact:true}).waitFor();await nextActions.getByRole('button',{name:'查看已保存措施与反馈',exact:true}).waitFor();await nextActions.getByRole('button',{name:'查看本季经营记录',exact:true}).waitFor();assert([3,4].includes(await nextActions.getByRole('button').count()));assert.equal(customerNavWrites,0);page.off('request',customerNavWatch);console.log('PASS PRODUCT_MANAGER_DISCOVER_SAVED_PLAN_AND_WORK_DIRECT_NO_WRITE_TEST_ONLY');
    await tab('计划');
    await page.getByText('目标总产量：1,000 t（经理声明目标，非科学预测）',{exact:true}).waitFor();
    assert.equal(await page.getByLabel('计划计量含水率 %',{exact:true}).inputValue(),'');
    // A manager unable to find technical history can reach the existing evidence directly from the saved plan.
    let basisNavigationWrites=0;const watchBasisNavigation=r=>{if(r.url().startsWith(origin+'/api/v1/manager/')&&r.method()!=='GET')basisNavigationWrites++;};page.on('request',watchBasisNavigation);
    await page.getByRole('region',{name:'当前方案所依据的资料',exact:true}).getByRole('button',{name:'查看或更新计划决策依据',exact:true}).click();
    const visibleBasis=page.getByRole('region',{name:'当前计划决策依据',exact:true});
    await visibleBasis.getByRole('button',{name:'保存新的决策时点',exact:true}).waitFor({state:'visible'});
    await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='当前计划决策依据');
    await visibleBasis.getByRole('region',{name:'决策时天气参考',exact:true}).waitFor({state:'visible'});
    assert.equal(await page.getByText('已保存资料编号：'+basis.fact_id,{exact:true}).isVisible(),false);
    await page.getByText('技术追溯与历史资料',{exact:true}).click();
    await page.getByText('已保存资料编号：'+basis.fact_id,{exact:true}).waitFor();
    await tab('计划');
    const traceLink=page.getByRole('region',{name:'当前生产计划'}).getByRole('button',{name:'查看决策依据与技术追溯',exact:true});
    await traceLink.click();
    await page.getByText('已保存资料编号：'+basis.fact_id,{exact:true}).waitFor({state:'visible'});
    await page.waitForFunction(()=>document.activeElement?.textContent==='技术追溯与历史资料');
    await visibleBasis.getByRole('button',{name:'查看田块当前天气与卫星影像',exact:true}).click();
    await page.getByRole('region',{name:'田块天气和卫星监测',exact:true}).waitFor();
    assert.equal(await page.getByLabel('已有经营计划',{exact:true}).inputValue(),program.payload.program_id);
    await tab('计划',false);
    assert.equal(basisNavigationWrites,0);page.off('request',watchBasisNavigation);
    console.log('PASS PRODUCT_MANAGER_DIRECT_PLAN_BASIS_NAVIGATION_AND_VISIBLE_REFERENCE_NO_WRITE_TEST_ONLY');
    console.log('PASS PRODUCT_W1_BROWSER_SINGLE_CROP_100HA_1000T_UNKNOWN_MOISTURE_RELOGIN_TEST_ONLY');
    if(joint.r2.intake){
     await joint.r2.intake.enable();await tab('资料',false);
     const box=page.getByRole('region',{name:'生产资料录入'}),arable=box.getByRole('region',{name:'实际可耕面积',exact:true});
     const inputsPath=root+'/seasons/'+program.payload.season_id+'/production-inputs';
     const fillSource=async(panel,source,day='2026-01-01')=>{await panel.getByLabel('资料来源或凭证名称',{exact:true}).fill(source);await panel.getByLabel('资料日期',{exact:true}).fill(day);};
     const saveInput=async(panel,path=inputsPath)=>{const x=await receive('POST',path,()=>panel.getByRole('button',{name:'保存资料',exact:true}).click());assert.ok(x.fact_id);await panel.getByText('已保存并回读确认',{exact:true}).waitFor();return x;};
     await arable.getByRole('button',{name:'录入资料',exact:true}).click();await arable.getByLabel('实际可耕面积 ha',{exact:true}).fill('98');await fillSource(arable,'TEST_ONLY isolated survey');
     const archived=await page.evaluate(p=>fetch(p).then(r=>r.json()),root+'/asset-archive');assert.ok(archived.item.current.fact_id);
     await arable.getByRole('button',{name:'引用当前长期档案',exact:true}).click();await arable.getByText('已选择长期档案，尚未保存。',{exact:true}).waitFor();await arable.getByRole('button',{name:'采用档案可耕面积',exact:true}).click();assert.equal(await arable.getByLabel('实际可耕面积 ha',{exact:true}).inputValue(),'97');await arable.getByLabel('实际可耕面积 ha',{exact:true}).fill('98');
     const first=await saveInput(arable);const linked=await page.evaluate(p=>fetch(p).then(r=>r.json()),inputsPath);assert.equal(linked.item.current.intent.long_term_archive_fact_id,archived.item.current.fact_id);await arable.getByRole('button',{name:'更正资料',exact:true}).click();await arable.getByLabel('实际可耕面积 ha',{exact:true}).fill('97');await arable.getByLabel('本次更正原因',{exact:true}).fill('TEST_ONLY correction');const second=await saveInput(arable);assert.notEqual(first.fact_id,second.fact_id);await arable.getByRole('region',{name:'当前保存资料'}).getByText('实际可耕面积：97 ha',{exact:true}).waitFor();await arable.getByText('资料版本与更正历史',{exact:true}).click();await arable.getByText('实际可耕面积：98 ha',{exact:true}).waitFor();await arable.getByText('资料版本与更正历史',{exact:true}).click();
     await box.getByRole('button',{name:'种子资料',exact:true}).click();const seed=box.getByRole('region',{name:'种子资料',exact:true});await seed.getByRole('button',{name:'录入资料',exact:true}).click();await seed.getByLabel('品种正式名称',{exact:true}).fill('TEST_ONLY seed');await fillSource(seed,'TEST_ONLY supplier label');await seed.getByLabel('本次更正原因',{exact:true}).fill('TEST_ONLY add seed');await saveInput(seed);
     await box.getByRole('button',{name:'实际供水资料',exact:true}).click();const water=box.getByRole('region',{name:'实际供水资料',exact:true});await water.getByRole('button',{name:'录入资料',exact:true}).click();await water.getByRole('button',{name:'引用当前长期档案',exact:true}).click();await water.getByRole('button',{name:'采用设施声明作为本季录入起点',exact:true}).click();assert.equal(await water.getByLabel('供水来源',{exact:true}).inputValue(),'TEST_ONLY supply');assert.equal(await water.getByLabel('供水流量 m³/h',{exact:true}).inputValue(),'200');assert.equal(await water.getByLabel('每日可供水小时',{exact:true}).inputValue(),'');await water.getByLabel('每日可供水小时',{exact:true}).fill('10');await water.getByLabel('覆盖面积 ha',{exact:true}).fill('100');await water.getByLabel('可供水开始日期',{exact:true}).fill('2028-04-01');await water.getByLabel('可供水结束日期',{exact:true}).fill('2028-10-01');await fillSource(water,'TEST_ONLY supply declaration');await water.getByLabel('本次更正原因',{exact:true}).fill('TEST_ONLY add water');await saveInput(water);
     const preserved=await page.evaluate(p=>fetch(p).then(r=>r.json()),inputsPath);assert.equal(preserved.item.current.intent.long_term_archive_fact_id,archived.item.current.fact_id);console.log('PASS PRODUCT_EXPLICIT_LONG_TERM_ARCHIVE_SEASON_REFERENCE_PRESERVED_TEST_ONLY');
     joint.r2.intake.revoke();await water.getByRole('button',{name:'重新读取资料',exact:true}).click();await water.getByText('当前没有此项资料的授权',{exact:true}).waitFor();assert.equal(await water.getByText(/供水来源：TEST_ONLY supply/).count(),0);joint.r2.intake.restore();
     await page.getByRole('button',{name:'重新读取作物季档案',exact:true}).click();await box.getByRole('button',{name:'历史生产实绩',exact:true}).click();await box.getByLabel('资料所属作物季',{exact:true}).selectOption(joint.r2.intake.season);
     const hist=box.getByRole('region',{name:'历史生产实绩',exact:true});await hist.getByRole('button',{name:'录入资料',exact:true}).click();await hist.getByLabel('实际收获商品',{exact:true}).fill('TEST_ONLY grain');await hist.getByLabel('实际播种日期',{exact:true}).fill('2024-04-10');await hist.getByLabel('实际收获日期',{exact:true}).fill('2024-10-10');await hist.getByLabel('实际播种面积 ha',{exact:true}).fill('98');await hist.getByLabel('实际收获面积 ha',{exact:true}).fill('97');await hist.getByLabel('实际收获重量',{exact:true}).fill('800');await hist.getByLabel('重量单位',{exact:true}).selectOption('t');await fillSource(hist,'TEST_ONLY historical fixture','2024-10-11');await saveInput(hist,root+'/historical-production/'+joint.r2.intake.season);
     await hist.getByRole('button',{name:'返回当前生产计划',exact:true}).click();await page.getByText('计划版本与历史',{exact:true}).waitFor();
     const savedConditions=page.getByRole('region',{name:'当前计划的实际生产资料'});await savedConditions.getByText(/计划面积超过已声明可耕面积/).waitFor();await savedConditions.getByText(/TEST_ONLY seed/).waitFor();await savedConditions.getByText(/2,000 m³\/day/).waitFor();const archiveSummary=savedConditions.getByRole('region',{name:'本季引用的长期生产资料'});await archiveSummary.getByText(/土地使用：TEST_ONLY lease/).waitFor();await archiveSummary.getByText(/测绘资料：2026-01-01/).waitFor();await archiveSummary.getByText(/供水设施：TEST_ONLY supply/).waitFor();
     const o5=page.getByRole('region',{name:'耕种前准备计划',exact:true});
     await o5.getByText('已读取当前计划及已授权来源',{exact:true}).waitFor();await o5.getByRole('heading',{name:'整地播种',exact:true}).waitFor();await o5.getByRole('heading',{name:'生育期管理',exact:true}).waitFor();await o5.getByRole('heading',{name:'成熟与收获',exact:true}).waitFor();
     await o5.getByText('可先保存生产计划及工作草案。缺失资源条件不视作零库存，不代表可实施，也不会自动分配或扣减。',{exact:true}).waitFor();
     await o5.getByText('计划面积超过声明可耕面积',{exact:true}).waitFor();await o5.getByText(/TEST_ONLY seed/).waitFor();await o5.getByText(/声明容量 2,000 m³\/day/).waitFor();
     let projectionWrites=0;const observeProjection=r=>{if(['POST','PUT','PATCH','DELETE'].includes(r.method())&&r.url().includes(root))projectionWrites++;};page.on('request',observeProjection);
     await o5.getByLabel('选择参考历史作物季',{exact:true}).selectOption(joint.r2.intake.season);await o5.getByText(/选定历史季：TEST_ONLY grain/).waitFor();assert.equal(projectionWrites,0);page.off('request',observeProjection);
     console.log('PASS PRODUCT_MANAGER_NATIVE_INTAKE_SAVE_CORRECT_REVOKE_AND_RETURN_PLAN_TEST_ONLY');console.log('PASS PRODUCT_PLAN_CONSUMES_CURRENT_SEASON_DECLARATIONS_WITHOUT_PROMOTION_TEST_ONLY');console.log('PASS PRODUCT_O5_NATIVE_PHASES_AND_EXPLICIT_HISTORY_READ_ONLY_TEST_ONLY');
    }
    if(joint.r2.w3){
     const before=await joint.r2.w3.factCount(),path=root+'/programs/'+program.payload.program_id+'/water-reference';
     await tab('资源');
     assert.equal(await page.getByLabel('季节蒸散参考情景').isVisible(),false);
     await page.getByText('高级参考：供水情景计算（选用）',{exact:true}).click();
     const panel=page.getByRole('region',{name:'季节水分与供水资源参考'});
     const eta=panel.getByLabel('季节蒸散参考情景'),flow=panel.getByLabel('声明供水流量 m³/h'),hours=panel.getByLabel('声明每日可供水小时');
     const calculate=()=>receive('POST',path,()=>panel.getByRole('button',{name:'计算水分与供水参考',exact:true}).click());
     await panel.waitFor();await flow.fill('200');await hours.fill('10');
     const supplyOnly=await receive('POST',path,()=>panel.getByRole('button',{name:'计算声明供水容量',exact:true}).click());
     assert.equal(supplyOnly.supply.volume_m3_per_day,2000);
     await panel.getByText('每日理论供水：2,000 m³/day',{exact:true}).waitFor();
     assert.equal(await panel.getByText(/情景产量：/).isVisible(),false);
     await page.getByText('独立研究情景 · TEST_ONLY（非经理生产参数）',{exact:true}).click();
     for(const [e,y,total] of [[480,9,900],[520,10,1000],[540,10.5,1050]]){
      await eta.selectOption(String(e));const x=await calculate();
      assert.equal(x.program_fact_id,program.fact_id);assert.equal(x.seasonal.input.eta_mm,e);assert.equal(x.seasonal.input.area_ha,100);assert.equal(x.seasonal.ya_t_per_ha,y);assert.equal(x.seasonal.total_yield_t,total);
      assert.equal(x.seasonal.field_forecast,false);assert.equal(x.supply.volume_m3_per_day,2000);assert.equal(x.supply.equivalent_depth_mm_per_day,2);assert.equal(x.supply.actual_et_mm_per_day,null);assert.equal(x.supply.water_demand_mm_per_day,null);
      await panel.getByText('情景产量：'+y.toLocaleString('zh-CN')+' t/ha · '+total.toLocaleString('zh-CN')+' t',{exact:true}).waitFor();
      await panel.getByText('每日理论供水：2,000 m³/day',{exact:true}).waitFor();
      await panel.getByText('计划面积等效水深：2 mm/day',{exact:true}).waitFor();
     }
     await flow.fill('100');const smaller=await calculate();assert.equal(smaller.supply.volume_m3_per_day,1000);assert.equal(smaller.supply.equivalent_depth_mm_per_day,1);assert.equal(smaller.seasonal.ya_t_per_ha,10.5);
     await panel.getByText('每日理论供水：1,000 m³/day',{exact:true}).waitFor();
     await hours.fill('');const missing=await calculate();assert.equal(missing.supply.volume_m3_per_day,null);assert.equal(missing.supply.equivalent_depth_mm_per_day,null);
     await panel.getByText('每日理论供水：未知',{exact:true}).waitFor();
     await hours.fill('0');const zero=await calculate();assert.equal(zero.supply.volume_m3_per_day,0);assert.equal(zero.supply.equivalent_depth_mm_per_day,0);
     await panel.getByText('每日理论供水：0 m³/day',{exact:true}).waitFor();
     await hours.fill('25');assert.equal(await panel.getByRole('button',{name:'计算水分与供水参考',exact:true}).isDisabled(),true);
     await joint.r2.w3.probe(program);
     assert.equal(await joint.r2.w3.factCount(),before);
     console.log('PASS PRODUCT_W3_BROWSER_REAL_SEASONAL_REFERENCE_SUPPLY_RECALCULATION_AND_NO_FACT_MUTATION_TEST_ONLY');
    }
    if(joint.r2.w2){
     const programPath=root+'/programs/'+program.payload.program_id,workPath=programPath+'/soil-work';
     const diagnosis=page.getByRole('region',{name:'土壤酸度参考诊断'});
     const draft=async(reason)=>{
      await tab('工作');
      const backToWork=page.getByRole('button',{name:'返回工作清单',exact:true});
      if(await backToWork.isVisible())await backToWork.click();
      const rows=await receive('GET',workPath,()=>page.getByRole('button',{name:'刷新工作与反馈',exact:true}).click());
      if(reason)await page.getByLabel('资料需求原因',{exact:true}).fill(reason);
      else assert.match(await page.getByLabel('资料需求原因',{exact:true}).inputValue(),/补测缓冲 pH 或石灰需求/);
      await page.getByLabel('预计开始日期',{exact:true}).fill('2028-03-01');await page.getByLabel('预计完成日期',{exact:true}).fill('2028-03-05');await page.getByLabel('所需资源（可选）',{exact:true}).fill('TEST_ONLY laboratory quotation');
      const w=await receive('POST',workPath,()=>page.getByRole('button',{name:'确认并保存资料工作草案',exact:true}).click());
      assert.deepEqual(w.draft.declared_work_window,{start_date:'2028-03-01',end_date:'2028-03-05'});assert.equal(w.draft.declared_resource_need,'TEST_ONLY laboratory quotation');assert.equal(w.draft.work_window_semantics,'MANAGER_DECLARED_NOT_SCIENTIFIC_WINDOW');assert.equal(w.draft.resource_need_semantics,'DECLARED_NOT_RESERVED_OR_CONFIRMED');
      assert.equal(w.draft.action_authority,false);
      await page.getByRole('button',{name:'回读修订记录',exact:true}).waitFor();
      await page.getByText('预计工作日期：2028-03-01 — 2028-03-05（经理安排）',{exact:true}).waitFor();await page.getByText('资源需求：TEST_ONLY laboratory quotation（未预约、未确认可用）',{exact:true}).waitFor();console.log('PASS PRODUCT_WORK_WINDOW_RESOURCE_NEED_BROWSER_TEST_ONLY');
      await page.waitForFunction(id=>document.querySelector('select[aria-label="已保存资料工作"]')?.value===id,w.fact_id);
      assert.ok(!rows.some(x=>x.fact_id===w.fact_id));return w;
     };
     const nextAndCapture=async(work,report,revise)=>{
      if(!revise){
       await tab('工作');await page.getByRole('button',{name:'刷新已确认报告',exact:true}).click();
       await page.getByLabel('选择已确认报告',{exact:true}).selectOption(report.document_id+':'+report.revision+':'+report.candidate_sha256);
       const capturedResponse=page.waitForResponse(r=>r.url()===origin+root+'/decision-bases'&&r.request().method()==='POST'&&!!r.request().postDataJSON()?.soil_report);
       const next=await receive('PUT',programPath,()=>page.getByRole('button',{name:'采用报告并更新计划依据',exact:true}).click());
       assert.equal(next.payload.revision.previous_fact_id,work.draft.program_fact_id);
       const response=await capturedResponse;assert.equal(response.status(),200,await response.text());const captured=(await response.json()).item;
       assert.equal(captured.basis.program_fact_id,next.fact_id);assert.equal(captured.basis.manager_soil_report.confirmation_fact_id,report.confirmation_fact_id);assert.equal(captured.basis.manager_soil_report.revision,report.revision);assert.equal(captured.basis.manager_soil_diagnosis.result.status,'REFERENCE_EVALUATED');
       await diagnosis.waitFor();return {next,captured};
      }
      await tab('计划');
      if(revise){
       const constraint=page.getByLabel('季节灌溉目标 mm',{exact:true});
       if(!await constraint.isVisible())await constraints();
       await constraint.fill('0');
       await (await optionalPlanInput(page,'种子标签品种代码',{exact:true})).fill('TEST_ONLY-W2-REVISED-VARIETY');
      }
      const next=await receive('PUT',programPath,()=>page.getByRole('button',{name:'保存新版本',exact:true}).click());
      assert.equal(next.payload.revision.previous_fact_id,work.draft.program_fact_id);
      await page.getByText('已保存计划及当前版本的决策资料。科学或资源依据可能仍不完整。',{exact:true}).waitFor();
      await tab('工作');await page.getByRole('button',{name:'刷新已确认报告',exact:true}).click();
      await page.getByLabel('选择已确认报告',{exact:true}).selectOption(report.document_id+':'+report.revision+':'+report.candidate_sha256);
      const captured=await receive('POST',root+'/decision-bases',()=>page.getByRole('button',{name:'保存报告对应的后继依据',exact:true}).click());
      assert.equal(captured.basis.program_fact_id,next.fact_id);
      assert.equal(captured.basis.manager_soil_report.confirmation_fact_id,report.confirmation_fact_id);
      assert.equal(captured.basis.manager_soil_report.revision,report.revision);
      assert.equal(captured.basis.manager_soil_diagnosis.result.status,'REFERENCE_EVALUATED');
      await tab('科学');await diagnosis.waitFor();
      return {next,captured};
     };
     const feedback=async(work,captured,decision)=>{
      await tab('工作');
      const path=workPath+'/'+work.fact_id+'/feedback';
      await page.getByLabel('计划处理方式',{exact:true}).selectOption(decision);
      await page.getByLabel('修订或维持理由',{exact:true}).fill(decision==='REVISE'?'TEST_ONLY revise declared constraint, not an irrigation prescription':'TEST_ONLY maintain plan after corrected reference report');
      const saved=await receive('POST',path,()=>page.getByRole('button',{name:'确认并保存计划反馈',exact:true}).click());
      assert.equal(saved.feedback.scientific_consumption,'TEST_ONLY_REFERENCE_EVALUATED');
      assert.equal(saved.feedback.soil_diagnosis.result_sha256,captured.basis.manager_soil_diagnosis.result.result_sha256);
      assert.equal(saved.feedback.successor_basis_fact_id,captured.fact_id);
      await page.getByText(decision==='REVISE'?/经理反馈：修订计划/:/经理反馈：维持计划/).waitFor();return {path,saved};
     };
     const firstWork=await draft('TEST_ONLY obtain exact soil report');
     await tab('总览');await page.getByRole('button',{name:'查看整季生产方案',exact:true}).click();await page.getByRole('region',{name:'耕种前准备计划'}).getByText(firstWork.draft.reason,{exact:true}).waitFor();
     if(process.env.P6_KNMI_HISTORY_SOURCE&&process.env.RUNNER_TEMP)await page.screenshot({path:resolve(process.env.RUNNER_TEMP,'manager-preseason-work.png'),fullPage:true});
     await page.getByRole('region',{name:'耕种前准备计划'}).getByText(/已保存草案 · 未派发/).waitFor();
     const low=await joint.r2.w2.addReport(5.2,null);
     const lo=await nextAndCapture(firstWork,low,true);
     assert.equal(lo.next.payload.variety_code,'TEST_ONLY-W2-REVISED-VARIETY');
     const loResult=lo.captured.basis.manager_soil_diagnosis.result;
     assert.equal(loResult.assessments[0].diagnosis,'LOW_PH_RISK');assert.equal(loResult.candidate_work.length,1);
     await diagnosis.getByText(/pH 5\.2.*低 pH 风险/).waitFor();
     await page.getByRole('region',{name:'生产条件评估摘要'}).getByText('待处理补测候选：1 项（非执行任务）。',{exact:true}).waitFor();
     const firstFeedback=await feedback(firstWork,lo.captured,'REVISE');
     assert.equal(firstFeedback.saved.feedback.decision_fields_version,'DECLARED_PROGRAM_INPUTS_WITH_VARIETY_V1');
     await tab('科学');await diagnosis.getByRole('button',{name:'采用此资料需求',exact:true}).click();
     assert.equal(await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'工作安排',exact:true}).getAttribute('aria-pressed'),'true');
     const secondWork=await draft(null);assert.equal(secondWork.draft.basis_fact_id,lo.captured.fact_id);
     // Use the ordinary Manager report revision form and independent native readback.
     await tab('资料');
     await page.getByRole('region',{name:'生产计划报告引用'}).getByText(/引用仍对应当前有效报告/).waitFor();
     await page.getByLabel('报告用途',{exact:true}).selectOption(low.document_id);
     const csv='sample_id,sampled_on,latitude_deg,longitude_deg,depth_top_cm,depth_bottom_cm,analyte,value,unit,method\nw2-browser-s1,2026-01-01,39.005,-75.495,0,20,ph_water,6.2,pH,water_1_1\n';
     await page.getByLabel('CSV',{exact:true}).setInputFiles({name:'test-only-browser-corn-ph.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
     const soil='/api/v1/fields/'+field+'/soil-documents';
     const uploadResponse=page.waitForResponse(r=>r.url()===origin+soil&&r.request().method()==='POST');
     await page.getByRole('button',{name:'上传原始资料',exact:true}).click();
     const uploaded=await uploadResponse;assert.equal(uploaded.status(),200,await uploaded.text());const revision=await uploaded.json();
     assert.equal(revision.revision,low.revision+1);assert.equal(revision.previous_original_sha256,low.original_sha256);
     await page.getByText('已保存报告版本并核对原件；请核对提取记录后确认。',{exact:true}).waitFor();
     await page.getByRole('region',{name:'生产计划报告引用'}).getByText(/引用为历史或当前不可用报告/).waitFor();
     const newReport=page.getByRole('article',{name:'土壤报告版本'}).filter({hasText:'版本 '+revision.revision});
     await newReport.getByText('待确认',{exact:false}).first().waitFor();
     const confirmationResponse=page.waitForResponse(r=>r.url()===origin+soil+'/'+low.document_id+'/confirm'&&r.request().method()==='POST');
     await newReport.getByRole('button',{name:'确认报告记录（不是科学认证）',exact:true}).click();
     const confirmed=await confirmationResponse;assert.equal(confirmed.status(),200,await confirmed.text());const confirmation=await confirmed.json();
     await page.getByText('报告确认已完成原生回读；尚非科学评价。',{exact:true}).waitFor();
     const reports=await page.evaluate(p=>fetch(p).then(r=>r.json()),soil);
     const corrected=reports.documents.find(d=>d.document_id===low.document_id&&d.revision===revision.revision);
     assert.equal(corrected.confirmation_fact_id,confirmation.confirmation_fact_id);assert.equal(corrected.current_context_eligible,true);
     assert.equal(reports.documents.find(d=>d.document_id===low.document_id&&d.revision===low.revision).current_context_eligible,false);
     console.log('PASS PRODUCT_SOIL_CORRECTION_CONFIRM_NATIVE_READBACK_AND_HISTORICAL_PLAN_REFERENCE_TEST_ONLY');
     const hi=await nextAndCapture(secondWork,corrected,false);
     assert.equal(hi.next.payload.variety_code,lo.next.payload.variety_code);
     const hiResult=hi.captured.basis.manager_soil_diagnosis.result;
     assert.equal(hiResult.assessments[0].diagnosis,'AT_OR_ABOVE_TARGET_PH');assert.equal(hiResult.candidate_work.length,0);
     assert.notEqual(hiResult.result_sha256,loResult.result_sha256);
     await diagnosis.getByText(/pH 6\.2.*达到或高于参考目标 pH/).waitFor();
     await diagnosis.getByText(/此参考规则未触发补充检测候选/).waitFor();
     await page.getByRole('region',{name:'生产条件评估摘要'}).getByText('待处理补测候选：0 项（非执行任务）。',{exact:true}).waitFor();
     const secondFeedback=await feedback(secondWork,hi.captured,'MAINTAIN');
     assert.equal(await page.getByLabel('资料需求原因',{exact:true}).isVisible(),false);
     await page.getByRole('button',{name:'返回工作清单',exact:true}).click();
     await page.getByRole('button',{name:'刷新工作与反馈',exact:true}).click();
     const workSummary=page.getByRole('region',{name:'准备工作反馈清单'});
     await workSummary.getByText('报告版本 '+low.revision+' · 修订计划',{exact:true}).waitFor();
     await workSummary.getByText('报告版本 '+corrected.revision+' · 维持计划',{exact:true}).waitFor();
     // Shared progress follows exact persisted feedback across customer sections.
     await tab('资料');
     const progressToggle=page.getByText('资料工作与修订记录',{exact:true});
     await progressToggle.waitFor();
     const progress=page.getByRole('region',{name:'生产资料与决策进度',includeHidden:true});
     assert.equal(await progress.isVisible(),false);
     await progressToggle.click();
     await progress.getByText(new RegExp("关联资料：.*V"+low.revision+".*历史或当前不可用")).waitFor();
     await progress.getByText(new RegExp("关联资料：.*V"+corrected.revision+".*当前有效")).waitFor();
     const firstProgress=progress.locator('article').filter({hasText:firstWork.draft.reason});
     await firstProgress.getByRole('button',{name:'查看关联计划与决策依据',exact:true}).click();
     await page.getByRole('region',{name:'土壤酸度参考诊断'}).filter({hasText:'pH 5.2'}).waitFor();
     await page.getByText('上一版本品种代码（经理声明）：TEST_ONLY-W2-REVISED-VARIETY',{exact:true}).waitFor();
     await tab('工作');await page.getByLabel('已保存资料工作',{exact:true}).selectOption(secondWork.fact_id);
     await page.getByRole('region',{name:'资料工作与报告'}).getByText(/经理反馈：维持计划/).waitFor();
     assert.equal(await page.getByRole('button',{name:'确认并保存计划反馈',exact:true}).count(),0);
     console.log('PASS PRODUCT_WORK_REPORT_DECISION_EXACT_HISTORY_CROSS_PANEL_TEST_ONLY');
     console.log('PASS PRODUCT_SCIENCE_WORK_FEEDBACK_SUMMARY_NATIVE_READ_TEST_ONLY');
     await page.getByRole('button',{name:'退出登录',exact:true}).click();
     if(joint.realGateway)await page.waitForURL(origin+'/auth/logged-out');
     await page.goto(origin+'/manager');await page.getByRole('link',{name:'经理登录'}).waitFor();
     assert.equal(await page.evaluate(p=>fetch(p).then(r=>r.status),root+'/decision-bases/'+lo.captured.fact_id),401);
     await begin();await tab('计划',false);await page.getByLabel('已有经营计划',{exact:true}).selectOption(program.payload.program_id);
     await tab('科学');await diagnosis.getByText(/pH 6\.2.*达到或高于参考目标 pH/).waitFor();
     await tab('计划');await page.getByText('计划版本与历史',{exact:true}).click();
     await page.getByRole('button',{name:'回读上一版本',exact:true}).click();
     await page.getByRole('button',{name:'查看上一版本决策资料',exact:true}).click();
     await page.getByRole('region',{name:'土壤酸度参考诊断'}).filter({hasText:'pH 5.2'}).getByText(/低 pH 风险/).waitFor();
     await tab('工作');await page.getByRole('button',{name:'刷新工作与反馈',exact:true}).click();
     for(const [work,record] of [[firstWork,firstFeedback],[secondWork,secondFeedback]]){
      await page.getByLabel('已保存资料工作',{exact:true}).selectOption(work.fact_id);
      const reread=await receive('GET',record.path,()=>page.getByRole('button',{name:'回读修订记录',exact:true}).click());
      assert.deepEqual(reread.feedback,record.saved.feedback);
      await page.getByText(/已记录隔离测试参考诊断/).waitFor();
     }
     if(customerCapture){
      // Concentrated read-only customer page evidence, using the explicit R2 build.
      let writes=0;const watch=r=>{if(r.url().startsWith(origin+'/api/v1/')&&r.method()!=='GET')writes++;};page.on('request',watch);
      const capture=async(name)=>{
       await page.evaluate(()=>document.fonts.ready);
       const layout=await page.evaluate(()=>({viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,title:document.title}));
       await page.screenshot({path:resolve(process.env.RUNNER_TEMP,'manager-customer-'+name+'.png'),fullPage:true});
       console.log('PRODUCT_CUSTOMER_PAGE_CAPTURE',JSON.stringify({name,...layout}));
       assert.ok(layout.documentWidth<=layout.viewport,'Horizontal overflow on '+name);
      };
      await tab('工作');await page.getByRole('region',{name:'资料工作与报告'}).getByText(/经理反馈：维持计划/).waitFor();await capture('07-work-detail');
      await page.getByRole('button',{name:'返回工作清单',exact:true}).click();
      await page.getByRole('button',{name:'刷新工作与反馈',exact:true}).click();await page.getByRole('region',{name:'准备工作反馈清单'}).getByText('报告版本 '+corrected.revision+' · 维持计划',{exact:true}).waitFor();
      await capture('06-work-list');
      await tab('总览');await capture('01-overview');await page.getByRole('button',{name:'查看整季生产方案',exact:true}).click();await page.getByRole('region',{name:'耕种前准备计划'}).getByText(/隔离参考诊断：.*pH 6\.2/).waitFor();
      await tab('田块档案');await page.getByRole('region',{name:'已登记边界预览'}).waitFor();await capture('02-land');
      await tab('计划',false);await page.getByRole('heading',{name:'生产计划 · 阶段与工作',exact:true}).waitFor();await capture('03-plan');
      await tab('资料');await page.getByRole('region',{name:'生产计划报告引用'}).getByText(/引用仍对应当前有效报告/).waitFor();await page.getByRole('article',{name:'土壤报告版本'}).filter({hasText:'版本 '+corrected.revision}).waitFor();await capture('04-data');
      await tab('资源');await page.getByRole('region',{name:'资源约束',exact:true}).waitFor();await capture('05-resources');
      await tab('科学');await diagnosis.getByText(/pH 6\.2.*达到或高于参考目标 pH/).waitFor();await capture('08-science');
      const viewport=page.viewportSize();await page.setViewportSize({width:390,height:844});await capture('09-mobile-science');await tab('总览');await capture('10-mobile-overview');
      await farmGo('资源资产');
      if(joint.r2.resources)await page.getByRole('region',{name:'田块设备档案'}).getByText('授权范围内未返回当前绑定设备。',{exact:true}).waitFor();
      assert.equal(await fieldNav.isVisible(),false);
      await capture('11-mobile-farm-resources');
      if(viewport)await page.setViewportSize(viewport);
      await capture('12-farm-resources');
      await farmGo('农场总览');
      const home=page.getByRole('region',{name:'农场总览',exact:true});
      await home.getByText(/块已显示/).waitFor();
      await home.getByRole('button',{name:'查看工作 ›',exact:true}).first().waitFor();
      await capture('13-farm-overview');
      await page.setViewportSize({width:390,height:844});await capture('14-mobile-farm-overview');
      if(viewport)await page.setViewportSize(viewport);
      await farmGo('田块');await enterField();
      await tab('工作');await page.getByLabel('已保存资料工作',{exact:true}).selectOption(secondWork.fact_id);await page.getByRole('button',{name:'回读修订记录',exact:true}).click();await page.getByText(/经理反馈：维持计划/).waitFor();
      assert.equal(writes,0);page.off('request',watch);
      console.log('PASS PRODUCT_CUSTOMER_PAGE_READONLY_CAPTURE_TEST_ONLY');
     }
     if(joint.r2.w3){
      await tab('资源');
      const waterPlan=page.getByRole('region',{name:'本季用水计划'});
      await waterPlan.getByLabel('计划季灌溉目标 mm',{exact:true}).fill('200');
      await waterPlan.getByLabel('计划每日灌溉上限 mm',{exact:true}).fill('1.5');
      let keptWater=false;
      page.once('dialog',async dialog=>{keptWater=dialog.type()==='confirm'&&dialog.message().includes('用水计划');await dialog.dismiss();});
      await tab('总览');assert.ok(keptWater);
      assert.equal(await waterPlan.getByLabel('计划季灌溉目标 mm').inputValue(),'200');
      console.log('PASS PRODUCT_CANCEL_NAVIGATION_PRESERVES_WATER_DRAFT_TEST_ONLY');
      await waterPlan.getByText('拟声明季节水量：200,000 m³/season；拟声明每日上限：1,500 m³/day。',{exact:true}).waitFor();
      const revised=await receive('PUT',programPath,()=>waterPlan.getByRole('button',{name:'保存本季用水计划',exact:true}).click());
      assert.equal(revised.payload.revision.previous_fact_id,hi.captured.basis.program_fact_id);
      assert.equal(revised.payload.targets.seasonal_irrigation_mm,200);assert.equal(revised.payload.constraints.max_irrigation_mm_per_day,1.5);assert.equal(revised.payload.targets.yield_kg_per_ha,10000);
      await waterPlan.getByText('已保存季节水量：200,000 m³/season；已保存每日上限：1,500 m³/day。',{exact:true}).waitFor();
      await tab('科学');await diagnosis.getByText(/pH 6\.2.*达到或高于参考目标 pH/).waitFor();
      const exactBasis=await page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),programPath+'/versions/'+revised.fact_id+'/decision-bases');
      assert.equal(exactBasis.basis.manager_soil_report.document_id,corrected.document_id);assert.equal(exactBasis.basis.manager_soil_report.revision,corrected.revision);
      await tab('资源');await page.getByText('高级参考：供水情景计算（选用）',{exact:true}).click();const supply=page.getByRole('region',{name:'季节水分与供水资源参考'});
      await supply.getByLabel('声明供水流量 m³/h').fill('200');await supply.getByLabel('声明每日可供水小时').fill('10');
      await receive('POST',programPath+'/water-reference',()=>supply.getByRole('button',{name:'计算声明供水容量',exact:true}).click());
      await supply.getByText('按设施声明和已保存每日上限取较小值：1.5 mm/day（仅理论上界，非实际可用量或科学需水）。',{exact:true}).waitFor();
      await tab('工作');await page.getByLabel('已保存资料工作',{exact:true}).selectOption(secondWork.fact_id);await page.getByRole('button',{name:'回读修订记录',exact:true}).click();await page.getByText(/经理反馈：维持计划/).waitFor();
      console.log('PASS PRODUCT_WATER_PLAN_NATIVE_REVISION_RETAINED_SOIL_AND_FEEDBACK_TEST_ONLY');
     }
     // An ordinary manager can transcribe an already-held result without preparing a CSV.
     // Retain the two earlier original-file reports, work links and plan history unchanged.
     await tab('资料');
     await page.getByLabel('报告用途',{exact:true}).selectOption('');
     await page.getByRole('button',{name:'人工录入检测资料',exact:true}).click();
     await page.getByLabel('来源说明',{exact:true}).fill('TEST_ONLY manual transcription source record');
     const manual=page.getByRole('region',{name:'人工录入检测资料'});
     let cancelled=false;
     page.once('dialog',async dialog=>{cancelled=dialog.type()==='confirm'&&dialog.message().includes('土检资料');await dialog.dismiss();});
     await tab('总览');assert.ok(cancelled);assert.equal(await manual.isVisible(),true);
     assert.equal(await page.getByLabel('来源说明',{exact:true}).inputValue(),'TEST_ONLY manual transcription source record');
     console.log('PASS PRODUCT_CANCEL_NAVIGATION_PRESERVES_SOIL_DRAFT_TEST_ONLY');
     for(const [label,value] of [['样本编号','w2-manual-s1'],['采样日期','2026-01-01'],['纬度（WGS84）','39.005'],['经度（WGS84）','-75.495'],['深度起点 cm','0'],['深度终点 cm','20'],['实测记录数值','3.2']])await manual.getByLabel(label,{exact:true}).fill(value);
     await manual.getByLabel('指标、单位与检测方法',{exact:true}).selectOption('organic_matter');
     assert.equal(await manual.getByRole('button',{name:'保存人工录入资料',exact:true}).isDisabled(),true);
     await manual.getByLabel('已按真实来源核对数值、单位、方法及采样信息',{exact:true}).check();
     const manualPending=page.waitForResponse(r=>r.url()===origin+soil&&r.request().method()==='POST');
     await manual.getByRole('button',{name:'保存人工录入资料',exact:true}).click();
     const manualResponse=await manualPending;assert.equal(manualResponse.status(),200,await manualResponse.text());const manualSaved=await manualResponse.json();
     assert.equal(manualSaved.original_name,'manager-transcription.csv');assert.equal(manualSaved.source_label,'经理人工转录（非实验室原件）：TEST_ONLY manual transcription source record');
     await page.getByText('已保存人工录入资料并核对回读；请核对记录后确认。',{exact:true}).waitFor();
     const manualCard=page.getByRole('article',{name:'土壤报告版本'}).filter({hasText:'manager-transcription.csv'});
     await manualCard.getByText('w2-manual-s1',{exact:true}).waitFor();
     const manualConfirm=page.waitForResponse(r=>r.url()===origin+soil+'/'+manualSaved.document_id+'/confirm'&&r.request().method()==='POST');
     await manualCard.getByRole('button',{name:'确认报告记录（不是科学认证）',exact:true}).click();
     const manualConfirmed=await manualConfirm;assert.equal(manualConfirmed.status(),200,await manualConfirmed.text());
     await page.getByRole('button',{name:'读取资料',exact:true}).click();
     const manualRecords=await page.evaluate(p=>fetch(p).then(r=>r.json()),soil);
     const savedManual=manualRecords.documents.find(d=>d.document_id===manualSaved.document_id&&d.latest_revision);
     assert.equal(savedManual.current_context_eligible,true);assert.equal(savedManual.original_sha256,manualSaved.original_sha256);
     assert.equal(savedManual.candidates[0].analyte,'organic_matter');assert.equal(savedManual.candidates[0].value,3.2);assert.equal(savedManual.candidates[0].unit,'percent_mass');assert.equal(savedManual.candidates[0].method,'loss_on_ignition');assert.equal(savedManual.candidates[0].laboratory_identity_verified,false);
     assert.equal(manualRecords.documents.find(d=>d.document_id===low.document_id&&d.revision===corrected.revision).current_context_eligible,true);
     await tab('工作');await page.getByLabel('已保存资料工作',{exact:true}).selectOption(secondWork.fact_id);
     console.log('PASS PRODUCT_MANAGER_TRANSCRIPTION_NATIVE_PG_SAVE_CONFIRM_READBACK_TEST_ONLY');
     if(joint.r2.intake){
      await tab('计划',false);const plan=page.getByRole('region',{name:'耕种前准备计划',exact:true}),generation=plan.getByRole('region',{name:'自动生成生产候选方案',exact:true});
      await plan.getByLabel('选择参考历史作物季',{exact:true}).selectOption(joint.r2.intake.season);await plan.getByText(/选定历史季：TEST_ONLY grain/).waitFor();
      const reportPicker=generation.getByLabel('候选生产方案使用的土壤报告',{exact:true});if(await reportPicker.isVisible())await reportPicker.selectOption(corrected.document_id+':'+corrected.revision+':'+corrected.candidate_sha256);
      const captureReq=page.waitForRequest(r=>r.url()===origin+root+'/decision-bases'&&r.method()==='POST');
      const autoBasis=await receive('POST',root+'/decision-bases',()=>generation.getByRole('button',{name:/^(生成|更新)候选生产方案$/}).click());const selection=(await captureReq).postDataJSON().production_evidence;
      assert.ok(selection.seasonal_fact_id);assert.equal(selection.historical[0].season_id,joint.r2.intake.season);assert.equal(autoBasis.basis.manager_production_evidence.selection.seasonal_fact_id,selection.seasonal_fact_id);
      assert.equal(autoBasis.basis.manager_production_science.result.candidates.length,0);
      for(const name of ['播种方案','基肥方案','追肥方案','灌溉方案'])await generation.getByText(name+' · 待评价',{exact:true}).waitFor();
      const sow=generation.locator('article').filter({has:page.getByText('播种方案 · 待评价',{exact:true})});await sow.getByText(/播种密度 未知；计划用种 未知；深度 未知/).waitFor();
      const mp=programPath+'/production-measures';
      await sow.getByRole('button',{name:'确认候选工作草案',exact:true}).click();
      let reviewedPool=null,changedResourceFact=null;
      if(joint.r2.sharedResources){
       joint.r2.sharedResources.enable();
       reviewedPool=(await page.evaluate(p=>fetch(p).then(r=>r.json()),root+'/shared-resources')).item;
       assert.ok(reviewedPool.current?.fact_id);
       await plan.getByRole('button',{name:'刷新生产方案',exact:true}).click();
       await sow.getByText('资源版本或读取状态已变化，比较已刷新；请取消原工作草案并核对当前资源后再确认。',{exact:true}).waitFor();
       assert.equal(await sow.getByRole('button',{name:'保存候选工作草案',exact:true}).isEnabled(),false);
       await sow.getByRole('button',{name:'取消',exact:true}).click();
       await sow.getByRole('button',{name:'确认候选工作草案',exact:true}).click();
      }
      const originalPlan=await page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),programPath);
      const checkOriginal=async()=>assert.deepEqual(await page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),programPath),originalPlan);
      const plannedDay='2028-04-15';
      await sow.getByLabel('经理安排开始日期',{exact:true}).fill(plannedDay);
      await sow.getByLabel('经理安排结束日期',{exact:true}).fill(plannedDay);
      const saveReq=page.waitForRequest(r=>r.url()===origin+mp&&r.method()==='POST');
      const first=await receive('POST',mp,()=>sow.getByRole('button',{name:'保存候选工作草案',exact:true}).click());
      const body=(await saveReq).postDataJSON();assert.equal(first.draft.production_source_binding.production_evidence_sha256,autoBasis.basis.manager_production_evidence.result.input_sha256);assert.equal(first.draft.production_source_binding.seasonal_fact_id,selection.seasonal_fact_id);assert.deepEqual(first.draft.production_source_binding.history_refs,selection.historical);assert.equal(body.production_measure_template,'SOWING');assert.equal(body.planning_only,true);assert.equal(first.draft.need_source,'MANAGER_DECLARED_PRODUCTION_MEASURE');assert.equal(first.draft.production_source_binding.science_candidate_id,undefined);assert.equal(autoBasis.basis.manager_production_science.result.candidates.length,0);assert.equal(body.production_measure,undefined);assert.equal(body.basis_fact_id,autoBasis.fact_id);assert.equal(first.draft.production_measure.seed_rate_seeds_per_ha,null);assert.equal(first.draft.production_measure.depth_cm,null);
      const measures=plan.getByRole('region',{name:'已保存生产措施与反馈',exact:true});await measures.getByText('播种方案',{exact:true}).waitFor();await measures.getByText(/资源版本核对：/).waitFor();if(body.resource_source_fact_id){assert.equal(first.draft.resource_source_fact_id,body.resource_source_fact_id);assert.equal(first.draft.resource_anchor_field_id,body.resource_anchor_field_id);}await measures.getByText('精确措施依据与来源',{exact:true}).click();await measures.getByText('依据版本：'+autoBasis.fact_id+'；生产资料摘要：'+autoBasis.basis.manager_production_evidence.result.input_sha256,{exact:true}).waitFor();
      assert.equal(first.draft.program_fact_id,originalPlan.fact_id);
      assert.deepEqual(first.draft.declared_work_window,{start_date:plannedDay,end_date:plannedDay});
      // Isolated response variation only. No weather source or decision fact is written.
      const forecastUrl=origin+root+'/weather-context';
      await tab('田块监测',false);const weatherCard=page.getByRole('region',{name:'田块天气预报',exact:true});
      const geometryNow=await page.evaluate(p=>fetch(p).then(r=>r.json()),root+'/geometry');
      let rain=0,day=plannedDay,weatherProvider="OPEN_METEO_FORECAST_GRID";
      const forecastResponse=route=>route.fulfill({json:{ok:true,field_id:field,action_authority:false,status:'AVAILABLE',
       display_valid_until:new Date(Date.now()+60000).toISOString(),
       saved_boundary:{version:String(geometryNow.geometry_updated_ts_ms),sha256:geometryNow.derived_boundary_area.geometry_sha256},
       weather:{source:weatherProvider,semantics:'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS',retrieved_at:day+'T00:00:00Z',
        ...(weatherProvider==='MET_NORWAY_LOCATION_FORECAST_GRID'?{past:[],provider_updated_at:day+'T00:00:00Z',display_expires_at:new Date(Date.now()+60000).toISOString()}:{}),future:[{time_utc:day+'T01:00:00Z',temperature_c:12,precipitation_mm:rain}]}}});
      await page.route(forecastUrl,forecastResponse);
      const refreshForecast=async pattern=>{
       await weatherCard.getByRole('button',{name:'刷新天气资料',exact:true}).click();
       await weatherCard.getByText(pattern).waitFor({timeout:12000});
      };
      try{
       await refreshForecast(/播种方案.*重叠时点未报降水/);
       rain=5;await refreshForecast(/播种方案.*1 个预报时点显示降水/);
       day='2028-04-16';await refreshForecast(/播种方案.*当前预报未覆盖该窗口/);
       assert.equal(await weatherCard.getByText(/个预报时点显示降水/).count(),0);
       weatherProvider='MET_NORWAY_LOCATION_FORECAST_GRID';day=plannedDay;rain=5;
       await refreshForecast(/播种方案.*1 个预报时点显示降水/);
       await weatherCard.getByText(/历史天气及 ET0 未提供/).waitFor();
       await weatherCard.getByText(/来源：MET Norway/).waitFor();
       await checkOriginal();
       console.log('PASS MET_BROWSER_FORECAST_ONLY_ATTRIBUTION_AND_ORIGINAL_PLAN');
       console.log('PASS FOP_BROWSER_ISOLATED_WEATHER_WINDOW_REVIEW_NO_RESCHEDULE');
      }finally{await page.unroute(forecastUrl,forecastResponse);}
      await tab('计划',false);
      if(reviewedPool){
       assert.equal(first.draft.resource_source_fact_id,reviewedPool.current.fact_id);
       const row=reviewedPool.current.intent.resources.find(r=>r.kind==='STOCK'&&r.implementation?.product_kind==='SEED');assert.ok(row);
       const external=await page.evaluate(async({path,body})=>{
        const session=await fetch('/api/session',{cache:'no-store'}).then(r=>r.json());if(!session.authenticated||!session.csrf)throw Error('TEST_SESSION_REQUIRED');
        const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json','x-fdw-csrf':session.csrf},body:JSON.stringify(body)});return {status:r.status,data:await r.json()};
       },{path:root+'/shared-resources',body:{request_id:randomUUID(),expected_fact_id:reviewedPool.current.fact_id,correction_reason:'TEST_ONLY update while plan open',resources:reviewedPool.current.intent.resources.map(r=>r.resource_id===row.resource_id?{...r,quantity:5}:r)}});
       assert.equal(external.status,200,JSON.stringify(external.data));changedResourceFact=external.data.item.fact_id;assert.notEqual(changedResourceFact,reviewedPool.current.fact_id);
       // The mounted O5 read loop must discover the resource change without a plan write or manual refresh.
       let planWrites=0;const watch=r=>{if(r.url()===origin+mp&&r.method()==='POST')planWrites++;};page.on('request',watch);
       try{await measures.getByText(/资源版本核对：资源资料版本已变化/).waitFor({timeout:25000});assert.equal(planWrites,0);}finally{page.off('request',watch);}
       await plan.getByText(/2028-04-15.*资源版本已变化，请重新核对安排/).waitFor();
       await checkOriginal();
       await measures.locator('article').filter({hasText:'负责人 待确定；资源 待核对'}).getByRole('button',{name:'按当前资源创建后继工作草案',exact:true}).click();
      }else await sow.getByRole('button',{name:'确认新的后继工作草案',exact:true}).click();
      await sow.getByLabel('资源安排说明（可选）',{exact:true}).fill('TEST_ONLY revised resource arrangement');
      const successor=await receive('POST',mp,()=>sow.getByRole('button',{name:'保存候选工作草案',exact:true}).click());assert.notEqual(successor.fact_id,first.fact_id);
      if(changedResourceFact)assert.equal(successor.draft.resource_source_fact_id,changedResourceFact);
      await measures.getByText(/TEST_ONLY revised resource arrangement/).waitFor();
      const firstCard=measures.locator('article').filter({hasText:'负责人 待确定；资源 待核对'});await firstCard.getByRole('button',{name:'记录经理反馈与后继措施',exact:true}).click();
      await firstCard.getByLabel('后继生产措施',{exact:true}).selectOption(successor.fact_id);await firstCard.getByLabel('反馈处理方式',{exact:true}).selectOption('REVISE');await firstCard.getByLabel('修订或维持原因',{exact:true}).fill('TEST_ONLY actual manager review');await firstCard.getByLabel('经理实际反馈',{exact:true}).fill('TEST_ONLY resource change only; no execution');
      const savedFeedback=await receive('POST',mp+'/'+first.fact_id+'/feedback',()=>firstCard.getByRole('button',{name:'保存反馈',exact:true}).click());assert.equal(savedFeedback.feedback.successor_work_fact_id,successor.fact_id);assert.equal(savedFeedback.feedback.execution,'NOT_ESTABLISHED');
      await measures.getByText(/经理修订：TEST_ONLY actual manager review/).waitFor();
      assert.equal(savedFeedback.feedback.successor_basis_fact_id,autoBasis.fact_id);assert.equal(savedFeedback.feedback.execution,'NOT_ESTABLISHED');await measures.getByText('后继工作版本：'+successor.fact_id,{exact:false}).waitFor();
      if(changedResourceFact){assert.equal(savedFeedback.feedback.resource_source_fact_id,changedResourceFact);await measures.getByText(/资源版本核对：已绑定当前资源资料版本/).waitFor();console.log('PASS PRODUCT_O5_LIVE_RESOURCE_REVISION_RECOMPARE_SUCCESSOR_EXACT_VERSION_TEST_ONLY');}
      console.log('PASS PRODUCT_O5_SOURCE_BOUND_CANDIDATES_TEMPLATE_CONFIRM_AND_FEEDBACK_BROWSER_TEST_ONLY');
      let homeWrites=0;const homeWatch=r=>{if(r.url().startsWith(origin+'/api/v1/manager/')&&r.method()!=='GET')homeWrites++;};page.on('request',homeWatch);
      await farmGo('农场总览');
      const savedHome=page.getByRole('region',{name:'已保存计划工作',exact:true}).filter({hasText:'TEST_ONLY revised resource arrangement'});await savedHome.waitFor();
      await savedHome.getByText(/按当前浏览器日期 \d{4}-\d{2}-\d{2} 核对。.*仅是当前计划版本、日期覆盖今天且未查到经理反馈的生产草案，仍不代表派发、完成或执行授权。/).waitFor();
       const revisedHome=savedHome.locator('article').filter({hasText:'资源安排：TEST_ONLY revised resource arrangement'});
       const dateRange=successor.draft.declared_work_window;
       assert.equal(successor.draft.production_measure.seed_rate_seeds_per_ha,null);
       assert.equal(successor.draft.production_measure.depth_cm,null);
       assert.equal(successor.draft.action_authority,false);
       const today=await page.evaluate(()=>{const now=new Date();return String(now.getFullYear()).padStart(4,'0')+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');});
       const todayWindow=!!(dateRange?.start_date&&dateRange?.end_date&&dateRange.start_date<=today&&today<=dateRange.end_date);
       // The detailed native arrangement is explicitly UNEVALUATED, not an
       // ordinary eligible today task, even when its declared dates overlap.
       await revisedHome.getByText(todayWindow?'今日待核 · 待评价安排':'现行 · 待评价安排',{exact:false}).waitFor();
       if(dateRange?.start_date&&dateRange?.end_date)await revisedHome.getByText(dateRange.start_date+' — '+dateRange.end_date,{exact:false}).waitFor();
       assert.equal(await revisedHome.getByText('今日安排（草案）',{exact:false}).count(),0);
       await savedHome.getByText('已有后继安排',{exact:false}).waitFor();
       await revisedHome.getByRole('button',{name:'打开生产方案',exact:true}).click();
      await page.getByRole('region',{name:'已保存生产措施与反馈',exact:true}).getByText(/经理修订：TEST_ONLY actual manager review/).waitFor();
      const restoredPlan=page.getByRole('region',{name:'耕种前准备计划',exact:true});
      await page.waitForFunction(({season})=>document.querySelector('select[aria-label="选择参考历史作物季"]')?.value===season,{season:joint.r2.intake.season});
      await restoredPlan.getByText(/选定历史季：TEST_ONLY grain/).waitFor();
      assert.equal(homeWrites,0);page.off('request',homeWatch);console.log('PASS PRODUCT_HOME_SAVED_WORK_NATIVE_READ_AND_RETURN_NO_WRITE_TEST_ONLY');if(reviewedPool)joint.r2.sharedResources.revoke();
      // Keep the O5 component mounted while another authorized request confirms
      // a correction of the explicitly selected document. No page navigation.
      const liveGeneration=restoredPlan.getByRole('region',{name:'自动生成生产候选方案',exact:true});
      const livePicker=liveGeneration.getByLabel('候选生产方案使用的土壤报告',{exact:true});
      const keyOf=d=>d.document_id+':'+d.revision+':'+d.candidate_sha256;
      await livePicker.selectOption(keyOf(corrected));
      const correctionCsv=csv.replace('ph_water,6.2,','ph_water,6.3,');
      const correction=await page.evaluate(async({path,body})=>{
       const session=await fetch('/api/session',{cache:'no-store'}).then(r=>r.json());if(!session.authenticated||!session.csrf)throw Error('TEST_SESSION_REQUIRED');
       const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json','x-fdw-csrf':session.csrf},body:JSON.stringify(body)});return {status:r.status,data:await r.json()};
      },{path:soil,body:{document_id:corrected.document_id,original_name:'test-only-browser-corn-ph-corrected.csv',source_label:'TEST_ONLY same report subsequent correction',original_base64:Buffer.from(correctionCsv).toString('base64'),previous_revision:corrected.revision,previous_original_sha256:corrected.original_sha256}});
      assert.equal(correction.status,200,JSON.stringify(correction.data));assert.equal(correction.data.revision,corrected.revision+1);
      const confirmedCorrection=await page.evaluate(async({path,body})=>{
       const session=await fetch('/api/session',{cache:'no-store'}).then(r=>r.json());if(!session.authenticated||!session.csrf)throw Error('TEST_SESSION_REQUIRED');
       const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json','x-fdw-csrf':session.csrf},body:JSON.stringify(body)});return {status:r.status,data:await r.json()};
      },{path:soil+'/'+corrected.document_id+'/confirm',body:{revision:correction.data.revision,candidate_sha256:correction.data.candidate_sha256,confirm:true}});
      assert.equal(confirmedCorrection.status,200,JSON.stringify(confirmedCorrection.data));
      const freshReports=await page.evaluate(p=>fetch(p).then(r=>r.json()),soil);
      const latest=freshReports.documents.find(d=>d.document_id===corrected.document_id&&d.latest_revision&&d.current_context_eligible);
      assert.ok(latest);assert.equal(latest.revision,corrected.revision+1);assert.equal(latest.confirmation_fact_id,confirmedCorrection.data.confirmation_fact_id);
      await page.waitForFunction(k=>document.querySelector('select[aria-label="候选生产方案使用的土壤报告"]')?.value===k,keyOf(latest),{timeout:30000});
      await liveGeneration.locator('[aria-label="当前科学评价预览"]').waitFor();
      const updateButton=liveGeneration.getByRole('button',{name:'更新候选生产方案',exact:true});
      // Browser-facing negative readbacks only: no native facts are altered.
      for(const mode of ['other','ambiguous','rollback','same-revision-other-hash']){
       const alter=async route=>{const response=await route.fetch();assert.equal(response.status(),200);const x=await response.json();
        const others=x.documents.filter(d=>d.document_id!==latest.document_id);
        x.documents=mode==='other'?others:mode==='ambiguous'?[...others,latest,{...latest,candidate_sha256:'0'.repeat(64)}]:mode==='rollback'?[...others,{...corrected,latest_revision:true,current_context_eligible:true}]:[...others,{...latest,candidate_sha256:'0'.repeat(64)}];
        await route.fulfill({response,json:x});
       };
       await page.route(origin+soil,alter);
       await restoredPlan.getByRole('button',{name:'刷新生产方案',exact:true}).click();
       await liveGeneration.getByText('请确认本计划要使用的土检报告；系统不会自动替换原报告。',{exact:true}).waitFor();
       assert.equal(await updateButton.isDisabled(),true);
       await page.unroute(origin+soil,alter);
      }
      await restoredPlan.getByRole('button',{name:'刷新生产方案',exact:true}).click();
      await page.waitForFunction(k=>document.querySelector('select[aria-label="候选生产方案使用的土壤报告"]')?.value===k,keyOf(latest),{timeout:30000});
      const oldBasis=await page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),root+'/decision-bases/'+autoBasis.fact_id);
      const updatedBasis=await receive('POST',root+'/decision-bases',()=>updateButton.click());
      assert.notEqual(updatedBasis.fact_id,autoBasis.fact_id);
      assert.equal(keyOf(updatedBasis.basis.manager_soil_report),keyOf(latest));
      const retainedOld=await page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),root+'/decision-bases/'+autoBasis.fact_id);
      assert.deepEqual(retainedOld,oldBasis);assert.equal(keyOf(retainedOld.basis.manager_soil_report),keyOf(corrected));
      await checkOriginal();
      assert.equal(updatedBasis.basis.program_fact_id,originalPlan.fact_id);
      if(changedResourceFact)console.log('PASS FOP_BROWSER_ONE_PLAN_SYNTHETIC_WEATHER_NATIVE_RESOURCE_REPORT_REPLAY');
      console.log('PASS PRODUCT_O5_EXPLICIT_REPORT_CORRECTION_LIVE_PREVIEW_AND_EXACT_BASIS_TEST_ONLY');
      await tab('工作');await page.getByLabel('已保存资料工作',{exact:true}).selectOption(secondWork.fact_id);
     }
     joint.r2.w2.revokeRead();
     assert.equal(await page.evaluate(p=>fetch(p).then(r=>r.status),root+'/decision-bases/'+lo.captured.fact_id),403);
     assert.equal(await page.evaluate(p=>fetch(p).then(r=>r.status),secondFeedback.path),403);
     await page.getByRole('button',{name:'回读修订记录',exact:true}).click();
     await page.getByRole('alert').waitFor();
     await page.getByRole('region',{name:'土壤酸度参考诊断'}).first().waitFor({state:'detached'});
     console.log('PASS PRODUCT_W2_BROWSER_ACTUAL_ADR_TWO_REPORTS_CANDIDATE_WORK_FEEDBACK_RELOGIN_AND_REVOCATION_TEST_ONLY');
    }

    // A separate nonoverlapping TEST_ONLY season exercises the customer's real draft path.
    // Do not use the positive W1 target or the field boundary as a fallback.
    await page.reload();await enterField();await tab('计划',false);
    await page.getByRole('button',{name:'已确定玉米 · 新建计划季',exact:true}).click();
    const blankDraftName='TEST_ONLY corn draft without area or yield';
    await page.getByLabel('计划名称',{exact:true}).fill(blankDraftName);
    await page.getByLabel('计划开始日期',{exact:true}).fill('2040-04-01');
    await page.getByLabel('计划结束日期',{exact:true}).fill('2040-10-31');
    assert.equal(await page.getByLabel('计划种植面积 ha',{exact:true}).inputValue(),'');
    assert.equal(await page.getByLabel('目标产量 t/ha',{exact:true}).inputValue(),'');
    const blankDraft=await receive('POST',root+'/programs',save);
    assert.equal(blankDraft.payload.status,'DRAFT');
    assert.equal(blankDraft.payload.crop_code,'CORN');
    assert.equal(blankDraft.payload.targets.planned_area_ha??null,null);
    assert.equal(blankDraft.payload.targets.yield_kg_per_ha,null);
    assert.equal(blankDraft.payload.targets.yield_target_basis,undefined);
    await page.getByRole('region',{name:'现在可以做什么'}).getByText(blankDraftName,{exact:true}).waitFor();
    await page.reload();await enterField();await tab('计划',false);
    await page.getByLabel('已有经营计划',{exact:true}).selectOption(blankDraft.payload.program_id);
    await page.getByText('计划版本与历史',{exact:true}).waitFor();
    // Exercise the real version-bound note on the existing isolated blank draft.
    const seedStage=page.getByRole('region',{name:'整地播种',exact:true});
    await seedStage.getByText('核对种子和熟期',{exact:true}).waitFor();
    await seedStage.getByText(/实际可用量未知。请核对带日期的库存凭证/).waitFor();
    const noteReason='种子批次和实际可用量未核实，暂缓确认播种。';
    const noteNext='核对批次标签和可用库存。';
    const notePath=root+'/programs/'+blankDraft.payload.program_id+'/versions/'+blankDraft.fact_id+'/sowing-note';
    await seedStage.getByRole('button',{name:'记录暂缓',exact:true}).click();
    const saveNote=seedStage.getByRole('button',{name:'保存暂缓记录',exact:true});
    assert.equal(await saveNote.isEnabled(),false);
    await seedStage.getByLabel('暂缓理由',{exact:true}).fill(noteReason);
    await seedStage.getByLabel('下一步',{exact:true}).fill(noteNext);
    const recorded=await receive('POST',notePath,()=>saveNote.click());
    assert.deepEqual(recorded,{field_id:blankDraft.payload.field_id,season_id:blankDraft.payload.season_id,program_id:blankDraft.payload.program_id,program_fact_id:blankDraft.fact_id,phase:'SOWING',reason:noteReason,next_step:noteNext});
    const checkNote=async()=>{
     const display=seedStage.getByRole('region',{name:'播种暂缓记录'});
     await display.getByText('理由：'+noteReason,{exact:true}).waitFor();
     await display.getByText('下一步：'+noteNext,{exact:true}).waitFor();
    };
    await checkNote();
    await page.reload();await enterField();await tab('计划',false);
    await page.getByLabel('已有经营计划',{exact:true}).selectOption(blankDraft.payload.program_id);
    await checkNote();
    console.log('PASS PRODUCT_SEED_GAP_NOTE_BROWSER_REOPEN');
    const blankReadback=await page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),root+'/programs/'+blankDraft.payload.program_id);
    assert.equal(blankReadback.fact_id,blankDraft.fact_id);
    assert.deepEqual(blankReadback.payload.targets,blankDraft.payload.targets);
    console.log('PASS PRODUCT_W1_DRAFT_WITHOUT_AREA_OR_YIELD_SAVE_REOPEN_TEST_ONLY');
    // Owner's concentrated read-only window: no writes on navigation or recovery.
    if(joint.r2.readOnlyPlan){
     const before=await joint.r2.w3.factCount();
     const restore=joint.r2.readOnlyPlan.enter();
     let writes=0;
     const watch=r=>{if(r.url().startsWith(origin+'/api/v1/manager/')&&r.method()!=='GET')writes++;};
     page.on('request',watch);
     try{
      await page.reload();await enterField();await tab('计划',false);
      await page.getByLabel('已有经营计划',{exact:true}).selectOption(blankDraft.payload.program_id);
      await checkNote();
      await tab('田块监测',false);const spatial=page.getByRole('region',{name:'当前计划空间资料',exact:true});
      await spatial.getByRole('button',{name:'核对当前空间资料',exact:true}).click();
      await tab('资料');await page.getByRole('region',{name:'本季农业资料与科学评价',exact:true}).waitFor();
      await tab('资源');await page.getByRole('region',{name:'资源约束',exact:true}).waitFor();
      await tab('科学');await page.getByRole('region',{name:'当前生产计划',exact:true}).getByText(blankDraftName,{exact:true}).waitFor();
      await tab('工作');await page.getByRole('region',{name:'当前生产计划',exact:true}).getByText(blankDraftName,{exact:true}).waitFor();
      await tab('计划',false);await checkNote();
      assert.equal(await page.getByRole('button',{name:'编辑生产目标',exact:true}).count(),0);
      assert.equal(await page.getByRole('button',{name:'重新核对计划权限',exact:true}).isVisible(),true);
      // Open another existing same-field season, then return. No note inheritance.
      await page.getByLabel('已有经营计划',{exact:true}).selectOption(program.payload.program_id);
      await page.getByRole('region',{name:'耕种前准备计划',exact:true}).getByText('已读取当前计划及已授权来源',{exact:true}).waitFor();
      const otherCurrent=await page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),root+'/programs/'+program.payload.program_id);
      assert.equal(otherCurrent.payload.program_id,program.payload.program_id);
      assert.notEqual(otherCurrent.payload.season_id,blankDraft.payload.season_id);
      const otherNotePath=root+'/programs/'+program.payload.program_id+'/versions/'+otherCurrent.fact_id+'/sowing-note';
      // A non-draft plan may refuse a draft-only note reader.
      const otherNote=await page.evaluate(async p=>{const r=await fetch(p);return {status:r.status,item:r.ok?(await r.json()).item:null};},otherNotePath);
      assert.ok(otherNote.status===409||otherNote.status===200&&otherNote.item===null);
      await page.getByRole('region',{name:'耕种前准备计划',exact:true}).waitFor();
      assert.equal(await page.getByRole('region',{name:'播种暂缓记录',exact:true}).count(),0);
      await page.getByLabel('已有经营计划',{exact:true}).selectOption(blankDraft.payload.program_id);
      await checkNote();
      assert.equal(writes,0);
      await joint.r2.readOnlyPlan.denied(notePath,recorded);
      assert.equal(await joint.r2.w3.factCount(),before);
      const unchanged=await page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),root+'/programs/'+blankDraft.payload.program_id);
      assert.equal(unchanged.fact_id,blankDraft.fact_id);
      assert.deepEqual(unchanged.payload.targets,blankDraft.payload.targets);
      console.log('PASS PRODUCT_READ_ONLY_MANAGER_WORKFLOW_REOPEN_CROSS_SEASON_NO_WRITE');
     }finally{page.off('request',watch);restore();}
     // Restoring the grant does not change the loaded catalog. Refresh the exact
     // authorized catalog before showing editing controls; never infer write rights from a saved draft.
     const refreshed=await receive('GET',root+'/programs',()=>page.getByRole('button',{name:'重新核对计划权限',exact:true}).click());
     assert.equal(refreshed.program_write_available,true);
     const sameDraft=refreshed.programs.find(p=>p.payload.program_id===blankDraft.payload.program_id);
     assert.equal(sameDraft.fact_id,blankDraft.fact_id);
     await page.getByRole('button',{name:'编辑生产目标',exact:true}).waitFor();
    }
    await tab('计划');
    await (await optionalPlanInput(page,'计划收获商品',{exact:true})).selectOption('SILAGE_MAIZE');
    await (await optionalPlanInput(page,'计划计量含水率 %',{exact:true})).fill('65');
    await (await optionalPlanInput(page,'计划种植面积 ha',{exact:true})).fill('12');
    await (await optionalPlanInput(page,'目标产量 t/ha',{exact:true})).fill('40');
    const targetPath=root+'/programs/'+blankDraft.payload.program_id;
    const completedTarget=await receive('PUT',targetPath,()=>page.getByRole('button',{name:'保存新版本',exact:true}).click());
    assert.equal(completedTarget.payload.program_id,blankDraft.payload.program_id);
    assert.equal(completedTarget.payload.season_id,blankDraft.payload.season_id);
    assert.equal(completedTarget.payload.revision.previous_fact_id,blankDraft.fact_id);
    assert.deepEqual(completedTarget.payload.targets,{...blankDraft.payload.targets,planned_area_ha:12,yield_kg_per_ha:40000,yield_target_basis:{product_type:'SILAGE_MAIZE',moisture_pct:65,semantics:'MANAGER_DECLARED_PRODUCTION_TARGET'}});
    const originalDraft=await page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),targetPath+'/versions/'+blankDraft.fact_id);
    assert.equal(originalDraft.fact_id,blankDraft.fact_id);
    assert.deepEqual(originalDraft.payload.targets,blankDraft.payload.targets);
    console.log('PASS PRODUCT_W1_DRAFT_ADD_DECLARED_TARGET_KEEP_ORIGINAL_TEST_ONLY');
    return {program,basis};
   }
   if(joint.r2.preseason){
    await tab('总览',false); // Entry after the common recovery checks may be a different product page.
    await page.getByText('当前无已登记作物季。', {exact:false}).waitFor();
    await page.getByRole('button',{name:'查看生产资料',exact:true}).click();
    if(joint.climate){
     // The retained station history is now shown directly in ADR, not hidden behind an engineering directory.
     await page.getByRole('region',{name:'历史站点气候参考'}).waitFor();
     assert.equal(await page.getByRole('region',{name:'历史站点气候参考'}).locator('details').count(),3);
     console.log('PASS R2_RETAINED_PUBLIC_KNMI_BROWSER_BEFORE_REVIEW_TEST_ONLY');
     // Accelerate only the browser-facing expiry, preserving the real authorized GET.
     // Denial on the following renewal is a deliberate browser negative fixture.
     const retainedUrl=origin+root+'/recorded-context';
     let retainedReads=0;
     const shorten=async route=>{
      assert.equal(route.request().method(),'GET');
      const n=++retainedReads;
      if(n===3){await route.fulfill({status:403,json:{ok:false,error:'TEST_ONLY_RENEWAL_DENIED'}});return;}
      const response=await route.fetch();
      assert.equal(response.status(),200);
      const body=await response.json();
      assert.equal(body.public_station_history.stations.length,3);
      const cutoff=Date.now()+5000;
      for(const name of ['public_historical_crop','public_soil_reference','public_station_history']){
       if(body[name])body[name].valid_until=new Date(Math.min(Date.parse(body[name].valid_until),cutoff)).toISOString();
      }
      await route.fulfill({response,json:body});
     };
     await page.route(retainedUrl,shorten);
     const renewed=page.waitForResponse(r=>r.url()===retainedUrl&&retainedReads===2&&r.status()===200,{timeout:15000});
     await page.getByRole('button',{name:'更新现有资料',exact:true}).click();
     await renewed;
     await page.getByRole('region',{name:'历史站点气候参考'}).waitFor();
     assert.equal(await page.getByRole('region',{name:'历史站点气候参考'}).locator('details').count(),3);
     const denied=await page.waitForResponse(r=>r.url()===retainedUrl&&r.status()===403,{timeout:15000});
     assert.equal(denied.status(),403);
     await page.getByRole('region',{name:'历史站点气候参考'}).waitFor({state:'detached'});
     assert.equal(retainedReads,3);
     await page.unroute(retainedUrl,shorten);
     await page.getByRole('button',{name:'更新现有资料',exact:true}).click();
     await page.getByRole('region',{name:'历史站点气候参考'}).waitFor();
     console.log('PASS R2_RETAINED_CONTEXT_RENEWAL_AND_DENIAL_BROWSER_TEST_ONLY');
    }
    assert.equal(await page.getByLabel('目标产量 t/ha',{exact:true}).count(),0);
    await compare();
    await page.getByRole('button',{name:'补充资料 / 新建候选比较',exact:true}).click();
    await page.getByText('技术记录（可选）',{exact:true}).click();
    await page.getByLabel('问题标识').fill('review-no-soil');
    await page.getByLabel('目标开始日期').fill('2027-04-01');
    await page.getByLabel('目标结束日期').fill('2027-10-01');
    await page.getByText('经济比较（可选）',{exact:true}).click();await page.getByLabel('录入候选经营数据',{exact:true}).check();
    await page.getByLabel('比较币种',{exact:true}).fill('EUR');
    await page.getByLabel('CORN 商品重量口径',{exact:true}).selectOption('FRESH_MASS');
    await page.getByLabel('SOYBEAN 商品重量口径',{exact:true}).selectOption('MARKETABLE_PRODUCT_MASS');
    const economic=async(crop,k,label,value)=>{
     await page.getByLabel(crop+' '+label,{exact:true}).fill(value);
     await page.getByLabel(crop+':'+k+' 来源引用',{exact:true}).fill('TEST_ONLY:'+crop+':'+k);
     await page.getByLabel(crop+':'+k+' 来源日期',{exact:true}).fill('2026-01-01');
    };
    await economic('CORN','marketable_yield_t_per_ha','预计可销售产量 t/ha','40');
    await economic('CORN','sale_price_per_t','售价 / t','45');
    await economic('CORN','variable_cost_per_ha','可变成本 / ha','1250');
    await economic('SOYBEAN','marketable_yield_t_per_ha','预计可销售产量 t/ha','3');
    await economic('SOYBEAN','sale_price_per_t','售价 / t','480');
    const pending=page.waitForResponse(r=>r.url()===origin+root+'/crop-reviews'&&r.request().method()==='POST');
    await page.getByRole('button',{name:'保存问题',exact:true}).click();
    const response=await pending;assert.equal(response.status(),200,await response.text());
    const created=await response.json();assert.equal(created.basis.intent.review_id,'review-no-soil');
    assert.deepEqual(created.basis.intent.crop_codes,['CORN','SOYBEAN']);assert.equal(created.result.action_authority,false);
    const comparison=created.result.economics;assert.equal(comparison.status,'INCOMPLETE');assert.equal(comparison.profit_ranking,null);assert.equal(comparison.candidates[0].estimated_revenue_per_ha,1800);assert.equal(comparison.candidates[0].estimated_contribution_margin_per_ha,550);assert.equal(comparison.candidates[1].estimated_contribution_margin_per_ha,null);
    assert.equal(created.basis.intent.economics.candidates[0].marketable_yield_t_per_ha.source_ref,'TEST_ONLY:CORN:marketable_yield_t_per_ha');
    await page.getByRole('region',{name:'历史经营比较'}).getByText(/贡献毛利：550/).waitFor();
    console.log('PASS R2_BROWSER_DECLARED_ECONOMICS_EXACT_SOURCES_AND_UNKNOWN_MARGIN_TEST_ONLY');
    await page.getByRole('button',{name:'使用此记录进行方案比较',exact:true}).click();
    await page.getByRole('button',{name:'选择玉米方案',exact:true}).waitFor();
    await page.getByText('550 EUR/ha',{exact:true}).waitFor();
    assert.equal(await page.getByLabel('目标产量 t/ha',{exact:true}).count(),0);
    assert.equal(await page.getByLabel('问题标识').count(),0);
    if(joint.climate){
     const maize=page.locator('article.r2Candidate').filter({has:page.getByRole('heading',{name:'玉米',exact:true})});
     const soy=page.locator('article.r2Candidate').filter({has:page.getByRole('heading',{name:'大豆',exact:true})});
     await maize.getByText('来源与限制',{exact:true}).click();
     await soy.getByText('来源与限制',{exact:true}).click();
     await maize.getByRole('region',{name:'荷兰玉米历史产量参考'}).waitFor();
     assert.equal(await maize.getByRole('link',{name:'原始统计'}).getAttribute('href'),'https://www.cbs.nl/en-gb/figures/detail/85636ENG');
     assert.equal(await soy.getByRole('region',{name:'荷兰大豆历史试验来源'}).getByRole('link').getAttribute('href'),'https://eu-cap-network.ec.europa.eu/projects/practice-abstracts/variety-choice-soybean-netherlands_en');
     assert.equal(await maize.getByText('550 EUR/ha',{exact:true}).count(),1);
     assert.equal(comparison.candidates[0].marketable_yield_t_per_ha.value,40);
     assert.equal(comparison.candidates[1].estimated_contribution_margin_per_ha,null);
     console.log('PASS R2_HISTORICAL_ECONOMIC_REFERENCE_SEPARATE_FROM_DECLARATION_TEST_ONLY');
     // Existing customer comparison: numeric external sensitivity must not be a field quote,
     // a completed margin, or an automatic manager declaration.
     await maize.getByText(/覆盖表4部分成本所需销量约 2\.38–3\.23 t\/ha/).waitFor();
     await soy.getByText(/覆盖表4部分成本所需销量约 1\.16–1\.49 t\/ha/).waitFor();
     await soy.getByText(/外部历史部分成本：522 EUR\/ha（不含氮肥）/).waitFor();
     await soy.getByText(/KNMI 340站历史降水缺测 762 日/).waitFor();
     await soy.getByText(/本次问题无已确认土壤报告/).waitFor();
     assert.equal(comparison.candidates[1].variable_cost_per_ha,null);
     assert.equal(comparison.candidates[1].estimated_contribution_margin_per_ha,null);
     assert.equal(comparison.profit_ranking,null);
     console.log('PASS R2_BOUNDED_HISTORICAL_PRICE_SENSITIVITY_AND_RESOURCE_GAPS_TEST_ONLY');
     await maize.getByText(/27\.78 t\/ha 销量；31\.25 EUR\/t 售价/).waitFor();
     // A second explicitly declared TEST_ONLY scenario verifies the complete comparison,
     // without promoting the external benchmark or changing the original partial review.
     await page.getByRole('button',{name:'补充资料 / 新建候选比较',exact:true}).click();
     await page.getByText('技术记录（可选）',{exact:true}).click();
     await page.getByLabel('问题标识').fill('review-complete-economics-test-only');
     await page.getByLabel('目标开始日期').fill('2027-04-01');
     await page.getByLabel('目标结束日期').fill('2027-10-01');
     await page.getByText('经济比较（可选）',{exact:true}).click();await page.getByLabel('录入候选经营数据',{exact:true}).check();
     await page.getByLabel('比较币种',{exact:true}).fill('EUR');
     await page.getByLabel('CORN 商品重量口径',{exact:true}).selectOption('MARKETABLE_PRODUCT_MASS');
     await page.getByLabel('SOYBEAN 商品重量口径',{exact:true}).selectOption('MARKETABLE_PRODUCT_MASS');
     await economic('CORN','marketable_yield_t_per_ha','预计可销售产量 t/ha','8');
     await economic('CORN','sale_price_per_t','售价 / t','200');
     await economic('CORN','variable_cost_per_ha','可变成本 / ha','1200');
     await economic('SOYBEAN','marketable_yield_t_per_ha','预计可销售产量 t/ha','3');
     await economic('SOYBEAN','sale_price_per_t','售价 / t','400');
     await economic('SOYBEAN','variable_cost_per_ha','可变成本 / ha','900');
     const completePending=page.waitForResponse(r=>r.url()===origin+root+'/crop-reviews'&&r.request().method()==='POST');
     await page.getByRole('button',{name:'保存问题',exact:true}).click();
     const completeResponse=await completePending;
     assert.equal(completeResponse.status(),200,await completeResponse.text());
     const complete=(await completeResponse.json()).result.economics;
     assert.equal(complete.status,'DECLARED_ESTIMATES_ONLY');
     assert.deepEqual(complete.candidates.map(x=>x.estimated_contribution_margin_per_ha),[400,300]);
     assert.equal(complete.profit_ranking,null);assert.equal(complete.action_authority,false);
     await page.locator('article').filter({has:page.getByRole('heading',{name:'review-complete-economics-test-only',exact:true})}).getByRole('button',{name:'使用此记录进行方案比较',exact:true}).click();
     await page.getByText('400 EUR/ha',{exact:true}).waitFor();
     await page.getByText('300 EUR/ha',{exact:true}).waitFor();
     await page.getByText(/声明贡献毛利差（玉米减大豆）：100 EUR\/ha/).waitFor();
     await page.getByLabel('比较周期',{exact:true}).selectOption('review-no-soil');
     await page.getByText('550 EUR/ha',{exact:true}).waitFor();
     console.log('PASS R2_COMPLETE_DECLARED_ECONOMICS_THRESHOLDS_AND_REVIEW_ISOLATION_TEST_ONLY');
    }
    console.log('PASS R2_PRESEASON_CROP_REVIEW_WITHOUT_SEASON_TEST_ONLY');
    return {review_id:created.basis.intent.review_id,basis_sha256:created.result.basis_sha256};
   }
   if(joint.r2.linked){
    await compare();
    const expected=joint.r2.linked;
    await page.getByLabel('比较周期',{exact:true}).selectOption(expected.review_id??'review-no-soil');
    if(expected.production){
     // Public historical trial evidence is separate from the manager's target.
     const soyReference=page.locator('article.r2Candidate').filter({has:page.getByRole('heading',{name:'大豆',exact:true})});
     await soyReference.getByText(/Obelix 2\.51–5\.22 t\/ha、Viola 2\.01–5\.01 t\/ha（按含水率15%换算）/).waitFor();
     assert.equal(await soyReference.getByRole('link',{name:'Righini 等（2024），表5',exact:true}).getAttribute('href'),'https://doi.org/10.1002/jsfa.13458');
     assert.equal(await page.getByLabel('大豆 候选目标产量 t/ha',{exact:true}).inputValue(),'');
     assert.equal(await page.getByLabel('大豆 目标含水率 %',{exact:true}).inputValue(),'');
     // Presentation-only transport fixture: exercise the actual R2 browser consumer without
     // creating native objects or granting scientific rights. Native T13 proof is independent.
     const path=root+'/crop-reviews/'+expected.review_id+'/native-assessment',sciencePath=path.replace('/native-assessment','/scientific-result');
     let writes=0,polls=0,display=true;
     const base={ok:true,attempt_id:'presentation-only-attempt',error_code:null,action_authority:false,receipts:[],assessment_refs:[],scientific_result_content_display_authority:'NOT_ESTABLISHED'};
     const ref={kind:'ApplicabilityAssessment',logical_id:'presentation-only-a08',version:'1',semantic_hash:'sha256:'+'a'.repeat(64)};
     const nativeHandler=async route=>{
      if(route.request().method()==='POST'){writes++;assert.deepEqual(route.request().postDataJSON(),{execution_mode:'BOUNDED_ASYNC',max_execution_ms:180000});return route.fulfill({status:202,json:{...base,status:'NATIVE_EXECUTION_ACCEPTED'}});}
      const status=writes===0?'NOT_REQUESTED':++polls===1?'NATIVE_EXECUTION_ACCEPTED':'NATIVE_PER_CROP_EVALUATIONS_RECORDED';
      return route.fulfill({status:200,json:{...base,status,...(status==='NOT_REQUESTED'?{bounded_async_max_execution_ms:180000}:{})}});
     };
     // The production projection already requires exact review/basis identity and a short-lived display lease.
     // Keep the original calibration/other-crop assertions; a fixture without these fields is now correctly hidden.
     const scientificHandler=route=>route.fulfill({status:200,json:{ok:true,review_id:expected.review_id,basis_sha256:expected.basis_sha256,journal_sha256:'c'.repeat(64),status:'NATIVE_PER_CROP_EVALUATIONS_RECORDED',display_status:display?'AUTHORIZED_RECORDED_RESULT':'DISPLAY_PERMISSION_NOT_ESTABLISHED',...(display?{approval_ref:'fixture-only-a08-display',valid_until:new Date(Date.now()+30000).toISOString()}:{}),action_authority:false,assessments:display?[{crop_code:'CORN',assessment_ref:ref,transport_status:'CALIBRATION_REQUIRED',runtime_use:'CONDITIONAL',scientific_use_status:'QUALIFIED',conditions:[],missing_context_semantic_ids:[],required_calibration_codes:['TEST_ONLY_CALIBRATION'],unsupported_constraint_codes:['TEST_ONLY_UNSUPPORTED']},{crop_code:'CORN',assessment_ref:{...ref,logical_id:'presentation-only-other-crop'},transport_status:'CONFLICT',runtime_use:'BLOCKED',scientific_use_status:'QUALIFIED',conditions:[{semantic_id:'crop.code',status:'MISMATCH'}],missing_context_semantic_ids:[],required_calibration_codes:[],unsupported_constraint_codes:[]}]:[]}});
     await page.route(origin+path,nativeHandler);await page.route(origin+sciencePath,scientificHandler);
     const cycle=page.getByLabel('比较周期',{exact:true});await cycle.selectOption('review-no-soil');await cycle.selectOption(expected.review_id);
     const apply=page.getByRole('button',{name:'申请科学评价',exact:true});
     await apply.click();
     await page.getByText('原生评价处理中',{exact:true}).first().waitFor();
     assert.equal(await apply.isDisabled(),true);
     const corn=page.locator('article.r2Candidate').filter({has:page.getByRole('heading',{name:'玉米',exact:true})});
     await corn.getByText('需要当地校准 / 其他作物知识已排除',{exact:true}).waitFor();
     assert.equal(await corn.getByText(/已有科学冲突，须核对/).count(),0);
     await corn.getByText('来源与限制',{exact:true}).click();
     await corn.getByText('当地校准要求：TEST_ONLY_CALIBRATION',{exact:true}).waitFor();
     await corn.getByText('未支持条件：TEST_ONLY_UNSUPPORTED',{exact:true}).waitFor();
     const noMissing=await corn.getByText('缺失上下文：本记录未列出缺失语义，不代表农业资料齐备',{exact:true}).all();assert.equal(noMissing.length,2);for(const item of noMissing)assert.equal(await item.isVisible(),true);
     assert.equal(await soyReference.getByText(/TEST_ONLY_CALIBRATION/).count(),0);assert.equal(writes,1);assert.ok(polls>=2);
     display=false;await cycle.selectOption('review-no-soil');await cycle.selectOption(expected.review_id);
     await corn.getByText('原生评价已记录，当前无可读取的授权结果',{exact:true}).waitFor();
     assert.equal(await corn.getByText(/TEST_ONLY_CALIBRATION/).count(),0);assert.equal(writes,1);
     await page.unroute(origin+path,nativeHandler);await page.unroute(origin+sciencePath,scientificHandler);
     await cycle.selectOption('review-no-soil');await cycle.selectOption(expected.review_id);
     await page.getByRole('button',{name:'申请科学评价',exact:true}).waitFor();
     const actual=await page.evaluate(p=>fetch(p).then(r=>r.json()),path);assert.equal(actual.status,'NOT_REQUESTED');
     console.log('PASS R2_Y3_ASYNC_CONSUMPTION_CALIBRATION_AND_DISPLAY_DENIAL_PRESENTATION_ONLY');
     // Historical display renewal: presentation transport only, never an ADR run or a grant.
     let historicalReads=0,historicalWrites=0,denyHistory=false,firstDeadline=0;
     const historicalNative=route=>{if(route.request().method()!=='GET')historicalWrites++;return route.fulfill({status:200,json:{...base,status:'NOT_REQUESTED'}});};
     const historicalScience=route=>{
      assert.equal(route.request().method(),'GET');historicalReads++;
      if(denyHistory)return route.fulfill({status:403,json:{ok:false,error:'TEST_ONLY_REVOKED'}});
      const until=Date.now()+5000;if(!firstDeadline)firstDeadline=until;
      return route.fulfill({status:200,json:{ok:true,review_id:expected.review_id,basis_sha256:'b'.repeat(64),checkpoint_sha256:'c'.repeat(64),receipt_sha256:'d'.repeat(64),status:'OWNER_NATIVE_EVALUATIONS_RECORDED',provenance:'OWNER_NATIVE_HISTORICAL',display_status:'AUTHORIZED_RECORDED_RESULT',valid_until:new Date(until).toISOString(),action_authority:false,assessments:['CORN','SOYBEAN'].map(crop_code=>({crop_code,assessment_ref:{...ref,logical_id:'historical-'+crop_code},transport_status:'CALIBRATION_REQUIRED',scientific_use_status:'QUALIFIED',runtime_use:'CONDITIONAL',required_calibration_codes:['TEST_ONLY_'+crop_code]}))}});
     };
     await page.route(origin+path,historicalNative);await page.route(origin+sciencePath,historicalScience);
     await cycle.selectOption('review-no-soil');await cycle.selectOption(expected.review_id);
     const ownerLabel='需要当地校准（Owner 原生历史评价，非经理发起）';
     await corn.getByText(ownerLabel,{exact:true}).waitFor();
     await soyReference.getByText(ownerLabel,{exact:true}).waitFor();
     assert.equal(await apply.isDisabled(),true);
     await page.waitForTimeout(Math.max(0,firstDeadline-Date.now()+150));
     assert.ok(historicalReads>=2);assert.equal(await corn.getByText(ownerLabel,{exact:true}).isVisible(),true);assert.equal(await soyReference.getByText(ownerLabel,{exact:true}).isVisible(),true);
     denyHistory=true;
     await corn.getByText('Owner 原生评价已记录，当前结果展示未授权',{exact:true}).waitFor();
     assert.equal(await soyReference.getByText('Owner 原生评价已记录，当前结果展示未授权',{exact:true}).isVisible(),true);
     assert.equal(await corn.getByText(/TEST_ONLY_CORN/).count(),0);assert.equal(historicalWrites,0);
     const deniedReads=historicalReads;await page.waitForTimeout(5200);assert.equal(historicalReads,deniedReads);
     await page.unroute(origin+path,historicalNative);await page.unroute(origin+sciencePath,historicalScience);
     await cycle.selectOption('review-no-soil');await cycle.selectOption(expected.review_id);
     console.log('PASS R2_Y3_OWNER_HISTORICAL_RENEWAL_AND_REVOCATION_PRESENTATION_ONLY');
     const before=await page.evaluate(p=>fetch(p).then(r=>r.json()),root+'/programs');
     await page.getByLabel('大豆 收获商品',{exact:true}).selectOption('SOYBEAN_GRAIN');
     await page.getByLabel('大豆 目标含水率 %',{exact:true}).fill('13');
     await page.getByLabel('大豆 候选目标产量 t/ha',{exact:true}).fill('2.8');
     await page.getByLabel('玉米 收获商品',{exact:true}).selectOption('SILAGE_MAIZE');
     await page.getByLabel('玉米 目标含水率 %',{exact:true}).fill('65');
     await page.getByLabel('玉米 候选目标产量 t/ha',{exact:true}).fill('45');
     assert.equal(await page.getByLabel('大豆 候选目标产量 t/ha',{exact:true}).inputValue(),'2.8');
     await page.getByText('计划种植面积尚未确认，目标总量待确定。登记面积和边界面积不自动作为计划面积。',{exact:true}).first().waitFor();
     assert.deepEqual((await page.evaluate(p=>fetch(p).then(r=>r.json()),root+'/programs')).item,before.item);
     assert.equal(await page.getByText('预计贡献毛利（非净利润；后续经营参考）',{exact:true}).count(),0);
    }
    await page.getByRole('button',{name:'选择玉米方案',exact:true}).click();
    await page.getByLabel('选择理由',{exact:true}).fill('TEST_ONLY manager choice with incomplete economics');
    await page.getByLabel('计划名称',{exact:true}).fill('TEST_ONLY selected crop plan');
    await constraints();for(const label of ['产量','品质','残留控制','节水','成本'])await page.getByLabel(label,{exact:true}).selectOption('medium');
    await constraints();
    if(expected.production){assert.equal(await page.getByLabel('目标产量 t/ha',{exact:true}).inputValue(),'45');assert.equal(await page.getByLabel('预算币种（如 USD）',{exact:true}).inputValue(),'');}
    else await page.getByLabel('预算币种（如 USD）',{exact:true}).selectOption('EUR');
    assert.equal(await page.getByLabel('计划作物季标识').count(),0);
    let autoCaptureRequests=0;const retainedBasisReads=[];
    const watchCapture=r=>{if(r.url()===origin+root+'/decision-bases'&&r.method()==='POST')autoCaptureRequests++;};
    const watchRetained=r=>{if(r.url().startsWith(origin+root+'/programs/')&&r.url().endsWith('/decision-bases')&&r.request().method()==='GET')retainedBasisReads.push(r);};
    if(expected.restoreCapture){
     const permission=await page.evaluate(p=>fetch(p,{cache:'no-store'}).then(r=>r.json()),root+'/programs');
     assert.equal(permission.item.basis_capture_available,false);
     page.on('request',watchCapture);page.on('response',watchRetained);
    }
    const auto=expected.restoreCapture?null:page.waitForResponse(r=>r.url()===origin+root+'/decision-bases'&&r.request().method()==='POST');
    const program=await receive('POST',root+'/programs',()=>page.getByRole('button',{name:'保存种植方案',exact:true}).click());
    assert.equal(program.payload.crop_selection.review_id,expected.review_id??'review-no-soil');
    if(expected.production){assert.equal(program.payload.crop_selection.business_objective,'ACHIEVE_PRODUCTION_TARGET');assert.equal(program.payload.budget,null);assert.deepEqual(program.payload.targets,{yield_kg_per_ha:45000,seasonal_irrigation_mm:null,yield_target_basis:{product_type:'SILAGE_MAIZE',moisture_pct:65,semantics:'MANAGER_DECLARED_PRODUCTION_TARGET'}});}
    assert.equal(program.payload.crop_selection.review_basis_sha256,expected.basis_sha256);
    assert.equal(program.payload.crop_selection.selected_crop_code,'CORN');assert.match(program.payload.season_id,/^season-[a-f0-9-]{36}$/);
    assert.equal(program.payload.crop_selection.selection_reason,'TEST_ONLY manager choice with incomplete economics');
    let ar=auto?await auto:null;
    if(expected.restoreCapture){
     const retainedPath=root+'/programs/'+program.payload.program_id+'/versions/'+program.fact_id+'/decision-bases';
     const notAdmitted='经营计划已保存；当前未获准新增决策时点，尚无已保存评价依据。基础管理可继续。';
     await page.getByText(notAdmitted,{exact:true}).first().waitFor();
     const originalRead=retainedBasisReads.find(r=>r.url()===origin+retainedPath);
     assert.ok(originalRead,'R2_KNOWN_DENIED_AUTOCAPTURE_MUST_READ_RETAINED_BASIS');
     assert.equal(originalRead.status(),200);assert.equal((await originalRead.json()).item,null);
     assert.equal(autoCaptureRequests,0);
     assert.equal(await page.getByRole('alert').filter({hasText:'经营计划已保存；决策资料未确认'}).count(),0);
     await page.reload();await enterField();
     await tab('计划',false);await page.getByLabel('已有经营计划',{exact:true}).selectOption(program.payload.program_id);
     await page.getByText(notAdmitted,{exact:true}).first().waitFor();
     await tab('科学');
     const captureButton=page.getByRole('button',{name:'补存当前决策资料',exact:true});
     assert.equal(await captureButton.isEnabled(),false);
     assert.equal(autoCaptureRequests,0,'R2_KNOWN_DENIED_AUTOCAPTURE_SENT_POST');
     page.off('request',watchCapture);page.off('response',watchRetained);
     // Do not weaken authorization coverage when the UI avoids the redundant
     // call: independently attempt the actual write with the current valid
     // manager session, CSRF, exact Program version and valid request ID.
     const denied=await page.evaluate(async({url,body})=>{
      const session=await fetch('/api/session',{cache:'no-store'}).then(r=>r.json());
      if(!session.authenticated||!session.csrf)throw Error('TEST_SESSION_REQUIRED');
      const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json','x-fdw-csrf':session.csrf,'idempotency-key':body.request_id},body:JSON.stringify(body)});
      return {status:r.status,data:await r.json()};
     },{url:root+'/decision-bases',body:{program_id:program.payload.program_id,program_fact_id:program.fact_id,request_id:randomUUID()}});
     assert.equal(denied.status,403,JSON.stringify(denied.data));
     assert.equal(denied.data.error,'MANAGER_AUTHORITY_DENIED');
     const afterDenied=await page.evaluate(async p=>{const r=await fetch(p,{cache:'no-store'});return {status:r.status,item:(await r.json()).item};},retainedPath);
     assert.equal(afterDenied.status,200);assert.equal(afterDenied.item,null);
     console.log('PASS R2_KNOWN_DENIED_AUTOCAPTURE_NO_POST_DIRECT_SERVER_DENIED_TEST_ONLY');
     await expected.restoreCapture();
     const refreshed=await receive('GET',root+'/programs',()=>page.getByRole('button',{name:'重新核对决策资料权限',exact:true}).click());
     assert.equal(refreshed.basis_capture_available,true);
     assert.equal(refreshed.programs.find(p=>p.payload.program_id===program.payload.program_id).fact_id,program.fact_id);
     await captureButton.waitFor();
     const recovered=page.waitForResponse(r=>r.url()===origin+root+'/decision-bases'&&r.request().method()==='POST');
     await captureButton.click();
     ar=await recovered;
     const read=await page.evaluate(p=>fetch(p).then(r=>r.json()),root+'/programs');
     assert.equal(read.item.programs.filter(p=>p.payload.program_id===program.payload.program_id).length,1);
     console.log('PASS R2_CUSTOMER_PARTIAL_SAVE_RECOVERY_WITHOUT_DUPLICATE_PROGRAM_TEST_ONLY');
    }
    assert.equal(ar.status(),200,await ar.text());const basis=(await ar.json()).item;
    assert.equal(basis.snapshot.assertions.find(x=>x.kind==='DECLARED_FIELD_PROGRAM').value.crop_selection,undefined);
    assert.deepEqual(basis.snapshot.assertions.find(x=>x.kind==='CUSTOMER_GOAL').value,program.payload.goal_profile);
    const saved=basis.basis.manager_program_snapshot;
    assert.equal(saved.program_fact_id,program.fact_id);
    assert.deepEqual(saved.payload.crop_selection,program.payload.crop_selection);
    if(expected.production)assert.deepEqual(saved.payload.targets,program.payload.targets);
    await page.getByText('已保存计划及当前版本的决策资料。科学或资源依据可能仍不完整。',{exact:true}).waitFor();
    await page.reload();await enterField();
    await tab('计划',false);await page.getByLabel('已有经营计划',{exact:true}).selectOption(program.payload.program_id);
    await page.getByText('已保存计划及当前版本的决策资料。科学或资源依据可能仍不完整。',{exact:true}).waitFor();
    await tab('科学');await page.getByText('技术追溯与历史资料',{exact:true}).click();
    await page.getByText('已保存资料编号：'+basis.fact_id,{exact:true}).waitFor();
    assert.equal(await page.getByLabel('已保存依据 ID').count(),0);
    console.log('PASS R2_CUSTOMER_WORKFLOW_AUTOMATIC_EXACT_BASIS_RELOAD_TEST_ONLY');
    await tab('计划',false);
    if(joint.r2.planS2){
     await tab('田块监测',false);const spatial=page.getByRole('region',{name:'当前计划空间资料',exact:true});
     let spatialWrites=0;
     const watchSpatialWrites=r=>{if(r.url().startsWith(origin+'/api/v1/manager/')&&r.method()!=='GET')spatialWrites++;};
     page.on('request',watchSpatialWrites);
     await spatial.getByText('当前边界版本与资料来源',{exact:true}).click();
     const currentGeometry=await page.evaluate(p=>fetch(p).then(r=>r.json()),root+'/geometry');
     const image=spatial.getByText(/最近有效影像：2025-11-03T00:00:00.000Z/);
     await image.waitFor();
     await spatial.getByText('Sentinel-2 边界版本：'+currentGeometry.geometry_updated_ts_ms+' · 最近完成检查：2025-11-05T12:00:00.000Z',{exact:true}).waitFor();
     const reloadSpatial=async()=>{
      const response=page.waitForResponse(r=>r.url()===origin+root+'/recorded-context'&&r.request().method()==='GET');
      await spatial.getByRole('button',{name:'核对当前空间资料',exact:true}).click();
      return (await response).json();
     };
     try{
      const pollSpatial=async()=>{
       const target=origin+root+'/recorded-context';
       let issued=false;
       const observe=r=>{if(r.url()===target&&r.method()==='GET')issued=true;};
       page.on('request',observe);
       const response=page.waitForResponse(r=>r.url()===target&&r.request().method()==='GET');
       // Advance incrementally and stop as soon as the browser issues the GET,
       // so simulated time cannot leap over a short server display grant while
       // the real network request is still outstanding.
       try{
        for(let step=0;step<62&&!issued;step++)await page.clock.runFor(1000);
        return (await response).json();
       }finally{page.off('request',observe);}
      };
      if(joint.r2.planS2.advanceCheck){
       joint.r2.planS2.advanceCheck();
       const refreshed=(await pollSpatial()).retained_s2_reference;
       assert.equal(refreshed?.sync?.last_checked_at,'2025-11-05T13:00:00.000Z');
       assert.equal(refreshed?.boundary_version,String(currentGeometry.geometry_updated_ts_ms));
       await spatial.getByText('Sentinel-2 边界版本：'+currentGeometry.geometry_updated_ts_ms+' · 最近完成检查：2025-11-05T13:00:00.000Z',{exact:true}).waitFor();
       await image.waitFor();
      }
      joint.r2.planS2.revoke();
      assert.equal((await (joint.r2.planS2.advanceCheck?pollSpatial():reloadSpatial())).retained_s2_reference??null,null);
      await spatial.getByText('未取得当前边界参考',{exact:true}).waitFor();
      await image.waitFor({state:'hidden'});
     }finally{joint.r2.planS2.restore();}
     // Virtual minutes were used only to exercise the two automatic reads.
     // Align browser wall time with the real API again before it evaluates
     // the newly issued, short grant on a separate manual validation read.
     if(joint.r2.planS2.advanceCheck)await page.clock.setSystemTime(Date.now());
     assert.ok((await reloadSpatial()).retained_s2_reference);
     await image.waitFor();
     page.off('request',watchSpatialWrites);
     assert.equal(spatialWrites,0);
     if(joint.r2.planS2.advanceCheck)console.log('PASS PRODUCT_CURRENT_PLAN_S2_VISIBLE_POLL_SAME_BOUNDARY_NO_WRITE_TEST_ONLY');
     console.log('PASS PRODUCT_CURRENT_PLAN_S2_EXACT_BOUNDARY_REVOKE_NO_WRITE_TEST_ONLY');
     await tab('计划',false);
    }
    if(expected.production){await tab('计划');await page.getByText('计划版本与历史',{exact:true}).click();await page.getByText(/已保存生产目标：青贮玉米 · 45 t\/ha · 含水率 65%/).waitFor();console.log('PASS R2_Y1_Y2_INDEPENDENT_TARGETS_SELECTED_PROGRAM_AND_BASIS_WITHOUT_ECONOMICS_TEST_ONLY');}
    console.log('PASS R2_BROWSER_CROP_REVIEW_TO_PROGRAM_BASIS_TEST_ONLY');
    return {program,basis};
   }
   await tab('计划',false);await page.getByRole('button',{name:'为已有作物季制定计划',exact:true}).click();
   await page.getByLabel('计划名称',{exact:true}).fill('TEST_ONLY R2 browser');
   await page.getByLabel('实际作物季',{exact:true}).selectOption(joint.r2.season);
   await (await optionalPlanInput(page,'种子标签品种代码',{exact:true})).fill('TEST_ONLY-CORN-VAR-OLD');
   await constraints();for(const label of ['产量','品质','残留控制','节水','成本'])await page.getByLabel(label,{exact:true}).selectOption('medium');
   await constraints();
   await (await optionalPlanInput(page,'目标产量 t/ha',{exact:true})).fill('6.5');
   await page.getByLabel('预算币种（如 USD）',{exact:true}).selectOption('USD');
   const auto=page.waitForResponse(r=>r.url()===origin+root+'/decision-bases'&&r.request().method()==='POST');
   const first=await receive('POST',root+'/programs',()=>page.getByRole('button',{name:'保存种植方案',exact:true}).click());
   assert.equal(first.payload.revision.edited_by,joint.r2.actor);
   assert.equal(first.payload.variety_code,'TEST_ONLY-CORN-VAR-OLD');
   assert.equal(first.payload.targets.seasonal_irrigation_mm,null);
   const ar=await auto;assert.equal(ar.status(),200,await ar.text());const saved=(await ar.json()).item;
   await page.getByText('已保存计划及当前版本的决策资料。科学或资源依据可能仍不完整。',{exact:true}).waitFor();
   await tab('科学');await page.getByText('技术追溯与历史资料',{exact:true}).click();
   assert.equal(saved.basis.program_fact_id,first.fact_id);assert.equal(saved.basis.action_authority,false);
   if(joint.r2.pair){assert.deepEqual(saved.basis.source_trace.mcft.state_record,joint.r2.pair.state_record);assert.deepEqual(saved.basis.source_trace.mcft.forecast_record,joint.r2.pair.forecast_record);assert.ok(saved.basis.missing_sources.includes('EVIDENCE_QUALIFICATION'));await page.getByText('精确来源引用（仅追溯）',{exact:true}).waitFor();}
   const soilWorkPath=root+'/programs/'+first.payload.program_id+'/soil-work';
   await tab('工作');await page.getByRole('button',{name:'刷新工作与反馈',exact:true}).click();
   await page.getByText('当前没有已保存的资料工作。',{exact:true}).waitFor();
   await page.getByLabel('资料需求原因',{exact:true}).fill('TEST_ONLY confirm soil report need');
   await page.getByLabel('责任人（声明，可选）',{exact:true}).fill('TEST_ONLY responsible party');
   const work=await receive('POST',soilWorkPath,()=>page.getByRole('button',{name:'确认并保存资料工作草案',exact:true}).click());
   assert.equal(work.draft.program_fact_id,first.fact_id);
   assert.equal(work.draft.basis_fact_id,saved.fact_id);
   assert.equal(work.draft.status,'DRAFT');
   assert.equal(work.draft.responsible_party_semantics,'DECLARED_NOT_ASSIGNED');
   assert.equal(work.draft.action_authority,false);
   await page.getByText('工作状态：已保存草案（未派发）',{exact:true}).waitFor();
   assert.equal(await page.getByRole('button',{name:'保存报告对应的后继依据',exact:true}).isEnabled(),false);
   assert.equal(await page.getByRole('button',{name:'确认并保存计划反馈',exact:true}).isEnabled(),false);
   const feedbackPath=soilWorkPath+'/'+work.fact_id+'/feedback';
   // The original browser grant intentionally excludes soil reads. Prove denial before the isolated report is admitted.
   assert.equal(await page.evaluate(p=>fetch(p).then(r=>r.status),feedbackPath),403);
   const report=joint.r2.addBrowserReport?await joint.r2.addBrowserReport():null;
   if(report){const emptyFeedback=await receive('GET',feedbackPath,()=>page.getByRole('button',{name:'回读修订记录',exact:true}).click());assert.equal(emptyFeedback,null);}
   await tab('计划');await constraints();await (await optionalPlanInput(page,'种子标签品种代码',{exact:true})).fill('TEST_ONLY-CORN-VAR-NEW');await page.getByLabel('季节灌溉目标 mm',{exact:true}).fill('0');
   const programPath=root+'/programs/'+first.payload.program_id;
   const next=await receive('PUT',programPath,()=>page.getByRole('button',{name:'保存新版本',exact:true}).click());
   assert.equal(next.payload.revision.previous_fact_id,first.fact_id);assert.equal(next.payload.targets.seasonal_irrigation_mm,0);assert.equal(next.payload.variety_code,'TEST_ONLY-CORN-VAR-NEW');
   await page.getByText('已保存计划及当前版本的决策资料。科学或资源依据可能仍不完整。',{exact:true}).waitFor();
   await tab('计划');await page.getByText('计划版本与历史',{exact:true}).click();
   const old=await receive('GET',programPath+'/versions/'+first.fact_id,()=>page.getByRole('button',{name:'回读上一版本',exact:true}).click());
   assert.deepEqual(old,first);assert.equal(old.payload.variety_code,'TEST_ONLY-CORN-VAR-OLD');
   let confirmedFeedback=null;
   if(report){
    await tab('工作');await page.getByRole('button',{name:'刷新已确认报告',exact:true}).click();
    const reportKey=report.document_id+':'+report.revision+':'+report.candidate_sha256;
    await page.getByLabel('选择已确认报告',{exact:true}).selectOption(reportKey);
    const successor=await receive('POST',root+'/decision-bases',()=>page.getByRole('button',{name:'保存报告对应的后继依据',exact:true}).click());
    assert.equal(successor.basis.program_fact_id,next.fact_id);
    assert.equal(successor.basis.manager_soil_report.candidate_sha256,report.candidate_sha256);
    assert.equal(successor.basis.manager_soil_report.original_sha256,report.original_sha256);
    assert.equal(successor.basis.manager_soil_report.confirmation_fact_id,report.confirmation_fact_id);
    assert.equal(successor.basis.status,'PARTIAL');assert.equal(successor.basis.action_authority,false);
    await page.getByText(/^已保存报告依据：/).waitFor();
    await page.getByLabel('计划处理方式',{exact:true}).selectOption('REVISE');
    await page.getByLabel('修订或维持理由',{exact:true}).fill('TEST_ONLY manager revised declared irrigation constraint after report');
    confirmedFeedback=await receive('POST',feedbackPath,()=>page.getByRole('button',{name:'确认并保存计划反馈',exact:true}).click());
    assert.equal(confirmedFeedback.feedback.baseline_basis_fact_id,saved.fact_id);
    assert.equal(confirmedFeedback.feedback.successor_basis_fact_id,successor.fact_id);
    assert.equal(confirmedFeedback.feedback.successor_program_fact_id,next.fact_id);
    assert.equal(confirmedFeedback.feedback.sampling_execution,'NOT_ESTABLISHED');
    assert.equal(confirmedFeedback.feedback.scientific_consumption,'NOT_ESTABLISHED');
    await page.getByText(/经理反馈：修订计划/).waitFor();
   }
   await page.getByRole('button',{name:'退出登录',exact:true}).click();
   if(joint.realGateway)await page.waitForURL(origin+'/auth/logged-out');
   await page.goto(origin+'/manager');
   await page.getByRole('link',{name:'经理登录'}).waitFor();
   assert.equal(await page.evaluate(p=>fetch(p).then(r=>r.status),root+'/decision-bases/'+saved.fact_id),401);
   await begin();
   await tab('计划',false);await page.getByLabel('已有经营计划',{exact:true}).selectOption(first.payload.program_id);
   await page.getByText('已保存计划及当前版本的决策资料。科学或资源依据可能仍不完整。',{exact:true}).waitFor();
   await tab('计划');await page.getByText('计划版本与历史',{exact:true}).click();
   await page.getByText('当前版本：'+next.fact_id,{exact:true}).waitFor();
   await page.getByRole('button',{name:'回读上一版本',exact:true}).click();
   const recovered=await receive('GET',programPath+'/versions/'+first.fact_id+'/decision-bases',()=>page.getByRole('button',{name:'查看上一版本决策资料',exact:true}).click());
   assert.deepEqual(recovered,saved);
   await tab('工作');const workRows=await receive('GET',soilWorkPath,()=>page.getByRole('button',{name:'刷新工作与反馈',exact:true}).click());
   assert.equal(workRows.length,1);
   assert.deepEqual(workRows[0].draft,work.draft);
   await page.getByLabel('已保存资料工作',{exact:true}).selectOption(work.fact_id);
   await page.getByText('工作状态：已保存草案（未派发）',{exact:true}).waitFor();
   if(confirmedFeedback){
    const recoveredFeedback=await receive('GET',feedbackPath,()=>page.getByRole('button',{name:'回读修订记录',exact:true}).click());
    assert.equal(recoveredFeedback.fact_id,confirmedFeedback.fact_id);
    assert.deepEqual(recoveredFeedback.feedback,confirmedFeedback.feedback);
    await page.getByText(/经理反馈：修订计划/).waitFor();
    console.log('PASS R2_BROWSER_CONFIRMED_REPORT_SUCCESSOR_BASIS_MANAGER_FEEDBACK_TEST_ONLY');
   }
   console.log('PASS R2_BROWSER_SOIL_WORK_DRAFT_EXACT_BASIS_AND_RELOGIN_READBACK_TEST_ONLY');
   await tab('计划');await page.getByText('计划版本与历史',{exact:true}).click();await page.getByText('计划版本：'+first.fact_id,{exact:true}).waitFor();
   console.log('PASS R2_MANAGER_BROWSER_CREATE_EDIT_EXACT_HISTORY_FRESH_SESSION_BASIS_TEST_ONLY',JSON.stringify({identity:joint.realGateway?'REAL_KEYCLOAK_FDW':'ISOLATED_IDENTITY',program_id:first.payload.program_id,first_fact_id:first.fact_id,next_fact_id:next.fact_id,basis_fact_id:saved.fact_id}));
   return {program:next,basis:saved,soilWorkFactId:work.fact_id,reportBasisFactId:confirmedFeedback?.feedback.successor_basis_fact_id??null};
  }
  await page.goto(origin+'/manager');
  await open();
  if(joint?.dual){
   const reviews=nativePath.replace(/\/[^/]+\/native-assessment$/,'');
   const read=path=>page.evaluate(p=>fetch(p).then(async r=>({status:r.status,body:await r.json()})),path);
   const select=id=>page.locator('article').filter({has:page.getByRole('heading',{name:id,exact:true})}).getByRole('button',{name:'查看评价进度'}).click();
   const post=async(path,click)=>{const pending=page.waitForResponse(r=>r.url()===origin+path&&r.request().method()==='POST');await click();const r=await pending;assert.equal(r.status(),200,await r.text());return r.json();};
   const assertResult=async(path)=>{
    await page.getByRole('button',{name:'查看科学适用性及证据缺口'}).click();
    const section=page.getByRole('region',{name:'科学评价'});
    await section.getByRole('heading',{name:'玉米',exact:true}).first().waitFor();
    await section.getByRole('heading',{name:'大豆',exact:true}).first().waitFor();
    const x=await read(path.replace('/native-assessment','/scientific-result'));assert.equal(x.status,200);assert.equal(x.body.display_status,'AUTHORIZED_RECORDED_RESULT');assert.equal(x.body.assessments.length,6);
    for(const crop of ['CORN','SOYBEAN']){const values=x.body.assessments.filter(a=>a.crop_code===crop);assert.equal(values.length,3);assert.ok(values.some(a=>a.transport_status==='DIRECTLY_APPLICABLE'));assert.ok(values.some(a=>a.transport_status==='CONFLICT'));}
    return x.body;
   };
   await page.getByRole('button',{name:'读取历史问题'}).click();await selectReview();
   const baseline=await post(nativePath,()=>page.getByRole('button',{name:'申请原生科学评价'}).click());assert.equal(baseline.status,'NATIVE_PER_CROP_EVALUATIONS_RECORDED');assert.equal(baseline.assessment_refs.length,6);
   const evidence=async(path)=>{await page.getByRole('button',{name:'查看农业知识证据'}).click();const x=await read(path.replace('/native-assessment','/knowledge-evidence'));assert.equal(x.status,200);assert.equal(x.body.display_status,'AUTHORIZED_RECORDED_EVIDENCE');assert.equal(x.body.items.length,3);assert.equal(x.body.crop_retrievals.length,2);for(const item of x.body.items){assert.equal(item.publication.license,'CC-BY-4.0');assert.ok(item.rights_grant_refs.length);await page.getByRole('heading',{name:item.source_title,exact:true}).waitFor();}return x.body;};
   const first=await assertResult(nativePath);await evidence(nativePath);assert.ok(first.assessments.some(a=>a.crop_code==='CORN'&&a.missing_context_semantic_ids.includes('fixture.site.ph')));
   await page.getByRole('button',{name:'需要处理',exact:true}).click();await page.getByRole('button',{name:'读取资料',exact:true}).click();
   await page.getByLabel('资料标识').fill('t13-supplement');await page.getByLabel('来源说明').fill('TEST_ONLY supplemental soil assertion');
   const csv='sample_id,sampled_on,latitude_deg,longitude_deg,depth_top_cm,depth_bottom_cm,analyte,value,unit,method\ns1,2026-01-01,51.4962957,4.3779148,0,10,ph_water,6.4,pH,water_1_1\n';
   await page.locator('input[type=file]').setInputFiles({name:'t13-soil.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
   const soil='/api/v1/fields/'+field+'/soil-documents';await post(soil,()=>page.getByRole('button',{name:'上传原始资料'}).click());
   const doc=page.locator('article').filter({has:page.getByRole('heading',{name:'t13-soil.csv · 版本 1',exact:true})});
   await post(soil+'/t13-supplement/confirm',()=>doc.getByRole('button',{name:'确认报告记录（不是科学认证）'}).click());
   await page.getByRole('button',{name:'农业问题',exact:true}).click();await page.getByRole('button',{name:'读取可用土检资料'}).click();await page.getByLabel('问题标识').fill('t13-successor');await page.getByLabel('目标开始日期').fill('2027-04-01');await page.getByLabel('目标结束日期').fill('2027-10-01');await page.getByRole('checkbox',{name:'t13-soil.csv / 1',exact:true}).check();
   await post(reviews,()=>page.getByRole('button',{name:'保存问题',exact:true}).click());
   await selectReview();await page.getByLabel('补充记录标识').fill('t13-followup');await page.locator('form').filter({has:page.getByRole('button',{name:'关联补充资料'})}).locator('select').selectOption('t13-successor');
   const linked=await post(reviews+'/review-no-soil/followups',()=>page.getByRole('button',{name:'关联补充资料'}).click());assert.equal(linked.result.baseline_status,'NATIVE_PER_CROP_EVALUATIONS_RECORDED');
   await select('t13-successor');const path=reviews+'/t13-successor/native-assessment';const successor=await post(path,()=>page.getByRole('button',{name:'申请原生科学评价'}).click());assert.equal(successor.status,'NATIVE_PER_CROP_EVALUATIONS_RECORDED');
   const second=await assertResult(path);await evidence(path);assert.ok(second.assessments.filter(a=>a.crop_code==='CORN').every(a=>!a.missing_context_semantic_ids.includes('fixture.site.ph')));
   assert.deepEqual((await read(nativePath)).body,baseline);
   await page.getByRole('button',{name:'退出登录'}).click();await page.waitForURL(origin+'/auth/logged-out');await page.goto(origin+'/manager');assert.equal((await read(nativePath)).status,401);
   await open();await page.getByRole('button',{name:'读取历史问题'}).click();await selectReview();assert.deepEqual((await read(nativePath)).body,baseline);assert.deepEqual((await read(path)).body,successor);
   await evidence(nativePath);
   // Reuse the actual authenticated browser session for the R2 dual-source
   // workbench, without changing or replaying the completed crop review.
   if(joint.beforeRevoke){
    const decisionPage=await context.newPage();decisionPage.setDefaultTimeout(20000);
    try{await joint.beforeRevoke(decisionPage,origin);}
    finally{await decisionPage.close();}
   }
   await joint.revoke();await page.getByRole('button',{name:'查看农业知识证据'}).click();await page.getByText('知识内容展示权限尚未建立或已失效，请重新读取。',{exact:true}).waitFor();const denied=await read(nativePath.replace('/native-assessment','/knowledge-evidence'));assert.equal(denied.body.display_status,'DISPLAY_PERMISSION_NOT_ESTABLISHED');assert.deepEqual(denied.body.items,[]);
   console.log('PASS_T13_NATIVE_RIGHTS_DISPLAY_AND_REVOCATION_TEST_ONLY');
   console.log('PASS_T13_REAL_BROWSER_SUPPLEMENT_SUCCESSOR_HISTORY_TEST_ONLY');
   return {baseline,successor};
  }
  if(followup){
   assert.equal(joint,undefined); // Independent isolated A08 wire fixture, never the A07-only lane.
   const reviews=nativePath.replace(/\/[^/]+\/native-assessment$/,'');
   const baseline=followup.baselineId,successor=followup.successorId;
   const select=id=>page.locator('article').filter({has:page.getByRole('heading',{name:id,exact:true})}).getByRole('button',{name:'查看评价进度'}).click();
   const read=path=>page.evaluate(p=>fetch(p).then(async r=>({status:r.status,body:await r.json()})),path);
   const post=async(path,click)=>{
    const pending=page.waitForResponse(r=>r.url()===origin+path&&r.request().method()==='POST');
    await click();const response=await pending;assert.equal(response.status(),200,await response.text());return response.json();
   };
   await page.getByRole('button',{name:'读取历史问题'}).click();await select(baseline);
   await page.getByText('原生评价引用数: 1',{exact:true}).waitFor();
   const baselineBefore=await read(nativePath);assert.equal(baselineBefore.status,200);assert.equal(baselineBefore.body.status,'NATIVE_ASSESSMENTS_RECORDED');
   await page.getByRole('button',{name:'查看科学适用性及证据缺口'}).click();
   await page.getByText('评价内容尚未获展示授权。',{exact:true}).waitFor();
   await page.getByRole('button',{name:'需要处理',exact:true}).click();
   await page.getByRole('button',{name:'读取资料',exact:true}).click();
   await page.getByLabel('资料标识').fill(followup.documentId);
   await page.getByLabel('来源说明').fill('TEST_ONLY browser supplemental soil assertion');
   await page.locator('input[type=file]').setInputFiles({name:followup.filename,mimeType:'text/csv',buffer:Buffer.from(followup.csv)});
   const soil='/api/v1/fields/'+field+'/soil-documents';
   const uploaded=await post(soil,()=>page.getByRole('button',{name:'上传原始资料'}).click());
   assert.equal(uploaded.revision,1);
   const doc=page.locator('article').filter({has:page.getByRole('heading',{name:followup.filename+' · 版本 1',exact:true})});
   await post(soil+'/'+followup.documentId+'/confirm',()=>doc.getByRole('button',{name:'确认报告记录（不是科学认证）'}).click());
   await doc.getByText(/经理已确认资料（非科学认证）/).waitFor();
   await page.getByRole('button',{name:'农业问题',exact:true}).click();
   await page.getByRole('button',{name:'读取可用土检资料'}).click();
   await page.getByLabel('问题标识').fill(successor);
   await page.getByLabel('目标开始日期').fill(followup.start);
   await page.getByLabel('目标结束日期').fill(followup.end);
   await page.getByRole('checkbox',{name:'soil.csv / 1',exact:true}).check();
   await page.getByRole('checkbox',{name:followup.filename+' / 1',exact:true}).check();
   const saved=await post(reviews,()=>page.getByRole('button',{name:'保存问题',exact:true}).click());
   assert.equal(saved.basis.documents.length,2);
   await select(baseline);await page.getByText('原生评价引用数: 1',{exact:true}).waitFor();
   await page.getByLabel('补充记录标识').fill(followup.followupId);
   await page.locator('form').filter({has:page.getByRole('button',{name:'关联补充资料'})}).locator('select').selectOption(successor);
   const linkPath=reviews+'/'+baseline+'/followups';
   const link=await post(linkPath,()=>page.getByRole('button',{name:'关联补充资料'}).click());
   assert.equal(link.result.baseline_status,'NATIVE_ASSESSMENTS_RECORDED');
   assert.equal(link.result.baseline_assessment_refs.length,1);
   assert.equal(link.result.evidence_delta[0].document_id,followup.documentId);
   const lineage=baseline+' → '+successor+' · 补充资料已关联';
   await page.getByText(lineage,{exact:true}).waitFor();
   await select(successor);await page.getByText('未申请评价',{exact:true}).waitFor();
   const successorPath=reviews+'/'+successor+'/native-assessment';
   const result=await post(successorPath,()=>page.getByRole('button',{name:'申请原生科学评价'}).click());
   assert.equal(result.status,'NATIVE_ASSESSMENTS_RECORDED');assert.equal(result.receipts.length,6);assert.equal(result.action_authority,false);
   await page.getByText('原生评价引用数: 1',{exact:true}).waitFor();
   assert.deepEqual(await read(nativePath),baselineBefore);
   await page.getByRole('button',{name:'退出登录'}).click();
   await page.getByRole('link',{name:'经理登录'}).waitFor();
   assert.equal((await read(successorPath)).status,401);
   await page.reload();await open();await page.getByRole('button',{name:'读取历史问题'}).click();
   await select(baseline);await page.getByText('原生评价引用数: 1',{exact:true}).waitFor();
   await page.getByRole('button',{name:'查看补充资料历史'}).click();await page.getByText(lineage,{exact:true}).waitFor();
   await select(successor);await page.getByText('原生评价引用数: 1',{exact:true}).waitFor();
   assert.deepEqual(await read(successorPath),{status:200,body:result});
   assert.deepEqual(await read(nativePath),baselineBefore);
   console.log('PASS T12_BROWSER_UPLOAD_CONFIRM_SUCCESSOR_LINK_REASSESS_FRESH_SESSION_TEST_ONLY');
   return {baselineBefore:baselineBefore.body,link:link.result,successor:result,saved};
  }
  if(joint?.climate){
   const read=path=>page.evaluate(p=>fetch(p).then(async r=>({status:r.status,body:await r.json()})),path);
   const climatePath=nativePath.replace('/native-assessment','/climate-context');
   await page.getByRole('button',{name:'读取历史问题'}).click();await selectReview();
   await page.getByText('未申请评价',{exact:true}).waitFor();
   const pending=page.waitForResponse(r=>r.url()===origin+nativePath&&r.request().method()==='POST');
   await page.getByRole('button',{name:'申请原生科学评价'}).click();const response=await pending;assert.equal(response.status(),200,await response.text());
   const evaluated=await response.json();assert.equal(evaluated.action_authority,false);assert.ok(evaluated.receipts.some(r=>r.operation==='createContextManifest'));
   const show=async()=>{
    await page.getByRole('button',{name:'查看历史农业气候'}).click();
    const section=page.getByRole('region',{name:'历史农业气候'});await section.getByRole('heading',{name:'323 · Wilhelminadorp'}).waitFor();
    const station=section.locator('article').filter({has:page.getByRole('heading',{name:'323 · Wilhelminadorp',exact:true})});
    const row=station.getByRole('row').filter({has:page.getByRole('cell',{name:'2016',exact:true})});
    await row.waitFor();
    assert.equal(await row.getByRole('cell',{name:'无观测',exact:true}).count(),6,await row.innerText());
    await section.getByRole('heading',{name:'340 · Woensdrecht Airport'}).waitFor();
    await section.getByRole('heading',{name:'350 · Gilze-Rijen Airport'}).waitFor();
    const result=await read(climatePath);assert.equal(result.status,200);assert.equal(result.body.status,'RECORDED');
    assert.equal(result.body.stations.length,3);assert.equal(result.body.spatial_transfer,'STATION_TO_FIELD_TRANSFER_NOT_ESTABLISHED');
    const s=result.body.stations.find(s=>s.station_id==='323');assert.equal(s.years.find(y=>y.year==='2016').observed_air_frost_days,null);
    return result.body;
   };
   const first=await show();if(joint.twin)await joint.twin.beforeRestart(page);await page.getByRole('button',{name:'退出登录'}).click();
   if(joint.realGateway){await page.waitForURL(origin+'/auth/logged-out');await page.goto(origin+'/manager');}
   await page.getByRole('link',{name:'经理登录'}).waitFor();assert.equal((await read(climatePath)).status,401);
   if(joint.restartIdentity)await joint.restartIdentity();
   await page.reload();await open();await page.getByRole('button',{name:'读取历史问题'}).click();await selectReview();
   assert.deepEqual(await show(),first);if(joint.twin)await joint.twin.afterRestart(page);
   if(joint.restartIdentity)console.log('PASS T10_REAL_KEYCLOAK_PROCESS_RESTART_HISTORY_READBACK_TEST_ONLY');
   console.log(joint.realGateway?'PASS T10_REAL_MANAGER_CLIMATE_BROWSER_NO_SOIL_FRESH_SESSION_TEST_ONLY':'PASS T10_MANAGER_CLIMATE_BROWSER_NO_SOIL_FRESH_SESSION_TEST_ONLY');
   return first;
  }
  const firstSession=await page.evaluate(()=>fetch('/api/session').then(r=>r.json()));
  if(joint?.alreadySaved){await page.getByRole('button',{name:'读取历史问题'}).click();}else{
  await page.getByLabel('问题标识').fill('review-no-soil');
  await page.getByLabel('目标开始日期').fill('2027-04-01');
  await page.getByLabel('目标结束日期').fill('2027-10-01');
  await page.getByRole('button',{name:'保存问题',exact:true}).click();
  }
  await selectReview();
  await page.getByText('未申请评价',{exact:true}).waitFor();
  const nativeResponse=page.waitForResponse(r=>r.url()===origin+nativePath&&r.request().method()==='POST');
  await page.getByRole('button',{name:'申请原生科学评价'}).click();
  const response=await nativeResponse;assert.equal(response.status(),200);
  const persisted=await response.json();assert.equal(persisted.action_authority,false);assert.equal(persisted.receipts.length,2);
  const first=await receipt();
  await page.getByRole('button',{name:'退出登录'}).click();
  if(joint?.realGateway){await page.waitForURL(origin+'/auth/logged-out');await page.goto(origin+'/manager');}
  await page.getByRole('link',{name:'经理登录'}).waitFor();
  assert.equal(await page.getByText(/^createDecisionProblem · /).count(),0);
  const denied=await page.evaluate(p=>fetch(p).then(r=>r.status),nativePath);assert.equal(denied,401);
  await page.reload();await open();
  const secondSession=await page.evaluate(()=>fetch('/api/session').then(r=>r.json()));
  assert.equal(firstSession.authenticated,true);assert.equal(secondSession.authenticated,true);assert.notEqual(firstSession.csrf,secondSession.csrf);
  await page.getByRole('button',{name:'读取历史问题'}).click();await selectReview();
  assert.deepEqual(await receipt(),first);
  const recovered=await page.evaluate(p=>fetch(p).then(r=>r.json()),nativePath);
  assert.deepEqual(recovered,persisted);
  if(joint){
   const path=nativePath.replace('/native-assessment','/knowledge-evidence');
   for(const which of ['expired','restore','revoked']){
    await joint.negative(which);
    await page.getByRole('button',{name:'查看农业知识证据'}).click();
    if(which==='restore'){await page.getByText(joint.item.summary,{exact:true}).waitFor();continue;}
    await page.getByText('知识内容展示权限尚未建立或已失效，请重新读取。',{exact:true}).waitFor();
    assert.equal(await page.getByText(joint.item.summary,{exact:true}).count(),0);
    const result=await page.evaluate(p=>fetch(p).then(r=>r.json()),path);
    assert.equal(result.display_status,'DISPLAY_PERMISSION_NOT_ESTABLISHED');assert.deepEqual(result.items,[]);
   }
   return;
  }
  console.log('PASS A07_CUSTOMER_EVIDENCE_BROWSER_FRESH_SESSION_TEST_ONLY');
  console.log('PASS P3P_BROWSER_NATIVE_NO_SOIL_SUBMISSION_LOGOUT_FRESH_SESSION_HISTORY_TEST_ONLY');
 }finally{await browser?.close();if(server)await new Promise(ok=>server.close(ok));}
}
