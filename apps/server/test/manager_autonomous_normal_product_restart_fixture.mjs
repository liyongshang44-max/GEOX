// Dedicated disposable process fixture. The first child starts the actual
// product trial once. After SIGKILL the successor uses ONLY boot recovery,
// the same consent, original Program, and separately signed service identity.
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {registerManagerAutonomousProductTrialV1} from '../src/routes/manager_autonomous_product_trial_v1.ts';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {customerWorkspaceProfile} from '../../../scripts/product/e2e01/contract.mjs';
import {createNativeAutonomousReaderFixture} from './manager_autonomous_native_authority_fixture.mjs';
import {createManagerAutonomousProductTrialV1} from '../src/services/manager_autonomous_product_trial_v1.ts';
import {ingestTelemetryV1} from '../src/services/telemetry_ingest_service_v1.ts';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
const [root,phase]=process.argv.slice(2);assert(['first','resume'].includes(phase));const input=JSON.parse(await readFile(join(root,'input.json'),'utf8'));assert(input.test_only&&input.production_hold);
const {PGlite}=await import(process.env.GEOX_TEST_SOWING_PGLITE_MODULE),db=new PGlite(join(root,'db'));
const query=async(sql,args)=>{const r=await db.query(sql,args);return {...r,rowCount:r.rows.length||r.affectedRows||0};};let queue=Promise.resolve();const pool={query,connect:async()=>{const prior=queue;let release;queue=new Promise(ok=>release=ok);await prior;return {query,release};}};
const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',expires=new Date(input.until+60000).toISOString(),owner={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'TEST_ONLY product restart',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'TEST_ONLY-restart-owner',expires_at:expires,field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS']};
const profile=customerWorkspaceProfile(owner,subject),A=profile.field_id,scope={...profile.scope,field_id:A,season_id:'TEST_ONLY-season',program_id:'TEST_ONLY-program'},program_fact_id='TEST_ONLY-program-fact',exact={...scope,program_fact_id},actor='fdw_'+subject,device='TEST_ONLY-restart-soil-probe';
const p={fact_id:program_fact_id,occurred_at:new Date(input.created).toISOString(),source:'manager/field-program/v1',payload:{...scope,crop_code:'CORN',status:'DRAFT',name:'TEST_ONLY restart',created_ts:input.created,updated_ts:input.created,goal_profile:{yield_priority:'medium',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},targets:{yield_kg_per_ha:10000,seasonal_irrigation_mm:null,planned_area_ha:10,yield_target_basis:{product_type:'GRAIN_MAIZE',moisture_pct:null,semantics:'MANAGER_DECLARED_PRODUCTION_TARGET'}},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null}};
if(phase==='first'){
 await db.exec(`CREATE TABLE public.facts(fact_id text PRIMARY KEY,occurred_at timestamptz NOT NULL,source text NOT NULL,record_json jsonb NOT NULL); CREATE TABLE public.twin_fact_visibility_epoch_v1(visibility_epoch_id text PRIMARY KEY,status text); INSERT INTO public.twin_fact_visibility_epoch_v1 VALUES('visibility-epoch-testing','ACTIVE'); CREATE TABLE public.twin_fact_visibility_index_v1(fact_id text PRIMARY KEY,visibility_epoch_id text,visibility_anchor_xid8 xid8); CREATE TABLE public.field_index_v1(tenant_id text,project_id text,group_id text,field_id text,name text,field_name text,area_ha numeric,area_m2 numeric,geojson_json jsonb,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id)); CREATE TABLE public.field_polygon_v1(tenant_id text,field_id text,polygon_geojson_json jsonb,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id)); CREATE TABLE public.field_season_index_v1(tenant_id text,field_id text,season_id text,name text,crop text,start_date date,end_date date,status text,created_ts_ms bigint,updated_ts_ms bigint,PRIMARY KEY(tenant_id,field_id,season_id));`);
 await query('INSERT INTO public.field_index_v1(tenant_id,project_id,group_id,field_id,area_ha,area_m2,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,$4,10,100000,\'ACTIVE\',$5,$5)',[scope.tenant_id,scope.project_id,scope.group_id,A,input.created]);
 await query("INSERT INTO public.field_season_index_v1(tenant_id,field_id,season_id,crop,start_date,end_date,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,'CORN','2025-01-01','2035-12-31','PLANNED',$4,$4)",[scope.tenant_id,A,scope.season_id,input.created]);
 await query('INSERT INTO public.facts VALUES($1,$2::timestamptz,$3,$4::jsonb)',[p.fact_id,p.occurred_at,p.source,JSON.stringify({type:'field_program_v1',payload:p.payload})]);
 await db.exec(await readFile(new URL('../db/migrations/2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql',import.meta.url),'utf8'));
 await db.exec('CREATE TABLE IF NOT EXISTS device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id)); CREATE TABLE IF NOT EXISTS device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint)');
 await query('INSERT INTO public.device_binding_index_v1 VALUES($1,$2,$3,$4)',[scope.tenant_id,device,A,input.created]);
}
const manager={...profile.scope,field_id:A,actor_id:actor,action:'WRITE_FIELD_PROGRAM',credential_ref:'TEST_ONLY-manager-credential',mapping_version:'fdw-local-mapping-v1'},readManager={...manager,action:'READ_FIELD_PROGRAM'};
let emitted=null,service=null,hostError=null,preparations=0;
const prepare=async(consent,isCurrent,retained)=>{
 preparations++;if(phase==='resume'){assert(retained&&retained.approval_ref===consent.approval_ref);assert.equal(retained.model_pending,false);}
 const delegation={scope,approval_ref:consent.approval_ref,principal_kind:'SERVICE',service_id:'TEST_ONLY-restart-scheduler',delegated_actor_id:actor,owner_subject:subject,mapping_version:'fdw-local-mapping-v1',test_only:true,production_hold:true,status:'ACTIVE',valid_until_ms:consent.valid_until_ms,actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS']};
 service=createNativeAutonomousReaderFixture({pool,scope,programFactId:program_fact_id,delegation,readOwner:()=>({...owner,autonomous_service_grant:{...delegation,status:isCurrent()?'ACTIVE':'REVOKED'}}),sources:{async select(){return null;},retained(){return [];}},profile});
 const ts=Date.now(),ctx={source:'TEST_ONLY-product-restart-device',...profile.scope,field_id:A,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'};
 const r=await ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id:device,metric:'soil_moisture',value:phase==='first'?25:24,unit:'percent',ts_ms:ts},ctx);emitted=r.observation.fact_id;
 return {reader:service.readerConfig,close:()=>service.close(),ports:{clock:Date.now,virtual:{clock:Date.now,grantCurrent:async()=>false},async resolveVirtualInputs(){return null;},async applyModeledReceipt(){throw Error('NO_MODEL_ACTION_ADMITTED');},subscribe(fn){fn(emitted);return ()=>{};},onOutcome(){},onError(e){hostError=e;console.error('PRODUCT_RESTART_HOST_ERROR',e.message);}}};
};
const composition={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,resolve(s,a){if(digest(s)!==digest(exact)||a!==actor||Date.now()>=input.until)return null;return {scope:exact,actor_id:actor,owner_ref:'TEST_ONLY-restart-owner',valid_until_ms:input.until,max_runtime_ms:180000,interval_ms:1000,max_model_water_m3:1,max_model_operations:1,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false};},prepare:(c,current)=>prepare(c,current,null),recovery:{list:()=>[{scope:exact,actor_id:actor}],prepare}};
const app=Fastify(),credential='TEST_ONLY-restart-manager-token';
const managerAuth={async authorize(token,field,action){assert.equal(token,credential);assert.equal(field,A);assert(['READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM'].includes(action));return {...manager,action};},assertCurrent(g,field,action){assert.equal(g.actor_id,actor);assert.equal(g.credential_ref,manager.credential_ref);assert.equal(field,A);assert.equal(g.action,action);assert.equal(owner.status,'ACTIVE');}};
registerManagerAutonomousProductTrialV1(app,pool,managerAuth,composition);const route='/api/v1/manager/fields/'+A+'/programs/'+p.payload.program_id+'/autonomous-trial';
const read=async()=>{const r=await app.inject({method:'GET',url:route,headers:{authorization:'Bearer '+credential}});assert.equal(r.statusCode,200,r.body);return r.json().item;};
await app.ready(); // boot hook starts recovery without a browser or POST

