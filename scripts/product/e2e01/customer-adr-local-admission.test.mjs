import test from 'node:test';
import assert from 'node:assert/strict';
import {customerWorkspaceRoute,customerWorkspaceProfile,issuer,hash} from './contract.mjs';
import {composeCustomerAdrLocalAdmission,customerAdrLocalGatewayBinding,customerAdrSourceGatewayRoute} from './customer-adr-local-admission.mjs';
import {deriveGateway} from './gateway-derive.mjs';

const clock=()=>Date.parse('2041-04-01T12:00:00.000Z'),until='2041-04-01T12:00:30.000Z';
const subject='90cfa68e-fda1-4eb9-82d1-2128595dba57';
const policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'Gateway isolation fixture',revision:1,
 status:'ACTIVE',create_status:'REVOKED',field_grants:[],approval_ref:'owner-land-fixture',expires_at:until};
const profile=customerWorkspaceProfile(policy,subject);
const config={r2DecisionWorkbench:'TEST_ONLY',customerWorkspace:'TEST_ONLY',writeAdmitted:true,subject,r2CustomerAdrSourceGateway:{
 mode:'TEST_ONLY',field_id:profile.field_id,route_approval_ref:'owner-route-fixture',valid_until:until,slots:['approved-slot']
}};
const binding=customerAdrLocalGatewayBinding(config,profile,policy,clock);
const base='/api/v1/manager/customer-adr-sources',slot=base+'/originals/approved-slot';

test('customer ADR edge accepts only opted-in slot and method, original Manager routes are unchanged',()=>{
 assert.equal(customerAdrLocalGatewayBinding({},profile,policy,clock),null);
 assert.equal(customerAdrSourceGatewayRoute('POST',slot,null,clock),false);
 assert.equal(customerWorkspaceRoute('POST',slot,profile.field_id),false);
 assert.equal(customerWorkspaceRoute('GET','/api/v1/manager/fields',profile.field_id),true);
 assert.equal(customerAdrSourceGatewayRoute('GET',base+'/admission',binding,clock),true);
 assert.equal(customerAdrSourceGatewayRoute('GET',slot,binding,clock),true);
 assert.equal(customerAdrSourceGatewayRoute('POST',slot,binding,clock),true);
 for(const [method,path] of [
  ['POST',base+'/admission'],['HEAD',slot],['DELETE',slot],['PUT',slot],['GET',base],['POST',base+'/reviewed-sowing/activate'],
  ['GET',slot+'?x=1'],['GET',slot+'/'],['GET',slot+'#x'],['GET',slot.replace('approved','%61pproved')],['GET',slot.replace('approved','other')],
 ])assert.equal(customerAdrSourceGatewayRoute(method,path,binding,clock),false,method+' '+path);
 assert.equal(customerAdrSourceGatewayRoute('POST',slot,binding,()=>Date.parse(until)),false);
 for(const next of [{...config,writeAdmitted:false},{...config,customerWorkspace:undefined},{...config,subject:'another'},
  {...config,r2CustomerAdrSourceGateway:{...binding,route_approval_ref:policy.approval_ref}},
  {...config,r2CustomerAdrSourceGateway:{...binding,slots:['a','a']}},
  {...config,r2CustomerAdrSourceGateway:{...binding,slots:['bad%slot']}},
  {...config,r2CustomerAdrSourceGateway:{...binding,field_id:'field_customer_'+'0'.repeat(32)}}
 ])assert.throws(()=>customerAdrLocalGatewayBinding(next,profile,policy,clock),/TEST_ONLY_BINDING_INVALID/);
 assert.throws(()=>customerAdrLocalGatewayBinding(config,profile,{...policy,status:'REVOKED'},clock),/TEST_ONLY_BINDING_INVALID/);
 assert.throws(()=>customerAdrLocalGatewayBinding(config,profile,{...policy,expires_at:new Date(clock()+1).toISOString()},clock),/TEST_ONLY_BINDING_INVALID/);
});

