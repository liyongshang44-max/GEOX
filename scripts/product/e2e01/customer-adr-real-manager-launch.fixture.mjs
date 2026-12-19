// Disposable private CI. Browser gateway delegates to actual manager-local listener.
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {readFile,writeFile,mkdtemp,mkdir,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {prepareRealManagerIdentity} from './fdw-real-manager.fixture.mjs';
import {customerWorkspaceProfile,issuer} from './contract.mjs';
import {provisionActualManagerDb} from './actual-manager-disposable-db.fixture.mjs';
import {createCustomerAdrGuardedBackendV1} from './customer-adr-guarded-backend.mjs';

assert.equal(process.env.GEOX_ACTUAL_ISOLATED_MANAGER,'1');
const cfg=JSON.parse(await readFile(process.argv[2],'utf8'));
const until=new Date(Date.now()+15*60*1000).toISOString();
const policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',
 subject:cfg.site.subject,farm_name:'GEOX ADR isolated acceptance',revision:1,status:'ACTIVE',create_status:'REVOKED',
 field_grants:[],approval_ref:'isolated-workspace-only',expires_at:until};
const profile=customerWorkspaceProfile(policy,cfg.site.subject);
const org=profile.organizationRef.id, tenant=profile.scope.tenant_id, slotId='actual-original';
const expected={issuer,subject:profile.subject,organizationId:org,tenantId:tenant,slotId};
const root=resolve(process.env.ADR_NATIVE_SOURCE);
assert.equal(execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),'7d117444db876f901eff83a6add8fee4025371ec');
assert.equal(execFileSync('git',['-C',root,'status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim(),'');
const {issueNativeFdWOriginalFixture}=await import(pathToFileURL(join(root,'acceptance/source-materialization/fdw-exact-native-issuer.fixture.mjs')).href);
const dir=await mkdtemp(join(tmpdir(),'geox-actual-manager-')), originalUtf8=JSON.stringify({schema:'GEOX_SOWING_PARAMETER_ROW_V1',source:'ISOLATED-FIXTURE'});
const workspaceCfg={subject:profile.subject,fdwKit:dir,ownerPolicy:join(dir,'policy.json'),r2DecisionWorkbench:'TEST_ONLY',
 customerWorkspace:'TEST_ONLY',writeAdmitted:true,r2CustomerAdrSourceGateway:{mode:'TEST_ONLY',field_id:profile.field_id,
 route_approval_ref:'isolated-source-gateway',valid_until:until,slots:[slotId]}};
const actual=await prepareRealManagerIdentity(cfg,{r2:true,customerAdrWorkspace:{config:workspaceCfg,policy}});
 console.log('ISOLATED_ACTUAL_MANAGER_FDW_INPUT_READY');
let issued,admin=false,launch=false;
const verifiedSessions=new WeakSet();
const sameApplicant=a=>a?.issuer===issuer&&a.subject===profile.subject&&isDeepStrictEqual(a.membership_ref,profile.membershipRef)&&
 isDeepStrictEqual(a.canonical_tenant_ref,profile.tenantRef)&&a.principal_kind==='HUMAN'&&a.membership_status==='ACTIVE';
const guarded=createCustomerAdrGuardedBackendV1({
 originalPort:{intakeOriginal(req){assert.ok(issued);return issued.port.intakeOriginal(req);},
  readbackOriginal(req){assert.ok(issued);return issued.port.readbackOriginal(req);}},
 async resolveGrant({assertion:a,action}){
  if(!admin||!sameApplicant(a))return null;
  if(!issued){
    verifiedSessions.add(a);
    issued=await issueNativeFdWOriginalFixture({statePath:join(dir,'originals.json'),expected,session:a,originalUtf8,
      verifyCurrentApplicant:s=>verifiedSessions.has(s)&&sameApplicant(s)?{issuer,subject:s.subject,organizationId:org,tenantId:tenant}:null});
  }
  if(!admin)return null;
  const t=Date.now();
  return {status:'ACTIVE',issuer,subject:profile.subject,canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef,
   mapping_version:a.mapping_version,source_ref:{issuer,id:'actual-native-test-admin',version:'1'},organization_id:org,
   tenant_id:tenant,checked_at:new Date(t).toISOString(),valid_until:new Date(Math.min(t+20000,Date.parse(issued.expiresAt))).toISOString(),action};
 }
});
try{
 const {runtimeDatabaseUrl,migration}=await provisionActualManagerDb();
 console.log('ISOLATED_ACTUAL_MANAGER_PRODUCT_MIGRATION_READY');
 await mkdir(join(dir,'.local'),{mode:0o700});
 const before="if (!proof.groups.includes(group)) throw denied('MEMBERSHIP_DENIED');";
 const raw=(await readFile(join(process.env.FDW_ORIGINAL_SOURCE,'keycloak-identity.mjs'),'utf8')).replace(/\r\n/g,'\n');
 assert.equal(raw.split(before).length,2);
 await writeFile(join(dir,'keycloak-identity.mjs'),raw.replace(before,"if (!proof.groups.includes(group)) return {status:'DENIED'};"),{mode:0o600});
 await writeFile(join(dir,'.local','runtime-config.json'),JSON.stringify({expectedHead:'526138b81d35688b28c9184d665b6e972899a0c0',
  fdwCheckout:process.env.FDW_NATIVE_SOURCE,keycloakUserAndGroupsConfirmed:true,revocationEvidenceConfirmed:true,keycloakClientSecret:cfg.site.secret}),{mode:0o600});
 await writeFile(workspaceCfg.ownerPolicy,JSON.stringify(policy),{mode:0o600});
 const configPath=join(dir,'manager.json');
 await writeFile(configPath,JSON.stringify({...workspaceCfg,migrationSource:migration.source_sha256,migrationPhysical:migration.physical_sha256,
  migrationSubject:migration.subject_commit}),{mode:0o600});
 process.env.GEOX_E2E01_CONFIG=configPath;
 process.env.GEOX_E2E01_DATABASE_URL=runtimeDatabaseUrl;
 process.argv.length=2;
 const {startManagerLocal}=await import('./manager-local.mjs');
 await actual.start({async listen(){await startManagerLocal({customerAdrBackend:guarded});launch=true;}});
 console.log('ISOLATED_ACTUAL_MANAGER_BROWSER_LOGIN_READY');
 const base='/api/v1/manager/customer-adr-sources',path=base+'/originals/'+slotId;
 assert.equal((await actual.request('GET',base+'/admission')).statusCode,403);
 admin=true;
 assert.equal((await actual.request('GET',base+'/admission')).statusCode,200);
 assert.ok(issued,'ACTUAL_NATIVE_TEST_GRANT_REQUIRED');
 console.log('ISOLATED_ACTUAL_MANAGER_NATIVE_GRANT_READY');
 const uploaded=await actual.request('POST',path,{original_utf8:originalUtf8});
 if(uploaded.statusCode!==201){
  const status=[400,401,403,404,409,413,415,429,500,502,503].includes(uploaded.statusCode)?uploaded.statusCode:'OTHER';
  console.log('HOLD_ISOLATED_ACTUAL_MANAGER_UPLOAD_HTTP_'+status);
 }
 assert.equal(uploaded.statusCode,201);
 assert.equal(uploaded.json().scientificUse,'NOT_GRANTED_BY_INTAKE');
 console.log('ISOLATED_ACTUAL_MANAGER_ORIGINAL_PERSISTED');
 await actual.relogin();
 assert.deepEqual((await actual.request('GET',path)).json(),uploaded.json());
 console.log('ISOLATED_ACTUAL_MANAGER_RELOGIN_READBACK_READY');
 await issued.revoke();admin=false;
 assert.equal((await actual.request('POST',path,{original_utf8:originalUtf8})).statusCode,403);
 assert.equal((await actual.request('GET',path)).statusCode,403);
 console.log('PASS_ACTUAL_MANAGER_FDW_KEYCLOAK_NATIVE_TEST_GRANT_WRITE_RELOGIN_REVOKE');
}finally{
 try{await actual.close();}finally{
  if(launch)process.emit('SIGTERM');await issued?.close();await rm(dir,{recursive:true,force:true});
 }
}
