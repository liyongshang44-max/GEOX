async function optionalPlanInput(page,label,options){const closed=page.locator("details[data-manager-optional-plan-inputs]:not([open]) > summary");if(await closed.count()&&await closed.first().isVisible())await closed.first().click();return page.getByLabel(label,options);}
import test from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {pathToFileURL} from 'node:url';
import {registerManagerPilotModuleV1} from '../src/modules/product/registerManagerPilotModuleV1.ts';
import {issuer,hash,customerWorkspaceProfile,customerWorkspaceDirectory,customerAdditionalRegistrationGrantCurrent,customerAdditionalSeedParticipants,customerWorkspaceLiveRoute,customerWorkspaceStructuralRoute,customerHistoricalProductionAllowed,customerActiveSeasonIntakeCurrent,customerLocalDeviceDisplay,createCustomerProductionScienceReader} from '../../../scripts/product/e2e01/contract.mjs';
import {createManagerProgramV1} from '../src/domain/program/manager_field_program_v1.ts';
import {recordSowingAdoptionV1} from '../src/domain/program/manager_sowing_adoption_v1.ts';
import {registerManagerIndependentFarmSetupV1,independentFarmSetupReaderV1} from '../src/routes/manager_independent_farm_setup_v1.ts';
import {managerIndependentFarmSowingBrokerV1} from '../src/domain/program/manager_independent_farm_sowing_broker_v1.ts';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {createCustomerAdmittedThermalHistoryV1} from '../../../scripts/product/e2e01/customer-admitted-thermal-history.mjs';
import {createManagerDeereEquipmentFieldDirectoryV1} from '../src/adapters/external_operations/john_deere/deere_equipment_field_projection_v1.ts';
import {readAuthorizedDeereEquipmentCatalogV1,deereEquipmentEndpointV1} from '../src/adapters/external_operations/john_deere/deere_equipment_catalog_v1.ts';
const dist=resolve('apps/web/.local-manager-r2-decide/dist');
const output=resolve(process.env.GEOX_TEST_FARM_OUTPUT??'/tmp/geox-testfarm-browser');
await mkdir(output,{recursive:true});

import {reviewedSowingFarmSourcesFixture} from './reviewed_sowing_farm_sources_fixture.mjs';
import {composeCustomerScienceReadersV1} from '../src/domain/decision/manager_customer_science_composition_v1.ts';
import {createManagerReviewedSowingReaderV1,reviewedSowingProjectionRole} from '../src/domain/decision/manager_reviewed_sowing_reader_v1.ts';
import {nativeScienceJourneyFixture} from './manager_native_science_journey_fixture.mjs';
import {noDeviceWeatherFixture} from './manager_no_device_weather_fixture.mjs';
import {multiFieldSatelliteFixture} from './manager_multifield_s2_fixture.mjs';
import {openDisposableAdrRecoveryV1} from './manager_disposable_adr_recovery_fixture.mjs';
import {openDisposableMinioV1} from './manager_disposable_minio_recovery_fixture.mjs';
import {restoreDisposableKeycloakV1} from './manager_disposable_keycloak_recovery_fixture.mjs';
import {openDisposableRecoveryV1} from './manager_disposable_postgres_recovery_fixture.mjs';
import {verifyOriginalPlanAnnualJourney,seasonExecutionFixtureSchema} from './manager_original_plan_annual_journey_fixture.mjs';
const acceptance=process.env.GEOX_TEST_FARM_ACCEPTANCE;
const existingSeasonReuse=process.env.GEOX_TEST_FARM_EXISTING_SEASON_REUSE==='1';
if(existingSeasonReuse&&(acceptance!=='midseason'||process.env.GEOX_TEST_OIDC_URL||process.env.GEOX_TEST_OPENED_CUSTOMER_CONFIG||process.env.GEOX_TEST_FARM_RECOVERY_PG_BIN))throw Error('Existing season reuse requires isolated ordinary midseason fixture');
const lowBurden=process.env.GEOX_TEST_FARM_LOW_BURDEN_UI==='1';
const crossSeason=process.env.GEOX_TEST_FARM_CROSS_SEASON==='1';
if(crossSeason&&(acceptance!=='no-device'||!lowBurden||process.env.GEOX_TEST_OIDC_URL||process.env.GEOX_TEST_OPENED_CUSTOMER_CONFIG||process.env.GEOX_TEST_FARM_RECOVERY_PG_BIN))throw Error('Cross-season test requires the isolated no-device fixture');
const cropSkillScenario=process.env.GEOX_TEST_FARM_CROP_SKILL==='1';
const dynamicCropMethod=process.env.GEOX_TEST_FARM_DYNAMIC_CROP_METHOD==='1';
if(cropSkillScenario&&(acceptance!=='midseason-intake'||!lowBurden||process.env.GEOX_TEST_OPENED_CUSTOMER_CONFIG||process.env.GEOX_TEST_OIDC_URL||process.env.GEOX_TEST_FARM_RECOVERY_PG_BIN))throw Error('Crop Skill registration requires isolated synthetic active-season acceptance');
const localDeviceScenario=process.env.GEOX_TEST_FARM_LOCAL_DEVICE==='1';
const connectionScenario=process.env.GEOX_TEST_FARM_DEVICE_CONNECTION==='1';
if(connectionScenario&&(!lowBurden||acceptance!=='no-device'||localDeviceScenario||process.env.GEOX_TEST_OPENED_CUSTOMER_CONFIG||process.env.GEOX_TEST_OIDC_URL||process.env.GEOX_TEST_FARM_RECOVERY_PG_BIN))throw Error('Device connection requires isolated ordinary manager new-farm fixture');

const dynamicTemplateScenario=process.env.GEOX_TEST_FARM_DYNAMIC_DEVICE_TEMPLATE==='1';
if(dynamicTemplateScenario&&!localDeviceScenario)throw Error('Requires isolated device scenario');
if(localDeviceScenario&&(!lowBurden||acceptance!=='no-device'||process.env.GEOX_TEST_OPENED_CUSTOMER_CONFIG||process.env.GEOX_TEST_OIDC_URL))throw Error('Requires isolated no-device-start fixture');
if(lowBurden&&!['no-device','midseason-intake'].includes(acceptance))throw Error('Low-burden fixture needs one independent new or active-season test');
const thermalScenario=process.env.GEOX_TEST_FARM_THERMAL_PROGRESS==='1';
const thermalQualified=thermalScenario&&process.env.GEOX_TEST_FARM_THERMAL_QUALIFIED==='1';
const thermalPhoto=process.env.GEOX_TEST_FARM_THERMAL_PHOTO==='1';
if(thermalPhoto&&!thermalQualified)throw Error('Thermal photo identity requires exact qualified source fixture');
const thermalCultivar=thermalPhoto?'TEST-CORN-FAO':'FIXTURE_CULTIVAR';
if(dynamicCropMethod&&(!cropSkillScenario||!thermalScenario||thermalQualified))throw Error('Dynamic crop method requires isolated crop/thermal fixtures');
if(thermalScenario&&(acceptance!=='midseason-intake'||process.env.GEOX_TEST_OIDC_URL||process.env.GEOX_TEST_OPENED_CUSTOMER_CONFIG||process.env.GEOX_TEST_FARM_RECOVERY_PG_BIN))throw Error('Thermal source requires the isolated active-season fixture');
const deereDirectoryScenario=process.env.GEOX_TEST_FARM_DEERE_DIRECTORY==='1';
if(deereDirectoryScenario&&(acceptance!=='midseason-intake'||process.env.GEOX_TEST_OIDC_URL||process.env.GEOX_TEST_FARM_RECOVERY_PG_BIN||process.env.GEOX_TEST_OPENED_CUSTOMER_CONFIG))throw Error('Equipment directory requires isolated active-season fixture');
// Optional test-only handoff from the existing administrator opening tool.
// The disposable realm issues its real subject; do not substitute a fixture
// UUID or synthesize a Customer group when this handoff is selected.
const openedConfigPath=process.env.GEOX_TEST_OPENED_CUSTOMER_CONFIG;
if(openedConfigPath&&(acceptance!=='midseason-intake'||process.env.GEOX_TEST_OIDC_URL!==issuer||process.env.GEOX_TEST_FARM_SHARED_WATER==='1'||process.env.GEOX_TEST_FARM_RECOVERY_PG_BIN))throw Error('Opened customer requires isolated native identity intake');
const sharedWater=process.env.GEOX_TEST_FARM_SHARED_WATER==='1';
if(sharedWater&&(acceptance!=='midseason-intake'||process.env.GEOX_TEST_FARM_RECOVERY_PG_BIN||process.env.GEOX_TEST_OIDC_URL))throw Error('Shared water requires the isolated active-season fixture');
if(acceptance&&!['midseason','midseason-intake','no-device'].includes(acceptance))throw Error('Unknown farm acceptance scenario');
const seedPhotoFixture=process.env.GEOX_TEST_SEED_LABEL_IMAGE;
const soyResearch=process.env.GEOX_TEST_SOYBEAN_RESEARCH_REFERENCE==='1';
if(soyResearch&&(!seedPhotoFixture||!lowBurden||acceptance!=='midseason-intake'||process.env.GEOX_TEST_SEED_LABEL_ALIAS_IMAGE||openedConfigPath||process.env.GEOX_TEST_OIDC_URL))throw Error('Soybean research requires isolated normal photo fixture');
const seedAliasPhoto=process.env.GEOX_TEST_SEED_LABEL_ALIAS_IMAGE,seedWrongPhoto=process.env.GEOX_TEST_SEED_LABEL_WRONG_IMAGE;
if((seedAliasPhoto||seedWrongPhoto)&&!(seedPhotoFixture&&seedAliasPhoto&&seedWrongPhoto))throw Error('Crop alias fixture requires CORN, MAIZE and WHEAT photographs');
if(seedPhotoFixture&&(acceptance!=='midseason-intake'||!lowBurden||process.env.GEOX_TEST_OIDC_URL||openedConfigPath))throw Error('Seed photo OCR requires isolated manager fixture');
const weatherScenario=process.env.GEOX_TEST_FARM_NO_DEVICE_WEATHER==='1';
if(weatherScenario&&(acceptance!=='no-device'||process.env.GEOX_TEST_OIDC_URL))throw Error('Weather simulation requires the isolated no-device fixture');
const continuous=process.env.GEOX_TEST_FARM_TO_ANNUAL==='1';
const multiWeather=process.env.GEOX_TEST_FARM_MULTI_FIELD_WEATHER==='1';
const multiSatellite=process.env.GEOX_TEST_FARM_MULTI_FIELD_SATELLITE==='1';
if(multiSatellite&&(!multiWeather||!continuous))throw Error('Satellite linkage requires full isolated multi-field journey');
if(multiWeather&&(!continuous||acceptance||process.env.GEOX_TEST_OIDC_URL))throw Error('Multi-field weather requires isolated continuous farm journey');
const scientific=continuous||process.env.GEOX_TEST_FARM_SCIENCE==='1';
const threeFieldAllocation=process.env.GEOX_TEST_FARM_THREE_FIELD_ALLOC==='1';
const allocationScenario=continuous||threeFieldAllocation||process.env.GEOX_TEST_FARM_ALLOCATION==='1';
const alternate=process.env.GEOX_TEST_FARM_ALT_STOCK==='1';
const amounts=alternate?{start:2550000,end:2650000,baseline:75000,onlyA:175000,all:225000,current:75000,allUpdated:125000}:
 {start:2500000,end:2600000,baseline:125000,onlyA:225000,all:275000,current:125000,allUpdated:175000};
