// R2 local historical Owner-native D2 readback. No native writes, Host, source bytes or grant issuance.
import {readFileSync,statSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {isDeepStrictEqual} from 'node:util';
const must=(v)=>{if(!v)throw Error('D2_OWNER_NATIVE_READBACK_INTEGRITY');};
const hash=b=>createHash('sha256').update(b).digest('hex');
const receiptHash='e204914c461041fbcee61451125959cd4dd62e9f993096ff9a207629215b6d29';
const checkpointHash='682f8a486aa6e66019d925cbfde0b27e14a4fc04ff8c686114817032d4519b3a';
const basis='705fe9e14b8beb136fa3def8efe7b3a6359d63e55964faaea7a507addc36c0c2';
const scope=Object.freeze({tenant_id:'tenant_geox_e2e01',project_id:'project_geox_e2e01',group_id:'group_geox_e2e01',field_id:'field_geox_e2e01_001',actor_id:'fdw_2bb8822d-1b7f-4ad5-9cc7-9dd99aee2083',mapping_version:'fdw-local-mapping-v1'});
const review='review_geox_e2e01_001';
const expiry='2026-12-13T04:39:21.263Z';
const ownerDisplayEnd='2026-12-13T04:39:00.000Z';
const wire=r=>({kind:r.kind,logical_id:r.logicalId,version:r.version,semantic_hash:r.semanticHash});
const file=(path,max)=>{const s=statSync(path);must(s.isFile()&&s.size>0&&s.size<=max);return readFileSync(path);};
export function createOwnerNativeScienceComposition({adrRepo,runDirectory,readPolicy}){
 const root=resolve(adrRepo),dir=resolve(runDirectory);
 const matches=q=>q.review_id===review&&q.basis_sha256===basis&&isDeepStrictEqual(q.scope,scope);
 return {
 async read(q){
  if(!matches(q))return null;
  const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
  must(git('rev-parse','HEAD')==='d5dbb82b91487d35e1258c1c2b71a2275641ab2f'&&git('status','--porcelain','--untracked-files=all','--','packages')==='');
  const rb=file(join(dir,'D2-A08-RECEIPT.json'),16384);must(hash(rb)===receiptHash);
  const receipt=JSON.parse(rb);
  must(receipt.status==='PASS_D2_CURRENT_FIELD_C01_S01_NATIVE_A08_OWNER_TEST_ONLY'&&receipt.managerBasisSha256===basis&&receipt.fieldId===scope.field_id&&receipt.reviewId===review&&receipt.managerActorId===scope.actor_id&&receipt.newCheckpointHash==='sha256:'+checkpointHash&&receipt.validUntil===expiry&&receipt.managerJournalWrites===0&&receipt.customerApiWrites===0&&receipt.customerResultDisplay==='NOT_GRANTED'&&receipt.customerSourceDisplay==='DENIED'&&receipt.actionAuthority===false&&receipt.production===false);
  const state=JSON.parse(file(join(dir,'D2-A08-STATE.json'),32*1024*1024));
  const checkpoint=state.checkpoint??state;must(checkpoint.checkpointHash==='sha256:'+checkpointHash);
  const imp=p=>import(pathToFileURL(join(root,p)).href);
  const {restoreAuthorityRecoveryCheckpoint}=await imp('packages/recovery-operations/src/index.mjs');
  const {validateApplicabilityAssessment}=await imp('packages/applicability/src/index.mjs');
  const {sameAuthorityRef}=await imp('packages/contracts/src/authority.mjs');
  const {ledger}=restoreAuthorityRecoveryCheckpoint(checkpoint);
  const records=receipt.assessments.map((x,i)=>{
   must(x.crop===['CORN','SOYBEAN'][i]);
   const result=validateApplicabilityAssessment({ledger,applicabilityAssessmentRef:x.assessmentRef,allowHistorical:true});
   const v=result.semanticPayload;
   must(sameAuthorityRef(result.record.ref,x.assessmentRef)&&sameAuthorityRef(v.decisionProblemRef,x.problemRef)&&sameAuthorityRef(v.contextManifestRef,x.contextManifestRef)&&sameAuthorityRef(v.knowledgeRetrievalResultRef,x.retrievalRef)&&sameAuthorityRef(v.knowledgeRef,x.knowledgeRef));
   must(v.transportStatus===x.transportStatus&&v.scientificUseStatus===x.scientificUseStatus&&v.runtimeUse===x.runtimeUse&&isDeepStrictEqual(v.requiredCalibrationCodes,x.requiredCalibrationCodes)&&isDeepStrictEqual(v.missingContextSemanticIds,x.missingContextSemanticIds));
   const problem=ledger.resolve(x.problemRef).semanticPayload,datum=ledger.resolve(x.contextDatumRef).semanticPayload;
   must(problem.targetRef?.fieldId===scope.field_id&&problem.targetRef?.tenantId===scope.tenant_id&&problem.targetRef?.organizationId==='org_geox'&&problem.decisionType==='CROP_SELECTION'&&v.usePurpose==='CROP_ESTABLISHMENT_APPLICABILITY'&&datum.semanticId==='crop.code'&&datum.epistemicClass==='ASSERTION'&&datum.provenanceClass==='USER'&&datum.value?.type==='CATEGORY'&&datum.value.category===(x.crop==='CORN'?'maize':'soybean')&&ledger.resolve(x.contextManifestRef).semanticPayload.datumRefs.some(r=>sameAuthorityRef(r,x.contextDatumRef)));
   return {crop_code:x.crop,assessment_ref:wire(result.record.ref),resource:{contract_version:v.contractVersion,authority_class:v.authorityClass,knowledge_ref:wire(v.knowledgeRef),transport_status:v.transportStatus,scientific_use_status:v.scientificUseStatus,runtime_use:v.runtimeUse,decision_relevance:v.decisionRelevance,condition_results:v.conditionResults.map(c=>({semantic_id:c.semanticId,status:c.status})),missing_context_semantic_ids:v.missingContextSemanticIds,required_calibration_codes:v.requiredCalibrationCodes,unsupported_constraint_codes:v.unsupportedConstraintCodes}};
  });
  return {scope:q.scope,review_id:review,basis_sha256:basis,boundary_sha256:q.boundary_sha256,checkpoint_sha256:checkpointHash,receipt_sha256:receiptHash,recorded_at:checkpoint.capturedAt,valid_until:expiry,records};
 },
 // Existing local Owner policy is read anew; absence/revocation is denial. This
 // adapter never installs a grant or translates the calculation approval into display.
 async resolveDisplay(q,a){
  if(!matches(q)||q.checkpoint_sha256!==checkpointHash||q.receipt_sha256!==receiptHash)return null;
  const g=readPolicy().r2_owner_native_scientific_display;
  const now=Date.now(),end=Date.parse(g?.valid_until??'');
  if(!g||g.status!=='ACTIVE'||g.permission!=='ADR_A08_BOUNDED_DISPLAY'||g.receipt_sha256!==receiptHash||g.checkpoint_sha256!==checkpointHash||g.basis_sha256!==basis||g.review_id!==review||!isDeepStrictEqual(g.scope,scope)||!isDeepStrictEqual(g.assessment_refs,q.assessment_refs)||g.approval_ref!=='OWNER:7612853704'||!Number.isFinite(end)||end<=now||end>Date.parse(ownerDisplayEnd)||a.valid_until_ms<=now)return null;
  return {permission:g.permission,request_sha256:q.request_sha256,approval_ref:g.approval_ref,checked_at:new Date(now).toISOString(),valid_until:new Date(Math.min(end,now+60000,a.valid_until_ms)).toISOString()};
 }
 };
}
