import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveObserveGateway,isManagerObserveRead} from './gateway-derive.mjs';
test('R1 gateway forwards only inventory, observation and historical forecast GETs',()=>{
 const base='/api/v1/manager/fields',obs=base+'/field-a/observations';
 for(const path of [base,obs,obs+'?limit=50',obs+'?limit=50&cursor=abc.def',base+'/field-a/historical-forecast'])assert.equal(isManagerObserveRead('GET',path),true);
 for(const method of ['POST','PUT','PATCH','DELETE','HEAD','OPTIONS'])for(const path of [base,obs,base+'/field-a/historical-forecast'])assert.equal(isManagerObserveRead(method,path),false);
 for(const path of [base+'?tenant_id=x',obs+'?tenant_id=x',obs+'?limit=100',obs+'?limit=50&limit=50',obs+'?cursor=',obs+'?cursor=a&cursor=b',base+'/../fields',base+'/%66ield-a/observations',obs+'#fragment',base+'/field-a/customer-native-twin',base+'/field-a/historical-forecast?tenant_id=x',base+'/field-a/historical-forecast?','/api/cases','/api/bootstrap','/api/product/v1/overview','/api/v1/ao-act/tasks','http://127.0.0.1:14176'+obs])assert.equal(isManagerObserveRead('GET',path),false,path);
});
test('derivation uses exact original anchors and access-token forwarding, not mixed business proxy',()=>{
 const source=[
 "const fdwService='http://127.0.0.1:14174';",
 "const url=new URL(req.url,gatewayBase),path=url.pathname,method=req.method;",
 "location:'/auth/complete'",
 "if(!path.startsWith('/api/')||!safeForward(path,method))return abort(res,'GATEWAY_ROUTE_NOT_FOUND',404);",
 "const headers={authorization:'Bearer '+item.session.token,'x-fdw-tenant-ref':JSON.stringify({issuer,id:'fdw-local-tenant-a',version:'1'})};",
 "fetch(fdwService+path+url.search,",
 "const result=await upstream.text();if(result.length>1_000_000)return abort(res,'RESPONSE_TOO_LARGE',502);"
 ].join('\n');
 const map={'/customer/workspace':"C:/test/$&/index.html"};
 const result=deriveObserveGateway(source,map,'file:///gateway-derive.mjs');
 assert(result.includes(JSON.stringify(map)));assert(result.includes("img-src 'self' data: https://tile.openstreetmap.org https://service.pdok.nl https://tiles.maps.eox.at https://imagery.nationalmap.gov; connect-src 'self' https://service.pdok.nl;"));assert(result.includes("script-src 'self'"));assert(!result.includes('https:;'));assert(result.includes("location:'/customer/workspace'"));
 assert(result.includes("const fdwService='http://127.0.0.1:14176';"));
 assert(result.includes("if(!isManagerObserveRead(method,req.url))"));
 assert(result.includes("const headers={authorization:'Bearer '+item.session.token};"));
 assert(!result.includes('x-fdw-tenant-ref'));assert(!result.includes('safeForward(path,method)'));
 assert.throws(()=>deriveObserveGateway(source.replace("location:'/auth/complete'",""),map,'file:///gateway-derive.mjs'),/R1_GATEWAY_SOURCE_ANCHOR_MISMATCH/);
});

test('recorded review routes are GET only; no command, raw basis or scope override',()=>{
 const base='/api/v1/manager/fields/field-a/crop-reviews';
 for(const path of [base,base+'/review-a/scientific-result',base+'/review-a/knowledge-evidence']){
  assert.equal(isManagerObserveRead('GET',path),true);
  for(const method of ['POST','PUT','PATCH','DELETE','HEAD'])assert.equal(isManagerObserveRead(method,path),false);
  assert.equal(isManagerObserveRead('GET',path+'?tenant_id=foreign'),false);
 }
 for(const path of [base+'/review-a',base+'/review-a/native-assessment',base+'/review-a/followups',base+'/review-a/climate-context',base+'/../scientific-result'])assert.equal(isManagerObserveRead('GET',path),false);
});

test('managed field geometry and soil inventory are exact GETs, not mixed commands or original document download',()=>{
 const paths=['/api/v1/manager/fields/field-a/geometry','/api/v1/fields/field-a/soil-documents'];
 for(const path of paths){assert.equal(isManagerObserveRead('GET',path),true);
 for(const method of ['POST','PUT','PATCH','DELETE','HEAD','OPTIONS'])assert.equal(isManagerObserveRead(method,path),false);
 for(const suffix of ['?tenant_id=other','?','/','/doc-a/1/original','/doc-a/confirm'])assert.equal(isManagerObserveRead('GET',path+suffix),false);}
});