const grain=n=>new Intl.NumberFormat('en-US').format(n)+' 粒';
const pg=process.env.GEOX_TEST_SOWING_PGLITE_MODULE;
const recoveryBin=process.env.GEOX_TEST_FARM_RECOVERY_PG_BIN;
const stockBin=process.env.GEOX_TEST_FARM_STOCK_PG_BIN;
const openedRecoveryBin=process.env.GEOX_TEST_OPENED_CUSTOMER_NATIVE_PG_BIN;
const identityRecoveryRoot=process.env.GEOX_TEST_OPENED_CUSTOMER_RECOVERY_ROOT;
const minioRecoveryBin=process.env.GEOX_TEST_OPENED_CUSTOMER_NATIVE_MINIO_BIN;
const adrRecoverySource=process.env.GEOX_TEST_OPENED_CUSTOMER_ADR_SOURCE;
if(adrRecoverySource&&(acceptance!=='midseason-intake'||stockBin||recoveryBin))throw Error('ADR recovery requires the focused isolated customer journey');
if(minioRecoveryBin&&!openedRecoveryBin)throw Error('MinIO recovery requires the existing joined isolated identity/PG recovery mode');
if(Boolean(openedRecoveryBin)!==Boolean(identityRecoveryRoot)||openedRecoveryBin&&(!openedConfigPath||stockBin||recoveryBin))throw Error('Joint recovery requires isolated native opening and fresh PostgreSQL');
if(stockBin&&(acceptance||recoveryBin||process.env.GEOX_TEST_OIDC_URL))throw Error('Native stock runs only against the isolated two-field fixture');
if(recoveryBin&&(acceptance!=='midseason-intake'||continuous||process.env.GEOX_TEST_OIDC_URL))throw Error('Recovery requires the focused synthetic midseason intake journey');
test(acceptance?'R2 browser: '+acceptance:'R2 browser empty farm: ordinary controls create, compare, adopt, logout, read history and revoke', {skip:!pg&&!recoveryBin&&!stockBin&&!openedRecoveryBin&&'requires isolated PGlite or disposable native PostgreSQL'},async t=>{
 let weatherNow,releaseWeather,holdWeather;
 if(weatherScenario){
  weatherNow=Math.floor(Date.now()/3600_000)*3600_000+10*60_000;
  t.mock.timers.enable({apis:['Date'],now:weatherNow});
  holdWeather=new Promise(done=>{releaseWeather=done;});
 }
 const db=recoveryBin||stockBin||openedRecoveryBin?await openDisposableRecoveryV1(openedRecoveryBin??recoveryBin??stockBin):new (await import(pathToFileURL(pg).href)).PGlite();
 let app=Fastify(seedPhotoFixture?{bodyLimit:100000}:{});
 let browser,restoredIdentity,objectStore,adr;
 t.after(async()=>{try{releaseWeather?.();await browser?.close();await app.close();}finally{try{await restoredIdentity?.close();}finally{try{await objectStore?.close();}finally{try{adr?.close();}finally{await db.close();}}}}});
 if(minioRecoveryBin)objectStore=await openDisposableMinioV1(minioRecoveryBin);
 await db.exec(`
 CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,area_ha numeric,area_m2 numeric,
 status text,geojson_json jsonb,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
  CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint,
 PRIMARY KEY(tenant_id,field_id,season_id));`);
 if(deereDirectoryScenario||localDeviceScenario)await db.exec(`CREATE TABLE public.device_binding_index_v1(tenant_id text,field_id text,device_id text,bound_ts_ms bigint);CREATE TABLE public.device_index_v1(tenant_id text,device_id text,display_name text);CREATE TABLE public.device_capability(tenant_id text,device_id text,capabilities jsonb,updated_ts_ms bigint);`);
 if(localDeviceScenario)await db.exec(`CREATE TABLE device_observation_index_v1(tenant_id text,project_id text,group_id text,device_id text,field_id text,metric text,observed_at timestamptz,observed_at_ts_ms bigint,value_num double precision,value_text text,unit text,confidence double precision,quality_flags_json jsonb,fact_id text,PRIMARY KEY(tenant_id,device_id,metric,observed_at_ts_ms));`);
 if(dynamicTemplateScenario){await db.exec(`ALTER TABLE device_index_v1 ADD COLUMN device_mode text;ALTER TABLE device_index_v1 ADD COLUMN created_ts_ms bigint;ALTER TABLE device_index_v1 ADD COLUMN last_credential_id text;ALTER TABLE device_index_v1 ADD COLUMN last_credential_status text;ALTER TABLE device_index_v1 ADD PRIMARY KEY(tenant_id,device_id);CREATE TABLE device_credential_index_v1(tenant_id text,device_id text,credential_id text,credential_hash text,status text,issued_ts_ms bigint,revoked_ts_ms bigint,PRIMARY KEY(tenant_id,device_id,credential_id));`);await db.exec(await readFile(new URL('../db/migrations/2026_04_30_security_audit_event_v1.sql',import.meta.url),'utf8'));}

 let closedClock=null,caseInput=null,caseAllowed=true;
 if(continuous)await db.exec(seasonExecutionFixtureSchema+`
 CREATE TABLE public.twin_fact_visibility_epoch_v1(visibility_epoch_id text PRIMARY KEY,status text);
 INSERT INTO public.twin_fact_visibility_epoch_v1 VALUES('visibility-epoch-testing','ACTIVE');
 CREATE TABLE public.twin_fact_visibility_index_v1(fact_id text PRIMARY KEY,visibility_epoch_id text,visibility_anchor_xid8 xid8);`);
 // The disposable WASM database can report identical clock_timestamp values
 // across separate fast browser transactions. Inject an advancing fixture
 // clock only for this low-burden PGlite scenario, never native PostgreSQL.
 // The application still enforces exact CAS and chronological versions.
 let fixtureClock=0;
 const scopedQuery=async(conn,sql,values)=>{
   const clockRead=sql==='SELECT clock_timestamp() AS now';
   const simulatedClock=clockRead&&lowBurden&&!recoveryBin&&!stockBin&&!openedRecoveryBin&&!closedClock
    ?new Date(fixtureClock=Math.max(Date.now(),fixtureClock+1)).toISOString():null;
   const r=clockRead&&(closedClock||simulatedClock)
   ?await conn.query('SELECT $1::timestamptz AS now',[closedClock??simulatedClock]):await conn.query(sql,values);
   return {...r,rowCount:r.rowCount??(r.rows.length||r.affectedRows||0)};};
 const query=(sql,values)=>scopedQuery(db,sql,values);
 // PGlite is one connection; match pooled transaction boundaries without
 // interleaving two BEGIN/COMMIT sequences when the browser polls.
 let turn=Promise.resolve();
 const pool={query,connect:async()=>{
  if(typeof db.connect==='function'){const c=await db.connect();return {query:(sql,values)=>scopedQuery(c,sql,values),release:()=>c.release()};}
  const previous=turn;let release;turn=new Promise(ok=>{release=ok;});await previous;
  return {query,release};
 }};
 const openedConfig=openedConfigPath?JSON.parse(await readFile(openedConfigPath,'utf8')):null;
 const openedPolicy=openedConfig?JSON.parse(await readFile(openedConfig.ownerPolicy,'utf8')):null;
 const openedFarm=!!openedPolicy?.r2_farm_scope;
 const openedReceipt=openedConfig?JSON.parse(await readFile(join(resolve(openedConfigPath,'..'),'OPENING.json'),'utf8')):null;
 const subject=openedConfig?.subject??'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',expires=openedPolicy?.expires_at??new Date(Date.now()+((continuous||recoveryBin)?30*86400000:3600000)).toISOString();
 const testActions=['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','CREATE_PLANNED_SEASON'];
 const scienceActions=['READ_DECISION_BASIS','CAPTURE_DECISION_BASIS','READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS'];
 if(scientific||acceptance)testActions.push(...scienceActions,'UPDATE_FIELD');
 if(continuous||acceptance)testActions.push('READ_FIELD_WORK_RECORD','WRITE_FIELD_WORK_RECORD');
 if(sharedWater)testActions.push('READ_SHARED_RESOURCES','WRITE_SHARED_RESOURCES');
 if(deereDirectoryScenario||localDeviceScenario||connectionScenario)testActions.push('READ_FIELD_RESOURCES');
 const name=openedPolicy?.farm_name??'GEOX Independent Test Farm';
 const p=openedPolicy??{schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',
  subject,farm_name:name,revision:1,status:'ACTIVE',create_status:'ACTIVE',field_grants:testActions,approval_ref:'farm-owner',expires_at:expires};
 if(openedConfig){
  assert.equal(openedConfig.customerWorkspace,'TEST_ONLY');assert.equal(openedConfig.r2DecisionWorkbench,'TEST_ONLY');
  // Local disposable opening cannot be pointed at an Owner deployment config.
  for(const k of ['pgContainerId','migrationSubject','migrationSource','migrationPhysical'])assert.equal(openedConfig[k],'ISOLATED_NOT_STARTED');
  assert.equal(openedPolicy.approval_ref,'test-only-opening');
  assert.equal(openedReceipt.status,'ACCOUNT_AND_MEMBERSHIP_OPENED_CONFIG_PREPARED');
  assert.equal(openedReceipt.subject,subject);assert.equal(openedReceipt.actual_identity_and_membership_verified,true);
  assert.equal(openedReceipt.required_keycloak_group,customerWorkspaceProfile(p,subject).requiredGroup);
  assert.equal(openedReceipt.test_only,true);assert.equal(openedReceipt.production_hold,true);
  assert.equal(openedReceipt.username,'geox-customer-d2-intake');
  assert.deepEqual([...p.field_grants].sort(),[...testActions].sort());
 }
 const A=customerWorkspaceProfile(p,subject).field_id;
 const B='field_customer_'+hash('geox.customer.secondary.v1|'+A.slice('field_customer_'.length)).slice(0,32);
 const keeper=['READ_SETUP','CONFIRM_FARM_DIRECTORY','REGISTER_SHARED_STOCK','READ_SHARED_SEED_STOCK',...(allocationScenario?['MOVE_SHARED_SEED_STOCK']:[])];
 const thirdField='field_customer_'+'d'.repeat(32);
 const policy=openedConfig?p:{...p,r2_farm_scope:{farm_id:'test-farm',revision:1,status:'ACTIVE',approval_ref:'farm-binding',
  valid_until:expires,field_ids:[A,B],second_access:{status:'ACTIVE',actions:[...testActions.slice(0,2),...(scientific?[...scienceActions,'UPDATE_FIELD']:[])],approval_ref:'reserved-B',valid_until:expires}},
  r2_independent_farm_setup:{mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'farm-setup-test',valid_until:expires,actions:keeper}};
 if(allocationScenario)policy.r2_additional_field_reads=[{
  field_id:thirdField,farm_id:'test-farm',status:'ACTIVE',approval_ref:'third-land',valid_until:expires,
  ...(threeFieldAllocation?{plan_write:{status:'ACTIVE',approval_ref:'third-plan-write',valid_until:expires}}:{}),
  stock_participation:{status:'ACTIVE',approval_ref:'third-batch',valid_until:expires,warehouse_id:'GEOX-TEST-W',lot_id:'GEOX-TEST-SEEDS'}
 }];
 const read=()=>policy, profile=customerWorkspaceProfile(policy,subject);
 const connectionFixture=connectionScenario?await (await import('./manager_simulated_device_connection_fixture.mjs')).createManagerSimulatedDeviceConnectionFixtureV1({db,pool,profile,subject,expires}):null;

 let deereDirectory,externalDirectoryAllowed=true,equipmentProviderCalls=0;
 if(deereDirectoryScenario){
   const start=Date.now(),grant={organization_id:'12345',approval_ref:'TEST_ONLY_DEERE_CATALOG',valid_from_ms:start-1,valid_until_ms:start+3600000,endpoint:deereEquipmentEndpointV1,scope:'eq1',purpose:'TEST_ONLY_EQUIPMENT_DIRECTORY_READ',test_only:true,production_hold:true};
   const catalog=await readAuthorizedDeereEquipmentCatalogV1({currentGrant:()=>grant,nowMs:()=>Date.now(),category:'Machine',transport:async()=>{equipmentProviderCalls++;return {status:200,body:Buffer.from(JSON.stringify({values:[{id:1,name:'TEST_ONLY approved harvester',organization:[{id:12345}],archived:false,'@type':'Machine'},{id:2,name:'TEST_ONLY outside field',organization:[{id:12345}],archived:false,'@type':'Machine'}],total:2,links:[]}))};}});
   const bytes=Buffer.from(JSON.stringify(catalog)),binding={...profile.scope,field_id:A,actor_id:'fdw_'+subject,status:'ACTIVE',test_only:true,production_hold:true,purpose:'READ_FIELD_EQUIPMENT_DIRECTORY',organization_id:grant.organization_id,equipment_ids:['1'],source_approval_ref:grant.approval_ref,binding_version:'TEST_ONLY_A_BOUND',catalog_sha256:createHash('sha256').update(bytes).digest('hex'),valid_from_ms:start-1,valid_until_ms:grant.valid_until_ms};
   deereDirectory=createManagerDeereEquipmentFieldDirectoryV1({nowMs:()=>Date.now(),resolveCurrentBinding:()=>externalDirectoryAllowed?binding:null,readRetainedCatalog:()=>bytes});
 }
 if(adrRecoverySource)adr=await openDisposableAdrRecoveryV1({source:resolve(adrRecoverySource),profile,policy,subject,expires,field:A});
 let auth, session='normal-manager-session';
 const sessions=new Map(),roleSubjects={manager:subject,admin:'cccccccc-cccc-cccc-cccc-cccccccccccc',keeper:'dddddddd-dddd-dddd-dddd-dddddddddddd'};
 let preparing=true,allowActiveIntake=acceptance==='midseason-intake';
 let sourceGeneration=1;let dynamicCropCurrentReads=0;
 const soyBundles=new Map();
 const fieldDigest=(await import('../src/domain/field/soil_csv_p2_v1.ts')).digest;
 const regionHint=(await import('../src/services/field_region_hint_v1.ts')).resolveFieldRegionHintV1;
 const soyBoundary=async sc=>{
  const r=(await query('SELECT polygon_geojson_json,updated_ts_ms FROM public.field_polygon_v1 WHERE tenant_id=$1 AND field_id=$2',[sc.tenant_id,sc.field_id])).rows[0];
  if(!r)return null;
  const geometry=r.polygon_geojson_json,updated_ts_ms=String(r.updated_ts_ms);
  return {...sc,geometry,updated_ts_ms,boundary_version:updated_ts_ms,boundary_sha256:fieldDigest({geometry,updated_ts_ms}),
   geometry_sha256:fieldDigest({type:geometry.type,coordinates:geometry.coordinates}),region_hint:regionHint(geometry)};
 };
 const soyReader=soyResearch?createCustomerProductionScienceReader({siteFromWorkbench:true,readPolicy:()=>policy,subject,
  readBundle:sha=>soyBundles.get(sha),readBoundary:soyBoundary,assertAuthority:a=>{auth.assertCurrent(a,a.field_id,a.action);}}):null;
 let thermalAllowed=true,thermalWrongScope=false,thermalMissingDay=false,thermalRevokeOnRead=false,thermalAsyncCheck=false,thermalWrongRegion=false;
 const thermalDay=offset=>new Date(Date.now()+offset*86400000).toISOString().slice(0,10);
 const thermalPort={
   async read(g,scope){if(!thermalAllowed||g.field_id!==A)return null;
     const dates=thermalMissingDay?[-3,-1]:[-3,-2,-1];
     if(thermalRevokeOnRead)thermalAllowed=false;
     return {scope:thermalWrongScope?{...scope,season_id:'other-season'}:scope,
       history_semantics:'FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F',approval_ref:'fixture-temperature-read',
       available_at:new Date(Date.now()-1000).toISOString(),valid_until:new Date(Date.now()+120000).toISOString(),
       history_ref:{source_ref:'fixture-retained-weather',source_sha256:'sha256:'+'a'.repeat(64)},local_time_zone:'UTC',
       days:dates.map(n=>({local_date:thermalDay(n),coverage:'COMPLETE',max_temp_f:70,min_temp_f:50}))};
   },
   assertCurrent(){if(!thermalAllowed)throw Error('fixture-source-revoked');return thermalAsyncCheck===2?Promise.reject(Error("fixture-async-rejected")):thermalAsyncCheck?Promise.resolve(true):true;}
 };

 const fixtureThermalNow=Date.now(),thermalUntil=new Date(fixtureThermalNow+240000).toISOString(),thermalAvailable=new Date(fixtureThermalNow-1000).toISOString();
 const thermalBytes=new Map(),thermalRef=(name,digit)=>({source_ref:'fixture-'+name,source_sha256:'sha256:'+digit.repeat(64)});
 const qualifiedPort=thermalQualified?createCustomerAdmittedThermalHistoryV1({testOnly:true,subject,readPolicy:read,clock:Date.now,
   assertAuthority:g=>g.actor_id==='fdw_'+subject&&g.field_id===A,
   assertCurrentAdmission:(g,scope,row)=>thermalAllowed&&g.field_id===A&&thermalAsyncCheck===2?Promise.reject(Error('fixture-async-rejected')):
     thermalAllowed&&g.field_id===A&&thermalAsyncCheck?Promise.resolve(true):thermalAllowed&&g.field_id===A,
   readAdmissions(g,scope){
    if(!thermalAllowed||g.field_id!==A)return [];
    const dates=thermalMissingDay?[-3,-1]:[-3,-2,-1];
    const source={scope:thermalWrongScope?{...scope,season_id:'other-season'}:scope,
      history_semantics:'FIELD_BOUND_HISTORICAL_LOCAL_DAY_EXTREMA_F',approval_ref:'fixture-temperature-read',
      available_at:thermalAvailable,valid_until:thermalUntil,history_ref:thermalRef('history','a'),local_time_zone:'UTC',
      days:dates.map(n=>({local_date:thermalDay(n),coverage:'COMPLETE',max_temp_f:70,min_temp_f:50})),
      actual_sowing:{earliest_date:thermalDay(-3),latest_date:thermalDay(-3),crop_code:'CORN',cultivar_id:thermalCultivar,...thermalRef('sowing','b')},
      cultivar_stage_policy:{cultivar_id:thermalCultivar,policy:{maturity_gdu:100,conservative_r5_reference_min_remaining_gdu:90},...thermalRef('cultivar-policy','c')},
      stage_qualification:{semantics:'EXACT_FIELD_REGION_CULTIVAR_THERMAL_POLICY',zone_id:'fixture-zone',region_id:'fixture-region',crop_code:'CORN',cultivar_id:thermalCultivar,
       boundary_sha256:thermalWrongRegion?'e'.repeat(64):scope.boundary_sha256,method_id:'CORN_BASE50_DAILY_EXTREMA_CAP86_FLOOR50_V1',stage_system:'CORN_RESIDUAL_TO_MATURITY_MODEL_V1',
       region_ref:thermalRef('region','d'),cultivar_identity_ref:thermalRef('cultivar','e'),method_ref:thermalRef('method','f'),uncertainty_ref:thermalRef('uncertainty','1'),
       available_at:thermalAvailable,valid_from:thermalAvailable,valid_until:thermalUntil}};
    const bytes=Buffer.from(JSON.stringify(source)),context_sha256=createHash('sha256').update(bytes).digest('hex');thermalBytes.set(context_sha256,bytes);
    return [{scope,context_sha256,mode:'TEST_ONLY',actor_id:g.actor_id,mapping_version:g.mapping_version,approval_ref:source.approval_ref,valid_from:thermalAvailable,valid_until:thermalUntil}];
   },
   readContext(key){const bytes=thermalBytes.get(key);if(thermalRevokeOnRead)thermalAllowed=false;return bytes;}
 }):null;
 const providerURL=process.env.GEOX_TEST_OIDC_URL;
 if(providerURL&&providerURL!=='http://127.0.0.1:15488/realms/geox-test-farm'&&!(openedConfig&&providerURL===issuer))throw Error('Isolated local OIDC only');
 const oidc=providerURL?await import(pathToFileURL(process.env.GEOX_TEST_OIDC_MODULE).href):null;
 const openid=oidc?await oidc.discovery(new URL(providerURL),'geox-manager-fixture',undefined,undefined,openedConfig?undefined:{execute:[oidc.allowInsecureRequests]}):null;
 const checkIdentity=async token=>{
  const actual=await oidc.fetchUserInfo(openid,token,subject);
  assert.equal(actual.sub,subject);
  assert.equal(actual.preferred_username,openedReceipt?.username??'geox-farm-manager-test');
  if(openedConfig)assert.deepEqual(actual.groups,[profile.requiredGroup]);
  return actual;
 };
 let issuedBearer=null,pendingAuth=null,address;
 const sessionOf=req=>req.headers.cookie?.split('; ').find(c=>c.startsWith('geox_test='))?.slice('geox_test='.length);
 const hasSession=req=>openid?sessionOf(req)===session&&!!issuedBearer:sessions.has(sessionOf(req));
 const setSession=(rep,value=session)=>rep.header('set-cookie','geox_test='+value+'; Path=/; HttpOnly; SameSite=Strict');
 const config={mode:'TEST_ONLY',workspace_name:name,farm_id:openedFarm?policy.r2_farm_scope.farm_id:'test-farm',anchor:A,second:B,
  resolveAdditionalSeedParticipants(a,batch,purpose){
   return allocationScenario&&(a.actor_id==='fdw_'+roleSubjects.keeper||threeFieldAllocation&&purpose==='PLAN_GAP'&&a.actor_id==='fdw_'+subject)?
    customerAdditionalSeedParticipants(read(),profile,{...a,actor_id:'fdw_'+subject},batch,Date.now,purpose):[];
  },
  async resolveCapability(a,action){
   if(openedFarm){
    const scope=policy.r2_independent_farm_setup,relation=policy.r2_farm_scope;
    if(a.actor_id!=='fdw_'+subject||scope.status!=='ACTIVE'||relation.status!=='ACTIVE'||!scope.actions.includes(action)||Date.now()>=Math.min(Date.parse(scope.valid_until),Date.parse(relation.valid_until)))return null;
    return {action,actor_id:a.actor_id,tenant_id:a.tenant_id,farm_id:relation.farm_id,anchor:A,second:B,source_ref:{id:scope.approval_ref,issuer:'urn:geox:local-owner:customer-workspace',version:String(policy.revision)+':'+hash(JSON.stringify(policy))},valid_until_ms:Math.min(a.valid_until_ms,Date.parse(scope.valid_until),Date.parse(relation.valid_until))};
   }
   const role=Object.keys(roleSubjects).find(k=>'fdw_'+roleSubjects[k]===a.actor_id);
   const actions=openid||preparing&&role==='manager'?keeper:role==='admin'?['READ_SETUP','CONFIRM_FARM_DIRECTORY']:role==='keeper'?['READ_SETUP','REGISTER_SHARED_STOCK',...(allocationScenario?['READ_SHARED_SEED_STOCK','MOVE_SHARED_SEED_STOCK']:[])]:threeFieldAllocation&&role==='manager'?['READ_SHARED_SEED_STOCK']:[];
   if(!actions.includes(action))return null;
   return {action,actor_id:a.actor_id,tenant_id:a.tenant_id,farm_id:'test-farm',anchor:A,second:B,source_ref:{id:'test-'+role+'-'+action,issuer:'fixture',version:'1'},valid_until_ms:Date.now()+30000};
  }};
 const store=independentFarmSetupReaderV1(pool,config);
 const exists=async f=>(await query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',
  [profile.scope.tenant_id,profile.scope.project_id,profile.scope.group_id,f])).rows.length===1;
 const d=customerWorkspaceDirectory(read,profile,exists,()=>Date.now(),store);
 const day=offset=>new Date(Date.now()+offset*86400000).toISOString().slice(0,10);
 const sowingSources=reviewedSowingFarmSourcesFixture({fields:[A,B],fieldScope:profile.scope,generation:()=>sourceGeneration,
  ...(continuous?{seasonPeriod:()=>({start:day(-1),end:day(12)})}:{})});
 const science=continuous?nativeScienceJourneyFixture({A,profile,subject,expires,query,sowing:sowingSources.readProductionScienceInputs}):null;
 // The customer can have a grain-maize ADR source configured, but the
 // ongoing soybean season must never request or consume that source.
 let reviewedGrainSourceCalls=0;
 const grainOnly=acceptance==='midseason-intake'?createManagerReviewedSowingReaderV1({
  testOnly:true,resolveVerified(){reviewedGrainSourceCalls++;return null;},
  assertFieldAuthority(a,field){auth.assertCurrent(a,field,a.action);}
 }):undefined;
 const intakeScience=grainOnly?composeCustomerScienceReadersV1(async()=>null,grainOnly):undefined;
 const fscope={...profile.scope,field_id:A};
 const broker=managerIndependentFarmSowingBrokerV1({mode:'TEST_ONLY',workspaceName:name,anchor:A,second:B,registry:store,authority:()=>auth,
  assertWorkspaceCurrent:async ({authorization})=>{assert(await store.relation(authorization));}});
 const wx=weatherScenario||multiWeather?noDeviceWeatherFixture({pool,A,additional:multiWeather?[B]:[],readRelation:multiWeather?()=>store.relation(profile.scope):undefined,profile,subject,policy,authority:()=>auth}):null;
 const s2=multiSatellite||objectStore?multiFieldSatelliteFixture({pool,profile,subject,policy,authority:()=>auth,readRelation:()=>store.relation(profile.scope),realObjects:objectStore?.objects}):null;
 const composeApp=()=>{
 app.addHook('onRequest',async(req,reply)=>{
  if(!req.raw.url.startsWith('/api/v1/manager/')&&!req.raw.url.startsWith('/api/v1/fields/'))return;
  if(!hasSession(req))return reply.code(401).send({ok:false});
  if(holdWeather&&req.method==='GET'&&req.raw.url.endsWith('/weather-context'))await holdWeather;
  const csrf=sessionOf(req);
  if(req.method!=='GET'&&req.headers['x-fdw-csrf']!==csrf)return reply.code(403).send({ok:false});
  req.headers.authorization='Bearer '+(openid?issuedBearer:csrf);

  // This additional path is admitted solely by the independently isolated
  // simulated connection composition. No default/real-customer route write.
  const connectionBase='/api/v1/manager/fields/'+A+'/resources/device-connections';
  const connectionRoute=!!connectionFixture&&(req.method==='GET'&&req.raw.url===connectionBase||req.method==='POST'&&req.raw.url===connectionBase+'/'+connectionFixture.device_id);
  if(!(customerWorkspaceStructuralRoute(req.method,req.raw.url,A,B,true,profile.additional_field_ids,profile.additional_plan_write_ids,profile.additional_boundary_write_ids,profile.additional_work_ids,profile.additional_operating_write_ids,profile.additional_science_ids,profile.additional_resource_ids,profile.additional_measure_write_ids)&&customerWorkspaceLiveRoute(req.method,req.raw.url,profile,read))&&!adr?.routeAllowed(req.method,req.raw.url)&&!connectionRoute)
   return reply.code(403).send({ok:false,error:'ROUTE_DENIED'});
 });

 app.get('/manager/decisions',async(_req,rep)=>rep.type('text/html').send(await readFile(join(dist,'index.html'))));
 app.get('/manager-assets/assets/:name',async(req,rep)=>{
   const file=req.params.name;if(!/^[a-zA-Z0-9_.-]+$/.test(file))return rep.code(404).send();
   return rep.type(file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'application/octet-stream')
    .send(await readFile(join(dist,'assets',file)));
 });

 // Exercise live OIDC when configured; the fallback uses an isolated session test port.
 app.get('/api/session',(req,rep)=>hasSession(req)?{authenticated:true,csrf:sessionOf(req)}:rep.code(401).send({authenticated:false}));
 app.get('/auth/login',async(req,rep)=>{
  if(!openid){
   const role=req.query?.test_role??'manager';
   if(!Object.hasOwn(roleSubjects,role))return rep.code(400).send();
   const token=randomUUID();sessions.set(token,role);return setSession(rep,token).redirect('/manager/decisions');
  }
  const verifier=oidc.randomPKCECodeVerifier(), state=oidc.randomState(), nonce=oidc.randomNonce();
  pendingAuth={verifier,state,nonce};
  const u=oidc.buildAuthorizationUrl(openid,{redirect_uri:address+'/auth/callback',scope:'openid',prompt:'login',
   code_challenge:await oidc.calculatePKCECodeChallenge(verifier),code_challenge_method:'S256',state,nonce});
  return rep.redirect(u.href);
 });
 app.get('/auth/callback',async(req,rep)=>{
  if(!openid||!pendingAuth)return rep.code(400).send();
  const flow=pendingAuth;pendingAuth=null;
  const tokens=await oidc.authorizationCodeGrant(openid,new URL(req.raw.url,address),{expectedState:flow.state,expectedNonce:flow.nonce,pkceCodeVerifier:flow.verifier});
  await checkIdentity(tokens.access_token);
  issuedBearer=tokens.access_token;session=randomUUID();return setSession(rep).redirect('/manager/decisions');
 });
 app.post('/auth/logout',async(req,rep)=>{
  if(!hasSession(req)||req.headers['x-fdw-csrf']!==sessionOf(req))return rep.code(403).send();
  sessions.delete(sessionOf(req));
  const token=issuedBearer;issuedBearer=null;session=randomUUID();
  if(openid&&token)await oidc.tokenRevocation(openid,token);
  return rep.header('set-cookie','geox_test=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict').send({ok:true});
 });
 auth=registerManagerPilotModuleV1(app,pool,{clock:()=>Date.now(),
  issuer,canonicalTenantRef:profile.tenantRef,customerWorkspaceName:name,r2DecisionWorkbench:'TEST_ONLY',
  ...(acceptance==='midseason-intake'?{r2ActiveSeasonIntakeAllowed:a=>allowActiveIntake&&(openedConfig?customerActiveSeasonIntakeCurrent(policy,profile,a):a.actor_id==='fdw_'+subject&&a.field_id===A)}:{}),
  ...(continuous||acceptance?{r2PassiveFieldWork:'TEST_ONLY'}:{}),
  identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token){
   if(openid){assert.equal(token,issuedBearer);await checkIdentity(token);}
   else assert(sessions.has(token));
   return token;
  },authorize(token){
   const role=openid?'manager':sessions.get(token);assert(role);
   return {issuer,subject:roleSubjects[role],principal_kind:'HUMAN',canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef,
    membership_status:'ACTIVE',mapping_version:'fdw-local-mapping-v1',credential_ref:hash(token),valid_until:expires};
  },authorizeResource(){return {};},invalidate(){}},
  ...d,...(adr?{customerAdrSources:adr.entry}:{}),...(deereDirectory?{deereEquipmentDirectory:deereDirectory}:{}),
  ...(localDeviceScenario?{localDeviceDisplay:a=>customerLocalDeviceDisplay(policy,subject,a)}:{}),
  ...(connectionFixture?{simulatedDeviceConnection:connectionFixture.composition}:{}),

  // Isolated identity mapping for distinct setup actors. These identities
  // get only anchor geometry and land listing, never manager permissions.
  async resolveLandGrant(input){
   if(input.assertion.subject===subject)return d.resolveLandGrant(input);
   if(!Object.values(roleSubjects).includes(input.assertion.subject)||!['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'].includes(input.action)||input.field_id!==A&&!(allocationScenario&&input.assertion.subject===roleSubjects.keeper&&
    (input.field_id===B&&input.action==='READ_FIELD_PROGRAM'||input.field_id===thirdField)))return null;
   const x=await d.resolveLandGrant({...input,assertion:{...input.assertion,subject}});
   return x&&{...x,subject:input.assertion.subject,actor_id:'fdw_'+input.assertion.subject,source_ref:{...x.source_ref,id:'fixture-setup-'+input.assertion.subject}};
  },
  async resolveLandInventory(input){
   if(input.assertion.subject===subject)return d.resolveLandInventory(input);
   if(!Object.values(roleSubjects).includes(input.assertion.subject))return null;
   const x=await d.resolveLandInventory({assertion:{...input.assertion,subject}});
   const own=input.assertion.subject;
   return x&&{...x,subject:own,grants:x.grants.filter(g=>g.field_id===A).map(g=>({...g,subject:own,actor_id:'fdw_'+own,source_ref:{...g.source_ref,id:'fixture-setup-'+own}}))};
  },
  ...(openedConfig&&!openedFarm?{}:{independentFarmSetup:config,farmSowing:broker}),
  ...(openedFarm?{r2AdditionalRegistration:{farmLockFields:[A,B],isAdditional:fid=>profile.additional_registration_ids.includes(fid),isCurrent:g=>customerAdditionalRegistrationGrantCurrent(policy,profile,g)}}:{}),
  ...(wx?{r2FieldWeather:wx.weather}:{}),
  ...(recoveryBin||intakeScience?{r2BasisSources:{select:()=>null,historicalProductionAllowed:(a,season)=>customerHistoricalProductionAllowed(policy,a,season,subject),...(intakeScience?{readProductionScienceInputs:intakeScience}:{})}}:{}),
  ...(scientific?{r2BasisSources:science?{...science.sources,
   historicalProductionAllowed:(a,season)=>customerHistoricalProductionAllowed(policy,a,season,subject)}:sowingSources}:{}),
  ...(thermalScenario?{r2BasisSources:{select:()=>null,seasonThermalHistory:qualifiedPort??thermalPort,...(dynamicCropMethod?{readProductionScienceInputs:async(a,p,e,t,mode,pins)=>{
    assert.equal(a.field_id,A);assert.equal(p.payload.field_id,A);assert.equal(p.payload.crop_code,'TEST_CROP_001');
    if(mode!=='REPLAY')dynamicCropCurrentReads++;
    const method_id=p.payload.crop_skill_snapshot?.production_science_adapter;
    const fixture_rate=method_id==='TEST_ONLY_PRODUCTION_REFERENCE_A_V1'?10:method_id==='TEST_ONLY_PRODUCTION_REFERENCE_B_V1'?15:null;
    if(fixture_rate===null)return null;
    const value={method_id,fixture_rate,field_id:A,season_id:p.payload.season_id};
    const site={...value,fact_id:'test-only-source-'+method_id,content_sha256:hash(JSON.stringify(value))};
    const selection=[{role:'nitrogen.site',ref:site.fact_id,sha256:site.content_sha256}];
    if(mode==='REPLAY')assert.deepEqual(pins,selection);
    return {inputs:{nitrogen:{site}},selection,assertCurrent:()=>{}};
   }}:{})}}:{}),
  ...(soyReader?{r2BasisSources:{select:()=>null,readProductionScienceInputs:soyReader}}:{}),
  ...((continuous||objectStore)?{r2RecordedContext:{
   ...(s2?{resolveS2Reference:s2.resolveS2Reference}:{}),
   async resolveDisplay(a,kind){return caseInput&&caseAllowed&&kind==='plans'&&a.field_id===A?{scope:fscope,actor_id:a.actor_id,credential_ref:a.credential_ref,kind,
    approval_ref:'isolated-farm-execution-display',valid_until:new Date(Date.now()+15000).toISOString()}:null;},
   async resolveExecutionCase(x){return caseAllowed&&x.plan_ref==='fixture-operation'&&x.task_ref==='fixture-task'?structuredClone(caseInput):null;}
  }}:{}),
  farmOperationSources:{resolveFarmScope:d.resolveFarmScope,async resolveSharedSeedStock({assertion,farm_id,farm_source_ref,warehouse_id,lot_id}){
   const s=await d.resolveFarmScope({assertion,anchor_field_id:A});
   const stock=await store.stock(profile.scope);
   if(!s||s.farm_id!==farm_id||JSON.stringify(s.source_ref)!==JSON.stringify(farm_source_ref)||!stock||
    stock.value.warehouse_id!==warehouse_id||stock.value.lot_id!==lot_id)return null;
   return {...s,purpose:'READ_SHARED_SEED_STOCK',farm_source_ref,source_ref:stock.ref,warehouse_id,lot_id,unit:'SEED',
    net_available_seeds:stock.value.net_available_seeds,allowed_field_ids:[A,B]};
  }}
 });

 };
 composeApp();
 address=await app.listen({host:'127.0.0.1',port:openid?15487:0});
 const chromium=await import('@playwright/test').then(m=>m.chromium),expect=await import('@playwright/test').then(m=>m.expect);
 browser=await chromium.launch({executablePath:process.env.GEOX_TEST_CHROMIUM??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const browserContext=await browser.newContext({viewport:{width:1440,height:1000},timezoneId:'UTC'});browserContext.setDefaultTimeout(16000);const page=await browserContext.newPage();
 if(openedConfig)await browserContext.route('**/*',r=>{
  const origin=new URL(r.request().url()).origin;
  return origin===address||origin===new URL(issuer).origin?r.continue():r.abort();
 });
 if(thermalScenario||lowBurden)await browserContext.route('**/*',r=>new URL(r.request().url()).origin===address?r.continue():r.abort());
 if(wx){
  if(weatherScenario)await page.clock.setFixedTime(new Date(weatherNow));
  await browserContext.route('**/*',r=>new URL(r.request().url()).origin===address?r.continue():r.abort());
 }
 // Real public tile requests are not part of this synthetic farm journey.
 await browserContext.route('https://tile.openstreetmap.org/**',r=>r.abort());
 page.on('dialog',d=>d.accept());
 page.on('response',r=>{if(r.status()===403)console.log('TEST_DENIAL',r.request().method(),new URL(r.url()).pathname);});
 page.on('pageerror',e=>console.log('BROWSER_PAGE_ERROR',e.message));
 page.on('response',r=>{if(r.status()===401)void r.text().then(v=>console.log('BROWSER_401',new URL(r.url()).pathname,v.slice(0,150))).catch(()=>{});});
 page.on('response',r=>{if(r.request().method()==='POST'&&new URL(r.url()).pathname.startsWith('/api/')&&!r.ok())void r.text().then(v=>console.log('BROWSER_WRITE_ERROR',new URL(r.url()).pathname,r.status(),v.slice(0,120))).catch(()=>{});});

 const rect=name=>page.getByRole('region',{name});
 const home=rect('田块目录'),setupUI=rect('隔离农场设置'),sowing=rect('农场种子计划');
 const farmValue=label=>sowing.locator('dt').filter({hasText:new RegExp('^'+label+'$')}).locator('xpath=following-sibling::dd[1]');
 const action=(name)=>page.getByRole('button',{name,exact:true});
 const apiResponse=(method,ends)=>page.waitForResponse(r=>r.request().method()===method&&new URL(r.url()).pathname.endsWith(ends),{timeout:10000})
  .then(async r=>{assert(r.ok(),method+' '+ends+' '+r.status()+' '+(await r.text()).slice(0,200));return r;});
 const open=async label=>{if(await action('返回农场').count())await action('返回农场').click();
  await home.getByRole('button',{name:new RegExp(label)}).click();
 };
 let firstOpenedLogin=!!openedConfig;
 const login=async()=>{
  await page.getByRole('link',{name:'经理登录'}).click();
  if(openid){
   if(openedConfig)await page.waitForURL(u=>u.origin===new URL(issuer).origin);
   if(openedConfig&&!firstOpenedLogin){
    await page.locator('#password').waitFor();
    const username=page.locator('#username');
    if(await username.isVisible()){if(await username.isEditable())await username.fill(openedReceipt.username);else assert.equal(await username.inputValue(),openedReceipt.username);}
    else await page.getByText(openedReceipt.username,{exact:true}).first().waitFor();
   }else await page.locator('#username').fill(openedReceipt?.username??'geox-farm-manager-test');
   await page.locator('#password').fill(firstOpenedLogin?process.env.GEOX_TEST_OIDC_TEMP_PASSWORD:process.env.GEOX_TEST_OIDC_PASSWORD);
   await page.locator('#kc-login').click();
   if(firstOpenedLogin){
    await page.locator('#password-new').fill(process.env.GEOX_TEST_OIDC_PASSWORD);
    await page.locator('#password-confirm').fill(process.env.GEOX_TEST_OIDC_PASSWORD);
    await page.locator('form').filter({has:page.locator('#password-new')}).getByRole('button',{name:'Submit',exact:true}).click();
    await page.waitForURL(u=>u.href===address+'/manager/decisions'||u.origin===new URL(issuer).origin&&u.searchParams.get('execution')==='VERIFY_PROFILE');
    if(new URL(page.url()).searchParams.get('execution')==='VERIFY_PROFILE'){
     // Keycloak can require first-use profile completion for an admin-opened
     // account. Enter only disposable test profile data on the real IdP form.
     await page.locator('#firstName').fill('TEST_ONLY');
     await page.locator('#lastName').fill('Manager');
     await page.locator('#email').fill('geox-d2-fixture@example.invalid');
     await page.locator('form').filter({has:page.locator('#email')}).getByRole('button',{name:'Submit',exact:true}).click();
    }
    firstOpenedLogin=false;
   }
   await page.waitForURL(address+'/manager/decisions');
  }
 };
 await page.goto(address+'/manager/decisions');
 await login();
 console.log('P18_PHASE=SETUP');
 await page.getByLabel('第一块田名称').fill('TEST_ONLY 田块 A');
 if(!lowBurden){await page.getByText('已有文档面积（可选）',{exact:true}).click();await page.getByLabel('首次田块登记面积').fill('20');}
 await expect(action('打开首块田边界')).toHaveCount(0);
 const delayFirstDirectory=acceptance==='no-device';
 const fieldRoute='**/api/v1/manager/fields';
 let pendingReadback=false,registrationPosts=0;
 const delayDirectory=async route=>{
  const response=await route.fetch();
  if(route.request().method()==='POST'){
   registrationPosts++;pendingReadback=response.ok();
  }else if(pendingReadback){
   pendingReadback=false;
   const body=await response.json();
   await route.fulfill({response,json:{...body,fields:[]}});
   return;
  }
  await route.fulfill({response});
 };
 if(delayFirstDirectory)await page.route(fieldRoute,delayDirectory);
 await action('确认登记第一块田').click();
 const firstBoundary=rect('首块田登记后的下一步').getByRole('button',{name:'打开首块田边界',exact:true});
 if(delayFirstDirectory){
  await expect(page.getByText(/尚未取得独立读取权限/)).toBeVisible();
  await expect(firstBoundary).toHaveCount(0);
  await page.unrouteAll({behavior:'wait'});
  await page.reload();
  await expect(page.getByText('田块已登记且独立读取权限已核验。')).toBeVisible();
  assert.equal(registrationPosts,1);
  console.log('TEST_ONLY_FIRST_FIELD_RECEIPT_RECONCILES_AFTER_RELOAD_WITHOUT_DUPLICATE_CREATE=PASS');
 }
 await expect(firstBoundary).toBeVisible();
 if(acceptance){
  await firstBoundary.click();
  await expect(rect('田块档案').getByLabel('选择边界文件',{exact:true})).toBeVisible();
  await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'总览',exact:true}).click();
 }else await open('TEST_ONLY 田块 A');
 if(openedConfig&&!openedFarm)await expect(setupUI).toHaveCount(0);
 else {await page.getByText('隔离测试农场设置（按需展开）',{exact:true}).click();await expect(setupUI).toBeVisible({timeout:10000}).catch(async e=>{console.log('BODY',await page.locator('body').innerText());throw e;});}
 if(!acceptance||openedFarm){
 await setupUI.getByLabel('第二块田名称').fill('TEST_ONLY 田块 B');
 await action('登记第二块田').click();
 await expect(setupUI.getByText(/第二块田：TEST_ONLY 田块 B/)).toBeVisible();
 }
 const rolePage=async name=>{
  if(openid)return page;
  const ctx=await browser.newContext();const p=await ctx.newPage();
  await p.goto(address+'/auth/login?test_role='+name);
  const anchor=p.getByRole('region',{name:'田块目录'}).getByRole('button',{name:/TEST_ONLY 田块 A/});
  await anchor.click();console.log('P18_ROLE_OPEN='+name);
  await p.getByText('隔离测试农场设置（按需展开）',{exact:true}).click();
  await expect(p.getByRole('region',{name:'隔离农场设置'})).toBeVisible({timeout:12000});
  return p;
 };
 if(!openid)preparing=false;
 const admin=acceptance&&!openedFarm?null:await rolePage('admin');
 const keeperPage=acceptance?null:await rolePage('keeper');
 const directory=async(read,write)=>{
  const select=admin.getByLabel('允许经理读取第二块田和计划');
  await select.setChecked(read);
  if(read)await admin.getByLabel('允许登记第二块田的初始确认').setChecked(write);
  const ack=admin.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname.endsWith('/farm-setup/directory'));
  await admin.getByRole('button',{name:'确认农场归属与权限',exact:true}).click();assert((await ack).ok());
  await expect(admin.getByText('归属与田块权限已保存。')).toBeVisible();console.log('P18_DIRECTORY='+read+':'+write);
 };
 const setStock=async(seeds,lot='GEOX-TEST-SEEDS')=>{
  const reload=keeperPage.getByRole('button',{name:'重新读取农场设置',exact:true});
  const lotInput=keeperPage.getByLabel('批次号');
  const submit=keeperPage.getByRole('button',{name:'保存共享种子批次',exact:true});
  const setupPath='/api/v1/manager/fields/'+A+'/farm-setup';
  const refreshMatch=r=>r.request().method()==='GET'&&new URL(r.url()).pathname===setupPath;
  if(lot==='TEST-OTHER-BATCH'){
   // Hold the real read response. The old form was editable while that
   // response was in flight, then silently reset the newly typed batch.
   const url='**'+setupPath;
   let release,entered;
   const barrier=new Promise(ok=>{release=ok;}),started=new Promise(ok=>{entered=ok;});
   const gate=async route=>{
    if(route.request().method()!=='GET')return route.continue();
    entered();await barrier;
    await route.continue();
   };
   await keeperPage.route(url,gate);
   try{
    const pending=keeperPage.waitForResponse(refreshMatch);
    await reload.click();await started;
    try{
     await expect(lotInput).toBeDisabled({timeout:1500});
     await expect(submit).toBeDisabled({timeout:1500});
    }finally{release();}
    assert((await pending).ok());
   }finally{release();await keeperPage.unroute(url,gate);}
  }else{
   const pending=keeperPage.waitForResponse(refreshMatch);
   await reload.click();assert((await pending).ok());
  }
  await expect(lotInput).toBeEditable();
  console.log('P18_STOCK_ENTRY='+seeds+':'+lot);
  await keeperPage.getByLabel('仓库编号').fill('GEOX-TEST-W');
  await lotInput.fill(lot);
  await keeperPage.getByLabel('净可用量（粒）').fill(String(seeds));
  const ack=keeperPage.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===setupPath+'/stock');
  await submit.click();const sent=await ack;assert(sent.ok());
  const body=sent.request().postDataJSON();
  assert.equal(body.lot_id,lot);assert.equal(body.net_available_seeds,seeds);
  const ref=(await sent.json()).item.revision;
  await expect(keeperPage.getByText(/共享种子台账已保存/)).toBeVisible();
  const persisted=await keeperPage.evaluate(path=>fetch(path).then(r=>r.json()),setupPath);
  assert.deepEqual(persisted.item.stock,{revision:ref,warehouse_id:'GEOX-TEST-W',lot_id:lot,net_available_seeds:seeds,current:true});
 };
 if(openedFarm){
  await directory(true,false);
  const granted=await page.evaluate(async()=>await (await fetch('/api/v1/manager/fields')).json());
  assert.equal(granted.additional_registration_field_id,profile.additional_registration_ids[0],JSON.stringify(granted));
  await action('返回农场').click();
  const third=rect('登记获准的追加田块');
  await third.getByLabel('追加田块名称',{exact:true}).fill('TEST_ONLY 开户后第三田');
  await third.getByText('已有文档面积（可选）',{exact:true}).click();await third.getByLabel('追加田块登记面积（ha，可留空）',{exact:true}).fill('7');
  const ack=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/v1/manager/fields');
  await third.getByRole('button',{name:'确认登记追加田块',exact:true}).click();
  const reply=await ack;assert(reply.ok(),await reply.text());
  const actual=(await reply.json()).field_id;
  assert.equal(actual,profile.additional_registration_ids[0]);
  assert.equal((await query('SELECT COUNT(*)::int n FROM public.field_index_v1 WHERE tenant_id=$1 AND field_id=$2',[profile.scope.tenant_id,actual])).rows[0].n,1);
  await expect(home.getByRole('button',{name:/TEST_ONLY 开户后第三田/})).toBeVisible();
  const exited=apiResponse('POST','/auth/logout');await action('退出登录').click();await exited;await browserContext.clearCookies();await page.reload();await login();await expect(home.getByRole('button',{name:/TEST_ONLY 开户后第三田/})).toBeVisible();
  console.log('TEST_ONLY_ACTUAL_OPENED_IDENTITY_ADDITIONAL_FIELD_CREATED_AND_RELOADED=PASS');
  await open('TEST_ONLY 田块 A');
 }
 if(!acceptance){
 await directory(true,true);
 await setStock(amounts.start);
 if(!openid){
  await expect(admin.getByRole('button',{name:'保存共享种子批次',exact:true})).toHaveCount(0);
  await expect(keeperPage.getByRole('button',{name:'确认农场归属与权限',exact:true})).toHaveCount(0);
 }
 }
 const screen=name=>page.screenshot({path:join(output,name),fullPage:true});
 const savedPlans=new Map(),original=new Map(),newBasis=new Map(),businessWrites=[];
 page.on('request',r=>{const p=new URL(r.url()).pathname;if(['POST','PUT'].includes(r.method())&&p.startsWith('/api/v1/manager/fields/'))businessWrites.push({method:r.method(),path:p});});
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
  const button=generation.getByRole('button',{name:initial?'生成候选生产方案':'更新候选生产方案',exact:true});
  await expect(button).toBeEnabled({timeout:10000}).catch(async e=>{console.log('BASIS_CAPTURE_BUTTON_DIAGNOSTIC',await page.locator('body').innerText());throw e;});
  const basis=apiResponse('POST','/'+field+'/decision-bases').catch(e=>e);
  await button.click();
  const response=await basis;if(response instanceof Error){console.log('BASIS_CAPTURE_DIAGNOSTIC',await page.locator('body').innerText());throw response;}
  const body=await response.json();assert.equal(body.item.basis.program_fact_id,program.fact_id);
  if(multiSatellite&&!closedClock){
   const sat=body.item.basis.satellite_reference;
   assert.equal(sat?.program_fact_id,program.fact_id);
   assert.equal(sat.boundary_version,String(boundaries.get(field).version));
   assert.equal(sat.action_authority,false);
   assert.equal(sat.rows.length,1);
   assert.equal(sat.rows[0].status,'NO_VALID_PIXELS');
  }
  if(multiWeather&&(!continuous||!closedClock)){
   const w=body.item.basis.weather_reference;
   assert.equal(w?.program_fact_id,program.fact_id);
   assert.equal(w.boundary_version,String(boundaries.get(field).version));
   assert.equal(w.action_authority,false);
  }
  return body.item;
 };
 const landTab=()=>page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'田块档案',exact:true}).click();
 const boundaries=new Map();
 const verifyBoundary=async(field)=>{
  await landTab();
  const land=rect('田块档案');
  await expect(land.getByRole('region',{name:'已登记边界预览'})).toBeVisible();
  const x=await page.evaluate(f=>fetch('/api/v1/manager/fields/'+f+'/geometry').then(r=>r.json()),field);
  assert.deepEqual(x.geometry,boundaries.get(field).geometry);
  assert.equal(x.geometry_updated_ts_ms,boundaries.get(field).version);
 };
 const registerBoundary=async field=>{
  await landTab();
  const land=rect('田块档案'),lon=soyResearch?(field===A?-85.40:-85.39):(field===A?5.00:5.01),lat=soyResearch?42.40:52.01,edge=field===A?.005:.0036;
  const geo={type:'Polygon',coordinates:[[[lon,lat],[lon+edge,lat],[lon+edge,lat+edge],[lon,lat+edge],[lon,lat]]]};
  await land.getByLabel('选择边界文件',{exact:true}).setInputFiles({name:'TEST_ONLY-boundary.geojson',mimeType:'application/geo+json',buffer:Buffer.from(JSON.stringify(geo))});
  await expect(land.getByRole('region',{name:'待确认边界预览'})).toBeVisible();
  const written=apiResponse('PUT','/'+field);
  await land.getByRole('button',{name:'确认保存边界',exact:true}).click();await written;
  await expect(land.getByText(/边界已保存并完成原生回读/)).toBeVisible();
  const x=await page.evaluate(f=>fetch('/api/v1/manager/fields/'+f+'/geometry').then(r=>r.json()),field);
  assert.deepEqual(x.geometry,geo);assert(Number(x.geometry_updated_ts_ms)>0);
  boundaries.set(field,{geometry:geo,version:x.geometry_updated_ts_ms});
 };
 if(acceptance){
  const intake=acceptance==='midseason-intake';
  const midseason=acceptance==='midseason'||intake;
  const tick=async advance=>{
   if(advance){weatherNow+=advance; t.mock.timers.setTime(weatherNow);await page.clock.setFixedTime(new Date(weatherNow));}
   return wx.loop.tick();
  };
  const wxCard=rect('田块天气预报');
  if(wx){
   await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'田块监测',exact:true}).click();
   await expect(wxCard.getByText('登记有效边界后才能读取田块天气。',{exact:true})).toBeVisible();
   assert.equal(await tick(0),'WAIT_FOR_SAVED_BOUNDARY');
   assert.equal(wx.count(),0);
   // The foreground cannot be the first request to the synthetic provider.
   try{
    await registerBoundary(A);
    await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'田块监测',exact:true}).click();
    assert.equal(wx.count(),0);
    assert.equal(await tick(300000),'REFRESHED');
    assert.equal(wx.count(),1);
   }finally{releaseWeather();holdWeather=null;}
   await expect(wxCard.getByText('13.0 °C',{exact:true})).toBeVisible();
   await expect(wxCard.getByText(/模型网格降水估算，非实测降雨/)).toBeVisible();
   assert.equal(wx.count(),1);
  }else await registerBoundary(A);
  if(objectStore)await s2.prepare(A);
  if(cropSkillScenario){
   // A separate authorized maintainer installs data-only crop packages
   // through the actual documented registry HTTP entry. The manager is never
   // given maintenance rights and no qualified science is asserted.
   const {registerSkillsV1Routes}=await import('../src/routes/skills_v1.ts');
   const adminApp=Fastify();
   const scope={tenant_id:profile.scope.tenant_id,project_id:profile.scope.project_id,group_id:profile.scope.group_id};
   const oldTokens=process.env.GEOX_TOKENS_JSON,oldRuntime=process.env.GEOX_RUNTIME_ENV;
   process.env.GEOX_RUNTIME_ENV='development';
   process.env.GEOX_TOKENS_JSON=JSON.stringify({version:'ao_act_tokens_v0',tokens:[{...scope,token:'isolated-maintainer-token',token_id:'isolated-maintainer-id',actor_id:'isolated-maintainer',role:'admin',scopes:['skill.definition.write','skill.binding.write'],revoked:false}]});
   t.after(async()=>{if(oldTokens===undefined)delete process.env.GEOX_TOKENS_JSON;else process.env.GEOX_TOKENS_JSON=oldTokens;if(oldRuntime===undefined)delete process.env.GEOX_RUNTIME_ENV;else process.env.GEOX_RUNTIME_ENV=oldRuntime;await adminApp.close();});
   await db.exec(await readFile(new URL('../db/migrations/2026_04_30_security_audit_event_v1.sql',import.meta.url),'utf8'));
   registerSkillsV1Routes(adminApp,pool);
   const methods=(id)=>({thermal_method_id:id,reviewed_sowing_adapter:null,production_science_adapter:id.replace('THERMAL','PRODUCTION')});
   const descriptor={crop_code:'TEST_CROP_001',label:'TEST_ONLY 新作物',products:[{product_type:'TEST_CROP_001_GRAIN',label:'TEST_ONLY 新作物籽粒'}],...(dynamicCropMethod?{methods:methods('TEST_ONLY_THERMAL_REFERENCE_A_V1')}:{})};
   let expectedBinding=null;
   const register=async(version,manifest,status='ACTIVE')=>{
    const payload={schema:'geox.manager.crop-package.v1',action:status==='ACTIVE'?'install':'disable',scope,crop_code:descriptor.crop_code,version,expected_binding_fact_id:expectedBinding,reason:'TEST_ONLY browser lifecycle',...(status==='ACTIVE'?{descriptor:manifest}:{})};
    const response=await adminApp.inject({method:'POST',url:'/api/v1/skill/register',headers:{authorization:'Bearer isolated-maintainer-token'},payload});
    assert.equal(response.statusCode,201,response.body);const item=response.json().item;expectedBinding=item.binding_fact_id;
    return {definition:{fact_id:item.definition_fact_id},binding:{fact_id:item.binding_fact_id}};
   };
   const v1=await register('1',descriptor);
   await page.reload();await open('TEST_ONLY 田块 A');await action('登记在产作物季').click();
   const crop=page.getByLabel('在产作物',{exact:true});
   await expect(crop.locator('option[value="TEST_CROP_001"]')).toHaveText(descriptor.label);
   await crop.selectOption(descriptor.crop_code);
   await page.getByLabel('实际作物季开始日期',{exact:true}).fill(day(-65));
   await page.getByLabel('预计作物季结束日期',{exact:true}).fill(day(55));
   if(dynamicCropMethod)await page.getByLabel('实际播种日',{exact:true}).fill(day(-3));
   await action('暂不清楚').click();
   await (await optionalPlanInput(page,'计划收获商品',{exact:true})).selectOption(descriptor.products[0].product_type);
   await (await optionalPlanInput(page,'计划种植面积 ha')).fill('20');
   await (await optionalPlanInput(page,'目标产量 t/ha')).fill('6');
   // Budget number entry defaults CNY; selection is readable, optional before use.
   await page.getByText('作物目标与经营约束（可选）',{exact:true}).click();
   await expect(page.getByLabel('品质',{exact:true})).toHaveValue('');
   await page.getByLabel('预算总上限',{exact:true}).fill('10000');
   await expect(page.getByLabel('预算币种（如 USD）',{exact:true})).toHaveValue('CNY');
   const firstSaved=apiResponse('POST','/'+A+'/programs');await action('保存种植方案').click();
   const first=(await (await firstSaved).json()).item;
   await expect(action('返回农场')).toBeEnabled();
   assert.equal(first.payload.crop_code,descriptor.crop_code);
   assert.equal(first.payload.crop_skill_snapshot.definition_fact_id,v1.definition.fact_id);
   assert.equal(first.payload.crop_skill_snapshot.binding_fact_id,v1.binding.fact_id);
   assert.equal(first.payload.crop_skill_snapshot.version,'1');
   assert.equal(first.payload.crop_skill_snapshot.thermal_method_id,dynamicCropMethod?'TEST_ONLY_THERMAL_REFERENCE_A_V1':null);
   assert.equal(first.payload.targets.yield_target_basis.product_type,descriptor.products[0].product_type);
   assert.deepEqual(first.payload.budget,{max_cost_total:10000,currency:'CNY'});
   assert.equal(first.payload.goal_profile.quality_priority,null);assert.equal(first.payload.goal_profile.manager_intent.quality_priority,'UNSET');
   const readBasis=async plan=>page.evaluate(async({A,id,fact})=>(await fetch('/api/v1/manager/fields/'+A+'/programs/'+id+'/versions/'+fact+'/decision-bases').then(r=>r.json())).item,{A,id:plan.payload.program_id,fact:plan.fact_id});
   let firstBasis=await readBasis(first);assert(firstBasis);
   assert.deepEqual(firstBasis.basis.manager_program_snapshot.payload.crop_skill_snapshot,first.payload.crop_skill_snapshot);
   assert.equal(firstBasis.basis.manager_program_snapshot.declared_target_total_kg,120000);
   assert.equal(firstBasis.basis.status,'PARTIAL');assert.equal(firstBasis.basis.manager_production_science,undefined);assert.equal(firstBasis.basis.action_authority,false);
   await planTab();
   const thermalContext=async()=>(await page.evaluate(async A=>(await fetch('/api/v1/manager/fields/'+A+'/programs').then(r=>r.json())).item,A)).active_season_thermal_context[first.payload.season_id];
   if(dynamicCropMethod){
    await expect(rect('本季积温与生育进度').getByText(/TEST_ONLY A.*40\.0–60\.0 TEST_UNIT/)).toBeVisible();
    const ctx=await thermalContext();assert.equal(ctx.plan_fact_id,first.fact_id);assert.equal(ctx.bounds.method_id,'TEST_ONLY_THERMAL_REFERENCE_A_V1');assert.equal(ctx.stage,null);assert.equal(ctx.action_authority,false);
    const gen=rect('自动生成生产候选方案');await expect(gen.getByRole('button',{name:/^(生成|更新)候选生产方案$/})).toBeEnabled();
    const [scienceAck]=await Promise.all([apiResponse('POST','/'+A+'/decision-bases'),gen.getByRole('button',{name:/^(生成|更新)候选生产方案$/}).click()]);
    const scienceA=(await scienceAck.json()).item;assert.equal(scienceA.basis.program_fact_id,first.fact_id);
    firstBasis=await readBasis(first);assert.deepEqual(firstBasis,scienceA);
    const result=scienceA.basis.manager_production_science.result;assert.equal(result.source_versions.nitrogen,'TEST_ONLY_PRODUCTION_REFERENCE_A_V1');assert.equal(result.candidates[0].measure.product_rate_kg_per_ha,10);assert.equal(result.action_authority,false);
    await expect(rect('第一层：整季科学基准方案').getByText(/已有 1 项科学参考候选/)).toBeVisible();

   }else await expect(page.getByText(/没有经过适用性验证的积温或生育阶段模型，尚未评价/)).toBeVisible();
   // An ordinary manager's first direct declaration is its own dated source.
   // No document or scientific qualification is fabricated, and an old Basis remains exact.
   if(process.env.GEOX_TEST_MANAGER_DECLARATION_INPUTS==='1'){
    await action('核对实际生产资料').click();await action('种子资料').click();
    const form=rect('种子资料');await form.getByRole('button',{name:'录入资料',exact:true}).click();
    await form.locator('input[type=file]').setInputFiles({name:'TEST_ONLY-source.txt',mimeType:'text/plain',buffer:Buffer.from('TEST_ONLY existing record')});
    await expect(form.getByText('TEST_ONLY-source.txt',{exact:true})).toBeVisible();
    await expect(form.getByLabel('资料来源或凭证名称',{exact:true})).toHaveAttribute('required','');
    await expect(form.getByLabel('资料日期',{exact:true})).toHaveAttribute('required','');
    await form.getByRole('button',{name:'取消编辑',exact:true}).click();
    await form.getByRole('button',{name:'录入资料',exact:true}).click();
    await form.getByLabel('品种正式名称').fill('TEST_ONLY 自报品种');
    await expect(form.getByLabel('资料来源或凭证名称',{exact:true})).not.toHaveAttribute('required','');
    await expect(form.getByLabel('资料日期',{exact:true})).not.toHaveAttribute('required','');
    const seedSaved=apiResponse('POST','/'+first.payload.season_id+'/production-inputs');
    await form.getByRole('button',{name:'保存资料',exact:true}).click();const response=await seedSaved;
    const sent=response.request().postDataJSON();assert.equal(sent.seed.original,null);assert.equal(sent.seed.provenance.source_kind,'MANAGER_DECLARATION');assert.equal(sent.seed.provenance.source_ref,'经理本次声明');assert.equal(sent.seed.provenance.source_date,new Date().toISOString().slice(0,10));
    await expect(form.getByText('已保存并回读确认')).toBeVisible();
    await action('返回当前生产计划').click();
    await action('核对实际生产资料').click();await action('实际供水资料').click();
    const water=rect('实际供水资料');await water.getByRole('button',{name:'录入资料',exact:true}).click();
    await water.getByLabel('供水来源',{exact:true}).fill('TEST_ONLY 自报供水');
    await water.getByLabel('可供水开始日期',{exact:true}).fill(day(0));await water.getByLabel('可供水结束日期',{exact:true}).fill(day(5));
    const waterSaved=apiResponse('POST','/'+first.payload.season_id+'/production-inputs');await water.getByRole('button',{name:'保存资料',exact:true}).click();const waterResponse=await waterSaved;
    const w=waterResponse.request().postDataJSON();assert.equal(w.correction_reason,'补录供水资料');assert.deepEqual(w.seed,sent.seed);assert.equal(w.water.provenance.source_kind,'MANAGER_DECLARATION');assert.equal(w.water.flow_m3_per_h,null);assert.equal(w.water.provenance.source_ref,'经理本次声明');
    await expect(water.getByText('已保存并回读确认')).toBeVisible();await action('返回当前生产计划').click();
    assert.deepEqual(await readBasis(first),firstBasis);
    console.log('PASS_MANAGER_DIRECT_DECLARATION_NEW_SEED_WATER_NO_REDUNDANT_SOURCE_OR_CORRECTION_REASON_HISTORY_TEST_ONLY');
   }
   // Version change reuses original program; old Basis remains exact.
   const v2=await register('2',{...descriptor,label:'TEST_ONLY 新作物第二版',...(dynamicCropMethod?{methods:methods('TEST_ONLY_THERMAL_REFERENCE_B_V1')}:{})});
   if(dynamicCropMethod){const held=await thermalContext();assert.equal(held.reason_code,'CROP_THERMAL_METHOD_CHANGED_REVIEW_REQUIRED');assert.equal(held.bounds,null);}
   await page.reload();await open('TEST_ONLY 田块 A');await planTab();
   await action('编辑生产目标').click();await (await optionalPlanInput(page,'目标产量 t/ha')).fill('7');
   await page.getByText('作物目标与经营约束（可选）',{exact:true}).click();
   await expect(page.getByLabel('品质',{exact:true})).toHaveValue('');await page.getByLabel('品质',{exact:true}).selectOption('medium');
   const updated=apiResponse('PUT','/'+first.payload.program_id);await action('保存新版本').click();const second=(await (await updated).json()).item;
   await expect(action('返回农场')).toBeEnabled();
   assert.equal(second.payload.program_id,first.payload.program_id);assert.equal(second.payload.revision.previous_fact_id,first.fact_id);
   assert.equal(second.payload.crop_skill_snapshot.version,'2');assert.equal(second.payload.crop_skill_snapshot.binding_fact_id,v2.binding.fact_id);
   if(dynamicCropMethod){
    assert.equal(second.payload.crop_skill_snapshot.thermal_method_id,'TEST_ONLY_THERMAL_REFERENCE_B_V1');
    const current=await thermalContext();assert.equal(current.plan_fact_id,second.fact_id);assert.equal(current.bounds.method_id,'TEST_ONLY_THERMAL_REFERENCE_B_V1');
    assert.equal(current.bounds.lower_gdu,60);assert.equal(current.bounds.upper_gdu,90);
    await expect(rect('本季积温与生育进度').getByText(/TEST_ONLY B.*60\.0–90\.0 TEST_UNIT/)).toBeVisible();
   }
   let secondBasis=await readBasis(second);assert.equal(secondBasis.basis.manager_program_snapshot.declared_target_total_kg,140000);
   if(dynamicCropMethod){
    const gen=rect('自动生成生产候选方案');
    const [scienceAck]=await Promise.all([apiResponse('POST','/'+A+'/decision-bases'),gen.getByRole('button',{name:/^(生成|更新)候选生产方案$/}).click()]);
    const scienceB=(await scienceAck.json()).item;assert.equal(scienceB.basis.program_fact_id,second.fact_id);secondBasis=await readBasis(second);
    assert.deepEqual(secondBasis,scienceB);assert.equal(scienceB.basis.manager_production_science.result.source_versions.nitrogen,'TEST_ONLY_PRODUCTION_REFERENCE_B_V1');assert.equal(scienceB.basis.manager_production_science.result.candidates[0].measure.product_rate_kg_per_ha,15);
   }
   assert.equal(second.payload.goal_profile.quality_priority,'medium');assert.equal(second.payload.goal_profile.manager_intent.quality_priority,'DECLARED');assert.equal(second.payload.goal_profile.cost_priority,null);assert.deepEqual(secondBasis.snapshot.assertions.find(x=>x.kind==='CUSTOMER_GOAL').value,second.payload.goal_profile);
   assert.deepEqual(secondBasis.basis.manager_program_snapshot.payload.crop_skill_snapshot,second.payload.crop_skill_snapshot);
   assert.deepEqual(await readBasis(first),firstBasis);
   await register('2',null,'DISABLED');
   const readsAtDisable=dynamicCropCurrentReads;
   if(dynamicCropMethod)assert.equal((await thermalContext()).bounds,null);
   await page.reload();await open('TEST_ONLY 田块 A');await planTab();
   await expect(page.getByText(/当前作物能力已停用；历史仍可追溯/)).toBeVisible();
   if(dynamicCropMethod){
    await expect(rect('第一层：整季科学基准方案').getByText(/当前暂无可核对的科学基准候选/)).toBeVisible();
    assert.equal(dynamicCropCurrentReads,readsAtDisable,"disabled method cannot request a fresh scientific input");
   }
   const currentCatalog=await page.evaluate(async A=>(await fetch('/api/v1/manager/fields/'+A+'/programs').then(r=>r.json())).item,A);
   assert(!currentCatalog.crop_catalog.some(d=>d.crop_code===descriptor.crop_code));
   assert(currentCatalog.crop_catalog.some(d=>d.crop_code==='CORN'));
   assert.deepEqual(await readBasis(first),firstBasis);assert.deepEqual(await readBasis(second),secondBasis);
   await action('编辑生产目标').click();await (await optionalPlanInput(page,'目标产量 t/ha')).fill('8');
   await page.getByText('作物目标与经营约束（可选）',{exact:true}).click();
   await expect(page.getByLabel('品质',{exact:true})).toHaveValue('medium');await page.getByLabel('品质',{exact:true}).selectOption('');
   const manualSave=apiResponse('PUT','/'+first.payload.program_id);await action('保存新版本').click();const third=(await (await manualSave).json()).item;
   assert.equal(third.payload.program_id,first.payload.program_id);assert.equal(third.payload.crop_skill_snapshot.version,'2');
   assert.equal(third.payload.goal_profile.quality_priority,null);assert.equal(third.payload.goal_profile.manager_intent.quality_priority,'UNSET');
   await expect(action('返回农场')).toBeEnabled();
   const manualBasis=await readBasis(third);assert.equal(manualBasis.basis.manager_program_snapshot.declared_target_total_kg,160000);assert.equal(manualBasis.basis.manager_production_science,undefined);
   // The actual monitoring tab must discover authorized retained context after an empty read.
   // Advance just the browser clock; no new external provider requests and no business writes.
   await page.clock.install({time:new Date()});
   await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:/^MCFT/}).click();
   const contextUrl=address+'/api/v1/manager/fields/'+A+'/recorded-context';
   const initialRead=page.waitForResponse(r=>r.url()===contextUrl&&r.request().method()==='GET');
   await action('核对当前空间资料').click();const initialContext=await initialRead;
   assert.equal(initialContext.status(),200);const emptyContext=await initialContext.json();
   assert.equal(emptyContext.field_id,A);assert.equal(emptyContext.retained_s2_reference??null,null);
   await expect(action('核对当前空间资料')).toBeEnabled();
   const afterWrites=businessWrites.length;let issued=false;
   const observe=r=>{if(r.url()===contextUrl&&r.method()==='GET')issued=true;};page.on('request',observe);
   const poll=page.waitForResponse(r=>r.url()===contextUrl&&r.request().method()==='GET',{timeout:15000});
   try{for(let i=0;i<62&&!issued;i++)await page.clock.runFor(1000);assert.equal((await poll).status(),200);assert(issued);}finally{page.off('request',observe);}
   assert.equal(businessWrites.length,afterWrites);
   console.log('PASS_MANAGER_OPTIONAL_PRIORITY_INTENT_AND_VISIBLE_MONITOR_EMPTY_CONTEXT_POLL_TEST_ONLY');
   console.log('PASS_CONTROLLED_CROP_PACKAGE_HTTP_TO_DYNAMIC_MANAGER_BROWSER_PLAN_AND_HISTORY_TEST_ONLY');
   console.log('PASS_DYNAMIC_CROP_SKILL_REGISTRY_BROWSER_INTAKE_SAME_PLAN_TARGET_BASIS_VERSION_DISABLE_HISTORY_AND_OPTIONAL_BUDGET_TEST_ONLY');
   if(dynamicCropMethod)console.log('PASS_NEW_SPECIALIST_METHOD_MODULE_CROP_REGISTRY_MANAGER_SAME_PLAN_UPGRADE_DISABLE_HISTORY_TEST_ONLY');
   return;
  }
  if(sharedWater){
   await action('返回农场').click();
   await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'资源资产',exact:true}).click();
   await page.getByLabel('已授权土地',{exact:true}).selectOption(A);
   const panel=rect('人员设备库存供水档案');
   await panel.getByRole('button',{name:'登记资源',exact:true}).click();
   await panel.getByLabel('资源类型',{exact:true}).selectOption('WATER');
   await panel.getByLabel('资源名称',{exact:true}).fill('TEST_ONLY 共享供水');
   await panel.getByLabel('资源具体说明',{exact:true}).fill('TEST_ONLY 井水声明');
   await panel.getByLabel('声明资源数量',{exact:true}).fill('60');
   await panel.getByText('补充资源资料（可选）',{exact:true}).click();
   await panel.getByLabel('声明供水额度 m³',{exact:true}).fill('200');
   await panel.getByLabel('额度起始日期',{exact:true}).fill(day(0));
   await panel.getByLabel('额度结束日期',{exact:true}).fill(day(5));
   await panel.getByLabel('供水有效开始日期',{exact:true}).fill(day(0));
   await panel.getByLabel('供水有效结束日期',{exact:true}).fill(day(5));
   await panel.getByLabel('已有承诺开始时间',{exact:true}).fill(day(1)+'T06:00');
   await panel.getByLabel('已有承诺结束时间',{exact:true}).fill(day(1)+'T10:00');
   await panel.getByLabel('已有承诺类别',{exact:true}).selectOption('SHARED_USE');
   await panel.getByLabel('已有承诺资料来源',{exact:true}).fill('TEST_ONLY 已有用水安排');
   await panel.getByLabel('资源资料来源',{exact:true}).fill('TEST_ONLY 供水登记');
   await panel.getByLabel('资源资料日期',{exact:true}).fill(day(0));
   const savedResource=apiResponse('POST','/'+A+'/shared-resources');
   await panel.getByRole('button',{name:'确认保存资源',exact:true}).click();await savedResource;
   await expect(panel.getByText('资源登记已保存并回读确认')).toBeVisible();
   await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'田块',exact:true}).click();
  }
  // An already-registered season is an explicit handoff precondition, not
  // proof that a customer can import an outside season or its growth stage.
  const existingSeason='test-existing-active-season';
  if(midseason&&!intake)await query(`INSERT INTO public.field_season_index_v1 VALUES($1,$2,$3,'TEST_ONLY existing crop','CORN',$4,$5,'ACTIVE',1,1)`,
    [profile.scope.tenant_id,A,existingSeason,day(-65),day(55)]);
  await page.reload();
  if(wx){
   const homeWeather=rect('农场天气：TEST_ONLY 田块 A');
   await expect(homeWeather.getByText('13.0 °C',{exact:true})).toBeVisible();
   assert.equal(wx.count(),1);
  }
  await open('TEST_ONLY 田块 A');
  if(seedPhotoFixture){
   const phonePhoto=seedPhotoFixture.toLowerCase().endsWith(".jpg");const crop=soyResearch?"SOYBEAN":seedAliasPhoto?"CORN":"WHEAT",expectedLot=soyResearch?"TEST-SOY-ALPHA":seedAliasPhoto?"TEST-CORN-ALPHA":"TEST-WHEAT-001",expectedVariety=soyResearch?"SOY-ALPHA":seedAliasPhoto?"CORN-ALPHA":phonePhoto?"WHEAT-ALPHA":"TEST_ONLY_WHEAT_01",expectedSupplier=phonePhoto?"Seed Example":"TEST_ONLY Seed Example";
   const nav=page.getByRole('navigation',{name:'田块工作区导航',exact:true});
   await nav.getByRole('button',{name:'总览',exact:true}).click();
   await action(soyResearch?'制定大豆生产计划':seedAliasPhoto?'制定玉米生产计划':'制定小麦生产计划').click();
   await page.getByLabel('计划开始日期',{exact:true}).fill(day(-1));
   await page.getByLabel('计划结束日期',{exact:true}).fill(day(100));
   if(soyResearch){await (await optionalPlanInput(page,'计划收获商品',{exact:true})).selectOption('SOYBEAN_GRAIN');await (await optionalPlanInput(page,'目标产量 t/ha')).fill('3');}
   const saved=apiResponse('POST','/'+A+'/programs');await action('保存种植方案').click();const plan=(await (await saved).json()).item;assert.equal(plan.payload.crop_code,crop);
   if(soyResearch)assert.equal(plan.payload.targets.yield_target_basis?.product_type,'SOYBEAN_GRAIN');
   await nav.getByRole('button',{name:'生产资料',exact:true}).click();await action('种子资料').click();
   const seed=rect('种子资料');await seed.getByRole('button',{name:'录入资料',exact:true}).click();
   const path='/api/v1/manager/fields/'+A+'/seasons/'+plan.payload.season_id+'/production-inputs';
   const read=()=>page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),path);
   const original=await read();assert.equal(original.current,null);
   const before=(await query('SELECT count(*)::int n FROM public.facts')).rows[0].n;
   const preview=page.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()==='POST'&&r.request().postDataJSON()?.mode==='PREVIEW_SEED_LABEL');
   await seed.getByRole('region',{name:'扫描种子标签'}).locator('input[type=file]').setInputFiles(seedPhotoFixture);
   const receipt=await preview;assert.equal(receipt.status(),200);let result=(await receipt.json()).item;
   assert.equal(result.crop_hint,crop);assert.equal(result.fields.variety_name,expectedVariety);assert.equal(result.action_authority,false);
   await expect(seed.getByText('标签内容已识别，请一次核对后保存。',{exact:true})).toBeVisible();
   await expect(seed.getByLabel('品种正式名称')).toHaveValue(expectedVariety);
   await expect(seed.getByLabel('供应商')).toHaveValue(expectedSupplier);await expect(seed.getByLabel('种子批次')).toHaveValue(expectedLot);await expect(seed.getByLabel('熟期值')).toHaveValue('');
   assert.deepEqual(await read(),original);assert.equal((await query('SELECT count(*)::int n FROM public.facts')).rows[0].n,before);

   if(seedAliasPhoto){
    const upload=async file=>{
     const resp=page.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()==='POST'&&r.request().postDataJSON()?.mode==='PREVIEW_SEED_LABEL');
     await seed.getByRole('region',{name:'扫描种子标签'}).locator('input[type=file]').setInputFiles(file);
     const receipt=await resp;assert.equal(receipt.status(),200);return (await receipt.json()).item;
    };
    const wrong=await upload(seedWrongPhoto);assert.equal(wrong.crop_hint,'WHEAT');
    await expect(seed.getByText('照片注明的作物与当前作物季代码不一致，请核对并选择对应标签。',{exact:true})).toBeVisible();
    await expect(seed.getByLabel('品种正式名称')).toHaveValue('');
    assert.deepEqual(await read(),original);
    result=await upload(seedAliasPhoto);assert.equal(result.crop_hint,'MAIZE');assert.deepEqual(result.crop_hints,['MAIZE']);
    await expect(seed.getByText('标签内容已识别，请一次核对后保存。',{exact:true})).toBeVisible();
    await expect(seed.getByLabel('品种正式名称')).toHaveValue(expectedVariety);
    await expect(seed.getByLabel('种子批次')).toHaveValue(expectedLot);
    assert.deepEqual(await read(),original);assert.equal((await query('SELECT count(*)::int n FROM public.facts')).rows[0].n,before);
   }
   const confirmedPhoto=seedAliasPhoto??seedPhotoFixture;
   const write=page.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()==='POST'&&!r.request().postDataJSON()?.mode);
   await seed.getByRole('button',{name:'保存资料',exact:true}).click();assert.equal((await write).status(),200);await expect(seed.getByText('已保存并回读确认')).toBeVisible();
   const after=await read();assert.equal(after.versions.length,1);assert.equal(after.current.intent.seed.crop_code,crop);assert.equal(after.current.intent.seed.variety_name,expectedVariety);assert.equal(after.current.original_sha256,result.original_sha256);assert.equal(after.current.intent.seed.original.base64,(await readFile(confirmedPhoto)).toString('base64'));assert.equal(after.versions[0].intent.seed.original.base64,undefined);assert.equal(after.versions[0].intent.seed.original.sha256,result.original_sha256);assert.equal(after.versions[0].intent.seed.original.bytes,(await readFile(confirmedPhoto)).length);
   assert.equal((await query('SELECT count(*)::int n FROM public.facts')).rows[0].n,before+1);
   const view=await page.evaluate(p=>fetch(p).then(r=>r.json()).then(x=>x.item),'/api/v1/manager/fields/'+A+'/programs/'+plan.payload.program_id+'?view=production-plan&fact_id='+plan.fact_id);
   assert.equal(view.fact_id,plan.fact_id);assert.equal(view.production_plan.seed.variety_name,expectedVariety);assert.equal(view.production_plan.sources.seasonal_fact_id,after.current.fact_id);
   assert.equal((await query('SELECT count(*)::int n FROM public.facts')).rows[0].n,before+1);
   if(soyResearch){
    assert.equal(plan.payload.crop_skill_snapshot.production_science_adapter,'SOYBEAN_ESTABLISHMENT_RETAINED_REFERENCE_V1');
    assert.equal(plan.payload.variety_code??null,null);
    const uri='/api/v1/manager/fields/'+A+'/programs/'+plan.payload.program_id+'?view=production-plan&fact_id='+plan.fact_id;
    const readPlan=()=>page.evaluate(async uri=>{const r=await fetch(uri,{cache:'no-store'});return {status:r.status,body:await r.json()};},uri);
    const readPreview=async()=>{const r=await readPlan();assert.equal(r.status,200,JSON.stringify(r.body));return r.body.item.production_plan.sources.current_science_preview;};
    assert.equal((await readPreview()).results.sowing.status,'NOT_EVALUATED');
    const sc={...profile.scope,field_id:A},boundary=await soyBoundary(sc);
    assert.equal(boundary.region_hint.country_code,'US');
    // Entire retained DecisionResult is the original historic ADR benchmark
    // output. Independent TEST_ONLY site/row-spacing declarations are
    // fixture source facts, not inferred from the label or field polygon.
    const source=JSON.parse(await readFile(new URL('./fixtures/TEST_ONLY-MSU-SOYBEAN-DECISION-RESULT.json',import.meta.url),'utf8'));
    const flags={test_only:true,action_authority:false,production_eligible:false},method='MSU_SOYBEAN_15IN_PLANTING_POPULATION_REFERENCE_V1';
    const issued_at=new Date(Date.now()-1000).toISOString(),valid_until=new Date(Date.now()+180000).toISOString();
    const record=(fact_id,more)=>{const r={scope:sc,program_fact_id:plan.fact_id,season_id:plan.payload.season_id,fact_id,issued_at,...flags,...more};return {...r,content_sha256:fieldDigest(r)};};
    const period={season_start_date:original.season.start_date,season_end_date:original.season.end_date};
    const site=record('TEST_ONLY-soy-region-spacing',{...period,region:'US',agricultural_region_code:'US-MI',row_spacing_in:15,
     reference_applicability:'INDEPENDENT_SYNTHETIC_SOURCE_CONTEXT_ONLY',method_id:method,region_source_ref:'TEST_ONLY-regional-reference',row_spacing_source_ref:'TEST_ONLY-row-spacing-observation'});
    const population_reference=record('TEST_ONLY-soy-retained-decision',{...period,valid_until,schema:'GEOX_RETAINED_SOYBEAN_ESTABLISHMENT_REFERENCE_V1',crop_code:'SOYBEAN',product_type:'SOYBEAN_GRAIN',
     method_id:method,source_use:'INTERNAL_TEST_ONLY_RETAINED_RESEARCH_REFERENCE_NOT_COMMERCIAL',source_artifact_hash:'sha256:fd9d35b3d3dadc5ca1829e792689bb19690ed420efee101ddecf0f0082e3cc4d',decision_result:source});
    const makeBundle=(siteValue,ref)=>{
     const inputs={sowing:{site:siteValue,population_reference:ref}},selection=[{role:'sowing.site',ref:siteValue.fact_id,sha256:siteValue.content_sha256},{role:'sowing.population_reference',ref:ref.fact_id,sha256:ref.content_sha256}];
     const bytes=Buffer.from(JSON.stringify({scope:sc,season_id:plan.payload.season_id,boundary_sha256:boundary.boundary_sha256,boundary_version:boundary.boundary_version,inputs,selection}));
     const source_sha256=createHash('sha256').update(bytes).digest('hex');soyBundles.set(source_sha256,bytes);
     return {status:'ACTIVE',mode:'CURRENT',field_id:A,season_id:plan.payload.season_id,boundary_sha256:boundary.boundary_sha256,boundary_version:boundary.boundary_version,source_sha256,approval_ref:'TEST_ONLY-independent-soy-reference-admission',valid_until};
    };
    const grant=makeBundle(site,population_reference);
    policy.r2_production_science_sources=[grant];policy.revision++;
    const evaluated=await readPreview();
    assert.equal(evaluated.results.sowing.status,'REFERENCE_EVALUATED',JSON.stringify(evaluated));
    assert.deepEqual(evaluated.candidates,[]);
    const reference=evaluated.reference_summary.sowing_population_reference;
    assert.equal(reference.quantity,Number(source.structuredAction.materialParameters[0].value.decimal));
    assert.equal(reference.unit,'seed/acre');assert.equal(reference.action_authority,false);
    assert.equal(evaluated.results.irrigation.status,'NOT_EVALUATED');
    const wrongSite=record('TEST_ONLY-soy-other-spacing',{...(()=>{const {content_sha256,...r}=site;return r;})(),row_spacing_in:30});
    policy.r2_production_science_sources=[makeBundle(wrongSite,population_reference)];policy.revision++;
    const wrong=await readPreview();assert.equal(wrong.results.sowing.status,'NOT_EVALUATED');assert.deepEqual(wrong.candidates,[]);
    policy.r2_production_science_sources=[{...grant,status:'REVOKED'}];policy.revision++;
    const revoked=await readPreview();assert.equal(revoked.results.sowing.status,'NOT_EVALUATED');assert.deepEqual(revoked.candidates,[]);
    assert.equal((await query('SELECT count(*)::int n FROM public.facts')).rows[0].n,before+1);
    console.log('PASS_MANAGER_SOYBEAN_PHOTO_ORIGINAL_PLAN_EXISTING_RETAINED_ADR_SOURCE_REFERENCE_ONLY_WRONG_CONTEXT_AND_REVOKE_TEST_ONLY');
   }
   const photo={mode:'PREVIEW_SEED_LABEL',original:{name:'TEST_ONLY-WHEAT-SEED-LABEL',media_type:confirmedPhoto.toLowerCase().endsWith('.jpg')?'image/jpeg':'image/png',base64:(await readFile(confirmedPhoto)).toString('base64')}};
   const tryPreview=async(p,body)=>page.evaluate(async({p,body})=>{
    const session=await fetch('/api/session',{cache:'no-store'}).then(r=>r.json());
    const r=await fetch(p,{method:'POST',headers:{'content-type':'application/json','x-fdw-csrf':session.csrf},body:JSON.stringify(body)});return r.status;
   },{p,body});
   assert.equal(await tryPreview(path.replace(plan.payload.season_id,'nonexistent-season'),photo),404);
   assert.equal(await tryPreview(path,{...photo,original:{...photo.original,base64:Buffer.from('not an image').toString('base64')}}),400);
   assert.equal(await tryPreview(path,{...photo,original:{...photo.original,media_type:'image/jpeg',base64:Buffer.alloc(70000).toString('base64')}}),400);
   const granted=[...policy.field_grants];policy.field_grants=granted.filter(x=>x!=='WRITE_PRODUCTION_INPUTS');policy.revision++;
   try{assert.equal(await tryPreview(path,photo),403);}finally{policy.field_grants=granted;policy.revision++;}
   assert.equal((await query('SELECT count(*)::int n FROM public.facts')).rows[0].n,before+1);
   console.log(soyResearch?'PASS_MANAGER_SOYBEAN_SEED_PHOTO_OCR_NO_FACT_UNTIL_CONFIRM_ONCE_ORIGINAL_HASH_READBACK_TEST_ONLY':seedAliasPhoto?'PASS_MANAGER_CORN_MAIZE_SEED_ALIAS_WRONG_WHEAT_REJECTED_ONE_CONFIRMATION_TEST_ONLY':'PASS_MANAGER_WHEAT_SEED_PHOTO_OCR_NO_FACT_UNTIL_CONFIRM_ONCE_ORIGINAL_HASH_READBACK_TEST_ONLY');return;
  }
  await planTab();
  if(!intake&&!midseason)await action('已确定玉米 · 新建计划季').click();
  if(midseason&&!intake&&existingSeasonReuse){
   // The normal plan entry must not preselect when there is a genuine choice.
   const insertOther=()=>query('INSERT INTO public.field_season_index_v1 VALUES($1,$2,$3,$4,$5,$6,$7,$8,2,2)',[profile.scope.tenant_id,A,'test-second-same-field-active-season','TEST_ONLY second crop','CORN',day(-30),day(40),'ACTIVE']);
   await insertOther();
   await page.reload();await open('TEST_ONLY 田块 A');await planTab();
   const selectExisting=()=>action('为已有作物季制定计划').click();
   const writesBefore=businessWrites.length;
   await selectExisting();await expect(page.getByLabel('实际作物季')).toHaveValue('');
   await expect(page.getByLabel('实际作物季').locator('option[value="'+existingSeason+'"]')).toHaveCount(1);
   await expect(page.getByLabel('实际作物季').locator('option[value="test-second-same-field-active-season"]')).toHaveCount(1);
   assert.equal(businessWrites.length,writesBefore);
   // Remove only the fixture precondition; the legitimate first season is
   // never changed. Repeat the same explicit manager route at unique scope.
   await query('DELETE FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3',[profile.scope.tenant_id,A,'test-second-same-field-active-season']);
   await page.reload();await open('TEST_ONLY 田块 A');await planTab();
   await page.evaluate(()=>{
    const count={explicit_existing_entry_clicks:0,season_selection_changes:0,period_input_events:0};
    window.__existingSeasonReuseCounts=count;
    document.addEventListener('click',e=>{if(e.target?.closest('button')?.textContent?.trim()==='为已有作物季制定计划')count.explicit_existing_entry_clicks++;});
    document.addEventListener('change',e=>{if(e.target?.getAttribute('aria-label')==='实际作物季')count.season_selection_changes++;});
    for(const type of ['input','change'])document.addEventListener(type,e=>{if(['计划开始日期','计划结束日期'].includes(e.target?.getAttribute('aria-label')))count.period_input_events++;});
   });
   await selectExisting();
   await expect(page.getByLabel('实际作物季')).toHaveValue(existingSeason);
   await expect(page.getByLabel('计划开始日期')).toHaveCount(0);
   await expect(page.getByLabel('计划结束日期')).toHaveCount(0);
   assert.equal(businessWrites.length,writesBefore);
  }else if(midseason&&!intake){
   await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'总览',exact:true}).click();
   const openWork=rect('现在可以做什么');
   await expect(openWork.getByRole('button',{name:'制定玉米生产计划',exact:true})).toHaveCount(0);
   await openWork.getByRole('button',{name:'使用已登记的在产作物季',exact:true}).click();
   await expect(page.getByLabel('实际作物季')).toHaveValue(existingSeason);
  }
  if(intake){
   assert.equal((await query('SELECT count(*)::int AS n FROM public.field_season_index_v1')).rows[0].n,0);
   await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'总览',exact:true}).click();
   await action('登记在产作物季').click();
   await page.getByLabel('在产作物',{exact:true}).selectOption(thermalScenario?'CORN':'SOYBEAN');
   await page.getByLabel('实际作物季开始日期',{exact:true}).fill(day(-65));
   await page.getByLabel('预计作物季结束日期',{exact:true}).fill(day(recoveryBin?12:55));
   if(lowBurden)await action('暂不清楚').click();else await page.getByLabel('经理自报生育阶段',{exact:true}).fill('TEST_ONLY 开花期');
   if(thermalScenario)await page.getByLabel('实际播种日',{exact:true}).fill(day(-3));
   if(thermalQualified&&!thermalPhoto)await (await optionalPlanInput(page,'种子标签品种代码',{exact:true})).fill(thermalCultivar);
  }else if(midseason){
   if(!existingSeasonReuse)await page.getByLabel('实际作物季').selectOption(existingSeason);
   await expect(page.getByLabel('计划开始日期')).toHaveCount(0);
  }else{
   await page.getByLabel('计划开始日期').fill(day(crossSeason?90:-1));
   await page.getByLabel('计划结束日期').fill(day(crossSeason?190:100));
  }
  const label=lowBurden?(intake?day(-65).slice(0,4)+'年 大豆在产计划 · TEST_ONLY 田块 A':day(crossSeason?90:-1).slice(0,4)+'年 玉米生产计划 · TEST_ONLY 田块 A'):midseason?'TEST_ONLY 季中接手':'TEST_ONLY 无设备管理';
  if(lowBurden){
   await expect(page.getByLabel('计划名称')).toHaveValue(label);
   await expect(page.getByLabel('计划种植面积 ha')).not.toBeVisible();
   await expect(page.getByLabel('目标产量 t/ha')).not.toBeVisible();
   if(intake)await expect(page.getByLabel('经理自报生育阶段')).toHaveValue('暂不清楚');
  }else{await page.getByLabel('计划名称').fill(label);await (await optionalPlanInput(page,'计划种植面积 ha')).fill('20');}
  if(!midseason&&!lowBurden){
   // The ordinary manager can consult farm resources without committing or
   // losing an unsaved draft. Returning also refreshes the authorized directory.
   let navigationWrites=0;
   const watch=r=>{if(new URL(r.url()).pathname.startsWith('/api/v1/manager/')&&r.method()!=='GET')navigationWrites++;};
   page.on('request',watch);
   try{
    await action('返回农场').click();
    const nav=page.getByRole('navigation',{name:'农场导航'});
    await nav.getByRole('button',{name:'资源资产',exact:true}).click();
    await nav.getByRole('button',{name:'田块',exact:true}).click();
    await open('TEST_ONLY 田块 A');
    await expect(page.getByLabel('计划名称')).toHaveValue(label);
    await expect(page.getByLabel('计划种植面积 ha')).toHaveValue('20');
    assert.equal(navigationWrites,0);
   }finally{page.off('request',watch);}
   console.log('TEST_ONLY_FARM_DRAFT_RESOURCE_NAVIGATION_PRESERVES_UNSAVED_PLAN_NO_WRITE=PASS');
  }
  const saved=apiResponse('POST','/'+A+'/programs');
  await action('保存种植方案').click();
  const planResponse=await saved,plan=(await planResponse.json()).item;
  if(existingSeasonReuse){
   assert.equal(planResponse.status(),200);
   assert.equal(plan.payload.season_id,existingSeason);
   const posted=planResponse.request().postDataJSON();
   assert.equal(posted.season_id,existingSeason);assert.equal(posted.create_planned_season,undefined);assert.equal(posted.active_season_intake,undefined);
   await expect(action('返回农场')).toBeEnabled();
   const retained=await query('SELECT season_id,status,start_date::text start_date,end_date::text end_date FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2',[profile.scope.tenant_id,A]);
   assert.deepEqual(retained.rows,[{season_id:existingSeason,status:'ACTIVE',start_date:day(-65),end_date:day(55)}]);
   assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE record_json->>'type'='field_season_upserted_v1'")).rows[0].n,0);
   assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE record_json->>'type'='field_program_v1'")).rows[0].n,1);
   // The original trusted write still fails closed even with the exact
   // previously accepted season identifier and body after revocation.
   const old=[...policy.field_grants];policy.field_grants=old.filter(x=>x!=='WRITE_FIELD_PROGRAM');policy.revision++;
   try{const denied=await page.evaluate(async({url,body})=>{
    const {csrf}=await fetch('/api/session').then(r=>r.json());const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json','x-fdw-csrf':csrf},body:JSON.stringify(body)});return r.status;
   },{url:'/api/v1/manager/fields/'+A+'/programs',body:posted});assert.equal(denied,403);}finally{policy.field_grants=old;policy.revision++;}
   assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE record_json->>'type'='field_program_v1'")).rows[0].n,1);
   const counts=await page.evaluate(()=>window.__existingSeasonReuseCounts);
   assert.deepEqual(counts,{explicit_existing_entry_clicks:1,season_selection_changes:0,period_input_events:0});
   const result={...counts,exact_existing_season_bound:true,created_season_facts:0,same_field_season_rows:retained.rows.length,multiple_existing_unselected:true,revoked_write_rejected:true,actual_sowing_inferred:false,test_only:true};
   await writeFile(join(output,'existing-season-reuse.json'),JSON.stringify(result,null,2));console.log('PASS_EXACT_EXISTING_ACTIVE_SEASON_REUSE',JSON.stringify(result));return;
  }
  if(crossSeason){
   await expect(action('返回农场')).toBeEnabled();
   const currentId='test-only-registered-active-A',secondId='test-only-registered-active-C';
   const addActive=id=>query(`INSERT INTO public.field_season_index_v1 VALUES($1,$2,$3,'TEST_ONLY in progress','CORN',$4,$5,'ACTIVE',1,1)`,[profile.scope.tenant_id,A,id,day(-30),day(45)]);
   const factCount=async()=> (await query('SELECT count(*)::int n FROM public.facts')).rows[0].n;
   const seasonCount=async()=> (await query('SELECT count(*)::int n FROM public.field_season_index_v1')).rows[0].n;
   const fieldNav=()=>page.getByRole('navigation',{name:'田块工作区导航',exact:true}),shared=rect('当前生产计划'),picker=page.getByLabel('已有经营计划',{exact:true});
   const fresh=async()=>{await page.reload();await expect(page.getByRole('heading',{name:'农场工作区'})).toBeVisible();};
   const farmProduct=async name=>{await fresh();const fieldChoice=page.getByLabel('本次管理的田块',{exact:true});if(await fieldChoice.count())await fieldChoice.selectOption(A);await page.getByRole('navigation',{name:'GEOX 五产品导航',exact:true}).getByRole('button',{name:new RegExp('^'+name)}).click();await expect(picker).toBeVisible();};
   const fieldPage=async name=>{await fresh();await open('TEST_ONLY 田块 A');await expect(picker).toBeVisible();await fieldNav().getByRole('button',{name,exact:true}).click();};
   const missing=async()=>{await expect(shared.getByRole('region',{name:'选择在产作物季'})).toContainText(/尚无生产计划|多个登记在产季/);await expect(picker).toHaveValue('');};
   const stable=async(id,count,writes)=>{await expect(picker).toHaveValue(id);assert.equal(await factCount(),count);assert.equal(businessWrites.length,writes);};
   // State 1: one planned future program, no current season. Both entrances may reuse it.
   const initialFacts=await factCount(),initialWrites=businessWrites.length;
   await farmProduct('FOP');await stable(plan.payload.program_id,initialFacts,initialWrites);
   await fieldPage('科学评估');await stable(plan.payload.program_id,initialFacts,initialWrites);
   // Season turnover: a sole closed historical plan must not be selected for
   // an explicitly planned next season with no program. These are fixture-only
   // catalog transitions; the product navigation must not write business facts.
   const nextId='test-only-next-planned-B';
   const status=async(id,value)=>query('UPDATE public.field_season_index_v1 SET status=$1 WHERE field_id=$2 AND season_id=$3',[value,A,id]);
   await status(plan.payload.season_id,'CLOSED');
   await query(`INSERT INTO public.field_season_index_v1 VALUES($1,$2,$3,'TEST_ONLY next season','CORN',$4,$5,'PLANNED',1,1)`,[profile.scope.tenant_id,A,nextId,day(400),day(500)]);
   for(const name of ['FOP','ADR','Asset Line','B-Line']){await farmProduct(name);await expect(shared.getByRole('region',{name:'选择计划作物季'})).toContainText('下一个计划季尚无生产计划');await stable('',initialFacts,initialWrites);}
   for(const name of ['生产季计划','科学评估','季内经营']){await fieldPage(name);await expect(shared.getByRole('region',{name:'选择计划作物季'})).toBeVisible();await stable('',initialFacts,initialWrites);}
   await farmProduct('FOP');await shared.getByRole('button',{name:'为该计划季制定计划',exact:true}).click();await expect(page.getByLabel('实际作物季',{exact:true})).toHaveValue(nextId);assert.equal(await factCount(),initialFacts);assert.equal(businessWrites.length,initialWrites);
   await fieldPage('科学评估');await picker.selectOption(plan.payload.program_id);await stable(plan.payload.program_id,initialFacts,initialWrites);await fieldNav().getByRole('button',{name:'季内经营',exact:true}).click();await stable(plan.payload.program_id,initialFacts,initialWrites);
   console.log('PASS_CROSS_SEASON_CLOSED_HISTORY_NEVER_REPLACES_NEXT_PLANNED_WITHOUT_PLAN_AND_EXPLICIT_HISTORY_REMAINS_READABLE');
   await status(plan.payload.season_id,'PLANNED');
   await farmProduct('FOP');await expect(shared.getByRole('region',{name:'选择计划作物季'})).toContainText('多个计划季');await stable('',initialFacts,initialWrites);
   console.log('PASS_CROSS_SEASON_MULTIPLE_PLANNED_REQUIRE_EXPLICIT_SELECTION');
   await query('DELETE FROM public.field_season_index_v1 WHERE field_id=$1 AND season_id=$2',[A,nextId]);
   await addActive(currentId);const before=await factCount(),writes=businessWrites.length;
   // State 2: actual active A has no plan, future B alone must never be substituted.
   for(const name of ['FOP','ADR','Asset Line','B-Line']){await farmProduct(name);await missing();await stable('',before,writes);}
   for(const name of ['方案概览','生产季计划','科学评估','生产资料','季内经营','资源约束','设备与供水','作业证据','工作安排']){await fieldPage(name);await missing();await stable('',before,writes);}
   await expect(rect('田块独立日常工作')).toBeVisible();
   console.log('PASS_CROSS_SEASON_ACTIVE_WITH_NO_PLAN_NEVER_OPENS_SOLE_FUTURE_ON_EITHER_ENTRY_ZERO_WRITES');
   // Existing season has an explicit direct entry, no extra season or duplicate plan.
   await farmProduct('FOP');await missing();await shared.getByRole('button',{name:'为该在产季制定计划',exact:true}).click();
   await expect(page.getByLabel('实际作物季',{exact:true})).toHaveValue(currentId);
   assert.equal(businessWrites.length,writes);assert.equal(await factCount(),before);
   await page.getByLabel('计划名称',{exact:true}).fill('TEST_ONLY 实际在产原计划');
   const activeSaved=apiResponse('POST','/'+A+'/programs');await action('保存种植方案').click();const active=(await (await activeSaved).json()).item;
   assert.equal(active.payload.season_id,currentId);assert.notEqual(active.payload.program_id,plan.payload.program_id);assert.equal(await seasonCount(),2);
   await expect(action('返回农场')).toBeEnabled();
   const bothFacts=await factCount(),bothWrites=businessWrites.length;
   // State 3: one active and one future plan. Home and field automatically agree on A.
   for(const name of ['FOP','ADR','Asset Line','B-Line']){await farmProduct(name);await stable(active.payload.program_id,bothFacts,bothWrites);}
   for(const name of ['方案概览','生产季计划','科学评估','生产资料','季内经营','资源约束','设备与供水','作业证据']){await fieldPage(name);await stable(active.payload.program_id,bothFacts,bothWrites);}
   await fieldPage('工作安排');await stable('',bothFacts,bothWrites);await expect(rect('田块独立日常工作')).toBeVisible();
   // A cancelled explicit season switch leaves the original editable draft untouched.
   await fieldPage('生产季计划');await expect(picker).toHaveValue(active.payload.program_id);
   await action('编辑生产目标').click();await (await optionalPlanInput(page,'目标产量 t/ha')).fill('8');
   let cancelled=false;page.removeAllListeners('dialog');page.once('dialog',async d=>{cancelled=d.message().includes('切换计划');await d.dismiss();});
   await picker.selectOption(plan.payload.program_id);await expect(picker).toHaveValue(active.payload.program_id);await expect(page.getByLabel('目标产量 t/ha')).toHaveValue('8');assert(cancelled);
   await stable(active.payload.program_id,bothFacts,bothWrites);page.on('dialog',d=>d.accept());
   console.log('PASS_CROSS_SEASON_CANCEL_EXPLICIT_SWITCH_PRESERVES_DIRTY_ORIGINAL_NO_WRITES');
   // Authorised explicit future selection remains selected across product navigation.
   await fieldPage('科学评估');await picker.selectOption(plan.payload.program_id);await expect(picker).toHaveValue(plan.payload.program_id);
   for(const panel of ['季内经营','科学评估','工作安排','资源约束']){await fieldNav().getByRole('button',{name:panel,exact:true}).click();await stable(plan.payload.program_id,bothFacts,bothWrites);}
   console.log('PASS_CROSS_SEASON_CURRENT_PLAN_PREFERRED_AND_EXPLICIT_FUTURE_SELECTION_PRESERVED_ZERO_WRITES');
   await addActive(secondId);const multiFacts=await factCount(),multiWrites=businessWrites.length;
   // State 4: two active seasons, do not guess even though only one active has a plan.
   for(const name of ['FOP','ADR']){await farmProduct(name);await missing();await stable('',multiFacts,multiWrites);}
   for(const name of ['方案概览','科学评估','季内经营','工作安排']){await fieldPage(name);await missing();await stable('',multiFacts,multiWrites);}
   await picker.selectOption(active.payload.program_id);await expect(picker).toHaveValue(active.payload.program_id);
   await fieldNav().getByRole('button',{name:'科学评估',exact:true}).click();await stable(active.payload.program_id,multiFacts,multiWrites);
   assert.equal(await seasonCount(),3);const catalog=await page.evaluate(async field=>(await fetch('/api/v1/manager/fields/'+field+'/programs').then(r=>r.json())).item,A);
   assert.equal(catalog.programs.length,2);assert(catalog.programs.some(x=>x.fact_id===plan.fact_id&&x.payload.season_id===plan.payload.season_id));assert(catalog.programs.some(x=>x.fact_id===active.fact_id&&x.payload.season_id===currentId));
   console.log('PASS_CROSS_SEASON_MULTIPLE_ACTIVE_REQUIRE_EXPLICIT_SELECTION_NO_WRONG_SEASON_OR_DUPLICATE_WRITES');
   // Once the active seasons close, a unique next planned program is preferred
   // over any number of historical plans. Explicit historical review survives.
   await status(currentId,'CLOSED');await status(secondId,'CLOSED');
   for(const name of ['FOP','ADR','Asset Line','B-Line']){await farmProduct(name);await stable(plan.payload.program_id,multiFacts,multiWrites);}
   for(const name of ['生产季计划','科学评估','季内经营']){await fieldPage(name);await stable(plan.payload.program_id,multiFacts,multiWrites);}
   await picker.selectOption(active.payload.program_id);await stable(active.payload.program_id,multiFacts,multiWrites);
   console.log('PASS_CROSS_SEASON_NEXT_PLANNED_PREFERRED_OVER_CLOSED_HISTORY_NO_WRITES');
   await screen('cross-season-explicit-context.png');return;
  }
  if(lowBurden){
   assert.equal(plan.payload.name,label);assert.equal(plan.payload.targets.yield_kg_per_ha,null);assert.equal(plan.payload.targets.planned_area_ha??null,null);
   assert.equal(plan.payload.variety_code??null,null);
   await expect(action('返回农场')).toBeEnabled();
   const before=businessWrites.length;
   const products=page.getByRole('navigation',{name:'田块工作区导航',exact:true});
   await expect(page.getByRole('button',{name:'工作区菜单'})).not.toBeVisible();await expect(products.locator('[data-product-entry]')).toHaveCount(5);await expect(products.locator('.gxFieldSubpages button')).toHaveCount(12);await expect(page.getByRole('navigation',{name:'计划工作台分区'})).toHaveCount(0);
   for(const [name,surface] of [['MCFT','monitor'],['ADR','science'],['Asset Line','resources'],['B-Line','execution'],['FOP','planHome']]){
    const choice=products.getByRole('button',{name:new RegExp('^'+name)});
    await choice.click();await expect(choice).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('.r2DecisionFlow')).toHaveAttribute('data-view',surface);
    if(surface==='execution')await expect(rect('原计划作业证据核对')).toBeVisible();
    if(surface==='monitor'){
     const monitor=rect('田块天气和卫星监测');
     await expect(monitor).toBeVisible();await expect(rect('田块档案')).toHaveCount(0);
     // Visibility/retained-source reconciliation used to leave stale weather
     // nodes because the weather and history siblings shared a React key.
     for(let i=0;i<3;i++){
      await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
      await monitor.getByRole('button',{name:'重新核对监测资料',exact:true}).click();
      await expect(monitor.getByRole('region',{name:'田块天气预报',exact:true})).toHaveCount(1);
      await expect(monitor.getByRole('heading',{name:'最新留存卫星影像与植被变化',exact:true})).toHaveCount(1);
      await expect(monitor.getByRole('region',{name:'历史观测与水分预测',exact:true})).toHaveCount(1);
     }
     console.log('PASS_MONITOR_UNIQUE_WEATHER_SATELLITE_HISTORY_AFTER_RECONCILIATION');
    }
    if(surface==='planHome'){await expect(rect('第一层：整季科学基准方案')).toBeVisible();await expect(rect('第二层：实施条件')).toBeVisible();await expect(rect('第一层：整季科学基准方案').locator('details.gxBaselineDetails')).toBeVisible();assert.equal(await rect('第一层：整季科学基准方案').locator('details.gxBaselineDetails').evaluate(e=>e.open),false);await expect(rect('自动生成生产候选方案')).toHaveCount(0);await expect(rect('原计划作业证据核对')).toHaveCount(0);}
    if(surface==='resources')await expect(rect('人员设备库存供水档案')).toBeVisible();
   }
   assert.equal(businessWrites.length,before);
   await expect(page.getByLabel('已有经营计划')).toHaveValue(plan.payload.program_id);
   await screen('consolidated-navigation-fop-desktop.png');
   await products.getByRole('button',{name:'设备与供水',exact:true}).click();
   await expect(page.getByRole('heading',{name:'设备与供水',exact:true})).toBeVisible();
   await expect(rect('田块设备档案')).toBeVisible();
   await expect(rect('人员设备库存供水档案')).toHaveCount(0);
   await products.getByRole('button',{name:'季内经营',exact:true}).click();
   await expect(rect('当前计划季内经营入口')).toBeVisible();
   await expect(rect('自动生成生产候选方案')).toHaveCount(0);
   assert.equal(businessWrites.length,before);
   // ADR keeps the original season/history reachable without a second default archive card.
   await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'生产资料',exact:true}).click();
   const seasonArchive=rect('作物季档案与历史生产资料'),archiveToggle=seasonArchive.getByText('查看已登记作物季与历史计划',{exact:true});
   await expect(seasonArchive.getByRole('region',{name:'已保存季节生产目标'})).toHaveCount(0);
   const archiveReload=apiResponse('GET','/'+A+'/programs');
   await seasonArchive.getByRole('button',{name:'重新读取作物季档案',exact:true}).click();await archiveReload;
   await archiveToggle.click();
   const originalArchive=seasonArchive.getByRole('region',{name:'已保存季节生产目标'}).filter({hasText:label});
   await expect(originalArchive).toBeVisible();
   await originalArchive.getByRole('button',{name:'打开已保存计划',exact:true}).click();
   await expect(page.locator('.r2DecisionFlow')).toHaveAttribute('data-view','plan');
   assert.equal(businessWrites.length,before);
   console.log('PASS_ADR_COLLAPSED_SEASON_ARCHIVE_REFRESH_AND_OPEN_ORIGINAL_PLAN_NO_WRITE_TEST_ONLY');
   if(!openedConfig&&!process.env.GEOX_TEST_OIDC_URL){
    // Change only the isolated Owner policy, not product data. Reopen read-only,
    // then explicitly refresh the restored grant on the same original plan.
    const grants=[...policy.field_grants];
    policy.field_grants=grants.filter(g=>g!=='WRITE_FIELD_PROGRAM'&&g!=='CAPTURE_DECISION_BASIS');policy.revision++;
    try{
     await page.reload();await open('TEST_ONLY 田块 A');await planTab();
     await page.getByLabel('已有经营计划',{exact:true}).selectOption(plan.payload.program_id);
     await expect(action('重新核对计划权限')).toBeVisible();
     await expect(action('编辑生产目标')).toHaveCount(0);
     assert.equal(businessWrites.length,before);
    }finally{policy.field_grants=grants;policy.revision++;}
    const policyRead=apiResponse('GET','/'+A+'/programs');await action('重新核对计划权限').click();
    const refreshed=(await (await policyRead).json()).item;
    assert.equal(refreshed.program_write_available,true);
    assert.equal(refreshed.basis_capture_available,true);
    assert.equal(refreshed.programs.find(p=>p.payload.program_id===plan.payload.program_id).fact_id,plan.fact_id);
    await expect(action('编辑生产目标')).toBeVisible();
    assert.equal(businessWrites.length,before);
    console.log('PASS_MANAGER_READ_ONLY_GRANT_RESTORE_EXPLICIT_CATALOG_REFRESH_SAME_PLAN_NO_WRITE_TEST_ONLY');
    policy.field_grants=grants.filter(g=>g!=='CAPTURE_DECISION_BASIS');policy.revision++;
    try{
     await page.reload();await open('TEST_ONLY 田块 A');await planTab();
     await page.getByLabel('已有经营计划',{exact:true}).selectOption(plan.payload.program_id);
     await products.getByRole('button',{name:/^ADR/}).click();
     await expect(action('重新核对决策资料权限')).toBeVisible();
     await expect(action('保存新的决策时点')).toBeDisabled();
     assert.equal(businessWrites.length,before);
    }finally{policy.field_grants=grants;policy.revision++;}
    const basisPolicyRead=apiResponse('GET','/'+A+'/programs');await action('重新核对决策资料权限').click();
    const basisRefreshed=(await (await basisPolicyRead).json()).item;
    assert.equal(basisRefreshed.basis_capture_available,true);
    assert.equal(basisRefreshed.program_write_available,true);
    assert.equal(basisRefreshed.programs.find(p=>p.payload.program_id===plan.payload.program_id).fact_id,plan.fact_id);
    await expect(action('保存新的决策时点')).toBeEnabled();
    assert.equal(businessWrites.length,before);
    await products.getByRole('button',{name:/^FOP/}).click();
    console.log('PASS_MANAGER_BASIS_GRANT_INDEPENDENT_REFRESH_SAME_PLAN_NO_WRITE_TEST_ONLY');
   }
   if(connectionFixture){
    // An ordinary manager already has an independently authorized identity and
    // plan. The owner fixture enrolled one simulated device prior to this
    // browser session; the manager never sees credential or protocol inputs.
    await products.getByRole('button',{name:'设备与供水',exact:true}).click();
    const card=rect('已获准设备连接'),device=connectionFixture.device_id;
    const candidate=card.getByLabel('可连接设备',{exact:true});
    await expect(candidate).toHaveValue(device);
    await expect(card.getByText(/系统已识别能力/)).toBeVisible();
    await expect(card.locator('input,textarea')).toHaveCount(0);
    const confirmation=card.getByRole('button',{name:'确认连接到本田',exact:true});
    // Lose only the browser's response after the real binding transaction
    // succeeds. Manager must not repeat the one authorized confirmation.
    const connectionPattern='**/resources/device-connections/'+device;let nativeReceipt=null,postCount=0;
    const loseReceipt=async route=>{
     if(route.request().method()!=='POST')return route.continue();
     postCount++;assert.deepEqual(route.request().postDataJSON(),{});
     const native=await route.fetch();assert.equal(native.status(),200);nativeReceipt=await native.json();
     await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({ok:false,error:'TEST_ONLY_CONNECTION_RECEIPT_UNAVAILABLE'})});
    };
    await page.route(connectionPattern,loseReceipt);
    const posted=page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname.endsWith('/resources/device-connections/'+device),{timeout:10000});
    await confirmation.click();const bindingResponse=await posted;
    assert.equal(bindingResponse.status(),503);assert.deepEqual(bindingResponse.request().postDataJSON(),{});
    assert.equal(nativeReceipt.device_id,device);assert.equal(nativeReceipt.field_id,A);assert.equal(nativeReceipt.action_authority,false);assert.equal(nativeReceipt.test_only,true);
    await expect(card.getByText('已确认连接到本田，系统正在重新读取设备能力和观测。',{exact:true})).toBeVisible({timeout:15000});
    await expect(confirmation).toHaveCount(0);assert.equal(postCount,1);await page.unroute(connectionPattern,loseReceipt);
    const fieldResources=await page.evaluate(async A=>await fetch('/api/v1/manager/fields/'+A+'/resources').then(r=>r.json()),A);
    assert.equal(fieldResources.devices.filter(d=>d.device_id===device).length,1);assert.equal(fieldResources.action_authority,false);
    await connectionFixture.emitAfterConnection();
    await expect(card.getByRole('region',{name:'已连接的模拟观测'}).getByText(/23\.4.*模拟观测/)).toBeVisible({timeout:20000});
    await expect(card.getByText(/不代表真实现场实测/)).toBeVisible();
    await expect(page.getByLabel('已有经营计划')).toHaveValue(plan.payload.program_id);
    const exact=await page.evaluate(async({A,id})=>(await fetch('/api/v1/manager/fields/'+A+'/programs/'+id).then(r=>r.json())).item,{A,id:plan.payload.program_id});
    assert.equal(exact.fact_id,plan.fact_id);assert.equal(businessWrites.length,before+1);
    await screen('ordinary-manager-device-connection-test-only.png');
    connectionFixture.revoke();
    await expect(card.getByText(/尚无获准连接入口或当前无连接权限/)).toBeVisible({timeout:20000});
    await expect(card.getByRole('region',{name:'已连接的模拟观测'})).toHaveCount(0);await expect(confirmation).toHaveCount(0);
    assert.equal(businessWrites.length,before+1);
    await products.getByRole('button',{name:/^FOP/}).click();
    await expect(page.getByLabel('已有经营计划')).toHaveValue(plan.payload.program_id);
    assert.equal(businessWrites.length,before+1);
    console.log('PASS_ORDINARY_MANAGER_DEVICE_CONNECTION_ONE_CONFIRMATION_SAME_PLAN_AUTO_OBSERVATION_REVOKE_TEST_ONLY');
    await writeFile(join(output,'device-connection-receipt.json'),JSON.stringify({status:'PASS',test_only:true,real_customer:false,physical_execution:false,production_hold:true,ordinary_manager_binding_confirmations:1,lost_write_receipt_recovered_by_readback:true,manual_technical_parameter_fields:0,device_extra_posts:businessWrites.length-before,planned_season_same_program:true,same_program_fact:true,simulated_observation_auto_read:true,revoked_observation_hidden:true},null,2));
    return;
   }
   if(localDeviceScenario){
    // Connect one exact isolated canonical sensor only after starting without a device.
    // No manager or production identity is used to synthesize live data.
    const {writeDeviceObservationFactV1}=await import('../src/services/device_observation_service_v1.ts');
    const time=Date.now();
    await query('INSERT INTO device_index_v1 VALUES($1,$2,$3)',[profile.scope.tenant_id,'fixture-local-meter','TEST_ONLY local weather and soil']);
    await query('INSERT INTO device_binding_index_v1 VALUES($1,$2,$3,$4)',[profile.scope.tenant_id,A,'fixture-local-meter',time-60000]);
    const base={...profile.scope,field_id:A,device_id:'fixture-local-meter',quality_flags:['OK'],confidence:1,observed_at_ts_ms:time-1000,source_lane:'FORMAL_OPERATION',formal_eligible:true,evidence_level:'FORMAL'};
    await writeDeviceObservationFactV1({query},{...base,metric:'air_temperature',value:21,unit:'°C',source_fact_id:'fixture-local-air'});
    await writeDeviceObservationFactV1({query},{...base,metric:'soil_moisture',value:23,unit:'%VWC',source_fact_id:'fixture-local-soil'});
    // An already adapted pressure gauge uses the existing registry and the
    // generic observation view; no additional metric branch in that view.
    const {reconcileDeviceTemplateSkillBindingsV1}=await import('../src/services/skill_binding_validation_service_v1.ts');
    const {appendSkillBindingFact}=await import('../src/domain/skill_registry/facts.ts');
    const pressure='fixture-local-pressure';
    await query('INSERT INTO device_index_v1 VALUES($1,$2,$3)',[profile.scope.tenant_id,pressure,'TEST_ONLY pressure gauge']);
    await query('INSERT INTO device_binding_index_v1 VALUES($1,$2,$3,$4)',[profile.scope.tenant_id,A,pressure,time-60000]);
    await query("INSERT INTO facts VALUES('local-pressure-register',$1,'control',$2::jsonb)",[new Date().toISOString(),JSON.stringify({type:'device_registered_v1',entity:{tenant_id:profile.scope.tenant_id,device_id:pressure},payload:{device_mode:'real',device_template:'pressure_gauge',created_ts_ms:Date.now()}})]);
    await reconcileDeviceTemplateSkillBindingsV1({query},{...profile.scope,device_id:pressure,template_code:'pressure_gauge'});
    await new Promise(r=>setTimeout(r,4));
    await writeDeviceObservationFactV1({query},{...base,device_id:pressure,metric:'water_pressure',value:320,unit:'kPa',observed_at_ts_ms:Date.now(),source_fact_id:'fixture-local-pressure-point'});
    policy.r2_local_device_display={mode:'TEST_ONLY',status:'ACTIVE',field_id:A,device_ids:['fixture-local-meter',pressure],approval_ref:'local-point-owner-test',valid_until:expires};
    await products.getByRole('button',{name:'设备与供水',exact:true}).click();
    await expect(rect('田块设备档案').getByText('水压：320 kPa',{exact:true})).toBeVisible({timeout:12000});
    await expect(rect('田块设备档案').getByText('TEST_ONLY pressure gauge',{exact:true})).toBeVisible();
    await new Promise(r=>setTimeout(r,4));
    await appendSkillBindingFact({query},{...profile.scope,skill_id:'sensor_quality_inference_v1',version:'v1',category:'OBSERVABILITY',status:'DISABLED',scope_type:'DEVICE',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',bind_target:pressure,priority:10});
    await expect(rect('田块设备档案').getByText('水压：320 kPa',{exact:true})).toHaveCount(0,{timeout:15000});
    assert.equal((await query("SELECT count(*)::int n FROM facts WHERE record_json#>>'{entity,device_id}'=$1 AND record_json#>>'{payload,metric}'='water_pressure'",[pressure])).rows[0].n,1);
    console.log('PASS_LOCAL_PRESSURE_GAUGE_SKILL_DYNAMIC_OBSERVATION_DISABLE_HISTORY_TEST_ONLY');
    if(dynamicTemplateScenario){
     const {registerSkillsV1Routes}=await import('../src/routes/skills_v1.ts'),{registerDevicesV1PrimaryRoutes}=await import('../src/routes/devices_v1.ts'),{projectSkillRegistryReadV1}=await import('../src/projections/skill_registry_read_v1.ts');
     const adminApp=Fastify(),oldTokens=process.env.GEOX_TOKENS_JSON,oldRuntime=process.env.GEOX_RUNTIME_ENV,adminToken='fixture-template-maintainer';
     process.env.GEOX_RUNTIME_ENV='development';process.env.GEOX_TOKENS_JSON=JSON.stringify({version:'ao_act_tokens_v0',tokens:[{...profile.scope,token:adminToken,token_id:'fixture-device-admin',actor_id:'fixture-device-admin',role:'admin',scopes:['skill.definition.write','skill.binding.write','devices.write'],revoked:false}]});
     t.after(async()=>{await adminApp.close();if(oldTokens===undefined)delete process.env.GEOX_TOKENS_JSON;else process.env.GEOX_TOKENS_JSON=oldTokens;if(oldRuntime===undefined)delete process.env.GEOX_RUNTIME_ENV;else process.env.GEOX_RUNTIME_ENV=oldRuntime;});
     await projectSkillRegistryReadV1(pool,profile.scope);registerSkillsV1Routes(adminApp,pool);registerDevicesV1PrimaryRoutes(adminApp,pool);
     const post=async(url,payload,expected)=>{const r=await adminApp.inject({method:'POST',url,headers:{authorization:'Bearer '+adminToken},payload});assert.equal(r.statusCode,expected,JSON.stringify({status:r.statusCode,error:r.json().error??null}));return r.json();};
     const advance=async()=>{if(weatherScenario){weatherNow+=20;t.mock.timers.setTime(weatherNow);await page.clock.setFixedTime(new Date(weatherNow));}else await new Promise(r=>setTimeout(r,5));};
     const code='registered_delivery_monitor',deviceId='fixture-registered-delivery',label='TEST_ONLY new delivery model';
     const pkg={schema:'geox.manager.device-template-package.v1',scope:profile.scope,template_code:code,version:'v1',expected_binding_fact_id:null,action:'install',reason:'TEST_ONLY new observation model',descriptor:{template_code:code,label,metrics:[{metric:'water_pressure',label:'管路压力',group:'water'},{metric:'water_flow_rate',label:'管路流量',group:'water'}]}};
     const device={device_id:deviceId,device_mode:'real',device_template:code,display_name:label};
     const installed=(await post('/api/v1/skill/register',pkg,201)).item;await advance();const registered=await post('/api/v1/devices',device,200);
     assert.equal(registered.registration_unchanged,false);await query('INSERT INTO device_binding_index_v1 VALUES($1,$2,$3,$4)',[profile.scope.tenant_id,A,deviceId,Date.now()]);
     await advance();await writeDeviceObservationFactV1({query},{...base,device_id:deviceId,metric:'water_pressure',value:330,unit:'kPa',observed_at_ts_ms:Date.now(),source_fact_id:'fixture-new-model-pressure'});
     await advance();await writeDeviceObservationFactV1({query},{...base,device_id:deviceId,metric:'water_flow_rate',value:21,unit:'L/min',observed_at_ts_ms:Date.now(),source_fact_id:'fixture-new-model-flow'});
     policy.r2_local_device_display.device_ids.push(deviceId);
     const deviceCard=rect('田块设备档案');await expect(deviceCard.getByText('管路压力：330 kPa',{exact:true})).toBeVisible({timeout:15000});await expect(deviceCard.getByText('管路流量：21 L/min',{exact:true})).toBeVisible();
     await advance();const disabled=(await post('/api/v1/skill/register',{schema:pkg.schema,scope:profile.scope,template_code:code,version:'v1',expected_binding_fact_id:installed.binding_fact_id,action:'disable',reason:'TEST_ONLY disable'},201)).item;
     await expect(deviceCard.getByText('管路压力：330 kPa',{exact:true})).toHaveCount(0,{timeout:15000});
     await advance();const installed2=(await post('/api/v1/skill/register',{...pkg,version:'v2',expected_binding_fact_id:disabled.binding_fact_id,descriptor:{...pkg.descriptor,metrics:[{metric:'water_pressure',label:'升级管路压力',group:'water'}]}},201)).item;
     const upgraded='fixture-registered-delivery-v2';await advance();const registered2=await post('/api/v1/devices',{...device,device_id:upgraded},200);assert.notEqual(registered2.fact_id,registered.fact_id);
     await query('INSERT INTO device_binding_index_v1 VALUES($1,$2,$3,$4)',[profile.scope.tenant_id,A,upgraded,Date.now()]);await advance();await writeDeviceObservationFactV1({query},{...base,device_id:upgraded,metric:'water_pressure',value:350,unit:'kPa',observed_at_ts_ms:Date.now(),source_fact_id:'fixture-new-model-v2-pressure'});
     policy.r2_local_device_display.device_ids.push(upgraded);await expect(deviceCard.getByText('升级管路压力：350 kPa',{exact:true})).toBeVisible({timeout:15000});assert.equal(await deviceCard.getByText('管路压力：330 kPa',{exact:true}).count(),0);
     assert.equal((await query("SELECT count(*)::int n FROM facts WHERE record_json#>>'{entity,device_id}'=$1 AND record_json#>>'{payload,metric}'='water_pressure'",[deviceId])).rows[0].n,1);
     const row=(await query('SELECT record_json FROM facts WHERE fact_id=$1',[registered.fact_id])).rows[0].record_json;assert.equal(row.payload.device_template_registry_ref.definition_fact_id,installed.definition_fact_id);assert.notEqual(installed2.definition_fact_id,installed.definition_fact_id);
     console.log('PASS_ORDINARY_MANAGER_SAME_PLAN_NEW_REGISTERED_DEVICE_TYPE_OBSERVATION_DISABLE_UPGRADE_TEST_ONLY');
    }

    await products.getByRole('button',{name:/^MCFT/}).click();
    const weather=rect('田块天气预报');
    await weather.getByLabel('天气观测来源').selectOption('local');
    await expect(weather.getByText('气温：21 °C',{exact:true})).toBeVisible({timeout:12000});
    await expect(weather.getByText('未来天气预报（公共模型）',{exact:true})).toBeVisible();
    await weather.getByLabel('天气观测来源').selectOption('public');
    await expect(weather.getByText('气温：21 °C',{exact:true})).toHaveCount(0);
    await weather.getByLabel('天气观测来源').selectOption('auto');
    await expect(weather.getByText('气温：21 °C',{exact:true})).toBeVisible();
    const history=rect('历史观测与水分预测');
    await history.getByLabel('土壤观测来源').selectOption('local');
    await expect(history.getByText('土壤体积含水率：23 %VWC',{exact:true})).toBeVisible();
    policy.r2_local_device_display.status='REVOKED';policy.revision++;
    await expect(weather.getByText('气温：21 °C',{exact:true})).toHaveCount(0,{timeout:15000});
    await expect(history.getByText('土壤体积含水率：23 %VWC',{exact:true})).toHaveCount(0,{timeout:15000});
    assert.equal(businessWrites.length,before);
    await products.getByRole('button',{name:/^FOP/}).click();
    console.log('PASS_LOCAL_DEVICE_OBSERVATION_SWITCH_PUBLIC_FUTURE_DISTINCT_REVOKE_TEST_ONLY');
   }
   if(sharedWater){
    await products.getByRole('button',{name:/^Asset Line/}).click();
    const stock=rect('人员设备库存供水档案');await stock.getByRole('button',{name:'登记资源',exact:true}).click();
    await stock.getByLabel('资源类型',{exact:true}).selectOption('STOCK');await stock.getByText('补充资源资料（可选）',{exact:true}).click();await stock.getByLabel('库存商品类别',{exact:true}).selectOption('SEED');
    await stock.getByLabel('资源名称',{exact:true}).fill('TEST_ONLY 表格种子库存');await stock.getByLabel('资源具体说明',{exact:true}).fill('TEST_ONLY 玉米种子');
    const header='来源,版本,盘点日,有效截止日,批次,作物,品种,标签版本,数量口径,单位,每袋粒数,数量,未释放预留,已消耗,其他不可用';
    const row=['TEST_ONLY 仓库导出','csv-v1',day(0),day(10),'LOT-CSV','CORN','VAR-CSV','LABEL-CSV','ON_HAND','seed','','850000','50000','10000','0'];
    await stock.getByLabel('导入种子库存快照',{exact:true}).setInputFiles({name:'stock.csv',mimeType:'text/csv',buffer:Buffer.from(header+'\n'+row.join(',')+'\n')});
    const source=stock.getByLabel('资源资料来源',{exact:true}),sourceDate=stock.getByLabel('资源资料日期',{exact:true});
    await expect(source).toHaveValue('经理登记声明');
    await expect(sourceDate).toHaveValue(new Date().toISOString().slice(0,10));
    await stock.getByRole('button',{name:'采用表中已有批次资料',exact:true}).click();
    for(const [k,v] of [['批次号','LOT-CSV'],['品种名称','VAR-CSV'],['作物代码（与生产季一致）','CORN'],['商品标签版本','LABEL-CSV'],['资源资料来源','TEST_ONLY 仓库导出'],['资源资料日期',day(0)]])await expect(stock.getByLabel(k,{exact:true})).toHaveValue(v);
    await source.fill('TEST_ONLY different explicit source');
    await stock.getByRole('button',{name:'采用表中已有批次资料',exact:true}).click();
    await expect(stock.getByText('原来填入的资料与导出记录不同。请核对差异，不自动覆盖。',{exact:true})).toBeVisible();
    await expect(source).toHaveValue('TEST_ONLY different explicit source');
    await source.fill('TEST_ONLY 仓库导出');
    await expect(stock.getByLabel('声明资源数量',{exact:true})).toHaveValue('');
    assert.equal(businessWrites.length,before);
    await stock.getByLabel('已核实来源、批次、数量口径及有效期',{exact:true}).check();
    const receipt=apiResponse('POST','/shared-resources');await stock.getByRole('button',{name:'确认保存资源',exact:true}).click();await receipt;
    await expect(stock.getByText(/实际可用量：800000 粒/)).toBeVisible();
    const resources=await page.evaluate(async A=>(await fetch('/api/v1/manager/fields/'+A+'/shared-resources').then(r=>r.json())).item,A);
    const saved=resources.current.intent.resources.find(r=>r.name==='TEST_ONLY 表格种子库存');
    assert.equal(saved.quantity,null);assert.equal(saved.seed_balance.version,'csv-v1');assert.equal(saved.seed_balance.consumed,10000);
    assert.equal(businessWrites.length,before+1);
    await products.getByRole('button',{name:/^FOP/}).click();
    console.log('PASS_LOW_BURDEN_SEED_CSV_AUTHORIZED_RESOURCE_READBACK_NO_MANUAL_TECHNICAL_FIELDS_TEST_ONLY');
   }
   const exact=await page.evaluate(async({A,id})=>(await fetch('/api/v1/manager/fields/'+A+'/programs/'+id).then(r=>r.json())).item,{A,id:plan.payload.program_id});
   assert.equal(exact.fact_id,plan.fact_id);
   await page.setViewportSize({width:390,height:844});await expect(page.getByRole('button',{name:'工作区菜单'})).toBeVisible();await expect(products).not.toBeVisible();await page.getByRole('button',{name:'工作区菜单'}).click();await expect(products).toBeVisible();await page.getByRole('button',{name:'工作区菜单'}).click();await expect(products).not.toBeVisible();
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await page.screenshot({path:join(output,'low-burden-five-products-mobile.png')});await page.setViewportSize({width:1440,height:1000});
   await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'工作安排',exact:true}).click();
   const works=rect('田块独立日常工作');await works.getByRole('button',{name:'登记日常工作',exact:true}).click();
   const entry=rect('日常工作登记');await entry.getByLabel('工作名称').fill('TEST_ONLY 下一次巡田');
   await entry.getByLabel('日常工作计划日期').fill(day(0));await entry.getByLabel('日常工作负责人').fill('TEST_ONLY 负责人');
   const drafted=apiResponse('POST','/work-records');await entry.getByRole('button',{name:'确认保存日常工作',exact:true}).click();await drafted;
   await expect(works.getByText('工作已保存并回读确认')).toBeVisible();
   const row=works.locator('article').filter({hasText:'TEST_ONLY 下一次巡田'});
   await row.getByRole('button',{name:'记录完成',exact:true}).click();
   await expect(entry.getByLabel('工作名称',{exact:true})).toHaveCount(0);
   await expect(entry.getByRole('button',{name:'确认保存日常工作'})).toBeDisabled();
   await entry.getByRole('button',{name:'有异常、部分完成或需要更正'}).click();
   await expect(entry.getByLabel('工作状态')).toHaveValue('PLANNED');
   await expect(entry.getByRole('button',{name:'确认保存日常工作'})).toBeDisabled();
   await entry.getByRole('button',{name:'取消编辑'}).click();
   await row.getByRole('button',{name:'记录完成',exact:true}).click();
   await entry.getByRole('button',{name:'仅部分完成',exact:true}).click();
   await expect(entry.getByLabel('日常工作完成日期')).toHaveCount(0);
   await expect(entry.getByRole('button',{name:'确认保存日常工作'})).toBeDisabled();
   await entry.getByLabel('日常工作结果').fill('TEST_ONLY 北半已巡，南半待巡');
   const partial=apiResponse('POST','/work-records');
   await entry.getByRole('button',{name:'确认保存日常工作',exact:true}).click();
   const part=await partial;assert.equal(part.request().postDataJSON().status,'PLANNED');assert.equal(part.request().postDataJSON().actual_on,null);
   const originalWorkId=part.request().postDataJSON().work_id;
   await expect(row.getByText(/经理记录进度.*南半待巡/)).toBeVisible();
   await row.getByRole('button',{name:'记录完成',exact:true}).click();
   await entry.getByRole('button',{name:'已巡完，未见异常',exact:true}).click();
   const finished=apiResponse('POST','/work-records');
   await entry.getByRole('button',{name:'确认保存日常工作',exact:true}).click();
   const done=await finished;const submitted=done.request().postDataJSON();
   assert.equal(submitted.title,'TEST_ONLY 下一次巡田');assert.equal(submitted.responsible_label,'TEST_ONLY 负责人');assert.equal(submitted.status,'COMPLETED');assert.equal(submitted.work_id,originalWorkId);assert.equal(submitted.result,'经理确认已巡田，未见异常');assert(submitted.expected_fact_id);
   await expect(works.getByText('工作已保存并回读确认')).toBeVisible();
   await expect(row.getByText(/经理记录完成.*未见异常/)).toBeVisible();
   const priorWrites=businessWrites.length;
   await action('返回农场').click();
   const farmNav=page.getByRole('navigation',{name:'GEOX 五产品导航',exact:true});
   await farmNav.getByRole('button',{name:/^FOP/}).click();
   await expect(page.locator('.r2DecisionFlow')).toHaveAttribute('data-view','planHome');
   await expect(page.getByLabel('已有经营计划')).toHaveValue(plan.payload.program_id);
   assert.equal(businessWrites.length,priorWrites);
   if(sharedWater){
    await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'季内经营',exact:true}).click();
    const operating=rect('生产季内经营记录');
    await operating.getByRole('button',{name:'登记季内经营',exact:true}).click();
    await operating.getByRole('button',{name:'增加经营明细',exact:true}).click();
    const row1=operating.getByRole('group',{name:'经营明细 1',exact:true});
    await row1.getByLabel('记录类型').selectOption('COST');
    for(const [k,v] of [['项目或商品','TEST_ONLY 运输'],['业务日期',day(0)],['凭证编号','TEST-ONE-VOUCHER'],['凭证行号','1'],['凭证金额','730.80']])await row1.getByLabel(k,{exact:true}).fill(v);
    await row1.getByRole('button',{name:'同一凭证增加下一行',exact:true}).click();
    const row2=operating.getByRole('group',{name:'经营明细 2',exact:true});
    await expect(row2.getByLabel('凭证编号')).toHaveValue('TEST-ONE-VOUCHER');await expect(row2.getByLabel('业务日期')).toHaveValue(day(0));
    await expect(row2.getByLabel('凭证行号')).toHaveValue('');await expect(row2.getByLabel('项目或商品')).toHaveValue('');await expect(row2.getByLabel('凭证金额')).toHaveValue('');
    for(const [k,v] of [['项目或商品','TEST_ONLY 装卸'],['凭证行号','2'],['凭证金额','469.20']])await row2.getByLabel(k,{exact:true}).fill(v);
    const routePath='**/operating-records';let postCount=0,committed=false;
    const lost=async route=>{
     if(route.request().method()==='POST'){
      postCount++;const r=await route.fetch();assert(r.ok(),await r.text());committed=true;await route.abort('failed');
     }else if(committed)await route.abort('failed');else await route.continue();
    };
    await page.route(routePath,lost);
    await operating.getByRole('button',{name:'保存季内经营',exact:true}).click();
    await expect.poll(()=>committed).toBe(true);
    await expect(operating.getByText(/此浏览器上一次本计划的经营登记尚待核对/)).toBeVisible();
    assert.equal(postCount,1);
    await page.unroute(routePath,lost);
    await page.reload();
    const farmProducts=page.getByRole('navigation',{name:'GEOX 五产品导航',exact:true});await farmProducts.getByRole('button',{name:/^FOP/}).click();
    await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'季内经营',exact:true}).click();
    await expect(operating.getByText('已重新核实该次登记。',{exact:true})).toBeVisible();
    await expect(operating.getByRole('list',{name:'支出凭证明细'}).getByText(/730\.80 CNY/)).toBeVisible();
    await expect(operating.getByRole('list',{name:'支出凭证明细'}).getByText(/469\.20 CNY/)).toBeVisible();
    const stored=await page.evaluate(async({A,id})=>(await fetch('/api/v1/manager/fields/'+A+'/programs/'+id+'/operating-records').then(r=>r.json())).item,{A,id:plan.payload.program_id});
    assert.equal(stored.versions.length,1);assert.equal(stored.current.records.lines.length,2);
    assert.equal(stored.current.records.lines.reduce((n,r)=>n+r.amount_minor,0),120000);assert.equal(businessWrites.length,priorWrites+1);
    console.log('PASS_OPERATING_SINGLE_HEADER_TWO_LINES_LOST_ACK_RELOAD_NO_DUPLICATE_TEST_ONLY');
   }
   if(localDeviceScenario){
    // One authentic manager route, exact original program; no duplicate season.
    await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:/^ADR/}).click();
    await expect(rect('本季科学结论与下一步')).toBeVisible();
    await rect('本季科学结论与下一步').getByRole('button',{name:'补充种子品种资料',exact:true}).click();
    const intake=rect('生产资料录入');
    await expect(intake.getByText(/本季：玉米/)).toBeVisible();
    await expect(intake.getByLabel('资料所属作物季')).toHaveCount(0);
    await page.getByText('高级：更正原计划已有的品种代码',{exact:true}).click();const variety=rect('种子品种资料');await variety.getByRole('button',{name:'录入或修改品种代码',exact:true}).click();
    await variety.getByLabel('当前计划品种').fill('TEST_ONLY_LOCAL_CULTIVAR');
    const rev=apiResponse('PUT','/programs/'+plan.payload.program_id);
    await variety.getByRole('button',{name:'保存品种并更新计划依据',exact:true}).click();const revised=(await (await rev).json()).item;
    assert.equal(revised.payload.program_id,plan.payload.program_id);assert.equal(revised.payload.season_id,plan.payload.season_id);assert.equal(revised.payload.revision.previous_fact_id,plan.fact_id);assert.equal(revised.payload.variety_code,'TEST_ONLY_LOCAL_CULTIVAR');
    await expect(variety.getByText(/当前计划品种代码（经理声明）：TEST_ONLY_LOCAL_CULTIVAR/)).toBeVisible();
    await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:/^FOP/}).click();
    await expect(page.getByLabel('已有经营计划')).toHaveValue(plan.payload.program_id);
    await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'季内经营',exact:true}).click();
    const op=rect('生产季内经营记录');await op.getByRole('button',{name:'登记季内经营',exact:true}).click();
    await op.getByRole('button',{name:'新增日常记录（无外部凭证）',exact:true}).click();const record=op.getByRole('group',{name:'经营明细 1',exact:true});
    await expect(record.getByLabel('凭证编号')).toHaveCount(0);
    await record.getByLabel('项目或商品').fill('TEST_ONLY fertilizer');await record.getByLabel('数量').fill('12');
    const saveOp=apiResponse('POST','/operating-records');await op.getByRole('button',{name:'保存季内经营',exact:true}).click();
    const receipt=await saveOp;assert.match(receipt.request().postDataJSON().records.lines[0].source_ref,/^GEOX-MANAGER-DECLARATION-/);
    await expect(op.getByText('已保存并核对季内经营记录。',{exact:true})).toBeVisible();
    const catalog=(await page.evaluate(async A=>(await fetch('/api/v1/manager/fields/'+A+'/programs').then(r=>r.json())).item,A));
    assert.equal(catalog.programs.length,1);assert.equal(catalog.seasons.length,1);assert.equal(catalog.programs[0].fact_id,revised.fact_id);
    console.log('PASS_ADR_INLINE_VARIETY_ORIGINAL_PROGRAM_AUTO_SEASON_DAILY_INTERNAL_REFERENCE_TEST_ONLY');
   }
   console.log('PASS_MANAGER_LOW_BURDEN_FIVE_PRODUCT_EXACT_PLAN_NEW_OR_ACTIVE_QUICK_WORK_NO_DUPLICATE_TEST_ONLY',JSON.stringify({intake,name_auto:true,required_optional_typing:0,normal_result_typing:0,navigation_new_writes:0}));
   return;
  }
  if(thermalScenario){
   if(thermalPhoto){
    // No cultivar code entered in the original Program. Use the ordinary
    // signed-in seed endpoint once for preview and once for confirmation.
    assert.equal(plan.payload.variety_code??null,null);
    const path='/api/v1/manager/fields/'+A+'/seasons/'+plan.payload.season_id+'/production-inputs';
    const original={name:'TEST_ONLY-MAIZE-FAO-PHONE.jpg',media_type:'image/jpeg',base64:(await readFile(new URL('./fixtures/TEST_ONLY-MAIZE-FAO-PHONE.jpg',import.meta.url))).toString('base64')};
    const post=body=>page.evaluate(async({path,body})=>{
     const session=await fetch('/api/session',{cache:'no-store'}).then(r=>r.json());
     const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json','x-fdw-csrf':session.csrf},body:JSON.stringify(body)});
     return {status:r.status,body:await r.json()};
    },{path,body});
    const preview=await post({mode:'PREVIEW_SEED_LABEL',original});assert.equal(preview.status,200,JSON.stringify(preview.body));
    const item=preview.body.item;assert.equal(item.fields.variety_name,thermalCultivar);assert.equal(item.crop_hint,'MAIZE');
    const fields=item.fields;
    const written=await post({request_id:'thermal-photo-identity',expected_fact_id:item.expected_fact_id,correction_reason:item.expected_fact_id?'TEST_ONLY seed photo confirmation':null,
     arable:null,water:null,seed:{crop_code:'CORN',variety_name:fields.variety_name,supplier:fields.supplier??null,lot_code:fields.lot_code??null,label_version:fields.label_version??null,
      maturity_system:fields.maturity_system??null,maturity_value:fields.maturity_value??null,original,provenance:{source_kind:'RETAINED_ORIGINAL',source_ref:original.name,source_date:day(0)}}});
    assert.equal(written.status,200,JSON.stringify(written.body));const fact_id=written.body.item.fact_id;
    const readCatalog=()=>page.evaluate(async A=>(await fetch('/api/v1/manager/fields/'+A+'/programs',{cache:'no-store'}).then(r=>r.json())).item,A);
    const context=(await readCatalog()).active_season_thermal_context[plan.payload.season_id];
    assert.equal(context.cultivar_identity_reference.seasonal_fact_id,fact_id);
    assert.equal(context.cultivar_identity_reference.original_sha256,item.original_sha256);
    assert.equal(context.stage_authority.epistemic_class,'THERMAL_MODEL_DERIVED');
    const sourceGrants=[...policy.field_grants];policy.field_grants=sourceGrants.filter(x=>x!=='READ_PRODUCTION_INPUTS');policy.revision++;
    try{assert.equal((await readCatalog()).active_season_thermal_context[plan.payload.season_id].reason_code,'CULTIVAR_IDENTITY_SOURCE_NOT_AUTHORIZED');}
    finally{policy.field_grants=sourceGrants;policy.revision++;}
    await page.reload();await open('TEST_ONLY 田块 A');await planTab();
    const select=page.getByLabel('已有经营计划',{exact:true});if(await select.inputValue()!==plan.payload.program_id)await select.selectOption(plan.payload.program_id);
    console.log('PASS_MANAGER_M07_PHONE_LABEL_DRIVES_EXISTING_POLICY_NO_MANUAL_VARIETY_TEST_ONLY');
   }
   // Actual ordinary manager entry, same persisted plan and same independent
   // source composition; no browser-supplied thermal input.
   const card=rect('本季积温与生育进度');
   await expect(card.getByText(/20\.0–30\.0 GDU/)).toBeVisible();
   await expect(card.getByText(/经理声明的实际播种日/)).toContainText(day(-3));
   if(thermalQualified)await expect(card.getByText(/已核适用的阶段模型结果/)).toBeVisible();else await expect(card.getByText(/科学阶段：未评价/)).toBeVisible();
   const before=businessWrites.length;
   const read=()=>page.evaluate(async A=>(await fetch('/api/v1/manager/fields/'+A+'/programs').then(r=>r.json())).item,A);
   const progress=async()=>(await read()).active_season_thermal_context[plan.payload.season_id];
   assert.equal((await progress()).bounds.upper_gdu,30);
   if(process.env.GEOX_TEST_THERMAL_METHOD_LIFECYCLE==="1"){
    const {registerSkillsV1Routes}=await import('../src/routes/skills_v1.ts');
    const {builtinCropSkillV1}=await import('../../../packages/crop-skills/src/index.ts');
    const adminApp=Fastify(),scope={tenant_id:profile.scope.tenant_id,project_id:profile.scope.project_id,group_id:profile.scope.group_id};
    const oldTokens=process.env.GEOX_TOKENS_JSON,oldRuntime=process.env.GEOX_RUNTIME_ENV;
    process.env.GEOX_RUNTIME_ENV='development';
    process.env.GEOX_TOKENS_JSON=JSON.stringify({version:'ao_act_tokens_v0',tokens:[{...scope,token:'isolated-thermal-maintainer',token_id:'isolated-thermal-maintainer-id',actor_id:'isolated-thermal-maintainer',role:'admin',scopes:['skill.definition.write','skill.binding.write'],revoked:false}]});
    t.after(async()=>{if(oldTokens===undefined)delete process.env.GEOX_TOKENS_JSON;else process.env.GEOX_TOKENS_JSON=oldTokens;if(oldRuntime===undefined)delete process.env.GEOX_RUNTIME_ENV;else process.env.GEOX_RUNTIME_ENV=oldRuntime;await adminApp.close();});
    await db.exec(await readFile(new URL('../db/migrations/2026_04_30_security_audit_event_v1.sql',import.meta.url),'utf8'));
    registerSkillsV1Routes(adminApp,pool);
    const crop=builtinCropSkillV1('CORN');let binding=null;
    const install=async(version,method)=>{
     const descriptor={crop_code:crop.crop_code,label:crop.label,products:crop.products,methods:{thermal_method_id:method,reviewed_sowing_adapter:crop.reviewed_sowing_adapter,production_science_adapter:crop.production_science_adapter}};
     const response=await adminApp.inject({method:'POST',url:'/api/v1/skill/register',headers:{authorization:'Bearer isolated-thermal-maintainer'},payload:{schema:'geox.manager.crop-package.v1',action:'install',scope,crop_code:'CORN',version,expected_binding_fact_id:binding,reason:'TEST_ONLY thermal method lifecycle',descriptor}});
     assert.equal(response.statusCode,201,response.body);binding=response.json().item.binding_fact_id;
    };
    const basisRead=p=>page.evaluate(async({A,p})=>(await fetch('/api/v1/manager/fields/'+A+'/programs/'+p.payload.program_id+'/versions/'+p.fact_id+'/decision-bases').then(r=>r.json())).item,{A,p});
    const originalBasis=await basisRead(plan);
    await install('2',null);const atDisable=await progress();
    assert.equal(atDisable.reason_code,'CROP_THERMAL_METHOD_CHANGED_REVIEW_REQUIRED');assert.equal(atDisable.bounds,null);assert.equal(atDisable.stage_authority??null,null);
    assert.equal(businessWrites.length,before);
    const revisit=async()=>{await page.reload();await open('TEST_ONLY 田块 A');await planTab();const select=page.getByLabel('已有经营计划',{exact:true});if(await select.inputValue()!==plan.payload.program_id)await select.selectOption(plan.payload.program_id);};
    const saveVersion=async()=>{
     await action('更新原计划依据').click();
     const receipt=apiResponse('PUT','/programs/'+plan.payload.program_id);
     await action('保存新版本').click();return (await (await receipt).json()).item;
    };
    await revisit();await expect(card.getByText(/现行积温方法与原计划版本不同/)).toBeVisible();
    const disabledPlan=await saveVersion();assert.equal(disabledPlan.payload.program_id,plan.payload.program_id);assert.equal(disabledPlan.payload.crop_skill_snapshot.thermal_method_id,null);
    assert.equal((await progress()).bounds,null);
    await install('3',crop.thermal_method_id);
    const reopened=await progress();assert.equal(reopened.reason_code,'CROP_THERMAL_METHOD_CHANGED_REVIEW_REQUIRED');assert.equal(reopened.bounds,null);assert.equal(reopened.stage_authority??null,null);
    await revisit();await expect(card.getByText(/现行积温方法与原计划版本不同/)).toBeVisible();
    const enabledPlan=await saveVersion();assert.equal(enabledPlan.payload.revision.previous_fact_id,disabledPlan.fact_id);assert.equal(enabledPlan.payload.crop_skill_snapshot.thermal_method_id,crop.thermal_method_id);
    const restored=await progress();assert.equal(restored.bounds.upper_gdu,30);
    if(thermalQualified){
     assert.equal(restored.stage_authority.epistemic_class,'THERMAL_MODEL_DERIVED');assert.equal(restored.plan_fact_id,enabledPlan.fact_id);
     const projection=await page.evaluate(async({A,p})=>(await fetch('/api/v1/manager/fields/'+A+'/programs/'+p.payload.program_id+'?view=production-plan&fact_id='+p.fact_id).then(r=>r.json())).item.production_plan.sources.stage_review,{A,p:enabledPlan});
     assert.equal(projection.status,'REVIEW_QUALIFIED_STAGE_CONTEXT');assert.equal(projection.program_fact_id,enabledPlan.fact_id);assert.equal(projection.action_authority,false);
    }
    assert.deepEqual(await basisRead(plan),originalBasis);
    console.log('PASS_MANAGER_THERMAL_METHOD_REBIND_ORIGINAL_PLAN_NO_SILENT_REACTIVATION_AND_EXACT_HISTORY_TEST_ONLY');
    return;
   }

   const readFop=()=>page.evaluate(async({A,plan})=>(await fetch('/api/v1/manager/fields/'+A+'/programs/'+plan.payload.program_id+'?view=production-plan&fact_id='+plan.fact_id).then(r=>r.json())).item.production_plan.sources.stage_review,{A,plan});
   if(thermalQualified){
    const stage=await progress();assert.equal(stage.stage_authority.epistemic_class,'THERMAL_MODEL_DERIVED');
    assert.equal(stage.stage_authority.resolved_biological_stage,'R5_DENT_OR_LATER_PRE_R6_MODEL_ESTIMATE');
    assert.equal(stage.stage_authority.observed_biological_stage_claimed,false);
    await planTab();
    const fop=await readFop();assert.equal(fop.status,'REVIEW_QUALIFIED_STAGE_CONTEXT');assert.equal(fop.stage_authority.hash,stage.stage_authority.determinism_hash);assert.equal(fop.stage_authority.zone_id,'fixture-zone');assert.equal(fop.stage_authority.region_id,'fixture-region');
    await expect(rect('生育阶段关联复查').getByText(/已核适用阶段/)).toBeVisible();
    await expect(rect('生育阶段关联复查').getByText(/分区 fixture-zone.*不代表全田实测/)).toBeVisible();
    thermalWrongRegion=true;assert.equal((await readFop()).status,'STAGE_NOT_QUALIFIED');thermalWrongRegion=false;
   }
   thermalMissingDay=true;
   const absent=await progress();assert.deepEqual([absent.bounds.lower_gdu,absent.bounds.upper_gdu,absent.bounds.absent_date_count],[10,56,1]);if(thermalQualified)assert.equal((await readFop()).status,'STAGE_NOT_QUALIFIED');
   thermalWrongScope=true;assert.equal((await progress()).bounds,null);thermalWrongScope=false;
   thermalRevokeOnRead=true;assert.equal((await progress()).bounds,null);thermalRevokeOnRead=false;thermalAllowed=true;
   assert.equal((await progress()).bounds.upper_gdu,56);
   thermalAsyncCheck=true;assert.equal((await progress()).bounds,null);thermalAsyncCheck=2;assert.equal((await progress()).bounds,null);thermalAsyncCheck=false;
   thermalAllowed=false;assert.equal((await progress()).bounds,null);if(thermalQualified)assert.equal((await readFop()).status,'STAGE_NOT_QUALIFIED');
   await page.reload();await open('TEST_ONLY 田块 A');await planTab();
   const select=page.getByLabel('已有经营计划',{exact:true});
   if(await select.inputValue()!==plan.payload.program_id)await select.selectOption(plan.payload.program_id);
   await expect(card.getByText(/适用的本田历史日温/)).toBeVisible();
   await expect(card.getByText(/GDU/)).toHaveCount(0);
   assert.equal(businessWrites.length,before);
   if(process.env.GEOX_TEST_FARM_SOWING_CORRECTION==="1"){
    thermalAllowed=true;thermalMissingDay=false;
    await page.getByRole('button',{name:'补充或纠正实际播种日',exact:true}).click();
    await page.getByLabel('补正实际播种日',{exact:true}).fill(day(-2));
    await page.getByLabel('补正最晚播种日',{exact:true}).fill(day(-2));
    await page.getByLabel('播种日期更正理由',{exact:true}).fill('Fixture correction from actual record');
    await page.getByRole('button',{name:'保存播种日并重新评价',exact:true}).click();
    await expect(card.getByText(/经理声明的实际播种日/)).toContainText(day(-2));
    const corrected=(await read()).programs.find(v=>v.payload.program_id===plan.payload.program_id);
    assert.notEqual(corrected.fact_id,plan.fact_id);assert.equal(corrected.payload.revision.previous_fact_id,plan.fact_id);
    assert.deepEqual(corrected.payload.manager_reported_sowing,{earliest_date:day(-2),latest_date:day(-2)});
    const evaluated=await progress();
    if(thermalQualified)assert.equal(evaluated.reason_code,'ACTUAL_SOWING_SOURCE_CONFLICT');
    else assert.equal(evaluated.bounds.upper_gdu,20);
    await page.reload();await open('TEST_ONLY 田块 A');await planTab();
    const newSelect=page.getByLabel('已有经营计划',{exact:true});if(await newSelect.inputValue()!==plan.payload.program_id)await newSelect.selectOption(plan.payload.program_id);
    await expect(card.getByText(/经理声明的实际播种日/)).toContainText(day(-2));
    await expect(card.getByText(/已核适用的阶段模型结果/)).toHaveCount(0);
    const review=await page.evaluate(async({A,p})=>(await fetch('/api/v1/manager/fields/'+A+'/programs/'+p.payload.program_id+'?view=production-plan&fact_id='+p.fact_id).then(r=>r.json())).item.production_plan.sources.stage_review,{A,p:corrected});
    assert.equal(review.status,'STAGE_NOT_QUALIFIED');assert.equal(review.action_authority,false);
    console.log('PASS_MANAGER_SOWING_CORRECTION_EXACT_PLAN_REEVALUATION_READBACK_TEST_ONLY');
   }
   console.log(thermalQualified?'PASS_M07_ADMITTED_THERMAL_STAGE_AUTHORITY_SAME_FOP_REVIEW_MISSING_REGION_REVOKE_NO_WRITES_TEST_ONLY':'PASS_MANAGER_M07_ACTUAL_SOWING_THERMAL_REFERENCE_MISSING_DAY_WRONG_SCOPE_REVOKE_NO_WRITES_TEST_ONLY');
   return;
  }
  if(!midseason){
   // Save includes its existing automatic basis capture and readback. Wait
   // for that operation to finish before measuring navigation-only writes.
   await expect(action('返回农场')).toBeEnabled();
   const before=businessWrites.length;
   await action('返回农场').click();
   const queue=rect('农场今日工作与计划'),farmMap=rect('田块分布');
   await expect(queue).toBeVisible();await expect(farmMap).toBeVisible();
   const queueFirst=await page.evaluate(()=>Boolean(document.querySelector('[aria-label="农场今日工作与计划"]').compareDocumentPosition(document.querySelector('[aria-label="田块分布"]'))&Node.DOCUMENT_POSITION_FOLLOWING));
   assert.equal(queueFirst,true);
   await expect(farmMap.getByRole('button',{name:'仅显示农场边界',exact:true})).toBeVisible();
   const desktopSize=page.viewportSize();await page.setViewportSize({width:390,height:844});
   const [qBox,mBox]=await Promise.all([queue.boundingBox(),farmMap.boundingBox()]);
   assert(qBox&&mBox&&qBox.y<mBox.y);
   await page.screenshot({path:join(output,'交互改进-手机农场首页.png')});
   await page.setViewportSize(desktopSize);
   console.log('PASS_PRODUCT_HOME_WORK_BEFORE_EXISTING_MAP_MOBILE_TEST_ONLY');
   await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'资源资产',exact:true}).click();
   const reopened=apiResponse('GET','/'+A+'/programs/'+plan.payload.program_id);
   await rect('连接与数据来源').getByRole('button',{name:'打开所选田块的资料来源',exact:true}).click();
   assert.equal((await (await reopened).json()).item.fact_id,plan.fact_id);
   await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'总览',exact:true}).click();
   await expect(rect('已保存生产目标').getByText('20 ha',{exact:true})).toBeVisible();
   assert.equal(businessWrites.length,before);
   console.log('TEST_ONLY_FARM_SOURCE_NAVIGATION_REOPENS_EXACT_SAVED_PLAN_NO_WRITE=PASS');
  }
  if(deereDirectoryScenario){
   await expect(action('返回农场')).toBeEnabled();const n=page.getByRole('navigation',{name:'田块工作区导航'}),before=businessWrites.length;
   await n.getByRole('button',{name:'设备与供水',exact:true}).click();
   const card=rect('已授权第三方设备目录');
   await expect(card.getByText('TEST_ONLY approved harvester',{exact:true})).toBeVisible();
   await expect(card.getByText('TEST_ONLY outside field',{exact:true})).toHaveCount(0);
   await expect(card.getByText(/实际可用量、时段、预约和执行均未知/)).toBeVisible();
   externalDirectoryAllowed=false;
   await rect('田块设备档案').getByRole('button',{name:'刷新设备档案',exact:true}).click();
   await expect(card).toHaveCount(0);await expect(rect('田块设备档案').getByText('授权范围内未返回当前绑定设备。',{exact:true})).toBeVisible();
   externalDirectoryAllowed=true;
   await rect('田块设备档案').getByRole('button',{name:'刷新设备档案',exact:true}).click();
   await expect(card.getByText('TEST_ONLY approved harvester',{exact:true})).toBeVisible();
   await n.getByRole('button',{name:'生产季计划',exact:true}).click();
   assert.equal(businessWrites.length,before);assert.equal(equipmentProviderCalls,1);
   console.log('PASS_ASSET_FOP_SAME_PLAN_EQUIPMENT_DIRECTORY_BROWSER_REVOKE_NO_WRITE_NO_LIVE_SOURCE_TEST_ONLY');
  }
  if(midseason&&!intake)assert.equal(plan.payload.season_id,existingSeason);
  if(intake){
   assert.equal(plan.payload.crop_code,'SOYBEAN');
   assert.equal(plan.payload.status,'DRAFT');
   assert.deepEqual(plan.payload.execution_policy.auto_execute_allowed_task_types,[]);
   await expect(page.getByText(/经理自报生育阶段：TEST_ONLY 开花期.*不是科学确认/)).toBeVisible();
   const record=(await query("SELECT record_json->'payload' AS p FROM public.facts WHERE record_json#>>'{payload,intake_semantics}'='TEST_ONLY_MANAGER_REPORTED_ACTIVE_SEASON'")).rows;
   assert.equal(record.length,1);
   assert.equal(record[0].p.manager_reported_stage,'TEST_ONLY 开花期');
   assert.equal(record[0].p.science_authority,false);
   const {targets,constraints,budget,goal_profile}=plan.payload;
   const attempt=async ({field=A,changes={}}={})=>page.evaluate(async({field,body})=>{
    const {csrf}=await fetch('/api/session').then(r=>r.json());
    const r=await fetch('/api/v1/manager/fields/'+field+'/programs',{method:'POST',headers:{'content-type':'application/json','x-fdw-csrf':csrf},body:JSON.stringify(body)});
    return {status:r.status,error:(await r.json()).error};
   },{field,body:{request_id:randomUUID(),season_id:'season-'+randomUUID(),name:'TEST_ONLY second intake',crop_code:'SOYBEAN',
    targets,constraints,budget,goal_profile,active_season_intake:{start_date:day(-30),end_date:day(40),manager_reported_stage:'TEST_ONLY stage'},...changes}});
   assert.equal((await attempt({changes:{active_season_intake:{start_date:day(1),end_date:day(40),manager_reported_stage:'test'}}})).status,400);
   assert.deepEqual(await attempt(),{status:409,error:'PLANNED_SEASON_ALREADY_EXISTS_OR_OVERLAPS'});
   assert.equal((await attempt({field:B})).status,403);
   allowActiveIntake=false;
   assert.deepEqual(await attempt(),{status:404,error:'ACTIVE_SEASON_INTAKE_NOT_ADMITTED'});
   allowActiveIntake=true;
   assert.equal((await query("SELECT count(*)::int AS n FROM public.facts WHERE record_json->>'type'='field_program_v1'")).rows[0].n,1);
  }
  const seasons=()=>query('SELECT season_id,status,start_date::text AS start_date FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2',[profile.scope.tenant_id,A]);
  assert.deepEqual((await seasons()).rows,[{season_id:plan.payload.season_id,status:midseason?'ACTIVE':'PLANNED',start_date:midseason?day(-65):day(-1)}]);
  if(midseason){
   const nav=page.getByRole('navigation',{name:'田块工作区导航'});
   await nav.getByRole('button',{name:'总览',exact:true}).click();
   await expect(page.getByText('本季已登记在产。继续使用原计划和田间记录；登记状态不是科学确认。',{exact:true})).toBeVisible();
   await expect(rect('耕种前准备计划')).toHaveCount(0);
   const before=businessWrites.length;
   await rect('现在可以做什么').getByRole('button',{name:'查看在产田间记录',exact:true}).click();
   await expect(page.locator('#current-field-daily-work')).toBeFocused();
   assert.equal(businessWrites.length,before); // Before science capture or creating any work.
  }
  await planTab();
  const gen=rect('自动生成生产候选方案');
  const generate=gen.getByRole('button',{name:/^(生成|更新)候选生产方案$/});
  const nextBasis=apiResponse('POST','/'+A+'/decision-bases');
  await generate.click();
  const basis=(await (await nextBasis).json()).item;
  assert.equal(basis.basis.program_fact_id,plan.fact_id);
  const beforeTrace=businessWrites.length;
  await rect('当前生产计划').getByRole('button',{name:'查看决策依据与技术追溯',exact:true}).click();
  await expect(page.getByText('已保存资料编号：'+basis.fact_id,{exact:true})).toBeVisible();
  await expect(page.getByText('计划版本：'+plan.fact_id,{exact:true})).toBeVisible();
  await expect(page.getByText('技术追溯与历史资料',{exact:true})).toBeFocused();
  assert.equal(businessWrites.length,beforeTrace);
  await planTab();
  console.log('PASS PRODUCT_SAVED_PLAN_TRACE_DIRECT_OPEN_NO_WRITE_TEST_ONLY');
  // Test the new manager-facing navigation on the existing ordinary plan.
  if(!midseason){
   const hub=rect('当前计划下一步'),beforeNav=businessWrites.length;
   await expect(hub).toBeVisible();
   await expect(hub.getByRole('button',{name:'核对实际生产资料',exact:true})).toHaveCount(1);
   await expect(hub.getByRole('button',{name:'查看已保存措施与反馈',exact:true})).toBeEnabled();
   await expect(rect('已保存生产措施与反馈')).toBeVisible();
   const ordered=await page.evaluate(()=>Boolean(document.getElementById('current-plan-saved-measures').compareDocumentPosition(document.querySelector('[aria-label="自动生成生产候选方案"]'))&Node.DOCUMENT_POSITION_FOLLOWING));
   assert.equal(ordered,true);
   await hub.getByRole('button',{name:'查看已保存措施与反馈',exact:true}).click();
   await expect(page.locator('#current-plan-saved-measures')).toBeFocused();
   await hub.getByRole('button',{name:'查看本季经营记录',exact:true}).click();
   await expect(rect('当前计划季内经营入口')).toBeFocused();
   assert.equal(businessWrites.length,beforeNav);
   await planTab();
   const desktop=page.viewportSize();
   const summary=rect('已保存生产目标'),summaryBox=await summary.boundingBox(),hubBox=await hub.boundingBox();
   assert(summaryBox&&hubBox&&summaryBox.width>=hubBox.width*0.8);

   await page.setViewportSize({width:390,height:844});
   await hub.scrollIntoViewIfNeeded();
   const dimensions=await hub.evaluate(e=>({width:e.clientWidth,scroll:e.scrollWidth,buttons:[...e.querySelectorAll('button')].map(x=>x.getBoundingClientRect().width)}));
   assert(dimensions.scroll<=dimensions.width+1&&dimensions.buttons.every(x=>x>70));
   await page.screenshot({path:join(output,'交互改进-手机计划入口.png')});
   await page.setViewportSize(desktop);
   await hub.scrollIntoViewIfNeeded();
   await page.screenshot({path:join(output,'交互改进-桌面计划入口.png')});
   console.log('PASS_PRODUCT_PLAN_CONTINUATION_SAVED_FIRST_FOCUS_MOBILE_NO_WRITE_TEST_ONLY');
  }

  if(objectStore){assert.equal(basis.basis.satellite_reference?.program_fact_id,plan.fact_id);assert.equal(basis.basis.satellite_reference.rows[0]?.status,'NO_VALID_PIXELS');}
  if(wx){
   const w=basis.basis.weather_reference;
   assert.equal(w?.program_fact_id,plan.fact_id);assert.equal(w.boundary_version,String(boundaries.get(A).version));
   assert.equal(w.season_overlap,'OVERLAP');assert.equal(w.action_authority,false);
   assert.equal(wx.count(),1);
   assert.equal(await tick(300000),'REFRESHED');
   assert.equal(wx.count(),2);
   await wxCard.getByRole('button',{name:'刷新天气资料',exact:true}).click();
   await expect(wxCard.getByText('14.0 °C',{exact:true})).toBeVisible();
   assert.equal(wx.count(),2); // display shares background cache
   wx.revoke();
   assert.equal(await tick(300000),'STOPPED');
   await wxCard.getByRole('button',{name:'刷新天气资料',exact:true}).click();
   await expect(wxCard.getByText('这块田的天气来源已撤销或变更，请联系农场管理员核对。',{exact:true})).toBeVisible();
   await expect(wxCard.getByText('14.0 °C',{exact:true})).toHaveCount(0);
   const after=await page.evaluate(async ({field,id})=>{
    const path='/api/v1/manager/fields/'+field;
    const w=await fetch(path+'/weather-context').then(r=>r.json());
    const b=await fetch(path+'/decision-bases/'+id).then(r=>r.json());
    return {forecast:w.status,old:b.item?.basis.weather_reference_status,live:b.item?.basis.weather_reference??null};
   },{field:A,id:basis.fact_id});
   assert.deepEqual(after,{forecast:'UNAVAILABLE',old:'UNAVAILABLE_OR_CHANGED',live:null});
   assert.equal(await tick(300000),'STOPPED');
   assert.equal(wx.count(),2);
   // Refresh the same plan after withdrawal; no weather is reconstructed
   // and the manager can still record work using the new incomplete Basis.
   await expect(generate).toBeEnabled({timeout:3000}).catch(async e=>{console.log('WEATHER_RECAPTURE_VIEW',await page.locator('body').innerText());throw e;});
   const updated=apiResponse('POST','/'+A+'/decision-bases').catch(e=>e);await generate.click();
   const confirmation=await updated;if(confirmation instanceof Error){console.log('WEATHER_RECAPTURE_VIEW',await page.locator('body').innerText());throw confirmation;}
   const rebuilt=(await confirmation.json()).item;
   assert.equal(rebuilt.basis.program_fact_id,plan.fact_id);
   assert.equal(rebuilt.basis.weather_reference,undefined);
  }
  const result=basis.basis.manager_production_science?.result;
  if(intakeScience){
   assert.equal(reviewedGrainSourceCalls,0);
   assert(!basis.basis.manager_production_science?.selection?.some(pin=>pin.role===reviewedSowingProjectionRole));
   assert.equal(result?.results.sowing.status,'NOT_EVALUATED');
  }
  assert.equal(result?.results.irrigation.status,'NOT_EVALUATED');
  assert.equal(result?.results.irrigation.candidate_work.length,0);
  const irrigation=rect(midseason?'在产计划与阶段安排':'耕种前准备计划').locator('article').filter({has:page.getByText('灌溉方案 · 待评价',{exact:true})});
  await irrigation.getByRole('button',{name:'确认候选工作草案',exact:true}).click();
  const schedule=irrigation.getByRole('region',{name:'经理工作安排'});
  await schedule.getByLabel('经理安排开始日期').fill(day(1));
  await schedule.getByLabel('经理安排结束日期').fill(day(1));
  const work=apiResponse('POST','/production-measures');
  await schedule.getByRole('button',{name:'保存候选工作草案',exact:true}).click();
  const draft=(await (await work).json()).item;
  assert.equal(draft.draft.program_fact_id,plan.fact_id);
  assert.equal(draft.draft.planning_only,true);
  assert.equal(draft.draft.production_measure.gross_depth_mm,null);
  if(!midseason){
   await expect(action('返回农场')).toBeEnabled();
   const before=businessWrites.length;
   await action('返回农场').click();
   const savedWork=rect('已保存计划工作').filter({hasText:'灌溉方案'});
   await expect(savedWork).toBeVisible();
   const exactRead=apiResponse('GET','/'+A+'/programs/'+plan.payload.program_id);
   await savedWork.getByRole('button',{name:'打开生产方案',exact:true}).click();
   assert.equal((await (await exactRead).json()).item.fact_id,plan.fact_id);
   await expect(page.locator('#geox-measure-arrangement-'+draft.fact_id)).toBeFocused();
   assert.equal(businessWrites.length,before);
   console.log('PASS_PRODUCT_HOME_DIRECT_EXACT_SAVED_WORK_NO_WRITE_TEST_ONLY');
  }

  if(sharedWater){
   const water=rect('共享供水比较：TEST_ONLY 共享供水');
   await expect(water.getByText(/需求未评价，不计算额度差额/)).toBeVisible();
   await expect(water.getByText(/已声明供水时间冲突.*TEST_ONLY 已有用水安排/)).toBeVisible();
   await expect(water.getByText(/实际可用水量、剩余额度及分配未知/)).toBeVisible();
  }
  const dailyNext=rect('当前计划下一步').getByRole('button',{name:'查看在产田间记录',exact:true});
  if(midseason){
   const before=businessWrites.length;
   await expect(rect('当前计划下一步').getByText(/本季已登记在产.*不必重新安排播种/)).toBeVisible();
   await dailyNext.click();
   await expect(page.locator('#current-field-daily-work')).toBeFocused();
   await expect(rect('田块独立日常工作').getByRole('button',{name:'登记日常工作',exact:true})).toBeVisible();
   assert.equal(businessWrites.length,before);
   await expect(rect('日常工作登记')).toHaveCount(0);
  }else{
   await expect(dailyNext).toHaveCount(0);
   await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'工作安排',exact:true}).click();
  }
  await rect('田块独立日常工作').getByRole('button',{name:'登记日常工作',exact:true}).click();
  const entry=rect('日常工作登记');
  await entry.getByLabel('工作名称').fill('TEST_ONLY 人工巡田');
  await entry.getByLabel('工作状态').selectOption('COMPLETED');
  await entry.getByLabel('日常工作完成日期').fill(day(0));
  await entry.getByLabel('日常工作结果').fill('人工观察地表，不声明根区水分实测。');
  const inspection=apiResponse('POST','/work-records');
  await entry.getByRole('button',{name:'确认保存日常工作',exact:true}).click();
  await inspection;
  await expect(rect('田块独立日常工作').getByText('TEST_ONLY 人工巡田',{exact:true})).toBeVisible();
  const logoutAck=apiResponse('POST','/auth/logout');await action('退出登录').click();await logoutAck;
  if(openedConfig){
   assert.equal(await page.evaluate(async()=> (await fetch('/api/session')).status),401);
   // A genuinely fresh browser session verifies the new permanent password;
   // do not reuse the IdP cookie or the earlier access token.
   await browserContext.clearCookies();
  }
  await login();
  const independentHome=rect('农场日常工作：TEST_ONLY 田块 A');
  await expect(independentHome.getByText('TEST_ONLY 人工巡田',{exact:true})).toBeVisible();
  await expect(independentHome.getByText('今日经理记录完成',{exact:true})).toBeVisible();
  if(wx){
   const homeWeather=rect('农场天气：TEST_ONLY 田块 A');
   await expect(homeWeather.getByText('这块田的天气来源已撤销或变更，请联系农场管理员核对。',{exact:true})).toBeVisible();
   await expect(homeWeather.getByText('14.0 °C',{exact:true})).toHaveCount(0);
   assert.equal(wx.count(),2);
   console.log('TEST_ONLY_HOME_WEATHER_CURRENT_AND_WITHDRAWN_SAME_CACHE=PASS');
  }
  await open('TEST_ONLY 田块 A');await action('继续此计划').click();
  await planTab();
  await expect(page.getByLabel('已有经营计划')).toHaveValue(plan.payload.program_id);
  if(intake)await expect(page.getByText(/经理自报生育阶段：TEST_ONLY 开花期.*不是科学确认/)).toBeVisible();
  await expect(rect('已保存生产措施与反馈').getByText('灌溉方案',{exact:true})).toBeVisible();
  if(sharedWater){
   await expect(rect('共享供水比较：TEST_ONLY 共享供水').getByText(/已声明供水时间冲突/)).toBeVisible();
   await action('返回农场').click();
   await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'资源资产',exact:true}).click();
   await page.getByLabel('已授权土地',{exact:true}).selectOption(A);
   const panel=rect('人员设备库存供水档案');
   await panel.getByRole('button',{name:'更正资源',exact:true}).click();
   await panel.getByText('补充资源资料（可选）',{exact:true}).click();
   await panel.getByLabel('声明供水额度 m³',{exact:true}).fill('150');
   await panel.getByRole('button',{name:'清除该承诺时段',exact:true}).click();
   await panel.getByLabel('本次资源更正原因',{exact:true}).fill('TEST_ONLY 共享安排取消、总额度变更');
   const resourceAck=apiResponse('POST','/'+A+'/shared-resources');
   await panel.getByRole('button',{name:'确认保存资源',exact:true}).click();
   const updatedResource=(await (await resourceAck).json()).item;
   await expect(panel.getByText('资源更正已保存并回读确认')).toBeVisible();
   const resourceRead=await page.evaluate(async field=>(await (await fetch('/api/v1/manager/fields/'+field+'/shared-resources')).json()).item,A);
   assert.equal(resourceRead.current.fact_id,updatedResource.fact_id);
   assert.equal(resourceRead.current.intent.resources[0].reported_quota_m3,150);
   assert.equal(resourceRead.current.intent.resources[0].declared_commitments?.length??0,0);
   await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'田块',exact:true}).click();
   await open('TEST_ONLY 田块 A');await planTab();
   await page.getByLabel('已有经营计划').selectOption(plan.payload.program_id);
   const water=rect('共享供水比较：TEST_ONLY 共享供水');
   await expect(water.getByText(/申报期间总额度 150 m³/)).toBeVisible({timeout:18000});
   await expect(water.getByText(/已声明供水时间冲突/)).toHaveCount(0);
   const savedWork=rect('已保存生产措施与反馈');
   await expect(savedWork.getByText(/资源资料版本已变化.*原措施仍保留/)).toBeVisible();
   const report=await page.evaluate(async({field,p,fact})=>{
    const response=await fetch('/api/v1/manager/fields/'+field+'/programs/'+p+'?view=production-plan&fact_id='+fact);
    if(!response.ok)throw Error(String(response.status));
    return (await response.json()).item.production_plan;
   },{field:A,p:plan.payload.program_id,fact:plan.fact_id});
   const old=report.production_measures.find(x=>x.fact_id===draft.fact_id);
   assert.equal(old.program_fact_id,plan.fact_id);
   assert.equal(old.resource_source_fact_id,draft.draft.resource_source_fact_id);
   assert.equal(old.resource_review.status,'RESOURCE_SOURCE_CHANGED');
   assert.equal(old.resource_comparison.source_fact_id,updatedResource.fact_id);
   const supply=old.resource_comparison.water_candidates[0];
   assert.deepEqual([supply.reported_quota_m3,supply.quota_status,supply.actual_available_m3,supply.declared_commitment_overlaps.length],[150,'DEMAND_UNKNOWN',null,0]);
  }
  if(midseason)await dailyNext.click();
  else await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'工作安排',exact:true}).click();
  await expect(rect('田块独立日常工作').getByText('TEST_ONLY 人工巡田',{exact:true})).toBeVisible();
  assert.equal(businessWrites.filter(x=>x.method==='POST'&&x.path.endsWith('/programs')).length,intake?5:1);
  assert.equal(businessWrites.some(x=>x.path.includes('/farm-sowing')||x.path.endsWith('/production-inputs')),false);
  assert.equal((await seasons()).rowCount,1);
  if(intake){
   const {program_id,season_id}=plan.payload;
   const beforeOperating=businessWrites.length;
   await rect('田块独立日常工作').getByRole('button',{name:'查看本计划季内经营',exact:true}).click();
   await expect(page.getByLabel('当前计划季内经营入口',{exact:true})).toBeFocused();
   assert.equal(businessWrites.length,beforeOperating);
   assert.equal(await page.getByLabel('已有经营计划').inputValue(),program_id);
   const voucher=rect('生产季内经营记录');
   await voucher.getByRole('button',{name:'登记季内经营',exact:true}).click();
   await voucher.getByRole('button',{name:'增加经营明细',exact:true}).click();
   const line=voucher.getByRole('group',{name:'经营明细 1',exact:true});
   await line.getByLabel('记录类型').selectOption('COST');
   await line.getByLabel('业务日期').fill(day(0));
   await line.getByLabel('项目或商品').fill('TEST_ONLY 季中巡检支出');
   await line.getByLabel('凭证编号').fill('TEST_ONLY 恢复演练凭证');
   await line.getByLabel('凭证行号').fill('1');
   await line.getByLabel('凭证金额').fill('20.00');
   const savedVoucher=apiResponse('POST','/operating-records');
   await voucher.getByRole('button',{name:'保存季内经营',exact:true}).click();await savedVoucher;
   await expect(voucher.getByText('20.00 CNY',{exact:true})).toBeVisible();
   if(!recoveryBin&&!openedRecoveryBin){
    await voucher.getByRole('button',{name:'登记季内经营',exact:true}).click();
    const operating='/api/v1/manager/fields/'+A+'/programs/'+program_id+'/operating-records';
    const current=await page.evaluate(async path=>(await (await fetch(path)).json()).item.current,operating);
    const concurrent=await page.evaluate(async({path,prev})=>{
     const session=await (await fetch('/api/session')).json(),records=structuredClone(prev.records);
     records.lines.push({...records.lines[0],item:'TEST_ONLY 另一笔支出',source_ref:'TEST_ONLY 并发凭证',amount_minor:500});
     const result=await fetch(path,{method:'POST',headers:{'content-type':'application/json','x-fdw-csrf':session.csrf},
      body:JSON.stringify({request_id:crypto.randomUUID(),expected_fact_id:prev.fact_id,records})});
     return {status:result.status,body:await result.json()};
    },{path:operating,prev:current});
    assert.equal(concurrent.status,200,JSON.stringify(concurrent));
    await voucher.getByRole('button',{name:'重新读取季内经营',exact:true}).click();
    await expect(voucher.getByText('25.00 CNY',{exact:true})).toBeVisible();
    await expect(voucher.getByRole('list',{name:'支出凭证明细'}).getByText(/TEST_ONLY 并发凭证\/1/)).toBeVisible();
    await voucher.getByText('季内经营凭证版本历史',{exact:true}).click();
    await expect(voucher.getByRole('region',{name:'历史凭证版本',exact:true}).getByText(/TEST_ONLY 恢复演练凭证\/1/)).toBeVisible();
    await expect(voucher.getByRole('region',{name:'历史凭证版本',exact:true}).getByText(/TEST_ONLY 并发凭证/)).toHaveCount(0);
    await expect(voucher.getByRole('region',{name:'当前凭证版本',exact:true}).getByText(/TEST_ONLY 并发凭证\/1/)).toBeVisible();
    await voucher.getByText('季内经营凭证版本历史',{exact:true}).click();
    await expect(voucher.getByRole('alert')).toContainText('为保留最新凭证');
    await expect(voucher.getByRole('button',{name:'保存季内经营',exact:true})).toBeDisabled();
    await voucher.getByRole('button',{name:'取消编辑',exact:true}).click();
    await voucher.getByRole('button',{name:'登记季内经营',exact:true}).click();
    await expect(voucher.getByRole('group',{name:'经营明细 2',exact:true}).getByLabel('项目或商品')).toHaveValue('TEST_ONLY 另一笔支出');
    await voucher.getByRole('button',{name:'取消编辑',exact:true}).click();
   }
  }
  let retainedAdr;
  const readAdr=async()=>page.evaluate(async()=>{const r=await fetch('/api/v1/manager/customer-adr-sources/pdf-registered-originals');return {status:r.status,body:await r.json()};});
  if(adr){
   await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'科学评估',exact:true}).click();
   const factsBeforeAdr=(await query('SELECT fact_id,record_json FROM public.facts ORDER BY fact_id')).rows;
   // The existing original custody route is crop-independent; the
   // soybean plan must expose raw preview and intake, never maize candidates.
   const preview=rect('农技资料识别预览'),pdfRequests=[];
   const watchPdf=r=>{if(r.url().includes('/customer-adr-sources/'))pdfRequests.push(r.method()+' '+new URL(r.url()).pathname);};
   page.on('request',watchPdf);
   await preview.getByRole('button',{name:'添加农技资料（PDF 预览）',exact:true}).click();
   await preview.getByLabel('选择农技资料 PDF',{exact:true}).setInputFiles({name:'TEST_ONLY-recovery.pdf',mimeType:'application/pdf',buffer:adr.bytes});
   await expect(preview.getByText(/当前作物仅支持原件登记、文字核对和历史回读/)).toBeVisible();
   await expect(preview.getByText(/目标成株密度|播种深度：/)).toHaveCount(0);
   await preview.getByLabel('核对原件文字页',{exact:true}).selectOption('1');
   await expect(preview.getByRole('region',{name:'原件页文字'}).getByText(/Planting depth of 2 to 5 cm/)).toBeVisible();
   await preview.getByLabel('资料来源',{exact:true}).selectOption({label:adr.displayName});
   const ack=apiResponse('POST','/pdf-registrations/'+adr.sourceSelection);
   await preview.getByRole('button',{name:'登记并保存 PDF 原件',exact:true}).click();
   const saved={status:201,body:await(await ack).json()};
   assert.equal(saved.body.originalHash,adr.originalHash);
   await expect(preview.getByText('已按获准来源登记并保存精确 PDF 原件，待独立审核；未取得科学使用资格。',{exact:true})).toBeVisible();
   await expect(preview.getByRole('button',{name:/生成.*待审核候选/})).toHaveCount(0);
   assert(!pdfRequests.some(p=>/draft-admission|draft-claims/.test(p)));
   page.off('request',watchPdf);
   // Exercise native checkpoint retention of independently pre-authorized
   // maize K02 evidence via its guarded test API, not a soybean UI action.
   const draft=await page.evaluate(async({slotId,expected_sha256})=>{
    const session=await fetch('/api/session').then(r=>r.json());
    const r=await fetch('/api/v1/manager/customer-adr-sources/pdf-registered-originals/'+slotId+'/draft-claims',
      {method:'POST',headers:{'content-type':'application/json','x-fdw-csrf':session.csrf},body:JSON.stringify({page:1,expected_sha256})});
    return {status:r.status,body:await r.json()};
   },{slotId:saved.body.slotId,expected_sha256:adr.originalHash.slice(7)});
   assert.equal(draft.status,200,JSON.stringify(draft));
   assert.equal(draft.body.candidate_count,2);
   assert.equal(draft.body.scientificUse,'NOT_GRANTED_BY_DRAFT');
   retainedAdr=await readAdr();
   assert.equal(retainedAdr.status,200);
   assert.equal(retainedAdr.body.originals.length,1);
   assert.equal(retainedAdr.body.originals[0].originalHash,adr.originalHash);
   // The current soybean plan must never promote the maize PDF into science.
   assert.equal(retainedAdr.body.originals[0].scientificUse,'NOT_GRANTED_BY_INTAKE');
   assert.equal(retainedAdr.body.originals[0].reviewStatus.pending_count,2);
   assert.deepEqual((await query('SELECT fact_id,record_json FROM public.facts ORDER BY fact_id')).rows,factsBeforeAdr);
   if(!openedRecoveryBin){
    // Local test seam: exercise the exact native checkpoint and real UI before
    // the optional hosted run adds cold Keycloak/PG/MinIO together.
    const quit=apiResponse('POST','/auth/logout');await action('退出登录').click();await quit;
    assert.equal((await readAdr()).status,401);
    await page.goto('about:blank');await browserContext.clearCookies();await app.close();
    await adr.coldCopyAndRestore();
    sessions.clear();issuedBearer=null;pendingAuth=null;session=randomUUID();
    app=Fastify();composeApp();address=await app.listen({host:'127.0.0.1',port:openid?15487:0});
    await page.goto(address+'/manager/decisions');await login();await open('TEST_ONLY 田块 A');await action('继续此计划').click();await planTab();
    assert.deepEqual(await readAdr(),retainedAdr);
    await adr.assertRestoredUnchanged();adr.revokeSourceProof();
    assert.equal((await readAdr()).body.originals.length,0);
    await adr.assertRestoredUnchanged();
    console.log('TEST_ONLY_PRIVATE_ADR_COLD_RESTORE_BROWSER_READBACK=PASS');
   }
  }
  if(openedRecoveryBin){
   const {program_id,season_id}=plan.payload;
   const quit=apiResponse('POST','/auth/logout');await action('退出登录').click();await quit;
   await page.goto('about:blank');await browserContext.clearCookies();
   const queries=[
    "SELECT fact_id,occurred_at::text,source,record_json FROM public.facts ORDER BY fact_id",
    "SELECT tenant_id,field_id,season_id,crop,status,start_date::text,end_date::text FROM public.field_season_index_v1 ORDER BY tenant_id,field_id,season_id",
    "SELECT * FROM public.field_index_v1 ORDER BY tenant_id,field_id",
    "SELECT * FROM public.field_polygon_v1 ORDER BY tenant_id,field_id"
   ];
   const before=[];for(const sql of queries)before.push((await query(sql)).rows);
   assert(before[0].length>6);assert(before[1].some(x=>x.season_id===season_id&&x.status==='ACTIVE'));
   await app.close();
   await db.coldCopyAndRestore();
   const objectsBefore=objectStore?await objectStore.coldCopyAndRestore():null;
   if(adr)await adr.coldCopyAndRestore();
   restoredIdentity=await restoreDisposableKeycloakV1(identityRecoveryRoot,openedConfigPath);
   // Recompose a new HTTP application, not just reopen the old socket.
   sessions.clear();issuedBearer=null;pendingAuth=null;session=randomUUID();
   app=Fastify();composeApp();address=await app.listen({host:'127.0.0.1',port:15487});
   for(let i=0;i<queries.length;i++)assert.deepEqual((await query(queries[i])).rows,before[i]);
   await page.goto(address+'/manager/decisions');await login();await open('TEST_ONLY 田块 A');await action('继续此计划').click();await planTab();
   await expect(page.getByLabel('已有经营计划')).toHaveValue(program_id);
   await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'季内经营',exact:true}).click();
   await expect(rect('生产季内经营记录').getByText('20.00 CNY',{exact:true})).toBeVisible();
   await planTab();
   await expect(rect('已保存生产措施与反馈').getByText('灌溉方案',{exact:true})).toBeVisible();
   await expect(page.getByText(/经理自报生育阶段：TEST_ONLY 开花期.*不是科学确认/)).toBeVisible();
   const recoveredPlan=await page.evaluate(async({A,p})=>(await fetch('/api/v1/manager/fields/'+A+'/programs').then(r=>r.json())).item.programs.find(v=>v.payload.program_id===p)?.fact_id,{A,p:program_id});
   assert.equal(recoveredPlan,plan.fact_id);
   for(let i=0;i<queries.length;i++)assert.deepEqual((await query(queries[i])).rows,before[i]);
   if(objectStore){
    const ret=await page.evaluate(async({A,id})=>(await fetch('/api/v1/manager/fields/'+A+'/decision-bases/'+id).then(r=>r.json())).item,{A,id:basis.fact_id});
    assert.equal(ret.fact_id,basis.fact_id);
    assert.deepEqual(ret.basis.satellite_reference?.rows,basis.basis.satellite_reference.rows);
    assert.deepEqual(ret.basis.satellite_reference?.receipt_sha256s,basis.basis.satellite_reference.receipt_sha256s);
    assert.deepEqual(await objectStore.snapshot(),objectsBefore);
   }
   if(adr){
    assert.deepEqual(await readAdr(),retainedAdr);
    await adr.assertRestoredUnchanged();
    adr.revokeSourceProof();
    assert.equal((await readAdr()).body.originals.length,0);
    const checkpointSha=await adr.assertRestoredUnchanged();
    console.log('TEST_ONLY_NATIVE_PRIVATE_ADR_JOINED_COLD_RESTORE=PASS; checkpoint_sha256='+checkpointSha+'; original_sha256='+adr.originalHash.slice(7));
   }
   console.log('TEST_ONLY_NATIVE_KEYCLOAK_PG_NEW_HTTP_APP_COLD_RESTORE=PASS; facts='+before[0].length+'; seasons='+before[1].length+'; fields='+before[2].length+'; polygons='+before[3].length+(objectsBefore?'; NATIVE_MINIO_EXACT_OBJECTS='+objectsBefore.length+'; MINIO_BINARY_SHA256='+objectStore.binarySha:'; MINIO_NOT_INCLUDED'));
  }
  if(recoveryBin){
   const {program_id,season_id}=plan.payload;
   policy.revision++;
   policy.r2_historical_production={field_id:A,season_id,status:'ACTIVE',approval_ref:'isolated-recovery-close',expires_at:expires,
    actions:['READ_HISTORICAL_PRODUCTION','WRITE_HISTORICAL_PRODUCTION','CLOSE_PRODUCTION_SEASON']};
   const archive=await verifyOriginalPlanAnnualJourney({p:plan,A,day,page,apiResponse,rect,action,screen,planTab,open,login,expect,skipExecutionFixture:true,cropLabel:'大豆',
    async advanceClock(future){closedClock=future.toISOString();t.mock.timers.enable({apis:['Date'],now:future});await page.clock.setFixedTime(future);}});
   // Stop all browser traffic before switching to a separate restored DB.
   const quit=apiResponse('POST','/auth/logout');await action('退出登录').click();await quit;await page.goto('about:blank');
   const factsSql="SELECT fact_id,occurred_at::text,source,record_json FROM public.facts ORDER BY fact_id";
   const seasonsSql="SELECT tenant_id,field_id,season_id,crop,status,start_date::text,end_date::text FROM public.field_season_index_v1 ORDER BY tenant_id,field_id,season_id";
   const before=(await query(factsSql)).rows;
   const seasonsBefore=(await query(seasonsSql)).rows;
   assert(before.length>6);assert(seasonsBefore.some(x=>x.season_id===season_id&&x.status==='CLOSED'));
   await db.coldCopyAndRestore();
   assert.deepEqual((await query(factsSql)).rows,before);
   assert.deepEqual((await query(seasonsSql)).rows,seasonsBefore);
   await page.goto(address+'/manager/decisions');await login();await open('TEST_ONLY 田块 A');await planTab();
   await page.getByLabel('已有经营计划').selectOption(program_id);
   await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'季内经营',exact:true}).click();
   await expect(rect('生产季内经营记录').getByText('20.00 CNY',{exact:true})).toBeVisible();
   await planTab();
   await expect(rect('原计划经营记录').getByText('120.25 CNY',{exact:true})).toBeVisible();
   await expect(rect('原计划经营记录').getByText('300.65 CNY',{exact:true})).toBeVisible();
   const ret=await page.evaluate(async({A,p,s})=>{
    const path='/api/v1/manager/fields/'+A;
    const {item}=await fetch(path+'/programs').then(r=>r.json());
    const closed=await fetch(path+'/historical-production/'+s).then(r=>r.json());
    return {plan:item.programs.find(v=>v.payload.program_id===p)?.fact_id,archive:closed.item.current.fact_id};
   },{A,p:program_id,s:season_id});
   assert.deepEqual(ret,{plan:plan.fact_id,archive:archive.fact_id});
   policy.r2_historical_production={...policy.r2_historical_production,status:'REVOKED',actions:[]};policy.revision++;
   const afterRevoke=await page.evaluate(async ({A,s})=>{
    const p='/api/v1/manager/fields/'+A;
    return [(await fetch(p+'/historical-production/'+s)).status,(await fetch(p+'/programs')).status];
   },{A,s:season_id});
   assert.deepEqual(afterRevoke,[403,200]);
   assert.deepEqual((await query(factsSql)).rows,before); // no re-entry on recovered database
   console.log('TEST_ONLY_DISPOSABLE_PG_17_12_COLD_RESTORE_BROWSER_READBACK=PASS; facts='+before.length+'; seasons='+seasonsBefore.length+'; revocation=403');
  }
  if(wx)console.log('TEST_ONLY_NO_DEVICE_FIRST_BOUNDARY_TWO_WEATHER_REFRESHES_WITHDRAWAL_RELOGIN=PASS; synthetic_provider_calls='+wx.count());
  if(openedConfig)console.log('TEST_ONLY_OPENED_CUSTOMER_NATIVE_KEYCLOAK_FIRST_PASSWORD_CHANGE_GROUP_USERINFO_AND_RELOGIN=PASS');
  if(!midseason){
   const previousWrites=businessWrites.length;
   await action('返回农场').click();
   await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'年度计划',exact:true}).click();
   const planCard=rect('已保存田块计划').filter({hasText:label});
   await expect(planCard).toBeVisible();
   const exactRead=apiResponse('GET','/'+A+'/programs/'+plan.payload.program_id);
   await planCard.getByRole('button',{name:'查看该计划经营记录',exact:true}).click();
   assert.equal((await (await exactRead).json()).item.fact_id,plan.fact_id);
   await expect(rect('当前计划季内经营入口')).toBeFocused();
   assert.equal(businessWrites.length,previousWrites);
   console.log('PASS_PRODUCT_ANNUAL_DIRECT_ORIGINAL_PLAN_OPERATING_NO_WRITE_TEST_ONLY');
  }
  if(!midseason){
   const denied='**/api/v1/manager/fields/'+A+'/programs/'+plan.payload.program_id+'/versions/'+plan.fact_id+'/decision-bases';
   const deny=route=>route.fulfill({status:403,contentType:'application/json',body:JSON.stringify({ok:false,error:'MANAGER_AUTHORITY_DENIED'})});
   const before=businessWrites.length;
   await page.route(denied,deny);
   try{
    await open('TEST_ONLY 田块 A');
    await planTab();
    await page.getByLabel('已有经营计划').selectOption(plan.payload.program_id);
    await expect(page.getByRole('alert').filter({hasText:'当前账号没有此项资料或操作的权限'})).toBeVisible();
    await expect(page.getByText('MANAGER_AUTHORITY_DENIED',{exact:true})).toHaveCount(0);
    assert.equal(businessWrites.length,before);
    console.log('PASS_PRODUCT_MANAGER_FRIENDLY_PERMISSION_ERROR_NO_WRITE_TEST_ONLY');
   }finally{await page.unroute(denied,deny);}
  }
  console.log('TEST_ONLY_PASS='+acceptance+';same_plan_irrigation_not_evaluated;manual_inspection_relogin;no_sowing_write');
  return;
 }
 const addPlan=async(field,label,seeds,candidate)=>{
  await open(label);
  if(scientific)await registerBoundary(field);
  if(s2)await s2.prepare(field);
  // Use the same visible plan entry as the manager; never seed a plan table.
  await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'生产季计划',exact:true}).click();
  await action(scientific?'已确定籽粒玉米 · 新建计划季':'已确定玉米 · 新建计划季').click();
  await page.getByLabel('计划名称').fill(label+' 玉米计划');
  await page.getByLabel('计划开始日期').fill(continuous?day(-1):'2041-04-01');
  await page.getByLabel('计划结束日期').fill(continuous?day(12):'2041-10-31');
  if(scientific){
   await (await optionalPlanInput(page,'计划种植面积 ha')).fill(field===A?'20':'10');
   await (await optionalPlanInput(page,'目标产量 t/ha')).fill('10');
   await (await optionalPlanInput(page,'种子标签品种代码')).fill('TEST_ONLY_CULTIVAR');
  }

  const plan=apiResponse('POST','/'+field+'/programs');
  await action('保存种植方案').click();const saved=await (await plan).json();
  savedPlans.set(field,saved.item);
  if(scientific)await captureReviewedBasis(field,saved.item,true);

  await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'生产季计划',exact:true}).click();
  await expect(sowing).toBeVisible({timeout:10000});
  if(scientific){
   await expect(sowing.getByText(new Intl.NumberFormat('zh-CN').format(seeds)+' 粒',{exact:true})).toBeVisible();
   const first=apiResponse('POST','/farm-sowing/initial');await action('以科学用量建立本田初始确认').click();original.set(field,(await (await first).json()).item);
  }else{
   await sowing.getByLabel('需用种子（粒）').fill(String(seeds));
   const first=apiResponse('POST','/farm-sowing/initial');await action('确认本田初始播种用量').click();await first;
   await sowing.getByLabel('需用种子（粒）').fill(String(candidate));
   const next=apiResponse('POST','/farm-sowing/candidate');await action('保存本田候选用量').click();await next;
  }
  return saved.item.payload.program_id;
 };
 const nav=page.getByRole('navigation',{name:'农场导航'});
 await action('返回农场').click();
 await nav.getByRole('button',{name:'田块',exact:true}).click();
 await action('重新核验土地清单').click();
 await expect(home.getByRole('button',{name:/TEST_ONLY 田块 B/})).toBeVisible();
 const pa=await addPlan(A,'TEST_ONLY 田块 A',1750000,1850000);
 const pb=await addPlan(B,'TEST_ONLY 田块 B',875000,925000);
 if(multiWeather){
  const reads=wx.count();
  await action('返回农场').click();await nav.getByRole('button',{name:'农场总览',exact:true}).click();
  for(const f of ['A','B'])await expect(rect('农场天气：TEST_ONLY 田块 '+f).getByText(/已读取当前田块适用的网格预报/)).toBeVisible();
  assert.equal(wx.count(),reads);
  console.log('TEST_ONLY_HOME_WEATHER_TWO_FIELD_EXACT_EXISTING_CACHE=PASS');
 }

 if(!openid&&!scientific&&!allocationScenario&&!continuous){
  await action('返回农场').click();
  await nav.getByRole('button',{name:'年度计划',exact:true}).click();
  await page.getByLabel('计划年度').fill('2041');
  const annual=rect('授权田块年度计划清单');
  await expect(annual.getByText('TEST_ONLY 田块 A 玉米计划',{exact:true})).toBeVisible();
  await expect(annual.getByText('TEST_ONLY 田块 B 玉米计划',{exact:true})).toBeVisible();
  // Release a previously authorized response after the grant changed.
  // The final inventory must exclude B without discarding still-readable A.
  const url='**/api/v1/manager/fields/'+B+'/programs';
  let release,entered;
  const barrier=new Promise(ok=>{release=ok;}),started=new Promise(ok=>{entered=ok;});
  const hold=async route=>{const response=await route.fetch();entered(response.status());await barrier;await route.fulfill({response});};
  await page.route(url,hold);
  try{
   await annual.getByRole('button',{name:'刷新计划',exact:true}).click();
   assert.equal(await started,200);
   await directory(false,false);
  }finally{release();}
  await expect(annual.getByText('田块授权范围已变化，仅显示本次仍获准读取的计划。')).toBeVisible();
  await expect(annual.getByText('TEST_ONLY 田块 A 玉米计划',{exact:true})).toBeVisible();
  await expect(annual.getByText('TEST_ONLY 田块 B 玉米计划',{exact:true})).toHaveCount(0);
  await page.unroute(url,hold);
  await directory(true,true);
  await annual.getByRole('button',{name:'刷新计划',exact:true}).click();
  await expect(annual.getByText('TEST_ONLY 田块 B 玉米计划',{exact:true})).toBeVisible();
  await nav.getByRole('button',{name:'田块',exact:true}).click();
  console.log('BROWSER_ANNUAL_FINAL_SCOPE_READBACK_OTHER_FIELD_RETAINED=PASS');
 }
 const businessStart=businessWrites.length;
 if(scientific){
  console.log('P18_PHASE=EXISTING_SEASON_PLANS_OPENED_NO_RECREATE');
  sourceGeneration=2; // External reviewed reference upload/issuance is not a manager action.
  for(const [field,label,programID] of [[A,'TEST_ONLY 田块 A',pa],[B,'TEST_ONLY 田块 B',pb]]){
   await open(label);await verifyBoundary(field);await planTab();await page.getByLabel('已有经营计划').selectOption(programID);
   newBasis.set(field,await captureReviewedBasis(field,savedPlans.get(field),false));
  }
 }
 if(multiWeather){
  const a=newBasis.get(A).basis.weather_reference,b=newBasis.get(B).basis.weather_reference;
  assert(a&&b);assert.notEqual(a.boundary_sha256,b.boundary_sha256);
  assert.notEqual(a.source_selection_sha256,b.source_selection_sha256);
  assert.equal(a.program_fact_id,savedPlans.get(A).fact_id);assert.equal(b.program_fact_id,savedPlans.get(B).fact_id);
  console.log('BROWSER_TWO_FIELD_WEATHER_SAME_PLAN_INDEPENDENT_BASIS=PASS');
  if(multiSatellite){
   const sa=newBasis.get(A).basis.satellite_reference,sb=newBasis.get(B).basis.satellite_reference;
   assert.notEqual(sa.boundary_sha256,sb.boundary_sha256);
   assert.notEqual(sa.source_selection_sha256,sb.source_selection_sha256);
   console.log('BROWSER_TWO_FIELD_SATELLITE_SAME_PLAN_INDEPENDENT_BASIS=PASS');
  }
 }
 if(openid){await open('TEST_ONLY 田块 A');await page.getByText('隔离测试农场设置（按需展开）',{exact:true}).click();await expect(setupUI).toBeVisible();}
 await directory(true,false);
 if(!openid)await page.bringToFront();
 await open('TEST_ONLY 田块 A');await planTab();
 await page.getByLabel('已有经营计划').selectOption(pa);
 await expect(farmValue('当前缺口')).toHaveText(grain(amounts.baseline));
 await action('比较方案').click();
 await expect(farmValue('全部采用的候选缺口')).toHaveText(grain(amounts.all));
 if(scientific){
  await expect(sowing.getByText(/本田科学候选自动计算用种/)).toBeVisible();
  await sowing.getByText('查看科学范围与用种计算',{exact:true}).click();
  await expect(sowing.getByText(/92,000–93,000 粒\/公顷/)).toBeVisible();
  await expect(sowing.getByText(/20 公顷 × 92,500 粒\/公顷 = 1,850,000 粒/)).toBeVisible();
  await expect(sowing.getByText('查看科学范围与用种计算',{exact:true}).locator('..').getByText(/不代表来源推荐的最优用量/)).toBeVisible();
 }
 await page.waitForTimeout(13500); // owner observed the old preview vanish at 11.6s
 await expect(farmValue('全部采用的候选缺口')).toHaveText(grain(amounts.all));
 await expect(action('仅采用本田方案')).toBeEnabled();

 await expect(farmValue('仅本田采用后的候选缺口')).toHaveText(grain(amounts.onlyA));
 await screen('01-双田候选.jpg');
 const adoptionAck=apiResponse('POST','/farm-sowing');
 await action('仅采用本田方案').click();
 const adoption=await (await adoptionAck).json();assert.equal(adoption.item.required_seeds,1850000);
 await expect(farmValue('当前缺口')).toHaveText(grain(amounts.onlyA),{timeout:12000});
 if(openid){
  await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'总览',exact:true}).click();
 }
 await setStock(amounts.end);
 if(openid)await planTab();
 await page.bringToFront();
 await expect(farmValue('当前缺口')).toHaveText(grain(amounts.current),{timeout:15000});
 await action('比较方案').click();
 await expect(farmValue('全部采用的候选缺口')).toHaveText(grain(amounts.allUpdated));
 await screen('03-库存更新与重新比较.jpg');
 const logoutAck=apiResponse('POST','/auth/logout');await action('退出登录').click();await logoutAck;
 await expect(page.getByRole('link',{name:'经理登录'})).toBeVisible();
 const protectedCode=await page.evaluate(async p=>(await fetch(p)).status,'/api/v1/manager/fields');assert.equal(protectedCode,401);
 // A fresh browser login must not inherit the dedicated test IdP's SSO cookie.
 if(openid){await browserContext.clearCookies();await page.goto(address+'/manager/decisions');}
 await login();
 await open('TEST_ONLY 田块 A');
 await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'生产季计划',exact:true}).click();
 await page.getByLabel('已有经营计划').selectOption(pa);
 await expect(farmValue('当前缺口')).toHaveText(grain(amounts.current));
 await sowing.getByText('本田的确认历史',{exact:true}).click();
 await expect(sowing.getByRole('listitem').filter({hasText:/1,750,000 粒/})).toBeVisible();
 await expect(sowing.getByRole('listitem').filter({hasText:/1,850,000 粒/})).toBeVisible();
 if(scientific){
  const history=sowing.getByRole('listitem');
  await history.filter({hasText:/1,750,000 粒/}).getByText('查看本次确认的依据').click();
  await history.filter({hasText:/1,850,000 粒/}).getByText('查看本次确认的依据').click();
  await expect(history.filter({hasText:/1,750,000 粒/}).getByText(/87,000–88,000 粒\/公顷/)).toBeVisible();
  await expect(history.filter({hasText:/1,850,000 粒/}).getByText(/92,000–93,000 粒\/公顷/)).toBeVisible();
 }
 const compareAgain=apiResponse('POST','/farm-sowing/preview');await action('比较方案').click();
 const noNewConfirmation=(await (await compareAgain).json()).item.view;
 assert.equal(noNewConfirmation.already_adopted,true);assert.equal(noNewConfirmation.comparison_id,null);
 await expect(sowing.getByText('本田已采用此方案，无需重复确认。')).toBeVisible();
 await expect(action('仅采用本田方案')).toHaveCount(0);

 await expect(sowing.getByText('确认时共享仓净量：'+grain(amounts.start),{exact:false})).toHaveCount(2);
 await screen('02-A保存与重登.jpg');
 const protectedURL='/api/v1/manager/fields/'+B+'/programs/'+pb+'/farm-sowing';
 const bHistory=await page.evaluate(async p=>(await (await fetch(p)).json()).item.history,protectedURL);
 assert.deepEqual(bHistory.map(x=>x.required_seeds),[875000]);
 if(scientific)assert.equal(bHistory[0].fact_id,original.get(B).fact_id);
 if(!openid){
  await setStock(amounts.end,'TEST-OTHER-BATCH');
  const managerRead=await page.evaluate(async path=>{
   const r=await fetch(path);return {status:r.status,body:await r.json()};
  },'/api/v1/manager/fields/'+A+'/programs/'+pa+'/farm-sowing');
  assert.equal(managerRead.status,200);
  assert.equal(managerRead.body.item.view.stock_scope_status,'DIFFERENT_BATCH');
  assert.equal(managerRead.body.item.view.current_gap_seeds,null);
  assert.equal(managerRead.body.item.view.active_field_seeds,1850000);
  await page.bringToFront();
  await expect(sowing.getByText(/当前仓储批次与本田确认不一致/)).toBeVisible({timeout:12000});
  await expect(farmValue('本田已确认用量')).toHaveText('1,850,000 粒');
  await expect(farmValue('当前缺口')).toHaveCount(0);
  await expect(sowing.getByText(/确认时共享仓净量/)).toHaveCount(0);
  await screen('05-换批保留本田原决定.jpg');
  await setStock(amounts.end);
  await page.bringToFront();
  await expect(farmValue('当前缺口')).toHaveText(grain(amounts.current),{timeout:12000});
 }
 if(allocationScenario){
  assert(!openid); // Separate isolated manager, administrator and keeper sessions.
  console.log('ALLOCATION_PHASE=OPEN_KEEPER');
  await keeperPage.bringToFront();
  const shelf=keeperPage.getByRole('group',{name:'分配共享种子'});
  await keeperPage.getByRole('button',{name:'重新读取农场设置',exact:true}).click();
  await expect(shelf).toBeVisible({timeout:10000});
  assert.equal(await admin.getByRole('group',{name:'分配共享种子'}).count(),0);
  const move=async(from,to,qty)=>{
   await shelf.getByLabel('库存调出位置',{exact:true}).selectOption(from);await shelf.getByLabel('库存调入位置',{exact:true}).selectOption(to);
   await shelf.getByLabel('分配数量（粒）').fill(String(qty));
   const sent=keeperPage.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/farm-setup/allocation'),{timeout:10000});
   await shelf.getByRole('button',{name:'保存种子分配'}).click();const reply=await sent;assert(reply.ok(),await reply.text());
   console.log('ALLOCATION_MOVED='+from+':'+to+':'+qty);
   await expect(keeperPage.getByText('共享种子分配已保存。批次实物数量未改变。')).toBeVisible();
  };
  await move('UNALLOCATED','FIRST',1950000);
  await move('UNALLOCATED','SECOND',amounts.end-1950000);
  await move('FIRST','UNALLOCATED',50000);
  await expect(shelf.getByText(/未分配 50000 粒/)).toBeVisible();
  const third=[profile.scope.tenant_id,profile.scope.project_id,profile.scope.group_id,thirdField];
  const changeCoverage=async(insert)=>{
   const c=await pool.connect();
   try{
    await c.query(insert?"INSERT INTO public.field_index_v1(tenant_id,project_id,group_id,field_id,name) VALUES($1,$2,$3,$4,'Unbound fixture field')":
     'DELETE FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',third);
   }finally{c.release();}
   await keeperPage.getByRole('button',{name:'重新读取农场设置',exact:true}).click();
  };
  await changeCoverage(true);
  await expect(shelf.getByText(/新增田块尚未纳入，不能把未分配库存继续划给田块/)).toBeVisible();
  const fromPool=shelf.getByLabel('库存调出位置',{exact:true}).locator('option[value="UNALLOCATED"]');
  await expect(fromPool).toHaveAttribute('disabled','');
  const eligible=shelf.getByLabel('批次已核准田块',{exact:true});
  await expect(eligible.getByText('Unbound fixture field：同季同批次用量待确认；已分配 0 粒',{exact:true})).toBeVisible();
  if(threeFieldAllocation){
   policy.r2_additional_field_reads[0].stock_participation.allocate_use=true;policy.revision+=1;
   const token=[...sessions].find(([,role])=>role==='manager')?.[0];assert(token);
   const writer=await auth.authorize(token,thirdField,'WRITE_FIELD_PROGRAM');
   const current=()=>auth.assertCurrent(writer,thirdField,'WRITE_FIELD_PROGRAM');
   const c=await pool.connect();
   try{
    await c.query('BEGIN');
    const scope={...profile.scope,field_id:thirdField,season_id:'fixture-third-season'};
    const {rows:[period]}=await c.query('SELECT start_date::text AS start_date,end_date::text AS end_date FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2',[scope.tenant_id,A]);
    await c.query("INSERT INTO public.field_season_index_v1(tenant_id,field_id,season_id,name,crop,start_date,end_date,status,updated_ts_ms) VALUES($1,$2,$3,'Third season','CORN',$4,$5,'PLANNED',12)",
     [scope.tenant_id,scope.field_id,scope.season_id,period.start_date,period.end_date]);
    const program=await createManagerProgramV1(c,writer,{request_id:'third-browser-plan',season_id:scope.season_id,crop_code:'CORN',name:'Third fixture program',
     goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},
     targets:{yield_kg_per_ha:null,seasonal_irrigation_mm:null},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null},current);
    const proof={...scope,id:'browser-third-comparison',actor_id:writer.actor_id,program_id:program.payload.program_id,program_fact_id:program.fact_id,
      work_fact_id:'browser-third-work',expected_previous_fact_id:null,scope_ref:{issuer:'urn:fixture',id:'scope',version:'1'},
      season_scope_ref:{issuer:'urn:fixture',id:'season',version:'1'},stock_ref:{issuer:'urn:fixture',id:'stock',version:'1'},
      warehouse_id:'GEOX-TEST-W',lot_id:'GEOX-TEST-SEEDS',required_seeds:20000};
    await recordSowingAdoptionV1(c,writer,{season_id:scope.season_id,program_id:program.payload.program_id,comparison_id:proof.id,request_id:'browser-third-confirm'},
     {async assertWriteCurrent(){current();},async loadAndRecheckComparison(){return proof;}});
    await c.query('COMMIT');
   }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
   await keeperPage.getByRole('button',{name:'重新读取农场设置',exact:true}).click();
   const target='FIELD:'+thirdField;
   await expect(eligible.getByText('Unbound fixture field：同季同批次已确认 20000 粒；已分配 0 粒',{exact:true})).toBeVisible();
   const wholeFarmGap=shelf.getByRole('region',{name:'整场同批次计划缺口',exact:true});
   const gapCopy=new RegExp('已确认需求 2745000 粒；台账净库存 '+amounts.end+' 粒；计划缺口 '+Math.max(0,2745000-amounts.end)+' 粒。');
   await expect(wholeFarmGap.getByText(gapCopy)).toBeVisible();
   await page.bringToFront();
   await expect(farmValue('整场同批次计划缺口')).toHaveText(grain(Math.max(0,2745000-amounts.end)),{timeout:15000});
   await expect(sowing.getByRole('button',{name:'比较方案',exact:true})).toHaveCount(0);
   await expect(page.getByRole('group',{name:'分配共享种子'})).toHaveCount(0);
   await keeperPage.bringToFront();
   await move('UNALLOCATED',target,50000);
   await move(target,'FIRST',10000);
   await move(target,'UNALLOCATED',20000);
   await keeperPage.reload();
   await keeperPage.getByRole('region',{name:'田块目录'}).getByRole('button',{name:/TEST_ONLY 田块 A/}).click();
   await expect(eligible.getByText('Unbound fixture field：同季同批次已确认 20000 粒；已分配 20000 粒',{exact:true})).toBeVisible();
   await expect(shelf.getByText(/未分配 20000 粒/)).toBeVisible();
   await expect(wholeFarmGap.getByText(gapCopy)).toBeVisible();
   policy.r2_additional_field_reads[0].stock_participation.status='REVOKED';policy.revision+=1;
   await keeperPage.getByRole('button',{name:'重新读取农场设置',exact:true}).click();
   await expect(eligible).toHaveCount(0);
   await expect(fromPool).toHaveAttribute('disabled','');
   await expect(shelf.getByText(/未分配 20000 粒/)).toBeVisible();
   await expect(wholeFarmGap).toHaveCount(0);
   await page.bringToFront();
   await expect(farmValue('整场同批次计划缺口')).toHaveCount(0,{timeout:15000});
   console.log('TEST_ONLY_PLAN_AND_KEEPER_SAME_THREE_FIELD_GAP_READ_ONLY=PASS');
   await expect(shelf.getByText('批次覆盖或确认用量不齐，暂不显示整场缺口。',{exact:true})).toBeVisible();
   console.log('TEST_ONLY_THREE_FIELD_GAP_BROWSER_NO_DOUBLE_RESERVE_AND_REVOKE=PASS');
   console.log('TEST_ONLY_THREE_FIELD_ALLOCATION_BROWSER_PERSIST_AND_REVOKE=PASS');
   return;
  }
  policy.r2_additional_field_reads[0].stock_participation.status='REVOKED';policy.revision+=1;
  await keeperPage.getByRole('button',{name:'重新读取农场设置',exact:true}).click();
  await expect(eligible).toHaveCount(0);
  await expect(fromPool).toHaveAttribute('disabled','');
  console.log('EXACT_BATCH_PARTICIPATION_BROWSER_REVOKE=PASS');
  await changeCoverage(false);
  await expect(fromPool).not.toHaveAttribute('disabled','');
  console.log('MULTI_FIELD_UNALLOCATED_STOCK_BROWSER_HOLD=PASS');
  await move('UNALLOCATED','SECOND',50000);
  await move('FIRST','SECOND',50000);
  await expect(shelf.getByText(/未分配 0 粒/)).toBeVisible();
  await expect(shelf.getByText(/田块 A：已分配 1850000 粒，现行需求 1850000 粒/)).toBeVisible();
  await expect(shelf.getByText(new RegExp('田块 B：已分配 '+(amounts.end-1850000)+' 粒，现行需求 875000 粒'))).toBeVisible();
  await keeperPage.screenshot({path:join(output,'共享种子分配与调拨.jpg'),fullPage:true});
  await keeperPage.reload();
  await keeperPage.getByRole('region',{name:'田块目录'}).getByRole('button',{name:/TEST_ONLY 田块 A/}).click();
  await expect(shelf.getByText(/最近一次分配变更：第一块田 → 第二块田，50000 粒/)).toBeVisible();
  console.log('ALLOCATION_SAVE_RELEASE_REALLOCATE_TRANSFER_RELOAD=PASS');
 }
 if(openid)await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'总览',exact:true}).click();
 await directory(false,false);
 if(allocationScenario){
  await keeperPage.getByRole('button',{name:'重新读取农场设置',exact:true}).click();
  await expect(keeperPage.getByRole('group',{name:'分配共享种子'})).toHaveCount(0);
 }
 if(openid)await planTab();
 await page.bringToFront();
 await expect(farmValue('当前缺口')).toHaveCount(0,{timeout:15000});
 await expect(farmValue('已核实确认用量')).toHaveText('1,850,000 粒');
 await expect(farmValue('当前缺口')).toHaveCount(0);
 assert.equal(await page.evaluate(async p=>(await fetch(p)).status,protectedURL),403);
 if(multiWeather){
  const wxAfter=await page.evaluate(async({A,B})=>{
   const path=f=>'/api/v1/manager/fields/'+f+'/weather-context';
   const a=await fetch(path(A)),b=await fetch(path(B));
   return {a:a.status,aState:(await a.json()).status,b:b.status};
  },{A,B});
  assert.deepEqual(wxAfter,{a:200,aState:'AVAILABLE',b:403});
  console.log('BROWSER_FIELD_WEATHER_REVOCATION_OTHER_PLAN_CONTINUES=PASS');
  await action('返回农场').click();await nav.getByRole('button',{name:'农场总览',exact:true}).click();
  await expect(rect('农场天气：TEST_ONLY 田块 A').getByText(/已读取当前田块适用的网格预报/)).toBeVisible();
  await expect(rect('农场天气：TEST_ONLY 田块 B')).toHaveCount(0);
  await open('TEST_ONLY 田块 A');await planTab();
  await page.getByLabel('已有经营计划').selectOption(pa);
  console.log('TEST_ONLY_HOME_WEATHER_REVOKED_FIELD_REMOVED_OTHER_RETAINED=PASS');

 }
 await screen('04-撤权后只报小计.jpg');
 if(continuous){
  const plan=savedPlans.get(A);
  if(stockBin&&multiWeather){
   // The existing native source becomes visible after the repeatable-read
   // projection transaction began. The original plan remains readable; a
   // subsequent exact re-evaluation obtains the new pair, never stale data.
   const activated=science.activateOnNextSelection(plan,1);
   const response=await page.evaluate(async({A,plan})=>{
    const p='/api/v1/manager/fields/'+A+'/programs/'+plan.id+'?view=production-plan&fact_id='+plan.fact;
    const r=await fetch(p);const x=await r.json();return {status:r.status,program:x.item?.production_plan?.program_fact_id,science:x.item?.production_plan?.sources?.current_science_preview?.status,error:x.error};
   },{A,plan:{id:plan.payload.program_id,fact:plan.fact_id}});
   await activated;
   assert.equal(response.status,200,JSON.stringify(response));assert.equal(response.program,plan.fact_id);
   await action('刷新生产方案').click();
   console.log('TEST_ONLY_NATIVE_SOURCE_CHANGE_DURING_PLAN_READ_NO_PLAN_LOSS=PASS');
  }else await science.activate(plan,1);
  await planTab();
  let first=await captureReviewedBasis(A,plan,false);
 const methods=rect('灌溉方式用水比较');
 await expect(methods.getByText(/滴灌：补水上限 87.5 mm/)).toBeVisible();
 await expect(methods.getByText(/喷灌：补水上限 100 mm/)).toBeVisible();
 await expect(methods.getByText(/滴灌.*供水条件待核/)).toBeVisible();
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
 const waterSaved=apiResponse('POST','/'+plan.payload.season_id+'/production-inputs');
 await water.getByRole('button',{name:'保存资料',exact:true}).click();await waterSaved;
 await expect(water.getByText('已保存并回读确认')).toBeVisible();
 await action('返回当前生产计划').click();
 await expect(methods.getByText(/滴灌.*未超过声明容量/)).toBeVisible();
 await expect(methods.getByText(/喷灌.*超出声明容量 2,000 m³/)).toBeVisible();
 first=await captureReviewedBasis(A,plan,false);

 const stage=rect('耕种前准备计划');
 const save=async(name,day,btn)=>{
  const card=stage.locator('article').filter({has:page.getByText(name,{exact:true})});
  await expect(card).toBeVisible();
  await card.getByRole('button',{name:btn,exact:true}).click();
  const form=card.getByRole('region',{name:'经理工作安排'});
  await form.getByLabel('经理安排开始日期').fill(day);await form.getByLabel('经理安排结束日期').fill(day);
  const ack=apiResponse('POST','/production-measures');
  await form.getByRole('button',{name:'保存候选工作草案',exact:true}).click();
  return (await (await ack).json()).item;
 };
 const n1=await save('基肥方案 · 氮素参考',day(1),'确认候选工作草案');
 const ir=await save('灌溉方案 · 科学参考',day(4),'确认候选工作草案');

  assert.equal(n1.draft.production_measure.product_rate_kg_per_ha,407.407407);
  assert.equal(ir.draft.production_measure.gross_depth_mm,null);
  for(const w of [n1,ir])assert.equal(w.draft.program_fact_id,plan.fact_id);
  assert.equal(first.basis.manager_production_science.result.results.irrigation.method_comparison.options.length,2);
  await science.activate(plan,2);const next=await captureReviewedBasis(A,plan,false);
  assert.equal(next.basis.manager_production_science.result.results.irrigation.candidate_work.length,0);
  await expect(methods).toHaveCount(0);
  const n2=await save('基肥方案 · 氮素参考',day(6),'确认新的后继工作草案');
  assert.equal(n2.draft.production_measure.product_rate_kg_per_ha,333.333333);
  assert.equal(n2.draft.program_fact_id,plan.fact_id);
  await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'工作安排',exact:true}).click();
  await rect('田块独立日常工作').getByRole('button',{name:'登记日常工作',exact:true}).click();
  const entry=rect('日常工作登记');
  await entry.getByLabel('工作名称').fill('TEST_ONLY 本田巡查');
  await entry.getByLabel('工作状态').selectOption('COMPLETED');
  await entry.getByLabel('日常工作完成日期').fill(day(0));
  await entry.getByLabel('日常工作结果').fill('TEST_ONLY 地表偏湿，只记观察，不是含水量实测。');
  const checkSaved=apiResponse('POST','/work-records');
  await entry.getByRole('button',{name:'确认保存日常工作',exact:true}).click();
  const inspection=(await (await checkSaved).json()).item;
  await expect(rect('田块独立日常工作').getByText('TEST_ONLY 本田巡查',{exact:true})).toBeVisible();
  await planTab();await page.getByLabel('已有经营计划').selectOption(plan.payload.program_id);
  const irrigationCard=rect('已保存生产措施与反馈').locator('article').filter({has:page.getByText('灌溉方案',{exact:true})}).filter({hasText:day(4)});
  const detail=irrigationCard.getByRole('region',{name:'现场事实与措施复核',exact:true});
  if(!await detail.isVisible())await irrigationCard.getByText('现场事实与本措施复核',{exact:true}).click();
  await detail.getByLabel('复核操作').selectOption('OBSERVE');
  await detail.getByLabel('关联已完成巡田').selectOption(inspection.fact_id);
  await detail.getByLabel('事实或决定理由').fill('TEST_ONLY 先留存巡田事实，不派作业');
  const reviewAck=apiResponse('POST','/review');
  await detail.getByRole('button',{name:'保存本次复核'}).click();await reviewAck;
  await expect(detail.getByText('TEST_ONLY 先留存巡田事实，不派作业',{exact:false})).toBeVisible();
  await screen('田检关联原计划灌溉草案-TEST_ONLY.jpg');
  console.log('FARM_ORIGINAL_PLAN_SCOPED_INSPECTION_LINKED_TO_IRRIGATION_DRAFT=PASS');
  const operatingYear=day(0).slice(0,4),closingVoucherYear=day(12).slice(0,4);
  await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'季内经营',exact:true}).click();
  const inSeason=rect('生产季内经营记录');
  await inSeason.getByRole('button',{name:'登记季内经营',exact:true}).click();
  await inSeason.getByRole('button',{name:'增加经营明细',exact:true}).click();
  const voucher=inSeason.getByRole('group',{name:'经营明细 1',exact:true});
  await voucher.getByLabel('记录类型').selectOption('COST');
  await voucher.getByLabel('业务日期').fill(day(0));
  await voucher.getByLabel('项目或商品').fill('TEST_ONLY 季内巡检支出');
  await voucher.getByLabel('凭证编号').fill('TEST_ONLY 季内凭证');
  await voucher.getByLabel('凭证行号').fill('1');
  await voucher.getByLabel('凭证金额').fill('20.00');
  const recorded=apiResponse('POST','/operating-records');
  await inSeason.getByRole('button',{name:'保存季内经营',exact:true}).click();
  assert.equal((await recorded).status(),200);
  await expect(inSeason.getByText('20.00 CNY',{exact:true})).toBeVisible();
  console.log('BROWSER_IN_SEASON_VOUCHER_SAVED_BEFORE_CLOSE=PASS');


  policy.revision++;
  policy.r2_historical_production={field_id:A,season_id:plan.payload.season_id,status:'ACTIVE',
   approval_ref:'isolated-farm-continuous-close',expires_at:expires,actions:['READ_HISTORICAL_PRODUCTION','WRITE_HISTORICAL_PRODUCTION','CLOSE_PRODUCTION_SEASON']};
  await verifyOriginalPlanAnnualJourney({p:plan,A,fscope,day,page,query,apiResponse,rect,action,screen,planTab,open,login,expect,
   setCase(x){caseInput=x;},revokeCase(){caseAllowed=false;},async advanceClock(future){
    closedClock=future.toISOString();t.mock.timers.enable({apis:['Date'],now:future});await page.clock.setFixedTime(future);science.clear();
   }});
  const farmAnnual=rect('农场年度经营凭证汇总');
  await expect(farmAnnual.getByText(operatingYear===closingVoucherYear?'140.25 CNY':'120.25 CNY',{exact:true})).toBeVisible({timeout:15000});
  await expect(farmAnnual.getByText(operatingYear===closingVoucherYear?'160.40 CNY':'180.40 CNY',{exact:true})).toBeVisible();
  if(operatingYear!==closingVoucherYear){
   await page.getByLabel('计划年度').fill(operatingYear);
   await expect(farmAnnual.getByText('20.00 CNY',{exact:true})).toBeVisible();
   await expect(farmAnnual.getByText('300.65 CNY',{exact:true})).toHaveCount(0);
  }
  console.log('BROWSER_ANNUAL_CARRY_SEASON_VOUCHER_WITH_CLOSED_RECORDS=PASS');
 }

 assert.equal(businessWrites.slice(businessStart).filter(x=>x.path.endsWith('/programs')).length,0);
 const facts=(await query("SELECT record_json->'payload' AS p FROM public.facts WHERE record_json->>'type' IN ('manager_independent_farm_setup_v1','manager_sowing_adoption_v1') ORDER BY occurred_at,fact_id")).rows.map(x=>x.p);
 const dirs=facts.filter(x=>x.kind==='RELATION'),stocks=facts.filter(x=>x.kind==='STOCK');
 const decisions=facts.filter(x=>x.decision==='MANAGER_ADOPTED_SOWING');
 assert.deepEqual(stocks.filter(x=>!x.value.movement).map(x=>x.value.net_available_seeds),openid?[amounts.start,amounts.end]:[amounts.start,amounts.end,amounts.end,amounts.end]);
 if(allocationScenario){assert.equal(stocks.filter(x=>x.value.movement).length,5);assert.equal(stocks.at(-1).value.net_available_seeds,amounts.end);}
 if(!openid)assert.equal(stocks[2].value.lot_id,'TEST-OTHER-BATCH');
 assert.equal(stocks[0].value.lot_id,stocks[1].value.lot_id);
 assert.equal(new Set(dirs.map(x=>x.actor_id)).size,1);assert.equal(new Set(stocks.map(x=>x.actor_id)).size,1);
 assert.equal(new Set([dirs[0].actor_id,stocks[0].actor_id,decisions[0].actor_id]).size,openid?1:3);
 if(scientific){
  assert.equal(decisions.filter(x=>x.field_id===A).at(-1).science_explanation.basis_fact_id,newBasis.get(A).fact_id);
  assert.equal(decisions.filter(x=>x.field_id===B).length,1);
  assert.equal(decisions.filter(x=>x.field_id===A).at(-1).stock_ref.id,stocks[0].fact_id);
 }
 await writeFile(join(output,'§18-验收回执.json'),JSON.stringify({
   scope:'TEST_ONLY',identity:openid?'KEYCLOAK_SINGLE_ROLE':'THREE_ISOLATED_ROLE_SESSIONS',
   scientific,plans:[...savedPlans.entries()].map(([field,p])=>({field_id:field,program_id:p.payload.program_id,
      program_version:p.fact_id,season_id:p.payload.season_id,boundary_version:boundaries.get(field)?.version??null})),
   decisions:decisions.map(x=>({field_id:x.field_id,id:x.fact_id,prev:x.expected_previous_fact_id,qty:x.required_seeds,basis:x.science_explanation??null,stock_version:x.stock_ref.id})),
   stock:stocks.map(x=>({version:x.fact_id,qty:x.value.net_available_seeds,lot:x.value.lot_id})),
   allocations:stocks.filter(x=>x.value.movement).map(x=>({revision:x.fact_id,previous:x.previous,amounts:x.value.allocated,operation:x.value.movement})),
   outcome:{baseline_gap:amounts.baseline,adopt_A_gap:amounts.onlyA,all_candidate_gap:amounts.all,stock_update_current_gap:amounts.current,stock_update_all_candidate_gap:amounts.allUpdated,revoked_B:403},
 },null,2)+'\n');
 console.log('BROWSER_CANDIDATE_SOURCE='+(scientific?'EXISTING_ADR_BASIS_DENSITY_X_PLAN_AREA_NO_QUANTITY_TYPED':'MANAGER_DECLARED'));
 console.log('BROWSER_IDENTITY='+(openid?'KEYCLOAK_LIVE_PKCE_USERINFO_AND_LOGOUT':'DISTINCT_TEST_SESSIONS_ADMIN_KEEPER_MANAGER'));
 console.log('BROWSER_CURRENT_DEMAND=2725000; STOCK='+amounts.start+'; GAP='+amounts.onlyA+'; A_HISTORY=1750000,1850000; B_HISTORY=875000; B_AFTER_REVOKE=403; VERIFIED_COMPARE_AFTER_13500MS=PASS; DUPLICATE_ADOPTION=NO_NEW_RECORD; STOCK_UPDATE_GAP='+amounts.current);

});
