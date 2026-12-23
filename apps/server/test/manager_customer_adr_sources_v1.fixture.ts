import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fastify from 'fastify';
import {readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createManagerAuthorizerV1,type CustomerAdrAdminGrantV1,type VerifiedAssertion} from '../src/auth/manager_authority_v1.js';
import {registerManagerCustomerAdrSourcesV1} from '../src/routes/manager_customer_adr_sources_v1.js';

const clock=()=>Date.parse('2041-04-01T12:00:00.000Z');
const issuer='https://issuer.test.invalid';
const tenant={issuer,id:'tenant-test-a',version:'1'};
const membership={issuer,id:'membership-test-a',version:'1'};
const until='2041-04-01T12:00:42.000Z';
const user='fixture-customer-admin';
const assertion:VerifiedAssertion={issuer,subject:user,principal_kind:'HUMAN',canonical_tenant_ref:tenant,membership_ref:membership,membership_status:'ACTIVE',mapping_version:'fixture-v1',credential_ref:'a'.repeat(64),valid_until:until};
let enabled=true,fault=false,allowRead=true,pdfIntake=true,pdfRead=false,pdfDraft=false,pdfDraftCalls=0,pdfRegister=false,pdfRegistrationCalls=0,pdfFault=false,pdfWrites=0,pdfRetained=false;
const authority=createManagerAuthorizerV1({
 identity:{kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(token){
  if(token==='fixture-admin')return assertion;
  if(token==='fixture-ordinary')return {...assertion,subject:'fixture-ordinary-manager'};
  if(token==='fixture-other-tenant')return {...assertion,canonical_tenant_ref:{...tenant,id:'tenant-test-b'}};
  throw Error('BAD_TOKEN');
 },authorize(ctx){return ctx as VerifiedAssertion;},authorizeResource(){throw Error('NO_LAND_AUTHORITY');},invalidate(){}},
 canonicalTenantRef:tenant,issuer,clock,async resolveLandGrant(){throw Error('NO_LAND_AUTHORITY');},
 resolveCustomerAdrAdminGrant:resolveGrant,
});
async function resolveGrant({assertion:a,action}:{assertion:VerifiedAssertion;action:CustomerAdrAdminGrantV1['action']}):Promise<CustomerAdrAdminGrantV1|null>{
 const pdfAction=action==='INTAKE_PDF_ORIGINAL'||action==='READ_PDF_ORIGINAL'||action==='DRAFT_PDF_CLAIMS'||action==='REGISTER_PDF_ORIGINAL';
 if(!enabled||(pdfAction?a.subject!=='fixture-ordinary-manager'||(action==='INTAKE_PDF_ORIGINAL'?!pdfIntake:action==='READ_PDF_ORIGINAL'?!pdfRead:action==='DRAFT_PDF_CLAIMS'?!pdfDraft:!pdfRegister):(a.subject!==user||action==='READ_ORIGINAL'&&!allowRead)))return null;
 return {issuer,subject:a.subject,canonical_tenant_ref:tenant,membership_ref:membership,mapping_version:a.mapping_version,source_ref:{issuer,id:pdfAction?'explicit-pdf-source-role':'explicit-org-admin',version:'1'},organization_id:'organization-test-a',tenant_id:'tenant-test-a',status:'ACTIVE',checked_at:new Date(clock()).toISOString(),valid_until:until,action};
}
const original=JSON.stringify({schema:'GEOX_SOWING_PARAMETER_ROW_V1',source:'ISOLATED-FIXTURE'});
const originalHash='sha256:'+createHash('sha256').update(original).digest('hex');
const receipt={originalHash,byteLength:Buffer.byteLength(original),mediaType:'text/plain' as const,scientificUse:'NOT_GRANTED_BY_INTAKE' as const,internalValue:'KEEP_PRIVATE'};
const pdfBytes=Buffer.from('%PDF-1.4\n% authored isolated byte fixture, not a scientific source\n%%EOF\n');
const pdfHash=createHash('sha256').update(pdfBytes).digest('hex'),pdfReceipt={originalHash:'sha256:'+pdfHash,byteLength:pdfBytes.length,mediaType:'application/pdf' as const,scientificUse:'NOT_GRANTED_BY_INTAKE' as const};
let hasBytes=false,writes=0;
const app=fastify();
const browserPath=process.env.GEOX_TEST_CHROMIUM;
if(browserPath){
 const dist=resolve('apps/web/.local-manager-r2-decide/dist');
 app.addHook('onRequest',async req=>{
  if(req.headers.cookie==='adr-browser=isolated'&&req.raw.url?.startsWith('/api/v1/manager/customer-adr-sources/')&&!req.headers.authorization)req.headers.authorization='Bearer fixture-admin';
 });
 app.get('/api/session',async(req,reply)=>req.headers.cookie==='adr-browser=isolated'?{authenticated:true,csrf:'isolated'}:reply.code(401).send());
 app.get('/manager/decisions',async(_req,reply)=>reply.type('text/html').send(await readFile(join(dist,'index.html'))));
 app.get<{Params:{name:string}}>('/manager-assets/assets/:name',async(req,reply)=>{
  const name=req.params.name;if(!/^[A-Za-z0-9_.-]+$/.test(name))return reply.code(404).send();
  return reply.type(name.endsWith('.js')?'application/javascript':name.endsWith('.css')?'text/css':'application/octet-stream').send(await readFile(join(dist,'assets',name)));
 });
}

