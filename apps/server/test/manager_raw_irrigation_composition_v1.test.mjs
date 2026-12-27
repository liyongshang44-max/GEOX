import test from 'node:test';
import assert from 'node:assert/strict';
import {sha256} from '../src/domain/field/soil_csv_p2_v1.ts';
import {nativeScienceJourneyFixture} from './manager_native_science_journey_fixture.mjs';
import {evaluateMaizeIrrigationReferenceV1} from '../src/domain/agronomy/maize-irrigation-reference-v1.mjs';
test('raw persisted moisture reaches thermal/Kc and water balance then existing irrigation consumer',async()=>{
 const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'field'};
 const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
 const program={fact_id:'program-f',source:'manager/field-program/v1',occurred_at:new Date(Date.now()-1000).toISOString(),payload:{...scope,season_id:'season',crop_code:'CORN',status:'DRAFT',variety_code:'TEST_ONLY-corn',manager_reported_sowing:{earliest_date:day(-80),latest_date:day(-80)},targets:{yield_target_basis:{product_type:'GRAIN_MAIZE'},planned_area_ha:20}}};
 let raw,obs,obsId;
 const native=nativeScienceJourneyFixture({A:'field',profile:{scope},subject:'s',expires:new Date(Date.now()+86400000).toISOString(),query:async(sql,args)=>{
  if(sql.includes('field_season_index_v1'))return {rows:[{start_date:day(-80),end_date:day(20)}]};
  if(sql.includes('field_polygon_v1'))return {rows:[{updated_ts_ms:1,polygon_geojson_json:{type:'Polygon'}}]};
  if(sql.includes('device_binding_index_v1'))return {rows:[{field_id:'field',bound_ts_ms:1}]};
  if(sql.startsWith('SELECT record_json'))return {rows:[{record_json:args[0]===obsId?obs:raw}]};
  return {rows:[]};
 }});
 async function run(n,percent){
  const ts=Date.now();
  const device='TEST_ONLY-rootzone-scenario-probe',telemetry=sha256(['t',device,'soil_moisture',ts].join('|')),rawId='raw_'+telemetry;obsId='obs_'+sha256(['t','field',device,'soil_moisture',ts,rawId].join('|'));
  raw={type:'raw_telemetry_v1',entity:{tenant_id:'t',device_id:device},payload:{telemetry_id:telemetry,metric:'soil_moisture',value:percent,ts_ms:ts,source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false}};
  obs={type:'device_observation_v1',entity:{...scope,device_id:'TEST_ONLY-rootzone-scenario-probe'},payload:{metric:'soil_moisture',value:percent,unit:'%VWC',source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,observed_at_ts_ms:ts,source_fact_id:rawId,quality_flags:['OK']}};
  await native.activateRaw(program,n,{fact_id:obsId,ts_ms:ts});
  const s=native.exportTestState().rawResults.at(-1)[1];
  const ref=evaluateMaizeIrrigationReferenceV1({test_only:true,program,scope:s.context.scope,decision_cutoff:new Date().toISOString(),context:s.context});
  assert.equal(ref.status,'REFERENCE_EVALUATED',JSON.stringify(ref.reasons));
  assert.equal(s.stage.resolved_biological_stage,'R5_DENT_OR_LATER_PRE_R6_MODEL_ESTIMATE');assert.equal(s.kc.kc,0.6);assert.equal(s.trajectory.length,72);assert(s.thermal_bounds.lower_gdu>0);
  return ref;
 }
 assert.equal((await run(1,25)).candidate_work.length,0);
 const dry=await run(2,23);assert.equal(dry.candidate_work.length,1);assert(dry.method_comparison.options[0].gross_upper_bound_mm>30);
 assert.equal((await run(3,25.4)).candidate_work.length,0);
});
