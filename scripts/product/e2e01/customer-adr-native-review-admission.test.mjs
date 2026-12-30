import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {customerWorkspaceProfile,customerWorkspaceLiveRoute,customerWorkspaceDirectory} from './contract.mjs';
import {prepareCustomerAdrNativeReviewV1} from './customer-adr-native-review-admission.mjs';
import {registerManagerPilotModuleV1} from '../../../apps/server/src/modules/product/registerManagerPilotModuleV1.ts';
import {digest} from '../../../apps/server/src/domain/field/soil_csv_p2_v1.ts';
import Fastify from '../../../apps/server/node_modules/fastify/fastify.js';

const subject='90cfa68e-fda1-4eb9-82d1-2128595dba57';
function fixture(){
 let policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'Isolated review',revision:1,status:'ACTIVE',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY','REQUEST_CROP_REVIEW','READ_CROP_REVIEW'],approval_ref:'fixture-land',expires_at:new Date(Date.now()+240000).toISOString()};
 const profile=customerWorkspaceProfile(policy,subject);
 const config={customerWorkspace:'TEST_ONLY',r2DecisionWorkbench:'TEST_ONLY',writeAdmitted:true,subject,ownerPolicy:'fixture-policy',fdwKit:'fixture-fdw'};
 const scope={...profile.scope,field_id:profile.field_id},a={...scope,actor_id:'fdw_'+subject,mapping_version:'fdw-local-mapping-v1'};
 const boundary={geometry:{type:'Polygon',coordinates:[[[1,1],[2,1],[2,2],[1,1]]]},updated_ts_ms:'123'};
 const records=new Map(),journals=new Map();const makeReview=review_id=>{
  const intent={review_id,target_start_date:'2027-04-01',target_end_date:'2027-10-01',crop_codes:['CORN','SOYBEAN'],documents:[]};
  const basis={scope,intent,audit:{credential_ref:'a'.repeat(64)},boundary_sha256:digest(boundary),documents:[],boundary};
  const result={status:'PENDING_NATIVE_ASSESSMENT',action_authority:false,basis_sha256:digest(basis)};
  const row={review_id,actor_id:a.actor_id,intent_sha256:digest({scope,actor_id:a.actor_id,intent}),basis,result,result_sha256:digest(result)};
  records.set(review_id,row);journals.set(review_id,[]);return row;
 };
 const row=makeReview('admitted-question'),other=makeReview('other-question');
 // Existing SQL boundary is mocked, never connect to a real customer DB.
 const pool={async connect(){return {release(){},async query(sql,args){
  if(/^(BEGIN|COMMIT|ROLLBACK|SET LOCAL)/.test(sql))return {rows:[]};
  if(sql.includes('FROM public.field_index_v1'))return {rows:[{field_id:scope.field_id}],rowCount:1};
  if(sql.includes('FROM public.field_polygon_v1'))return {rows:[{polygon_geojson_json:boundary.geometry,updated_ts_ms:boundary.updated_ts_ms}],rowCount:1};
  if(sql.includes('FROM geox_manager_v1.field_crop_review_p3_v1'))return {rows:records.has(args[4])?[structuredClone(records.get(args[4]))]:[]};
  if(sql.includes('FROM geox_manager_v1.field_native_assessment_p3p_v1'))return {rows:structuredClone(journals.get(args[4])??[])};
  if(sql.includes('INSERT INTO geox_manager_v1.field_native_assessment_p3p_v1')){
   const [, , , ,analysis_id,review_id,actor_id,raw,result_sha256]=args;
   journals.get(review_id).push({analysis_id,actor_id,result:JSON.parse(raw),result_sha256});return {rows:[],rowCount:1};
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
  authority=registerManagerPilotModuleV1(app,pool,{issuer:profile.tenantRef.issuer,identity,canonicalTenantRef:profile.tenantRef,...ports,
   ...prepareCustomerAdrNativeReviewV1({config,profile,readConfig:()=>config,readPolicy:()=>policy,pool,authority:()=>authority,source})});
  await app.ready();return app;
 }
 const path=row=>'/api/v1/manager/fields/'+profile.field_id+'/crop-reviews/'+row.review_id+'/native-assessment';
 const req=(app,method,row,token='fixture-manager')=>app.inject({method,url:path(row),headers:token?{authorization:'Bearer '+token}:{},...(method==='POST'?{payload:{}}:{})});
 return {profile,config,a,row,other,pool,journals,open,req,readPolicy:()=>policy,replacePolicy:p=>policy=p,revokeManager:()=>{isManager=false}};
}
test('existing customer route with no independently admitted native source reports unavailable and reserves no work',async()=>{
 const f=fixture(),app=await f.open();
 try{
  const get=await f.req(app,'GET',f.row);assert.equal(get.statusCode,200);assert.equal(get.json().status,'NOT_REQUESTED');assert.equal(get.json().native_request_available,false);
  const post=await f.req(app,'POST',f.row);assert.equal(post.statusCode,403);assert.equal(post.json().error,'CUSTOMER_ADR_NATIVE_REVIEW_ADMISSION_REQUIRED');
  assert.equal(f.journals.get(f.row.review_id).length,0);
  assert.equal((await f.req(app,'GET',f.row,'')).statusCode,401);
  f.revokeManager();assert.equal((await f.req(app,'GET',f.row)).statusCode,403);
 }finally{await app.close();}
});

test('existing customer scoped route uses actual isolated native ADR HTTP A01/A07, independent admission revokes future calls and retains journal', {skip:!process.env.GEOX_TEST_ADR_NATIVE_HOST_SOURCE},async()=>{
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
 const {createAuthorityRecoveryCheckpoint}=await imp('packages/recovery-operations/src/index.mjs');
 const {initializePilotRuntime,createPilotHttpServer}=await imp('deploy/adr-pilot-host/server.mjs');
 const {toWireRef}=await imp('acceptance/v0.3-pilot-release/fixture.mjs');
 const ownership={organizationId:f.profile.organizationRef.id,tenantId:f.profile.scope.tenant_id};
 const nativeTarget={...ownership,programId:'fixture-program'};
 const env=createEnvironment(),ledger=env.ledger;
 const qualified=makeQualifiedKnowledge(env,{label:'customer-p16-fixture',assertion:'TEST_ONLY fixture evidence; no field recommendation.',ownership,useTarget:USE_APPLICABILITY});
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
 env.profile=publishAuthorizedProfile(env,{logicalId:'profile.customer-fixture',profile:baseProfile(env,{controlScope:ownership})});
 env.deploymentManager=deploymentManager;
 env.deploymentManagerRole=publishBuiltinRoleAssignment({ledger,logicalId:'role.fixture-deploy',version:'1',principal:deploymentManager,role:'DEPLOYMENT_MANAGER',scope:nativeTarget,audit:audit('fixture-admin')});
 const actor=principal('fixture-a01','SERVICE_ACCOUNT'),runtimeActor=principal('fixture-a07','SERVICE_ACCOUNT');
 env.runtimePrincipal=runtimeActor;
 env.runtimeRole=publishBuiltinRoleAssignment({ledger,logicalId:'role.fixture-runtime',version:'1',principal:runtimeActor,role:'RUNTIME_SERVICE',scope:nativeTarget,audit:audit('fixture-admin')});
 const decisionType='FIXTURE_NATIVE_MANAGER_REVIEW',use='CORN_IRRIGATION_APPLICABILITY';
 const original=baseDeployment(env);
 const deployment=publishAuthorizedDeployment(env,{logicalId:'deployment.customer-fixture',deployment:{...original,effectiveInterval:{start:'2026-08-16T00:00:00Z',end:'2030-01-01T00:00:00Z'},deploymentScope:{...original.deploymentScope,...nativeTarget,decisionTypes:[decisionType]}}});
 const scope={...ownership,resourceType:'DECISION_PROBLEM'};
 const assignment=role(actor,'fixture-problem-create',PERMISSIONS.DECISION_PROBLEM_CREATE,scope);
 const retrievalAuth=createRuntimeReadAuthorization(env,deployment.ref.logicalId,{deployment:deployment.semanticPayload}).recorded.ref;
 const wirePrincipal=x=>({principal_id:x.principalId,type:x.type,organization_id:x.organizationId,tenant_id:x.tenantId,program_ids:x.programIds});
 const {basis,result,review_id}=f.row;
 let permit={approval_ref:'independent-fixture-native-review',valid_until_ms:Date.now()+120000,
  mapping:{manager_scope:f.a,review_id,basis_sha256:result.basis_sha256,intent:basis.intent,target_binding_ref:'fixture-exact-field',decision_mapping_ref:'fixture-exact-mapping',target_ref:{organization_id:ownership.organizationId,tenant_id:ownership.tenantId,field_id:f.profile.field_id},deployment_ref:toWireRef(deployment.ref),runtime_profile_ref:toWireRef(env.profile.ref),knowledge_release_ref:toWireRef(env.release.ref),decision_type:decisionType,objective_code:'FIXTURE_TRANSPORT_ONLY',use_purpose:use,decision_horizon:{duration:'P12D'},decision_deadline:'2027-04-01T00:00:00.000Z',crop_action_bindings:basis.intent.crop_codes.map(crop_code=>({crop_code,action_code:crop_code}))},
  a01:wirePrincipal(actor),a07:wirePrincipal(runtimeActor),runtime_authorization_ref:toWireRef(retrievalAuth)};
 const dir=await mkdtemp(join(tmpdir(),'geox-p16-native-review-'));let server,app;
 try{
  assert.ok(!process.env.ADR_PILOT_BOOTSTRAP_PACKAGE_B64&&!process.env.ADR_PILOT_TOKEN_BINDINGS_JSON);
  process.env.ADR_PILOT_BOOTSTRAP_PACKAGE_B64=Buffer.from(JSON.stringify({checkpoint:createAuthorityRecoveryCheckpoint({ledger,capturedAt:new Date().toISOString()}),metadata:{mode:'TEST_ONLY_NATIVE_GEOX_CONTRACT',idempotency:{},workbenchAccess:{}}})).toString('base64');
  process.env.ADR_PILOT_TOKEN_BINDINGS_JSON=JSON.stringify({'fixture-a01-token':wirePrincipal(actor),'fixture-a07-token':wirePrincipal(runtimeActor)});
  const statePath=join(dir,'state.json'),runtime=await initializePilotRuntime({statePath,snapshotDir:join(dir,'snapshots'),allowSyntheticBootstrap:false});
  delete process.env.ADR_PILOT_BOOTSTRAP_PACKAGE_B64;delete process.env.ADR_PILOT_TOKEN_BINDINGS_JSON;
  // No A08 or any other operation authorized by these isolated fixture tokens.
  for(const [who,ops] of [[actor,['createDecisionProblem']],[runtimeActor,['executeKnowledgeRetrieval']]]){
   runtime.tokenOperationPolicies.set(JSON.stringify({principalId:who.principalId,type:who.type,organizationId:who.organizationId,tenantId:who.tenantId,programIds:who.programIds}),ops);
  }
  server=createPilotHttpServer(runtime);server.listen(0,'127.0.0.1');await once(server,'listening');
  const source={mode:'TEST_ONLY',admission:permit,loopbackPort:server.address().port,readRunAdmission:async()=>permit,
   async createA01Authorization({request,request_sha256,approval_ref,basis_sha256}){
    assert.equal(approval_ref,permit.approval_ref);assert.equal(basis_sha256,permit.mapping.basis_sha256);
    const d=authorizeDecisionProblemCreation({principal:actor,roleAssignments:[runtime.ledger.resolve(assignment.ref)],authorizationScope:{...scope,resourceId:request.logical_id}});assert.equal(d.allowed,true);
    const ref=recordAuthorizationDecision({ledger:runtime.ledger,decision:d,audit:{...audit(actor.principalId,actor.type),details:{request_sha256,approval_ref,basis_sha256}}}).ref;runtime.persist();return toWireRef(ref);
   },getCredential:async(k)=>k==='A01'?'fixture-a01-token':k==='A07'?'fixture-a07-token':null};
  const a08=await fetch('http://127.0.0.1:'+server.address().port+'/v1/applicability-assessments',{method:'POST',headers:{authorization:'Bearer fixture-a07-token','content-type':'application/json'},body:'{}'});
  assert.equal(a08.status,404);
  for(const changed of [
   {...permit,mapping:{...permit.mapping,manager_scope:{...permit.mapping.manager_scope,field_id:'other-field'}}},
   {...permit,mapping:{...permit.mapping,target_ref:{...permit.mapping.target_ref,tenant_id:'other-native-tenant'}}},
  ])assert.throws(()=>prepareCustomerAdrNativeReviewV1({config:f.config,profile:f.profile,readConfig:()=>f.config,readPolicy:f.readPolicy,pool:f.pool,authority:()=>null,source:{...source,admission:changed}}),/ADMISSION_REQUIRED/);
  const savedOriginalPermit=permit;
  permit={...permit,approval_ref:f.readPolicy().approval_ref};
  const unadmitted=prepareCustomerAdrNativeReviewV1({config:f.config,profile:f.profile,readConfig:()=>f.config,readPolicy:f.readPolicy,pool:f.pool,authority:()=>null,source:{...source,admission:permit}});
  assert.equal(await unadmitted.customerNativeReviewAvailable(f.a,f.row.review_id,f.row.result.basis_sha256,0),false);
  permit=savedOriginalPermit;
  app=await f.open(source);
  let response=await f.req(app,'GET',f.other);assert.equal(response.json().native_request_available,false);
  assert.equal((await f.req(app,'POST',f.other)).statusCode,403);assert.equal(f.journals.get(f.other.review_id).length,0);
  assert.equal((await f.req(app,'GET',f.row)).json().native_request_available,true);
  const approved=permit;
  let p=f.readPolicy();f.replacePolicy({...p,field_grants:p.field_grants.filter(x=>x!=='REQUEST_CROP_REVIEW')});
  assert.equal((await f.req(app,'GET',f.row)).json().native_request_available,false);
  assert.equal((await f.req(app,'POST',f.row)).statusCode,403);assert.equal(f.journals.get(review_id).length,0);f.replacePolicy(p);
  // A replacement permit cannot be spliced into the current review binding.
  permit={...approved,mapping:{...approved.mapping,basis_sha256:'f'.repeat(64)}};
  assert.equal((await f.req(app,'GET',f.row)).json().native_request_available,false);
  assert.equal((await f.req(app,'POST',f.row)).statusCode,403);assert.equal(f.journals.get(review_id).length,0);
  permit=null;
  assert.equal((await f.req(app,'POST',f.row)).statusCode,403);assert.equal(f.journals.get(review_id).length,0);
  permit=approved;
  response=await f.req(app,'POST',f.row);assert.equal(response.statusCode,200,response.payload);
  const resultBody=response.json();
  assert.equal(resultBody.status,'NATIVE_RETRIEVAL_RECORDED_CONTEXT_REQUIRED',response.payload);
  assert.deepEqual(resultBody.receipts.map(x=>x.operation),['createDecisionProblem','executeKnowledgeRetrieval']);
  assert.deepEqual(resultBody.assessment_refs,[]);assert.equal(resultBody.action_authority,false);
  const persisted=JSON.parse(await readFile(statePath,'utf8'));assert.equal(Object.keys(persisted.metadata.idempotency).length,2);
  permit=null;
  assert.deepEqual((await f.req(app,'GET',f.row)).json(),resultBody);assert.deepEqual((await f.req(app,'POST',f.row)).json(),resultBody);
  assert.deepEqual(JSON.parse(await readFile(statePath,'utf8')),persisted);
  f.revokeManager();assert.equal((await f.req(app,'GET',f.row)).statusCode,403);
  console.log('PASS_CUSTOMER_NATIVE_A01_A07_EXACT_HTTP_SCOPE_REVOKE_JOURNAL_NO_A08_TEST_ONLY');
 }finally{delete process.env.ADR_PILOT_BOOTSTRAP_PACKAGE_B64;delete process.env.ADR_PILOT_TOKEN_BINDINGS_JSON;await app?.close();if(server?.listening)await new Promise(ok=>server.close(ok));await rm(dir,{recursive:true,force:true});}
});
