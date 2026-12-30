// Independent synthetic combine feedback; it reports raw facts, never a maturity judgement or a dispatch.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {ingestTelemetryV1} from '../src/services/telemetry_ingest_service_v1.ts';
import {createNativeAutonomousReaderFixture} from './manager_autonomous_native_authority_fixture.mjs';
export function createHarvestProductActivationFixture({pool,db,query,profile,A,owner,subject}){
 let exact=null,p=null,preparedCount=0,events=[],outcomes=[];
 const actor='fdw_'+subject,combine='TEST_ONLY-harvest-combine',market='TEST_ONLY-harvest-price',origin='autonomous-isolated-harvest-simulator';
 const stats=async()=>{const rows=(await query("SELECT record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' ORDER BY occurred_at,fact_id")).rows.map(x=>x.record_json.payload.body.event);return {preparedCount,events:structuredClone(events),outcomes:structuredClone(outcomes),history:rows.filter(x=>x.kind==='CHECKPOINT').map(x=>x.checkpoint),receipts:rows.filter(x=>x.kind==='HARVEST_OBSERVATION').map(x=>x.receipt),operations:rows.filter(x=>['CLAIM','RECEIPT','WORK_CLAIM','WORK_RECEIPT'].includes(x.kind)).length};};
 const setup=async program=>{p=program;exact={...profile.scope,field_id:A,season_id:p.payload.season_id,program_id:p.payload.program_id,program_fact_id:p.fact_id};
  await db.exec(await readFile(new URL('../db/migrations/2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql',import.meta.url),'utf8'));
  await db.exec('CREATE TABLE IF NOT EXISTS device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id))');
  await db.exec('CREATE TABLE IF NOT EXISTS device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint)');
  for(const d of [combine,market])await query('INSERT INTO device_binding_index_v1(tenant_id,device_id,field_id,bound_ts_ms) VALUES($1,$2,$3,$4)',[profile.scope.tenant_id,d,A,Date.now()-1000]);};
 const composition={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,
  resolve(scope,ownerActor){if(!exact||digest(scope)!==digest(exact)||ownerActor!==actor||owner.status!=='ACTIVE'||Date.parse(owner.expires_at)<=Date.now())return null;
   return {scope:exact,actor_id:actor,owner_ref:'TEST_ONLY-harvest-owner-allowance',valid_until_ms:Date.parse(owner.expires_at),max_runtime_ms:120000,interval_ms:1000,max_model_water_m3:0,max_model_operations:0,harvest_observation_limit:2,harvest_crop_code:p.payload.crop_code,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false};},
  async prepare(consent,current){assert(current());preparedCount++;
   const {program_fact_id,...scope}=exact,delegation={scope,approval_ref:consent.approval_ref,principal_kind:'SERVICE',service_id:'TEST_ONLY-harvest-scheduler',delegated_actor_id:actor,owner_subject:subject,mapping_version:'fdw-local-mapping-v1',test_only:true,production_hold:true,valid_until_ms:consent.valid_until_ms,actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY']};
   const service=createNativeAutonomousReaderFixture({pool,scope,programFactId:program_fact_id,delegation,readOwner:()=>({...owner,autonomous_service_grant:{...delegation,status:current()?'ACTIVE':'REVOKED'}}),sources:{select:async()=>null,retained:()=>[]},profile});
   let timers=[],finished=false,last=0;
   const ctx={source:origin,...profile.scope,field_id:A,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'};
   const time=()=>last=Math.max(Date.now(),last+1);
   const emit=async(device_id,metric,value,unit,ts_ms)=>{try{return await ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id,metric,value,unit,ts_ms},ctx);}catch(e){if(e.message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')throw e;return null;}};
   const binding={scope,program_fact_id,crop_code:p.payload.crop_code,source:origin,max_age_ms:3600000,device_id:combine,mass_metric:'grain_mass',moisture_metric:'grain_moisture',batch_token_metric:'harvest_batch',price:{source:origin,max_age_ms:3600000,device_id:market,metric:'grain_price',currency:'EUR'}};
   const batch=async(ref,mass,moisture,price)=>{const ts=time();if(price!==null)await emit(market,'grain_price',price,'EUR/kg',ts);await emit(combine,'harvest_batch',ref,'batch_ref',ts);const m=await emit(combine,'grain_mass',mass,'kg',ts);const h=await emit(combine,'grain_moisture',moisture,'pct',ts);assert(m&&h);events.push({ref,mass,moisture,raw_mass:m.raw.fact_id,raw_moisture:h.raw.fact_id,source_lane:'SIMULATED_DEV_ONLY'});return h.observation.fact_id;};
   // First batch has no price; second gets separately observed price.
   const later=(fn,ms)=>timers.push(setTimeout(async()=>{if(!current()||finished)return;try{await fn();}catch(e){outcomes.push({status:'FIXTURE_ERROR',reason:String(e.message)});}},ms));
   return {reader:service.readerConfig,harvestObservation:{db:{query},bindings:[binding]},close:async()=>{finished=true;timers.forEach(clearTimeout);await service.close();},
    ports:{clock:Date.now,virtual:{clock:Date.now,grantCurrent:async()=>false},resolveVirtualInputs:async()=>null,applyModeledReceipt:async()=>{throw Error('WATER_NOT_ADMITTED');},
      subscribe(fn){later(async()=>fn(await batch('TEST_ONLY-batch-1',50000,15,null)),1200);later(async()=>fn(await batch('TEST_ONLY-batch-2',40000,14,.2)),5000);return ()=>{timers.forEach(clearTimeout);};},
      onOutcome(o){outcomes.push({status:o.status,reason:o.reason??null});},onError(e){outcomes.push({status:'RUNTIME_ERROR',reason:String(e.message)});}}};
  }};
 return {composition,setup,stats};
}
