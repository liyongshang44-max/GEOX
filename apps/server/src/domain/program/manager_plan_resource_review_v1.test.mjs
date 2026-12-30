import test from 'node:test';
import assert from 'node:assert/strict';
import {compareDeclaredResourceWindowV1 as compare,planResourceAdvisoryV1 as review} from './manager_plan_resource_review_v1.ts';
const no = {personnel_equipment_candidates: [], water_candidates: []};
test('already captured personnel conflict is visible in plan-phase review',()=>{
 const comparison={...no,personnel_equipment_candidates:[{window_status:'DECLARED_COMMITMENT_OVERLAP',measure_fit:'DECLARED_MEASURE_MATCH'}]};
 assert.equal(review(comparison,'CURRENT_RESOURCE_VERSION'),'RESOURCE_WINDOW_REVIEW');
 assert.equal(review({...no,personnel_equipment_candidates:[{window_status:'DECLARED_AVAILABLE_OVERLAP_ONLY',measure_fit:'DECLARED_MEASURE_MATCH'}]},'RESOURCE_SOURCE_CHANGED'),null);
 assert.equal(review({...no,personnel_equipment_candidates:[{window_status:'DECLARED_COMMITMENT_OVERLAP',measure_fit:'DECLARED_MEASURE_MISMATCH'}]},'CURRENT_RESOURCE_VERSION'),null);
});
test('already captured equipment maintenance and single-facility quota are advisory',()=>{
 assert.equal(review({...no,personnel_equipment_candidates:[{window_status:'DECLARED_EQUIPMENT_NOT_READY',measure_fit:'MEASURE_FIT_UNKNOWN'}]},'CURRENT_RESOURCE_VERSION'),'RESOURCE_WINDOW_REVIEW');
 assert.equal(review({...no,water_candidates:[{window_status:'DECLARED_COMMITMENT_OVERLAP',quota_status:'DEMAND_UNKNOWN'}]},'CURRENT_RESOURCE_VERSION'),'RESOURCE_WINDOW_REVIEW');
 assert.equal(review({...no,water_candidates:[{window_status:'NOT_ESTABLISHED',quota_status:'EXCEEDS_DECLARED_TOTAL_QUOTA'}]},'CURRENT_RESOURCE_VERSION'),'WATER_QUOTA_REVIEW');
 assert.equal(review({...no,water_candidates:[{window_status:'NOT_ESTABLISHED',quota_status:'DEMAND_UNKNOWN'}]},'CURRENT_RESOURCE_VERSION'),null);
});
test('no longer readable captured resource requires manager recheck without data exposure',()=>{
 assert.equal(review(null,'NOT_AUTHORIZED'),'RESOURCE_RECHECK_REQUIRED');
 assert.equal(review(null,'RESOURCE_SOURCE_MISSING'),'RESOURCE_RECHECK_REQUIRED');
 assert.equal(review(null,'NOT_CAPTURED'),null);
});

