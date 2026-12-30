// Synthetic source/identity adapter for the real product activation route.
// This fixture never starts a host. A manager's single consent through the
// registered product route is the only way the real product controller runs it.
import assert from 'node:assert/strict';
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createNativeAutonomousReaderFixture} from './manager_autonomous_native_authority_fixture.mjs';
import {ingestTelemetryV1} from '../src/services/telemetry_ingest_service_v1.ts';
import {createManagerSkillDiscoveredSimulatedDeviceResourceReaderV1,SIMULATED_RESOURCE_READ_CAPABILITY_V1} from '../src/services/manager_simulated_device_resource_reader_v1.ts';
import {appendSkillDefinitionFact,appendSkillBindingFact} from '../src/domain/skill_registry/facts.ts';
import {digest,sha256} from '../src/domain/field/soil_csv_p2_v1.ts';
export function createProductActivationFixture({pool,db,query,native,profile,A,owner,subject,output}){
 let exact=null,p=null,admitted=true,granted=0,hostPrepared=0,events=[],resourceEvents=[],outcomes=[],effects=0,serviceReads=0,worldEvents=[],boundAt=0;
 const actor='fdw_'+subject;
 const stats=async()=>{
  const c=await pool.connect();try{
   const rows=(await c.query("SELECT record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' ORDER BY occurred_at, fact_id")).rows.map(r=>r.record_json.payload.body.event);
   return {granted,hostPrepared,worldEvents:structuredClone(worldEvents),events:structuredClone(events),resourceEvents:structuredClone(resourceEvents),receipts:rows.filter(x=>x.kind==='RECEIPT').map(x=>x.receipt),history:rows.filter(x=>x.kind==='CHECKPOINT').map(x=>x.checkpoint),outcomes:structuredClone(outcomes),effects,modelRuns:rows.filter(x=>x.kind==='RECEIPT').length,serviceReads};
  }finally{c.release();}
 };
 const setup=async program=>{
  p=program;assert(p.payload.manager_reported_sowing&&p.payload.manager_reported_sowing.earliest_date===p.payload.manager_reported_sowing.latest_date);exact={...profile.scope,field_id:A,season_id:p.payload.season_id,program_id:p.payload.program_id,program_fact_id:p.fact_id};
  await db.exec(await readFile(new URL('../db/migrations/2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql',import.meta.url),'utf8'));
  await db.exec('CREATE TABLE IF NOT EXISTS device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id))');
  await db.exec('CREATE TABLE IF NOT EXISTS device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint)');
  boundAt=Date.now()-1000;
  for(const device of ['TEST_ONLY-water-reservoir','TEST_ONLY-fertilizer-storage','TEST_ONLY-rootzone-scenario-probe','TEST_ONLY-weather-station'])await query('INSERT INTO device_binding_index_v1(tenant_id,device_id,field_id,bound_ts_ms) VALUES($1,$2,$3,$4)',[profile.scope.tenant_id,device,A,boundAt]);
  await db.exec(`CREATE TABLE IF NOT EXISTS device_index_v1(tenant_id text,device_id text,display_name text,device_mode text,created_ts_ms bigint,last_credential_id text,last_credential_status text,PRIMARY KEY(tenant_id,device_id));
   CREATE TABLE IF NOT EXISTS device_credential_index_v1(tenant_id text,device_id text,credential_id text,credential_hash text,status text,issued_ts_ms bigint,revoked_ts_ms bigint,PRIMARY KEY(tenant_id,device_id,credential_id));`);
  const {program_fact_id,...scope}=exact,triple={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id};
  for(const [device,role] of [['TEST_ONLY-fertilizer-storage','N_STOCK'],['TEST_ONLY-water-reservoir','WATER_RESERVOIR']]){
   const skill_id='geox.simulated-resource.'+role.toLowerCase(),version='v1',created=Date.now()-1,credential_id='TEST_ONLY-credential-'+device;
   const registration={type:'device_registered_v1',entity:{tenant_id:scope.tenant_id,device_id:device},payload:{display_name:device,device_mode:'simulator',created_ts_ms:created,actor_id:actor,token_id:'TEST_ONLY-registration'}};
   await query('INSERT INTO facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb)',['device_'+sha256(device),new Date(created).toISOString(),'control',JSON.stringify(registration)]);
   await query('INSERT INTO device_index_v1 VALUES($1,$2,$3,$4,$5,$6,$7)',[scope.tenant_id,device,device,'simulator',created,credential_id,'ACTIVE']);
   await query('INSERT INTO device_credential_index_v1 VALUES($1,$2,$3,$4,$5,$6,NULL)',[scope.tenant_id,device,credential_id,sha256('TEST_ONLY-'+device),'ACTIVE',created]);
   const def={...triple,skill_id,version,display_name:'TEST_ONLY resource telemetry '+role,category:'DEVICE',status:'ACTIVE',scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',input_schema_digest:sha256('TEST_ONLY-raw-resource-v1'),output_schema_digest:sha256('TEST_ONLY-available-resource-v1'),enabled:true,capabilities:[SIMULATED_RESOURCE_READ_CAPABILITY_V1],binding_conditions:{simulated_resource_read_v1:{role,adapter:'DEVICE_SIMULATOR_V1'}}};
   await appendSkillDefinitionFact({query},def);
   await appendSkillBindingFact({query},{...triple,skill_id,version,category:'DEVICE',status:'ACTIVE',scope_type:'DEVICE',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',bind_target:device,changed_by_actor_id:actor,changed_by_token_id:'TEST_ONLY-registration',change_reason:'Independently approved isolated simulated connection'});
  }
  // Owner permits a bounded synthetic trial but has not consented to start it.
  // No precomputed depletion, stage or native result is supplied here.
 };
 const composition={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,
  resolve(scope,ownerActor){if(!admitted||!exact||digest(scope)!==digest(exact)||ownerActor!==actor||owner.status!=='ACTIVE'||Date.parse(owner.expires_at)<=Date.now()||!owner.field_grants.includes('READ_FIELD_PROGRAM'))return null;
   return {scope:exact,actor_id:actor,owner_ref:'TEST_ONLY-manager-product-owner-allowance',valid_until_ms:Date.parse(owner.expires_at),max_runtime_ms:180000,interval_ms:1000,max_model_water_m3:12000,max_model_operations:2,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false};},
  async prepare(consent,current){
   assert.equal(digest(consent.scope),digest(exact));assert(current());granted++;hostPrepared++;
   const {program_fact_id,...scope}=exact,delegation={scope,approval_ref:consent.approval_ref,principal_kind:'SERVICE',service_id:'TEST_ONLY-product-scheduler',delegated_actor_id:actor,owner_subject:subject,mapping_version:'fdw-local-mapping-v1',test_only:true,production_hold:true,valid_until_ms:consent.valid_until_ms,
    actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY']};
   let disconnected=false,tankVolume=1000,notify=null,timers=[],finished=false,last=0,latestSoil=null,sourceSequence=1,scienceRef=null,soilPct=25;const saveDir=join(output,consent.approval_ref);await mkdir(saveDir,{recursive:true});
   const from=async(name,fallback=null)=>{try{return JSON.parse(await readFile(join(saveDir,name),'utf8'));}catch(e){if(e.code==='ENOENT')return fallback;throw e;}};
   const save=async(name,obj)=>{const file=join(saveDir,name);await writeFile(file+'.tmp',JSON.stringify(obj));await rename(file+'.tmp',file);};
   const service=createNativeAutonomousReaderFixture({pool,scope,programFactId:program_fact_id,delegation,readOwner:()=>({...owner,autonomous_service_grant:{...delegation,status:current()?'ACTIVE':'REVOKED'}}),sources:{...native.sources,select(...args){if(disconnected)throw Error('TEST_ONLY_DISCONNECTED');return native.sources.select(...args);}},profile});
   const ctx={source:'autonomous-isolated-product-simulator',...profile.scope,field_id:A,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'};
   const timestamp=()=>last=Math.max(Date.now(),last+1);
   const emit=async(device_id,metric,value,unit,ts=timestamp())=>ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id,metric,value,unit,ts_ms:ts},ctx);
   const resources=async(volume)=>{
    tankVolume=volume;const ts=timestamp();
    const tank=await emit('TEST_ONLY-water-reservoir','tank_volume',tankVolume,'m3',ts);
    const flow=await emit('TEST_ONLY-water-reservoir','pump_flow',750,'m3/h',ts);
    const pump=await emit('TEST_ONLY-water-reservoir','pump_ready',1,'bool',ts);
    const stock=await emit('TEST_ONLY-fertilizer-storage','stock_quantity',100,'kg',ts);
    const ids=[tank.raw.fact_id,flow.raw.fact_id,pump.raw.fact_id,stock.raw.fact_id];resourceEvents.push({raw_fact_ids:ids,tank_volume_m3:tankVolume,pump_flow_m3_h:750,pump_ready:1,simulated:true,formal_eligible:false});return ids;
   };
   const now=Date.now(),policy=(resource_ref,max_age_ms)=>({resource_ref,max_age_ms,windows:[{start_ms:now-1000,end_ms:now+max_age_ms}],duration_ms:30000});
   const roles={N_STOCK:policy('TEST_ONLY-N-stock',3600000),WATER_RESERVOIR:policy('TEST_ONLY-virtual-reservoir',86400000)};
   const readResources=async request=>{const c=await pool.connect();try{return await createManagerSkillDiscoveredSimulatedDeviceResourceReaderV1({db:c,admission:{scope,program_fact_id,source:ctx.source,roles,valid_until_ms:consent.valid_until_ms,readCurrentDeviceIds:()=>current()?['TEST_ONLY-fertilizer-storage','TEST_ONLY-water-reservoir']:null}})(request);}finally{c.release();}};
   const observation=async(n,pct)=>{
    assert(current());const ts=timestamp();soilPct=pct;
    const station=await emit('TEST_ONLY-weather-station','air_temperature',24,'celsius',ts);
    const soil=await emit('TEST_ONLY-rootzone-scenario-probe','soil_moisture',pct,'%VWC',ts);
    // Device simulator only emits raw telemetry and its resulting observation.
    latestSoil=soil.observation.fact_id;
    events.push({station:station.observation.fact_id,soil:latestSoil,raw_soil:soil.raw.fact_id,raw_vwc_pct:pct,simulated:true,formal_eligible:false});
    return latestSoil;
   };
   const later=(fn,delay)=>timers.push(setTimeout(async()=>{if(!current()||finished)return;try{await fn();}catch(e){outcomes.push({status:'FIXTURE_ERROR',reason:String(e.message)});}},delay));
   await resources(tankVolume);
   const initial=await observation(2,25);
   // An unrelated synthetic tenant publishes the same device label. It must
   // not enter this tenant's normal product references or dispatch journal.
   const other=await ingestTelemetryV1(pool,{tenant_id:'TEST_ONLY-foreign-tenant',device_id:'TEST_ONLY-rootzone-scenario-probe',metric:'soil_moisture',value:1,unit:'%VWC',ts_ms:timestamp()},{...ctx,project_id:'TEST_ONLY-foreign-project',group_id:'TEST_ONLY-foreign-group',field_id:'TEST_ONLY-foreign-field'});
   worldEvents.push('FOREIGN_SCOPE_OBSERVATION:'+other.observation.fact_id);
   // Explicit isolated authorization bounds; not a simulated device decision.
   // Scientific maximum and current deliverable quantity are obtained separately.
   const g={scope,approval_ref:consent.approval_ref,grant_ref:'TEST_ONLY-virtual-product-water-policy',valid_until_ms:Date.now()+12*3600000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',physical_execution:false,production_hold:true,allowed_gross_depth_mm:30,area_m2:200000,efficiency:.8,
    water_price_currency:'EUR',water_price_per_m3:.23,resource_ref:'TEST_ONLY-virtual-reservoir',price_ref:'TEST_ONLY-virtual-price',binding_ref:'virtual-pump-binding',device_id:'TEST_ONLY-water-reservoir',valve_id:'virtual-valve'};
   const planning={mode:'TEST_ONLY',readSimulatedResources:readResources};
   const observationBody={scope:exact,approval_ref:consent.approval_ref,source:ctx.source,device_id:'TEST_ONLY-rootzone-scenario-probe',device_bound_at_ms:boundAt,
    not_before_ms:consent.created_at_ms,valid_until_ms:consent.valid_until_ms,max_age_ms:3600000,semantics:'INDEPENDENT_TEST_ONLY_CURRENT_SEASON_ROOT_ZONE_SOURCE',
    test_only:true,source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,action_authority:false};
   const currentSeasonScience={observation_admission:{...observationBody,content_sha256:digest(observationBody)},sourceCurrent:()=>current()&&!disconnected,
    async refreshIrrigation({observation,identity}){
     const evidence=await native.activateRaw(p,++sourceSequence,{fact_id:observation.fact_id,ts_ms:observation.ts_ms,retainedThermalIdentity:identity});
     const event=events.find(e=>e.soil===observation.fact_id);assert(event);event.science=evidence;scienceRef=observation.fact_id;
    },clearIrrigation(){scienceRef=null;native.clear();}};
   return {reader:{...service.readerConfig,planning},currentSeasonScience,close:async()=>{finished=true;timers.forEach(clearTimeout);serviceReads+=service.identityReads();await service.close();},ports:{clock:Date.now,
    virtual:{clock:Date.now,grantCurrent:async grant=>current()&&grant.grant_ref===g.grant_ref&&await service.grantCurrent()},
    async resolveVirtualInputs(decision){
     // A timer, disconnect or water-stock event cannot become a fresh soil
     // event. Only the exact currently persisted normalized sensor reading
     // can identify a new modeled operation.
     if(decision.source_event_ref!==latestSoil||scienceRef!==latestSoil)return null;
     const fresh=await service.readSnapshot(),m=fresh.production_plan.sources.current_science_preview.irrigation_method_comparison;
     const selected=m?.options.find(x=>x.facility_ref==='test-facility'&&x.efficiency===.8)??m?.options.find(x=>x.facility_ref==='test-facility');
     if(!selected||!Number.isFinite(selected.gross_upper_bound_mm)||!Number.isFinite(m.plan_daily_limit_mm))return null;
     const stock=await readResources({scope,program_fact_id,candidate_ids:['IRRIGATION_REVIEW']}),water=stock?.rows.find(r=>r.candidate_id==='IRRIGATION_REVIEW');
     if(!water||water.available_quantity===null||!water.simulated_flow_m3_h)return null;
     return {bound:{program_fact_id:decision.program_fact_id,candidate_id:'IRRIGATION_REVIEW',action_authority:false,test_only:true,gross_upper_bound_mm:selected.gross_upper_bound_mm,plan_daily_limit_mm:m.plan_daily_limit_mm,facility_ref:selected.facility_ref},
      grant:{...g,flow_lpm:water.simulated_flow_m3_h*1000/60,available_water_m3:water.available_quantity}};
    },
    async applyModeledReceipt(receipt){
     const name='effect-'+receipt.receipt_id+'.json',prior=await from(name);if(prior)return prior.ref;
     // Virtual-world physics only: effect from applied water volume over
     // 1m effective soil support, and reservoir depletion from modeled flow.
     soilPct=Math.min(30,soilPct+receipt.simulation.effective_target_l/g.area_m2/10);
     await resources(Math.max(0,tankVolume-receipt.cost.modeled_water_m3));
     const ref=await observation(4+effects*3,soilPct);effects++;await save(name,{ref,receipt_id:receipt.receipt_id,simulated:true,actual_field_effect:null});
     return ref;
    },
    // Independent weather/delivery/disconnection events, not outcomes. A
    // simulated water receipt affects only the virtual soil/reservoir.
    subscribe(fn){notify=fn;fn(initial);
     later(async()=>{worldEvents.push('DRYING');fn(await observation(3,23));},1800);
     later(async()=>{worldEvents.push('INDEPENDENT_DELIVERY');await resources(7000);notify?.(latestSoil);},6500);
     later(async()=>{worldEvents.push('SOURCE_DISCONNECTED');disconnected=true;notify?.('TEST_ONLY-source-disconnected');},14500);
     later(async()=>{worldEvents.push('SOURCE_RECONNECTED');disconnected=false;notify?.(await observation(5,soilPct));},18500);
     later(async()=>{worldEvents.push('INDEPENDENT_DELIVERY_AND_DRYING');await resources(7000);notify?.(await observation(6,23));},26000);
     return ()=>{notify=null;timers.forEach(clearTimeout);};},
    onOutcome(o){outcomes.push({status:o.status,reason:o.reason??null});},onError(e){outcomes.push({status:'RUNTIME_ERROR',reason:e.message});}
   }};
  }};
 return {composition,setup,stats,revokeAdmission(){admitted=false;}};
}
