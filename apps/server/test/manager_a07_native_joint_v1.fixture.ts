import {composeCustomerNativeRuntimeV1} from '../src/runtime/twin_runtime/customer_native_runtime_composer_v1.js';
import {PostgresMcftFieldTwinReadApiV1} from '../src/services/mcft_field_twin_read_api_v1.js';
import {persistCustomerNativeRuntimeTestOnlyV1} from '../src/persistence/twin_runtime/postgres_customer_native_runtime_repository_v1.js';
import type {CustomerScalarRuntimeConfigV1} from '../src/domain/twin_runtime/customer_scalar_runtime_config_v1.js';
import type {ManagerBasisSourceSelectionV1} from '../src/domain/decision/manager_decision_time_basis_v1.js';
import {prepareT14RealIdentityJoint} from './t14_real_identity_joint_v1.fixture.js';
// Real native Commercial schema and CAP07 trigger; only identity/directory are injected test ports.
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {Pool} from 'pg';
import {type FormalIdentityPortV1,type ManagerActionV1,type GeoxLandGrantV1} from '../src/auth/manager_authority_v1.js';
import {registerManagerPilotModuleV1,type ManagerPilotCompositionV1} from '../src/modules/product/registerManagerPilotModuleV1.js';

assert.equal(process.env.P6_TEST_ONLY,'1');
assert.equal(process.env.GITHUB_ACTIONS,'true');
assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');
const adminUrl=new URL(String(process.env.P6_TEST_DATABASE_URL??''));
const runtimeUrl=new URL(String(process.env.P6_TEST_RUNTIME_URL??''));
assert.equal(adminUrl.hostname,'127.0.0.1');assert.equal(adminUrl.pathname,'/geox_p6_bc_native_test');assert.equal(adminUrl.username,'landos');
assert.equal(runtimeUrl.host,adminUrl.host);assert.equal(runtimeUrl.pathname,adminUrl.pathname);assert.equal(runtimeUrl.username,'geox_runtime_v1');
const admin=new Pool({connectionString:adminUrl.href,max:1});
const runtime=new Pool({connectionString:runtimeUrl.href,max:4});
const app=Fastify({logger:false});
const realConfig=process.env.GEOX_ISOLATED_KEYCLOAK_CONFIG?JSON.parse(await readFile(process.env.GEOX_ISOLATED_KEYCLOAK_CONFIG,'utf8')):null;
const realManager=process.env.GEOX_REAL_MANAGER_INTEGRATION==='1'?await prepareRealManagerIdentity(realConfig,{r2:true}):null;
const tenant=realManager?.tenant??{issuer:'https://directory.fixture.invalid',id:'canonical-t',version:'1'};
const member=realManager?.membership??{...tenant,id:'member'}, issuer=realManager?.issuer??'https://idp.fixture.invalid';
const t='p6_native_t',p='p6_native_p',g='p6_native_g',f=realManager?.field??(process.env.P6_KNMI_HISTORY_SOURCE?'field_geox_e2e01_001':'p6_native_f');
const subject=realManager?.subject??'human-native',actorId=realManager?'fdw_'+subject:'p6_native_actor',mappingVersion=realManager?'fdw-local-mapping-v1':'1';
const issued=new WeakSet<object>();let active=true,allowCreate=false,wrongGroup=false;
const grants=new Set<ManagerActionV1>();
 const w1BrowserField='w1-browser-independent-fixture';let w1BrowserActive=false;
let inventoryMode:'normal'|'unavailable'|'stale'|'other-subject'|'duplicate'|'wrong-action'='normal';
const identity:FormalIdentityPortV1={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',
 async verify(token,requested){assert.deepEqual(requested,tenant);if(token!=='fixture-native'||!active)throw Error('deny');const ctx={};issued.add(ctx);return ctx;},
 authorize(ctx){assert.ok(issued.has(ctx as object));return {issuer,subject:'human-native',principal_kind:'HUMAN',canonical_tenant_ref:tenant,membership_ref:member,membership_status:'ACTIVE',mapping_version:'1',credential_ref:'3'.repeat(64),valid_until:new Date(Date.now()+30000).toISOString()};},
 authorizeResource(ctx){assert.ok(issued.has(ctx as object)&&allowCreate);return {};},
 invalidate(ctx){issued.delete(ctx as object);}
};
const authorityConfig:ManagerPilotCompositionV1={identity:realManager?.identity??identity,issuer,canonicalTenantRef:tenant,async resolveLandGrant({assertion,field_id,action}){
 if(assertion.subject!==subject||assertion.mapping_version!==mappingVersion)return null;
 if(action==='CREATE_FIELD'?!allowCreate:field_id!==(w1BrowserActive?w1BrowserField:f)||!grants.has(action))return null;
 const now=Date.now();return {status:'ACTIVE',issuer,subject,canonical_tenant_ref:tenant,membership_ref:member,mapping_version:mappingVersion,source_ref:{...tenant,id:'grant'},actor_id:actorId,tenant_id:t,project_id:p,group_id:wrongGroup?'other':g,field_id,action,checked_at:new Date(now).toISOString(),valid_until:new Date(now+30000).toISOString()} as GeoxLandGrantV1;
}};
authorityConfig.resolveLandInventory=async({assertion})=>{
 if(inventoryMode==='unavailable')throw Error('directory unavailable');
 const now=Date.now(),checked=inventoryMode==='stale'?now-70000:now;
 const grant=await authorityConfig.resolveLandGrant({assertion,field_id:w1BrowserActive?w1BrowserField:f,action:'READ_FIELD_GEOMETRY'});
 const items=grant?[{...grant,action:inventoryMode==='wrong-action'?'UPDATE_FIELD' as const:grant.action}]:[];
 return {purpose:'LIST_MANAGED_FIELDS',status:'ACTIVE',issuer,subject:inventoryMode==='other-subject'?'other':subject,canonical_tenant_ref:tenant,membership_ref:member,mapping_version:mappingVersion,source_ref:{...tenant,id:'inventory'},checked_at:new Date(checked).toISOString(),valid_until:new Date(checked+30000).toISOString(),grants:inventoryMode==='duplicate'?[...items,...items]:items};
};