test('route edge and ordinary OIDC membership cannot confer native admin or source-use permissions',async()=>{
 const a={issuer,subject:'fixture-admin',principal_kind:'HUMAN',membership_status:'ACTIVE',canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef};
 let active=true,admin=false,org=profile.organizationRef.id,writes=0;
 const grant=()=>({subject:a.subject,organization_id:org,tenant_id:profile.scope.tenant_id,source_ref:{id:'independent-admin-grant'},action:'INTAKE_ORIGINAL'});
 assert.equal(composeCustomerAdrLocalAdmission({binding:null}),undefined);
 assert.throws(()=>composeCustomerAdrLocalAdmission({binding,profile}),/NATIVE_BACKEND_REQUIRED/);
 const port=composeCustomerAdrLocalAdmission({binding,profile,clock,readCurrentBinding:()=>active?binding:null,
  backend:{mode:'TEST_ONLY',async resolveGrant(){return admin?grant():null;},async uploadOriginal(input){await input.assertCurrent();writes++;return 'TEST_ONLY';},async readOriginal(){throw Error('unused');}}});
 assert.equal(await port.resolveGrant({assertion:a,action:'INTAKE_ORIGINAL'}),null);
 admin=true;assert.deepEqual(await port.resolveGrant({assertion:a,action:'INTAKE_ORIGINAL'}),grant());
 assert.equal(await port.resolveGrant({assertion:{...a,canonical_tenant_ref:{...a.canonical_tenant_ref,id:'cross-tenant'}},action:'INTAKE_ORIGINAL'}),null);
 org='cross-org';assert.equal(await port.resolveGrant({assertion:a,action:'INTAKE_ORIGINAL'}),null);org=profile.organizationRef.id;
 await assert.rejects(port.uploadOriginal({grant:grant(),slotId:'not-listed',assertCurrent:async()=>{}}),/SELECTION_DENIED/);
 await assert.rejects(port.uploadOriginal({grant:grant(),slotId:'approved-slot',assertCurrent:async()=>{active=false;}}),/SELECTION_DENIED/);
 assert.equal(writes,0);active=true;
 assert.equal(await port.uploadOriginal({grant:grant(),slotId:'approved-slot',assertCurrent:async()=>{}}),'TEST_ONLY');assert.equal(writes,1);
});

// Anchors only; the real private FDW gateway bytes are verified separately by its existing fixture.
const anchors=String.raw`const fdwService='http://127.0.0.1:14174';
const url=new URL(req.url,gatewayBase),path=url.pathname,method=req.method;
const landing={location:'/auth/complete'};
if(!p||p.expires<Date.now()||!same(url.searchParams.get('state'),p.state)||!url.searchParams.get('code'))return abort(res,'OIDC_CALLBACK_STATE_INVALID');
if(!safeForward(path,method))return undefined;
if(['POST','PATCH'].includes(method)){}
if(['POST','PATCH'].includes(method)){}
const headers={authorization:'Bearer '+item.session.token,'x-fdw-tenant-ref':JSON.stringify({issuer,id:'fdw-local-tenant-a',version:'1'})};
await fetch(fdwService+path+url.search,null);
const result=await upstream.text();if(result.length>1_000_000)return abort(res,'RESPONSE_TOO_LARGE',502);`;
test('exact opt-in leaves existing FDW bearer, CSRF and origin restrictions intact',()=>{
 const cwd=new URL('./contract.mjs',import.meta.url).href;
 const ordinary=deriveGateway(anchors,{},cwd,true,false,profile.field_id);
 const enabled=deriveGateway(anchors,{},cwd,true,false,profile.field_id,null,false,binding);
 assert.ok(!ordinary.includes('customerAdrSourceGatewayRoute'));
 assert.ok(enabled.includes('customerAdrSourceGatewayRoute(method,req.url,customerAdrEdge)'));
 assert.ok(enabled.includes("req.headers.origin!==gatewayBase"));
 assert.ok(enabled.includes("authorization:'Bearer '+item.session.token"));
 assert.ok(enabled.includes('isManager?managerService:fdwService'));
 assert.throws(()=>deriveGateway(anchors,{},cwd,true,false,null,null,false,binding),/TEST_ONLY_BINDING_INVALID/);
});

