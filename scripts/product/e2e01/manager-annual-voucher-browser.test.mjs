// Exact R2 UI regression; synthetic authority responses and zero real external requests.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium,expect} from '@playwright/test';
const dist=resolve('apps/web/.local-manager-r2-decide/dist');
const year=String(new Date().getFullYear()),ts=1760000000000,fixture=(id,name,lon)=>({
 field:{field_id:id,name,area_ha:7,field_updated_ts_ms:ts},
 geometry:{type:'Polygon',coordinates:[[[lon,39.005],[lon+.001,39.005],[lon+.001,39.006],[lon,39.006],[lon,39.005]]]}
});
const a=fixture('audit-A','TEST_ONLY 甲田',-75.498),b=fixture('audit-B','TEST_ONLY 乙田',-75.493);
let allowed=[a,b],writes=0,external=0,stage='dup',records=0;
const baseCost={kind:'COST',source_ref:'TEST_ONLY shipping voucher',line_ref:'1',item:'TEST_ONLY 运输',occurred_on:year+'-02-02',currency:'CNY'};
const unrelated={...baseCost,source_ref:'TEST_ONLY other voucher',amount_minor:2000};
const program=(f,s)=>({fact_id:'fact-'+s,occurred_at:year+'-01-01T00:00:00.000Z',source:'TEST_ONLY',payload:{
 program_id:'program-'+s,field_id:f,season_id:s,crop_code:'CORN',name:'TEST_ONLY 玉米计划',status:'DRAFT',
 goal_profile:{yield_priority:'high',quality_priority:'medium',residue_priority:'medium',water_saving_priority:'medium',cost_priority:'medium'},
 targets:{yield_kg_per_ha:null,planned_area_ha:7,seasonal_irrigation_mm:null},constraints:{forbid_pesticide_classes:[],forbid_fertilizer_types:[],max_irrigation_mm_per_day:null,manual_approval_required_for:[],allow_night_irrigation:false},budget:null
}});
const season=(s)=>({season_id:s,crop:'CORN',start_date:year+'-01-01',end_date:year+'-12-31',status:'ACTIVE'});
const seasonIDs=(f)=>stage==='cross-season'&&f===a.field.field_id?['audit-A-1','audit-A-2']:[f+'-1'];
const envelope=(item)=>({ok:true,test_only:true,production_eligible:false,action_authority:false,item});
const json=(res,status,body)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(body));};
const csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'";
const server=createServer(async(req,res)=>{try{
 const p=new URL(req.url,'http://127.0.0.1').pathname;
 if(req.method!=='GET'){writes++;return json(res,403,{ok:false});}
 if(p==='/api/session')return json(res,200,{authenticated:true,csrf:'a'.repeat(43),expiresAt:new Date(Date.now()+3600000).toISOString()});
 if(p==='/api/v1/manager/fields')return json(res,200,{ok:true,fields:allowed.map(x=>x.field),workspace_name:'TEST_ONLY duplicate farm'});
 let m=/^\/api\/v1\/manager\/fields\/([^/]+)\/geometry$/.exec(p);
 if(m){const x=allowed.find(x=>x.field.field_id===m[1]);return x?json(res,200,{field_id:m[1],geometry:x.geometry,geometry_updated_ts_ms:ts,field_updated_ts_ms:ts,ok:true}):json(res,403,{ok:false});}
 m=/^\/api\/v1\/manager\/fields\/([^/]+)\/programs$/.exec(p);
 if(m){const f=m[1];if(!allowed.some(x=>x.field.field_id===f))return json(res,403,{ok:false});
  return json(res,200,envelope({field_id:f,seasons:seasonIDs(f).map(season),programs:seasonIDs(f).map(s=>program(f,s))}));}
 m=/^\/api\/v1\/manager\/fields\/([^/]+)\/programs\/([^/]+)\/operating-records$/.exec(p);
 if(m){
  const [_,f,programId]=m,s=programId.slice('program-'.length);
  if(stage==='session-revoked')return json(res,401,{ok:false});
  if(!allowed.some(x=>x.field.field_id===f)||!seasonIDs(f).includes(s)||stage==='op-revoked'&&f===b.field.field_id)return json(res,403,{ok:false});
  records++;
  const amount=stage==='split'?(f===a.field.field_id?73080:46920):120000;
  const costs=[{...baseCost,amount_minor:amount},...(s==='audit-A-1'?[unrelated]:[])];
  const years=[{year,totals:[{currency:'CNY',recorded_cost_minor:costs.reduce((v,c)=>v+c.amount_minor,0),recorded_sales_minor:null,recorded_difference_minor:null}],consumption:[],costs,sales:[],harvest_in_year:false,semantics:'RECORDED_LINES_ONLY_NOT_NET_PROFIT'}];
  return json(res,200,envelope({field_id:f,season_id:s,season_status:'ACTIVE',program_id:programId,program_fact_id:'fact-'+s,current:null,versions:[],years,semantics:'MANAGER_DECLARED_OPERATING_LINES_ONLY',write_available:false}));
 }
 if(p==='/manager/decisions'){res.writeHead(200,{'content-type':'text/html; charset=utf-8','content-security-policy':csp});return res.end(await readFile(resolve(dist,'index.html')));}
 if(/^\/manager-assets\/assets\/[A-Za-z0-9_.-]+\.(js|css|png|svg|woff2?)$/.test(p)){const n=p.split('/').pop();res.writeHead(200,{'content-type':n.endsWith('.js')?'application/javascript':n.endsWith('.css')?'text/css':n.endsWith('.png')?'image/png':n.endsWith('.svg')?'image/svg+xml':'application/octet-stream'});return res.end(await readFile(resolve(dist,'assets',n)));}
 return json(res,503,{ok:false});
}catch(e){console.error(e);if(!res.headersSent)json(res,500,{ok:false});else res.end();}});
await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try {
 browser=await chromium.launch({executablePath:process.env.GEOX_TEST_CHROMIUM??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(15000);
 page.on('pageerror',e=>console.error('PAGEERROR', e.message));
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();if(u.hostname!=='tile.openstreetmap.org')external++;return r.abort();});
 async function annual(){await page.goto(origin+'/manager/decisions');await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'年度计划',exact:true}).click();}
 await annual();
 const panel=page.getByRole('region',{name:'农场年度经营凭证汇总',exact:true});
 const suspects=panel.getByRole('region',{name:'跨田季凭证待核对',exact:true});
 const totals=panel.getByLabel('经营记录年度明细',{exact:true});
 await expect(panel.getByText(/核对 2 个田块作物季/)).toBeVisible();
 await expect(suspects.getByText(/1 组相同金额明细可能重复登记/)).toBeVisible();
 await expect(suspects.getByText(/TEST_ONLY 甲田 · 玉米/)).toBeVisible();
 await expect(suspects.getByText(/TEST_ONLY 乙田 · 玉米/)).toBeVisible();
 await expect(totals.getByText('20.00 CNY',{exact:true})).toBeVisible();
 await expect(totals.getByText('2,420.00 CNY',{exact:true})).toHaveCount(0);
 await page.reload();await page.getByRole('navigation',{name:'农场导航'}).getByRole('button',{name:'年度计划',exact:true}).click();
 await expect(suspects.getByText(/1 组相同金额明细/)).toBeVisible();
 // An authorized directory withdrawal is picked up on the regular read cycle.
 allowed=[a];await expect(suspects).toHaveCount(0,{timeout:15000});
 await expect(totals.getByText('1,220.00 CNY',{exact:true})).toBeVisible();
 await expect(panel.getByText(/核对 1 个田块作物季/)).toBeVisible();
 stage='op-revoked';allowed=[a,b];await annual();
 await expect(panel.getByText(/核对 1 个田块作物季/)).toBeVisible();await expect(suspects).toHaveCount(0);
 await expect(totals.getByText('1,220.00 CNY',{exact:true})).toBeVisible();
 stage='split';allowed=[a,b];await annual();
 await expect(panel.getByText(/核对 2 个田块作物季/)).toBeVisible();
 await expect(totals.getByText('1,220.00 CNY',{exact:true})).toBeVisible();await expect(suspects).toHaveCount(0);
 stage='cross-season';allowed=[a];await annual();
 await expect(panel.getByText(/核对 2 个田块作物季/)).toBeVisible();
 await expect(suspects.getByText(/1 组相同金额明细/)).toBeVisible();
 await expect(totals.getByText('20.00 CNY',{exact:true})).toBeVisible();
 stage='session-revoked';await expect(suspects).toHaveCount(0,{timeout:15000});
 await expect(totals.getByText('20.00 CNY',{exact:true})).toHaveCount(0);
 assert.equal(writes,0);assert(records>=6);assert.equal(external,0);
 console.log('PASS_F16_AS14_ACTUAL_R2_BROWSER_CROSS_FIELD_CROSS_SEASON_DUPLICATE_WITHDRAW_REOPEN_SPLIT_ZERO_WRITES_TEST_ONLY');
}finally{await browser?.close();await new Promise(ok=>server.close(ok));}
