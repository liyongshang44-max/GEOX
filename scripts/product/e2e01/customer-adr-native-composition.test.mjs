import test from 'node:test';
import assert from 'node:assert/strict';
import {createCustomerAdrNativeCompositionV1 as compose} from './customer-adr-native-composition.mjs';
import {customerWorkspaceProfile} from './contract.mjs';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

const subject='90cfa68e-fda1-4eb9-82d1-2128595dba57';
const policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'Isolated native assembly',revision:1,status:'ACTIVE',create_status:'REVOKED',field_grants:[],approval_ref:'owner-land',expires_at:new Date(Date.now()+60000).toISOString()};
const profile=customerWorkspaceProfile(policy,subject),org=profile.organizationRef.id,field=profile.field_id;
const binding={mode:'TEST_ONLY',fieldId:field,approvalRef:'independent-route',validUntil:new Date(Date.now()+30000).toISOString(),structuredSlots:[],pdfSlots:[],sourceSelections:['approved-source']};
const scope={...profile.scope,field_id:field},a={...scope,actor_id:'test-manager',credential_ref:'fixture-credential',grant_source_ref:{id:'field-grant'},action:'CAPTURE_DECISION_BASIS'};
const p={fact_id:'plan-fact',payload:{...scope,season_id:'season'}},key={authority:a,program:p,mode:'CAPTURE',retainedProjectionSha256:null};
const metadata={organization_id:org,tenant_id:a.tenant_id,actor_id:a.actor_id,credential_ref:a.credential_ref,field_grant_ref:a.grant_source_ref.id,program_fact_id:p.fact_id};
function fixture(){
 let closed=0,projected=0;const session={},project={field_grant_ref:a.grant_source_ref.id,boundary_sha256:'b'.repeat(64)};
 const noop=()=>assert.fail('No raw data writes in admission probe');
 const runtime={mode:'TEST_ONLY',binding,close(){closed++},originalPort:{intakeOriginal:noop,readbackOriginal:noop},
 registrationPort:{preflight:noop,registerOriginal:noop},dynamicReadback:{listOriginals:noop,readOriginal:noop},draftPort:{draftClaims:noop},
 reviewerPort:{},projectSowing(token,request){assert.equal(token,session);assert.equal(request.scope.field_id,field);projected++;return project;},
 projectPhosphorus(token,request){assert.equal(token,session);assert.equal(request.program_fact_id,p.fact_id);projected++;return {...project,product_fact_id:'product',label_version:'v1'};}};
 return {runtime,session,counts:()=>({closed,projected})};
}
test('native assembly does not mint source permissions, inactive and unrelated selection cannot become proof',()=>{
 const f=fixture();
 assert.throws(()=>compose({runtime:f.runtime,organizationId:org,resolveGrant:()=>null}),/TRUSTED_NATIVE_RUNTIME_REQUIRED/);
 let selected={status:'NO_REVIEWED_SOURCE_SELECTED',...metadata},calls=0;
 const c=compose({runtime:f.runtime,organizationId:org,resolveGrant:()=>null,resolveReviewedSelection(){calls++;return selected;}});
 assert.equal(c.backend.resolveGrant(),null);assert.equal(c.resolveVerifiedReviewedSowing(key).status,'NO_REVIEWED_SOURCE_SELECTED');
 assert.equal(c.resolveVerifiedPhosphorusPdfLabel(key),null);
 assert.throws(()=>c.resolveVerifiedReviewedSowing({...key,mode:'REPLAY'}),/SELECTION_DENIED/);
 const unrelated={...scope,field_id:'another-field'};
 const before=calls;assert.equal(c.resolveVerifiedReviewedSowing({...key,authority:{...a,...unrelated},program:{...p,payload:{...p.payload,...unrelated}}}).status,'NO_REVIEWED_SOURCE_SELECTED');assert.equal(calls,before);
 selected=null;assert.throws(()=>c.resolveVerifiedReviewedSowing(key),/SELECTION_DENIED/);
 selected={status:'ACTIVE',...metadata,session:f.session,boundary_sha256:'b'.repeat(64)};
 assert.equal(c.resolveVerifiedReviewedSowing(key).projection.field_grant_ref,a.grant_source_ref.id);
 assert.equal(c.resolveVerifiedPhosphorusPdfLabel(key).product_fact_id,'product');
 selected={...selected,organization_id:'other-org'};assert.throws(()=>c.resolveVerifiedReviewedSowing(key),/SELECTION_DENIED/);
 c.close();c.close();assert.deepEqual(f.counts(),{closed:1,projected:2});
 assert.throws(()=>c.resolveVerifiedReviewedSowing(key),/SELECTION_DENIED/);
});

