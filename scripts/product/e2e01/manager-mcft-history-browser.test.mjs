// Actual R2 frontend with synthetic retained responses only. No real
// customer data, source authorization, provider request, model run, or writes.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium,expect} from '@playwright/test';
const dist=resolve('apps/web/.local-manager-r2-decide/dist'),fid='field_customer_'+'a'.repeat(32),field={field_id:fid,name:'MCFT fixture',area_ha:null,field_updated_ts_ms:1760000000000},scope={field_id:fid,season_id:'fixture-season',zone_id:'fixture-zone'};
const geometry={type:'Polygon',coordinates:[[[-75.498,39.005],[-75.497,39.005],[-75.497,39.006],[-75.498,39.006],[-75.498,39.005]]]},stamp=field.field_updated_ts_ms;
let revoked=false,reads=0,writes=0,providerRequests=0;
const points=Array.from({length:72},(_,i)=>({horizon_hour:i+1,target_time:new Date(Date.parse('2026-06-03T02:00:00Z')+(i+1)*3600000).toISOString(),storage_mean_mm:'88.123456',storage_variance_mm2:'4.000000',available_water_fraction:'0.8',determinism_hash:'fixture-point-'+i}));
const json=(res,status,body)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(body));};
const csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'";
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'),p=u.pathname,stem='/api/v1/manager/fields/'+fid;
 if(req.method!=='GET'){writes++;return json(res,403,{ok:false});}
 if(p==='/api/session')return json(res,200,{authenticated:true,csrf:'a'.repeat(43),expiresAt:new Date(Date.now()+3600000).toISOString()});
 if(p==='/api/v1/manager/fields')return json(res,200,{ok:true,fields:[field],workspace_name:'Synthetic MCFT fixture'});
 if(p===stem+'/geometry')return json(res,200,{ok:true,field_id:fid,geometry,geometry_updated_ts_ms:stamp,field_updated_ts_ms:stamp});
 if(p===stem+'/observations'){
  reads++;assert.equal(u.search,'?limit=100');if(revoked)return json(res,403,{ok:false,error:'DENIED'});
  return json(res,200,{ok:true,status:'AVAILABLE',current_condition_effect:'NO_PROMOTION',next_cursor:null,limitation_reason_codes:[],items:[{fact_id:'fixture-observation',scope,time:{observed_at:points[0].target_time},measurement:{value:0.23,unit:'fraction',measurement_depth_mm:200,direct_field_equivalence:false,direct_root_zone_equivalence:false},quality:{status:'PASS'},source_record_id:'fixture-id',source_record_hash:'fixture-hash',dataset_id:'fixture-dataset'}]});
 }
 if(p===stem+'/customer-native-twin'){reads++;if(revoked)return json(res,403,{ok:false,error:'DENIED'});
  return json(res,200,{ok:true,action_authority:false,approval_ref:'fixture-native-display',native:{schema_version:'mcft_customer_native_runtime_read_v1',request_scope:scope,runtime_chain_id:'test:fixture',test_only:true,formal_eligible:false,production_eligible:false,state_record:{object_ref:'state',object_hash:'fixture',source_fact_ref:'state-fact'},forecast_record:{object_ref:'forecast',object_hash:'fixture',source_fact_ref:'forecast-fact'},state:{storage_mm:'88.123456',logical_time:'2026-06-03T02:00:00Z'},forecast:{issued_at:'2026-06-03T02:00:00Z',points},selected_evidence_refs:[],parameter_source_resolution:{},customer_native_content_hash:'fixture'}});}
 if(p===stem+'/historical-forecast'){reads++;if(revoked)return json(res,403,{ok:false,error:'DENIED'});
  return json(res,200,{ok:true,action_authority:false,current_condition_effect:'NO_PROMOTION',status:'AVAILABLE',scope,runs:[{forecast_ref:{object_id:'forecast',fact_id:'forecast-fact',determinism_hash:'fixture'},issued_at:'2026-06-03T02:00:00Z',status:'COMPLETED',reason_codes:[],points,scenarios:null,residuals:[{residual_ref:{fact_id:'residual-fact',object_id:'residual',determinism_hash:'fixture'},forecast_run_ref:'forecast',forecast_target_time:points[0].target_time,predicted_observation_value:'0.240000',actual_observation_value:'0.230000',actual_observation_quality:'PASS',residual_value:'-0.010000',residual_unit:'fraction',actual_observation_ref:'fixture-observation'}]}]});}
 if(p===stem+'/weather-context')return json(res,200,{ok:true,field_id:fid,status:'UNAVAILABLE',action_authority:false,reason_code:'WEATHER_SOURCE_UNAVAILABLE_OR_CHANGED'});
 if(p==='/manager/decisions'){res.writeHead(200,{'content-type':'text/html; charset=utf-8','content-security-policy':csp});return res.end(await readFile(resolve(dist,'index.html')));}
 if(/^\/manager-assets\/assets\/[A-Za-z0-9_.-]+\.(js|css|png|svg|woff2?)$/.test(p)){const n=p.split('/').pop();res.writeHead(200,{'content-type':n.endsWith('.js')?'application/javascript':n.endsWith('.css')?'text/css':n.endsWith('.png')?'image/png':n.endsWith('.svg')?'image/svg+xml':'application/octet-stream'});return res.end(await readFile(resolve(dist,'assets',n)));}
 return json(res,503,{ok:false});
}catch(e){console.error(e.message);if(!res.headersSent)json(res,500,{ok:false});else res.end();}});
await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
const origin='http://127.0.0.1:'+server.address().port;
let browser;try{
 browser=await chromium.launch({executablePath:process.env.GEOX_TEST_CHROMIUM??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});page.setDefaultTimeout(15000);
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();if(u.hostname!=='tile.openstreetmap.org')providerRequests++;return r.abort();});
 await page.goto(origin+'/manager/decisions');
 await page.getByRole('button',{name:'查看MCFT fixture的原监测与工作安排',exact:true}).click();
 const panel=page.getByTestId('customer-mcft-history');
 await expect(panel).toBeVisible();assert.equal(reads,0);
 await panel.getByRole('button',{name:'读取或重新核对历史监测与预测'}).click();
 await expect(panel.getByRole('cell',{name:'0.23',exact:true})).toBeVisible();
 await expect(panel.getByRole('region',{name:'原生72小时水分预测',exact:true})).toBeVisible();
 await expect(panel.getByRole('cell',{name:'-0.010000 fraction',exact:true})).toBeVisible();
 assert.equal(reads,3);
 revoked=true;await expect(panel.getByText('部分读取无当前权限或登录许可；未显示这些资料。')).toBeVisible({timeout:15000});
 await expect(panel.getByRole('cell',{name:'0.23',exact:true})).toHaveCount(0);await expect(panel.getByRole('cell',{name:'-0.010000 fraction',exact:true})).toHaveCount(0);
 await expect(panel.getByRole('region',{name:'原生72小时水分预测',exact:true})).toHaveCount(0);
 assert.equal(writes,0);assert.equal(providerRequests,0);
 console.log('PASS_CUSTOMER_MCFT_RETAINED_OBSERVATION_FORECAST_RESIDUAL_VIEW_REVOKE_NO_WRITE_TEST_ONLY');
}finally{await browser?.close();await new Promise(ok=>server.close(ok));}
