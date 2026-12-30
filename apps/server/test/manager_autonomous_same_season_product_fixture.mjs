// Independent synthetic world adapter for the normal product trial. The
// simulator emits raw telemetry, not stage/depletion/decisions/real commands.
// The existing manager controller owns consent, journal and background loop.
import assert from 'node:assert/strict';
import {digest,sha256} from '../src/domain/field/soil_csv_p2_v1.ts';
import {readFile} from 'node:fs/promises';
import {ingestTelemetryV1} from '../src/services/telemetry_ingest_service_v1.ts';
import {createNativeAutonomousReaderFixture} from './manager_autonomous_native_authority_fixture.mjs';
import {createPreseasonRawScienceFixture} from './manager_preseason_raw_science_fixture.mjs';
import {createManagerSkillDiscoveredSimulatedDeviceResourceReaderV1,SIMULATED_RESOURCE_READ_CAPABILITY_V1} from '../src/services/manager_simulated_device_resource_reader_v1.ts';
import {appendSkillDefinitionFact,appendSkillBindingFact} from '../src/domain/skill_registry/facts.ts';
import {NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_SHA256_V1} from '../src/services/manager_simulated_harvest_reference_v1.ts';
import {SIMULATED_HARVEST_RAW_METRICS_V1 as M} from '../src/services/manager_simulated_harvest_raw_binding_v1.ts';
import {simulatedScenarioCalendarDigestV1} from '../src/services/manager_simulated_scenario_calendar_v1.ts';
export function createSameSeasonProductActivationFixture({pool,db,query,profile,A,owner,subject,native}){
 let exact=null,p=null,calendar=null,calendarHash=null,period=null,preparedCount=0,events=[],outcomes=[],science=[],rawReceipts=[];
 const actor='fdw_'+subject,origin='autonomous-isolated-preseason-simulator';
 const seed='TEST_ONLY-seed-drill',nDevice='TEST_ONLY-fertilizer-applicator',seedbed='TEST_ONLY-seedbed-scenario-probe',root='TEST_ONLY-rootzone-scenario-probe',station='TEST_ONLY-same-season-weather-station',tank='TEST_ONLY-water-reservoir',combine='TEST_ONLY-combine-same-season',price='TEST_ONLY-grain-market';
 const binding=(device_id,observations)=>({device_id,source:origin,max_age_ms:3600000,modeled_day_metric:'scenario_modeled_day',calendar_sha256_metric:'scenario_calendar_sha256',observations:observations.map(([metric,unit])=>({metric,unit}))});
 const nStage='TEST_ONLY-leaf-collar-camera',nLab='TEST_ONLY-nmin-lab',nAccess='TEST_ONLY-n-top-field-access',nWeather='TEST_ONLY-n-top-weather';
 const meter='TEST_ONLY-preharvest-kernel-meter',phenology='TEST_ONLY-preharvest-camera',access='TEST_ONLY-field-access-sensor',forecast='TEST_ONLY-harvest-weather',equipment='TEST_ONLY-combine-availability';
 const calendarBindings=[binding(seedbed,[['soil_temperature','celsius']]),binding(seed,[['receipt_token','sha256'],['receipt_quantity','seed']]),binding(nDevice,[['receipt_token','sha256'],['receipt_quantity','kg']]),binding(root,[['soil_moisture','%VWC'],['irrigation_effect_receipt','id']]),binding(station,[['daily_min_temp_f','degF'],['daily_max_temp_f','degF']]),binding(combine,[['batch_token','batch_ref'],['grain_mass','kg'],['grain_moisture','pct']]),binding(meter,[M.moisture,M.uncertainty,M.sample]),binding(phenology,[M.phenology]),binding(access,[M.access]),binding(forecast,[M.weather,M.weatherStart,M.weatherEnd]),binding(equipment,[M.equipment,M.equipmentStart,M.equipmentEnd]),binding(nStage,[['leaf_collar_count','count'],['exceptionally_cold_wet_spring','bool'],['low_mineralization_concern','bool']]),binding(nLab,[['sample_nmin','kg_N/ha'],['sample_depth_top','cm'],['sample_depth_bottom','cm'],['sample_row_distance','cm']]),binding(nAccess,[['n_top_trafficable','bool']]),binding(nWeather,[['n_top_weather_access','bool'],['n_top_window_start','epoch_ms'],['n_top_window_end','epoch_ms']])];
 const limits=[{candidate_id:'N_BASE_REFERENCE',kind:'BASE_FERTILIZATION',quantity_unit:'KG_PRODUCT',max_quantity:10000,currency:'EUR',max_cost:20000},{candidate_id:'SOWING_REFERENCE',kind:'SOWING',quantity_unit:'SEEDS',max_quantity:2500000,currency:'EUR',max_cost:50000}];
 const setup=async program=>{p=program;assert(!p.payload.manager_reported_sowing);exact={...profile.scope,field_id:A,season_id:p.payload.season_id,program_id:p.payload.program_id,program_fact_id:p.fact_id};
  const {program_fact_id,...scope}=exact;period=(await query('SELECT start_date::text AS start_date,end_date::text AS end_date FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3',[scope.tenant_id,A,scope.season_id])).rows[0];assert(period);
  const start=new Date().toISOString().slice(0,10);assert(start>=period.start_date&&new Date(Date.parse(start)+92*86400000).toISOString().slice(0,10)<=period.end_date);
  calendar={scope,program_fact_id,crop_code:p.payload.crop_code,scenario_ref:'TEST_ONLY-same-season-maize-model',start_day:start,end_day:period.end_date,bindings:calendarBindings,test_only:true,production_hold:true,physical_execution:false,action_authority:false};calendarHash=simulatedScenarioCalendarDigestV1(calendar);
  await db.exec(await readFile(new URL('../db/migrations/2026_06_06_c8_formal_e2e_telemetry_projection_v1.sql',import.meta.url),'utf8'));
  await db.exec('CREATE TABLE IF NOT EXISTS device_status_index_v1(tenant_id text,device_id text,last_telemetry_ts_ms bigint,last_heartbeat_ts_ms bigint,battery_percent int,rssi_dbm int,fw_ver text,updated_ts_ms bigint,PRIMARY KEY(tenant_id,device_id))');
  await db.exec('CREATE TABLE IF NOT EXISTS device_binding_index_v1(tenant_id text,device_id text,field_id text,bound_ts_ms bigint)');
  for(const d of [seed,nDevice,seedbed,root,station,tank,combine,price,meter,phenology,access,forecast,equipment,nStage,nLab,nAccess,nWeather])await query('INSERT INTO device_binding_index_v1(tenant_id,device_id,field_id,bound_ts_ms) VALUES($1,$2,$3,$4)',[scope.tenant_id,d,A,Date.now()-1000]);
  // Isolated connection/setup: original registry contracts and device
  // registration/credential projections, no product-specific candidate binding.
  await db.exec(`CREATE TABLE IF NOT EXISTS device_index_v1(tenant_id text,device_id text,display_name text,device_mode text,created_ts_ms bigint,last_credential_id text,last_credential_status text,PRIMARY KEY(tenant_id,device_id));
   CREATE TABLE IF NOT EXISTS device_credential_index_v1(tenant_id text,device_id text,credential_id text,credential_hash text,status text,issued_ts_ms bigint,revoked_ts_ms bigint,PRIMARY KEY(tenant_id,device_id,credential_id));`);
  const triple={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id};
  for(const [device,role] of [[seed,'SEED_STOCK'],[nDevice,'N_STOCK'],[tank,'WATER_RESERVOIR']]){
   const skill_id='geox.simulated-resource.'+role.toLowerCase(),version='v1',created=Date.now()-1,credential_id='TEST_ONLY-credential-'+device;
   const registration={type:'device_registered_v1',entity:{tenant_id:scope.tenant_id,device_id:device},payload:{display_name:device,device_mode:'simulator',created_ts_ms:created,actor_id:actor,token_id:'TEST_ONLY-registration'}};
   await query('INSERT INTO facts(fact_id,occurred_at,source,record_json) VALUES($1,$2,$3,$4::jsonb)',['device_'+sha256(device),new Date(created).toISOString(),'control',JSON.stringify(registration)]);
   await query('INSERT INTO device_index_v1 VALUES($1,$2,$3,$4,$5,$6,$7)',[scope.tenant_id,device,device,'simulator',created,credential_id,'ACTIVE']);
   await query('INSERT INTO device_credential_index_v1 VALUES($1,$2,$3,$4,$5,$6,NULL)',[scope.tenant_id,device,credential_id,sha256('TEST_ONLY-'+device),'ACTIVE',created]);
   const def={...triple,skill_id,version,display_name:'TEST_ONLY resource telemetry '+role,category:'DEVICE',status:'ACTIVE',scope_type:'TENANT',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',input_schema_digest:sha256('TEST_ONLY-raw-resource-v1'),output_schema_digest:sha256('TEST_ONLY-available-resource-v1'),enabled:true,capabilities:[SIMULATED_RESOURCE_READ_CAPABILITY_V1],binding_conditions:{simulated_resource_read_v1:{role,adapter:'DEVICE_SIMULATOR_V1'}}};
   await appendSkillDefinitionFact({query},def);
   await appendSkillBindingFact({query},{...triple,skill_id,version,category:'DEVICE',status:'ACTIVE',scope_type:'DEVICE',rollout_mode:'DIRECT',trigger_stage:'before_recommendation',bind_target:device,changed_by_actor_id:actor,changed_by_token_id:'TEST_ONLY-registration',change_reason:'Independently approved isolated simulated connection'});
  }
 };
 const stats=async()=>{const rows=(await query("SELECT record_json FROM public.facts WHERE source='fop/autonomous/product-model/test-only/v1' ORDER BY occurred_at,fact_id")).rows.map(x=>x.record_json.payload.body.event);return {preparedCount,events:structuredClone(events),outcomes:[...structuredClone(outcomes),...rows.filter(x=>x.kind==='SCENARIO_REVIEW_HOLD').map(x=>({status:'HOLD',reason:x.result.reason})),...rows.filter(x=>x.kind==='SCENARIO_N_TOP_REVIEW'||x.kind==='SCENARIO_HARVEST_REVIEW').map(x=>({status:x.result.status,reason:null}))],science:structuredClone(science),rawReceipts:structuredClone(rawReceipts),history:rows.filter(x=>x.kind==='CHECKPOINT').map(x=>x.checkpoint),calendar:rows.filter(x=>x.kind==='SCENARIO_DAY').sort((a,b)=>a.ordinal-b.ordinal).map(x=>x.admission),thermal:rows.filter(x=>x.kind==='SCENARIO_THERMAL').map(x=>x.result),harvestReviews:rows.filter(x=>x.kind==='SCENARIO_HARVEST_REVIEW').map(x=>x.result),nTopReviews:rows.filter(x=>x.kind==='SCENARIO_N_TOP_REVIEW').map(x=>x.result),reviewHolds:rows.filter(x=>x.kind==='SCENARIO_REVIEW_HOLD').map(x=>x.result),receipts:rows.filter(x=>x.kind==='WORK_RECEIPT').map(x=>x.receipt),water:rows.filter(x=>x.kind==='RECEIPT').map(x=>x.receipt),harvest:rows.filter(x=>x.kind==='HARVEST_OBSERVATION').map(x=>x.receipt)};};
 const composition={mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',isolated_database:true,external_sources_disabled:true,production_hold:true,
  resolve(scope,ownerActor){if(!exact||digest(exact)!==digest(scope)||ownerActor!==actor||owner.status!=='ACTIVE'||Date.parse(owner.expires_at)<=Date.now())return null;
   return {scope:exact,actor_id:actor,owner_ref:'TEST_ONLY-same-season-single-owner-allowance',valid_until_ms:Date.parse(owner.expires_at),max_runtime_ms:180000,interval_ms:1000,max_model_water_m3:12000,max_model_operations:2,work_limits:limits,harvest_observation_limit:2,harvest_crop_code:'CORN',scenario_calendar:calendar,mode:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false};},
  async prepare(consent,current){assert(current());assert.equal(simulatedScenarioCalendarDigestV1(consent.scenario_calendar),calendarHash);preparedCount++;
   const {program_fact_id,...scope}=exact,delegation={scope,approval_ref:consent.approval_ref,principal_kind:'SERVICE',service_id:'TEST_ONLY-sequential-scheduler',delegated_actor_id:actor,owner_subject:subject,mapping_version:'fdw-local-mapping-v1',test_only:true,production_hold:true,valid_until_ms:consent.valid_until_ms,actions:['READ_FIELD_PROGRAM','READ_DECISION_BASIS','READ_PRODUCTION_INPUTS','READ_FIELD_GEOMETRY']};
   const pre=createPreseasonRawScienceFixture({A,profile,query,expires:owner.expires_at});
   let sown=false,modeledDay=calendar.start_day,last=0,finished=false,notify=null,timers=[],pending=[],previous=null,latest=null,lastPrepared=null,lastReceiptEvent=null,lastReceiptSoil=null,seedStock=2500000,nStock=10000,waterStock=1000,soilPct=25,latestSoil=null,waterScienceRef=null,sourceSequence=100,effects=0,advanceStarted=false;
   const ctx={source:origin,...profile.scope,field_id:A,quality_flags:['OK','SIMULATED_DEV_ONLY'],confidence:1,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG',dev_source:'DEVICE_SIMULATOR_V1'};
   const time=()=>last=Math.max(Date.now(),last+1);
   const emit=(device_id,metric,value,unit,ts_ms=time())=>ingestTelemetryV1(pool,{tenant_id:scope.tenant_id,device_id,metric,value,unit,ts_ms},ctx);
   const emitRaw=async(device_id,metric,value,unit,ts)=>{try{const r=await emit(device_id,metric,value,unit,ts);return {raw:r.raw.fact_id,obs:r.observation.fact_id};}catch(e){if(e.message!=='DEVICE_OBSERVATION_VALUE_NOT_NUMERIC')throw e;return {raw:'raw_'+sha256([scope.tenant_id,device_id,metric,ts].join('|')),obs:null};}};
   const queued=async(device,ts,primary,ids,kind='OBSERVATION')=>{
    const a=await emitRaw(device,'scenario_modeled_day',modeledDay,'ISO_DATE',ts),b=await emitRaw(device,'scenario_calendar_sha256',calendarHash,'sha256',ts);
    const event={source_event_ref:primary.obs??primary.raw,primary_raw_fact_id:primary.raw,device_id:device,modeled_day:modeledDay,wall_observed_at_ms:ts,raw_fact_ids:[...ids,a.raw,b.raw],kind};
    pending.push(event);events.push(event);return event.source_event_ref;
   };
   const service=createNativeAutonomousReaderFixture({pool,scope,programFactId:program_fact_id,delegation,readOwner:()=>({...owner,autonomous_service_grant:{...delegation,status:current()?'ACTIVE':'REVOKED'}}),sources:{
    async select(a){return sown?native.sources.select(a):null;},retained:a=>sown?native.sources.retained(a):[],
    async readProductionScienceInputs(a,p,e,tr,mode,pins){
     if(!sown)return pre.readProductionScienceInputs(a,p,e,tr,mode,pins);
     if(!latestSoil||waterScienceRef!==latestSoil.fact_id)return null;
     const selected=await native.sources.readProductionScienceInputs(a,p,e,tr,mode,pins);if(!selected?.inputs?.irrigation)return null;
     return {inputs:{irrigation:selected.inputs.irrigation},selection:selected.selection.filter(r=>r.role.startsWith('irrigation.')),assertCurrent(){selected.assertCurrent();}};
    }},profile});
   const base={scope,program_fact_id,source:origin,max_age_ms:3600000},now=Date.now();
   const seedResource={...base,candidate_id:'SOWING_REFERENCE',resource_ref:'TEST_ONLY-seed-stock',device_id:seed,quantity:{metric:'stock_quantity',unit:'seed',quantity_unit:'SEEDS'}};
   const nResource={...base,candidate_id:'N_BASE_REFERENCE',resource_ref:'TEST_ONLY-n-stock',device_id:nDevice,quantity:{metric:'stock_quantity',unit:'kg',quantity_unit:'KG_PRODUCT'}};
   const resourcePolicy=(resource_ref,max_age_ms)=>({resource_ref,max_age_ms,windows:[{start_ms:now-1000,end_ms:now+max_age_ms}],duration_ms:30000});
   const roles={SEED_STOCK:resourcePolicy('TEST_ONLY-seed-stock',3600000),N_STOCK:resourcePolicy('TEST_ONLY-n-stock',3600000),WATER_RESERVOIR:resourcePolicy('TEST_ONLY-virtual-reservoir',86400000)};
   const readResources=async request=>{const c=await pool.connect();try{return await createManagerSkillDiscoveredSimulatedDeviceResourceReaderV1({db:c,admission:{scope,program_fact_id,source:origin,roles,valid_until_ms:consent.valid_until_ms,readCurrentDeviceIds:()=>current()?[seed,nDevice,tank]:null}})(request);}finally{c.release();}};
   const deviceBindings=[{...seedResource,kind:'SOWING'},{...nResource,kind:'BASE_FERTILIZATION'}].map(({quantity,...x})=>({...x,capability_metric:'ready',price_metric:'unit_price',currency:'EUR',receipt_token_metric:'receipt_token',receipt_quantity_metric:'receipt_quantity'}));
   await emit(seed,'stock_quantity',seedStock,'seed');await emit(seed,'ready',1,'bool');await emit(seed,'unit_price',.01,'EUR/seed');
   await emit(nDevice,'stock_quantity',nStock,'kg');await emit(nDevice,'ready',1,'bool');await emit(nDevice,'unit_price',.23,'EUR/kg');
   const waterResources=async()=>{const ts=time();await emit(tank,'tank_volume',waterStock,'m3',ts);await emit(tank,'pump_flow',750,'m3/h',ts);await emit(tank,'pump_ready',1,'bool',ts);};await waterResources();
   const temperature=async value=>{const ts=time(),r=await emitRaw(seedbed,'soil_temperature',value,'celsius',ts);previous=latest;latest={fact_id:r.obs,ts_ms:ts};return queued(seedbed,ts,r,[r.raw]);};
   await temperature(8);const initial=await temperature(9);
   const later=(fn,ms)=>timers.push(setTimeout(async()=>{if(!current()||finished)return;try{await fn();}catch(e){outcomes.push({status:'FIXTURE_ERROR',reason:String(e.message)});}},ms));
   const atDay=n=>new Date(Date.parse(calendar.start_day)+n*86400000).toISOString().slice(0,10);
   let dayIndex=0;
   const advance=async to=>{assert(to>dayIndex);while(dayIndex<to){assert(current());dayIndex++;modeledDay=atDay(dayIndex);const ts=time(),min=await emitRaw(station,'daily_min_temp_f',60,'degF',ts),max=await emitRaw(station,'daily_max_temp_f',76,'degF',ts);await queued(station,ts,min,[min.raw,max.raw]);}};
   const soil=async(pct,effectRef=null)=>{const ts=time();soilPct=pct;const r=await emitRaw(root,'soil_moisture',pct,'%VWC',ts),effect=effectRef?await emitRaw(root,'irrigation_effect_receipt',effectRef,'id',ts):null;latestSoil={fact_id:r.obs,ts_ms:ts};return queued(root,ts,r,[r.raw,...(effect?[effect.raw]:[])]);};
   // Independent pre-harvest sensors: do not derive moisture from the combine
   // receipt and do not send a harvest recommendation or a maturity result.
   const preharvest=async moistures=>{
    const send=async(device,values)=>{const ts=time(),raw=[];for(const [m,v] of values)raw.push(await emitRaw(device,m[0],v,m[1],ts));return queued(device,ts,raw[0],raw.map(x=>x.raw));};
    for(let i=0;i<moistures.length;i++)await send(meter,[[M.moisture,moistures[i]],[M.uncertainty,.3],[M.sample,'TEST_ONLY-kernel-'+i]]);
    await send(phenology,[[M.phenology,true]]);await send(access,[[M.access,true]]);
    await send(forecast,[[M.weather,true],[M.weatherStart,modeledDay+'T13:00:00.000Z'],[M.weatherEnd,modeledDay+'T16:00:00.000Z']]);
    await send(equipment,[[M.equipment,true],[M.equipmentStart,modeledDay+'T14:00:00.000Z'],[M.equipmentEnd,modeledDay+'T17:00:00.000Z']]);
   };
   const observeNTop=async()=>{
    // Independent direct modeled morphology inspection and lab sample. No
    // required N quantity, dose or application decision is emitted by a device.
    const send=async(device,values)=>{const ts=time(),raw=[];for(const [metric,unit,value] of values)raw.push(await emitRaw(device,metric,value,unit,ts));return queued(device,ts,raw[0],raw.map(x=>x.raw));};
    await send(nWeather,[['n_top_weather_access','bool',true],['n_top_window_start','epoch_ms',Date.now()],['n_top_window_end','epoch_ms',consent.valid_until_ms]]);
    await send(nLab,[['sample_nmin','kg_N/ha',80],['sample_depth_top','cm',0],['sample_depth_bottom','cm',60],['sample_row_distance','cm',17]]);
    await send(nAccess,[['n_top_trafficable','bool',true]]);
    return send(nStage,[['leaf_collar_count','count',4],['exceptionally_cold_wet_spring','bool',true],['low_mineralization_concern','bool',true]]);
   };
   const harvest=async(batch,mass,moisture,rate)=>{const ts=time();if(rate!==null)await emit(price,'grain_price',rate,'EUR/kg',ts);const token=await emitRaw(combine,'batch_token',batch,'batch_ref',ts),m=await emitRaw(combine,'grain_mass',mass,'kg',ts),h=await emitRaw(combine,'grain_moisture',moisture,'pct',ts);return queued(combine,ts,m,[token.raw,m.raw,h.raw]);};
   const harvestBindings=[{scope,program_fact_id,crop_code:'CORN',device_id:combine,source:origin,max_age_ms:3600000,mass_metric:'grain_mass',moisture_metric:'grain_moisture',batch_token_metric:'batch_token',price:{device_id:price,source:origin,max_age_ms:3600000,metric:'grain_price',currency:'EUR'}}];
   const waterGrant={scope,approval_ref:consent.approval_ref,grant_ref:'TEST_ONLY-virtual-same-season-water-policy',valid_until_ms:consent.valid_until_ms,modeled_window_duration_ms:12*3600000,evidence_class:'TEST_ONLY',source_lane:'SIMULATED_DEV_ONLY',physical_execution:false,production_hold:true,allowed_gross_depth_mm:30,area_m2:200000,efficiency:.8,water_price_currency:'EUR',water_price_per_m3:.23,resource_ref:'TEST_ONLY-virtual-reservoir',price_ref:'TEST_ONLY-virtual-price',binding_ref:'virtual-pump-binding',device_id:tank,valve_id:'virtual-valve'};
   // Independent synthetic policy catalogue, not a chosen cultivar or GDU
   // result. Product resolves the currently saved seed and Skill.
   const sign=v=>({...v,content_sha256:digest(v)});
   const thermalPolicy=(cultivar_id,maturity_gdu,status)=>{
    const available_at=calendar.start_day+'T00:00:00.000Z';
    const policy=sign({scope,program_fact_id,crop_code:'CORN',cultivar_id,test_only:true,source_lane:'SIMULATED_DEV_ONLY',formal_eligible:false,physical_execution:false,semantics:'VIRTUAL_CULTIVAR_THERMAL_POLICY_NOT_FIELD_QUALIFICATION',
     source_ref:'TEST_ONLY-virtual-cultivar-policy-'+cultivar_id,method_id:'CORN_BASE50_DAILY_EXTREMA_CAP86_FLOOR50_V1',available_at,policy:{maturity_gdu,conservative_r5_reference_min_remaining_gdu:400}});
    return sign({policy,version:'v1',status,valid_from:available_at,valid_until:calendar.end_day+'T23:59:59.000Z'});
   };
   const thermal_catalog=[thermalPolicy('TEST-CORN-OTHER',1450,'ACTIVE'),thermalPolicy('TEST-CORN-FAO',1600,'ACTIVE'),thermalPolicy('TEST-CORN-DISABLED',1500,'DISABLED')];
   const polygon=(await query('SELECT updated_ts_ms,polygon_geojson_json FROM public.field_polygon_v1 WHERE tenant_id=$1 AND field_id=$2',[scope.tenant_id,A])).rows[0];assert(polygon);
   // Independently admitted synthetic noncommercial rights and support, not
   // derived from sensor numbers or physical execution authorization.
   const source=sign({scope,program_fact_id,crop_code:'CORN',product_type:'GRAIN_MAIZE',cultivar_id:'TEST-CORN-FAO',region:'NL',boundary_sha256:digest(polygon),test_only:true,source_lane:'SIMULATED_DEV_ONLY',formal_eligible:false,physical_execution:false,
    source_ref:'TEST_ONLY-noncommercial-harvest-reference',semantics:'NONCOMMERCIAL_ISOLATED_REFERENCE_ADMISSION',source_manifest_sha256:NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_SHA256_V1,source_rights:'NONCOMMERCIAL_ONLY',noncommercial_use:true,rights_approved:true,
    rights_evidence_ref:'TEST_ONLY-owner-noncommercial-reference',rights_evidence_sha256:digest([consent.owner_ref,NL_GRAIN_MAIZE_TECHNICAL_HARVEST_SOURCE_SHA256_V1]),approved_at_ms:consent.created_at_ms,valid_until_ms:consent.valid_until_ms});
   const support=sign({scope,program_fact_id,calendar_sha256:calendarHash,source_admission_sha256:source.content_sha256,semantics:'INDEPENDENT_TEST_ONLY_PREHARVEST_SUPPORT',test_only:true,production_hold:true,physical_execution:false,source_lane:'SIMULATED_DEV_ONLY',formal_eligible:false,
    kernel:{device_id:meter,representative:true,direct_measurement:true,postharvest:false},phenology:{device_id:phenology,representative:true,direct_observation:true,postharvest:false},approved_at_ms:consent.created_at_ms,valid_until_ms:consent.valid_until_ms});
   const scenarioScience={thermal_catalog,harvest_reference:{source,support},
    async refreshPreseason({current,previous}){science.push(await pre.activateRaw(p,{current,previous}));lastPrepared=current.fact_id;},
    async refreshIrrigation({observation,modeledThermal}){
     const ev=await native.activateRaw(p,++sourceSequence,{...observation,modeledThermal});
     science.push(ev);waterScienceRef=observation.fact_id;console.log('D17_WATER_REFERENCE',modeledThermal.input.calendar.logical_as_of,ev.model_stage,ev.depletion_mm);
    },clearIrrigation(){waterScienceRef=null;native.clear();}};
   // Exogenous calendar, weather and deliveries. Modeled water receipts only
   // physically wet virtual soil; review/operation outcomes do not advance clock.
   const beginWorld=()=>{if(advanceStarted)return;advanceStarted=true;
    later(async()=>{
     await advance(12);notify?.(await observeNTop());
     later(async()=>{nStock=12000;await emit(nDevice,'stock_quantity',nStock,'kg');},4500);
     later(async()=>{await advance(80);notify?.(await soil(25));
      later(async()=>notify?.(await soil(23)),2500);
      later(async()=>{waterStock=7000;await waterResources();notify?.(latestSoil?.fact_id);},9500);
      later(async()=>notify?.(await soil(23)),19000);
      later(async()=>{waterStock=7000;await waterResources();notify?.(latestSoil?.fact_id);},25000);
      later(async()=>{await advance(91);await preharvest([36,34]);notify?.(await soil(25));
       later(async()=>{await advance(92);await preharvest([33,34]);notify?.(await soil(25));
        later(async()=>{notify?.(await harvest('TEST_ONLY-batch-01',50000,15,null));later(async()=>notify?.(await harvest('TEST_ONLY-batch-02',40000,14,.2)),2000);},4500);
       },4500);
      },39000);
     },10500);
    },1000);
   };
   const scenarioNutrition={test_only:true,source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,action_authority:false,
    site:{region:'NL',reference_applicability:'MAIZE_BROADCAST_REFERENCE_CONFIRMED'},
    fertilizer:{product_label:'TEST_ONLY 27% N',form:'MINERAL_SINGLE_N',n_mass_pct:27,p2o5_mass_pct:0,k2o_mass_pct:0,effective_n_fraction:1},
    credit_history:{basis:'BROADCAST_EQUIVALENT_EFFECTIVE_N_KG_HA',complete:true,excludes_sampled_n:true,residual_n_kg_ha:0,other_committed_effective_n_kg_ha:0},
    sample_support:sign({scope,program_fact_id,calendar_sha256:calendarHash,device_id:nLab,semantics:'INDEPENDENT_TEST_ONLY_N_SAMPLE_SUPPORT',test_only:true,source_lane:'SIMULATED_DEV_ONLY',production_hold:true,physical_execution:false,action_authority:false,representative:true,method:'DIRECT_MODELED_SOIL_SAMPLE',approved_at_ms:consent.created_at_ms,valid_until_ms:consent.valid_until_ms})};
   return {scenarioNutrition,scenarioScience,reader:{...service.readerConfig,planning:{mode:'TEST_ONLY',readSimulatedResources:readResources}},harvestObservation:{db:{query},bindings:harvestBindings},
    async refreshRawScience(journal){try{
     if(pending.length){const batch=pending.splice(0,128);try{await journal.admitCalendarEvents(batch,modeledDay);}catch(e){pending.unshift(...batch);throw e;}}
    }catch(e){const reason=String(e.message);if(!outcomes.some(o=>o.status==='SOURCE_ERROR'&&o.reason===reason)){outcomes.push({status:'SOURCE_ERROR',reason});console.error('D11_SOURCE_ERROR',reason,e.stack);}throw e;}},
    fieldWork:{ports:{db:{query},bindings:deviceBindings,readResources},async assertSourceCurrent(ref){return !sown&&current()&&!!latest&&lastPrepared===latest.fact_id&&(ref===latest.fact_id||ref===lastReceiptEvent&&lastReceiptSoil===latest.fact_id);},
     async emitModeledDeviceReceipt(work){assert(current());const d=work.device_id,ts=time(),unit=work.kind==='SOWING'?'seed':'kg',token=await emitRaw(d,'receipt_token',work.input_sha256,'sha256',ts),quantity=await emitRaw(d,'receipt_quantity',work.quantity,unit,ts);
      if(work.kind==='SOWING'){seedStock-=work.quantity;assert(seedStock>=0);await emit(seed,'stock_quantity',seedStock,'seed');}else{nStock-=work.quantity;assert(nStock>=0);await emit(nDevice,'stock_quantity',nStock,'kg');}
      lastReceiptEvent=await queued(d,ts,quantity,[token.raw,quantity.raw],work.kind==='SOWING'?'SOWING_RECEIPT':'OBSERVATION');lastReceiptSoil=latest.fact_id;if(work.kind==='SOWING'){sown=true;beginWorld();}rawReceipts.push({receipt_source:quantity.raw,kind:work.kind,source_event_ref:work.source_event_ref,modeled_day:modeledDay});console.log('D11_MODELED_WORK_RECEIPT',work.kind);return lastReceiptEvent;
     }},
    close:async()=>{finished=true;timers.forEach(clearTimeout);await service.close();},
    ports:{clock:Date.now,virtual:{clock:Date.now,grantCurrent:async g=>current()&&sown&&g.grant_ref===waterGrant.grant_ref&&await service.grantCurrent()},
      async resolveVirtualInputs(decision){if(!sown||!latestSoil||decision.source_event_ref!==latestSoil.fact_id||waterScienceRef!==latestSoil.fact_id)return null;
       const fresh=await service.readSnapshot(),m=fresh.production_plan.sources.current_science_preview.irrigation_method_comparison,selected=m?.options.find(x=>x.facility_ref==='test-facility'&&x.efficiency===.8);
       if(!selected||!Number.isFinite(selected.gross_upper_bound_mm)||!Number.isFinite(m.plan_daily_limit_mm))return null;
       const available=(await readResources({scope,program_fact_id,candidate_ids:['IRRIGATION_REVIEW']}))?.rows[0];if(!available)return null;
       return {bound:{program_fact_id:decision.program_fact_id,candidate_id:'IRRIGATION_REVIEW',action_authority:false,test_only:true,gross_upper_bound_mm:selected.gross_upper_bound_mm,plan_daily_limit_mm:m.plan_daily_limit_mm,facility_ref:selected.facility_ref},grant:{...waterGrant,flow_lpm:available.simulated_flow_m3_h*1000/60,available_water_m3:available.available_quantity}};
      },
      async applyModeledReceipt(receipt){assert(current());
       const prior=(await query("SELECT record_json FROM public.facts WHERE record_json->>'type'='raw_telemetry_v1' AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,device_id}'=$2 AND record_json#>>'{payload,metric}'='irrigation_effect_receipt' AND record_json#>>'{payload,value}'=$3 AND source=$4",[scope.tenant_id,root,receipt.receipt_id,origin])).rows;
       if(prior.length){assert.equal(prior.length,1);const ts=prior[0].record_json.payload.ts_ms,raw='raw_'+sha256([scope.tenant_id,root,'soil_moisture',ts].join('|')),ref='obs_'+sha256([scope.tenant_id,A,root,'soil_moisture',ts,raw].join('|'));const seen=(await query('SELECT fact_id FROM public.facts WHERE fact_id=$1',[ref])).rows;assert.equal(seen.length,1,'MODELED_EFFECT_RECEIPT_UNRESOLVED');return ref;}
       soilPct=Math.min(30,soilPct+receipt.simulation.effective_target_l/200000/10);waterStock-=receipt.cost.modeled_water_m3;await waterResources();const ref=await soil(soilPct,receipt.receipt_id);effects++;console.log('D11_MODELED_WATER_FEEDBACK',effects,soilPct);
       return ref;},
      subscribe(fn){notify=fn;fn(initial);later(async()=>fn(await temperature(12)),1800);return ()=>{notify=null;timers.forEach(clearTimeout);};},
      onOutcome(o){outcomes.push({status:o.status,reason:o.reason??null});if(o.reason&&!outcomes.slice(0,-1).some(x=>x.reason===o.reason))console.log('D17_MODELED_OUTCOME',o.reason);},onError(e){outcomes.push({status:'RUNTIME_ERROR',reason:String(e.message)});console.error('D12_RUNTIME_ERROR',String(e.message));}
    }};
  }};
 return {composition,setup,stats};
}