registerManagerCustomerAdrSourcesV1(app,authority,{mode:'TEST_ONLY',resolveGrant,
 async uploadOriginal({assertCurrent,grant,slotId,original_utf8}){
  assert.equal(grant.tenant_id,'tenant-test-a');assert.equal(grant.organization_id,'organization-test-a');assert.equal(slotId,'isolated-slot');assert.equal(original_utf8,original);
  if(fault)enabled=false;
  await assertCurrent();hasBytes=true;writes++;return receipt;
 },async readOriginal({assertCurrent,slotId}){
  await assertCurrent();
  if(!hasBytes||slotId!=='isolated-slot')throw Object.assign(Error(),{code:'PRIVATE_ORIGINAL_NOT_RETAINED'});
  return receipt;
 },pdfOriginals:{field_id:'field_customer_'+'a'.repeat(32),slots:[{slotId:'isolated-pdf-slot',expected_sha256:pdfHash}],
 async uploadOriginal({assertCurrent,grant,slotId,bytes}){
  assert.equal(grant.subject,'fixture-ordinary-manager');assert.equal(grant.action,'INTAKE_PDF_ORIGINAL');assert.equal(slotId,'isolated-pdf-slot');assert.deepEqual(bytes,pdfBytes);
  if(pdfFault)pdfIntake=false;
  await assertCurrent();pdfRetained=true;pdfWrites++;return pdfReceipt;
 },
 async readOriginal({assertCurrent,grant,slotId}){
  assert.equal(grant.action,'READ_PDF_ORIGINAL');await assertCurrent();
  if(!pdfRetained||slotId!=='isolated-pdf-slot')throw Object.assign(Error(),{code:'PRIVATE_ORIGINAL_NOT_RETAINED'});
  return pdfReceipt;
 },async draftClaims({assertCurrent,grant,slotId,page}){
  assert.equal(grant.action,'DRAFT_PDF_CLAIMS');assert.equal(slotId,'isolated-pdf-slot');await assertCurrent();
  if(!pdfRetained)throw Object.assign(Error(),{code:'PRIVATE_ORIGINAL_NOT_RETAINED'});
  pdfDraftCalls++;return {originalHash:pdfReceipt.originalHash,page,reviewState:'PENDING_INDEPENDENT_REVIEW',targetDisposition:'OUTSIDE_SOURCE_COUNTRY_HINT_NOT_APPLIED',claimCandidateRefs:[{opaque:'not returned'}],scientificUse:'NOT_GRANTED_BY_DRAFT',productionAuthority:false};
 }},pdfRegistration:{field_id:'field_customer_'+'a'.repeat(32),sources:[{selectionId:'approved-source',display_name:'Approved isolated source'},{selectionId:'denied-source',display_name:'Hidden source'}],
 async preflight({grant,sourceSelection,assertCurrent}){assert.equal(grant.action,'REGISTER_PDF_ORIGINAL');await assertCurrent();if(sourceSelection!=='approved-source')throw Object.assign(Error(),{code:'PRIVATE_PDF_REGISTRATION_DENIED'});return {status:'APPROVED_SOURCE_CAN_SUBMIT_ORIGINAL_TEST_ONLY',scientificUse:'NOT_GRANTED_BY_INTAKE'};},
 async registerOriginal({grant,sourceSelection,assertCurrent,readBytes}){assert.equal(grant.action,'REGISTER_PDF_ORIGINAL');await assertCurrent();if(sourceSelection!=='approved-source')throw Object.assign(Error(),{code:'PRIVATE_PDF_REGISTRATION_DENIED'});const bytes=readBytes();assert.deepEqual(bytes,pdfBytes);pdfRegistrationCalls++;return {...pdfReceipt,slotId:'private-pdf-'+'c'.repeat(64)};},
 async listOriginals({grant,sourceSelection,assertCurrent}){assert.equal(grant.action,'READ_PDF_ORIGINAL');await assertCurrent();if(sourceSelection!=='approved-source')throw Object.assign(Error(),{code:'PRIVATE_PDF_DYNAMIC_READ_DENIED'});return pdfRegistrationCalls?[{...pdfReceipt,slotId:'private-pdf-'+'c'.repeat(64)}]:[];},
 async draftClaims({grant,slotId,page,expected_sha256,assertCurrent}){assert.equal(grant.action,'DRAFT_PDF_CLAIMS');await assertCurrent();if(slotId!=='private-pdf-'+'c'.repeat(64)||expected_sha256!==pdfHash)throw Object.assign(Error(),{code:'PRIVATE_PDF_DYNAMIC_READ_DENIED'});return {originalHash:pdfReceipt.originalHash,page,reviewState:'PENDING_INDEPENDENT_REVIEW',targetDisposition:'PENDING_INDEPENDENT_REVIEW',claimCandidateRefs:[{opaque:'not returned'}],scientificUse:'NOT_GRANTED_BY_DRAFT',productionAuthority:false};}
 }});