test('weather and current condition are exact GETs; no caller-controlled coordinates or source',()=>{
 for(const kind of ['weather-context','current-condition']){
 const path='/api/v1/manager/fields/field-a/'+kind;
 assert.equal(isManagerObserveRead('GET',path),true);
 for(const method of ['POST','PUT','PATCH','DELETE','HEAD','OPTIONS'])assert.equal(isManagerObserveRead(method,path),false);
 for(const suffix of ['?latitude=0','?source=test','?tenant_id=other','?','/'])assert.equal(isManagerObserveRead('GET',path+suffix),false);
 }
});

test('recorded context only exact GET',()=>{const p='/api/v1/manager/fields/field-a/recorded-context';assert.equal(isManagerObserveRead('GET',p),true);for(const m of ['POST','PUT','DELETE','HEAD'])assert.equal(isManagerObserveRead(m,p),false);for(const q of ['?','?tenant_id=x','/other'])assert.equal(isManagerObserveRead('GET',p+q),false);});

test('Cook latest and recent views remain exact GETs; no scope or arbitrary query expansion',()=>{const p='/api/v1/manager/fields/field_test_cook_station_context/observations';for(const q of ['?limit=50&view=latest','?limit=50&view=recent','?limit=50&view=recent&cursor=a.b'])assert.equal(isManagerObserveRead('GET',p+q),true);for(const q of ['?view=latest&cursor=a','?view=latest&view=recent','?view=unknown','?view=latest&tenant_id=x'])assert.equal(isManagerObserveRead('GET',p+q),false);assert.equal(isManagerObserveRead('GET',p.replace('field_test_cook_station_context','field-a')+'?view=latest'),false);assert.equal(isManagerObserveRead('POST',p+'?view=latest'),false);});

test('Cook native twin exact GET only; no scenario or other field route',()=>{const p='/api/v1/manager/fields/field_test_cook_station_context/customer-native-twin';assert.equal(isManagerObserveRead('GET',p),true);for(const m of ['POST','PUT','PATCH','DELETE','HEAD','OPTIONS'])assert.equal(isManagerObserveRead(m,p),false);for(const u of [p+'?',p+'?scope=other',p+'/scenarios',p.replace('field_test_cook_station_context','field-other')])assert.equal(isManagerObserveRead('GET',u),false);});

test('Cook weather response cap is finite and isolated to the exact successful authorized GET',()=>{
 const source=[
  "const fdwService='http://127.0.0.1:14174';",
  "const url=new URL(req.url,gatewayBase),path=url.pathname,method=req.method;",
  "location:'/auth/complete'",
  "if(!path.startsWith('/api/')||!safeForward(path,method))return abort(res,'GATEWAY_ROUTE_NOT_FOUND',404);",
  "const headers={authorization:'Bearer '+item.session.token,'x-fdw-tenant-ref':JSON.stringify({issuer,id:'fdw-local-tenant-a',version:'1'})};",
  "const result=await upstream.text();if(result.length>1_000_000)return abort(res,'RESPONSE_TOO_LARGE',502);"
 ].join('\n');
 const derived=deriveObserveGateway(source,{},'file:///gateway-derive.mjs');
 const guard=derived.slice(derived.indexOf('const boundedCookWeatherRead='));
 const allow=new Function('method','req','upstream','result','Buffer','abort','res',guard+'\nreturn true;');
 const path='/api/v1/manager/fields/field_test_cook_station_context/weather-context';
 const run=(method,url,status,result)=>allow(method,{url},{status},result,Buffer,(_res,error,code)=>({error,code}),{});
 const rejected={error:'RESPONSE_TOO_LARGE',code:502};
 assert.equal(run('GET',path,200,'a'.repeat(1_000_001)),true);
 assert.equal(run('GET',path,200,'a'.repeat(4_000_000)),true);
 assert.deepEqual(run('GET',path,200,'a'.repeat(4_000_001)),rejected);
 assert.deepEqual(run('GET',path,200,'中'.repeat(1_333_334)),rejected);
 for(const [method,url,status] of [['GET',path+'?',200],['GET',path.replace('field_test_cook_station_context','field-other'),200],['GET',path.replace('weather-context','observations'),200],['POST',path,200],['GET',path,403]]) {
  assert.equal(run(method,url,status,'a'.repeat(1_000_000)),true);
  assert.deepEqual(run(method,url,status,'a'.repeat(1_000_001)),rejected);
 }
 assert.throws(()=>deriveObserveGateway(source.replace("const result=await upstream.text();if(result.length>1_000_000)return abort(res,'RESPONSE_TOO_LARGE',502);",''),{},'file:///gateway-derive.mjs'),/R1_GATEWAY_SOURCE_ANCHOR_MISMATCH/);
});
