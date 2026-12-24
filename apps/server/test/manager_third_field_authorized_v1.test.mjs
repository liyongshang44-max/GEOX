async function optionalPlanInput(page,label,options){const closed=page.locator("details[data-manager-optional-plan-inputs]:not([open]) > summary");if(await closed.count()&&await closed.first().isVisible())await closed.first().click();return page.getByLabel(label,options);}
// TEST_ONLY: native Manager routes with an explicit, synthetic directory.
// This does not provision any customer grant or claim the local two-field host supports three.
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {ManagerAuthorityErrorV1,createManagerAuthorizerV1} from '../src/auth/manager_authority_v1.ts';
import {registerManagerLandInventoryV1} from '../src/routes/manager_land_inventory_v1.ts';
import {registerManagerDecisionWorkbenchV1} from '../src/routes/manager_decision_workbench_v1.ts';

const modulePath=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('existing native directory and plan routes support an explicitly authorized third field; revocation removes both', {skip:!modulePath},async t=>{
 const {PGlite}=await import(pathToFileURL(modulePath).href),db=new PGlite(),app=Fastify();
 t.after(async()=>{await app.close();await db.close();});
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const pool={query,connect:async()=>({query,release(){}})};
 await db.exec(`
 CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,area_ha numeric,area_m2 numeric,status text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint);
 CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint);
 INSERT INTO field_index_v1 VALUES
 ('t','p','g','a','TEST_ONLY A',NULL,10,NULL,'ACTIVE',1),('t','p','g','b','TEST_ONLY B',NULL,10,NULL,'ACTIVE',1),
 ('t','p','g','c','TEST_ONLY C',NULL,10,NULL,'ACTIVE',1),('other','p','g','alien','TEST_ONLY ALIEN',NULL,1,NULL,'ACTIVE',1);
 INSERT INTO field_season_index_v1 VALUES('t','c','season-c','TEST_ONLY 玉米','CORN',CURRENT_DATE-1,CURRENT_DATE+30,'ACTIVE',1,1);
 `);
 const now=Date.now(),issuer='fixture-idp',ref=id=>({issuer,id,version:'v1'}),tenant=ref('tenant'),membership=ref('membership');
 const assertion={issuer,subject:'fixture-manager',principal_kind:'HUMAN',canonical_tenant_ref:tenant,membership_ref:membership,membership_status:'ACTIVE',mapping_version:'v1',credential_ref:'a'.repeat(64),valid_until:new Date(now+45000).toISOString()};
 const common={...assertion,status:'ACTIVE',source_ref:ref('directory'),checked_at:new Date(now).toISOString()};
 const approvals=new Map(['a','b','c'].map(f=>[f,new Set(['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM',...(f==='c'?['WRITE_FIELD_PROGRAM']:[])])]));
 const land=(f,action)=>({...common,source_ref:ref('grant-'+f),actor_id:'fixture-manager',tenant_id:'t',project_id:'p',group_id:'g',field_id:f,action});
 const authority=createManagerAuthorizerV1({
  issuer,canonicalTenantRef:tenant,clock:()=>now,identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token){assert.equal(token,'TEST_ONLY');return assertion;},authorize(){return assertion;},authorizeResource(){throw Error('NOT_AUTHORIZED');},invalidate(){}},
  async resolveLandGrant({field_id,action}){return approvals.get(field_id)?.has(action)?land(field_id,action):null;},
  async resolveLandInventory(){return {...common,purpose:'LIST_MANAGED_FIELDS',grants:[...approvals].filter(([,a])=>a.has('READ_FIELD_GEOMETRY')).map(([f])=>land(f,'READ_FIELD_GEOMETRY'))};}
 });
 registerManagerLandInventoryV1(app,pool,authority);
 registerManagerDecisionWorkbenchV1(app,pool,authority);
 const base='/api/v1/manager/fields';
 const req=async(method,url,payload,status=200)=>{
  const r=await app.inject({method,url,headers:{authorization:'Bearer TEST_ONLY'},...(payload?{payload}:{})});
  assert.equal(r.statusCode,status,r.body);return r.json();
 };
 assert.deepEqual((await req('GET',base)).fields.map(f=>f.field_id).sort(),['a','b','c']);
 const draft={request_id:'p-third',season_id:'season-c',crop_code:'CORN',name:'TEST_ONLY 第三田原计划',goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},targets:{yield_kg_per_ha:null,seasonal_irrigation_mm:null},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null};
 await req('GET',base+'/alien/programs',undefined,403);
 await req('POST',base+'/b/programs',draft,403);
 const saved=(await req('POST',base+'/c/programs',draft)).item;
 const programs=base+'/c/programs';
 assert.equal((await req('GET',programs)).item.programs[0].fact_id,saved.fact_id);
 approvals.delete('c');
 assert.deepEqual((await req('GET',base)).fields.map(f=>f.field_id).sort(),['a','b']);
 await req('GET',programs,undefined,403);
 await req('POST',programs,{...draft,request_id:'p-revoked'},403);
 assert.equal((await db.query("SELECT count(*)::int AS n FROM facts WHERE source='manager/field-program/v1'")).rows[0].n,1);
});

