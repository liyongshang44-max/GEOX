// Product test only: real browser renders the actual manager handler response.
// Fixture manager authority is explicit; this is not Keycloak session evidence.
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'node:http';
import {mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import CustomerNativeTwinPanelV1 from '../../../apps/web/src/features/manager/CustomerNativeTwinPanelV1.js';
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
