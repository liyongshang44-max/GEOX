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
