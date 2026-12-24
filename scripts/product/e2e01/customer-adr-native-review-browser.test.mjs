// Built R2 customer UI against synthetic local HTTP responses only.
// Use the real native host test separately to prove actual ADR HTTP calls.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium,expect} from '@playwright/test';
const dist=resolve('apps/web/.local-manager-r2-decide/dist');
const fid='field_customer_00000000000000000000000000000001',rid='fixture-question',ts=1760000000000;
const field={field_id:fid,name:'P16 fixture',area_ha:null,field_updated_ts_ms:ts};
const geometry={type:'Polygon',coordinates:[[[1,1],[1.001,1],[1.001,1.001],[1,1.001],[1,1]]]};
const question={review_id:rid,status:'PENDING_NATIVE_ASSESSMENT',action_authority:false,created_at:'2026-12-23T10:00:00Z',intent:{review_id:rid,crop_codes:['CORN','SOYBEAN'],target_start_date:'2027-04-01',target_end_date:'2027-10-01',documents:[]}};
const review='/api/v1/manager/fields/'+fid+'/crop-reviews/'+rid;
let state='denied',writes=0,providerAttempts=0;
const assessment=()=>({ok:true,attempt_id:'fixture-attempt',status:state==='finished'?'NATIVE_RETRIEVAL_RECORDED_CONTEXT_REQUIRED':'NOT_REQUESTED',error_code:null,assessment_refs:[],receipts:[],action_authority:false,scientific_result_content_display_authority:'NOT_ESTABLISHED',...(state==='finished'?{}:{native_request_available:state==='ready',native_request_scope:'A01_A07_RETRIEVAL_ONLY'})});
const json=(res,status,body)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(body));};
const server=createServer(async(req,res)=>{try{
 const p=new URL(req.url,'http://127.0.0.1').pathname;
 if(req.method!=='GET'){
  writes++;if(req.method==='POST'&&p===review+'/native-assessment'&&state==='ready'){state='finished';return json(res,200,assessment());}
  return json(res,403,{ok:false,error:'FIXTURE_DENIED'});
 }
 if(p==='/api/session')return json(res,200,{authenticated:true,csrf:'a'.repeat(43),expiresAt:new Date(Date.now()+3600000).toISOString()});
 if(p==='/api/v1/manager/fields')return json(res,200,{ok:true,fields:[field],workspace_name:'P16 fixture farm'});
 if(p.endsWith('/geometry'))return json(res,200,{ok:true,field_id:fid,geometry,geometry_updated_ts_ms:ts,field_updated_ts_ms:ts});
 if(p.endsWith('/programs'))return json(res,200,{ok:true,item:{field_id:fid,seasons:[],programs:[]},test_only:true,production_eligible:false,action_authority:false});
 if(p.endsWith('/soil-documents'))return json(res,200,{ok:true,field_id:fid,documents:[],authority_ceiling:'USER_ASSERTION',scientific_qualification:'NOT_ESTABLISHED'});
 if(p.endsWith('/crop-reviews'))return json(res,200,{ok:true,reviews:[question],more_history_available:false});
 if(p.endsWith('/recorded-context'))return json(res,200,{ok:true,field_id:fid,action_authority:false});
 if(p.endsWith('/native-assessment'))return json(res,200,assessment());
 if(p.endsWith('/scientific-result'))return json(res,200,{ok:true,status:'NOT_REQUESTED',display_status:'NO_COMPLETED_ASSESSMENTS',action_authority:false,assessments:[]});
 if(p.endsWith('/climate-context'))return json(res,200,{ok:true,field_id:fid,review_id:rid,status:'NOT_RECORDED',manifest_ref:null,stations:[],action_authority:false});
 if(p==='/manager/decisions'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});return res.end(await readFile(resolve(dist,'index.html')));}
 if(/^\/manager-assets\/assets\/[A-Za-z0-9_.-]+\.(js|css|png|svg|woff2?)$/.test(p)){const n=p.split('/').pop();res.writeHead(200,{'content-type':n.endsWith('.js')?'application/javascript':n.endsWith('.css')?'text/css':'application/octet-stream'});return res.end(await readFile(resolve(dist,'assets',n)));}
 return json(res,503,{ok:false});
}catch{if(!res.headersSent)json(res,500,{ok:false});else res.end();}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.GEOX_TEST_CHROMIUM??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(12000);
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();providerAttempts++;return r.abort();});
 const compare=async()=>{await page.goto(origin+'/manager/decisions');await page.getByRole('button',{name:'查看P16 fixture的原生产计划与依据',exact:true}).click();await page.getByRole('navigation',{name:'计划工作台分区'}).getByRole('button',{name:'总览',exact:true}).click();await page.getByRole('button',{name:'比较作物方案',exact:true}).click();};
 await compare();
 const absent=page.getByRole('button',{name:'申请原生知识检索',exact:true});
 await expect(absent).toBeDisabled();
 await expect(page.getByText('当前问题尚未取得独立原生科学评价接入许可，仍可继续经营方案比较',{exact:true})).toHaveCount(2);
 assert.equal(writes,0);
 state='ready';await compare();
 const request=page.getByRole('button',{name:'申请原生知识检索',exact:true});await expect(request).toBeEnabled();
 await expect(page.getByText('当前许可仅支持原生知识检索，尚不允许科学适用性评价或生产建议。',{exact:true})).toBeVisible();
 await request.click();
 await expect(page.getByText('已取得原生知识检索回执，尚未执行科学适用性评价',{exact:true})).toHaveCount(2);
 assert.equal(writes,1);
 await expect(page.getByRole('button',{name:'申请科学评价',exact:true})).toBeDisabled();
 await compare();await expect(page.getByText('已取得原生知识检索回执，尚未执行科学适用性评价',{exact:true})).toHaveCount(2);
 assert.equal(writes,1);console.log('PASS_R2_NATIVE_REVIEW_NO_SOURCE_RETRIEVAL_ONLY_HISTORY_NO_DUPLICATE_POST_TEST_ONLY',JSON.stringify({write_requests:writes,blocked_external_requests:providerAttempts}));
}finally{await browser?.close();await new Promise(ok=>server.close(ok));}
