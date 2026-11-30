// Product test only: real browser renders the actual manager handler response.
// Fixture manager authority is explicit; this is not Keycloak session evidence.
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'node:http';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {createServer as createViteServer} from 'vite';
import {resolve} from 'node:path';
import CustomerNativeTwinPanelV1 from './CustomerNativeTwinPanelV1.js';
import type {FastifyInstance} from 'fastify';
export async function exerciseT14NativeBrowser(app:FastifyInstance,url:string,token:string,expectedRef:string,phase:string){
 assert.equal(process.env.MCFT_I1_TEST_ONLY,'1');
 const server=createServer(async(req,res)=>{
  if(req.url!=='/'||req.method!=='GET'){res.writeHead(404);res.end();return;}
  try{
   const native=await app.inject({url,headers:{authorization:'Bearer '+token}});assert.equal(native.statusCode,200,native.body);
   res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});
   res.end('<!doctype html><html lang="zh"><meta charset="utf-8"><body><p>T14 TEST_ONLY fixture manager session; not Keycloak</p>'+renderToStaticMarkup(<CustomerNativeTwinPanelV1 language="zh" result={native.json()}/>)+'</body></html>');
  }catch{res.writeHead(503);res.end('T14_BROWSER_SOURCE_UNAVAILABLE');}
 });
 await new Promise<void>((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
 const address=server.address();assert.ok(address&&typeof address==='object');
 let browser;
 try{
  browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1280,height:900}});
  const target='http://127.0.0.1:'+address.port;
  await page.route('**/*',route=>new URL(route.request().url()).origin===target?route.continue():route.abort());
  const response=await page.goto(target);assert.equal(response?.status(),200);
  assert.equal(await page.getByRole('img',{name:'72小时根区储水量预测及原生上下界，单位毫米'}).count(),1);
  assert.equal(await page.locator('svg path').count(),3);assert.equal(await page.locator('tbody tr').count(),72);
  assert.ok((await page.locator('body').innerText()).includes(expectedRef));
  assert.ok((await page.locator('body').innerText()).includes('不用于田间操作'));
  mkdirSync('acceptance-output',{recursive:true});await page.screenshot({path:'acceptance-output/T14_BROWSER_'+phase+'.png',fullPage:true});
  return {status:'PASS_BROWSER_NATIVE_MANAGER_PANEL_TEST_ONLY',phase,state_ref:expectedRef,native_rows:72,curve_paths:3,identity_proof:'ISOLATED_FIXTURE_NOT_KEYCLOAK'};
 }finally{await browser?.close();await new Promise<void>((ok,fail)=>server.close(e=>e?fail(e):ok()));}
}

export async function exerciseT14NativeScenarioBrowser(app:FastifyInstance,url:string,token:string,field:string,expectedRef:string,setAllowed:(allowed:boolean)=>void){
 assert.equal(process.env.MCFT_I1_TEST_ONLY,'1');
 assert.match(field,/^[A-Za-z0-9_.:-]+$/);
 const basePath=url+'/scenarios';
 const seen:{method:string;path:string;status:number}[]=[];
 const vite=await createViteServer({configFile:false,root:resolve('apps/web'),server:{host:'127.0.0.1',port:0,strictPort:true,hmr:false},plugins:[{
  name:'pv03-test-only-native-proxy',
  configureServer(server){server.middlewares.use(async(req,res,next)=>{
   const path=req.url??'';
   if(path==='/__pv03-scenario'){
    res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});
    res.end('<!doctype html><html lang="zh"><meta charset="utf-8"><body><div id="root" data-field="'+encodeURIComponent(field)+'"></div><script type="module" src="/src/features/manager/CustomerNativeScenarioBrowserV1.fixture.tsx"></script></body></html>');return;
   }
   if(path!==url&&path!==basePath){next();return;}
   try{
    const method=path===url?'GET':'POST';assert.equal(req.method,method);
    let body='';for await(const chunk of req){body+=chunk.toString();if(body.length>65536)throw Error('BODY_LIMIT');}
    const native=method==='GET'?await app.inject({method:'GET',url:path,headers:{authorization:'Bearer '+token}}):
      await app.inject({method:'POST',url:path,headers:{authorization:'Bearer '+token,'content-type':'application/json'},payload:body});
    seen.push({method,path,status:native.statusCode});
    res.writeHead(native.statusCode,{'content-type':'application/json','cache-control':'no-store'});res.end(native.body);
   }catch{res.writeHead(503,{'content-type':'application/json'});res.end(JSON.stringify({ok:false,error:'TEST_PROXY_FAILED'}));}
  });}
 }]});
 let browser;
 try{
  await vite.listen();
  const address=vite.httpServer?.address();assert.ok(address&&typeof address==='object');
  const target='http://127.0.0.1:'+address.port;
  browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1280,height:900}});
  await page.route('**/*',route=>new URL(route.request().url()).origin===target?route.continue():route.abort());
  await page.goto(target+'/__pv03-scenario');
  await page.getByRole('button',{name:'计算情景'}).waitFor();
  assert.ok((await page.locator('body').innerText()).includes(expectedRef));
  await page.getByLabel('有效灌溉量 (mm) A').fill('10');
  await page.getByLabel('有效灌溉量 (mm) B').fill('20');
  const responsePromise=page.waitForResponse(r=>r.url()===target+basePath&&r.request().method()==='POST');
  await page.getByRole('button',{name:'计算情景'}).click();
  const response=await responsePromise;assert.equal(response.status(),200);
  const native=(await response.json()).native;
  assert.equal(native.state_record.object_ref,expectedRef);assert.equal(native.action_authorized,false);
  const plot=page.getByRole('img',{name:'三个原生储水量情景曲线'});await plot.waitFor();
  assert.equal(await plot.locator('path').count(),3);
  assert.deepEqual(native.options.map((o:any)=>o.points.length),[72,72,72]);
  for(const option of native.options)assert.ok((await page.getByRole('region',{name:'原生灌溉情景比较'}).locator('table').innerText()).includes(option.points[71].storage_mean_mm));
  mkdirSync('acceptance-output',{recursive:true});await page.screenshot({path:'acceptance-output/T14_BROWSER_SCENARIOS.png',fullPage:true});
  setAllowed(false);
  const deniedPromise=page.waitForResponse(r=>r.url()===target+basePath&&r.request().method()==='POST');
  await page.getByRole('button',{name:'计算情景'}).click();assert.equal((await deniedPromise).status(),403);
  await page.getByRole('alert').waitFor();assert.equal(await plot.count(),0);
  assert.deepEqual(seen.map(x=>[x.method,x.status]),[['GET',200],['POST',200],['POST',403]]);
  return {status:'PASS_PV03_MANAGER_SCENARIO_BROWSER_NATIVE_HTTP_TEST_ONLY',identity_proof:'ISOLATED_FIXTURE_NOT_KEYCLOAK',state_ref:expectedRef,
    forecast_ref:native.forecast_record.object_ref,scenario_set_hash:native.scenario_set_hash,points:native.options.map((o:any)=>o.points.length),
    final_storage_mm:native.options.map((o:any)=>o.points[71].storage_mean_mm),http_calls:seen,action_authority:false,denied_result_cleared:true};
 }finally{setAllowed(true);await browser?.close();await vite.close();}
}