test('actual local Manager launcher refuses scientific port without an independently admitted original entry',async()=>{
 const {mkdtemp,writeFile,rm}=await import('node:fs/promises'),{join}=await import('node:path'),{tmpdir}=await import('node:os');
 const {startManagerLocal}=await import('./manager-local.mjs');
 const dir=await mkdtemp(join(tmpdir(),'geox-adr-launcher-contract-'));
 const old=process.env.GEOX_E2E01_CONFIG;
 const file=join(dir,'config.json'),ownerPolicy=join(dir,'policy.json');
 const activePolicy={...policy,expires_at:new Date(Date.now()+60_000).toISOString()};
 const launch={...config,fdwKit:join(dir,'no-fdw-required-for-refusal'),ownerPolicy,r2CustomerAdrSourceGateway:{...binding,valid_until:new Date(Date.now()+30_000).toISOString()}};
 const nativeBackend={mode:'TEST_ONLY',resolveGrant:()=>null,uploadOriginal:()=>{throw Error('unexpected-upload');},readOriginal:()=>{throw Error('unexpected-read');}};
 process.env.GEOX_E2E01_CONFIG=file;
 try{
  await writeFile(ownerPolicy,JSON.stringify(activePolicy));
  await writeFile(file,JSON.stringify({...launch,r2CustomerAdrSourceGateway:undefined}));
  await assert.rejects(startManagerLocal({resolveVerifiedReviewedSowing:()=>null}),/REVIEWED_PROJECTION_REQUIRES_ADMITTED_ENTRY/);
  await assert.rejects(startManagerLocal({resolveVerifiedPhosphorusPdfLabel:()=>null}),/PDF_LABEL_REQUIRES_ADMITTED_ENTRY/);
  await assert.rejects(startManagerLocal({customerAdrBackend:nativeBackend}),/MANAGER_ENTRY_OPT_IN_REQUIRED/);
  await assert.rejects(startManagerLocal({admittedIrrigation:{testOnly:true,readInputs:()=>null}}),/IRRIGATION_TRUSTED_TEST_ONLY_COMPOSITION_REQUIRED/);
  await assert.rejects(startManagerLocal({admittedIrrigation:{testOnly:true,select:()=>null,readInputs:()=>null}}),err=>err.code==='ENOENT'&&err.path.endsWith('/.local/runtime-config.json'));
  await writeFile(file,JSON.stringify(launch));
  await assert.rejects(startManagerLocal(),/NATIVE_BACKEND_REQUIRED/);
  await assert.rejects(startManagerLocal({customerAdrBackend:nativeBackend,resolveVerifiedReviewedSowing:{}}),/REVIEWED_PROJECTION_REQUIRES_ADMITTED_ENTRY/);
  await assert.rejects(startManagerLocal({customerAdrBackend:nativeBackend,resolveVerifiedPhosphorusPdfLabel:{}}),/PDF_LABEL_REQUIRES_ADMITTED_ENTRY/);
  // Valid composition advances to the existing independent FDW readiness check, not an alternate auth flow.
  await assert.rejects(startManagerLocal({customerAdrBackend:nativeBackend,resolveVerifiedReviewedSowing:()=>null}),err=>err.code==='ENOENT'&&err.path.endsWith('/.local/runtime-config.json'));
 }finally{
  if(old===undefined)delete process.env.GEOX_E2E01_CONFIG;else process.env.GEOX_E2E01_CONFIG=old;
  await rm(dir,{recursive:true,force:true});
 }
});

