import test from 'node:test';
import assert from 'node:assert/strict';
import {expiredUnclaimedMandatoryCoupledV1 as expired,sanitizedFullSeasonDiagnosticsV1 as sanitized,observedFullSeasonProgressSummaryV1 as summary,observedCoupledReprepareProgressV1 as coupledProgress,observedCoupledPreclaimProgressV1 as preclaimProgress} from './manager_registered_a_full_model_observer_v1.mjs';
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

test('live independent progress is count-only, omits identities and does not invent authorization',()=>{
 const p={at_ms:100,checkpoint_revision:94,counts:{CHECKPOINT:94,WORK_CLAIM:2,WORK_RECEIPT:1,CLAIM:0,HARVEST_MODEL_CLAIM:-1,PRIVATE_KEY:123},source_event_ref:'private-source',reason:'PRIVATE_RAW_REASON',plan_lines:[{candidate_id:'SECRET'}],terminal_reason:null};
 assert.deepEqual(summary(p,null),{test_only:true,production_hold:true,physical_execution:false,observed_at_ms:100,checkpoint_revision:94,counts:{CHECKPOINT:94,WORK_CLAIM:2,WORK_RECEIPT:1,CLAIM:0,RECEIPT:0,HARVEST_MODEL_CLAIM:null,HARVEST_MODEL_EFFECT:0,HARVEST_OBSERVATION:0},durable_authorization_count:null,terminal_observed:false});
 const end=summary({...p,terminal_reason:'MODEL_SEASON_COMPLETION_REFERENCE'},{durable_authorization_count:1,consent_fact_refs:['private']});
 assert.equal(end.durable_authorization_count,1);assert.equal(end.terminal_observed,true);assert(!JSON.stringify(end).includes('private'));
 assert.equal(summary({},null).counts.WORK_CLAIM,null);
});


test('new coupled typed diagnostics report current durable counts only, never prove claims or outcome',()=>{
 const seen=new Set(),base={reason:'MODELED_SOWING_EXECUTION_BUDGET_NOT_CURRENT',category:'PREPARATION_HOLD',checkpoint_revision:74,checked_at_ms:100,remaining_ms:668555,minimum_execution_budget_ms:677769,elapsed_ms:123,test_only:true,action_authority:false,private_scope:'private-scope',receipt_id:'private-id'};
 const progress={at_ms:101,counts:{CHECKPOINT:74,WORK_CLAIM:2,WORK_RECEIPT:1},source_event_ref:'private-source'};
 const log=x=>sanitized('LOCAL_COUPLED_WORK_REPREPARE '+JSON.stringify(x));
 const [observed]=coupledProgress(log(base),progress,seen);
 assert.deepEqual(observed,{test_only:true,production_hold:true,physical_execution:false,diagnostic_only:true,independent_claim_or_outcome_proof:false,reason:base.reason,category:base.category,checkpoint_revision:74,checked_at_ms:100,remaining_ms:668555,minimum_execution_budget_ms:677769,elapsed_ms:123,durable_counts_observed_at_ms:101,durable_counts:{CHECKPOINT:74,WORK_CLAIM:2,WORK_RECEIPT:1,CLAIM:0,RECEIPT:0,HARVEST_MODEL_CLAIM:0,HARVEST_MODEL_EFFECT:0,HARVEST_OBSERVATION:0}});
 assert(!JSON.stringify(observed).includes('private'));
 assert.deepEqual(coupledProgress(log(base),progress,seen),[]);
 assert.equal(coupledProgress(log({...base,reason:'EXACT_PREPARED_CURRENT',category:'CURRENT'}),progress,seen).length,1);
 assert.equal(coupledProgress(log({...base,reason:'EXACT_PREPARED_FIELD_CHANGED',category:'RESOURCE_SOURCE'}),progress,seen).length,1);
 for(const changed of [{reason:'PRIVATE_ID'},{category:'PRIVATE_ID'},{elapsed_ms:undefined},{remaining_ms:-1},{minimum_execution_budget_ms:0},{checkpoint_revision:'74'},{checked_at_ms:102},{action_authority:true},{test_only:false}]){
  assert.deepEqual(coupledProgress(log({...base,...changed}),progress,new Set()),[]);
 }
 assert.deepEqual(coupledProgress(log(base),{at_ms:101,counts:{CHECKPOINT:74,WORK_CLAIM:-1}},new Set()),[]);
 assert.deepEqual(coupledProgress(log(base),{at_ms:101},new Set()),[]);
});

test('preclaim diagnostic preserves nullable measurements and unknown native state, never inferred outcome or secret fields',()=>{
 const raw={phase:'NATIVE_CLAIM',reason:'NATIVE_CLAIM_UNKNOWN',checkpoint_revision:79,checked_at_ms:100,elapsed_ms:null,remaining_ms:null,minimum_execution_budget_ms:null,claim_state:'UNKNOWN',test_only:true,action_authority:false,secret:'PRIVATE_VALUE'};
 const line=o=>'LOCAL_COUPLED_WORK_PRECLAIM '+JSON.stringify(o);
 const dx=sanitized([line(raw),line({...raw,claim_state:'NO_NEW_CLAIM'}),line({...raw,reason:'PRIVATE_UPPERCASE'}),line({...raw,test_only:false})].join('\n'));
 assert.equal(dx.entries.length,1);assert.equal(dx.entries[0].claim_state,'UNKNOWN');assert.equal(dx.entries[0].elapsed_ms,null);assert(!JSON.stringify(dx).includes('PRIVATE'));
 const p={at_ms:101,checkpoint_revision:79,counts:{CHECKPOINT:79,WORK_CLAIM:1,WORK_RECEIPT:1}},seen=new Set();
 const live=preclaimProgress(dx,p,seen);assert.equal(live.length,1);assert.equal(live[0].claim_state,'UNKNOWN');assert.equal(live[0].independent_claim_or_outcome_proof,false);assert.equal(live[0].durable_counts.WORK_CLAIM,1);assert.deepEqual(preclaimProgress(dx,p,seen),[]);assert.deepEqual(preclaimProgress(dx,{...p,at_ms:99},new Set()),[]);
});
