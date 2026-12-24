import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {pathToFileURL} from 'node:url';
import {registerManagerDecisionWorkbenchV1} from '../src/routes/manager_decision_workbench_v1.ts';
import {registerManagerProductionInputsV1,readManagerPlanSharedResourcesV1} from '../src/routes/manager_production_inputs_v1.ts';
import {ManagerAuthorityErrorV1} from '../src/auth/manager_authority_v1.ts';
import {farmOperatingSubtotal} from '../../web/src/features/manager/ManagerOperatingRecordsV1.tsx';
const path=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('atomic original cost line split: exact existing per-field authority, no partial versions, idempotent readback, locked provenance', {skip:!path},async t=>{
 const {PGlite}=await import(pathToFileURL(path).href),db=new PGlite(),app=Fastify();
 t.after(async()=>{await app.close();await db.close();});
 let revokeAfterFirstOperating=false,operatingInsertCount=0;
 const q=async(sql,params)=>{const r=await db.query(sql,params);if(revokeAfterFirstOperating&&sql.startsWith("INSERT INTO public.facts")&&params?.[2]==='manager/season-operating/v1'){operatingInsertCount++;revokeB=true;}return {...r,rowCount:r.rows.length||r.affectedRows||0};};let queue=Promise.resolve();
 const pool={connect:async()=>{const prior=queue;let release;queue=new Promise(r=>release=r);await prior;return {query:q,release};}};
 await db.exec(`CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint);
 CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint);
 INSERT INTO field_index_v1 VALUES('t','p','g','alloc-A'),('t','p','g','alloc-B'),('t','p','other','alloc-C');
 INSERT INTO field_season_index_v1 VALUES('t','alloc-A','sA','TEST_ONLY','CORN',CURRENT_DATE-7,CURRENT_DATE+7,'ACTIVE',1,1),('t','alloc-B','sB','TEST_ONLY','CORN',CURRENT_DATE-7,CURRENT_DATE+7,'ACTIVE',1,1),('t','alloc-C','sC','TEST_ONLY','CORN',CURRENT_DATE-7,CURRENT_DATE+7,'ACTIVE',1,1);`);
 let denyB=false,revokeB=false,denyReadB=false;let checks=0,expireAfter=Infinity;
 const authority={async authorize(_token,f,action){if(!['alloc-A','alloc-B','alloc-C'].includes(f)||f==='alloc-B'&&action==='READ_FIELD_PROGRAM'&&denyReadB)throw new ManagerAuthorityErrorV1(403,'DENIED');return {tenant_id:'t',project_id:'p',group_id:f==='alloc-C'?'other':'g',field_id:f,actor_id:'manager',action,credential_ref:'test',mapping_version:'1',valid_until_ms:Date.now()+60000,grant_source_ref:{id:'lease',issuer:'fixture',version:'1'}};},
  assertCurrent(a,f,action){if(f!==a.field_id||action!==a.action||f==='alloc-B'&&revokeB||++checks>=expireAfter)throw new ManagerAuthorityErrorV1(403,'DENIED');}};
 const additional={field:f=>f==='alloc-B',assertWriteCurrent(){},assertOperatingWriteCurrent(){if(denyB)throw new ManagerAuthorityErrorV1(403,'ADDITIONAL_FIELD_OPERATING_READ_ONLY');}};
 registerManagerDecisionWorkbenchV1(app,pool,authority,{select:()=>null},undefined,undefined,undefined,'alloc-A',undefined,undefined,additional);
 registerManagerProductionInputsV1(app,pool,authority);
 const base=f=>'/api/v1/manager/fields/'+f;
 const req=async(method,url,payload,status=200)=>{const r=await app.inject({method,url,headers:{authorization:'Bearer TEST_ONLY'},...(payload?{payload}:{})});assert.equal(r.statusCode,status,r.body);return r.json();};
 const plans={};
 for(const [field,season] of [['alloc-A','sA'],['alloc-B','sB'],['alloc-C','sC']]){
  plans[field]=(await req('POST',base(field)+'/programs',{request_id:'plan-'+season,season_id:season,crop_code:'CORN',name:'TEST_ONLY '+field,goal_profile:{yield_priority:'high',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},targets:{yield_kg_per_ha:null,seasonal_irrigation_mm:null},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null})).item;
 }
 const target=(field,amount_minor,expected_fact_id=null)=>({field_id:field,season_id:plans[field].payload.season_id,program_id:plans[field].payload.program_id,program_fact_id:plans[field].fact_id,expected_fact_id,amount_minor});
 const day=new Date(Date.now()-86400000).toISOString().slice(0,10),payload={request_id:'alloc-request-1',source_ref:'TEST_ONLY original invoice',line_ref:'1',item:'transport',occurred_on:day,currency:'CNY',total_minor:120000,parts:[target('alloc-A',60000),target('alloc-B',60000)]};
 const route=base('alloc-A')+'/programs/'+plans['alloc-A'].payload.program_id+'/operating-allocations';
 const operating=f=>base(f)+'/programs/'+plans[f].payload.program_id+'/operating-records';
 const count=async()=>(await q("SELECT count(*)::int AS n FROM facts WHERE source IN ('manager/cost-allocation/v1','manager/season-operating/v1')")).rows[0].n;
 await req('POST',route,{...payload,total_minor:119999},400);assert.equal(await count(),0);
 denyB=true;await req('POST',route,payload,403);denyB=false;assert.equal(await count(),0);
 denyReadB=true;await req('POST',route,payload,403);denyReadB=false;assert.equal(await count(),0);
 await req('POST',route,{...payload,parts:[target('alloc-A',60000),target('alloc-C',60000)]},403);assert.equal(await count(),0);
 await req('POST',route,{...payload,parts:[target('alloc-A',60000),target('alloc-B',60000,'stale-version')]},409);assert.equal(await count(),0);
 // Revocation after transaction starts (including after initial checks)
 checks=0;expireAfter=18;await req('POST',route,payload,403);expireAfter=Infinity;assert.equal(await count(),0);
 revokeAfterFirstOperating=true;await req('POST',route,payload,403);assert.equal(operatingInsertCount,1);revokeAfterFirstOperating=false;revokeB=false;assert.equal(await count(),0);
 const result=(await req('POST',route,payload)).item;assert.equal(result.parts.length,2);assert.equal(await count(),3);
 const replay=(await req('POST',route,payload)).item;assert.equal(replay.idempotent_replay,true);assert.equal(await count(),3);
 await req('POST',route,{...payload,request_id:'other-nonce'},409);assert.equal(await count(),3);
 const views=await Promise.all(['alloc-A','alloc-B'].map(async f=>(await req('GET',operating(f))).item));
 for(const v of views){
  assert.equal(v.versions.length,1);assert.equal(v.versions[0].request_id,payload.request_id);assert.equal(v.current.records.lines[0].amount_minor,60000);
  assert.equal(v.years[0].costs[0].allocation.allocation_id,result.allocation_id);assert.deepEqual(Object.keys(v.years[0].costs[0].allocation).sort(),['allocation_id','part_ref']);
  assert.equal(v.current.records.lines[0].line_ref,'1');assert.equal(v.current.records.lines[0].allocation,undefined);
 }
 assert.notEqual(views[0].years[0].costs[0].allocation.part_ref,views[1].years[0].costs[0].allocation.part_ref);
 const year=day.slice(0,4),subtotal=farmOperatingSubtotal(year,views.map(v=>v.years));
 assert.equal(subtotal.suspectedDuplicates.length,0);assert.equal(subtotal.totals[0].recorded_cost_minor,120000);
 const unverified={...views[0].years[0].costs[0],amount_minor:10000};delete unverified.allocation;
 const conflict=farmOperatingSubtotal(year,[...views.map(v=>v.years),[{year,costs:[unverified],sales:[]}]]);
 assert.equal(conflict.suspectedDuplicates.length,1);assert.deepEqual(conflict.totals,[]);
 const duplicated=farmOperatingSubtotal(year,[...views.map(v=>v.years),views[0].years]);
 assert.equal(duplicated.suspectedDuplicates.length,1);assert.deepEqual(duplicated.totals,[]);

 const f='alloc-A',v=views[0],old=v.current.records,other={...old.lines[0],source_ref:'other',line_ref:'2',amount_minor:2000};
 await req('POST',operating(f),{request_id:'edit-split',expected_fact_id:v.current.fact_id,records:{...old,lines:[{...old.lines[0],amount_minor:1}]}},409);
 const edit=await req('POST',operating(f),{request_id:'add-unrelated',expected_fact_id:v.current.fact_id,records:{...old,lines:[...old.lines,other]}});
 const next=(await req('GET',operating(f))).item;assert.equal(next.current.fact_id,edit.item.fact_id);assert.equal(next.years[0].costs[0].allocation.allocation_id,result.allocation_id);
 revokeB=true;await req('GET',operating('alloc-B'),undefined,403);await req('POST',route,payload,403);revokeB=false;
 console.log('PASS_ATOMIC_EQUAL_COST_ALLOCATION_SCOPED_ROLLBACK_AND_REPLAY_TEST_ONLY');
 if(process.env.GEOX_TEST_ALLOC_BROWSER==='1'){
  const {chromium,expect}=await import('@playwright/test');
  const {readFile}=await import('node:fs/promises');const {resolve}=await import('node:path');
  // This app is a test fixture with a fixed local TEST_ONLY identity, never
  // a production gateway. The actual per-field and allocation handlers run.
  const address=await app.listen({host:'127.0.0.1',port:0});
  const browser=await chromium.launch({executablePath:process.env.GEOX_TEST_CHROMIUM??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  try{
   const page=await browser.newPage({viewport:{width:1280,height:900}});
   let writeCount=0,resourceWrites=0,external=0,committed=false;
   await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==address){external++;return route.abort();}
    if(url.pathname==='/api/session')return route.fulfill({json:{authenticated:true,csrf:'a'.repeat(43),expiresAt:new Date(Date.now()+3600000).toISOString()}});
    if(url.pathname==='/api/v1/manager/fields'&&route.request().method()==='GET')return route.fulfill({json:{ok:true,workspace_name:'TEST_ONLY alloc farm',fields:(revokeB?['alloc-A']:['alloc-A','alloc-B']).map(f=>({field_id:f,name:'TEST_ONLY '+f,area_ha:7,field_updated_ts_ms:1}))}});
    if(url.pathname==='/manager/decisions')return route.fulfill({status:200,contentType:'text/html',body:await readFile(resolve('apps/web/.local-manager-r2-decide/dist/index.html'))});
    if(url.pathname.startsWith('/manager-assets/assets/')){const name=url.pathname.split('/').pop();return route.fulfill({status:200,contentType:name.endsWith('.js')?'application/javascript':name.endsWith('.css')?'text/css':'application/octet-stream',body:await readFile(resolve('apps/web/.local-manager-r2-decide/dist/assets',name))});}
    if(url.pathname.startsWith('/api/')){
     const r=await app.inject({method:route.request().method(),url:url.pathname+url.search,headers:{authorization:'Bearer TEST_ONLY'},...(route.request().postData()?{payload:route.request().postData(),headers:{authorization:'Bearer TEST_ONLY','content-type':'application/json'}}:{})});
     if(route.request().method()==='POST'&&url.pathname.endsWith('/operating-allocations')){
      writeCount++;assert.equal(r.statusCode,200,r.body);committed=true;return route.abort('failed');
     }
     if(route.request().method()==='POST'&&url.pathname.endsWith('/shared-resources')){resourceWrites++;assert.equal(r.statusCode,200,r.body);}
     return route.fulfill({status:r.statusCode,contentType:'application/json',body:r.body});
    }
    return route.abort();
   });
   await page.goto(address+'/manager/decisions');
   await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'年度计划',exact:true}).click();
   const form=page.getByRole('region',{name:'跨田原凭证费用分摊',exact:true});
   await form.getByRole('button',{name:'登记跨田分摊费用'}).click();
   for(const [k,value] of [['原凭证编号','TEST_ONLY browser split'],['原凭证行号','1'],['分摊业务日期',day],['分摊项目','TEST_ONLY 运输'],['原行总金额','1200.00']])await form.getByLabel(k,{exact:true}).fill(value);
   for(const [i,f] of [[1,'alloc-A'],[2,'alloc-B']]){
    await form.getByLabel('分摊计划 '+i,{exact:true}).selectOption(JSON.stringify([f,plans[f].payload.season_id,plans[f].payload.program_id]));
    await form.getByLabel('分摊金额 '+i,{exact:true}).fill('600.00');
   }
   await form.getByRole('button',{name:'核对原凭证及分摊'}).click();
   await expect(form.getByRole('button',{name:'统一确认分摊'})).toBeVisible();
   assert.equal(writeCount,0);
   await form.getByRole('button',{name:'统一确认分摊'}).click();
   await expect.poll(()=>committed).toBe(true);assert.equal(writeCount,1);
   await page.reload();await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'年度计划',exact:true}).click();
   await expect(form.getByText('已核对原凭证全部分摊回执，没有重发。',{exact:true})).toBeVisible();
   const annual=page.getByRole('region',{name:'农场年度经营凭证汇总',exact:true});
   await expect(annual.getByText('2,420.00 CNY',{exact:true})).toBeVisible();
   assert.equal(writeCount,1);
   console.log('PASS_ONE_ORIGINAL_COST_LINE_BROWSER_EQUAL_SPLIT_ATOMIC_LOST_ACK_READBACK_TEST_ONLY');
   await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'资源资产',exact:true}).click();
   await page.getByLabel('已授权土地',{exact:true}).selectOption('alloc-A');
   const resources=page.getByRole('region',{name:'人员设备库存供水档案'});
   await resources.getByRole('button',{name:'登记资源',exact:true}).click();
   await expect(resources.getByLabel('人员类别',{exact:true})).not.toBeVisible();
   await expect(resources.getByLabel('可用性开始时间',{exact:true})).not.toBeVisible();
   await expect(resources.getByLabel('资源资料来源',{exact:true})).toBeVisible();
   await expect(resources.getByLabel('资源资料日期',{exact:true})).toBeVisible();
   await resources.getByLabel('资源名称',{exact:true}).fill('TEST_ONLY shared worker');
   await resources.getByLabel('资源资料来源',{exact:true}).fill('TEST_ONLY staffing declaration');
   await resources.getByLabel('资源资料日期',{exact:true}).fill(day);
   await resources.getByRole('button',{name:'核对可共享田块'}).click();
   await resources.getByLabel('共享至 TEST_ONLY alloc-B').check();
   await resources.getByRole('button',{name:'确认保存资源'}).click();
   await expect(resources.getByText('资源登记已保存并回读确认',{exact:true})).toBeVisible();
   assert.equal(resourceWrites,1);
   const shared=(await req('GET',base('alloc-A')+'/shared-resources')).item;
   assert.equal(shared.current.intent.resources.length,1);
   assert.deepEqual(shared.current.intent.resources[0].field_refs,['alloc-A','alloc-B']);
   assert.equal((await req('GET',base('alloc-B')+'/shared-resources')).item.current,null);
   const g=await authority.authorize('TEST_ONLY','alloc-B','READ_FIELD_PROGRAM');
   const source=await readManagerPlanSharedResourcesV1({query:q},authority,'TEST_ONLY',g,'alloc-A',check=>check());
   assert.equal(source.resources[0].resource_id,shared.current.intent.resources[0].resource_id);
   assert.equal(source.fact_id,shared.current.fact_id);
   assert.equal(source.allocation,'NOT_ESTABLISHED');
   revokeB=true;await req('GET',base('alloc-A')+'/shared-resources',undefined,403);revokeB=false;
   console.log('PASS_ONE_SHARED_RESOURCE_BROWSER_SINGLE_WRITE_TWO_PLAN_SCOPE_NO_ALLOCATION_TEST_ONLY');
   // Second resource cannot silently inherit the previous declaration's source or shared scope.
   await resources.getByRole('button',{name:'刷新资源档案'}).click();
   await resources.getByRole('button',{name:'登记资源',exact:true}).click();
   await resources.getByLabel('资源名称',{exact:true}).fill('TEST_ONLY new worker');
   await expect(resources.getByLabel('资源资料来源',{exact:true})).toHaveValue('');
   await expect(resources.getByLabel('资源资料日期',{exact:true})).toHaveValue('');
   await expect(resources.getByRole('button',{name:'确认保存资源'})).toBeDisabled();
   await resources.getByLabel('资源资料来源',{exact:true}).fill('TEST_ONLY independent declaration');
   await resources.getByLabel('资源资料日期',{exact:true}).fill(day);
   await resources.getByRole('button',{name:'确认保存资源'}).click();
   await expect(resources.getByText('资源登记已保存并回读确认',{exact:true})).toBeVisible();
   assert.equal(resourceWrites,2);
   const second=(await req('GET',base('alloc-A')+'/shared-resources')).item;
   assert.equal(second.current.intent.resources.length,2);
   assert.deepEqual(second.current.intent.resources[0],shared.current.intent.resources[0]);
   assert.equal(second.current.intent.resources[1].source_ref,'TEST_ONLY independent declaration');
   assert.deepEqual(second.current.intent.resources[1].field_refs,['alloc-A']);
   console.log('PASS_INDEPENDENT_RESOURCE_PROVENANCE_NO_INHERITANCE_TEST_ONLY');
   assert.equal(second.current.intent.resources[1].availability,null);
   console.log('PASS_RESOURCE_BASIC_FORM_OPTIONAL_TIMING_HIDDEN_UNKNOWN_PRESERVED_TEST_ONLY');
   // Remember only a field reference, never rely on it for access.
   await page.getByLabel('已授权土地',{exact:true}).selectOption('alloc-B');
   await page.reload();
   await expect(page.getByLabel('本次管理的田块',{exact:true})).toHaveValue('alloc-B');
   await page.goto('about:blank');
   let revokedReads=0;const observe=r=>{if(r.url().startsWith(address+'/api/v1/manager/fields/alloc-B'))revokedReads++;};
   page.on('request',observe);revokeB=true;
   await page.goto(address+'/manager/decisions');
   await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'田块',exact:true}).click();
   await expect(page.getByLabel('已授权土地',{exact:true})).toHaveValue('alloc-A');
   assert.equal(await page.evaluate(()=>sessionStorage.getItem('geox-manager-last-authorized-field-v1')),null);
   assert.equal(revokedReads,0);
   assert.equal(resourceWrites,2);assert.equal(writeCount,1);
   page.off('request',observe);revokeB=false;
   console.log('PASS_LAST_FIELD_RESTORE_FRESH_DIRECTORY_REVOKE_ZERO_WRITES_TEST_ONLY');
   // Two legitimate plans on the same field: use the single active season,
   // but never select a future plan—or choose between ambiguous active seasons.
   await db.exec("INSERT INTO field_season_index_v1 VALUES('t','alloc-A','sA-next','TEST_ONLY future','CORN',CURRENT_DATE+30,CURRENT_DATE+100,'PLANNED',2,2)");
   const nextPlan=(await req('POST',base('alloc-A')+'/programs',{request_id:'plan-A-next',season_id:'sA-next',crop_code:'CORN',name:'TEST_ONLY future plan',goal_profile:{yield_priority:'high',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},targets:{yield_kg_per_ha:null,seasonal_irrigation_mm:null},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null})).item;
   const catalog=(await req('GET',base('alloc-A')+'/programs')).item;
   assert.equal(catalog.programs.length,2);assert.notEqual(nextPlan.payload.program_id,plans['alloc-A'].payload.program_id);
   await page.reload();
   await page.getByLabel('本次管理的田块',{exact:true}).selectOption('alloc-A');
   const products=page.getByRole('navigation',{name:'GEOX 五产品导航'});
   await products.getByRole('button',{name:/^FOP/}).click();
   const plan=page.getByRole('region',{name:'当前生产计划',exact:true});
   await expect(plan.getByText('TEST_ONLY alloc-A',{exact:true})).toBeVisible();
   await expect(plan.getByText('TEST_ONLY future plan',{exact:true})).not.toBeVisible();
   assert.equal(resourceWrites,2);assert.equal(writeCount,1);
   await page.goto('about:blank');
   // This is deliberately ambiguous isolated fixture metadata, not a
   // permitted production season transition. A manager must choose explicitly.
   await db.exec("UPDATE field_season_index_v1 SET status='ACTIVE' WHERE field_id='alloc-A' AND season_id='sA-next'");
   await page.goto(address+'/manager/decisions');
   await expect(page.getByLabel('本次管理的田块',{exact:true})).toHaveValue('alloc-A');
   await products.getByRole('button',{name:/^FOP/}).click();
   await expect(plan.getByText('尚未选择生产计划',{exact:true})).toBeVisible();
   const choose=page.getByLabel('已有经营计划',{exact:true});
   await expect(choose).toBeVisible();
   await expect(choose).toHaveValue('');
   assert.ok(await choose.locator('option').evaluateAll(options=>options.some(o=>o.textContent.includes('TEST_ONLY future plan'))));
   await expect(plan.getByText('尚未选择生产计划',{exact:true})).toBeVisible();
   assert.equal(resourceWrites,2);assert.equal(writeCount,1);
   console.log('PASS_UNIQUE_ACTIVE_SEASON_PLAN_AUTO_OPEN_AMBIGUOUS_REQUIRES_EXPLICIT_CHOICE_TEST_ONLY');
  }finally{await browser.close();}
 }

});
