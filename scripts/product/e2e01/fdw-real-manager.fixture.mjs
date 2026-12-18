// TEST_ONLY actual OIDC login, original FDW gateway/adapter and native Manager HTTP.
// No synthetic user token, formal client, production config, or Owner permit.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtemp,rm,writeFile,readFile,readdir,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {chromium} from '@playwright/test';
import {field,issuer,tenant,membership,hash,customerWorkspaceProfile} from './contract.mjs';
import {customerAdrLocalGatewayBinding} from './customer-adr-local-admission.mjs';
import {deriveGateway} from './gateway-derive.mjs';
import {qualifyAcceptedAdapter} from './fdw-adapter-binding.mjs';
import {diagnosticPorts} from './authority-diagnostic.mjs';
const origin='http://127.0.0.1:14173',providerOrigin=new URL(issuer).origin;
const sourceHead='526138b81d35688b28c9184d665b6e972899a0c0';
const base=resolve('scripts/product/e2e01');
const original=resolve(process.env.FDW_ORIGINAL_SOURCE??'');
const check=()=>{assert.equal(process.env.P6_TEST_ONLY,'1');assert.equal(process.env.GITHUB_ACTIONS,'true');assert.equal(process.env.RUNNER_ENVIRONMENT,'github-hosted');assert.equal(process.env.GITHUB_EVENT_NAME,'pull_request');assert.equal(process.env.GEOX_RUNTIME_INTEGRATION_TEST_ONLY,'1');assert.equal(process.versions.node.split('.')[0],'24');};
export async function prepareRealManagerIdentity(cfg,{r2=false,customerAdrWorkspace=null}={}){
 check();
 assert.equal(process.env.GITHUB_REPOSITORY,'liyongshang44-max/farm-decision-workspace');
 assert.equal(process.env.GEOX_REAL_MANAGER_INTEGRATION,'1');
 assert.ok(process.env.FDW_ORIGINAL_SOURCE&&process.env.FDW_NATIVE_SOURCE);
 assert.equal(cfg?.site?.clientId,'fdw-site');assert.ok(cfg.site.secret&&cfg.site.password&&cfg.site.subject);
 assert.equal(cfg.site.username,'fdw-integration-manager');
 const fdw=resolve(process.env.FDW_NATIVE_SOURCE??'');
 const profile=customerAdrWorkspace?customerWorkspaceProfile(customerAdrWorkspace.policy,cfg.site.subject):null;
 if(profile)assert.equal(r2,true,'CUSTOMER_ADR_OIDC_REQUIRES_R2');
 const adrEdge=profile?customerAdrLocalGatewayBinding(customerAdrWorkspace.config,profile,customerAdrWorkspace.policy):null;
 if(profile)assert.ok(adrEdge,'CUSTOMER_ADR_OIDC_REQUIRES_EXPLICIT_EDGE');
 const siteTenant=profile?.tenantRef??tenant; const siteMembership=profile?.membershipRef??membership;
 assert.equal(execFileSync('git',['-C',fdw,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),sourceHead);
 const digests=JSON.parse(await readFile(join(base,'fdw-source-digests.json'),'utf8'));
 const originalIdentity=(await readFile(join(original,'keycloak-identity.mjs'),'utf8')).replace(/\r\n/g,'\n').trimEnd();
 const gateway=(await readFile(join(original,'oidc-session-gateway.mjs'),'utf8')).replace(/\r\n/g,'\n').trimEnd();
 assert.equal(hash(originalIdentity),digests.identity);assert.equal(hash(gateway),digests.gateway);
 const before="if (!proof.groups.includes(group)) throw denied('MEMBERSHIP_DENIED');",after="if (!proof.groups.includes(group)) return {status:'DENIED'};";
 assert.equal(originalIdentity.split(before).length,2);
 const adapter=originalIdentity.replace(before,after);
 assert.ok(qualifyAcceptedAdapter(adapter,digests.identity));
 const dir=await mkdtemp(join(tmpdir(),'geox-fdw-real-manager-'));
 let child,seedBrowser,seedContext,done,readyMarker=false,exitInfo=null;
 async function close(){
  await seedBrowser?.close().catch(()=>{});
  if(child&&exitInfo===null){child.kill('SIGTERM');await Promise.race([done,sleep(3000)]);if(exitInfo===null){child.kill('SIGKILL');await done;}}
  await rm(dir,{recursive:true,force:true});
 }
 try{
  const adapterPath=join(dir,'keycloak-identity.mjs');await writeFile(adapterPath,adapter,{flag:'wx'});
  const {createIdentity}=await import(pathToFileURL(adapterPath).href);
  const nativeIdentity=await createIdentity({formalIdentityModuleUrl:pathToFileURL(join(fdw,'src','formal-identity.mjs')).href,issuer,audience:'fdw-business',siteClientId:'fdw-site',siteClientSecret:cfg.site.secret,providerConfigVersion:'fdw-local-mapping-v1',mode:'customer',tenants:{acceptance:{canonicalTenantRef:siteTenant,organizationRef:profile?.organizationRef??{issuer,id:'fdw-local-organization-a',version:'1'},requiredGroup:profile?.requiredGroup??'/fdw-manager-a',resourceGrants:[],capabilities:['CREATE_FIELD']}}});
  assert.equal(nativeIdentity.kind,'FORMAL_PROVIDER_NEUTRAL_IDENTITY');
  // Observe native FDW decisions without returning or recording credential contents.
  const identity=diagnosticPorts(nativeIdentity,{},cfg.site.subject,()=>null,
   record=>console.log(JSON.stringify({event:'REAL_MANAGER_IDENTITY_TRACE',...record})),{canonicalTenant:siteTenant,canonicalMembership:siteMembership}).identity;
  console.log('REAL_FDW_ADAPTER_SOURCE_AND_NATIVE_IDENTITY=PASS');
  const allowed=url=>[origin,providerOrigin].includes(new URL(url).origin);
  async function login(page){
   try{
    await page.getByRole('link',{name:'经理登录'}).click();
    await page.waitForURL(u=>u.origin===providerOrigin);
    await page.locator('#username').fill(cfg.site.username);
    await page.locator('#password').fill(cfg.site.password);
    await page.locator('#kc-login').click();
    await page.waitForURL(origin+'/manager');
    await page.getByRole('button',{name:'退出登录'}).waitFor();
    assert.equal(await page.evaluate(()=>fetch('/api/session').then(r=>r.json()).then(x=>x.authenticated)),true);
   }catch{throw Error('ISOLATED_REAL_MANAGER_OIDC_LOGIN_FAILED');}
  }
  async function start(app){
   await app.listen({host:'127.0.0.1',port:14175});
   assert.equal((await fetch('http://127.0.0.1:14175/api/v1/manager/fields')).status,401);
   // Use the identical explicit R2 build mode as the Owner's local product.
   // This is the existing isolated browser fixture; reuse the same checkout's build across modes.
   const dist=resolve(r2?'apps/web/.local-manager-r2-decide/dist':'apps/web/.local-manager-e2e01/dist');
   if(r2){
    try{await readFile(join(dist,'index.html'));}catch(e){if(e.code!=='ENOENT')throw e;execFileSync(process.execPath,[join(base,'build-web.mjs'),'--r2-decide'],{stdio:'inherit'});}
   }
   const names=await readdir(join(dist,'assets'));
   const map=Object.fromEntries([['/manager',join(dist,'index.html')],...(r2?[['/manager/decisions',join(dist,'index.html')]]:[]),...names.map(n=>['/manager-assets/assets/'+n,join(dist,'assets',n)])]);
   await mkdir(join(dir,'.local'));await writeFile(join(dir,'.local','runtime-config.json'),JSON.stringify({expectedHead:sourceHead,keycloakClientSecret:cfg.site.secret}),{mode:0o600,flag:'wx'});
   const gatewayPath=join(dir,'oidc-session-gateway-derived.mjs');
   let contractUrl=pathToFileURL(join(base,'contract.mjs')).href;
   if(r2&&!profile){
    // Only in this existing isolated CI fixture: map the single distinct W1 field
    // to the original route grammar. The server still checks its independent grant.
    const fixtureContract=join(dir,'w1-fixture-contract.mjs');
    const source=`import {managerRoute as original,field} from ${JSON.stringify(contractUrl)};
export {field};
const extra='w1-browser-independent-fixture';
const roots=['/api/v1/manager/fields/','/api/v1/fields/'];
export function managerRoute(method,path,r2){
 if(original(method,path,r2))return true;
 if(r2!==true||typeof path!=='string')return false;
 for(const root of roots){
  const prefix=root+extra;
  if(path===prefix||path.startsWith(prefix+'/'))return original(method,root+field+path.slice(prefix.length),r2);
 }
 return false;
}`;
    await writeFile(fixtureContract,source,{flag:'wx'});
    contractUrl=pathToFileURL(fixtureContract).href;
   }
   await writeFile(gatewayPath,deriveGateway(gateway,map,contractUrl,r2,true,profile?.field_id??null,adrEdge),{flag:'wx'});
   child=spawn(process.execPath,[gatewayPath],{cwd:dir,env:{...process.env,NODE_EXTRA_CA_CERTS:cfg.ca},stdio:['ignore','pipe','pipe']});
   let log='';child.stdout.on('data',b=>{log=(log+b.toString()).slice(-4096);if(log.includes('FDW_LOCAL_OIDC_GATEWAY_LISTENING'))readyMarker=true;});
   child.stderr.on('data',()=>{});child.on('error',()=>{});
   done=new Promise(ok=>child.once('close',(code,signal)=>{exitInfo={code,signal};ok();}));
   let ready=false;for(let i=0;i<100;i++){if(exitInfo!==null)throw Error('ISOLATED_GATEWAY_EXIT_BEFORE_READY');if(readyMarker&&(await fetch(origin+'/manager').catch(()=>null))?.status===200){ready=true;break;}await sleep(200);}
   assert.ok(ready,'ISOLATED_GATEWAY_NOT_READY');
   assert.equal((await fetch(origin+'/api/v1/manager/fields')).status,401);
   console.log('REAL_GATEWAY_AND_MANAGER_HTTP_READY=PASS');
   seedBrowser=await chromium.launch({headless:true});seedContext=await seedBrowser.newContext();
   await seedContext.route('**/*',r=>allowed(r.request().url())?r.continue():r.abort());
   const page=await seedContext.newPage();await page.goto(origin+'/manager');await login(page);
   // The R2 customer workbench polls even when fully ready. login() already
   // waits for the exact Manager URL, logout control and authenticated session.
   if(!profile)await page.waitForLoadState('networkidle');
   console.log('REAL_KEYCLOAK_MANAGER_BROWSER_OIDC=PASS');
  }
  async function relogin(){assert.ok(seedContext);await seedContext.clearCookies();const page=await seedContext.newPage();await page.goto(origin+'/manager');await login(page);if(!profile)await page.waitForLoadState('networkidle');await page.close();}
  async function request(method,path,body){
   assert.ok(seedContext);
   const s=await seedContext.request.get(origin+'/api/session');
   const session=await s.json();assert.equal(session.authenticated,true);
   const response=await seedContext.request.fetch(origin+path,{method,headers:method==='GET'?{}:{origin,'x-fdw-csrf':session.csrf,'idempotency-key':randomUUID(),'content-type':'application/json'},...(body===undefined?{}:{data:body}),maxRedirects:0});
   const raw=await response.text();
   return {statusCode:response.status(),body:raw,json:()=>JSON.parse(raw)};
  }
  return {identity,subject:cfg.site.subject,field:profile?.field_id??field,issuer,tenant:siteTenant,membership:siteMembership,origin,allowed,login,start,request,relogin,close,r2};
 }catch(e){await close();throw e;}
}
