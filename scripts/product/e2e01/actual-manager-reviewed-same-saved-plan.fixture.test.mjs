import test from 'node:test';
import assert from 'node:assert/strict';
import {bindTestOnlyExistingPlanReviewedSource} from './actual-manager-reviewed-same-saved-plan.fixture.mjs';

test('select only the same saved ProgramFact, verify current scoped authority and replay exact pin',()=>{
 const scope={tenant_id:'test',project_id:'p',group_id:'g',field_id:'f'}, season_id='s';
 const savedProgram={fact_id:'original-plan',payload:{...scope,season_id,targets:{density:12}}};
 const savedBody=JSON.stringify(savedProgram);
 const authority={...scope,actor_id:'manager',credential_ref:'live-session',action:'CAPTURE_DECISION_BASIS',grant_source_ref:{id:'grant'}};
 const pin='a'.repeat(64), boundary_sha256='b'.repeat(64);
 let active=true, replayPin=pin, reads=0, replaceTarget=false;
 const readNativeSelection=({target})=>{
  reads++;
  if(!active)return null;
  return {target:replaceTarget?{...target,program_fact_id:'wrong'}:target,
   usage:'CUSTOMER_INTERNAL_TEST_ONLY_SOWING_REFERENCE',organization_id:'org',tenant_id:'test',
   actor_id:'manager',credential_ref:'live-session',projectionSha256:replayPin,field_grant_ref:'grant',boundary_sha256,
   projection:{reviewed_reference:{scope,season_id},boundary_sha256,field_grant_ref:'grant'}};
 };
 assert.throws(()=>bindTestOnlyExistingPlanReviewedSource({testOnly:false}),/TEST_ONLY/);
 const select=bindTestOnlyExistingPlanReviewedSource({testOnly:true,savedProgram,managerActorId:'manager',organizationId:'org',readNativeSelection});
 const req={authority,program:savedProgram,mode:'CAPTURE',retainedProjectionSha256:null};
 assert.ok(select(req));
 assert.equal(select({...req,program:{...savedProgram,fact_id:'other'}}),null);
 assert.equal(select({...req,program:{...savedProgram,payload:{...savedProgram.payload,targets:{density:13}}}}),null);
 assert.equal(select({...req,authority:{...authority,actor_id:'reviewer'}}),null);
 assert.equal(select({...req,authority:{...authority,action:'READ_FIELD_GEOMETRY'}}),null);
 assert.equal(select({...req,authority:{...authority,field_id:'other'}}),null);
 assert.equal(reads,1,'reject alternate plan or authority before native call');
 assert.ok(select({...req,authority:{...authority,action:'READ_DECISION_BASIS'},mode:'REPLAY',retainedProjectionSha256:pin}));
 assert.equal(select({...req,mode:'REPLAY',retainedProjectionSha256:null}),null);
 replayPin='c'.repeat(64);
 assert.equal(select({...req,mode:'REPLAY',retainedProjectionSha256:pin}),null);
 replaceTarget=true;
 assert.equal(select(req),null);
 replaceTarget=false; active=false;
 assert.equal(select(req),null);
 assert.equal(JSON.stringify(savedProgram),savedBody,'existing plan is not changed');
});
