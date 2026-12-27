import {validateCustomerAdrGatewayEdge} from './customer-adr-local-admission.mjs';

export function deriveGateway(source,map,contractUrl,r2=false,keepManagerLanding=false,customerField=null,customerSecondaryField=null,farmSetup=false,customerAdrEdge=null,additionalCustomerFields=[],additionalPlanWrites=[],additionalBoundaryWrites=[],additionalWorkFields=[],additionalOperatingWrites=[],additionalScienceFields=[],additionalResourceFields=[],additionalMeasureWrites=[],reviewerGateway=null){
 if(customerField!==null&&(!r2||!/^field_customer_[a-f0-9]{32}$/.test(customerField)))throw Error('CUSTOMER_GATEWAY_SCOPE_INVALID');
 if(customerSecondaryField!==null&&(customerField===null||customerSecondaryField===customerField||!/^field_customer_[a-f0-9]{32}$/.test(customerSecondaryField)))throw Error('CUSTOMER_SECONDARY_GATEWAY_SCOPE_INVALID');
 if(!Array.isArray(additionalCustomerFields)||additionalCustomerFields.length>18||new Set(additionalCustomerFields).size!==additionalCustomerFields.length||
    additionalCustomerFields.length&&(!farmSetup||customerField===null||customerSecondaryField===null||additionalCustomerFields.some(x=>typeof x!=='string'||!/^field_customer_[a-f0-9]{32}$/.test(x)||x===customerField||x===customerSecondaryField)))throw Error('CUSTOMER_ADDITIONAL_GATEWAY_SCOPE_INVALID');
 if(!Array.isArray(additionalPlanWrites)||new Set(additionalPlanWrites).size!==additionalPlanWrites.length||
    additionalPlanWrites.some(x=>!additionalCustomerFields.includes(x)))throw Error('CUSTOMER_ADDITIONAL_GATEWAY_WRITE_SCOPE_INVALID');
 if(!Array.isArray(additionalBoundaryWrites)||new Set(additionalBoundaryWrites).size!==additionalBoundaryWrites.length||
    additionalBoundaryWrites.some(x=>!additionalCustomerFields.includes(x)))throw Error('CUSTOMER_ADDITIONAL_GATEWAY_BOUNDARY_SCOPE_INVALID');
 if(!Array.isArray(additionalWorkFields)||new Set(additionalWorkFields).size!==additionalWorkFields.length||
    additionalWorkFields.some(x=>!additionalCustomerFields.includes(x)))throw Error('CUSTOMER_ADDITIONAL_GATEWAY_WORK_SCOPE_INVALID');
 if(!Array.isArray(additionalOperatingWrites)||new Set(additionalOperatingWrites).size!==additionalOperatingWrites.length||
    additionalOperatingWrites.some(x=>!additionalPlanWrites.includes(x)))throw Error('CUSTOMER_ADDITIONAL_GATEWAY_OPERATING_SCOPE_INVALID');
 if(!Array.isArray(additionalScienceFields)||new Set(additionalScienceFields).size!==additionalScienceFields.length||
    additionalScienceFields.some(x=>!additionalCustomerFields.includes(x)))throw Error('CUSTOMER_ADDITIONAL_GATEWAY_SCIENCE_SCOPE_INVALID');
 if(!Array.isArray(additionalResourceFields)||new Set(additionalResourceFields).size!==additionalResourceFields.length||additionalResourceFields.some(x=>!additionalCustomerFields.includes(x)))throw Error('CUSTOMER_ADDITIONAL_GATEWAY_RESOURCE_SCOPE_INVALID');
 if(!Array.isArray(additionalMeasureWrites)||new Set(additionalMeasureWrites).size!==additionalMeasureWrites.length||additionalMeasureWrites.some(x=>!additionalPlanWrites.includes(x)||!additionalScienceFields.includes(x)))throw Error('CUSTOMER_ADDITIONAL_GATEWAY_MEASURE_SCOPE_INVALID');
 const selectedAdrField=customerAdrEdge?.field_id;
 if(customerAdrEdge!==null&&(!customerField||!(selectedAdrField===customerField||farmSetup&&(selectedAdrField===customerSecondaryField||additionalScienceFields.includes(selectedAdrField)))))throw Error('CUSTOMER_ADR_GATEWAY_TEST_ONLY_BINDING_INVALID');
 const adr=customerAdrEdge===null?null:validateCustomerAdrGatewayEdge(customerAdrEdge,selectedAdrField);
 // Optional same-origin transport to the already independently authenticated
 // native reviewer listener. Never grant reviewer identity or scope here.
 if(reviewerGateway!==null&&(!adr?.pdf_registration_sources?.length||
    !reviewerGateway||reviewerGateway.mode!=='TEST_ONLY'||reviewerGateway.route_approval_ref!==adr.route_approval_ref||
    typeof reviewerGateway.origin!=='string'||!/^http:\/\/127\.0\.0\.1:[1-9][0-9]{3,4}$/.test(reviewerGateway.origin)||
    Number(new URL(reviewerGateway.origin).port)<1024||Number(new URL(reviewerGateway.origin).port)>65535||
    Object.keys(reviewerGateway).length!==3))throw Error('CUSTOMER_ADR_REVIEWER_GATEWAY_BINDING_INVALID');

 let s=source;
 function once(a,b){if(s.split(a).length!==2)throw Error('GATEWAY_SOURCE_ANCHOR_MISMATCH:'+a.slice(0,80));s=s.replace(a,()=>b);}
once("const fdwService='http://127.0.0.1:14174';","const fdwService='http://127.0.0.1:14174';\nconst managerService='http://127.0.0.1:14175';\nconst managerAssets="+JSON.stringify(map)+";\nimport {"+(customerField===null?"managerRoute,field":customerSecondaryField===null?"customerWorkspaceRoute,field":"customerWorkspaceStructuralRoute,field")+"} from "+JSON.stringify(contractUrl)+";\n"+(adr?"import {customerAdrSourceGatewayRoute} from "+JSON.stringify(new URL('./customer-adr-local-admission.mjs',import.meta.url).href)+";\nconst customerAdrEdge="+JSON.stringify(adr)+";\n":""));
once("const url=new URL(req.url,gatewayBase),path=url.pathname,method=req.method;","const url=new URL(req.url,gatewayBase),path=url.pathname,method=req.method;\n  if(method==='GET'&&Object.hasOwn(managerAssets,path)&&!url.search){const file=managerAssets[path];const mime="+(r2===true?"(path==='/manager'||path==='/manager/decisions')":"path==='/manager'")+"?'text/html; charset=utf-8':file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.png')?'image/png':'application/octet-stream';res.writeHead(200,{'content-type':mime,...noCache,'content-security-policy':\"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "+(r2===true?"img-src 'self' data: https://tile.openstreetmap.org https://service.pdok.nl https://tiles.maps.eox.at https://imagery.nationalmap.gov; connect-src 'self' https://service.pdok.nl https://api.pdok.nl https://photon.komoot.io; ":"")+"object-src 'none'; frame-ancestors 'none'; base-uri 'none'\"});return res.end(readFileSync(file));}\n  const isManager="+(customerField===null?"managerRoute(method,req.url"+(r2===true?",true":"")+")":(customerSecondaryField===null?"customerWorkspaceRoute(method,req.url,"+JSON.stringify(customerField)+")":"customerWorkspaceStructuralRoute(method,req.url,"+JSON.stringify(customerField)+","+JSON.stringify(customerSecondaryField)+(additionalCustomerFields.length?",true,"+JSON.stringify(additionalCustomerFields)+(additionalPlanWrites.length||additionalBoundaryWrites.length||additionalWorkFields.length||additionalOperatingWrites.length||additionalScienceFields.length||additionalResourceFields.length||additionalMeasureWrites.length?","+JSON.stringify(additionalPlanWrites):"")+(additionalBoundaryWrites.length||additionalWorkFields.length||additionalOperatingWrites.length||additionalScienceFields.length||additionalResourceFields.length||additionalMeasureWrites.length?","+JSON.stringify(additionalBoundaryWrites):"")+(additionalWorkFields.length||additionalOperatingWrites.length||additionalScienceFields.length||additionalResourceFields.length||additionalMeasureWrites.length?","+JSON.stringify(additionalWorkFields):"")+(additionalOperatingWrites.length||additionalScienceFields.length||additionalResourceFields.length||additionalMeasureWrites.length?","+JSON.stringify(additionalOperatingWrites):"")+(additionalScienceFields.length||additionalResourceFields.length||additionalMeasureWrites.length?","+JSON.stringify(additionalScienceFields):"")+(additionalResourceFields.length||additionalMeasureWrites.length?","+JSON.stringify(additionalResourceFields):"")+(additionalMeasureWrites.length?","+JSON.stringify(additionalMeasureWrites):""):farmSetup?",true":"")+")")+(adr?"||customerAdrSourceGatewayRoute(method,req.url,customerAdrEdge)":""))+";\n  const managerNamespace=path.startsWith('/api/v1/manager/')||path.startsWith('/api/v1/fields/');\n  if(managerNamespace&&!isManager)return abort(res,'E2E01_ROUTE_OR_SCOPE_DENIED',403);");
once("location:'/auth/complete'",r2===true&&!keepManagerLanding?"location:'/manager/decisions'":"location:'/manager'");
// A failed callback still consumes the pending state and rejects with 403.
// Only the ordinary R2 customer's browser gets a static recovery link. Machine
// clients keep the original JSON error, and no code/state or token is reflected.
if(r2===true&&customerField!==null){
 const rejection="return abort(res,'OIDC_CALLBACK_STATE_INVALID');";
 const recovery="<!doctype html><html lang=\"zh-CN\"><head><meta charset=\"utf-8\"><title>请重新登录 GEOX</title></head><body><main><h1>登录会话已失效</h1><p>此登录请求已失效或不匹配。请从经理入口重新登录。没有执行任何业务操作。</p><p><a href=\"/auth/login\">重新登录</a></p><p>OIDC_CALLBACK_STATE_INVALID</p></main></body></html>";
 once(rejection,"{if(String(req.headers.accept||'').split(',').some(v=>{const [type,...params]=v.trim().split(';');return type==='text/html'&&!params.some(p=>/^q\\s*=\\s*0(?:\\.0*)?$/i.test(p.trim()))})){res.writeHead(403,{'content-type':'text/html; charset=utf-8',...noCache,'content-security-policy':\"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'\"});return res.end("+JSON.stringify(recovery)+");}"+rejection+"}");
}

once("!safeForward(path,method)",customerField===null?"!(isManager||safeForward(path,method))":"!isManager");
if(reviewerGateway){
 const reviewerPath='/test-only/customer-sources/private-pdf/reviewer/';
 const workbench=reviewerPath+'workbench';
 const posts=['originals','compilations','candidates','decision'].map(x=>reviewerPath+x);
 // Pending PKCE state retains only an exact boolean entry selection, never
 // an arbitrary redirect or a browser-provided identity.
 once("pending.set(id,{state,verifier,nonce,expires:Date.now()+300_000});",
  "pending.set(id,{state,verifier,nonce,expires:Date.now()+300_000,reviewerEntry:req.url==='/auth/login?entry=adr-review'});");
 const callbackLanding=r2===true&&!keepManagerLanding?"location:'/manager/decisions'":"location:'/manager'";
 once(callbackLanding,"location:p.reviewerEntry?"+JSON.stringify(workbench)+":"+callbackLanding.slice("location:".length));

 once("if(!path.startsWith('/api/')||!isManager)return abort(res,'GATEWAY_ROUTE_NOT_FOUND',404);",
  "const isReviewer=Date.parse(customerAdrEdge.valid_until)>Date.now()&&((method==='GET'&&req.url==="+JSON.stringify(workbench)+")||(method==='POST'&&"+JSON.stringify(posts)+".includes(req.url)));\n  if(!isReviewer&&(!path.startsWith('/api/')||!isManager))return abort(res,'GATEWAY_ROUTE_NOT_FOUND',404);");
}

// Extend existing CSRF and content checks to PUT. Require exact origin for manager writes.
const writes="['POST','PATCH'].includes(method)";
if(s.split(writes).length!==3)throw Error('GATEWAY_WRITE_ANCHOR_COUNT');
s=s.replaceAll(writes,()=> "['POST','PATCH','PUT'].includes(method)");
once("const headers={authorization:'Bearer '+item.session.token,'x-fdw-tenant-ref':JSON.stringify({issuer,id:'fdw-local-tenant-a',version:'1'})};","if(isManager&&method!=='GET'&&req.headers.origin!==gatewayBase)return abort(res,'CSRF_OR_ORIGIN_INVALID');\n  const headers={authorization:'Bearer '+item.session.token,...(isManager?{}:{'x-fdw-tenant-ref':JSON.stringify({issuer,id:'fdw-local-tenant-a',version:'1'})})};");
once("fetch(fdwService+path+url.search,","fetch(("+ (reviewerGateway?"isReviewer?"+JSON.stringify(reviewerGateway.origin)+":":"")+"isManager?managerService:fdwService)+path+url.search,");
if(reviewerGateway){
 once("const item=sessionFrom(req);if(!item)return abort(res,'SESSION_REQUIRED',401);",
  "const item=sessionFrom(req);if(!item){if(isReviewer&&method==='GET'){res.writeHead(302,{location:'/auth/login?entry=adr-review',...noCache});return res.end();}return abort(res,'SESSION_REQUIRED',401);}");
 once("if(isManager&&method!=='GET'&&req.headers.origin!==gatewayBase)", "if((isManager||isReviewer)&&method!=='GET'&&req.headers.origin!==gatewayBase)");
 once("...(isManager?{}:{'x-fdw-tenant-ref'", "...((isManager||isReviewer)?{}:{'x-fdw-tenant-ref'");
 once("res.writeHead(upstream.status,{'content-type':'application/json; charset=utf-8',...noCache});return res.end(result);",
  `if(isReviewer&&method==='GET'&&upstream.status===200){const csp=upstream.headers.get('content-security-policy')||'';const nonce=/(?:^| )script-src 'nonce-([a-f0-9]{32})';/.exec(csp)?.[1];if(!nonce||csp!=="default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"||upstream.headers.get('content-type')!=='text/html; charset=utf-8'||Buffer.byteLength(result,'utf8')>128*1024)return abort(res,'REVIEWER_RESPONSE_INVALID',502);res.writeHead(200,{'content-type':'text/html; charset=utf-8','content-security-policy':csp,...noCache});return res.end(result); }\n  res.writeHead(upstream.status,{'content-type':'application/json; charset=utf-8',...noCache});return res.end(result);`);
}

// The frozen gateway input cap remains 200 KB for every other route. Only an
// explicitly opted-in PDF original slot may carry the bounded base64 envelope.
if(adr?.pdf_slots?.length||adr?.pdf_registration_sources?.length)once("if(bytes>200_000)return abort(res,'REQUEST_TOO_LARGE',413);",
 "if(bytes>("+(reviewerGateway?"isReviewer?8192:":"")+"isManager&&method==='POST'&&(path.startsWith('/api/v1/manager/customer-adr-sources/pdf-originals/')&&!path.endsWith('/draft-claims')||path.startsWith('/api/v1/manager/customer-adr-sources/pdf-registrations/'))&&customerAdrSourceGatewayRoute(method,req.url,customerAdrEdge)?2797228:200_000))return abort(res,'REQUEST_TOO_LARGE',413);");

// Only an already-admitted seasonal seed intake POST may use the photo
// envelope. Existing route authorization, CSRF and server schemas still apply.
const productionInputsPath=String.raw`^/api/v1/manager/fields/[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}/seasons/[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}/production-inputs$`;
if(r2===true&&s.includes("if(bytes>")){
 once("if(bytes>","if(isManager&&method==='POST'&&new RegExp("+JSON.stringify(productionInputsPath)+").test(req.url)){if(bytes>5_700_000)return abort(res,'REQUEST_TOO_LARGE',413);}else if(bytes>");
}

// Exact reference-field private research GET only: retained archive response ~3.58MB.
// Keep the original response cap for all other requests; no access rule change.
once("const result=await upstream.text();if(result.length>1_000_000)return abort(res,'RESPONSE_TOO_LARGE',502);","const result=await upstream.text();\n  const boundedResearchRead=isManager&&method==='GET'&&req.url==='/api/v1/manager/fields/'+field+'/research-scenarios';\n  const boundedProductionRead="+(r2===true?"isManager&&method==='GET'&&new RegExp("+JSON.stringify(productionInputsPath)+").test(req.url)":"false")+";\n  if(boundedProductionRead?Buffer.byteLength(result,'utf8')>6_000_000:boundedResearchRead?Buffer.byteLength(result,'utf8')>4_000_000:result.length>1_000_000)return abort(res,'RESPONSE_TOO_LARGE',502);");
 return s;
}

