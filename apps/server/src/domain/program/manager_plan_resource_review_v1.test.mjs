import test from 'node:test';
import assert from 'node:assert/strict';
import {planResourceReviewReasonV1 as review} from './manager_plan_resource_review_v1.ts';
const no = {personnel_equipment_candidates: [], water_candidates: []};
test('already captured personnel conflict is visible in plan-phase review',()=>{
 const comparison={...no,personnel_equipment_candidates:[{window_status:'DECLARED_COMMITMENT_OVERLAP',measure_fit:'DECLARED_MEASURE_MATCH'}]};
 assert.equal(review(comparison,'CURRENT_RESOURCE_VERSION'),'RESOURCE_WINDOW_REVIEW');
 assert.equal(review({...no,personnel_equipment_candidates:[{window_status:'DECLARED_AVAILABLE_OVERLAP_ONLY',measure_fit:'DECLARED_MEASURE_MATCH'}]},'RESOURCE_SOURCE_CHANGED'),'RESOURCE_CHANGED');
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