test('PDF source edge is explicit, separately pinned and never reuses a structured slot',async()=>{
 const hash='a'.repeat(64),pdfSlot={slotId:'approved-pdf-slot',expected_sha256:hash},path=base+'/pdf-originals/'+pdfSlot.slotId;
 assert.equal(customerAdrSourceGatewayRoute('GET',base+'/pdf-admission',binding,clock),false);
 assert.equal(customerAdrSourceGatewayRoute('POST',path,binding,clock),false);
 const pdfConfig={...config,r2CustomerAdrSourceGateway:{...binding,pdf_slots:[pdfSlot]}};
 const edge=customerAdrLocalGatewayBinding(pdfConfig,profile,policy,clock);
 assert.equal(customerAdrSourceGatewayRoute('GET',base+'/pdf-admission',edge,clock),true);
 assert.equal(customerAdrSourceGatewayRoute('GET',base+'/pdf-originals',edge,clock),true);
 assert.equal(customerAdrSourceGatewayRoute('POST',path+'/draft-claims',edge,clock),false);
 assert.equal(customerAdrSourceGatewayRoute('POST',path,edge,clock),true);
 assert.equal(customerAdrSourceGatewayRoute('GET',path+'?x=1',edge,clock),false);
 assert.equal(customerAdrSourceGatewayRoute('POST',base+'/pdf-originals/approved-slot',edge,clock),false);
 assert.equal(customerAdrSourceGatewayRoute('POST',base+'/originals/approved-pdf-slot',edge,clock),false);
 assert.equal(customerAdrSourceGatewayRoute('POST',path,edge,()=>Date.parse(until)),false);
 for(const row of [{...pdfSlot,slotId:'approved-slot'},{...pdfSlot,expected_sha256:'invalid'}])
  assert.throws(()=>customerAdrLocalGatewayBinding({...pdfConfig,r2CustomerAdrSourceGateway:{...edge,pdf_slots:[row]}},profile,policy,clock),/BINDING_INVALID/);
 let writes=0,active=true;
 const a={issuer,subject:'fixture-manager',principal_kind:'HUMAN',membership_status:'ACTIVE',canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef};
 const grant={subject:a.subject,organization_id:profile.organizationRef.id,tenant_id:profile.scope.tenant_id,source_ref:{id:'independent-pdf-source-grant'},action:'INTAKE_PDF_ORIGINAL'};
 const backend={mode:'TEST_ONLY',async resolveGrant(){return grant;},async uploadOriginal(){throw Error('WRONG_TEXT_PORT');},async readOriginal(){throw Error('WRONG_TEXT_PORT');}};
 assert.throws(()=>composeCustomerAdrLocalAdmission({binding:edge,profile,clock,readCurrentBinding:()=>edge,backend}),/PDF_NATIVE_BACKEND_REQUIRED/);
 const admitted=composeCustomerAdrLocalAdmission({binding:edge,profile,clock,readCurrentBinding:()=>active?edge:null,backend:{...backend,pdfOriginals:{async uploadOriginal(input){await input.assertCurrent();writes++;return 'TEST_ONLY';},async readOriginal(){throw Error('READ_NOT_AUTHORIZED');}}}});
 assert.deepEqual(admitted.pdfOriginals.slots,[pdfSlot]);
 await assert.rejects(admitted.pdfOriginals.uploadOriginal({grant:{...grant,action:'INTAKE_ORIGINAL'},slotId:pdfSlot.slotId,assertCurrent:async()=>{}}),/SELECTION_DENIED/);
 await assert.rejects(admitted.pdfOriginals.uploadOriginal({grant,slotId:'approved-slot',assertCurrent:async()=>{}}),/SELECTION_DENIED/);
 await assert.rejects(admitted.pdfOriginals.uploadOriginal({grant,slotId:pdfSlot.slotId,assertCurrent:async()=>{active=false;}}),/SELECTION_DENIED/);
 assert.equal(writes,0);active=true;
 assert.equal(await admitted.pdfOriginals.uploadOriginal({grant,slotId:pdfSlot.slotId,assertCurrent:async()=>{}}),'TEST_ONLY');assert.equal(writes,1);
 const draftEdge=customerAdrLocalGatewayBinding({...pdfConfig,r2CustomerAdrSourceGateway:{...edge,pdf_draft_enabled:true}},profile,policy,clock);
 assert.equal(customerAdrSourceGatewayRoute('GET',base+'/pdf-draft-admission',draftEdge,clock),true);
 assert.equal(customerAdrSourceGatewayRoute('POST',path+'/draft-claims',draftEdge,clock),true);
 assert.equal(customerAdrSourceGatewayRoute('POST',path+'/draft-claims?x=1',draftEdge,clock),false);
 assert.equal(customerAdrSourceGatewayRoute('POST',base+'/pdf-originals/approved-slot/draft-claims',draftEdge,clock),false);
 assert.equal(customerAdrSourceGatewayRoute('POST',path+'/draft-claims',draftEdge,()=>Date.parse(until)),false);
 assert.throws(()=>composeCustomerAdrLocalAdmission({binding:draftEdge,profile,clock,readCurrentBinding:()=>draftEdge,backend:{...backend,pdfOriginals:{async uploadOriginal(){},async readOriginal(){}}}}),/PDF_DRAFT_NATIVE_BACKEND_REQUIRED/);
 const draftAdmitted=composeCustomerAdrLocalAdmission({binding:draftEdge,profile,clock,readCurrentBinding:()=>draftEdge,backend:{...backend,pdfOriginals:{async uploadOriginal(){},async readOriginal(){},async draftClaims(args){await args.assertCurrent();return args.page;}}}});
 await assert.rejects(draftAdmitted.pdfOriginals.draftClaims({grant,slotId:pdfSlot.slotId,page:1,assertCurrent:async()=>{}}),/SELECTION_DENIED/);
 assert.equal(await draftAdmitted.pdfOriginals.draftClaims({grant:{...grant,action:'DRAFT_PDF_CLAIMS'},slotId:pdfSlot.slotId,page:1,assertCurrent:async()=>{}}),1);

});