test('local customer route writes additional drafts only on explicit approval; revoke keeps reads',{skip:!modulePath},async t=>{
 const {customerWorkspaceProfile,customerWorkspaceDirectory,customerWorkspaceLiveRoute,customerWorkspaceStructuralRoute,issuer,hash}=await import('../../../scripts/product/e2e01/contract.mjs');
 const {createManagerProgramV1}=await import('../src/domain/program/manager_field_program_v1.ts');
 const {PGlite}=await import(pathToFileURL(modulePath).href),db=new PGlite(),app=Fastify();
 t.after(async()=>{await app.close();await db.close();});
 const query=async(sql,values)=>{const r=await db.query(sql,values);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const pool={query,connect:async()=>({query,release(){}})};
 const now=Date.now(),expires=new Date(now+3600000).toISOString();
 const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', actions=['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM'];
 const basePolicy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,
  farm_name:'GEOX Independent Test Farm',revision:1,status:'ACTIVE',create_status:'REVOKED',field_grants:actions,approval_ref:'fixture-owner',expires_at:expires};
 const a=customerWorkspaceProfile(basePolicy,subject).field_id;
 const b='field_customer_'+hash('geox.customer.secondary.v1|'+a.slice('field_customer_'.length)).slice(0,32);
 const c='field_customer_'+'c'.repeat(32),d='field_customer_'+'d'.repeat(32);
 let policy={...basePolicy,r2_farm_scope:{farm_id:'fixture-farm',revision:1,status:'ACTIVE',approval_ref:'fixture-farm-grant',valid_until:expires,field_ids:[a,b],
  second_access:{status:'ACTIVE',actions:actions.slice(0,2),approval_ref:'fixture-b-grant',valid_until:expires}},
  r2_independent_farm_setup:{mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'fixture-setup-grant',valid_until:expires,actions:['CONFIRM_FARM_DIRECTORY']},
  r2_additional_field_reads:[{field_id:c,farm_id:'fixture-farm',status:'ACTIVE',approval_ref:'fixture-c-grant',valid_until:expires,
    plan_write:{status:'REVOKED',approval_ref:'fixture-c-write',valid_until:expires}},
   {field_id:d,farm_id:'fixture-farm',status:'ACTIVE',approval_ref:'fixture-d-read',valid_until:expires}]};
 const profile=customerWorkspaceProfile(policy,subject),gsc=profile.scope,scope=[gsc.tenant_id,gsc.project_id,gsc.group_id];
 await db.exec(`
 CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,area_ha numeric,area_m2 numeric,status text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint);
 CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint);`);
 for(const fid of [a,b,c,d])await query("INSERT INTO field_index_v1 VALUES($1,$2,$3,$4,$4,NULL,10,NULL,'ACTIVE',1)",[...scope,fid]);
 for(const [field,season,status] of [[c,'existing','ACTIVE'],[c,'later','PLANNED'],[c,'closed','CLOSED'],[d,'fourth','ACTIVE']])
  await query("INSERT INTO field_season_index_v1 VALUES($1,$2,$3,'TEST_ONLY','CORN',CURRENT_DATE-1,CURRENT_DATE+10,$4,1,1)",[gsc.tenant_id,field,season,status]);
 // Seed an already registered, correctly scoped plan via the native fact writer;
 // the TEST_ONLY manager under test never receives the fixture writer's grant.
 const seed=await createManagerProgramV1({query},{...gsc,field_id:c,actor_id:'fixture-plan-writer',grant_source_ref:{issuer:'fixture',id:'fixture-plan-writer',version:'1'}},{
  request_id:'seed-existing',season_id:'existing',name:'TEST_ONLY 第三田已有计划',crop_code:'CORN',
  goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},
  targets:{yield_kg_per_ha:null,seasonal_irrigation_mm:null},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null},()=>{});
 const registry={async relation(){return {ref:{id:'fixture-registry',version:'1'},value:{second_read:true,second_initial_write:false}};}};
 const read=()=>policy;
 const directory=customerWorkspaceDirectory(read,profile,async fid=>(await query("SELECT 1 FROM field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4",[...scope,fid])).rows.length===1,()=>now,registry);
 let unrelated=false;
 const setWrite=status=>{policy={...policy,revision:policy.revision+1,r2_additional_field_reads:policy.r2_additional_field_reads.map(row=>row.field_id===c?{...row,plan_write:{...row.plan_write,status}}:row)};};
 const assertion=()=>({issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:profile.tenantRef,membership_ref:unrelated?{...profile.membershipRef,id:'other-member'}:profile.membershipRef,membership_status:'ACTIVE',mapping_version:'fdw-local-mapping-v1',credential_ref:hash('fixture-token'),valid_until:expires});
 const authority=createManagerAuthorizerV1({issuer,canonicalTenantRef:profile.tenantRef,clock:()=>now,...directory,identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token){assert.equal(token,'TEST_ONLY');return {};},authorize:assertion,authorizeResource(){throw Error('NOT_AUTHORIZED');},invalidate(){}}});
 const chromiumPath=process.env.GEOX_TEST_ADDITIONAL_FIELD_CHROMIUM;
 let browser;
 t.after(()=>browser?.close());
 if(chromiumPath){
  const dist=resolve('apps/web/.local-manager-r2-decide/dist');
  app.get('/manager/decisions',async(_req,r)=>r.type('text/html').send(await readFile(join(dist,'index.html'))));
  app.get('/manager-assets/assets/:name',async(req,r)=>{
   const name=req.params.name;
   if(!/^[a-zA-Z0-9_.-]+$/.test(name))return r.code(404).send();
   return r.type(name.endsWith('.js')?'application/javascript':'text/css').send(await readFile(join(dist,'assets',name)));
  });
  app.get('/api/session',(req,r)=>req.headers.cookie?.includes('fixture_additional=present')?{authenticated:true,csrf:'TEST_CSRF'}:r.code(401).send({authenticated:false}));
  app.get('/auth/login',(_req,r)=>r.header('set-cookie','fixture_additional=present; Path=/; HttpOnly; SameSite=Strict').redirect('/manager/decisions'));
 }
 app.addHook('onRequest',async(req,reply)=>{
  if(chromiumPath&&!req.raw.url.startsWith('/api/v1/'))return;
  if(chromiumPath&&req.headers.cookie?.includes('fixture_additional=present')){
   if(req.method!=='GET'&&req.headers['x-fdw-csrf']!=='TEST_CSRF')return reply.code(403).send({ok:false});
   req.headers.authorization='Bearer TEST_ONLY';
  }
  if(!customerWorkspaceStructuralRoute(req.method,req.raw.url,a,b,true,profile.additional_field_ids,profile.additional_plan_write_ids)||!customerWorkspaceLiveRoute(req.method,req.raw.url,profile,read,()=>now))return reply.code(403).send({ok:false});
 });
 registerManagerLandInventoryV1(app,pool,authority);
 registerManagerDecisionWorkbenchV1(app,pool,authority,undefined,undefined,undefined,undefined,undefined,undefined,undefined,{
   field:fid=>profile.additional_field_ids.includes(fid),
   assertWriteCurrent(g){
    if(!customerWorkspaceLiveRoute('POST','/api/v1/manager/fields/'+g.field_id+'/programs',profile,read,()=>now)||
      g.grant_source_ref.version!==String(policy.revision)+':'+hash(JSON.stringify(policy)))
     throw new ManagerAuthorityErrorV1(403,'ADDITIONAL_FIELD_DRAFT_WRITE_NOT_CURRENT');
   }
 });
 const base='/api/v1/manager/fields',url=base+'/'+c+'/programs';
 const get=(pathname,method='GET',payload)=>app.inject({url:pathname,method,headers:{authorization:'Bearer TEST_ONLY'},...(payload?{payload}:{})});
 assert.deepEqual((await get(base)).json().fields.map(f=>f.field_id).sort(),[a,b,c,d].sort());
 let r=await get(url);assert.equal(r.statusCode,200,r.body);assert.equal(r.json().item.programs[0].fact_id,seed.fact_id);assert.equal(r.json().item.additional_field_plan_access,'READ_ONLY');
 assert.equal((await get(url,'POST')).statusCode,403);
 unrelated=true;assert.equal((await get(url)).statusCode,403);unrelated=false;
 setWrite('ACTIVE');
 assert.equal((await get(url)).json().item.additional_field_plan_access,'DRAFTS_ONLY');
 const body={request_id:'new-scoped-draft',season_id:'later',name:'TEST_ONLY 有界草案',crop_code:'CORN',
  goal_profile:seed.payload.goal_profile,targets:seed.payload.targets,constraints:seed.payload.constraints,budget:seed.payload.budget};
 const wrote=await get(url,'POST',body);assert.equal(wrote.statusCode,200,wrote.body);const p=wrote.json().item;
 assert.equal(p.payload.status,'DRAFT');assert.deepEqual(p.payload.execution_policy.auto_execute_allowed_task_types,[]);
 const edit={expected_fact_id:p.fact_id,goal_profile:body.goal_profile,targets:{...body.targets,planned_area_ha:8},constraints:body.constraints,budget:body.budget};
 const revised=await get(url+'/'+p.payload.program_id,'PUT',edit);assert.equal(revised.statusCode,200,revised.body);
 assert.equal(revised.json().item.payload.targets.planned_area_ha,8);
 assert.equal((await get(url,'POST',{...body,request_id:'closed-rejected',season_id:'closed'})).statusCode,409);
 assert.equal((await get(url,'POST',{...body,request_id:'dup-rejected'})).statusCode,409);
 assert.equal((await get(url,'POST',{...body,request_id:'season-rejected',create_planned_season:true,planned_season_period:{start_date:'2032-05-01',end_date:'2032-06-01'}})).statusCode,409);
 assert.equal((await get(base+'/'+d+'/programs','POST',{...body,season_id:'fourth'})).statusCode,403);
 assert.equal((await get(base+'/'+c,'PUT',{})).statusCode,403);
 assert.equal((await get(base+'/'+c+'/decision-bases','POST',{})).statusCode,403);
 assert.equal((await get(url+'/'+p.payload.program_id+'/operating-records','POST',{})).statusCode,403);
 let lastRevision=revised.json().item.fact_id;
 if(chromiumPath){
  const host=await app.listen({host:'127.0.0.1',port:0});
  const {chromium,expect}=await import('@playwright/test');
  browser=await chromium.launch({executablePath:chromiumPath,headless:true,args:['--no-sandbox']});
  const page=await browser.newPage();
  await page.goto(host+'/manager/decisions');await page.getByRole('link',{name:'经理登录'}).click();
  const open=async fid=>{
   const back=page.getByRole('button',{name:'返回农场',exact:true});if(await back.count())await back.click();
   await page.getByRole('region',{name:'田块目录'}).getByRole('button',{name:new RegExp(fid)}).click();
  };
  const planTab=()=>page.getByRole('navigation',{name:'计划工作台分区'}).getByRole('button',{name:'生产季计划',exact:true}).click();
  await open(c);await planTab();await page.getByLabel('已有经营计划').selectOption(p.payload.program_id);
  await expect(page.getByRole('button',{name:'已确定玉米 · 新建计划季',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'编辑生产目标',exact:true}).click();
  await (await optionalPlanInput(page,'计划种植面积 ha',{exact:true})).fill('9');
  const save=page.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname===url+'/'+p.payload.program_id);
  await page.getByRole('button',{name:'保存新版本',exact:true}).click();
  const response=await save;assert(response.ok(),await response.text());lastRevision=(await response.json()).item.fact_id;
  await expect(page.getByRole('region',{name:'已保存生产目标'}).getByText('9 ha',{exact:true})).toBeVisible();
  await open(d);await planTab();
  await expect(page.getByText('此田计划只读。',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'为已有作物季制定计划',exact:true})).toHaveCount(0);
  console.log('BROWSER_ADDITIONAL_FIELD_EXACT_DRAFT_WRITE_C_READ_ONLY_D=PASS');
 }
 setWrite('REVOKED');
 assert.equal((await get(url)).json().item.additional_field_plan_access,'READ_ONLY');
 assert.equal((await get(url+'/'+p.payload.program_id,'PUT',edit)).statusCode,403);
 assert.equal((await get(url)).json().item.programs.find(v=>v.payload.program_id===p.payload.program_id).fact_id,lastRevision);
 assert.deepEqual((await get(base)).json().fields.map(f=>f.field_id).sort(),[a,b,c,d].sort());
 policy={...policy,revision:policy.revision+1,r2_additional_field_reads:policy.r2_additional_field_reads.map(x=>x.field_id===c?{...x,status:'REVOKED'}:x)};
 assert.deepEqual((await get(base)).json().fields.map(f=>f.field_id).sort(),[a,b,d].sort());
 assert.equal((await get(url)).statusCode,403);
 assert.equal((await get(base+'/'+a+'/programs')).statusCode,200);
 assert.equal((await db.query("SELECT count(*)::int AS n FROM facts WHERE source='manager/field-program/v1'")).rows[0].n,chromiumPath?4:3);
});
