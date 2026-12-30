// TEST_ONLY: actual disposable Keycloak + exact derived FDW gateway + native
// private PDF reviewer. No seeded gateway cookies/tokens or real customer data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawn,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chromium,expect} from '@playwright/test';
import {deriveGateway} from './gateway-derive.mjs';
import {createCustomerAdrReviewerIdentityV1} from './customer-adr-native-composition.mjs';
import {createCustomerAdrNativeRouteGuardV1,prepareCustomerAdrManagerEntry} from './customer-adr-local-admission.mjs';
import {customerWorkspaceProfile} from './contract.mjs';
const dir=process.env.GEOX_TEST_REVIEWER_FIXTURE;
const hash=x=>createHash('sha256').update(x).digest('hex');
const issuer='https://auth.fdw.localhost:18443/realms/fdw-local';
const endpoint=issuer+'/protocol/openid-connect';
const gateway='http://127.0.0.1:14173';
const path='/test-only/customer-sources/private-pdf/reviewer/';
const tenant={issuer,id:'isolated-tenant',version:'1'};
const org='test-dynamic-org',tenantId='test-dynamic-tenant';
const manager={type:'USER',principalId:'fixture-manager',organizationId:org,tenantId};
const reviewer={...manager,principalId:'fixture-reviewer'};
const foreign={...reviewer,principalId:'fixture-foreign',tenantId:'another-tenant'};
const subjects={'11111111-1111-4111-8111-111111111111':manager,'22222222-2222-4222-8222-222222222222':reviewer,'33333333-3333-4333-8333-333333333333':foreign};
const groups={'11111111-1111-4111-8111-111111111111':'/fixture-manager','22222222-2222-4222-8222-222222222222':'/fixture-reviewer','33333333-3333-4333-8333-333333333333':'/fixture-other'};
const membership=sub=>({issuer,id:'fixture-member-'+sub,version:'1'});
const scope=a=>JSON.stringify({principalId:a.principalId,type:a.type,organizationId:a.organizationId,tenantId:a.tenantId,programIds:[]});
const ops=['workbench','listOriginals','listCompilations','listCandidates','reviewCandidate'].map(x=>'customerSourcePdfReviewer:'+x);
test('real Keycloak login through original FDW gateway to native independent reviewer',{skip:!dir,timeout:180000},async t=>{
 assert.equal(process.env.GEOX_TEST_ONLY_NATIVE_REVIEWER,'1');
 assert(dir.startsWith('/tmp/tmp.'));
 const sec=JSON.parse(readFileSync(join(dir,'secrets.json'),'utf8'));
 const source=readFileSync(resolve(process.env.GEOX_TEST_FDW_GATEWAY_SOURCE),'utf8').replace(/\r\n/g,'\n');
 const expected=JSON.parse(readFileSync(new URL('./fdw-source-digests.json',import.meta.url)));
 assert.equal(hash(source.trimEnd()),expected.gateway);
 const native=resolve(process.env.GEOX_TEST_ADR_NATIVE_SOURCE);
 assert.equal(execFileSync('git',['-C',native,'rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim(),'f7bebfbcef9a3a3e1274441e5af3cec3b04ea2b7');
 assert.equal(execFileSync('git',['-C',native,'status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim(),'');
 const load=p=>import(pathToFileURL(join(native,p)).href);
 const {createDynamicPdfCustomerFixtureV1}=await load('acceptance/source-materialization/customer-private-pdf-dynamic-customer.fixture.mjs');
 const {openCustomerPrivatePdfRuntimeV1}=await load('deploy/adr-pilot-host/customer-private-pdf-runtime-v1.mjs');
 const {listenCustomerPrivatePdfReviewerV1}=await load('deploy/adr-pilot-host/customer-source-isolation.mjs');
 const original=readFileSync(process.env.GEOX_TEST_ACIAR_MAIZE_PDF);
 const managerSubject='11111111-1111-4111-8111-111111111111';
 const ownerPolicy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject:managerSubject,farm_name:'Isolated reviewer route',revision:1,status:'ACTIVE',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'],approval_ref:'isolated-land-grant',expires_at:new Date(Date.now()+3600000).toISOString()};
 const profile=customerWorkspaceProfile(ownerPolicy,managerSubject),field=profile.field_id;
 const fx=createDynamicPdfCustomerFixtureV1({original,real:true,actor:manager,reviewerActor:reviewer,fieldId:field});
 let runtime,host,proc,browser;
 t.after(async()=>{try{await browser?.close();}finally{if(proc&&proc.exitCode===null){proc.kill('SIGTERM');await new Promise(ok=>proc.once('exit',ok));}try{runtime?.close();}finally{fx.close();}}});
 const assertCurrent=async()=>{};
 const receipt=await fx.registrationPort.registerOriginal({actor:manager,sourceSelection:fx.sourceSelection,assertCurrent,readBytes:async()=>original});
 fx.grantPdfExtraction();await fx.draftPort.draftClaims({actor:manager,slotId:receipt.slotId,page:22,assertCurrent});
 fx.grantPdfReview();fx.state.close();
 const edge={mode:'TEST_ONLY',field_id:field,route_approval_ref:'isolated-live-reviewer-transport',valid_until:ownerPolicy.expires_at,slots:[],pdf_registration_sources:[{selectionId:fx.sourceSelection,display_name:fx.displayName}]};
 const ownerConfig={customerWorkspace:'TEST_ONLY',r2DecisionWorkbench:'TEST_ONLY',writeAdmitted:true,subject:managerSubject,ownerPolicy:'isolated-owner-policy',fdwKit:'isolated-fdw',r2CustomerAdrSourceGateway:edge};
 let liveOwner=structuredClone(ownerPolicy),liveConfig=structuredClone(ownerConfig);
 const readConfig=()=>liveConfig,readPolicy=()=>liveOwner;
 const guard=createCustomerAdrNativeRouteGuardV1({config:ownerConfig,profile,readConfig,readPolicy});
 const route=guard.route;
 runtime=openCustomerPrivatePdfRuntimeV1({testOnly:true,statePath:fx.statePath,route,clock:fx.clock,authority:{...fx.runtimeAuthority,
  assertRouteAdmission:guard.assertRouteAdmission,authenticateCustomer:()=>null,resolveSowingSelection:()=>null,resolvePhosphorusSelection:()=>null}});
 const deny=()=>assert.fail('no manager source calls in route check');
 const backend={mode:'TEST_ONLY',resolveGrant:()=>null,uploadOriginal:deny,readOriginal:deny,pdfRegistration:{preflight:deny,registerOriginal:deny,listOriginals:deny,draftClaims:deny}};
 const managerEntry=prepareCustomerAdrManagerEntry({config:ownerConfig,profile,readConfig,readPolicy,backend});
 assert.equal(managerEntry.routeAllowed('GET','/api/v1/manager/customer-adr-sources/pdf-registration-admission'),true);
 // This disposable realm implements the existing formal identity port for
 // the integration test. The production host still supplies its qualified
 // FDW formal adapter, no provider claims are trusted by the GEOX adapter.
 const verified=new WeakMap();let providerCalls=0,reviewerFixtureCredential=null;
 const identity={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',
  async verify(token,requestedTenant){
   assert.deepEqual(requestedTenant,tenant);
   const ir=await fetch(endpoint+'/token/introspect',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token,client_id:'fdw-site',client_secret:sec.client})});
   const r=await ir.json();providerCalls++;
   if(!ir.ok||!r.active||r.iss!==issuer||r.client_id!=='fdw-site'||!subjects[r.sub]){console.error('FIXTURE_TOKEN_CHECK',{http:ir.status,active:r.active===true,issuer:r.iss===issuer,client:r.client_id==='fdw-site',azp:r.azp==='fdw-site',knownSubject:!!subjects[r.sub]});throw Error('INVALID_FIXTURE_TOKEN');}
   const ur=await fetch(endpoint+'/userinfo',{headers:{authorization:'Bearer '+token}}),u=await ur.json();
   if(!ur.ok||u.sub!==r.sub||!Array.isArray(u.groups)||!u.groups.includes(groups[u.sub])){console.error('FIXTURE_MEMBERSHIP_CHECK',{http:ur.status,subject:u.sub===r.sub,groups:Array.isArray(u.groups),current:u.groups?.includes(groups[u.sub])});throw Error('INVALID_FIXTURE_MEMBERSHIP');}
   if(subjects[u.sub]===reviewer)reviewerFixtureCredential=token;
   const ctx={};verified.set(ctx,{issuer,subject:u.sub,principal_kind:'HUMAN',canonical_tenant_ref:tenant,membership_ref:membership(u.sub),
    membership_status:'ACTIVE',mapping_version:'fixture-v1',credential_ref:hash(token),valid_until:new Date(r.exp*1000).toISOString()});return ctx;
  },authorize(ctx){return verified.get(ctx);},invalidate(ctx){verified.delete(ctx);}};
 const ownerBinding=a=>({status:'ACTIVE',issuer:a.issuer,subject:a.subject,canonical_tenant_ref:a.canonical_tenant_ref,membership_ref:a.membership_ref,mapping_version:a.mapping_version,valid_until:a.valid_until,principal:subjects[a.subject]});
 let liveGrant=true;
 const resolveReviewerCredential=createCustomerAdrReviewerIdentityV1({identity,issuer,canonicalTenantRef:tenant,organizationId:org,tenantId,managerPrincipalId:manager.principalId,resolvePrincipal:a=>liveGrant?ownerBinding(a):null});
 const policies=new Map([[scope(manager),ops],[scope(reviewer),ops],[scope(foreign),ops]]);
 host=await listenCustomerPrivatePdfReviewerV1({runtime,managerPrincipal:manager,tokenOperationPolicies:policies,resolveReviewerCredential,clock:fx.clock});

 const trusted={mode:'TEST_ONLY',origin:'http://127.0.0.1:'+host.address().port,route_approval_ref:route.approvalRef};
 const derive=(review=trusted)=>deriveGateway(source,{},new URL('./contract.mjs',import.meta.url).href,true,false,field,null,false,edge,[],[],[],[],[],[],[],[],review);
 assert.throws(()=>derive({...trusted,origin:'http://example.test:8000'}),/REVIEWER_GATEWAY_BINDING_INVALID/);
 assert.throws(()=>derive({...trusted,route_approval_ref:'wrong'}),/REVIEWER_GATEWAY_BINDING_INVALID/);
 const derived=derive();
 assert(!derive(null).includes('reviewerEntry'));
 mkdirSync(join(dir,'.local'),{recursive:true});
 writeFileSync(join(dir,'.local/runtime-config.json'),JSON.stringify({expectedHead:'526138b81d35688b28c9184d665b6e972899a0c0',keycloakClientSecret:sec.client}),{mode:0o600});
 writeFileSync(join(dir,'reviewer-gateway.mjs'),derived,{mode:0o600});
 proc=spawn(process.execPath,[join(dir,'reviewer-gateway.mjs')],{env:process.env,stdio:['ignore','pipe','pipe']});
 await new Promise((ok,no)=>{proc.once('error',no);proc.once('exit',code=>no(Error('gateway exited '+code)));proc.stderr.on('data',b=>console.error(String(b)));proc.stdout.on('data',b=>{if(String(b).includes('FDW_LOCAL_OIDC_GATEWAY_LISTENING'))ok();});});
 assert.equal((await fetch(gateway+path+'workbench',{redirect:'manual'})).status,302);
 assert.equal((await fetch(gateway+path+'workbench?field=other',{redirect:'manual'})).status,404);
 browser=await chromium.launch({executablePath:process.env.GEOX_TEST_CHROMIUM,headless:true,args:['--no-sandbox','--host-resolver-rules=MAP auth.fdw.localhost 127.0.0.1']});
 const login=async user=>{
  const context=await browser.newContext();const page=await context.newPage();
  await page.goto(gateway+path+'workbench');
  await page.locator('#username').fill(user);await page.locator('#password').fill(sec[user]);
  await page.locator('#kc-login').click();try{await page.waitForURL(gateway+path+'workbench',{timeout:15000});}catch(e){console.error('FIXTURE_LOGIN_STATE',new URL(page.url()).origin+new URL(page.url()).pathname,(await page.locator('body').innerText()).slice(0,500));throw e;}return {context,page};
 };
 const m=await login('manager');await expect(m.page.locator('body')).toContainText('CUSTOMER_SOURCE_UNAUTHENTICATED');await m.context.close();
 const other=await login('foreign');await expect(other.page.locator('body')).toContainText('CUSTOMER_SOURCE_UNAUTHENTICATED');await other.context.close();
 const {context,page}=await login('reviewer');await expect(page.getByRole('heading',{name:'农技原件独立审核'})).toBeVisible();
 await expect(page.getByRole('region',{name:'有权审核的原件'})).toBeVisible();
 await page.getByRole('region',{name:'有权审核的原件'}).getByRole('button').first().click();
 await page.getByRole('region',{name:'候选版本'}).getByRole('button',{name:/版本 1/}).click();
 const cards=page.getByRole('region',{name:'独立审核候选'}).getByRole('article');
 await expect(cards).toHaveCount(2);await expect(cards.first().getByRole('heading',{name:'原件第 22 页'})).toBeVisible();
 for(const check of await cards.first().getByRole('checkbox').all())await check.check();
 await cards.first().getByRole('button',{name:'接受原文忠实性'}).click();
 await expect(cards.first().getByText('原文忠实性已接受；未取得科学应用资格',{exact:true})).toBeVisible();
 const list=()=>runtime.dynamicReadback.listOriginalsWithReviewStatus({actor:manager,sourceSelection:fx.sourceSelection,assertCurrent});
 assert.equal((await list())[0].reviewStatus.pending_count,1);
 // Session cookie only. No bearer in browser state; CSRF required even for
 // read-only POST and cross-origin cannot forward a request or arbitrary path.
 const req=async (p,body,headers={})=>context.request.post(gateway+p,{data:body,headers});
 const session=await (await context.request.get(gateway+'/api/session')).json();
 assert.equal(session.authenticated,true);assert(!Object.hasOwn(session,'token'));
 const h={'x-fdw-csrf':session.csrf,'idempotency-key':'isolated-exact-review-test','origin':gateway};
 assert.equal((await req(path+'originals',{})).status(),403);
 assert.equal((await req(path+'originals',{},{...h,origin:'http://evil.invalid'})).status(),403);
 assert.equal((await req(path+'originals?x=1',{},h)).status(),404);
 assert.equal((await req('/test-only/customer-sources/reviewed-sowing/activate',{},h)).status(),404);
 liveGrant=false;assert.equal((await req(path+'originals',{},h)).status(),401);liveGrant=true;
 // Removing or replacing the exact live owner route while the reviewer
 // remains logged in revokes both manager and native review paths.
 liveConfig.r2CustomerAdrSourceGateway=undefined;
 assert.equal(managerEntry.routeAllowed('GET','/api/v1/manager/customer-adr-sources/pdf-registration-admission'),false);
 const blocked=await req(path+'originals',{},h);assert.notEqual(blocked.status(),200);
 await assert.rejects(list(),/CUSTOMER_PDF_RUNTIME_ROUTE_NOT_CURRENT/);
 liveConfig=structuredClone(ownerConfig);liveOwner={...ownerPolicy,status:'REVOKED',field_grants:[]};
 assert.equal(managerEntry.routeAllowed('GET','/api/v1/manager/customer-adr-sources/pdf-registration-admission'),false);
 assert.notEqual((await req(path+'originals',{},h)).status(),200);
 liveOwner=structuredClone(ownerPolicy);
 assert.equal(managerEntry.routeAllowed('GET','/api/v1/manager/customer-adr-sources/pdf-registration-admission'),true);
 assert.equal((await req(path+'originals',{},h)).status(),200);

 // Revoke real Keycloak fixture membership while the browser session is
 // still authenticated. The trusted verifier must recheck userinfo.
 const adminResponse=await fetch('https://auth.fdw.localhost:18443/realms/master/protocol/openid-connect/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'password',client_id:'admin-cli',username:'integration-admin',password:sec.admin})});
 assert.equal(adminResponse.ok,true);
 const adminToken=(await adminResponse.json()).access_token,adminHeaders={authorization:'Bearer '+adminToken};
 const administrative='https://auth.fdw.localhost:18443/admin/realms/fdw-local';
 const actualGroups=await (await fetch(administrative+'/groups?search=fixture-reviewer',{headers:adminHeaders})).json();
 const actualGroup=actualGroups.find(x=>x.path==='/fixture-reviewer');assert(actualGroup?.id);
 const membershipPath=administrative+'/users/22222222-2222-4222-8222-222222222222/groups/'+actualGroup.id;
 assert.equal((await fetch(membershipPath,{method:'DELETE',headers:adminHeaders})).status,204);
 assert.equal((await req(path+'originals',{},h)).status(),401);
 assert.equal((await fetch(membershipPath,{method:'PUT',headers:adminHeaders})).status,204);
 assert.equal((await req(path+'originals',{},h)).status(),200);
 fx.revokePdfReview();const revoked=await req(path+'originals',{},h);if(revoked.status()===200)assert.deepEqual(await revoked.json(),[]);else assert([401,403,404].includes(revoked.status()));
 // Use real provider revocation from the reviewer browser logout control.
 const logoutResponse=page.waitForResponse(r=>r.url()===gateway+'/auth/logout'&&r.request().method()==='POST');
 await page.getByRole('button',{name:'退出审核'}).click();const logout=await logoutResponse;
 assert.equal(logout.status(),200);
 // The browser may immediately navigate to the provider's logout endpoint;
 // directly verify revocation with the disposable verifier's last accepted
 // test credential rather than racing the browser response body.
 assert(reviewerFixtureCredential);
 const revokeCheck=await fetch(endpoint+'/token/introspect',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token:reviewerFixtureCredential,client_id:'fdw-site',client_secret:sec.client})});
 assert.equal(revokeCheck.ok,true);assert.equal((await revokeCheck.json()).active,false);reviewerFixtureCredential=null;
 assert.equal((await req(path+'originals',{},h)).status(),401);
 assert(providerCalls>=10);console.log('PASS_EXACT_FDW_LIVE_KEYCLOAK_REVIEWER_NATIVE_PDF_SOURCE_REVOKE_CSRF_LOGOUT_TEST_ONLY');
});
