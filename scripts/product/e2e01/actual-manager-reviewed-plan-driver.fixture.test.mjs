import test from 'node:test';
import assert from 'node:assert/strict';
import {exerciseActualReviewedOriginalOnSavedPlan} from './actual-manager-reviewed-plan-driver.fixture.mjs';
test('reject duplicated, revoked or cross-field role before any product writes',async()=>{
 const scope={tenant_id:'tenant',project_id:'project',group_id:'group',field_id:'field'}, seasonId='season';
 for(const defect of ['duplicate','revoked','scope','action']){
  let writes=0;
  const write=async()=>{writes++;throw Error('unexpected-write');};
  const config={testOnly:true,scope,seasonId,slotId:'slot',originalUtf8:'synthetic',
   planBody:{season_id:seasonId,crop_code:'CORN',targets:{yield_target_basis:{product_type:'GRAIN_MAIZE'}}},
   productionInputBody:{seed:{crop_code:'CORN'}},callUploader:write,callManager:write,
   verifyLiveRole:async({role,actions})=>({
    mode:defect==='revoked'&&role==='manager'?'REVOKED':'TEST_ONLY',
    scope:defect==='scope'&&role==='manager'?{...scope,field_id:'other'}:scope,
    season_id:seasonId,organizationId:'org',actions:defect==='action'&&role==='manager'?[]:actions,
    subject:defect==='duplicate'&&role==='approver'?'reviewer':role
   }),
   readProgramHistory:write,bindSavedProgram:write,reviewerSession:{},approverSession:{},
   issued:{actor:{principalId:'uploader'},reviewUploadedOriginal:write,revokeManagerScientificUse:write}};
  await assert.rejects(exerciseActualReviewedOriginalOnSavedPlan(config),/TEST_ONLY_DISTINCT_LIVE_ROLE_AND_FIELD_AUTHORITY_REQUIRED/);
  assert.equal(writes,0);
 }
});
