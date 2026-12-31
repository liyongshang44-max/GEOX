import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {customerWorkspaceProfile} from './contract.mjs';
import {startCustomerAdrNativeHostV1} from './customer-adr-native-host.mjs';
const subject='90cfa68e-fda1-4eb9-82d1-2128595dba57';
const policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'Isolated lifecycle',revision:1,status:'ACTIVE',create_status:'REVOKED',field_grants:[],approval_ref:'owner-land',expires_at:new Date(Date.now()+300000).toISOString()};
const profile=customerWorkspaceProfile(policy,subject);
const managerPrincipal={type:'USER',principalId:'fixture-manager',organizationId:profile.organizationRef.id,tenantId:profile.scope.tenant_id};
function fixture(){
 let config={customerWorkspace:'TEST_ONLY',r2DecisionWorkbench:'TEST_ONLY',writeAdmitted:true,subject,ownerPolicy:'owner-policy',fdwKit:'existing-fdw',
  r2CustomerAdrSourceGateway:{mode:'TEST_ONLY',field_id:profile.field_id,route_approval_ref:'isolated-route',valid_until:policy.expires_at,slots:[],pdf_registration_sources:[{selectionId:'approved-source',display_name:'Isolated source'}]}};
 let server,pendingClose;const log=[];let counts={runtime:0,manager:0,gateway:0};
 const noop=()=>assert.fail('No source/role/data operation allowed in lifecycle test');
 const handle=name=>{let resolve,stopped=false;const closed=new Promise(r=>resolve=r);return {closed,async stop(){if(!stopped){stopped=true;counts[name]++;log.push(name+'-stop');resolve();}}};};
 const opts={testOnly:true,config,profile,readConfig:()=>config,readPolicy:()=>policy,statePath:'/tmp/existing-private-state',nativeAuthority:{},
  openRuntime({route,authority}){assert(authority.assertRouteAdmission(route));log.push('runtime-start');return {mode:'TEST_ONLY',binding:route,close(){counts.runtime++;log.push('runtime-stop');if(server?.listening)server.close();},
    originalPort:{intakeOriginal:noop,readbackOriginal:noop},registrationPort:{preflight:noop,registerOriginal:noop},dynamicReadback:{listOriginals:noop,readOriginal:noop},draftPort:{draftClaims:noop},reviewerPort:{},projectSowing:noop,projectPhosphorus:noop};},
  async listenReviewer({resolveReviewerCredential}){assert.equal(await resolveReviewerCredential('not-authorized'),null);server=createServer((q,r)=>r.end('isolated'));await new Promise(ok=>server.listen(0,'127.0.0.1',ok));log.push('reviewer-start');return server;},
  managerPrincipal,reviewerIdentity:{issuer:profile.tenantRef.issuer,canonicalTenantRef:profile.tenantRef,organizationId:managerPrincipal.organizationId,tenantId:managerPrincipal.tenantId,managerPrincipalId:managerPrincipal.principalId,
    identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',verify:()=>{throw Error('not signed in');},authorize:()=>null,invalidate(){}},resolvePrincipal:()=>null},
  tokenOperationPolicies:new Map(),resolveGrant:()=>null,resolveReviewedSelection:()=>null,
  async prepareGateway(edge){config={...config,r2CustomerAdrReviewerGateway:edge};log.push('gateway-prepared');return 'verified-copy';},
  async startManager({customerAdrNativeComposition}){assert.equal(customerAdrNativeComposition.mode,'TEST_ONLY');assert.equal(await customerAdrNativeComposition.backend.resolveGrant(),null);log.push('manager-start');return handle('manager');},
  async startGateway({prepared,reviewerGateway}){assert.equal(prepared,'verified-copy');assert.equal(reviewerGateway.origin,'http://127.0.0.1:'+server.address().port);log.push('gateway-start');return handle('gateway');}};
 return {opts,log,counts,closeReviewer:()=>server?.close(),replaceConfig:fn=>config=fn(config)};
}
test('owned real loopback reviewer selects exact gateway; listener closure stops only owned gateway, manager and checkpoint',async()=>{
 const f=fixture();const host=await startCustomerAdrNativeHostV1(f.opts);
 assert.deepEqual(f.log,['runtime-start','reviewer-start','gateway-prepared','manager-start','gateway-start']);
 assert.equal((await fetch(host.reviewerGateway.origin)).status,200);
 f.closeReviewer();
 const closed=await host.closed;assert.equal(closed.reason,'REVIEWER_CLOSED');assert.deepEqual(closed.cleanupErrors,[]);
 assert.deepEqual(f.counts,{runtime:1,manager:1,gateway:1});
 await host.stop();assert.deepEqual(f.counts,{runtime:1,manager:1,gateway:1});
});
test('startup fails closed when live route was removed before gateway start',async()=>{
 const f=fixture();const prepare=f.opts.prepareGateway;
 f.opts.prepareGateway=async edge=>{await prepare(edge);f.replaceConfig(c=>({...c,r2CustomerAdrSourceGateway:undefined}));return 'never-start';};
 await assert.rejects(startCustomerAdrNativeHostV1(f.opts),/HOST_ROUTE_NOT_CURRENT/);
 assert.deepEqual(f.counts,{runtime:1,manager:0,gateway:0});
 assert(!f.log.includes('manager-start'));
});
test('manager launch failure closes reviewer and runtime without starting gateway',async()=>{
 const f=fixture();f.opts.startManager=async()=>{throw Error('MANAGER_START_FAILED');};
 await assert.rejects(startCustomerAdrNativeHostV1(f.opts),/MANAGER_START_FAILED/);
 assert.deepEqual(f.counts,{runtime:1,manager:0,gateway:0});
});
test('gateway startup failure stops the newly started manager and native runtime',async()=>{
 const f=fixture();f.opts.startGateway=async()=>{throw Error('GATEWAY_START_FAILED');};
 await assert.rejects(startCustomerAdrNativeHostV1(f.opts),/GATEWAY_START_FAILED/);
 assert.deepEqual(f.counts,{runtime:1,manager:1,gateway:0});
});
test('no startup without independently matching principal scope',async()=>{
 const f=fixture();f.opts.reviewerIdentity={...f.opts.reviewerIdentity,managerPrincipalId:'other'};
 await assert.rejects(startCustomerAdrNativeHostV1(f.opts),/TRUSTED_SCOPE_REQUIRED/);
 assert.deepEqual(f.log,[]);
});
test('a reviewer close during asynchronous gateway startup also stops the late gateway process',async()=>{
 const f=fixture(),start=f.opts.startGateway;
 f.opts.startGateway=async options=>{
  const gateway=await start(options);
  f.closeReviewer();
  await new Promise(r=>setTimeout(r,30));
  return gateway;
 };
 await assert.rejects(startCustomerAdrNativeHostV1(f.opts),/HOST_ROUTE_NOT_CURRENT/);
 assert.deepEqual(f.counts,{runtime:1,manager:1,gateway:1});
});
// Native custody fixture and a real child process exercise the ownership
// lifecycle (not customer data, not an actual Keycloak deployment).
test('native private runtime closes its real reviewer listener and owned gateway child together', {skip:!process.env.GEOX_TEST_ADR_NATIVE_HOST_SOURCE},async()=>{
 const {readFileSync}=await import('node:fs'),{join}=await import('node:path'),{pathToFileURL}=await import('node:url'),{spawn,execFileSync}=await import('node:child_process');
 const native=process.env.GEOX_TEST_ADR_NATIVE_HOST_SOURCE;
 assert.equal(execFileSync('git',['-C',native,'rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim(),'f7bebfbcef9a3a3e1274441e5af3cec3b04ea2b7');
 const load=p=>import(pathToFileURL(join(native,p)).href);
 const {createDynamicPdfCustomerFixtureV1,makeSowingPreviewPdf}=await load('acceptance/source-materialization/customer-private-pdf-dynamic-customer.fixture.mjs');
 const {openCustomerPrivatePdfRuntimeV1}=await load('deploy/adr-pilot-host/customer-private-pdf-runtime-v1.mjs');
 const {listenCustomerPrivatePdfReviewerV1}=await load('deploy/adr-pilot-host/customer-source-isolation.mjs');
 const f=fixture(),initial=f.opts.config;
 const fx=createDynamicPdfCustomerFixtureV1({original:makeSowingPreviewPdf(),actor:managerPrincipal,reviewerActor:{...managerPrincipal,principalId:'isolated-independent-reviewer'},fieldId:profile.field_id});
 let host,runtime,child,childClosed;
 const before=readFileSync(fx.statePath);
 try{
  fx.state.close();
  const admitted={...initial,r2CustomerAdrSourceGateway:{...initial.r2CustomerAdrSourceGateway,pdf_registration_sources:[{selectionId:fx.sourceSelection,display_name:fx.displayName}]}};
  f.replaceConfig(()=>admitted);f.opts.config=admitted;
  const prepare=f.opts.prepareGateway;
  f.opts.prepareGateway=async edge=>{await prepare(edge);return 'isolated-gateway-child';};
  f.opts.statePath=fx.statePath;
  f.opts.nativeAuthority={...fx.runtimeAuthority,authenticateCustomer:()=>null,resolveSowingSelection:()=>null,resolvePhosphorusSelection:()=>null};
  f.opts.openRuntime=o=>runtime=openCustomerPrivatePdfRuntimeV1(o);
  f.opts.listenReviewer=listenCustomerPrivatePdfReviewerV1;
  f.opts.startGateway=async ({prepared})=>{
   assert.equal(prepared,'isolated-gateway-child');
   child=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});
   childClosed=new Promise(resolve=>child.once('exit',resolve));
   await new Promise((ok,no)=>{child.once('spawn',ok);child.once('error',no);});
   return {closed:childClosed,async stop(){if(child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');await childClosed;}};
  };
  host=await startCustomerAdrNativeHostV1(f.opts);
  assert.equal((await fetch(host.reviewerGateway.origin+'/test-only/customer-sources/private-pdf/reviewer/workbench')).status,401);
  runtime.close(); // actual native owner closes listener
  const outcome=await host.closed;assert.equal(outcome.reason,'REVIEWER_CLOSED');assert.deepEqual(outcome.cleanupErrors,[]);
  assert.notEqual(child.signalCode,null);
  assert.deepEqual(readFileSync(fx.statePath),before);
  fx.reopen();assert.deepEqual(readFileSync(fx.statePath),before);
 }finally{await host?.stop();if(child&&child.exitCode===null&&child.signalCode===null){child.kill('SIGTERM');await childClosed;}fx.close();}
});
test('the new shared route guard never overrides a separately supplied native refusal',async()=>{
 const f=fixture();
 f.opts.nativeAuthority={assertRouteAdmission:()=>false};
 f.opts.openRuntime=({route,authority})=>{assert.equal(authority.assertRouteAdmission(route),false);throw Error('NATIVE_REFUSAL');};
 await assert.rejects(startCustomerAdrNativeHostV1(f.opts),/NATIVE_REFUSAL/);
 assert.deepEqual(f.log,[]);
});
test('a removed live reviewer transport binding immediately denies its old credential',async()=>{
 const f=fixture();
 let verify;
 const listen=f.opts.listenReviewer;
 f.opts.listenReviewer=async opts=>{verify=opts.resolveReviewerCredential;return listen(opts);};
 const member={issuer:profile.tenantRef.issuer,id:'isolated-reviewer-member',version:'1'};
 const reviewer={...managerPrincipal,principalId:'independent-reviewer'};
 const assertion={issuer:profile.tenantRef.issuer,subject:'reviewer-subject',principal_kind:'HUMAN',canonical_tenant_ref:profile.tenantRef,membership_ref:member,membership_status:'ACTIVE',mapping_version:'reviewer-v1',credential_ref:'a'.repeat(64),valid_until:policy.expires_at};
 f.opts.reviewerIdentity={...f.opts.reviewerIdentity,identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',verify:()=>({}),authorize:()=>assertion,invalidate(){}},resolvePrincipal:()=>({status:'ACTIVE',issuer:assertion.issuer,subject:assertion.subject,canonical_tenant_ref:assertion.canonical_tenant_ref,membership_ref:member,mapping_version:assertion.mapping_version,valid_until:assertion.valid_until,principal:reviewer})};
 const host=await startCustomerAdrNativeHostV1(f.opts);
 try{
  assert.deepEqual(await verify('isolated-token'),reviewer);
  f.replaceConfig(c=>({...c,r2CustomerAdrReviewerGateway:undefined}));
  assert.equal(await verify('isolated-token'),null);
  assert.equal(f.counts.manager,0);
 }finally{await host.stop();}
});

// These are independently supplied test ports, not actual provider authority.
test('shared host forwards only the explicitly trusted optional read ports without invoking them',async()=>{
 const f=fixture();
 const denied=()=>assert.fail('Host must never read or grant a source during composition');
 const irrigation={testOnly:true,select:denied,readInputs:denied,retained:denied}, deere={mode:'TEST_ONLY',read:denied},registered={mode:'TEST_ONLY',read:denied}, execution={resolveDisplay:denied,resolveExecutionCase:denied};
 f.replaceConfig(c=>({...c,r2ExecutionEvidence:'TEST_ONLY'}));f.opts.config=f.opts.readConfig();
 Object.assign(f.opts,{admittedIrrigation:irrigation,deereEquipmentDirectory:deere,registeredDeviceDiscovery:registered,executionEvidenceReader:execution,arbitraryWriter:denied});
 const start=f.opts.startManager;f.opts.startManager=async options=>{
  assert.deepEqual(Object.keys(options).sort(),['admittedIrrigation','customerAdrNativeComposition','deereEquipmentDirectory','executionEvidenceReader','registeredDeviceDiscovery']);
  assert.equal(options.registeredDeviceDiscovery,registered);assert.equal(options.admittedIrrigation,irrigation);assert.equal(options.deereEquipmentDirectory,deere);assert.equal(options.executionEvidenceReader,execution);
  return start(options);
 };
 const host=await startCustomerAdrNativeHostV1(f.opts);await host.stop();
 assert.deepEqual(f.counts,{runtime:1,manager:1,gateway:1});
});
test('absent readers remain absent; config alone or malformed reader cannot enable a source',async()=>{
 const f=fixture(),start=f.opts.startManager;f.opts.startManager=async options=>{assert.deepEqual(Object.keys(options),['customerAdrNativeComposition']);return start(options);};
 const host=await startCustomerAdrNativeHostV1(f.opts);await host.stop();
 for(const [extra,configChange,code] of [
  [{admittedIrrigation:{testOnly:true,select:()=>null}},null,/HOST_IRRIGATION_READER_REQUIRED/],
  [{deereEquipmentDirectory:{mode:'PRODUCTION',read:()=>null}},null,/HOST_DEERE_READER_REQUIRED/],
  [{registeredDeviceDiscovery:{mode:'PRODUCTION',read:()=>null}},null,/HOST_REGISTERED_DEVICE_DISCOVERY_READER_REQUIRED/],
  [{executionEvidenceReader:{resolveDisplay:()=>null,resolveExecutionCase:()=>null}},null,/HOST_EXECUTION_READER_REQUIRED/],
  [{},c=>({...c,r2ExecutionEvidence:'TEST_ONLY'}),/HOST_EXECUTION_READER_REQUIRED/],
 ]){const x=fixture();if(configChange){x.replaceConfig(configChange);x.opts.config=x.opts.readConfig();}Object.assign(x.opts,extra);await assert.rejects(startCustomerAdrNativeHostV1(x.opts),code);assert.deepEqual(x.log,[]);}
});
test('live execution marker removed during gateway preparation rejects optional reader and closes owned runtime',async()=>{
 const f=fixture();f.replaceConfig(c=>({...c,r2ExecutionEvidence:'TEST_ONLY'}));f.opts.config=f.opts.readConfig();
 f.opts.executionEvidenceReader={resolveDisplay:()=>null,resolveExecutionCase:()=>null};const prepare=f.opts.prepareGateway;
 f.opts.prepareGateway=async edge=>{const v=await prepare(edge);f.replaceConfig(c=>({...c,r2ExecutionEvidence:undefined}));return v;};
 await assert.rejects(startCustomerAdrNativeHostV1(f.opts),/HOST_EXECUTION_READER_REQUIRED/);
 assert.deepEqual(f.counts,{runtime:1,manager:0,gateway:0});
});

test('native launcher builds all optional trusted readers through the fixed composition, without provider reads',async()=>{
 const f=fixture();const deny=()=>assert.fail('No source read during native startup');
 f.replaceConfig(c=>({...c,r2ExecutionEvidence:'TEST_ONLY',r2DeereEquipmentDirectory:{mode:'TEST_ONLY',retained_directory:'/isolated/no-files-opened'}}));f.opts.config=f.opts.readConfig();
 f.opts.sourceBindings={irrigation:{readAdmissions:deny,readContext:deny,assertAuthority:deny,assertCurrentAdmission:deny},
  deere:{resolveCurrentAuthority:deny},execution:{resolveDisplay:deny,resolveExecutionCase:deny}};
 const start=f.opts.startManager;f.opts.startManager=async options=>{
  assert.deepEqual(Object.keys(options).sort(),['admittedIrrigation','customerAdrNativeComposition','deereEquipmentDirectory','executionEvidenceReader']);
  assert.equal(options.admittedIrrigation.testOnly,true);assert.equal(typeof options.admittedIrrigation.readInputs,'function');
  assert.equal(options.deereEquipmentDirectory.mode,'TEST_ONLY');assert.equal(typeof options.deereEquipmentDirectory.read,'function');
  assert.equal(typeof options.executionEvidenceReader.resolveExecutionCase,'function');return start(options);
 };
 const host=await startCustomerAdrNativeHostV1(f.opts);await host.stop();assert.deepEqual(f.counts,{runtime:1,manager:1,gateway:1});
});
test('native launch static composition defaults off and refuses custody config without independent reader',async()=>{
 const f=fixture();f.opts.sourceBindings={};const start=f.opts.startManager;
 f.opts.startManager=async opts=>{assert.deepEqual(Object.keys(opts),['customerAdrNativeComposition']);return start(opts);};
 const h=await startCustomerAdrNativeHostV1(f.opts);await h.stop();
 const missing=fixture();missing.replaceConfig(c=>({...c,r2DeereEquipmentDirectory:{mode:'TEST_ONLY',retained_directory:'/isolated/no-source'}}));missing.opts.config=missing.opts.readConfig();
 await assert.rejects(startCustomerAdrNativeHostV1(missing.opts),/CUSTOMER_NATIVE_DEERE_SOURCE_REQUIRED/);assert.deepEqual(missing.log,[]);
 const ambiguous=fixture();ambiguous.opts.sourceBindings={};ambiguous.opts.deereEquipmentDirectory={mode:'TEST_ONLY',read:()=>null};
 await assert.rejects(startCustomerAdrNativeHostV1(ambiguous.opts),/OPTIONAL_SOURCE_AMBIGUOUS/);assert.deepEqual(ambiguous.log,[]);
});

test('independently admitted review source is forwarded only by the trusted host, not created from PDF config',async()=>{
 const f=fixture();let seen=false;
 const source={mode:'TEST_ONLY',readRunAdmission:()=>assert.fail('No provider during host startup')};
 f.opts.customerAdrReviewSource=source;
 const start=f.opts.startManager;f.opts.startManager=async opts=>{
  assert.equal(opts.customerAdrReviewSource,source);seen=true;return start(opts);
 };
 const host=await startCustomerAdrNativeHostV1(f.opts);await host.stop();assert.equal(seen,true);
});

test('trusted retained thermal reader is forwarded to customer manager, absent reader never inferred',async()=>{
 const f=fixture(),start=f.opts.startManager;
 const deny=()=>assert.fail('Native host must not read historical source at startup');
 const reader={mode:'TEST_ONLY',read:deny,assertCurrent:deny};
 f.opts.seasonThermalHistory=reader;
 f.opts.startManager=async options=>{assert.equal(options.seasonThermalHistory,reader);return start(options);};
 const host=await startCustomerAdrNativeHostV1(f.opts);await host.stop();
 const bad=fixture();bad.opts.seasonThermalHistory={mode:'TEST_ONLY',read:deny};
 await assert.rejects(startCustomerAdrNativeHostV1(bad.opts),/HOST_THERMAL_HISTORY_READER_REQUIRED/);assert.deepEqual(bad.log,[]);
 const absent=fixture(),startAbsent=absent.opts.startManager;
 absent.opts.startManager=async options=>{assert.equal(Object.hasOwn(options,'seasonThermalHistory'),false);return startAbsent(options);};
 const hostAbsent=await startCustomerAdrNativeHostV1(absent.opts);await hostAbsent.stop();
});


test('fixed TEST_ONLY sourceBindings forwards independently supplied thermal reader without source requests',async()=>{
 const f=fixture(),start=f.opts.startManager;
 const deny=()=>assert.fail('Native host must not read historical source at startup');
 const reader={mode:'TEST_ONLY',read:deny,assertCurrent:deny};
 f.opts.sourceBindings={thermal:reader};
 f.opts.startManager=async options=>{assert.equal(options.seasonThermalHistory,reader);return start(options);};
 const host=await startCustomerAdrNativeHostV1(f.opts);await host.stop();
 const bad=fixture();bad.opts.sourceBindings={thermal:{mode:'PRODUCTION',read:deny,assertCurrent:deny}};
 await assert.rejects(startCustomerAdrNativeHostV1(bad.opts),/CUSTOMER_NATIVE_THERMAL_SOURCE_REQUIRED/);assert.deepEqual(bad.log,[]);
});

// Integration regression: these independent read/review admissions must not
// override each other or be invoked during the shared startup lifecycle.
test('one trusted customer host forwards independently admitted MCFT, thermal and ADR review ports together without source requests',async()=>{
 const f=fixture(),start=f.opts.startManager;
 const deny=()=>assert.fail('Trusted host startup must not request any optional source');
 const thermal={mode:'TEST_ONLY',read:deny,assertCurrent:deny};
 const mcft={mode:'TEST_ONLY',observationHistory:{cursorSecret:'x'.repeat(32),resolveDisplayGrants:deny}};
 const adr={mode:'TEST_ONLY',readRunAdmission:deny};
 f.opts.sourceBindings={thermal};f.opts.mcftDisplay=mcft;f.opts.customerAdrReviewSource=adr;
 f.opts.startManager=async options=>{
  assert.equal(options.seasonThermalHistory,thermal);assert.equal(options.mcftDisplay,mcft);assert.equal(options.customerAdrReviewSource,adr);
  assert.equal(options.customerAdrNativeComposition.mode,'TEST_ONLY');return start(options);
 };
 const host=await startCustomerAdrNativeHostV1(f.opts);await host.stop();
 assert.deepEqual(f.counts,{runtime:1,manager:1,gateway:1});
});


test('fixed MCFT retained source binding composes real read adapter and forwards it without querying sources at startup',async()=>{
 const f=fixture(),start=f.opts.startManager,deny=()=>assert.fail('No retained provider or database reads during startup');
 f.opts.sourceBindings={mcft:{mode:'TEST_ONLY',customerNativeTwin:{sourcePool:{connect:deny},resolveGrant:deny,isCurrent:deny}}};
 let seen=false;f.opts.startManager=async options=>{
  assert.equal(options.mcftDisplay.mode,'TEST_ONLY');
  assert.equal(typeof options.mcftDisplay.customerNativeTwin.readApi.readCustomerNative,'function');
  assert.equal(options.mcftDisplay.customerNativeTwin.scenarioAccess,undefined);seen=true;return start(options);
 };
 const host=await startCustomerAdrNativeHostV1(f.opts);await host.stop();
 assert.equal(seen,true);assert.deepEqual(f.counts,{runtime:1,manager:1,gateway:1});
 const bad=fixture();bad.opts.sourceBindings={mcft:{mode:'TEST_ONLY',customerNativeTwin:{sourcePool:{connect:deny},resolveGrant:deny}}};
 await assert.rejects(startCustomerAdrNativeHostV1(bad.opts),/CUSTOMER_NATIVE_MCFT_RETAINED_SOURCE_REQUIRED/);assert.deepEqual(bad.log,[]);
 const ambiguous=fixture();ambiguous.opts.sourceBindings=f.opts.sourceBindings;ambiguous.opts.mcftDisplay={mode:'TEST_ONLY'};
 await assert.rejects(startCustomerAdrNativeHostV1(ambiguous.opts),/HOST_OPTIONAL_SOURCE_AMBIGUOUS/);assert.deepEqual(ambiguous.log,[]);
});
