async function optionalPlanInput(page,label,options){const closed=page.locator("details[data-manager-optional-plan-inputs]:not([open]) > summary");if(await closed.count()&&await closed.first().isVisible())await closed.first().click();return page.getByLabel(label,options);}
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createManagerAuthorizerV1,ManagerAuthorityErrorV1} from '../src/auth/manager_authority_v1.ts';
import {registerManagerFieldCommandsV1} from '../src/routes/manager_field_commands_v1.ts';
import {registerManagerDecisionWorkbenchV1} from '../src/routes/manager_decision_workbench_v1.ts';
import {independentFarmSetupReaderV1} from '../src/routes/manager_independent_farm_setup_v1.ts';
import {registerManagerLandInventoryV1} from '../src/routes/manager_land_inventory_v1.ts';
import {registerManagerFieldWorkRecordsV1} from '../src/routes/manager_field_work_records_v1.ts';
import {registerManagerProductionInputsV1} from '../src/routes/manager_production_inputs_v1.ts';
import {registerManagerSoilDocumentsV1} from '../src/routes/manager_soil_documents_v1.ts';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {customerWorkspaceProfile,customerWorkspaceDirectory,customerWorkspaceCreateBodyAllowed,customerAdditionalRegistrationGrantCurrent,customerAdditionalBoundaryGrantCurrent,customerAdditionalFirstSeasonGrantCurrent,customerAdditionalNextSeasonGrantCurrent,customerAdditionalOperatingWriteCurrent,customerAdditionalMeasureWriteCurrent,customerHistoricalProductionAllowed,customerActiveSeasonIntakeCurrent,createCustomerProductionScienceReader,customerAdditionalSeedConfirmation,customerWorkspaceStructuralRoute,customerWorkspaceLiveRoute,issuer,hash} from '../../../scripts/product/e2e01/contract.mjs';