const wait=async fn=>{const end=Date.now()+80000;while(Date.now()<end){if(hostError)throw hostError;const r=await fn();if(r)return r;await new Promise(r=>setTimeout(r,250));}throw Error('PRODUCT_RESTART_TIMEOUT');};
const model=async()=>{const r=(await query("SELECT record_json#>'{payload,body,event,checkpoint}' AS checkpoint FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' AND record_json#>>'{payload,kind}'='CHECKPOINT' ORDER BY (record_json#>>'{payload,body,event,revision}')::int DESC LIMIT 1")).rows[0];return r?.checkpoint??null;};
try{
 if(phase==='first'){
  const started=await app.inject({method:'POST',url:route,headers:{authorization:'Bearer '+credential},payload:{action:'START',program_fact_id,confirm_simulation:true}});assert.equal(started.statusCode,200,started.body);
  const cp=await wait(async()=>{const x=await model();return x?.source_event_ref===emitted&&x.state==='WAIT'?x:null;});
  const accepted=await read();assert.equal(accepted.state,'RUNNING');await writeFile(join(root,'first.json'),JSON.stringify({pid:process.pid,approval_ref:cp.approval_ref,revision:cp.revision,source:emitted,consent_until:accepted.valid_until_ms,preparations,test_only:true}));
  await new Promise(()=>{});throw Error('EXPECTED_SIGKILL');
 }
 const first=JSON.parse(await readFile(join(root,'first.json'),'utf8'));assert.notEqual(first.pid,process.pid);
 await wait(async()=>{const cp=await model();return cp?.source_event_ref===emitted&&cp.revision>first.revision&&cp.state==='WAIT'?cp:null;});
 const cp=await wait(async()=>{const x=await model();return x?.source_event_ref===emitted&&x.revision>first.revision&&x.state==='WAIT'?x:null;});assert.equal(cp.approval_ref,first.approval_ref);assert.notEqual(emitted,first.source);
 const count=await query("SELECT count(*)::int n FROM public.facts WHERE source='fop/autonomous/product-consent/test-only/v1' AND record_json#>>'{payload,event}'='CONSENT'");assert.equal(count.rows[0].n,1);assert.equal((await read()).valid_until_ms,first.consent_until);
 const stop=createManagerAutonomousProductTrialV1(pool,composition);await stop.revoke(manager,p,()=>assert(owner.status==='ACTIVE'));await stop.close();
 const terminal=await wait(async()=>{const s=await read();return s.state==='STOPPED'?s:null;});
 await writeFile(join(root,'final.json'),JSON.stringify({status:'PASS_NORMAL_PRODUCT_SIGKILL_BOOT_RECOVERY_SAME_CONSENT_TEST_ONLY',first_pid:first.pid,resumed_pid:process.pid,approval_ref:cp.approval_ref,first_revision:first.revision,resumed_revision:cp.revision,independent_raw_observations:[first.source,emitted],user_authorizations:1,manager_actions_during_background:0,actual_process_restart:true,boot_recovery_route:true,actual_scientific_action_established:false,actual_customer_acceptance:false,physical_execution:false,test_only:true,production_hold:true,terminal_state:terminal.state,terminal_reason:terminal.reason}));
 console.log('PASS_NORMAL_PRODUCT_SIGKILL_BOOT_RECOVERY_SAME_CONSENT_TEST_ONLY');
}finally{await app.close();await db.close();}