import {execFileSync} from 'node:child_process';
import {createManagerReviewedSowingReaderV1,reviewedSowingProjectionRole} from '../src/domain/decision/manager_reviewed_sowing_reader_v1.js';
import {ManagerAuthorityErrorV1} from '../src/auth/manager_authority_v1.js';
import {randomBytes} from 'node:crypto';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import {createIsolatedKeycloakCredentialBinding} from '../../../scripts/product/e2e01/adr-formal-credential.mjs';
import {sha as privateSha,sealOwnerDisplayApproval,ownerDisplaySchema,createOwnerDisplayApprovalLoader,createIsolatedPrivateCredentialBinding,createPrivateLoopbackTransport} from '../../../scripts/product/e2e01/adr-private-admission.mjs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {once} from 'node:events';
import {digest,sha256} from '../src/domain/field/soil_csv_p2_v1.ts';
import {readRetainedS2FieldReferenceV1,readS2IncrementalFieldReferenceV1} from '../src/services/retained_s2_field_reference_v1.js';
import {retainedKnmiStationReferenceV1} from '../src/domain/agronomy/knmi_station_history_v1.ts';
import {assertCompletedRecovery} from '../../../scripts/product/e2e01/adr-formal-run-admission.mjs';
import {readManagerNativeReviewJournalV1} from '../src/routes/manager_native_review_v1.ts';
import {createBoundedNativeReviewAdmissionV1} from '../src/domain/agronomy/e2e01_native_review_admission_v1.ts';
import {createE2E01CustomerDisplayAdmissionV1} from '../src/product_projection/customer/e2e01_customer_display_admission_v1.ts';
import {exerciseManagerBrowserRecovery} from './manager_browser_recovery_v1.fixture.mjs';
import {evaluatePreseasonSoilAcidityV1} from '../src/domain/agronomy/preseason-soil-acidity-v1.mjs';
import {prepareRealManagerIdentity} from '../../../scripts/product/e2e01/fdw-real-manager.fixture.mjs';
assert.equal(process.env.GITHUB_EVENT_NAME,'pull_request');
assert.equal(process.versions.node.split('.')[0],'24');
assert.ok(!process.env.ADR_PILOT_BOOTSTRAP_PACKAGE_B64&&!process.env.ADR_PILOT_TOKEN_BINDINGS_JSON&&!process.env.ADR_PILOT_STATE_PATH&&!process.env.ADR_PILOT_SNAPSHOT_DIR);
const root=resolve(process.env.ADR_NATIVE_SOURCE??'');
const dual=process.env.GEOX_T13_DUAL_CROP_JOINT==='1';
if(dual)assert.ok(realManager&&realConfig&&process.env.GITHUB_REPOSITORY==='liyongshang44-max/farm-decision-workspace'&&process.env.P6_KNMI_HISTORY_SOURCE);
assert.equal(execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),dual?'1212ddea854a565b16343537fc8e79f40e324d63':'a7a058a6d4b6cce97727af3553cc21d9d79d572b');
const imp=(p:string)=>import(pathToFileURL(join(root,p)).href);
const {createDeploymentEnvironment,baseDeployment,publishAuthorizedDeployment,createRuntimeReadAuthorization}=await imp('acceptance/deployment/fixture.mjs');
const {PERMISSIONS,publishRoleAssignment,publishBuiltinRoleAssignment,authorizeDecisionProblemCreation,recordAuthorizationDecision}=await imp('packages/authorization/src/index.mjs');
const {audit,writeAuthorization}=await imp('acceptance/context-manifest/fixtures.mjs');
const climateHistory=process.env.P6_KNMI_HISTORY_SOURCE?JSON.parse(await readFile(process.env.P6_KNMI_HISTORY_SOURCE,'utf8')):null;
const climateGeometry=climateHistory?JSON.parse(await readFile(process.env.P6_PDOK_GEOMETRY!,'utf8')):null;
const {createInspectionAuthorization}=await imp('acceptance/workbench/fixture.mjs');
const {createAuthorityRecoveryCheckpoint,restoreAuthorityRecoveryCheckpoint}=await imp('packages/recovery-operations/src/index.mjs');
const {publishRightsGrant,publishRightsRevocation,evaluateRightsReadOnly}=await imp('packages/rights-authority/src/index.mjs');
const {licensedPublicationFixture}=await imp('acceptance/derived-knowledge/fixture.mjs');
const {initializePilotRuntime,createPilotHttpServer}=await imp('deploy/adr-pilot-host/server.mjs');
const {boundedMemberDisplay,customerEvidenceMemberHash,customerEvidenceRequestHash}=await imp('deploy/adr-pilot-host/customer-evidence.mjs');
const {toWireRef}=await imp('acceptance/v0.3-pilot-release/fixture.mjs');
if(realConfig)assert.equal(process.env.GEOX_RUNTIME_INTEGRATION_TEST_ONLY,'1');
const owner={principalId:'fixture-joint-rights-owner',type:'USER',organizationId:'org-a',tenantId:'tenant-a'};
const env=createDeploymentEnvironment('geox-joint-test-only',{},{sourceFixture:licensedPublicationFixture('geox-joint',owner)});
if(realConfig){
 const realRuntime={...env.runtimePrincipal,principalId:realConfig.subjects.A07};
 const role=publishBuiltinRoleAssignment({ledger:env.ledger,logicalId:'role.geox-joint-real-service-runtime',version:'1',principal:realRuntime,role:'RUNTIME_SERVICE',scope:{organizationId:'org-a',tenantId:'tenant-a',programId:'pilot-a'},audit:audit(owner,'joint-real-service-runtime')});
 env.runtimePrincipal=realRuntime;env.runtimeRole=role;
}
const dualWorld=dual?(await imp('acceptance/t13-crop-establishment/fixture.mjs')).createDualCropTestWorld('joint',{environment:env,effectiveInterval:{start:'2026-08-16T00:00:00Z',end:'2030-01-01T00:00:00Z'},sitePredicate:{semanticId:'fixture.site.ph',operator:'EQUALS',value:'6.4',unit:'pH'},sourceFixtureForMember:(label:string)=>licensedPublicationFixture(label,owner)}):null;
const decisionType='FIXTURE_NATIVE_MANAGER_REVIEW',use='CORN_IRRIGATION_APPLICABILITY',original=baseDeployment(env);
const deployment=publishAuthorizedDeployment(env,{logicalId:'deployment.geox-joint-test-only',deployment:{...original,effectiveInterval:{start:'2026-08-16T00:00:00Z',end:'2030-01-01T00:00:00Z'},deploymentScope:{...original.deploymentScope,decisionTypes:[decisionType]}}});
const actor={principalId:realConfig?.subjects.A01??'fixture-geox-joint-proxy',type:'SERVICE_ACCOUNT',organizationId:'org-a',tenantId:'tenant-a',programIds:['pilot-a']},runtimeActor=env.runtimePrincipal;
const wirePrincipal=(x:any)=>({principal_id:x.principalId,type:x.type,organization_id:x.organizationId,tenant_id:x.tenantId,program_ids:x.programIds});
const target={organization_id:'org-a',tenant_id:'tenant-a',field_id:'field-1'};
const scope={organizationId:'org-a',tenantId:'tenant-a',resourceType:'DECISION_PROBLEM'};
const assignment=publishRoleAssignment({ledger:env.ledger,logicalId:'role.geox-joint-test-only.problem',version:'1',principal:actor,role:'TEST_ONLY_DECISION_PROBLEM_CREATOR',roleDefinitionVersion:'1',permissions:[PERMISSIONS.DECISION_PROBLEM_CREATE],scope,audit:audit(actor,'joint-problem-role')});
const retrievalAuth=createRuntimeReadAuthorization(env,deployment.ref.logicalId,{deployment:deployment.semanticPayload}).recorded.ref;
const dualAuth=dualWorld?createRuntimeReadAuthorization(env,dualWorld.deployment.ref.logicalId,{deployment:dualWorld.deployment.semanticPayload}).recorded.ref:null;
const role=publishBuiltinRoleAssignment({ledger:env.ledger,logicalId:'role.geox-joint-test-only.inspect',version:'1',principal:runtimeActor,role:'AGRONOMY_REVIEWER',scope:{organizationId:'org-a',tenantId:'tenant-a'},audit:audit(actor,'joint-inspection-role')});
const q=env.qualified,k=q.knowledge.ref;
const inspection=createInspectionAuthorization({env},{knowledgeRef:k,principal:runtimeActor,roleAssignments:[role]});assert.equal(inspection.decision.allowed,true);
const ownerAudit=(id:string,at:string)=>({eventId:id,occurredAt:at,actor:{id:owner.principalId,type:owner.type}});
const stamp=new Date().toISOString();
const policy=env.ledger.resolve(q.artifact.semanticPayload.rightsSnapshot.policyRef);
const rights=publishRightsGrant({ledger:env.ledger,logicalId:'grant.geox-joint-test-only',version:'1',rightsPolicyRef:policy.ref,subjectRef:q.artifact.ref,grantee:{organizationId:'org-a',tenantId:'tenant-a',principalId:runtimeActor.principalId,principalType:runtimeActor.type},rules:[{operation:'DISPLAY_EXCERPT',purposes:['GEOX_CUSTOMER_EVIDENCE'],jurisdictions:['US'],obligations:['RETAIN_SOURCE_ATTRIBUTION_LICENSE_ADAPTATION_NOTICE']}],validFrom:stamp,validUntil:new Date(Date.now()+600000).toISOString(),grantorPrincipal:owner,audit:ownerAudit('joint-rights-grant',stamp)});
const item=boundedMemberDisplay(env.ledger,k,use,'CORN');
const dualGrants:any[]=[],traceGrants:any[]=[];
const dualMembers=dualWorld?dualWorld.members.map((m:any)=>{
 const item=boundedMemberDisplay(env.ledger,m.knowledgeRef,'CROP_ESTABLISHMENT_APPLICABILITY',m.crop==='maize'?'CORN':'SOYBEAN');
 const q=env.ledger.resolve({kind:item.artifact_ref.kind,logicalId:item.artifact_ref.logical_id,version:item.artifact_ref.version,semanticHash:item.artifact_ref.semantic_hash});
 const policy=env.ledger.resolve(q.semanticPayload.rightsSnapshot.policyRef);
 const inspection=createInspectionAuthorization({env},{knowledgeRef:m.knowledgeRef,principal:runtimeActor,roleAssignments:[role]});assert.equal(inspection.decision.allowed,true);
 const grant=publishRightsGrant({ledger:env.ledger,logicalId:'grant.t13.display.'+m.key,version:'1',rightsPolicyRef:policy.ref,subjectRef:q.ref,grantee:{organizationId:'org-a',tenantId:'tenant-a',principalId:runtimeActor.principalId,principalType:runtimeActor.type},rules:[{operation:'DISPLAY_EXCERPT',purposes:['GEOX_CUSTOMER_EVIDENCE'],jurisdictions:['US'],obligations:['RETAIN_SOURCE_ATTRIBUTION_LICENSE_ADAPTATION_NOTICE']}],validFrom:stamp,validUntil:new Date(Date.now()+600000).toISOString(),grantorPrincipal:owner,audit:ownerAudit('t13-rights-'+m.key,stamp)});
 dualGrants.push(grant);
 // Independent rights for retaining and displaying only the derived reference
 // metadata in this isolated source-trace fixture; not production decision use.
 traceGrants.push(publishRightsGrant({ledger:env.ledger,logicalId:'grant.r2.trace.'+m.key,version:'1',rightsPolicyRef:policy.ref,subjectRef:q.ref,grantee:{organizationId:'org-a',tenantId:'tenant-a',principalId:runtimeActor.principalId,principalType:runtimeActor.type},rules:['RETAIN_DERIVED','DISPLAY_EXCERPT'].map(operation=>({operation,purposes:['GEOX_R2_TEST_ONLY_SOURCE_TRACE'],jurisdictions:['US'],obligations:[]})),validFrom:stamp,validUntil:new Date(Date.now()+600000).toISOString(),grantorPrincipal:owner,audit:ownerAudit('r2-trace-rights-'+m.key,stamp)}));
 return {knowledge_ref:item.knowledge_ref,crop_code:item.crop_code,jurisdiction:'US',inspection_ref:toWireRef(inspection.recorded.ref),rights_policy_ref:toWireRef(policy.ref),evaluator_principal:owner,projection_sha256:customerEvidenceMemberHash(item)};
}):[];
let privateCredentials:ReturnType<typeof createIsolatedPrivateCredentialBinding>|Awaited<ReturnType<typeof createIsolatedKeycloakCredentialBinding>>|undefined;
const dir=await mkdtemp(join(tmpdir(),'geox-a07-joint-'));
let host:any;
const base='/api/v1/manager/fields',reviewPath=base+'/'+f+'/crop-reviews/review-no-soil',nativePath=reviewPath+'/native-assessment',evidencePath=reviewPath+'/knowledge-evidence';
const req=(method:'GET'|'POST'|'PUT',url:string,body?:any)=>realManager?realManager.request(method,url,body):app.inject({method,url,headers:{authorization:'Bearer fixture-native'},...(body===undefined?{}:{payload:body})});
try{
 const initialCheckpoint=createAuthorityRecoveryCheckpoint({ledger:env.ledger,capturedAt:new Date().toISOString()});
 process.env.ADR_PILOT_BOOTSTRAP_PACKAGE_B64=Buffer.from(JSON.stringify({checkpoint:initialCheckpoint,metadata:{mode:realConfig?'TEST_ONLY_GEOX_RUNTIME_INTEGRATION':'TEST_ONLY_GEOX_JOINT_BROWSER',idempotency:{},workbenchAccess:{}}})).toString('base64');
 const native=await initializePilotRuntime({statePath:join(dir,'state.json'),snapshotDir:join(dir,'snapshots'),allowSyntheticBootstrap:false});
 delete process.env.ADR_PILOT_BOOTSTRAP_PACKAGE_B64;assert.equal(native.ready,true);
 if(realConfig||!climateHistory)privateCredentials=realConfig?await createIsolatedKeycloakCredentialBinding({runtime:native,subjects:realConfig.subjects,clientSecrets:realConfig.secrets,ca:await readFile(realConfig.ca),isCurrent:async()=>true,validUntilMs:Date.now()+480000,contextIntegration:!!climateHistory,evidenceIntegration:dual}):createIsolatedPrivateCredentialBinding({runtime:native,a01:actor,a07:runtimeActor,validUntilMs:Date.now()+600000});
 const climateTokens=new Map<string,string>();
 if(climateHistory&&!realConfig){
  for(const [key,principal,operations] of [['CLIMATE_CONTEXT',actor,['createDecisionProblem','createContextDatum','createAuthorizedContextReference','resolveContextReference','createContextManifest']],['CLIMATE_RUNTIME',runtimeActor,['executeKnowledgeRetrieval','createApplicabilityAssessment']]] as const){
   const token=randomBytes(32).toString('base64url');climateTokens.set(key,token);native.tokenBindings.set(token,principal);native.tokenOperationPolicies.set(JSON.stringify({principalId:principal.principalId,type:principal.type,organizationId:principal.organizationId,tenantId:principal.tenantId??null,programIds:[...principal.programIds].sort()}),[...operations]);
  }
 }
 let mode='active',boundRequest:any=null,readCount=0;const writes:any[]=[];
 host=createPilotHttpServer(native);host.listen(0,'127.0.0.1');await once(host,'listening');
 const origin='http://127.0.0.1:'+host.address().port;
 if(realConfig){
  assert.equal((await fetch(origin+'/healthz')).status,200);
  assert.equal((await fetch(origin+'/ready')).status,503);
  assert.ok(await privateCredentials.getCredential('A01'));
  assert.ok(await privateCredentials.getCredential('A07'));
 }
 assert.equal((await (await fetch(origin+'/ready')).json()).bootstrapMode,realConfig?'TEST_ONLY_GEOX_RUNTIME_INTEGRATION':'TEST_ONLY_GEOX_JOINT_BROWSER');
 if(dual){
  // Prove exact operation admission using malformed input, never a successful display grant.
  const probe=async(ref:'A01'|'A07')=>{const r=await fetch(origin+'/v1/customer-evidence/resolve',{method:'POST',headers:{authorization:'Bearer '+await privateCredentials!.getCredential(ref),'content-type':'application/json'},body:'{}'});return {status:r.status,code:(await r.json()).code};};
  assert.deepEqual(await probe('A01'),{status:404,code:'HTTP_OPERATION_NOT_ALLOWED'});
  assert.deepEqual(await probe('A07'),{status:403,code:'CUSTOMER_EVIDENCE_DISPLAY_PERMISSION_NOT_ESTABLISHED'});
  console.log('PASS_T13_TEST_ONLY_EVIDENCE_OPERATION_ADMISSION_A01_DENIED_A07_NATIVE_VALIDATION');
 }
 if(!climateHistory)for(const path of ['/v1/applicability-assessments','/v1/decision-problems']){
  const denied=await fetch(origin+path,{method:'POST',headers:{authorization:'Bearer '+(await privateCredentials!.getCredential('A07')),'content-type':'application/json'},body:'{}'});
  assert.equal(denied.status,404);assert.equal((await denied.json()).code,'HTTP_OPERATION_NOT_ALLOWED');
 }
 const privateTransport=climateHistory?async(url:any,init:any)=>{
  const u=new URL(String(url));
  assert.equal(u.origin,'https://adr.fixture.invalid');assert.equal(u.search,'');assert.equal(u.hash,'');assert.equal(init.method,'POST');assert.equal(init.redirect,'error');
  assert.ok(['/v1/decision-problems','/v1/context-data','/v1/context-references','/v1/context-manifests','/v1/knowledge-retrieval-results','/v1/applicability-assessments',...(dual?['/v1/customer-evidence/resolve']:[])].includes(u.pathname)||/^\/v1\/context-references\/[A-Za-z0-9_.:%-]+\/resolutions$/.test(u.pathname));
  return fetch(origin+u.pathname,init);
 }:createPrivateLoopbackTransport({port:host.address().port,logicalOrigin:'https://adr.fixture.invalid'});
 const transport:typeof fetch=async(url,init)=>{
  const u=new URL(String(url));assert.equal(u.origin,'https://adr.fixture.invalid');
  const r=await privateTransport(url,init);
  if(u.pathname!=='/v1/customer-evidence/resolve'){writes.push({path:u.pathname,status:r.status});if(r.status!==201)console.log('TEST_ONLY_NATIVE_HOST_REJECTION',r.status,(await r.clone().json()).code);}
  return r;
 };
 let runAdmission:any=null;
 authorityConfig.adrNativeReview=createBoundedNativeReviewAdmissionV1({pool:runtime,authority:()=>managerAuthority,async readRunAdmission(){return runAdmission;},baseUrl:'https://adr.fixture.invalid/',transport,async createA01Authorization({request,request_sha256,approval_ref,basis_sha256}){
  const decision=authorizeDecisionProblemCreation({principal:actor,roleAssignments:[native.ledger.resolve(assignment.ref)],authorizationScope:{...scope,resourceId:request.logical_id}});assert.equal(decision.allowed,true);
  const ref=recordAuthorizationDecision({ledger:native.ledger,decision,audit:{...audit(actor,'joint-actual-problem-auth'),details:{request_sha256,approval_ref,basis_sha256}}}).ref;
  native.persist();return toWireRef(ref);
 },async getCredential(ref){const token=await privateCredentials!.getCredential(ref);assert.ok(token);return token;}});
 if(climateHistory){
  // Isolated context-write role only. The formal A01/A07 admission stays unchanged.
  const current=authorityConfig.adrNativeReview;
  authorityConfig.adrNativeReview={
   async resolvePlan(request,a){
    assert.equal(a.field_id,f);assert.equal(a.tenant_id,t);assert.equal(a.project_id,p);assert.equal(a.group_id,g);
    assert.deepEqual(request.basis.intent.crop_codes,['CORN','SOYBEAN']);if(!dual)assert.deepEqual(request.basis.documents,[]);
    const expected=await admin.query("SELECT polygon_geojson_json,updated_ts_ms FROM public.field_polygon_v1 WHERE tenant_id=$1 AND field_id=$2",[t,f]);
    assert.equal(expected.rowCount,1);assert.deepEqual(expected.rows[0].polygon_geojson_json,climateGeometry);
    assert.equal(request.basis.boundary_sha256,digest({geometry:climateGeometry,updated_ts_ms:String(expected.rows[0].updated_ts_ms)}));
    if(dual){
     assert.ok(dualWorld);
     const datum_bindings=request.basis.documents.flatMap((d:any)=>d.candidates.map((row:any)=>({document_id:d.document_id,revision:d.revision,row_number:row.row_number,mapping_ref:'TEST_ONLY:site-ph',semantic_id:'fixture.site.ph',geometry_ref:'TEST_ONLY:sample-point',sample_day_start:row.sampled_on+'T00:00:00.000Z',sample_day_end:row.sampled_on+'T23:59:59.999Z'})));
     return {basis_sha256:request.basis_sha256,target_binding_ref:'TEST_ONLY:PDOK-reference',decision_mapping_ref:'TEST_ONLY:crop-establishment',target_ref:target,deployment_ref:toWireRef(dualWorld.deployment.ref),runtime_profile_ref:toWireRef(dualWorld.profile.ref),knowledge_release_ref:toWireRef(dualWorld.release.ref),decision_type:'CROP_SELECTION',objective_code:'TEST_ONLY_CROP_ESTABLISHMENT',use_purpose:'CROP_ESTABLISHMENT_APPLICABILITY',use_class:'ADVISORY',decision_authority_mode:'RUNTIME_ONLY',decision_horizon:{duration:'P1Y'},decision_deadline:'2030-01-01T00:00:00Z',crop_action_bindings:request.basis.intent.crop_codes.map((crop_code:string)=>({crop_code,action_code:crop_code})),datum_bindings,knmi_station_history:climateHistory};
    }
    return {basis_sha256:request.basis_sha256,target_binding_ref:'TEST_ONLY:PDOK-reference',decision_mapping_ref:'TEST_ONLY:climate-context-transport',target_ref:target,deployment_ref:toWireRef(deployment.ref),runtime_profile_ref:toWireRef(env.profile.ref),knowledge_release_ref:toWireRef(env.release.ref),decision_type:decisionType,objective_code:'FIXTURE_TRANSPORT_ONLY',use_purpose:use,use_class:'ADVISORY',decision_authority_mode:'RUNTIME_ONLY',decision_horizon:{duration:'P1Y'},decision_deadline:'2030-01-01T00:00:00Z',crop_action_bindings:request.basis.intent.crop_codes.map((crop_code:string)=>({crop_code,action_code:crop_code})),datum_bindings:[],knmi_station_history:climateHistory};
   },
   consumer:{...current.consumer,async resolveBinding({manager:a,operation,request_sha256,request}){
    const isRuntime=operation==='executeKnowledgeRetrieval'||operation==='createApplicabilityAssessment';
    const kinds:Record<string,string>={createContextDatum:'CONTEXT_DATUM',createAuthorizedContextReference:'AUTHORIZED_CONTEXT_REFERENCE',resolveContextReference:'RESOLVED_CONTEXT_DATUM_RECEIPT',createContextManifest:'CONTEXT_MANIFEST'};
    let auth;
    if(operation==='createDecisionProblem'){
     const d=authorizeDecisionProblemCreation({principal:actor,roleAssignments:[native.ledger.resolve(assignment.ref)],authorizationScope:{...scope,resourceId:request.logical_id}});assert.equal(d.allowed,true);auth=recordAuthorizationDecision({ledger:native.ledger,decision:d,audit:audit(actor,'climate-problem-'+request.logical_id)}).ref;
    }else if(isRuntime)auth=dual?dualAuth:retrievalAuth;
    else{assert.ok(kinds[operation]);auth=writeAuthorization(native.ledger,request.logical_id,kinds[operation],actor).recorded.ref;}
    native.persist();
    return {request_sha256,authority_scope:{actor_id:a.actor_id,tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,mapping_version:a.mapping_version,credential_ref:a.credential_ref},principal:wirePrincipal(isRuntime?runtimeActor:actor),authorization_ref:toWireRef(auth),credential_ref:isRuntime?'CLIMATE_RUNTIME':'CLIMATE_CONTEXT',valid_until_ms:a.valid_until_ms};
   },async getCredential(ref){if(realConfig){assert.ok(ref==='CLIMATE_CONTEXT'||ref==='CLIMATE_RUNTIME');return privateCredentials!.getCredential(ref==='CLIMATE_CONTEXT'?'A01':'A07');}return climateTokens.get(ref)??null;}}
  };
 }
 const binding={manager_scope:{tenant_id:t,project_id:p,group_id:g,field_id:f,actor_id:actorId,mapping_version:mappingVersion},review_id:'review-no-soil',principal:wirePrincipal(runtimeActor),deployment_ref:toWireRef(deployment.ref),runtime_profile_ref:toWireRef(env.profile.ref),knowledge_release_ref:toWireRef(env.release.ref),member:{knowledge_ref:toWireRef(k),crop_code:'CORN' as const,jurisdiction:'US',inspection_ref:toWireRef(inspection.recorded.ref),rights_policy_ref:toWireRef(policy.ref),evaluator_principal:owner,projection_sha256:customerEvidenceMemberHash(item)}};
 let managerAuthority:ReturnType<typeof registerManagerPilotModuleV1>;
 const ownerEnd=rights.semanticPayload.validUntil;
 const approvalPath=join(dir,'test-only-owner-approval.json'),revocationPath=join(dir,'REVOKED'),managerPolicyPath=join(dir,'test-only-policy.json');
 const policyBytes='TEST_ONLY_MANAGER_POLICY';await writeFile(managerPolicyPath,policyBytes);
 const ownerMaterial=sealOwnerDisplayApproval({schema:ownerDisplaySchema,decision:'AUTHORIZE_BOUNDED_DISPLAY_ADMISSION',status:'ACTIVE',owner_subject:owner.principalId,owner_authentication_sha256:privateSha('TEST_ONLY_OWNER'),checkpoint_sha256:privateSha('TEST_ONLY_CHECKPOINT'),manager_policy_sha256:privateSha(policyBytes),binding,viewer_jurisdiction:'US',purpose:'GEOX_CUSTOMER_EVIDENCE',approved_at:new Date().toISOString(),valid_until:ownerEnd});
 const bytes=JSON.stringify(ownerMaterial);await writeFile(approvalPath,bytes);
 const loadApproval=createOwnerDisplayApprovalLoader({approvalPath,revocationPath,managerPolicyPath,expectedFileSha256:privateSha(bytes),managerPolicySha256:privateSha(policyBytes),checkpointSha256:privateSha('TEST_ONLY_CHECKPOINT'),ownerSubject:owner.principalId,binding,rightsEnd:ownerEnd});
 const admission=createE2E01CustomerDisplayAdmissionV1({pool:runtime,authority:()=>managerAuthority,binding,baseUrl:'https://adr.fixture.invalid/',transport,nativeRequestHash:customerEvidenceRequestHash,async getCredential(){return (await privateCredentials!.getCredential('A07'));},readOwnerApproval:loadApproval});
 native.resolveCustomerEvidenceGrant=async(input:any)=>{
  const grant=await admission.resolveGrant(input);
  if(grant){if(boundRequest)assert.deepEqual(input.request,boundRequest);else boundRequest=structuredClone(input.request);readCount++;}
  return grant;
 };
 authorityConfig.resolveAdrCustomerEvidence=admission.resolve;
 if(dual){
  // Isolated live grant port: exact native release, manager scope, persisted journal.
  native.resolveCustomerEvidenceGrant=async(input:any)=>{
   const r=input.request;
   if(!dualWorld||digest(r.manager_scope)!==digest(binding.manager_scope)||!['review-no-soil','t13-successor'].includes(r.review_id)||digest(r.knowledge_release_ref)!==digest(toWireRef(dualWorld.release.ref))||digest(r.deployment_ref)!==digest(toWireRef(dualWorld.deployment.ref))||digest(r.runtime_profile_ref)!==digest(toWireRef(dualWorld.profile.ref))||input.principal.principalId!==runtimeActor.principalId)return null;
   const j=await readManagerNativeReviewJournalV1(runtime,[t,p,g,f],r.review_id,r.basis_sha256);
   if(j.prev!==r.journal_sha256||j.events.at(-1)?.details.status!=='NATIVE_PER_CROP_EVALUATIONS_RECORDED'||!j.events.some((e:any)=>e.event==='WRITE_RECEIPT'&&e.details.operation==='executeKnowledgeRetrieval'&&digest(e.details.receipt.ref)===digest(r.retrieval_ref)))return null;
   const now=Date.now();return {status:'ACTIVE',permission:'ADR_A07_CUSTOMER_EVIDENCE_DISPLAY',request_sha256:input.request_sha256,approval_ref:'TEST_ONLY:T13_NATIVE_RIGHTS',checked_at:new Date(now).toISOString(),valid_until:new Date(now+15000).toISOString(),members:dualMembers};
  };
  authorityConfig.resolveAdrCustomerEvidence=async(r,a,principal)=>{
   if(a.actor_id!==actorId||a.field_id!==f||digest(principal)!==digest(wirePrincipal(runtimeActor)))return null;
   const response=await transport(new URL('/v1/customer-evidence/resolve','https://adr.fixture.invalid'),{method:'POST',redirect:'error',headers:{authorization:'Bearer '+await privateCredentials!.getCredential('A07'),'content-type':'application/json'},body:JSON.stringify(r)});
   if(!response.ok){const code=(await response.json()).code;console.log(JSON.stringify({event:'T13_TEST_ONLY_EVIDENCE_HTTP_DENIAL',status:response.status,code:['HTTP_OPERATION_NOT_ALLOWED','CUSTOMER_EVIDENCE_DISPLAY_PERMISSION_NOT_ESTABLISHED','HTTP_UNAUTHENTICATED'].includes(code)?code:'OTHER'}));return null;}
    return response.json();
  };
 }
 if(dual)authorityConfig.resolveScientificResultDisplay=async(request,a)=>{
  assert.ok(dualWorld&&realManager&&realConfig);
  // Explicit TEST_ONLY grant for this fixture's exact isolated release members;
  // never authorizes production or arbitrary licensed knowledge.
  if(a.actor_id!==actorId||a.field_id!==f||request.scope.tenant_id!==t||request.scope.project_id!==p||request.scope.group_id!==g||request.assessment_refs.length!==6)return null;
  const members=dualWorld.members.map((m:any)=>digest(m.knowledgeRef));
  for(const ref of request.assessment_refs){
   const record=native.ledger.resolve({kind:ref.kind,logicalId:ref.logical_id,version:ref.version,semanticHash:ref.semantic_hash});
   if(!members.includes(digest(record.semanticPayload.knowledgeRef)))return null;
  }
  const now=Date.now();return {permission:'ADR_A08_BOUNDED_DISPLAY',request_sha256:request.request_sha256,approval_ref:'TEST_ONLY:T13_ISOLATED_DISPLAY',checked_at:new Date(now).toISOString(),valid_until:new Date(now+10000).toISOString()};
 };
 const t14=process.env.GEOX_T14_IDENTITY_JOINT==='1'?await prepareT14RealIdentityJoint({app,pool:runtime,scope:{tenant_id:t,project_id:p,group_id:g,field_id:f},subject,actorId,mappingVersion,directory:dir,realManager,adrStatePath:join(dir,'state.json')}):null;
 if(t14){assert.ok(realManager&&realConfig&&climateHistory);assert.equal(process.env.GEOX_RESTART_ISOLATED_KEYCLOAK,'1');authorityConfig.customerNativeTwin=t14.composition;}
 let r2Selection:ManagerBasisSourceSelectionV1|null=null;
 let r2Retained:ManagerBasisSourceSelectionV1[]=[];
 let r2NativeDisplay=false;
 if(!t14)authorityConfig.customerNativeTwin={readApi:new PostgresMcftFieldTwinReadApiV1(runtime),resolveGrant:async({authority:a,request_sha256})=>r2NativeDisplay&&r2Selection?.mcft&&a.actor_id===actorId&&a.field_id===f&&a.tenant_id===t&&a.project_id===p&&a.group_id===g?{permission:"TEST_ONLY_CUSTOMER_NATIVE_TWIN_DISPLAY",request_sha256,approval_ref:"test:r2-o5-native-display",checked_at:new Date().toISOString(),valid_until:new Date(Math.min(Date.now()+10000,a.valid_until_ms)).toISOString(),scope:r2Selection.scope,runtime_chain_id:r2Selection.mcft.runtime_chain_id}:null,isCurrent:()=>r2NativeDisplay};
 let intakeHistoryEnabled=false;const intakeHistorySeason='w1-browser-historical-2024';
 let ownerNativeFixture:any=null,ownerNativeDisplay=false;
 authorityConfig.ownerNativeScientific={read:async q=>ownerNativeFixture&&q.review_id===ownerNativeFixture.review_id&&q.basis_sha256===ownerNativeFixture.basis_sha256&&q.boundary_sha256===ownerNativeFixture.boundary_sha256&&digest(q.scope)===digest(ownerNativeFixture.scope)?structuredClone(ownerNativeFixture):null,resolveDisplay:async(q,a)=>ownerNativeDisplay?{permission:'ADR_A08_BOUNDED_DISPLAY',request_sha256:q.request_sha256,approval_ref:'TEST_ONLY:OWNER_NATIVE_PRESENTATION',checked_at:new Date().toISOString(),valid_until:new Date(Math.min(Date.now()+10000,a.valid_until_ms)).toISOString()}:null};
 authorityConfig.r2DecisionWorkbench='TEST_ONLY';
 if(!realManager)authorityConfig.r2PassiveFieldWork='TEST_ONLY';
 // Isolated fixture only, no external provider request or customer authorization.
 let weatherFixtureEnabled=true,weatherFault='',weatherRevision=false;
 const {computeGeometryCentroidV1}=await import('../src/services/weather_provider_v1.js');
 const weatherIssueMs=Date.now();
 if(!realManager)authorityConfig.r2FieldWeather={boundWeatherGrid:async(binding,a)=>{
  if(!weatherFixtureEnabled||!w1BrowserActive||binding.field_id!==w1BrowserField||a.field_id!==w1BrowserField||a.actor_id!==actorId)throw Error('TEST_ONLY_WEATHER_SOURCE_UNAVAILABLE');
  if(weatherFault)throw Error(weatherFault);
  const location=computeGeometryCentroidV1(binding.geometry);if(!location)throw Error('TEST_ONLY_WEATHER_GEOMETRY');
  const hour=3600000,t=Math.floor(Date.now()/hour)*hour,now=Math.max(t,weatherIssueMs);
  const point=(ts:number)=>({time_utc:new Date(ts).toISOString(),temperature_c:weatherRevision?13:12,precipitation_mm:0.25,et0_mm:null});
  return {source:'OPEN_METEO_FORECAST_GRID',semantics:'MODEL_GRID_ESTIMATES_NOT_FIELD_OBSERVATIONS',location,retrieved_at:new Date(now).toISOString(),provider_issue_time:null,past:Array.from({length:24},(_,i)=>point(t+(i-23)*hour)),future:Array.from({length:24},(_,i)=>point(t+(i+2)*hour))};
 }};
 let s2Fixture:import('../src/services/retained_s2_field_reference_v1.js').RetainedS2FieldReferenceV1|null=null;let s2Display=true;
 authorityConfig.r2RecordedContext={resolveDisplay:async()=>null,resolveS2Reference:async a=>s2Display&&a.field_id===f?s2Fixture:null};
 if(climateHistory){authorityConfig.r2RecordedContext.publicStationHistory={scope:{tenant_id:t,project_id:p,group_id:g,field_id:f},archive:retainedKnmiStationReferenceV1(climateHistory)};authorityConfig.r2RecordedContext.historicalCropComparisonExample={scope:{tenant_id:t,project_id:p,group_id:g,field_id:f},example_id:"FR_OISE_2010_2014_NL_HISTORICAL_CROP_COMPARISON_V1"};}
 authorityConfig.r2BasisSources={select:()=>r2Selection,retained:()=>r2Retained,historicalProductionAllowed:(a,season)=>!realManager&&intakeHistoryEnabled&&w1BrowserActive&&a.actor_id===actorId&&a.tenant_id===t&&a.project_id===p&&a.group_id===g&&a.field_id===w1BrowserField&&season===intakeHistorySeason,w3ReferenceEnabled:a=>w1BrowserActive&&a.actor_id===actorId&&a.mapping_version===mappingVersion&&a.tenant_id===t&&a.project_id===p&&a.group_id===g&&a.field_id===w1BrowserField,evaluateSoilAcidity:(a,program,report)=>{
  if(!w1BrowserActive||a.actor_id!==actorId||a.mapping_version!==mappingVersion||a.tenant_id!==t||a.project_id!==p||a.group_id!==g||a.field_id!==w1BrowserField||program.payload.field_id!==w1BrowserField||program.payload.crop_code!=='CORN'||program.payload.targets?.yield_target_basis?.product_type!=='GRAIN_MAIZE')return null;
  const scope={tenant_id:t,project_id:p,group_id:g,field_id:w1BrowserField};
  return evaluatePreseasonSoilAcidityV1({target:{test_only:true,evidence_mode:'ISOLATED_FIXTURE',region:'US-DE',soil_class:'MINERAL',crop_code:'CORN',product_type:'GRAIN_MAIZE',scope},report_scope:scope,expected_report:report.metadata,report});
 },authorizeAdrTrace:async(a,selection)=>{
  if(!dual||!selection.adr||a.actor_id!==actorId)return null;
  try{
   const retainedRights=new Map<string,any>();const checkedAt=new Date().toISOString();
   const core=(ref:any)=>({kind:ref.kind,logicalId:ref.logical_id,version:ref.version,semanticHash:ref.semantic_hash});
   for(const ref of selection.adr.assessment_refs){
    const assessment=native.ledger.resolve(core(ref));
    if(assessment.ref.semanticHash!==ref.semantic_hash)return null;
    const member=dualMembers.find((x:any)=>digest(core(x.knowledge_ref))===digest(assessment.semanticPayload.knowledgeRef));
    if(!member)return null;
    const item=boundedMemberDisplay(native.ledger,assessment.semanticPayload.knowledgeRef,'CROP_ESTABLISHMENT_APPLICABILITY',member.crop_code);
    const artifact=core(item.artifact_ref);
    for(const operation of ['RETAIN_DERIVED','DISPLAY_EXCERPT']){
     const decision=evaluateRightsReadOnly({ledger:native.ledger,rightsPolicyRef:core(member.rights_policy_ref),subjectRef:artifact,actor:runtimeActor,evaluatorPrincipal:owner,operation,purpose:'GEOX_R2_TEST_ONLY_SOURCE_TRACE',jurisdiction:'US',evaluatedAt:checkedAt,enforceableObligations:[]});
     if(decision.outcome!=='ALLOW'||!decision.grantRefs?.length)return null;
     for(const ref of decision.grantRefs){const wire=toWireRef(ref);retainedRights.set(digest(wire),wire);}
    }
   }
   return {checked_at:checkedAt,rights_grant_refs:[...retainedRights.values()]};
  }catch{return null;}
 }};
 managerAuthority=registerManagerPilotModuleV1(app,runtime,authorityConfig);await app.ready();if(realManager)await realManager.start(app);
 allowCreate=true;let made=await req('POST',base,{field_id:f,name:'TEST_ONLY joint field',area_ha:2});assert.equal(made.statusCode,200,made.body);allowCreate=false;
 for(const a of ['READ_FIELD_GEOMETRY','UPDATE_FIELD','REQUEST_CROP_REVIEW','READ_CROP_REVIEW'] as const)grants.add(a);
 const boundary=await req('GET',base+'/'+f+'/geometry');assert.equal(boundary.statusCode,200,boundary.body);assert.equal(boundary.json().derived_boundary_area,null);
 const noReference=await req('GET',base+'/'+f+'/recorded-context');assert.equal(noReference.statusCode,200,noReference.body);assert.equal(noReference.json().public_station_history,undefined);
 const updated=await req('PUT',base+'/'+f,{polygon_geojson:climateGeometry??{type:'Polygon',coordinates:[[[0,0],[2,0],[2,2],[0,2],[0,0]]]},expected_updated_ts_ms:boundary.json().field_updated_ts_ms});assert.equal(updated.statusCode,200,updated.body);
 const derivedRead=await req('GET',base+'/'+f+'/geometry');assert.equal(derivedRead.statusCode,200,derivedRead.body);
 const area=derivedRead.json().derived_boundary_area;
 const expectedArea=climateGeometry?35525.524098:6371007.1809**2*(2*Math.PI/180)*Math.sin(2*Math.PI/180);
 assert.ok(Math.abs(area.area_m2-expectedArea)<0.1);
 assert.equal(area.area_ha,area.area_m2/10000);
 assert.equal(area.algorithm,'GEOX_WGS84_AUTHALIC_SPHERE_POLYGON_AREA_V1');
 assert.equal(area.semantics,'BOUNDARY_DERIVED_ESTIMATE_ONLY');
 assert.equal(area.geometry_updated_ts_ms,derivedRead.json().geometry_updated_ts_ms);
 assert.match(area.geometry_sha256,/^[a-f0-9]{64}$/);
 if(climateGeometry)assert.equal(area.geometry_sha256,'8d4202262136ccbff713cef151349888f516031342bb1da38a7deda90384497f');
 const unchangedArea=(await admin.query("SELECT area_ha FROM public.field_index_v1 WHERE tenant_id=$1 AND field_id=$2",[t,f])).rows[0];
 assert.equal(Number(unchangedArea.area_ha),2);
 grants.delete('READ_FIELD_GEOMETRY');assert.equal((await req('GET',base+'/'+f+'/geometry')).statusCode,403);grants.add('READ_FIELD_GEOMETRY');
 console.log('PASS R2_AUTHORIZED_BOUNDARY_AREA_READ_ONLY_ESTIMATE');
 const reference=await req('GET',base+'/'+f+'/recorded-context');assert.equal(reference.statusCode,200,reference.body);
 if(climateHistory){const h=reference.json().public_station_history;assert.equal(h.source,'KNMI_RETAINED_DAILY_STATION_HISTORY');assert.equal(h.stations.length,3);assert.deepEqual(h.stations.map((s:any)=>s.station_id),['323','340','350']);assert.equal(h.geometry_sha256,area.geometry_sha256);assert.equal(h.future_weather_prediction,false);assert.equal(h.scientific_qualification,'NOT_ESTABLISHED');assert.equal(h.spatial_transfer,'STATION_TO_FIELD_TRANSFER_NOT_ESTABLISHED');assert.equal(h.stations.find((s:any)=>s.station_id==='340').years.reduce((n:number,y:any)=>n+y.missing_by_variable.RH,0),762);assert.equal(reference.json().crop.status,'UNAVAILABLE');console.log('PASS R2_RETAINED_PUBLIC_KNMI_WITHOUT_ADR_MANIFEST_TEST_ONLY');}else assert.equal(reference.json().public_station_history,undefined);
 grants.delete('READ_FIELD_GEOMETRY');assert.equal((await req('GET',base+'/'+f+'/recorded-context')).statusCode,403);grants.add('READ_FIELD_GEOMETRY');

 // Reuse this isolated browser/PG joint run, not the already accepted PG race test.
 const r2Actions=['READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','CAPTURE_DECISION_BASIS','READ_DECISION_BASIS','CREATE_PLANNED_SEASON'] as const;
 for(const action of r2Actions)grants.add(action);
 // Separate 100 ha target fixture; original climate/real-field-shaped fixture remains unchanged.
 w1BrowserActive=true;
 try{
  allowCreate=true;
  const createdW1=await req('POST',base,{field_id:w1BrowserField,name:'TEST_ONLY independent 100 ha corn plan',area_ha:null});
  assert.equal(createdW1.statusCode,200,createdW1.body);allowCreate=false;
  const w1Root=base+'/'+w1BrowserField;
  const geom=await req('GET',w1Root+'/geometry');assert.equal(geom.statusCode,200,geom.body);
  const seedOriginalBoundary=async()=>{const current=await req('GET',w1Root+'/geometry');assert.equal(current.statusCode,200);const updatedW1=await req('PUT',w1Root,{polygon_geojson:{type:'Polygon',coordinates:[[[-75.5,39],[-75.4895,39],[-75.4895,39.0105],[-75.5,39.0105],[-75.5,39]]]},expected_updated_ts_ms:current.json().field_updated_ts_ms});assert.equal(updatedW1.statusCode,200,updatedW1.body);};
  if(realManager)await seedOriginalBoundary();
  const w2SoilActions=['READ_SOIL_DOCUMENT','UPLOAD_SOIL_DOCUMENT','CONFIRM_SOIL_DOCUMENT'] as const;
  const addW2Report=async(ph:number,previous:any)=>{
   for(const action of w2SoilActions)grants.add(action);
   const soil='/api/v1/fields/'+w1BrowserField+'/soil-documents',document_id='w2-browser-ph-correction';
   const csv='sample_id,sampled_on,latitude_deg,longitude_deg,depth_top_cm,depth_bottom_cm,analyte,value,unit,method\nw2-browser-s1,2026-01-01,39.005,-75.495,0,20,ph_water,'+ph+',pH,water_1_1\n';
   const uploaded=await req('POST',soil,{document_id,original_name:'test-only-browser-corn-ph.csv',source_label:'TEST_ONLY synthetic correction, not measured soil improvement',original_base64:Buffer.from(csv).toString('base64'),previous_original_sha256:previous?.original_sha256??null,previous_revision:previous?.revision??0});
   assert.equal(uploaded.statusCode,200,uploaded.body);const report=uploaded.json();
   const confirmed=await req('POST',soil+'/'+document_id+'/confirm',{revision:report.revision,candidate_sha256:report.candidate_sha256,confirm:true});assert.equal(confirmed.statusCode,200,confirmed.body);
   return {...report,document_id,confirmation_fact_id:confirmed.json().confirmation_fact_id};
  };
  const factCount=async()=>(await admin.query("SELECT count(*)::text AS n FROM public.facts WHERE record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,field_id}'=$2 OR record_json#>>'{payload,tenant_id}'=$1 AND record_json#>>'{payload,field_id}'=$2",[t,w1BrowserField])).rows[0].n;
  const w3Probe=async(program:any)=>{
   const path=w1Root+'/programs/'+program.payload.program_id+'/water-reference';
   const input={program_fact_id:program.fact_id,eta_mm:520,flow_m3_per_h:200,operating_hours_per_day:10};
   assert.equal((await app.inject({method:'POST',url:path,payload:input})).statusCode,401);
   assert.equal((await req('POST',path,{...input,eta_mm:700})).statusCode,400);
   assert.equal((await req('POST',path,{...input,operating_hours_per_day:25})).statusCode,400);
   assert.equal((await req('POST',path,{...input,area_ha:100})).statusCode,400);
   assert.equal((await req('POST',path,{...input,program_fact_id:'stale-version'})).statusCode,409);
   assert.equal((await req('POST',base+'/'+f+'/programs/'+program.payload.program_id+'/water-reference',input)).statusCode,403);
   grants.delete('READ_FIELD_PROGRAM');try{assert.equal((await req('POST',path,input)).statusCode,403);}finally{grants.add('READ_FIELD_PROGRAM');}
  };
  // Isolated PG only: independent resource grant and exact native rows, never customer policy.
  const device='w1-browser-resource-device',bound=Date.now()-1000;
  await admin.query('INSERT INTO public.device_index_v1(tenant_id,device_id,display_name,created_ts_ms,last_credential_id,last_credential_status) VALUES($1,$2,$3,$4,$5,$6)',[t,device,'TEST_ONLY browser sprayer',bound,'FIXTURE_SECRET_NOT_DISPLAYED','ACTIVE']);
  await admin.query('INSERT INTO public.device_binding_index_v1(tenant_id,device_id,field_id,bound_ts_ms) VALUES($1,$2,$3,$4)',[t,device,w1BrowserField,bound]);
  await admin.query('INSERT INTO public.device_capability(tenant_id,device_id,capabilities,updated_ts_ms) VALUES($1,$2,$3::jsonb,$4)',[t,device,JSON.stringify(['SPRAY']),bound]);
  grants.add('READ_FIELD_RESOURCES');
  const resourceFixture={revoke:()=>grants.delete('READ_FIELD_RESOURCES'),restore:()=>grants.add('READ_FIELD_RESOURCES'),empty:async()=>{await admin.query('DELETE FROM public.device_binding_index_v1 WHERE tenant_id=$1 AND device_id=$2 AND field_id=$3',[t,device,w1BrowserField]);}};
  const intakeFixture=!realManager?{season:intakeHistorySeason,enableArchive:()=>{grants.add('READ_FIELD_ASSET_ARCHIVE');grants.add('WRITE_FIELD_ASSET_ARCHIVE');},enable:async()=>{for(const a of ['READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS','READ_HISTORICAL_PRODUCTION','WRITE_HISTORICAL_PRODUCTION'] as const)grants.add(a);intakeHistoryEnabled=true;await admin.query("INSERT INTO public.field_season_index_v1(tenant_id,field_id,season_id,name,crop,start_date,end_date,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,'TEST_ONLY isolated historical season','CORN','2024-04-01','2024-10-31','CLOSED',$4,$4)",[t,w1BrowserField,intakeHistorySeason,Date.now()]);},revoke:()=>grants.delete('READ_PRODUCTION_INPUTS'),restore:()=>grants.add('READ_PRODUCTION_INPUTS')}:undefined;
  const sharedResourceFixture={enable:()=>{grants.add("READ_SHARED_RESOURCES");grants.add("WRITE_SHARED_RESOURCES");},revoke:()=>{grants.delete("READ_SHARED_RESOURCES");grants.delete("WRITE_SHARED_RESOURCES");}};
  const w1=await exerciseManagerBrowserRecovery(app,w1BrowserField,w1Root+'/decision-bases',{realGateway:realManager,r2:{singleCrop:true,readOnlyPlan:!realManager?{
   enter:()=>{const original=[...grants];for(const action of original)if(!action.startsWith('READ_'))grants.delete(action);return ()=>{grants.clear();for(const action of original)grants.add(action);};},
   denied:async(path:string,body:any)=>{assert.equal((await req('POST',path,{...body,reason:'TEST_ONLY read-only mutation must be denied'})).statusCode,403);}
  }:undefined,firstMap:!realManager?{restoreOriginal:seedOriginalBoundary}:undefined,intake:intakeFixture,resources:resourceFixture,sharedResources:sharedResourceFixture,passiveWork:!realManager?{enable:()=>{grants.add('READ_FIELD_WORK_RECORD');grants.add('WRITE_FIELD_WORK_RECORD');},revoke:()=>{grants.delete('READ_FIELD_WORK_RECORD');grants.delete('WRITE_FIELD_WORK_RECORD');},noSeason:async()=>Number((await admin.query('SELECT count(*) FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2',[t,w1BrowserField])).rows[0].count)===0}:undefined,weather:!realManager?{revoke:()=>{weatherFixtureEnabled=false;},fault:(code:string)=>{weatherFault=code;},revise:()=>{weatherRevision=true;},restore:()=>{weatherFixtureEnabled=true;weatherFault="";weatherRevision=false;}}:undefined,w3:{factCount,probe:w3Probe},w2:{addReport:addW2Report,revokeRead:()=>grants.delete('READ_SOIL_DOCUMENT')}}});
  if(!realManager){
   // Same manager routes and native PG, separate directory, tenant, field and season.
   const second=Fastify({logger:false}),fieldB='w1-second-customer',rootB=base+'/'+fieldB;
   const tenantB={...tenant,id:'canonical-b'},memberB={...member,id:'member-b'},subjectB='human-b';
   const sessions=new WeakSet<object>();
   const identityB:FormalIdentityPortV1={
    kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',
    async verify(token,requested){
     assert.deepEqual(requested,tenantB);
     if(token!=='fixture-second')throw Error('deny');
     const ctx={};sessions.add(ctx);return ctx;
    },
    authorize(ctx){
     assert.ok(sessions.has(ctx as object));
     return {issuer,subject:subjectB,principal_kind:'HUMAN',canonical_tenant_ref:tenantB,membership_ref:memberB,membership_status:'ACTIVE',mapping_version:'1',credential_ref:'4'.repeat(64),valid_until:new Date(Date.now()+30000).toISOString()};
    },
    authorizeResource(ctx){assert.ok(sessions.has(ctx as object));return {};},
    invalidate(ctx){sessions.delete(ctx as object);}
   };
   const allowed=new Set<ManagerActionV1>(['CREATE_FIELD','READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','CREATE_PLANNED_SEASON']);
   const configB:ManagerPilotCompositionV1={identity:identityB,issuer,canonicalTenantRef:tenantB,r2DecisionWorkbench:'TEST_ONLY',
    async resolveLandGrant({assertion,field_id,action}){
     if(assertion.subject!==subjectB||(action==='CREATE_FIELD'?field_id!==null:field_id!==fieldB)||!allowed.has(action))return null;
     const now=Date.now();
     return {status:'ACTIVE',issuer,subject:subjectB,canonical_tenant_ref:tenantB,membership_ref:memberB,mapping_version:'1',source_ref:{...tenantB,id:'grant-b'},...(action==='CREATE_FIELD'?{create_target_field_id:fieldB}:{}),actor_id:'actor-b',tenant_id:'p6_second_t',project_id:'p6_second_p',group_id:'p6_second_g',field_id,action,checked_at:new Date(now).toISOString(),valid_until:new Date(now+20000).toISOString()};
    }};
   configB.resolveLandInventory=async({assertion})=>{
    // Independent preconfigured read grant; only list a field after its PG row exists.
    const exists=await admin.query('SELECT 1 FROM public.field_index_v1 WHERE tenant_id=$1 AND field_id=$2',['p6_second_t',fieldB]);
    const grant=exists.rowCount?await configB.resolveLandGrant({assertion,field_id:fieldB,action:'READ_FIELD_GEOMETRY'}):null;
    const now=Date.now();
    return {purpose:'LIST_MANAGED_FIELDS',status:'ACTIVE',issuer,subject:subjectB,canonical_tenant_ref:tenantB,membership_ref:memberB,mapping_version:'1',source_ref:{...tenantB,id:'inventory-b'},checked_at:new Date(now).toISOString(),valid_until:new Date(now+30000).toISOString(),grants:grant?[grant]:[]};
   };
   // Synthetic scoped site facts only; no provider request, no scientific result
   // or work is seeded. The ordinary UI brings the original label and targets.
   configB.r2BasisSources={select:()=>null,retained:()=>[],readProductionScienceInputs:async(a,plan,_evidence,_trace,mode,selected)=>{
    const scope={tenant_id:'p6_second_t',project_id:'p6_second_p',group_id:'p6_second_g',field_id:fieldB};
    if(plan.payload.name!=='TEST_ONLY first numerical sowing'||a.actor_id!=='actor-b'||
      !Object.entries(scope).every(([key,value])=>a[key as keyof typeof scope]===value&&plan.payload[key as keyof typeof scope]===value))return null;
    const input={scope,season_id:plan.payload.season_id,issued_at:plan.occurred_at,region:'NL',reference_applicability:'REFERENCE_DOMAIN_MATCHED',season_start_date:'2041-04-01',season_end_date:'2041-10-31',texture:'HEAVY_CLAY_LOAM'};
    const sha=digest(input),ref='test-only-first-sowing-site-'+sha;
    const selection=[{role:'sowing.site',ref,sha256:sha}];
    if(mode==='REPLAY'&&digest(selected??[])!==digest(selection))return null;
    return {inputs:{sowing:{site:{...input,fact_id:ref,content_sha256:sha},conditions:[]}},selection,assertCurrent:()=>assert.ok(allowed.has('READ_PRODUCTION_INPUTS'))};
   }};
   registerManagerPilotModuleV1(second,runtime,configB);
   const callB=(method:'POST'|'GET',url:string,payload?:any)=>second.inject({method,url,headers:{authorization:'Bearer fixture-second'},...(payload?{payload}:{})});
   try{
    const listB=rootB+'/programs',listA=w1Root+'/programs';
    const {season,version,baseline,stock,nextStock,firstSowingProgram,sowStocks,fertilizerAsset,personnelAsset}=await exerciseManagerBrowserRecovery(second,fieldB,rootB+'/decision-bases',{r2:{secondCustomer:true,
     firstField:w1BrowserField,firstProgram:w1.program.payload.program_id,
     registered:async()=>{
      allowed.delete('CREATE_FIELD');
      const before=await callB('GET',listB);
      assert.equal(before.statusCode,200,before.body);
      assert.deepEqual(before.json().item.programs,[]);
      assert.deepEqual(before.json().item.seasons,[]);
     },enableInventory:()=>{
      for(const action of ['READ_SHARED_RESOURCES','WRITE_SHARED_RESOURCES','READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS','READ_DECISION_BASIS','CAPTURE_DECISION_BASIS'] as const)allowed.add(action);
     }}},undefined);
    const plans=(await callB('GET',listB)).json().item.programs;
    assert.equal(plans.length,2);
    const b=plans.find((x:any)=>x.fact_id===baseline),a=w1.program;
    const firstSowing=plans.find((x:any)=>x.payload.program_id===firstSowingProgram);
    assert.ok(b&&firstSowing);
    assert.notEqual(firstSowing.payload.season_id,b.payload.season_id);
    assert.equal(firstSowing.payload.name,'TEST_ONLY first numerical sowing');
    assert.ok(!(await req('GET',listA)).json().item.programs.some((x:any)=>x.fact_id===firstSowing.fact_id));
    assert.equal((await req('GET',listB+'/'+firstSowingProgram)).statusCode,403);
    assert.equal(b.fact_id,baseline);
    assert.notEqual(b.fact_id,version);
    assert.equal(b.payload.revision.previous_fact_id,version);
    assert.equal(b.payload.season_id,season);
    assert.equal(b.payload.status,'DRAFT');
    assert.equal(b.payload.targets.planned_area_ha,20);
    assert.equal(b.payload.targets.yield_kg_per_ha,10000);
    assert.ok(stock);
    assert.notEqual(b.fact_id,a.fact_id);
    const pathA=listA+'/'+a.payload.program_id,pathB=listB+'/'+b.payload.program_id;
    assert.equal((await callB('GET',pathB)).json().item.fact_id,b.fact_id);
    const historyB=(await callB('GET',pathB+'/versions/'+version)).json().item;
    assert.equal(historyB.fact_id,version);
    assert.equal(historyB.payload.targets.planned_area_ha??null,null);
    assert.equal(historyB.payload.targets.yield_kg_per_ha,null);
    assert.equal((await req('GET',rootB+'/shared-resources')).statusCode,403);
    const stocks=(await callB('GET',rootB+'/shared-resources')).json().item;
    assert.ok(Array.isArray(sowStocks)&&sowStocks.length===2);
    assert.ok(fertilizerAsset&&!sowStocks.includes(fertilizerAsset));
    assert.equal(stocks.current.fact_id,fertilizerAsset);
    assert.equal(stocks.current.previous_fact_id,personnelAsset);
    assert.deepEqual(stocks.versions.map((x:any)=>x.fact_id),[stock,nextStock,...sowStocks,personnelAsset,fertilizerAsset]);
    // Verify the exact superseded seed ledger, not the later fertilizer fact.
    // The authorized GET above verifies the complete stored chain and scopes.
    const priorSeed=(await admin.query("SELECT record_json->'payload' AS p FROM public.facts WHERE fact_id=$1 AND source='manager/shared-resource-inputs/v1' AND record_json->>'type'='manager_shared_resource_inputs_v1' AND record_json#>>'{payload,tenant_id}'='p6_second_t' AND record_json#>>'{payload,project_id}'='p6_second_p' AND record_json#>>'{payload,group_id}'='p6_second_g' AND record_json#>>'{payload,field_id}'=$2",[sowStocks[1],fieldB])).rows;
    assert.equal(priorSeed.length,1);
    const seedIntent=priorSeed[0].p.intent;
    assert.equal(seedIntent.expected_fact_id,sowStocks[0]);
    assert.equal(priorSeed[0].p.intent_sha256,digest(seedIntent));
    assert.equal(stocks.versions.find((x:any)=>x.fact_id===sowStocks[1]).intent_sha256,digest(seedIntent));
    const retainedSeed=seedIntent.resources.find((x:any)=>x.lot_ref==='TEST-ONLY-FIRST-2041');
    assert.ok(retainedSeed);
    assert.equal(retainedSeed.implementation.label_version,'TEST-ONLY-LABEL-2041');
    assert.equal(retainedSeed.seed_balance.version,'science-stock-v2');
    const latestRows=stocks.current.intent.resources;
    assert.deepEqual(latestRows.filter((x:any)=>seedIntent.resources.some((y:any)=>y.resource_id===x.resource_id)),seedIntent.resources);
    assert.deepEqual(stocks.implementation_inputs.resources.find((x:any)=>x.resource_id===retainedSeed.resource_id).actual_available_quantity,{quantity:1800000,unit:'seed'});
    const addedRows=latestRows.filter((x:any)=>!seedIntent.resources.some((y:any)=>y.resource_id===x.resource_id));
    assert.deepEqual(addedRows.map((x:any)=>x.kind),['PERSONNEL','STOCK']);
    assert.equal(addedRows[0].declared_commitments.length,1);
    const fertilizerRows=addedRows.filter((x:any)=>x.kind==='STOCK');
    assert.equal(fertilizerRows.length,1);
    assert.equal(fertilizerRows[0].fertilizer_balance.version,'fert-browser-v1');
    assert.deepEqual(stocks.implementation_inputs.resources.find((x:any)=>x.resource_id===fertilizerRows[0].resource_id).actual_available_quantity,{quantity:300,unit:'kg'});
    console.log('PASS PRODUCT_SEED_RESOURCE_HISTORY_PRESERVED_AFTER_FERTILIZER_IMPORT_TEST_ONLY');
    console.log('P0_2_SECOND_CUSTOMER_INVENTORY_BASELINE_RECEIPT_TEST_ONLY',JSON.stringify({season,program_id:b.payload.program_id,opening_version:version,baseline_program_version:baseline,stock_version:stock}));
    assert.equal((await callB('GET',pathA)).statusCode,403);
    assert.equal((await req('GET',pathB)).statusCode,403);
    for(const res of [await callB('GET',listB+'/'+a.payload.program_id),await req('GET',listA+'/'+b.payload.program_id)]){
     assert.ok([403,404].includes(res.statusCode),String(res.statusCode));
     assert.ok(!res.body.includes(a.fact_id)&&!res.body.includes(b.fact_id));
    }
    assert.ok(!(await req('GET',listA)).json().item.programs.some((x:any)=>x.fact_id===b.fact_id));
    allowed.delete('READ_FIELD_PROGRAM');
    assert.equal((await callB('GET',pathB)).statusCode,403);
    assert.equal((await req('GET',pathA)).statusCode,200);
    console.log('PASS PRODUCT_SECOND_TENANT_DRAFT_REOPEN_ISOLATION_TEST_ONLY');
   }finally{await second.close();}
  }
  assert.equal(w1.program.payload.targets.planned_area_ha,100);
  assert.equal(w1.program.payload.targets.yield_target_basis.moisture_pct,null);
  assert.deepEqual(w1.basis.snapshot.assertions.find((x:any)=>x.kind==='CUSTOMER_GOAL').value,w1.program.payload.goal_profile);
  assert.equal(w1.basis.basis.manager_program_snapshot.program_fact_id,w1.program.fact_id);
  assert.deepEqual(w1.basis.basis.manager_program_snapshot.payload.targets,w1.program.payload.targets);
  assert.equal(w1.basis.basis.manager_program_snapshot.declared_target_total_kg,1000000);
 }finally{w1BrowserActive=false;allowCreate=false;intakeHistoryEnabled=false;grants.delete('READ_FIELD_ASSET_ARCHIVE');grants.delete('WRITE_FIELD_ASSET_ARCHIVE');for(const a of ['READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS','READ_HISTORICAL_PRODUCTION','WRITE_HISTORICAL_PRODUCTION'] as const)grants.delete(a);grants.delete('READ_FIELD_RESOURCES');for(const action of ['READ_SOIL_DOCUMENT','UPLOAD_SOIL_DOCUMENT','CONFIRM_SOIL_DOCUMENT'] as const)grants.delete(action);}
 const beforeSeason=await admin.query("SELECT season_id FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2",[t,f]);
 assert.equal(beforeSeason.rowCount,0);
 // Isolated customer transport fixture, never represented as a real satellite acquisition.
 const s2Geometry=derivedRead.json().geometry,version=String(derivedRead.json().geometry_updated_ts_ms);
 const ring=s2Geometry.coordinates[0],xs=ring.map((v:number[])=>v[0]),ys=ring.map((v:number[])=>v[1]);
 // Use the actual retained-source loader, including provider-byte and RGBA validation.
 // These three dates/pixels are explicitly synthetic test fixtures, not CDSE observations.
 const s2Dir=await mkdtemp(join(tmpdir(),'geox-s2-display-fixture-'));
 try{
  const scope={tenant_id:t,project_id:p,group_id:g,field_id:f};
  const grid={bbox:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],crs:'EPSG:4326',width:1,height:1,nominal_resolution_m:10,resolution_basis:'APPROXIMATE_WGS84_GRID'};
  const dates=['2025-11-01','2025-11-02','2025-11-03'];
  const pngs=[null,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGPQCBD5DwACvAGMAXk+pwAAAABJRU5ErkJggg==','base64'),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGMI0M37DwADpwHrk/6/0AAAAABJRU5ErkJggg==','base64')];
  const ids=dates.map(d=>'S2A_MSIL2A_'+d.replaceAll('-','')+'T000000_N0513_R051_T31UET_'+d.replaceAll('-','')+'T120000.SAFE');
  const requests:any[]=[],rows:any[]=[];
  const asset=async(path:string,bytes:Buffer,ext:string)=>{const name='provider-'+String(requests.length+1).padStart(2,'0')+'.'+ext,hash=sha256(bytes);await writeFile(join(s2Dir,name),bytes);requests.push({path,http:200,asset:name,bytes:bytes.length,response_sha256:hash});return hash;};
  const catalogHash=await asset('/catalog/v1/search',Buffer.from(JSON.stringify({type:'FeatureCollection',features:ids.map((id,i)=>({id,collection:'sentinel-2-l2a',properties:{datetime:dates[i]+'T00:00:00.000Z'}}))})),'json');
  for(let i=0;i<dates.length;i++){
   const from=dates[i]+'T00:00:00.000Z',to=new Date(Date.parse(from)+86400000).toISOString(),ndvi=i===0?null:i===1?0.4:0.6;
   const stats=await asset('/statistics/v1',Buffer.from(JSON.stringify({status:'OK',geometryPixelCount:1,data:[{interval:{from,to},outputs:{ndvi:{bands:{B0:{stats:{sampleCount:1,noDataCount:i===0?1:0,mean:ndvi}}}}}}]})),'json');
   const row:any={scene_id:ids[i],sensing_time_utc:from,status:i===0?'NO_VALID_PIXELS':'SCENE_REFERENCE_AVAILABLE',ndvi,valid_coverage:i===0?0:1,statistics_sha256:stats};
   const png=pngs[i];if(png){const hash=await asset('/process/v1',png,'png'),file='S2-RGB-'+(i+1)+'.png';await writeFile(join(s2Dir,file),png);Object.assign(row,{valid_pixels:1,geometry_pixels:1,rgb_validation:'PNG_RGBA_DECODED_ALPHA_MATCH',rgb:{file,sha256:hash,bytes:png.length}});}
   rows.push(row);
  }
  const receipt=Buffer.from(JSON.stringify({schema_version:'GEOX_MCFT_S2_OWNER_TEST_ONLY_LIVE_RECEIPT_V1',subject_sha:'3fc19d092c3967f981e4827de6cc4ab3128aecbf',scope,test_only:true,production_authorized:false,db_writes:0,owner_confirmed_source_use:true,boundary_version:version,boundary_sha256:digest({geometry:s2Geometry,updated_ts_ms:version}),grid,algorithm:'B08_MINUS_B04_OVER_SUM_SCL_4_5_6_POSITIVE_DENOMINATOR_NEAREST_V1',series_catalog_sha256:catalogHash,provider_requests:requests,rows}));
  const path=join(s2Dir,'S2-RECEIPT.json');await writeFile(path,receipt);const pin=[{path,sha256:sha256(receipt)}];
  s2Fixture=readRetainedS2FieldReferenceV1(pin,scope);assert.equal(s2Fixture.rows.length,3);assert.equal(s2Fixture.rows.filter(r=>r.rgb_base64!==null).length,2);
  await writeFile(join(s2Dir,'S2-RGB-2.png'),Buffer.from('tampered'));assert.throws(()=>readRetainedS2FieldReferenceV1(pin,scope),/S2_RETAINED_ORIGINAL_INVALID/);
  console.log('PASS PRODUCT_S2_RETAINED_SOURCE_HASH_STATS_AND_RGBA_TEST_ONLY');
  // Real incremental schema, private GET seam, synthetic originals only.
  const seed=s2Fixture,algorithm='B08_MINUS_B04_OVER_SUM_SCL_4_5_6_POSITIVE_DENOMINATOR_NEAREST_V1';
  const prefix='mcft-s2-test-only-v1/'+digest(scope)+'/'+seed.boundary_sha256+'/'+digest(algorithm);
  const map=new Map<string,Buffer>(),at='2025-11-05T12:00:00.000Z';
  const raw=(v:Buffer)=>{const hash=sha256(v);map.set(prefix+'/raw/'+hash,v);return {sha256:hash,request_sha256:sha256('fixture-request'),retrieved_at:at};};
  const date='2025-11-04',from=date+'T00:00:00.000Z',to='2025-11-05T00:00:00.000Z',sceneId='S2A_MSIL2A_20251104T000000_N0513_R051_T31UET_20251104T120000.SAFE';
  const cat=raw(Buffer.from(JSON.stringify({type:'FeatureCollection',features:[{id:sceneId,collection:'sentinel-2-l2a',properties:{datetime:from}}]})));
  const stats=raw(Buffer.from(JSON.stringify({status:'OK',geometryPixelCount:1,data:[{interval:{from,to},outputs:{ndvi:{bands:{B0:{stats:{sampleCount:1,noDataCount:1,mean:null}}}}}}]})));
  const state={schema:'S2_INCREMENTAL_TEST_ONLY_V1',scope,boundary_sha256:seed.boundary_sha256,boundary_version:version,algorithm,seed_receipts:seed.receipt_sha256s,last_catalog:cat,last_checked_at:at,last_status:'MORE_NEW_SCENES',next_due_ms:Date.parse(at)+86400000,rows:[{scene_id:sceneId,sensing_time_utc:from,status:'NO_VALID_PIXELS',ndvi:null,valid_coverage:0,statistics_sha256:stats.sha256,rgb_sha256:null,catalog_sha256:cat.sha256,available_at:at,originals:{catalog:cat,statistics:stats,rgb:null}}]};
  const stateKey=prefix+'/state.json',putState=()=>map.set(stateKey,Buffer.from(JSON.stringify(state)));putState();
  const objects={getObject:async(key:string)=>({status:map.has(key)?200:404,body:map.get(key)??Buffer.alloc(0)})};
  const until=new Date(Date.now()+3600000).toISOString();
  const combined=await readS2IncrementalFieldReferenceV1(seed,objects,until);assert.equal(combined.rows.length,4);assert.equal(combined.rows.at(-1)?.ndvi,null);assert.equal(combined.sync?.last_checked_at,at);assert.equal(combined.sync?.history_count,4);assert.equal(combined.rows.filter(r=>r.rgb_base64!==null).length,2);
  const statKey=prefix+'/raw/'+stats.sha256,original=map.get(statKey)!;map.set(statKey,Buffer.from('tampered'));await assert.rejects(()=>readS2IncrementalFieldReferenceV1(seed,objects,until),/S2_RETAINED_ORIGINAL_INVALID/);map.set(statKey,original);
  state.boundary_version='0';putState();await assert.rejects(()=>readS2IncrementalFieldReferenceV1(seed,objects,until),/S2_RETAINED_ORIGINAL_INVALID/);state.boundary_version=version;putState();
  s2Fixture=combined;console.log('PASS PRODUCT_S2_INCREMENTAL_STATE_RAW_SCOPE_AND_NO_DATA_TEST_ONLY');
 }finally{await rm(s2Dir,{recursive:true,force:true});}
 const s2path=base+'/'+f+'/recorded-context';
 assert.equal((await req('GET',s2path)).json().retained_s2_reference.rows.length,4);
 s2Display=false;assert.equal((await req('GET',s2path)).json().retained_s2_reference,undefined);s2Display=true;
 const savedS2=s2Fixture!;s2Fixture={...savedS2,boundary_version:'0'};assert.equal((await req('GET',s2path)).json().retained_s2_reference,undefined);
 s2Fixture={...savedS2,grid:{...savedS2.grid,bbox:[0,0,1,1]}};assert.equal((await req('GET',s2path)).json().retained_s2_reference,undefined);s2Fixture=savedS2;
 const pre=await exerciseManagerBrowserRecovery(app,f,base+'/'+f+'/decision-bases',{realGateway:realManager,climate:!!climateHistory,r2:{preseason:true,s2:{revoke:()=>{s2Display=false;},restore:()=>{s2Display=true;}}}});
 s2Display=false;
 assert.equal(pre?.review_id,'review-no-soil');
 assert.equal((await admin.query("SELECT season_id FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2",[t,f])).rowCount,0);
 const r2Season='r2-browser-season',r2Now=Date.now();
 await admin.query("INSERT INTO public.field_season_index_v1(tenant_id,field_id,season_id,name,crop,start_date,end_date,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,$4,$5,'2026-01-01','2026-12-31','ACTIVE',$6,$6)",[t,f,r2Season,'TEST_ONLY browser season','wheat',r2Now]);
 // Reuse the existing native runtime producer with controlled inputs. This
 // is a same-scope TEST_ONLY fact pair, not actual crop/root-zone evidence.
 const r2Scope={tenant_id:t,project_id:p,group_id:g,field_id:f,season_id:r2Season,zone_id:'r2-test-zone'};
 const issue=new Date(Math.floor(Date.now()/3600000)*3600000).toISOString();
 const begin=new Date(Date.parse(issue)-3600000).toISOString(),end=new Date(Date.parse(issue)+75*3600000).toISOString();
 const param=(value:string,definition:string)=>({value,definition,source_ref:'test:r2-'+definition});
 const config:CustomerScalarRuntimeConfigV1={schema_version:'mcft_customer_scalar_runtime_config_v1',test_only:true,scope:r2Scope,effective_from:begin,effective_until:end,crop_stage_code:'TEST_STAGE',crop_context_ref:'test:r2-crop',kc_decimal:'1.000000',support:{kind:'SINGLE_EFFECTIVE_ROOT_ZONE',soil_type:'synthetic-homogeneous',support_ref:'test:r2-root'},hydraulic:{root_depth_mm:param('400.000000','root-depth'),field_capacity_fraction:param('0.280000','fc'),wilting_point_fraction:param('0.100000','pwp'),saturation_fraction:param('0.440000','sat')},dynamics:{runoff_fraction:'0.100000',drainage_coefficient_per_hour:'0.200000',structural_process_stddev_mm_per_hour:'0.200000',rainfall_relative_stddev:'0.100000',crop_et_relative_stddev:'0.100000',executed_irrigation_relative_stddev:'0.100000'},dynamics_source_ref:'test:r2-dynamics',parameter_uncertainty:'UNKNOWN_NOT_PROPAGATED'};
 const future=Array.from({length:72},(_,i)=>({horizon_hour:i+1,interval_start:new Date(Date.parse(issue)+i*3600000).toISOString(),interval_end:new Date(Date.parse(issue)+(i+1)*3600000).toISOString(),target_time:new Date(Date.parse(issue)+(i+1)*3600000).toISOString(),precipitation_assumption_mm:'0.000000',et0_assumption_mm:'0.100000',crop_stage_code:config.crop_stage_code,kc:config.kc_decimal,weather_source_ref:'test:r2-rain-'+i,et0_source_ref:'test:r2-et0-'+i,issued_at:issue,available_at:issue}));
 const run=await composeCustomerNativeRuntimeV1({pool:runtime,boundary:{scope:r2Scope,slot_id:'O00',logical_time:issue,scheduler_wall_clock_observed_at:issue,interval_seconds:3600},bindings:[],customer_config:config,initialization:{kind:'WEAK_BOOTSTRAP'},historical:{interval_start:begin,interval_end:issue,available_at:issue,rainfall_mm:'0.000000',et0_mm:'1.000000',rainfall_source_ref:'test:r2-historical-rain',et0_source_ref:'test:r2-historical-et0',irrigation_zero_source_ref:'test:r2-zero-irrigation'},future});
 const chain='test:r2-basis-'+randomBytes(12).toString('hex');
 const oldI1=process.env.MCFT_I1_TEST_ONLY;process.env.MCFT_I1_TEST_ONLY='1';
 let pair:Awaited<ReturnType<typeof persistCustomerNativeRuntimeTestOnlyV1>>;
 try{pair=await persistCustomerNativeRuntimeTestOnlyV1({pool:runtime,scope:r2Scope,runtime_chain_id:chain,state:run.state,forecast:run.forecast,parameter_sources:run.parameter_source_resolution,selected_evidence_refs:run.selected_evidence_refs,previous_state_record_ref:null,previous_state_record_hash:null,customer_config:config});}
 finally{if(oldI1===undefined)delete process.env.MCFT_I1_TEST_ONLY;else process.env.MCFT_I1_TEST_ONLY=oldI1;}
 r2Selection={purpose:'TEST_ONLY_TRACE_CAPTURE_AND_READ',approval_ref:'test:r2-source-trace',actor_id:actorId,mapping_version:mappingVersion,valid_from:new Date().toISOString(),valid_until:new Date(Date.now()+240000).toISOString(),scope:r2Scope,mcft:{runtime_chain_id:chain,exact_pair:{state_record_ref:pair.state_record.object_ref,state_record_hash:pair.state_record.object_hash,forecast_record_ref:pair.forecast_record.object_ref,forecast_record_hash:pair.forecast_record.object_hash}}};
 const soilActions=['READ_SOIL_DOCUMENT','UPLOAD_SOIL_DOCUMENT','CONFIRM_SOIL_DOCUMENT'] as const;
 const addBrowserReport=async()=>{
  for(const action of soilActions)grants.add(action);
  const soil='/api/v1/fields/'+f+'/soil-documents';
  const point=climateGeometry?'51.4962957,4.3779148':'1,1';
  const csv='sample_id,sampled_on,latitude_deg,longitude_deg,depth_top_cm,depth_bottom_cm,analyte,value,unit,method\ns1,2026-01-01,'+point+',0,10,ph_water,6.8,pH,water_1_1\n';
  const uploaded=await req('POST',soil,{document_id:'r2-browser-work-report',original_name:'r2-browser-work-report.csv',source_label:'TEST_ONLY isolated browser feedback fixture',original_base64:Buffer.from(csv).toString('base64'),previous_original_sha256:null,previous_revision:0});
  assert.equal(uploaded.statusCode,200,uploaded.body);
  const report=uploaded.json();
  const confirmed=await req('POST',soil+'/r2-browser-work-report/confirm',{revision:1,candidate_sha256:report.candidate_sha256,confirm:true});
  assert.equal(confirmed.statusCode,200,confirmed.body);
  return {document_id:'r2-browser-work-report',revision:1,candidate_sha256:report.candidate_sha256,original_sha256:report.original_sha256,confirmation_fact_id:confirmed.json().confirmation_fact_id};
 };
 let r2Browser;
 try{r2Browser=await exerciseManagerBrowserRecovery(app,f,base+'/'+f+'/decision-bases',{realGateway:realManager,climate:!!climateHistory,r2:{season:r2Season,actor:actorId,pair,addBrowserReport}});}
 finally{for(const action of soilActions)grants.delete(action);}
 assert.ok(r2Browser?.program&&r2Browser?.basis);
 const sourceGrant=r2Selection;
 // Explicit absence of source authorization must not expose a retained reference.
 r2Selection=null;
 assert.equal((await req('GET',base+'/'+f+'/decision-bases/'+r2Browser.basis.fact_id)).statusCode,409);
 r2Selection=sourceGrant;
 assert.deepEqual((await req('GET',base+'/'+f+'/decision-bases/'+r2Browser.basis.fact_id)).json().item,r2Browser.basis);
 if(!t14){
   const activeProgram=(await req('GET',base+'/'+f+'/programs/'+r2Browser.program.payload.program_id)).json().item;
   const exactPlan=base+'/'+f+'/programs/'+activeProgram.payload.program_id+'?view=production-plan&fact_id='+activeProgram.fact_id;
   // A manager still authorized to the plan may read unrelated plan data.
   // Revoked exact report-bearing source/work stays withheld and the individual
   // original work reader must still fail closed; do not hide the whole plan.
   const partial=await req('GET',exactPlan);assert.equal(partial.statusCode,200,partial.body);
   const restricted=partial.json().item;
   assert.equal(restricted.fact_id,activeProgram.fact_id);
   assert.equal(restricted.production_plan.program_fact_id,activeProgram.fact_id);
   assert.deepEqual(restricted.payload,activeProgram.payload);
   assert.equal(restricted.production_plan.saved_source_scope_unavailable,true);
   assert.deepEqual(restricted.production_plan.works,[]);
   assert.deepEqual(restricted.production_plan.production_measures,[]);
   assert.equal(JSON.stringify(restricted).includes('r2-browser-work-report'),false);
   assert.equal(restricted.production_plan.sources.mcft_reference.forecast_points,undefined);
   // The baseline soil-work draft itself references the independently
   // authorized pre-report Basis; its separate report-bearing feedback is
   // the restricted record. Preserve the former and demand 403 for the latter.
   const workPath=base+'/'+f+'/programs/'+activeProgram.payload.program_id+'/soil-work';
   const originalWorks=await req('GET',workPath);assert.equal(originalWorks.statusCode,200,originalWorks.body);
   const originalRows=originalWorks.json().item;
   assert.equal(originalRows.length,1);
   assert.equal(originalRows[0].fact_id,r2Browser.soilWorkFactId);
   assert.equal(originalRows[0].draft.basis_fact_id,r2Browser.basis.fact_id);
   assert.equal(JSON.stringify(originalRows).includes('r2-browser-work-report'),false);
   assert.ok(r2Browser.reportBasisFactId);
   assert.equal((await req('GET',workPath+'/'+r2Browser.soilWorkFactId+'/feedback')).statusCode,403);
   assert.equal((await req('GET',base+'/'+f+'/decision-bases/'+r2Browser.reportBasisFactId)).statusCode,403);
   // Restore only the independent soil read grant for the MCFT display probe.
   grants.add('READ_SOIL_DOCUMENT');
   try{
   const absent=await req('GET',exactPlan);assert.equal(absent.statusCode,200,absent.body);
   assert.equal(absent.json().item.production_plan.sources.mcft_reference.forecast_points,undefined);
   r2NativeDisplay=true;
   const connected=await req('GET',exactPlan);assert.equal(connected.statusCode,200,connected.body);
   const mr=connected.json().item.production_plan.sources.mcft_reference;
   assert.equal(mr.status,'EXACT_TEST_ONLY_ZONE_FORECAST_REFERENCE');assert.equal(mr.forecast_record.object_hash,pair.forecast_record.object_hash);
   assert.equal(mr.forecast_points.length,72);assert.equal(mr.forecast_points[71].storage_mean_mm,run.forecast.points[71].storage_mean_mm);
   assert.equal(mr.gross_irrigation_requirement_mm,null);assert.equal(mr.action_authority,false);
   r2NativeDisplay=false;
   assert.equal((await req('GET',exactPlan)).json().item.production_plan.sources.mcft_reference.forecast_points,undefined);
   console.log('PASS FOP_A07_EXACT_MCFT_NATIVE_OUTPUT_WITH_INDEPENDENT_DISPLAY_TEST_ONLY');
   }finally{r2NativeDisplay=false;grants.delete('READ_SOIL_DOCUMENT');}
 }
 for(const action of r2Actions)grants.delete(action);
 // review-no-soil was created through the actual pre-season browser; use that exact existing record.
 const basisRow=(await admin.query("SELECT basis,result FROM geox_manager_v1.field_crop_review_p3_v1 WHERE tenant_id=$1 AND review_id=$2",[t,'review-no-soil'])).rows[0];
 assert.equal(basisRow.result.basis_sha256,pre.basis_sha256);
 // No seeded planned season: browser uses the actual authorized atomic command.
 let plannedSeason='r2-review-planned-season';
 const plannedRows=()=>admin.query("SELECT season_id,crop,start_date,end_date,status FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3",[t,f,plannedSeason]);
 assert.equal((await plannedRows()).rowCount,0);
 for(const action of r2Actions)grants.add(action);
 r2Selection=null;
 const linkedInput={name:'TEST_ONLY selected crop plan',request_id:'r2-linked-crop-review',season_id:plannedSeason,crop_code:'CORN',crop_review_id:'review-no-soil',create_planned_season:true,goal_profile:{yield_priority:'high',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'high'},targets:{yield_kg_per_ha:null,seasonal_irrigation_mm:null},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:{max_cost_total:null,currency:'EUR'}};
 grants.delete('CREATE_PLANNED_SEASON');
 assert.equal((await req('POST',base+'/'+f+'/programs',linkedInput)).statusCode,403);
 assert.equal((await plannedRows()).rowCount,0);
 grants.add('CREATE_PLANNED_SEASON');
 grants.delete('READ_CROP_REVIEW');
 assert.equal((await req('POST',base+'/'+f+'/programs',linkedInput)).statusCode,403);
 grants.add('READ_CROP_REVIEW');
 assert.equal((await req('POST',base+'/'+f+'/programs',{...linkedInput,crop_review_id:'unknown-review'})).statusCode,409);
 assert.equal((await req('POST',base+'/'+f+'/programs',{...linkedInput,season_id:r2Season,crop_code:'wheat'})).statusCode,409);
 assert.equal((await plannedRows()).rowCount,0);
 let selectedReviewId=pre.review_id,selectedBasisSha=pre.basis_sha256;
 if(climateHistory){
  selectedReviewId='review-production-target-test-only';
  const productionReview=await req('POST',base+'/'+f+'/crop-reviews',{review_id:selectedReviewId,crop_codes:['CORN','SOYBEAN'],target_start_date:'2027-04-01',target_end_date:'2027-10-01',documents:[]});
  assert.equal(productionReview.statusCode,200,productionReview.body);const x=productionReview.json();assert.equal(x.basis.intent.economics,undefined);assert.equal(x.result.economics,undefined);selectedBasisSha=x.result.basis_sha256;
  // Projection-only data: this does not execute or import real D2 science, and never creates a Manager journal.
  const sr=base+'/'+f+'/crop-reviews/'+selectedReviewId+'/scientific-result';
  const native=sr.replace('/scientific-result','/native-assessment');
  const makeRef=(kind:string,logical_id:string)=>({kind,logical_id,version:'1',semantic_hash:'sha256:'+'a'.repeat(64)});
  const nativeBefore=(await req('GET',native)).json();assert.equal(nativeBefore.status,'NOT_REQUESTED');
  ownerNativeFixture={scope:{tenant_id:t,project_id:p,group_id:g,field_id:f,actor_id:actorId,mapping_version:mappingVersion},review_id:selectedReviewId,basis_sha256:selectedBasisSha,boundary_sha256:x.basis.boundary_sha256,checkpoint_sha256:'1'.repeat(64),receipt_sha256:'2'.repeat(64),recorded_at:new Date(Date.now()-1000).toISOString(),valid_until:new Date(Date.now()+120000).toISOString(),records:['CORN','SOYBEAN'].map(crop_code=>({crop_code,assessment_ref:makeRef('ApplicabilityAssessment','test-only-owner-'+crop_code),resource:{contract_version:'adr.applicability-assessment.v1',authority_class:'SOURCE_TARGET_TRANSPORT_AUTHORITY',knowledge_ref:makeRef('QualifiedKnowledge','test-only-knowledge-'+crop_code),transport_status:'CALIBRATION_REQUIRED',scientific_use_status:'QUALIFIED',runtime_use:'CONDITIONAL',decision_relevance:'MATERIAL',condition_results:[],missing_context_semantic_ids:[],required_calibration_codes:['TEST_ONLY_CALIBRATION_'+crop_code],unsupported_constraint_codes:[]}}))};
  const hidden=await req('GET',sr);assert.equal(hidden.statusCode,200,hidden.body);assert.equal(hidden.json().status,'OWNER_NATIVE_EVALUATIONS_RECORDED');assert.equal(hidden.json().display_status,'DISPLAY_PERMISSION_NOT_ESTABLISHED');assert.deepEqual(hidden.json().assessments,[]);assert.ok(!hidden.body.includes('TEST_ONLY_CALIBRATION_'));
  ownerNativeDisplay=true;
  const shown=await req('GET',sr);assert.equal(shown.statusCode,200,shown.body);const historical=shown.json();assert.equal(historical.provenance,'OWNER_NATIVE_HISTORICAL');assert.equal(historical.display_status,'AUTHORIZED_RECORDED_RESULT');assert.equal(historical.journal_sha256,null);assert.equal(historical.attempt_id,null);assert.deepEqual(historical.assessments.map((v:any)=>v.crop_code),['CORN','SOYBEAN']);assert.ok(historical.assessments.every((v:any)=>JSON.stringify(Object.keys(v).sort())===JSON.stringify(['assessment_ref','crop_code','required_calibration_codes','runtime_use','scientific_use_status','transport_status'].sort())));assert.deepEqual(historical.assessments.map((v:any)=>v.required_calibration_codes),[['TEST_ONLY_CALIBRATION_CORN'],['TEST_ONLY_CALIBRATION_SOYBEAN']]);
  grants.delete('READ_CROP_REVIEW');assert.equal((await req('GET',sr)).statusCode,403);grants.add('READ_CROP_REVIEW');
  ownerNativeDisplay=false;assert.deepEqual((await req('GET',sr)).json().assessments,[]);
  ownerNativeDisplay=true;const savedExpiry=ownerNativeFixture.valid_until;ownerNativeFixture.valid_until=new Date(Date.now()-1).toISOString();assert.deepEqual((await req('GET',sr)).json().assessments,[]);ownerNativeFixture.valid_until=savedExpiry;
  const savedBasis=ownerNativeFixture.basis_sha256;ownerNativeFixture.basis_sha256='0'.repeat(64);assert.equal((await req('GET',sr)).json().display_status,'NO_COMPLETED_ASSESSMENTS');ownerNativeFixture.basis_sha256=savedBasis;
  assert.equal((await req('GET',native)).json().status,'NOT_REQUESTED');ownerNativeFixture=null;ownerNativeDisplay=false;
  console.log('PASS R2_Y3_OWNER_NATIVE_READ_ONLY_PROJECTION_SCOPE_AND_DISPLAY_DENIAL_TEST_ONLY');
  const invalid={...linkedInput,crop_review_id:selectedReviewId,business_objective:'ACHIEVE_PRODUCTION_TARGET',selection_reason:'TEST_ONLY production goal'};
  assert.equal((await req('POST',base+'/'+f+'/programs',invalid)).statusCode,400);
  assert.equal((await req('POST',base+'/'+f+'/programs',{...invalid,targets:{yield_kg_per_ha:45000,seasonal_irrigation_mm:null,yield_target_basis:{product_type:'SOYBEAN_GRAIN',moisture_pct:13,semantics:'MANAGER_DECLARED_PRODUCTION_TARGET'}}})).statusCode,400);
  assert.equal((await plannedRows()).rowCount,0);
 }
 grants.delete('CAPTURE_DECISION_BASIS');
 let linked:Awaited<ReturnType<typeof exerciseManagerBrowserRecovery>>;
 // The prior monitor test turns display off so unrelated scenarios do not
 // consume this reference. Re-enable it only for the linked plan read-back.
 s2Display=true;
 try{
  const planS2Start=await req('GET',s2path);
  assert.equal(planS2Start.statusCode,200,planS2Start.body);
  assert.equal(planS2Start.json().retained_s2_reference?.boundary_version,savedS2.boundary_version,'Linked plan must start with the same authorized satellite boundary version');
  linked=await exerciseManagerBrowserRecovery(app,f,base+'/'+f+'/decision-bases',{realGateway:realManager,climate:!!climateHistory,r2:{planS2:{advanceCheck:()=>{s2Fixture={...savedS2,sync:{...savedS2.sync!,last_checked_at:'2025-11-05T13:00:00.000Z'}};},revoke:()=>{s2Display=false;},restore:()=>{s2Display=true;}},linked:{season:plannedSeason,review_id:selectedReviewId,basis_sha256:selectedBasisSha,production:!!climateHistory,restoreCapture:()=>{grants.add('CAPTURE_DECISION_BASIS');}}}});
 }finally{s2Fixture=savedS2;s2Display=false;}
 assert.ok(linked?.program&&linked?.basis);
 const lp=linked.program;
 plannedSeason=lp.payload.season_id;assert.match(plannedSeason,/^season-[a-f0-9-]{36}$/);
 assert.deepEqual(lp.payload.crop_selection,{review_id:selectedReviewId,review_basis_sha256:selectedBasisSha,selected_crop_code:'CORN',target_start_date:'2027-04-01',target_end_date:'2027-10-01',semantics:'MANAGER_SELECTED_CROP_FROM_REVIEW_INTENT_ONLY',business_objective:climateHistory?'ACHIEVE_PRODUCTION_TARGET':'IMPROVE_PROFIT',selection_reason:'TEST_ONLY manager choice with incomplete economics'});
 assert.equal(lp.payload.status,'DRAFT');
 assert.deepEqual((await plannedRows()).rows,[{season_id:plannedSeason,crop:'CORN',start_date:'2027-04-01',end_date:'2027-10-01',status:'PLANNED'}]);
 const seasonFacts=await admin.query("SELECT record_json FROM public.facts WHERE record_json->>'type'='field_season_upserted_v1' AND record_json#>>'{entity,tenant_id}'=$1 AND record_json#>>'{entity,field_id}'=$2 AND record_json#>>'{entity,season_id}'=$3",[t,f,plannedSeason]);
 assert.equal(seasonFacts.rowCount,1);
 assert.equal(seasonFacts.rows[0].record_json.payload.status,'PLANNED');assert.equal(seasonFacts.rows[0].record_json.payload.crop_review_basis_sha256,selectedBasisSha);
 assert.equal((await req('POST',base+'/'+f+'/programs',{...linkedInput,request_id:'r2-overlap-denied',season_id:'r2-overlap-season'})).statusCode,409);
 assert.equal((await req('POST',base+'/'+f+'/programs',linkedInput)).statusCode,409);
 assert.equal((await plannedRows()).rowCount,1);
 console.log('PASS R2_NATIVE_PLANNED_SEASON_FACT_INDEX_AND_PROGRAM_FROM_BROWSER_TEST_ONLY');
 const lb=linked.basis;
 assert.equal(lb.snapshot.assertions.find((x:any)=>x.kind==='DECLARED_FIELD_PROGRAM').value.crop_selection,undefined);
 assert.deepEqual(lb.snapshot.assertions.find((x:any)=>x.kind==='CUSTOMER_GOAL').value,lp.payload.goal_profile);
 assert.equal(lb.basis.manager_program_snapshot.program_fact_id,lp.fact_id);
 assert.deepEqual(lb.basis.manager_program_snapshot.payload.crop_selection,lp.payload.crop_selection);
 assert.equal(lb.basis.status,'PARTIAL');assert.equal(lb.basis.action_authority,false);assert.equal(lb.basis.source_trace,undefined);
 const linkedBasisPath=base+'/'+f+'/decision-bases/'+lb.fact_id;
 const lookup=base+'/'+f+'/programs/'+lp.payload.program_id+'/versions/'+lp.fact_id+'/decision-bases';
 // The browser captured this exact historical reference with independent
 // S2 display permission; the surrounding finally deliberately withdrew it.
 // Compare the complete saved record when authorized and the precise
 // non-disclosing projection when the independent grant is absent.
 assert.ok(lb.basis.satellite_reference);
 const {satellite_reference:_linkedSatellite,...linkedBasisWithoutSatellite}=lb.basis;
 const lbRestricted={...lb,basis:{...linkedBasisWithoutSatellite,satellite_reference_status:'UNAVAILABLE_OR_CHANGED'}};
 const verifyLinkedBasis=async(path:string,expected:any)=>{
  const response=await req('GET',path);
  assert.equal(response.statusCode,200,response.body);
  assert.deepEqual(response.json().item,expected);
 };
 await verifyLinkedBasis(linkedBasisPath,lbRestricted);
 await verifyLinkedBasis(lookup,lbRestricted);
 s2Display=true;
 try{
  await verifyLinkedBasis(linkedBasisPath,lb);
  await verifyLinkedBasis(lookup,lb);
 }finally{s2Display=false;}
 grants.delete('READ_DECISION_BASIS');assert.equal((await req('GET',lookup)).statusCode,403);grants.add('READ_DECISION_BASIS');
 const {name:linkedName,request_id:linkedRequest,season_id:linkedSeason,crop_code:linkedCrop,crop_review_id:linkedReview,create_planned_season:linkedCreateSeason,...linkedEditable}=linkedInput;
 const productionEdit=climateHistory?{targets:{...lp.payload.targets,yield_kg_per_ha:44000},budget:null}:{};
 if(climateHistory){assert.equal((await req('PUT',base+'/'+f+'/programs/'+lp.payload.program_id,{...linkedEditable,goal_profile:lp.payload.goal_profile,expected_fact_id:lp.fact_id})).statusCode,400);assert.deepEqual(lb.basis.manager_program_snapshot.payload.targets,lp.payload.targets);}
 const lv=await req('PUT',base+'/'+f+'/programs/'+lp.payload.program_id,{...linkedEditable,...productionEdit,goal_profile:lp.payload.goal_profile,expected_fact_id:lp.fact_id});
 assert.equal(lv.statusCode,200,lv.body);assert.deepEqual(lv.json().item.payload.crop_selection,lp.payload.crop_selection);assert.deepEqual(lv.json().item.payload.goal_profile,lp.payload.goal_profile);
 if(climateHistory){assert.deepEqual(lv.json().item.payload.targets,productionEdit.targets);console.log('PASS R2_Y2_TARGET_REVISION_PRESERVES_HARVEST_BASIS_TEST_ONLY');}
 assert.deepEqual((await req('GET',base+'/'+f+'/programs/'+lp.payload.program_id+'/versions/'+lp.fact_id)).json().item,lp);
 await verifyLinkedBasis(linkedBasisPath,lbRestricted);
 s2Display=true;
 try{await verifyLinkedBasis(linkedBasisPath,lb);await verifyLinkedBasis(lookup,lb);}
 finally{s2Display=false;}
 console.log('PASS R2_CROP_REVIEW_EXACT_PROGRAM_BASIS_AND_VERSION_LINK_TEST_ONLY',JSON.stringify({review_id:selectedReviewId,program_id:lp.payload.program_id,basis_fact_id:lb.fact_id}));
 r2Selection=sourceGrant;
 for(const action of r2Actions)grants.delete(action);
 runAdmission={approval_ref:'TEST_ONLY:joint-run',valid_until_ms:Date.parse(ownerEnd),a01:wirePrincipal(actor),a07:wirePrincipal(runtimeActor),runtime_authorization_ref:toWireRef(retrievalAuth),mapping:{manager_scope:binding.manager_scope,review_id:binding.review_id,basis_sha256:basisRow.result.basis_sha256,intent:basisRow.basis.intent,target_binding_ref:'TEST_ONLY:joint-target',decision_mapping_ref:'TEST_ONLY:joint-decision',target_ref:target,deployment_ref:binding.deployment_ref,runtime_profile_ref:binding.runtime_profile_ref,knowledge_release_ref:binding.knowledge_release_ref,decision_type:decisionType,objective_code:'FIXTURE_TRANSPORT_ONLY',use_purpose:use,decision_horizon:{duration:'P1Y'},decision_deadline:new Date(Date.now()+86400000).toISOString(),crop_action_bindings:basisRow.basis.intent.crop_codes.map((crop_code:string)=>({crop_code,action_code:crop_code}))}};
 if(dual){
  for(const action of ['READ_SOIL_DOCUMENT','UPLOAD_SOIL_DOCUMENT','CONFIRM_SOIL_DOCUMENT'] as const)grants.add(action);
  assert.ok(dualWorld&&realManager);
  const result=await exerciseManagerBrowserRecovery(app,f,nativePath,{realGateway:realManager,dual:true,beforeRevoke:async(page:any,origin:string)=>{
   const row=(await admin.query("SELECT result FROM geox_manager_v1.field_crop_review_p3_v1 WHERE tenant_id=$1 AND review_id=$2",[t,'review-no-soil'])).rows[0];
   const c=await runtime.connect();let journal;try{journal=await readManagerNativeReviewJournalV1(c,[t,p,g,f],'review-no-soil',row.result.basis_sha256);}finally{c.release();}
   const assessmentRefs=journal.events.at(-1)?.details.assessment_refs;
   assert.ok(journal.prev&&Array.isArray(assessmentRefs)&&assessmentRefs.length===6);
   r2Retained=[sourceGrant];
   r2Selection={...sourceGrant,adr:{review_id:'review-no-soil',basis_sha256:row.result.basis_sha256,journal_sha256:journal.prev,assessment_refs:assessmentRefs}};
   for(const action of r2Actions)grants.add(action);
   const path=base+'/'+f+'/decision-bases';
   const receive=async(method:string,endpoint:string,click:()=>Promise<void>,expected=200)=>{
    const pending=page.waitForResponse((r:any)=>r.url()===origin+endpoint&&r.request().method()===method);
    await click();const response=await pending;assert.equal(response.status(),expected,await response.text());return response.json();
   };
   await page.goto(origin+'/manager/decisions');
   await page.getByLabel('已有经营计划',{exact:true}).selectOption(r2Browser.program.payload.program_id);
   await page.getByText('计划版本与历史',{exact:true}).click();
   await page.getByText('当前版本：'+r2Browser.program.fact_id,{exact:true}).waitFor();
   await page.getByText('技术追溯与历史资料',{exact:true}).click();
   const capture=await receive('POST',path,()=>page.getByRole('button',{name:'保存新的决策时点',exact:true}).click());
   const basis=capture.item;assert.deepEqual(basis.basis.source_trace.adr.assessment_refs,assessmentRefs);assert.equal(basis.basis.source_trace.mcft.state_record.object_hash,pair.state_record.object_hash);
   assert.equal(basis.basis.status,'PARTIAL');assert.equal(basis.basis.action_authority,false);assert.ok(basis.basis.missing_sources.includes('EVIDENCE_QUALIFICATION'));assert.ok(basis.basis.missing_sources.includes('ADR_APPLICABILITY'));assert.ok(basis.basis.permission_refs.length);
   assert.equal(basis.basis.program_fact_id,r2Browser.program.fact_id);
   await page.getByText('原生评价引用数：6；未证明适用于本决策动作。',{exact:true}).waitFor();
   await page.reload();
   await page.getByLabel('已有经营计划',{exact:true}).selectOption(r2Browser.program.payload.program_id);
   await page.getByText('已保存计划及当前版本的决策资料。科学或资源依据可能仍不完整。',{exact:true}).waitFor();
   await page.getByText('技术追溯与历史资料',{exact:true}).click();
   await page.getByText('已保存资料编号：'+basis.fact_id,{exact:true}).waitFor();
   const recovered=await receive('GET',base+'/'+f+'/programs/'+r2Browser.program.payload.program_id+'/versions/'+r2Browser.program.fact_id+'/decision-bases',()=>page.getByRole('button',{name:'核对已保存资料',exact:true}).click());
   assert.deepEqual(recovered.item,basis);
   await page.getByText('原生评价引用数：6；未证明适用于本决策动作。',{exact:true}).waitFor();
   assert.deepEqual((await req('GET',path+'/'+r2Browser.basis.fact_id)).json().item,r2Browser.basis);
   const at=new Date().toISOString();publishRightsRevocation({ledger:native.ledger,logicalId:'revoke.r2.trace',version:'1',rightsGrantRef:traceGrants[0].ref,effectiveAt:at,reasonCodes:['TEST_ONLY'],revokerPrincipal:owner,audit:ownerAudit('r2-trace-revoke',at)});
   const denied=await receive('GET',base+'/'+f+'/programs/'+r2Browser.program.payload.program_id+'/versions/'+r2Browser.program.fact_id+'/decision-bases',()=>page.getByRole('button',{name:'核对已保存资料',exact:true}).click(),409);
   assert.equal(denied.error,'DECISION_ADR_TRACE_RIGHTS_UNAVAILABLE');
   await page.getByRole('alert').filter({hasText:'DECISION_ADR_TRACE_RIGHTS_UNAVAILABLE'}).waitFor();
   assert.equal(await page.getByRole('region',{name:'精确来源引用'}).count(),0);
   assert.equal(await page.getByText('原生评价引用数：6；未证明适用于本决策动作。',{exact:true}).count(),0);
   for(const action of r2Actions)grants.delete(action);r2Selection=sourceGrant;
   console.log('PASS R2_REAL_BROWSER_DUAL_SOURCE_CAPTURE_RELOAD_REVOKED_TRACE_CLEARED_TEST_ONLY',JSON.stringify({basis_fact_id:basis.fact_id,assessment_count:assessmentRefs.length}));
   console.log('PASS R2_NATIVE_MCFT_ADR_EXACT_SOURCE_TRACE_AND_REVOKED_RIGHTS_TEST_ONLY',JSON.stringify({basis_fact_id:basis.fact_id,state_ref:pair.state_record.object_ref,forecast_ref:pair.forecast_record.object_ref,assessment_count:assessmentRefs.length}));
  },revoke:async()=>{const at=new Date().toISOString();publishRightsRevocation({ledger:native.ledger,logicalId:'revoke.t13.display',version:'1',rightsGrantRef:dualGrants[0].ref,effectiveAt:at,reasonCodes:['TEST_ONLY'],revokerPrincipal:owner,audit:ownerAudit('t13-display-revoke',at)});}});
  assert.ok(result);
  const read=await req('GET',nativePath);assert.equal(read.statusCode,200,read.body);assert.deepEqual(read.json(),result.baseline);
  const before=writes.length;const repeat=await req('POST',nativePath,{});assert.equal(repeat.statusCode,200,repeat.body);assert.deepEqual(repeat.json(),result.baseline);assert.equal(writes.length,before);
  wrongGroup=true;assert.equal((await req('GET',nativePath)).statusCode,404);wrongGroup=false;
  const saved=await admin.query("SELECT result FROM geox_manager_v1.field_native_assessment_p3p_v1 WHERE tenant_id=$1 AND review_id=$2 ORDER BY analysis_id",[t,'review-no-soil']);
  assert.equal(saved.rows.filter(x=>x.result.event==='FINISHED').length,1);
  for(const crop of ['CORN','SOYBEAN'])assert.equal(saved.rows.filter(x=>x.result.event==='WRITE_RECEIPT'&&x.result.details.crop_code===crop&&x.result.details.operation==='createApplicabilityAssessment').length,3);
  console.log(JSON.stringify({status:'PASS_T13_REAL_MANAGER_NATIVE_DUAL_CROP_TEST_ONLY',release:dualWorld.release.ref,profile:dualWorld.profile.ref,deployment:dualWorld.deployment.ref,baseline:result.baseline.crop_results,successor:result.successor.crop_results,journal_sha256:digest(saved.rows),action_authority:false}));
 }else if(climateHistory){
  const climatePath=reviewPath+'/climate-context';
  const initial=await req('GET',climatePath);assert.equal(initial.statusCode,200);assert.equal(initial.json().status,'NOT_RECORDED');
  const result=await exerciseManagerBrowserRecovery(app,f,nativePath,{alreadySaved:true,realGateway:realManager,climate:true,twin:t14,...(realManager&&process.env.GEOX_RESTART_ISOLATED_KEYCLOAK==='1'?{async restartIdentity(){
   assert.equal(process.env.GITHUB_REPOSITORY,'liyongshang44-max/farm-decision-workspace');
   assert.ok(realConfig&&privateCredentials);
   const before=JSON.parse(execFileSync('docker',['inspect','geox-int-keycloak'],{encoding:'utf8'}))[0];
   assert.equal(before.State.Running,true);assert.equal(before.Config.Image,'quay.io/keycloak/keycloak:26.8.2');
   privateCredentials.close();
   assert.equal(native.tokenBindings.size,0);
   execFileSync('docker',['stop','--time','15',before.Id],{stdio:'pipe',timeout:60000});
   const stopped=JSON.parse(execFileSync('docker',['inspect',before.Id],{encoding:'utf8'}))[0];assert.equal(stopped.State.Running,false);assert.equal(stopped.State.Pid,0);
   execFileSync('docker',['start',before.Id],{stdio:'pipe',timeout:60000});
   const after=JSON.parse(execFileSync('docker',['inspect',before.Id],{encoding:'utf8'}))[0];
   assert.equal(after.Id,before.Id);assert.equal(after.State.Running,true);assert.notEqual(after.State.StartedAt,before.State.StartedAt);
   let ready=false;for(let i=0;i<120;i++){try{execFileSync('curl',['-fsS','--noproxy','*','--max-time','3','--cacert',realConfig.ca,'--resolve','auth.fdw.localhost:18443:127.0.0.1','https://auth.fdw.localhost:18443/realms/fdw-local/.well-known/openid-configuration'],{stdio:'pipe'});ready=true;break;}catch{await new Promise(ok=>setTimeout(ok,2000));}}
   assert.ok(ready,'KEYCLOAK_RESTART_NOT_READY');
   privateCredentials=await createIsolatedKeycloakCredentialBinding({runtime:native,subjects:realConfig.subjects,clientSecrets:realConfig.secrets,ca:await readFile(realConfig.ca),isCurrent:async()=>true,validUntilMs:Date.now()+480000,contextIntegration:true});
   assert.ok(await privateCredentials.getCredential('A01'));assert.ok(await privateCredentials.getCredential('A07'));
   await realManager.relogin();
   console.log(JSON.stringify({status:'REAL_KEYCLOAK_PROCESS_RESTART_AND_SERVICE_REAUTH_TEST_ONLY',observed_stopped:true,same_container:true,before_started_at:before.State.StartedAt,after_started_at:after.State.StartedAt}));
  }}:{})});
  assert.ok(result);assert.equal(result.status,'RECORDED');assert.equal(result.stations.length,3);
  const rows=await admin.query("SELECT result FROM geox_manager_v1.field_native_assessment_p3p_v1 WHERE tenant_id=$1 AND review_id=$2 ORDER BY analysis_id",[t,'review-no-soil']);
  const journalDigest=digest(rows.rows);const writesBefore=writes.length;
  const read=await req('GET',climatePath);assert.equal(read.statusCode,200,read.body);assert.deepEqual(read.json(),result);
  assert.equal(writes.length,writesBefore);
  const after=await admin.query("SELECT result FROM geox_manager_v1.field_native_assessment_p3p_v1 WHERE tenant_id=$1 AND review_id=$2 ORDER BY analysis_id",[t,'review-no-soil']);assert.equal(digest(after.rows),journalDigest);
  const nativeRows=rows.rows.filter(x=>x.result.event==='WRITE_RECEIPT').map(x=>x.result.details.receipt);
  for(const s of result.stations){for(const ref of [s.datum_ref,s.resolution_ref])assert.ok(nativeRows.some(x=>digest(x.ref)===digest(ref)));}
  assert.ok(nativeRows.some(x=>digest(x.ref)===digest(result.manifest_ref)));
  for(const ref of [result.manifest_ref,...result.stations.flatMap((s:any)=>[s.datum_ref,s.resolution_ref])])assert.equal(native.ledger.resolve({kind:ref.kind,logicalId:ref.logical_id,version:ref.version,semanticHash:ref.semantic_hash}).ref.semanticHash,ref.semantic_hash);
  wrongGroup=true;assert.equal((await req('GET',climatePath)).statusCode,404);wrongGroup=false;
  grants.delete('READ_CROP_REVIEW');assert.equal((await req('GET',climatePath)).statusCode,403);grants.add('READ_CROP_REVIEW');
  // The real Gateway rejects every caller query before native route parsing.
  const forgedClimate=await req('GET',climatePath+'?manifest_ref=forged');
  assert.equal(forgedClimate.statusCode,realManager?403:400);assert.ok(!forgedClimate.body.includes('\"stations\"'));
  console.log('PASS T10_MANAGER_HTTP_PG_NATIVE_CLIMATE_NO_SOIL_READ_ONLY_TEST_ONLY',JSON.stringify({manifest:result.manifest_ref,stations:result.stations.map((s:any)=>({id:s.station_id,datum:s.datum_ref,receipt:s.resolution_ref})),journal_sha256:journalDigest,identity:realManager?'REAL_KEYCLOAK_FDW':'TEST_ONLY_MANAGER_IDENTITY',service_identity:realConfig?'REAL_KEYCLOAK_JWT_INTROSPECTION':'TEST_ONLY_PRIVATE_BINDING',action_authority:false}));
 }else{
 await exerciseManagerBrowserRecovery(app,f,nativePath,{item,alreadySaved:true,realGateway:realManager,async negative(which:string){
  if(which==='expired'){await writeFile(revocationPath,'TEST_ONLY_REVOKED');return;}
  if(which==='restore'){await rm(revocationPath);return;}
  if(which==='revoked'){
   assert.ok(boundRequest);
   const replay=await fetch(origin+'/v1/customer-evidence/resolve',{method:'POST',headers:{authorization:'Bearer '+(await privateCredentials!.getCredential('A07')),'content-type':'application/json'},body:JSON.stringify(boundRequest)});
   assert.equal(replay.status,403);assert.ok(!(await replay.text()).includes(item.summary));
   const forged=await admission.resolve(boundRequest,{...binding.manager_scope,action:'READ_CROP_REVIEW',valid_until_ms:Date.now()+10000} as any,binding.principal);
   assert.equal(forged,null);
   // Reopen actual persisted ADR state before Rights revocation. The formal
   // recovery validator sees the real product journal and native ledger delta.
   const saved=JSON.parse(await (await import('node:fs/promises')).readFile(join(dir,'state.json'),'utf8'));
   restoreAuthorityRecoveryCheckpoint(saved.checkpoint);
   const pc=await runtime.connect();try{
    await pc.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const jr=await readManagerNativeReviewJournalV1(pc,[t,p,g,f],'review-no-soil',basisRow.result.basis_sha256);
    const proof=assertCompletedRecovery({frozen:initialCheckpoint,restored:saved.checkpoint,journal:jr,expectedMember:toWireRef(k),coreRef:(r:any)=>({kind:r.kind,logicalId:r.logical_id,version:r.version,semanticHash:r.semantic_hash})});
    assert.equal(proof.retrieval_ref.logical_id,boundRequest.retrieval_ref.logical_id);
    await pc.query('COMMIT');
   }finally{pc.release();}
   const at=new Date().toISOString();publishRightsRevocation({ledger:native.ledger,logicalId:'revoke.geox-joint-test-only',version:'1',rightsGrantRef:rights.ref,effectiveAt:at,reasonCodes:['TEST_ONLY'],revokerPrincipal:owner,audit:ownerAudit('joint-rights-revoke',at)});return;
  }
  throw Error('unexpected negative mode');
 }});
 assert.deepEqual(writes,[{path:'/v1/decision-problems',status:201},{path:'/v1/knowledge-retrieval-results',status:201}]);
 assert.ok(readCount>=2&&boundRequest);
 const foreign=await fetch(origin+'/v1/customer-evidence/resolve',{method:'POST',headers:{authorization:'Bearer '+(await privateCredentials!.getCredential('A01')),'content-type':'application/json'},body:JSON.stringify(boundRequest)});
 assert.equal(foreign.status,404);assert.ok(!(await foreign.text()).includes(item.summary));
 wrongGroup=true;const denied=await req('GET',evidencePath);assert.equal(denied.statusCode,404);assert.ok(!denied.body.includes(item.summary));wrongGroup=false;
 console.log(JSON.stringify({status:'A07_JOINT_BROWSER_TEST_ONLY_PASS',adr_subject:'a7a058a6d4b6cce97727af3553cc21d9d79d572b',geox_subject:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),retrieval_ref:boundRequest.retrieval_ref,knowledge_release_ref:boundRequest.knowledge_release_ref,basis_sha256:boundRequest.basis_sha256,journal_sha256:boundRequest.journal_sha256,knowledge_ref:item.knowledge_ref,rights_grant_ref:toWireRef(rights.ref),read_count:readCount,identity_mode:realManager?'REAL_KEYCLOAK_OIDC_ORIGINAL_FDW_GATEWAY_AND_ADAPTER':'TEST_ONLY_SESSION_AND_MANAGER_IDENTITY_PORT',service_identity_mode:realConfig?'REAL_ISOLATED_KEYCLOAK':'TEST_ONLY_PRIVATE_BINDING',action_authority:false,public_release:false}));
 }

