import test from 'node:test';
import assert from 'node:assert/strict';
import {computeManagerProductionScienceReferenceV1} from '../../../apps/server/src/domain/agronomy/manager-production-science-reference-v1.mjs';
import {evaluateNlGrainMaizeSowingV1} from '../../../apps/server/src/domain/agronomy/nl-grain-maize-sowing-v1.mjs';
import {directory,field,w123Field,deereField,w123ReferenceEnabled,validatePolicy,scope,issuer,tenant,membership,managerRoute,createBodyAllowed,fieldActions} from './contract.mjs';

test('AWDB transport retry is bounded per TEST_ONLY cycle and excludes permanent or identity failures',()=>{
 const timeout=new DOMException('The operation was aborted due to timeout','TimeoutError');
 assert.deepEqual(classifyAwdbTransportFailureV1(timeout,{watch:false,retry_count:0}),{classification:'RETRYABLE',retry_count:1});
 assert.deepEqual(classifyAwdbTransportFailureV1(timeout,{watch:false,retry_count:1}),{classification:'PROCESS_FATAL',retry_count:1});
 assert.deepEqual(classifyAwdbTransportFailureV1(new Error('AWDB_HTTP_STATUS:503'),{watch:false,retry_count:0}),{classification:'RETRYABLE',retry_count:1});
 assert.deepEqual(classifyAwdbTransportFailureV1(new Error('AWDB_HTTP_STATUS:404'),{watch:false,retry_count:0}),{classification:'PROCESS_FATAL',retry_count:0});
 assert.deepEqual(classifyAwdbTransportFailureV1(new Error('SCOPE_MISMATCH'),{watch:false,retry_count:0}),{classification:'PROCESS_FATAL',retry_count:0});
 assert.deepEqual(classifyAwdbTransportFailureV1(new Error('fetch failed'),{watch:true,retry_count:0}),{classification:'RETRYABLE',retry_count:0});
});

import {classifyAwdbTransportFailureV1} from './awdb-retry-policy.mjs';
const subject='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', a={issuer,subject,principal_kind:'HUMAN',membership_status:'ACTIVE',mapping_version:'fdw-local-mapping-v1',canonical_tenant_ref:tenant,membership_ref:membership};
const p={schema:'geox.local-owner-land-grants.e2e01.v1',decision:'AUTHORIZE_BOUNDED_MANAGER_INTEGRATION',subject,revision:1,phase:'PREWRITE',create_status:'REVOKED',field_grants:[]};
test('exact path and method; no action or scope escape',()=>{
 assert(managerRoute('POST','/api/v1/manager/fields'));assert(managerRoute('PUT','/api/v1/manager/fields/'+field));
 for(const path of ['/api/v1/fields','/api/v1/manager/fields/other','/api/v1/manager/fields?tenant_id=x','/api/v1/manager/fields/'+field+'/historical-forecast','/api/v1/ao-act/tasks'])assert(!managerRoute('POST',path));
 assert(createBodyAllowed({field_id:field,name:'x'}));assert(!createBodyAllowed({field_id:'other',name:'x'}));assert(!createBodyAllowed({field_id:field,tenant_id:'other',name:'x'}));
});
test('explicit local owner grants independent of creation; revocation and cross tenant',async()=>{
 let policy=structuredClone(p),exists=false;
 const d=directory(()=>policy,subject,async()=>exists);
 const get=(assertion,field_id,action)=>d.resolveLandGrant({assertion,field_id,action});
 assert.equal(await get(a,null,'CREATE_FIELD'),null);
 assert.deepEqual((await d.resolveLandInventory({assertion:a})).grants,[]);
 policy={...policy,phase:'PREWRITE',create_status:'ACTIVE',revision:2};
 const g=await get(a,null,'CREATE_FIELD');assert.equal(g.tenant_id,scope.tenant_id);
 assert.equal(await get({...a,canonical_tenant_ref:{...tenant,id:'other'}},null,'CREATE_FIELD'),null);
 assert.equal(await get({...a,subject:'other'},null,'CREATE_FIELD'),null);
 policy={...policy,create_status:'REVOKED',revision:3};assert.equal(await get(a,null,'CREATE_FIELD'),null);
 policy={...policy,phase:'CREATE',create_status:'ACTIVE',revision:4};
 exists=true;assert.equal(await get(a,field,'READ_FIELD_GEOMETRY'),null);
 policy={...policy,phase:'FIELD',create_status:'REVOKED',field_grants:[...fieldActions],revision:3};
 assert.equal(await get(a,null,'CREATE_FIELD'),null);assert.equal((await get(a,field,'UPDATE_FIELD')).field_id,field);
 assert.equal(await get(a,'other','UPDATE_FIELD'),null);
 policy={...policy,field_grants:[],revision:4};assert.equal(await get(a,field,'UPDATE_FIELD'),null);
});


test('existing directory denies grants and inventory when owner policy changes during field existence check',async()=>{
 const active={...p,phase:'FIELD',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY','UPDATE_FIELD'],r2_w123_test_field:{field_id:w123Field,status:'ACTIVE',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY','UPDATE_FIELD']}};
 for(const [fid,action] of [[field,'READ_FIELD_GEOMETRY'],[field,'UPDATE_FIELD'],[w123Field,'READ_FIELD_GEOMETRY'],[w123Field,'UPDATE_FIELD']]){
  let policy=structuredClone(active);
  const d=directory(()=>policy,subject,async()=>{policy={...policy,revision:2,field_grants:[],r2_w123_test_field:{...policy.r2_w123_test_field,status:'REVOKED',field_grants:[]}};return true;},Date.now,true);
  assert.equal(await d.resolveLandGrant({assertion:a,field_id:fid,action}),null);
 }
 for(const changedAt of [field,w123Field]){
  let policy=structuredClone(active);
  const d=directory(()=>policy,subject,async fid=>{if(fid===changedAt)policy={...policy,revision:2,field_grants:[],r2_w123_test_field:{...policy.r2_w123_test_field,status:'REVOKED',field_grants:[]}};return true;},Date.now,true);
  assert.equal(await d.resolveLandInventory({assertion:a}),null);
 }
 // A same-revision content change is also denied; revision alone is not sufficient.
 let policy=structuredClone(active);
 const changed=directory(()=>policy,subject,async()=>{policy={...policy,field_grants:[]};return false;},Date.now,true);
 assert.equal(await changed.resolveLandInventory({assertion:a}),null);
 // Stable policy still permits only the explicitly granted fields/actions.
 policy=structuredClone(active);
 const stable=directory(()=>policy,subject,async()=>true,Date.now,true);
 assert.deepEqual((await stable.resolveLandInventory({assertion:a})).grants.map(g=>g.field_id),[field,w123Field]);
 assert.equal(await stable.resolveLandGrant({assertion:a,field_id:'foreign',action:'READ_FIELD_GEOMETRY'}),null);
 assert.equal(await stable.resolveLandGrant({assertion:a,field_id:field,action:'READ_FIELD_WORK_RECORD'}),null);
 assert.equal((await stable.resolveLandGrant({assertion:a,field_id:field,action:'UPDATE_FIELD'})).field_id,field);
});

import {deriveGateway} from './gateway-derive.mjs';
test('gateway derivation preserves literal replacement bytes and imports actual route contract',()=>{
 const source=[
 "const fdwService='http://127.0.0.1:14174';",
 "const url=new URL(req.url,gatewayBase),path=url.pathname,method=req.method;",
 "location:'/auth/complete'",
 "if(!p||p.expires<Date.now()||!same(url.searchParams.get('state'),p.state)||!url.searchParams.get('code'))return abort(res,'OIDC_CALLBACK_STATE_INVALID');",
 "!safeForward(path,method)",
 "['POST','PATCH'].includes(method)",
 "['POST','PATCH'].includes(method)",
 "const headers={authorization:'Bearer '+item.session.token,'x-fdw-tenant-ref':JSON.stringify({issuer,id:'fdw-local-tenant-a',version:'1'})};",
 "fetch(fdwService+path+url.search,",
 "const result=await upstream.text();if(result.length>1_000_000)return abort(res,'RESPONSE_TOO_LARGE',502);"
 ].join('\n');
 const result=deriveGateway(source,{'/manager':"C:/test/$'/$&/index.html"},'file:///C:/test/contract.mjs');
 assert(result.includes(JSON.stringify({'/manager':"C:/test/$'/$&/index.html"})));
 assert(result.includes('import {managerRoute,field} from "file:///C:/test/contract.mjs";'));
 assert(!result.includes("['POST','PATCH'].includes(method)"));
 assert.equal(result.split("['POST','PATCH','PUT'].includes(method)").length,3);
 assert(result.includes('fetch((isManager?managerService:fdwService)+path+url.search,'));
 const r2Map=deriveGateway(source,{},'file:///contract.mjs',true);
 assert(r2Map.includes("img-src 'self' data: https://tile.openstreetmap.org https://service.pdok.nl https://tiles.maps.eox.at https://imagery.nationalmap.gov; connect-src 'self' https://service.pdok.nl https://api.pdok.nl https://photon.komoot.io;"));
 assert(!r2Map.includes("img-src *"));assert(!r2Map.includes("connect-src *"));
 const primary='field_customer_'+'a'.repeat(32), secondary='field_customer_'+'b'.repeat(32);
 const oldCustomer=deriveGateway(source,{},'file:///contract.mjs',true,false,primary);
 assert(oldCustomer.includes(`customerWorkspaceRoute(method,req.url,"${primary}")`));
 assert(oldCustomer.includes("if(!p||p.expires<Date.now()||!same(url.searchParams.get('state'),p.state)||!url.searchParams.get('code'))"));
 assert(oldCustomer.includes("res.writeHead(403,{'content-type':'text/html; charset=utf-8',...noCache"));
 assert(oldCustomer.includes('/auth/login'));
 assert(oldCustomer.includes("return abort(res,'OIDC_CALLBACK_STATE_INVALID');"));
 assert(!r2Map.includes('登录会话已失效'));
 assert.throws(()=>deriveGateway(source.replace("return abort(res,'OIDC_CALLBACK_STATE_INVALID');",""),{},'file:///contract.mjs',true,false,primary),/GATEWAY_SOURCE_ANCHOR_MISMATCH/);
 const two=deriveGateway(source,{},'file:///contract.mjs',true,false,primary,secondary);
 assert(two.includes('import {customerWorkspaceStructuralRoute,field} from "file:///contract.mjs";'));
 assert(two.includes(`customerWorkspaceStructuralRoute(method,req.url,"${primary}","${secondary}")`));
 const third='field_customer_'+'c'.repeat(32);
 const three=deriveGateway(source,{},'file:///contract.mjs',true,false,primary,secondary,true,null,[third]);
 assert(three.includes(`customerWorkspaceStructuralRoute(method,req.url,"${primary}","${secondary}",true,["${third}"])`));
 const threeDraft=deriveGateway(source,{},'file:///contract.mjs',true,false,primary,secondary,true,null,[third],[third]);
 assert(threeDraft.includes(`customerWorkspaceStructuralRoute(method,req.url,"${primary}","${secondary}",true,["${third}"],["${third}"])`));
 assert.throws(()=>deriveGateway(source,{},'file:///contract.mjs',true,false,primary,secondary,true,null,[third],[secondary]),/ADDITIONAL_GATEWAY_WRITE_SCOPE_INVALID/);
 const threeWork=deriveGateway(source,{},'file:///contract.mjs',true,false,primary,secondary,true,null,[third],[],[],[third]);
 assert(threeWork.includes('customerWorkspaceStructuralRoute(method,req.url,'+JSON.stringify(primary)+','+JSON.stringify(secondary)+',true,'+JSON.stringify([third])+',[],[],'+JSON.stringify([third])+')'));
 assert.throws(()=>deriveGateway(source,{},'file:///contract.mjs',true,false,primary,secondary,true,null,[third],[],[],[secondary]),/ADDITIONAL_GATEWAY_WORK_SCOPE_INVALID/);
 const threeOperating=deriveGateway(source,{},'file:///contract.mjs',true,false,primary,secondary,true,null,[third],[third],[],[third],[third]);
 assert(threeOperating.includes('customerWorkspaceStructuralRoute(method,req.url,'+JSON.stringify(primary)+','+JSON.stringify(secondary)+',true,'+JSON.stringify([third])+','+JSON.stringify([third])+',[],'+JSON.stringify([third])+','+JSON.stringify([third])+')'));
 assert.throws(()=>deriveGateway(source,{},'file:///contract.mjs',true,false,primary,secondary,true,null,[third],[],[],[],[third]),/ADDITIONAL_GATEWAY_OPERATING_SCOPE_INVALID/);
 const threeScience=deriveGateway(source,{},'file:///contract.mjs',true,false,primary,secondary,true,null,[third],[],[],[],[],[third]);
 assert(threeScience.includes('customerWorkspaceStructuralRoute(method,req.url,'+JSON.stringify(primary)+','+JSON.stringify(secondary)+',true,'+JSON.stringify([third])+',[],[],[],[],'+JSON.stringify([third])+')'));
 assert.throws(()=>deriveGateway(source,{},'file:///contract.mjs',true,false,primary,secondary,true,null,[third],[],[],[],[],[secondary]),/ADDITIONAL_GATEWAY_SCIENCE_SCOPE_INVALID/);
 const threeResource=deriveGateway(source,{},'file:///contract.mjs',true,false,primary,secondary,true,null,[third],[],[],[],[],[],[third]);
 assert(threeResource.includes('customerWorkspaceStructuralRoute(method,req.url,'+JSON.stringify(primary)+','+JSON.stringify(secondary)+',true,'+JSON.stringify([third])+',[],[],[],[],[],'+JSON.stringify([third])+')'));
 assert.throws(()=>deriveGateway(source,{},'file:///contract.mjs',true,false,primary,secondary,true,null,[third],[],[],[],[],[],[secondary]),/ADDITIONAL_GATEWAY_RESOURCE_SCOPE_INVALID/);
 const threeMeasure=deriveGateway(source,{},'file:///contract.mjs',true,false,primary,secondary,true,null,[third],[third],[],[],[],[third],[],[third]);
 assert(threeMeasure.includes('customerWorkspaceStructuralRoute(method,req.url,'+JSON.stringify(primary)+','+JSON.stringify(secondary)+',true,'+JSON.stringify([third])+','+JSON.stringify([third])+',[],[],[],'+JSON.stringify([third])+',[],'+JSON.stringify([third])+')'));
 assert.throws(()=>deriveGateway(source,{},'file:///contract.mjs',true,false,primary,secondary,true,null,[third],[],[],[],[],[third],[],[third]),/ADDITIONAL_GATEWAY_MEASURE_SCOPE_INVALID/);


 assert.throws(()=>deriveGateway(source,{},'file:///contract.mjs',true,false,primary,secondary,false,null,[third]),/ADDITIONAL_GATEWAY_SCOPE_INVALID/);
 assert.throws(()=>deriveGateway(source,{},'file:///contract.mjs',true,false,primary,secondary,true,null,[primary]),/ADDITIONAL_GATEWAY_SCOPE_INVALID/);
 assert.throws(()=>deriveGateway(source,{},'file:///contract.mjs',true,false,primary,primary),/SECONDARY_GATEWAY_SCOPE_INVALID/);
 assert.throws(()=>deriveGateway(source.replace("location:'/auth/complete'",""),{},'file:///contract.mjs'),/GATEWAY_SOURCE_ANCHOR_MISMATCH/);
});

