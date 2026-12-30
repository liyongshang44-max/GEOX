import test from 'node:test';
import assert from 'node:assert/strict';
import {digest,sha256} from '../src/domain/field/soil_csv_p2_v1.ts';
import {computeManagerProductionScienceReferenceV1} from '../src/domain/agronomy/manager-production-science-reference-v1.mjs';
import {evaluateProductionScienceV1} from '../src/domain/decision/manager_production_science_v1.ts';
import {GEOX_CBGV_NMIN_TARGET_METHOD_V1,resolveGeoxNminMethodProfileV1} from '../src/domain/agronomy/nl-maize-n-method-profiles-v1.mjs';
import {createPreseasonRawScienceFixture} from './manager_preseason_raw_science_fixture.mjs';
test('persisted raw seed-depth readings change readiness; separate lab evidence powers bounded N reference',async()=>{
 const t=Date.now()-10000, day=n=>new Date(t+n*86400000).toISOString().slice(0,10), scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'field'};
 const program={fact_id:'p1',source:'manager/field-program/v1',occurred_at:new Date(t-1000).toISOString(),payload:{...scope,program_id:'same-plan',season_id:'season',crop_code:'CORN',status:'DRAFT',targets:{yield_target_basis:{product_type:'GRAIN_MAIZE'},planned_area_ha:20}}};
 const seedHash=sha256('TEST_ONLY retained deterministic seed label bytes'),records=new Map(),device='TEST_ONLY-seedbed-scenario-probe';
 const evidence=()=>{const b={scope,program_fact_id:'p1',program_id:'same-plan',season_id:'season',decision_cutoff:new Date().toISOString(),semantics:'MANAGER_DECLARED_INPUT_TRACE_ONLY',test_only:true,action_authority:false,crop_code:'CORN',product_type:'GRAIN_MAIZE',seasonal_ref:{fact_id:'seed1',original_sha256:seedHash},seed:{crop_code:'CORN',variety_name:'synthetic maize',lot_code:'lot1',supplier:'fixture',source_kind:'RETAINED_ORIGINAL',original_sha256:seedHash,maturity_system:'FAO',maturity_value:'220'}};return {...b,input_sha256:digest(b)};};
 function sensor(ts_ms,value){
  const telem=sha256(['t',device,'soil_temperature',ts_ms].join('|')),rawId='raw_'+telem,fact_id='obs_'+sha256(['t','field',device,'soil_temperature',ts_ms,rawId].join('|'));
  const shared={metric:'soil_temperature',value,unit:'°C',source_lane:'SIMULATED_DEV_ONLY',is_simulated:true,formal_eligible:false};
  records.set(rawId,{type:'raw_telemetry_v1',entity:{tenant_id:'t',device_id:device},payload:{...shared,telemetry_id:telem,ts_ms}});
  records.set(fact_id,{type:'device_observation_v1',entity:{...scope,device_id:device},payload:{...shared,observed_at_ts_ms:ts_ms,source_fact_id:rawId,quality_flags:['OK']}});
  return {fact_id,ts_ms};
 }
 const opts={A:'field',profile:{scope},expires:new Date(t+86400000).toISOString(),query:async(sql,args)=>{
  if(sql.includes('field_season_index_v1'))return {rows:[{start_date:day(-1),end_date:day(20)}]};
  if(sql.includes('device_binding_index_v1'))return {rows:[{field_id:'field',bound_ts_ms:1}]};
  if(sql.startsWith('SELECT record_json'))return {rows:records.has(args[0])?[{record_json:records.get(args[0])}]:[]};
  throw Error(sql);
 }};
 const f=createPreseasonRawScienceFixture(opts),r8=sensor(t,8),r9=sensor(t+1,9),r12=sensor(t+2,12);
 let trace=await f.activateRaw(program,{previous:r8,current:r9});assert.deepEqual(trace.temperature_veto,['SOIL_TOO_COLD']);
 const ev=evidence(),cold=await f.readProductionScienceInputs(scope,program,ev,null,'CAPTURE');
 const savedCold=await evaluateProductionScienceV1(scope,program,ev,null,f.readProductionScienceInputs);
 const c=savedCold.result;
 assert.equal(c.results.sowing.sowing_readiness,'WAIT_OR_CHECK');
 assert.equal(c.results.sowing.candidate_windows.length,0);
 assert.equal(c.results.nitrogen.status,'REFERENCE_N_BUDGET');
 assert.equal(c.results.nitrogen.candidate.effective_n_kg_ha,110);
 assert(c.candidates.some(v=>v.candidate_id==='N_BASE_REFERENCE'&&v.action_authority===false));
 const modern=structuredClone(cold.inputs),profile=resolveGeoxNminMethodProfileV1('NMIN_CACL2_0_01M'),target=GEOX_CBGV_NMIN_TARGET_METHOD_V1;
 Object.assign(modern.nitrogen.site,{source_catalog_version:'GEOX_PRODUCTION_KNOWLEDGE_CATALOG_V2',source_id:target.source_id,source_version:target.source_version,source_url:target.source_url,source_rights_status:'ADVICE_REUSE_ALLOWED_WITH_ATTRIBUTION',source_method_profiles:[profile]});
 Object.assign(modern.nitrogen.soil,{method:profile.code,method_profile_id:profile.id,method_profile_sha256:profile.profile_sha256});
 const blocked=computeManagerProductionScienceReferenceV1(program,ev,modern);
 assert.equal(blocked.results.nitrogen.status,'NOT_EVALUATED');
 assert.equal(blocked.results.nitrogen.reason,'NMIN_METHOD_CROSSWALK_NOT_ESTABLISHED');
 assert(!blocked.candidates.some(v=>v.candidate_id==='N_BASE_REFERENCE'));

 trace=await f.activateRaw(program,{previous:r9,current:r12});assert.deepEqual(trace.temperature_veto,[]);
 const warm=await f.readProductionScienceInputs(scope,program,evidence(),null,'CAPTURE');
 const w=computeManagerProductionScienceReferenceV1(program,evidence(),warm.inputs);
 assert.equal(w.results.sowing.sowing_readiness,'CONDITIONAL_WINDOW_AVAILABLE');assert.equal(w.results.sowing.candidate_windows.length,1);
 assert.equal(w.results.sowing.candidate_windows[0].evidence_kind,'ISOLATED_FIXTURE');
 assert.equal(w.results.sowing.measure.seed_rate_seeds_per_ha,c.results.sowing.measure.seed_rate_seeds_per_ha);
 assert.equal(w.results.sowing.action_authority,false);
 const restored=createPreseasonRawScienceFixture({...opts,restoredTestState:f.exportTestState()});
 assert.deepEqual((await restored.readProductionScienceInputs(scope,program,ev,null,'REPLAY',cold.selection)).inputs,cold.inputs);
 const replay=await evaluateProductionScienceV1(scope,program,ev,null,restored.readProductionScienceInputs,savedCold,'REPLAY');assert.equal(replay.result_sha256,savedCold.result_sha256);
 assert.equal(await restored.readProductionScienceInputs({...scope,field_id:'other'},program,evidence(),null,'CURRENT'),null);
 await assert.rejects(()=>f.activateRaw(program,{previous:r12,current:r9}));
 // A reviewed density/depth reference is not a timing method; no bypass.
 const s=structuredClone(warm.inputs),site=s.sowing.site,review={schema:'GEOX_REVIEWED_CUSTOMER_SOWING_V1',scope,season_id:'season',fact_id:'pdf1',issued_at:program.occurred_at,review_ref:'review1',original_sha256:seedHash,source_id:'TEST_ONLY-pdf',source_version:'1',source_locator:'p1',region:'NL',crop_code:'CORN',product_type:'GRAIN_MAIZE',variety_name:'synthetic maize',season_start_date:site.season_start_date,season_end_date:site.season_end_date,soil_texture:'HEAVY_CLAY_LOAM',high_drying_and_anchorage_risk:null,density:{basis:'SOWN_SEEDS_PER_HA',range:[80000,85000]},depth_cm:[3,4]};
 s.sowing.reviewed_reference={...review,content_sha256:digest(review)};
 const reviewed=computeManagerProductionScienceReferenceV1(program,evidence(),s);
 assert.equal(reviewed.results.sowing.sowing_readiness,'WAIT_OR_CHECK');
 assert(reviewed.results.sowing.missing_inputs.includes('REVIEWED_SOWING_WINDOW_METHOD_NOT_ESTABLISHED'));
});
