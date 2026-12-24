// Actual R2 UI, synthetic geometry and HTTP responses only.
// All external requests (including basemap tiles) are intercepted and blocked.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium,expect} from '@playwright/test';
const dist=resolve('apps/web/.local-manager-r2-decide/dist');
const ts=1760000000000,fixture=(id,name,lon)=>({
 field:{field_id:id,name,area_ha:null,field_updated_ts_ms:ts},
 geometry:{type:'Polygon',coordinates:[[[lon,39.005],[lon+.001,39.005],[lon+.001,39.006],[lon,39.006],[lon,39.005]]]}
});
const a=fixture('farm-map-a','Map fixture A',-75.498);
const allowed=[a];let writes=0,mode="cooldown",sessionReads=0;
const stamp=Date.now(),timing={source:"MET_NORWAY_LOCATION_FORECAST_GRID",retrieved_at:new Date(stamp-7200000).toISOString(),provider_updated_at:new Date(stamp-10800000).toISOString(),display_expires_at:new Date(stamp-5400000).toISOString()};
const json=(res,status,body)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(body));};
const csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'";
const server=createServer(async(req,res)=>{try{
 const p=new URL(req.url,'http://127.0.0.1').pathname;
 if(req.method!=='GET'){writes++;return json(res,403,{ok:false});}
 if(p==='/api/session'){sessionReads++;return json(res,200,{authenticated:true,csrf:'a'.repeat(43),expiresAt:new Date(Date.now()+(sessionReads===1?30000:3600000)).toISOString()});}
 if(p==='/api/v1/manager/fields'){return json(res,200,{ok:true,fields:allowed.map(x=>x.field),workspace_name:'Synthetic farm map'});}
 const g=/^\/api\/v1\/manager\/fields\/([^/]+)\/geometry$/.exec(p);
 if(g){const x=allowed.find(x=>x.field.field_id===g[1]);return x?json(res,200,{field_id:g[1],geometry:x.geometry,geometry_updated_ts_ms:ts,field_updated_ts_ms:ts,ok:true}):json(res,403,{ok:false});}
 const w=/^\/api\/v1\/manager\/fields\/([^/]+)\/weather-context$/.exec(p);
 if(w){if(!allowed.some(x=>x.field.field_id===w[1]))return json(res,403,{ok:false});return json(res,200,{ok:true,field_id:w[1],status:'UNAVAILABLE',action_authority:false,reason_code:mode==='cooldown'?'WEATHER_REFRESH_WAIT':'WEATHER_SOURCE_UNAVAILABLE_OR_CHANGED',...(mode==='cooldown'?{last_forecast:timing,saved_boundary:{version:String(ts),sha256:'a'.repeat(64)}}:{})});}
 if(p==='/manager/decisions'){res.writeHead(200,{'content-type':'text/html; charset=utf-8','content-security-policy':csp});return res.end(await readFile(resolve(dist,'index.html')));}
 if(/^\/manager-assets\/assets\/[A-Za-z0-9_.-]+\.(js|css|png|svg|woff2?)$/.test(p)){const n=p.split('/').pop();res.writeHead(200,{'content-type':n.endsWith('.js')?'application/javascript':n.endsWith('.css')?'text/css':n.endsWith('.png')?'image/png':n.endsWith('.svg')?'image/svg+xml':'application/octet-stream'});return res.end(await readFile(resolve(dist,'assets',n)));}
 return json(res,503,{ok:false});
}catch{if(!res.headersSent)json(res,500,{ok:false});else res.end();}});
await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
const origin='http://127.0.0.1:'+server.address().port;
let browser,providerRequests=0;
try {
 browser=await chromium.launch({executablePath:process.env.GEOX_TEST_CHROMIUM??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(15000);
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();if(u.hostname!=='tile.openstreetmap.org')providerRequests++;return r.abort();});
 await page.goto(origin+'/manager/decisions');
 const card=page.getByRole('region',{name:'农场天气：Map fixture A',exact:true});
 await expect(card.getByText('暂无有效天气预报，等待允许再次获取。旧预报不能作为当前依据，原安排不会自动修改。')).toBeVisible();
 await expect(card.getByText(/上次 MET Norway 获取：.*有效期截止：.*已过期；仅时点，不显示旧预报值/)).toBeVisible();
 await expect(card.getByText(/未来首个小时气温/)).toHaveCount(0);
 mode='revoked';await card.getByRole('button',{name:'刷新此田天气'}).click();
 await expect(card.getByText('这块田的天气来源已撤销或变更，请联系农场管理员核对。')).toBeVisible();
 await expect(card.getByText(/上次 MET Norway 获取/)).toHaveCount(0);
 mode='cooldown';await card.getByRole('button',{name:'刷新此田天气'}).click();
 await expect(card.getByText(/有效期截止/)).toBeVisible();
 await page.getByRole('button',{name:'查看Map fixture A的原生产计划与依据',exact:true}).click();
 await expect(page.getByRole('navigation',{name:'计划工作台分区'}).getByRole('button',{name:'生产季计划',exact:true})).toHaveAttribute('aria-pressed','true');
 // The visible active manager receives a renewed same-CSRF session without
 // remounting the current plan or replaying a business request.
 await expect.poll(()=>sessionReads,{timeout:25000}).toBeGreaterThanOrEqual(2);
 await expect(page.getByRole('navigation',{name:'计划工作台分区'}).getByRole('button',{name:'生产季计划',exact:true})).toHaveAttribute('aria-pressed','true');
 assert.equal(writes,0);assert.equal(providerRequests,0);console.log('PASS_P5_ACTIVE_MANAGER_SESSION_RENEWAL_SAME_PLAN_NO_WRITE_TEST_ONLY');
 assert.equal(writes,0);assert.equal(providerRequests,0);console.log('PASS_P5_WEATHER_WAIT_TIMING_REVOKE_DIRECT_ORIGINAL_PLAN_NO_WRITES_TEST_ONLY');
}finally{await browser?.close();await new Promise(ok=>server.close(ok));}