import {qualifyAcceptedAdapter} from './fdw-adapter-binding.mjs';
import {hash as sourceHash} from './contract.mjs';
test('accept only the exact previously qualified FDW membership fix',()=>{
 const before="prefix\nif (!proof.groups.includes(group)) throw denied('MEMBERSHIP_DENIED');\nsuffix";
 const after="prefix\nif (!proof.groups.includes(group)) return {status:'DENIED'};\nsuffix";
 assert(qualifyAcceptedAdapter(after,sourceHash(before)));
 assert(qualifyAcceptedAdapter(after.replaceAll('\n','\r\n')+'\r\n',sourceHash(before)));
 assert(!qualifyAcceptedAdapter(before,sourceHash(before)));
 assert(!qualifyAcceptedAdapter(after.replace('suffix','changed'),sourceHash(before)));
 assert(!qualifyAcceptedAdapter(after+'\n'+after,sourceHash(before)));
});

import {diagnosticPorts} from './authority-diagnostic.mjs';
test('diagnostic wrapper preserves actual port results and errors without credentials',async()=>{
 const events=[], ctx={}, error=Object.assign(new Error('private'),{code:'RESOURCE_ACCESS_DENIED'});
 const ident={kind:'FORMAL_PROVIDER_NEUTRAL_IDENTITY',async verify(){return ctx},authorize(){return {...a,credential_ref:'a'.repeat(64),valid_until:new Date(Date.now()+10000).toISOString()}},authorizeResource(){throw error},invalidate(x){assert.equal(x,ctx)}};
 const grants={async resolveLandGrant(){return null},async resolveLandInventory(){return {grants:[]}}};
 const d=diagnosticPorts(ident,grants,subject,()=>p,x=>events.push(x));
 assert.equal(await d.identity.verify('private',tenant),ctx);assert.equal(d.identity.authorize(ctx).subject,subject);
 assert.throws(()=>d.identity.authorizeResource(ctx,{action:'CREATE_FIELD'}),x=>x===error);
 assert.equal(await d.grants.resolveLandGrant({}),null);d.identity.invalidate(ctx);
 assert.equal(events.find(x=>x.stage==='FDW_CREATE_CAPABILITY').code,'RESOURCE_ACCESS_DENIED');
 assert(!JSON.stringify(events).includes('private'));assert(!JSON.stringify(events).includes(subject));assert(!JSON.stringify(events).includes('a'.repeat(64)));
});

test('A07 evidence is exact GET only; native assessment preserves POST',()=>{
 const r='/api/v1/manager/fields/'+field+'/crop-reviews/review-1';
 for(const suffix of ['/scientific-result','/knowledge-evidence']){
  assert(managerRoute('GET',r+suffix));
  for(const method of ['POST','PUT','PATCH','DELETE','HEAD'])assert(!managerRoute(method,r+suffix));
  for(const path of [r+suffix+'/extra',r+suffix+'?tenant_id=x',r+suffix+'%2f',r+suffix+'x',r.replace(field,'other')+suffix,r.replace('review-1','..')+suffix])assert(!managerRoute('GET',path));
 }
 assert(managerRoute('GET',r+'/native-assessment'));assert(managerRoute('POST',r+'/native-assessment'));
});


test('P4 followup native endpoint uses exact field, review and GET/POST only',()=>{
 const r='/api/v1/manager/fields/'+field+'/crop-reviews/review-1/followups';
 for(const method of ['GET','POST'])assert(managerRoute(method,r));
 for(const method of ['PUT','PATCH','DELETE','HEAD','OPTIONS'])assert(!managerRoute(method,r));
 for(const path of [r+'/extra',r+'?tenant_id=x',r+'%2f',r.replace(field,'other'),r.replace('review-1','..'),r.replace('review-1','other/child')])for(const method of ['GET','POST'])assert(!managerRoute(method,path));
 assert(!managerRoute('POST','/api/v1/ao-act/tasks'));
});

test('manager climate context is scoped read-only',()=>{const path='/api/v1/manager/fields/field_geox_e2e01_001/crop-reviews/review-no-soil/climate-context';assert.equal(managerRoute('GET',path),true);assert.equal(managerRoute('POST',path),false);assert.equal(managerRoute('GET',path+'?manifest_ref=forged'),false);assert.equal(managerRoute('GET',path.replace('field_geox_e2e01_001','foreign')),false);});

test('T14 route admits only manager GET with no caller scope',()=>{
 assert.equal(managerRoute('GET','/api/v1/manager/fields/field_geox_e2e01_001/customer-native-twin'),true);
 assert.equal(managerRoute('POST','/api/v1/manager/fields/field_geox_e2e01_001/customer-native-twin'),false);
 assert.equal(managerRoute('GET','/api/v1/manager/fields/field_geox_e2e01_001/customer-native-twin?season_id=caller'),false);
});


test('M10 exact-field scenario calculation POST only; no query, alternate field or action route',()=>{
 const p='/api/v1/manager/fields/'+field+'/customer-native-twin/scenarios';
 assert(managerRoute('POST',p));
 for(const m of ['GET','PUT','PATCH','DELETE','HEAD','OPTIONS'])assert(!managerRoute(m,p));
 for(const x of [p+'/extra',p+'?tenant_id=x',p+'%2f',p.replace(field,'foreign'),p.replace(field,'..'),p.replace('/scenarios','/execute'),'/api/v1/ao-act/tasks'])assert(!managerRoute('POST',x));
 assert(managerRoute('GET',p.replace('/scenarios','')));assert(!managerRoute('POST',p.replace('/scenarios','')));
});


test('bounded research response cap only for the admitted exact GET',()=>{
 const p='/api/v1/manager/fields/'+field+'/research-scenarios';
 const denied=['POST','PUT','PATCH','DELETE','HEAD','OPTIONS'];assert(managerRoute('GET',p));for(const m of denied)assert(!managerRoute(m,p));
 for(const x of [p+'?field_id=other',p+'/extra',p+'%2f',p.replace(field,'foreign')])assert(!managerRoute('GET',x));
 // Derive from the actual candidate source, not a second copy of its cap predicate.
 const source=["const fdwService='http://127.0.0.1:14174';","const url=new URL(req.url,gatewayBase),path=url.pathname,method=req.method;","location:'/auth/complete'","!safeForward(path,method)","['POST','PATCH'].includes(method)","['POST','PATCH'].includes(method)","const headers={authorization:'Bearer '+item.session.token,'x-fdw-tenant-ref':JSON.stringify({issuer,id:'fdw-local-tenant-a',version:'1'})};","fetch(fdwService+path+url.search,","const result=await upstream.text();if(result.length>1_000_000)return abort(res,'RESPONSE_TOO_LARGE',502);"].join('\n');
 const derived=deriveGateway(source,{},'file:///contract.mjs');
 const fragment=derived.slice(derived.indexOf('const boundedResearchRead='));assert(fragment.includes('RESPONSE_TOO_LARGE'));const permitted=new Function('isManager','method','req','field','result','Buffer','abort','res',fragment+'\nreturn true;');
 const allowed=(method,path,result)=>permitted(managerRoute(method,path),method,{url:path},field,result,Buffer,()=>false,null);
 const data='x'.repeat(3581358);assert(allowed('GET',p,data));assert(!allowed('GET',p,'x'.repeat(4000001)));assert(!allowed('GET',p,'中'.repeat(1400000)));assert(allowed('GET',p,'x'.repeat(4000000)));
 for(const [m,x] of [['GET',p+'?x=1'],['GET',p.replace(field,'foreign')],['POST',p],['GET',p.replace('/research-scenarios','/geometry')],['GET','/api/bootstrap']]){assert(!allowed(m,x,data));assert(allowed(m,x,'x'.repeat(1000000)));}
});

test('bounded photo envelope applies only to admitted exact R2 production inputs',()=>{
 const p='/api/v1/manager/fields/'+field+'/seasons/season-fixture/production-inputs';
 const source=["const fdwService='http://127.0.0.1:14174';","const url=new URL(req.url,gatewayBase),path=url.pathname,method=req.method;","location:'/auth/complete'","!safeForward(path,method)","['POST','PATCH'].includes(method)","['POST','PATCH'].includes(method)","const headers={authorization:'Bearer '+item.session.token,'x-fdw-tenant-ref':JSON.stringify({issuer,id:'fdw-local-tenant-a',version:'1'})};","if(bytes>200_000)return abort(res,'REQUEST_TOO_LARGE',413);","fetch(fdwService+path+url.search,","const result=await upstream.text();if(result.length>1_000_000)return abort(res,'RESPONSE_TOO_LARGE',502);"].join('\n');
 const derived=deriveGateway(source,{},'file:///contract.mjs',true);
 const guard=derived.split('\n').find(x=>x.includes('5_700_000'));
 const post=new Function('bytes','isManager','method','req','res','abort',guard+'return 200;');
 const read=new Function('isManager','method','req','field','result','Buffer','abort','res',derived.slice(derived.indexOf('const boundedResearchRead='))+'\nreturn 200;');
 const abort=(_r,_code,status)=>status;
 const body=(m,path,n)=>post(n,managerRoute(m,path,true),m,{url:path},{},abort);
 const response=(m,path,n)=>read(managerRoute(m,path,true),m,{url:path},field,'x'.repeat(n),Buffer,abort,{});
 assert.equal(body('POST',p,5_700_000),200);
 assert.equal(body('POST',p,5_700_001),413);
 assert.equal(response('GET',p,6_000_000),200);
 assert.equal(response('GET',p,6_000_001),502);
 for(const path of [p+'?x=1',p+'/extra',p.replace(field,'foreign'),'/api/v1/manager/fields/'+field+'/asset-archive']){
  assert.equal(body('POST',path,200001),413);
  assert.equal(response('GET',path,1000001),502);
 }
 assert.equal(body('GET',p,200001),413);
 assert.equal(response('POST',p,1000001),502);
});

import {cookObserveDirectory,cookScope,cookField,validateCookObservePolicy} from './contract.mjs';
test('Cook station directory requires real assertion plus independent exact Owner land and source grants',async()=>{
 const now=Date.parse('2026-12-05T08:00:00Z'),expires_at='2026-12-06T00:00:00Z';
 let policy={schema:'geox.local-owner-cook-observe.v1',decision:'AUTHORIZE_COOK_STATION_OBSERVE_TEST_ONLY',subject,revision:1,scope:{...cookScope},land:{status:'ACTIVE',action:'READ_FIELD_GEOMETRY',approval_ref:'owner-land-test',expires_at},observation_display:{status:'REVOKED',dataset_id:'usda_awdb_scan_2198_hourly_v1',source_use_policy_ref:'USDA_AWDB_PUBLIC_STATION_TEST_USE_V1',permission:'CANONICAL_OBSERVATION_DISPLAY',approval_ref:'owner-source-test',expires_at}};
 let exists=true;const d=cookObserveDirectory(()=>policy,subject,async()=>exists,()=>now);
 const get=(assertion=a,field_id=cookField,action='READ_FIELD_GEOMETRY')=>d.resolveLandGrant({assertion,field_id,action});
 const asAuthority=g=>({...g,grant_source_ref:g.source_ref,valid_until_ms:Date.parse(g.valid_until)});
 const g=await get();assert.equal(g.field_id,cookField);assert.equal(g.tenant_id,cookScope.tenant_id);assert.equal((await d.resolveLandInventory({assertion:a})).grants.length,1);
 assert.deepEqual(await d.resolveDisplayGrants(asAuthority(g)),[]);
 for(const action of ['CREATE_FIELD','UPDATE_FIELD','READ_SOIL_DOCUMENT','REQUEST_CROP_REVIEW','READ_CROP_REVIEW'])assert.equal(await get(a,cookField,action),null);
 assert.equal(await get(a,field),null);assert.equal(await get({...a,subject:'other'}),null);assert.equal(await get({...a,membership_status:'REVOKED'}),null);assert.equal(await get({...a,canonical_tenant_ref:{...tenant,id:'other'}}),null);
 policy={...policy,revision:2,observation_display:{...policy.observation_display,status:'ACTIVE'}};
 assert.deepEqual(await d.resolveDisplayGrants(asAuthority(g)),[]);
 const fresh=asAuthority(await get());const display=await d.resolveDisplayGrants(fresh);assert.equal(display.length,1);assert.equal(display[0].approval_ref,'owner-source-test');assert.equal(display[0].field_id,cookField);
 assert.deepEqual(await d.resolveDisplayGrants({...fresh,tenant_id:'other'}),[]);assert.deepEqual(await d.resolveDisplayGrants({...fresh,valid_until_ms:now}),[]);
 policy={...policy,revision:3,land:{...policy.land,status:'REVOKED'}};assert.equal(await get(),null);assert.deepEqual(await d.resolveDisplayGrants(fresh),[]);
 policy={...policy,revision:4,land:{...policy.land,status:'ACTIVE',expires_at:'2026-12-05T07:00:00Z'}};assert.equal(await get(),null);
 assert.throws(()=>validateCookObservePolicy({...policy,scope:{...cookScope,field_id:field}},subject),/COOK_OWNER_POLICY_INVALID/);
 policy={...policy,revision:5,land:{...policy.land,expires_at}};exists=false;assert.equal(await get(),null);
});

