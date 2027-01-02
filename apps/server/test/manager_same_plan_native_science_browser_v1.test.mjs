async function optionalPlanInput(page,label,options){const closed=page.locator("details[data-manager-optional-plan-inputs]:not([open]) > summary");if(await closed.count()&&await closed.first().isVisible())await closed.first().click();return page.getByLabel(label,options);}
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {createManagerBusinessInterventionLedgerV1} from './manager_business_intervention_ledger_v1.mjs';
import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {createManagerAutonomousReferenceLoopV1} from '../src/services/manager_autonomous_reference_loop_v1.ts';
import {ingestTelemetryV1} from '../src/services/telemetry_ingest_service_v1.ts';
import {runAutonomousVirtualIrrigationV1} from '../src/services/manager_autonomous_virtual_irrigation_v1.ts';
import {createManagerAutonomousVirtualRuntimeV1} from '../src/services/manager_autonomous_virtual_runtime_v1.ts';
import {createManagerAutonomousProductTrialV1} from '../src/services/manager_autonomous_product_trial_v1.ts';
import {createProductActivationFixture} from './manager_autonomous_product_activation_fixture.mjs';
import {createHarvestProductActivationFixture} from './manager_autonomous_harvest_product_fixture.mjs';
import {createSameSeasonProductActivationFixture} from './manager_autonomous_same_season_product_fixture.mjs';
import {createPreseasonProductActivationFixture} from './manager_autonomous_preseason_product_fixture.mjs';
import {createNativeAutonomousReaderFixture} from './manager_autonomous_native_authority_fixture.mjs';
import {createIsolatedAutonomousPlanReadFixture} from './manager_autonomous_service_read_fixture.mjs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {execFileSync,spawn} from 'node:child_process';
import {createCustomerAdrNativeCompositionV1} from '../../../scripts/product/e2e01/customer-adr-native-composition.mjs';
import {createCustomerAdrGuardedBackendV1} from '../../../scripts/product/e2e01/customer-adr-guarded-backend.mjs';
import {composeCustomerAdrLocalAdmission,customerAdrLocalGatewayBinding,customerAdrSourceGatewayRoute} from '../../../scripts/product/e2e01/customer-adr-local-admission.mjs';
import {verifyOriginalPlanAnnualJourney} from './manager_original_plan_annual_journey_fixture.mjs';
import {digest,sha256} from '../src/domain/field/soil_csv_p2_v1.ts';
import {createManagerReviewedSowingReaderV1} from '../src/domain/decision/manager_reviewed_sowing_reader_v1.ts';
import {composeCustomerScienceReadersV1} from '../src/domain/decision/manager_customer_science_composition_v1.ts';
import {registerManagerPilotModuleV1} from '../src/modules/product/registerManagerPilotModuleV1.ts';
import {issuer,hash,customerWorkspaceProfile,customerWorkspaceDirectory,customerWorkspaceLiveRoute,customerHistoricalProductionAllowed} from '../../../scripts/product/e2e01/contract.mjs';
import {nativeScienceJourneyFixture} from './manager_native_science_journey_fixture.mjs';
import {reviewedSowingFarmSourcesFixture} from './reviewed_sowing_farm_sources_fixture.mjs';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
const dynamicRecovery=process.env.GEOX_TEST_DYNAMIC_CROP_RECOVERY==='1',economicsReference=process.env.GEOX_TEST_EXPLICIT_ECONOMICS_REFERENCE==='1';
const continuous=process.env.GEOX_TEST_SCIENCE_TO_ANNUAL==='1',qualifiedPdfPath=process.env.GEOX_TEST_ADR_QUALIFIED_PDF_SOURCE,qualifiedNativeMode=process.env.GEOX_TEST_ADR_QUALIFIED_PDF_NATIVE_RUNTIME==='1';
const sowingWindowChange=process.env.GEOX_TEST_SOWING_WINDOW_CHANGE==='1';
const autonomousReferenceLoop=process.env.GEOX_TEST_AUTONOMOUS_REFERENCE_LOOP==='1';
const autonomousVirtualExecution=process.env.GEOX_TEST_AUTONOMOUS_VIRTUAL_EXECUTION==='1';
const autonomousRuntimeDriver=process.env.GEOX_TEST_AUTONOMOUS_RUNTIME_DRIVER==='1';
const autonomousNativeReader=process.env.GEOX_TEST_AUTONOMOUS_NATIVE_READER==='1';
const autonomousNativeProcess=process.env.GEOX_TEST_AUTONOMOUS_NATIVE_PROCESS==='1';
const autonomousProductTrial=process.env.GEOX_TEST_AUTONOMOUS_PRODUCT_TRIAL==='1';
const productActivation=process.env.GEOX_TEST_PRODUCT_TRIAL_ACTIVATION==='1';
const harvestActivation=process.env.GEOX_TEST_PRODUCT_TRIAL_HARVEST==='1';
const sameSeasonActivation=process.env.GEOX_TEST_PRODUCT_TRIAL_SAME_SEASON==='1';
const statusReadbackFastProbe=process.env.GEOX_TEST_STATUS_READBACK_FAST_PROBE==='1';
if(statusReadbackFastProbe&&!sameSeasonActivation)throw Error('Status readback probe requires the existing isolated same-season manager fixture');
const crossHostRevoke=process.env.GEOX_TEST_PRODUCT_TRIAL_CROSS_HOST_REVOKE==='1';if(crossHostRevoke&&!sameSeasonActivation)throw Error('Cross-host revoke requires same-season activation');
const preseasonActivation=process.env.GEOX_TEST_PRODUCT_TRIAL_PRESEASON==='1'||sameSeasonActivation;
if(harvestActivation&&(productActivation||preseasonActivation||autonomousReferenceLoop||continuous||qualifiedPdfPath||dynamicRecovery||economicsReference))throw Error('Harvest observation requires independent normal manager trial');
if(preseasonActivation&&(productActivation||autonomousReferenceLoop||continuous||qualifiedPdfPath||dynamicRecovery||economicsReference))throw Error('Preseason activation requires independent normal manager trial');
if(productActivation&&(autonomousReferenceLoop||continuous||qualifiedPdfPath||dynamicRecovery||economicsReference))throw Error('Product activation requires independent isolated normal manager');
if(autonomousProductTrial&&(!autonomousNativeReader||!autonomousRuntimeDriver||!autonomousVirtualExecution||!autonomousReferenceLoop||autonomousNativeProcess))throw Error('Product trial requires isolated browser-independent virtual runtime');
if(autonomousNativeProcess&&!autonomousNativeReader)throw Error('Independent process requires native reader mode');
if(autonomousNativeReader&&!autonomousRuntimeDriver)throw Error('Native reader requires the isolated runtime driver');
if(autonomousRuntimeDriver&&!autonomousVirtualExecution)throw Error('Autonomous runtime driver requires virtual scenario');
if(autonomousVirtualExecution&&!autonomousReferenceLoop)throw Error('Virtual execution follows isolated autonomous reference loop only');
if(autonomousReferenceLoop&&(continuous||qualifiedPdfPath||dynamicRecovery||economicsReference))throw Error('Autonomous reference loop uses isolated native source fixture');
if(sowingWindowChange&&!continuous)throw Error('Requires isolated continuous plan fixture');
const dist=resolve('apps/web/.local-manager-r2-decide/dist');
const output=resolve(process.env.GEOX_TEST_FARM_OUTPUT??'/tmp/geox-nutrient-native-browser');
// Original fixture authored for the test; no third-party PDF is checked into source.
function makeSowingPreviewPdf(){
 const stream='BT /F1 14 Tf 50 740 Td (Planting depth of 2 to 5 cm.) Tj 0 -24 Td (Plant population ranges from 53,000 to 66,000 plants/ha.) Tj ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  '<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'\nendstream'];
 let pdf='%PDF-1.4\n';const offsets=[];
 for(const [i,item] of objects.entries()){
  offsets.push(Buffer.byteLength(pdf));pdf+=(i+1)+' 0 obj\n'+item+'\nendobj\n';
 }
 const xref=Buffer.byteLength(pdf);
 pdf+='xref\n0 6\n0000000000 65535 f \n'+offsets.map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+
  'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return {name:'TEST_ONLY-maize-preview.pdf',mimeType:'application/pdf',buffer:Buffer.from(pdf)};
}
test(statusReadbackFastProbe?'R2 existing operating status readback: one in-flight request during visibility changes':economicsReference?'R2 explicit historical comparison source and declared economics readout':dynamicRecovery?'R2 non-maize planned-season exact draft recovery':qualifiedPdfPath?'R2 same original plan: reviewed PDF science, original basis and work replay':continuous?'R2 same original plan: science, receipt and annual accounting':'R2 same original plan: actual browser recomputes scientific N and native-pair irrigation references',{skip:!pg&&'requires isolated PGlite'},async t=>{
 await mkdir(output,{recursive:true});
 const {PGlite}=await import(pathToFileURL(pg).href),db=new PGlite(autonomousNativeProcess?join(output,'TEST_ONLY-native-process-db'):undefined),app=Fastify();
 const intervention=createManagerBusinessInterventionLedgerV1({scenario:sameSeasonActivation?'TEST_ONLY_SAME_SEASON_BROWSER':productActivation?'TEST_ONLY_MIDSEASON_BROWSER':preseasonActivation?'TEST_ONLY_PRESEASON_BROWSER':harvestActivation?'TEST_ONLY_HARVEST_BROWSER':'TEST_ONLY_SAME_PLAN_BROWSER'});
 const chromium=(await import('@playwright/test')).chromium,expect=(await import('@playwright/test')).expect;
 let browser,autonomousCleanup,parentResourcesClosed=false;
 t.after(async()=>{await autonomousCleanup?.();if(!parentResourcesClosed){await browser?.close();await app.close();await db.close();}});
 await db.exec(`
 CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.twin_fact_visibility_epoch_v1(visibility_epoch_id text PRIMARY KEY,status text);
 INSERT INTO public.twin_fact_visibility_epoch_v1 VALUES('visibility-epoch-testing','ACTIVE');
 CREATE TABLE public.twin_fact_visibility_index_v1(fact_id text PRIMARY KEY,visibility_epoch_id text,visibility_anchor_xid8 xid8);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,area_ha numeric,area_m2 numeric,geojson_json jsonb,
 status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint,
 PRIMARY KEY(tenant_id,field_id,season_id));`);
 if(economicsReference)await db.exec(`
 CREATE SCHEMA geox_manager_v1;
 CREATE TABLE geox_manager_v1.field_crop_review_p3_v1 (
 tenant_id text NOT NULL,project_id text NOT NULL,group_id text NOT NULL,field_id text NOT NULL,
 review_id text NOT NULL,actor_id text NOT NULL, intent_sha256 text NOT NULL,
 basis jsonb NOT NULL,result jsonb NOT NULL,result_sha256 text NOT NULL,created_at timestamptz NOT NULL,
 PRIMARY KEY(tenant_id,project_id,group_id,field_id,review_id),
 FOREIGN KEY(tenant_id,field_id) REFERENCES public.field_index_v1(tenant_id,field_id));`);
 if(continuous)await db.exec(`
 CREATE TABLE public.operation_plan_index_v1(tenant_id text,project_id text,group_id text,field_id text,operation_plan_id text,status text,season_id text,program_id text,act_task_id text,receipt_fact_id text,source_fact_id text,updated_ts bigint);
 CREATE TABLE public.dispatch_queue_v1(tenant_id text,project_id text,group_id text,act_task_id text,queue_id text,command_id text,task_fact_id text,outbox_fact_id text,publish_fact_id text,ack_fact_id text,receipt_fact_id text,state text,dispatch_started bool,lease_until_ts bigint);
 `);
 intervention.recordEnvironmentPrerequisite('ISOLATED_DATABASE_SCHEMA_PREPARED');
 // Only the disposable SQL fixture clock is advanced at the end of the test.
 let closedClock=null;
 const query=async(sql,values)=>{const r=closedClock&&sql==='SELECT clock_timestamp() AS now'
   ?await db.query('SELECT $1::timestamptz AS now',[closedClock]):await db.query(sql,values);
   return {...r,rowCount:r.rows.length||r.affectedRows||0};};

 // PGlite uses one connection; serialize pooled transaction leases.
 let queue=Promise.resolve();
 const pool={query,connect:async()=>{const prior=queue;let release;queue=new Promise(ok=>{release=ok});await prior;return {query,release};}};
 const subject=productActivation?'cccccccc-cccc-cccc-cccc-cccccccccccc':'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',expires=new Date(Date.now()+(continuous?30*86400000:preseasonActivation?7200000:3600000)).toISOString();
 const owner={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',
  subject,farm_name:'TEST_ONLY 同季审计',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'whole-season-fixture',expires_at:expires,
  field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','CREATE_PLANNED_SEASON','READ_FIELD_WORK_RECORD','WRITE_FIELD_WORK_RECORD',
   'READ_DECISION_BASIS','CAPTURE_DECISION_BASIS','READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS',...(economicsReference?['READ_CROP_REVIEW','REQUEST_CROP_REVIEW']:[]),...(!continuous?['READ_SHARED_RESOURCES','WRITE_SHARED_RESOURCES']:[]),...((qualifiedPdfPath||!continuous)?['UPDATE_FIELD']:[])]};
 const profile=customerWorkspaceProfile(owner,subject),A=profile.field_id;
 intervention.recordEnvironmentPrerequisite('INDEPENDENT_TEST_OWNER_POLICY_AND_IDENTITY_FIXTURE','COMPLETED',{real_customer_onboarding:false});
 // Exact independent ADR durable source for an explicitly opted-in isolated run.
 // No external PDF in repo; normal CI still proves preview without intake.
 let pdfNative=null,pdfBinding=null,pdfAdmitted=false,pdfIntakeActive=true,pdfReadActive=false,pdfDraftActive=true,pdfComposition;
 const nativePath=process.env.GEOX_TEST_ADR_NATIVE_PDF_SOURCE,pdfDynamic=process.env.GEOX_TEST_ADR_DYNAMIC_PDF==='1';
 if(nativePath&&!continuous){
  const expected='1e9cdbdb4cdf66f497d7ff8e2777331abda3e26e';
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:nativePath,encoding:'utf8'}).trim(),expected);
  assert.equal(execFileSync('git',['status','--porcelain','--untracked-files=no'],{cwd:nativePath,encoding:'utf8'}).trim(),'');
  const {createDurableCustomerPdfFixtureV1}=await import(pathToFileURL(join(nativePath,'acceptance/source-materialization/customer-private-pdf-durable.fixture.mjs')).href);
  const actualPath=process.env.GEOX_TEST_ACIAR_MAIZE_PDF;
  const original=actualPath?await readFile(actualPath):makeSowingPreviewPdf().buffer;
  const expectedHash=hash(original);if(actualPath)assert.equal(expectedHash,'5e9e64e89b304bd2a6311f148172352652870e1d860febcbf8b656606f1ee512');
  const slotId='isolated-guarded-pdf-slot',actor={type:'USER',principalId:subject,organizationId:profile.organizationRef.id,tenantId:profile.scope.tenant_id};
  if(pdfDynamic){const {createDynamicPdfCustomerFixtureV1}=await import(pathToFileURL(join(nativePath,'acceptance/source-materialization/customer-private-pdf-dynamic-customer.fixture.mjs')).href);pdfNative=createDynamicPdfCustomerFixtureV1({original,real:!!actualPath,actor,reviewerActor:{...actor,principalId:'fixture-independent-adr-reviewer'},fieldId:A,targetCountry:'NL'});}else pdfNative=createDurableCustomerPdfFixtureV1({original,real:!!actualPath,actor,slotId,fieldId:A,targetCountry:'NL'});
  t.after(()=>pdfNative.close());
  const localOptIn={r2DecisionWorkbench:'TEST_ONLY',customerWorkspace:'TEST_ONLY',writeAdmitted:true,subject,r2CustomerAdrSourceGateway:{mode:'TEST_ONLY',field_id:A,route_approval_ref:'isolated-pdf-route',valid_until:expires,slots:[],...(pdfDynamic?{pdf_registration_sources:[{selectionId:pdfNative.sourceSelection,display_name:pdfNative.displayName}]}:{pdf_slots:[{slotId,expected_sha256:expectedHash}],pdf_draft_enabled:true})}};
  const readBinding=()=>customerAdrLocalGatewayBinding(localOptIn,profile,owner,Date.now);
  pdfBinding=readBinding();pdfAdmitted=true;
  pdfComposition=composeCustomerAdrLocalAdmission({binding:pdfBinding,profile,readCurrentBinding:readBinding,
    backend:createCustomerAdrGuardedBackendV1({resolveGrant:async({assertion:a,action})=>{
      if(!pdfAdmitted||a.subject!==subject||!(action===(pdfDynamic?'REGISTER_PDF_ORIGINAL':'INTAKE_PDF_ORIGINAL')&&pdfIntakeActive||action==='READ_PDF_ORIGINAL'&&pdfReadActive||action==='DRAFT_PDF_CLAIMS'&&pdfDraftActive))return null;
      const checked_at=new Date().toISOString();
      return {status:'ACTIVE',issuer,subject,canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef,
       mapping_version:a.mapping_version,source_ref:{issuer,id:'isolated-explicit-pdf-operation-'+action,version:'1'},organization_id:actor.organizationId,tenant_id:actor.tenantId,checked_at,valid_until:new Date(Math.min(Date.parse(expires),Date.parse(checked_at)+15000)).toISOString(),action};
    },originalPort:{intakeOriginal(){throw Error('WRONG_TEXT_PORT');},readbackOriginal(){throw Error('WRONG_TEXT_PORT');}},...(pdfDynamic?{pdfRegistrationPort:pdfNative.registrationPort,pdfDynamicReadback:pdfNative.dynamicReadback,pdfDynamicDraftPort:pdfNative.draftPort}:{pdfOriginalPort:pdfNative.guardedPort,pdfDraftPort:pdfNative.draftPort})})});
 }

 const d=customerWorkspaceDirectory(()=>owner,profile,async f=>(await query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',
  [profile.scope.tenant_id,profile.scope.project_id,profile.scope.group_id,f])).rows.length===1,()=>Date.now());
 let token=null,caseInput=null,caseAllowed=true,productTrialRead=null;
 const fscope={...profile.scope,field_id:A};
 const hasSession=req=>!!token&&req.headers.cookie?.split('; ').includes('geox_whole_test='+token);
 // This isolated host maps every admitted manager session to the same
 // existing provider-neutral subject/profile, not to a guessed client ID.
 intervention.installServerObserver(app,{isManagerRequest:hasSession,resolveManagerSubjectScope:req=>hasSession(req)?{issuer,subject,tenant_id:profile.scope.tenant_id,project_id:profile.scope.project_id,group_id:profile.scope.group_id}:null});
 app.addHook('onRequest',async(req,reply)=>{
  if(!req.raw.url.startsWith('/api/v1/'))return;
  if(!hasSession(req))return reply.code(401).send({ok:false});
  if(req.method!=='GET'&&req.headers['x-fdw-csrf']!==token)return reply.code(403).send({ok:false});
  if(!customerWorkspaceLiveRoute(req.method,req.raw.url,profile,()=>owner)&&!customerAdrSourceGatewayRoute(req.method,req.raw.url,pdfBinding,Date.now))return reply.code(403).send({ok:false,error:'ROUTE_DENIED'});
  req.headers.authorization='Bearer '+token;
 });
 app.get('/api/session',(req,r)=>hasSession(req)?{authenticated:true,csrf:token}:r.code(401).send({authenticated:false}));
 app.get('/auth/login',(_req,r)=>{token=randomUUID();return r.header('set-cookie','geox_whole_test='+token+'; Path=/; HttpOnly; SameSite=Strict').redirect('/manager/decisions');});
 app.post('/auth/logout',(req,r)=>{if(!hasSession(req)||req.headers['x-fdw-csrf']!==token)return r.code(403).send();token=null;return r.header('set-cookie','geox_whole_test=; Path=/; Max-Age=0; HttpOnly').send({ok:true});});
 app.get('/manager/decisions',async(_q,r)=>r.type('text/html').send(await readFile(join(dist,'index.html'))));
 app.get('/manager-assets/assets/:name',async(req,r)=>{const f=req.params.name;if(!/^[a-zA-Z0-9_.-]+$/.test(f))return r.code(404).send();return r.type(f.endsWith('.js')?'application/javascript':'text/css').send(await readFile(join(dist,'assets',f)));});
 const dateAt=offset=>new Date(Date.now()+offset*86400000).toISOString().slice(0,10);
 let generation=0;
 const timingSnapshots=new Map();
 // Scoped synthetic provider records, never provider IO. CAPTURE retains exact
 // inputs; subsequent CURRENT reads change only the condition, not density/depth.
 const timingReader=async(a,program,_evidence,_trace,mode,selected)=>{
  const key=rows=>JSON.stringify(rows.map(x=>[x.role,x.ref,x.sha256]));
  if(a.field_id!==A||program.payload.field_id!==A)return null;
  if(mode==='REPLAY')return selected?timingSnapshots.get(key(selected))??null:null;
  const n=generation||1,scope={...profile.scope,field_id:A},season_id=program.payload.season_id;
  const item=(fact_id,more)=>{const v={scope,season_id,fact_id,issued_at:program.occurred_at,...more};return {...v,content_sha256:digest(v)};};
  const site=item('time-site-'+season_id,{region:'NL',reference_applicability:'REFERENCE_DOMAIN_MATCHED',season_start_date:dateAt(-1),season_end_date:dateAt(12),texture:'HEAVY_CLAY_LOAM'});
  const when=dateAt(n===3?2:1),condition=item('time-forecast-'+season_id+'-'+n,{evidence_kind:'FIELD_FORECAST',start:when+'T08:00:00.000Z',end:when+'T09:00:00.000Z',valid_until:when+'T12:00:00.000Z',depth_cm:3.5,soil_temperature_c:13,previous_soil_temperature_c:12,seedbed_fine:true,trafficable:true,moist_seed_zone:true,no_frost_risk:true,no_rain_access_risk:n!==2});
  const selection=[{role:'sowing.site',ref:site.fact_id,sha256:site.content_sha256},{role:'sowing.conditions.0',ref:condition.fact_id,sha256:condition.content_sha256}];
  const resolved={inputs:{sowing:{site,conditions:[condition]}},selection,assertCurrent(){}};
  if(mode==='CAPTURE')timingSnapshots.set(key(selection),resolved);
  return resolved;
 };
 const sowing=sowingWindowChange?timingReader:continuous?reviewedSowingFarmSourcesFixture({fields:[A],fieldScope:profile.scope,generation:()=>generation||1,
  seasonPeriod:()=>({start:dateAt(-1),end:dateAt(12)})}).readProductionScienceInputs:undefined;
 const native=nativeScienceJourneyFixture({A,profile,subject,expires,query,sowing,includePK:true});
 const {day}=native;
 intervention.recordEnvironmentPrerequisite('TEST_ONLY_NATIVE_SCIENCE_AND_SIMULATED_WORLD_ADAPTER_PREPARED','COMPLETED',{real_sources:false,real_equipment:false});
 const activation=sameSeasonActivation?createSameSeasonProductActivationFixture({pool,db,query,profile,A,owner,subject,native}):harvestActivation?createHarvestProductActivationFixture({pool,db,query,profile,A,owner,subject}):productActivation?createProductActivationFixture({pool,db,query,native,profile,A,owner,subject,output}):preseasonActivation?createPreseasonProductActivationFixture({pool,db,query,profile,A,owner,subject}):null;
 let qualifiedFixture=null,qualifiedFields=null,qualifiedPlan=null,qualifiedBoundary=null,qualifiedNative=null;
 const reviewedPdfReader=qualifiedPdfPath?createManagerReviewedSowingReaderV1({testOnly:true,assertFieldAuthority(a,field){auth.assertCurrent(a,field,a.action);},resolveVerified(key){
  const {authority:a,program}=key;
  if(qualifiedNative)return qualifiedNative.resolveVerifiedReviewedSowing(key);
  if(qualifiedNativeMode&&!qualifiedFixture&&key.mode!=='REPLAY')return {status:'NO_REVIEWED_SOURCE_SELECTED',organization_id:profile.organizationRef.id,tenant_id:a.tenant_id,actor_id:a.actor_id,credential_ref:a.credential_ref,field_grant_ref:a.grant_source_ref.id,program_fact_id:program.fact_id};
  if(!qualifiedFixture||a.field_id!==A||program.fact_id!==qualifiedPlan?.fact_id)return null;
  try{return {usage:'CUSTOMER_INTERNAL_TEST_ONLY_SOWING_REFERENCE',organization_id:profile.organizationRef.id,tenant_id:a.tenant_id,actor_id:a.actor_id,credential_ref:a.credential_ref,field_grant_ref:a.grant_source_ref.id,boundary_sha256:qualifiedBoundary,projection:qualifiedFixture.project({fields:qualifiedFields})};}catch{return null;}
 }}):undefined;
 const explicitEconomicsContext={resolveDisplay:async()=>null,publicStationHistory:{scope:fscope,archive:{source:'KNMI_RETAINED_DAILY_STATION_HISTORY',source_url:'https://example.invalid/isolated-station',source_artifact_id:'TEST_ONLY-station-reference',geometry_sha256:sha256(JSON.stringify({type:'Polygon',coordinates:[[[4,51],[4.01,51],[4.01,51.01],[4,51.01],[4,51]]]})),scientific_qualification:'NOT_ESTABLISHED',spatial_transfer:'STATION_TO_FIELD_TRANSFER_NOT_ESTABLISHED',future_weather_prediction:false,action_authority:false,stations:[]}}};
 const auth=registerManagerPilotModuleV1(app,pool,{clock:()=>Date.now(),issuer,canonicalTenantRef:profile.tenantRef,customerWorkspaceName:owner.farm_name,r2DecisionWorkbench:'TEST_ONLY',r2PassiveFieldWork:'TEST_ONLY',
  ...(activation?{r2AutonomousProductTrial:activation.composition,r2ActiveSeasonIntakeAllowed:a=>a.field_id===A&&a.actor_id==='fdw_'+subject}:{}),
  ...(autonomousProductTrial?{r2IsolatedAutonomousModelStatus:{mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',async read(req){return productTrialRead?productTrialRead(req):null;}}}:{}),
  identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(x){assert.equal(x,token);return x;},
   authorize(x){assert.equal(x,token);return {issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef,
    membership_status:'ACTIVE',mapping_version:'fdw-local-mapping-v1',credential_ref:hash(x),valid_until:expires};},authorizeResource(){return {};},invalidate(){}},
  ...d,...(pdfComposition?{customerAdrSources:pdfComposition}:{}),...(economicsReference?{r2RecordedContext:explicitEconomicsContext}:{}),...(continuous?{r2RecordedContext:{
  async resolveDisplay(a,kind){return caseInput&&caseAllowed&&kind==='plans'?{scope:fscope,actor_id:a.actor_id,credential_ref:a.credential_ref,kind,
    approval_ref:'isolated-continuous-execution-display',valid_until:new Date(Date.now()+15000).toISOString()}:null;},
  async resolveExecutionCase(x){assert.equal(x.credential,token);return caseAllowed&&x.plan_ref==='fixture-operation'&&x.task_ref==='fixture-task'?structuredClone(caseInput):null;}
 }}:{}),r2BasisSources:{...(dynamicRecovery?{w3ReferenceEnabled:a=>a.field_id===A&&a.tenant_id===profile.scope.tenant_id&&a.project_id===profile.scope.project_id&&a.group_id===profile.scope.group_id}:{}),historicalProductionAllowed:(a,season)=>continuous&&customerHistoricalProductionAllowed(owner,a,season,subject),...native.sources,...(reviewedPdfReader?{readProductionScienceInputs:composeCustomerScienceReadersV1(async()=>null,reviewedPdfReader)}:{})}});
 const address=await app.listen({host:'127.0.0.1',port:0});
 browser=await chromium.launch({executablePath:process.env.GEOX_TEST_CHROMIUM??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:1440,height:1000}});ctx.setDefaultTimeout(12000);
 if(productActivation||preseasonActivation||harvestActivation)await ctx.route('**/*',r=>r.request().url().startsWith(address+'/')?r.continue():r.abort());else await ctx.route('https://tile.openstreetmap.org/**',r=>r.abort());
 const page=await ctx.newPage();
 page.on('response',r=>{if(r.status()>=500&&r.url().includes('/api'))void r.text().then(x=>console.log('HTTP',r.status(),r.url().split('/api/')[1],x.slice(0,190))).catch(()=>{});});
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
 await action('确认登记第一块田').click();await open('TEST_ONLY 田块 A');intervention.recordManagerInputAction('FIELD_REGISTRATION');
 const screen=name=>page.screenshot({path:join(output,name),fullPage:true});
 const planTab=()=>page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'生产季计划',exact:true}).click();
 const captureReviewedBasis=async(field,program,initial)=>{

  if(initial){
   await planTab();
   await page.getByLabel("已有经营计划").selectOption(program.payload.program_id);
   await action('核对实际生产资料').click();
   await action('种子资料').click();
   const form=rect('种子资料');
   await form.getByRole('button',{name:'录入资料',exact:true}).click();
   await form.getByLabel('品种正式名称').fill(qualifiedPdfPath?'AUTHORED-TEST-VARIETY':'TEST_ONLY_CULTIVAR');
   await form.getByLabel('供应商').fill('TEST_ONLY seed supplier');
   await form.getByLabel('种子批次').fill('GEOX-TEST-SEEDS');
   await form.getByLabel('标签版本').fill('1');
   if(sowingWindowChange){await form.getByLabel('熟期体系').fill('FAO');await form.getByLabel('熟期值').fill('220');}
   await form.getByLabel('资料来源或凭证名称').fill('test-pack-label');
   await form.getByLabel('资料日期').fill(new Date().toISOString().slice(0,10));
   await form.locator('input[type=file]').setInputFiles({name:'test-label.txt',mimeType:'text/plain',buffer:Buffer.from('TEST_ONLY retained supplier label')});
   await expect(form.getByText('test-label.txt',{exact:true})).toBeVisible();
   const saved=apiResponse('POST','/'+program.payload.season_id+'/production-inputs');
   await form.getByRole('button',{name:'保存资料',exact:true}).click();await saved;
   await expect(form.getByText('已保存并回读确认')).toBeVisible();
   await action('返回当前生产计划').click();
  }

  const generation=rect('自动生成生产候选方案');
  const [ack]=await Promise.all([apiResponse('POST','/'+field+'/decision-bases'),
    generation.getByRole('button',{name:/^(生成|更新)候选生产方案$/}).click({timeout:6000})]).catch(async error=>{
      console.log('SCIENCE_BROWSER_DEBUG',await page.locator('body').innerText());throw error;
    });
  const body=await ack.json();assert.equal(body.item.basis.program_fact_id,program.fact_id);
  return body.item;
 };

 if(qualifiedPdfPath||!continuous){
  // Use the ordinary authorized field endpoint, not a fabricated geometry read.
  // A planned-season next-action regression needs a genuinely saved boundary.
  const geometry={type:'Polygon',coordinates:[[[4,51],[4.01,51],[4.01,51.01],[4,51.01],[4,51]]]};
  const saved=await intervention.withTrigger('TEST_DRIVER_DIRECT_MANAGER_API',()=>page.evaluate(async({field,geometry})=>{const session=await (await fetch('/api/session')).json();const path='/api/v1/manager/fields/'+field;const before=await (await fetch(path+'/geometry')).json();const r=await fetch(path,{method:'PUT',headers:{'content-type':'application/json','x-fdw-csrf':session.csrf},body:JSON.stringify({polygon_geojson:geometry,expected_updated_ts_ms:before.field_updated_ts_ms})});return {status:r.status,geometry:await (await fetch(path+'/geometry')).json()};},{field:A,geometry}));
  assert.equal(saved.status,200);assert.deepEqual(saved.geometry.geometry,geometry);intervention.recordManagerInputAction('FIELD_BOUNDARY_SAVE',{channel:'TEST_DRIVER_DIRECT_MANAGER_API'});qualifiedBoundary=digest({geometry,updated_ts_ms:String(saved.geometry.geometry_updated_ts_ms)});
 }
 if(economicsReference){
  const input=value=>({value,source_ref:'TEST_ONLY declared economics',source_date:day(0)});
  const request={review_id:'test-economics-example',crop_codes:['CORN','SOYBEAN'],target_start_date:day(1),target_end_date:day(150),documents:[],economics:{currency:'EUR',candidates:[
   {crop_code:'CORN',product_basis:'MARKETABLE_PRODUCT_MASS',marketable_yield_t_per_ha:input(40),sale_price_per_t:input(45),variable_cost_per_ha:input(1250)},
   {crop_code:'SOYBEAN',product_basis:'MARKETABLE_PRODUCT_MASS',marketable_yield_t_per_ha:input(3),sale_price_per_t:input(480),variable_cost_per_ha:null}
  ]}};
  const ack=await page.evaluate(async({field,request})=>{const session=await (await fetch('/api/session')).json();const r=await fetch('/api/v1/manager/fields/'+field+'/crop-reviews',{method:'POST',headers:{'content-type':'application/json','x-fdw-csrf':session.csrf},body:JSON.stringify(request)});return {status:r.status,body:await r.json()};},{field:A,request});
  assert.equal(ack.status,200,JSON.stringify(ack));assert.equal(ack.body.result.economics.candidates[1].variable_cost_per_ha,null);
  const count=async()=> (await query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n;
  const before=await count();
  const enterCompare=async()=>{await page.goto(address+'/manager/decisions');await open('TEST_ONLY 田块 A');await tab('作物方案比较');await expect(page.getByText('550 EUR/ha',{exact:true})).toBeVisible();};
  await enterCompare();await expect(page.getByText(/27\.78 t\/ha 销量；31\.25 EUR\/t 售价/)).toBeVisible();
  await expect(page.getByText(/外部历史部分成本：522 EUR\/ha/)).toHaveCount(0);
  explicitEconomicsContext.historicalCropComparisonExample={scope:fscope,example_id:'FR_OISE_2010_2014_NL_HISTORICAL_CROP_COMPARISON_V1'};
  await enterCompare();await expect(page.getByText(/外部历史部分成本：522 EUR\/ha/)).toBeVisible();
  const corn=page.locator('article.r2Candidate').filter({has:page.getByRole('heading',{name:'玉米',exact:true})});
  await corn.getByText('来源与限制',{exact:true}).click();await expect(corn.getByText(/覆盖表4部分成本所需销量约 2\.38–3\.23 t\/ha/)).toBeVisible();
  delete explicitEconomicsContext.historicalCropComparisonExample;
  await enterCompare();await expect(page.getByText(/外部历史部分成本：522 EUR\/ha/)).toHaveCount(0);
  assert.equal(await count(),before);
  console.log('PASS_EXPLICIT_HISTORICAL_EXAMPLE_NO_FIELD_ID_BRANCH_DECLARED_ECONOMICS_READOUT_TEST_ONLY');
  return;
 }
 await planTab();
 await action((productActivation||harvestActivation)?'登记在产作物季':dynamicRecovery?'已确定玉米 · 新建计划季':'已确定籽粒玉米 · 新建计划季').click();
 if(dynamicRecovery){
  await page.getByLabel('计划作物',{exact:true}).selectOption('WHEAT');
  await page.getByLabel('计划名称').fill('TEST_ONLY 小麦恢复');
  await page.getByLabel('计划开始日期').fill(day(1));
  await page.getByLabel('计划结束日期').fill(day(150));
  const count=async()=> (await query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n;
  const before=await count(),url=address+'/api/v1/manager/fields/'+A+'/programs';
  let intent;
  const interrupted=async route=>{if(route.request().method()!=='POST')return route.continue();intent=route.request().postDataJSON();return route.fulfill({status:401,json:{ok:false,error:'SESSION_REQUIRED'}});};
  await page.route(url,interrupted);await action('保存种植方案').click();
  await page.getByRole('link',{name:'经理登录'}).waitFor();
  assert.equal(intent.crop_code,'WHEAT');assert.equal(await count(),before);
  await page.unroute(url,interrupted);await page.goto(address+'/manager/decisions');
  await open('TEST_ONLY 田块 A');
  await action('恢复上次草案').click();
  await expect(page.getByLabel('计划作物',{exact:true})).toHaveValue('WHEAT');
  await expect(page.getByLabel('计划名称')).toHaveValue('TEST_ONLY 小麦恢复');
  assert.equal(await count(),before);
  const rr=apiResponse('POST','/'+A+'/programs');await action('保存种植方案').click();
  const res=await rr,second=res.request().postDataJSON(),saved=(await res.json()).item;
  assert.equal(second.request_id,intent.request_id);assert.equal(second.crop_code,'WHEAT');assert.equal(saved.payload.crop_code,'WHEAT');
  console.log('PASS_NON_MAIZE_PLAN_RECOVERY_EXACT_CROP_NO_AUTO_REPLAY_TEST_ONLY');
  return;
 }

 await page.getByLabel('计划名称').fill('TEST_ONLY 完整季同一玉米计划');
 if(productActivation||harvestActivation){
  await page.getByLabel('在产作物',{exact:true}).selectOption('CORN');
  await page.getByLabel('实际作物季开始日期',{exact:true}).fill(day(harvestActivation?-141:-81));
  await page.getByLabel('预计作物季结束日期',{exact:true}).fill(day(60));
  await page.getByLabel('实际播种日',{exact:true}).fill(day(harvestActivation?-140:-80));
  await action('暂不清楚').click();
 }else{
  await page.getByLabel('计划开始日期').fill(qualifiedPdfPath?'2041-04-01':day(-1));
  await page.getByLabel('计划结束日期').fill(qualifiedPdfPath?'2041-10-01':day(continuous?12:150));
 }
 if(productActivation||harvestActivation)await (await optionalPlanInput(page,'计划收获商品',{exact:true})).selectOption('GRAIN_MAIZE');
 await (await optionalPlanInput(page,'计划种植面积 ha')).fill('20');
 await (await optionalPlanInput(page,'目标产量 t/ha')).fill('10');
 await (await optionalPlanInput(page,'计划计量含水率 %',{exact:true})).fill('15');
 if(!productActivation&&!preseasonActivation&&!harvestActivation)await (await optionalPlanInput(page,'种子标签品种代码')).fill(qualifiedPdfPath?'AUTHORED-TEST-VARIETY':'TEST_ONLY_CULTIVAR');
 await page.getByText('作物目标与经营约束（可选）',{exact:true}).click();
 await page.getByLabel('每日灌溉上限 mm',{exact:true}).fill('85');
 const pa=apiResponse('POST','/'+A+'/programs');
 await action('保存种植方案').click();const p=(await (await pa).json()).item;intervention.recordManagerInputAction('PRODUCTION_PLAN_AND_SEASON_SAVE');
 if(productActivation){
  // B enters the actual existing crop season. The retained cultivar source
  // must match the ordinary manager-confirmed label, not a fixture default.
  await planTab();await page.getByLabel("已有经营计划").selectOption(p.payload.program_id);
  await action('核对实际生产资料').click();await action('种子资料').click();
  const seed=rect('种子资料');await seed.getByRole('button',{name:'录入资料',exact:true}).click();
  const seedPath='/api/v1/manager/fields/'+A+'/seasons/'+p.payload.season_id+'/production-inputs';
  const preview=page.waitForResponse(r=>new URL(r.url()).pathname===seedPath&&r.request().method()==='POST'&&r.request().postDataJSON()?.mode==='PREVIEW_SEED_LABEL');
  await seed.getByRole('region',{name:'扫描种子标签'}).locator('input[type=file]').setInputFiles(resolve('apps/server/test/fixtures/TEST_ONLY-MAIZE-FAO-PHONE.jpg'));
  const labelResponse=await preview;assert.equal(labelResponse.status(),200);intervention.recordManagerInputAction('SEED_PHOTO_INPUT');const label=(await labelResponse.json()).item;assert.equal(label.crop_hint,'MAIZE');
  const saved=page.waitForResponse(r=>new URL(r.url()).pathname===seedPath&&r.request().method()==='POST'&&!r.request().postDataJSON()?.mode);
  await seed.getByRole('button',{name:'保存资料',exact:true}).click();assert((await saved).ok());await expect(seed.getByText('已保存并回读确认')).toBeVisible();intervention.recordManagerInputAction('SEED_CONFIRMATION');
  await action('返回当前生产计划').click();
 }
 if(harvestActivation){
  await activation.setup(p);intervention.recordEnvironmentPrerequisite('INDEPENDENT_SCENARIO_AND_DEVICE_ADMISSION_FOR_SAVED_PLAN','COMPLETED',{test_fixture_requires_plan_specific_setup:true});await tab('方案概览');
  const life=rect('自主试运行授权与状态');await expect(life.getByText('等待一次授权',{exact:true})).toBeVisible();
  await expect(life.getByText(/不授权收获设备/)).toBeVisible();
  const beforeActual=(await query("SELECT count(*)::int n FROM public.facts WHERE source='manager/season-operating/v1'")).rows[0].n;
  const path='/api/v1/manager/fields/'+A+'/programs/'+p.payload.program_id+'/autonomous-trial';
  const start=apiResponse('POST','/autonomous-trial');await life.getByRole('button',{name:'批准并开始自主试运行',exact:true}).click();
  const accepted=(await(await start).json()).item;assert.equal(accepted.state,'RUNNING');intervention.recordManagerInputAction('START_AUTHORIZATION');assert.equal(accepted.harvest_observation_limit,2);
  const logout=await app.inject({method:'POST',url:'/auth/logout',headers:{cookie:'geox_whole_test='+token,'x-fdw-csrf':token}});assert.equal(logout.statusCode,200);assert.equal(token,null);await browser.close();intervention.beginBackground({browser_closed:true,session_logged_out:true});
  const deadline=Date.now()+40000;
  while(Date.now()<deadline){const s=await activation.stats();if(s.receipts.length===2)break;await new Promise(r=>setTimeout(r,200));}
  const observed=await activation.stats();assert.equal(token,null);assert.equal(observed.receipts.length,2,JSON.stringify(observed));assert.equal(observed.operations,0);assert.deepEqual(observed.receipts.map(r=>r.simulated_grain_mass_kg),[50000,40000]);assert.equal(observed.receipts[0].modeled_revenue,null);assert.equal(observed.receipts[1].modeled_revenue.modeled_total,8000);assert(observed.receipts.every(r=>r.actual_harvest_kg===null&&r.actual_revenue===null&&!r.maturity_established&&!r.harvest_schedule_established&&!r.action_authority));
  intervention.endBackground();browser=await chromium.launch({executablePath:process.env.GEOX_TEST_CHROMIUM??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  const rc=await browser.newContext({viewport:{width:1440,height:1000}});await rc.route('**/*',r=>r.request().url().startsWith(address+'/')?r.continue():r.abort());
  const review=await rc.newPage();review.setDefaultTimeout(12000);await review.goto(address+'/manager/decisions');await review.getByRole('link',{name:'经理登录'}).click();await review.getByRole('region',{name:'田块目录',exact:true}).getByRole('button',{name:/TEST_ONLY 田块 A/}).click();
  const nav=review.getByRole('navigation',{name:'田块工作区导航'});await nav.getByRole('button',{name:'季内经营',exact:true}).click();
  const ops=review.getByRole('region',{name:'自主试运行经营结果',exact:true});const harvest=ops.getByRole('region',{name:'模拟收获观测'});await expect(harvest).toBeVisible();await expect(harvest.getByText(/价格未知/)).toBeVisible();await expect(harvest.getByText(/情景估算收入/)).toBeVisible();await review.screenshot({path:join(output,'TEST_ONLY-harvest-operating.png'),fullPage:false});
  await nav.getByRole('button',{name:'方案概览',exact:true}).click();const control=review.getByRole('region',{name:'自主试运行授权与状态',exact:true});await control.getByRole('button',{name:'撤回自主运行授权',exact:true}).click();await expect(control.getByText(/已停止/).first()).toBeVisible({timeout:8000});intervention.recordManagerInputAction('STOP_AUTHORIZATION');
  const final=await review.evaluate(async path=>{const r=await fetch(path);return (await r.json()).item;},path);assert.equal(final.harvest_results.length,2);assert.equal(final.state,'STOPPED');
  const restored=createManagerAutonomousProductTrialV1(pool,activation.composition);const reader=await auth.authorize(token,A,'READ_FIELD_PROGRAM'),recovered=await restored.read(reader,p);assert.deepEqual(recovered.harvest_results,final.harvest_results);await restored.close();
  assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE source='manager/season-operating/v1'")).rows[0].n,beforeActual);
  const terminal=await activation.stats();assert.equal(terminal.receipts.length,2);assert.equal(terminal.operations,0);const durable=(await query("SELECT count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,event}'='CONSENT'")).rows[0].n;const business=intervention.summarize({observed_business_scope:'SIMULATED_HARVEST_FEEDBACK_NOT_FULL_SEASON',durable_authorization_count:durable,business_stage_status:{observed:[{stage:'SIMULATED_HARVEST_FEEDBACK',receipts:terminal.receipts.length}],uncompleted:['WHOLE_SEASON_PRODUCTION_AND_ACTUAL_HARVEST_EXECUTION','ACTUAL_OPERATING_RESULTS','REAL_CUSTOMER_AND_ONBOARDING']}});assert.equal(business.summary.authorization_count_reconciled,true);assert.equal(business.summary.manager_actions_during_background,0);
  await writeFile(join(output,'TEST_ONLY-harvest-autonomous-observation.json'),JSON.stringify({status:'PASS_HARVEST_RAW_OBSERVATION_PRODUCT_TEST_ONLY',program_fact_id:p.fact_id,one_authorization:business.summary.user_start_authorizations===1,manager_actions_during_background:business.summary.manager_actions_during_background,business_intervention_ledger:business,background_browser_closed:business.summary.background_browser_closed,events:terminal.events,receipts:terminal.receipts,actual_harvest_schedule:false,actual_customer_acceptance:false,physical_execution:false,real_operating_fact_written:false,test_only:true,production_hold:true},null,2));console.log('PASS_HARVEST_RAW_OBSERVATION_PRODUCT_TEST_ONLY');return;
 }
 if(preseasonActivation){
  // Initial label acquired in the normal product photo route, one confirm;
  // no manual variety, maturity, inventory, soil, dose or stage fields.
  await planTab();
  await page.getByLabel("已有经营计划").selectOption(p.payload.program_id);
  await action('核对实际生产资料').click();await action('种子资料').click();
  const seed=rect('种子资料');await seed.getByRole('button',{name:'录入资料',exact:true}).click();
  const seedPath='/api/v1/manager/fields/'+A+'/seasons/'+p.payload.season_id+'/production-inputs';
  const preview=page.waitForResponse(r=>new URL(r.url()).pathname===seedPath&&r.request().method()==='POST'&&r.request().postDataJSON()?.mode==='PREVIEW_SEED_LABEL');
  await seed.getByRole('region',{name:'扫描种子标签'}).locator('input[type=file]').setInputFiles(resolve('apps/server/test/fixtures/TEST_ONLY-MAIZE-FAO-PHONE.jpg'));
  const labelResponse=await preview;assert.equal(labelResponse.status(),200);intervention.recordManagerInputAction('SEED_PHOTO_INPUT');const label=(await labelResponse.json()).item;
  assert.equal(label.crop_hint,'MAIZE');assert.equal(label.fields.maturity_system,'FAO');assert.equal(label.fields.maturity_value,'220');
  await expect(seed.getByLabel('熟期值')).toHaveValue('220');
  const saved=page.waitForResponse(r=>new URL(r.url()).pathname===seedPath&&r.request().method()==='POST'&&!r.request().postDataJSON()?.mode);
  await seed.getByRole('button',{name:'保存资料',exact:true}).click();assert((await saved).ok());await expect(seed.getByText('已保存并回读确认')).toBeVisible();intervention.recordManagerInputAction('SEED_CONFIRMATION');
  // The first read can precede independent scenario admission. The same
  // mounted normal product page must observe readiness without a reload,
  // selecting another plan or starting work on the manager's behalf.
  const beforeAdmission=apiResponse('GET','/autonomous-trial');
  await action('返回当前生产计划').click();
  const idleBefore=(await(await beforeAdmission).json()).item;
  assert.equal(idleBefore.state,'NOT_ADMITTED');
  assert.equal(idleBefore.eligible,false);
  const life=rect('自主试运行授权与状态');
  await expect(life).toHaveCount(0);
  await activation.setup(p);intervention.recordEnvironmentPrerequisite('INDEPENDENT_SCENARIO_AND_DEVICE_ADMISSION_FOR_SAVED_PLAN','COMPLETED',{test_fixture_requires_plan_specific_setup:true});
  await expect(life.getByText('等待一次授权',{exact:true})).toBeVisible({timeout:12000});
  if(statusReadbackFastProbe){
   let inFlightGets=0,hold=true;
   const firstGet=Promise.withResolvers(),releaseGet=Promise.withResolvers();
   const observeGet=async route=>{if(route.request().method()==='GET'&&hold){inFlightGets++;firstGet.resolve();await releaseGet.promise;}await route.continue();};
   await page.route('**/autonomous-trial',observeGet);
   try{
    await tab('季内经营');
    await Promise.race([firstGet.promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('NO_OPERATING_STATUS_GET')),5000))]);
    const observedBefore=inFlightGets;
    await page.evaluate(()=>{document.dispatchEvent(new Event('visibilitychange'));document.dispatchEvent(new Event('visibilitychange'));});
    await new Promise(r=>setTimeout(r,200));const observedAfter=inFlightGets;
    const loading=await page.getByRole('region',{name:'自主试运行经营结果',exact:true}).getByRole('status').count();
    console.log('OPERATING_STATUS_SAME_MOUNT_SLOW_GETS',JSON.stringify({observedBefore,observedAfter,visibleLoadingStatus:loading}));
    hold=false;releaseGet.resolve();
    assert.equal(observedAfter,observedBefore,'visibility refresh must join the current outstanding status GET');
    assert.equal(loading,1,'pending readback must visibly report reading, not look like zero results');
    const card=page.getByRole('region',{name:'自主试运行经营结果',exact:true});
    await expect(card.getByText('等待一次授权')).toBeVisible();
    // A truly hung GET is cancelled and recovered by the existing read-only
    // retry; manager must not refresh the page or repeat a consent.
    await page.unroute('**/autonomous-trial',observeGet);
    let attempts=0;
    const held=Promise.withResolvers(),retry=Promise.withResolvers(),free=Promise.withResolvers();
    const hang=async route=>{if(route.request().method()!=='GET')return route.continue();
      if(++attempts===1){held.resolve();await free.promise;await route.continue().catch(()=>{});}else{retry.resolve();await route.continue();}};
    await page.route('**/autonomous-trial',hang);
    try{
      const cancelled=page.waitForEvent('requestfailed',{predicate:r=>new URL(r.url()).pathname.endsWith('/autonomous-trial')&&r.method()==='GET',timeout:20000});
      await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
      await held.promise;await cancelled;free.resolve();
      await Promise.race([retry.promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('NO_AUTOMATIC_STATUS_RETRY_AFTER_TIMEOUT')),7000))]);
      await expect(card.getByText('等待一次授权')).toBeVisible();
      assert.equal(attempts,2,'one cancelled read and one automatic fresh retry');
      console.log('OPERATING_STATUS_TIMEOUT_RECOVERED',{attempts,no_manager_write:true});
    }finally{free.resolve();await page.unroute('**/autonomous-trial',hang);}
    // Fresh manager login: keep original GET responses for the work/map
    // and weather panels pending until the real catalogue is in the viewport.
    // The authorized reads then complete; the same physical point must still
    // belong to the catalogue button, not an updating sibling.
    const logout=await app.inject({method:'POST',url:'/auth/logout',headers:{cookie:'geox_whole_test='+token,'x-fdw-csrf':token}});
    assert.equal(logout.statusCode,200);assert.equal(token,null);await browser.close();
    browser=await chromium.launch({executablePath:process.env.GEOX_TEST_CHROMIUM??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
    const rc=await browser.newContext({viewport:{width:1440,height:1000}});
    await rc.route('**/*',r=>r.request().url().startsWith(address+'/')?r.continue():r.abort());
    const review=await rc.newPage();review.setDefaultTimeout(12000);
    const homeHeld=Promise.withResolvers(),homeRelease=Promise.withResolvers();
    const holdReads=async r=>{const path=new URL(r.request().url()).pathname;if(r.request().method()==='GET'&&(/\/programs$|\/geometry$/.test(path))){homeHeld.resolve();await homeRelease.promise;}await r.continue();};
    await review.route('**/api/v1/manager/**',holdReads);
    try{
      await review.goto(address+'/manager/decisions');await review.getByRole('link',{name:'经理登录'}).click();
      const choice=review.getByRole('region',{name:'田块目录',exact:true}).getByRole('button',{name:/TEST_ONLY 田块 A/});
      await expect(choice).toBeVisible();await homeHeld.promise;await choice.scrollIntoViewIfNeeded();
      const initial=await choice.boundingBox(),coords={x:initial.x+initial.width/2,y:initial.y+initial.height/2};
      const snapshot=()=>review.evaluate(({x,y})=>{
       const el=document.querySelector('[aria-label="田块目录"] .gxName'),top=document.elementFromPoint(x,y);
       return {y:el?.getBoundingClientRect().y,hit:!!el?.contains(top),workHeight:document.querySelector('.gxHomeWorkFirst')?.getBoundingClientRect().height,weatherHeight:document.querySelector('[aria-label="农场天气与待核对事项"]')?.getBoundingClientRect().height};
      },coords);
      const before=await snapshot();assert(before.hit);
      homeRelease.resolve();
      // Actual authorized source reads and React rendering may occur separately.
      await expect(review.getByRole('region',{name:'田块分布',exact:true}).getByText(/已登记原生边界/)).toBeVisible({timeout:12000});
      const samples=[];for(let i=0;i<15;i++){await new Promise(r=>setTimeout(r,100));samples.push(await snapshot());}
      console.log('CATALOG_RELOGIN_STABLE',JSON.stringify({before,samples}));
      assert(samples.every(s=>s.hit&&Math.abs(s.y-before.y)<2),'async home reads must not displace the field catalogue click target');
      await choice.click();await review.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'季内经营',exact:true}).click();
      await expect(review.getByRole('region',{name:'自主试运行经营结果',exact:true}).getByText('等待一次授权')).toBeVisible();
    }finally{homeRelease.resolve();await review.unroute('**/api/v1/manager/**',holdReads);}
    return;
   }finally{hold=false;releaseGet.resolve();await page.unroute('**/autonomous-trial',observeGet).catch(()=>{});}
  }
  await tab('方案概览');
  await expect(life.getByText('等待一次授权',{exact:true})).toBeVisible();
  if(!sameSeasonActivation)await expect(life.getByText(/本次不授权模拟灌溉/)).toBeVisible();
  if(sameSeasonActivation){
   // Actual user screenshot path: detailed production season must not bury
   // the same authorization; MCFT distinguishes simulated readings from real sources.
   await tab('生产季计划');await expect(life.getByRole('button',{name:'批准并开始自主试运行',exact:true})).toBeVisible();
   await tab('田块监测');await expect(rect('同田同季模拟监测').getByText(/尚未取得设备回执/)).toBeVisible();
   await action('自主运行概览').click();await expect(life.getByText('等待一次授权',{exact:true})).toBeVisible();
   const startButton=life.getByRole('button',{name:'批准并开始自主试运行',exact:true});
   await expect(startButton).toBeInViewport();
   await screen('TEST_ONLY-autonomous-primary-authorization.png');
  }

  const before=(await query("SELECT count(*)::int n FROM public.facts WHERE source LIKE 'manager/field-program/%'")).rows[0].n;
  const beforeActual=(await query("SELECT count(*)::int n FROM public.facts WHERE source='manager/season-operating/v1'")).rows[0].n;
  const path='/api/v1/manager/fields/'+A+'/programs/'+p.payload.program_id+'/autonomous-trial';
  const start=apiResponse('POST','/autonomous-trial');await life.getByRole('button',{name:'批准并开始自主试运行',exact:true}).click();
  const accepted=(await(await start).json()).item;assert.equal(accepted.state,'RUNNING');intervention.recordManagerInputAction('START_AUTHORIZATION');assert.equal(accepted.max_model_operations,sameSeasonActivation?2:0);assert.equal(accepted.work_limits.length,2);
  const logout=await app.inject({method:'POST',url:'/auth/logout',headers:{cookie:'geox_whole_test='+token,'x-fdw-csrf':token}});assert.equal(logout.statusCode,200);assert.equal(token,null);await browser.close();intervention.beginBackground({browser_closed:true,session_logged_out:true});
  if(sameSeasonActivation){
   const until=Date.now()+150000;
   while(Date.now()<until){const s=await activation.stats();if(s.receipts.length===2&&s.water.length===2&&s.harvest.length===2)break;await new Promise(r=>setTimeout(r,500));}
   const background=await activation.stats();assert.equal(token,null);assert.equal(background.preparedCount,1);assert.equal(background.receipts.length,2,JSON.stringify({outcomes:background.outcomes,history:background.history.slice(-4),calendar:background.calendar.length,science:background.science.slice(-2)}));assert.equal(background.water.length,2,JSON.stringify({outcomes:background.outcomes,history:background.history.slice(-3),calendar:background.calendar.length,science:background.science.slice(-2)}));assert.equal(background.harvest.length,2,JSON.stringify({outcomes:background.outcomes,history:background.history.slice(-3),calendar:background.calendar.length,science:background.science.slice(-2)}));
   assert.deepEqual(background.receipts.map(r=>r.prepared.kind),['BASE_FERTILIZATION','SOWING']);assert(background.thermal.some(r=>r.stage.resolved_biological_stage==='R5_DENT_OR_LATER_PRE_R6_MODEL_ESTIMATE'));assert(background.thermal.some(r=>r.stage.resolved_biological_stage==='R6_OR_LATER_MODEL_ESTIMATE'));assert(background.calendar.some(a=>a.kind==='SOWING_RECEIPT'));assert(background.calendar.every(a=>a.program_fact_id===p.fact_id&&a.actual_sowing_day===null));assert(background.harvest.every(r=>r.program_fact_id===p.fact_id&&r.actual_harvest_kg===null&&r.actual_revenue===null&&!r.harvest_schedule_established));assert(background.receipts.every(r=>r.prepared.program_fact_id===p.fact_id&&r.actual_cost===null&&!r.physical_execution));assert(background.water.every(r=>r.program_fact_id===p.fact_id&&r.cost.actual_cost===null&&r.authorization_window_end_ms<r.modeled_window_end_ms&&!r.actual_consumption));assert.equal(background.harvest[0].modeled_revenue,null);assert.equal(background.harvest[1].modeled_revenue.modeled_total,8000);assert(background.outcomes.some(o=>o.reason==='SIMULATED_WATER_SHORTFALL'));assert(background.outcomes.some(o=>o.reason==='N_TOP_RESOURCE_SHORTFALL'));assert.equal(background.nTopReviews.length,1,JSON.stringify(background.outcomes));assert.equal(background.reviewHolds.filter(h=>h.reason==='N_TOP_RESOURCE_SHORTFALL').length,1);assert.equal(background.reviewHolds.filter(h=>h.reason==='KERNEL_MOISTURE_REFERENCE_NOT_MET').length,1);assert.equal(background.nTopReviews[0].application_schedule_established,false);assert.equal(background.nTopReviews[0].action_authority,false);assert(background.outcomes.some(o=>o.reason==='KERNEL_MOISTURE_REFERENCE_NOT_MET'));assert.equal(background.harvestReviews.length,1,JSON.stringify(background.outcomes));assert.equal(background.harvestReviews[0].moisture_upper_bound_pct,34.3);assert.equal(background.harvestReviews[0].action_authority,false);
   for(const h of background.reviewHolds)intervention.recordException(h.reason,{provenance:'DURABLE_SCENARIO_REVIEW_HOLD',modeled_day:h.modeled_day});
   if(background.outcomes.some(o=>o.reason==='SIMULATED_WATER_SHORTFALL'))intervention.recordException('SIMULATED_WATER_SHORTFALL',{provenance:'OBSERVED_MODEL_OUTCOME'});
   intervention.endBackground();browser=await chromium.launch({executablePath:process.env.GEOX_TEST_CHROMIUM??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
   const rc=await browser.newContext({viewport:{width:1440,height:1000}});await rc.route('**/*',r=>r.request().url().startsWith(address+'/')?r.continue():r.abort());
   const review=await rc.newPage();review.setDefaultTimeout(12000);await review.goto(address+'/manager/decisions');await review.getByRole('link',{name:'经理登录'}).click();await review.getByRole('region',{name:'田块目录',exact:true}).getByRole('button',{name:/TEST_ONLY 田块 A/}).click();
   const nav=review.getByRole('navigation',{name:'田块工作区导航'});await nav.getByRole('button',{name:'季内经营',exact:true}).click();const ops=review.getByRole('region',{name:'自主试运行经营结果',exact:true});
   await expect(ops.getByRole('region',{name:'模拟播种营养经营结果'})).toBeVisible();await expect(ops.getByRole('region',{name:'模拟收获观测'})).toBeVisible();await expect(ops.getByText(/模拟农时/)).toBeVisible();await expect(ops.getByRole('region',{name:'模拟收获前技术复核'})).toBeVisible();await expect(ops.getByRole('region',{name:'模拟追肥条件复核'})).toBeVisible();await review.screenshot({path:join(output,'TEST_ONLY-same-season-operating.png'),fullPage:false});
   await nav.getByRole('button',{name:'田块监测',exact:true}).click();const monitor=review.getByRole('region',{name:'同田同季模拟监测',exact:true});
   await expect(monitor.getByText(/土壤含水率/)).toBeVisible();await expect(monitor.getByText(/日最低气温/)).toBeVisible();await expect(monitor.getByText(/日最高气温/)).toBeVisible();
   await expect(monitor.getByText(/没有卫星影像和公共天气预报/)).toBeVisible();
   await review.screenshot({path:join(output,'TEST_ONLY-same-season-monitor.png'),fullPage:false});
   await nav.getByRole('button',{name:'方案概览',exact:true}).click();const control=review.getByRole('region',{name:'自主试运行授权与状态',exact:true});await expect(control.getByText(/已自动复核解除/).first()).toBeVisible();
   // Temporary read failure is not permission to ask for another consent. An
   // independently injected 503 must recover through the same read path.
   let failedTrialReads=0,recoveredTrialReads=0;const interruptedTrialRead=async route=>{
    if(route.request().method()==='GET'&&failedTrialReads===0){failedTrialReads++;intervention.recordTechnicalAction('INJECTED_READ_TRANSPORT_FAILURE',{status:503});await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({ok:false,error:'TEST_ONLY_TEMPORARY_TRIAL_READ_UNAVAILABLE'})});}
    else{if(route.request().method()==='GET')recoveredTrialReads++;await route.continue();}
   };
   await review.route('**/autonomous-trial',interruptedTrialRead);
   const unreadable=control.getByText('自主运行状态暂无法核实，系统会自动重新读取；请勿重复授权。',{exact:true});
   await expect(unreadable).toBeVisible({timeout:10000});await expect(control.getByRole('button',{name:'批准并开始自主试运行',exact:true})).toHaveCount(0);await expect(control.getByRole('button',{name:'撤回自主运行授权',exact:true})).toHaveCount(0);
   await expect(unreadable).toHaveCount(0,{timeout:10000});await expect(control.getByRole('button',{name:'撤回自主运行授权',exact:true})).toBeVisible();assert.equal(failedTrialReads,1);assert(recoveredTrialReads>=1);await review.unroute('**/autonomous-trial',interruptedTrialRead);
   if(crossHostRevoke){const secondController=createManagerAutonomousProductTrialV1(pool,activation.composition),write=await auth.authorize(token,A,'WRITE_FIELD_PROGRAM');await secondController.revoke(write,p,()=>auth.assertCurrent(write,A,'WRITE_FIELD_PROGRAM'));intervention.recordDirectManagerAction('STOP_AUTHORIZATION',200,{provenance:'CROSS_HOST_MANAGER_AUTHORITY_REVOKE',ui_click:false});await secondController.close();}else await control.getByRole('button',{name:'撤回自主运行授权',exact:true}).click();await expect(control.getByText(/已停止/).first()).toBeVisible({timeout:10000});if(!crossHostRevoke)intervention.recordManagerInputAction('STOP_AUTHORIZATION');
   const final=await review.evaluate(async path=>{const r=await fetch(path);return (await r.json()).item;},path);
   assert.equal(final.state,'STOPPED');assert.equal(final.work_results.length,2);assert.equal(final.harvest_results.length,2);assert.equal(final.checkpoint.model_receipt.water_m3,12000);assert.equal(final.checkpoint.model_receipt.estimated_cost,2760);assert(background.water.every(r=>r.authorization_window_end_ms===final.valid_until_ms));assert.equal(final.scenario_progress.actual_sowing_day,null);assert(final.scenario_progress.thermal_reference.stage.startsWith('R6'));assert.equal(final.scenario_progress.harvest_schedule_established,false);assert.equal(final.scenario_progress.harvest_technical_reference.status,'TECHNICAL_HARVEST_REVIEW');assert.equal(final.scenario_progress.topdressing_schedule_established,false);assert.equal(final.scenario_progress.topdressing_review_reference.status,'CONDITIONAL_REVIEW_SLOT');assert(final.scenario_progress.review_holds.every(h=>h.resolved_by_later_reference&&h.action_authority===false));assert(final.simulated_environment.test_only&&final.simulated_environment.physical_execution===false&&final.simulated_environment.action_authority===false);assert(final.simulated_environment.observations.some(x=>x.metric==='soil_moisture')&&final.simulated_environment.observations.some(x=>x.metric==='daily_min_temp_f'));
   const restored=createManagerAutonomousProductTrialV1(pool,activation.composition),reader=await auth.authorize(token,A,'READ_FIELD_PROGRAM'),recovered=await restored.read(reader,p);assert.deepEqual(recovered.scenario_progress,final.scenario_progress);assert.deepEqual(recovered.harvest_results,final.harvest_results);await restored.close();
   assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE source LIKE 'manager/field-program/%'")).rows[0].n,before);assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE source='manager/season-operating/v1'")).rows[0].n,beforeActual);const durableConsentCount=(await query("SELECT count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,event}'='CONSENT'")).rows[0].n;assert.equal(durableConsentCount,1);
   const terminal=await activation.stats();const business=intervention.summarize({observed_business_scope:'SIMULATED_SAME_SEASON_SOWING_WATER_AND_HARVEST_FEEDBACK_NOT_COMPLETE_ACTUAL_PRODUCTION',durable_authorization_count:durableConsentCount,business_stage_status:{observed:[{stage:'SIMULATED_SOWING_AND_BASE_FERTILIZER',receipts:terminal.receipts.length},{stage:'SIMULATED_IRRIGATION',receipts:terminal.water.length},{stage:'SIMULATED_HARVEST_OBSERVATION_FEEDBACK',receipts:terminal.harvest.length},{stage:'TOPDRESS_AND_HARVEST_TECHNICAL_REVIEW_ONLY',topdressing_schedule_established:final.scenario_progress.topdressing_schedule_established,harvest_schedule_established:final.scenario_progress.harvest_schedule_established}],uncompleted:['ACTUAL_PRODUCTION_ORDERS_AND_EXECUTION','QUALIFIED_TOPDRESS_AND_HARVEST_EXECUTION_SCHEDULE','ACTUAL_RESOURCE_CONSUMPTION_HARVEST_AND_OPERATING_RESULTS','REAL_CUSTOMER_AND_ONBOARDING']}});assert.equal(business.summary.authorization_count_reconciled,true);assert.equal(business.summary.manager_actions_during_background,0);assert.equal(business.summary.user_stop_authorizations,1);await writeFile(join(output,'TEST_ONLY-same-season-autonomous.json'),JSON.stringify({status:'PASS_SAME_SEASON_SIMULATED_SOWING_THERMAL_IRRIGATION_HARVEST_FEEDBACK_TEST_ONLY',program_fact_id:p.fact_id,user_authorizations:business.summary.user_start_authorizations,manager_actions_during_background:business.summary.manager_actions_during_background,business_intervention_ledger:business,background_browser_closed:business.summary.background_browser_closed,temporary_trial_read_failures:failedTrialReads,automatic_trial_read_recovery_reads:recoveredTrialReads,cross_host_revoke:crossHostRevoke,actual_sowing_established:false,actual_customer_acceptance:false,real_operating_fact_written:false,physical_execution:false,topdressing_schedule_established:false,harvest_schedule_established:false,test_only:true,production_hold:true,events:terminal.events,calendar:terminal.calendar,thermal:terminal.thermal,work_receipts:terminal.receipts,water_receipts:terminal.water,harvest_receipts:terminal.harvest,harvest_technical_reviews:terminal.harvestReviews,n_top_reviews:terminal.nTopReviews,review_holds:terminal.reviewHolds,n_top_outcomes:terminal.outcomes.filter(o=>o.status==='CONDITIONAL_REVIEW_SLOT'||o.reason?.startsWith('N_TOP_')),harvest_review_outcomes:terminal.outcomes.filter(o=>o.status==='TECHNICAL_HARVEST_REVIEW'||o.reason==='KERNEL_MOISTURE_REFERENCE_NOT_MET'),final:final.scenario_progress},null,2));console.log('PASS_SAME_SEASON_SIMULATED_SOWING_THERMAL_IRRIGATION_HARVEST_FEEDBACK_TEST_ONLY');return;
  }
  const deadline=Date.now()+60000;
  while(Date.now()<deadline){const s=await activation.stats();if(s.receipts.length===2&&s.history.length>=4)break;await new Promise(r=>setTimeout(r,200));}
  const state=await activation.stats();assert.equal(token,null);assert.equal(state.rawReceipts.length,2,JSON.stringify({outcomes:state.outcomes,history:state.history.slice(-2),claims:state.claims,sourceEvents:state.sourceEvents}));assert.equal(state.receipts.length,2,JSON.stringify(state));assert.equal(state.claims.length,2);assert.equal(state.waterRuns,0);
  assert.deepEqual(state.events.map(e=>e.temp_c),[8,9,12]);assert(state.sourceEvents.some(e=>e.temperature_veto.includes('SOIL_TOO_COLD'))&&state.sourceEvents.some(e=>e.temperature_veto.length===0));
  assert(state.history.some(h=>h.plan_review?.lines.some(l=>l.candidate_id==='SOWING_REFERENCE'&&l.status==='AWAIT_SCIENCE_WINDOW')));
  assert(state.history.some(h=>h.plan_review?.lines.some(l=>l.candidate_id==='SOWING_REFERENCE'&&l.status==='CONDITIONAL_SCHEDULE_REFERENCE')));
  assert.deepEqual(state.receipts.map(r=>r.prepared.kind),['BASE_FERTILIZATION','SOWING']);
  assert(state.receipts.every(r=>r.actual_cost===null&&!r.actual_consumption&&!r.native_receipt&&!r.physical_execution));
  intervention.endBackground();browser=await chromium.launch({executablePath:process.env.GEOX_TEST_CHROMIUM??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  const rc=await browser.newContext({viewport:{width:1440,height:1000}});await rc.route('**/*',r=>r.request().url().startsWith(address+'/')?r.continue():r.abort());
  const review=await rc.newPage();review.setDefaultTimeout(12000);
  await review.goto(address+'/manager/decisions');await review.getByRole('link',{name:'经理登录'}).click();await review.getByRole('region',{name:'田块目录',exact:true}).getByRole('button',{name:/TEST_ONLY 田块 A/}).click();
  const nav=review.getByRole('navigation',{name:'田块工作区导航'});await nav.getByRole('button',{name:'季内经营',exact:true}).click();
  const ops=review.getByRole('region',{name:'自主试运行经营结果',exact:true});
  await expect(ops.getByRole('region',{name:'模拟播种营养经营结果'})).toBeVisible();
  await expect(ops.getByText(/模拟播种：/)).toBeVisible();await expect(ops.getByText(/模拟基肥氮：/)).toBeVisible();
  await review.screenshot({path:join(output,'TEST_ONLY-preseason-operating.png'),fullPage:false});
  await nav.getByRole('button',{name:'方案概览',exact:true}).click();const control=review.getByRole('region',{name:'自主试运行授权与状态',exact:true});
  await control.getByRole('button',{name:'撤回自主运行授权',exact:true}).click();await expect(control.getByText(/已停止/).first()).toBeVisible({timeout:8000});intervention.recordManagerInputAction('STOP_AUTHORIZATION');
  const final=await review.evaluate(async path=>{const r=await fetch(path);return (await r.json()).item;},path);
  assert.equal(final.state,'STOPPED');assert.equal(final.work_results.length,2);assert.equal(final.work_pending,false);
  const restored=createManagerAutonomousProductTrialV1(pool,activation.composition);const reader=await auth.authorize(token,A,'READ_FIELD_PROGRAM'),recovered=await restored.read(reader,p);assert.deepEqual(recovered.work_results,final.work_results);await restored.close();
  assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE source LIKE 'manager/field-program/%'")).rows[0].n,before);
  assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE source='manager/season-operating/v1'")).rows[0].n,beforeActual);
  const count=(await query("SELECT count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,event}'='CONSENT'")).rows[0].n;assert.equal(count,1);
  const terminal=await activation.stats();assert.equal(terminal.receipts.length,2);assert.equal(terminal.claims.length,2);assert.equal(terminal.preparedCount,1);const business=intervention.summarize({observed_business_scope:'SIMULATED_PRESEASON_NOT_FULL_SEASON',durable_authorization_count:count,business_stage_status:{observed:[{stage:'SIMULATED_BASE_FERTILIZATION_AND_SOWING',receipts:terminal.receipts.length}],uncompleted:['IN_SEASON_AND_HARVEST_WORK','ACTUAL_EXECUTION_AND_OPERATING_RESULTS','REAL_CUSTOMER_AND_ONBOARDING']}});assert.equal(business.summary.authorization_count_reconciled,true);assert.equal(business.summary.manager_actions_during_background,0);
  await writeFile(join(output,'TEST_ONLY-preseason-autonomous-activation.json'),JSON.stringify({status:'PASS_PRESEASON_PRODUCT_RAW_TEMPERATURE_PHOTO_N_AND_SOWING_TEST_ONLY',program_fact_id:p.fact_id,one_seed_photo_confirm:business.summary.seed_confirmations===1,seed_original_sha256:label.original_sha256,user_start_authorizations:business.summary.user_start_authorizations,manager_actions_during_background:business.summary.manager_actions_during_background,business_intervention_ledger:business,background_browser_closed:business.summary.background_browser_closed,raw_observations:terminal.events,science_evidence:terminal.sourceEvents,raw_receipt_evidence:terminal.rawReceipts,receipts:terminal.receipts,checkpoints:terminal.history.length,actual_product_route:true,real_operating_fact_written:false,actual_customer_acceptance:false,physical_execution:false,test_only:true,production_hold:true,final:final.work_results},null,2));
  console.log('PASS_PRESEASON_PRODUCT_RAW_TEMPERATURE_PHOTO_N_AND_SOWING_TEST_ONLY');return;
 }
 if(activation){
  await activation.setup(p);intervention.recordEnvironmentPrerequisite('INDEPENDENT_SCENARIO_AND_DEVICE_ADMISSION_FOR_SAVED_PLAN','COMPLETED',{test_fixture_requires_plan_specific_setup:true});
  await tab('方案概览');
  const life=rect('自主试运行授权与状态');
  await expect(life.getByText('等待一次授权',{exact:true})).toBeVisible();
  assert.equal((await activation.stats()).hostPrepared,0);
  const before=(await query("SELECT count(*)::int n FROM public.facts WHERE source LIKE 'manager/field-program/%'")).rows[0].n;
  const operatingBefore=(await query("SELECT count(*)::int n FROM public.facts WHERE source='manager/season-operating/v1'")).rows[0].n;
  const path='/api/v1/manager/fields/'+A+'/programs/'+p.payload.program_id+'/autonomous-trial';
  const escaped=await page.evaluate(async path=>{const r=await fetch(path);return r.status;},path.replace('/fields/'+A,'/fields/TEST_ONLY-unadmitted-other-field'));assert([403,404].includes(escaped));
  assert.equal((await activation.stats()).hostPrepared,0);
  const invalid=await intervention.withTrigger('TEST_SECURITY_PROBE',()=>page.evaluate(async({path,program})=>{const session=await(await fetch('/api/session')).json();const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json','x-fdw-csrf':session.csrf},body:JSON.stringify({action:'START',program_fact_id:program,confirm_simulation:true,device_id:'actual-device'})});return r.status;},{path,program:p.fact_id}));assert.equal(invalid,400);
  const start=apiResponse('POST','/autonomous-trial');
  await life.getByRole('button',{name:'批准并开始自主试运行',exact:true}).click();const accepted=(await(await start).json()).item;
  assert.equal(accepted.state,'RUNNING',JSON.stringify(accepted));intervention.recordManagerInputAction('START_AUTHORIZATION');assert.equal((await activation.stats()).hostPrepared,1);
  await screen('TEST_ONLY-product-autonomous-consent.png');
  const managerSession=token;const logout=await app.inject({method:'POST',url:'/auth/logout',headers:{cookie:'geox_whole_test='+managerSession,'x-fdw-csrf':managerSession}});assert.equal(logout.statusCode,200);assert.equal(token,null);
  await browser.close();intervention.beginBackground({browser_closed:true,session_logged_out:true});
  const deadline=Date.now()+65000;
  while(Date.now()<deadline){const x=await activation.stats();if(x.effects===2&&x.history.some(h=>h.reason==='SOURCE_OR_CONNECTION_UNAVAILABLE')&&x.events.length>=6&&x.history.at(-1)?.reason==='BELOW_REFERENCE_THRESHOLD_RECHECK')break;await new Promise(r=>setTimeout(r,100));}
  // Explicitly isolate the final below-RAW interval from both prior dry
  // operations and missing-source HOLD. Read the exact journal before/after
  // a scheduled review, with no new observation and no manager session.
  const firstBelow=await activation.stats(),firstCheck=firstBelow.history.at(-1),finalObservation=firstBelow.events.at(-1);
  assert.equal(firstBelow.events.length,6);assert.equal(firstBelow.effects,2);
  assert.equal(firstCheck.state,'WAIT');assert.equal(firstCheck.reason,'BELOW_REFERENCE_THRESHOLD_RECHECK');
  assert.equal(firstCheck.program_fact_id,p.fact_id);assert.equal(firstCheck.source_event_ref,finalObservation.soil);
  assert.equal(finalObservation.science.raw_observation_ref.ref,'test:'+finalObservation.soil);
  assert(finalObservation.science.model_stage&&finalObservation.science.depletion_mm.length>0&&finalObservation.science.depletion_mm.every(Number.isFinite));
  assert(firstCheck.next_check_at_ms>firstCheck.checked_at_ms);assert.deepEqual(firstCheck.candidate_ids,[]);
  const readBelowCounts=async()=>Object.fromEntries((await query("SELECT record_json#>>'{payload,kind}' kind,count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,program_fact_id}'=$1 AND record_json#>>'{payload,approval_ref}'=$2 AND record_json#>>'{payload,kind}' IN ('CLAIM','RECEIPT','WORK_CLAIM','WORK_RECEIPT') GROUP BY 1",[p.fact_id,firstCheck.approval_ref])).rows.map(r=>[r.kind,r.n]));
  const beforeBelowCounts=await readBelowCounts();assert.deepEqual(beforeBelowCounts,{CLAIM:2,RECEIPT:2});
  let afterBelow=firstBelow;
  while(Date.now()<deadline){afterBelow=await activation.stats();if(afterBelow.history.at(-1)?.revision>firstCheck.revision)break;await new Promise(r=>setTimeout(r,100));}
  const secondCheck=afterBelow.history.at(-1),afterBelowCounts=await readBelowCounts();
  assert(secondCheck.revision>firstCheck.revision);assert(secondCheck.checked_at_ms>=firstCheck.next_check_at_ms);
  assert.equal(secondCheck.reason,'BELOW_REFERENCE_THRESHOLD_RECHECK');assert.equal(secondCheck.state,'WAIT');assert.deepEqual(secondCheck.candidate_ids,[]);
  assert.equal(secondCheck.program_fact_id,p.fact_id);assert.equal(secondCheck.approval_ref,firstCheck.approval_ref);
  assert.deepEqual(secondCheck.scope,firstCheck.scope);assert.equal(secondCheck.source_event_ref,firstCheck.source_event_ref);
  assert(secondCheck.next_check_at_ms>secondCheck.checked_at_ms);
  assert.deepEqual(afterBelowCounts,beforeBelowCounts);assert.equal(afterBelow.events.length,firstBelow.events.length);assert.equal(afterBelow.effects,firstBelow.effects);
  assert.equal(token,null);
  const belowRawReview={scope:secondCheck.scope,program_fact_id:p.fact_id,approval_ref:firstCheck.approval_ref,source_observation:finalObservation.soil,initial_checkpoint:firstCheck,recheck_checkpoint:secondCheck,counts_before:beforeBelowCounts,counts_after:afterBelowCounts,new_claims:afterBelowCounts.CLAIM-beforeBelowCounts.CLAIM,new_receipts:afterBelowCounts.RECEIPT-beforeBelowCounts.RECEIPT,new_observations:afterBelow.events.length-firstBelow.events.length,source_science:finalObservation.science,test_only:true,physical_execution:false};
  const background=afterBelow;assert.equal(token,null);assert.equal(background.modelRuns,2,JSON.stringify(background));assert.equal(background.effects,2);assert.equal(background.events.length,6);assert(background.history.some(h=>h.reason==='SOURCE_OR_CONNECTION_UNAVAILABLE'));assert(background.outcomes.some(o=>o.reason==='SIMULATED_WATER_SHORTFALL'));assert.equal(background.history.at(-1)?.reason,'BELOW_REFERENCE_THRESHOLD_RECHECK');assert(background.history.some(h=>h.plan_review?.lines.some(l=>l.candidate_id==='IRRIGATION_REVIEW')));assert(background.history.every(h=>!h.plan_review?.lines.some(l=>['SOWING_REFERENCE','N_BASE_REFERENCE'].includes(l.candidate_id))));
  assert.deepEqual(background.events.map(e=>e.raw_vwc_pct),[25,23,25.4,25.4,23,25.4]);
  assert(background.events.every(e=>e.science?.raw_observation_ref?.ref==='test:'+e.soil&&e.science.model_stage&&e.science.depletion_mm.length>0));
  assert(background.events[1].science.depletion_mm[0]>background.events[0].science.depletion_mm[0]);
  assert(background.events[2].science.depletion_mm[0]<background.events[1].science.depletion_mm[0]);
  assert(new Set(background.receipts.map(r=>r.source_event_ref)).size===2&&background.receipts.every(r=>background.events.some(e=>e.soil===r.source_event_ref&&e.raw_vwc_pct===23)));
  assert(background.resourceEvents.some(e=>e.tank_volume_m3===1000)&&background.resourceEvents.some(e=>e.tank_volume_m3===7000));
  for(const reason of ['SOURCE_OR_CONNECTION_UNAVAILABLE','SIMULATED_WATER_SHORTFALL'])if(background.history.some(h=>h.reason===reason)||background.outcomes.some(o=>o.reason===reason))intervention.recordException(reason,{provenance:'OBSERVED_MODEL_CHECKPOINT_OR_OUTCOME'});
  intervention.endBackground();browser=await chromium.launch({executablePath:process.env.GEOX_TEST_CHROMIUM??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  const rc=await browser.newContext({viewport:{width:1440,height:1000}});await rc.route('**/*',r=>r.request().url().startsWith(address+'/')?r.continue():r.abort());
  const review=await rc.newPage();review.setDefaultTimeout(12000);
  await review.goto(address+'/manager/decisions');await review.getByRole('link',{name:'经理登录'}).click();await review.getByRole('region',{name:'田块目录',exact:true}).getByRole('button',{name:/TEST_ONLY 田块 A/}).click();
  const nav=review.getByRole('navigation',{name:'田块工作区导航'});await nav.getByRole('button',{name:'方案概览',exact:true}).click();
  const control=review.getByRole('region',{name:'自主试运行授权与状态',exact:true});await expect(control.getByText('后台已启动',{exact:true})).toBeVisible();
  await expect(control.getByLabel('模拟作业结果')).toContainText(/12[,.]?000 m³/);await expect(control.getByLabel('模拟作业结果')).toContainText(/2[,.]?760 EUR/);
  await review.screenshot({path:join(output,'TEST_ONLY-product-autonomous-running.png'),fullPage:false});
  await nav.getByRole('button',{name:'工作安排',exact:true}).click();
  const work=review.getByRole('region',{name:'自主运行参考工作与异常',exact:true});
  await expect(work.getByRole('region',{name:'系统自主运行状态'})).toBeVisible();await expect(work.getByText(/等待下次检查/)).toBeVisible();
  await expect(review.getByLabel('资料需求原因',{exact:true})).not.toBeVisible();
  await review.screenshot({path:join(output,'TEST_ONLY-product-autonomous-work.png'),fullPage:false});

  await nav.getByRole('button',{name:'季内经营',exact:true}).click();const ops=review.getByRole('region',{name:'自主试运行经营结果',exact:true});await expect(ops.getByLabel('模拟作业结果')).toContainText(/12[,.]?000 m³/);
  await review.screenshot({path:join(output,'TEST_ONLY-product-autonomous-operating.png'),fullPage:false});
  await nav.getByRole('button',{name:'方案概览',exact:true}).click();
  const stopped=review.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/autonomous-trial'));
  await control.getByRole('button',{name:'撤回自主运行授权',exact:true}).click();assert((await stopped).ok());
  await expect(control.getByText(/已停止/).first()).toBeVisible({timeout:7000});intervention.recordManagerInputAction('STOP_AUTHORIZATION');
  await expect(control.getByLabel('模拟作业结果')).toContainText(/实际用水、实际费用均未取得/);
  const final=await review.evaluate(async path=>{const r=await fetch(path);return {status:r.status,item:(await r.json()).item};},path);
  assert.equal(final.status,200);assert.equal(final.item.state,'STOPPED');assert.equal(final.item.checkpoint.state,'STOPPED');
  assert.equal(final.item.checkpoint.model_receipt.actual_cost,null);assert.equal(final.item.checkpoint.model_receipt.native_receipt,false);assert.equal(final.item.work_results.length,0);assert.equal(final.item.scenario_progress,null);
  // Recreate the ordinary product controller, without a running service or
  // pre-populated UI projection. The original PG fact journal is authoritative.
  const cold=createManagerAutonomousProductTrialV1(pool,activation.composition);
  const reader=await auth.authorize(token,A,'READ_FIELD_PROGRAM'),recovered=await cold.read(reader,p);
  assert.equal(recovered.state,'STOPPED');assert.deepEqual(recovered.checkpoint.model_receipt,final.item.checkpoint.model_receipt);assert.equal(recovered.checkpoint.recorded_revision,final.item.checkpoint.recorded_revision);await cold.close();
  assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE source='manager/season-operating/v1'")).rows[0].n,operatingBefore);
  const consentCount=(await query("SELECT count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,event}'='CONSENT'")).rows[0].n;assert.equal(consentCount,1);

  assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE source LIKE 'manager/field-program/%'")).rows[0].n,before);
  const terminal=await activation.stats();assert.equal(terminal.modelRuns,2);assert.equal(terminal.effects,2);assert.equal(terminal.hostPrepared,1);
  await review.screenshot({path:join(output,'TEST_ONLY-product-autonomous-stopped.png'),fullPage:false});
  const business=intervention.summarize({observed_business_scope:'SIMULATED_MIDSEASON_WATER_NOT_FULL_SEASON',durable_authorization_count:consentCount,business_stage_status:{observed:[{stage:'MIDSEASON_SIMULATED_IRRIGATION_AND_FOLLOWUP',receipts:terminal.modelRuns,followup:terminal.effects}],uncompleted:['FULL_SEASON_WORK_AND_HARVEST','ACTUAL_RESOURCE_CONSUMPTION_AND_OPERATING_RESULTS','REAL_CUSTOMER_AND_ONBOARDING']}});assert.equal(business.summary.authorization_count_reconciled,true);assert.equal(business.summary.manager_actions_during_background,0);
  await writeFile(join(output,'TEST_ONLY-below-raw-scheduled-recheck.json'),JSON.stringify({...belowRawReview,manager_actions_during_background:business.summary.manager_actions_during_background,background_browser_closed:business.summary.background_browser_closed,background_session_logged_out:business.summary.background_session_logged_out,missing_source_is_distinct:background.history.some(h=>h.reason==='SOURCE_OR_CONNECTION_UNAVAILABLE')},null,2));
  await writeFile(join(output,'TEST_ONLY-product-autonomous-activation.json'),JSON.stringify({status:'PASS_ACTUAL_PRODUCT_CONSENT_START_BACKGROUND_MODEL_RESULT_REVOKE_TEST_ONLY',program_fact_id:p.fact_id,scope:{...profile.scope,field_id:A,season_id:p.payload.season_id,program_id:p.payload.program_id},actor_subject:subject,manager_reported_sowing:p.payload.manager_reported_sowing,old_sowing_work_created:false,foreign_field_read_denied:true,independent_world_events:terminal.worldEvents,user_start_authorizations:business.summary.user_start_authorizations,manager_actions_during_background:business.summary.manager_actions_during_background,business_intervention_ledger:business,background_browser_closed:business.summary.background_browser_closed,actual_product_route:true,actual_internal_reader:true,automatic_followup_count:terminal.effects,model_runs:terminal.modelRuns,raw_observation_evidence:terminal.events,raw_resource_evidence:terminal.resourceEvents,model_receipt_evidence:terminal.receipts,simulated_events:terminal.events.length,checkpoints:terminal.history.length,reference_plan_generated:true,product_work_reference_visible:true,manual_form_collapsed:true,persistent_consent_count:consentCount,receipt_recovered_by_new_product_controller:true,source_disconnect_recovered:true,resource_shortfall_held:true,final:final.item,real_operating_fact_written:false,native_BLine_receipt:false,physical_execution:false,test_only:true,production_hold:true},null,2));
  console.log('PASS_ACTUAL_PRODUCT_CONSENT_START_BACKGROUND_MODEL_RESULT_REVOKE_TEST_ONLY');return;
 }


 if(sowingWindowChange){
  generation=1;const original=await captureReviewedBasis(A,p,true);
  const sr=original.basis.manager_production_science.result.results.sowing;
  assert.equal(sr.status,'REFERENCE_CANDIDATE');assert.equal(sr.candidate_windows.length,1);
  const stage=rect('耕种前准备计划'),card=stage.locator('article').filter({has:page.getByText('播种方案 · 科学参考',{exact:true})});
  await card.getByRole('button',{name:'确认候选工作草案',exact:true}).click();
  const form=card.getByRole('region',{name:'经理工作安排'}),workDay=day(1);
  await form.getByLabel('经理安排开始日期').fill(workDay);await form.getByLabel('经理安排结束日期').fill(workDay);
  const ack=apiResponse('POST','/production-measures');await form.getByRole('button',{name:'保存候选工作草案',exact:true}).click();const work=(await(await ack).json()).item;
  const before=(await query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n;
  const getPlan=async()=>page.evaluate(async ({field,program,fact})=>{const r=await fetch('/api/v1/manager/fields/'+field+'/programs/'+program+'?view=production-plan&fact_id='+fact);const x=await r.json();return {status:r.status,data:x.item?.production_plan};},{field:A,program:p.payload.program_id,fact:p.fact_id});
  const inspect=async(n,flag)=>{generation=n;const x=await getPlan();assert.equal(x.status,200);const rows=x.data.affected_work_review.filter(r=>r.work_fact_id===work.fact_id);assert.equal(rows.some(r=>r.reasons.includes('SOWING_WINDOW_RECHECK')),flag);const m=x.data.sources.current_science_preview.candidates.find(c=>c.candidate_id==='SOWING_REFERENCE').measure;for(const k of ['kind','area_ha','seed_rate_seeds_per_ha','depth_cm'])assert.equal(m[k],sr.measure[k]);return x;};
  await inspect(1,false);await inspect(2,true);
  await tab('工作安排');const affected=rect('需要核对的原工作'),label='原安排日期已无当前可核对的条件播种时段，请复核时间与田间条件；原安排未自动修改';
  await expect(affected.getByText(label,{exact:true})).toBeVisible();
  await affected.locator('article').filter({hasText:label}).getByRole('button',{name:'查看并核对原安排'}).click();
  await expect(rect('已保存生产措施与反馈')).toBeVisible();
  await inspect(3,true);await inspect(4,false);
  await tab('工作安排');await expect(affected.getByText(label,{exact:true})).toHaveCount(0);
  const read=await page.evaluate(async({field,basis})=>{const r=await fetch('/api/v1/manager/fields/'+field+'/decision-bases/'+basis);return {status:r.status,item:(await r.json()).item};},{field:A,basis:original.fact_id});
  assert.equal(read.status,200);assert.deepEqual(read.item,original);
  assert.equal((await query('SELECT count(*)::int AS n FROM public.facts')).rows[0].n,before);
  assert.deepEqual((await query("SELECT record_json#>>'{payload,work_draft,declared_work_window,start_date}' AS old_date FROM public.facts WHERE fact_id=$1",[work.fact_id])).rows,[{old_date:workDay}]);
  console.log('PASS_SAME_PLAN_SOWING_WINDOW_RAIN_MOVED_RESTORED_ORIGINAL_WORK_NO_WRITE_TEST_ONLY');return;
 }

 if(qualifiedPdfPath){
  let priorBasisId=null;
  if(qualifiedNativeMode){
   assert.equal(execFileSync('git',['rev-parse','HEAD^{tree}'],{cwd:qualifiedPdfPath,encoding:'utf8'}).trim(),'d750f5b0597b8b7a813623fd2dfabcdf3439c5bf');
   assert.equal(execFileSync('git',['status','--porcelain','--untracked-files=no'],{cwd:qualifiedPdfPath,encoding:'utf8'}).trim(),'');
   const before=await captureReviewedBasis(A,p,true);priorBasisId=before.fact_id;
   assert.equal(before.basis.manager_production_science.result.results.sowing.measure,null);
   assert.ok(!before.basis.manager_production_science.selection?.some(x=>x.role==='independent.reviewed_sowing_projection'));
  }else assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:qualifiedPdfPath,encoding:'utf8'}).trim(),'1e9cdbdb4cdf66f497d7ff8e2777331abda3e26e');
  const {createReviewedPdfSowingProjectionFixtureV2}=await import(pathToFileURL(join(qualifiedPdfPath,'acceptance/source-materialization/reviewed-pdf-sowing-field-projection-v2.fixture.mjs')).href);
  const grant=await auth.authorize(token,A,'CAPTURE_DECISION_BASIS');
  const row=(await query('SELECT updated_ts_ms FROM public.field_index_v1 WHERE tenant_id=$1 AND field_id=$2',[profile.scope.tenant_id,A])).rows[0];
  const season=(await query('SELECT updated_ts_ms,start_date,end_date FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3',[profile.scope.tenant_id,A,p.payload.season_id])).rows[0];
  assert.ok(row&&season);const actor={type:'USER',principalId:subject,organizationId:profile.organizationRef.id,tenantId:profile.scope.tenant_id};
  qualifiedFixture=await createReviewedPdfSowingProjectionFixtureV2(undefined,{scope:{...profile.scope,field_id:A},seasonId:p.payload.season_id,actor,fieldGrantRef:grant.grant_source_ref.id,boundarySha256:qualifiedBoundary,fieldVersionRef:'field-'+row.updated_ts_ms,seasonVersionRef:'season-'+season.updated_ts_ms,automatic:true});
  t.after(()=>qualifiedFixture.fx.close());qualifiedPlan=p;qualifiedFields=await qualifiedFixture.publishAutomaticTestChains();qualifiedFixture.grantRights();
  if(qualifiedNativeMode){
   const {openCustomerPrivatePdfRuntimeV1}=await import(pathToFileURL(join(qualifiedPdfPath,'deploy/adr-pilot-host/customer-private-pdf-runtime-v1.mjs')).href);
   const {fx,saved,manager}=qualifiedFixture,session={};fx.state.close();
   const runtime=openCustomerPrivatePdfRuntimeV1({testOnly:true,statePath:fx.statePath,clock:fx.clock,
    route:{mode:'TEST_ONLY',fieldId:A,approvalRef:'fixture-native-composition-route',validUntil:fx.until,pdfSlots:[],sourceSelections:[fx.sourceSelection]},
    authority:{...fx.runtimeAuthority,assertRouteAdmission:()=>true,authenticateCustomer:s=>s===session?manager:null,
     resolveSowingSelection:()=>({...saved,fields:qualifiedFields}),resolvePhosphorusSelection:()=>null}});
   qualifiedNative=createCustomerAdrNativeCompositionV1({runtime,organizationId:profile.organizationRef.id,resolveGrant:()=>null,
    resolveReviewedSelection:({authority:a,program})=>({status:'ACTIVE',organization_id:profile.organizationRef.id,tenant_id:a.tenant_id,actor_id:a.actor_id,credential_ref:a.credential_ref,field_grant_ref:a.grant_source_ref.id,program_fact_id:program.fact_id,boundary_sha256:qualifiedBoundary,session})});
   t.after(()=>qualifiedNative.close());
  }
  const basis=await captureReviewedBasis(A,p,!qualifiedNativeMode), science=basis.basis.manager_production_science.result;
  if(priorBasisId){
   const prior=await page.evaluate(async({field,id})=>{const r=await fetch('/api/v1/manager/fields/'+field+'/decision-bases/'+id);return {status:r.status,item:(await r.json()).item};},{field:A,id:priorBasisId});
   assert.equal(prior.status,200);assert.equal(prior.item.fact_id,priorBasisId);assert.equal(prior.item.basis.manager_production_science.result.results.sowing.measure,null);
   assert.ok(!prior.item.basis.manager_production_science.selection?.some(x=>x.role==='independent.reviewed_sowing_projection'));
  }
  assert.equal(science.program_fact_id,p.fact_id);assert.equal(science.results.sowing.measure.seed_rate_seeds_per_ha,82000);assert.equal(science.results.sowing.measure.depth_cm,4);assert.equal(science.results.sowing.action_authority,false);
  assert.equal(science.candidates.find(x=>x.candidate_id==='SOWING_REFERENCE').measure.seed_rate_seeds_per_ha,82000);
  const card=rect('耕种前准备计划').locator('article').filter({has:page.getByText('播种方案 · 科学参考',{exact:true})});
  await expect(card).toBeVisible();await card.getByRole('button',{name:'确认候选工作草案',exact:true}).click();const form=card.getByRole('region',{name:'经理工作安排'});
  await form.getByLabel('经理安排开始日期').fill('2041-04-01');await form.getByLabel('经理安排结束日期').fill('2041-04-01');const ack=apiResponse('POST','/production-measures');await form.getByRole('button',{name:'保存候选工作草案',exact:true}).click();const work=(await(await ack).json()).item;
  assert.equal(work.draft.production_measure.seed_rate_seeds_per_ha,82000);assert.equal(work.draft.program_id,p.payload.program_id);
  await page.reload();await open('TEST_ONLY 田块 A');await planTab();await page.getByLabel('已有经营计划').selectOption(p.payload.program_id);
  const verifiedReadback=await page.evaluate(async({field,basisId,programId})=>{const base='/api/v1/manager/fields/'+field,work=await fetch(base+'/programs/'+programId+'/production-measures'),basis=await fetch(base+'/decision-bases/'+basisId);return {workStatus:work.status,works:(await work.json()).item,basisStatus:basis.status,basis:(await basis.json()).item};},{field:A,basisId:basis.fact_id,programId:p.payload.program_id});
  assert.equal(verifiedReadback.workStatus,200);assert.equal(verifiedReadback.basisStatus,200);assert.equal(verifiedReadback.basis.basis.manager_production_science.result.results.sowing.measure.seed_rate_seeds_per_ha,82000);assert(verifiedReadback.works.some(w=>w.fact_id===work.fact_id));
  await expect(rect('已保存的科学参考').getByText(/播种量：82,?000 粒\/ha；播深：4 cm/)).toBeVisible().catch(async e=>{const body=await page.locator('body').innerText();console.log('SOWING_REPLAY_DEBUG',body.split('\n').filter(x=>/科学|播种|依据|候选|授权|复核/.test(x)).slice(-45).join('\n'));throw e;});
  const retained=await query('SELECT record_json FROM public.facts WHERE fact_id=$1',[work.fact_id]);assert.equal(retained.rows.length,1);
  console.log('PASS AUTHORED_DUAL_K04_PDF_SCIENTIFIC_REFERENCE_SAVED_IN_ORIGINAL_MANAGER_PLAN_TEST_ONLY');return;
 }
 if(!continuous){
   const realPath=process.env.GEOX_TEST_ACIAR_MAIZE_PDF;
   if(realPath)assert.equal(hash(await readFile(realPath)),"5e9e64e89b304bd2a6311f148172352652870e1d860febcbf8b656606f1ee512");
   const proofPage=realPath?22:1;
   const tabs=page.getByRole('navigation',{name:'田块工作区导航'});
   const priorTab=await tabs.locator('.gxFieldSubpages button[aria-pressed="true"], .gxFieldHome[aria-pressed="true"]').textContent();
   await planTab();
   await tabs.getByRole('button',{name:'科学评估',exact:true}).click();
   const existing=await query("SELECT record_json FROM public.facts WHERE fact_id=$1",[p.fact_id]);
   assert.equal(existing.rows.length,1);
   const factCount=async()=>(await query("SELECT count(*)::int AS n FROM public.facts")).rows[0].n;
   const before=await factCount();
   const writes=[];const unauthorizedNetwork=[];
   const onRequest=r=>{
    if(!["GET","HEAD","OPTIONS"].includes(r.method()))writes.push(r.method()+" "+r.url());
    const url=new URL(r.url());
    if(["http:","https:"].includes(url.protocol)&&url.origin!==new URL(page.url()).origin)unauthorizedNetwork.push(url.origin);
   };
   const blockExternal=route=>{
    const url=new URL(route.request().url());
    return ["http:","https:"].includes(url.protocol)&&url.origin!==new URL(page.url()).origin?route.abort():route.continue();
   };
   await page.route("**/*",blockExternal);
   page.on("request",onRequest);
   try{
    const preview=rect("农技资料识别预览");
    await preview.getByRole("button",{name:"添加农技资料（PDF 预览）",exact:true}).click();
    await preview.getByLabel("选择农技资料 PDF",{exact:true}).setInputFiles(realPath||makeSowingPreviewPdf());
    const depth=preview.locator("article").filter({hasText:/播种深度：2–5 cm/});
    const density=preview.locator("article").filter({hasText:/目标成株密度（不是播种粒数）：53000–66000 plants\/ha/});
    await expect(depth.getByText(new RegExp("原件第 "+proofPage+" 页"))).toBeVisible();
    await expect(density.getByText(new RegExp("原件第 "+proofPage+" 页"))).toBeVisible();
    await depth.getByRole("button",{name:"核对第 "+proofPage+" 页文字",exact:true}).click();
    const original=rect("原件页文字");
    await expect(original.getByRole("heading",{name:new RegExp("原件第 "+proofPage+" 页")})).toBeVisible();
    await expect(original.getByText(realPath?/plant population across the whole field/i:/Plant population ranges from 53,000 to 66,000 plants\/ha/i)).toBeVisible();
    await expect(preview.getByText(/尚未通过专业审核或适用性评价|与当前登记地区不匹配/)).toBeVisible();
    await expect(preview.getByRole("button",{name:/采用/})).toHaveCount(0);
    if(pdfNative&&pdfDynamic){
     const store=preview.getByRole('button',{name:'登记并保存 PDF 原件',exact:true});
     await expect(store).toBeVisible();await expect(store).toBeDisabled();
     await expect(preview.getByRole('button',{name:'保存 PDF 原件待审核',exact:true})).toHaveCount(0);
     assert.equal(pdfNative.state.counts().objects,0);assert.deepEqual(writes,[]);
     await preview.getByLabel('资料来源',{exact:true}).selectOption({label:pdfNative.displayName});
     await store.click();await expect(preview.getByText('已按获准来源登记并保存精确 PDF 原件，待独立审核；未取得科学使用资格。',{exact:true})).toBeVisible();
     assert.equal(pdfNative.state.counts().objects,1);assert.equal(pdfNative.state.counts().records.SourceArtifact,1);
     assert.deepEqual(writes,['POST '+address+'/api/v1/manager/customer-adr-sources/pdf-registrations/'+pdfNative.sourceSelection]);
     pdfNative.reopen();pdfReadActive=true;pdfIntakeActive=false;
     const listButton=preview.getByRole('button',{name:'查看已保存农技资料',exact:true});await listButton.click();await expect(preview.getByText(/PDF 原件 1 · \d+ 字节 · 未取得科学使用资格/)).toBeVisible();
     const draft=preview.getByRole('button',{name:'生成第 '+proofPage+' 页待审核候选',exact:true});await expect(draft).toBeVisible();
     await draft.click();await expect(preview.getByText('当前无独立科学资料提取授权。',{exact:true})).toBeVisible();assert.equal(pdfNative.state.counts().records.ClaimCandidate??0,0);
     pdfNative.grantPdfExtraction();await draft.click();await expect(preview.getByText(new RegExp('原件第 '+proofPage+' 页已生成 2 条待独立审核候选'))).toBeVisible();assert.equal(pdfNative.state.counts().records.ClaimCandidate,2);
     pdfNative.reopen();await draft.click();await expect(preview.getByText(new RegExp('原件第 '+proofPage+' 页已生成 2 条待独立审核候选'))).toBeVisible();assert.equal(pdfNative.state.counts().records.ClaimCandidate,2);
     await listButton.click();await expect(preview.getByText(/候选版本 1 · 待审核 2 · 原文忠实性接受 0 · 拒绝 0/)).toBeVisible();
     pdfNative.grantPdfReview();const reviewer=pdfNative.reviewer,assertCurrent=async()=>{};
     const reviewedRows=await pdfNative.reviewerPort.listOriginals({actor:reviewer,assertCurrent});assert.equal(reviewedRows.length,1);
     const selected=reviewedRows[0],versions=await pdfNative.reviewerPort.listCompilations({actor:reviewer,slotId:selected.slotId,assertCurrent});assert.equal(versions.versions.length,1);
     const compilationRef=versions.versions[0].compilationRef,rows=await pdfNative.reviewerPort.listCandidates({actor:reviewer,slotId:selected.slotId,compilationRef,assertCurrent});
     const first=rows.candidates[0],contextAdjudication=realPath?{BIOLOGICAL:[{semanticId:'crop.code',valueType:'CATEGORY'}],JURISDICTION_ECONOMIC:[{semanticId:'document.region.country',valueType:'CATEGORY'}]}:{};
     await pdfNative.reviewerPort.reviewCandidate({actor:reviewer,slotId:selected.slotId,compilationRef,claimCandidateRef:first.claimCandidateRef,disposition:'ACCEPT_SOURCE_FAITHFUL',reasonCodes:[],contextAdjudication,assertCurrent});
     await pdfNative.reviewerPort.reviewCandidate({actor:reviewer,slotId:selected.slotId,compilationRef,claimCandidateRef:rows.candidates[1].claimCandidateRef,disposition:'REJECT_SOURCE_FAITHFUL',reasonCodes:['SOURCE_CONTEXT_INCOMPLETE'],contextAdjudication:{},assertCurrent});
     await listButton.click();await expect(preview.getByText(/候选版本 1 · 待审核 0 · 原文忠实性接受 1 · 拒绝 1；不代表田块科学适用/)).toBeVisible();
     assert.equal(pdfNative.state.counts().records.QualifiedKnowledge??0,0);
     pdfNative.revokePdfExtraction();await draft.click();await expect(preview.getByText('当前无独立科学资料提取授权。',{exact:true})).toBeVisible();await listButton.click();await expect(preview.getByText(/PDF 原件 1 · \d+ 字节 · 未取得科学使用资格/)).toBeVisible();
     pdfNative.revokeSourceProof();await listButton.click();await expect(preview.getByText('当前授权范围内没有可读取的已保存原件。',{exact:true})).toBeVisible();
     pdfReadActive=false;pdfNative.revokeRead();await listButton.click();await expect(preview.getByText('当前无可读取的农技原件入口或授权。',{exact:true})).toBeVisible();
     assert.equal(pdfNative.state.counts().objects,1);assert.equal(pdfNative.state.counts().records.QualifiedKnowledge??0,0);
     await expect(preview.getByRole('button',{name:/采用/})).toHaveCount(0);
     console.log('PASS SAME_PLAN_APPROVED_SOURCE_DYNAMIC_PDF_SLOT_REGISTRATION_READBACK_K02_WITHOUT_PRECONFIGURED_HASH_TEST_ONLY');writes.length=0;
    }else if(pdfNative){
     const store=preview.getByRole("button",{name:"保存 PDF 原件待审核",exact:true});
     await expect(store).toBeVisible();assert.equal(pdfNative.state.counts().objects,0);
     assert.deepEqual(writes,[]);assert.deepEqual(unauthorizedNetwork,[]);
     await store.click();
     await expect(preview.getByText("已保存精确 PDF 原件，待独立审核，未取得科学使用资格。",{exact:true})).toBeVisible();
     assert.equal(pdfNative.state.counts().objects,1);
     assert.equal(pdfNative.state.counts().records.SourceArtifact,1);
     assert.deepEqual(writes,["POST "+address+'/api/v1/manager/customer-adr-sources/pdf-originals/isolated-guarded-pdf-slot']);
     pdfNative.reopen();pdfReadActive=true;
     const draft=preview.getByRole('button',{name:'生成第 '+proofPage+' 页待审核候选',exact:true});
     await expect(draft).toBeVisible();
     await draft.click();await expect(preview.getByText('当前无独立科学资料提取授权。',{exact:true})).toBeVisible();
     assert.equal(pdfNative.state.counts().records.ClaimCandidate??0,0);
     pdfNative.grantPdfExtraction();await draft.click();
     await expect(preview.getByText(new RegExp('原件第 '+proofPage+' 页已生成 2 条待独立审核候选'))).toBeVisible();
     assert.equal(pdfNative.state.counts().records.ClaimCandidate,2);
     assert.equal(pdfNative.state.counts().records.QualifiedKnowledge??0,0);
     pdfNative.reopen();await draft.click();await expect(preview.getByText(new RegExp('原件第 '+proofPage+' 页已生成 2 条待独立审核候选'))).toBeVisible();
     assert.equal(pdfNative.state.counts().records.ClaimCandidate,2);
     pdfNative.revokePdfExtraction();await draft.click();await expect(preview.getByText('当前无独立科学资料提取授权。',{exact:true})).toBeVisible();
     assert.equal(pdfNative.state.counts().records.ClaimCandidate,2);
     console.log('PASS SAME_PLAN_NATIVE_PDF_K02_PAGE_PROPOSAL_ONLY_INDEPENDENT_EXTRACTION_RIGHTS_TEST_ONLY');

     await preview.getByRole("button",{name:"读回原件元数据",exact:true}).click();
     await expect(preview.getByText("已读回精确原件元数据，未取得科学使用资格。",{exact:true})).toBeVisible();
     pdfIntakeActive=false;
     const listButton=preview.getByRole('button',{name:'查看已保存农技资料',exact:true});await listButton.click();
     await expect(preview.getByText(/PDF 原件 1 · \d+ 字节 · 未取得科学使用资格/)).toBeVisible();
     pdfReadActive=false;pdfNative.setReadAdmitted(false);
     await listButton.click();await expect(preview.getByText('当前无可读取的农技原件入口或授权。',{exact:true})).toBeVisible();
     await expect(preview.getByText(/PDF 原件 1 · \d+ 字节/)).toHaveCount(0);

     await preview.getByRole("button",{name:"读回原件元数据",exact:true}).click();
     await expect(preview.getByText("当前无此原件接收或读取授权。",{exact:true})).toBeVisible();
     assert.equal(pdfNative.state.counts().objects,1);
     await expect(preview.getByRole("button",{name:/采用/})).toHaveCount(0);
     console.log("PASS SAME_PLAN_NATIVE_PDF_PRIVATE_INTAKE_REOPEN_REVOKE_NO_SCIENTIFIC_AUTHORITY_TEST_ONLY"+(realPath?"_ACIAR":"_AUTHORED_FIXTURE"));
     writes.length=0;
    }else {
     await expect(preview.getByRole('button',{name:'保存 PDF 原件待审核',exact:true})).toHaveCount(0);
     await expect(preview.getByRole('button',{name:'登记并保存 PDF 原件',exact:true})).toHaveCount(0);
     await expect(preview.getByRole('button',{name:/生成.*待审核候选/})).toHaveCount(0);
     await preview.getByRole('button',{name:'查看已保存农技资料',exact:true}).click();
     await expect(preview.getByText('当前无可读取的农技原件入口或授权。',{exact:true})).toBeVisible();
    }
    await original.getByRole("button",{name:"关闭原文核对",exact:true}).click();
    await preview.getByRole("button",{name:"关闭预览",exact:true}).click();
    await expect(page.getByLabel('已有经营计划')).toHaveValue(p.payload.program_id);
    assert.deepEqual((await query("SELECT record_json FROM public.facts WHERE fact_id=$1",[p.fact_id])).rows,existing.rows);
    assert.equal(await factCount(),before);
    assert.deepEqual(writes,[]);
    assert.deepEqual(unauthorizedNetwork,[]);
    console.log("PASS SAME_PLAN_LOCAL_PDF_PREVIEW_PAGE_TYPE_AND_ZERO_MUTATION_TEST_ONLY"+(realPath?"_ACIAR":"_AUTHORED_FIXTURE"));
   }finally{page.off("request",onRequest);await page.unroute("**/*",blockExternal);}
   if(priorTab)await tabs.getByRole("button",{name:priorTab,exact:true}).click();
 }

 if(continuous){
   owner.revision++;
   owner.r2_historical_production={field_id:A,season_id:p.payload.season_id,status:'ACTIVE',approval_ref:'isolated-continuous-plan-accounting',
     expires_at:expires,actions:['READ_HISTORICAL_PRODUCTION','WRITE_HISTORICAL_PRODUCTION','CLOSE_PRODUCTION_SEASON']};
   await page.reload();await open('TEST_ONLY 田块 A');await planTab();await page.getByLabel('已有经营计划').selectOption(p.payload.program_id);
 }
 await planTab(); // Candidate generation belongs to FOP's complete plan, not the farm/field overview or ADR intake.
 const science=b=>b.basis.manager_production_science.result;
 await expect(rect('自动生成生产候选方案').getByText('灌溉：尚未评价')).toBeVisible();
 const livePreview=rect('当前科学评价预览'),savedReadout=rect('已保存的科学参考');
 const seasonalBaseline=rect('第一层：整季科学基准方案');
 await expect(seasonalBaseline.getByText(/先确定生产需求，再比较库存/)).toBeVisible();
 await expect(seasonalBaseline.getByText(/收益最优暂未评价/)).toBeVisible();
 const nutrients=livePreview.getByRole('region',{name:'营养参考与养分平衡',exact:true});
 const windowReference=livePreview.getByRole('region',{name:'根区水分日末参考',exact:true});
 await expect(savedReadout).toHaveCount(0);
 await expect(nutrients).toHaveCount(0);await expect(windowReference).toHaveCount(0);
 if(!continuous){
  const capture=rect('自动生成生产候选方案').getByRole('button',{name:'生成候选生产方案',exact:true});
  const count=async()=> (await query("SELECT count(*)::int AS n FROM public.facts")).rows[0].n;
  const before=await count();
  const grants=owner.field_grants;
  owner.field_grants=grants.filter(g=>g!=='CAPTURE_DECISION_BASIS');
  owner.revision++;
  await action('刷新生产方案').click();
  await expect(rect('生成候选方案前需核对').getByText('当前账号可查看科学预览，但无权生成或更新候选方案。',{exact:true})).toBeVisible();
  await expect(capture).toBeDisabled();
  await expect(livePreview.getByText('灌溉：尚未评价',{exact:true})).toBeVisible();
  owner.field_grants=grants.filter(g=>g!=='READ_PRODUCTION_INPUTS');
  owner.revision++;
  await action('刷新生产方案').click();
  await expect(rect('生成候选方案前需核对').getByText(/无权读取本季生产资料或科学依据/)).toBeVisible();
  await expect(capture).toBeDisabled();await expect(livePreview).toHaveCount(0);
  await expect(seasonalBaseline.getByText(/当前暂无可核对的科学基准候选/)).toBeVisible();
  assert.equal(await count(),before);
  owner.field_grants=grants;
  owner.revision++;
  await action('刷新生产方案').click();
  await expect(capture).toBeEnabled();
 }
 await native.activate(p,1);generation=1;
 let first=await captureReviewedBasis(A,p,true);
 if(autonomousNativeProcess){
  // Parent performs only the initial manager-approved synthetic setup.
  // Then close the browser, actual session, listening server AND DB owner.
  const scope={...profile.scope,field_id:A,season_id:p.payload.season_id,program_id:p.payload.program_id};
  const delegation={scope,approval_ref:'TEST_ONLY-native-process-approval',principal_kind:'SERVICE',service_id:'TEST_ONLY-autonomous-scheduler',
   delegated_actor_id:'fdw_'+subject,owner_subject:subject,mapping_version:'fdw-local-mapping-v1',test_only:true,production_hold:true,
   valid_until_ms:Date.now()+180000,actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY']};
  owner.autonomous_service_grant={...structuredClone(delegation),status:'ACTIVE'};owner.revision++;
  const oldSession=token,logout=await app.inject({method:'POST',url:'/auth/logout',headers:{cookie:'geox_whole_test='+oldSession,'x-fdw-csrf':oldSession}});
  assert.equal(logout.statusCode,200);assert.equal(token,null);
  const exactPath='/api/v1/manager/fields/'+A+'/programs/'+p.payload.program_id+'?view=production-plan&fact_id='+p.fact_id;
  assert.equal((await app.inject({method:'GET',url:exactPath,headers:{cookie:'geox_whole_test='+oldSession}})).statusCode,401);
  const baseFactCount=Number((await query("SELECT count(*)::int n FROM public.facts WHERE source LIKE 'manager/field-program/%'")).rows[0].n);
  const inputPath=join(output,'TEST_ONLY-native-process-input.json');
  await writeFile(inputPath,JSON.stringify({test_only:true,production_hold:true,actual_customer_acceptance:false,dbPath:join(output,'TEST_ONLY-native-process-db'),scope,p,profile,subject,expires,delegation,virtualScenarioValidUntil:Date.now()+12*3600000,owner,nativeState:native.exportTestState(),baseFactCount}),{mode:0o600,flag:'wx'});
  await browser.close();await app.close();await db.close();parentResourcesClosed=true;
  const childScript=new URL('./manager_autonomous_native_process_fixture.mjs',import.meta.url).pathname;
  const launch=stage=>{const child=spawn(process.execPath,['--import','tsx',childScript,inputPath,stage],{stdio:['ignore','pipe','pipe']});let stdout='',stderr='',ended;
   child.stdout.on('data',x=>stdout+=x);child.stderr.on('data',x=>stderr+=x);
   const exit=new Promise((ok,bad)=>{child.once('error',bad);child.once('exit',(code,signal)=>{ended={code,signal};ok(ended);});});
   return {child,exit,get ended(){return ended;},get output(){return stdout+'\n'+stderr;}};
  };
  let child=launch('first');t.after(()=>{if(!child.ended)child.child.kill('SIGKILL');});
  const readyPath=join(output,'TEST_ONLY-native-process-first-ready.json'),until=Date.now()+30000;
  let firstReceipt;
  while(!firstReceipt&&!child.ended&&Date.now()<until){try{firstReceipt=JSON.parse(await readFile(readyPath,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}if(!firstReceipt)await new Promise(r=>setTimeout(r,25));}
  assert(firstReceipt,child.output.slice(-3000));assert.equal(firstReceipt.pid,child.child.pid);assert.equal(child.ended,undefined);
  // Actual independent process interruption, not a recreated JS object.
  child.child.kill('SIGKILL');const interrupted=await child.exit;assert.equal(interrupted.signal,'SIGKILL');
  child=launch('resume');
  const timer=setTimeout(()=>{if(!child.ended)child.child.kill('SIGKILL');},30000);
  let resumed;try{resumed=await child.exit;}finally{clearTimeout(timer);}
  assert.equal(resumed.code,0,child.output.slice(-5000));
  const evidence=JSON.parse(await readFile(join(output,'TEST_ONLY-native-process-final.json'),'utf8'));
  assert.notEqual(evidence.first_pid,evidence.resumed_pid);assert.equal(evidence.first_pid,firstReceipt.pid);assert.equal(evidence.resumed_pid,child.child.pid);
  assert.equal(evidence.receipt.receipt_id,firstReceipt.receipt_id);assert.equal(evidence.model_runs,1);assert.equal(evidence.modeled_effect_applications,1);
  assert.equal(evidence.afterFactCount,baseFactCount);assert.equal(evidence.history.at(-1).state,'STOPPED');assert.equal(evidence.interactive_operations_after_setup,0);
  assert.equal(evidence.native_BLine_receipt,false);assert.equal(evidence.actual_operating_fact_written,false);
  console.log('PASS_MANAGER_CLOSED_INDEPENDENT_NATIVE_PROCESS_SIGKILL_RESTART_REPLAY_TEST_ONLY');
  return;
 }
 if(autonomousReferenceLoop){
  // Test fixture setup is complete. No browser or manager interaction during
  // the subsequent backend ticks. A separate explicit fixture delegation
  // is used after logout, not real FDW service identity issuance.
  await browser.close();
  const scope={...profile.scope,field_id:A,season_id:p.payload.season_id,program_id:p.payload.program_id};
  const checkpoint=join(output,'autonomous-reference-checkpoint.json'),history=[];
  const loadCheckpoint=async()=>{try{return JSON.parse(await readFile(checkpoint,'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}};
  // Explicit isolated delegation is established once during setup, separate
  // from the manager browser. End the actual fixture session before any tick.
  const managerSession=token;
  const delegation={scope,approval_ref:'isolated-autonomous-observation-test',principal_kind:'SERVICE',service_id:'TEST_ONLY-autonomous-scheduler',
   delegated_actor_id:'fdw_'+subject,owner_subject:subject,mapping_version:'fdw-local-mapping-v1',test_only:true,production_hold:true,
   valid_until_ms:Date.now()+180000,actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY']};
  owner.autonomous_service_grant={...structuredClone(delegation),status:'ACTIVE'};
  owner.revision++;
  const makeService=()=>autonomousNativeReader?createNativeAutonomousReaderFixture({pool,scope,programFactId:p.fact_id,delegation,readOwner:()=>owner,sources:{...native.sources},profile}):createIsolatedAutonomousPlanReadFixture({pool,scope,programFactId:p.fact_id,delegation,readOwner:()=>owner,sources:{...native.sources}});
  let service=makeService();
  const logout=await app.inject({method:'POST',url:'/auth/logout',headers:{cookie:'geox_whole_test='+managerSession,'x-fdw-csrf':managerSession}});
  assert.equal(logout.statusCode,200);assert.equal(token,null);
  const formerPath='/api/v1/manager/fields/'+A+'/programs/'+p.payload.program_id+'?view=production-plan&fact_id='+p.fact_id;
  assert.equal((await app.inject({method:'GET',url:formerPath,headers:{cookie:'geox_whole_test='+managerSession}})).statusCode,401);
  if(autonomousNativeReader)await service.assertRejections(managerSession);
  else{assert.equal((await service.inject('GET',service.exactPath,managerSession)).statusCode,403);
   assert.equal((await service.inject('POST',service.exactPath)).statusCode,403);
   assert.equal((await service.inject('GET',service.exactPath.replace(A,'another-field'))).statusCode,403);
   assert.equal((await service.inject('GET',service.exactPath.replace(p.fact_id,'another-version'))).statusCode,403);}
  assert.equal(await service.grantCurrent(),true);
  owner.autonomous_service_grant.valid_until_ms=Date.now()-1;assert.equal(await service.grantCurrent(),false);
  owner.autonomous_service_grant.valid_until_ms=delegation.valid_until_ms;assert.equal(await service.grantCurrent(),true);
  const grantCurrent=()=>service.grantCurrent();
  let unavailable=false,reads=0,lastPreview=null;
  const readSnapshot=async()=>{
   if(unavailable)throw Error('TEST_ONLY observation disconnected');
   reads++;const snapshot=await service.readSnapshot();lastPreview=snapshot.production_plan.sources.current_science_preview;return snapshot;
  };
  const persist=async(expected,next)=>{assert.equal((await loadCheckpoint())?.revision??0,expected);await writeFile(checkpoint+'.tmp',JSON.stringify(next));await rename(checkpoint+'.tmp',checkpoint);history.push(next);};
  const window={scope,approval_ref:delegation.approval_ref,valid_until_ms:delegation.valid_until_ms,interval_ms:1000,test_only:true,production_hold:true};
  const ports={clock:()=>Date.now(),grantCurrent,readSnapshot,readCheckpoint:loadCheckpoint,persist};
  let loop=createManagerAutonomousReferenceLoopV1(window,ports),serviceFinished=false;const drivers=[];
  autonomousCleanup=async()=>{loop.stop();for(const d of drivers){d.stop();await d.settled();}if(!serviceFinished)await service.close();};
  const before=(await query("SELECT count(*)::int n FROM public.facts WHERE source LIKE 'manager/field-program/%'")).rows[0].n;
  // Reuse the actual raw -> device observation ingestion route's service.
  // It explicitly excludes SIMULATED_DEV_ONLY from formal Stage-1. A separate
  // fixture-only root-zone simulator supplies its own scenario truth; these
  // point samples are not promoted as actual field root-zone measurements.
  await db.exec(await readFile(new URL('../db/migrations/2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql',import.meta.url),'utf8'));
  await db.exec('CREATE TABLE IF NOT EXISTS device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id))');
  const sourceEvents=[];let lastTs=0;
  const simulatedObservation=async(n,soilPct)=>{
   assert(await grantCurrent());const ts=Math.max(Date.now(),lastTs+1);lastTs=ts;
   const ctx={source:'autonomous-isolated-native-simulator',...profile.scope,field_id:A,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'};
   const station=await ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id:'TEST_ONLY-weather-station',metric:'air_temperature',value:24,unit:'celsius',ts_ms:ts},ctx);
   const soil=await ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id:'TEST_ONLY-rootzone-scenario-probe',metric:'soil_moisture',value:soilPct,unit:'percent',ts_ms:ts},ctx);
   const observed=(await query('SELECT record_json FROM public.facts WHERE fact_id=$1',[soil.observation.fact_id])).rows[0].record_json;
   assert.equal(observed.payload.source_lane,'SIMULATED_DEV_ONLY');assert.equal(observed.payload.formal_eligible,false);assert.equal(observed.payload.is_simulated,true);assert.equal(observed.entity.field_id,A);
   // Only this synthetic scenario defines homogeneous 0.30 field capacity,
   // 1000mm root zone, and ground truth moisture. No real point-to-root-zone
   // inference is established, and the original science consumes exact TEST_ONLY pairs.
   const depletion=Math.round((30-soilPct)*10);
   await native.activate(p,n,depletion);
   sourceEvents.push({station:station.observation.fact_id,soil:soil.observation.fact_id,synthetic_depletion_mm:depletion,test_only:true,formal_eligible:false});
   return soil.observation.fact_id;
  };
  const initial=await simulatedObservation(2,25);
  let result=await loop.tick(initial);assert.equal(result.state,'WAIT');assert.equal(result.reason,'BELOW_REFERENCE_THRESHOLD_RECHECK');assert(result.next_check_at_ms>result.checked_at_ms);
  assert.equal(await loop.tick(initial),null);
  // Real backend timer automatically rechecks after persisted next_check,
  // without a click, fetch from a page, or a new simulated event.
  let loopError;loop.start(e=>{loopError=e;});
  const limit=Date.now()+5000;
  while(history.length<2&&!loopError&&Date.now()<limit)await new Promise(r=>setTimeout(r,50));
  assert.equal(loopError,undefined);assert.equal(history.length,2);assert.equal(history[1].state,'WAIT');assert.equal(history[1].source_event_ref,initial);
  loop.stop();loop=createManagerAutonomousReferenceLoopV1(window,ports);
  const dry=await simulatedObservation(3,23);
  if(!autonomousRuntimeDriver){result=await loop.tick(dry);assert.equal(result.state,'REVIEW_REQUIRED');assert.equal(result.reason,'IRRIGATION_REFERENCE_DOSE_NOT_ESTABLISHED');assert.deepEqual(result.candidate_ids,['IRRIGATION_REVIEW']);}
  let virtualReceipt=null,modeledEffect=null,activeDriver=null,driverNotify=null,driverWait=null;
  if(autonomousProductTrial)productTrialRead=async request=>{
   const exact={...scope,program_fact_id:p.fact_id};if(digest(request.scope)!==digest(exact)||request.actor_id!=='fdw_'+subject)return null;
   const item=await loadCheckpoint();if(!item)return null;
   return {scope:exact,approval_ref:delegation.approval_ref,valid_until_ms:delegation.valid_until_ms,checkpoint:item,receipt:await readFile(join(output,'autonomous-virtual-irrigation-journal.json'),'utf8').then(JSON.parse).then(j=>j.status==='RECORDED'?j.receipt:null).catch(e=>{if(e.code==='ENOENT')return null;throw e;}),test_only:true,physical_execution:false};
  };
  if(autonomousVirtualExecution){
   // Dose is a separate explicitly authorized VIRTUAL scenario policy, not
   // an ADR-calculated dose. The existing scientific reference only triggers
   // review; simulation respects the exact method upper bound and plan limit.
   const bound=autonomousRuntimeDriver?null:(()=>{const options=lastPreview.irrigation_method_comparison,method=options.options.find(x=>x.facility_ref==='test-facility'&&x.gross_upper_bound_mm===87.5);assert(method);assert.equal(options.plan_daily_limit_mm,85);return {program_fact_id:p.fact_id,candidate_id:'IRRIGATION_REVIEW',action_authority:false,test_only:true,gross_upper_bound_mm:method.gross_upper_bound_mm,plan_daily_limit_mm:options.plan_daily_limit_mm,facility_ref:method.facility_ref};})();
   const grant={scope,approval_ref:window.approval_ref,grant_ref:'TEST_ONLY-virtual-farm-irrigation-policy',valid_until_ms:Date.now()+12*3600000,
    evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',physical_execution:false,production_hold:true,allowed_gross_depth_mm:30,area_m2:200000,flow_lpm:12500,efficiency:.8,
    available_water_m3:7000,water_price_currency:'EUR',water_price_per_m3:.23,resource_ref:'TEST_ONLY-reservoir-availability',price_ref:'TEST_ONLY-price-voucher',binding_ref:'virtual-pump-binding',device_id:'virtual-pump',valve_id:'virtual-valve'};
   const journal=join(output,'autonomous-virtual-irrigation-journal.json');
   const readJournal=async()=>{try{return JSON.parse(await readFile(journal,'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}};
   const saveJournal=async j=>{await writeFile(journal+'.tmp',JSON.stringify(j));await rename(journal+'.tmp',journal);};
   let finished=0;
   const executionPorts={clock:Date.now,grantCurrent:async g=>g.grant_ref===grant.grant_ref&&await grantCurrent(),
    async claim(receiptId){const j=await readJournal();if(j){if(j.receipt_id!==receiptId||!j.receipt)return {status:'UNKNOWN'};return {status:'RECORDED',receipt:j.receipt};}await saveJournal({receipt_id:receiptId,status:'CLAIMED'});return {status:'CLAIMED'};},
    async finish(receipt){const j=await readJournal();assert.equal(j.receipt_id,receipt.receipt_id);assert.equal(j.status,'CLAIMED');assert.equal(j.receipt,undefined);finished++;await saveJournal({receipt_id:receipt.receipt_id,status:'RECORDED',receipt});}};
   let effectiveMm,expectedDepletion;
   if(autonomousRuntimeDriver){
    // Instead of explicitly invoking the virtual model or the followup tick,
    // a subscribed headless runtime recovers the persisted review, resolves
    // scenario evidence, and consumes a modeled receipt automatically.
    const outcomes=[];let available=1000,applyEnabled=false,driverError,notifySource=null;
    const waitFor=async predicate=>{const until=Date.now()+5000;while(!predicate()&&!driverError&&Date.now()<until)await new Promise(r=>setTimeout(r,10));assert.equal(driverError,undefined);assert(predicate(),'AUTONOMOUS_RUNTIME_TIMEOUT');};
    const makeRuntime=()=>{const driver=createManagerAutonomousVirtualRuntimeV1(window,{reference:ports,virtual:executionPorts,
     async resolveVirtualInputs(decision){
      const fresh=await service.readSnapshot(),pv=fresh.production_plan.sources.current_science_preview,methods=pv.irrigation_method_comparison;
      const selected=methods.options.find(x=>x.facility_ref==='test-facility'&&x.gross_upper_bound_mm===87.5);assert(selected);assert.equal(methods.plan_daily_limit_mm,85);
      assert.equal(fresh.program_fact_id,decision.program_fact_id);
      return {bound:{program_fact_id:decision.program_fact_id,candidate_id:'IRRIGATION_REVIEW',action_authority:false,test_only:true,gross_upper_bound_mm:selected.gross_upper_bound_mm,plan_daily_limit_mm:methods.plan_daily_limit_mm,facility_ref:selected.facility_ref},grant:{...grant,available_water_m3:available}};
     },
     async applyModeledReceipt(receipt){
      if(!applyEnabled)return null; // deterministic simulated interruption before world update
      assert.equal(receipt.receipt_id,virtualReceipt.receipt_id);
      effectiveMm=receipt.simulation.effective_target_l/grant.area_m2;expectedDepletion=70-effectiveMm;
      const followup=await simulatedObservation(4,30-expectedDepletion/10);
      return followup;
     },
     subscribe(fn){assert.equal(notifySource,null);notifySource=fn;return ()=>{notifySource=null;};},
     onOutcome(o){outcomes.push(o);},onError(e){driverError=e;}
    });drivers.push(driver);return driver;};
    loop.stop();let driver=makeRuntime();driver.start();notifySource(dry);await waitFor(()=>outcomes.length>=1);await driver.settled();
    assert.equal(outcomes[0].status,'HOLD');assert.equal(outcomes[0].reason,'SIMULATED_WATER_SHORTFALL');assert.equal(await readJournal(),null);
    // A virtual supply event makes the authorized scenario executable.
    available=7000;notifySource('TEST_ONLY-virtual-reservoir-updated');await waitFor(()=>outcomes.length>=2);await driver.settled();
    const exec=outcomes[1];assert.equal(exec.status,'SIMULATED',JSON.stringify(exec));virtualReceipt=exec.receipt;assert.equal(finished,1);
    driver.stop();await driver.settled();
    // Recreate the autonomous service before applying the receipt to the
    // virtual world. It must recover that exact receipt and automatically
    // produce the next observation, without another login or model execution.
    const oldCredentialRef=service.credentialRef;await service.close();service=makeService();assert.notEqual(service.credentialRef,oldCredentialRef);assert.equal(token,null);
    applyEnabled=true;driver=makeRuntime();driver.start();await waitFor(()=>history.at(-1)?.state==='WAIT');await driver.settled();
    assert.equal(outcomes[2].status,'REPLAY');assert.deepEqual(outcomes[2].receipt,virtualReceipt);assert.equal(finished,1);
    assert.equal(history.at(-1).reason,'BELOW_REFERENCE_THRESHOLD_RECHECK');activeDriver=driver;driverNotify=ref=>notifySource?.(ref);driverWait=waitFor;
   }else{
    const insufficient=await runAutonomousVirtualIrrigationV1(result,bound,{...grant,available_water_m3:1000},executionPorts);
    assert.equal(insufficient.status,'HOLD');assert.equal(insufficient.reason,'SIMULATED_WATER_SHORTFALL');assert.equal(await readJournal(),null);
    const exec=await runAutonomousVirtualIrrigationV1(result,bound,grant,executionPorts);assert.equal(exec.status,'SIMULATED',JSON.stringify(exec));virtualReceipt=exec.receipt;
    const oldCredentialRef=service.credentialRef;loop.stop();await service.close();service=makeService();
    assert.notEqual(service.credentialRef,oldCredentialRef);assert.equal(token,null);
    loop=createManagerAutonomousReferenceLoopV1(window,ports);
    assert.deepEqual(await loadCheckpoint(),result);
    const replay=await runAutonomousVirtualIrrigationV1(result,bound,grant,executionPorts);assert.equal(replay.status,'REPLAY');assert.deepEqual(replay.receipt,virtualReceipt);assert.equal(finished,1);
    effectiveMm=virtualReceipt.simulation.effective_target_l/grant.area_m2;expectedDepletion=70-effectiveMm;
    const followup=await simulatedObservation(4,30-expectedDepletion/10);
    const next=await loop.tick(followup);assert.equal(next.state,'WAIT');assert.equal(next.reason,'BELOW_REFERENCE_THRESHOLD_RECHECK');
   }
   assert.equal(virtualReceipt.simulation.actual_metered_volume_l,null);assert.equal(virtualReceipt.simulation.physical_execution,false);
   assert(Math.abs(virtualReceipt.cost.modeled_water_m3-6000)<1e-7);assert.equal(virtualReceipt.cost.modeled_total,1380);assert.equal(virtualReceipt.cost.actual_cost,null);assert(Math.abs(virtualReceipt.remaining_virtual_water_m3-1000)<1e-7);
   const day=lastPreview.reference_summary.irrigation_days[0];assert.equal(day.depletion_mm,expectedDepletion);
   modeledEffect={reference_before_mm:70,modeled_effective_mm:effectiveMm,reference_after_mm:day.depletion_mm,within_reference_threshold:true,virtual_receipt_id:virtualReceipt.receipt_id,effect_verified_in_simulator_only:true,actual_field_effect:null};
  }
  // Simulated disconnection is not a zero reading nor an executable dose.
  unavailable=true;
  if(activeDriver){driverNotify('synthetic-disconnected');await driverWait(()=>history.at(-1)?.reason==='SOURCE_OR_CONNECTION_UNAVAILABLE');await activeDriver.settled();result=history.at(-1);}
  else result=await loop.tick('synthetic-disconnected');
  assert.equal(result.state,'WAIT');assert.equal(result.reason,'SOURCE_OR_CONNECTION_UNAVAILABLE');
  unavailable=false;const reconnected=await simulatedObservation(autonomousVirtualExecution?5:4,autonomousVirtualExecution?25.4:25);
  if(activeDriver){driverNotify(reconnected);await driverWait(()=>history.at(-1)?.source_event_ref===reconnected);await activeDriver.settled();result=history.at(-1);}
  else result=await loop.tick(reconnected);
  assert.equal(result.state,'WAIT');
  const n=reads;owner.autonomous_service_grant.status='REVOKED';owner.revision++;
  if(activeDriver){driverNotify('synthetic-revoked');await driverWait(()=>history.at(-1)?.state==='STOPPED');await activeDriver.settled();result=history.at(-1);driverNotify('synthetic-after-revoke');await activeDriver.settled();activeDriver.stop();}
  else{result=await loop.tick('synthetic-revoked');assert.equal(await loop.tick('synthetic-after-revoke'),null);}
  assert.equal(result.state,'STOPPED');assert.equal(result.next_check_at_ms,null);assert.equal(reads,n);
  loop.stop();if(autonomousNativeReader){assert.equal(await service.grantCurrent(),false);await assert.rejects(service.readSnapshot(),/AUTONOMOUS_NATIVE_DELEGATION_DENIED/);assert(service.identityReads()>0);}else assert.equal((await service.inject('GET',service.exactPath)).statusCode,403);await service.close();serviceFinished=true;const after=(await query("SELECT count(*)::int n FROM public.facts WHERE source LIKE 'manager/field-program/%'")).rows[0].n;
  assert.equal(after,before);assert(history.every(h=>h.test_only&&h.production_hold&&!h.action_authority&&!h.physical_execution));assert.equal(history.length,autonomousRuntimeDriver?8:autonomousVirtualExecution?7:6);assert.equal(sourceEvents.length,autonomousVirtualExecution?4:3);
  const plan=await query("SELECT fact_id FROM public.facts WHERE fact_id=$1",[p.fact_id]);assert.equal(plan.rows[0].fact_id,p.fact_id);
  await writeFile(join(output,'autonomous-reference-evidence.json'),JSON.stringify({scope,background_browser_closed:true,manager_session_logged_out:true,autonomous_virtual_runtime_driver:autonomousRuntimeDriver,autonomous_native_reader:autonomousNativeReader,isolated_service_delegation:true,isolated_service_recreated_without_login:autonomousVirtualExecution,real_service_identity_issued:false,interactive_operations_after_setup:null,intervention_measurement_status:'LEGACY_DRIVER_NO_COMPLETE_MANAGER_WINDOW',history,sourceEvents,reads,physical_execution:false,simulation_execution:!!virtualReceipt,virtualReceipt,modeledEffect,native_BLine_receipt:false,actual_operating_fact_written:false,real_resource_availability:false,production_hold:true,test_only:true,base_fact_count:before,manager_plan_fact_count_after:after},null,2));
  if(autonomousProductTrial){
   // The closed-browser worker has ended. Reopen the original product as a
   // read-only verifier only; no human action caused the previous decisions.
   // The independent synthetic directory used a fixture-only extra key,
   // not part of the exact manager policy schema. It was already revoked
   // and the service closed above; detach it before normal manager checks.
   assert.equal(owner.autonomous_service_grant.status,'REVOKED');delete owner.autonomous_service_grant;
   owner.field_grants=owner.field_grants.filter(g=>g.startsWith('READ_'));owner.create_status='REVOKED';owner.revision++;
   browser=await chromium.launch({executablePath:process.env.GEOX_TEST_CHROMIUM??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
   const reviewCtx=await browser.newContext({viewport:{width:1440,height:1000}});await reviewCtx.route('**/*',r=>r.request().url().startsWith(address+'/')?r.continue():r.abort());
   const review=await reviewCtx.newPage();review.setDefaultTimeout(15000);await review.goto(address+'/manager/decisions');
   await review.getByRole('link',{name:'经理登录'}).click();
   await review.getByRole('region',{name:'田块目录',exact:true}).getByRole('button',{name:/TEST_ONLY 田块 A/}).click().catch(async e=>{console.log('PRODUCT_TRIAL_REVIEW_DEBUG',(await review.locator('body').innerText()).slice(0,1800));throw e;});
   await review.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'生产季计划',exact:true}).click();
   await review.getByLabel('已有经营计划').selectOption(p.payload.program_id);
   const view=review.getByRole('region',{name:'系统自主运行状态',exact:true});
   await expect(view.getByText('已经停止：自主运行已停止',{exact:true})).toBeVisible();
   await expect(view.getByLabel('模拟作业结果')).toContainText(/6[,.]?000 m³/);await expect(view.getByLabel('模拟作业结果')).toContainText(/1[,.]?380 EUR/);
   await expect(view.getByText(/隔离设备模型（无原生回执）/)).toBeVisible();await expect(view.getByRole('button')).toHaveCount(0);
   const result=await review.evaluate(async({field,program,fact})=>{const r=await fetch('/api/v1/manager/fields/'+field+'/programs/'+program+'?view=production-plan&fact_id='+fact);return {status:r.status,item:(await r.json()).item};},{field:A,program:p.payload.program_id,fact:p.fact_id});
   assert.equal(result.status,200);assert.equal(result.item.fact_id,p.fact_id);
   const v=result.item.production_plan.autonomous_status;
   assert.equal(v.lane,'ISOLATED_MODEL_TEST_ONLY');assert.equal(v.state,'STOPPED');assert.deepEqual(v.model_receipt,{water_m3:6000,estimated_cost:1380,currency:'EUR',actual_cost:null,native_receipt:false});
   assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE source LIKE 'manager/field-program/%'")).rows[0].n,before);
   await review.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'方案概览',exact:true}).click();
   const overviewStatus=review.getByRole('region',{name:'系统自主运行状态',exact:true});await expect(overviewStatus.getByLabel('模拟作业结果')).toBeVisible();await overviewStatus.scrollIntoViewIfNeeded();
   await review.screenshot({path:join(output,'TEST_ONLY-autonomous-product-status.png'),fullPage:false});
   await writeFile(join(output,'TEST_ONLY-autonomous-product-trial.json'),JSON.stringify({status:'PASS_AUTONOMOUS_PRODUCT_ORIGINAL_PLAN_MODEL_READ_TEST_ONLY',program_fact_id:p.fact_id,same_original_product:true,manager_actions_during_background:null,intervention_measurement_status:'LEGACY_DRIVER_NO_COMPLETE_MANAGER_WINDOW',manager_reopened_after_stop:true,read_only:true,runtime:v,sourceEvents:sourceEvents.length,native_BLine_receipt:false,actual_operating_fact_written:false,physical_execution:false,production_hold:true,test_only:true},null,2));
   console.log('PASS_AUTONOMOUS_PRODUCT_ORIGINAL_PLAN_MODEL_READ_TEST_ONLY');
  }
  console.log(autonomousVirtualExecution?'PASS_AUTONOMOUS_VIRTUAL_SCENARIO_RESOURCE_GATE_MODEL_RECEIPT_DEDUPE_COST_NEXT_RECHECK_TEST_ONLY':'PASS_AUTONOMOUS_REFERENCE_BROWSER_CLOSED_WAIT_CHANGE_UNKNOWN_REVOKE_CHECKPOINT_NO_EXECUTION_TEST_ONLY');return;
 }
 assert.equal(science(first).results.nitrogen.candidate.effective_n_kg_ha,110);
 await expect(seasonalBaseline.getByText(/已有 [1-9]\d* 项科学参考候选/)).toBeVisible();
 await expect(seasonalBaseline.getByText(/单项需求参考/).first()).toBeVisible();
 await expect(seasonalBaseline.getByText(/尚无适用的科学计算入口/).first()).toBeVisible();
 console.log('PASS_FIRST_LAYER_BASELINE_REFERENCE_BEFORE_RESOURCE_WITH_EXPLICIT_UNRANKED_GAPS_TEST_ONLY');
 assert.equal(science(first).results.irrigation.candidate_work.length,1);
 assert.equal(science(first).results.irrigation.gross_depth_mm,null);
 const methods=rect('灌溉方式用水比较');
 await expect(nutrients.getByText(/剩余有效氮参考：110 kg N\/ha/)).toBeVisible();
 await expect(nutrients.getByText(/剩余行施磷参考：13 kg P₂O₅\/ha/)).toBeVisible();
 await expect(nutrients.getByText(/籽粒收获预计带走的钾：42.5 kg K₂O\/ha/)).toBeVisible();
 await expect(nutrients.getByText(/籽粒钾平衡缺口：32.5 kg K₂O\/ha/)).toBeVisible();
 await expect(nutrients.getByText(/平衡缺口不是施肥剂量/)).toBeVisible();
 await expect(windowReference.getByText(/亏缺 70 mm.*达到或超过阈值/)).toBeVisible();
 await expect(windowReference.getByText(/不是田间实测.*或灌溉剂量/)).toBeVisible();
 assert.equal(science(first).results.phosphorus_potassium.potassium.grain_recommended_dose_kg_k2o_ha,null);
 assert.equal(science(first).candidates.some(x=>x.source==='potassium'),false);
 await expect(methods.getByText(/滴灌：补水上限 87.5 mm/)).toBeVisible();
 await expect(methods.getByText(/喷灌：补水上限 100 mm/)).toBeVisible();
 await expect(methods.getByText(/本计划每日灌溉上限：85 mm/)).toBeVisible();
 await expect(methods.getByText(/滴灌.*供水条件待核.*超出计划每日上限 2.5 mm/)).toBeVisible();
 await expect(methods.getByText(/喷灌.*供水条件待核.*超出计划每日上限 15 mm/)).toBeVisible();
 // Use the same ordinary manager form, then verify the two methods share the
 // same explicitly declared facility, but only one is within its capacity.
 await action('核对实际生产资料').click();
 await action('实际供水资料').click();
 const water=rect('实际供水资料');
 await water.getByRole('button',{name:'录入资料',exact:true}).click();
 const waterFields={'供水设施名称或原始编号':'test-facility','供水来源':'TEST_ONLY 工作区泵站',
   '供水流量 m³/h':'750','每日可供水小时':'24','覆盖面积 ha':'20',
   '可供水开始日期':day(0),'可供水结束日期':day(5),'资料来源或凭证名称':'TEST_ONLY 泵站声明',
   '资料日期':day(0),'本次更正原因':'TEST_ONLY 补登记供水'};
 for(const [name,value] of Object.entries(waterFields))await water.getByLabel(name,{exact:true}).fill(value);
 const waterSaved=apiResponse('POST','/'+p.payload.season_id+'/production-inputs');
 await water.getByRole('button',{name:'保存资料',exact:true}).click();await waterSaved;
 await expect(water.getByText('已保存并回读确认')).toBeVisible();
 await action('返回当前生产计划').click();
 await expect(methods.getByText(/滴灌.*未超过声明容量.*超出计划每日上限 2.5 mm/)).toBeVisible();
 await expect(methods.getByText(/喷灌.*超出声明容量 2,000 m³.*超出计划每日上限 15 mm/)).toBeVisible();
 first=await captureReviewedBasis(A,p,false);

 const stage=rect('耕种前准备计划');
 const save=async(name,day,btn)=>{
  const card=stage.locator('article').filter({has:page.getByText(name,{exact:true})});
  await expect(card).toBeVisible();
  await card.getByRole('button',{name:btn,exact:true}).click();
  const form=card.getByRole('region',{name:'经理工作安排'});
  await form.getByLabel('经理安排开始日期').fill(day);await form.getByLabel('经理安排结束日期').fill(day);
  if(!continuous&&name==='基肥方案 · 氮素参考'){
   const before=(await query("SELECT count(*)::int AS n FROM public.facts")).rows[0].n;
   const scenario=form.getByRole('region',{name:'第二层：保存前资源比较'});
   const response=page.waitForResponse(r=>r.request().method()==='GET'&&r.url().includes('scenario_candidate_id=N_BASE_REFERENCE'));
   await scenario.getByRole('button',{name:'核对候选资源条件'}).click();
   const raw=await response,body=await raw.json();
   assert.equal(raw.status(),200,JSON.stringify(body));assert.equal(body.ok,true);
   const data=body.item.production_plan.proposed_resource_scenario;
   assert.equal(data.status,'COMPARISON_ONLY');assert.equal(data.action_authority,false);
   assert.equal(data.candidate_id,'N_BASE_REFERENCE');assert.equal(data.window.start_date,day);
   assert.equal(data.comparison.stock_comparison.declared_count_kg,6500);
   assert.ok(data.comparison.stock_comparison.gap_kg>0);
   assert.equal(data.comparison.stock_comparison.actual_available_kg,null);
   assert.equal(data.comparison.stock_comparison.actual_gap_kg,null);
   await expect(scenario.getByText(/申报库存 6,500 kg；申报缺口/)).toBeVisible();
   await expect(scenario.getByText(/已按当前版本比较，尚未保存、分配或执行/)).toBeVisible();
   assert.equal((await query("SELECT count(*)::int AS n FROM public.facts")).rows[0].n,before);
   const stale=await page.evaluate(async u=>{const url=new URL(u);url.searchParams.set('scenario_basis_fact_id','wrong-basis');const r=await fetch(url);return {http:r.status,scenario:(await r.json()).item?.production_plan?.proposed_resource_scenario};},raw.url());
   assert.equal(stale.http,200);assert.deepEqual(stale.scenario,{status:'EXACT_CURRENT_CANDIDATE_REQUIRED',action_authority:false});
   const later=new Date(Date.parse(day)+86400000).toISOString().slice(0,10);
   await scenario.getByText('比较另一个作业时间（可选）',{exact:true}).click();
   await scenario.getByLabel('备选开始日期').fill(later);
   await scenario.getByLabel('备选结束日期').fill(later);
   const altReply=page.waitForResponse(r=>r.request().method()==='GET'&&r.url().includes('scenario_candidate_id=N_BASE_REFERENCE')&&new URL(r.url()).searchParams.get('scenario_start')===later);
   await scenario.getByRole('button',{name:'比较两个作业时间'}).click();
   const alt=(await (await altReply).json()).item.production_plan.proposed_resource_scenario;
   assert.equal(alt.resource_source_fact_id,data.resource_source_fact_id);
   assert.equal(alt.basis_fact_id,data.basis_fact_id);
   assert.equal(alt.window.start_date,later);
   assert.equal(alt.comparison.stock_comparison.required_kg,data.comparison.stock_comparison.required_kg);
   await expect(scenario.getByRole('region',{name:'两个工作时间资源对照'})).toBeVisible();
   assert.equal((await query("SELECT count(*)::int AS n FROM public.facts")).rows[0].n,before);
   await scenario.getByRole('button',{name:'采用备选日期（仅草案）'}).click();
   await expect(form.getByLabel('经理安排开始日期')).toHaveValue(later);
   await expect(form.getByLabel('经理安排结束日期')).toHaveValue(later);
   await form.getByLabel('经理安排开始日期').fill(day);
   await form.getByLabel('经理安排结束日期').fill(later);
   await expect(scenario.getByText(/已按当前版本比较，尚未保存、分配或执行/)).toHaveCount(0);
   await form.getByLabel('经理安排结束日期').fill(day);
   assert.equal((await query("SELECT count(*)::int AS n FROM public.facts")).rows[0].n,before);
   console.log('PASS_UNSAVED_SCIENCE_CANDIDATE_RESOURCE_COMPARISON_READ_ONLY_TEST_ONLY');
  }
  const ack=apiResponse('POST','/production-measures');
  await form.getByRole('button',{name:'保存候选工作草案',exact:true}).click();
  return (await (await ack).json()).item;
 };
 const sow=continuous?await save('播种方案 · 科学参考',day(1),'确认候选工作草案'):null;
 if(sow)assert.equal(sow.draft.production_measure.seed_rate_seeds_per_ha,87500);
 if(!continuous){
  const path='/api/v1/manager/fields/'+A+'/shared-resources';
  const needed=day(1);
  const base={source_kind:'MANAGER_DECLARATION',source_ref:'TEST_ONLY resource declaration',source_date:day(0),field_refs:[A],declared_commitments:null,
   availability:[{start:needed+'T08:00:00Z',end:needed+'T16:00:00Z',status:'AVAILABLE'}]};
  const people={...base,kind:'PERSONNEL',personnel_kind:'EMPLOYEE',existing_executor_ref:null,skills:null};
  const equipment={...base,kind:'EQUIPMENT',existing_device_ref:null,capacity:null,condition:'MAINTENANCE',applicable_measures:['BASE_FERTILIZATION']};
  const response=await page.evaluate(async({path,rows})=>{
   const auth=await (await fetch('/api/session')).json();
   const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json','x-fdw-csrf':auth.csrf},
    body:JSON.stringify({request_id:crypto.randomUUID(),expected_fact_id:null,correction_reason:null,resources:rows})});
   return {status:r.status,body:await r.json()};
  },{path,rows:[{...people,resource_id:'irrigation-staff',name:'TEST_ONLY 只做灌溉',applicable_measures:['IRRIGATION']},
   {...equipment,resource_id:'service-machine',name:'TEST_ONLY 维护设备'},
   {source_kind:base.source_kind,source_ref:base.source_ref,source_date:base.source_date,field_refs:base.field_refs,availability:null,kind:'STOCK',resource_id:'fertilizer-stock',name:'TEST_ONLY 肥料声明',product_label:'TEST_ONLY 27% N',lot_ref:'n-lot',location:null,quantity:6500,unit:'kg',counted_on:day(0)},
   {...people,resource_id:'fertilizer-staff',name:'TEST_ONLY 基肥人员',applicable_measures:['BASE_FERTILIZATION'],
    declared_commitments:[{start:needed+'T10:00:00Z',end:needed+'T11:00:00Z',kind:'WORK',source_ref:'TEST_ONLY in use'}]}]});
  assert.equal(response.status,200,JSON.stringify(response));
  await action('刷新生产方案').click();
 }
 const n1=await save('基肥方案 · 氮素参考',day(1),'确认候选工作草案');
 const ir=await save('灌溉方案 · 科学参考',day(4),'确认候选工作草案');
 const measured=n=>n.draft.production_measure.product_rate_kg_per_ha;
 assert.equal(measured(n1),407.407407);assert.equal(ir.draft.production_measure.gross_depth_mm,null);
 if(!continuous){
  const saved=rect('已保存生产措施与反馈').locator('article').filter({has:page.getByText('基肥方案',{exact:true})});
  await expect(saved.getByText(/TEST_ONLY 只做灌溉.*登记用途不适用于本措施/)).toBeVisible();
  await expect(saved.getByText(/TEST_ONLY 维护设备.*设备登记状态不可投入本措施/)).toBeVisible();
  await expect(saved.getByText(/TEST_ONLY 基肥人员.*已有工作承诺时间重叠.*未分配/)).toBeVisible();
  await expect(saved.getByText(/已声明时间冲突.*TEST_ONLY in use/)).toBeVisible();
 }
 const nutrientComparison=rect('原肥料安排与当前科学参考'),irrigationReview=rect('灌溉安排与当前科学参考');
 await expect(nutrientComparison).toHaveCount(0);
 await expect(irrigationReview).toHaveCount(0);
 await screen('01-同计划氮素与灌溉参考.jpg');
 await native.activate(p,2);generation=2;
 await action('刷新生产方案').click();
 await expect(nutrients.getByText(/剩余有效氮参考：90 kg N\/ha/)).toBeVisible();
 await expect(savedReadout.getByText(/剩余有效氮参考：110 kg N\/ha/)).toBeVisible();
 await expect(savedReadout.getByText(/亏缺 70 mm.*达到或超过阈值/)).toBeVisible();
 await expect(savedReadout.getByText(/不能把已保存参考当作当前建议/)).toBeVisible();
 await expect(savedReadout.getByText(new RegExp(first.fact_id))).toBeVisible();
 await expect(nutrientComparison.getByText(/原安排：.*407.41 kg\/ha/)).toBeVisible();
 await expect(nutrientComparison.getByText(/当前参考：.*333.33 kg\/ha/)).toBeVisible();
 await expect(irrigationReview.getByText(/低于阈值.*不等于无需灌溉/)).toBeVisible();
 await expect(irrigationReview.getByText(/原安排及日期没有自动取消或修改/)).toBeVisible();
 if(!continuous){
  const beforeImpact=(await query("SELECT count(*)::int AS n FROM public.facts")).rows[0].n;
  await tab('工作安排');
  const affected=rect('需要核对的原工作');
  const nImpact=affected.locator('article').filter({hasText:'基肥方案'});
  const irImpact=affected.locator('article').filter({hasText:'灌溉方案'});
  await expect(nImpact.getByText('当前肥料参考与原安排不同',{exact:true})).toBeVisible();
  await expect(irImpact.getByText('当前水分参考低于阈值；不等于无需灌溉',{exact:true})).toBeVisible();
  await nImpact.getByRole('button',{name:'查看并核对原安排'}).click();
  await expect(nutrientComparison).toBeVisible();
  assert.equal((await query("SELECT count(*)::int AS n FROM public.facts")).rows[0].n,beforeImpact);
  console.log('PASS_CURRENT_PLAN_AFFECTED_WORK_DIRECT_REVIEW_NO_WRITE_TEST_ONLY');
 }

 const untouched=await query("SELECT record_json#>>'{payload,work_draft,declared_work_window,start_date}' AS old_date FROM public.facts WHERE fact_id=$1",[ir.fact_id]);
 assert.deepEqual(untouched.rows,[{old_date:day(4)}]);
 if(!continuous)await expect(page.getByLabel("新肥料候选库存比较")).toHaveCount(0);
 const fresh=await captureReviewedBasis(A,p,false);
 await expect(nutrients.getByText(/剩余有效氮参考：90 kg N\/ha/)).toBeVisible();
 await expect(windowReference.getByText(/亏缺 50 mm.*低于阈值/)).toBeVisible();
 assert.equal(science(fresh).results.nitrogen.candidate.effective_n_kg_ha,90);
 assert.equal(science(fresh).results.irrigation.candidate_work.length,0);
 await expect(methods).toHaveCount(0);
 assert.equal(science(fresh).results.irrigation.gross_depth_mm,null);
 if(!continuous){
  const comparison=page.getByLabel('新肥料候选库存比较');
  await expect(comparison).toContainText(day(1));
  await expect(comparison).toContainText(/需求 6[,.]?666[.,]67 kg/);
  await expect(comparison).toContainText(/申报库存 6,500 kg；申报缺口 166\.67 kg/);
  await expect(comparison).toContainText(/实际可用 未知；实际缺口 未知/);
  await expect(comparison).toContainText(/未修改原工作、未扣减库存/);
 }
 const n2=await save('基肥方案 · 氮素参考',day(6),'确认新的后继工作草案');
 assert.equal(measured(n2),333.333333);
 assert.notEqual(n1.draft.basis_fact_id,n2.draft.basis_fact_id);
 assert.equal(n1.draft.production_source_binding.science_candidate_id,"N_BASE_REFERENCE");
 assert.equal(n2.draft.production_source_binding.science_candidate_id,n1.draft.production_source_binding.science_candidate_id);
 const works=[n1,ir,n2,...(sow?[sow]:[])];
 const recorded=await query("SELECT record_json->'payload' AS record FROM public.facts WHERE fact_id=ANY($1::text[])",[works.map(x=>x.fact_id)]);
 assert.equal(recorded.rows.length,works.length);
 for(const work of works){assert.equal(work.draft.program_id,p.payload.program_id);assert.equal(work.draft.program_fact_id,p.fact_id);}
 await screen('02-科学条件变化后重新比较.jpg');
 const logout=apiResponse('POST','/auth/logout');
 await action('退出登录').click();await logout;
 await expect(page.getByRole('link',{name:'经理登录'})).toBeVisible();await login();await open('TEST_ONLY 田块 A');await planTab();
 await page.getByLabel('已有经营计划').selectOption(p.payload.program_id);
 await expect(savedReadout.getByText(/剩余有效氮参考：90 kg N\/ha/)).toBeVisible();
 await expect(savedReadout.getByText(/亏缺 50 mm.*低于阈值/)).toBeVisible();
 await expect(savedReadout.getByText(new RegExp(fresh.fact_id))).toBeVisible();
 const origin='/api/v1/manager/fields/'+A;
 const hits=await page.evaluate(async ({origin,program,original})=>{
  const works=await fetch(origin+'/programs/'+program+'/production-measures');
  const basis=await fetch(origin+'/decision-bases/'+original);
  return {works:(await works.json()).item,basis:(await basis.json()).item};
 },{origin,program:p.payload.program_id,original:first.fact_id});
 assert.equal(hits.works.length,works.length);
 assert.deepEqual(new Set(hits.works.map(x=>x.fact_id)),new Set(works.map(x=>x.fact_id)));
 assert.equal(science(hits.basis).results.nitrogen.candidate.effective_n_kg_ha,110);
 assert.equal(science(hits.basis).results.irrigation.candidate_work.length,1);
 assert.equal(Object.hasOwn(hits.basis.basis,'saved_science_reference'),false,'projection must not change persisted Basis');
 if(continuous){
   // Presentation-only isolated fixture over the real authorized plan GET:
   // persisted native reference integrity is separately checked by B11 CI.
   // No fake operation, receipt, resource or actual science result is saved.
   const projectionRoute=url=>url.pathname.endsWith("/programs/"+p.payload.program_id)&&url.searchParams.get("view")==="production-plan";
   const before=(await query("SELECT count(*)::int AS n FROM public.facts")).rows[0].n;
   const projection=async route=>{
    const response=await route.fetch();assert(response.ok());
    const body=await response.json(),m=body.item.production_plan.production_measures;
    const n=m.find(x=>x.fact_id===n2.fact_id),water=m.find(x=>x.fact_id===ir.fact_id);assert(n&&water);
    const mock=(original,state,candidate_id,revision)=>({...original,fact_id:'test-autonomous-'+state,feedback:null,manager_review_status:null,manager_review_summary:null,status:'AUTONOMOUS_REFERENCE_'+state,autonomous_reference:{state,candidate_id,plan_revision:revision,latest_recorded_revision:4,reference_status:'AWAIT_SCIENCE_WINDOW',conditional_window:null,test_only:true,action_authority:false,physical_execution:false}});
    m.push(mock(n,'LATEST_RECORDED_REFERENCE','N_BASE_REFERENCE',3),mock(n,'SUPERSEDED','N_BASE_REFERENCE',1),mock(water,'WITHDRAWN','IRRIGATION_REVIEW',2));
     body.item.production_plan.autonomous_status={state:'WAIT',reason:'BELOW_REFERENCE_THRESHOLD_RECHECK',checked_at_ms:Date.now(),next_check_at_ms:Date.now()+60000,recorded_revision:4,freshness:'LAST_RECORDED',test_only:true,action_authority:false,physical_execution:false};
    await route.fulfill({response,json:body});
   };
   await ctx.route(projectionRoute,projection);
   await action('刷新生产方案').click();
   const auto=rect('系统自动形成的生产参考');
   await expect(auto.getByText('基肥方案 · 最近记录的系统参考',{exact:true})).toBeVisible();
   await expect(auto.getByText('灌溉方案 · 系统已撤回',{exact:true})).not.toBeVisible();
   await auto.getByText('历史、替代与撤回记录（2）',{exact:true}).click();
   await expect(auto.getByText('灌溉方案 · 系统已撤回',{exact:true})).toBeVisible();
   await expect(auto.getByText('基肥方案 · 已由新参考替代',{exact:true})).toBeVisible();
   await expect(auto.getByRole('button')).toHaveCount(0);
   const runtimeStatus=rect('系统自主运行状态');await expect(runtimeStatus.getByText('最近记录：等待下次检查',{exact:true})).toBeVisible();await expect(runtimeStatus.getByText(/计划下次检查/)).toBeVisible();await expect(runtimeStatus.getByRole('button')).toHaveCount(0);
   await expect(rect('已保存生产措施与反馈').getByText('基肥方案 · 最近记录的系统参考',{exact:true})).toHaveCount(0);
   await ctx.unroute(projectionRoute,projection);await action('刷新生产方案').click();await expect(auto).toHaveCount(0);await expect(runtimeStatus).toHaveCount(0);
   assert.equal((await query("SELECT count(*)::int AS n FROM public.facts")).rows[0].n,before);
   console.log('PASS_B11_AUTONOMOUS_REFERENCE_BROWSER_PROJECTION_TEST_ONLY');
 }
 if(!continuous&&!qualifiedPdfPath){
   // Isolated browser projection fixture: exercise a valid scientific reference
   // with no confirmable candidate. Do not alter real persisted facts or assert
   // the synthetic absence of other candidate measures was a native model result.
   const productionPlanRoute=url=>url.pathname.endsWith("/programs/"+p.payload.program_id)&&url.searchParams.get("view")==="production-plan";
   const before=await query("SELECT count(*)::int AS n FROM public.facts");
   const routeReferenceOnly=async route=>{
     const response=await route.fetch();
     assert(response.ok());
     const body=await response.json(),preview=body.item.production_plan.sources.current_science_preview;
     assert.equal(preview.status,"CURRENT_REFERENCE_PREVIEW");
     assert(preview.reference_summary.irrigation_days.some(d=>d.threshold_status==="BELOW_RAW"));
     preview.candidates=[];
     await route.fulfill({response,json:body});
   };
   await ctx.route(productionPlanRoute,routeReferenceOnly);
   // Start from the manager's primary next action, not direct ADR navigation.
   const nextAction=rect("当前计划下一步").locator("button.gxPrimaryAction");
   await expect(nextAction).toHaveText("查看科学结果与缺少的资料");
   await expect(nextAction).toBeEnabled();
   await nextAction.click();
   const adr=rect("本季科学结论与下一步");
   await expect(adr.getByText(/已有科学参考结果，但当前未形成可供确认的措施候选/)).toBeVisible();
   await expect(adr.getByText(/亏缺 50 mm.*低于阈值/)).toBeVisible();
   await expect(adr.getByText(/不是田间实测、小时级触发时间或灌溉剂量/)).toBeVisible();
   await ctx.unroute(productionPlanRoute,routeReferenceOnly);
   await planTab();
   // Wait for the authorized return read before revoking; otherwise the
   // following revoke check can observe a request started before revocation.
   await expect(savedReadout.getByText(new RegExp(fresh.fact_id))).toBeVisible();
   assert.deepEqual((await query("SELECT count(*)::int AS n FROM public.facts")).rows,before.rows);
   console.log("PASS MANAGER_PRIMARY_NEXT_ACTION_TO_ADR_REFERENCE_WITHOUT_CANDIDATE_NO_WRITE");
   // The package's current method selection changes independently of the
   // original saved plan. Existing qualified sources and historical facts
   // remain intact; the manager sees a concrete next step rather than silence.
   const {registerSkillsV1Routes}=await import('../src/routes/skills_v1.ts');
   const adminApp=Fastify(),scope={tenant_id:profile.scope.tenant_id,project_id:profile.scope.project_id,group_id:profile.scope.group_id};
   const oldTokens=process.env.GEOX_TOKENS_JSON,oldRuntime=process.env.GEOX_RUNTIME_ENV;
   try{
    process.env.GEOX_RUNTIME_ENV='development';
    process.env.GEOX_TOKENS_JSON=JSON.stringify({version:'ao_act_tokens_v0',tokens:[{...scope,token:'isolated-method-maintainer',token_id:'isolated-method-token',actor_id:'isolated-method-actor',role:'admin',scopes:['skill.definition.write','skill.binding.write'],revoked:false}]});
    await db.exec(await readFile(new URL('../db/migrations/2026_04_30_security_audit_event_v1.sql',import.meta.url),'utf8'));
    registerSkillsV1Routes(adminApp,pool);
    const originalCrop=p.payload.crop_skill_snapshot;assert.equal(originalCrop.crop_code,'CORN');
    const methods={thermal_method_id:originalCrop.thermal_method_id,reviewed_sowing_adapter:originalCrop.reviewed_sowing_adapter,production_science_adapter:originalCrop.production_science_adapter};
    const install=async(version,expected,selected)=>{
      const payload={schema:'geox.manager.crop-package.v1',action:'install',scope,crop_code:'CORN',version,expected_binding_fact_id:expected,reason:'TEST_ONLY method selection',descriptor:{crop_code:'CORN',label:originalCrop.label,products:originalCrop.products,methods:selected}};
      const response=await adminApp.inject({method:'POST',url:'/api/v1/skill/register',headers:{authorization:'Bearer isolated-method-maintainer'},payload});assert.equal(response.statusCode,201,response.body);return response.json().item;
    };
    const narrowed=await install('reviewed-2',null,{...methods,reviewed_sowing_adapter:null});
    await page.reload();await open('TEST_ONLY 田块 A');await planTab();await page.getByLabel('已有经营计划').selectOption(p.payload.program_id);
    await expect(page.getByText(/作物的科学方法已经更新。历史计划保留原来的依据/)).toBeVisible();
    await expect(action('更新原计划依据')).toBeEnabled();
    await action('更新原计划依据').click();await expect(action('保存新版本')).toBeVisible();
    await action('收起生产目标编辑').click();
    const retained=await page.evaluate(async({origin,id})=>(await fetch(origin+'/decision-bases/'+id).then(r=>r.json())).item,{origin,id:first.fact_id});
    assert.equal(science(retained).results.nitrogen.candidate.effective_n_kg_ha,110);
    assert.equal(science(retained).results.irrigation.candidate_work.length,1);
    await install('reviewed-3',narrowed.binding_fact_id,methods);
    await page.reload();await open('TEST_ONLY 田块 A');await planTab();await page.getByLabel('已有经营计划').selectOption(p.payload.program_id);
    await expect(page.getByText(/作物的科学方法已经更新。历史计划保留原来的依据/)).toHaveCount(0);
    await expect(savedReadout.getByText(new RegExp(fresh.fact_id))).toBeVisible();
    assert.equal((await query("SELECT count(*)::int AS n FROM public.facts")).rows[0].n,before.rows[0].n+4);
    console.log("PASS_REVIEWED_CROP_METHOD_CHANGE_MANAGER_NEXT_STEP_AND_ORIGINAL_BASIS");
   }finally{
    if(oldTokens===undefined)delete process.env.GEOX_TOKENS_JSON;else process.env.GEOX_TOKENS_JSON=oldTokens;
    if(oldRuntime===undefined)delete process.env.GEOX_RUNTIME_ENV;else process.env.GEOX_RUNTIME_ENV=oldRuntime;
    await adminApp.close();
   }
 }
 if(!continuous){
   owner.field_grants=owner.field_grants.filter(x=>x!=='READ_DECISION_BASIS');owner.revision++;
   const refreshed=page.waitForResponse(r=>r.request().method()==='GET'&&r.url().includes('view=production-plan'));
   await action('刷新生产方案').click();
   const response=await refreshed;assert(response.ok(),await response.text());
   const readback=(await response.json()).item.production_plan;
   assert.equal(readback.sources.saved_science_reference,null);
   await expect(savedReadout).toHaveCount(0);
   await expect(livePreview).toHaveCount(0);
   await expect(nutrientComparison).toHaveCount(0);
   await expect(irrigationReview).toHaveCount(0);
   console.log('PASS SAVED_SCIENCE_READOUT_EXACT_BASIS_NO_WRITE_AND_REVOKE');
 }

 await writeFile(join(output,'NATIVE_SCIENCE_BROWSER_TEST_ONLY.json'),JSON.stringify({plan:p.fact_id,phase0:'NOT_EVALUATED',prior_n:measured(n1),new_n:measured(n2),prior_irrigation_review:science(first).results.irrigation.candidate_work.length,new_irrigation_review:science(fresh).results.irrigation.candidate_work.length,execution_authority:false},null,2));
 console.log('PASS ORIGINAL_PLAN_BROWSER_NATIVE_IRRIGATION_AND_NITROGEN_REEVALUATION_TEST_ONLY');
 if(continuous){
  await verifyOriginalPlanAnnualJourney({p,A,fscope,day,page,query,apiResponse,rect,action,screen,planTab,open,login,expect,
   setCase(x){caseInput=x;},revokeCase(){caseAllowed=false;},async advanceClock(future){
    closedClock=future.toISOString();t.mock.timers.enable({apis:['Date'],now:future});await page.clock.setFixedTime(future);native.clear();
   }});
 }

});
