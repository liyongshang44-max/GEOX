import test from 'node:test';
import assert from 'node:assert/strict';
import {projectCurrentManualRequestReviewV1,validManualWorkRequestScopeDisclosureV1,projectAutonomousWorkReferenceReadbackV1,type ProductTrialConsentV1} from './manager_autonomous_product_trial_v1.js';
import type {AutonomousReferenceCheckpointV1} from './manager_autonomous_reference_loop_v1.js';
test('manual review exposes only exact current consent and recorded non-executable checkpoint',()=>{
 const scope={tenant_id:'t',project_id:'p',group_id:'g',field_id:'f',season_id:'s',program_id:'program',program_fact_id:'p1'},flags={test_only:true,production_hold:true,physical_execution:false,action_authority:false} as const;
 const consent:ProductTrialConsentV1={scope,actor_id:'manager',approval_ref:'trial',owner_ref:'owner',manual_work_request_approval_ref:'manual',created_at_ms:100,valid_until_ms:1000,interval_ms:100,max_model_water_m3:0,max_model_operations:0,reference_only:true,continuous_reference:true,...flags};
 const plan={scope,program_fact_id:'p1',revision:1,semantic_sha256:'a'.repeat(64),...flags};
 const draft={status:'MANUAL_WORK_REQUESTS_RECHECKED',plan_revision:1,work_ids:['work1'],holds:[{candidate_id:'SOWING_REFERENCE',reason:'MANUAL_REQUEST_COMPLETION_REPORTED_EFFECT_UNVERIFIED'}],retained_sowing_arrangement:{basis_fact_id:'basis1',plan_semantic_sha256:plan.semantic_sha256},...flags};
 const cp={scope,approval_ref:'trial',program_fact_id:'p1',state:'WAIT',revision:2,checked_at_ms:200,next_check_at_ms:300,plan_review:plan,draft_result:draft,...flags} as unknown as AutonomousReferenceCheckpointV1;
 const view=projectCurrentManualRequestReviewV1(consent,cp,201,true);assert(view);assert.deepEqual(view.work_ids,['work1']);assert.equal(view.retained_sowing_arrangement?.basis_fact_id,'basis1');assert.equal(view.holds[0].reason,'MANUAL_REQUEST_COMPLETION_REPORTED_EFFECT_UNVERIFIED');assert.equal(view.actual_consumption,null);assert.equal(view.action_authority,false);
 for(const [c,x,time,live] of [[consent,cp,201,false],[consent,cp,1000,true],[{...consent,manual_work_request_approval_ref:undefined},cp,201,true],[{...consent,scope:{...scope,field_id:'foreign'}},cp,201,true],[{...consent,approval_ref:'other'},cp,201,true],[consent,{...cp,state:'STOPPED'},201,true],[consent,{...cp,draft_result:{...draft,retained_sowing_arrangement:{basis_fact_id:'basis1',plan_semantic_sha256:'b'.repeat(64)}}},201,true]] as const)assert.equal(projectCurrentManualRequestReviewV1(c as ProductTrialConsentV1,x as AutonomousReferenceCheckpointV1,time,live),null);
});

test('manual work approval disclosure is a bounded exact read-only SOWING scope',()=>{
 const x={kind:'SOWING',quantity_unit:'SEEDS',max_quantity:1500,approval_ref:'manual',semantics:'TEST_ONLY_HUMAN_WORK_REQUEST_SCOPE_NOT_EXECUTION_AUTHORITY',physical_execution:false,action_authority:false,test_only:true,production_hold:true};
 assert(validManualWorkRequestScopeDisclosureV1(x,'manual'));
 for(const invalid of [{...x,max_quantity:0},{...x,max_quantity:1.2},{...x,approval_ref:'foreign'},{...x,physical_execution:true},{...x,action_authority:true},{...x,quantity_unit:'KG_PRODUCT'},{...x,unexpected:'control'}])assert.equal(validManualWorkRequestScopeDisclosureV1(invalid,'manual'),false);
 assert.equal(validManualWorkRequestScopeDisclosureV1(undefined,'manual'),false);
});

test('normal product known joint P receipt and independent settled Plan must display completion, never a new resource shortage',()=>{
 const receipts=[{candidate_id:'N_BASE_REFERENCE'},{candidate_id:'SOWING_REFERENCE',joint_side_band_p:{candidate_id:'P_BASE_REFERENCE',synchronized_operation:true}}];
 const settled=['N_BASE_REFERENCE','SOWING_REFERENCE','P_BASE_REFERENCE'];
 for(const id of settled)assert.deepEqual(projectAutonomousWorkReferenceReadbackV1(id,'AWAIT_SCIENCE_WINDOW',39,receipts,settled,true),{status:'SIMULATED_EFFECT_VERIFIED',shortfall_quantity:null});
 for(const id of settled)assert.deepEqual(projectAutonomousWorkReferenceReadbackV1(id,'HOLD_SHORTFALL',39,receipts,[],true),{status:'SIMULATED_RECEIPT_AWAITING_EFFECT',shortfall_quantity:null});
 assert.deepEqual(projectAutonomousWorkReferenceReadbackV1('P_BASE_REFERENCE','AWAIT_RESOURCE',39,[{candidate_id:'SOWING_REFERENCE'}],settled,true),{status:'AWAIT_RESOURCE',shortfall_quantity:39});
 assert.equal(projectAutonomousWorkReferenceReadbackV1('N_BASE_REFERENCE','WAIT',0,[receipts[0],receipts[0]],settled,true).status,'SIMULATED_RECEIPT_AWAITING_EFFECT');
 assert.equal(projectAutonomousWorkReferenceReadbackV1('N_BASE_REFERENCE','WAIT',0,receipts,settled,false).status,'SIMULATED_COMPLETED');
});
