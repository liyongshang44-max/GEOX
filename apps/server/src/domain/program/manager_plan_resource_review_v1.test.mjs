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