// R1 uses the original OIDC gateway but not its mixed business proxy.
export function isManagerObserveRead(method,raw){
 if(method!=='GET'||typeof raw!=='string'||raw.length>8192||/[\x00-\x20#\\]/.test(raw))return false;
 if(raw==='/api/v1/manager/fields'||raw==='/api/v1/manager/fields/field_test_cook_station_context/customer-native-twin')return true;
 if(/^\/api\/v1\/manager\/fields\/[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}\/(?:geometry|weather-context|current-condition|recorded-context)$/.test(raw)||/^\/api\/v1\/fields\/[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}\/soil-documents$/.test(raw))return true;
 if(/^\/api\/v1\/manager\/fields\/[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}\/(?:historical-forecast|crop-reviews(?:\/[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}\/(?:scientific-result|knowledge-evidence))?)$/.test(raw))return true;
 const [path,query,...extra]=raw.split('?');
 if(extra.length||!/^\/api\/v1\/manager\/fields\/[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}\/observations$/.test(path))return false;
 if(query===undefined)return true;
 const q=new URLSearchParams(query);
 if([...q.keys()].some(k=>!['limit','cursor','view'].includes(k))||q.getAll('limit').length>1||q.getAll('cursor').length>1||q.getAll('view').length>1)return false;
 if(q.has('view')&&(path!=='/api/v1/manager/fields/field_test_cook_station_context/observations'||!['latest','recent'].includes(q.get('view'))||q.get('view')==='latest'&&q.has('cursor')))return false;
 if(q.has('limit')&&q.get('limit')!=='50')return false;
 const cursor=q.get('cursor');
 return cursor===null||cursor.length>0&&cursor.length<=4096;
}
export function deriveObserveGateway(source,map,contractUrl){
 let s=source;
 function once(a,b){if(s.split(a).length!==2)throw Error('R1_GATEWAY_SOURCE_ANCHOR_MISMATCH');s=s.replace(a,()=>b);}
 once("const fdwService='http://127.0.0.1:14174';","const fdwService='http://127.0.0.1:14176';\nconst observeAssets="+JSON.stringify(map)+";\nimport {isManagerObserveRead} from "+JSON.stringify(contractUrl)+";\n");
 once("const url=new URL(req.url,gatewayBase),path=url.pathname,method=req.method;","const url=new URL(req.url,gatewayBase),path=url.pathname,method=req.method;\n  if(method==='GET'&&Object.hasOwn(observeAssets,req.url)){const file=observeAssets[req.url];const mime=path==='/customer/workspace'?'text/html; charset=utf-8':file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':file.endsWith('.svg')?'image/svg+xml':file.endsWith('.png')?'image/png':'application/octet-stream';res.writeHead(200,{'content-type':mime,...noCache,'content-security-policy':\"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org https://service.pdok.nl https://tiles.maps.eox.at https://imagery.nationalmap.gov; connect-src 'self' https://service.pdok.nl; object-src 'none'; frame-ancestors 'none'; base-uri 'none'\"});return res.end(readFileSync(file));}");
 once("location:'/auth/complete'","location:'/customer/workspace'");
 once("if(!path.startsWith('/api/')||!safeForward(path,method))return abort(res,'GATEWAY_ROUTE_NOT_FOUND',404);","if(!isManagerObserveRead(method,req.url))return abort(res,'R1_OBSERVE_ROUTE_DENIED',404);");
 once("const headers={authorization:'Bearer '+item.session.token,'x-fdw-tenant-ref':JSON.stringify({issuer,id:'fdw-local-tenant-a',version:'1'})};","const headers={authorization:'Bearer '+item.session.token};");
 // The existing Cook reader is bounded to eight days / 4000 observations.
 // Preserve that complete read; only its exact successful GET has a larger finite byte cap.
 once("const result=await upstream.text();if(result.length>1_000_000)return abort(res,'RESPONSE_TOO_LARGE',502);","const result=await upstream.text();\n  const boundedCookWeatherRead=method==='GET'&&req.url==='/api/v1/manager/fields/field_test_cook_station_context/weather-context'&&upstream.status===200;\n  if(boundedCookWeatherRead?Buffer.byteLength(result,'utf8')>4_000_000:result.length>1_000_000)return abort(res,'RESPONSE_TOO_LARGE',502);");
 return s;
}
