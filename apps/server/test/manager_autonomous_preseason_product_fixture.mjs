// Independent synthetic device setup for the NORMAL manager product consent.
// Sensors and devices emit raw observations/receipts only. System handles
// qualified reference, resource comparison, claim, validation and cost.
import assert from 'node:assert/strict';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
import {readFile} from 'node:fs/promises';
import {ingestTelemetryV1} from '../src/services/telemetry_ingest_service_v1.ts';
import {createNativeAutonomousReaderFixture} from './manager_autonomous_native_authority_fixture.mjs';
import {createPreseasonRawScienceFixture} from './manager_preseason_raw_science_fixture.mjs';
import {createManagerSimulatedDeviceResourceReaderV1} from '../src/services/manager_simulated_device_resource_reader_v1.ts';
export function createPreseasonProductActivationFixture({pool,db,query,profile,A,owner,subject}){
 let exact=null,p=null,admitted=true,preparedCount=0,events=[],rawReceipts=[],outcomes=[],sourceEvents=[];
 const actor='fdw_'+subject,preseason=createPreseasonRawScienceFixture({A,profile,query,expires:owner.expires_at});
 const deviceSeed='TEST_ONLY-seed-drill',deviceN='TEST_ONLY-fertilizer-applicator',probe='TEST_ONLY-seedbed-scenario-probe';
 const origin='autonomous-isolated-preseason-simulator';
 const candidates=[{candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:10000,currency:'EUR',max_cost:20000},{candidate_id:'SOWING_REFERENCE',kind:'SOWING',quantity_unit:'SEEDS',max_quantity:2500000,currency:'EUR',max_cost:50000}];
 const stats=async()=>{const c=await pool.connect();try{
  const rows=(await c.query("SELECT record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' ORDER BY occurred_at,fact_id")).rows.map(x=>x.record_json.payload.body.event);
  return {preparedCount,events:structuredClone(events),sourceEvents:structuredClone(sourceEvents),rawReceipts:structuredClone(rawReceipts),outcomes:structuredClone(outcomes),history:rows.filter(x=>x.kind==='CHECKPOINT').map(x=>x.checkpoint),claims:rows.filter(x=>x.kind==='WORK_CLAIM').map(x=>x.prepared),receipts:rows.filter(x=>x.kind==='WORK_RECEIPT').map(x=>x.receipt),waterRuns:rows.filter(x=>x.kind==='RECEIPT').length};
 }finally{c.release();}};
 const setup=async program=>{
  p=program;assert(!p.payload.manager_reported_sowing);exact={...profile.scope,field_id:A,season_id:p.payload.season_id,program_id:p.payload.program_id,program_fact_id:p.fact_id};
  await db.exec(await readFile(new URL('../db/migrations/2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql',import.meta.url),'utf8'));
  await db.exec('CREATE TABLE IF NOT EXISTS device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id))');
  await db.exec('CREATE TABLE IF NOT EXISTS device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint)');
  for(const d of [deviceSeed,deviceN,probe])await query('INSERT INTO device_binding_index_v1(tenant_id,device_id,field_id,bound_ts_ms) VALUES($1,$2,$3,$4)',[profile.scope.tenant_id,d,A,Date.now()-1000]);
 };
 const composition={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,
  resolve(scope,ownerActor){if(!admitted||!exact||digest(scope)!==digest(exact)||ownerActor!==actor||owner.status!=='ACTIVE'||Date.parse(owner.expires_at)<=Date.now())return null;
   return {scope:exact,actor_id:actor,owner_ref:'TEST_ONLY-preseason-owner-allowance',valid_until_ms:Date.parse(owner.expires_at),max_runtime_ms:120000,interval_ms:1000,max_model_water_m3:0,max_model_operations:0,work_limits:candidates,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false};},
  async prepare(consent,current){
   assert(current());preparedCount++;
   const {program_fact_id,...scope}=exact,delegation={scope,approval_ref:consent.approval_ref,principal_kind:'SERVICE',service_id:'TEST_ONLY-preseason-scheduler',delegated_actor_id:actor,owner_subject:subject,mapping_version:'fdw-local-mapping-v1',test_only:true,production_hold:true,valid_until_ms:consent.valid_until_ms,actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY']};
   const service=createNativeAutonomousReaderFixture({pool,scope,programFactId:program_fact_id,delegation,readOwner:()=>({...owner,autonomous_service_grant:{...delegation,status:current()?'ACTIVE':'REVOKED'}}),sources:{select:async()=>null,retained:()=>[],readProductionScienceInputs:preseason.readProductionScienceInputs},profile});
   let timers=[],notify=null,last=0,finished=false,previous=null,latest=null,lastPrepared=null,lastReceiptEvent=null,lastReceiptSoil=null,seedStock=2500000,nStock=10000;
   const ctx={source:origin,...profile.scope,field_id:A,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'};
   const time=()=>last=Math.max(Date.now(),last+1);
   const emit=(device_id,metric,value,unit,ts_ms=time())=>ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id,metric,value,unit,ts_ms},ctx);
   const base={scope,program_fact_id,source:origin,max_age_ms:3600000};
   const seedResource={...base,candidate_id:'SOWING_REFERENCE',resource_ref:'TEST_ONLY-seed-stock',device_id:deviceSeed,quantity:{metric:'stock_quantity',unit:'seed',quantity_unit:'SEEDS'}};
   const nResource={...base,candidate_id:'N_BASE_REFERENCE',resource_ref:'TEST_ONLY-n-stock',device_id:deviceN,quantity:{metric:'stock_quantity',unit:'kg',quantity_unit:'KG_PRODUCT'}};
   const bindings=[seedResource,nResource].map(x=>({...x,windows:[{start_ms:Date.now()-1000,end_ms:Date.now()+3600000}],duration_ms:30000}));
   const readResources=async request=>{const c=await pool.connect();try{return await createManagerSimulatedDeviceResourceReaderV1({db:c,bindings})(request);}finally{c.release();}};
   const deviceBindings=[{...seedResource,kind:'SOWING'},{...nResource,kind:'BASE_FERTILIZATION'}].map(({quantity,...x})=>({...x,capability_metric:'ready',price_metric:'unit_price',currency:'EUR',receipt_token_metric:'receipt_token',receipt_quantity_metric:'receipt_quantity'}));
   await emit(deviceSeed,'stock_quantity',seedStock,'seed');await emit(deviceSeed,'ready',1,'bool');await emit(deviceSeed,'unit_price',.01,'EUR/seed');
   await emit(deviceN,'stock_quantity',nStock,'kg');await emit(deviceN,'ready',1,'bool');await emit(deviceN,'unit_price',.23,'EUR/kg');
   const temp=async value=>{const ts=time(),r=await emit(probe,'soil_temperature',value,'celsius',ts);previous=latest;latest={fact_id:r.observation.fact_id,ts_ms:ts};events.push({raw:r.raw.fact_id,observation:latest.fact_id,temp_c:value,simulated:true,formal_eligible:false});return latest.fact_id;};
   await temp(8);const initial=await temp(9);
   const later=(fn,ms)=>timers.push(setTimeout(async()=>{if(!current()||finished)return;try{await fn();}catch(e){outcomes.push({status:'FIXTURE_ERROR',reason:String(e.message)});}},ms));
   return {reader:{...service.readerConfig,planning:{mode:'TEST_ONLY',readSimulatedResources:readResources}},
    async refreshRawScience(){if(!latest||!previous||lastPrepared===latest.fact_id)return;try{const evidence=await preseason.activateRaw(p,{current:latest,previous});sourceEvents.push(evidence);lastPrepared=latest.fact_id;}catch(e){if(!outcomes.some(o=>o.reason===e.message))outcomes.push({status:'SCIENCE_INPUT_ERROR',reason:e.message});throw e;}},
    fieldWork:{ports:{db:{query},bindings:deviceBindings,readResources},async assertSourceCurrent(ref){return current()&&!!latest&&lastPrepared===latest.fact_id&&(ref===latest.fact_id||ref===lastReceiptEvent&&lastReceiptSoil===latest.fact_id);},
     async emitModeledDeviceReceipt(work){
      assert(current());assert.equal(work.program_fact_id,program_fact_id);const d=work.device_id,ts=time();
      // String telemetry is durably recorded by original ingress before its
      // numeric projection rejects it. It remains a raw correlation token.
      try{await emit(d,'receipt_token',work.input_sha256,'sha256',ts);throw Error('TOKEN_UNEXPECTED_NUMERIC_PROJECTION');}
      catch(e){if(e.message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')throw e;}
      const amount=await emit(d,'receipt_quantity',work.quantity,work.kind==='SOWING'?'seed':'kg',ts);
      if(work.kind==='SOWING'){seedStock-=work.quantity;assert(seedStock>=0);await emit(d,'stock_quantity',seedStock,'seed');}
      else{nStock-=work.quantity;assert(nStock>=0);await emit(d,'stock_quantity',nStock,'kg');}
      rawReceipts.push({device:d,source_receipt:amount.raw.fact_id,observed_quantity:work.quantity,remaining_simulated_stock:work.kind==='SOWING'?seedStock:nStock,source_event_ref:work.source_event_ref,input_sha256:work.input_sha256});
      lastReceiptEvent=amount.observation.fact_id;lastReceiptSoil=latest.fact_id;return lastReceiptEvent;
     }},
    close:async()=>{finished=true;timers.forEach(clearTimeout);await service.close();},ports:{clock:Date.now,
      virtual:{clock:Date.now,grantCurrent:async()=>false},resolveVirtualInputs:async()=>null,applyModeledReceipt:async()=>{throw Error('WATER_NOT_ADMITTED');},
      subscribe(fn){notify=fn;fn(initial);later(async()=>fn(await temp(12)),1800);return ()=>{notify=null;timers.forEach(clearTimeout);};},
      onOutcome(o){outcomes.push({status:o.status,reason:o.reason??null});},onError(e){outcomes.push({status:'RUNTIME_ERROR',reason:String(e.message)});}
    }};
  }};
 return {composition,setup,stats,revokeAdmission(){admitted=false;}};
}