test('R2 local route and existing explicit grants are opt-in and exact',async()=>{
 const {r2FieldActions,validatePolicy}=await import('./contract.mjs');
 const root='/api/v1/manager/fields/'+field;
 for(const [method,path] of [['GET',root+'/programs'],['POST',root+'/programs'],['PUT',root+'/programs/prg_r2_x'],['GET',root+'/programs/prg_r2_x/versions/version-x'],['GET',root+'/programs/prg_r2_x/versions/version-x/decision-bases'],['POST',root+'/decision-bases'],['GET',root+'/decision-bases/r2_basis_x']]){
  assert.equal(managerRoute(method,path),false);
  assert.equal(managerRoute(method,path,true),true);
  assert.equal(managerRoute(method,path.replace(field,'foreign'),true),false);
  assert.equal(managerRoute(method,path+'?tenant_id=foreign',true),false);
 }
 assert.equal(managerRoute('POST','/api/v1/ao-act/tasks',true),false);
 let policy={...p,phase:'FIELD',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY'],revision:2};
 const d=directory(()=>policy,subject,async()=>true,Date.now,true);
 const grant=(action,field_id=field,assertion=a)=>d.resolveLandGrant({assertion,field_id,action});
 for(const action of r2FieldActions)assert.equal(await grant(action),null);
 policy={...policy,field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'],revision:3};
 assert.throws(()=>validatePolicy(policy,subject),/E2E01_OWNER_POLICY_INVALID/);
 assert.equal((await grant('READ_FIELD_PROGRAM')).action,'READ_FIELD_PROGRAM');
 assert.equal(await grant('WRITE_FIELD_PROGRAM'),null);
 assert.equal(await grant('READ_FIELD_PROGRAM','foreign'),null);
 assert.equal(await grant('READ_FIELD_PROGRAM',field,{...a,subject:'foreign'}),null);
 policy={...policy,field_grants:[],revision:4};
 assert.equal(await grant('READ_FIELD_PROGRAM'),null);
});

test('R2 existing recorded context is exact field GET only',()=>{
 const path='/api/v1/manager/fields/field_geox_e2e01_001/recorded-context';
 assert.equal(managerRoute('GET',path,true),true);
 assert.equal(managerRoute('GET',path),false);
 for(const method of ['POST','PUT','PATCH','DELETE'])assert.equal(managerRoute(method,path,true),false);
 assert.equal(managerRoute('GET',path+'?source=forged',true),false);
 assert.equal(managerRoute('GET',path.replace('field_geox_e2e01_001','foreign'),true),false);
});


test('R2 soil work is exact-field GET/POST only and never a dispatch route',()=>{
 const path='/api/v1/manager/fields/'+field+'/programs/prg_r2_x/soil-work';
 for(const m of ['GET','POST']){assert(managerRoute(m,path,true));assert(!managerRoute(m,path));}
 for(const m of ['PUT','PATCH','DELETE','HEAD','OPTIONS'])assert(!managerRoute(m,path,true));
 for(const p of [path+'/dispatch',path+'?scope=other',path+'%2f',path.replace(field,'other'),path.replace('prg_r2_x','..')])for(const m of ['GET','POST'])assert(!managerRoute(m,p,true));
 assert(!managerRoute('POST','/api/v1/ao-act/tasks',true));
});


test('R2 soil feedback is exact GET/POST only',()=>{
 const path='/api/v1/manager/fields/'+field+'/programs/prg_r2_x/soil-work/work-1/feedback';
 for(const m of ['GET','POST']){assert(managerRoute(m,path,true));assert(!managerRoute(m,path));assert(!managerRoute(m,path.replace(field,'foreign'),true));assert(!managerRoute(m,path+'?field_id=x',true));}
 for(const m of ['PUT','PATCH','DELETE','HEAD'])assert(!managerRoute(m,path,true));
});

test('W3 calculation-only R2 exact program route; no alternate method, field or query',()=>{
 const p='/api/v1/manager/fields/'+field+'/programs/prg_r2_x/water-reference';
 assert(managerRoute('POST',p,true));assert(!managerRoute('POST',p));
 for(const m of ['GET','PUT','PATCH','DELETE','HEAD','OPTIONS'])assert(!managerRoute(m,p,true));
 for(const x of [p+'/extra',p+'?eta_mm=480',p+'%2f',p.replace(field,'other')])assert(!managerRoute('POST',x,true));
});

test('W123 explicit second TEST_ONLY land uses existing identity and independent scoped grants',async()=>{
 let policy={...p,phase:'FIELD',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY'],r2_w123_test_field:{field_id:w123Field,status:'ACTIVE',create_status:'ACTIVE',field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','WRITE_FIELD_PROGRAM','READ_SOIL_DOCUMENT']}},created=false;
 const d=directory(()=>policy,subject,async fid=>fid===field||fid===w123Field&&created,Date.now,true);
 const get=(fid,action)=>d.resolveLandGrant({assertion:a,field_id:fid,action});
 assert.equal(validatePolicy(policy,subject,true),policy);
 assert.throws(()=>validatePolicy(policy,subject,false));
 assert(await get(null,'CREATE_FIELD'));assert.equal(await get(w123Field,'READ_FIELD_PROGRAM'),null);
 assert(createBodyAllowed({field_id:w123Field,name:'TEST_ONLY 100 ha corn scenario',area_ha:null},true,policy));
 assert(!createBodyAllowed({field_id:field,name:'x'},true,policy));
 assert(!createBodyAllowed({field_id:w123Field,name:'TEST_ONLY 100 ha corn scenario',area_ha:100},true,policy));
 created=true;policy={...policy,revision:2,r2_w123_test_field:{...policy.r2_w123_test_field,create_status:'REVOKED'}};
 assert.equal(await get(null,'CREATE_FIELD'),null);
 const g=await get(w123Field,'READ_FIELD_PROGRAM');assert(w123ReferenceEnabled(policy,g,subject));
 assert(!w123ReferenceEnabled(policy,{...g,field_id:field},subject));
 assert(!w123ReferenceEnabled(policy,{...g,actor_id:'foreign'},subject));
 assert.equal(await get(field,'READ_FIELD_PROGRAM'),null);
 assert.equal(await get(w123Field,'CONFIRM_SOIL_DOCUMENT'),null);
 assert.deepEqual((await d.resolveLandInventory({assertion:a})).grants.map(x=>x.field_id),[field,w123Field]);
 const path='/api/v1/manager/fields/'+w123Field+'/programs/prg_r2_x/water-reference';
 assert(managerRoute('POST',path,true));assert(!managerRoute('POST',path,false));assert(!managerRoute('GET',path,true));assert(!managerRoute('POST',path.replace(w123Field,'other'),true));assert(!managerRoute('POST',path+'?scope=other',true));
 assert(!managerRoute('POST','/api/v1/manager/fields/'+w123Field+'/customer-native-twin/scenarios',true));
 policy={...policy,revision:3,r2_w123_test_field:{...policy.r2_w123_test_field,status:'REVOKED',field_grants:[]}};
 assert.equal(await get(w123Field,'READ_FIELD_PROGRAM'),null);assert(!w123ReferenceEnabled(policy,g,subject));assert.equal((await d.resolveLandInventory({assertion:a})).grants.length,1);
});

