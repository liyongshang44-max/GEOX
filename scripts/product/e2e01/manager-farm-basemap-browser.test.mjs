// Actual R2 UI and vendored Leaflet, synthetic geometry and stub HTTP only.
// Never requests real customer boundaries or external basemap tiles.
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
const a=fixture('farm-map-a','Map fixture A',-75.498),b=fixture('farm-map-b','Map fixture B',-75.495);
let allowed=[a,b],writes=0,geometryReads=0,authenticated=true;
let releaseDirectory,releaseBoundary,onDirectory,onBoundary;
const directoryWait=new Promise(resolve=>{releaseDirectory=resolve}),boundaryWait=new Promise(resolve=>{releaseBoundary=resolve});
const directoryRequested=new Promise(resolve=>{onDirectory=resolve}),boundaryRequested=new Promise(resolve=>{onBoundary=resolve});
let holdDirectory=true,holdBoundary=true;

const json=(res,status,body)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(body));};
const csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'";
const server=createServer(async(req,res)=>{try{
 const p=new URL(req.url,'http://127.0.0.1').pathname;
 if(req.method!=='GET'){writes++;return json(res,403,{ok:false});}
 if(p==='/api/session')return json(res,authenticated?200:401,{authenticated,csrf:'a'.repeat(43),expiresAt:new Date(Date.now()+3600000).toISOString()});
 if(p.startsWith('/api/v1/')&&!authenticated)return json(res,401,{ok:false});
 if(p==='/api/v1/manager/fields'){if(holdDirectory){onDirectory();await directoryWait;}return json(res,200,{ok:true,fields:allowed.map(x=>x.field),workspace_name:'Synthetic farm map'});}
 const g=/^\/api\/v1\/manager\/fields\/([^/]+)\/geometry$/.exec(p);
 if(g){geometryReads++;if(holdBoundary){onBoundary();await boundaryWait;}const x=allowed.find(x=>x.field.field_id===g[1]);return x?json(res,200,{field_id:g[1],geometry:x.geometry,geometry_updated_ts_ms:ts,field_updated_ts_ms:ts,ok:true}):json(res,403,{ok:false});}
 if(p==='/manager/decisions'){res.writeHead(200,{'content-type':'text/html; charset=utf-8','content-security-policy':csp});return res.end(await readFile(resolve(dist,'index.html')));}
 if(/^\/manager-assets\/assets\/[A-Za-z0-9_.-]+\.(js|css|png|svg|woff2?)$/.test(p)){const n=p.split('/').pop();res.writeHead(200,{'content-type':n.endsWith('.js')?'application/javascript':n.endsWith('.css')?'text/css':n.endsWith('.png')?'image/png':n.endsWith('.svg')?'image/svg+xml':'application/octet-stream'});return res.end(await readFile(resolve(dist,'assets',n)));}
 return json(res,503,{ok:false});
}catch{if(!res.headersSent)json(res,500,{ok:false});else res.end();}});
await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
const origin='http://127.0.0.1:'+server.address().port,pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGO49OAiAAULAoSjFo2SAAAAAElFTkSuQmCC','base64');
let browser,tiles=0,unexpected=0,failTiles=false;const pageErrors=[];
try{
 browser=await chromium.launch({executablePath:process.env.GEOX_TEST_CHROMIUM??'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1100,height:850}});page.setDefaultTimeout(20000);
 await page.clock.install({time:new Date()});
 page.on('pageerror',e=>pageErrors.push(String(e.stack??e.message)));
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin===origin)return route.continue();
  if(u.origin==='https://tile.openstreetmap.org'&&/^\/\d+\/\d+\/\d+\.png$/.test(u.pathname)&&!u.search){
   tiles++;return failTiles?route.abort():route.fulfill({contentType:'image/png',headers:{'cache-control':'no-store'},body:pixel});
  }
  unexpected++;return route.abort();
 });
 await page.goto(origin+'/manager/decisions');
 await directoryRequested;assert.equal(tiles,0);holdDirectory=false;releaseDirectory();
 await boundaryRequested;assert.equal(tiles,0);holdBoundary=false;releaseBoundary();
 const farm=page.getByRole('region',{name:'田块分布',exact:true});
 await farm.getByText(/2 块已显示/).waitFor();
 const open=farm.getByRole('button',{name:'显示农场地图',exact:true});
 const map=farm.locator('.managedFieldBasemapV1'),canvas=map.locator('.managedFieldBasemapCanvasV1');
 const ready=()=>map.locator('img.leaflet-tile-loaded').first().waitFor({state:'visible'}).then(()=>page.waitForFunction(()=>document.querySelector('.managedFieldBasemapV1')?.getAttribute('data-basemap-status')==='ready'));
 const checkFit=async geometries=>page.waitForFunction(geometries=>{
  const c=document.querySelector('.managedFieldBasemapCanvasV1'),paths=[...c.querySelectorAll('.leaflet-overlay-pane path')];
  if(paths.length!==2||c.classList.contains('leaflet-zoom-anim'))return false;
  const actual=paths[0].getBoundingClientRect(),points=geometries.flatMap(g=>g.coordinates[0]);
  for(const img of c.querySelectorAll('img.leaflet-tile-loaded')){
   const m=/\/(\d+)\/(\d+)\/(\d+)\.png$/.exec(new URL(img.src).pathname);if(!m||!img.complete||!img.naturalWidth)continue;
   const [z,x,y]=m.slice(1).map(Number),r=img.getBoundingClientRect(),n=2**z;
   const xy=points.map(([lon,lat])=>{const s=Math.sin(lat*Math.PI/180);return [r.left+((lon+180)/360*n-x)*r.width,r.top+((0.5-Math.log((1+s)/(1-s))/(4*Math.PI))*n-y)*r.height];});
   const expected=[Math.min(...xy.map(p=>p[0])),Math.min(...xy.map(p=>p[1])),Math.max(...xy.map(p=>p[0])),Math.max(...xy.map(p=>p[1]))];
   if([actual.left,actual.top,actual.right,actual.bottom].every((v,i)=>Math.abs(v-expected[i])<5)&&paths[0].getAttribute('d').split('M').length-1===geometries.length)return true;
  }
  return false;
 },geometries);
 await ready();await checkFit([a.geometry,b.geometry]);assert.ok(geometryReads>=2);
 assert.ok(tiles>0);assert.equal(await farm.getByRole('button',{name:'打开Map fixture A的田块总览',exact:true}).count(),1);
 await canvas.locator('.leaflet-control-zoom-out').click();await ready();await checkFit([a.geometry,b.geometry]);
 await farm.getByRole('button',{name:'仅显示农场边界',exact:true}).click();
 await expect(farm.locator('.gxOutlineSvg polygon')).toHaveCount(2);
 const noTiles=tiles;await page.waitForTimeout(300);assert.equal(await map.count(),0);assert.equal(tiles,noTiles);
 const farmNav=page.getByRole('navigation',{name:'农场导航'});await farmNav.getByRole('button',{name:'田块',exact:true}).click();await farmNav.getByRole('button',{name:'农场总览',exact:true}).click();
 await expect(farm.locator('.gxOutlineSvg polygon')).toHaveCount(2);assert.equal(await map.count(),0);assert.equal(tiles,noTiles);
 // A stale directory card cannot extend the next map's authorization.
 allowed=[a];await open.click();await ready();await checkFit([a.geometry]);
 assert.equal(await farm.getByRole('button',{name:'打开Map fixture B的田块总览',exact:true}).count(),0);
 await farm.getByRole('button',{name:'仅显示农场边界',exact:true}).click();
  // Field archive also defaults to the same saved authorized geometry.
 await open.click();await ready();await farm.getByRole('button',{name:'打开Map fixture A的田块总览',exact:true}).click();
 await page.getByRole('navigation',{name:'田块工作区导航'}).getByRole('button',{name:'田块档案',exact:true}).click();
 const archive=page.getByRole('region',{name:'已登记边界预览',exact:true});
 await archive.locator('.managedFieldBasemapV1[data-basemap-status=ready]').waitFor();await checkFit([a.geometry]);
 const only=archive.getByRole('button',{name:'仅显示田块边界',exact:true});await only.click();
 await archive.getByText('原生边界轮廓（非地图底图或精确测绘）',{exact:true}).waitFor();assert.equal(await archive.locator('.managedFieldBasemapV1').count(),0);
 const fieldNav=page.getByRole('navigation',{name:'田块工作区导航'});await fieldNav.getByRole('button',{name:'总览',exact:true}).click();await fieldNav.getByRole('button',{name:'田块档案',exact:true}).click();
 await archive.getByText('原生边界轮廓（非地图底图或精确测绘）',{exact:true}).waitFor();assert.equal(await archive.locator('.managedFieldBasemapV1').count(),0);
 await page.getByRole('button',{name:'返回农场',exact:true}).click();
 await ready();await checkFit([a.geometry]);
 await farm.getByRole('button',{name:'仅显示农场边界',exact:true}).click();
 failTiles=true;await open.click();
 await map.getByText('底图服务不可用，保留原生边界。可切换底图或重新尝试。',{exact:true}).waitFor();
 assert.equal(await map.locator('.gxOutlineSvg polygon').count(),1);
 failTiles=false;await map.getByRole('button',{name:'普通地图',exact:true}).click();await ready();
 allowed=[];await page.clock.fastForward(31000);await farm.getByText('地图已关闭，请重新核对授权及边界。',{exact:true}).waitFor();
 assert.equal(await map.count(),0);const stopped=tiles;await page.clock.fastForward(31000);assert.equal(tiles,stopped);
 await page.reload();await page.getByRole('region',{name:'农场工作区',exact:true}).waitFor();await page.waitForTimeout(300);assert.equal(await page.locator('.managedFieldBasemapV1').count(),0);assert.equal(tiles,stopped);
 authenticated=false;await page.reload();await page.waitForTimeout(300);assert.equal(await page.locator('.managedFieldBasemapV1').count(),0);assert.equal(tiles,stopped);
 assert.equal(writes,0);assert.equal(unexpected,0);assert.deepEqual(pageErrors,[]);
 console.log('PASS_R2_DEFAULT_FARM_AND_FIELD_BASEMAP_NO_TILES_BEFORE_AUTHORIZED_DIRECTORY_AND_NATIVE_GEOMETRY_MULTI_FIELD_MERCATOR_ALIGNMENT_OUTLINE_SESSION_SWITCH_FRESH_DIRECTORY_REVOKE_ANONYMOUS_TILE_FAILURE_FALLBACK_NO_WRITES_SYNTHETIC_ONLY');
}finally{releaseDirectory();releaseBoundary();await browser?.close();await new Promise(ok=>server.close(ok));}