test('only the explicitly admitted PDF POST gets the bounded larger gateway envelope',()=>{
 const edge=customerAdrLocalGatewayBinding({...config,r2CustomerAdrSourceGateway:{...binding,pdf_slots:[{slotId:'approved-pdf-slot',expected_sha256:'a'.repeat(64)}]}},profile,policy,clock);
 const source=anchors+"\nlet bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>200_000)return abort(res,'REQUEST_TOO_LARGE',413);}";
 const cwd=new URL('./contract.mjs',import.meta.url).href;
 const legacy=deriveGateway(source,{},cwd,true,false,profile.field_id,null,false,binding);
 assert.ok(legacy.includes("bytes>200_000"));
 const pdf=deriveGateway(source,{},cwd,true,false,profile.field_id,null,false,edge);
 assert.ok(pdf.includes("isManager&&method==='POST'&&(path.startsWith('/api/v1/manager/customer-adr-sources/pdf-originals/')&&!path.endsWith('/draft-claims')||path.startsWith('/api/v1/manager/customer-adr-sources/pdf-registrations/'))&&customerAdrSourceGatewayRoute(method,req.url,customerAdrEdge)?2797228:200_000"));
 assert.ok(pdf.includes("req.headers.origin!==gatewayBase"));
});

test('approved source registration uses a named source selection instead of an engineer-pinned file hash',async()=>{
 const source={selectionId:'approved-source',display_name:'Approved isolated source'},path=base+'/pdf-registrations/'+source.selectionId;
 const edge=customerAdrLocalGatewayBinding({...config,r2CustomerAdrSourceGateway:{...binding,slots:[],pdf_registration_sources:[source]}},profile,policy,clock);
 assert.equal(customerAdrSourceGatewayRoute('GET',base+'/pdf-registration-admission',binding,clock),false);
 assert.equal(customerAdrSourceGatewayRoute('GET',base+'/pdf-registration-admission',edge,clock),true);
 assert.equal(customerAdrSourceGatewayRoute('POST',path,edge,clock),true);
 assert.equal(customerAdrSourceGatewayRoute('POST',base+'/pdf-registrations/other-source',edge,clock),false);
 assert.equal(customerAdrSourceGatewayRoute('POST',path+'?field_id=other',edge,clock),false);
 assert.equal(customerAdrSourceGatewayRoute('POST',path,edge,()=>Date.parse(until)),false);
 const a={issuer,subject:'fixture-manager',principal_kind:'HUMAN',membership_status:'ACTIVE',canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef};
 const grant={subject:a.subject,organization_id:profile.organizationRef.id,tenant_id:profile.scope.tenant_id,source_ref:{id:'independent-register-source-grant'},action:'REGISTER_PDF_ORIGINAL'};
 const backend={mode:'TEST_ONLY',async resolveGrant(){return grant;},async uploadOriginal(){throw Error('WRONG_TEXT_PORT');},async readOriginal(){throw Error('WRONG_TEXT_PORT');}};
 assert.throws(()=>composeCustomerAdrLocalAdmission({binding:edge,profile,clock,readCurrentBinding:()=>edge,backend}),/PDF_REGISTRATION_NATIVE_BACKEND_REQUIRED/);
 let writes=0;const admitted=composeCustomerAdrLocalAdmission({binding:edge,profile,clock,readCurrentBinding:()=>edge,backend:{...backend,pdfRegistration:{async preflight(x){await x.assertCurrent();return 'TEST_ONLY';},async registerOriginal(x){await x.assertCurrent();writes++;return x.readBytes();},async listOriginals(){return [];},async draftClaims(){return 'TEST_ONLY';}}}});
 await assert.rejects(admitted.pdfRegistration.registerOriginal({grant:{...grant,action:'INTAKE_PDF_ORIGINAL'},sourceSelection:source.selectionId,readBytes:()=>assert.fail('denied before bytes'),assertCurrent:async()=>{}}),/SELECTION_DENIED/);
 await assert.rejects(admitted.pdfRegistration.registerOriginal({grant,sourceSelection:'other-source',readBytes:()=>assert.fail('denied before bytes'),assertCurrent:async()=>{}}),/SELECTION_DENIED/);
 assert.equal(writes,0);assert.equal(await admitted.pdfRegistration.registerOriginal({grant,sourceSelection:source.selectionId,readBytes:()=>2,assertCurrent:async()=>{}}),2);assert.equal(writes,1);
});