const parent='/api/v1/manager/customer-adr-sources';
const path=parent+'/originals/isolated-slot';
const admin={authorization:'Bearer fixture-admin'};
const json={...admin,'content-type':'application/json'};
try{
 assert.equal((await app.inject({url:parent+'/admission',headers:admin})).statusCode,200);
 for(const token of ['fixture-ordinary','fixture-other-tenant'])assert.equal((await app.inject({method:'POST',url:path,headers:{...json,authorization:'Bearer '+token},payload:{original_utf8:original}})).statusCode,403);
 assert.equal((await app.inject({url:parent+'/admission'})).statusCode,401);
 assert.equal((await app.inject({url:path,headers:admin})).statusCode,404);
 assert.equal((await app.inject({url:path+'?tenant=other',headers:admin})).statusCode,400);
 for(const key of ['tenant_id','organization_id','membership_ref','grant','approved'])assert.equal((await app.inject({method:'POST',url:path,headers:json,payload:{original_utf8:original,[key]:'caller'}})).statusCode,400);
 assert.equal((await app.inject({method:'POST',url:path,headers:json,payload:{original_utf8:original+'\n'}})).statusCode,415);
 assert.equal(writes,0);
 fault=true;
 assert.equal((await app.inject({method:'POST',url:path,headers:json,payload:{original_utf8:original}})).statusCode,403);
 assert.equal(writes,0);assert.equal(hasBytes,false);enabled=true;fault=false;
 const stored=await app.inject({method:'POST',url:path,headers:json,payload:{original_utf8:original}});
 assert.equal(stored.statusCode,201);assert.equal(stored.headers['cache-control'],'no-store');
 const returned=stored.json();
 assert.deepEqual(Object.keys(returned).sort(),['byteLength','evidence_class','mediaType','originalHash','scientificUse','slotId']);
 assert.equal(returned.originalHash,originalHash);assert.equal(returned.scientificUse,'NOT_GRANTED_BY_INTAKE');
 assert.equal(writes,1);
 assert.deepEqual((await app.inject({url:path,headers:admin})).json(),returned);
 allowRead=false;
 assert.equal((await app.inject({url:path,headers:admin})).statusCode,403);
 assert.equal(writes,1);
 console.log('PASS TEST_ONLY_CUSTOMER_ADR_ADMIN_AUTHENTICATED_ORIGINAL_UPLOAD_READBACK_NO_SCIENTIFIC_AUTHORITY');
 const pdfPath=parent+'/pdf-originals/isolated-pdf-slot',manager={authorization:'Bearer fixture-ordinary'},pdfHeaders={...manager,'content-type':'application/json'};
 const pdfPayload={original_base64:pdfBytes.toString('base64')};
 assert.equal((await app.inject({url:parent+'/pdf-admission',headers:admin})).statusCode,403);
 const admission=await app.inject({url:parent+'/pdf-admission',headers:manager});
 assert.equal(admission.statusCode,200);assert.deepEqual(admission.json().slots,[{slotId:'isolated-pdf-slot',expected_sha256:pdfHash}]);
 assert.equal((await app.inject({method:'POST',url:pdfPath,headers:json,payload:pdfPayload})).statusCode,403);
 assert.equal((await app.inject({method:'POST',url:parent+'/pdf-originals/isolated-slot',headers:pdfHeaders,payload:pdfPayload})).statusCode,403);
 assert.equal((await app.inject({method:'POST',url:pdfPath,headers:pdfHeaders,payload:{original_base64:Buffer.from('%PDF-1.4 wrong bytes').toString('base64')}})).statusCode,409);
 assert.equal((await app.inject({method:'POST',url:pdfPath,headers:pdfHeaders,payload:{...pdfPayload,approved:true}})).statusCode,400);
 assert.equal(pdfWrites,0);
 assert.equal((await app.inject({url:pdfPath,headers:manager})).statusCode,403);
 pdfFault=true;assert.equal((await app.inject({method:'POST',url:pdfPath,headers:pdfHeaders,payload:pdfPayload})).statusCode,403);
 assert.equal(pdfWrites,0);assert.equal(pdfRetained,false);pdfFault=false;pdfIntake=true;
 const savedPdf=await app.inject({method:'POST',url:pdfPath,headers:pdfHeaders,payload:pdfPayload});
 assert.equal(savedPdf.statusCode,201);assert.equal(savedPdf.json().mediaType,'application/pdf');assert.equal(savedPdf.json().scientificUse,'NOT_GRANTED_BY_INTAKE');assert.equal(pdfWrites,1);
 assert.equal((await app.inject({url:pdfPath,headers:manager})).statusCode,403);
 assert.equal((await app.inject({url:parent+'/pdf-originals',headers:manager})).statusCode,403);
 assert.equal((await app.inject({url:parent+'/pdf-draft-admission',headers:manager})).statusCode,403);
 assert.equal((await app.inject({method:'POST',url:pdfPath+'/draft-claims',headers:pdfHeaders,payload:{page:22}})).statusCode,403);
 pdfRead=true;pdfIntake=false;
 assert.deepEqual((await app.inject({url:pdfPath,headers:manager})).json(),savedPdf.json());
 const listed=await app.inject({url:parent+'/pdf-originals',headers:manager});assert.equal(listed.statusCode,200);assert.deepEqual(listed.json().originals,[savedPdf.json()]);
 pdfDraft=true;
 assert.equal((await app.inject({url:parent+'/pdf-draft-admission',headers:manager})).statusCode,200);
 for(const invalid of [{page:0},{page:81},{page:1.5},{page:22,evidenceText:'client invented'}])assert.equal((await app.inject({method:'POST',url:pdfPath+'/draft-claims',headers:pdfHeaders,payload:invalid})).statusCode,400);
 const drafted=await app.inject({method:'POST',url:pdfPath+'/draft-claims',headers:pdfHeaders,payload:{page:22}});assert.equal(drafted.statusCode,200);assert.equal(drafted.json().candidate_count,1);assert.equal(drafted.json().scientificUse,'NOT_GRANTED_BY_DRAFT');assert.equal(drafted.json().claimCandidateRefs,undefined);assert.equal(pdfDraftCalls,1);
 pdfDraft=false;pdfRead=false;
 assert.equal((await app.inject({url:parent+'/pdf-originals',headers:manager})).statusCode,403);assert.equal((await app.inject({method:'POST',url:pdfPath+'/draft-claims',headers:pdfHeaders,payload:{page:22}})).statusCode,403);assert.equal(pdfDraftCalls,1);

 assert.equal((await app.inject({method:'POST',url:pdfPath,headers:pdfHeaders,payload:pdfPayload})).statusCode,403);
 assert.equal((await app.inject({url:pdfPath,headers:{authorization:'Bearer fixture-other-tenant'}})).statusCode,403);
 assert.equal(pdfWrites,1);assert.equal(writes,1);
 assert.equal((await app.inject({url:parent+'/pdf-registration-admission',headers:manager})).statusCode,403);
 assert.equal((await app.inject({method:'POST',url:parent+'/pdf-registrations/approved-source',headers:pdfHeaders,payload:pdfPayload})).statusCode,403);assert.equal(pdfRegistrationCalls,0);
 pdfRegister=true;
 const registrations=await app.inject({url:parent+'/pdf-registration-admission',headers:manager});assert.equal(registrations.statusCode,200);assert.deepEqual(registrations.json().sources,[{selectionId:'approved-source',display_name:'Approved isolated source'}]);
 assert.equal((await app.inject({method:'POST',url:parent+'/pdf-registrations/denied-source',headers:pdfHeaders,payload:{original_base64:'not read'}})).statusCode,403);assert.equal(pdfRegistrationCalls,0);
 assert.equal((await app.inject({method:'POST',url:parent+'/pdf-registrations/approved-source',headers:pdfHeaders,payload:{...pdfPayload,sourceRef:'invented'}})).statusCode,400);assert.equal(pdfRegistrationCalls,0);
 const registered=await app.inject({method:'POST',url:parent+'/pdf-registrations/approved-source',headers:pdfHeaders,payload:pdfPayload});assert.equal(registered.statusCode,201);assert.equal(registered.json().originalHash,pdfReceipt.originalHash);assert.equal(registered.json().scientificUse,'NOT_GRANTED_BY_INTAKE');assert.equal(pdfRegistrationCalls,1);
 pdfRegister=false;assert.equal((await app.inject({method:'POST',url:parent+'/pdf-registrations/approved-source',headers:pdfHeaders,payload:pdfPayload})).statusCode,403);assert.equal(pdfRegistrationCalls,1);
 assert.equal((await app.inject({url:parent+'/pdf-registered-originals',headers:manager})).statusCode,403);pdfRead=true;
 const registeredList=await app.inject({url:parent+'/pdf-registered-originals',headers:manager});assert.equal(registeredList.statusCode,200);assert.deepEqual(registeredList.json().originals,[registered.json()]);pdfDraft=true;
 const registeredDraft=await app.inject({method:'POST',url:parent+'/pdf-registered-originals/'+registered.json().slotId+'/draft-claims',headers:pdfHeaders,payload:{page:22,expected_sha256:pdfHash}});assert.equal(registeredDraft.statusCode,200);assert.equal(registeredDraft.json().candidate_count,1);pdfDraft=false;pdfRead=false;


 console.log('PASS TEST_ONLY_SEPARATE_EXACT_PDF_ORIGINAL_UPLOAD_AND_METADATA_RIGHTS_NO_SCIENTIFIC_AUTHORITY');
 if(browserPath){
  allowRead=true;
  const origin=await app.listen({host:'127.0.0.1',port:0});
  const {chromium,expect}=await import('@playwright/test');
  const browser=await chromium.launch({executablePath:browserPath,headless:true,args:['--no-sandbox']});
  try{
   const ctx=await browser.newContext();await ctx.addCookies([{name:'adr-browser',value:'isolated',url:origin}]);
   await ctx.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   const page=await ctx.newPage();await page.clock.install();
   await page.goto(origin+'/manager/decisions');
   const panel=page.getByRole('region',{name:'客户农艺资料'});
   await panel.getByText('客户管理员 · 农艺资料（仅测试）',{exact:true}).click();
   await panel.getByLabel('资料编号',{exact:true}).fill('isolated-slot');
   await panel.getByRole('button',{name:'读回元数据',exact:true}).click();
   await expect(panel.getByText(originalHash,{exact:true})).toBeVisible();
   allowRead=false;
   await page.clock.fastForward(11000);
   await expect(panel.getByText(originalHash,{exact:true})).toHaveCount(0);
   await expect(panel.getByText('原件读取授权或版本已变化，请重新核对。',{exact:true})).toBeVisible();
   allowRead=true;
   await panel.getByRole('button',{name:'读回元数据',exact:true}).click();
   await expect(panel.getByText(originalHash,{exact:true})).toBeVisible();
   enabled=false;
   await page.clock.fastForward(11000);
   await expect(panel).toHaveCount(0);
   assert.equal(writes,1);
   console.log('PASS TEST_ONLY_CUSTOMER_ADR_BROWSER_EXACT_METADATA_AND_ADMISSION_WITHDRAWAL_NO_NEW_WRITE');
  }finally{await browser.close();}
 }

}finally{await app.close();}