test('adjacent availability covers inclusive UTC dates, but gaps and edge-only contact do not',()=>{
 const window={start_date:'2026-12-23',end_date:'2026-12-24'};
 const slot=(start,end,status='AVAILABLE')=>({start,end,status});
 const early=slot('2026-12-23T00:00:00Z','2026-12-24T00:00:00Z');
 const late=slot('2026-12-24T00:00:00Z','2026-12-25T00:00:00Z');
 assert.equal(compare(window,[late,early]),'DECLARED_AVAILABLE_OVERLAP_ONLY');
 assert.equal(compare(window,[early]),'DECLARED_PARTIAL_AVAILABILITY');
 assert.equal(compare(window,[early,{...late,start:'2026-12-24T00:01:00Z'}]),'DECLARED_PARTIAL_AVAILABILITY');
 assert.equal(compare(window,[slot('2026-12-25T00:00:00Z','2026-12-26T00:00:00Z')]),'NO_DECLARED_AVAILABLE_OVERLAP');
 assert.equal(compare(window,[early,late,slot('2026-12-24T08:00:00Z','2026-12-24T09:00:00Z','UNAVAILABLE')]),'DECLARED_UNAVAILABLE_OVERLAP');
 assert.equal(compare(window,[]),'NOT_ESTABLISHED');
 assert.equal(compare(null,[early]),'NOT_ESTABLISHED');
});
test('personnel and water coverage reach the same plan-phase advisory, not an assignment',()=>{
 for(const window_status of ['DECLARED_PARTIAL_AVAILABILITY','NO_DECLARED_AVAILABLE_OVERLAP','DECLARED_UNAVAILABLE_OVERLAP']){
  assert.equal(review({...no,personnel_equipment_candidates:[{window_status,measure_fit:'DECLARED_MEASURE_MATCH'}]},'CURRENT_RESOURCE_VERSION'),'RESOURCE_WINDOW_REVIEW');
  assert.equal(review({...no,water_candidates:[{window_status,quota_status:'DEMAND_UNKNOWN'}]},'CURRENT_RESOURCE_VERSION'),'RESOURCE_WINDOW_REVIEW');
 }
 assert.equal(review({...no,water_candidates:[{window_status:'DECLARED_WATER_VALIDITY_NOT_COVERED',quota_status:'VALIDITY_UNCONFIRMED'}]},'CURRENT_RESOURCE_VERSION'),'RESOURCE_WINDOW_REVIEW');
 assert.equal(review({...no,water_candidates:[{window_status:'NOT_ESTABLISHED',quota_status:'QUOTA_WINDOW_NOT_COVERED'}]},'CURRENT_RESOURCE_VERSION'),'RESOURCE_WINDOW_REVIEW');
 assert.equal(review({...no,water_candidates:[{window_status:'NOT_ESTABLISHED',quota_status:'VALIDITY_UNCONFIRMED'}]},'CURRENT_RESOURCE_VERSION'),null);
});

import {projectManagerAffectedWorkV1 as affected} from './manager_plan_resource_review_v1.ts';
const measure={kind:'BASE_FERTILIZATION',area_ha:20,product_label:'TEST_ONLY N',product_rate_kg_per_ha:407.41};
const bound={fact_id:'work-n',program_fact_id:'p1',basis_fact_id:'b1',status:'CURRENT_VERSION_DRAFT',manager_review_status:'OPEN',action_authority:false,measure,
 resource_review:{status:'CURRENT_RESOURCE_VERSION'},resource_comparison:null,source_binding:{science_candidate_id:'N_BASE_REFERENCE',program_fact_id:'p1',basis_fact_id:'b1',action_authority:false}};
