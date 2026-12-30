// Product browser test with public, synthetic geometry, no customer data or live OSM traffic.
// --live-pdok checks only a single public reference viewport, not customer acceptance.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {chromium} from '@playwright/test';
import {parseKnmiStationHourlyHistoryV1} from '../../../apps/server/src/domain/agronomy/knmi_station_hourly_history_v1.ts';
const live=process.argv.includes('--live-pdok');
if(process.argv.length!==(live?3:2))throw Error('INVALID_BASEMAP_TEST_MODE');
const dist=resolve('apps/web/.local-manager-r1-observe/dist');
for(const [name,hash] of [['leaflet.js','20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo='],['leaflet.css','p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=']])assert.equal(createHash('sha256').update(await readFile(resolve('apps/web/src/vendor/leaflet-1.9.4',name))).digest('base64'),hash);
const field='basemap-fixture',ts=1760000000000,expiresAt=new Date(Date.now()+3600000).toISOString();
const geometry={type:'Polygon',coordinates:[[[4.89,52.37],[4.891,52.37],[4.891,52.371],[4.89,52.371],[4.89,52.37]]]};
const base='https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0',prefix=base+'/Actueel_orthoHR/EPSG:3857/';
const cap=(template=prefix+'{TileMatrix}/{TileCol}/{TileRow}.jpeg')=>'<Capabilities xmlns="http://www.opengis.net/wmts/1.0" xmlns:ows="http://www.opengis.net/ows/1.1" version="1.0.0"><Contents><Layer><ows:Identifier>Actueel_orthoHR</ows:Identifier><ows:WGS84BoundingBox><ows:LowerCorner>3 50</ows:LowerCorner><ows:UpperCorner>8 54</ows:UpperCorner></ows:WGS84BoundingBox><TileMatrixSetLink><TileMatrixSet>EPSG:3857</TileMatrixSet></TileMatrixSetLink><ResourceURL resourceType="tile" format="image/jpeg" template="'+template+'"/></Layer><TileMatrixSet><ows:Identifier>EPSG:3857</ows:Identifier><ows:SupportedCRS>urn:ogc:def:crs:EPSG::3857</ows:SupportedCRS>'+Array.from({length:22},(_,z)=>'<TileMatrix><ows:Identifier>'+z+'</ows:Identifier><ScaleDenominator>'+559082264.0287178/2**z+'</ScaleDenominator><TopLeftCorner>-20037508.342789244 20037508.342789244</TopLeftCorner><TileWidth>256</TileWidth><TileHeight>256</TileHeight><MatrixWidth>'+2**z+'</MatrixWidth><MatrixHeight>'+2**z+'</MatrixHeight></TileMatrix>').join('')+'</TileMatrixSet></Contents></Capabilities>';
// Explicit UI fixture (not actual E2E01 weather or a spatial join). The server test separately verifies exact land geometry.
const raw='# SOURCE: ROYAL NETHERLANDS METEOROLOGICAL INSTITUTE (KNMI)\n# 340 4.342 51.449 19.20 Woensdrecht Airport\n# STN,YYYYMMDD,HH,T,RH,U,FH,Q,SQ\n'+Array.from({length:24},(_,i)=>['340','20261104',i+1,'48',i===0?'-1':i===23?'12':'0','82','50','',''].join(',')).join('\n')+'\n';
const rawBytes=Buffer.from(raw),hourlyFixture={...parseKnmiStationHourlyHistoryV1(rawBytes,'sha256:'+createHash('sha256').update(rawBytes).digest('hex'),'2026-12-04T00:00:00.000Z'),distance_km:5.83};
const recordedDeadline=()=>new Date(Date.now()+120000).toISOString();
const recordedFixture=()=>{const valid_until=recordedDeadline(),unavailable={status:'UNAVAILABLE',reason_code:'DISPLAY_SOURCE_NOT_BOUND',records:[],more:false,valid_until:null};return {ok:true,field_id:field,action_authority:false,public_historical_crop:{source:'PDOK_RVO_BRP_HISTORICAL_PARCEL',source_url:'https://api.pdok.nl/rvo/gewaspercelen/ogc/v1/collections/brpgewas/items/25281db9-db71-5965-94f3-e591ada7c278',source_field_id:'25281db9-db71-5965-94f3-e591ada7c278',source_year:2025,crop_label:'Mais, snij-',crop_code:259,source_status:'Definitief',license:'Public Domain Mark 1.0',source_sha256:'sha256:'+'a'.repeat(64),geometry_sha256:'sha256:'+'b'.repeat(64),retrieved_at:'2026-11-27T09:55:14Z',spatial_binding:'EXACT_RECORDED_POLYGON',current_crop_authority:false,ownership_authority:false,scientific_qualification:'NOT_ESTABLISHED',action_authority:false,valid_until},public_soil_reference:{source:'BRO_SGM_REGIONAL_SOIL_MAP',source_url:'https://service.pdok.nl/tno/bro-bodemkaart/wms/v1_0?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetFeatureInfo&LAYERS=soilarea&QUERY_LAYERS=soilarea',source_sha256:'sha256:'+'c'.repeat(64),capabilities_sha256:'sha256:'+'d'.repeat(64),receipt_sha256:'sha256:'+'e'.repeat(64),retrieved_at:'2026-12-04T17:57:04Z',license:'CC BY 4.0',query_point:{longitude:4.377915,latitude:51.496296},feature_id:'fixture-feature',maparea_id:'fixture-map',soil_code:'cHn23t',first_soil_code:'cHn23',first_soil_name:'Laarpodzolgronden; lemig fijn zand',profile_code:'cHn23t',profile_name:'Laarpodzolgronden; lemig fijn zand',map_collection:'fixture collection',slope_record:'Niet opgenomen',spatial_support:'PUBLIC_REFERENCE_POINT_LOOKUP_NOT_PARCEL_COVERAGE',field_measurement:false,scientific_qualification:'NOT_ESTABLISHED',action_authority:false,valid_until},crop:unavailable,devices:unavailable,plans:{status:'RECORDED',reason_code:'RECORDED_INDEX_ONLY',more:false,valid_until,records:[{record_ref:'plan-fixture',status:'ACKED',season_id:null,act_task_ref:'task-fixture',receipt_fact_ref:null,source_fact_ref:'plan-fact-fixture',updated_at:null}]},biological_stage_authority:'NOT_ESTABLISHED',alerts:'NOT_ESTABLISHED',execution_evidence:'RECORDED',execution_details:{valid_until,more:false,records:[{case_ref:{kind:'CASE',id:'case-fixture',version:1,content_hash:'sha256:'+'a'.repeat(64)},plan_ref:'plan-fixture',plan_fact_ref:'plan-fact-fixture',index_source_fact_ref:'plan-fact-fixture',task_ref:'task-fixture',queue_state:'ACKED',dispatch_intent_ref:'intent-fixture',outbox_ref:'outbox-fixture',publish_ref:'publish-fixture',ack_ref:'ack-fixture',receipt_ref:null,as_executed_ref:null,acceptance_ref:null,acceptance_verdict:'UNKNOWN',execution_state:'UNKNOWN',lease_expired:true,lease_until_utc:'2026-11-04T01:00:00.000Z',dispatch_started:true,reconciliation_status:'NOT_ESTABLISHED',action_authority:false}]}};};
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGO49OAiAAULAoSjFo2SAAAAAElFTkSuQmCC','base64');
const json=(res,status,body)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(body));};
const csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org https://service.pdok.nl; connect-src 'self' https://service.pdok.nl; object-src 'none'; frame-ancestors 'none'; base-uri 'none'";
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://127.0.0.1'),p=u.pathname;
 if(req.method!=='GET')return json(res,404,{ok:false});
 if(p==='/api/session')return json(res,200,{authenticated:true,csrf:'a'.repeat(43),expiresAt});
 if(p==='/api/v1/manager/fields')return json(res,200,{ok:true,fields:[{field_id:field,name:'Basemap fixture',area_ha:null,field_updated_ts_ms:ts}]});
 if(p==='/api/v1/manager/fields/'+field+'/geometry')return json(res,200,{field_id:field,geometry,geometry_updated_ts_ms:ts,field_updated_ts_ms:ts,ok:true});
 if(p==='/api/v1/fields/'+field+'/soil-documents')return json(res,200,{ok:true,field_id:field,authority_ceiling:'MANAGER_CONFIRMED_REPORT_ASSERTION_ONLY',scientific_qualification:'NOT_ESTABLISHED',documents:[]});
 if(!live&&p==='/api/v1/manager/fields/'+field+'/recorded-context')return json(res,200,recordedFixture());
 if(!live&&p==='/api/v1/manager/fields/'+field+'/weather-context')return json(res,200,{ok:true,field_id:field,status:'AVAILABLE',action_authority:false,weather:hourlyFixture});
 if(p==='/customer/workspace'){res.writeHead(200,{'content-type':'text/html; charset=utf-8','content-security-policy':csp});return res.end(await readFile(resolve(dist,'index.html')));}
 if(/^\/manager-assets\/assets\/[A-Za-z0-9_.-]+\.(js|css|png|svg|woff2?)$/.test(p)){const n=p.split('/').pop();res.writeHead(200,{'content-type':n.endsWith('.js')?'application/javascript':n.endsWith('.css')?'text/css':n.endsWith('.png')?'image/png':n.endsWith('.svg')?'image/svg+xml':'application/octet-stream'});return res.end(await readFile(resolve(dist,'assets',n)));}
 return json(res,503,{ok:false});
}catch{if(!res.headersSent)json(res,500,{ok:false});else res.end();}});
await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
const origin='http://127.0.0.1:'+server.address().port;
let browser,page,mode='good',osm=0,pdok=0,caps=0,unexpected=0;const errors=[],pageErrors=[];let stage='startup';
try{
 browser=await chromium.launch({headless:true});page=await browser.newPage({viewport:{width:1100,height:850}});page.setDefaultTimeout(25000);
 page.on('pageerror',e=>{pageErrors.push(String(e.message).slice(0,300));errors.push(String(e.message).slice(0,300));});page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,300));});
 await page.route('**/*',async route=>{
  const url=route.request().url(),u=new URL(url);
  if(u.origin===origin)return route.continue();
  if(u.hostname==='tile.openstreetmap.org'&&/^\/\d+\/\d+\/\d+\.png$/.test(u.pathname)){osm++;return route.fulfill({status:200,contentType:'image/png',body:pixel});}
  if(url.startsWith(base+'?')&&u.searchParams.get('request')==='GetCapabilities'&&u.searchParams.get('service')==='WMTS'){
   caps++;if(live)return route.continue();
   return route.fulfill({status:200,contentType:'application/xml',headers:{'access-control-allow-origin':'*','cache-control':'no-store'},body:mode==='badcap'?cap('https://invalid.example/{TileMatrix}/{TileCol}/{TileRow}.jpeg'):cap()});
  }
  if(u.origin==='https://service.pdok.nl'&&u.pathname.startsWith('/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/')&&u.search===''){
   pdok++;if(live)return route.continue();if(mode==='tilefail')return route.abort();
   assert.match(url,/\/EPSG:3857\/\d+\/\d+\/\d+\.jpeg$/);return route.fulfill({status:200,contentType:'image/png',headers:{'cache-control':'no-store'},body:pixel});
  }
  unexpected++;return route.abort();
 });
 stage='initial-osm';await page.goto(origin+'/customer/workspace');
 const canvas=page.locator('.managedFieldBasemapCanvasV1');
 const waitReady=()=>page.locator('.managedFieldBasemapV1[data-basemap-status="ready"]').waitFor({state:'visible'});
 const fallback=page.getByText('底图服务不可用，保留原生边界。可切换底图或重新尝试。',{exact:true});
 await canvas.locator('img.leaflet-tile-loaded').first().waitFor({state:'visible'});
 await canvas.locator('.leaflet-overlay-pane path').first().waitFor({state:'visible'});
 await canvas.locator('.leaflet-control-scale-line').first().waitFor({state:'visible'});
 await waitReady();assert.ok(osm>0);
 if(!live){const weather=page.getByTestId('knmi-hourly-weather');await weather.waitFor({state:'visible'});assert.match(await weather.innerText(),/Woensdrecht Airport/);assert.match(await weather.innerText(),/2026-11-05T00:00:00.000Z/);assert.match(await weather.innerText(),/1\.2 mm/);assert.match(await weather.innerText(),/辐射缺测小时 24/);assert.equal(await weather.locator('svg[role=img]').count(),4);assert.match(await weather.innerText(),/未来天气：独立来源暂不可用/);await weather.getByText('逐小时观测明细',{exact:true}).click();assert.equal(await weather.locator('details').last().locator('tbody tr').count(),24);await weather.getByText('逐小时观测明细',{exact:true}).click();console.log('PASS_R1_KNMI_HOURLY_WEATHER_BROWSER_FIXTURE_NOT_CUSTOMER_DATA');}
 if(!live){await page.getByText('F-13 作业执行证据',{exact:true}).waitFor({state:'visible'});await page.getByText('未知（未取得回执不等于未执行）',{exact:true}).waitFor({state:'visible'}).catch(async()=>{await page.getByText(/未知（未取得回执不等于未执行）/).waitFor({state:'visible'});});await page.getByText('publish-fixture',{exact:true}).waitFor({state:'visible'});await page.getByText('ack-fixture',{exact:true}).waitFor({state:'visible'});await page.getByText('对账裁决',{exact:true}).waitFor({state:'visible'});assert.equal(await page.getByText('已记录回执，不等于实际作业效果',{exact:true}).count(),0);console.log('PASS_R1_F13_EXECUTION_EVIDENCE_BROWSER_FIXTURE_NOT_CUSTOMER_DATA');const crop=page.getByTestId('pdok-historical-crop'),soil=page.getByTestId('bro-public-soil');await crop.waitFor({state:'visible'});assert.match(await crop.innerText(),/2025.*青贮玉米/);await soil.waitFor({state:'visible'});assert.match(await soil.innerText(),/cHn23t/);assert.match(await soil.innerText(),/不是田块土检/);console.log('PASS_R1_PUBLIC_CROP_AND_SOIL_BROWSER_FIXTURE_NOT_CUSTOMER_DATA');}
 const button=page.getByRole('button',{name:'PDOK 航空影像',exact:true});
 // Verify both layers use the same Web Mercator transform, not merely that the SVG path changes.
 const aligned=async(host,zoom)=>page.waitForFunction(({host,zoom,geometry})=>{
  const canvas=document.querySelector('.managedFieldBasemapCanvasV1'),path=canvas?.querySelector('.leaflet-overlay-pane path');
  if(!canvas||!path||canvas.classList.contains('leaflet-zoom-anim'))return false;
  const bounds=path.getBoundingClientRect(),points=geometry.coordinates[0];
  for(const img of canvas.querySelectorAll('img.leaflet-tile-loaded')){
   const u=new URL(img.src);if(u.hostname!==host||!img.complete||!img.naturalWidth)continue;
   const m=/\/(\d+)\/(\d+)\/(\d+)\.(?:png|jpeg)$/.exec(u.pathname);if(!m)continue;
   const [z,x,y]=m.slice(1).map(Number);if(zoom!==null&&z!==zoom)continue;
   const r=img.getBoundingClientRect();if(r.width<=0||r.height<=0)continue;
   const xy=points.map(([lon,lat])=>{const s=Math.sin(lat*Math.PI/180),n=2**z;return [r.left+((lon+180)/360*n-x)*r.width,r.top+((0.5-Math.log((1+s)/(1-s))/(4*Math.PI))*n-y)*r.height];});
   const expected=[Math.min(...xy.map(p=>p[0])),Math.min(...xy.map(p=>p[1])),Math.max(...xy.map(p=>p[0])),Math.max(...xy.map(p=>p[1]))];
   if([bounds.left,bounds.top,bounds.right,bounds.bottom].every((v,i)=>Math.abs(v-expected[i])<5))return z;
  }
  return false;
 },{host,zoom,geometry});
 const zoomSync=async(host)=>{
  const initial=await aligned(host,null);const z=await initial.jsonValue();await initial.dispose();
  assert.ok(Number.isInteger(z)&&z>0);
  await canvas.locator('.leaflet-control-zoom-out').click();
  await aligned(host,z-1);await waitReady();
  await canvas.locator('.leaflet-control-zoom-in').click();
  await aligned(host,z);await waitReady();
  assert.deepEqual(pageErrors,[],'map lifecycle must not leak zoom event handlers');
 };

 if(!live){
  stage='zoom-and-fullscreen';const first=canvas.locator('.leaflet-overlay-pane path').first();
  const before=await first.getAttribute('d');await canvas.locator('.leaflet-control-zoom-out').click();
  await page.waitForFunction(before=>document.querySelector('.leaflet-overlay-pane path')?.getAttribute('d')!==before,before);
  await page.getByRole('button',{name:'定位田块',exact:true}).click();
  await page.getByRole('button',{name:'全屏',exact:true}).click();
  await page.waitForFunction(()=>Boolean(document.fullscreenElement));
  await page.getByRole('button',{name:'退出全屏',exact:true}).click();
  await page.waitForFunction(()=>!document.fullscreenElement);
 }
 stage='pdok-positive';await button.click();
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('img.leaflet-tile-loaded')).some(i=>i.src.startsWith('https://service.pdok.nl/')));
 await canvas.locator('img.leaflet-tile-loaded').first().waitFor({state:'visible'});
 await waitReady();assert.ok(caps>0&&pdok>0);
 assert.equal(await fallback.isVisible(),false);
 assert.ok(await page.getByRole('link',{name:/CC BY 4.0/}).count()>0);
 if(live){const tile=await page.locator('img.leaflet-tile-loaded').first().getAttribute('src');assert.ok(tile?.startsWith('https://service.pdok.nl/'));console.log('PDOK_PUBLIC_SAMPLE_TILE='+tile);console.log('PDOK_LIVE_CAPABILITIES_AND_PUBLIC_REFERENCE_TILES=PASS');console.log('PDOK_ACTUAL_CAPABILITIES='+caps+' TILE_REQUESTS='+pdok+' / PUBLIC_REFERENCE_FIXTURE_NOT_CUSTOMER_DATA');}
 else {
  stage='pdok-post-switch-zoom-alignment';await zoomSync('service.pdok.nl');
  stage='pdok-negative-capability';mode='badcap';const count=pdok;await button.click();await fallback.waitFor({state:'visible'});assert.equal(pdok,count);await page.getByRole('img',{name:'实际 WGS84 田块边界示意'}).waitFor();
  stage='pdok-negative-tiles';mode='tilefail';await button.click();await fallback.waitFor({state:'visible'});assert.ok(pdok>count);
  await page.waitForFunction(()=>document.querySelectorAll('.managedFieldBasemapCanvasV1 .leaflet-tile-pane img').length===0);
  assert.deepEqual(pageErrors,[],'failed tile layer must detach outside the Leaflet load callback');
  stage='osm-recovery';await page.getByRole('button',{name:'普通地图',exact:true}).click();await canvas.locator('img.leaflet-tile-loaded').first().waitFor({state:'visible'});await waitReady();assert.equal(await fallback.isVisible(),false);
  stage='osm-post-recovery-zoom-alignment';await zoomSync('tile.openstreetmap.org');
  assert.equal(unexpected,0);
  console.log('PASS_R1_BASEMAP_BROWSER_FIXTURE / GEOMETRY_LAYER_SCALE_ZOOM_FULLSCREEN_SWITCH_CAPABILITIES_NEGATIVE_TILE_FAILURE_FALLBACK');
  // Cook observation profile grants land + observation only. A soil-document or
  // crop-review request would correctly be denied by the native server.
  stage='cook-observe-bounded-requests';
  const cook='field_test_cook_station_context', cookPage=await browser.newPage();
  let forbidden=0, latest=0,recent=0,geometryReads=0,nativeTwinReads=0,denyLand=false;
  await cookPage.route(origin+'/**',async route=>{
   const u=new URL(route.request().url()), p=u.pathname;
   const reply=(status,body)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
   if(p==='/api/session')return reply(200,{authenticated:true,csrf:'b'.repeat(43),expiresAt});
   if(p==='/api/v1/manager/fields')return reply(200,{ok:true,fields:[{field_id:cook,name:'Cook station fixture',area_ha:null,field_updated_ts_ms:ts}]});
   if(p==='/api/v1/fields/'+cook+'/soil-documents'||p.includes('/crop-reviews')){forbidden++;return reply(403,{ok:false,error:'MANAGER_AUTHORITY_DENIED'});}
   if(p==='/api/v1/manager/fields/'+cook+'/geometry'){geometryReads++;return denyLand?reply(403,{ok:false}):reply(200,{ok:true,field_id:cook,geometry:null,geometry_updated_ts_ms:null,field_updated_ts_ms:ts});}
   if(p==='/api/v1/manager/fields/'+cook+'/customer-native-twin'){assert.equal(route.request().method(),'GET');assert.equal(u.search,'');nativeTwinReads++;return reply(503,{ok:false,error:'MANAGER_NATIVE_TWIN_UNAVAILABLE'});}
   if(p==='/api/v1/manager/fields/'+cook+'/observations'){if(u.searchParams.get('view')==='latest')latest++;if(u.searchParams.get('view')==='recent')recent++;return reply(503,{ok:false});}
   if(p.startsWith('/api/v1/manager/fields/'+cook+'/'))return reply(503,{ok:false});
   return route.continue();
  });
  try{
   await cookPage.goto(origin+'/customer/workspace');
   await cookPage.getByText('尚无已保存的空间边界。',{exact:true}).waitFor({state:'visible'});
   await cookPage.waitForFunction(()=>document.body.innerText.includes('当前站点观察场景未绑定独立农业问题读取授权'));
   await cookPage.waitForFunction(()=>!document.body.innerText.includes('读取边界中'));
   assert.ok(geometryReads>0&&latest>0&&recent>0);
   assert.equal(forbidden,0);
   assert.equal(await cookPage.getByText('会话或访问权限未确认，未保留旧数据。',{exact:true}).count(),0);
   assert.equal(nativeTwinReads,0);
   await cookPage.getByRole('button',{name:'读取数字孪生状态与72小时预测',exact:true}).click();
   await cookPage.getByText('原生预测或独立显示授权暂不可用。',{exact:true}).waitFor({state:'visible'});
   assert.equal(nativeTwinReads,1);
   assert.equal(await cookPage.getByText('会话或访问权限未确认，未保留旧数据。',{exact:true}).count(),0);
   assert.ok(await cookPage.getByText('Cook station fixture',{exact:true}).count()>0);
   console.log('PASS_COOK_NATIVE_TWIN_EXPLICIT_GET_TRANSPORT / UNAVAILABLE_PRESERVES_SESSION / FIXTURE_ONLY');
   denyLand=true;
   await cookPage.getByRole('button',{name:'重新读取田块资料',exact:true}).click();
   await cookPage.getByText('会话或访问权限未确认，未保留旧数据。',{exact:true}).waitFor({state:'visible'});
   assert.equal(await cookPage.getByText('Cook station fixture',{exact:true}).count(),0);
   console.log('PASS_COOK_OBSERVE_PROFILE_NO_UNGRANTED_OPTIONAL_READ / LAND_DENIAL_CLEARS_WORKSPACE / FIXTURE_ONLY');
  }finally{await cookPage.close();}
 }
}catch(e){console.error('R1_BASEMAP_BROWSER_FAILURE='+JSON.stringify({stage,osm,pdok,caps,unexpected,errors:errors.slice(-12),dom:page?await page.evaluate(()=>({status:document.querySelector('.managedFieldBasemapV1')?.getAttribute('data-basemap-status'),reason:document.querySelector('.managedFieldBasemapV1')?.getAttribute('data-basemap-reason'),leaflet:window.L?.version,tiles:document.querySelectorAll('img.leaflet-tile-loaded').length,outline:document.querySelectorAll('.leaflet-overlay-pane path').length})).catch(()=>null):null}));throw e;}finally{await browser?.close();await new Promise(ok=>server.close(ok));}
