import test from 'node:test';
import assert from 'node:assert/strict';
import {sha256} from '../src/domain/field/soil_csv_p2_v1.ts';
import {buildIngressPhysicalQcSnapshotV1} from '../src/evidence/ingress_physical_qc_snapshot_v1.ts';
import {semanticHashV1} from '../src/domain/twin_runtime/canonical_identity_v1.ts';
import {nativeScienceJourneyFixture} from './manager_native_science_journey_fixture.mjs';
import {evaluateMaizeIrrigationReferenceV1} from '../src/domain/agronomy/maize-irrigation-reference-v1.mjs';
test('raw persisted moisture reaches thermal/Kc and water balance then existing irrigation consumer',async()=>{
 const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'field'};
 const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
 const program={fact_id:'program-f',source:'manager/field-program/v1',occurred_at:new Date(Date.now()-1000).toISOString(),payload:{...scope,season_id:'season',crop_code:'CORN',status:'DRAFT',variety_code:'TEST_ONLY-corn',manager_reported_sowing:{earliest_date:day(-80),latest_date:day(-80)},targets:{yield_target_basis:{product_type:'GRAIN_MAIZE'},planned_area_ha:20}}};
 let raw,obs,rawId,obsId;
 const native=nativeScienceJourneyFixture({A:'field',profile:{scope},subject:'s',expires:new Date(Date.now()+86400000).toISOString(),query:async(sql,args)=>{
  if(sql.includes('field_season_index_v1'))return {rows:[{start_date:day(-80),end_date:day(20)}]};
  if(sql.includes('field_polygon_v1'))return {rows:[{updated_ts_ms:1,polygon_geojson_json:{type:'Polygon'}}]};
  if(sql.includes('device_binding_index_v1')){assert.deepEqual(args,['t','TEST_ONLY-rootzone-scenario-probe']);return {rows:[{field_id:'field',bound_ts_ms:1}]};}
  if(sql.startsWith('SELECT')&&sql.includes('FROM public.facts')){
   const id=args[0],record_json=id===obsId?obs:id===rawId?raw:null;
   return {rows:record_json?[{fact_id:id,source:id===rawId?'TEST_ONLY-mcft-simulator':'simulator',occurred_at:raw.occurred_at,record_json}]:[]};
  }
  return {rows:[]};
 }});
 async function run(n,percent){
  const ts=Date.now();
  const device='TEST_ONLY-rootzone-scenario-probe',telemetry=sha256(['t',device,'soil_moisture',ts].join('|'));rawId='raw_'+telemetry;obsId='obs_'+sha256(['t','field',device,'soil_moisture',ts,rawId].join('|'));
  const flags={source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false,evidence_level:'DEBUG'};
  raw={type:'raw_telemetry_v1',schema_version:1,occurred_at:new Date(ts).toISOString(),entity:{tenant_id:'t',device_id:device},payload:{...flags,telemetry_id:telemetry,metric:'soil_moisture',value:percent,unit:'%VWC',ts_ms:ts,source:'TEST_ONLY-mcft-simulator'}};
  obs={type:'device_observation_v1',entity:{...scope,device_id:device},payload:{...flags,metric:'soil_moisture',value:percent,unit:'%VWC',observed_at_ts_ms:ts,source_fact_id:rawId,quality_flags:['OK'],
   ingress_physical_qc:buildIngressPhysicalQcSnapshotV1({source_fact_id:rawId,metric:'soil_moisture',value:percent,unit:'%VWC'})}};
  await native.activateRaw(program,n,{fact_id:obsId,ts_ms:ts});
  const s=native.exportTestState().rawResults.at(-1)[1];
  assert.deepEqual(s.state.observation,{ref:'test:'+obsId,hash:semanticHashV1(obs)});
  assert.deepEqual(s.state.raw_observation_origin,{ref:'test:'+rawId,hash:semanticHashV1(raw)});
  assert.equal(s.state.observation_support_binding.ref,'test:virtual-rootzone-installation');
  const ref=evaluateMaizeIrrigationReferenceV1({test_only:true,program,scope:s.context.scope,decision_cutoff:new Date().toISOString(),context:s.context});
  assert.equal(ref.status,'REFERENCE_EVALUATED',JSON.stringify(ref.reasons));
  assert.equal(s.stage.resolved_biological_stage,'R5_DENT_OR_LATER_PRE_R6_MODEL_ESTIMATE');assert.equal(s.kc.kc,0.6);assert.equal(s.trajectory.length,72);assert(s.thermal_bounds.lower_gdu>0);
  return ref;
 }
 assert.equal((await run(1,25)).candidate_work.length,0);
 const dry=await run(2,23);assert.equal(dry.candidate_work.length,1);assert(dry.method_comparison.options[0].gross_upper_bound_mm>30);
 assert.equal((await run(3,25.4)).candidate_work.length,0);
});