const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
const browserPath=process.env.GEOX_TEST_ADDITIONAL_FIELD_CHROMIUM;
const active=process.env.GEOX_TEST_ADDITIONAL_ACTIVE_INTAKE==='1';
const plannedSoy=process.env.GEOX_TEST_ADDITIONAL_PLANNED_SOY==='1';
if(plannedSoy&&(active||!browserPath))throw Error('Planned soybean requires new-farm browser fixture');
const workAccess=process.env.GEOX_TEST_ADDITIONAL_FIELD_WORK==='1';
const operatingAccess=process.env.GEOX_TEST_ADDITIONAL_FIELD_OPERATING==='1';
const scienceAccess=process.env.GEOX_TEST_ADDITIONAL_FIELD_SCIENCE==='1';
const resourceAccess=process.env.GEOX_TEST_ADDITIONAL_FIELD_RESOURCES==='1';
const measureAccess=process.env.GEOX_TEST_ADDITIONAL_FIELD_MEASURES==='1';
const historyAccess=process.env.GEOX_TEST_ADDITIONAL_FIELD_HISTORY==='1';
const nextSeasonAccess=process.env.GEOX_TEST_ADDITIONAL_NEXT_SEASON==='1';
const nextSoy=process.env.GEOX_TEST_ADDITIONAL_NEXT_SOY==='1';
if(nextSoy&&!nextSeasonAccess)throw Error('Next soybean requires the next-season fixture');
if(nextSeasonAccess&&!historyAccess)throw Error('Next season requires the original closed-season fixture');
if(historyAccess&&(!measureAccess||!browserPath))throw Error('Additional history requires the full manager browser fixture');
const soilAccess=process.env.GEOX_TEST_ADDITIONAL_FIELD_SOIL==='1';
if(soilAccess&&(!scienceAccess||!browserPath))throw Error('Soil requires the science manager browser fixture');
if(measureAccess&&!resourceAccess)throw Error('Additional measures require resource fixture');
if(resourceAccess&&!scienceAccess)throw Error('Additional resources require science fixture');
if(scienceAccess&&!operatingAccess)throw Error('Additional science fixture requires the integrated business fixture');
if(operatingAccess&&!workAccess)throw Error('Additional operating fixture requires the explicit work fixture');
if(workAccess&&!active)throw Error('Additional work fixture requires active intake');
const name=active?'TEST_ONLY 普通新客户农场':'GEOX Independent Test Farm';
test('TEST_ONLY manager can register exact additional slots, with no inherited writes and no replay onto a different slot',{skip:!pg},async t=>{
 const app=Fastify(),{PGlite}=await import(pathToFileURL(pg).href),db=new PGlite();
 let browser,closedClock=null,withdrawOnInsert=false,withdrawOnPolygon=false,withdrawOnSeason=false;
 t.after(async()=>{await browser?.close();await app.close();await db.close();});
 await db.exec(`
 CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,
  area_ha numeric,area_m2 numeric,geojson_json jsonb,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,
   created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id,season_id));`);
 if(soilAccess){
  // Execute the existing product schema against the disposable database only.
  await db.exec('CREATE SCHEMA geox_manager_v1; CREATE ROLE geox_runtime_v1;');
  await db.exec(await readFile('apps/server/db/migrations/product/2026_11_26_manager_persistence_v1.sql','utf8'));
 }
 const now=Date.now(),expires=new Date(now+(historyAccess?90*86400000:3600000)).toISOString();
 const fixtureClock=()=>closedClock?Date.parse(closedClock):now;
 const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
 const basic={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,
  farm_name:name,revision:1,status:'ACTIVE',create_status:'ACTIVE',
  field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','UPDATE_FIELD','CREATE_PLANNED_SEASON',...(workAccess?['READ_FIELD_WORK_RECORD','WRITE_FIELD_WORK_RECORD']:[]),...(soilAccess?['READ_SOIL_DOCUMENT','UPLOAD_SOIL_DOCUMENT','CONFIRM_SOIL_DOCUMENT']:[]),...(resourceAccess?['READ_SHARED_RESOURCES','WRITE_SHARED_RESOURCES']:[]),...(scienceAccess?['READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS','READ_DECISION_BASIS','CAPTURE_DECISION_BASIS']:[])],approval_ref:'test-owner',expires_at:expires};
 const A=customerWorkspaceProfile(basic,subject).field_id;
 const B='field_customer_'+hash('geox.customer.secondary.v1|'+A.slice('field_customer_'.length)).slice(0,32);
 const C='field_customer_'+'c'.repeat(32),D='field_customer_'+'d'.repeat(32),E='field_customer_'+'e'.repeat(32);
 const row=(field_id,label,registration)=>({field_id,farm_id:'farm-test',status:'ACTIVE',approval_ref:'read-'+label,valid_until:expires,
   ...(registration?{registration:{status:'ACTIVE',approval_ref:'create-'+label,valid_until:expires},boundary_write:{status:'ACTIVE',approval_ref:'boundary-'+label,valid_until:expires}}:{})});
 let policy={...basic,r2_farm_scope:{farm_id:'farm-test',revision:1,status:'ACTIVE',approval_ref:'test-farm',valid_until:expires,field_ids:[A,B],
  second_access:{status:'ACTIVE',actions:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'],approval_ref:'read-b',valid_until:expires}},
  r2_independent_farm_setup:{mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'test-setup',valid_until:expires,actions:['CONFIRM_FARM_DIRECTORY','READ_SHARED_SEED_STOCK']},
  r2_additional_field_reads:[...[C,D].map((fid,i)=>({...row(fid,i?'d':'c',true),plan_write:{status:'ACTIVE',approval_ref:'plan-'+i,valid_until:expires},first_season_write:{status:'ACTIVE',approval_ref:'season-'+i,valid_until:expires},...(!i&&workAccess?{work_access:{status:'ACTIVE',approval_ref:'work-c-owner',valid_until:expires}}:{}),...(!i&&operatingAccess?{operating_write:{status:'ACTIVE',approval_ref:'operating-c-owner',valid_until:expires}}:{}),...(!i&&soilAccess?{soil_access:{status:'ACTIVE',approval_ref:'soil-c-owner',valid_until:expires}}:{}),...(!i&&measureAccess?{measure_write:{status:'ACTIVE',approval_ref:'measure-c-owner',valid_until:expires}}:{}),...(!i&&resourceAccess?{resource_access:{status:'ACTIVE',approval_ref:'resource-c-owner',valid_until:expires}}:{}),...(!i&&scienceAccess?{science_access:{status:'ACTIVE',approval_ref:'science-c-owner',valid_until:expires}}:{}),...(!i?{stock_participation:{status:'ACTIVE',approval_ref:'stock-c',valid_until:expires,warehouse_id:'FIXTURE-WAREHOUSE',lot_id:'FIXTURE-LOT',confirm_use:true}}:{})})),row(E,'e',false)]};
 const malformed=structuredClone(policy);malformed.r2_additional_field_reads[0].first_season_write.approval_ref='plan-0';
 assert.throws(()=>customerWorkspaceProfile(malformed,subject),/CUSTOMER_ADDITIONAL_FIELD_FIRST_SEASON_WRITE_INVALID/);
 const overlong=structuredClone(policy);overlong.r2_additional_field_reads[0].plan_write.valid_until=new Date(now+300000).toISOString();
 if(operatingAccess)overlong.r2_additional_field_reads[0].operating_write.valid_until=overlong.r2_additional_field_reads[0].plan_write.valid_until;
 if(measureAccess)overlong.r2_additional_field_reads[0].measure_write.valid_until=overlong.r2_additional_field_reads[0].plan_write.valid_until;
 assert.throws(()=>customerWorkspaceProfile(overlong,subject),/CUSTOMER_ADDITIONAL_FIELD_FIRST_SEASON_WRITE_INVALID/);
 if(workAccess){
  const bad=structuredClone(policy);bad.r2_additional_field_reads[0].work_access.approval_ref=bad.r2_additional_field_reads[0].plan_write.approval_ref;
  assert.throws(()=>customerWorkspaceProfile(bad,subject),/CUSTOMER_ADDITIONAL_FIELD_WORK_ACCESS_INVALID/);
 }
 if(operatingAccess){
  const bad=structuredClone(policy);bad.r2_additional_field_reads[0].operating_write.approval_ref=bad.r2_additional_field_reads[0].plan_write.approval_ref;
  assert.throws(()=>customerWorkspaceProfile(bad,subject),/CUSTOMER_ADDITIONAL_FIELD_OPERATING_WRITE_INVALID/);
 }
 const changeD=(action,status)=>{policy={...policy,revision:policy.revision+1,r2_additional_field_reads:policy.r2_additional_field_reads.map(x=>x.field_id===D?{...x,[action]:{...x[action],status}}:x)};};
 const revokeD=()=>{policy={...policy,revision:policy.revision+1,r2_additional_field_reads:policy.r2_additional_field_reads.map(x=>x.field_id===D?{...x,registration:{...x.registration,status:'REVOKED'}}:x)};};
 const query=async(sql,values)=>{
  const r=closedClock&&sql==='SELECT clock_timestamp() AS now'?await db.query('SELECT $1::timestamptz AS now',[closedClock]):await db.query(sql,values);
  if(withdrawOnInsert&&sql.startsWith('INSERT INTO public.field_index_v1')&&values?.[3]===D){withdrawOnInsert=false;revokeD();}
  if(withdrawOnPolygon&&sql.startsWith("INSERT INTO public.field_polygon_v1")&&values?.[1]===D){withdrawOnPolygon=false;changeD("boundary_write","REVOKED");}
  if(withdrawOnSeason&&sql.startsWith('INSERT INTO public.field_season_index_v1')&&values?.[1]===D){
   withdrawOnSeason=false;changeD('first_season_write','REVOKED');
  }
  return {...r,rows:r.rows.map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,v instanceof Uint8Array&&!Buffer.isBuffer(v)?Buffer.from(v):v]))),rowCount:r.rows.length||r.affectedRows||0};
 };
 let queue=Promise.resolve();
 const pool={query,connect:async()=>{const prior=queue;let release;queue=new Promise(ok=>{release=ok;});await prior;return {query,release};}};
 const profile=customerWorkspaceProfile(policy,subject),scope=[profile.scope.tenant_id,profile.scope.project_id,profile.scope.group_id];
 for(const [id,name] of [[A,'TEST_ONLY 原田 A'],[B,'TEST_ONLY 原田 B']])
  await query("INSERT INTO public.field_index_v1 VALUES($1,$2,$3,$4,$5,$5,10,100000,NULL,'ACTIVE',1,1)",[...scope,id,name]);
 // E has authorization to read if registered, but not a registration slot.
 const persistedRegistry=independentFarmSetupReaderV1(pool,{mode:'TEST_ONLY',workspace_name:name,farm_id:'farm-test',
  anchor:A,second:B,async resolveCapability(){return null;}});
 const registry={hasOtherRegisteredField:persistedRegistry.hasOtherRegisteredField,
  async relation(){return {ref:{id:'test-registry',version:'1'},value:{second_read:true,second_initial_write:false}};}};
 await query("INSERT INTO public.field_index_v1 VALUES($1,$2,$3,$4,$5,$5,10,100000,NULL,'ACTIVE',1,1)",
  ['foreign-tenant',profile.scope.project_id,profile.scope.group_id,E,'Foreign registered field']);
 assert.equal(await registry.hasOtherRegisteredField(profile.scope),false);
 await query('DELETE FROM public.field_index_v1 WHERE tenant_id=$1',['foreign-tenant']);
 const read=()=>policy,dirs=customerWorkspaceDirectory(read,profile,
  async fid=>(await query('SELECT 1 FROM field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',[...scope,fid])).rows.length===1,fixtureClock,registry);
 let wrongMembership=false;
 const assertion=()=>({issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:profile.tenantRef,
  membership_ref:wrongMembership?{...profile.membershipRef,id:'unrelated'}:profile.membershipRef,
  membership_status:'ACTIVE',mapping_version:'fdw-local-mapping-v1',credential_ref:hash('test-registration'),valid_until:expires});
 const authorizer=createManagerAuthorizerV1({issuer,canonicalTenantRef:profile.tenantRef,clock:fixtureClock,...dirs,
  identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(x){assert.equal(x,'TEST_ONLY');return {};},authorize:assertion,authorizeResource(_ctx,which){assert.equal(which.action,'CREATE_FIELD');return {};},invalidate(){}}});
 const base='/api/v1/manager/fields';
 const reg={farmLockFields:[A,B],isAdditional:fid=>profile.additional_registration_ids.includes(fid),isCurrent:g=>customerAdditionalRegistrationGrantCurrent(policy,profile,g,fixtureClock)};
 if(browserPath){
  const dist=resolve('apps/web/.local-manager-r2-decide/dist');
  app.get('/manager/decisions',async(_q,r)=>r.type('text/html').send(await readFile(join(dist,'index.html'))));
  app.get('/manager-assets/assets/:name',async(req,r)=>{
   const name=req.params.name;if(!/^[a-zA-Z0-9_.-]+$/.test(name))return r.code(404).send();
   return r.type(name.endsWith('.js')?'application/javascript':'text/css').send(await readFile(join(dist,'assets',name)));
  });
  app.get('/api/session',(req,r)=>req.headers.cookie?.includes('fixture_register=1')?{authenticated:true,csrf:'TEST_CSRF'}:r.code(401).send({authenticated:false}));
  app.get('/auth/login',(_q,r)=>r.header('set-cookie','fixture_register=1; Path=/; HttpOnly; SameSite=Strict').redirect('/manager/decisions'));
 }
 app.addHook('onRequest',async(req,reply)=>{
  if(!req.raw.url.startsWith('/api/v1/'))return;
  if(browserPath&&req.headers.cookie?.includes('fixture_register=1')){
   if(req.method!=='GET'&&req.headers['x-fdw-csrf']!=='TEST_CSRF')return reply.code(403).send({ok:false});
   req.headers.authorization='Bearer TEST_ONLY';
  }
  if(!customerWorkspaceStructuralRoute(req.method,req.raw.url,A,B,true,profile.additional_field_ids,profile.additional_plan_write_ids,profile.additional_boundary_write_ids,profile.additional_work_ids,profile.additional_operating_write_ids,profile.additional_science_ids,profile.additional_resource_ids,profile.additional_measure_write_ids)||
     !customerWorkspaceLiveRoute(req.method,req.raw.url,profile,read,fixtureClock))return reply.code(403).send({ok:false});
 });
 app.addHook('preHandler',async(req,reply)=>{
  if(req.method==='POST'&&req.raw.url===base&&!customerWorkspaceCreateBodyAllowed(req.body,profile))return reply.code(403).send({ok:false});
 });
 registerManagerLandInventoryV1(app,pool,authorizer,profile.farm_name,reg);
 if(workAccess)registerManagerFieldWorkRecordsV1(app,pool,authorizer);
 if(scienceAccess)registerManagerProductionInputsV1(app,pool,authorizer);
 if(soilAccess)registerManagerSoilDocumentsV1(app,pool,authorizer);
 const science= scienceAccess?createCustomerProductionScienceReader({
  siteFromWorkbench:true,readPolicy:read,subject,clock:fixtureClock,
  readBundle(){throw Error('No private scientific source is authorized in this fixture');},
  assertAuthority:a=>authorizer.assertCurrent(a,a.field_id,a.action),
  async readBoundary(sc){
   const q=await query('SELECT p.polygon_geojson_json,p.updated_ts_ms FROM public.field_index_v1 f JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4',[sc.tenant_id,sc.project_id,sc.group_id,sc.field_id]);
   if(q.rows.length!==1)return null;
   const row=q.rows[0],geometry=row.polygon_geojson_json,updated_ts_ms=String(row.updated_ts_ms);
   return {...sc,geometry,updated_ts_ms,boundary_version:updated_ts_ms,boundary_sha256:digest({geometry,updated_ts_ms}),geometry_sha256:digest(geometry),region_hint:null};
  }
 }):undefined;
 const initialBoundary={isAdditional:fid=>profile.additional_field_ids.includes(fid),isCurrent:g=>customerAdditionalBoundaryGrantCurrent(policy,profile,g,fixtureClock)};
 registerManagerFieldCommandsV1(app,pool,authorizer,{additionalRegistration:reg,additionalInitialBoundary:initialBoundary});
 registerManagerDecisionWorkbenchV1(app,pool,authorizer,science?{select:()=>null,readProductionScienceInputs:science,historicalProductionAllowed:(a,season)=>customerHistoricalProductionAllowed(policy,a,season,subject,fixtureClock())}:undefined,undefined,undefined,undefined,A,undefined,active?a=>customerActiveSeasonIntakeCurrent(policy,profile,a,fixtureClock):undefined,{
  field:fid=>profile.additional_field_ids.includes(fid),
  assertMeasureWriteCurrent(a){
   if(!customerAdditionalMeasureWriteCurrent(policy,profile,a,fixtureClock))throw new ManagerAuthorityErrorV1(403,'ADDITIONAL_FIELD_MEASURE_READ_ONLY');
  },
  assertOperatingWriteCurrent(a){
   if(!customerAdditionalOperatingWriteCurrent(policy,profile,a,fixtureClock))throw new ManagerAuthorityErrorV1(403,'ADDITIONAL_FIELD_OPERATING_READ_ONLY');
  },
  assertWriteCurrent:a=>{
   if(a.grant_source_ref.version!==String(policy.revision)+':'+hash(JSON.stringify(policy)))throw new ManagerAuthorityErrorV1(403,'DRAFT_REVOKED');
  },
  async readSowingBatch(_c,a){
   const batch={warehouse_id:'FIXTURE-WAREHOUSE',lot_id:'FIXTURE-LOT'};
   const permit=customerAdditionalSeedConfirmation(policy,profile,a,batch,fixtureClock);
   return permit?{...permit,...batch,stock_ref:{issuer:'urn:fixture:stock',id:'fixture-stock',version:'fixture-stock-v1'}}:null;
  },
  nextSeasonCurrent:a=>customerAdditionalNextSeasonGrantCurrent(policy,profile,a,fixtureClock),
  assertFirstSeasonCurrent:a=>{
   if(!customerAdditionalFirstSeasonGrantCurrent(policy,profile,a,fixtureClock))throw new ManagerAuthorityErrorV1(403,'FIRST_SEASON_REVOKED');
  }
 });
 const polygon={type:'Polygon',coordinates:[[[5,52],[5.001,52],[5.001,52.001],[5,52.001],[5,52]]]};
 const putBoundary=async fid=>{
  const read=await req('GET',base+'/'+fid+'/geometry');assert.equal(read.statusCode,200,read.body);
  return req('PUT',base+'/'+fid,{polygon_geojson:polygon,expected_updated_ts_ms:read.json().field_updated_ts_ms});
 };
 const req=(method,url=base,payload)=>app.inject({method,url,...(payload?{payload}:{}),headers:{authorization:'Bearer TEST_ONLY'}});
 const get=()=>req('GET').then(r=>r.json());
 const initial=await get();
 assert.deepEqual(initial.fields.map(x=>x.field_id).sort(),[A,B].sort());
 assert.equal(initial.additional_registration_field_id,C);
 assert.equal((await req('POST',base,{name:'must not implicitly allocate any extra slot'})).statusCode,403);
 assert.equal((await req('POST',base,{field_id:E,name:'read-only is not registration'})).statusCode,403);
 assert.equal((await req('POST',base,{field_id:D,name:'cannot jump to another proposed slot'})).statusCode,403);
 wrongMembership=true;assert.equal((await req('POST',base,{field_id:C,name:'wrong member'})).statusCode,403);wrongMembership=false;
 const intended={field_id:C,name:'TEST_ONLY 自助登记 C',area_ha:7.5};
 const datePeriod={start_date:'2027-04-01',end_date:'2027-10-01'};
 const planBody={request_id:'first-plan',season_id:'first-season',crop_code:'CORN',name:'追加田首份计划',create_planned_season:true,planned_season_period:datePeriod,
  goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},
  targets:{yield_kg_per_ha:null,seasonal_irrigation_mm:null},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null};
 const date=(n)=>new Date(now+n*86400000).toISOString().slice(0,10);
 const {create_planned_season:_planned,planned_season_period:_period,...basePlan}=planBody;
 const intakeBody={...basePlan,crop_code:'SOYBEAN',active_season_intake:{start_date:date(-35),end_date:date(45),manager_reported_stage:'TEST_ONLY 已进入开花期'}};
 const plans=fid=>base+'/'+fid+'/programs';
 const readPlans=async fid=>{const res=await req('GET',plans(fid));assert.equal(res.statusCode,200,res.body);return res.json().item;};
 const noBoundary=async()=>{
  assert.equal((await readPlans(C)).additional_first_season_available,undefined);
  assert.equal((await readPlans(C)).active_season_intake_available,undefined);
  if(active)assert.equal((await req('POST',plans(C),intakeBody)).statusCode,409);
  const denied=await req('POST',plans(C),planBody);assert.equal(denied.statusCode,409,denied.body);
  assert.equal(denied.json().error,'ADDITIONAL_FIELD_FIRST_SEASON_REQUIRES_BOUNDARY_AND_EMPTY_FIELD');
 };
 if(browserPath){
  const host=await app.listen({host:'127.0.0.1',port:0}),{chromium,expect}=await import('@playwright/test');
  browser=await chromium.launch({executablePath:browserPath,headless:true,args:['--no-sandbox']});
  const page=await browser.newPage();page.setDefaultTimeout(15000);
  await page.goto(host+'/manager/decisions');await page.getByRole('link',{name:'经理登录'}).click();
  const form=page.getByRole('region',{name:'登记获准的追加田块'});
  await form.getByLabel('追加田块名称',{exact:true}).fill(intended.name);
  await form.getByText('已有文档面积（可选）',{exact:true}).click();await form.getByLabel('追加田块登记面积（ha，可留空）',{exact:true}).fill('7.5');
  const ack=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===base);
  await form.getByRole('button',{name:'确认登记追加田块',exact:true}).click();
  const response=await ack;assert(response.ok(),await response.text());assert.deepEqual(response.request().postDataJSON(),intended);
  const receipt=await response.json();assert.equal(receipt.field_id,C);assert.equal(receipt.field_access_grant_issued,false);
  await expect(page.getByRole('region',{name:'田块目录'}).getByRole('button',{name:/TEST_ONLY 自助登记 C/})).toBeVisible();
  await page.reload();await expect(page.getByRole('region',{name:'田块目录'}).getByRole('button',{name:/TEST_ONLY 自助登记 C/})).toBeVisible();
  await page.getByRole('region',{name:'田块目录'}).getByRole('button',{name:/TEST_ONLY 自助登记 C/}).click();
  await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'田块档案',exact:true}).click();
  const field=page.getByRole('region',{name:'田块档案',exact:true});
  await expect(field.getByRole('button',{name:'编辑田块基本信息',exact:true})).toHaveCount(0);
  await noBoundary();
  await field.getByLabel('选择边界文件',{exact:true}).setInputFiles({name:'TEST_ONLY-boundary.geojson',mimeType:'application/geo+json',buffer:Buffer.from(JSON.stringify(polygon))});
  await expect(field.getByRole('region',{name:'待确认边界预览'})).toBeVisible();
  const put=page.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname===base+'/'+C);
  await field.getByRole('button',{name:'确认保存边界',exact:true}).click();
  const write=await put;assert(write.ok(),await write.text());
  await expect(field.getByText(/边界已保存并完成原生回读/)).toBeVisible();
  await expect(field.getByText(/首次登记入口不能覆盖已有边界/)).toBeVisible();
  await expect(field.getByLabel('选择边界文件',{exact:true})).toHaveCount(0);
  await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'总览',exact:true}).click();
  if(active){
   assert.equal((await readPlans(C)).active_season_intake_available,true);
   await page.getByRole('button',{name:'登记在产作物季',exact:true}).first().click();
   await page.getByLabel('在产作物',{exact:true}).selectOption('SOYBEAN');
   await page.getByLabel('实际作物季开始日期',{exact:true}).fill(date(-35));
   await page.getByLabel('预计作物季结束日期',{exact:true}).fill(date(45));
   await page.getByLabel('经理自报生育阶段',{exact:true}).fill('TEST_ONLY 已进入开花期');
   await page.getByLabel('计划名称',{exact:true}).fill('TEST_ONLY 第三田季中接手');
  }else{
   await page.getByRole('button',{name:plannedSoy?'制定大豆生产计划':'制定玉米生产计划',exact:true}).click();
   await page.getByLabel('计划开始日期',{exact:true}).fill(datePeriod.start_date);
   await page.getByLabel('计划结束日期',{exact:true}).fill(datePeriod.end_date);
   if(plannedSoy){
    await expect(page.getByText('已确定作物：大豆（经理声明）',{exact:true})).toBeVisible();
    await (await optionalPlanInput(page,'目标产量 t/ha',{exact:true})).fill('3');
    await (await optionalPlanInput(page,'计划种植面积 ha',{exact:true})).fill('7.5');
   }
  }
  const posted=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===plans(C));
  await page.getByRole('button',{name:'保存种植方案',exact:true}).click();
  const saved=await posted;assert(saved.ok(),await saved.text());
  const savedPlan=(await saved.json()).item;assert.equal(savedPlan.payload.status,'DRAFT');
  assert.equal(savedPlan.payload.field_id,C);
  if(!active)assert.equal(savedPlan.payload.name,datePeriod.start_date.slice(0,4)+'年 '+(plannedSoy?'大豆':'玉米')+'生产计划 · TEST_ONLY 自助登记 C');
  if(active){
   assert.equal(savedPlan.payload.crop_code,'SOYBEAN');
   assert.deepEqual(savedPlan.payload.execution_policy.auto_execute_allowed_task_types,[]);
   await expect(page.getByText(/经理自报生育阶段：TEST_ONLY 已进入开花期/)).toBeVisible();
   if(scienceAccess){
    await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'生产季计划',exact:true}).click();
    const gen=page.getByRole('region',{name:'自动生成生产候选方案',exact:true});
    const capture=async()=>{
     const receipt=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===base+'/'+C+'/decision-bases');
     await gen.getByRole('button',{name:/^(生成|更新)候选生产方案$/}).click();
     const r=await receipt;assert(r.ok(),await r.text());return (await r.json()).item;
    };
    const first=await capture();
    assert.equal(first.basis.program_fact_id,savedPlan.fact_id);
    assert.equal(first.basis.manager_production_science.result.results.irrigation.status,'NOT_EVALUATED');
    // Soybean held result deliberately omits maize's gross-depth field.
    assert.equal(first.basis.manager_production_science.result.results.irrigation.gross_depth_mm,undefined);
    assert.equal(first.basis.manager_production_science.result.results.irrigation.measure,null);
    assert.deepEqual(first.basis.manager_production_science.result.results.irrigation.candidate_work,[]);
    assert.equal(first.basis.manager_production_science.result.results.irrigation.action_authority,false);
    assert.equal(first.basis.manager_production_science.result.candidates.some(x=>x.measure.kind==='IRRIGATION'),false);
    let soilConfirmed;
    if(soilAccess){
     await page.getByRole('button',{name:'核对实际生产资料',exact:true}).first().click();
     await page.getByRole('button',{name:'读取资料',exact:true}).click();
     await page.getByLabel('来源说明',{exact:true}).fill('TEST_ONLY 实验室格式原件');
     const prefix=sample=>sample+','+date(-1)+',52.0005,5.0005,';
     const csv=['sample_id,sampled_on,latitude_deg,longitude_deg,depth_top_cm,depth_bottom_cm,analyte,value,unit,method',
      prefix('C-report')+'0,20,ph_water,6.2,pH,water_1_1',
      prefix('C-n')+'0,30,nmin_n,40,kg_N/ha,NMIN_CACL2_0_01M',
      prefix('C-pk')+'0,10,p_al,30,mg_P2O5/100g_dry_soil,P_AL',
      prefix('C-pk')+'0,10,p_cacl2,1,mg_P/kg_dry_soil,P_CACL2',
      prefix('C-pk')+'0,10,k_cacl2,60,mg_K/kg_dry_soil,K_CACL2',''].join('\n');
     await page.getByLabel('CSV',{exact:true}).setInputFiles({name:'test-only-C-soil.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
     const soil='/api/v1/fields/'+C+'/soil-documents';
     const uploaded=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===soil);
     await page.getByRole('button',{name:'上传原始资料',exact:true}).click();
     const up=await uploaded;assert(up.ok(),await up.text());const u=await up.json();
     await expect(page.getByText('已保存报告版本并核对原件；请核对提取记录后确认。',{exact:true})).toBeVisible();
     const card=page.getByRole('article',{name:'土壤报告版本'}).filter({hasText:'test-only-C-soil.csv'});
     const pending=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===soil+'/'+u.document_id+'/confirm');
     await card.getByRole('button',{name:'确认报告记录（不是科学认证）',exact:true}).click();
     const confirm=await pending;assert(confirm.ok(),await confirm.text());soilConfirmed=await confirm.json();
     await expect(page.getByText('报告确认已完成原生回读；尚非科学评价。',{exact:true})).toBeVisible();
     const inv=await req('GET',soil);assert.equal(inv.statusCode,200,inv.body);
     assert.equal(inv.json().documents[0].current_context_eligible,true);assert.equal(inv.json().documents[0].candidates.length,5);
     assert.equal((await req('GET',soil+'/'+u.document_id+'/1/original')).json().original_base64,Buffer.from(csv).toString('base64'));
     assert.equal((await req('GET','/api/v1/fields/'+D+'/soil-documents')).statusCode,403);
     await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'生产季计划',exact:true}).click();
     const withReport=await capture();
     assert.equal(withReport.basis.manager_soil_report.confirmation_fact_id,soilConfirmed.confirmation_fact_id);
     // Soybean held result deliberately omits maize's gross-depth field.
    assert.equal(withReport.basis.manager_production_science.result.results.irrigation.gross_depth_mm,undefined);
    assert.equal(withReport.basis.manager_production_science.result.results.irrigation.measure,null);
    assert.deepEqual(withReport.basis.manager_production_science.result.results.irrigation.candidate_work,[]);
    assert.equal(withReport.basis.manager_production_science.result.results.irrigation.action_authority,false);
    assert.equal(withReport.basis.manager_production_science.result.candidates.some(x=>x.measure.kind==='IRRIGATION'),false);
    }
    const actual=page.getByRole('region',{name:'当前计划的实际生产资料',exact:true});
    await actual.getByRole('button',{name:'核对供水资料',exact:true}).click();
    const water=page.getByRole('region',{name:'实际供水资料',exact:true});
    await water.getByRole('button',{name:'录入资料',exact:true}).click();
    await water.getByLabel('供水设施名称或原始编号',{exact:true}).fill('TEST_ONLY C供水设施');
    await water.getByLabel('供水来源',{exact:true}).fill('TEST_ONLY 供水声明');
    await water.getByLabel('供水流量 m³/h',{exact:true}).fill('40');
    await water.getByLabel('每日可供水小时',{exact:true}).fill('6');
    await water.getByLabel('覆盖面积 ha',{exact:true}).fill('7');
    await water.getByLabel('可供水开始日期',{exact:true}).fill(date(-35));
    await water.getByLabel('可供水结束日期',{exact:true}).fill(date(45));
    await water.getByLabel('资料来源或凭证名称',{exact:true}).fill('TEST_ONLY 设施声明');
    await water.getByLabel('资料日期',{exact:true}).fill(date(0));
    const inputReceipt=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===base+'/'+C+'/seasons/'+savedPlan.payload.season_id+'/production-inputs');
    await water.getByRole('button',{name:'保存资料',exact:true}).click();
    const inputResponse=await inputReceipt;assert(inputResponse.ok(),await inputResponse.text());
    const inputFact=(await inputResponse.json()).item.fact_id;
    await expect(water.getByText(/已保存并回读确认/)).toBeVisible();
    await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'生产季计划',exact:true}).click();
    const successor=await capture();
    assert.notEqual(successor.fact_id,first.fact_id);
    assert.equal(successor.basis.program_fact_id,savedPlan.fact_id);
    assert.equal(successor.basis.manager_production_evidence.result.seasonal_ref.fact_id,inputFact);
    if(soilAccess)assert.equal(successor.basis.manager_soil_report.confirmation_fact_id,soilConfirmed.confirmation_fact_id);
    assert.equal(successor.basis.manager_production_science.result.results.irrigation.status,'NOT_EVALUATED');
    // Soybean held result deliberately omits maize's gross-depth field.
    assert.equal(successor.basis.manager_production_science.result.results.irrigation.gross_depth_mm,undefined);
    assert.equal(successor.basis.manager_production_science.result.results.irrigation.measure,null);
    assert.deepEqual(successor.basis.manager_production_science.result.results.irrigation.candidate_work,[]);
    assert.equal(successor.basis.manager_production_science.result.results.irrigation.action_authority,false);
    assert.equal(successor.basis.manager_production_science.result.candidates.some(x=>x.measure.kind==='IRRIGATION'),false);
    const original=await req('GET',base+'/'+C+'/decision-bases/'+first.fact_id);
    assert.equal(original.statusCode,200,original.body);assert.equal(original.json().item.fact_id,first.fact_id);
    const beforeScience=structuredClone(policy);
    policy={...policy,revision:policy.revision+1,r2_additional_field_reads:policy.r2_additional_field_reads.map(x=>x.field_id===C?{...x,science_access:{...x.science_access,status:'REVOKED'}}:x)};
    assert.equal((await req('GET',base+'/'+C+'/decision-bases/'+successor.fact_id)).statusCode,403);
    assert.equal((await req('GET',base+'/'+C+'/seasons/'+savedPlan.payload.season_id+'/production-inputs')).statusCode,403);
    assert.equal((await readPlans(C)).programs[0].fact_id,savedPlan.fact_id);
    policy={...beforeScience,revision:policy.revision+1};
    if(soilAccess){
     const prior=structuredClone(policy),soil='/api/v1/fields/'+C+'/soil-documents';
     policy={...policy,revision:policy.revision+1,r2_additional_field_reads:policy.r2_additional_field_reads.map(x=>x.field_id===C?{...x,soil_access:{...x.soil_access,status:'REVOKED'}}:x)};
     assert.equal((await req('GET',soil)).statusCode,403);assert.equal((await req('POST',soil,{})).statusCode,403);
     assert.equal((await readPlans(C)).programs[0].fact_id,savedPlan.fact_id);
     assert.equal((await req('GET',base+'/'+C+'/decision-bases/'+successor.fact_id)).statusCode,403);
     const view=await req('GET',plans(C)+'/'+savedPlan.payload.program_id+'?view=production-plan&fact_id='+savedPlan.fact_id);
     assert.equal(view.statusCode,200,view.body);assert.equal(view.json().item.production_plan.saved_source_scope_unavailable,true);
     assert.equal(view.json().item.production_plan.sources.production_basis,null);

     policy={...prior,revision:policy.revision+1};
    }

   }
   if(resourceAccess){
    const resourcePath=base+'/'+C+'/shared-resources';
    const readView=()=>req('GET',plans(C)+'/'+savedPlan.payload.program_id+'?view=production-plan&fact_id='+savedPlan.fact_id);
    await page.getByRole('button',{name:'返回农场',exact:true}).click();
    await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'资源资产',exact:true}).click();
    await page.getByLabel('已授权土地',{exact:true}).selectOption(C);
    const reg=page.getByRole('region',{name:'人员设备库存供水档案',exact:true});
    for(const [kind,name,detail,quantity] of [['PERSONNEL','TEST_ONLY C巡检人员','',''],['EQUIPMENT','TEST_ONLY C农机','喷灌设备',''],['STOCK','TEST_ONLY C肥料','复合肥','100'],['WATER','TEST_ONLY C供水','井水','40']]){
     await reg.getByRole('button',{name:'登记资源',exact:true}).click();
     await reg.getByLabel('资源类型',{exact:true}).selectOption(kind);
     await reg.getByLabel('资源名称',{exact:true}).fill(name);
     if(detail)await reg.getByLabel('资源具体说明',{exact:true}).fill(detail);
     if(quantity)await reg.getByLabel('声明资源数量',{exact:true}).fill(quantity);
     if(kind==='STOCK'){await reg.getByText('补充资源资料（可选）',{exact:true}).click();await reg.getByLabel('库存商品类别',{exact:true}).selectOption('FERTILIZER');}
     await reg.getByLabel('资源资料来源',{exact:true}).fill('TEST_ONLY 经理声明');
     await reg.getByLabel('资源资料日期',{exact:true}).fill(date(0));
     const pending=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===resourcePath);
     await reg.getByRole('button',{name:'确认保存资源',exact:true}).click();
     const saved=await pending;assert(saved.ok(),await saved.text());
     await expect(reg.getByText('资源登记已保存并回读确认',{exact:true})).toBeVisible();
    }
    const resource=await req('GET',resourcePath);assert.equal(resource.statusCode,200,resource.body);
    const result=await readView();assert.equal(result.statusCode,200,result.body);
    const value=result.json().item.production_plan.shared_resources;
    assert.equal(value.anchor_field_id,C);assert.equal(value.status,'READABLE_CURRENT');
    assert.equal(value.resources.length,4);assert.equal(value.availability_verification,'NOT_ESTABLISHED');
    assert.equal(value.action_authority,false);
    assert.equal((await req('GET',base+'/'+D+'/shared-resources')).statusCode,403);
    assert.equal((await req('GET',plans(C)+'/'+savedPlan.payload.program_id+'?view=production-plan&fact_id='+savedPlan.fact_id+'&resource_anchor_field_id='+A)).statusCode,403);

    const before=structuredClone(policy);
    policy={...policy,revision:policy.revision+1,r2_additional_field_reads:policy.r2_additional_field_reads.map(x=>x.field_id===C?{...x,resource_access:{...x.resource_access,status:'REVOKED'}}:x)};
    assert.equal((await req('GET',resourcePath)).statusCode,403);
    assert.equal((await req('POST',resourcePath,{})).statusCode,403);
    const after=await readView();assert.equal(after.statusCode,200,after.body);assert.equal(after.json().item.production_plan.shared_resources.status,'NOT_AUTHORIZED');
    policy={...before,revision:policy.revision+1};
    await page.reload();
    await page.getByRole('region',{name:'田块目录'}).getByRole('button',{name:/TEST_ONLY 自助登记 C/}).click();
    await page.getByRole('button',{name:'继续此计划',exact:true}).click();
   }
   let savedMeasure;
   if(measureAccess){
    await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'生产季计划',exact:true}).click();
    const irrigation=page.getByRole('region',{name:'在产计划与阶段安排'}).locator('article').filter({has:page.getByText('灌溉方案 · 待评价',{exact:true})});
    await irrigation.getByRole('button',{name:'确认候选工作草案',exact:true}).click();
    const schedule=irrigation.getByRole('region',{name:'经理工作安排'});
    await schedule.getByLabel('负责人（可选）').fill('TEST_ONLY C巡检人员');
    await schedule.getByLabel('经理安排开始日期').fill(date(1));
    await schedule.getByLabel('经理安排结束日期').fill(date(1));
    const measurePath=plans(C)+'/'+savedPlan.payload.program_id+'/production-measures';
    const pending=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===measurePath);
    await schedule.getByRole('button',{name:'保存候选工作草案',exact:true}).click();
    const saved=await pending;assert(saved.ok(),await saved.text());savedMeasure=(await saved.json()).item;
    assert.equal(savedMeasure.draft.program_fact_id,savedPlan.fact_id);
    assert.equal(savedMeasure.draft.planning_only,true);
    assert.equal(savedMeasure.draft.production_measure.gross_depth_mm,null);
    assert.equal(savedMeasure.draft.resource_anchor_field_id,C);
    assert.equal(savedMeasure.draft.action_authority,false);
    const read=await req('GET',measurePath);assert.equal(read.statusCode,200,read.body);
    assert(read.json().item.some(w=>w.fact_id===savedMeasure.fact_id));
   }
   if(workAccess){
    await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'工作安排',exact:true}).click();
    const work=page.getByRole('region',{name:'田块独立日常工作',exact:true});
    await work.getByRole('button',{name:'登记日常工作',exact:true}).click();
    const entry=work.getByRole('region',{name:'日常工作登记'});
    await entry.getByLabel('工作名称').fill('TEST_ONLY 第三田人工巡田');
    await entry.getByLabel('工作状态').selectOption('COMPLETED');
    await entry.getByLabel('日常工作完成日期').fill(date(0));
    await entry.getByLabel('日常工作结果').fill('经理观察地表；不声明科学或实测根区结论');
    const workReceipt=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===base+'/'+C+'/work-records');
    await entry.getByRole('button',{name:'确认保存日常工作',exact:true}).click();
    const ack=await workReceipt;assert(ack.ok(),await ack.text());
    const workFact=(await ack.json()).item.fact_id;
    const own=await req('GET',base+'/'+C+'/work-records');assert.equal(own.statusCode,200,own.body);
    assert.equal(own.json().item.current[0].fact_id,workFact);
    const stored=(await query("SELECT record_json FROM public.facts WHERE fact_id=$1",[workFact])).rows[0].record_json.payload;
    assert.equal(stored.field_id,C);assert.equal(stored.grant_source_ref.id,'work-c-owner');assert.equal(stored.action_authority,false);
    assert.equal((await req('GET',base+'/'+D+'/work-records')).statusCode,403);
   }
   // Re-enter through login, not a carried browser session.
   await page.context().clearCookies();await page.reload();
   await page.getByRole('link',{name:'经理登录'}).click();
   await page.getByRole('region',{name:'田块目录'}).getByRole('button',{name:/TEST_ONLY 自助登记 C/}).click();
   await page.getByRole('button',{name:'继续此计划',exact:true}).click();
   await expect(page.getByText(/经理自报生育阶段：TEST_ONLY 已进入开花期/)).toBeVisible();
   assert.equal((await readPlans(C)).programs[0].fact_id,savedPlan.fact_id);
   assert.equal((await readPlans(C)).active_season_intake_available,undefined);
   if(workAccess){
    await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'工作安排',exact:true}).click();
    const work=page.getByRole('region',{name:'田块独立日常工作',exact:true});
    await expect(work.getByText('TEST_ONLY 第三田人工巡田',{exact:true})).toBeVisible();
    const beforeWorkRevocation=structuredClone(policy);
    policy={...policy,revision:policy.revision+1,r2_additional_field_reads:policy.r2_additional_field_reads.map(x=>x.field_id===C?{...x,work_access:{...x.work_access,status:'REVOKED'}}:x)};
    assert.equal((await req('GET',base+'/'+C+'/work-records')).statusCode,403);
    assert.equal((await req('POST',base+'/'+C+'/work-records',{title:'denied'})).statusCode,403);
    assert.equal((await readPlans(C)).programs[0].fact_id,savedPlan.fact_id);
    await work.getByRole('button',{name:'刷新日常工作',exact:true}).click();
    await expect(work.getByText('当前无日常工作读取权限。')).toBeVisible();
    await expect(work.getByText('TEST_ONLY 第三田人工巡田',{exact:true})).toHaveCount(0);
    policy={...beforeWorkRevocation,revision:policy.revision+1};
    await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'生产季计划',exact:true}).click();
   }
   if(measureAccess){
    const path=plans(C)+'/'+savedPlan.payload.program_id+'/production-measures';
    const before=structuredClone(policy);
    const viewPath=plans(C)+'/'+savedPlan.payload.program_id+'?view=production-plan&fact_id='+savedPlan.fact_id;
    const value=(await req('GET',viewPath)).json().item.production_plan;
    assert.equal(value.measure_write_available,true);assert(value.production_measures.some(w=>w.fact_id===savedMeasure.fact_id));
    const oldCard=page.locator('[id="geox-measure-arrangement-'+savedMeasure.fact_id+'"]');
    const reviewPath=path+'/'+savedMeasure.fact_id+'/review';
    const box=oldCard.getByRole('region',{name:'现场事实与措施复核',exact:true});
    const openReview=async()=>{if(!await box.isVisible())await oldCard.getByText('现场事实与本措施复核',{exact:true}).click();await expect(box.getByText(/措施状态：/)).toBeVisible();};
    await openReview();
    const inspection=(await req('GET',base+'/'+C+'/work-records')).json().item.current[0];
    await box.getByLabel('复核操作').selectOption('OBSERVE');
    await box.getByLabel('关联已完成巡田').selectOption(inspection.fact_id);
    await box.getByLabel('事实或决定理由').fill('TEST_ONLY 现场巡田已记录，灌溉仍待科学评价');
    const observed=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===reviewPath);
    await box.getByRole('button',{name:'保存本次复核'}).click();
    const ob=await observed;assert(ob.ok(),await ob.text());
    await expect(box.getByText(/现场巡田已记录，灌溉仍待科学评价/)).toBeVisible();
    const irrigation=page.getByRole('region',{name:'在产计划与阶段安排'}).locator('article').filter({has:page.getByText('灌溉方案 · 待评价',{exact:true})});
    await irrigation.getByRole('button',{name:'确认新的后继工作草案',exact:true}).click();
    const schedule=irrigation.getByRole('region',{name:'经理工作安排'});
    await schedule.getByLabel('经理安排开始日期').fill(date(2));
    await schedule.getByLabel('经理安排结束日期').fill(date(2));
    const successor=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===path);
    await schedule.getByRole('button',{name:'保存候选工作草案',exact:true}).click();
    const sr=await successor;assert(sr.ok(),await sr.text());const next=(await sr.json()).item;
    assert.equal(next.draft.program_fact_id,savedPlan.fact_id);assert.equal(next.draft.production_measure.gross_depth_mm,null);
    await expect(page.locator('[id="geox-measure-arrangement-'+next.fact_id+'"]')).toBeVisible();
    await openReview();await box.getByRole('button',{name:'重新读取措施复核'}).click();
    await box.getByLabel('复核操作').selectOption('REVISE');
    await box.getByLabel('复核后继草案').selectOption(next.fact_id);
    await box.getByLabel('事实或决定理由').fill('TEST_ONLY 经理根据巡田调整候选工作日期');
    const revised=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===reviewPath);
    await box.getByRole('button',{name:'保存本次复核'}).click();
    const rr=await revised;assert(rr.ok(),await rr.text());
    await expect(oldCard.getByText('已替代',{exact:true})).toBeVisible();
    const history=await req('GET',reviewPath);assert.equal(history.statusCode,200,history.body);
    const state=history.json().item;assert.equal(state.state.status,'SUPERSEDED');assert.equal(state.events[0].inspection.id,inspection.fact_id);assert.equal(state.events[1].input.successor_id,next.fact_id);
    policy={...policy,revision:policy.revision+1,r2_additional_field_reads:policy.r2_additional_field_reads.map(x=>x.field_id===C?{...x,measure_write:{...x.measure_write,status:'REVOKED'}}:x)};
    assert.equal((await req('POST',path,{})).statusCode,403);
    assert.equal((await req('GET',path)).statusCode,200);
    assert.equal((await req('GET',viewPath)).json().item.production_plan.measure_write_available,false);
    await page.getByRole('button',{name:'刷新生产方案',exact:true}).click();
    await expect(page.getByText('当前田块的生产措施为只读；可核对原计划和科学资料。',{exact:true})).toBeVisible();
    policy={...before,revision:policy.revision+1};
    await page.getByRole('button',{name:'刷新生产方案',exact:true}).click();
   }
   await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'季内经营',exact:true}).click();
   const ledger=page.getByRole('region',{name:'生产季内经营记录',exact:true});
   const operating=plans(C)+'/'+savedPlan.payload.program_id+'/operating-records';
   const operatingRead=await req('GET',operating);
   assert.equal(operatingRead.statusCode,200,operatingRead.body);
   assert.equal(operatingRead.json().item.program_fact_id,savedPlan.fact_id);
   assert.equal(operatingRead.json().item.field_id,C);
   assert.equal(operatingRead.json().item.current,null);
   assert.equal(operatingRead.json().item.write_available,operatingAccess);
   if(operatingAccess){
    await ledger.getByRole('button',{name:'登记季内经营',exact:true}).click();
    await ledger.getByRole('button',{name:'增加经营明细',exact:true}).click();
    const line=ledger.getByRole('group',{name:'经营明细 1',exact:true});
    await line.getByLabel('记录类型').selectOption('COST');
    await line.getByLabel('业务日期').fill(date(0));
    await line.getByLabel('项目或商品').fill('TEST_ONLY 第三田人工巡检支出');
    await line.getByLabel('凭证编号').fill('TEST_ONLY 第三田巡检凭证');
    await line.getByLabel('凭证行号').fill('1');
    await line.getByLabel('凭证金额').fill('20.00');
    const voucher=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===operating);
    await ledger.getByRole('button',{name:'保存季内经营',exact:true}).click();
    const ack=await voucher;assert(ack.ok(),await ack.text());
    const recorded=(await ack.json()).item.fact_id;
    await expect(ledger.getByText('20.00 CNY',{exact:true})).toBeVisible();
    const own=(await req('GET',operating)).json().item;
    assert.equal(own.current.fact_id,recorded);
    assert.equal(own.current.records.program_fact_id,savedPlan.fact_id);
    assert.equal(own.current.records.lines[0].amount_minor,2000);
    const beforeOperatingRevocation=structuredClone(policy);
    // Withdrawing only the separate operating decision retains plan draft
    // and read permissions. Do not infer a write from the program grant.
    policy={...policy,revision:policy.revision+1,r2_additional_field_reads:policy.r2_additional_field_reads.map(x=>x.field_id===C?{...x,operating_write:{...x.operating_write,status:'REVOKED'}}:x)};
    const stillRead=(await req('GET',operating)).json().item;
    assert.equal(stillRead.current.fact_id,recorded);assert.equal(stillRead.write_available,false);
    assert.equal((await req('POST',operating,{request_id:'test-after-operating-revoke'})).statusCode,403);
    assert.equal((await readPlans(C)).additional_field_plan_access,'DRAFTS_ONLY');
    await ledger.getByRole('button',{name:'重新读取季内经营',exact:true}).click();
    await expect(ledger.getByText('20.00 CNY',{exact:true})).toBeVisible();
    await expect(ledger.getByRole('button',{name:'登记季内经营',exact:true})).toHaveCount(0);
    await expect(ledger.getByRole('list',{name:'支出凭证明细'}).getByText(/TEST_ONLY 第三田巡检凭证\/1/)).toBeVisible();
    await ledger.getByText('季内经营凭证版本历史',{exact:true}).click();
    await expect(ledger.getByRole('region',{name:'当前凭证版本',exact:true}).getByText(/TEST_ONLY 第三田巡检凭证\/1/)).toBeVisible();
    await ledger.getByText('季内经营凭证版本历史',{exact:true}).click();
    // Keep the operating write revoked for the later whole-field revoke.
    assert.equal(beforeOperatingRevocation.r2_additional_field_reads[0].operating_write.status,'ACTIVE');
   }else assert.equal((await req('POST',operating,{request_id:'test-write-not-permitted'})).statusCode,403);
   await expect(ledger.getByText(/当前田块授权不包含经营登记/)).toBeVisible();
   await expect(ledger.getByRole('button',{name:'登记季内经营',exact:true})).toHaveCount(0);
   assert.equal((await req('GET',plans(A)+'/'+savedPlan.payload.program_id+'/operating-records')).statusCode,404);
   await page.getByRole('button',{name:'返回农场',exact:true}).click();
   await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'年度计划',exact:true}).click();
   const annual=page.getByRole('region',{name:'农场年度经营凭证汇总',exact:true});
   await expect(annual.getByText(operatingAccess?/核对 1 个田块作物季；0 个未见该年明细/:/核对 1 个田块作物季；1 个未见该年明细/)).toBeVisible({timeout:15000});
   if(operatingAccess)await expect(annual.getByText('20.00 CNY',{exact:true})).toBeVisible();
   // Withdraw just C's field grant. The old plan is not duplicated and
   // the other registered fields can still be read.
   const before=structuredClone(policy);
   policy={...policy,revision:policy.revision+1,r2_additional_field_reads:policy.r2_additional_field_reads.map(x=>x.field_id===C?{...x,status:'REVOKED'}:x)};
   assert.equal((await req('GET',plans(C))).statusCode,403);
   assert.equal((await req('GET',operating)).statusCode,403);
   if(workAccess)assert.equal((await req('GET',base+'/'+C+'/work-records')).statusCode,403);
   assert.equal((await req('GET',plans(A))).statusCode,200);
   await expect(annual.getByText(/核对 0 个田块作物季/)).toBeVisible({timeout:15000});
   if(operatingAccess)await expect(annual.getByText('20.00 CNY',{exact:true})).toHaveCount(0);
   await page.reload();await expect(page.getByRole('region',{name:'田块目录'}).getByRole('button',{name:/TEST_ONLY 自助登记 C/})).toHaveCount(0);
   policy={...before,revision:policy.revision+1};
   assert.equal((await readPlans(C)).programs[0].fact_id,savedPlan.fact_id);
   if(historyAccess){
    const seasonId=savedPlan.payload.season_id,programId=savedPlan.payload.program_id,historyPath=base+'/'+C+'/historical-production/'+seasonId;
    assert.equal((await req('GET',historyPath)).statusCode,403);
    policy={...policy,revision:policy.revision+1,r2_additional_field_reads:policy.r2_additional_field_reads.map(x=>x.field_id===C?{...x,history_access:{status:'ACTIVE',approval_ref:'history-c-owner',season_id:seasonId,expires_at:expires,actions:['READ_HISTORICAL_PRODUCTION','WRITE_HISTORICAL_PRODUCTION','CLOSE_PRODUCTION_SEASON']}}:x)};
    assert.equal((await req('GET',base+'/'+C+'/historical-production/wrong-season')).statusCode,403);
    assert.equal((await req('GET',base+'/'+D+'/historical-production/'+seasonId)).statusCode,403);
    const future=new Date(now+46*86400000);
    closedClock=future.toISOString();
    t.mock.timers.enable({apis:['Date'],now:future});await page.clock.setFixedTime(future);
    await page.reload();await page.getByRole('region',{name:'田块目录'}).getByRole('button',{name:/TEST_ONLY 自助登记 C/}).click();
    await page.getByRole('button',{name:'继续此计划',exact:true}).click();
    await page.getByLabel('作物季关闭原因',{exact:true}).fill('TEST_ONLY 已过计划结束日，结转经营记录');
    const closed=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===historyPath+'/close');
    await page.getByRole('button',{name:'确认关闭作物季',exact:true}).click();
    const cr=await closed;assert(cr.ok(),await cr.text());
    await expect(page.getByText('作物季已关闭并回读确认。原计划未修改。',{exact:true})).toBeVisible();
    await page.getByRole('button',{name:'核对实际生产资料',exact:true}).first().click();
    await page.getByRole('button',{name:'历史生产实绩',exact:true}).click();
    await page.getByLabel('资料所属作物季',{exact:true}).selectOption(seasonId);
    const historic=page.getByRole('region',{name:'历史生产实绩',exact:true});
    await historic.getByRole('button',{name:'录入资料',exact:true}).click();
    await historic.getByLabel('实际收获商品',{exact:true}).fill('TEST_ONLY 大豆');
    await historic.getByLabel('实际收获日期',{exact:true}).fill(date(44));
    await historic.getByLabel('实际收获面积 ha',{exact:true}).fill('7');
    await historic.getByLabel('实际收获重量',{exact:true}).fill('12');
    await historic.getByLabel('重量单位',{exact:true}).selectOption('t');
    await historic.getByLabel('资料来源或凭证名称',{exact:true}).fill('TEST_ONLY 收获登记');
    await historic.getByLabel('资料日期',{exact:true}).fill(date(44));
    await historic.getByLabel('经营记录所属原计划',{exact:true}).selectOption(programId);
    await historic.getByRole('button',{name:'增加经营明细'}).click();
    const line=historic.getByRole('group',{name:'经营明细 1',exact:true});
    await line.getByLabel('记录类型').selectOption('SALE');
    await line.getByLabel('业务日期').fill(date(44));
    await line.getByLabel('项目或商品').fill('TEST_ONLY 大豆');
    await line.getByLabel('凭证编号').fill('TEST_ONLY 销售声明');
    await line.getByLabel('凭证行号').fill('1');
    await line.getByLabel('数量',{exact:true}).fill('12');
    await line.getByLabel('凭证金额').fill('300.65');
    const archive=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===historyPath);
    await historic.getByRole('button',{name:'保存资料',exact:true}).click();
    const ar=await archive;assert(ar.ok(),await ar.text());
    const record=(await ar.json()).item;
    await expect(historic.getByText('已保存并回读确认')).toBeVisible();
    const ret=await req('GET',historyPath);assert.equal(ret.statusCode,200,ret.body);
    assert.equal(ret.json().item.current.fact_id,record.fact_id);
    assert.equal(ret.json().item.current.record.operating.program_fact_id,savedPlan.fact_id);
    await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'生产季计划',exact:true}).click();
    await expect(page.getByRole('region',{name:'原计划经营记录',exact:true}).getByText('300.65 CNY',{exact:true})).toBeVisible();
    await page.getByRole('button',{name:'返回农场',exact:true}).click();
    await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'年度计划',exact:true}).click();
    await page.getByLabel('计划年度',{exact:true}).fill(date(44).slice(0,4));
    const annualClosed=page.getByRole('region',{name:'农场年度经营凭证汇总',exact:true});
    await expect(annualClosed.getByText('300.65 CNY',{exact:true})).toBeVisible({timeout:15000});
    const old=structuredClone(policy);
    policy={...policy,revision:policy.revision+1,r2_additional_field_reads:policy.r2_additional_field_reads.map(x=>x.field_id===C?{...x,history_access:{...x.history_access,status:'REVOKED',actions:[]}}:x)};
    assert.equal((await req('GET',historyPath)).statusCode,403);
    assert.equal((await req('GET',historyPath+'/operating-summary')).statusCode,403);
    assert.equal((await readPlans(C)).programs[0].fact_id,savedPlan.fact_id);
    await expect(annualClosed.getByText('300.65 CNY',{exact:true})).toHaveCount(0,{timeout:15000});
    policy={...old,revision:policy.revision+1};
    if(nextSeasonAccess){
     console.log('TEST_ONLY_NEXT_SEASON_APPROVAL_START');
     assert.equal((await readPlans(C)).additional_next_season_available,undefined);
     policy={...policy,revision:policy.revision+1,r2_additional_field_reads:policy.r2_additional_field_reads.map(x=>x.field_id===C?{...x,next_season_write:{status:'ACTIVE',approval_ref:'next-c-owner',valid_until:expires,prior_season_id:seasonId}}:x)};
     assert.equal((await readPlans(C)).additional_next_season_available,true);
     const overlap=await req('POST',plans(C),{...planBody,request_id:'test-overlapping-next',season_id:'test-overlapping-next',planned_season_period:{start_date:date(44),end_date:date(80)}});
     assert.equal(overlap.statusCode,409,overlap.body);assert.equal(overlap.json().error,'ADDITIONAL_FIELD_NEXT_SEASON_REQUIRES_CLOSED_PRIOR');
     assert.equal((await readPlans(C)).seasons.length,1);

     await page.reload();await page.getByRole('region',{name:'田块目录'}).getByRole('button',{name:/TEST_ONLY 自助登记 C/}).click();
     await page.getByRole('button',{name:'继续此计划',exact:true}).click();
     await page.getByRole('button',{name:nextSoy?'制定下一季大豆生产计划':'制定下一季玉米生产计划',exact:true}).click();console.log('TEST_ONLY_NEXT_SEASON_FORM_OPEN');
     await page.getByLabel('计划开始日期',{exact:true}).fill(date(47));
     await page.getByLabel('计划结束日期',{exact:true}).fill(date(80));
     await page.getByLabel('计划名称',{exact:true}).fill(nextSoy?'TEST_ONLY 第三田下一季大豆':'TEST_ONLY 第三田下一季玉米');
     const posted=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===plans(C));
     await page.getByRole('button',{name:'保存种植方案',exact:true}).click();
     const nr=await posted;assert(nr.ok(),await nr.text());const next=(await nr.json()).item;console.log('TEST_ONLY_NEXT_SEASON_PLAN_SAVED');
     assert.notEqual(next.fact_id,savedPlan.fact_id);assert.notEqual(next.payload.season_id,seasonId);assert.equal(next.payload.crop_code,nextSoy?'SOYBEAN':'CORN');
     const newView=await readPlans(C);assert.equal(newView.additional_next_season_available,undefined);
     const duplicateNext=await req('POST',plans(C),{...planBody,request_id:'test-duplicate-next',season_id:'test-duplicate-next',planned_season_period:{start_date:date(81),end_date:date(89)}});
     assert.equal(duplicateNext.statusCode,409,duplicateNext.body);assert.equal(duplicateNext.json().error,'ADDITIONAL_FIELD_NEXT_SEASON_REQUIRES_CLOSED_PRIOR');

     assert(newView.programs.some(p=>p.fact_id===savedPlan.fact_id));assert(newView.programs.some(p=>p.fact_id===next.fact_id));
     assert.equal(newView.seasons.find(s=>s.season_id===seasonId).status,'CLOSED');
     await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'生产季计划',exact:true}).click();
     await page.getByLabel('选择参考历史作物季',{exact:true}).selectOption(seasonId);console.log('TEST_ONLY_NEXT_SEASON_PRIOR_SELECTED');
     await expect(page.getByText(/选定历史季：TEST_ONLY 大豆/)).toBeVisible();
     const gen=page.getByRole('region',{name:'自动生成生产候选方案',exact:true});
     const pending=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===base+'/'+C+'/decision-bases');
     await gen.getByRole('button',{name:/^(生成|更新)候选生产方案$/}).click();
     const gr=await pending;assert(gr.ok(),await gr.text());
     const captured=(await gr.json()).item;
     assert.equal(captured.basis.program_fact_id,next.fact_id);
     assert(captured.basis.manager_production_evidence.result.historical_records.some(h=>h.fact_id===record.fact_id&&h.season_id===seasonId));
     if(soilAccess&&!nextSoy){
      const report=captured.basis.manager_soil_report;
      assert(report?.confirmation_fact_id);
      const sci=captured.basis.manager_production_science;
      const pins=sci.selection.filter(r=>['manager_report.declared_support','nitrogen.soil','phosphorus_potassium.soil'].includes(r.role));
      assert.equal(pins.length,3);assert(pins.every(r=>r.ref===report.confirmation_fact_id&&r.sha256===report.candidate_sha256));
      assert.equal(sci.result.results.nitrogen.status,'NOT_EVALUATED');
      assert.equal(sci.result.results.phosphorus_potassium.status,'NOT_EVALUATED');
      assert.equal(sci.result.action_authority,false);
      console.log('TEST_ONLY_NON_ANCHOR_NEXT_PLAN_NUTRIENT_REPORT_EXACT_AUTHORITY=PASS');
     }

     assert.equal((await req('GET',historyPath)).json().item.current.fact_id,record.fact_id);
     console.log('TEST_ONLY_NON_ANCHOR_NEXT_SEASON_WITH_PRIOR_HARVEST_REFERENCE=PASS');
    }
    t.mock.timers.reset();closedClock=null;await page.clock.setFixedTime(new Date());
    console.log('TEST_ONLY_NON_ANCHOR_MANAGER_CLOSE_AND_HARVEST_SALE_ORIGINAL_PLAN=PASS');
   }
   console.log('TEST_ONLY_NON_ANCHOR_ACTIVE_SEASON_MANAGER_BROWSER_LOGIN_CREATE_RELOGIN_REVOKE=PASS');
  }else if(plannedSoy){
   assert.equal(savedPlan.payload.crop_code,'SOYBEAN');
   assert.equal(savedPlan.payload.targets.yield_target_basis.product_type,'SOYBEAN_GRAIN');
   assert.equal(savedPlan.payload.targets.yield_kg_per_ha,3000);
   assert.deepEqual(savedPlan.payload.execution_policy.auto_execute_allowed_task_types,[]);
   assert.equal((await readPlans(C)).additional_sowing_available,undefined);
   const incompatible=await req('GET',plans(C)+'/'+savedPlan.payload.program_id+'/sowing-demand');
   assert.equal(incompatible.statusCode,409,incompatible.body);
   const deniedSeed=await req('POST',plans(C)+'/'+savedPlan.payload.program_id+'/sowing-demand',{expected_program_fact_id:savedPlan.fact_id,expected_confirmation_fact_id:null,stock_revision:'fixture-stock-v1',required_seeds:1000,request_id:'test-cross-crop'});
   assert.equal(deniedSeed.statusCode,409,deniedSeed.body);assert.equal(deniedSeed.json().error,'ADDITIONAL_SOWING_REQUIRES_ONE_OPEN_CORN_PLAN');

   await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'生产季计划',exact:true}).click();
   await expect(page.getByRole('region',{name:'确认本田种子用量',exact:true})).toHaveCount(0);
   await page.reload();
   await page.getByRole('region',{name:'田块目录'}).getByRole('button',{name:/TEST_ONLY 自助登记 C/}).click();
   await expect(page.getByText(savedPlan.payload.name,{exact:true}).first()).toBeVisible();
   assert.equal((await readPlans(C)).programs[0].fact_id,savedPlan.fact_id);
   console.log('TEST_ONLY_ADDITIONAL_PLANNED_SOYBEAN_MANAGER_READBACK=PASS');
  }else{
  await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'生产季计划',exact:true}).click();
  const demandCard=page.getByRole('region',{name:'确认本田种子用量',exact:true});
  await expect(demandCard.getByText(/批次 FIXTURE-LOT/)).toBeVisible();
  await demandCard.getByLabel('计划用量（粒）',{exact:true}).fill('320000');
  const demandSaved=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/sowing-demand'));
  await demandCard.getByRole('button',{name:'确认同批次用量',exact:true}).click();
  const confirmed=await demandSaved;assert(confirmed.ok(),await confirmed.text());
  await expect(demandCard.getByText('已确认 320000 粒',{exact:true})).toBeVisible();
  await expect(demandCard.getByText(/库存未分配、未扣减/)).toBeVisible();
  console.log('TEST_ONLY_ADDITIONAL_SOWING_CONFIRMATION_BROWSER_READBACK=PASS');
  await page.reload();
  await page.getByRole('region',{name:'田块目录'}).getByRole('button',{name:/TEST_ONLY 自助登记 C/}).click();
  await expect(page.getByText(savedPlan.payload.name,{exact:true}).first()).toBeVisible();
  assert.equal((await readPlans(C)).programs[0].fact_id,savedPlan.fact_id);
  console.log('TEST_ONLY_ADDITIONAL_FIRST_SEASON_BROWSER_READBACK=PASS');
  console.log('TEST_ONLY_ADDITIONAL_INITIAL_BOUNDARY_BROWSER_READBACK=PASS');
  console.log('TEST_ONLY_ADDITIONAL_REGISTRATION_BROWSER_PERSISTS_NO_NEW_GRANT=PASS');
  }
 }else{
  const r=await req('POST',base,intended);assert.equal(r.statusCode,200,r.body);assert.equal(r.json().field_access_grant_issued,false);
  assert.equal((await req('GET',base+'/'+C+'/geometry')).json().additional_boundary_access,'INITIAL_ONLY');
  await noBoundary();
  const p=await putBoundary(C);assert.equal(p.statusCode,200,p.body);
  assert.equal((await readPlans(C)).additional_first_season_available,true);
  const saved=await req('POST',plans(C),active?intakeBody:planBody);assert.equal(saved.statusCode,200,saved.body);
 }
 const cPlans=await readPlans(C);
 assert.equal(cPlans.additional_first_season_available,undefined);
 assert.equal(cPlans.programs.length,nextSeasonAccess?2:1);
 assert.equal(cPlans.seasons.length,nextSeasonAccess?2:1);
 const originalSeason=cPlans.seasons.find(s=>s.status===(historyAccess?'CLOSED':active?'ACTIVE':'PLANNED'));
 const originalPlan=cPlans.programs.find(p=>p.payload.season_id===originalSeason?.season_id);
 assert(originalSeason&&originalPlan);
 const seasonFact=(await db.query("SELECT record_json FROM facts WHERE record_json->>'type'='field_season_upserted_v1'")).rows[0].record_json;
 assert.equal(seasonFact.payload.grant_source_ref.id,'season-0');
 assert.equal(originalPlan.payload.revision.grant_source_ref.id,'plan-0');
 const duplicate=await req('POST',plans(C),{...(active?intakeBody:planBody),request_id:'other-request',season_id:'other-season'});
 if(nextSeasonAccess){assert.equal(duplicate.statusCode,403,duplicate.body);}else{assert.equal(duplicate.statusCode,409,duplicate.body);assert.equal(duplicate.json().error,'ADDITIONAL_FIELD_FIRST_SEASON_REQUIRES_BOUNDARY_AND_EMPTY_FIELD');}
 assert.equal(await registry.hasOtherRegisteredField(profile.scope),true);
 const after=await get();assert.equal(after.fields.find(x=>x.field_id===C).area_ha,7.5);assert.equal(after.additional_registration_field_id,D);
 assert.equal((await req('POST',base,intended)).statusCode,403);
 const firstGeometry=(await req('GET',base+'/'+C+'/geometry')).json();
 assert.deepEqual(firstGeometry.geometry,polygon);
 assert.equal(firstGeometry.additional_boundary_access,'READ_ONLY');
 assert.equal((await req('PUT',base+'/'+C,{expected_updated_ts_ms:firstGeometry.field_updated_ts_ms,name:'not writable'})).statusCode,403);
 const overwrite=await putBoundary(C);assert.equal(overwrite.statusCode,409,overwrite.body);
 assert.equal(overwrite.json().error,'ADDITIONAL_FIELD_BOUNDARY_ALREADY_PRESENT');
 withdrawOnInsert=true;
 const withdrawn=await req('POST',base,{field_id:D,name:'revoked during transaction'});assert.equal(withdrawn.statusCode,403,withdrawn.body);
 const end=await get();assert.equal(end.additional_registration_field_id,undefined);
 assert.deepEqual(end.fields.map(x=>x.field_id).sort(),[A,B,C].sort());
 assert.deepEqual((await db.query("SELECT field_id FROM public.field_index_v1 ORDER BY field_id")).rows.map(r=>r.field_id),[A,B,C].sort());
 changeD('registration','ACTIVE');
 const createD=await req('POST',base,{field_id:D,name:'TEST_ONLY D'});
 assert.equal(createD.statusCode,200,createD.body);
 withdrawOnPolygon=true;
 const held=await putBoundary(D);assert.equal(held.statusCode,403,held.body);
 const dRead=(await req('GET',base+'/'+D+'/geometry')).json();
 assert.equal(dRead.geometry,null);assert.equal(dRead.additional_boundary_access,'READ_ONLY');
 assert.deepEqual((await db.query('SELECT field_id FROM public.field_polygon_v1')).rows.map(x=>x.field_id),[C]);
 assert.equal((await db.query("SELECT count(*)::int AS n FROM facts WHERE record_json->>'type'='field_created_v1'")).rows[0].n,2);
 assert.equal((await db.query("SELECT count(*)::int AS n FROM facts WHERE record_json->>'type'='field_updated_v1'")).rows[0].n,1);
 changeD('boundary_write','ACTIVE');
 const capability=async()=>{const r=await req('GET',base+'/'+D+'/geometry');assert.equal(r.statusCode,200,r.body);return r.json().additional_boundary_access;};
 assert.equal(await capability(),'INITIAL_ONLY');
 // A legacy field-index polygon (without a canonical polygon row) must
 // not advertise an empty writable slot or be silently overwritten.
 await db.query('UPDATE public.field_index_v1 SET geojson_json=$2 WHERE field_id=$1',[D,JSON.stringify(polygon)]);
 assert.equal(await capability(),'READ_ONLY');
 assert.equal((await putBoundary(D)).json().error,'ADDITIONAL_FIELD_BOUNDARY_ALREADY_PRESENT');
 await db.query('UPDATE public.field_index_v1 SET geojson_json=NULL WHERE field_id=$1',[D]);
 // Imported/older data can already have a plan and no boundary. This must
 // not offer initial-only editing; unrelated field plans must not block D.
 await db.query("INSERT INTO public.facts VALUES ('fixture-existing-plan',now(),'manager/field-program/v1',$1::jsonb)",[JSON.stringify({type:'field_program_v1',payload:{...profile.scope,field_id:D}})]);
 assert.equal(await capability(),'READ_ONLY');
 assert.equal((await putBoundary(D)).json().error,'ADDITIONAL_FIELD_BOUNDARY_REQUIRES_NO_PLAN_YET');
 await db.query("DELETE FROM public.facts WHERE fact_id='fixture-existing-plan'");
 assert.equal(await capability(),'INITIAL_ONLY');
 assert.equal((await putBoundary(D)).statusCode,200);
 changeD('first_season_write','REVOKED');
 assert.equal((await readPlans(D)).additional_first_season_available,undefined);
 assert.equal((await readPlans(D)).active_season_intake_available,undefined);
 if(active)assert.equal((await req('POST',plans(D),intakeBody)).statusCode,404);
 assert.equal((await req('POST',plans(D),planBody)).statusCode,403);
 changeD('first_season_write','ACTIVE');
 assert.equal((await readPlans(D)).additional_first_season_available,true);
 // New supported crop descriptor is not a scientific or execution grant.
 const wheat=(await readPlans(D)).crop_catalog.find(x=>x.crop_code==='WHEAT');
 assert(wheat);assert.equal(wheat.production_science_adapter,null);
 assert.equal(wheat.thermal_method_id,null);assert.equal(wheat.reviewed_sowing_adapter,null);
 const wheatTarget={yield_kg_per_ha:7000,seasonal_irrigation_mm:null,yield_target_basis:{product_type:'WHEAT_GRAIN',moisture_pct:null,semantics:'MANAGER_DECLARED_PRODUCTION_TARGET'}};
 const wheatPlan={...planBody,crop_code:'WHEAT',targets:wheatTarget};
 const badWheat=await req('POST',plans(D),{...wheatPlan,targets:{...wheatTarget,yield_target_basis:{...wheatTarget.yield_target_basis,product_type:'GRAIN_MAIZE'}}});
 assert.equal(badWheat.statusCode,400,badWheat.body);assert.equal(badWheat.json().error,'PRODUCTION_TARGET_CROP_MISMATCH');
 assert.deepEqual((await readPlans(D)).programs,[]);assert.deepEqual((await readPlans(D)).seasons,[]);
 assert.equal((await db.query('SELECT count(*)::int AS n FROM field_season_index_v1 WHERE field_id=$1',[D])).rows[0].n,0);
 console.log('TEST_ONLY_WHEAT_WRONG_PRODUCT_REJECTED_WITH_ZERO_WRITES');
 assert.equal((await req('POST',plans(D),{...planBody,crop_review_id:'test-review',planned_season_period:undefined})).statusCode,409);
 withdrawOnSeason=true;
 const rollback=await req('POST',plans(D),active?intakeBody:planBody);assert.equal(rollback.statusCode,active?404:403,rollback.body);
 assert.deepEqual((await readPlans(D)).programs,[]);
 assert.deepEqual((await readPlans(D)).seasons,[]);
 assert.equal((await db.query("SELECT count(*)::int AS n FROM facts WHERE record_json->>'type'='field_season_upserted_v1'")).rows[0].n,nextSeasonAccess?3:historyAccess?2:1);
 // After the existing mid-transaction rollback proof, restore only the
 // original first-season grant and use the same legitimate D field.
 changeD('first_season_write','ACTIVE');
 wrongMembership=true;assert.equal((await req('POST',plans(D),wheatPlan)).statusCode,403);wrongMembership=false;
 changeD('first_season_write','REVOKED');
 assert.equal((await req('POST',plans(D),wheatPlan)).statusCode,403);
 assert.deepEqual((await readPlans(D)).seasons,[]);
 changeD('first_season_write','ACTIVE');
 const wheatSaved=await req('POST',plans(D),wheatPlan);assert.equal(wheatSaved.statusCode,200,wheatSaved.body);
 const wp=wheatSaved.json().item;
 assert.equal(wp.payload.crop_code,'WHEAT');assert.equal(wp.payload.status,'DRAFT');
 assert.equal(wp.payload.crop_skill_snapshot.production_science_adapter,null);
 const {managerCropProductionScienceEnabledV1}=await import('../src/domain/program/manager_crop_skill_v1.ts');
 const grant=await authorizer.authorize('TEST_ONLY',D,'READ_FIELD_PROGRAM');
 assert.equal(await managerCropProductionScienceEnabledV1({query},grant,wp),false);
 const url=plans(D)+'/'+wp.payload.program_id+'?view=production-plan&fact_id='+wp.fact_id;
 const view=await req('GET',url);assert.equal(view.statusCode,200,view.body);
 const projected=view.json().item.production_plan;
 assert.equal(projected.action_authority,false);assert.equal(projected.production_eligible,false);assert.equal(projected.test_only,true);
 assert.equal(projected.sources.current_science_preview.action_authority,false);
 assert.equal(projected.sources.current_science_preview.status,'SOURCE_UNAVAILABLE');
 assert.deepEqual(projected.production_measures,[]);assert.deepEqual(projected.source_bound_measure_templates,[]);
 assert.equal((await readPlans(D)).seasons[0].status,'PLANNED');
 assert.equal((await db.query('SELECT count(*)::int AS n FROM field_season_index_v1 WHERE field_id=$1',[D])).rows[0].n,1);
 console.log('TEST_ONLY_WHEAT_DECLARATION_WITH_NO_SCIENCE_OR_ACTION=PASS');

});