test('actual local manager accepts only same route/organization and closes native state on failed startup',async()=>{
 const {startManagerLocal}=await import('./manager-local.mjs');
 const dir=await mkdtemp(join(tmpdir(),'native-manager-launch-')),file=join(dir,'config.json'),ownerPolicy=join(dir,'policy.json'),old=process.env.GEOX_E2E01_CONFIG;
 const cfg={r2DecisionWorkbench:'TEST_ONLY',customerWorkspace:'TEST_ONLY',writeAdmitted:true,subject,fdwKit:join(dir,'no-live-fdw'),ownerPolicy,
 r2CustomerAdrSourceGateway:{mode:'TEST_ONLY',field_id:field,route_approval_ref:binding.approvalRef,valid_until:binding.validUntil,slots:[],pdf_registration_sources:[{selectionId:'approved-source',display_name:'Isolated source'}]}};
 process.env.GEOX_E2E01_CONFIG=file;
 try{
  await writeFile(ownerPolicy,JSON.stringify(policy));
  for(const {configuration,wrongOrg,expected} of [
    {configuration:{...cfg,r2CustomerAdrSourceGateway:undefined},expected:/NATIVE_ROUTE_BINDING_MISMATCH/},
    {configuration:{...cfg,r2CustomerAdrSourceGateway:{...cfg.r2CustomerAdrSourceGateway,route_approval_ref:'different-route'}},expected:/NATIVE_ROUTE_BINDING_MISMATCH/},
    {configuration:cfg,wrongOrg:true,expected:/NATIVE_ROUTE_BINDING_MISMATCH/},
    {configuration:cfg,expected:e=>e.code==='ENOENT'&&e.path.endsWith('/.local/runtime-config.json')}
  ]){
   const f=fixture(),c=compose({runtime:f.runtime,organizationId:wrongOrg?'wrong-org':org,resolveGrant:()=>null,resolveReviewedSelection:()=>null});
   await writeFile(file,JSON.stringify(configuration));
   await assert.rejects(startManagerLocal({customerAdrNativeComposition:c}),expected);
   assert.equal(f.counts().closed,1);assert.equal(f.counts().projected,0);
  }
 }finally{if(old===undefined)delete process.env.GEOX_E2E01_CONFIG;else process.env.GEOX_E2E01_CONFIG=old;await rm(dir,{recursive:true,force:true});}
});

// Optional exact ADR native checkout; local test fixtures, no live customer data.
const native=process.env.GEOX_TEST_ADR_NATIVE_COMPOSITION_SOURCE;
test('native durable state reopens K04 science through the actual GEOX adapter; origin revocation denies', {skip:!native}, async()=>{
 const {execFileSync}=await import('node:child_process'),{pathToFileURL}=await import('node:url');
 // Remote c680e60079bbc5d47f8399e2ac1b1849fd2e821e and the independently
 // tested local commit have exactly this immutable source tree.
 assert.equal(execFileSync('git',['rev-parse','HEAD^{tree}'],{cwd:native,encoding:'utf8'}).trim(),'26c67f1e90de263e2ef6bce465d8efe85f12d937');
 assert.equal(execFileSync('git',['status','--porcelain','--untracked-files=no'],{cwd:native,encoding:'utf8'}).trim(),'');
 const load=path=>import(pathToFileURL(join(native,path)).href);
 const {createReviewedPdfSowingProjectionFixtureV2:make}=await load('acceptance/source-materialization/reviewed-pdf-sowing-field-projection-v2.fixture.mjs');
 const {openCustomerPrivatePdfRuntimeV1:open}=await load('deploy/adr-pilot-host/customer-private-pdf-runtime-v1.mjs');
 const {createManagerReviewedSowingReaderV1}=await import('../../../apps/server/src/domain/decision/manager_reviewed_sowing_reader_v1.ts');
 const targetField='field_customer_'+'c'.repeat(32),targetAuthority={...a,field_id:targetField},targetProgram={...p,payload:{...p.payload,field_id:targetField}};
 const fxm=await make(undefined,{scope:{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:targetField},seasonId:p.payload.season_id,
  actor:{type:'USER',principalId:a.actor_id,organizationId:org,tenantId:a.tenant_id},fieldGrantRef:a.grant_source_ref.id,boundarySha256:'b'.repeat(64),automatic:true});
 let c;
 try{
  const qualified=await fxm.publishAutomaticTestChains();fxm.grantRights();const {fx,saved,manager}=fxm;fx.state.close();
  const session={},selection={...saved,fields:qualified};
  const runtime=open({testOnly:true,statePath:fx.statePath,clock:fx.clock,
   route:{mode:'TEST_ONLY',fieldId:targetField,approvalRef:'fixture-native-route',validUntil:fx.until,pdfSlots:[],sourceSelections:[fx.sourceSelection]},
   authority:{...fx.runtimeAuthority,assertRouteAdmission:()=>true,authenticateCustomer:s=>s===session?manager:null,
    resolveSowingSelection:()=>selection,resolvePhosphorusSelection:()=>null}});
  c=compose({runtime,organizationId:org,resolveGrant:()=>null,resolveReviewedSelection:()=>({...metadata,status:'ACTIVE',session,boundary_sha256:'b'.repeat(64)})});
  const reader=createManagerReviewedSowingReaderV1({testOnly:true,assertFieldAuthority(){},resolveVerified:c.resolveVerifiedReviewedSowing});
  const program={...targetProgram,payload:{...targetProgram.payload,crop_code:'CORN',targets:{yield_target_basis:{product_type:'GRAIN_MAIZE'}}}};
  const evidence={scope:{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:targetField},season_id:p.payload.season_id,program_fact_id:p.fact_id,crop_code:'CORN',product_type:'GRAIN_MAIZE',decision_cutoff:new Date(fx.clock()).toISOString()};
  const result=await reader(targetAuthority,program,evidence,null,'CAPTURE');assert.deepEqual(result.inputs.sowing.reviewed_reference.density.range,[80000,84000]);assert.deepEqual(result.inputs.sowing.reviewed_reference.depth_cm,[3,5]);
  assert.deepEqual((await reader(targetAuthority,program,evidence,null,'REPLAY',result.selection)).selection,result.selection);
  fx.revokeSourceProof();await assert.rejects(reader(targetAuthority,program,evidence,null,'CURRENT'),/DYNAMIC_ORIGIN_NOT_CURRENT/);
 }finally{c?.close();fxm.fx.close();}
});