// One customer-admin request through the GEOX route and real ADR loopback;
// shared durable state becomes the sole source for both live Manager Basis calls.
if(process.env.ADR_SOWING_PROJECTION_TEST_SOURCE){
 const path=resolve(process.env.ADR_SOWING_PROJECTION_TEST_SOURCE);
 const expected='9350ac8fad06cca71df691807bb7bb6e4740825f';
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:path,encoding:'utf8'}).trim(),expected);
 const {listenCustomerOriginalToBasisFixture,qualificationFixtureFields,qualificationFixtureSlot,qualificationFixtureVariety,qualificationFixtureOriginal}=await import(pathToFileURL(join(path,'acceptance/source-materialization/customer-original-to-basis.fixture.mjs')).href);
 const {openDurableCustomerSourceStateV1}=await import(pathToFileURL(join(path,'deploy/adr-pilot-host/customer-source-durable-state.mjs')).href);
 const statePath=join(dir,'customer-adr-private-state.json');
 let adminAllowed=true,revokeAtNativeEntry=false;
 const fixture=await listenCustomerOriginalToBasisFixture({
   openState:(bootstrapLedger:any,beforePublish:any)=>openDurableCustomerSourceStateV1({statePath,bootstrapLedger,beforePublish}),
   reopenState:(beforePublish:any)=>openDurableCustomerSourceStateV1({statePath,beforePublish}),
   hasCurrentAdmin:()=>adminAllowed
 });
 type FieldFixture={scope:{tenant_id:string,project_id:string,group_id:string,field_id:string};season_id:string;boundary_sha256:string;field_grant_ref:string};
 const source=new Map<string,FieldFixture>(qualificationFixtureFields.map((field:FieldFixture)=>[field.scope.field_id,field]));
 const retainedFields=new Set(source.keys()),fieldGrants=new Set(source.keys());
 let reservation:string|null=null,imitateProjectionRole=false;
 const a07Issuer='https://test-adr-multifield.invalid';
 const canonical={issuer:a07Issuer,id:'adr-multifield-test-tenant',version:'1'},member={...canonical,id:'adr-multifield-test-member'};
 const issued=new WeakMap<object,string>(), adminSubject='test-adr-customer-admin-subject',actorId='test-adr-multifield-manager', subject='test-adr-multifield-subject', mapping='multifield-fixture-v1';
 const testCredential='8'.repeat(64);
 const formal:FormalIdentityPortV1={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',
  async verify(token,target){assert.deepEqual(target,canonical);const identity=token==='adr-private-multifield-fixture'?subject:token==='adr-private-customer-admin-fixture'?adminSubject:null;if(!identity)throw Error('DENIED');const ctx={};issued.set(ctx,identity);return ctx;},
  authorize(ctx){assert.ok(issued.has(ctx as object));return {issuer:a07Issuer,subject:issued.get(ctx as object)!,canonical_tenant_ref:canonical,membership_ref:member,principal_kind:'HUMAN',membership_status:'ACTIVE',mapping_version:mapping,credential_ref:testCredential,valid_until:new Date(Date.now()+30_000).toISOString()};},
  authorizeResource(ctx){assert.ok(issued.has(ctx as object));},invalidate(ctx){issued.delete(ctx as object);}};
 const allowed=new Set<ManagerActionV1>(['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','CREATE_PLANNED_SEASON','READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS','CAPTURE_DECISION_BASIS','READ_DECISION_BASIS','READ_SOIL_DOCUMENT']);
 const land:ManagerPilotCompositionV1['resolveLandGrant']=async({assertion,field_id,action})=>{
  if(assertion.subject!==subject||assertion.mapping_version!==mapping)return null;
  if(action==='CREATE_FIELD'?field_id!==null||!reservation:!field_id||!fieldGrants.has(field_id)||!allowed.has(action))return null;
  const key=field_id??reservation!,v=source.get(key);if(!v)return null;
  const scope=v.scope,now=Date.now();
  return {status:'ACTIVE',issuer:a07Issuer,subject,canonical_tenant_ref:canonical,membership_ref:member,mapping_version:mapping,source_ref:{...canonical,id:v.field_grant_ref},actor_id:actorId,
    tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id,action,checked_at:new Date(now).toISOString(),valid_until:new Date(now+30_000).toISOString(),...(action==='CREATE_FIELD'?{create_target_field_id:key}:{})};
 };
 const isolated=Fastify({logger:false});
 const reader=createManagerReviewedSowingReaderV1({testOnly:true,
  assertFieldAuthority(a,id){if(!fieldGrants.has(id))throw new ManagerAuthorityErrorV1(403,'PRIVATE_FIELD_DENIED');auth.assertCurrent(a,id,a.action);},
  resolveVerified({authority:a,program}){
   const id=a.field_id!,field=source.get(id);
   if(!retainedFields.has(id)||!field||field.season_id!==program.payload.season_id)return null;
   let projection;
   try{projection=fixture.current(field);}catch(e:any){if(e?.code==='QUALIFIED_USE_NOT_ACTIVE')return null;throw e;}
   return {usage:'CUSTOMER_INTERNAL_TEST_ONLY_SOWING_REFERENCE',organization_id:'org-a',tenant_id:'tenant-a',actor_id:actorId,credential_ref:testCredential,field_grant_ref:field.field_grant_ref,boundary_sha256:field.boundary_sha256,projection};
  }});
 type PrivilegedOriginalReceipt={sourceRef:unknown;originalRef:unknown;originalHash:string;byteLength:number;mediaType:'text/plain';scientificUse:'NOT_GRANTED_BY_INTAKE'};
 let receipt:PrivilegedOriginalReceipt|undefined;
 const nativeOriginal=async(action:'upload'|'read',scopedGrant:{subject:string;organization_id:string;tenant_id:string},slotId:string,original_utf8:string|undefined,assertCurrent:()=>unknown)=>{
  assert.deepEqual([scopedGrant.subject,scopedGrant.organization_id,scopedGrant.tenant_id],[adminSubject,'org-a','tenant-a']);
  await assertCurrent();
  if(revokeAtNativeEntry)adminAllowed=false;
  const res=await fetch(fixture.origin+(action==='upload'?fixture.original:fixture.readback),{method:'POST',headers:{
   authorization:'Bearer '+fixture.uploadToken,'content-type':'application/json'
  },body:JSON.stringify(action==='upload'?{slotId,original_utf8}:{slotId})});
  const body=await res.json();
  if(!res.ok)throw Object.assign(Error(body.code),{code:body.code,status:res.status,statusCode:res.status});
  await assertCurrent();
  if(action==='upload')receipt=body;
  return body;
 };
 const auth=registerManagerPilotModuleV1(isolated,runtime,{identity:formal,issuer:a07Issuer,canonicalTenantRef:canonical,resolveLandGrant:land,r2DecisionWorkbench:'TEST_ONLY',customerAdrSources:{mode:'TEST_ONLY',resolveGrant:async({assertion,action})=>{
   if(!adminAllowed||assertion.subject!==adminSubject)return null;
   const now=Date.now();
   return {status:'ACTIVE',issuer:a07Issuer,subject:adminSubject,canonical_tenant_ref:canonical,membership_ref:member,mapping_version:mapping,
    source_ref:{...canonical,id:'fixture-customer-admin-grant'},organization_id:'org-a',tenant_id:'tenant-a',checked_at:new Date(now).toISOString(),valid_until:new Date(now+30_000).toISOString(),action};
  },uploadOriginal:({grant,slotId,original_utf8,assertCurrent})=>nativeOriginal('upload',grant,slotId,original_utf8,assertCurrent),
   readOriginal:({grant,slotId,assertCurrent})=>nativeOriginal('read',grant,slotId,undefined,assertCurrent)},r2BasisSources:{select:()=>null,readProductionScienceInputs:async(...args)=>{
  const result=await reader(...args);
  return imitateProjectionRole&&result?{...result,inputs:structuredClone(result.inputs)}:result;
 }}});
 const call=(method:'GET'|'POST',url:string,payload?:any,token='adr-private-multifield-fixture')=>isolated.inject({method,url,headers:{authorization:'Bearer '+token},...(payload?{payload}:{})});
 const facts=async()=>Number((await admin.query("SELECT count(*) AS n FROM public.facts WHERE record_json->'entity'->>'tenant_id'=$1",['tenant-a'])).rows[0].n);
 const outcomes:any[]=[];
 try{
  const adminRoute='/api/v1/manager/customer-adr-sources/originals/'+qualificationFixtureSlot;
  const adminToken='adr-private-customer-admin-fixture', payload={original_utf8:qualificationFixtureOriginal};
  const plans=new Map<string,{path:string;body:Record<string,any>}>();
  for(const [fieldId,field] of source){
   const path='/api/v1/manager/fields/'+fieldId, season_id=field.season_id;
   reservation=fieldId;
   const created=await call('POST','/api/v1/manager/fields',{name:'TEST_ONLY reviewed source '+fieldId,area_ha:20});
   assert.equal(created.statusCode,200,created.body);assert.equal(created.json().field_id,fieldId);assert.equal(created.json().field_access_grant_issued,false);
   reservation=null;
   const createdPlan=await call('POST',path+'/programs',{request_id:'plan-'+fieldId,name:'TEST_ONLY reviewed sowing '+fieldId,season_id,crop_code:'CORN',
    goal_profile:{yield_priority:'high',quality_priority:'medium',residue_priority:'low',water_saving_priority:'high',cost_priority:'medium'},
    create_planned_season:true,planned_season_period:{start_date:'2041-04-01',end_date:'2041-10-01'},
    targets:{yield_kg_per_ha:10000,seasonal_irrigation_mm:null,planned_area_ha:20,yield_target_basis:{product_type:'GRAIN_MAIZE',moisture_pct:null,semantics:'MANAGER_DECLARED_PRODUCTION_TARGET'}},
    constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null});
   assert.equal(createdPlan.statusCode,200,createdPlan.body);
   const plan=createdPlan.json().item,original=Buffer.from('synthetic cultivar label '+fieldId).toString('base64');
   const input=await call('POST',path+'/seasons/'+season_id+'/production-inputs',{request_id:'seed-'+fieldId,expected_fact_id:null,correction_reason:null,
    arable:null,water:null,seed:{crop_code:'CORN',variety_name:qualificationFixtureVariety,supplier:'TEST_ONLY supplier',lot_code:'synthetic-lot-'+fieldId,label_version:'v1',maturity_system:'FAO',maturity_value:'220',
     provenance:{source_kind:'RETAINED_ORIGINAL',source_ref:'TEST_ONLY label',source_date:'2026-01-01'},original:{name:'label.txt',media_type:'text/plain',base64:original}}});
   assert.equal(input.statusCode,200,input.body);
   const body={program_id:plan.payload.program_id,program_fact_id:plan.fact_id,request_id:'basis-'+fieldId,production_evidence:{seasonal_fact_id:input.json().item.fact_id,historical:[]}};
   plans.set(fieldId,{path,body});
  }
  await fixture.assertPreflight();
  const initial=fixture.counts(), beforeUpload=await facts();
  assert.equal((await call('POST',adminRoute,payload)).statusCode,403);
  adminAllowed=false;
  assert.equal((await call('POST',adminRoute,payload,adminToken)).statusCode,403);
  adminAllowed=true;
  revokeAtNativeEntry=true;
  assert.equal((await call('POST',adminRoute,payload,adminToken)).statusCode,403);
  assert.deepEqual(fixture.counts(),initial,'native transaction must independently reject a revoked upload');
  revokeAtNativeEntry=false;adminAllowed=true;
  fixture.injectFailedPublish();
  assert.equal((await call('POST',adminRoute,payload,adminToken)).statusCode,503);
  assert.deepEqual(fixture.counts(),initial);
  await fixture.restart();
  assert.equal((await fixture.read()).status,404);
  const {submitCustomerAdrOriginalThroughManagerBrowser}=await import('./manager_browser_recovery_v1.fixture.mjs');
  const uploaded=await submitCustomerAdrOriginalThroughManagerBrowser(isolated,{token:adminToken,slotId:qualificationFixtureSlot,originalUtf8:qualificationFixtureOriginal});
  assert.ok(receipt);
  assert.equal(uploaded.originalHash,receipt.originalHash);
  assert.equal(uploaded.scientificUse,'NOT_GRANTED_BY_INTAKE');
  assert.ok(!JSON.stringify(uploaded).includes('SourceArtifact')&&!JSON.stringify(uploaded).includes(qualificationFixtureOriginal));
  await fixture.restart();
  const readOriginal=await call('GET',adminRoute,undefined,adminToken);
  assert.equal(readOriginal.statusCode,200,readOriginal.body);
  assert.equal(readOriginal.json().originalHash,receipt.originalHash);
  await fixture.admitAndQualify(receipt);
  await fixture.restart();
  assert.equal(await facts(),beforeUpload,'customer original intake and scientific review must not write plans');
  for(const [fieldId,field] of source){
   const projection=await fixture.confirmActivation(field);
   const {path,body}=plans.get(fieldId)!;
   const capture=await call('POST',path+'/decision-bases',body);
   assert.equal(capture.statusCode,200,capture.body);
   const saved=capture.json().item,science=saved.basis.manager_production_science;
   const expectedPin=projection.reviewed_reference_pin;
   assert.deepEqual(science.selection.find((r:any)=>r.role==='sowing.reviewed_reference'),expectedPin);
   const retainedPin=science.selection.find((r:any)=>r.role===reviewedSowingProjectionRole);
   assert.ok(retainedPin?.sha256);assert.ok(!science.selection.some((r:any)=>r.role==='independent.source_bundle'));
   assert.equal(science.result.results.sowing.source.original_sha256,projection.reviewed_reference.original_sha256);
   assert.equal(science.result.results.sowing.source.reference_sha256,expectedPin.sha256);
   assert.equal(science.result.candidates.find((c:any)=>c.candidate_id==='SOWING_REFERENCE')?.details.seed_requirements.seeds,1640000);
   assert.equal(science.result.action_authority,false);
   const basisPath=path+'/decision-bases/'+saved.fact_id;
   const read=await call('GET',basisPath);assert.equal(read.statusCode,200,read.body);assert.deepEqual(read.json().item,saved);
   outcomes.push({fieldId,path,body,basisPath,saved,retainedPin:retainedPin.sha256,sourceHash:projection.reviewed_reference.original_sha256});
  }
  const [left,right]=outcomes;
  assert.notEqual(left.retainedPin,right.retainedPin);assert.equal(left.sourceHash,right.sourceHash);assert.equal(left.sourceHash,receipt.originalHash.slice(7));
  const before=await facts();
  assert.equal((await call('POST','/api/v1/manager/fields/field-c/decision-bases',left.body)).statusCode,403);
  assert.equal((await call('GET',left.basisPath,undefined,'different-tenant-credential')).statusCode,403);
  assert.equal((await call('GET',right.path+'/decision-bases/'+left.saved.fact_id)).statusCode,404);
  imitateProjectionRole=true;
  const forged=await call('POST',left.path+'/decision-bases',{...left.body,request_id:'deny-unissued-projection-role'});
  assert.equal(forged.statusCode,409,forged.body);
  assert.match(forged.body,/PRODUCTION_SCIENCE_SOURCE_IDENTITY_INVALID/);
  imitateProjectionRole=false;
  retainedFields.delete('field-a'); // independent science use removed while land remains
  assert.equal((await call('POST',left.path+'/decision-bases',{...left.body,request_id:'denied-after-source-revoke'})).statusCode,403);
  assert.equal((await call('GET',left.basisPath)).statusCode,403);
  assert.equal((await call('GET',right.basisPath)).statusCode,200);
  fieldGrants.delete('field-b');
  assert.equal((await call('GET',right.basisPath)).statusCode,403);
  fieldGrants.add('field-b');await fixture.revokeScientificUse();await fixture.restart();
  assert.equal((await call('POST',right.path+'/decision-bases',{...right.body,request_id:'denied-after-shared-revoke'})).statusCode,403);
  assert.equal(await facts(),before);
  assert.equal((await call('GET',right.basisPath)).statusCode,403);
  console.log('PASS TEST_ONLY_CUSTOMER_ADMIN_UPLOAD_AFTER_RESTART_TO_TWO_MANAGER_BASES_PG',{originals:1,durableRestarts:4,sameOriginal:true,distinctFieldPins:true,seedRequirements:[1640000,1640000],dataWritesAfterDenied:0});
 }finally{await isolated.close();await fixture.close();}
}
}finally{
 privateCredentials?.close();
 await realManager?.close();
 if(host)await new Promise<void>(ok=>host.close(()=>ok()));
 delete process.env.ADR_PILOT_BOOTSTRAP_PACKAGE_B64;delete process.env.ADR_PILOT_TOKEN_BINDINGS_JSON;
 await app.close();await runtime.end();await admin.end();await rm(dir,{recursive:true,force:true});
}