const candidate=(m=measure)=>({candidate_id:'N_BASE_REFERENCE',measure:m,action_authority:false});
const preview=(c=[candidate()])=>({status:'CURRENT_REFERENCE_PREVIEW',action_authority:false,persisted:false,test_only:true,production_eligible:false,candidates:c});
test('same work is unaffected by version alone; changed comparable reference is targeted',()=>{
 assert.deepEqual(affected('p1',[{...bound,resource_review:{status:'RESOURCE_SOURCE_CHANGED'}}],preview()),[]);
 const rows=affected('p1',[bound,{...bound,fact_id:'old',program_fact_id:'p0'},{...bound,fact_id:'done',manager_review_status:'COMPLETED_REPORTED'}],preview([candidate({...measure,product_rate_kg_per_ha:333.33})]));
 assert.deepEqual(rows,[{work_fact_id:'work-n',program_fact_id:'p1',basis_fact_id:'b1',kind:'BASE_FERTILIZATION',window:null,reasons:['FERTILIZER_REFERENCE_CHANGED'],action_authority:false}]);
});
test('withdrawn or ambiguous support is a recheck, never a zero requirement',()=>{
 for(const p of [null,preview([]),preview([candidate(),candidate()])])
  assert.deepEqual(affected('p1',[bound],p)[0].reasons,['SCIENCE_SUPPORT_RECHECK']);
 assert.deepEqual(affected('p1',[{...bound,source_binding:{...bound.source_binding,basis_fact_id:'other'}}],null),[]);
});
test('irrigation threshold below is a recheck; resource conflict is independently targeted',()=>{
 const ir={...bound,fact_id:'work-water',measure:{kind:'IRRIGATION'},source_binding:{...bound.source_binding,science_candidate_id:'IRRIGATION_REVIEW'}};
 const days={irrigation_days:[{threshold_status:'BELOW_RAW',depletion_mm:50,raw_mm:60}]};
 assert.deepEqual(affected('p1',[ir],{...preview([]),reference_summary:days})[0].reasons,['IRRIGATION_THRESHOLD_RECHECK']);
 const resource={...no,water_candidates:[{window_status:'DECLARED_COMMITMENT_OVERLAP',quota_status:'DEMAND_UNKNOWN'}]};
 assert.deepEqual(affected('p1',[{...ir,source_binding:null,resource_comparison:resource}],null)[0].reasons,['RESOURCE_WINDOW_REVIEW']);
 assert.deepEqual(affected('p1',[{...ir,source_binding:null,resource_comparison:null,resource_review:{status:'NOT_AUTHORIZED'}}],null)[0].reasons,['RESOURCE_RECHECK_REQUIRED']);
});

import {overlapsSowingWorkDateV1 as overlaps} from './manager_plan_resource_review_v1.ts';
test('lost original condition-window support targets only the relevant saved sowing work',()=>{
 const sow={...bound,fact_id:'work-sow',measure:{kind:'SOWING',area_ha:20,seed_rate_seeds_per_ha:85000,depth_cm:4},window:{start_date:'2027-04-06',end_date:'2027-04-06'},source_binding:{...bound.source_binding,science_candidate_id:'SOWING_REFERENCE'}};
 const sc=preview([{candidate_id:'SOWING_REFERENCE',measure:sow.measure,action_authority:false}]);
 const april6={start:'2027-04-06T08:00:00.000Z',end:'2027-04-06T09:00:00.000Z'};
 const april7={start:'2027-04-07T08:00:00.000Z',end:'2027-04-07T09:00:00.000Z'};
 const timing=current_windows=>({original_support_by_work:new Map([['work-sow',true]]),current_windows});
 assert.deepEqual(affected('p1',[sow],sc,timing([april6])),[]);
 for(const windows of [[],[april7]]){
  const rows=affected('p1',[sow,{...sow,fact_id:'other-work'},{...sow,fact_id:'old',program_fact_id:'p0'},{...sow,fact_id:'done',feedback:{done:true}}],sc,timing(windows));
  assert.deepEqual(rows,[{work_fact_id:'work-sow',program_fact_id:'p1',basis_fact_id:'b1',kind:'SOWING',window:sow.window,reasons:['SOWING_WINDOW_RECHECK'],action_authority:false}]);
 }
 assert.deepEqual(affected('p1',[sow],sc,timing([april6])),[]);
 assert.deepEqual(affected('p1',[sow],sc,{original_support_by_work:new Map([['work-sow',false]]),current_windows:[]}),[]);
 assert.deepEqual(affected('p1',[sow],sc,{original_support_by_work:new Map(),current_windows:[]}),[]);
 assert.equal(overlaps(sow.window,[{start:'2027-04-05T23:00:00.000Z',end:'2027-04-06T00:00:00.000Z'}]),false);
 assert.equal(overlaps(sow.window,[{start:'2027-04-06T23:00:00.000Z',end:'2027-04-07T00:00:00.000Z'}]),true);
 assert.equal(overlaps({start_date:'2027-02-30',end_date:'2027-03-02'},[april6]),false);
 assert.equal(overlaps({start_date:'2027-04-06',end_date:'2027-04-05'},[april6]),false);
});

