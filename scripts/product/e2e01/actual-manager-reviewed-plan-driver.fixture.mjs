// Dormant private TEST_ONLY browser acceptance driver, not a grant issuer.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const ACTIONS={
 uploader:['INTAKE_ORIGINAL','READ_ORIGINAL'],
 reviewer:['SOURCE_FAITHFUL_REVIEW'],
 approver:['QUALIFICATION_APPROVAL'],
 manager:['WRITE_FIELD_PROGRAM','READ_FIELD_PROGRAM','READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS','CREATE_PLANNED_SEASON','CAPTURE_DECISION_BASIS','READ_DECISION_BASIS']
};
const keys=['tenant_id','project_id','group_id','field_id'];
const same=(a,b)=>!!a&&keys.every(k=>a[k]===b[k]);
const roleEntries=Object.entries(ACTIONS);
const deny=()=>{throw Error('TEST_ONLY_DISTINCT_LIVE_ROLE_AND_FIELD_AUTHORITY_REQUIRED');};

export async function exerciseActualReviewedOriginalOnSavedPlan({
 testOnly,scope,seasonId,slotId,originalUtf8,planBody,productionInputBody,
 callUploader,callManager,verifyLiveRole,readProgramHistory,bindSavedProgram,
 reviewerSession,approverSession,issued
}={}){
 if(testOnly!==true||!scope||!keys.every(k=>typeof scope[k]==='string'&&scope[k])||
  ![scope.field_id,seasonId,slotId].every(v=>typeof v==='string'&&/^[a-zA-Z0-9_-]+$/.test(v))||
  typeof originalUtf8!=='string'||!originalUtf8||planBody?.season_id!==seasonId||planBody?.crop_code!=='CORN'||
  !['GRAIN_MAIZE'].includes(planBody?.targets?.yield_target_basis?.product_type)||productionInputBody?.seed?.crop_code!=='CORN'||
  ![callUploader,callManager,verifyLiveRole,readProgramHistory,bindSavedProgram,issued?.reviewUploadedOriginal,issued?.revokeManagerScientificUse].every(f=>typeof f==='function')||
  !reviewerSession||!approverSession)deny();
 const frozenScope=Object.freeze(Object.fromEntries(keys.map(k=>[k,scope[k]])));
 const ids=new Map();
 let commonOrganization;
 async function assertLive(role,actions){
  const a=await verifyLiveRole({role,scope:frozenScope,seasonId,actions:[...actions]});
  if(a?.mode!=='TEST_ONLY'||typeof a.subject!=='string'||!a.subject||!same(a.scope,frozenScope)||a.season_id!==seasonId||
   typeof a.organizationId!=='string'||!a.organizationId||!Array.isArray(a.actions)||!actions.every(x=>a.actions.includes(x)))deny();
  if(commonOrganization&&commonOrganization!==a.organizationId)deny();
  commonOrganization??=a.organizationId;
  if(ids.has(role)?ids.get(role)!==a.subject:[...ids.values()].includes(a.subject))deny();
  ids.set(role,a.subject);
  return a;
 }
 for(const [r,a] of roleEntries)await assertLive(r,a); // all before any request or write
 assert.equal(issued.actor?.principalId,ids.get('uploader'),'EXACT_UPLOADER_BINDING_REQUIRED');
 const fieldPath='/api/v1/manager/fields/'+scope.field_id;
 const originalPath='/api/v1/manager/customer-adr-sources/originals/'+slotId;
 const request=async(role,method,path,body,status)=>{
  await assertLive(role,ACTIONS[role]);
  const r=await ({uploader:callUploader,manager:callManager})[role](method,path,body);
  assert.equal(r.statusCode,status,`TEST_ONLY_${role.toUpperCase()}_EXPECTED_${status}`);
  return r.json();
 };
 const original=await request('manager','POST',fieldPath+'/programs',planBody,200);
 const plan=original.item;
 assert.ok(plan?.fact_id&&plan.payload?.program_id&&same(plan.payload,frozenScope)&&plan.payload.season_id===seasonId);
 const target=Object.freeze({...frozenScope,season_id:seasonId,program_id:plan.payload.program_id,program_fact_id:plan.fact_id});
 const snapshot=structuredClone(await readProgramHistory(target));
 assert.ok(snapshot,'EXACT_SAVED_PROGRAM_HISTORY_REQUIRED');
 await bindSavedProgram({savedProgram:structuredClone(plan),managerSubject:ids.get('manager'),organizationId:commonOrganization});
 const seasonal=await request('manager','POST',fieldPath+'/seasons/'+seasonId+'/production-inputs',productionInputBody,200);
 assert.ok(seasonal.item?.fact_id);
 const hash='sha256:'+createHash('sha256').update(originalUtf8).digest('hex');
 const uploaded=await request('uploader','POST',originalPath,{original_utf8:originalUtf8},201);
 assert.equal(uploaded.scientificUse,'NOT_GRANTED_BY_INTAKE');assert.equal(uploaded.originalHash,hash);
 await assertLive('reviewer',ACTIONS.reviewer);await assertLive('approver',ACTIONS.approver);
 await issued.reviewUploadedOriginal({reviewerSession,approverSession});
 const path=fieldPath+'/decision-bases';
 const payload={program_id:target.program_id,program_fact_id:target.program_fact_id,request_id:'reviewed-basis-'+target.program_fact_id,
  production_evidence:{seasonal_fact_id:seasonal.item.fact_id,historical:[]}};
 const {item:basis}=await request('manager','POST',path,payload,200);
 const sci=basis?.basis?.manager_production_science;
 assert.ok(basis?.fact_id&&sci?.selection?.some(p=>p.role==='independent.reviewed_sowing_projection'&&p.ref==='sha256:'+p.sha256));
 assert.ok(sci.selection.some(p=>p.role==='sowing.reviewed_reference')&&!sci.selection.some(p=>p.role==='independent.source_bundle'));
 assert.equal(sci.result.results.sowing.source.original_sha256,hash.slice(7));
 assert.equal(sci.result.action_authority,false);
 const readPath=path+'/'+basis.fact_id;
 assert.deepEqual((await request('manager','GET',readPath,undefined,200)).item,basis);
 assert.deepEqual(await readProgramHistory(target),snapshot);
 await issued.revokeManagerScientificUse();
 await request('manager','GET',readPath,undefined,403);
 assert.deepEqual(await readProgramHistory(target),snapshot);
 return Object.freeze({programFactId:target.program_fact_id,basisFactId:basis.fact_id});
}
