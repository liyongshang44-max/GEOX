import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {customerWorkspaceProfile,customerWorkspaceLiveRoute,customerWorkspaceDirectory} from './contract.mjs';
import {composeCustomerAdrBasisSelectionV1} from './customer-adr-basis-trace.mjs';
import {prepareCustomerAdrNativeReviewV1} from './customer-adr-native-review-admission.mjs';
import {registerManagerPilotModuleV1} from '../../../apps/server/src/modules/product/registerManagerPilotModuleV1.ts';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import Fastify from '../../../apps/server/node_modules/fastify/fastify.js';

const subject='90cfa68e-fda1-4eb9-82d1-2128595dba57';
function fixture(){
 let policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'Isolated review',revision:1,status:'ACTIVE',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY','REQUEST_CROP_REVIEW','READ_CROP_REVIEW','READ_FIELD_PROGRAM','CAPTURE_DECISION_BASIS','READ_DECISION_BASIS'],approval_ref:'fixture-land',expires_at:new Date(Date.now()+240000).toISOString()};
 const profile=customerWorkspaceProfile(policy,subject);
 const config={customerWorkspace:'TEST_ONLY',r2DecisionWorkbench:'TEST_ONLY',writeAdmitted:true,subject,ownerPolicy:'fixture-policy',fdwKit:'fixture-fdw'};
 const scope={...profile.scope,field_id:profile.field_id},a={...scope,actor_id:'fdw_'+subject,mapping_version:'fdw-local-mapping-v1'};
 const boundary={geometry:{type:'Polygon',coordinates:[[[1,1],[2,1],[2,2],[1,1]]]},updated_ts_ms:'123'};
 const records=new Map(),journals=new Map(),followups=new Map(),soilDocs=new Map();const makeReview=(review_id,docs=[])=>{
  for(const d of docs)soilDocs.set(d.document_id,d);
  const intent={review_id,target_start_date:'2027-04-01',target_end_date:'2027-10-01',crop_codes:['CORN','SOYBEAN'],documents:docs.map(({document_id,revision,candidate_sha256})=>({document_id,revision,candidate_sha256}))};
  const basis={scope,intent,audit:{credential_ref:'a'.repeat(64)},boundary_sha256:digest(boundary),documents:docs,boundary};
  const result={status:'PENDING_NATIVE_ASSESSMENT',action_authority:false,basis_sha256:digest(basis)};
  const row={review_id,created_at:new Date().toISOString(),actor_id:a.actor_id,intent_sha256:digest({scope,actor_id:a.actor_id,intent}),basis,result,result_sha256:digest(result)};
  records.set(review_id,row);journals.set(review_id,[]);return row;
 };
 const row=makeReview('admitted-question'),other=makeReview('other-question'),revoked=makeReview('revoked-in-flight');
 const now=Date.now()-1000;
 const plan={fact_id:'fixture-selected-program-fact',occurred_at:new Date(now).toISOString(),source:'manager/field-program/v1',record_json:{type:'field_program_v1',payload:{...scope,program_id:'fixture-selected-program',season_id:'fixture-season',crop_code:'CORN',name:'2027年玉米种植计划',status:'DRAFT',created_ts:now,updated_ts:now,revision:1,goal_profile:{yield_priority:null,quality_priority:null,residue_priority:null,water_saving_priority:null,cost_priority:null,manager_intent:{yield_priority:'UNSET',quality_priority:'UNSET',residue_priority:'UNSET',water_saving_priority:'UNSET',cost_priority:'UNSET'}},targets:{yield_kg_per_ha:8000,seasonal_irrigation_mm:null,yield_target_basis:{product_type:'GRAIN_MAIZE',moisture_pct:null,semantics:'MANAGER_DECLARED_PRODUCTION_TARGET'}},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null,crop_selection:{review_id:row.review_id,review_basis_sha256:row.result.basis_sha256,selected_crop_code:'CORN',target_start_date:row.basis.intent.target_start_date,target_end_date:row.basis.intent.target_end_date,semantics:'MANAGER_SELECTED_CROP_FROM_REVIEW_INTENT_ONLY',business_objective:'ACHIEVE_PRODUCTION_TARGET',selection_reason:'TEST_ONLY manager confirmation'}}}};
 const basisFacts=new Map();
 // Existing SQL boundary is mocked, never connect to a real customer DB.
 const pool={async connect(){return {release(){},async query(sql,args){
  if(/^(BEGIN|COMMIT|ROLLBACK|SET LOCAL)/.test(sql))return {rows:[]};
  if(sql.includes('clock_timestamp()'))return {rows:[{now:new Date()}]};
  if(sql.includes('SELECT max(created_at)'))return {rows:[{last_at:journals.get(args[4]).at(-1).created_at}]};
  if(sql.includes('FROM geox_manager_v1.field_soil_document_revision_p2_v1'))return {rows:soilDocs.has(args[4])?[soilDocs.get(args[4])]:[]};
  if(sql.includes('FROM geox_manager_v1.field_soil_document_confirmation_p2_v1'))return {rows:soilDocs.has(args[4])?[soilDocs.get(args[4])]:[]};
  if(sql.includes('p.created_at > j.created_at'))return {rows:[{later:Date.parse(records.get(args[4]).created_at)>Date.parse(journals.get(args[6]).at(-1).created_at)}]};
  if(sql.includes('FROM geox_manager_v1.field_context_followup_p4_v1')){
   const rows=[...followups.values()].filter(x=>sql.includes("result->>'successor_review_id'")?x.result.successor_review_id===args[4]:sql.includes("result->>'baseline_review_id'")?x.result.baseline_review_id===args[4]:x.followup_id===args[4]);return {rows,rowCount:rows.length};
  }
  if(sql.includes('INSERT INTO geox_manager_v1.field_context_followup_p4_v1')){
   const [,,,,followup_id,baseline_id,actor_id,raw,result_sha256]=args,result=JSON.parse(raw),row={followup_id,baseline_id,actor_id,result,result_sha256,created_at:new Date().toISOString()};followups.set(followup_id,row);return {rows:[row],rowCount:1};
  }
  if(sql.includes('SELECT created_at,result_sha256 FROM geox_manager_v1.field_native_assessment_p3p_v1'))return {rows:journals.get(args[5]).filter(x=>x.analysis_id===args[4])};
  if(sql.includes('FROM public.facts')&&sql.includes("record_json->>'type'='field_program_v1'"))return {rows:[structuredClone(plan)]};
  if(sql.includes('FROM public.facts')&&sql.includes("record_json->>'type'='context_snapshot_v1'"))return {rows:basisFacts.has(args[0])?[structuredClone(basisFacts.get(args[0]))]:[]};
  if(sql.startsWith('INSERT INTO public.facts')){const [fact_id,occurred_at,source,raw]=args;basisFacts.set(fact_id,{fact_id,occurred_at,source,record_json:JSON.parse(raw)});return {rows:[{fact_id}],rowCount:1};}
  if(sql.includes('FROM public.field_index_v1'))return {rows:[{field_id:scope.field_id}],rowCount:1};
  if(sql.includes('FROM public.field_polygon_v1'))return {rows:[{polygon_geojson_json:boundary.geometry,updated_ts_ms:boundary.updated_ts_ms}],rowCount:1};
  if(sql.includes('FROM geox_manager_v1.field_crop_review_p3_v1'))return {rows:records.has(args[4])?[structuredClone(records.get(args[4]))]:[]};
  if(sql.includes('FROM geox_manager_v1.field_native_assessment_p3p_v1'))return {rows:structuredClone(journals.get(args[4])??[])};
  if(sql.includes('INSERT INTO geox_manager_v1.field_native_assessment_p3p_v1')){
   const [, , , ,analysis_id,review_id,actor_id,raw,result_sha256]=args;
   journals.get(review_id).push({analysis_id,actor_id,result:JSON.parse(raw),result_sha256,created_at:new Date().toISOString()});return {rows:[],rowCount:1};
  }
  assert.fail('Unexpected mocked SQL: '+sql);
 }}}};
 const context={};
 const identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token,t){if(token!=='fixture-manager'||!isManager)throw Error('unauthorized');assert.deepEqual(t,profile.tenantRef);return context;},authorize(c){assert.equal(c,context);return {issuer:profile.tenantRef.issuer,subject,principal_kind:'HUMAN',canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef,membership_status:'ACTIVE',mapping_version:a.mapping_version,credential_ref:'a'.repeat(64),valid_until:new Date(Date.now()+60000).toISOString()};},invalidate(){}};
 let isManager=true,authority;
 const ports=customerWorkspaceDirectory(()=>policy,profile,async f=>f===profile.field_id);
 async function open(source){
  const app=Fastify({logger:false});
  app.addHook('onRequest',async(req,reply)=>{if(!customerWorkspaceLiveRoute(req.method,req.raw.url,profile,()=>policy))return reply.code(403).send({ok:false,error:'SCOPE_DENIED'});});
  const extension=prepareCustomerAdrNativeReviewV1({config,profile,readConfig:()=>config,readPolicy:()=>policy,pool,authority:()=>authority,source});
  authority=registerManagerPilotModuleV1(app,pool,{issuer:profile.tenantRef.issuer,identity,canonicalTenantRef:profile.tenantRef,...ports,...extension,r2DecisionWorkbench:'TEST_ONLY',r2BasisSources:composeCustomerAdrBasisSelectionV1({adr:extension.basisTrace})});
  await app.ready();return app;
 }
 const path=row=>'/api/v1/manager/fields/'+profile.field_id+'/crop-reviews/'+row.review_id+'/native-assessment';
 const req=(app,method,row,token='fixture-manager')=>app.inject({method,url:path(row),headers:token?{authorization:'Bearer '+token}:{},...(method==='POST'?{payload:{}}:{})});
 return {profile,config,a,row,other,revoked,makeReview,followups,boundary,plan,basisFacts,pool,journals,open,req,readPolicy:()=>policy,replacePolicy:p=>policy=p,revokeManager:()=>{isManager=false}};
}
test('customer A01–A08 exact HTTP applicability on dual crops, successor and separately gated history', {skip:!process.env.GEOX_TEST_ADR_NATIVE_HOST_SOURCE},async()=>{
 const f=fixture(),root=resolve(process.env.GEOX_TEST_ADR_NATIVE_HOST_SOURCE);
 assert.equal(execFileSync('git',['-C',root,'rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim(),'f7bebfbcef9a3a3e1274441e5af3cec3b04ea2b7');
 assert.equal(execFileSync('git',['-C',root,'status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim(),'');
 const imp=p=>import(pathToFileURL(join(root,p)).href);
 const {createEnvironment,makeQualifiedKnowledge,USE_APPLICABILITY}=await imp('acceptance/derived-knowledge/fixture.mjs');
 const {baseProfile,publishAuthorizedProfile,audit}=await imp('acceptance/runtime-profile/fixture.mjs');
 const {baseDeployment,publishAuthorizedDeployment,createRuntimeReadAuthorization}=await imp('acceptance/deployment/fixture.mjs');
 const {PERMISSIONS,publishRoleAssignment,publishBuiltinRoleAssignment,publishKnowledgeGovernancePolicy,authorizeDecisionProblemCreation,recordAuthorizationDecision}=await imp('packages/authorization/src/index.mjs');
 const {authorizeKnowledgeRelease}=await imp('packages/knowledge-registry/src/release-authorization.mjs');
 const {KnowledgeReleaseService,releaseMemberResourceId}=await imp('packages/knowledge-release/src/index.mjs');
 const {publishRightsPolicy,publishRightsGrant,evaluateRightsReadOnly}=await imp('packages/rights-authority/src/index.mjs');
 const {createAuthorityRecoveryCheckpoint}=await imp('packages/recovery-operations/src/index.mjs');
 const {initializePilotRuntime,createPilotHttpServer}=await imp('deploy/adr-pilot-host/server.mjs');
 const {toWireRef}=await imp('acceptance/v0.3-pilot-release/fixture.mjs');
 const ownership={organizationId:f.profile.organizationRef.id,tenantId:f.profile.scope.tenant_id};
 const nativeTarget={...ownership,programId:'fixture-program'};
 const env=createEnvironment(),ledger=env.ledger;
 const use='CROP_ESTABLISHMENT_APPLICABILITY',decisionType='CROP_SELECTION';
 const qualified=makeQualifiedKnowledge(env,{label:'customer-p16-full-fixture',assertion:'TEST_ONLY fixture evidence; no field recommendation.',ownership,useTarget:{use}});
 const principal=(id,type='USER')=>({principalId:id,type,...ownership,programIds:['fixture-program']});
 const releaseManager=principal('fixture-release-manager'),profileManager=principal('fixture-profile-manager'),deploymentManager=principal('fixture-deploy-manager');
 const role=(who,label,permission,scope)=>publishRoleAssignment({ledger,logicalId:'role.'+label,version:'1',principal:who,role:label,roleDefinitionVersion:'1',permissions:[permission],scope,audit:audit('fixture-admin')});
 const releaseManagerRole=role(releaseManager,'release-manager',PERMISSIONS.KNOWLEDGE_RELEASE,nativeTarget);
 const memberPolicy=publishKnowledgeGovernancePolicy({ledger,logicalId:'policy.fixture-review',version:'1',resourceId:releaseMemberResourceId(qualified.knowledge.ref),ownership,visibilityPolicy:[{principalId:releaseManager.principalId}],qualificationScope:[{use:'*'}],deploymentScope:[nativeTarget],audit:audit('fixture-admin')});
 const decision=authorizeKnowledgeRelease({principal:releaseManager,policy:memberPolicy,roleAssignments:[releaseManagerRole],releaseTarget:nativeTarget});
 assert.equal(decision.allowed,true);
 const releaseAuthorization=recordAuthorizationDecision({ledger,decision,audit:audit('fixture-admin')});
 env.release=new KnowledgeReleaseService({ledger}).publishRelease({logicalId:'release.fixture-review',version:'1',memberEntitlements:[{knowledgeRef:qualified.knowledge.ref,policyRef:memberPolicy.ref,authorizationDecisionAuditRef:releaseAuthorization.ref}],publisherPrincipal:releaseManager,releaseTarget:nativeTarget,audit:audit(releaseManager.principalId)}).release;
 env.profileManager=profileManager;env.profileManagerRole=role(profileManager,'profile-manager',PERMISSIONS.RUNTIME_PROFILE_MANAGE,{...ownership,resourceType:'RUNTIME_PROFILE'});
 env.profile=publishAuthorizedProfile(env,{logicalId:'profile.customer-fixture',profile:baseProfile(env,{controlScope:ownership,allowedUseDeploymentConstraints:{...baseProfile(env).allowedUseDeploymentConstraints,usePurposes:[use]}})});
 env.deploymentManager=deploymentManager;
 env.deploymentManagerRole=publishBuiltinRoleAssignment({ledger,logicalId:'role.fixture-deploy',version:'1',principal:deploymentManager,role:'DEPLOYMENT_MANAGER',scope:nativeTarget,audit:audit('fixture-admin')});
 const actor=principal('fixture-a01','SERVICE_ACCOUNT'),runtimeActor=principal('fixture-a07','SERVICE_ACCOUNT');
 env.runtimePrincipal=runtimeActor;
 const sourceOwner=principal('fixture-independent-source-owner');
 const rightsAt=new Date(Date.now()-1000).toISOString();
 const rightsAudit=id=>({eventId:id,occurredAt:rightsAt,actor:{type:'USER',id:sourceOwner.principalId}});
 const tracePolicy=publishRightsPolicy({ledger,logicalId:'fixture-independent-trace-policy',version:'1',ownership,ownerPrincipal:sourceOwner,basis:{class:'INTERNAL_POLICY',evidenceRefs:[]},audit:rightsAudit('fixture-policy')});
 const traceGrant=publishRightsGrant({ledger,logicalId:'fixture-independent-trace-grant',version:'1',rightsPolicyRef:tracePolicy.ref,subjectRef:qualified.artifact.ref,grantee:{organizationId:runtimeActor.organizationId,tenantId:runtimeActor.tenantId,principalId:runtimeActor.principalId,principalType:runtimeActor.type},rules:['RETAIN_DERIVED','DISPLAY_EXCERPT'].map(operation=>({operation,purposes:['GEOX_R2_TEST_ONLY_SOURCE_TRACE'],jurisdictions:['US'],obligations:[]})),validFrom:rightsAt,validUntil:new Date(Date.now()+240000).toISOString(),grantorPrincipal:sourceOwner,audit:rightsAudit('fixture-grant')});

 env.runtimeRole=publishBuiltinRoleAssignment({ledger,logicalId:'role.fixture-runtime',version:'1',principal:runtimeActor,role:'RUNTIME_SERVICE',scope:nativeTarget,audit:audit('fixture-admin')});
 const original=baseDeployment(env);
 const deployment=publishAuthorizedDeployment(env,{logicalId:'deployment.customer-fixture',deployment:{...original,authorizedUse:{...original.authorizedUse,usePurposes:[use]},effectiveInterval:{start:'2026-08-16T00:00:00Z',end:'2030-01-01T00:00:00Z'},deploymentScope:{...original.deploymentScope,...nativeTarget,crops:['maize','soybean'],decisionTypes:[decisionType]}}});
 const scope={...ownership,resourceType:'DECISION_PROBLEM'};
 const assignment=role(actor,'fixture-problem-create',PERMISSIONS.DECISION_PROBLEM_CREATE,scope);
 const retrievalAuth=createRuntimeReadAuthorization(env,deployment.ref.logicalId,{deployment:deployment.semanticPayload}).recorded.ref;
 const wirePrincipal=x=>({principal_id:x.principalId,type:x.type,organization_id:x.organizationId,tenant_id:x.tenantId,program_ids:x.programIds});
 const {basis,result,review_id}=f.row;
 const createPermit=(row)=>({scope:'A01_A08_APPLICABILITY',approval_ref:'independent-native-'+row.review_id,valid_until_ms:Date.now()+120000,
  mapping:{manager_scope:f.a,review_id:row.review_id,basis_sha256:row.result.basis_sha256,intent:row.basis.intent,
   plan:{basis_sha256:row.result.basis_sha256,target_binding_ref:'fixture-exact-field',decision_mapping_ref:'fixture-exact-mapping',target_ref:{organization_id:ownership.organizationId,tenant_id:ownership.tenantId,field_id:f.profile.field_id},deployment_ref:toWireRef(deployment.ref),runtime_profile_ref:toWireRef(env.profile.ref),knowledge_release_ref:toWireRef(env.release.ref),decision_type:decisionType,objective_code:'FIXTURE_TRANSPORT_ONLY',use_purpose:use,use_class:'ADVISORY',decision_authority_mode:'RUNTIME_ONLY',decision_horizon:{duration:'P12D'},decision_deadline:'2027-04-01T00:00:00.000Z',crop_action_bindings:row.basis.intent.crop_codes.map(crop_code=>({crop_code,action_code:crop_code})),datum_bindings:row.basis.documents.flatMap(d=>d.candidates.map(r=>({document_id:d.document_id,revision:d.revision,row_number:r.row_number,mapping_ref:'fixture-site-ph',semantic_id:'fixture.site.ph',geometry_ref:'fixture-sample-point',sample_day_start:r.sampled_on+'T00:00:00.000Z',sample_day_end:r.sampled_on+'T23:59:59.999Z'})))}}});
 const permits=new Map([[f.row.review_id,createPermit(f.row)]]);let permit=permits.get(f.row.review_id),display=true,displayApproval='independent-fixture-status-display', traceSelection=null,retainedSelections=[],traceRights=true;
 const {writeAuthorization}=await imp('acceptance/context-manifest/fixtures.mjs');
 const dir=await mkdtemp(join(tmpdir(),'geox-p16-native-review-'));let server,app;
 try{
  assert.ok(!process.env.ADR_PILOT_BOOTSTRAP_PACKAGE_B64&&!process.env.ADR_PILOT_TOKEN_BINDINGS_JSON);
  process.env.ADR_PILOT_BOOTSTRAP_PACKAGE_B64=Buffer.from(JSON.stringify({checkpoint:createAuthorityRecoveryCheckpoint({ledger,capturedAt:new Date().toISOString()}),metadata:{mode:'TEST_ONLY_NATIVE_GEOX_CONTRACT',idempotency:{},workbenchAccess:{}}})).toString('base64');
  process.env.ADR_PILOT_TOKEN_BINDINGS_JSON=JSON.stringify({'fixture-a01-token':wirePrincipal(actor),'fixture-a07-token':wirePrincipal(runtimeActor)});
  const statePath=join(dir,'state.json'),runtime=await initializePilotRuntime({statePath,snapshotDir:join(dir,'snapshots'),allowSyntheticBootstrap:false});
  delete process.env.ADR_PILOT_BOOTSTRAP_PACKAGE_B64;delete process.env.ADR_PILOT_TOKEN_BINDINGS_JSON;
  for(const [who,ops] of [[actor,['createDecisionProblem','createContextDatum','createContextManifest']],[runtimeActor,['executeKnowledgeRetrieval','createApplicabilityAssessment']]]){
   runtime.tokenOperationPolicies.set(JSON.stringify({principalId:who.principalId,type:who.type,organizationId:who.organizationId,tenantId:who.tenantId,programIds:who.programIds}),ops);
  }
  server=createPilotHttpServer(runtime);server.listen(0,'127.0.0.1');await once(server,'listening');
  const source={mode:'TEST_ONLY',scope:'A01_A08_APPLICABILITY',loopbackPort:server.address().port,
   readRunAdmission:async({review_id,basis_sha256})=>{const p=permits.get(review_id);return p?.mapping.basis_sha256===basis_sha256?p:null;},
   async resolveBinding({manager:a,operation,request,request_sha256,admission}){
    assert.deepEqual(admission,permits.get(admission.mapping.review_id));
    const isRuntime=['executeKnowledgeRetrieval','createApplicabilityAssessment'].includes(operation);
    let ref;
    if(operation==='createDecisionProblem'){
     const d=authorizeDecisionProblemCreation({principal:actor,roleAssignments:[runtime.ledger.resolve(assignment.ref)],authorizationScope:{...scope,resourceId:request.logical_id}});assert.equal(d.allowed,true);
     ref=recordAuthorizationDecision({ledger:runtime.ledger,decision:d,audit:{...audit(actor.principalId,actor.type),details:{request_sha256}}}).ref;
    }else if(isRuntime)ref=retrievalAuth;
    else{
     const kind={createContextDatum:'CONTEXT_DATUM',createContextManifest:'CONTEXT_MANIFEST'}[operation];assert.ok(kind);
     ref=writeAuthorization(runtime.ledger,request.logical_id,kind,actor).recorded.ref;
    }
    runtime.persist();
    return {request_sha256,authority_scope:{actor_id:a.actor_id,tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,mapping_version:a.mapping_version,credential_ref:a.credential_ref},principal:wirePrincipal(isRuntime?runtimeActor:actor),authorization_ref:toWireRef(ref),credential_ref:isRuntime?'fixture-a07-token':'fixture-a01-token',valid_until_ms:Math.min(a.valid_until_ms,admission.valid_until_ms)};
   },getCredential:async(k)=>['fixture-a01-token','fixture-a07-token'].includes(k)?k:null,
   async readBasisAdmissions(a,p){return [...(traceSelection?[{program_fact_id:p.fact_id,mode:'CURRENT',selection:traceSelection}]:[]),...retainedSelections.map(selection=>({program_fact_id:p.fact_id,mode:'RETAINED',selection}))];},
   async authorizeAdrTrace(a,g){
    if(!traceRights)return null;
    const checked_at=new Date().toISOString(),refs=new Map();
    for(const ref of g.adr.assessment_refs){
      const native=runtime.ledger.resolve({kind:ref.kind,logicalId:ref.logical_id,version:ref.version,semanticHash:ref.semantic_hash});
      assert.deepEqual(native.semanticPayload.knowledgeRef,qualified.knowledge.ref);
      for(const operation of ['RETAIN_DERIVED','DISPLAY_EXCERPT']){
       const decision=evaluateRightsReadOnly({ledger:runtime.ledger,rightsPolicyRef:tracePolicy.ref,subjectRef:qualified.artifact.ref,actor:runtimeActor,evaluatorPrincipal:sourceOwner,operation,purpose:'GEOX_R2_TEST_ONLY_SOURCE_TRACE',jurisdiction:'US',evaluatedAt:checked_at,enforceableObligations:[]});
       if(decision.outcome!=='ALLOW'||!decision.grantRefs.length)return null;
       for(const ref of decision.grantRefs)refs.set(digest(ref),toWireRef(ref));
      }
    }
    return {checked_at,rights_grant_refs:[...refs.values()]};
   },
   async resolveScientificResultDisplay(req,a){return display?{permission:'ADR_A08_BOUNDED_DISPLAY',request_sha256:req.request_sha256,approval_ref:displayApproval,checked_at:new Date().toISOString(),valid_until:new Date(Date.now()+10000).toISOString()}:null;}
  };
  app=await f.open(source);
  assert.equal((await f.req(app,'GET',f.other)).json().native_request_available,false);
  assert.equal((await f.req(app,'POST',f.other)).statusCode,403);assert.equal(f.journals.get(f.other.review_id).length,0);
  assert.equal((await f.req(app,'GET',f.row)).json().native_request_scope,'A01_A08_APPLICABILITY');
  assert.equal((await f.req(app,'GET',f.row)).json().native_request_available,true);
  permits.delete(f.row.review_id);
  assert.equal((await f.req(app,'POST',f.row)).statusCode,403);assert.equal(f.journals.get(review_id).length,0);
  permits.set(review_id,permit);
  const response=await f.req(app,'POST',f.row);assert.equal(response.statusCode,200,response.payload);
  const resultBody=response.json();
  assert.equal(resultBody.status,'NATIVE_PER_CROP_EVALUATIONS_RECORDED',response.payload);
  assert.equal(resultBody.assessment_refs.length,2);assert.equal(resultBody.action_authority,false);
  const persisted=JSON.parse(await readFile(statePath,'utf8'));assert.equal(Object.keys(persisted.metadata.idempotency).length,10);
  const sciencePath=row=>'/api/v1/manager/fields/'+f.profile.field_id+'/crop-reviews/'+row.review_id+'/scientific-result';
  const getScience=row=>app.inject({method:'GET',url:sciencePath(row),headers:{authorization:'Bearer fixture-manager'}});
  const visible=(await getScience(f.row)).json();
  assert.equal(visible.display_status,'AUTHORIZED_RECORDED_RESULT',JSON.stringify(visible));assert.equal(visible.assessments.length,2);
  assert.deepEqual(visible.assessments.map(v=>v.crop_code),['CORN','SOYBEAN']);
  assert.equal(visible.action_authority,false);assert.equal(visible.semantics,'HISTORICAL_RECORDED_APPLICABILITY_NOT_CURRENT_RECOMMENDATION');
  console.log('A08 fixture statuses',visible.assessments.map(v=>({crop:v.crop_code,status:v.transport_status})));
  traceSelection={purpose:'TEST_ONLY_TRACE_CAPTURE_AND_READ',approval_ref:'fixture-plan-trace',actor_id:f.a.actor_id,mapping_version:f.a.mapping_version,valid_from:new Date(Date.now()-1000).toISOString(),valid_until:new Date(Date.now()+120000).toISOString(),scope:{...f.profile.scope,field_id:f.profile.field_id,season_id:f.plan.record_json.payload.season_id,zone_id:'fixture-zone'},adr:{review_id,basis_sha256:f.row.result.basis_sha256,journal_sha256:f.journals.get(review_id).at(-1).result_sha256,assessment_refs:resultBody.assessment_refs}};
  const basisPath='/api/v1/manager/fields/'+f.profile.field_id+'/decision-bases';
  const capture=(requestId='fixture-basis')=>app.inject({method:'POST',url:basisPath,headers:{authorization:'Bearer fixture-manager'},payload:{program_id:f.plan.record_json.payload.program_id,program_fact_id:f.plan.fact_id,request_id:requestId}});
  traceRights=false;assert.equal((await capture()).statusCode,409);assert.equal(f.basisFacts.size,0);
  traceRights=true;const saved=await capture();assert.equal(saved.statusCode,200,saved.payload);
  const item=saved.json().item;assert.equal(item.basis.program_fact_id,f.plan.fact_id);assert.deepEqual(item.basis.source_trace.adr.assessment_refs,resultBody.assessment_refs);assert.equal(item.basis.action_authority,false);assert.ok(item.basis.missing_sources.includes('ADR_APPLICABILITY'));assert.deepEqual(item.basis.source_trace.adr.rights_proof.rights_grant_refs,[toWireRef(traceGrant.ref)]);
  if(process.env.GEOX_TEST_FULL_A08_FIXTURE)await writeFile(process.env.GEOX_TEST_FULL_A08_FIXTURE,JSON.stringify({field_id:f.profile.field_id,question:{review_id,status:f.row.result.status,action_authority:false,created_at:f.row.created_at,intent:f.row.basis.intent,basis_sha256:f.row.result.basis_sha256},assessment:resultBody,scientific:visible,program:{fact_id:f.plan.fact_id,source:f.plan.source,occurred_at:f.plan.occurred_at,payload:f.plan.record_json.payload},basis:item}),{mode:0o600});
  const readBasis=()=>app.inject({method:'GET',url:basisPath+'/'+item.fact_id,headers:{authorization:'Bearer fixture-manager'}});
  assert.equal((await readBasis()).statusCode,200);traceRights=false;assert.equal((await readBasis()).statusCode,409);traceRights=true;
  console.log('PASS_SAME_MANAGER_PLAN_BASIS_EXACT_NATIVE_APPLICABILITY_TRACE_ONLY');
  display=false;assert.equal((await getScience(f.row)).json().display_status,'DISPLAY_PERMISSION_NOT_ESTABLISHED');
  permits.delete(review_id);assert.deepEqual((await f.req(app,'GET',f.row)).json(),resultBody);
  assert.deepEqual((await f.req(app,'POST',f.row)).json(),resultBody);assert.deepEqual(JSON.parse(await readFile(statePath,'utf8')),persisted);
  permits.set(f.other.review_id,createPermit(f.other));assert.equal((await f.req(app,'GET',f.other)).json().native_request_available,true);
  const successor=await f.req(app,'POST',f.other);assert.equal(successor.json().status,'NATIVE_PER_CROP_EVALUATIONS_RECORDED',successor.payload);
  assert.equal(successor.json().assessment_refs.length,2);assert.notDeepEqual(successor.json().assessment_refs,resultBody.assessment_refs);
  assert.deepEqual((await f.req(app,'GET',f.row)).json(),resultBody);
  const preserved=traceSelection;
  traceSelection={...traceSelection,adr:{review_id:f.other.review_id,basis_sha256:f.other.result.basis_sha256,journal_sha256:f.journals.get(f.other.review_id).at(-1).result_sha256,assessment_refs:successor.json().assessment_refs}};
  assert.equal((await capture()).json().error,'DECISION_ADR_PLAN_REVIEW_LINK_REQUIRED');assert.equal(f.basisFacts.size,1);
  traceSelection=preserved;assert.equal((await readBasis()).statusCode,200);
  // Actual existing P4 handler accepts only new confirmed evidence, then
  // newly admitted A08 evaluation of that exact successor. No new mechanism.
  const doc={document_id:'fixture-new-confirmed-report',revision:1,original_sha256:'d'.repeat(64),candidate_sha256:'e'.repeat(64),boundary_sha256:digest(f.boundary),confirmation_fact_id:'fixture-confirmation',epistemic_class:'ASSERTION',scientific_qualification:'NOT_ESTABLISHED',candidates:[{row_number:1,epistemic_class:'ASSERTION',provenance_class:'USER',scientific_qualification:'NOT_ESTABLISHED',laboratory_identity_verified:false,unit:'1',method:'fixture-method',value:6,depth_top_cm:0,depth_bottom_cm:20,sampled_on:'2026-12-01'}]};
  const next=f.makeReview('linked-followup', [doc]);
  const followupPath='/api/v1/manager/fields/'+f.profile.field_id+'/crop-reviews/'+review_id+'/followups';
  const link=await app.inject({method:'POST',url:followupPath,headers:{authorization:'Bearer fixture-manager'},payload:{followup_id:'fixture-p4-link',successor_review_id:next.review_id}});
  assert.equal(link.statusCode,200,link.payload);assert.equal(link.json().result.status,'SUCCESSOR_CONTEXT_LINKED');
  assert.equal(f.followups.size,1);
  permits.set(next.review_id,createPermit(next));
  const successorLinked=await f.req(app,'POST',next);assert.equal(successorLinked.json().status,'NATIVE_PER_CROP_EVALUATIONS_RECORDED',successorLinked.payload);
  retainedSelections=[preserved];traceSelection={...preserved,approval_ref:'fixture-plan-trace-successor',adr:{review_id:next.review_id,basis_sha256:next.result.basis_sha256,journal_sha256:f.journals.get(next.review_id).at(-1).result_sha256,assessment_refs:successorLinked.json().assessment_refs}};
  traceRights=false;assert.equal((await capture('fixture-basis-second')).statusCode,409);assert.equal(f.basisFacts.size,1);
  traceRights=true;const second=await capture('fixture-basis-second');assert.equal(second.statusCode,200,second.payload);
  assert.equal(second.json().item.basis.program_fact_id,f.plan.fact_id);assert.deepEqual(second.json().item.basis.source_trace.adr.assessment_refs,successorLinked.json().assessment_refs);assert.equal(f.basisFacts.size,2);
  const oldRead=await readBasis();assert.equal(oldRead.statusCode,200,oldRead.payload);assert.deepEqual(oldRead.json().item,item);
  assert.equal((await app.inject({method:'GET',url:basisPath+'/'+second.json().item.fact_id,headers:{authorization:'Bearer fixture-manager'}})).statusCode,200);
  console.log('PASS_EXISTING_P4_FOLLOWUP_EXACT_NEW_EVIDENCE_SAME_PLAN_SECOND_BASIS_AND_HISTORY');
  // Expired/removed admission cannot become a new display approval, even
  // if the source callback returns it after the original run was revoked.
  display=true;displayApproval=permit.approval_ref;
  assert.equal((await getScience(f.row)).json().display_status,'DISPLAY_PERMISSION_NOT_ESTABLISHED');
  displayApproval='independent-fixture-status-display';assert.equal((await getScience(f.row)).json().display_status,'AUTHORIZED_RECORDED_RESULT');
  // Real HTTP server accepts the previously authorized write; the independent
  // permit disappears in flight. Do not expose receipt or repeat execution.
  permits.set(f.revoked.review_id,createPermit(f.revoked));
  const previous=Object.keys(JSON.parse(await readFile(statePath,'utf8')).metadata.idempotency).length;
  server.prependOnceListener('request',()=>permits.delete(f.revoked.review_id));
  const inFlight=await f.req(app,'POST',f.revoked);
  assert.equal(inFlight.json().status,'OUTCOME_RECONCILIATION_REQUIRED',inFlight.payload);
  assert.equal(f.journals.get(f.revoked.review_id).filter(e=>e.result.event==='WRITE_RECEIPT').length,0);
  const afterFlight=JSON.parse(await readFile(statePath,'utf8'));assert.equal(Object.keys(afterFlight.metadata.idempotency).length,previous+1);
  assert.deepEqual((await f.req(app,'POST',f.revoked)).json(),inFlight.json());assert.deepEqual(JSON.parse(await readFile(statePath,'utf8')),afterFlight);
  console.log('PASS_NATIVE_POST_SEND_REVOCATION_UNKNOWN_OUTCOME_NO_RETRY');
  f.revokeManager();assert.equal((await f.req(app,'GET',f.row)).statusCode,403);
  console.log('PASS_CUSTOMER_NATIVE_FULL_A08_CROP_SCOPE_REEVALUATION_HISTORICAL_DISPLAY_TEST_ONLY');
 }finally{delete process.env.ADR_PILOT_BOOTSTRAP_PACKAGE_B64;delete process.env.ADR_PILOT_TOKEN_BINDINGS_JSON;await app?.close();if(server?.listening)await new Promise(ok=>server.close(ok));await rm(dir,{recursive:true,force:true});}
});
