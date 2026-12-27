// Synthetic source/identity adapter for the real product activation route.
// This fixture never starts a host. A manager's single consent through the
// registered product route is the only way the real product controller runs it.
import assert from 'node:assert/strict';
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createNativeAutonomousReaderFixture} from './manager_autonomous_native_authority_fixture.mjs';
import {ingestTelemetryV1} from '../src/services/telemetry_ingest_service_v1.ts';
import {digest} from '../src/domain/field/soil_csv_p2_v1.ts';
export function createProductActivationFixture({pool,db,query,native,profile,A,owner,subject,output}){
 let exact=null,p=null,admitted=true,granted=0,hostPrepared=0,events=[],outcomes=[],effects=0,serviceReads=0;
 const actor='fdw_'+subject;
 const stats=async()=>{
  const c=await pool.connect();try{
   const rows=(await c.query("SELECT record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' ORDER BY occurred_at, fact_id")).rows.map(r=>r.record_json.payload.body.event);
   return {granted,hostPrepared,events:structuredClone(events),history:rows.filter(x=>x.kind==='CHECKPOINT').map(x=>x.checkpoint),outcomes:structuredClone(outcomes),effects,modelRuns:rows.filter(x=>x.kind==='RECEIPT').length,serviceReads};
  }finally{c.release();}
 };
 const setup=async program=>{
  p=program;exact={...profile.scope,field_id:A,season_id:p.payload.season_id,program_id:p.payload.program_id,program_fact_id:p.fact_id};
  await db.exec(await readFile(new URL('../db/migrations/2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql',import.meta.url),'utf8'));
  await db.exec('CREATE TABLE IF NOT EXISTS device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id))');
  // Owner permits a bounded synthetic trial but has not consented to start it.
  await native.activate(p,1,50);
 };
 const composition={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,
  resolve(scope,ownerActor){if(!admitted||!exact||digest(scope)!==digest(exact)||ownerActor!==actor||owner.status!=='ACTIVE'||Date.parse(owner.expires_at)<=Date.now()||!owner.field_grants.includes('READ_FIELD_PROGRAM'))return null;
   return {scope:exact,actor_id:actor,owner_ref:'TEST_ONLY-manager-product-owner-allowance',valid_until_ms:Date.parse(owner.expires_at),max_runtime_ms:180000,interval_ms:1000,max_model_water_m3:6000,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false};},
  async prepare(consent,current){
   assert.equal(digest(consent.scope),digest(exact));assert(current());granted++;hostPrepared++;
   const {program_fact_id,...scope}=exact,delegation={scope,approval_ref:consent.approval_ref,principal_kind:'SERVICE',service_id:'TEST_ONLY-product-scheduler',delegated_actor_id:actor,owner_subject:subject,mapping_version:'fdw-local-mapping-v1',test_only:true,production_hold:true,valid_until_ms:consent.valid_until_ms,
    actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY']};
   let disconnected=false,available=1000,notify=null,timers=[],finished=false,last=0;const saveDir=join(output,consent.approval_ref);await mkdir(saveDir,{recursive:true});
   const from=async(name,fallback=null)=>{try{return JSON.parse(await readFile(join(saveDir,name),'utf8'));}catch(e){if(e.code==='ENOENT')return fallback;throw e;}};
   const save=async(name,obj)=>{const file=join(saveDir,name);await writeFile(file+'.tmp',JSON.stringify(obj));await rename(file+'.tmp',file);};
   const service=createNativeAutonomousReaderFixture({pool,scope,programFactId:program_fact_id,delegation,readOwner:()=>({...owner,autonomous_service_grant:{...delegation,status:current()?'ACTIVE':'REVOKED'}}),sources:{...native.sources,select(...args){if(disconnected)throw Error('TEST_ONLY_DISCONNECTED');return native.sources.select(...args);}},profile});
   const observation=async(n,pct)=>{
    assert(current());const ts=Math.max(Date.now(),last+1);last=ts;
    const ctx={source:'autonomous-isolated-product-simulator',...profile.scope,field_id:A,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'};
    const station=await ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id:'TEST_ONLY-weather-station',metric:'air_temperature',value:24,unit:'celsius',ts_ms:ts},ctx);
    const soil=await ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id:'TEST_ONLY-rootzone-scenario-probe',metric:'soil_moisture',value:pct,unit:'percent',ts_ms:ts},ctx);
    await native.activate(p,n,Math.round((30-pct)*10));
    events.push({station:station.observation.fact_id,soil:soil.observation.fact_id,simulated:true,formal_eligible:false});return soil.observation.fact_id;
   };
   const later=(fn,delay)=>timers.push(setTimeout(async()=>{if(!current()||finished)return;try{await fn();}catch(e){outcomes.push({status:'FIXTURE_ERROR',reason:String(e.message)});}},delay));
   const initial=await observation(2,25);
   const g={scope,approval_ref:consent.approval_ref,grant_ref:'TEST_ONLY-virtual-product-water-policy',valid_until_ms:Date.now()+12*3600000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',physical_execution:false,production_hold:true,allowed_gross_depth_mm:30,area_m2:200000,flow_lpm:12500,efficiency:.8,
    available_water_m3:7000,water_price_currency:'EUR',water_price_per_m3:.23,resource_ref:'TEST_ONLY-virtual-water',price_ref:'TEST_ONLY-virtual-price',binding_ref:'virtual-pump-binding',device_id:'virtual-pump',valve_id:'virtual-valve'};
   const planning={mode:'TEST_ONLY',async readSimulatedResources({scope:requested,program_fact_id:fact,candidate_ids}){
    assert.equal(digest(requested),digest(scope));assert.equal(fact,program_fact_id);const now=Date.now(),stocks={N_BASE_REFERENCE:{resource_ref:'TEST_ONLY-N-stock',available_quantity:100,quantity_unit:'KG_PRODUCT'},IRRIGATION_REVIEW:{resource_ref:'TEST_ONLY-reservoir',available_quantity:available,quantity_unit:'M3_GROSS'}};
    return {scope:requested,program_fact_id:fact,source_ref:'TEST_ONLY-virtual-stock-'+now,observed_at_ms:now,valid_until_ms:now+60000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',actual_quantity:null,physical_execution:false,action_authority:false,
     rows:candidate_ids.filter(id=>Object.hasOwn(stocks,id)).map(id=>({candidate_id:id,...stocks[id],duration_ms:null,windows:[]}))};
   }};
   return {reader:{...service.readerConfig,planning},close:async()=>{finished=true;timers.forEach(clearTimeout);serviceReads+=service.identityReads();await service.close();},ports:{clock:Date.now,
    virtual:{clock:Date.now,grantCurrent:async grant=>current()&&grant.grant_ref===g.grant_ref&&await service.grantCurrent()},
    async resolveVirtualInputs(decision){const fresh=await service.readSnapshot(),m=fresh.production_plan.sources.current_science_preview.irrigation_method_comparison;const selected=m.options.find(x=>x.facility_ref==='test-facility'&&x.gross_upper_bound_mm===87.5);assert(selected);return {bound:{program_fact_id:decision.program_fact_id,candidate_id:'IRRIGATION_REVIEW',action_authority:false,test_only:true,gross_upper_bound_mm:selected.gross_upper_bound_mm,plan_daily_limit_mm:m.plan_daily_limit_mm,facility_ref:selected.facility_ref},grant:{...g,available_water_m3:available}};},
    async applyModeledReceipt(receipt){const prior=await from('effect.json');if(prior)return prior.ref;const after=70-receipt.simulation.effective_target_l/g.area_m2;assert.equal(after,46);const ref=await observation(4,30-after/10);effects++;await save('effect.json',{ref,receipt_id:receipt.receipt_id,simulated:true,actual_field_effect:null});
     later(()=>{disconnected=true;notify?.('TEST_ONLY-source-disconnected');later(async()=>{disconnected=false;notify?.(await observation(5,25.4));},1600);},1300);
     return ref;},
    subscribe(fn){notify=fn;fn(initial);later(async()=>fn(await observation(3,23)),1500);return ()=>{notify=null;timers.forEach(clearTimeout);};},
    onOutcome(o){outcomes.push({status:o.status,reason:o.reason??null});if(o.reason==='SIMULATED_WATER_SHORTFALL'&&available===1000)later(()=>{available=7000;notify?.('TEST_ONLY-reservoir-replenished');},1000);},onError(e){outcomes.push({status:'RUNTIME_ERROR',reason:e.message});}
   }};
  }};
 return {composition,setup,stats,revokeAdmission(){admitted=false;}};
}