test('reviewer identity revalidates formal credential and exact independent host mapping; no manager grant or token bypass',async()=>{
 const {createCustomerAdrReviewerIdentityV1:create}=await import('./customer-adr-native-composition.mjs');
 const issuer='urn:isolated:verified-identity',tenant={issuer,id:'tenant',version:'1'},member={issuer,id:'review-member',version:'1'};
 const now=Date.now();
 const assertion={issuer,subject:'reviewer-subject',principal_kind:'HUMAN',canonical_tenant_ref:tenant,membership_ref:member,membership_status:'ACTIVE',mapping_version:'v1',credential_ref:'a'.repeat(64),valid_until:new Date(now+30_000).toISOString()};
 const principal={type:'USER',principalId:'reviewer',organizationId:'org',tenantId:'tenant'};
 const mapping={status:'ACTIVE',issuer,subject:assertion.subject,canonical_tenant_ref:tenant,membership_ref:member,mapping_version:'v1',valid_until:assertion.valid_until,principal};
 let activeAssertion=assertion,activeMapping=mapping,verified=0,invalidated=0;
 const identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token,scope){verified++;assert.deepEqual(scope,tenant);assert.equal(token,'verified-fixture-token');return{};},authorize(){return activeAssertion;},invalidate(){invalidated++;}};
 const options={identity,issuer,canonicalTenantRef:tenant,organizationId:'org',tenantId:'tenant',managerPrincipalId:'manager',resolvePrincipal:()=>activeMapping,clock:()=>now};
 assert.throws(()=>create({...options,identity:{}}),/TRUSTED_IDENTITY_REQUIRED/);
 const resolve=create(options);assert.deepEqual(await resolve('verified-fixture-token'),principal);
 activeMapping={...mapping,principal:{...principal,principalId:'manager'}};assert.equal(await resolve('verified-fixture-token'),null);
 activeMapping={...mapping,principal:{...principal,tenantId:'other'}};assert.equal(await resolve('verified-fixture-token'),null);
 activeMapping={...mapping,membership_ref:{...member,version:'2'}};assert.equal(await resolve('verified-fixture-token'),null);
 activeMapping={...mapping,valid_until:new Date(now).toISOString()};assert.equal(await resolve('verified-fixture-token'),null);
 activeMapping=mapping;activeAssertion={...assertion,membership_status:'REVOKED'};assert.equal(await resolve('verified-fixture-token'),null);
 activeAssertion=assertion;assert.equal(await resolve('unverified'),null);assert.equal(verified,7);assert.equal(invalidated,6);
});
