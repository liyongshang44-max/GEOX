// Actual product trial route, independently signed existing retained reader
// and existing auto-weather host. No real provider, device or action.
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {createManagerBusinessInterventionLedgerV1} from './manager_business_intervention_ledger_v1.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {chromium,expect} from '@playwright/test';
import {registerManagerPilotModuleV1} from '../src/modules/product/registerManagerPilotModuleV1.ts';
import {issuer,hash,customerWorkspaceDirectory,customerWorkspaceLiveRoute,customerWorkspaceProfile,customerWorkspaceWeatherSelection} from '../../../scripts/product/e2e01/contract.mjs';
import {createLocalFieldWeatherReaders,createLocalFieldWeatherRefreshWindows} from '../../../scripts/product/e2e01/customer-field-weather-readers.mjs';
import {fieldWeatherLocationFromReaderV1} from '../src/routes/manager_field_observe_context_v1.ts';
import {createNativeAutonomousReaderFixture} from './manager_autonomous_native_authority_fixture.mjs';
import {createManagerReferenceOnlyProductTrialCompositionV1} from '../src/modules/product/manager_reference_only_product_trial_composition_v1.ts';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
test('new authorized customer creates field, boundary, plan and seed photo before one reference-only trial', {skip:!pg,timeout:120000}, async t=>{
 const {PGlite}=await import(pg),db=new PGlite(),app=Fastify();
 const intervention=createManagerBusinessInterventionLedgerV1({scenario:'TEST_ONLY_NEW_CUSTOMER_REFERENCE_BROWSER'});
 t.after(async()=>{await app.close();await db.close();});
 // Advance only the isolated provider cadence clock. All retrieved-at
 // timestamps stay before the REAL authorization/host clock. Never extend or
 // jump the existing durable host lease to accelerate this test.
 const wall=Date.now(),start=wall-20*60000,expiry=wall+35*60000;
 let providerNow=start,providerCalls=0,hostError=null,preparations=0,scheduledTicks=[],modelInputs=0,modelEffects=0;
 const query=async(sql,args)=>{const q=await db.query(sql,args);return {...q,rowCount:q.rows.length||q.affectedRows||0};};
 let queue=Promise.resolve();const pool={query,connect:async()=>{const before=queue;let release;queue=new Promise(ok=>release=ok);await before;return {query,release};}};
 const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',owner={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'TEST_ONLY no-device public weather',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'TEST_ONLY-no-device-owner',expires_at:new Date(expiry).toISOString(),field_grants:['READ_FIELD_GEOMETRY','UPDATE_FIELD','CREATE_PLANNED_SEASON','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS']};
 const profile=customerWorkspaceProfile(owner,subject),A=profile.field_id,actor='fdw_'+subject;
 const source={field_id:A,provider:'OPEN_METEO_FREE_NONCOMMERCIAL',purpose:'PERSONAL_NONCOMMERCIAL_TEST_ONLY',boundary_mode:'CURRENT_SAVED_BOUNDARY',status:'ACTIVE',approval_ref:'TEST_ONLY-isolated-public-weather',valid_until:new Date(start+30*60000).toISOString()};
 owner.r2_field_weather_source=source;intervention.recordEnvironmentPrerequisite('INDEPENDENT_TEST_OWNER_POLICY_AND_PUBLIC_WEATHER_SOURCE_ADMISSION','COMPLETED',{real_provider:false,real_customer_identity:false});
 await db.exec(`CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL); CREATE TABLE public.twin_fact_visibility_epoch_v1(visibility_epoch_id text PRIMARY KEY,status text); INSERT INTO public.twin_fact_visibility_epoch_v1 VALUES('visibility-epoch-testing','ACTIVE'); CREATE TABLE public.twin_fact_visibility_index_v1(fact_id text PRIMARY KEY,visibility_epoch_id text,visibility_anchor_xid8 xid8); CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,area_ha numeric,area_m2 numeric,geojson_json jsonb,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id)); CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id)); CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id,season_id));`);
 await db.exec(await readFile(new URL('../db/migrations/2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql',import.meta.url),'utf8'));
 await db.exec('CREATE TABLE IF NOT EXISTS device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id)); CREATE TABLE IF NOT EXISTS device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint)');
 intervention.recordEnvironmentPrerequisite('ISOLATED_DATABASE_SCHEMA_PREPARED');
 const saved=async fid=>(await fieldWeatherLocationFromReaderV1(pool,{...profile.scope,field_id:fid},fid)).binding;
 const selected=b=>{const s=customerWorkspaceWeatherSelection(owner,subject,b);if(!s)throw Error('FIELD_WEATHER_SOURCE_NOT_CURRENT');return s;};
 const host=createLocalFieldWeatherReaders({scope:profile.scope,anchor:A,customer:profile,subject,readPolicy:()=>owner,sourceCurrent:selected,readSavedBoundary:saved,clock:()=>providerNow,
  loadApiKey:()=>assert.fail('NO_REAL_PROVIDER_KEY'),async fetcher(input){
   const u=new URL(input);assert.equal(u.hostname,'api.open-meteo.com');assert.equal(u.searchParams.has('apikey'),false);
   const marker=12+(++providerCalls),base=Date.parse(new Date(providerNow).toISOString().slice(0,10)+'T00:00:00Z')-24*3600_000;
   const time=Array.from({length:96},(_,i)=>new Date(base+i*3600_000).toISOString().slice(0,16));
   return new Response(JSON.stringify({utc_offset_seconds:0,hourly_units:{temperature_2m:'°C',precipitation:'mm',et0_fao_evapotranspiration:'mm'},hourly:{time,temperature_2m:time.map(()=>marker),precipitation:time.map(()=>0),et0_fao_evapotranspiration:time.map(()=>null)}}));
  }});
 const [loop]=createLocalFieldWeatherRefreshWindows({mode:'TEST_ONLY',approvalRef:source.approval_ref,validUntil:source.valid_until},{customer:profile,subject,anchor:A,enabled:true,readPolicy:()=>owner,readSavedBoundary:saved,host,clock:()=>providerNow});
 assert.equal(await loop.tick(),'WAIT_FOR_SAVED_BOUNDARY');assert.equal(providerCalls,0);intervention.recordEnvironmentPrerequisite('SIMULATED_PUBLIC_PROVIDER_AND_CADENCE_HOST_PREPARED','COMPLETED',{requires_harness_clock_advance:true});
 let closed=false,working=false;
 const timer=setInterval(async()=>{if(closed||working)return;working=true;try{const status=await loop.tick();if(status!=='NOT_DUE')scheduledTicks.push(status);}catch(e){hostError=e;}finally{working=false;}},100);
 t.after(()=>{closed=true;clearInterval(timer);loop.stop();});
 let service=null;
 let admitted=false;
 const fieldGrant={purpose:'CURRENT_FIELD_PLAN_REFERENCE_ONLY_TEST_ONLY',status:'ACTIVE',mode:'TEST_ONLY',production_hold:true,physical_execution:false,action_authority:false,scope:{...profile.scope,field_id:A},actor_id:actor,owner_ref:owner.approval_ref,valid_until_ms:expiry,max_runtime_ms:35*60000,interval_ms:1000};
 const composition=createManagerReferenceOnlyProductTrialCompositionV1({pool,mode:'TEST_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,readGrant:()=>admitted?fieldGrant:null,
  onError(e){hostError=e;},
  async prepareReader(consent,current){
   const {program_fact_id,...scope}=consent.scope;
   preparations++;
   const delegation={scope,approval_ref:consent.approval_ref,principal_kind:'SERVICE',service_id:'TEST_ONLY-no-device-scheduler',delegated_actor_id:actor,owner_subject:subject,mapping_version:'fdw-local-mapping-v1',test_only:true,production_hold:true,status:'ACTIVE',valid_until_ms:consent.valid_until_ms,actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY']};
   const basis={select:()=>null,retained:()=>[]};
   service=createNativeAutonomousReaderFixture({pool,scope,programFactId:program_fact_id,delegation,readOwner:()=>({...owner,autonomous_service_grant:{...delegation,status:current()?'ACTIVE':'REVOKED'}}),sources:basis,profile});
   const {authority,getCredential}=service.readerConfig;
   basis.weatherTrace=host.createRetainedWeatherTrace({
    assertBasisCurrent(a,program){assert.equal(program.fact_id,program_fact_id);authority.assertCurrent(a,A,'READ_DECISION_BASIS');},
    async authorizeGeometry(){return authority.authorize(await getCredential(),A,'READ_FIELD_GEOMETRY');},
    assertGeometryCurrent(g,fid,action){authority.assertCurrent(g,fid,action);},
    async readSeasonPeriod(a,program){const r=(await query('SELECT season_id,crop,start_date::text AS start_date,end_date::text AS end_date FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3',[a.tenant_id,a.field_id,program.payload.season_id])).rows;return r.length===1?r[0]:null;}
   });
   return {reader:service.readerConfig,close:()=>service.close()};
  }});

 const credential='TEST_ONLY-no-device-manager-session';
 const d=customerWorkspaceDirectory(()=>owner,profile,async f=>(await query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',[profile.scope.tenant_id,profile.scope.project_id,profile.scope.group_id,f])).rows.length===1,()=>Date.now());
 // Reuse the exact provider-neutral TEST_ONLY manager session pattern of the
 // normal product browser. No identity creation, external IdP or new grant.
 const hasSession=req=>req.headers.cookie?.split('; ').includes('geox_c_test='+credential);
 intervention.installServerObserver(app,{isManagerRequest:hasSession});
 app.addHook('onRequest',async(req,reply)=>{
  if(!req.raw.url.startsWith('/api/v1/'))return;
  if(!hasSession(req))return reply.code(401).send({ok:false});
  if(req.method!=='GET'&&req.headers['x-fdw-csrf']!==credential)return reply.code(403).send({ok:false});
  if(!customerWorkspaceLiveRoute(req.method,req.raw.url,profile,()=>owner))return reply.code(403).send({ok:false,error:'ROUTE_DENIED'});
  req.headers.authorization='Bearer '+credential;
 });
 app.get('/api/session',(req,reply)=>hasSession(req)?{authenticated:true,csrf:credential}:reply.code(401).send({authenticated:false}));
 app.get('/auth/login',(_req,reply)=>reply.header('set-cookie','geox_c_test='+credential+'; Path=/; HttpOnly; SameSite=Strict').redirect('/manager/decisions'));
 app.post('/auth/logout',(_req,reply)=>reply.header('set-cookie','geox_c_test=; Path=/; Max-Age=0; HttpOnly').send({ok:true}));
 const dist=process.env.GEOX_TEST_MANAGER_BROWSER_DIST??new URL('../../web/.local-manager-r2-decide/dist/',import.meta.url).pathname;
 app.get('/manager/decisions',async(_req,reply)=>reply.type('text/html').send(await readFile(join(dist,'index.html'))));
 app.get('/manager-assets/assets/:name',async(req,reply)=>{const file=req.params.name;if(!/^[a-zA-Z0-9_.-]+$/.test(file))return reply.code(404).send();return reply.type(file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'application/octet-stream').send(await readFile(join(dist,'assets',file)));});
 registerManagerPilotModuleV1(app,pool,{clock:()=>Date.now(),issuer,canonicalTenantRef:profile.tenantRef,customerWorkspaceName:owner.farm_name,r2DecisionWorkbench:'TEST_ONLY',
 identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token){assert.equal(token,credential);return token;},authorize(token){assert.equal(token,credential);return {issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef,membership_status:'ACTIVE',mapping_version:'fdw-local-mapping-v1',credential_ref:hash(token),valid_until:owner.expires_at};},authorizeResource(){return {};},invalidate(){}},
 ...d,r2AutonomousProductTrial:composition});
 const address=await app.listen({host:'127.0.0.1',port:0});
 const browser=await chromium.launch({executablePath:process.env.GEOX_TEST_MANAGER_CHROMIUM_EXECUTABLE,headless:true,args:['--no-sandbox']});t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:1440,height:1000}});await context.route('**/*',r=>new URL(r.request().url()).origin===address?r.continue():r.abort());const page=await context.newPage();page.setDefaultTimeout(12000);page.on('response',r=>{if(r.status()>=400&&r.url().includes('/api/v1/'))console.log('HTTP',r.status(),new URL(r.url()).pathname)});
 assert.equal((await query('SELECT count(*)::int n FROM public.field_index_v1')).rows[0].n,0);
 assert.equal((await query('SELECT count(*)::int n FROM public.field_season_index_v1')).rows[0].n,0);
 const action=name=>page.getByRole('button',{name,exact:true});
 const rect=name=>page.getByRole('region',{name,exact:true});
 const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
 console.log('PHASE login');await page.goto(address+'/manager/decisions');await page.getByRole('link',{name:'经理登录'}).click();
 console.log('PHASE field');const firstInput=page.getByLabel('第一块田名称'),fieldButton=action('确认登记第一块田'),suggestedName=owner.farm_name+' · 田块 1';
 await expect(firstInput).toHaveValue(suggestedName);
 await expect(page.getByText(/名称不代表实际范围、面积或权属/)).toBeVisible();
 const fieldPosts=[];page.on('request',r=>{if(new URL(r.url()).pathname==='/api/v1/manager/fields'&&r.method()==='POST')fieldPosts.push(r.postDataJSON());});
 assert.deepEqual(fieldPosts,[]);assert.equal((await query('SELECT count(*)::int n FROM public.field_index_v1')).rows[0].n,0);
 // A deliberately cleared suggestion must not be reinserted behind a manager's back.
 await firstInput.fill('');await expect(fieldButton).toBeDisabled();
 await firstInput.fill('TEST_ONLY 经理自定义标签');await expect(fieldButton).toBeEnabled();
 // The unchanged original CREATE_FIELD grant is independent of the label.
 owner.create_status='REVOKED';owner.revision++;
 const deniedCreate=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/manager/fields'&&r.request().method()==='POST');
 await fieldButton.click();assert.equal((await deniedCreate).status(),403);
 await expect(firstInput).toHaveValue('TEST_ONLY 经理自定义标签');
 assert.deepEqual(fieldPosts,[{name:'TEST_ONLY 经理自定义标签'}]);
 assert.equal((await query('SELECT count(*)::int n FROM public.field_index_v1')).rows[0].n,0);
 assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE record_json->>'type'='field_created_v1'")).rows[0].n,0);
 owner.create_status='ACTIVE';owner.revision++;await page.reload();
 await expect(firstInput).toHaveValue(suggestedName);
 // Fresh normal entry: observe actual DOM input/change events and one explicit
 // confirmation, never count the separate negative test as a removed action.
 await page.evaluate(()=>{window.__firstFieldActions={name_input_events:0,confirm_clicks:0};for(const event of ['input','change'])document.addEventListener(event,e=>{if(e.target instanceof HTMLInputElement&&e.target.getAttribute('aria-label')==='第一块田名称')window.__firstFieldActions.name_input_events++;},true);document.addEventListener('click',e=>{if(e.target instanceof Element&&e.target.closest('button')?.textContent?.trim()==='确认登记第一块田')window.__firstFieldActions.confirm_clicks++;},true);});
 const confirmedField=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/manager/fields'&&r.request().method()==='POST');
 await fieldButton.click();const fieldRegistration=await confirmedField;assert.equal(fieldRegistration.status(),200);const fieldReceipt=await fieldRegistration.json();
 assert.equal(fieldReceipt.field_id,A);assert.equal(fieldReceipt.field_access_grant_issued,false);
 await expect(action('打开首块田边界')).toBeVisible();intervention.recordManagerInputAction('FIELD_REGISTRATION');
 const fieldActions=await page.evaluate(()=>window.__firstFieldActions);assert.deepEqual(fieldActions,{name_input_events:0,confirm_clicks:1});
 assert.deepEqual(fieldPosts,[{name:'TEST_ONLY 经理自定义标签'},{name:suggestedName}]);
 const storedLabel=(await query('SELECT name,area_ha,area_m2,geojson_json FROM public.field_index_v1 WHERE field_id=$1',[A])).rows[0];assert.deepEqual(storedLabel,{name:suggestedName,area_ha:null,area_m2:null,geojson_json:null});
 assert.equal((await query('SELECT count(*)::int n FROM public.field_polygon_v1 WHERE field_id=$1',[A])).rows[0].n,0);
 const labelFact=(await query('SELECT record_json FROM public.facts WHERE fact_id=$1',[fieldReceipt.creation_fact_id])).rows[0].record_json;
 assert.equal(labelFact.payload.name,suggestedName);assert.equal(labelFact.payload.area_ha,null);assert.equal(labelFact.payload.external_source,undefined);
 const fieldEntryEvidence={...fieldActions,confirmed_create_requests:1,custom_name_edit_authorization_denied:true,cleared_label_blocks_registration:true,retained_name:suggestedName,initial_area_unknown:true,no_boundary_or_external_source:true,field_access_grant_issued:false,field_id:fieldReceipt.field_id};
 console.log('PASS_FIRST_FIELD_AUTHORIZED_WORKSPACE_LABEL_WITHOUT_REENTRY',JSON.stringify(fieldEntryEvidence));
 console.log('PHASE boundary');await action('打开首块田边界').click();
 const polygon={type:'Polygon',coordinates:[[[5.2,52.1],[5.203,52.1],[5.203,52.103],[5.2,52.103],[5.2,52.1]]]};
 const land=rect('田块档案');
 const upload=land.getByLabel('选择边界文件',{exact:true}),confirm=land.getByRole('button',{name:'确认保存边界',exact:true});
 const uploadJson=raw=>upload.setInputFiles({name:'TEST_ONLY-boundary.geojson',mimeType:'application/geo+json',buffer:Buffer.from(JSON.stringify(raw))});
 const boundaryWrites=[];const watchBoundaryWrite=r=>{if(r.method()==='PUT'&&new URL(r.url()).pathname==='/api/v1/manager/fields/'+A)boundaryWrites.push(r.postDataJSON());};page.on('request',watchBoundaryWrite);
 const feature={type:'Feature',properties:{},geometry:polygon};
 const crs=name=>({type:'name',properties:{name}});
 const explicit={...feature,crs:crs('urn:ogc:def:crs:OGC:1.3:CRS84')};
 await uploadJson(explicit);await expect(confirm).toBeVisible();
 const rejectCRS=async raw=>{
  await uploadJson(raw);await expect(page.getByRole('alert').filter({hasText:'边界文件坐标系不明确或不受支持'})).toBeVisible();
  await expect(confirm).toHaveCount(0);assert.equal(boundaryWrites.length,0);
  assert.equal((await query('SELECT count(*)::int n FROM public.field_polygon_v1 WHERE field_id=$1',[A])).rows[0].n,0);
  assert.equal((await query('SELECT geojson_json FROM public.field_index_v1 WHERE field_id=$1',[A])).rows[0].geojson_json,null);
 };
 // A projected geometry near its origin appears numerically valid in lon/lat.
 await rejectCRS({...feature,crs:crs('EPSG:3857')});
 await rejectCRS({...polygon,crs:crs('urn:ogc:def:crs:EPSG::4326')});
 await rejectCRS({...explicit,geometry:{...polygon,crs:crs('EPSG:3857')}});
 await rejectCRS({...feature,crs:null});
 await uploadJson(explicit);await expect(confirm).toBeVisible();
 await land.getByRole('button',{name:'取消导入',exact:true}).click();
 assert.equal(boundaryWrites.length,0);
 console.log('PASS_FILE_CRS84_PREVIEW_AND_PROJECTED_AMBIGUOUS_CRS_ZERO_WRITES');
 await uploadJson(polygon);intervention.recordManagerInputAction('FIELD_BOUNDARY_FILE_INPUT');
 await land.getByRole('button',{name:'确认保存边界',exact:true}).click();await expect(land.getByText(/边界已保存并完成原生回读/)).toBeVisible();intervention.recordManagerInputAction('FIELD_BOUNDARY_SAVE');assert.equal(boundaryWrites.length,1);assert.deepEqual(boundaryWrites[0].polygon_geojson,polygon);page.off('request',watchBoundaryWrite);
 console.log('PHASE plan');const nav=page.getByRole('navigation',{name:'田块工作区导航'});
 await nav.getByRole('button',{name:'生产季计划',exact:true}).click();
 const programUri='/api/v1/manager/fields/'+A+'/programs';
 const goalWrites=[];const watchGoalWrites=r=>{if(new URL(r.url()).pathname===programUri&&r.method()==='POST')goalWrites.push(r.postDataJSON());};page.on('request',watchGoalWrites);
 // Actual generic route requires a distinct commodity selection for a multi-use crop.
 await page.evaluate(()=>{window.__goalChoice={entry_clicks:0,product_changes:0};document.addEventListener('click',e=>{const b=e.target instanceof Element?e.target.closest('button')?.textContent?.trim():null;if(b&&['已确定玉米 · 新建计划季','已确定籽粒玉米 · 新建计划季','已确定青贮玉米 · 新建计划季'].includes(b))window.__goalChoice.entry_clicks++;},true);document.addEventListener('change',e=>{if(e.target instanceof HTMLSelectElement&&e.target.getAttribute('aria-label')==='计划收获商品')window.__goalChoice.product_changes++;},true);});
 await action('已确定玉米 · 新建计划季').click();
 const commodity=page.getByLabel('计划收获商品',{exact:true}),optional=async()=>{if(!await commodity.isVisible())await page.getByText('补充生产目标与品种（选填）',{exact:true}).click();await expect(commodity).toBeVisible();};
 await optional();await expect(commodity).toHaveValue('');await expect(page.getByLabel('计划种植面积 ha')).toHaveValue('');await expect(page.getByLabel('计划开始日期')).toHaveValue('');
 await commodity.selectOption('GRAIN_MAIZE');const separateGoalActions=await page.evaluate(()=>window.__goalChoice);assert.deepEqual(separateGoalActions,{entry_clicks:1,product_changes:1});
 assert.deepEqual(goalWrites,[]);
 // A different explicit commodity is not inferred from crop or seed. The
 // unsaved draft can also be cleared; neither action persists a program.
 page.once('dialog',d=>d.accept());await action('已确定青贮玉米 · 新建计划季').click();await optional();await expect(commodity).toHaveValue('SILAGE_MAIZE');await commodity.selectOption('');await expect(commodity).toHaveValue('');
 assert.deepEqual(goalWrites,[]);
 // Test stale grants against a genuine original server route, not a bypass.
 page.once('dialog',d=>d.accept());await action('已确定籽粒玉米 · 新建计划季').click();await optional();await expect(commodity).toHaveValue('GRAIN_MAIZE');
 await page.getByLabel('计划开始日期').fill(day(-1));await page.getByLabel('计划结束日期').fill(day(130));await page.getByLabel('目标产量 t/ha').fill('10');
 const ownerGoalGrants=owner.field_grants;owner.field_grants=ownerGoalGrants.filter(x=>x!=='WRITE_FIELD_PROGRAM');owner.revision++;
 const deniedGoal=page.waitForResponse(r=>new URL(r.url()).pathname===programUri&&r.request().method()==='POST');await action('保存种植方案').click();assert.equal((await deniedGoal).status(),403);
 assert.equal((await query('SELECT count(*)::int n FROM public.field_season_index_v1')).rows[0].n,0);assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE record_json->>'type'='field_program_v1'")).rows[0].n,0);
 owner.field_grants=ownerGoalGrants;owner.revision++;await page.reload();await rect('田块目录').getByRole('button',{name:new RegExp(suggestedName)}).click();await nav.getByRole('button',{name:'生产季计划',exact:true}).click();
 await page.evaluate(()=>{window.__goalChoice={entry_clicks:0,product_changes:0};document.addEventListener('click',e=>{const b=e.target instanceof Element?e.target.closest('button')?.textContent?.trim():null;if(b==='已确定籽粒玉米 · 新建计划季')window.__goalChoice.entry_clicks++;},true);document.addEventListener('change',e=>{if(e.target instanceof HTMLSelectElement&&e.target.getAttribute('aria-label')==='计划收获商品')window.__goalChoice.product_changes++;},true);});
 await action('已确定籽粒玉米 · 新建计划季').click();
 await page.getByLabel('计划开始日期').fill(day(-1));await page.getByLabel('计划结束日期').fill(day(130));await optional();
 await expect(commodity).toHaveValue('GRAIN_MAIZE');await expect(page.getByLabel('计划作物')).toHaveValue('CORN');await expect(page.getByLabel('计划种植面积 ha')).toHaveValue('');await page.getByLabel('目标产量 t/ha').fill('10');
 const combinedGoalActions=await page.evaluate(()=>window.__goalChoice);assert.deepEqual(combinedGoalActions,{entry_clicks:1,product_changes:0});assert.equal(goalWrites.length,1);
 const planResponse=page.waitForResponse(r=>new URL(r.url()).pathname===programUri&&r.request().method()==='POST');
 await action('保存种植方案').click();const response=await planResponse;assert.equal(response.status(),200);const p=(await response.json()).item;intervention.recordManagerInputAction('PRODUCTION_PLAN_AND_SEASON_SAVE');
 page.off('request',watchGoalWrites);assert.equal(goalWrites.length,2);
 assert.equal(p.payload.crop_code,'CORN');assert.deepEqual(p.payload.targets.yield_target_basis,{product_type:'GRAIN_MAIZE',moisture_pct:null,semantics:'MANAGER_DECLARED_PRODUCTION_TARGET'});assert.equal(p.payload.targets.planned_area_ha??null,null);
 const crossGoal=await page.evaluate(async({body,path})=>{const csrf=(await (await fetch('/api/session')).json()).csrf;return (await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','x-fdw-csrf':csrf},body:JSON.stringify(body)})).status;},{body:goalWrites[1],path:'/api/v1/manager/fields/TEST_ONLY_OTHER_FIELD/programs'});assert.equal(crossGoal,403);
 const goalEntryEvidence={separate_goal_actions:separateGoalActions,combined_goal_actions:combinedGoalActions,product:'GRAIN_MAIZE',crop:'CORN',unknown_multi_use_goal_stays_blank:true,explicit_silage_choice_and_clear:true,planned_area_unknown:true,revoked_write_denied:403,cross_field_write_denied:crossGoal,same_field_id:p.payload.field_id,program_id:p.payload.program_id,explicit_save_retained:true};
 // Saved product basis remains locked under the existing edit contract.
 await nav.getByRole('button',{name:'生产季计划',exact:true}).click();await action('编辑生产目标').click();await expect(commodity).toHaveValue('GRAIN_MAIZE');await expect(commodity).toBeDisabled();await action('收起生产目标编辑').click();
 console.log('PASS_COMBINED_EXPLICIT_CROP_PRODUCT_GOAL_REDUCES_ONE_ACTUAL_SELECTION',JSON.stringify({...goalEntryEvidence,old_saved_target_edit_locked:true}));
 const {fact_id:program_fact_id}=p,scope={...profile.scope,field_id:A,season_id:p.payload.season_id,program_id:p.payload.program_id};
 assert.equal(p.payload.targets.yield_kg_per_ha,10000);assert.equal(p.payload.field_id,fieldEntryEvidence.field_id);
 const url='/api/v1/manager/fields/'+A+'/programs/'+p.payload.program_id+'/autonomous-trial',actions=[];
 page.on('request',r=>{if(new URL(r.url()).pathname===url&&r.method()==='POST')actions.push(r.postDataJSON().action);});
 console.log('PHASE prep');await expect(rect('自主运行准备状态')).toBeVisible();await expect(action('批准并开始自主试运行')).toHaveCount(0);
 await action('返回农场').click();await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'农场总览',exact:true}).click();
 const homeRuntime=rect('同田季自主运营摘要');
 await expect(homeRuntime.getByText(/系统核验／条件限制：等待独立运行资格/)).toBeVisible();
 await expect(homeRuntime.getByText(/待处理：等待独立运行资格/)).toHaveCount(0);assert.deepEqual(actions,[]);
 console.log('PASS_HOME_SYSTEM_ADMISSION_NOT_CUSTOMER_PENDING_ACTION');
 await rect('农场今日工作与计划').getByRole('button',{name:new RegExp(p.payload.name)}).click();await expect(rect('自主运行准备状态')).toBeVisible();
 console.log('PHASE photo');
 const path='/api/v1/manager/fields/'+A+'/seasons/'+scope.season_id+'/production-inputs',labelPosts=[];
 page.on('request',r=>{if(new URL(r.url()).pathname===path&&r.method()==='POST')labelPosts.push(r.postDataJSON()?.mode==='PREVIEW_SEED_LABEL'?'PREVIEW':'SAVE');});
 const originalGrants=owner.field_grants,seed=rect('种子资料');
 // Independent withdrawal of the original read grant, not a UI bypass.
 owner.field_grants=originalGrants.filter(a=>a!=='READ_PRODUCTION_INPUTS');owner.revision++;
 const denied=page.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()==='GET'&&r.status()===403);
 await action('拍照补充种子标签').click();await denied;
 await expect(seed.getByText('当前没有此项资料的授权',{exact:true})).toBeVisible();
 await expect(seed.getByRole('region',{name:'扫描种子标签'})).toHaveCount(0);assert.deepEqual(labelPosts,[]);
 owner.field_grants=originalGrants;owner.revision++;
 await nav.getByRole('button',{name:'生产季计划',exact:true}).click();
 // Capture actual browser button events, not an assumed count. Choosing a
 // photo and confirming its retained values remain explicit business inputs.
 await page.evaluate(()=>{window.__seedEntryClicks=[];document.addEventListener('click',e=>{const button=e.target instanceof Element?e.target.closest('button'):null;const label=button?.textContent?.trim();if(['拍照补充种子标签','录入资料','保存资料'].includes(label))window.__seedEntryClicks.push(label);},true);});
 await action('拍照补充种子标签').click();
 await expect(seed.getByRole('region',{name:'扫描种子标签'}).locator('input[type=file]')).toBeVisible();
 await expect(seed.getByRole('button',{name:'录入资料',exact:true})).toHaveCount(0);
 assert.deepEqual(await page.evaluate(()=>window.__seedEntryClicks),['拍照补充种子标签']);assert.deepEqual(labelPosts,[]);
 const beforePhoto=await page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),path);
 assert.equal(beforePhoto.versions.length,0);
 const preview=page.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()==='POST'&&r.request().postDataJSON()?.mode==='PREVIEW_SEED_LABEL');
 await seed.getByRole('region',{name:'扫描种子标签'}).locator('input[type=file]').setInputFiles(new URL('./fixtures/TEST_ONLY-MAIZE-FAO-PHONE.jpg',import.meta.url).pathname);
 const photo=await preview;assert.equal(photo.status(),200);intervention.recordManagerInputAction('SEED_PHOTO_INPUT');const recognized=(await photo.json()).item;assert.equal(recognized.crop_hint,'MAIZE');
 await expect(seed.getByText('标签内容已识别，请一次核对后保存。',{exact:true})).toBeVisible();
 assert.deepEqual(labelPosts,['PREVIEW']);
 const beforeConfirm=await page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),path);assert.equal(beforeConfirm.versions.length,0);
 await seed.getByRole('button',{name:'保存资料',exact:true}).click();await expect(seed.getByText('已保存并回读确认')).toBeVisible();intervention.recordManagerInputAction('SEED_CONFIRMATION');
 const seedRead=await page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),path);
 assert.equal(seedRead.versions.length,1);assert.equal(seedRead.current.original_sha256,recognized.original_sha256);
 const actualSeedEntryClicks=await page.evaluate(()=>window.__seedEntryClicks);assert.deepEqual(actualSeedEntryClicks,['拍照补充种子标签','保存资料']);assert.deepEqual(labelPosts,['PREVIEW','SAVE']);
 // Revisiting an already saved label does not implicitly enter correction
 // mode or submit a replacement. It still requires the original explicit edit.
 await nav.getByRole('button',{name:'生产季计划',exact:true}).click();
 await action('拍照补充种子标签').click();
 await expect(seed.getByRole('button',{name:'更正资料',exact:true})).toBeVisible();
 await expect(seed.getByRole('region',{name:'扫描种子标签'})).toHaveCount(0);assert.deepEqual(labelPosts,['PREVIEW','SAVE']);
 const afterReopen=await page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),path);assert.equal(afterReopen.current.fact_id,seedRead.current.fact_id);
 console.log('PASS_SEED_FIRST_PHOTO_DIRECT_ENTRY_READ_GRANT_EXPLICIT_CONFIRM_CORRECTION_GUARD',JSON.stringify({observed_clicks:actualSeedEntryClicks,observed_posts:labelPosts,seed_versions_after_preview:beforeConfirm.versions.length,seed_versions_after_confirm:seedRead.versions.length,read_revocation_denied:true,current_record_reopen_no_editor:true,test_only:true}));
 console.log('PHASE admission');admitted=true;intervention.recordEnvironmentPrerequisite('INDEPENDENT_FIELD_REFERENCE_ONLY_ADMISSION_AFTER_PLAN_SAVE','COMPLETED',{manager_write:false}); // Independent TEST_ONLY owner-directory approval, not a browser write.
 await nav.getByRole('button',{name:'生产季计划',exact:true}).click();
 const life=page.getByRole('region',{name:'自主试运行授权与状态'}),weather=life.getByRole('region',{name:'公共天气参考状态'});
 const startButton=life.getByRole('button',{name:'批准并开始自主试运行',exact:true});
 await expect(startButton).toBeVisible({timeout:15000});await expect(life.getByText(/全部作业额度为零/)).toBeVisible();await expect(life.getByText(/不授权模拟或实际作业/)).toBeVisible();
 console.log('PHASE start');const startResponse=page.waitForResponse(r=>new URL(r.url()).pathname===url&&r.request().method()==='POST');
 await startButton.click();const started=(await(await startResponse).json()).item;assert.equal(started.state,'RUNNING');assert.equal(started.reference_only,true);intervention.recordManagerInputAction('START_AUTHORIZATION');intervention.beginBackground({browser_closed:false,session_logged_out:false});
 const call=async method=>{assert.equal(method,'GET');const r=await page.evaluate(async url=>await fetch(url).then(x=>x.json()),url);assert.equal(r.ok,true);return r.item;};
 const model=async()=>{const rows=(await query("SELECT record_json#>'{payload,body,event,checkpoint}' AS checkpoint FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,kind}'='CHECKPOINT' ORDER BY (record_json#>>'{payload,body,event,revision}')::int DESC LIMIT 1")).rows;return rows[0]?.checkpoint??null;};
 const wait=async predicate=>{for(let i=0;i<120;i++){if(hostError)throw hostError;const value=await model();if(value&&predicate(value))return value;await new Promise(ok=>setTimeout(ok,100));}
  throw Error('C_AUTONOMOUS_PUBLIC_ENV_TIMEOUT '+JSON.stringify({checkpoint:await model(),providerCalls,scheduledTicks}));};
 const advance=()=>{providerNow+=300000;intervention.recordTechnicalAction('ADVANCE_ISOLATED_PROVIDER_CADENCE_CLOCK',{advance_ms:300000});};
 // Only background journals are observed until the final ordinary GET.
 // No simulated device event, manager calculation, refresh button or POST.
 const initial=await wait(cp=>cp.environment_reference?.status);assert.equal(initial.state,'WAIT');assert(Number.isFinite(initial.next_check_at_ms));
 advance();
 const first=await wait(cp=>cp.environment_reference?.status==='RETAINED_WEATHER_REFERENCE'&&cp.environment_reference.trace.retrieved_at===new Date(providerNow).toISOString());await expect(weather.getByText('已取得当前公共天气参考',{exact:true})).toBeVisible({timeout:10000});await expect(weather.getByText(/不是田间实测/)).toBeVisible();assert.equal(first.state,'WAIT');assert.equal(first.reason,'PUBLIC_ENVIRONMENT_REFERENCE_ONLY_RECHECK');assert.deepEqual(first.candidate_ids,[]);assert(providerCalls>=1);
 const a=first.environment_reference.trace;assert(a);assert.equal(a.program_fact_id,program_fact_id);assert(a.boundary_version);assert.equal(a.season_id,scope.season_id);assert.equal(a.action_authority,false);
 advance();
 const second=await wait(cp=>cp.revision>first.revision&&cp.environment_reference?.status==='RETAINED_WEATHER_REFERENCE'&&cp.environment_reference.trace.result_sha256!==a.result_sha256);
 assert(providerCalls>=2);assert.equal(second.state,'WAIT');assert.equal(second.environment_reference.trace.program_fact_id,program_fact_id);
 // Independent source revocation is not a revocation of manager's program consent.
 source.status='REVOKED';owner.revision++;intervention.recordTechnicalAction('INDEPENDENT_SOURCE_WITHDRAWAL',{manager_action:false});advance();
 const withdrawn=await wait(cp=>cp.revision>second.revision&&cp.environment_reference?.status==='WEATHER_REFERENCE_UNAVAILABLE');await expect(weather.getByText(/公共天气参考不可用或待重新核对/)).toBeVisible({timeout:10000});await expect(weather.getByText('已取得当前公共天气参考',{exact:true})).toHaveCount(0);
 assert.equal(withdrawn.state,'WAIT');assert.equal(withdrawn.reason,'PUBLIC_ENVIRONMENT_UNAVAILABLE_RECHECK');assert.equal(withdrawn.environment_reference.trace,null);assert(providerCalls>=2);intervention.recordException('PUBLIC_WEATHER_SOURCE_UNAVAILABLE',{observed_checkpoint_revision:withdrawn.revision});intervention.endBackground();
 const finalRead=await call('GET');assert.equal(finalRead.state,'RUNNING');assert.equal(finalRead.checkpoint.environment_reference.status,'WEATHER_REFERENCE_UNAVAILABLE');
 assert.equal(finalRead.checkpoint.environment_reference.trace,null);assert.equal(preparations,1);assert.equal(modelInputs,0);assert.equal(modelEffects,0);
 const devices=(await query('SELECT count(*)::int AS n FROM public.device_binding_index_v1')).rows[0].n;
 const raw=(await query("SELECT count(*)::int AS n FROM public.facts WHERE record_json->>'type' IN ('raw_telemetry_v1','device_observation_v1')")).rows[0].n;
 const receipts=(await query("SELECT count(*)::int AS n FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,kind}'='RECEIPT'")).rows[0].n;
 assert.equal(devices,0);assert.equal(raw,0);assert.equal(receipts,0);
 const stopResponse=page.waitForResponse(r=>new URL(r.url()).pathname===url&&r.request().method()==='POST');await life.getByRole('button',{name:'撤回自主运行授权',exact:true}).click();let stopped=(await(await stopResponse).json()).item;
 for(let i=0;i<100&&stopped.state!=='STOPPED';i++){await new Promise(ok=>setTimeout(ok,100));stopped=await call('GET');}
 assert.equal(stopped.state,'STOPPED');await expect(life.getByText('已停止',{exact:true})).toBeVisible();assert.deepEqual(actions,['START','STOP']);intervention.recordManagerInputAction('STOP_AUTHORIZATION');
 const durable=(await query("SELECT count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,event}'='CONSENT'")).rows[0].n;const business=intervention.summarize({observed_business_scope:'REFERENCE_ONLY_NO_DEVICES_OR_WORK_NOT_FULL_BUSINESS',durable_authorization_count:durable,business_stage_status:{observed:[{stage:'REFERENCE_ONLY_AUTONOMOUS_PUBLIC_WEATHER',provider_calls:providerCalls,source_withdrawn:withdrawn.environment_reference.status==='WEATHER_REFERENCE_UNAVAILABLE',work_receipts:receipts}],uncompleted:['FIELD_SENSING_AND_RESOURCE_CONSUMPTION','PRODUCTION_MEASURES_AND_EXECUTION','OPERATING_RESULTS','REAL_CUSTOMER_AND_ONBOARDING']}});assert.equal(business.summary.authorization_count_reconciled,true);assert.equal(business.summary.manager_actions_during_background,0);
 const evidence={status:'PASS_NEW_CUSTOMER_NORMAL_BROWSER_REFERENCE_ONLY_TEST_ONLY',new_field_created_by_manager:true,first_field_entry:fieldEntryEvidence,new_plan_created_by_manager:true,product_goal_entry:{...goalEntryEvidence,old_saved_target_edit_locked:true},seed_original_sha256:recognized.original_sha256,seed_confirmations:business.summary.seed_confirmations,seed_direct_entry:{observed_clicks:actualSeedEntryClicks,observed_posts:labelPosts,seed_versions_after_preview:beforeConfirm.versions.length,seed_versions_after_confirm:seedRead.versions.length,read_revocation_denied:true,current_record_reopen_no_editor:true},no_plan_preseed:true,actual_normal_browser:true,zero_work_scope_visible:true,only_one_start:business.summary.user_start_authorizations===1,program_fact_id,user_authorizations:business.summary.user_start_authorizations,manager_actions_during_background:business.summary.manager_actions_during_background,business_intervention_ledger:business,provider_calls:providerCalls,raw_device_facts:raw,device_bindings:devices,model_receipts:receipts,source_reference_only:true,no_real_source_requests:true,
  initial:initial.environment_reference.status,first_reference:a,successor_reference:second.environment_reference.trace,withdrawn:withdrawn.environment_reference,terminal_state:stopped.state,test_only:true,production_hold:true,physical_execution:false,actual_customer_acceptance:false};
 if(process.env.GEOX_TEST_PUBLIC_WEATHER_TRIAL_OUTPUT){const output=process.env.GEOX_TEST_PUBLIC_WEATHER_TRIAL_OUTPUT;await mkdir(dirname(output),{recursive:true});await writeFile(output,JSON.stringify(evidence,null,2));}
 console.log(JSON.stringify(evidence));
});