import {evaluateNlGrainMaizeSowingV1} from '../agronomy/nl-grain-maize-sowing-v1.mjs';
import {currentSowingWindows} from '../../routes/manager_decision_workbench_v1.ts';
import {digest} from '../field/soil_csv_p2_v1.ts';
test('real isolated ADR sowing result loses date support when rain access changes or window moves',()=>{
 const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s'},cutoff='2027-04-05T00:00:00.000Z';
 const program={fact_id:'p1',source:'manager/field-program/v1',occurred_at:cutoff,payload:{...scope,program_id:'program1',status:'DRAFT',crop_code:'CORN',targets:{planned_area_ha:20,yield_target_basis:{product_type:'GRAIN_MAIZE'}}}};
 const a='a'.repeat(64),e={scope,program_fact_id:'p1',program_id:'program1',season_id:'s',decision_cutoff:cutoff,semantics:'MANAGER_DECLARED_INPUT_TRACE_ONLY',test_only:true,action_authority:false,crop_code:'CORN',product_type:'GRAIN_MAIZE',seasonal_ref:{fact_id:'seed1',original_sha256:a},seed:{crop_code:'CORN',variety_name:'synthetic',lot_code:'lot1',supplier:'fixture',source_kind:'RETAINED_ORIGINAL',original_sha256:a,maturity_system:'FAO',maturity_value:'220'}};
 const evidence={...e,input_sha256:digest(e)},ref={scope,season_id:'s',fact_id:'source1',content_sha256:a,issued_at:cutoff};
 const site={...ref,region:'NL',reference_applicability:'REFERENCE_DOMAIN_MATCHED',season_start_date:'2027-04-01',season_end_date:'2027-10-01',texture:'HEAVY_CLAY_LOAM'};
 const condition={...ref,evidence_kind:'FIELD_FORECAST',start:'2027-04-06T08:00:00.000Z',end:'2027-04-06T09:00:00.000Z',valid_until:'2027-04-07T12:00:00.000Z',depth_cm:3.5,soil_temperature_c:13,previous_soil_temperature_c:12,seedbed_fine:true,trafficable:true,moist_seed_zone:true,no_frost_risk:true,no_rain_access_risk:true};
 const evaluate=c=>evaluateNlGrainMaizeSowingV1({test_only:true,program,evidence,site,conditions:[c]});
 const original=evaluate(condition);assert.equal(original.status,'REFERENCE_CANDIDATE');assert.equal(original.candidate_windows.length,1);
 const w={...bound,fact_id:'sow',measure:original.measure,window:{start_date:'2027-04-06',end_date:'2027-04-06'},source_binding:{...bound.source_binding,science_candidate_id:'SOWING_REFERENCE'}};
 const validWindows=r=>currentSowingWindows(r,scope,'p1',site.season_start_date,site.season_end_date,Date.parse(cutoff));
 const supports=overlaps(w.window,validWindows(original));assert.equal(supports,true);
 const rows=r=>affected('p1',[w],preview([{candidate_id:'SOWING_REFERENCE',measure:r.measure,action_authority:false}]),{original_support_by_work:new Map([['sow',supports]]),current_windows:validWindows(r)});
 assert.deepEqual(rows(original),[]);
 const rainy=evaluate({...condition,no_rain_access_risk:false});assert.deepEqual(rainy.measure,original.measure);assert.ok(rainy.reasons.includes('NO_SUPPORTED_SOWING_WINDOW'));assert.deepEqual(rows(rainy)[0].reasons,['SOWING_WINDOW_RECHECK']);
 const moved=evaluate({...condition,start:'2027-04-07T08:00:00.000Z',end:'2027-04-07T09:00:00.000Z'});assert.equal(moved.candidate_windows.length,1);assert.deepEqual(rows(moved)[0].reasons,['SOWING_WINDOW_RECHECK']);
 assert.deepEqual(rows(original),[]);
 assert.deepEqual(validWindows({...original,scope:{...scope,field_id:'foreign'}}),[]);
});
