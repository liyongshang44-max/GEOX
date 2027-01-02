// Dedicated disposable process fixture. The first child starts the actual
// product trial once. After SIGKILL the successor uses ONLY boot recovery,
// the same consent, original Program, and separately signed service identity.
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {registerManagerAutonomousProductTrialV1} from '../src/routes/manager_autonomous_product_trial_v1.ts';
import {readFile,writeFile,rename} from 'node:fs/promises';
import {nativeScienceJourneyFixture} from './manager_native_science_journey_fixture.mjs';
import {createManagerSimulatedDeviceResourceReaderV1} from '../src/services/manager_simulated_device_resource_reader_v1.ts';
import {builtinCropSkillV1} from '../../../packages/crop-skills/src/index.ts';
import {join} from 'node:path';
import {customerWorkspaceProfile} from '../../../scripts/product/e2e01/contract.mjs';
import {createNativeAutonomousReaderFixture} from './manager_autonomous_native_authority_fixture.mjs';
import {createManagerAutonomousProductTrialV1} from '../src/services/manager_autonomous_product_trial_v1.ts';
import {ingestTelemetryV1} from '../src/services/telemetry_ingest_service_v1.ts';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {composeLocalCustomerAutonomousTrialV1} from '../../../scripts/product/e2e01/manager-local-customer-host.mjs';
import {prepareManagerLocalIsolatedAutonomyV1} from '../../../scripts/product/e2e01/manager-local-isolated-autonomy.mjs';
import {d40ManualSowingOwnerAdmission} from './manager_local_manual_sowing_admission_fixture.mjs';
const [root,phase]=process.argv.slice(2);assert(['first','resume'].includes(phase));const input=JSON.parse(await readFile(join(root,'input.json'),'utf8'));assert(input.test_only&&input.production_hold);const active=input.active_irrigation===true,reference=input.reference_only===true;assert(!active||!reference);const manualEmpty=input.manual_request_empty===true;assert(!manualEmpty||reference);
const {PGlite}=await import(process.env.GEOX_TEST_SOWING_PGLITE_MODULE),db=new PGlite(join(root,'db'));
const query=async(sql,args)=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};};let queue=Promise.resolve();const pool={query,connect:async()=>{const prior=queue;let release;queue=new Promise(ok=>release=ok);await prior;return {query,release};}};
const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',expires=new Date(input.until+60000).toISOString(),owner={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'TEST_ONLY product restart',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'TEST_ONLY-restart-owner',expires_at:expires,field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS']};
const manualOwned=manualEmpty?d40ManualSowingOwnerAdmission({now:input.created,lead_ms:90000,window_ms:70000,duration_ms:30000,missing_source:true,missing_resources:true}):null;
if(manualOwned){owner.approval_ref=manualOwned.approval_ref;owner.field_grants.push('READ_FIELD_WORK_RECORD','WRITE_FIELD_WORK_RECORD');}
const profile=customerWorkspaceProfile(owner,subject),A=profile.field_id,scope={...profile.scope,field_id:A,season_id:'TEST_ONLY-season',program_id:'TEST_ONLY-program'},program_fact_id='TEST_ONLY-program-fact',exact={...scope,program_fact_id},actor='fdw_'+subject,device=active?'TEST_ONLY-rootzone-scenario-probe':'TEST_ONLY-restart-soil-probe',tank='TEST_ONLY-water-reservoir',station='TEST_ONLY-weather-station';
const p={fact_id:program_fact_id,occurred_at:new Date(input.created).toISOString(),source:'manager/field-program/v1',payload:{...scope,crop_code:'CORN',status:'DRAFT',name:'TEST_ONLY restart',created_ts:input.created,updated_ts:input.created,goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},targets:{yield_kg_per_ha:10000,seasonal_irrigation_mm:null,planned_area_ha:10,yield_target_basis:{product_type:'GRAIN_MAIZE',moisture_pct:null,semantics:'MANAGER_DECLARED_PRODUCTION_TARGET'}},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null}};
if(active){const sowDate=new Date(input.created-80*86400000).toISOString().slice(0,10);Object.assign(p.payload,{manager_reported_sowing:{earliest_date:sowDate,latest_date:sowDate},crop_skill_snapshot:builtinCropSkillV1('CORN'),variety_code:'TEST_ONLY-virtual-maize-cultivar'});p.payload.targets.planned_area_ha=20;p.payload.constraints.max_irrigation_mm_per_day=85;}
if(phase==='first'){
 await db.exec(`CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL); CREATE TABLE public.twin_fact_visibility_epoch_v1(visibility_epoch_id text PRIMARY KEY,status text); INSERT INTO public.twin_fact_visibility_epoch_v1 VALUES('visibility-epoch-testing','ACTIVE'); CREATE TABLE public.twin_fact_visibility_index_v1(fact_id text PRIMARY KEY,visibility_epoch_id text,visibility_anchor_xid8 xid8); CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,area_ha numeric,area_m2 numeric,geojson_json jsonb,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id)); CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id)); CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id,season_id));`);
 await query('INSERT INTO public.field_index_v1(tenant_id,project_id,group_id,field_id,area_ha,area_m2,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,$4,10,100000,\'ACTIVE\',$5,$5)',[scope.tenant_id,scope.project_id,scope.group_id,A,input.created]);
 await query("INSERT INTO public.field_season_index_v1(tenant_id,field_id,season_id,crop,start_date,end_date,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,'CORN','2025-01-01','2035-12-31','PLANNED',$4,$4)",[scope.tenant_id,A,scope.season_id,input.created]);
 await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[p.fact_id,p.occurred_at,p.source,JSON.stringify({type:'field_program_v1',payload:p.payload})]);
 if(active||reference){const polygon={type:'Polygon',coordinates:[[[5.2,52.1],[5.208,52.1],[5.208,52.104],[5.2,52.104],[5.2,52.1]]]};await query('INSERT INTO public.field_polygon_v1 VALUES($1,$2,$3::jsonb,$4)',[scope.tenant_id,A,JSON.stringify(polygon),input.created]);await query('UPDATE public.field_index_v1 SET area_ha=20,area_m2=200000,geojson_json=$1::jsonb WHERE tenant_id=$2 AND field_id=$3',[JSON.stringify(polygon),scope.tenant_id,A]);}
 await db.exec(await readFile(new URL('../db/migrations/2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql',import.meta.url),'utf8'));
 await db.exec('CREATE TABLE IF NOT EXISTS device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id)); CREATE TABLE IF NOT EXISTS device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint)');
 for(const d of reference?[]:active?[device,tank,station]:[device])await query('INSERT INTO public.device_binding_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,d,A,input.created]);
}
const manager={...profile.scope,field_id:A,actor_id:actor,action:'WRITE_FIELD_PROGRAM',credential_ref:'TEST_ONLY-manager-credential',mapping_version:'fdw-local-mapping-v1'},readManager={...manager,action:'READ_FIELD_PROGRAM'};
let emitted=null,service=null,hostError=null,preparations=0,activeEffects=[],activeOutcomes=[];
const prepare=async(consent,isCurrent,retained)=>{
 preparations++;if(phase==='resume'){assert(retained&&retained.approval_ref===consent.approval_ref);assert.equal(retained.model_pending,false);}
 if(active)return prepareActive(consent,isCurrent,retained);
 const delegation={scope,approval_ref:consent.approval_ref,principal_kind:'SERVICE',service_id:'TEST_ONLY-restart-scheduler',delegated_actor_id:actor,owner_subject:subject,mapping_version:'fdw-local-mapping-v1',test_only:true,production_hold:true,status:'ACTIVE',valid_until_ms:consent.valid_until_ms,actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS']};
 service=createNativeAutonomousReaderFixture({pool,scope,programFactId:program_fact_id,delegation,readOwner:()=>({...owner,autonomous_service_grant:{...delegation,status:isCurrent()?'ACTIVE':'REVOKED'}}),sources:{async select(){return null;},retained(){return [];}},profile});
 const ts=Date.now(),ctx={source:'TEST_ONLY-product-restart-device',...profile.scope,field_id:A,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'};
 const r=await ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id:device,metric:'soil_moisture',value:phase==='first'?25:24,unit:'%VWC',ts_ms:ts},ctx);emitted=r.observation.fact_id;
 return {reader:service.readerConfig,close:()=>service.close(),ports:{clock:Date.now,virtual:{clock:Date.now,grantCurrent:async()=>false},async resolveVirtualInputs(){return null;},async applyModeledReceipt(){throw Error('NO_MODEL_ACTION_ADMITTED');},subscribe(fn){fn(emitted);return ()=>{};},onOutcome(){},onError(e){hostError=e;console.error('PRODUCT_RESTART_HOST_ERROR',e.message);}}};
};
const readState=async(name)=>JSON.parse(await readFile(join(root,name),'utf8'));
const saveState=async(name,x)=>{const f=join(root,name);await writeFile(f+'.tmp',JSON.stringify(x));await rename(f+'.tmp',f);};
const prepareActive=async(consent,current,retained)=>{
 const old=phase==='resume'?await readState('active-sources.json'):null;
 const native=nativeScienceJourneyFixture({A,profile,subject,expires,query,restoredTestState:old?.native});
 let last=old?.last??0,sequence=old?.sequence??0,scienceRef=old?.scienceRef??null,latest=old?.latest??null,soilPct=old?.soilPct??23,water=old?.water??7000,notify=null,timers=[],closed=false;
 if(phase==='resume'){assert(retained?.receipt&&retained.receipts.length===1&&!retained.model_pending);assert.equal(retained.checkpoint.source_event_ref,latest);}
 const delegation={scope,approval_ref:consent.approval_ref,principal_kind:'SERVICE',service_id:'TEST_ONLY-restart-scheduler',delegated_actor_id:actor,owner_subject:subject,mapping_version:'fdw-local-mapping-v1',test_only:true,production_hold:true,valid_until_ms:consent.valid_until_ms,actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY']};
 service=createNativeAutonomousReaderFixture({pool,scope,programFactId:program_fact_id,delegation,readOwner:()=>({...owner,autonomous_service_grant:{...delegation,status:current()?'ACTIVE':'REVOKED'}}),sources:native.sources,profile});
 const ctx={source:'TEST_ONLY-product-restart-device',...profile.scope,field_id:A,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'};
 const stamp=()=>last=Math.max(Date.now(),last+1),emit=(device_id,metric,value,unit,ts_ms=stamp())=>ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id,metric,value,unit,ts_ms},ctx);
 const save=()=>saveState('active-sources.json',{native:native.exportTestState(),last,sequence,scienceRef,latest,soilPct,water});
 const resource=async v=>{water=v;const t=stamp();await emit(tank,'tank_volume',water,'m3',t);await emit(tank,'pump_flow',750,'m3/h',t);await emit(tank,'pump_ready',1,'bool',t);await save();};
 const observe=async(pct,effect=null)=>{const t=stamp();soilPct=pct;await emit(station,'air_temperature',24,'celsius',t);const rr=await emit(device,'soil_moisture',pct,'%VWC',t);if(effect)try{await emit(device,'irrigation_effect_receipt',effect,'id',t);}catch(e){if(e.message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')throw e;}latest=rr.observation.fact_id;emitted=latest;await save();return latest;};
 if(phase==='first'){await resource(7000);await observe(23);}else{assert(latest&&scienceRef===latest);emitted=latest;}
 const now=Date.now(),bindings=[{scope,program_fact_id,candidate_id:'IRRIGATION_REVIEW',resource_ref:'TEST_ONLY-virtual-reservoir',device_id:tank,source:ctx.source,max_age_ms:86400000,windows:[{start_ms:now-1000,end_ms:now+86400000}],duration_ms:30000,quantity:{metric:'tank_volume',unit:'m3',quantity_unit:'M3_GROSS'},flow:{metric:'pump_flow',unit:'m3/h'},capability:{metric:'pump_ready',unit:'bool',ready_value:1}}];
 const readResources=async request=>{const c=await pool.connect();try{return await createManagerSimulatedDeviceResourceReaderV1({db:c,bindings})(request);}finally{c.release();}};
 const g={scope,approval_ref:consent.approval_ref,grant_ref:'TEST_ONLY-virtual-product-restart-water-policy',valid_until_ms:consent.valid_until_ms,modeled_window_duration_ms:12*3600000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',physical_execution:false,production_hold:true,allowed_gross_depth_mm:30,area_m2:200000,efficiency:.8,water_price_currency:'EUR',water_price_per_m3:.23,resource_ref:'TEST_ONLY-virtual-reservoir',price_ref:'virtual-price',binding_ref:'virtual-pump-binding',device_id:tank,valve_id:'virtual-valve'};
 const later=(fn,ms)=>timers.push(setTimeout(async()=>{if(!closed&&current())try{await fn();}catch(e){hostError=e;}},ms));
 const planning={mode:'TEST_ONLY',readSimulatedResources:readResources};
 return {reader:{...service.readerConfig,planning},async refreshRawScience(){if(scienceRef===latest)return;const r=(await query('SELECT record_json FROM public.facts WHERE fact_id=$1',[latest])).rows[0];assert(r);const evidence=await native.activateRaw(p,++sequence,{fact_id:latest,ts_ms:r.record_json.payload.observed_at_ts_ms});assert(evidence.raw_observation_ref.ref==='test:'+latest);scienceRef=latest;await save();},close:async()=>{closed=true;timers.forEach(clearTimeout);await service.close();},ports:{clock:Date.now,virtual:{clock:Date.now,grantCurrent:async grant=>current()&&grant.grant_ref===g.grant_ref&&await service.grantCurrent()},
  async resolveVirtualInputs(decision){if(decision.source_event_ref!==latest||scienceRef!==latest)return null;const fresh=await service.readSnapshot(),m=fresh.production_plan.sources.current_science_preview.irrigation_method_comparison,selected=m?.options.find(x=>x.facility_ref==='test-facility'&&x.efficiency===.8);if(!selected||!Number.isFinite(m.plan_daily_limit_mm))return null;const r=(await readResources({scope,program_fact_id,candidate_ids:['IRRIGATION_REVIEW']}))?.rows[0];if(!r)return null;return {bound:{program_fact_id,candidate_id:'IRRIGATION_REVIEW',action_authority:false,test_only:true,gross_upper_bound_mm:selected.gross_upper_bound_mm,plan_daily_limit_mm:m.plan_daily_limit_mm,facility_ref:selected.facility_ref},grant:{...g,flow_lpm:r.simulated_flow_m3_h*1000/60,available_water_m3:r.available_quantity}};},
  async applyModeledReceipt(receipt){if(phase==='first')return null;const prior=(await query("SELECT record_json FROM public.facts WHERE source=$1 AND record_json->>'type'='raw_telemetry_v1' AND record_json#>>'{payload,metric}'='irrigation_effect_receipt' AND record_json#>>'{payload,value}'=$2",[ctx.source,receipt.receipt_id])).rows;if(prior.length){assert.equal(prior.length,1);const t=prior[0].record_json.payload.ts_ms,obs=(await query("SELECT fact_id FROM public.facts WHERE record_json->>'type'='device_observation_v1' AND record_json#>>'{entity,device_id}'=$1 AND record_json#>>'{payload,metric}'='soil_moisture' AND (record_json#>>'{payload,observed_at_ts_ms}')::bigint=$2",[device,t])).rows;assert.equal(obs.length,1);return obs[0].fact_id;}
   const value=Math.min(30,soilPct+receipt.simulation.effective_target_l/g.area_m2/10);await resource(water-receipt.cost.modeled_water_m3);const ref=await observe(value,receipt.receipt_id);activeEffects.push({receipt_id:receipt.receipt_id,ref,value,water_m3:receipt.cost.modeled_water_m3});
   if(activeEffects.length===1)later(async()=>{await resource(7000);notify?.(await observe(23));},2000);return ref;},
  subscribe(fn){notify=fn;fn(latest);return ()=>{notify=null;timers.forEach(clearTimeout);};},onOutcome(o){activeOutcomes.push({status:o.status,reason:o.reason??null,receipt_id:o.receipt?.receipt_id??null});},onError(e){hostError=e;console.error('PRODUCT_ACTIVE_RESTART_HOST_ERROR',e.message);}
 }};
};
// Use the actual common customer runtime and independent weather adapter in
// the no-device lane, with no device registration, action, extra START or
// test-script scheduling of an agricultural task.
let referenceRuntime=null,admitted=true;
if(reference){
 const weather={field_id:A,provider:'OPEN_METEO_FREE_NONCOMMERCIAL',purpose:'PERSONAL_NONCOMMERCIAL_TEST_ONLY',boundary_mode:'CURRENT_SAVED_BOUNDARY',status:'ACTIVE',approval_ref:'TEST_ONLY-restart-weather',valid_until:new Date(input.until).toISOString()};
 owner.r2_field_weather_source=weather;
 const readAdmission=()=>admitted?(manualOwned?{...manualOwned,simulated_weather:true}:{approval_ref:owner.approval_ref,expires_at:new Date(input.until).toISOString(),reference_only:true,continuous_reference:true,simulated_weather:true,max_runtime_ms:180000}):null;
 const readPolicy=()=>admitted?owner:{...owner,status:'REVOKED'};
 referenceRuntime=prepareManagerLocalIsolatedAutonomyV1({pool,profile,readPolicy,readAdmission,weatherSource:weather});
}
const composition=reference?composeLocalCustomerAutonomousTrialV1({customer:profile,pool,readPolicy:()=>admitted?owner:{...owner,status:'REVOKED'},referenceRuntime:referenceRuntime.referenceRuntime}):{mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,resolve(s,a){if(digest(s)!==digest(exact)||a!==actor||Date.now()>=input.until)return null;return {scope:exact,actor_id:actor,owner_ref:'TEST_ONLY-restart-owner',valid_until_ms:input.until,max_runtime_ms:180000,interval_ms:1000,max_model_water_m3:active?12000:1,max_model_operations:active?2:1,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false};},prepare:(c,current)=>prepare(c,current,null),recovery:{list:()=>[{scope:exact,actor_id:actor}],prepare}};
const app=Fastify(),credential='TEST_ONLY-restart-manager-token';
const managerAuth={async authorize(token,field,action){assert.equal(token,credential);assert.equal(field,A);assert(['READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM'].includes(action));return {...manager,action};},assertCurrent(g,field,action){assert.equal(g.actor_id,actor);assert.equal(g.credential_ref,manager.credential_ref);assert.equal(field,A);assert.equal(g.action,action);assert.equal(owner.status,'ACTIVE');}};
registerManagerAutonomousProductTrialV1(app,pool,managerAuth,composition);const route='/api/v1/manager/fields/'+A+'/programs/'+p.payload.program_id+'/autonomous-trial';
const read=async()=>{const r=await app.inject({method:'GET',url:route,headers:{authorization:'Bearer '+credential}});assert.equal(r.statusCode,200,r.body);return r.json().item;};
if(reference&&phase==='resume'&&composition.recovery){
 assert.deepEqual(await composition.recovery.list(),[{scope:exact,actor_id:actor}]);admitted=false;assert.deepEqual(await composition.recovery.list(),[]);admitted=true;
 if(manualEmpty){
  // A retained unknown prior work note, including one without a valid
  // payload, is a conservative reconciliation blocker. Never create a
  // fake successful request or allow recovery of it.
  const note={type:'field_program_note_v1',payload:{...scope,author_id:actor}};
  await query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',['TEST_ONLY-unreconciled-note',new Date().toISOString(),'manager/field-program/production-measure/v1',JSON.stringify(note)]);
  assert.deepEqual(await composition.recovery.list(),[]);
  await query('DELETE FROM public.facts WHERE fact_id=$1',['TEST_ONLY-unreconciled-note']);
  await query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',['TEST_ONLY-unreconciled-soil-note',new Date().toISOString(),'manager/field-program/soil-work/v1',JSON.stringify(note)]);
  assert.deepEqual(await composition.recovery.list(),[]);
  await query('DELETE FROM public.facts WHERE fact_id=$1',['TEST_ONLY-unreconciled-soil-note']);
  await query('INSERT INTO public.facts VALUES($1,$2,$3,$4::jsonb)',['TEST_ONLY-foreign-note',new Date().toISOString(),'manager/field-program/production-measure/v1',JSON.stringify({...note,payload:{...note.payload,field_id:'TEST_ONLY-other-field'}})]);
  assert.deepEqual(await composition.recovery.list(),[{scope:exact,actor_id:actor}]);
  await query('DELETE FROM public.facts WHERE fact_id=$1',['TEST_ONLY-foreign-note']);
  console.log('PASS_MANUAL_RECOVERY_PRIOR_NOTE_RECONCILIATION_BLOCK_TWO_LANES_FOREIGN_FIELD_UNAFFECTED');
 }
}
referenceRuntime?.start();
await app.ready(); // boot hook starts recovery without a browser or POST

const wait=async fn=>{const end=Date.now()+80000;while(Date.now()<end){if(hostError)throw hostError;const r=await fn();if(r)return r;await new Promise(r=>setTimeout(r,250));}throw Error('PRODUCT_RESTART_TIMEOUT '+JSON.stringify({phase,active,emitted,activeEffects,activeOutcomes,checkpoint:await model(),receipts:await receipts(),lifecycle:await read()}));};
const receipts=async()=>(await query("SELECT record_json#>'{payload,body,event,receipt}' AS receipt FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,kind}'='RECEIPT' ORDER BY occurred_at,fact_id")).rows.map(x=>x.receipt);
const model=async()=>{const r=(await query("SELECT record_json#>'{payload,body,event,checkpoint}' AS checkpoint FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,kind}'='CHECKPOINT' ORDER BY (record_json#>>'{payload,body,event,revision}')::int DESC LIMIT 1")).rows[0];return r?.checkpoint??null;};
try{
 if(phase==='first'){
  const started=await app.inject({method:'POST',url:route,headers:{authorization:'Bearer '+credential},payload:{action:'START',program_fact_id,confirm_simulation:true}});assert.equal(started.statusCode,200,started.body);
  const cp=await wait(async()=>{const x=await model();return reference?x?.environment_reference?.status==='RETAINED_WEATHER_REFERENCE'&&x.state==='WAIT'?x:null:x?.source_event_ref===emitted&&(active?x.state==='REVIEW_REQUIRED'&&(await receipts()).length===1:x.state==='WAIT')?x:null;});
  const accepted=await read();assert.equal(accepted.state,'RUNNING');if(manualEmpty){assert.equal(accepted.manual_work_request,true);assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE source IN ('manager/field-program/production-measure/v1','manager/field-program/soil-work/v1')")).rows[0].n,0);}await writeFile(join(root,'first.json'),JSON.stringify({pid:process.pid,approval_ref:cp.approval_ref,revision:cp.revision,source:emitted,first_weather_result_sha256:reference?cp.environment_reference.trace.result_sha256:null,consent_until:accepted.valid_until_ms,preparations,first_receipt:active?(await receipts())[0].receipt_id:null,test_only:true}));
  await new Promise(()=>{});throw Error('EXPECTED_SIGKILL');
 }
 const first=JSON.parse(await readFile(join(root,'first.json'),'utf8'));assert.notEqual(first.pid,process.pid);
 if(reference&&!composition.recovery){const held=await read();assert.fail('NORMAL_REFERENCE_BOOT_RECOVERY_MISSING: '+held.state+' '+held.reason);}

 if(active)await wait(async()=>activeEffects.length===2&&(await receipts()).length===2);
 const cp=await wait(async()=>{const x=await model();return x&&x.revision>first.revision&&x.state==='WAIT'&&(reference?x.environment_reference?.status==='RETAINED_WEATHER_REFERENCE'&&x.environment_reference.trace.result_sha256!==first.first_weather_result_sha256:x.source_event_ref===emitted)?x:null;});assert.equal(cp.approval_ref,first.approval_ref);if(!reference)assert.notEqual(emitted,first.source);
 const count=await query("SELECT count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,event}'='CONSENT'");assert.equal(count.rows[0].n,1);assert.equal((await read()).valid_until_ms,first.consent_until);
 const stop=createManagerAutonomousProductTrialV1(pool,composition);await stop.revoke(manager,p,()=>assert(owner.status==='ACTIVE'));await stop.close();
 const terminal=await wait(async()=>{const s=await read();return s.state==='STOPPED'?s:null;});
 const recorded=await receipts();
 let referenceEvidence={};
 if(reference){
  const device_bindings=(await query('SELECT count(*)::int n FROM public.device_binding_index_v1')).rows[0].n;
  const raw_device_facts=(await query("SELECT count(*)::int n FROM public.facts WHERE record_json->>'type' IN ('raw_telemetry_v1','device_observation_v1')")).rows[0].n;
  assert.deepEqual(await composition.recovery.list(),[]);assert.equal(recorded.length,0);assert.equal(device_bindings,0);assert.equal(raw_device_facts,0);
  if(manualEmpty){assert.equal((await query("SELECT count(*)::int n FROM public.facts WHERE source IN ('manager/field-program/production-measure/v1','manager/field-program/soil-work/v1')")).rows[0].n,0);}
  referenceEvidence={...(manualEmpty?{manual_permit_present:true,manual_work_notes:0,unknown_prior_note_recovery_denied:true,prior_soil_note_recovery_denied:true,foreign_field_not_blocked:true}:{}),first_weather_result_sha256:first.first_weather_result_sha256,resumed_weather_result_sha256:cp.environment_reference.trace.result_sha256,device_bindings,raw_device_facts};
 }
 if(active){assert.equal(recorded.length,2);assert.equal(recorded[0].receipt_id,first.first_receipt);assert.equal(activeEffects.length,2);assert.equal(activeEffects[0].receipt_id,first.first_receipt);assert.notEqual(activeEffects[1].receipt_id,first.first_receipt);assert(activeOutcomes.some(o=>o.status==='REPLAY'&&o.receipt_id===first.first_receipt));}
 await writeFile(join(root,'final.json'),JSON.stringify({status:reference?'PASS_NO_DEVICE_REFERENCE_SIGKILL_BOOT_RECOVERY_SAME_CONSENT_TEST_ONLY':active?'PASS_ACTIVE_PRODUCT_SIGKILL_REPLAY_AND_NEXT_INDEPENDENT_ACTION_TEST_ONLY':'PASS_NORMAL_PRODUCT_SIGKILL_BOOT_RECOVERY_SAME_CONSENT_TEST_ONLY',first_pid:first.pid,resumed_pid:process.pid,approval_ref:cp.approval_ref,first_revision:first.revision,resumed_revision:cp.revision,independent_raw_observations:reference?[]:[first.source,emitted],...referenceEvidence,user_authorizations:1,manager_actions_during_background:0,actual_process_restart:true,boot_recovery_route:true,modeled_receipts:recorded,modeled_effects:activeEffects,modeled_outcomes:activeOutcomes,actual_scientific_action_established:false,actual_customer_acceptance:false,physical_execution:false,test_only:true,production_hold:true,terminal_state:terminal.state,terminal_reason:terminal.reason}));
 console.log('PASS_NORMAL_PRODUCT_SIGKILL_BOOT_RECOVERY_SAME_CONSENT_TEST_ONLY');
}finally{await app.close();await referenceRuntime?.close();await db.close();}