test('R2 historical production requires explicit field and season policy, never Program grant',async()=>{
 const {historicalProductionAllowed}=await import('./contract.mjs');
 const path='/api/v1/manager/fields/'+field+'/historical-production/season-2024';
 for(const method of ['GET','POST']){
  assert(managerRoute(method,path,true));assert(!managerRoute(method,path));assert(!managerRoute(method,path.replace(field,w123Field),true));assert(!managerRoute(method,path+'?x=1',true));
 }
 for(const method of ['PUT','PATCH','DELETE','HEAD','OPTIONS'])assert(!managerRoute(method,path,true));
 let policy={...p,phase:'FIELD',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY','WRITE_FIELD_PROGRAM'],revision:2};
 const d=directory(()=>policy,subject,async()=>true,Date.now,true),get=(action,fid=field)=>d.resolveLandGrant({assertion:a,field_id:fid,action});
 assert.equal(await get('READ_HISTORICAL_PRODUCTION'),null);assert.equal(await get('WRITE_HISTORICAL_PRODUCTION'),null);
 const selection={field_id:field,season_id:'season-2024',status:'ACTIVE',expires_at:new Date(Date.now()+60000).toISOString(),actions:['READ_HISTORICAL_PRODUCTION','WRITE_HISTORICAL_PRODUCTION']};
 policy={...policy,revision:3,r2_historical_production:selection};
 assert.throws(()=>validatePolicy(policy,subject,false));assert.throws(()=>validatePolicy({...policy,r2_historical_production:{...selection,field_id:w123Field}},subject,true));
 assert.throws(()=>validatePolicy({...policy,r2_historical_production:{...selection,actions:['WRITE_HISTORICAL_PRODUCTION']}},subject,true));
 assert.equal(await get('READ_HISTORICAL_PRODUCTION',w123Field),null);
 const grant=await get('READ_HISTORICAL_PRODUCTION');assert(grant);
 const bound={...grant,valid_until_ms:Date.parse(grant.valid_until),grant_source_ref:grant.source_ref};
 assert(historicalProductionAllowed(policy,bound,'season-2024',subject));assert(!historicalProductionAllowed(policy,bound,'season-2025',subject));
 assert(!historicalProductionAllowed(policy,{...bound,actor_id:'other'},'season-2024',subject));
 assert(await get('WRITE_HISTORICAL_PRODUCTION'));
 policy={...policy,revision:4,r2_historical_production:{...selection,status:'REVOKED',actions:[]}};
 assert.equal(await get('READ_HISTORICAL_PRODUCTION'),null);assert(!historicalProductionAllowed(policy,bound,'season-2024',subject));
});

test('P0 production inputs exact R2 original-field route only',()=>{
 const path='/api/v1/manager/fields/'+field+'/seasons/season-fixture/production-inputs';
 for(const m of ['GET','POST']){
  assert(managerRoute(m,path,true));assert(!managerRoute(m,path,false));
  for(const x of [path.replace(field,w123Field),path.replace(field,'foreign'),path+'?scope=x',path+'/extra',path.replace('season-fixture','..')])assert(!managerRoute(m,x,true));
 }
 for(const m of ['PUT','PATCH','DELETE','HEAD','OPTIONS'])assert(!managerRoute(m,path,true));
});

test('long-lived field archive uses exact existing field and independent rights',async()=>{
 const path='/api/v1/manager/fields/'+field+'/asset-archive';
 assert(managerRoute('GET',path,true));assert(managerRoute('POST',path,true));
 assert(!managerRoute('PUT',path,true));assert(!managerRoute('GET',path,false));
 assert(!managerRoute('GET',path.replace(field,w123Field),true));assert(!managerRoute('GET',path+'?season_id=forged',true));
 let policy={...p,phase:'FIELD',create_status:'REVOKED',revision:2,field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_ASSET_ARCHIVE','WRITE_FIELD_ASSET_ARCHIVE']};
 const d=directory(()=>policy,subject,async()=>true,Date.now,true);
 const grant=(action,field_id=field)=>d.resolveLandGrant({assertion:a,field_id,action});
 assert(await grant('READ_FIELD_ASSET_ARCHIVE'));assert(await grant('WRITE_FIELD_ASSET_ARCHIVE'));
 assert.equal(await grant('READ_PRODUCTION_INPUTS'),null);
 assert.equal(await grant('READ_FIELD_ASSET_ARCHIVE',w123Field),null);
 policy={...policy,revision:3,field_grants:['READ_FIELD_GEOMETRY']};
 assert.equal(await grant('READ_FIELD_ASSET_ARCHIVE'),null);assert.equal(await grant('WRITE_FIELD_ASSET_ARCHIVE'),null);
});

test('shared resource input is independently granted to the original anchor only',async()=>{
 const path='/api/v1/manager/fields/'+field+'/shared-resources';
 assert(managerRoute('GET',path,true));assert(managerRoute('POST',path,true));assert(!managerRoute('GET',path,false));assert(!managerRoute('GET',path.replace(field,w123Field),true));
 let policy={...p,phase:'FIELD',create_status:'REVOKED',revision:2,field_grants:['READ_SHARED_RESOURCES','WRITE_SHARED_RESOURCES']};
 const d=directory(()=>policy,subject,async()=>true,Date.now,true);
 assert(await d.resolveLandGrant({assertion:a,field_id:field,action:'WRITE_SHARED_RESOURCES'}));
 assert.equal(await d.resolveLandGrant({assertion:a,field_id:w123Field,action:'WRITE_SHARED_RESOURCES'}),null);
 policy={...policy,revision:3,field_grants:[]};
 assert.equal(await d.resolveLandGrant({assertion:a,field_id:field,action:'READ_SHARED_RESOURCES'}),null);
});

test('Deere exact TEST_ONLY field grants without inheritance or arbitrary creation',async()=>{
 const dp={field_id:deereField,status:'ACTIVE',create_status:'ACTIVE',field_grants:['READ_FIELD_GEOMETRY','UPDATE_FIELD'],receipt_sha256:'f91ad21780db8efb2be6be7dcf1fb1f26f76111232da5f11721793f05d1fe33b',geometry_sha256:'a'.repeat(64)};
 let policy={...p,revision:2,phase:'FIELD',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY'],r2_deere_test_field:dp};
 const d=directory(()=>policy,subject,async()=>true,Date.now,true);
 const grant=(action,field_id)=>d.resolveLandGrant({assertion:a,field_id,action});
 assert(managerRoute('PUT','/api/v1/manager/fields/'+deereField,true));
 assert(managerRoute('GET','/api/v1/manager/fields/'+deereField+'/geometry',true));
 assert(!managerRoute('GET','/api/v1/manager/fields/'+deereField+'/programs',true));
 assert(!managerRoute('PUT','/api/v1/manager/fields/'+deereField,false));
 assert(createBodyAllowed({field_id:deereField,name:'GEOXFIELD',area_ha:null},true,policy));
 assert(!createBodyAllowed({field_id:deereField,name:'GEOXFIELD',area_ha:1},true,policy));
 assert(!createBodyAllowed({field_id:field,name:'overwrite'},true,policy));
 assert(await grant('CREATE_FIELD',null));assert(await grant('UPDATE_FIELD',deereField));assert(await grant('READ_FIELD_GEOMETRY',deereField));
 assert.equal(await grant('READ_FIELD_PROGRAM',deereField),null);
 assert.deepEqual((await d.resolveLandInventory({assertion:a})).grants.map(x=>x.field_id),[field,deereField]);
 policy={...policy,revision:3,r2_deere_test_field:{...dp,create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY']}};
 assert.equal(await grant('CREATE_FIELD',null),null);assert.equal(await grant('UPDATE_FIELD',deereField),null);assert(await grant('READ_FIELD_GEOMETRY',deereField));assert(await grant('READ_FIELD_GEOMETRY',field));
 assert.throws(()=>validatePolicy({...policy,r2_deere_test_field:{...dp,field_grants:['WRITE_FIELD_PROGRAM']}},subject,true));
 assert.throws(()=>validatePolicy({...policy,r2_deere_test_field:{...dp,receipt_sha256:'b'.repeat(64)}},subject,true));
 assert.throws(()=>validatePolicy(policy,subject,false));
});

test('V1.1 local TEST_ONLY work and first reserved creation retain independent exact directory rights',async()=>{
 const root='/api/v1/manager/fields/'+field, work=root+'/work-records';
 for(const method of ['GET','POST']){assert(!managerRoute(method,work));assert(managerRoute(method,work,true));assert(!managerRoute(method,work.replace(field,'foreign'),true));assert(!managerRoute(method,work+'?field_id=foreign',true));}
 for(const method of ['PUT','PATCH','DELETE','HEAD'])assert(!managerRoute(method,work,true));
 let policy={...p,phase:'CREATE',create_status:'ACTIVE',revision:2}, exists=false, revokeDuringRead=false;
 const d=directory(()=>policy,subject,async(fid)=>{assert.equal(fid,field);if(revokeDuringRead)policy={...policy,revision:policy.revision+1,field_grants:[]};return exists;},Date.now,true);
 const grant=(action,field_id=field,assertion=a)=>d.resolveLandGrant({assertion,field_id,action});
 assert(createBodyAllowed({name:'First field'},true,policy));assert(!createBodyAllowed({name:'First field'},false,policy));assert(!createBodyAllowed({field_id:'foreign',name:'First field'},true,policy));
 assert.equal((await grant('CREATE_FIELD',null)).create_target_field_id,field);assert.equal(await grant('READ_FIELD_GEOMETRY'),null);
 exists=true;assert.equal(await grant('READ_FIELD_GEOMETRY'),null);assert.deepEqual((await d.resolveLandInventory({assertion:a})).grants,[]);
 policy={...policy,phase:'FIELD',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY'],revision:3};
 assert(!createBodyAllowed({name:'First field'},true,policy));assert.equal(await grant('CREATE_FIELD',null),null);assert.equal((await grant('READ_FIELD_GEOMETRY')).field_id,field);
 assert.equal(await grant('READ_FIELD_WORK_RECORD'),null);assert.equal(await grant('WRITE_FIELD_WORK_RECORD'),null);
 policy={...policy,revision:4,field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_WORK_RECORD']};
 assert.throws(()=>validatePolicy(policy,subject,false),/E2E01_OWNER_POLICY_INVALID/);assert.equal((await grant('READ_FIELD_WORK_RECORD')).field_id,field);assert.equal(await grant('WRITE_FIELD_WORK_RECORD'),null);
 policy={...policy,revision:5,field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_WORK_RECORD','WRITE_FIELD_WORK_RECORD']};
 assert.equal((await grant('WRITE_FIELD_WORK_RECORD')).action,'WRITE_FIELD_WORK_RECORD');assert.equal(await grant('WRITE_FIELD_WORK_RECORD','foreign'),null);assert.equal(await grant('READ_FIELD_WORK_RECORD',field,{...a,subject:'other'}),null);
 revokeDuringRead=true;assert.equal(await grant('WRITE_FIELD_WORK_RECORD'),null);revokeDuringRead=false;assert.equal(await grant('READ_FIELD_WORK_RECORD'),null);
});

import {customerWorkspaceProfile,customerWorkspaceDirectory,customerWorkspaceRoute,customerWorkspaceSecondaryReadRoute,customerWorkspaceLiveRoute,customerHistoricalProductionAllowed,customerWorkspaceCreateBodyAllowed,customerWorkspaceWeatherSelection,customerWorkspaceWeatherAccess,customerWorkspacePublicEnvironmentSelection,customerWorkspaceS2Selection,createCustomerProductionScienceReader,digest} from './contract.mjs';
test('independent owner-opened workspace maps real subject to separate farm and reserved field',async()=>{
 const now=Date.parse('2026-12-14T09:00:00Z'),customerSubject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
 let policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject:customerSubject,farm_name:'Independent farm',revision:1,status:'ACTIVE',create_status:'ACTIVE',field_grants:['READ_FIELD_GEOMETRY','UPDATE_FIELD'],approval_ref:'owner-test',expires_at:'2026-12-15T09:00:00Z'};
 const profile=customerWorkspaceProfile(policy,customerSubject);
 assert.notEqual(profile.scope.tenant_id,scope.tenant_id);assert.notEqual(profile.field_id,field);assert.notEqual(profile.tenantRef.id,tenant.id);
 assert.notEqual(customerWorkspaceProfile({...policy,subject},subject).field_id,profile.field_id);
 const assertion={...a,subject:customerSubject,canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef};
 let exists=false;const d=customerWorkspaceDirectory(()=>policy,profile,async fid=>fid===profile.field_id&&exists,()=>now);
 const get=(f,action,actor=assertion)=>d.resolveLandGrant({assertion:actor,field_id:f,action});
 assert.deepEqual((await d.resolveLandInventory({assertion})).grants,[]);
 const create=await get(null,'CREATE_FIELD');assert.equal(create.create_target_field_id,profile.field_id);assert.equal(create.project_id,profile.scope.project_id);
 assert.equal(await get(profile.field_id,'READ_FIELD_GEOMETRY'),null);assert.equal(await get(null,'CREATE_FIELD',a),null);
 assert.equal(await get(null,'CREATE_FIELD',{...assertion,membership_ref:membership}),null);
 assert(customerWorkspaceCreateBodyAllowed({name:'My field'},profile));assert(!customerWorkspaceCreateBodyAllowed({name:'My field',field_id:field},profile));
 exists=true;assert.equal(await get(null,'CREATE_FIELD'),null);
 assert.equal((await get(profile.field_id,'READ_FIELD_GEOMETRY')).field_id,profile.field_id);
 assert.equal((await d.resolveLandInventory({assertion})).grants.length,1);
 assert.equal(await get(field,'READ_FIELD_GEOMETRY'),null);assert.equal(await get(profile.field_id,'WRITE_FIELD_WORK_RECORD'),null);
 const root='/api/v1/manager/fields/';
 assert(customerWorkspaceRoute('GET',root+profile.field_id+'/geometry',profile.field_id));
 const weatherPath=root+profile.field_id+'/weather-context';
 assert(customerWorkspaceRoute('GET',weatherPath,profile.field_id));
 for(const method of ['POST','PUT','PATCH','DELETE','HEAD'])assert(!customerWorkspaceRoute(method,weatherPath,profile.field_id));
 assert(!customerWorkspaceRoute('GET',root+field+'/weather-context',profile.field_id));
 assert(!customerWorkspaceRoute('GET',weatherPath+'?field_id='+field,profile.field_id));
 const w={status:'ACTIVE',provider:'KNMI_RETAINED_POINT_FORECAST',field_id:profile.field_id,boundary_sha256:'a'.repeat(64),boundary_version:'123',source_sha256:'b'.repeat(64),valid_until:'2026-12-15T08:00:00Z'};
 assert.equal(customerWorkspaceProfile({...policy,r2_field_weather_source:w},customerSubject).field_id,profile.field_id);
 for(const invalid of [{...w,field_id:field},{...w,provider:'OPEN_METEO_CUSTOMER_GRID'},{...w,valid_until:'2026-12-16T09:00:00Z'},{...w,source_sha256:'unknown'},{...w,path:'D:/old.json'}])assert.throws(()=>customerWorkspaceProfile({...policy,r2_field_weather_source:invalid},customerSubject),/CUSTOMER_WEATHER_SOURCE_INVALID/);
 assert.throws(()=>customerWorkspaceProfile({...policy,field_grants:[],r2_field_weather_source:w},customerSubject),/CUSTOMER_WEATHER_SOURCE_INVALID/);
 assert.equal(customerWorkspaceProfile({...policy,r2_field_weather_source:{...w,status:'REVOKED'}},customerSubject).field_id,profile.field_id);
 const {source_sha256:unused,...common}=w;
 const live={...common,provider:'OPEN_METEO_CUSTOMER_GRID',approval_ref:'independent-weather-test'};
 const livePolicy={...policy,r2_field_weather_source:live};
 const binding={...profile.scope,field_id:profile.field_id,boundary_sha256:w.boundary_sha256,updated_ts_ms:w.boundary_version};
 const knmiPolicy={...policy,r2_field_weather_source:w};
 const nlHint={country_code:'NL',source_sha256:'c'.repeat(64),semantics:'COARSE_REGION_ROUTING_HINT_NOT_JURISDICTION_OR_AGRONOMIC_APPLICABILITY',scientific_qualification:'NOT_ESTABLISHED',action_authority:false};
 assert.deepEqual(customerWorkspaceWeatherSelection(knmiPolicy,customerSubject,binding,()=>now,nlHint),w);
 for(const hint of [null,{...nlHint,country_code:'DE'},{...nlHint,country_code:'US'},{...nlHint,source_sha256:'unknown'},{...nlHint,action_authority:true}])
  assert.equal(customerWorkspaceWeatherSelection(knmiPolicy,customerSubject,binding,()=>now,hint),null);
 assert.equal(customerWorkspaceWeatherSelection(knmiPolicy,customerSubject,{...binding,boundary_sha256:'d'.repeat(64)},()=>now,nlHint),null);
 assert.deepEqual(customerWorkspaceWeatherSelection(livePolicy,customerSubject,binding,()=>now),live);
 assert.deepEqual(customerWorkspaceWeatherAccess(livePolicy,customerSubject,binding,true,()=>now),{selection:live});
 assert.deepEqual(customerWorkspaceWeatherAccess(livePolicy,customerSubject,binding,false,()=>now),{reason:'FIELD_WEATHER_SOURCE_DISABLED'});
 assert.deepEqual(customerWorkspaceWeatherAccess(policy,customerSubject,binding,true,()=>now),{reason:'FIELD_WEATHER_SOURCE_NOT_BOUND'});
 assert.deepEqual(customerWorkspaceWeatherAccess(livePolicy,customerSubject,binding,true,()=>Date.parse(live.valid_until)),{reason:'FIELD_WEATHER_SOURCE_APPROVAL_EXPIRED'});
 assert.deepEqual(customerWorkspaceWeatherAccess({...livePolicy,r2_field_weather_source:{...live,status:'REVOKED'}},customerSubject,binding,true,()=>now),{reason:'FIELD_WEATHER_SOURCE_REVOKED'});
 assert.deepEqual(customerWorkspaceWeatherAccess(livePolicy,customerSubject,{...binding,updated_ts_ms:'999'},true,()=>now),{reason:'FIELD_WEATHER_SOURCE_BOUNDARY_BINDING_CHANGED'});
 assert.deepEqual(customerWorkspaceWeatherAccess(livePolicy,customerSubject,{...binding,field_id:'other-field'},true,()=>now),{reason:'FIELD_WEATHER_SOURCE_NOT_BOUND'});
 assert.deepEqual(customerWorkspaceWeatherAccess(knmiPolicy,customerSubject,binding,true,()=>now,{...nlHint,country_code:'DE'}),{reason:'FIELD_WEATHER_SOURCE_REGION_NOT_APPLICABLE'});
 assert.equal(customerWorkspaceWeatherSelection(policy,customerSubject,binding,()=>now),null);
 for(const bad of [{...binding,tenant_id:'tenantA'},{...binding,field_id:field},{...binding,updated_ts_ms:'124'},{...binding,boundary_sha256:'c'.repeat(64)}])assert.equal(customerWorkspaceWeatherSelection(livePolicy,customerSubject,bad,()=>now),null);
 assert.equal(customerWorkspaceWeatherSelection(livePolicy,customerSubject,binding,()=>Date.parse(live.valid_until)),null);
 assert.equal(customerWorkspaceWeatherSelection({...livePolicy,r2_field_weather_source:{...live,status:'REVOKED'}},customerSubject,binding,()=>now),null);
 // New customers opt into an existing provider service once, before a
 // boundary exists. A later saved PG boundary resolves the exact selection.
 const auto={status:'ACTIVE',provider:'OPEN_METEO_CUSTOMER_GRID',field_id:profile.field_id,boundary_mode:'CURRENT_SAVED_BOUNDARY',approval_ref:'independent-auto-weather-test',valid_until:w.valid_until};
 const automaticPolicy={...policy,r2_field_weather_source:auto};
 const freeSource={...auto,provider:'OPEN_METEO_FREE_NONCOMMERCIAL',purpose:'PERSONAL_NONCOMMERCIAL_TEST_ONLY',approval_ref:'independent-free-test'};
 const freePolicy={...policy,r2_field_weather_source:freeSource};
 assert.deepEqual(customerWorkspaceWeatherSelection(freePolicy,customerSubject,binding,()=>now),{...freeSource,boundary_sha256:binding.boundary_sha256,boundary_version:binding.updated_ts_ms});
 for(const bad of [{...auto,provider:freeSource.provider},{...freeSource,purpose:'COMMERCIAL'},{...freeSource,approval_ref:policy.approval_ref},{...freeSource,apikey:'unexpected'}])
  assert.throws(()=>customerWorkspaceProfile({...policy,r2_field_weather_source:bad},customerSubject),/CUSTOMER_WEATHER_SOURCE_INVALID/);
 assert.equal(customerWorkspaceWeatherSelection(freePolicy,customerSubject,binding,()=>Date.parse(freeSource.valid_until)),null);
 assert.equal(customerWorkspaceWeatherSelection({...freePolicy,r2_field_weather_source:{...freeSource,status:'REVOKED'}},customerSubject,binding,()=>now),null);
 assert.equal(customerWorkspaceProfile(automaticPolicy,customerSubject).field_id,profile.field_id);
 assert.equal(customerWorkspaceWeatherSelection(automaticPolicy,customerSubject,null,()=>now),null);
 assert.deepEqual(customerWorkspaceWeatherSelection(automaticPolicy,customerSubject,binding,()=>now),{...auto,boundary_sha256:binding.boundary_sha256,boundary_version:binding.updated_ts_ms});
 const changedBinding={...binding,updated_ts_ms:'124',boundary_sha256:'c'.repeat(64)};
 assert.deepEqual(customerWorkspaceWeatherSelection(automaticPolicy,customerSubject,changedBinding,()=>now),{...auto,boundary_sha256:changedBinding.boundary_sha256,boundary_version:'124'});
 assert.equal(customerWorkspaceWeatherSelection(livePolicy,customerSubject,changedBinding,()=>now),null);
 for(const invalid of [{...binding,field_id:field},{...binding,tenant_id:'tenantA'},{...binding,project_id:'foreign'},{...binding,boundary_sha256:'bad'},{...binding,updated_ts_ms:''}])assert.equal(customerWorkspaceWeatherSelection(automaticPolicy,customerSubject,invalid,()=>now),null);
 assert.equal(customerWorkspaceWeatherSelection({...automaticPolicy,r2_field_weather_source:{...auto,status:'REVOKED'}},customerSubject,binding,()=>now),null);
 assert.equal(customerWorkspaceWeatherSelection(automaticPolicy,customerSubject,binding,()=>Date.parse(auto.valid_until)),null);
 for(const invalid of [{...auto,approval_ref:policy.approval_ref},{...auto,field_id:field},{...auto,boundary_mode:'ANY_FIELD'},{...auto,boundary_sha256:binding.boundary_sha256},{...auto,valid_until:'2026-12-16T09:00:00Z'},{...auto,provider:'KNMI_RETAINED_POINT_FORECAST'}])assert.throws(()=>customerWorkspaceProfile({...policy,r2_field_weather_source:invalid},customerSubject),/CUSTOMER_WEATHER_SOURCE_INVALID/);
 assert.throws(()=>customerWorkspaceProfile({...policy,r2_field_weather_source:{...live,approval_ref:''}},customerSubject),/CUSTOMER_WEATHER_SOURCE_INVALID/);
 assert.throws(()=>customerWorkspaceProfile({...policy,r2_field_weather_source:{...live,source_sha256:w.source_sha256}},customerSubject),/CUSTOMER_WEATHER_SOURCE_INVALID/);
 const s2={status:'ACTIVE',field_id:profile.field_id,boundary_sha256:w.boundary_sha256,boundary_version:w.boundary_version,receipt_sha256s:['d'.repeat(64)],approval_ref:'independent-s2-test',valid_until:w.valid_until};
 const env={status:'ACTIVE',provider:'BRO_PUBLIC_REGIONAL_SOIL',approval_ref:'independent-regional-service-test',valid_until:w.valid_until};
 const envActor={...profile.scope,field_id:profile.field_id,actor_id:'fdw_'+customerSubject,mapping_version:'fdw-local-mapping-v1',action:'READ_FIELD_GEOMETRY',valid_until_ms:now+15000};
 const envPolicy={...policy,r2_public_environment_source:env};
 assert.equal(customerWorkspacePublicEnvironmentSelection(policy,customerSubject,envActor,binding,()=>now),null);
 assert.equal(customerWorkspacePublicEnvironmentSelection(envPolicy,customerSubject,envActor,null,()=>now),null);
 assert.deepEqual(customerWorkspacePublicEnvironmentSelection(envPolicy,customerSubject,envActor,binding,()=>now),{...env,boundary_version:binding.updated_ts_ms,boundary_sha256:binding.boundary_sha256});
 const basisEnvPolicy=envPolicy;
 for(const action of ['CAPTURE_DECISION_BASIS','READ_DECISION_BASIS'])
  assert.deepEqual(customerWorkspacePublicEnvironmentSelection(basisEnvPolicy,customerSubject,{...envActor,action},binding,()=>now),{...env,boundary_version:binding.updated_ts_ms,boundary_sha256:binding.boundary_sha256});
 assert.throws(()=>customerWorkspacePublicEnvironmentSelection({...basisEnvPolicy,field_grants:['CAPTURE_DECISION_BASIS','READ_DECISION_BASIS']},customerSubject,{...envActor,action:'CAPTURE_DECISION_BASIS'},binding,()=>now),/CUSTOMER_WORKSPACE_POLICY_INVALID/);
 assert.equal(customerWorkspacePublicEnvironmentSelection(envPolicy,customerSubject,envActor,changedBinding,()=>now).boundary_version,'124');
 const globalEnv={...env,provider:'ISRIC_SOILGRIDS_WCS',approval_ref:'independent-soilgrids-test'};
 assert.deepEqual(customerWorkspacePublicEnvironmentSelection({...policy,r2_public_environment_source:globalEnv},customerSubject,envActor,changedBinding,()=>now),{...globalEnv,boundary_version:'124',boundary_sha256:changedBinding.boundary_sha256});
 assert.throws(()=>customerWorkspaceProfile({...policy,r2_public_environment_source:{...globalEnv,provider:'UNKNOWN'}},customerSubject),/CUSTOMER_PUBLIC_ENVIRONMENT_SOURCE_INVALID/);
 const multiEnv={...policy,r2_public_environment_source:[env,globalEnv]};
 const selectEnv=(p,provider,b=changedBinding,at=now)=>customerWorkspacePublicEnvironmentSelection(p,customerSubject,envActor,b,()=>at,provider);
 assert.equal(selectEnv(multiEnv,undefined),null);
 assert.deepEqual(selectEnv(multiEnv,env.provider),{...env,boundary_version:'124',boundary_sha256:changedBinding.boundary_sha256});
 assert.deepEqual(selectEnv(multiEnv,globalEnv.provider),{...globalEnv,boundary_version:'124',boundary_sha256:changedBinding.boundary_sha256});
 assert.equal(selectEnv(envPolicy,globalEnv.provider),null);
 assert.equal(selectEnv(multiEnv,'UNKNOWN'),null);
 assert.equal(selectEnv(multiEnv,env.provider,{...binding,field_id:field}),null);
 assert.equal(selectEnv(multiEnv,globalEnv.provider,changedBinding,Date.parse(globalEnv.valid_until)),null);
 const revokeBro={...multiEnv,r2_public_environment_source:[{...env,status:'REVOKED'},globalEnv]};
 assert.equal(selectEnv(revokeBro,env.provider),null);
 assert.deepEqual(selectEnv(revokeBro,globalEnv.provider),selectEnv(multiEnv,globalEnv.provider));
 for(const invalid of [[],[env,null],[env,env],[env,{...globalEnv,approval_ref:env.approval_ref}],[env,{...globalEnv,approval_ref:policy.approval_ref}],[env,{...globalEnv,provider:'UNKNOWN'}],[env,{...globalEnv,valid_until:'2026-12-16T09:00:00Z'}]])
  assert.throws(()=>customerWorkspaceProfile({...multiEnv,r2_public_environment_source:invalid},customerSubject),/CUSTOMER_PUBLIC_ENVIRONMENT_SOURCE_INVALID/);
 for(const bad of [{...envActor,field_id:field},{...envActor,actor_id:'other'},{...envActor,action:'READ_FIELD_PROGRAM'},{...envActor,valid_until_ms:now}])assert.equal(customerWorkspacePublicEnvironmentSelection(envPolicy,customerSubject,bad,binding,()=>now),null);
 assert.equal(customerWorkspacePublicEnvironmentSelection(envPolicy,customerSubject,envActor,{...binding,tenant_id:'tenantA'},()=>now),null);
 assert.equal(customerWorkspacePublicEnvironmentSelection({...envPolicy,r2_public_environment_source:{...env,status:'REVOKED'}},customerSubject,envActor,binding,()=>now),null);
 assert.throws(()=>customerWorkspaceProfile({...envPolicy,r2_public_environment_source:{...env,approval_ref:policy.approval_ref}},customerSubject),/CUSTOMER_PUBLIC_ENVIRONMENT_SOURCE_INVALID/);
 const satPolicy={...policy,r2_s2_reference_display:s2};
 const actor={...profile.scope,field_id:profile.field_id,actor_id:'fdw_'+customerSubject,mapping_version:'fdw-local-mapping-v1',valid_until_ms:now+15000};
 assert.deepEqual(customerWorkspaceS2Selection(satPolicy,customerSubject,actor,()=>now),s2);
 assert.equal(customerWorkspaceS2Selection(policy,customerSubject,actor,()=>now),null);
 for(const bad of [{...actor,actor_id:'fdw_'+subject},{...actor,field_id:field},{...actor,project_id:'projectA'},{...actor,valid_until_ms:now}])assert.equal(customerWorkspaceS2Selection(satPolicy,customerSubject,bad,()=>now),null);
 assert.equal(customerWorkspaceS2Selection({...satPolicy,r2_s2_reference_display:{...s2,status:'REVOKED'}},customerSubject,actor,()=>now),null);
 assert.throws(()=>customerWorkspaceProfile({...policy,r2_s2_reference_display:{...s2,receipt_sha256s:['d'.repeat(64),'d'.repeat(64)]}},customerSubject),/CUSTOMER_S2_SOURCE_INVALID/);
 assert.throws(()=>customerWorkspaceProfile({...policy,r2_s2_reference_display:{...s2,valid_until:'2026-12-16T09:00:00Z'}},customerSubject),/CUSTOMER_S2_SOURCE_INVALID/);
 const {receipt_sha256s:unusedReceipts,...s2Common}=s2;
 const incremental={...s2Common,provider:'CDSE_S2_UNSEEDED_INCREMENTAL'};
 const incrementalPolicy={...policy,r2_s2_incremental_display:incremental};
 assert.deepEqual(customerWorkspaceS2Selection(incrementalPolicy,customerSubject,actor,()=>now),incremental);
 assert.equal(customerWorkspaceS2Selection(incrementalPolicy,customerSubject,{...actor,field_id:field},()=>now),null);
 assert.equal(customerWorkspaceS2Selection(incrementalPolicy,customerSubject,actor,()=>Date.parse(incremental.valid_until)),null);
 assert.equal(customerWorkspaceS2Selection({...incrementalPolicy,r2_s2_incremental_display:{...incremental,status:'REVOKED'}},customerSubject,actor,()=>now),null);
 for(const bad of [{...incremental,field_id:field},{...incremental,approval_ref:''},{...incremental,valid_until:'2026-12-16T09:00:00Z'},{...incremental,receipt_sha256s:[]},{...incremental,provider:'UNKNOWN'}])assert.throws(()=>customerWorkspaceProfile({...policy,r2_s2_incremental_display:bad},customerSubject),/CUSTOMER_S2_INCREMENTAL_SOURCE_INVALID/);
 assert.throws(()=>customerWorkspaceProfile({...satPolicy,r2_s2_incremental_display:incremental},customerSubject),/CUSTOMER_S2_INCREMENTAL_SOURCE_INVALID/);
 assert.throws(()=>customerWorkspaceProfile({...policy,r2_s2_reference_display:{...s2,receipt_sha256s:[]}},customerSubject),/CUSTOMER_S2_SOURCE_INVALID/);
 assert(customerWorkspaceRoute('POST',root+profile.field_id+'/work-records',profile.field_id));
 assert(!customerWorkspaceRoute('GET',root+field+'/geometry',profile.field_id));
 assert(!customerWorkspaceRoute('POST',root+profile.field_id+'/customer-native-twin/scenarios',profile.field_id));
 assert(!customerWorkspaceRoute('GET','/api/bootstrap',profile.field_id));
 policy={...policy,revision:2,status:'REVOKED',create_status:'REVOKED',field_grants:[]};
 assert.equal(await get(profile.field_id,'READ_FIELD_GEOMETRY'),null);assert.equal(await d.resolveLandInventory({assertion}),null);
});

test('independent scientific source reader binds exact authorized records and preserves retained Basis replay',async()=>{
 const now=Date.parse('2026-12-14T09:00:00Z'),customerSubject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
 let clock=now,policy={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject:customerSubject,farm_name:'Independent farm',revision:1,status:'ACTIVE',create_status:'REVOKED',field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','READ_PRODUCTION_INPUTS','READ_DECISION_BASIS','CAPTURE_DECISION_BASIS'],approval_ref:'owner-test',expires_at:'2026-12-15T09:00:00Z'};
 const profile=customerWorkspaceProfile(policy,customerSubject),sc={...profile.scope,field_id:profile.field_id};
 const actor={...sc,actor_id:'fdw_'+customerSubject,mapping_version:'fdw-local-mapping-v1',valid_until_ms:now+3600000,action:'CAPTURE_DECISION_BASIS'};
 const program={fact_id:'program-version-1',payload:{...sc,season_id:'season-one'}};
 const evidence={scope:sc,program_fact_id:program.fact_id,season_id:program.payload.season_id,decision_cutoff:new Date(now).toISOString()};
 let boundary={...sc,updated_ts_ms:'123',boundary_sha256:'a'.repeat(64),boundary_version:'123',geometry_sha256:'e'.repeat(64),region_hint:{country_code:'NL',source_sha256:'c'.repeat(64),semantics:'COARSE_REGION_ROUTING_HINT_NOT_JURISDICTION_OR_AGRONOMIC_APPLICABILITY',scientific_qualification:'NOT_ESTABLISHED',action_authority:false}},boundaryReads=0,bundleReads=0;
 const records=new Map();
 const publicEnvGrant={status:'ACTIVE',provider:'ISRIC_SOILGRIDS_WCS',approval_ref:'public-env-source-test',valid_until:'2026-12-14T10:00:00Z'};
 let publicOnlyPolicy={...policy,r2_public_environment_source:publicEnvGrant};
 const publicSelection=customerWorkspacePublicEnvironmentSelection(publicOnlyPolicy,customerSubject,actor,boundary,()=>now);
 assert.ok(publicSelection);
 const reader=createCustomerProductionScienceReader({readPolicy:()=>policy,subject:customerSubject,readBundle:sha=>{bundleReads++;return records.get(sha);},readBoundary:async()=>{boundaryReads++;return boundary;},assertAuthority:a=>assert.equal(a.actor_id,actor.actor_id),clock:()=>clock,rejectSource:code=>{throw Error(code);}});
 const integrated=createCustomerProductionScienceReader({siteFromWorkbench:true,readPolicy:()=>policy,subject:customerSubject,readBoundary:async()=>boundary,readBundle:sha=>records.get(sha),assertAuthority:()=>{},clock:()=>clock});
 assert.equal(await integrated(actor,program,evidence,null,'CAPTURE'),null);
 const automatic=await reader(actor,program,evidence,null,'CAPTURE');
 assert.deepEqual(automatic.selection.map(x=>x.role),['independent.field_boundary','independent.region_hint','sowing.site']);
 assert.deepEqual(automatic.selection[0],{role:'independent.field_boundary',ref:'boundary:123',sha256:boundary.boundary_sha256});
 assert.deepEqual(automatic.selection[1],{role:'independent.region_hint',ref:'country:NL',sha256:boundary.region_hint.source_sha256});
 assert.equal(automatic.inputs.sowing.site.source_id,null);
 assert.equal(automatic.inputs.sowing.site.source_bytes_retained,false);
 assert.equal(automatic.inputs.nitrogen,undefined);assert.equal(automatic.inputs.phosphorus_potassium,undefined);
 assert.equal(bundleReads,0);assert.equal(boundaryReads,2);
 const autoReplay=await reader({...actor,action:'READ_DECISION_BASIS'},program,evidence,null,'REPLAY',automatic.selection);
 assert.deepEqual(autoReplay.selection,automatic.selection);assert.deepEqual(autoReplay.inputs,automatic.inputs);assert.equal(boundaryReads,2);
 // Public regional model context is independently captured without a private agronomy bundle.
 const publicGridContext={source:'ISRIC_SOILGRIDS_WCS',license:'CC BY 4.0',attribution:'ISRIC World Soil Information / SoilGrids',
  documentation_url:'https://docs.isric.org/globaldata/soilgrids/wcs.html',query_point:{longitude:1,latitude:2},
  native_crs:'http://www.opengis.net/def/crs/EPSG/0/152160',scope:{...sc,season_id:'season-one'},season_id:'season-one',
  boundary_sha256:boundary.boundary_sha256,boundary_version:boundary.boundary_version,geometry_sha256:boundary.geometry_sha256,
  region_hint:boundary.region_hint,source_selection_sha256:digest(publicSelection),source_display_valid_until:new Date(Date.parse(publicEnvGrant.valid_until)).toISOString(),
  admissibility:'REGIONAL_MODEL_CONTEXT_ONLY_NOT_DECISION_QUALIFIED',decision_use:'CONTEXT_ONLY_NO_PARAMETER_PROMOTION',
  spatial_support:'PUBLIC_MODEL_GRID_CELL_NOT_PARCEL_COVERAGE',field_measurement:false,root_zone_equivalence:false,
  calibrated_hydraulic_parameters:false,scientific_qualification:'NOT_ESTABLISHED',action_authority:false,
  hydraulic_parameter_mapping:'NOT_ESTABLISHED_PRESSURE_RETENTION_IS_NOT_ROOT_ZONE_FC_PWP',
  raw_retention:'NOT_RETAINED_DISPLAY_ONLY',uncertainty:'NOT_QUANTIFIED_MEAN_ONLY',
  limitations:['REGIONAL_GRID_MODEL_ESTIMATE_NOT_FIELD_MEASUREMENT','GRID_CELL_SUPPORT_NOT_PARCEL_COVERAGE',
   'NOT_ROOT_ZONE_SOIL_WATER','NOT_CALIBRATED_HYDRAULIC_PARAMETERS','RAW_SOURCE_NOT_RETAINED'],
  records:[['phh2o',0,5,'pH',10],['wv003',0,5,'m3/m3',1000],['wv003',5,15,'m3/m3',1000],
   ['wv003',15,30,'m3/m3',1000],['wv1500',0,5,'m3/m3',1000],['wv1500',5,15,'m3/m3',1000],
   ['wv1500',15,30,'m3/m3',1000]].map(([property,top,bottom,unit,divisor],i)=>({coverage_id:property+'_'+top+'-'+bottom+'cm_mean',property,
    depth_top_cm:top,depth_bottom_cm:bottom,statistic:'MEAN',original_value:property==='phh2o'?65:250,
    conversion_divisor:divisor,value:(property==='phh2o'?65:250)/divisor,unit,
    source_url:'https://maps.isric.org/mapserv?COVERAGEID='+property+'_'+top+'-'+bottom+'cm_mean',
    source_sha256:'sha256:'+('a'.repeat(63)+(i+1).toString(16)),retrieved_at:new Date(now-1000).toISOString(),
    cell_bounds_native_m:[0,0,250,250],source_class:'MODEL_ESTIMATE',
    vertical_support:{kind:'INTERVAL',top_mm:top*10,bottom_mm:bottom*10}}))};
 let publicReads=0;
 let currentPublicGrid=publicGridContext;
 const publicOnlyReader=createCustomerProductionScienceReader({readPolicy:()=>publicOnlyPolicy,subject:customerSubject,
  readBundle:()=>{bundleReads++;return null;},readBoundary:async()=>boundary,
  readRegionalSoilGrid:async()=>{publicReads++;return currentPublicGrid;},
  assertAuthority:a=>assert.equal(a.actor_id,actor.actor_id),clock:()=>clock,rejectSource:code=>{throw Error(code);}});
 const publicCapture=await publicOnlyReader(actor,program,evidence,null,'CAPTURE');
 assert.deepEqual(publicCapture.selection.map(x=>x.role),[...automatic.selection.map(x=>x.role),'independent.public_soil_grid_reference']);
 assert.deepEqual(publicCapture.selection.slice(0,-1),automatic.selection);
 assert.deepEqual(publicCapture.inputs.regional_soil_context,publicGridContext);
 assert.equal(bundleReads,0);assert.equal(publicReads,1);
 const unchangedBoundary=boundary;
 for(const changed of [{...boundary,updated_ts_ms:'124',boundary_version:'124',boundary_sha256:'f'.repeat(64)},{...boundary,geometry_sha256:'f'.repeat(64)},{...boundary,region_hint:{...boundary.region_hint,country_code:'DE'}},null]){
  let readCount=0;
  const movingReader=createCustomerProductionScienceReader({readPolicy:()=>publicOnlyPolicy,subject:customerSubject,
   readBundle:()=>{throw Error('UNEXPECTED_PRIVATE_BUNDLE');},readBoundary:async()=>++readCount===1?unchangedBoundary:changed,
   readRegionalSoilGrid:async()=>publicGridContext,assertAuthority:a=>assert.equal(a.actor_id,actor.actor_id),clock:()=>clock,rejectSource:code=>{throw Error(code);}});
  for(const mode of ['CAPTURE','CURRENT']){
   readCount=0;await assert.rejects(movingReader(actor,program,evidence,null,mode),/CUSTOMER_PRODUCTION_SCIENCE_SOILGRID_BOUNDARY_CHANGED/);assert.equal(readCount,2);
  }
 }
 // Adding a separately approved BRO service must not change the existing
 // ISRIC exact selection, regional context or retained input replay.
 const originalPublicPolicy=publicOnlyPolicy;
 publicOnlyPolicy={...publicOnlyPolicy,r2_public_environment_source:[{...publicEnvGrant,provider:'BRO_PUBLIC_REGIONAL_SOIL',approval_ref:'separate-bro-source-test'},publicEnvGrant]};
 const multiCapture=await publicOnlyReader(actor,program,evidence,null,'CAPTURE');
 assert.deepEqual(multiCapture.selection,publicCapture.selection);
 assert.deepEqual(multiCapture.inputs,publicCapture.inputs);
 publicOnlyPolicy=originalPublicPolicy;
 const beforeReplayReads=publicReads;
 const publicReplay=await publicOnlyReader({...actor,action:'READ_DECISION_BASIS'},program,evidence,null,'REPLAY',publicCapture.selection);
 assert.deepEqual(publicReplay.selection,publicCapture.selection);assert.deepEqual(publicReplay.inputs,automatic.inputs);
 assert.equal(publicReads,beforeReplayReads);
 // A first-use fetch completes after the fixed scientific input cutoff.
 // Only regional model context is admitted; future and expired data still fail.
 currentPublicGrid={...publicGridContext,records:publicGridContext.records.map(r=>({...r,retrieved_at:new Date(now+1000).toISOString()}))};
 clock=now+2000;
 const firstFetch=await publicOnlyReader(actor,program,evidence,null,'CAPTURE');
 assert.deepEqual(firstFetch.inputs.regional_soil_context,currentPublicGrid);
 assert.deepEqual(Object.keys(firstFetch.inputs),[...Object.keys(automatic.inputs),'regional_soil_context']);
 assert.deepEqual(firstFetch.inputs.sowing,automatic.inputs.sowing);
 assert.equal(evidence.decision_cutoff,new Date(now).toISOString());
 currentPublicGrid={...currentPublicGrid,records:currentPublicGrid.records.map(r=>({...r,retrieved_at:new Date(now+3000).toISOString()}))};
 await assert.rejects(publicOnlyReader(actor,program,evidence,null,'CURRENT'),/CUSTOMER_PRODUCTION_SCIENCE_SOILGRID_CONTEXT_INVALID/);
 currentPublicGrid={...publicGridContext,source_display_valid_until:new Date(now+1000).toISOString()};
 await assert.rejects(publicOnlyReader(actor,program,evidence,null,'CAPTURE'),/CUSTOMER_PRODUCTION_SCIENCE_SOILGRID_CONTEXT_INVALID/);
 clock=now;
 const revokedPublicPolicy={...publicOnlyPolicy,r2_public_environment_source:{...publicEnvGrant,status:'REVOKED'}};
 const revokedPublicReader=createCustomerProductionScienceReader({readPolicy:()=>revokedPublicPolicy,subject:customerSubject,
  readBundle:()=>null,readBoundary:async()=>boundary,readRegionalSoilGrid:async()=>{throw Error('MUST_NOT_FETCH_REVOKED_SOURCE');},
  assertAuthority:a=>assert.equal(a.actor_id,actor.actor_id),clock:()=>clock,rejectSource:code=>{throw Error(code);}});
 assert.equal(await revokedPublicReader({...actor,action:'READ_DECISION_BASIS'},program,evidence,null,'REPLAY',publicCapture.selection),null);
 // Isolated contract test only. Never configure this source in a real customer workspace.
 const fixtureSite={scope:sc,season_id:'season-one',fact_id:'source-site-one',content_sha256:'b'.repeat(64),issued_at:new Date(now-1000).toISOString(),region:'NL'};
 const store=(site)=>{const bytes=Buffer.from(JSON.stringify({scope:sc,season_id:'season-one',boundary_sha256:boundary.boundary_sha256,boundary_version:boundary.boundary_version,inputs:{sowing:{site}},selection:[{role:'sowing.site',ref:site.fact_id,sha256:site.content_sha256}]}));const sha=sourceHash(bytes);records.set(sha,bytes);return sha;};
 const first=store(fixtureSite),grant={status:'ACTIVE',mode:'CURRENT',field_id:sc.field_id,season_id:'season-one',boundary_sha256:boundary.boundary_sha256,boundary_version:boundary.boundary_version,source_sha256:first,approval_ref:'separate-science-source-test',valid_until:'2026-12-14T10:00:00Z'};
 policy={...policy,r2_production_science_sources:[grant],r2_public_environment_source:publicEnvGrant};
 assert.throws(()=>customerWorkspaceProfile({...policy,r2_production_science_sources:[{...grant,approval_ref:policy.approval_ref}]},customerSubject),/CUSTOMER_PRODUCTION_SCIENCE_SOURCE_INVALID/);
 const capture=await reader(actor,program,evidence,null,'CAPTURE');
 assert.deepEqual(capture.inputs.sowing.site,fixtureSite);
 const integratedPrivate=await integrated(actor,program,evidence,null,'CAPTURE');
 assert.deepEqual(integratedPrivate.selection,capture.selection);
 const dbPins=capture.selection.map(({role,ref,sha256})=>({ref,role,sha256}));
 assert.deepEqual((await integrated({...actor,action:'READ_DECISION_BASIS'},program,evidence,null,'REPLAY',dbPins)).selection,capture.selection);
 assert.deepEqual(capture.selection.map(x=>x.role),['independent.source_bundle' ,'independent.field_boundary','independent.region_hint','sowing.site']);
 assert.equal(capture.selection[0].sha256,first);assert.equal(capture.selection[1].sha256,boundary.boundary_sha256);
 assert.deepEqual(capture.selection[2],{role:'independent.region_hint',ref:'country:NL',sha256:'c'.repeat(64)});
 assert.equal(capture.selection[3].ref,fixtureSite.fact_id);
 const legacySelection=capture.selection.filter(x=>x.role!=='independent.region_hint');
 const legacyReplay=await reader({...actor,action:'READ_DECISION_BASIS'},program,evidence,null,'REPLAY',legacySelection);
 assert.deepEqual(legacyReplay.selection,legacySelection);
 const gridLayers=[['phh2o',0,5,'pH',10],['wv003',0,5,'m3/m3',1000],['wv003',5,15,'m3/m3',1000],
  ['wv003',15,30,'m3/m3',1000],['wv1500',0,5,'m3/m3',1000],['wv1500',5,15,'m3/m3',1000],
  ['wv1500',15,30,'m3/m3',1000]];
 const gridContext={source:'ISRIC_SOILGRIDS_WCS',license:'CC BY 4.0',attribution:'ISRIC World Soil Information / SoilGrids',
  documentation_url:'https://docs.isric.org/globaldata/soilgrids/wcs.html',query_point:{longitude:1,latitude:2},
  native_crs:'http://www.opengis.net/def/crs/EPSG/0/152160',scope:{...sc,season_id:'season-one'},season_id:'season-one',
  boundary_sha256:boundary.boundary_sha256,boundary_version:boundary.boundary_version,geometry_sha256:'e'.repeat(64),
  region_hint:boundary.region_hint,source_selection_sha256:digest(customerWorkspacePublicEnvironmentSelection(policy,customerSubject,actor,boundary,()=>now)),source_display_valid_until:new Date(now+3600000).toISOString(),
  admissibility:'REGIONAL_MODEL_CONTEXT_ONLY_NOT_DECISION_QUALIFIED',decision_use:'CONTEXT_ONLY_NO_PARAMETER_PROMOTION',
  spatial_support:'PUBLIC_MODEL_GRID_CELL_NOT_PARCEL_COVERAGE',field_measurement:false,root_zone_equivalence:false,
  calibrated_hydraulic_parameters:false,scientific_qualification:'NOT_ESTABLISHED',action_authority:false,
  hydraulic_parameter_mapping:'NOT_ESTABLISHED_PRESSURE_RETENTION_IS_NOT_ROOT_ZONE_FC_PWP',
  raw_retention:'NOT_RETAINED_DISPLAY_ONLY',uncertainty:'NOT_QUANTIFIED_MEAN_ONLY',
  limitations:['REGIONAL_GRID_MODEL_ESTIMATE_NOT_FIELD_MEASUREMENT','GRID_CELL_SUPPORT_NOT_PARCEL_COVERAGE',
   'NOT_ROOT_ZONE_SOIL_WATER','NOT_CALIBRATED_HYDRAULIC_PARAMETERS','RAW_SOURCE_NOT_RETAINED'],
  records:gridLayers.map(([property,top,bottom,unit,divisor],i)=>({coverage_id:property+'_'+top+'-'+bottom+'cm_mean',property,
   depth_top_cm:top,depth_bottom_cm:bottom,statistic:'MEAN',original_value:property==='phh2o'?65:250,
   conversion_divisor:divisor,value:(property==='phh2o'?65:250)/divisor,unit,
   source_url:'https://maps.isric.org/mapserv?COVERAGEID='+property+'_'+top+'-'+bottom+'cm_mean',
   source_sha256:'sha256:'+('a'.repeat(63)+(i+1).toString(16)),retrieved_at:new Date(now-1000).toISOString(),
   cell_bounds_native_m:[0,0,250,250],source_class:'MODEL_ESTIMATE',
   vertical_support:{kind:'INTERVAL',top_mm:top*10,bottom_mm:bottom*10}}))};
 const gridReader=createCustomerProductionScienceReader({readPolicy:()=>policy,subject:customerSubject,
  readBundle:sha=>records.get(sha),readBoundary:async()=>boundary,readRegionalSoilGrid:async()=>gridContext,
  assertAuthority:a=>assert.equal(a.actor_id,actor.actor_id),clock:()=>clock,rejectSource:code=>{throw Error(code);}});
 clock=now+2000;
 gridContext.records=gridContext.records.map(r=>({...r,retrieved_at:new Date(now+1000).toISOString()}));
 const gridCapture=await gridReader(actor,program,evidence,null,'CAPTURE');
 assert.deepEqual(gridCapture.inputs.regional_soil_context,gridContext);
 assert.ok(gridCapture.selection.some(x=>x.role==='independent.public_soil_grid_reference'&&x.ref.startsWith('sha256:')));
 const gridReplay=await gridReader({...actor,action:'READ_DECISION_BASIS'},program,evidence,null,'REPLAY',gridCapture.selection);
 assert.deepEqual(gridReplay.selection,gridCapture.selection);
 assert.equal(gridReplay.inputs.regional_soil_context,undefined);
 clock=now;
 capture.assertCurrent();
 await assert.rejects(reader({...actor,field_id:field},program,evidence,null,'CAPTURE'),/CUSTOMER_PRODUCTION_SCIENCE_SOURCE_NOT_CURRENT/);
 await assert.rejects(reader(actor,program,{...evidence,scope:{...sc,project_id:'foreign'}},null,'CAPTURE'),/CUSTOMER_PRODUCTION_SCIENCE_SOURCE_NOT_CURRENT/);
 const original=records.get(first);records.set(first,Buffer.from('changed'));assert.throws(capture.assertCurrent,/CUSTOMER_PRODUCTION_SCIENCE_SOURCE_NOT_CURRENT/);records.set(first,original);
 const goodBoundary=boundary;
 const wrongRegion=store({...fixtureSite,region:'CN'});
 policy={...policy,r2_production_science_sources:[{...grant,source_sha256:wrongRegion}]};
 await assert.rejects(reader(actor,program,evidence,null,'CAPTURE'),/CUSTOMER_PRODUCTION_SCIENCE_REGION_MISMATCH/);
 const subnational=store({...fixtureSite,region:'US-DE'});
 policy={...policy,r2_production_science_sources:[{...grant,source_sha256:subnational}]};
 await assert.rejects(reader(actor,program,evidence,null,'CAPTURE'),/CUSTOMER_PRODUCTION_SCIENCE_SUBNATIONAL_REGION_NOT_VERIFIED/);
 policy={...policy,r2_production_science_sources:[grant]};
 boundary={...goodBoundary,region_hint:null};
 await assert.rejects(reader(actor,program,evidence,null,'CAPTURE'),/CUSTOMER_PRODUCTION_SCIENCE_REGION_UNRESOLVED/);
 boundary={...goodBoundary,boundary_sha256:'c'.repeat(64),boundary_version:'124'};
 await assert.rejects(reader(actor,program,evidence,null,'CURRENT'),/CUSTOMER_PRODUCTION_SCIENCE_SOURCE_NOT_CURRENT/);
 const next=store({...fixtureSite,fact_id:'source-site-two',content_sha256:'d'.repeat(64)});
 policy={...policy,r2_production_science_sources:[{...grant,mode:'RETAINED'},{...grant,boundary_sha256:boundary.boundary_sha256,boundary_version:boundary.boundary_version,source_sha256:next}]};
 const old=await reader({...actor,action:'READ_DECISION_BASIS'},program,evidence,null,'REPLAY',capture.selection);assert.deepEqual(old.inputs,capture.inputs);assert.deepEqual(old.selection,capture.selection);
 const current=await reader(actor,program,evidence,null,'CURRENT');assert.equal(current.selection[0].sha256,next);assert.notDeepEqual(current.selection,capture.selection);
 policy={...policy,r2_production_science_sources:[{...grant,mode:'RETAINED',status:'REVOKED'},{...grant,boundary_sha256:boundary.boundary_sha256,boundary_version:boundary.boundary_version,source_sha256:next}]};
 assert.equal(await reader({...actor,action:'READ_DECISION_BASIS'},program,evidence,null,'REPLAY',capture.selection),null);assert.throws(old.assertCurrent,/CUSTOMER_PRODUCTION_SCIENCE_SOURCE_NOT_CURRENT/);
 for(const bad of [{...fixtureSite,scope:{...sc,field_id:field}},{...fixtureSite,season_id:'other-season'},{...fixtureSite,issued_at:new Date(now+1000).toISOString()},{...fixtureSite,evidence_kind:'ISOLATED_FIXTURE'}]){
  const sha=store(bad);policy={...policy,r2_production_science_sources:[{...grant,boundary_sha256:boundary.boundary_sha256,boundary_version:boundary.boundary_version,source_sha256:sha}]};await assert.rejects(reader(actor,program,evidence,null,'CAPTURE'),/CUSTOMER_PRODUCTION_SCIENCE_SOURCE_NOT_CURRENT/);
 }
 policy={...policy,r2_production_science_sources:[{...grant,boundary_sha256:boundary.boundary_sha256,boundary_version:boundary.boundary_version,source_sha256:next}]};clock=now+3600001;
 await assert.rejects(reader(actor,program,evidence,null,'CAPTURE'),/CUSTOMER_PRODUCTION_SCIENCE_SOURCE_NOT_CURRENT/);
});

test('independent R2 manager forwards only the scoped production-plan GET query',()=>{
 const customer='field_customer_'+'a'.repeat(32), other='field_customer_'+'b'.repeat(32);
 const p='/api/v1/manager/fields/'+customer+'/programs/prg_r2_x';
 const qs='?view=production-plan&fact_id=program_fact_1';
 assert.equal(customerWorkspaceRoute('GET',p,customer),true);
 assert.equal(customerWorkspaceRoute('GET',p+qs,customer),true);
 assert.equal(customerWorkspaceRoute('GET',p+'?history_season_id=season-2026&fact_id=program_fact_1&view=production-plan&resource_anchor_field_id='+customer,customer),true);
 for(const method of ['POST','PUT','PATCH','DELETE','HEAD'])assert.equal(customerWorkspaceRoute(method,p+qs,customer),false);
 for(const request of [p.replace(customer,other)+qs,p+'/versions/v1'+qs,p+'/production-measures'+qs,p+'?fact_id=program_fact_1',p+'?view=production-plan',p+qs+'&view=production-plan',p+qs+'&fact_id=second',p+qs+'&resource_anchor_field_id='+other,p+qs+'&unexpected=1',p+qs+'&history_season_id=',p+qs+'&history_season_id='+('x'.repeat(129)),p+qs+'&',p+qs+'?extra=1',p+qs+'#hash',p+qs+'&history_season_id=%2F',p.replace('/programs/prg_r2_x','/weather-context')+qs])assert.equal(customerWorkspaceRoute('GET',request,customer),false,request);
 const scenario='&scenario_candidate_id=N_BASE_REFERENCE&scenario_basis_fact_id=basis-a&scenario_start=2040-02-29&scenario_end=2040-03-01';
 assert.equal(customerWorkspaceRoute('GET',p+qs+scenario,customer),true);
 assert.equal(customerWorkspaceSecondaryReadRoute('GET',p+qs+scenario,customer),true);
 for(const request of [p+qs+'&scenario_candidate_id=N_BASE_REFERENCE',p+qs+scenario+'&scenario_start=2040-02-29',
  p+qs+scenario.replace('2040-02-29','2040-02-30'),p+qs+scenario.replace('2040-03-01','2040-02-28'),
  p+qs+scenario.replace('basis-a','%2F'),p.replace(customer,other)+qs+scenario,p+qs+scenario+'&resource_anchor_field_id='+other])
  assert.equal(customerWorkspaceRoute('GET',request,customer),false,request);
 assert.equal(customerWorkspaceRoute('POST',p+qs+scenario,customer),false);
 assert.equal(managerRoute('GET','/api/v1/manager/fields/'+field+'/programs/prg_r2_x'+qs,true),false);
});

// Uses the real protected source-reader path and ADR evaluator, not a work/plan
// fixture override. The approved packet is test data and never a license grant.
test('independent reviewed sowing use changes source-derived science and keeps exact read-only replay',async()=>{
 const instant=Date.parse('2026-12-14T09:00:00Z'),decision_cutoff=new Date(instant).toISOString();
 const t='dddddddd-dddd-dddd-dddd-dddddddddddd';
 const policyBase={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject:t,
  farm_name:'Review fixture farm',revision:1,status:'ACTIVE',create_status:'REVOKED',approval_ref:'land-right-fixture',
  field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','READ_PRODUCTION_INPUTS','READ_DECISION_BASIS','CAPTURE_DECISION_BASIS'],expires_at:'2026-12-15T09:00:00Z'};
 const profile=customerWorkspaceProfile(policyBase,t);
 const scope={...profile.scope,field_id:profile.field_id},season_id='season-reviewed';
 const program={source:'manager/field-program/v1',fact_id:'program-version-test',occurred_at:'2026-12-14T08:00:00.000Z',
  payload:{...scope,season_id,program_id:'program-test',status:'DRAFT',crop_code:'CORN',targets:{planned_area_ha:20,yield_target_basis:{product_type:'GRAIN_MAIZE'}}}};
 const actor={...scope,actor_id:'fdw_'+t,action:'CAPTURE_DECISION_BASIS',mapping_version:'fdw-local-mapping-v1',valid_until_ms:instant+3600000};
 const readActor={...actor,action:'READ_DECISION_BASIS'};
 const approvalEnd='2026-12-14T10:00:00Z',issued_at='2026-12-14T08:01:00.000Z';
 const season_start_date='2027-04-01',season_end_date='2027-10-31';
 const seed={crop_code:'CORN',variety_name:'Isolation variety',lot_code:'lot-one',supplier:'Isolation supplier',source_kind:'RETAINED_ORIGINAL',original_sha256:'e'.repeat(64),maturity_system:'FAO',maturity_value:'250'};
 const content={scope,program_fact_id:program.fact_id,program_id:program.payload.program_id,season_id,decision_cutoff,
  crop_code:'CORN',product_type:'GRAIN_MAIZE',semantics:'MANAGER_DECLARED_INPUT_TRACE_ONLY',test_only:true,action_authority:false,
  seed,seasonal_ref:{fact_id:'seed-input-one',original_sha256:seed.original_sha256}};
 const evidence={...content,input_sha256:digest(content)};
 const boundary={...scope,updated_ts_ms:'1',boundary_version:'1',boundary_sha256:'a'.repeat(64),geometry_sha256:'0'.repeat(64),
  region_hint:{country_code:'NL',source_sha256:'1'.repeat(64),semantics:'COARSE_REGION_ROUTING_HINT_NOT_JURISDICTION_OR_AGRONOMIC_APPLICABILITY',scientific_qualification:'NOT_ESTABLISHED',action_authority:false}};
 const site={scope,season_id,issued_at,fact_id:'site-reviewed',content_sha256:'c'.repeat(64),region:'NL',
  reference_applicability:'REFERENCE_DOMAIN_MATCHED',season_start_date,season_end_date,texture:'HEAVY_CLAY_LOAM'};
 const records=new Map();
 const make=(i,density,mutate=x=>x)=>{
  const original_sha256=sourceHash('test-only original document version '+i);
  const raw={schema:'GEOX_REVIEWED_CUSTOMER_SOWING_V1',scope,season_id,fact_id:'reviewed-fact-'+i,issued_at,
   source_id:'customer-source-fixture',source_version:'v'+i,source_locator:'page 1, row 2',review_ref:'distinct-review-'+i,
   original_sha256,region:'NL',crop_code:'CORN',product_type:'GRAIN_MAIZE',variety_name:seed.variety_name,season_start_date,season_end_date,
   soil_texture:site.texture,high_drying_and_anchorage_risk:null,density,depth_cm:[3,5]};
  const entry=mutate({...raw,content_sha256:digest(raw)});
  const selection=[{role:'sowing.site',ref:site.fact_id,sha256:site.content_sha256},{role:'sowing.reviewed_reference',ref:entry.fact_id,sha256:entry.content_sha256}];
  const bytes=Buffer.from(JSON.stringify({scope,season_id,boundary_version:'1',boundary_sha256:boundary.boundary_sha256,inputs:{sowing:{site,reviewed_reference:entry}},selection}));
  const source_sha256=sourceHash(bytes);records.set(source_sha256,bytes);
  return {status:'ACTIVE',mode:'CURRENT',field_id:scope.field_id,season_id,boundary_sha256:boundary.boundary_sha256,boundary_version:'1',
   source_sha256,approval_ref:'bundle-right-'+i,valid_until:approvalEnd,sowing_review:{status:'ACTIVE',review_ref:entry.review_ref,
    usage:'CUSTOMER_INTERNAL_TEST_ONLY_SOWING_REFERENCE',reviewed_reference_sha256:entry.content_sha256,original_sha256,valid_until:approvalEnd}};
 };
 const density=(lower,upper)=>({basis:'SOWN_SEEDS_PER_HA',range:[lower,upper]});
 const v1=make(1,density(70000,80000)),v2=make(2,density(80000,90000)),plants=make(3,{basis:'ESTABLISHED_PLANTS_PER_HA',range:[71000,81000]});
 let policy=policyBase;
 const activate=(...grants)=>{policy={...policyBase,r2_production_science_sources:grants};};
 const reader=createCustomerProductionScienceReader({siteFromWorkbench:true,readPolicy:()=>policy,subject:t,readBundle:s=>records.get(s),
  readBoundary:async()=>boundary,assertAuthority:()=>{},clock:()=>instant,rejectSource:code=>{throw Error(code);}});
 const evalSowing=x=>evaluateNlGrainMaizeSowingV1({test_only:true,program,evidence,...x.inputs.sowing});
 const {sowing_review,...noReview}=v1;activate(noReview);
 await assert.rejects(reader(actor,program,evidence,null,'CAPTURE'),/REVIEW_USE_DENIED/);
 activate(v1);
 const first=await reader(actor,program,evidence,null,'CAPTURE'), firstResult=evalSowing(first);
 assert.equal(firstResult.seed_requirements.seeds,1500000);
 assert.equal(firstResult.measure.depth_cm,4);
 assert.deepEqual(firstResult.candidate_windows,[]);
 assert.deepEqual([firstResult.source.version,firstResult.source.reference_sha256,firstResult.source.original_sha256],['v1',sowing_review.reviewed_reference_sha256,sowing_review.original_sha256]);
 assert.equal(firstResult.action_authority,false);
 assert.equal(firstResult.production_eligible,false);
 const aggregate=computeManagerProductionScienceReferenceV1(program,evidence,{...first.inputs,nitrogen:{site:{source_catalog_version:'GEOX_PRODUCTION_KNOWLEDGE_CATALOG_V1',region:'NL'}}});
 assert.equal(aggregate.source_versions.sowing,'GEOX_REVIEWED_CUSTOMER_SOWING_V1');
 assert.equal(Object.hasOwn(aggregate.source_routes,'sowing'),false);
 assert.equal(Object.hasOwn(aggregate.knowledge_source_versions,'sowing'),false);
 assert.ok(aggregate.source_routes.nitrogen);
 const candidate=aggregate.candidates.find(c=>c.candidate_id==='SOWING_REFERENCE');
 assert.equal(candidate?.details.seed_requirements.seeds,1500000);

 await assert.rejects(reader({...actor,tenant_id:'other-tenant'},program,evidence,null,'CURRENT'),/SOURCE_NOT_CURRENT/);
 await assert.rejects(reader({...actor,field_id:'other-field'},program,evidence,null,'CURRENT'),/SOURCE_NOT_CURRENT/);
 const mismatched=make(4,density(80000,90000),r=>{const {content_sha256,...raw}=r;const changed={...raw,variety_name:'Other cultivar'};return {...changed,content_sha256:digest(changed)};});
 activate(mismatched);
 assert.equal(evalSowing(await reader(actor,program,evidence,null,'CURRENT')).measure,null);
 const altered=make(5,density(80000,90000),r=>({...r,density:density(90000,100000)}));
 activate(altered);
 await assert.rejects(reader(actor,program,evidence,null,'CURRENT'),/SOURCE_NOT_CURRENT/);
 const legacy={...v1,mode:'RETAINED'};
 activate(v2,legacy);
 const second=await reader(actor,program,evidence,null,'CURRENT'), secondResult=evalSowing(second);
 assert.equal(secondResult.seed_requirements.seeds,1700000);
 assert.notEqual(secondResult.result_sha256,firstResult.result_sha256);
 assert.throws(first.assertCurrent,/SOURCE_NOT_CURRENT/);
 const replay=await reader(readActor,program,evidence,null,'REPLAY',first.selection);
 assert.deepEqual(evalSowing(replay),firstResult);
 activate(plants,legacy);
 const plantResult=evalSowing(await reader(actor,program,evidence,null,'CURRENT'));
 assert.deepEqual(plantResult.reasons,['REVIEWED_REFERENCE_NOT_A_SOWN_SEED_RATE']);
 assert.equal(plantResult.measure,null);assert.equal(plantResult.seed_requirements,undefined);
 const rev=old=>({...old,sowing_review:{...old.sowing_review,status:'REVOKED'}});
 activate(rev(v2),rev(legacy));
 await assert.rejects(reader(actor,program,evidence,null,'CURRENT'),/REVIEW_USE_DENIED/);
 await assert.rejects(reader(readActor,program,evidence,null,'REPLAY',first.selection),/REVIEW_USE_DENIED/);
});

test('independent operating summary uses only the explicit, live customer season grant',async()=>{
 const now=Date.now(),expires=new Date(now+3600000).toISOString();
 let p={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',
  subject,farm_name:'TEST_ONLY ledger',revision:1,status:'ACTIVE',create_status:'REVOKED',
  field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'],approval_ref:'workspace-test',expires_at:expires};
 const profile=customerWorkspaceProfile(p,subject),fid=profile.field_id,path='/api/v1/manager/fields/'+fid+'/historical-production/season-a';
 const d=customerWorkspaceDirectory(()=>p,profile,async id=>id===fid);
 const assertion={...a,canonical_tenant_ref:profile.tenantRef,membership_ref:profile.membershipRef};
 const get=()=>d.resolveLandGrant({assertion,field_id:fid,action:'READ_HISTORICAL_PRODUCTION'});
 assert.equal(await get(),null);
 assert.equal(customerWorkspaceLiveRoute('GET',path+'/operating-summary',profile,()=>p),false);
 p={...p,revision:2,r2_historical_production:{field_id:fid,season_id:'season-a',approval_ref:'test-history',status:'ACTIVE',expires_at:expires,actions:['READ_HISTORICAL_PRODUCTION']}};
 const raw=await get();assert(raw);
 const grant={...profile.scope,field_id:fid,actor_id:'fdw_'+subject,action:'READ_HISTORICAL_PRODUCTION',mapping_version:raw.mapping_version,valid_until_ms:Date.parse(raw.valid_until),grant_source_ref:raw.source_ref};
 assert.equal(customerHistoricalProductionAllowed(p,grant,'season-a',subject),true);
 assert.equal(customerHistoricalProductionAllowed(p,grant,'season-b',subject),false);
 assert.equal(customerWorkspaceLiveRoute('GET',path+'/operating-summary',profile,()=>p),true);
 for(const [method,url] of [['POST',path+'/operating-summary'],['POST',path],['GET',path+'/operating-summary?season=any'],['GET',path.replace('season-a','season-b')+'/operating-summary']])
  assert.equal(customerWorkspaceLiveRoute(method,url,profile,()=>p),false);
 p={...p,revision:3,r2_historical_production:{...p.r2_historical_production,status:'REVOKED',actions:[]}};
 assert.equal(await get(),null);
 assert.equal(customerHistoricalProductionAllowed(p,grant,'season-a',subject),false);
 assert.equal(customerWorkspaceLiveRoute('GET',path+'/operating-summary',profile,()=>p),false);
});

test('additional field science action and source-use decision stay independent, exact and revocable',async()=>{
 const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',now=Date.parse('2026-12-22T04:00:00Z'),expires_at='2026-12-22T05:00:00Z';
 const base={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'TEST_ONLY independent science',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'owner-base',expires_at,
  field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','READ_PRODUCTION_INPUTS','WRITE_PRODUCTION_INPUTS','READ_DECISION_BASIS','CAPTURE_DECISION_BASIS']};
 const initial=customerWorkspaceProfile(base,subject),primary=initial.field_id,secondary='field_customer_'+sourceHash('geox.customer.secondary.v1|'+primary.slice('field_customer_'.length)).slice(0,32),third='field_customer_'+'c'.repeat(32);
 const row={field_id:third,farm_id:'farm-science',status:'ACTIVE',approval_ref:'owner-third-read',valid_until:expires_at,science_access:{status:'ACTIVE',approval_ref:'owner-third-science',valid_until:expires_at}};
 let policy={...base,r2_farm_scope:{farm_id:'farm-science',revision:1,status:'ACTIVE',approval_ref:'owner-farm',valid_until:expires_at,field_ids:[primary,secondary],second_access:{status:'ACTIVE',actions:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'],approval_ref:'owner-second',valid_until:expires_at}},
  r2_independent_farm_setup:{mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'owner-setup',valid_until:expires_at,actions:['CONFIRM_FARM_DIRECTORY']},r2_additional_field_reads:[row]};
 const s={...initial.scope,field_id:third},season_id='season-third',program={fact_id:'third-plan',payload:{...s,season_id,crop_code:'SOYBEAN'}};
 const evidence={scope:s,program_fact_id:program.fact_id,season_id,decision_cutoff:new Date(now).toISOString()};
 const actor={...s,actor_id:'fdw_'+subject,mapping_version:'fdw-local-mapping-v1',valid_until_ms:now+15000,action:'CAPTURE_DECISION_BASIS'};
 const boundary={...s,boundary_sha256:'a'.repeat(64),boundary_version:'1',region_hint:null};
 const raw={scope:s,season_id,fact_id:'third-soil-ref',issued_at:new Date(now).toISOString()};
 const soil={...raw,content_sha256:digest(raw)},inputs={nitrogen:{soil}};
 const bytes=Buffer.from(JSON.stringify({scope:s,season_id,boundary_sha256:boundary.boundary_sha256,boundary_version:'1',inputs,selection:[{role:'nitrogen.soil',ref:soil.fact_id,sha256:soil.content_sha256}]}));
 const source={status:'ACTIVE',mode:'CURRENT',field_id:third,season_id,boundary_sha256:boundary.boundary_sha256,boundary_version:'1',source_sha256:sourceHash(bytes),approval_ref:'third-original-use',valid_until:expires_at};
 let reads=0;const reader=createCustomerProductionScienceReader({siteFromWorkbench:true,readPolicy:()=>policy,subject,clock:()=>now,readBoundary:async()=>boundary,readBundle:sha=>{reads++;assert.equal(sha,source.source_sha256);return bytes;},assertAuthority:()=>{}});
 assert.equal(await reader(actor,program,evidence,null,'CAPTURE'),null);assert.equal(reads,0);
 const approved={...policy,r2_production_science_sources:[source]};
 assert.throws(()=>customerWorkspaceProfile({...approved,r2_additional_field_reads:[{...row,science_access:undefined}]},subject),/CUSTOMER_/);
 policy=approved;const got=await reader(actor,program,evidence,null,'CAPTURE');
 assert.equal(got.selection[0].ref,'sha256:'+source.source_sha256);assert.deepEqual(got.inputs,inputs);
 assert.deepEqual((await reader({...actor,action:'READ_DECISION_BASIS'},program,evidence,null,'REPLAY',got.selection)).selection,got.selection);
 // No anchor or other field can consume third's original. A mismatched
 // authority is rejected before the file read.
 const before=reads;await assert.rejects(reader({...actor,field_id:primary},program,evidence,null,'CURRENT'),/SOURCE_NOT_CURRENT/);assert.equal(reads,before);
 policy={...approved,r2_production_science_sources:[{...source,status:'REVOKED'}]};
 assert.throws(()=>got.assertCurrent(),/SOURCE_NOT_CURRENT/);
 assert.equal(await reader({...actor,action:'READ_DECISION_BASIS'},program,evidence,null,'REPLAY',got.selection),null);
});

test('additional history remains scoped to the explicit season and field without widening the original field',()=>{
 const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',now=Date.parse('2026-12-22T04:00:00Z'),expires_at='2026-12-22T05:00:00Z';
 const base={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'TEST_ONLY independent history',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'owner-base',expires_at,field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM']};
 const initial=customerWorkspaceProfile(base,subject),primary=initial.field_id,secondary='field_customer_'+sourceHash('geox.customer.secondary.v1|'+primary.slice('field_customer_'.length)).slice(0,32),third='field_customer_'+'c'.repeat(32);
 const h={season_id:'season-third',status:'ACTIVE',approval_ref:'owner-third-history',expires_at,actions:['READ_HISTORICAL_PRODUCTION','WRITE_HISTORICAL_PRODUCTION','CLOSE_PRODUCTION_SEASON']};
 const row={field_id:third,farm_id:'farm-history',status:'ACTIVE',approval_ref:'owner-third-read',valid_until:expires_at,history_access:h};
 let p={...base,r2_farm_scope:{farm_id:'farm-history',revision:1,status:'ACTIVE',approval_ref:'owner-farm',valid_until:expires_at,field_ids:[primary,secondary],second_access:{status:'ACTIVE',actions:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'],approval_ref:'owner-second',valid_until:expires_at}},r2_independent_farm_setup:{mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'owner-setup',valid_until:expires_at,actions:['CONFIRM_FARM_DIRECTORY']},r2_additional_field_reads:[row]};
 const profile=customerWorkspaceProfile(p,subject),path='/api/v1/manager/fields/'+third+'/historical-production/'+h.season_id;
 for(const [method,url,allowed] of [['GET',path,true],['POST',path,true],['POST',path+'/close',true],['GET',path+'/operating-summary',true],['POST',path+'/operating-summary',false],['GET',path+'/close',false],['GET',path.replace(third,primary),false],['GET',path.replace(h.season_id,'other'),false]]){
  assert.equal(customerWorkspaceLiveRoute(method,url,profile,()=>p,()=>now),allowed,url);
 }
 const grant={...profile.scope,field_id:third,actor_id:'fdw_'+subject,action:'READ_HISTORICAL_PRODUCTION',mapping_version:'fdw-local-mapping-v1',valid_until_ms:now+15000,grant_source_ref:{id:h.approval_ref,version:String(p.revision)+':'+sourceHash(JSON.stringify(p))}};
 assert.equal(customerHistoricalProductionAllowed(p,grant,h.season_id,subject,now),true);
 assert.equal(customerHistoricalProductionAllowed(p,{...grant,field_id:primary},h.season_id,subject,now),false);
 assert.throws(()=>customerWorkspaceProfile({...p,r2_additional_field_reads:[{...row,history_access:{...h,approval_ref:row.approval_ref}}]},subject),/CUSTOMER_ADDITIONAL_FIELD_HISTORY_ACCESS_INVALID/);
 p={...p,revision:2,r2_additional_field_reads:[{...row,history_access:{...h,status:'REVOKED',actions:[]}}]};
 assert.equal(customerWorkspaceLiveRoute('GET',path,profile,()=>p,()=>now),false);
 assert.equal(customerHistoricalProductionAllowed(p,grant,h.season_id,subject,now),false);
});

test('additional soil documents use the exact field and explicit existing soil actions, never draft authority',()=>{
 const subject='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',now=Date.parse('2026-12-22T04:00:00Z'),expires_at='2026-12-22T05:00:00Z';
 const base={schema:'geox.local-owner-customer-workspace.v1',decision:'AUTHORIZE_INDEPENDENT_CUSTOMER_TEST_ONLY',subject,farm_name:'TEST_ONLY farm',revision:1,status:'ACTIVE',create_status:'ACTIVE',approval_ref:'owner-base',expires_at,field_grants:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM','READ_SOIL_DOCUMENT','UPLOAD_SOIL_DOCUMENT','CONFIRM_SOIL_DOCUMENT']};
 const primary=customerWorkspaceProfile(base,subject).field_id,secondary='field_customer_'+sourceHash('geox.customer.secondary.v1|'+primary.slice('field_customer_'.length)).slice(0,32),third='field_customer_'+'c'.repeat(32);
 const row={field_id:third,farm_id:'farm-test',status:'ACTIVE',approval_ref:'owner-third-read',valid_until:expires_at,soil_access:{status:'ACTIVE',approval_ref:'owner-third-soil',valid_until:expires_at}};
 let p={...base,r2_farm_scope:{farm_id:'farm-test',revision:1,status:'ACTIVE',approval_ref:'owner-farm',valid_until:expires_at,field_ids:[primary,secondary],second_access:{status:'ACTIVE',actions:['READ_FIELD_GEOMETRY','READ_FIELD_PROGRAM'],approval_ref:'owner-second',valid_until:expires_at}},r2_independent_farm_setup:{mode:'TEST_ONLY',status:'ACTIVE',approval_ref:'owner-setup',valid_until:expires_at,actions:['CONFIRM_FARM_DIRECTORY']},r2_additional_field_reads:[row]};
 const profile=customerWorkspaceProfile(p,subject),path='/api/v1/fields/'+third+'/soil-documents';
 for(const [method,url,allowed] of [['GET',path,true],['POST',path,true],['POST',path+'/record/confirm',true],['GET',path+'/record/1/original',true],['GET',path+'/record/0/original',false],['GET',path+'/record/1/original?other=x',false],['POST',path+'/record/1/original',false],['GET',path.replace(third,secondary),false]]){
  assert.equal(customerWorkspaceLiveRoute(method,url,profile,()=>p,()=>now),allowed,url);
 }
 assert.throws(()=>customerWorkspaceProfile({...p,r2_additional_field_reads:[{...row,soil_access:{...row.soil_access,approval_ref:row.approval_ref}}]},subject),/CUSTOMER_ADDITIONAL_FIELD_SOIL_ACCESS_INVALID/);
 const noGrant={...p,r2_additional_field_reads:[{field_id:third,farm_id:'farm-test',status:'ACTIVE',approval_ref:'owner-third-read',valid_until:expires_at}]};
 assert.equal(customerWorkspaceLiveRoute('POST',path,profile,()=>noGrant,()=>now),false);
 p={...p,revision:2,r2_additional_field_reads:[{...row,soil_access:{...row.soil_access,status:'REVOKED'}}]};
 assert.equal(customerWorkspaceLiveRoute('GET',path,profile,()=>p,()=>now),false);
 assert.equal(customerWorkspaceLiveRoute('GET','/api/v1/manager/fields/'+third+'/programs',profile,()=>p,()=>now),true);
});