test('explicit ADR source route can target a currently authorized non-anchor field, not an arbitrary directory entry',async()=>{
 const primary=profile.field_id,secondary='field_customer_'+hash('geox.customer.secondary.v1|'+primary.slice('field_customer_'.length)).slice(0,32),third='field_customer_'+'c'.repeat(32);
 const science=['READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS','READ_DECISION_BASIS','CAPTURE_DECISION_BASIS'];
 const scienceEnd=new Date(clock()+15000).toISOString();
 const row={field_id:third,farm_id:'independent-farm',status:'ACTIVE',approval_ref:'third-land',valid_until:until,science_access:{status:'ACTIVE',approval_ref:'third-science',valid_until:scienceEnd}};
 let live={...policy,field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM',...science],
  r2_farm_scope:{farm_id:'independent-farm',revision:1,status:'ACTIVE',approval_ref:'farm-scope',valid_until:until,field_ids:[primary,secondary],second_access:{status:'ACTIVE',actions:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM',...science],approval_ref:'second-science',valid_until:until}},
  r2_independent_farm_setup:{mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'farm-setup',valid_until:until,actions:['CONFIRM_FARM_DIRECTORY']},r2_additional_field_reads:[row]};
 const multi=customerWorkspaceProfile(live,subject);
 const configFor=fid=>({...config,r2CustomerAdrSourceGateway:{...binding,field_id:fid,valid_until:scienceEnd}});
 for(const fid of [secondary,third]){
  const edge=customerAdrLocalGatewayBinding(configFor(fid),multi,live,clock);assert.equal(edge.field_id,fid);
  const derived=deriveGateway(anchors,{},new URL('./contract.mjs',import.meta.url).href,true,false,primary,secondary,true,edge,[third],[],[],[],[],[third]);
  assert(derived.includes('customerAdrSourceGatewayRoute(method,req.url,customerAdrEdge)'));
 }
 assert.throws(()=>customerAdrLocalGatewayBinding({...configFor(third),r2CustomerAdrSourceGateway:{...configFor(third).r2CustomerAdrSourceGateway,valid_until:until}},multi,live,clock),/BINDING_INVALID/);
 assert.throws(()=>customerAdrLocalGatewayBinding({...configFor(third),r2CustomerAdrSourceGateway:{...configFor(third).r2CustomerAdrSourceGateway,route_approval_ref:row.science_access.approval_ref}},multi,live,clock),/BINDING_INVALID/);
 assert.throws(()=>customerAdrLocalGatewayBinding(configFor('field_customer_'+'d'.repeat(32)),multi,live,clock),/BINDING_INVALID/);
 const edge=customerAdrLocalGatewayBinding(configFor(third),multi,live,clock);
 assert.throws(()=>deriveGateway(anchors,{},new URL('./contract.mjs',import.meta.url).href,true,false,primary,secondary,true,edge,[third]),/BINDING_INVALID/);
 const a={issuer,subject:'fixture-admin',principal_kind:'HUMAN',membership_status:'ACTIVE',canonical_tenant_ref:multi.tenantRef,membership_ref:multi.membershipRef};
 const grant={subject:a.subject,organization_id:multi.organizationRef.id,tenant_id:multi.scope.tenant_id,source_ref:{id:'independent-third-source-grant'},action:'READ_ORIGINAL'};
 let reads=0;
 const backend={mode:'TEST_ONLY',resolveGrant:()=>grant,uploadOriginal(){assert.fail('read-only probe');},async readOriginal(input){await input.assertCurrent();reads++;return 'READ_ONLY';}};
 const port=composeCustomerAdrLocalAdmission({binding:edge,profile:multi,clock,readCurrentBinding:()=>customerAdrLocalGatewayBinding(configFor(third),multi,live,clock),backend});
 assert.equal(await port.resolveGrant({assertion:a,action:'READ_ORIGINAL'}),grant);
 assert.equal(await port.readOriginal({slotId:'approved-slot',grant,assertCurrent:async()=>{}}),'READ_ONLY');
 live={...live,revision:2,r2_additional_field_reads:[{...row,science_access:{...row.science_access,status:'REVOKED'}}]};
 assert.equal(await port.resolveGrant({assertion:a,action:'READ_ORIGINAL'}),null);
 await assert.rejects(port.readOriginal({slotId:'approved-slot',grant,assertCurrent:async()=>{}}),/SELECTION_DENIED/);
 assert.equal(reads,1);
 // A directory entry with only land access cannot become an ADR source route.
 const readOnly={...live,revision:3,r2_additional_field_reads:[{field_id:third,farm_id:'independent-farm',status:'ACTIVE',approval_ref:'third-land',valid_until:until}]};
 assert.throws(()=>customerAdrLocalGatewayBinding(configFor(third),customerWorkspaceProfile(readOnly,subject),readOnly,clock),/BINDING_INVALID/);
});
