// Explicit disposable infrastructure for the existing manager-local executable.
// A strict Owner admission is required. No existing config, DB, FDW, external
// provider or device credentials are read. The old native path is unchanged.
import Fastify from 'fastify';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID,randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {customerWorkspaceProfile,customerWorkspaceDirectory,customerActiveSeasonIntakeCurrent,issuer,hash} from './contract.mjs';
import {localCustomerRouteDenialV1,localCustomerCreateAllowedV1,registerManagerLocalCustomerHostV1,composeLocalCustomerAutonomousTrialV1,hasGenericHarvestPolicy,hasGenericSowingPolicy,hasLocalGenericSowingCombinationV1,validLocalGenericSowingPolicyV1,springBandPolicyFields,jointSideBandPolicyFields,localSowingPolicyKeysV1,localSowingCapabilityMaxRuntimeV1,genericHarvestFields,validLocalGenericHarvestPolicyV1} from './manager-local-customer-host.mjs';
import {prepareManagerLocalIsolatedAutonomyV1} from './manager-local-isolated-autonomy.mjs';
import {validateIsolatedObservationAdmissionV1} from './manager-local-observation-source.mjs';
import {verifyManagerWebBuild} from './manager-web-assets.mjs';
const must=(v,c)=>{if(!v)throw Error(c);};
const sha=x=>createHash('sha256').update(x).digest('hex');
const preseasonPurpose='LIMITED_SIMULATED_PRESEASON_TEST_ONLY',seasonPurpose='LIMITED_SIMULATED_SEASON_TEST_ONLY';
const ownerId=x=>typeof x==='string'&&/^TEST_ONLY-[A-Za-z0-9_.:-]{1,100}$/.test(x);
const exactKeys=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
function validPreseasonWorkLimits(x){
 if(!Array.isArray(x)||x.length!==2)return false;
 const expected={N_BASE_REFERENCE:['BASE_FERTILIZATION','KG_PRODUCT'],SOWING_REFERENCE:['SOWING','SEEDS']},ks=['candidate_id','kind','quantity_unit','max_quantity','currency','max_cost'];
 return new Set(x.map(r=>r?.candidate_id)).size===2&&x.every(r=>r&&Object.keys(r).length===ks.length&&ks.every(k=>Object.hasOwn(r,k))&&expected[r.candidate_id]?.[0]===r.kind&&expected[r.candidate_id]?.[1]===r.quantity_unit&&
  Number.isFinite(r.max_quantity)&&r.max_quantity>0&&(r.quantity_unit!=='SEEDS'||Number.isSafeInteger(r.max_quantity))&&['EUR','CNY'].includes(r.currency)&&Number.isFinite(r.max_cost)&&r.max_cost>=0);
}
// D30 is a separate private owner opt-in, never an upgrade of the legacy
// seasonal reference consent. Only its single modeled N_TOP engineering
// candidate may be added to the original two bounded preseason limits.
function validCombinedSeasonWorkLimits(w,modeledNTop){
 if(!modeledNTop)return validPreseasonWorkLimits(w.work_limits);
 const x=w.work_limits,permit=w.n_top_modeled_work;
 if(!Array.isArray(x)||x.length!==3)return false;
 const top=x.filter(r=>r?.candidate_id==='TEST_ONLY_N_TOP_WORK');
 const ks=['candidate_id','kind','quantity_unit','engineering_source_ref','max_quantity','currency','max_cost'];
 return top.length===1&&validPreseasonWorkLimits(x.filter(r=>r?.candidate_id!=='TEST_ONLY_N_TOP_WORK'))&&exactKeys(top[0],ks)&&
  top[0].kind==='TOP_DRESSING_SIMULATION'&&top[0].quantity_unit==='KG_PRODUCT'&&ownerId(top[0].engineering_source_ref)&&
  Number.isFinite(top[0].max_quantity)&&top[0].max_quantity>0&&['EUR','CNY'].includes(top[0].currency)&&Number.isFinite(top[0].max_cost)&&top[0].max_cost>=0&&
  permit?.engineering_source_ref===top[0].engineering_source_ref&&permit.max_quantity===top[0].max_quantity&&permit.currency===top[0].currency&&permit.max_cost===top[0].max_cost;
}
const fields=['schema','mode','status','approval_ref','expires_at','max_runtime_ms','farm_name','isolated_database','external_sources_disabled','production_hold','physical_execution','reference_only','simulated_weather'];
export function readIsolatedManagerAdmissionV1(file,now=Date.now()){
 const info=lstatSync(file);must(info.isFile()&&!info.isSymbolicLink()&&info.size<=16384&&(info.mode&0o077)===0,'ISOLATED_OWNER_PRIVATE_ADMISSION_REQUIRED');
 const bytes=readFileSync(file),a=JSON.parse(bytes),expiry=Date.parse(a?.expires_at),work=a?.reference_only===false;
 const preseason=work&&a?.modeled_work?.purpose===preseasonPurpose,season=work&&a?.modeled_work?.purpose===seasonPurpose;
 const harvest=work&&hasGenericHarvestPolicy(a?.modeled_work),sowing=work&&hasGenericSowingPolicy(a?.modeled_work);
 const generic=work&&['generic_model_approval_ref','generic_model_allowed_kinds','generic_model_max_cost','generic_model_currency'].some(k=>Object.hasOwn(a?.modeled_work??{},k));
 must(season||info.size<=8192,'ISOLATED_OWNER_PRIVATE_ADMISSION_REQUIRED');
 const multi=work&&!preseason&&a?.modeled_work?.purpose==='LIMITED_SIMULATED_IRRIGATION_TEST_ONLY'&&a?.modeled_work?.max_model_operations===2&&Object.hasOwn(a.modeled_work,'multi_cycle_approval_ref');
 const durationLimit=sowing?localSowingCapabilityMaxRuntimeV1(a.modeled_work):generic&&!harvest?24*3600000:multi||season?3*3600000:3600000;
 const continuous=Object.hasOwn(a??{},'continuous_reference'),observation=Object.hasOwn(a??{},'observation_reference');
 const exact=work?[...fields,'modeled_work']:[...fields,...(continuous?['continuous_reference']:[]),...(observation?['observation_reference']:[])];
 must(a&&Object.keys(a).length===exact.length&&exact.every(k=>Object.hasOwn(a,k))&&a.schema==='geox.manager.local-isolated-autonomy.v1'&&a.mode==='TEST_ONLY'&&a.status==='ACTIVE'&&
  typeof a.approval_ref==='string'&&/^TEST_ONLY-[A-Za-z0-9_.:-]{1,100}$/.test(a.approval_ref)&&typeof a.farm_name==='string'&&a.farm_name.startsWith('TEST_ONLY ')&&a.farm_name.length<=120&&
  Number.isFinite(expiry)&&expiry>now&&expiry-now<=durationLimit&&Number.isSafeInteger(a.max_runtime_ms)&&a.max_runtime_ms>=3000&&a.max_runtime_ms<=durationLimit&&(!(multi||season)||!generic&&a.max_runtime_ms>=2*3600000)&&
  a.isolated_database===true&&a.external_sources_disabled===true&&a.production_hold===true&&a.physical_execution===false&&(a.reference_only===true||work)&&(!continuous||a.continuous_reference===true&&a.reference_only===true)&&
  (a.simulated_weather===true||(continuous||generic||harvest||sowing)&&a.simulated_weather===false)&&(!observation||!work&&a.continuous_reference===true&&a.simulated_weather===false&&validateIsolatedObservationAdmissionV1(a.observation_reference,a.approval_ref,now)&&a.observation_reference.valid_until_ms<=expiry&&a.observation_reference.valid_until_ms-now<=durationLimit),'ISOLATED_OWNER_ADMISSION_DENIED');
 if(sowing){
  const w=a.modeled_work,permits=[w.generic_sowing_approval_ref,w.generic_capability_set_approval_ref,w.generic_spring_band_n_approval_ref,w.generic_joint_side_band_p_approval_ref,w.generic_model_approval_ref,w.generic_harvest_approval_ref,w.generic_harvest_observation_approval_ref,w.generic_harvest_world_ref,w.generic_model_combination_approval_ref].filter(x=>x!==undefined);
  // Combined source/device facts are independently registered trusted ports,
  // never opaque source/science/devices in this owner cap document.
  must(!preseason&&!season&&!multi&&a.simulated_weather===false&&exactKeys(w,localSowingPolicyKeysV1(w))&&permits.every(ownerId)&&validLocalGenericSowingPolicyV1(w,a.approval_ref),'ISOLATED_GENERIC_SOWING_INDEPENDENT_ADMISSION_REQUIRED');
 }else if(harvest){
  const w=a.modeled_work;
  must(!generic&&!preseason&&!season&&!multi&&a.simulated_weather===false&&exactKeys(w,[...genericHarvestFields,'max_model_water_m3','max_model_operations'])&&
   [w.generic_harvest_approval_ref,w.generic_harvest_observation_approval_ref,w.generic_harvest_world_ref].every(ownerId)&&validLocalGenericHarvestPolicyV1(w,a.approval_ref),
   'ISOLATED_GENERIC_HARVEST_INDEPENDENT_ADMISSION_REQUIRED');
 }else if(generic){
  const w=a.modeled_work,src=w.source,sc=w.science,d=w.devices;
  const required=['generic_model_approval_ref','generic_model_allowed_kinds','generic_model_max_cost','generic_model_currency','max_model_water_m3','max_model_operations'];
  const optional=['source','science','devices'].filter(k=>Object.hasOwn(w,k));
  must(exactKeys(w,[...required,...optional])&&Array.isArray(w.generic_model_allowed_kinds)&&w.generic_model_allowed_kinds.length===1&&w.generic_model_allowed_kinds[0]==='IRRIGATION'&&
   typeof w.generic_model_max_cost==='number'&&Number.isFinite(w.generic_model_max_cost)&&w.generic_model_max_cost>=0&&w.generic_model_max_cost<=1e12&&['EUR','CNY'].includes(w.generic_model_currency)&&
   Number.isFinite(w.max_model_water_m3)&&w.max_model_water_m3>0&&w.max_model_water_m3<=10000&&Number.isSafeInteger(w.max_model_operations)&&w.max_model_operations>=1&&w.max_model_operations<=32,
   'ISOLATED_GENERIC_MODEL_CAPABILITY_ADMISSION_REQUIRED');
  // Model source/equipment permission is separate from the generic operation
  // cap. Absent sources leave the original runtime waiting, not executing.
  // Any supplied independent provider must still have exact TEST_ONLY scope
  // and a separate current owner source permit; never manufacture scope/role.
  const independent=[a.approval_ref,w.generic_model_approval_ref,...(src?[src.approval_ref]:[]),...(sc?[sc.approval_ref]:[]),...(d?[d.approval_ref,d.installation_approval_ref,d.resource_approval_ref,d.work_approval_ref,d.efficiency_approval_ref]:[])];
  const live=x=>x&&typeof x==='object'&&!Array.isArray(x)&&Number.isSafeInteger(x.valid_until_ms)&&now<x.valid_until_ms&&x.valid_until_ms<=expiry&&!Object.hasOwn(x,'scope')&&!Object.hasOwn(x,'actor_id');
  must(independent.every(ownerId)&&new Set(independent).size===independent.length&&
   (!Object.hasOwn(w,'source')||live(src)&&src.mode==='TEST_ONLY'&&src.source_lane==='SIMULATED_DEV_ONLY'&&src.production_hold===true&&src.physical_execution===false&&ownerId(src.device_id)&&!['cycle_limit','multi_cycle_approval_ref','generic_model_approval_ref','program_fact_id'].some(k=>Object.hasOwn(src,k)))&&
   (!Object.hasOwn(w,'science')||live(sc)&&src&&sc.source_approval_ref===src.approval_ref&&sc.test_only===true&&sc.production_hold===true&&sc.physical_execution===false&&sc.action_authority===false&&sc.scientific_qualification==='NOT_ESTABLISHED')&&
   (!Object.hasOwn(w,'devices')||d&&typeof d==='object'&&!Array.isArray(d)&&ownerId(d.soil_probe_id)&&ownerId(d.reservoir_id)&&d.soil_probe_id!==d.reservoir_id&&(!src||src.device_id===d.soil_probe_id)),
   'ISOLATED_GENERIC_MODEL_INDEPENDENT_PROVIDER_REQUIRED');
 }else if(season){
  const w=a.modeled_work,d=w.devices,src=w.source,sc=w.science;
  const modeledNTop=Object.hasOwn(w,'n_top_work_approval_ref')||Object.hasOwn(w,'n_top_modeled_work')||Object.hasOwn(d??{},'n_top_application')||Object.hasOwn(src?.calendar?.n_top??{},'phenotype_hold_ms');
  const review=modeledNTop||Object.hasOwn(w,'nutrition')||Object.hasOwn(w,'harvest')||!!src?.calendar?.n_top||!!src?.calendar?.harvest||!!d?.review_sources||!!d?.n_top_replenishment||!!src?.calendar?.wall_schedule;
  must(exactKeys(w,['purpose','season_work_approval_ref','preseason_work_approval_ref','max_model_water_m3','max_model_operations','work_limits','source','science','devices',...(review?['nutrition','harvest']:[]),...(modeledNTop?['n_top_work_approval_ref','n_top_modeled_work']:[])])&&
   w.max_model_operations===1&&Number.isFinite(w.max_model_water_m3)&&w.max_model_water_m3>0&&w.max_model_water_m3<=10000&&validCombinedSeasonWorkLimits(w,modeledNTop)&&
   exactKeys(src,['preseason','rootzone','calendar'])&&exactKeys(sc,['preseason','season'])&&d?.purpose==='FIELD_SIMULATED_SEASON_DEVICES_TEST_ONLY',
   'ISOLATED_SEASON_MODELED_WORK_ADMISSION_DENIED');
  const sourcePair=[src.preseason,src.rootzone],sciencePair=[sc.preseason,sc.season];
  const refs=[a.approval_ref,w.season_work_approval_ref,w.preseason_work_approval_ref,d.approval_ref,d.installation_approval_ref,d.resource_approval_ref,d.work_approval_ref,d.efficiency_approval_ref,src.calendar?.approval_ref,...sourcePair.map(x=>x?.approval_ref),...sciencePair.map(x=>x?.approval_ref)];
  const ids=[d.soil_probe_id,d.rootzone_probe_id,d.weather_station_id,d.seed_drill_id,d.fertilizer_applicator_id,d.reservoir_id];
  const live=(x)=>x&&Number.isSafeInteger(x.valid_until_ms)&&x.valid_until_ms>now&&x.valid_until_ms<=expiry&&!Object.hasOwn(x,'scope')&&!Object.hasOwn(x,'actor_id');
  must(refs.every(ownerId)&&new Set(refs).size===refs.length&&ids.every(ownerId)&&new Set(ids).size===ids.length&&
   sourcePair.every(x=>live(x)&&x.mode==='TEST_ONLY'&&x.source_lane==='SIMULATED_DEV_ONLY'&&x.production_hold===true&&x.physical_execution===false)&&
   sciencePair.every((x,i)=>live(x)&&x.source_approval_ref===sourcePair[i].approval_ref&&x.test_only===true&&x.production_hold===true&&x.physical_execution===false&&x.action_authority===false&&x.scientific_qualification==='NOT_ESTABLISHED')&&
   src.preseason.device_id===d.soil_probe_id&&src.rootzone.device_id===d.rootzone_probe_id&&src.calendar?.weather_device_id===d.weather_station_id&&live(src.calendar)&&src.calendar.mode==='TEST_ONLY'&&src.calendar.source_lane==='SIMULATED_DEV_ONLY'&&src.calendar.production_hold===true&&src.calendar.physical_execution===false&&
   !Object.hasOwn(sc.season.world??{},'sowing_date')&&sc.season.world?.calendar_semantics==='SIMULATED_LOGICAL_CALENDAR_NOT_WALL_CLOCK',
   'ISOLATED_SEASON_INDEPENDENT_APPROVALS_REQUIRED');
  if(review){
   const nt=src.calendar.n_top,hv=src.calendar.harvest,rev=d.review_sources,delivery=d.n_top_replenishment,schedule=src.calendar.wall_schedule;
   const roleKeys=['n_top_stage_id','n_top_sample_id','n_top_access_id','n_top_weather_id','harvest_kernel_id','harvest_phenology_id','harvest_access_id','harvest_weather_id','harvest_equipment_id'];
   const reviewIds=roleKeys.map(k=>rev?.[k]),reviewRefs=[rev?.approval_ref,delivery?.approval_ref,nt?.approval_ref,hv?.approval_ref,w.nutrition?.approval_ref,w.harvest?.approval_ref];
   const sourceCurrent=x=>live(x)&&x.mode==='TEST_ONLY'&&x.source_lane==='SIMULATED_DEV_ONLY'&&x.production_hold===true&&x.physical_execution===false&&Number.isSafeInteger(x.approved_at_ms)&&x.approved_at_ms<=now;
   const refCurrent=(x,source)=>live(x)&&x.status==='ACTIVE'&&x.source_approval_ref===source.approval_ref&&x.test_only===true&&x.production_hold===true&&x.physical_execution===false&&x.action_authority===false&&x.scientific_qualification==='NOT_ESTABLISHED'&&Number.isSafeInteger(x.approved_at_ms)&&x.approved_at_ms<=now;
   must(exactKeys(rev,['approval_ref',...roleKeys])&&reviewIds.every(ownerId)&&new Set([...ids,...reviewIds]).size===ids.length+reviewIds.length&&
    reviewRefs.every(ownerId)&&new Set([...refs,...reviewRefs]).size===refs.length+reviewRefs.length&&
    sourceCurrent(nt)&&sourceCurrent(hv)&&refCurrent(w.nutrition,nt)&&refCurrent(w.harvest,hv)&&
    exactKeys(nt.devices,['stage','sample','access','weather'])&&nt.devices.stage===rev.n_top_stage_id&&nt.devices.sample===rev.n_top_sample_id&&nt.devices.access===rev.n_top_access_id&&nt.devices.weather===rev.n_top_weather_id&&
    typeof hv.devices==='object'&&hv.devices.kernel===rev.harvest_kernel_id&&hv.devices.phenology===rev.harvest_phenology_id&&hv.devices.access===rev.harvest_access_id&&hv.devices.weather===rev.harvest_weather_id&&hv.devices.equipment===rev.harvest_equipment_id&&
    exactKeys(schedule,['pause_after_day_offset','resume_at_ms'])&&Number.isSafeInteger(schedule.pause_after_day_offset)&&schedule.pause_after_day_offset>=1&&schedule.pause_after_day_offset<src.calendar.daily_extrema?.length&&Number.isSafeInteger(schedule.resume_at_ms)&&schedule.resume_at_ms>Math.max(nt.approved_at_ms,hv.approved_at_ms)&&schedule.resume_at_ms<expiry&&
    exactKeys(delivery,['approval_ref','source_ref','delivery_kg','modeled_day_offset','delay_ms'])&&typeof delivery.source_ref==='string'&&Number.isFinite(delivery.delivery_kg)&&delivery.delivery_kg>0&&Number.isSafeInteger(delivery.modeled_day_offset)&&delivery.modeled_day_offset>0&&Number.isSafeInteger(delivery.delay_ms)&&delivery.delay_ms>=0,
    'ISOLATED_SEASON_REVIEW_REFERENCE_ADMISSION_REQUIRED');
   if(modeledNTop){
    const q=w.n_top_modeled_work,app=d.n_top_application;
    const keys=['schema','decision','status','approval_ref','engineering_source_ref','source_version','source_pdf_sha256','source_rights','source_approval_ref','science_approval_ref','nmin_semantics','real_method_qualification','max_quantity','max_cost','currency','approved_at_ms','valid_until_ms','test_only','production_hold','physical_execution','action_authority','scientific_qualification'];
    const independent=[w.n_top_work_approval_ref,q?.engineering_source_ref,app?.approval_ref];
    must(exactKeys(q,keys)&&refCurrent(q,nt)&&q.schema==='geox.local-owner-n-top-modeled-work.v1'&&q.decision==='AUTHORIZE_N_TOP_MODELED_WORK_ONLY'&&
     q.approval_ref===w.n_top_work_approval_ref&&q.science_approval_ref===w.nutrition.approval_ref&&
     [q.source_version,q.source_rights,q.nmin_semantics].every(v=>typeof v==='string'&&v.length>0&&v.length<=256)&&/^[a-f0-9]{64}$/.test(q.source_pdf_sha256)&&q.real_method_qualification===false&&
     independent.every(ownerId)&&new Set([...refs,...reviewRefs,...independent]).size===refs.length+reviewRefs.length+independent.length&&
     exactKeys(app,['approval_ref','throughput_kg_h','duration_ms'])&&Number.isFinite(app.throughput_kg_h)&&app.throughput_kg_h>0&&Number.isSafeInteger(app.duration_ms)&&app.duration_ms>0&&app.duration_ms<d.fertilizer?.max_age_ms&&
     Number.isSafeInteger(nt.phenotype_hold_ms)&&nt.phenotype_hold_ms>0&&nt.phenotype_hold_ms<=nt.dwell_ms,
     'ISOLATED_N_TOP_MODELED_WORK_INDEPENDENT_APPROVAL_REQUIRED');
   }
  }
 }else if(work){
 const w=a.modeled_work,keys=['purpose','max_model_water_m3','max_model_operations','source','science','devices',...(multi?['multi_cycle_approval_ref']:[]),...(preseason?['preseason_work_approval_ref','work_limits']:[])];
 must(w&&Object.keys(w).length===keys.length&&keys.every(k=>Object.hasOwn(w,k))&&(preseason?w.purpose===preseasonPurpose&&w.max_model_water_m3===0&&w.max_model_operations===0&&validPreseasonWorkLimits(w.work_limits):w.purpose==='LIMITED_SIMULATED_IRRIGATION_TEST_ONLY'&&Number.isFinite(w.max_model_water_m3)&&w.max_model_water_m3>0&&w.max_model_water_m3<=10000&&w.max_model_operations===(multi?2:1))&&[w.source,w.science,w.devices].every(v=>v&&typeof v==='object'&&!Array.isArray(v)),'ISOLATED_MODELED_WORK_ADMISSION_DENIED');
 const refs=[a.approval_ref,w.source.approval_ref,w.science.approval_ref,w.devices.approval_ref,w.devices.installation_approval_ref,w.devices.resource_approval_ref,...(preseason?[w.preseason_work_approval_ref]:[w.devices.work_approval_ref]),
  ...(multi?[w.multi_cycle_approval_ref,w.devices.efficiency_approval_ref]:[])];
 must(refs.every(x=>typeof x==='string'&&/^TEST_ONLY-[A-Za-z0-9_.:-]{1,100}$/.test(x))&&new Set(refs).size===refs.length&&
  w.science.source_approval_ref===w.source.approval_ref&&w.source.device_id===w.devices.soil_probe_id&&w.source.mode==='TEST_ONLY'&&w.source.source_lane==='SIMULATED_DEV_ONLY'&&w.source.production_hold===true&&w.source.physical_execution===false&&
  w.science.test_only===true&&w.science.production_hold===true&&w.science.physical_execution===false&&w.science.action_authority===false&&w.science.scientific_qualification==='NOT_ESTABLISHED'&&
  !Object.hasOwn(w.source,'scope')&&!Object.hasOwn(w.science,'scope')&&!Object.hasOwn(w.science,'actor_id')&&[w.source.valid_until_ms,w.science.valid_until_ms].every(v=>Number.isSafeInteger(v)&&v>now&&v<=expiry),
  'ISOLATED_MODELED_WORK_INDEPENDENT_APPROVALS_REQUIRED');
 }
 return {a,sha256:sha(bytes)};
}
async function openPGlite(pglitePath,privateTestPath){
 const actual=realpathSync(pglitePath),pkg=JSON.parse(readFileSync(resolve(dirname(actual),'../package.json'),'utf8'));
 must(pkg.name==='@electric-sql/pglite'&&pkg.version==='0.3.15'&&actual.endsWith('/dist/index.js'),'ISOLATED_PGLITE_ADAPTER_VERSION');
 const {PGlite}=await import(pathToFileURL(actual).href);
 return new PGlite(privateTestPath); // default remains fresh and disposable.
}
async function initializeDatabase(db){
 // Empty native minimum tables used by the existing product domain. No business
 // facts or plan, field or season are pre-created. Reuse owned table migrations.
 await db.exec(`CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL);
 CREATE TABLE public.twin_fact_visibility_epoch_v1(visibility_epoch_id text PRIMARY KEY,status text);
 INSERT INTO public.twin_fact_visibility_epoch_v1 VALUES('visibility-epoch-testing','ACTIVE');
 CREATE TABLE public.twin_fact_visibility_index_v1(fact_id text PRIMARY KEY,visibility_epoch_id text,visibility_anchor_xid8 xid8);
 CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,area_ha numeric,area_m2 numeric,geojson_json jsonb,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id));
 CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id,season_id));
 CREATE TABLE public.device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id));
 CREATE TABLE public.device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint);
 CREATE ROLE geox_runtime_v1; CREATE SCHEMA geox_manager_v1;`);
 for(const migration of ['2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql','product/2026_11_26_manager_persistence_v1.sql'])
  await db.exec(await readFile(new URL('../../../apps/server/db/migrations/'+migration,import.meta.url),'utf8'));
}
const typeOf=p=>p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':p.endsWith('.png')?'image/png':p.endsWith('.svg')?'image/svg+xml':p.endsWith('.woff2')?'font/woff2':'application/octet-stream';
const safeEqual=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
export async function startIsolatedManagerInfrastructureV1({admissionPath,pglitePath,root,registeredHarvestProvider,registeredReferenceProvider,registeredSowingProvider,registeredManualEffectProvider,registeredCapabilityProviders,registeredCommonDeviceProvider,registeredWorkspaceSources,registeredManualEffectRestartFixture=false,registeredNativeManualReference=false}){
 must(process.env.NODE_ENV!=='production','ISOLATED_PRODUCTION_DENIED');
 const initial=readIsolatedManagerAdmissionV1(admissionPath),a=initial.a;
 const readAdmission=()=>{try{const current=readIsolatedManagerAdmissionV1(admissionPath);return current.sha256===initial.sha256?current.a:null;}catch{return null;}};
 const assets=verifyManagerWebBuild(root,resolve(root,'apps/web/.local-manager-r2-decide/dist'),'r2-decide',{allowDirty:true});
 const observation=!!a.observation_reference,work=a.reference_only===false,preseason=work&&a.modeled_work.purpose===preseasonPurpose,season=work&&a.modeled_work.purpose===seasonPurpose,generic=work&&!!a.modeled_work.generic_model_approval_ref,harvest=work&&hasGenericHarvestPolicy(a.modeled_work),sowing=work&&hasGenericSowingPolicy(a.modeled_work);
 const nativeReference=registeredNativeManualReference===true;
 if(nativeReference)must(process.env.NODE_ENV==='test'&&process.env.GEOX_RUNTIME_ENV==='test'&&!work&&observation&&a.continuous_reference===true&&a.observation_reference.manual_sowing&&registeredManualEffectProvider&&!registeredManualEffectRestartFixture,'ISOLATED_NATIVE_MANUAL_REFERENCE_DENIED');
 const infrastructure=work||nativeReference?await (await import('./manager-local-isolated-i1-database.mjs')).openManagerLocalIsolatedI1DatabaseV1({connectionFile:pglitePath,root,referenceManual:nativeReference}):null;
 // Only the existing isolated test harness may request a persistent test
 // directory. It is private, bound to the exact same admission, and never
 // accepted from CLI JSON or a customer connection.
 let referenceTestPath,referenceTestReopen=false;
 if(registeredManualEffectRestartFixture){
  const dir=dirname(admissionPath),st=lstatSync(dir);
  must(process.env.NODE_ENV==='test'&&!work&&observation&&a.observation_reference.manual_sowing&&registeredManualEffectProvider&&st.isDirectory()&&!st.isSymbolicLink()&&(st.mode&0o077)===0&&realpathSync(dir)===dir,'ISOLATED_MANUAL_EFFECT_RESTART_FIXTURE_DENIED');
  referenceTestPath=join(dir,'manual-effect-test-db');
  try{const entry=lstatSync(referenceTestPath);must(entry.isDirectory()&&!entry.isSymbolicLink(),'ISOLATED_MANUAL_EFFECT_RESTART_FIXTURE_DENIED');referenceTestReopen=true;}catch(e){if(e.code!=='ENOENT')throw e;}
 }
 const db=infrastructure?null:await openPGlite(pglitePath,referenceTestPath);let app,autonomy,timer;try{
 if(db&&!referenceTestReopen)await initializeDatabase(db);
 let queue=Promise.resolve();
 const query=async(sql,args)=>{const r=await (infrastructure?.pool??db).query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};};
 const pool=infrastructure?.pool??{query,connect:async()=>{const before=queue;let release;queue=new Promise(ok=>release=ok);await before;return {query,release};}};
 // One isolated database belongs to one admitted workspace. This pin never
 // substitutes for live admission, login, operating consent or device grants.
 let subject=randomUUID();
 if(nativeReference){
  const id='isolated-native-manual-reference-workspace-v1',type='isolated_native_manual_reference_workspace_v1';
  const readPin=async()=> (await infrastructure.readerPool.query('SELECT source,record_json FROM public.facts WHERE fact_id=$1',[id])).rows[0];
  let pin=await readPin();
  if(!pin){
   const prior=await infrastructure.readerPool.query('SELECT 1 FROM public.field_index_v1 LIMIT 1');
   must(!prior.rows.length&&readAdmission(),'ISOLATED_NATIVE_REFERENCE_REQUIRES_EMPTY_WORKSPACE');
   await infrastructure.writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,clock_timestamp(),$2,$3::jsonb) ON CONFLICT DO NOTHING',[id,id,JSON.stringify({type,payload:{subject,admission:initial.sha256}})]);
   pin=await readPin();
  }
  const saved=pin?.record_json?.payload;
  must(readAdmission()&&pin?.source===id&&pin.record_json.type===type&&saved?.admission===initial.sha256&&
   typeof saved.subject==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(saved.subject),'ISOLATED_NATIVE_REFERENCE_WORKSPACE_MISMATCH');
  subject=saved.subject;
 }
 if(referenceTestPath){
  const id='isolated-reference-manual-restart-workspace-v1',type='isolated_reference_manual_restart_workspace_v1';
  if(!referenceTestReopen)await query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,clock_timestamp(),$2,$3::jsonb)',[id,id,JSON.stringify({type,payload:{subject,admission:initial.sha256}})]);
  const rows=(await query('SELECT source,record_json FROM public.facts WHERE fact_id=$1',[id])).rows,pin=rows[0],saved=pin?.record_json?.payload;
  must(rows.length===1&&readAdmission()&&pin.source===id&&pin.record_json.type===type&&saved?.admission===initial.sha256&&typeof saved.subject==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(saved.subject),'ISOLATED_REFERENCE_WORKSPACE_MISMATCH');
  subject=saved.subject;
 }
 if(sowing){
  const id='isolated-sowing-workspace-v1',type='isolated_sowing_workspace_v1';
  const readPin=async()=> (await infrastructure.readerPool.query('SELECT source,record_json FROM public.facts WHERE fact_id=$1',[id])).rows[0];
  let pin=await readPin();
  if(!pin){
   must(readAdmission()&&!(await infrastructure.readerPool.query('SELECT 1 FROM public.device_index_v1 LIMIT 1')).rows.length,'ISOLATED_UNPINNED_WORKSPACE');
   await infrastructure.writerPool.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,clock_timestamp(),$2,$3::jsonb) ON CONFLICT DO NOTHING',
    [id,id,JSON.stringify({type,payload:{subject,admission:initial.sha256}})]);
   pin=await readPin();
  }
  const saved=pin?.record_json?.payload;
  must(readAdmission()&&pin?.source===id&&pin.record_json.type===type&&saved?.admission===initial.sha256&&
   typeof saved.subject==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(saved.subject),'ISOLATED_WORKSPACE_MISMATCH');
  subject=saved.subject;
 }
 const owner={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,
  farm_name:a.farm_name,revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:a.approval_ref,expires_at:a.expires_at,
  field_grants:['READ_FIELD_GEOMETRY','UPDATE_FIELD','CREATE_PLANNED_SEASON','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS',...(work?['READ_FIELD_RESOURCES']:[]),...(observation?['READ_FIELD_WORK_RECORD','WRITE_FIELD_WORK_RECORD']:[])]};
 const profile=customerWorkspaceProfile(owner,subject),source={field_id:profile.field_id,provider:'OPEN_METEO_FREE_NONCOMMERCIAL',purpose:'PERSONAL_NONCOMMERCIAL_TEST_ONLY',
  boundary_mode:'CURRENT_SAVED_BOUNDARY',status:'ACTIVE',approval_ref:'TEST_ONLY-simulation-'+randomUUID(),valid_until:a.expires_at};
 if(!work&&a.simulated_weather)owner.r2_field_weather_source=source;
 const readPolicy=()=>readAdmission()?owner:{...owner,status:'REVOKED',create_status:'REVOKED',...(!work&&a.simulated_weather?{r2_field_weather_source:{...source,status:'REVOKED'}}:{})};
 // Optional trusted TEST_ONLY fixture assembly after the actual isolated
 // principal/profile exists, before the single native device installation.
 // It binds independently predeclared source models to the new exact owner
 // scope; no browser route, credential, plan, authority or default provider.
 if(registeredWorkspaceSources!==undefined){
  const w=registeredWorkspaceSources,admitted=readAdmission();
  must(sowing&&hasLocalGenericSowingCombinationV1(admitted?.modeled_work)&&!registeredSowingProvider&&!registeredCapabilityProviders&&!registeredCommonDeviceProvider&&!registeredReferenceProvider&&!registeredHarvestProvider&&w?.mode==='TEST_ONLY'&&w.isolated_database===true&&w.external_sources_disabled===true&&w.production_hold===true&&w.physical_execution===false&&typeof w.prepare==='function','LOCAL_TRUSTED_WORKSPACE_SOURCE_ASSEMBLY_REQUIRED');
  const result=await w.prepare({profile:structuredClone(profile),owner:structuredClone(owner),readAdmission,readPolicy});
  must(result&&Object.keys(result).sort().join(',')==='registeredCapabilityProviders,registeredCommonDeviceProvider,registeredSowingProvider'&&result.registeredSowingProvider&&result.registeredCapabilityProviders&&result.registeredCommonDeviceProvider&&readAdmission()!==null&&readPolicy().status==='ACTIVE','LOCAL_TRUSTED_WORKSPACE_SOURCE_ASSEMBLY_NOT_CURRENT');
  ({registeredSowingProvider,registeredCapabilityProviders,registeredCommonDeviceProvider}=result);
  console.log('TEST_ONLY_COMMON_HOST_STARTUP_STAGE',JSON.stringify({stage:'INDEPENDENT_WORKSPACE_SOURCE_BINDING_COMPLETE',at_ms:Date.now()}));
 }
 autonomy=season?await (await import('./manager-local-isolated-season-work.mjs')).prepareManagerLocalIsolatedSeasonWorkV1({infrastructure,profile,readPolicy,readAdmission}):preseason?await (await import('./manager-local-isolated-preseason-work.mjs')).prepareManagerLocalIsolatedPreseasonWorkV1({infrastructure,profile,readPolicy,readAdmission}):
  sowing?await (await import('./manager-local-isolated-sowing-work.mjs')).prepareManagerLocalIsolatedSowingWorkV1({infrastructure,profile,readPolicy,readAdmission,registeredSowingProvider,registeredCapabilityProviders,registeredCommonDeviceProvider}):
  work?await (await import('./manager-local-isolated-modeled-work.mjs')).prepareManagerLocalIsolatedModeledWorkV1({infrastructure,profile,readPolicy,readAdmission,generic,harvest,registeredHarvestProvider}):prepareManagerLocalIsolatedAutonomyV1({pool,...(nativeReference?{sourcePool:infrastructure.writerPool}:{}),profile,readPolicy,readAdmission,weatherSource:a.simulated_weather?source:undefined,registeredReferenceProvider,registeredManualEffectProvider});
 if(registeredWorkspaceSources)console.log('TEST_ONLY_COMMON_HOST_STARTUP_STAGE',JSON.stringify({stage:'NATIVE_INSTALLATION_AND_RUNTIME_PREPARED',at_ms:Date.now()}));
 const trial=composeLocalCustomerAutonomousTrialV1({customer:profile,pool,readPolicy,autonomousProductTrial:autonomy.composition,referenceRuntime:autonomy.referenceRuntime,genericModelRuntime:autonomy.genericModelRuntime});
 let manualReader=null;
 if(nativeReference)trial.bindIsolatedManualAssignmentReader=reader=>{must(!manualReader&&typeof reader==='function','ISOLATED_NATIVE_REFERENCE_READER_BINDING');manualReader=reader;};
 const grants=customerWorkspaceDirectory(readPolicy,profile,async f=>(await query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4',[profile.scope.tenant_id,profile.scope.project_id,profile.scope.group_id,f])).rows.length===1);
 const sessions=new Map(),loginTicket=randomBytes(32).toString('hex');
 const session=req=>{const token=req.headers.cookie?.split('; ').find(x=>x.startsWith('geox_isolated_session='))?.slice('geox_isolated_session='.length);return token&&readAdmission()?sessions.get(token):null;};
 const identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token,tenant){const current=sessions.get(token);must(current&&readAdmission()&&JSON.stringify(tenant)===JSON.stringify(profile.tenantRef),'ISOLATED_MANAGER_IDENTITY_DENIED');return token;},
  authorize(token){must(sessions.has(token)&&readAdmission(),'ISOLATED_MANAGER_IDENTITY_DENIED');return {issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef,membership_status:'ACTIVE',
   mapping_version:'fdw-local-mapping-v1',credential_ref:hash(token),valid_until:owner.expires_at};},authorizeResource(){return {};},invalidate(){}};
 app=Fastify({logger:false,bodyLimit:100000,exposeHeadRoutes:false});
 let address;
 app.addHook('onRequest',async(req,reply)=>{
  if(req.headers.host!==new URL(address).host)return reply.code(403).send({ok:false,error:'LOCAL_HOST_REQUIRED'});
  reply.header('cache-control','no-store').header('referrer-policy','no-referrer').header('x-content-type-options','nosniff')
   .header('content-security-policy',"default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'");
  if(!req.raw.url.startsWith('/api/v1/'))return;
  const deny=localCustomerRouteDenialV1({method:req.method,path:req.raw.url,customer:profile,readPolicy,trial,additionalAllowed:work?autonomy.additionalAllowed:undefined});
  if(deny)return reply.code(403).send({ok:false,error:deny});
  const s=session(req);if(!s)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  if(req.method!=='GET'&&(!safeEqual(req.headers['x-fdw-csrf'],s.csrf)||req.headers.origin&&req.headers.origin!==address))return reply.code(403).send({ok:false,error:'ISOLATED_CSRF_DENIED'});
  req.headers.authorization='Bearer '+s.token;
 });
 // Redacted local process diagnostic: no user, URL, credentials or body. Only this
 // isolated host emits a mutation receipt; the production host stays unchanged.
 app.addHook('onResponse',async(req,reply)=>{if(req.method!=='GET'&&req.raw.url?.startsWith('/api/v1/'))console.log(JSON.stringify({event:'ISOLATED_API_MUTATION_RESPONSE',at_ms:Date.now(),method:req.method,status:reply.statusCode}));});
 app.addHook('preHandler',async(req,reply)=>{if(req.method==='POST'&&req.raw.url==='/api/v1/manager/fields'&&!localCustomerCreateAllowedV1(req.body,profile))return reply.code(403).send({ok:false,error:'E2E01_CREATE_TARGET_DENIED'});});
 app.get('/api/session',(req,reply)=>{const s=session(req);return s?{authenticated:true,csrf:s.csrf,expiresAt:a.expires_at}:reply.code(401).send({authenticated:false});});
 app.get('/auth/login',(req,reply)=>{if(!readAdmission()||!safeEqual(req.query?.ticket,loginTicket))return reply.code(403).type('text/plain').send('请使用本次本机私有 LOGIN_URL；未授权或过期不可登录。');
  const token=randomBytes(32).toString('hex'),csrf=randomBytes(32).toString('hex');if(sessions.size>=16)sessions.clear();sessions.set(token,{token,csrf});return reply.header('set-cookie','geox_isolated_session='+token+'; Path=/; HttpOnly; SameSite=Strict').redirect('/manager/decisions');});
 app.post('/auth/logout',(req,reply)=>{const s=session(req);if(s&&!safeEqual(req.headers['x-fdw-csrf'],s.csrf))return reply.code(403).send({ok:false});if(s)sessions.delete(s.token);return reply.header('set-cookie','geox_isolated_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict').send({ok:true});});
 for(const route of ['/manager','/manager/decisions'])app.get(route,async(_req,reply)=>reply.type('text/html').send((await readFile(assets.index,'utf8')).replace('<div id="root">','<p style="padding:12px">独立 TEST_ONLY 模拟环境：不是真实来源或真实作业。'+(season?'有限隔离模拟生产季；模拟农时不是真实时间，基肥、播种与灌溉仅在已有授权及证据成立时自动模拟；未经核实不得作业。':preseason?'有限隔离播前参考及模型播种、基肥；需独立科学与资源许可，未经核实不得模拟工作。':work?'有限模拟作业，需独立科学与资源许可；缺项自动等待。':'公共天气样例，仅资料复查，零作业额度。')+'此工作区不访问原机业务资料。</p><div id="root">')));
 for(const [route,file] of assets.assets)app.get(route,async(_req,reply)=>reply.type(typeOf(file)).send(await readFile(file)));
 registerManagerLocalCustomerHostV1(app,pool,{customer:profile,readPolicy,subject,identity,grants,autonomousProductTrial:trial,productPorts:work||observation?{...(work&&!preseason&&!season&&!sowing?{r2ActiveSeasonIntakeAllowed:g=>customerActiveSeasonIntakeCurrent(readPolicy(),profile,g)}:{}),...autonomy.productPorts}:undefined});
 must(readAdmission(),'ISOLATED_ADMISSION_REVOKED');
 // Test runner may use an OS-assigned loopback port for an independently isolated browser run.
 // The normal isolated entry and all non-test execution keep the original port.
 const isolatedListenPort=process.env.NODE_ENV==='test'&&process.env.GEOX_TEST_ISOLATED_MANAGER_EPHEMERAL_PORT==='1'?0:14279;
 if(registeredWorkspaceSources)console.log('TEST_ONLY_COMMON_HOST_STARTUP_STAGE',JSON.stringify({stage:'ORIGINAL_MANAGER_ROUTES_REGISTERED',at_ms:Date.now()}));
 address=await app.listen({host:'127.0.0.1',port:isolatedListenPort});
 autonomy.start();
 let stopped=false;
 const shutdown=async()=>{if(stopped)return;stopped=true;clearInterval(timer);sessions.clear();await autonomy.close();await app.close();if(db)await db.close();else await infrastructure.close();for(const sig of ['SIGINT','SIGTERM'])process.removeListener(sig,onSignal);console.log('ISOLATED_MANAGER_STOPPED');};
 const onSignal=()=>void shutdown();
 timer=setInterval(()=>{if(!readAdmission())void shutdown();},1000);
 for(const sig of ['SIGINT','SIGTERM'])process.once(sig,onSignal);
 console.log('PASS_ISOLATED_MANAGER_NORMAL_STARTUP / TEST_ONLY / PRODUCTION_HOLD / '+(season?'LIMITED_SEASON_MODELED_WORK':preseason?'LIMITED_PRESEASON_MODELED_WORK':work?'LIMITED_MODELED_WORK':'REFERENCE_ONLY')+' / NO_EXTERNAL_SOURCE');
 console.log('LOGIN_URL='+address+'/auth/login?ticket='+loginTicket);
 return Object.freeze({stop:shutdown,...(nativeReference?{manualAssignmentPort:Object.freeze({mode:"TEST_ONLY",isolated_database:true,external_sources_disabled:true,production_hold:true,physical_execution:false,isolated_action_principal:"geox_runtime_v1",readCurrent:workId=>manualReader?.(workId)??Promise.resolve(null)})}:{})});
 }catch(error){clearInterval(timer);await autonomy?.close();await app?.close().catch(()=>{});if(db)await db.close().catch(()=>{});else await infrastructure.close().catch(()=>{});throw error;}
}
