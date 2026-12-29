import test from 'node:test';
import assert from 'node:assert/strict';
import {expiredUnclaimedMandatoryCoupledV1 as expired,sanitizedFullSeasonDiagnosticsV1 as sanitized} from './manager_registered_a_full_model_observer_v1.mjs';
test('immutable paired source window expiry only stops incompletely settled original scope, never updates the work authority',()=>{
 const source={schema:'geox.local-owner-manitoba-coupled-sowing-model-sources.v1',status:'ACTIVE',test_only:true,production_hold:true,physical_execution:false,action_authority:false,workspace_approval_ref:'owner',model_work_approval_ref:'joint',valid_until_ms:200,synchronized_model:{window:{start_ms:100,end_ms:180}},current_field:{window:{start_ms:90,end_ms:190}}};
 const owner={approval_ref:'owner',modeled_work:{generic_joint_side_band_p_approval_ref:'joint'}},c={WORK_CLAIM:1,WORK_RECEIPT:1,CHECKPOINT:10};
 assert(expired(source,owner,c,180));assert(!expired(source,owner,c,179));assert(!expired(source,owner,{...c,WORK_CLAIM:2},180));assert(!expired(source,owner,{...c,WORK_RECEIPT:0},180));assert(!expired({...source,action_authority:true},owner,c,180));assert(!expired({...source,workspace_approval_ref:'foreign'},owner,c,180));assert(!expired({...source,valid_until_ms:100},owner,c,180));
});

test('coupled release diagnostic retains exact reason budget and window but never arbitrary source bytes',()=>{
 const result=sanitized('LOCAL_COUPLED_SOWING_RELEASE_HOLD '+JSON.stringify({reason:'COUPLED_CURRENT_COMMON_WINDOW_OR_SOURCE_NOT_CURRENT',category:'MANITOBA_CURRENT_NUTRIENT_PROOF_REQUIRED',checked_at_ms:100,minimum_execution_budget_ms:80,reference_window:{start_ms:20,end_ms:160},private:'not permitted'}));
 assert.equal(result.observed_entries,1);assert.deepEqual(result.entries[0],{marker:'LOCAL_COUPLED_SOWING_RELEASE_HOLD',reason:'COUPLED_CURRENT_COMMON_WINDOW_OR_SOURCE_NOT_CURRENT',category:'MANITOBA_CURRENT_NUTRIENT_PROOF_REQUIRED',checked_at_ms:100,minimum_execution_budget_ms:80,reference_window:{start_ms:20,end_ms:160}});
});

test('coupled reprepare logs only typed exact comparison or actual reason and effective prepared deadline',()=>{const r=sanitized('LOCAL_COUPLED_WORK_REPREPARE '+JSON.stringify({reason:'MODELED_SOWING_EXECUTION_BUDGET_NOT_CURRENT',category:'PREPARATION_HOLD',checkpoint_revision:94,checked_at_ms:100,elapsed_ms:45,remaining_ms:80,minimum_execution_budget_ms:100,private:'private'}));assert.deepEqual(r.entries,[{marker:'LOCAL_COUPLED_WORK_REPREPARE',reason:'MODELED_SOWING_EXECUTION_BUDGET_NOT_CURRENT',category:'PREPARATION_HOLD',checkpoint_revision:94,checked_at_ms:100,elapsed_ms:45,remaining_ms:80,minimum_execution_budget_ms:100}]);});
