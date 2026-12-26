import React from 'react';
import {loadLeafletV1,type LeafletMapV1,type LeafletBoundsV1,type LeafletTileLayerV1,type LeafletCoordsV1,type BasemapGeometryV1} from './leafletRuntimeV1';
import './ManagedFieldBasemapV1.css';
import {useResolvedLocale} from '../../../lib/locale';
import {OSM_TILES_V1,loadPdokTileContractV1,pdokTileUrlV1} from './pdokBasemapContractV1';
type Layer='osm'|'pdok'|'eox2016'|'naip';
 // Official USGS public-domain NAIP service. This is a regional orthophoto
 // mosaic, not a live/global source. Native date varies by acquisition.
const NAIP_EXPORT='https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage';
const NAIP_ATTR='<a href="https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer">USGS / USDA · The National Map · NAIP</a>';
const NAIP_BOUNDS:[number,number,number,number]=[-124.83,24.48,-66.85,49.38];
const naipWithin=(lon:number,lat:number)=>lon>=NAIP_BOUNDS[0]&&lon<=NAIP_BOUNDS[2]&&lat>=NAIP_BOUNDS[1]&&lat<=NAIP_BOUNDS[3];
const naipBoundsWithin=(b:LeafletBoundsV1)=>naipWithin(b.getWest(),b.getSouth())&&naipWithin(b.getEast(),b.getNorth());
function naipTileUrlV1({x,y,z}:LeafletCoordsV1){
 if(!Number.isInteger(z)||z<14||z>19||!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=2**z||y>=2**z)throw Error('NAIP_TILE_RANGE');
 const half=20037508.342789244,step=2*half/2**z;
 const u=new URL(NAIP_EXPORT);u.searchParams.set('bbox',[x*step-half,half-(y+1)*step,(x+1)*step-half,half-y*step].map(n=>n.toFixed(3)).join(','));
 for(const [k,v] of Object.entries({bboxSR:'3857',imageSR:'3857',size:'256,256',format:'png32',f:'image'}))u.searchParams.set(k,v);
 return u.toString();
}
function naipLayerV1(L:Awaited<ReturnType<typeof loadLeafletV1>>){
 const tile=L.tileLayer('',{minZoom:14,maxNativeZoom:19,maxZoom:21,noWrap:true,keepBuffer:0,bounds:[[NAIP_BOUNDS[1],NAIP_BOUNDS[0]],[NAIP_BOUNDS[3],NAIP_BOUNDS[2]]],referrerPolicy:'origin',attribution:NAIP_ATTR});
 tile.getTileUrl=naipTileUrlV1;return tile;
}
const EOX_2016_TILES='https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg';
const EOX_2016_ATTR='EOxCloudless <a href="https://cloudless.eox.at">EOX IT Services GmbH</a> (Contains modified Copernicus Sentinel data 2016) · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>';
type PlaceSearchResult={label:string;lat:number;lon:number};
type PlaceSearchProvider='photon'|'pdok';
let lastPlaceSearch=0,placeSearchInFlight=false;
const placeCache=new Map<string,PlaceSearchResult[]>();
// Fixed public providers, explicit user search only. No field IDs, geometry,
// credentials or private farm address is sent; demo is limited to R2 test use.
async function searchPublicPlace(provider:PlaceSearchProvider,query:string,signal:AbortSignal):Promise<PlaceSearchResult[]>{
 const q=query.trim();if(q.length<2||q.length>120||/[\x00-\x1f\x7f]/.test(q))throw Error('PLACE_QUERY_INVALID');
 const key=provider+':'+q,cached=placeCache.get(key);if(cached)return cached;
 if(placeSearchInFlight||Date.now()-lastPlaceSearch<2000)throw Error('PLACE_SEARCH_COOLDOWN');
 const u=new URL(provider==='pdok'?'https://api.pdok.nl/bzk/locatieserver/search/v3_1/free':'https://photon.komoot.io/api/');
 u.searchParams.set('q',q);
 if(provider==='pdok'){u.searchParams.set('rows','6');u.searchParams.set('fl','weergavenaam,centroide_ll,type');}
 else u.searchParams.set('limit','6');
 placeSearchInFlight=true;lastPlaceSearch=Date.now();
 try{
  const r=await fetch(u,{signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',headers:{Accept:'application/json'}});
  if(!r.ok)throw Error('PLACE_SEARCH_HTTP');
  const raw=await r.text();if(raw.length>131072)throw Error('PLACE_SEARCH_SIZE');
  const body=JSON.parse(raw),results:PlaceSearchResult[]=[];
  const add=(label:unknown,lon:unknown,lat:unknown)=>{
   if(typeof label!=='string'||!label.trim()||label.length>400||typeof lon!=='number'||typeof lat!=='number'||!Number.isFinite(lon)||!Number.isFinite(lat)||Math.abs(lon)>180||Math.abs(lat)>85.05112878)return;
   if(!results.some(x=>x.label===label&&x.lat===lat&&x.lon===lon))results.push({label,lat,lon});
  };
  if(provider==='pdok'){
   if(!Array.isArray(body?.response?.docs)||body.response.docs.length>6)throw Error('PLACE_SEARCH_SCHEMA');
   for(const d of body.response.docs){const m=typeof d?.centroide_ll==='string'?/^POINT\(\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\)$/.exec(d.centroide_ll):null;if(m)add(d.weergavenaam,Number(m[1]),Number(m[2]));}
  }else{
   if(body?.type!=='FeatureCollection'||!Array.isArray(body.features)||body.features.length>6)throw Error('PLACE_SEARCH_SCHEMA');
   for(const f of body.features){const p=f?.properties,coords=f?.geometry?.coordinates;if(f?.geometry?.type!=='Point'||!Array.isArray(coords)||coords.length!==2||!p)continue;
    const label=[p.name,[p.street,p.housenumber].filter(v=>typeof v==='string').join(' '),p.city,p.state,p.country].filter((v,i,arr)=>typeof v==='string'&&v.trim()&&arr.indexOf(v)===i).join('，');add(label,coords[0],coords[1]);}
  }
  if(placeCache.size>=32)placeCache.delete(placeCache.keys().next().value!);placeCache.set(key,results);return results;
 }finally{placeSearchInFlight=false;}
}
type Status='loading'|'ready'|'unavailable';
export default function ManagedFieldBasemapV1({geometry,fallback}:{geometry:BasemapGeometryV1;fallback:React.ReactNode}){
 const allRings=geometry.type==='Polygon'?geometry.coordinates:geometry.coordinates.flat();
 const locale=useResolvedLocale(),t=(zh:string,en:string)=>locale==='en-US'?en:zh,shell=React.useRef<HTMLDivElement>(null),canvas=React.useRef<HTMLDivElement>(null);
 const map=React.useRef<LeafletMapV1|null>(null),bounds=React.useRef<LeafletBoundsV1|null>(null),apiRef=React.useRef<Awaited<ReturnType<typeof loadLeafletV1>>|null>(null);
 const [layer,setLayer]=React.useState<Layer>('osm'),[status,setStatus]=React.useState<Status>('loading'),[reason,setReason]=React.useState(''),[retry,setRetry]=React.useState(0),[mapReady,setMapReady]=React.useState(false),[mapAttempt,setMapAttempt]=React.useState(0),[full,setFull]=React.useState(false),[fullError,setFullError]=React.useState(false);
 React.useEffect(()=>{
  let m:LeafletMapV1|undefined;let observer:ResizeObserver|undefined;let active=true;
  setMapReady(false);setStatus('loading');setReason('');
  void (async()=>{try{
   const L=await loadLeafletV1();if(!active)return;apiRef.current=L;
   if(!canvas.current||allRings.some(ring=>ring.some(p=>Math.abs(p[1])>85.05112878)))throw Error('MAP_GEOMETRY_OUTSIDE_MERCATOR');
   // This read-only map may close immediately on a tab or authority change.
   // Disable asynchronous zoom/fade transitions so Leaflet cannot fire a queued
   // zoom end on an already removed map pane. Zoom and fitBounds stay functional.
   m=L.map(canvas.current,{minZoom:0,maxZoom:21,worldCopyJump:false,scrollWheelZoom:true,attributionControl:true,zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false});
   // GeoJSON is already verified by the native land reader. Leaflet projects [lon,lat] itself.
   const overlay=L.geoJSON(geometry,{style:{color:'#ffffff',weight:5,opacity:0.9,fill:false,interactive:false}}).addTo(m);
   L.geoJSON(geometry,{style:{color:'#147d50',weight:3,fillColor:'#25a76a',fillOpacity:0.18,interactive:false}}).addTo(m);
   const b=overlay.getBounds();if(!b.isValid())throw Error('MAP_BOUNDS_INVALID');
   bounds.current=b;map.current=m;m.fitBounds(b,{padding:[24,24],maxZoom:19,animate:false});L.control.scale({imperial:false,metric:true}).addTo(m);
   observer=new ResizeObserver(()=>m?.invalidateSize({pan:false}));observer.observe(canvas.current);setMapReady(true);
  }catch{m?.remove();map.current=null;bounds.current=null;apiRef.current=null;if(active){setMapReady(false);setReason('MAP_ENGINE_UNAVAILABLE');setStatus('unavailable');}}})();
  return()=>{active=false;observer?.disconnect();m?.remove();map.current=null;bounds.current=null;apiRef.current=null;};
 },[geometry,mapAttempt]);
 React.useEffect(()=>{
  const m=map.current,b=bounds.current,L=apiRef.current;if(!mapReady||!m||!b||!L)return;
  let active=true,failed=false,tiles:LeafletTileLayerV1|undefined,timer:number|undefined;
  const abort=new AbortController();setStatus('loading');setReason('');
  const finish=(s:Status)=>{if(!active)return;setStatus(s);if(timer!==undefined){window.clearTimeout(timer);timer=undefined;}};
  // A failed/blocked service leaves the authoritative outline available; no synthetic background.
  // Leaflet GridLayer fires load inside _tileReady, then still reads this._map.
  // Detach only after that synchronous stack returns; never remove in its callback.
  const detach=()=>{if(tiles){if(m.hasLayer(tiles))m.removeLayer(tiles);tiles.off();tiles=undefined;}};
  const fail=(code='BASEMAP_TILE_UNAVAILABLE')=>{
   if(!active||failed)return;failed=true;setReason(code);finish('unavailable');abort.abort();
   queueMicrotask(()=>{if(active)detach();});
  };
  const attach=(tile:LeafletTileLayerV1)=>{if(!active||failed)return;tiles=tile;let loaded=0,errors=0;tile.on('loading',()=>{if(!active||failed)return;loaded=0;errors=0;if(timer!==undefined)window.clearTimeout(timer);timer=window.setTimeout(fail,15000);});tile.on('tileload',()=>{if(active&&!failed)loaded++;});tile.on('tileerror',()=>{if(active&&!failed)errors++;});tile.on('load',()=>{if(!active||failed)return;if(loaded>0&&errors===0)finish('ready');else fail();});tile.addTo(m);};
  timer=window.setTimeout(fail,15000);
  void (async()=>{try{
   if(layer==='osm'){attach(L.tileLayer(OSM_TILES_V1,{maxNativeZoom:19,maxZoom:21,noWrap:true,keepBuffer:1,referrerPolicy:'origin',attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}));return;}
   if(layer==='eox2016'){attach(L.tileLayer(EOX_2016_TILES,{maxNativeZoom:14,maxZoom:21,noWrap:true,keepBuffer:1,referrerPolicy:'origin',attribution:EOX_2016_ATTR}));return;}
   if(layer==='naip'){if(!naipBoundsWithin(b)||m.getZoom()<14){fail('NAIP_OUTSIDE_SUPPORTED_VIEW');return;}attach(naipLayerV1(L));return;}
   const c=await loadPdokTileContractV1(abort.signal);if(!active)return;
   if(c.coverage&&(b.getWest()<c.coverage[0]||b.getSouth()<c.coverage[1]||b.getEast()>c.coverage[2]||b.getNorth()>c.coverage[3]))throw Error('PDOK_FIELD_OUTSIDE_COVERAGE');
   const tile=L.tileLayer('',{minNativeZoom:c.minZoom,maxNativeZoom:c.maxZoom,maxZoom:21,noWrap:true,keepBuffer:1,referrerPolicy:'origin',attribution:'PDOK / <a href="https://www.beeldmateriaal.nl/">Samenwerkingsverband Beeldmateriaal</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>'});
   tile.getTileUrl=(coords:LeafletCoordsV1)=>pdokTileUrlV1(c,coords.z,coords.x,coords.y);
   attach(tile);
  }catch(e){const code=e instanceof Error?e.message:'';fail(/^PDOK_[A-Z0-9_]{1,80}$/.test(code)?code:'BASEMAP_SOURCE_UNAVAILABLE');}})();
  return()=>{active=false;abort.abort();if(timer!==undefined)window.clearTimeout(timer);detach();};
 },[mapReady,geometry,layer,retry]);
 React.useEffect(()=>{const change=()=>{setFull(document.fullscreenElement===shell.current);map.current?.invalidateSize({pan:false});};document.addEventListener('fullscreenchange',change);return()=>document.removeEventListener('fullscreenchange',change);},[]);
 const switchTo=(v:Layer)=>{setStatus('loading');setLayer(v);if(!mapReady)setMapAttempt(n=>n+1);else setRetry(n=>n+1);};
 const reset=()=>{if(map.current&&bounds.current)map.current.fitBounds(bounds.current,{padding:[24,24],maxZoom:layer==='pdok'?21:19,animate:false});};
 const toggleFull=async()=>{try{setFullError(false);if(document.fullscreenElement===shell.current)await document.exitFullscreen();else if(shell.current)await shell.current.requestFullscreen();}catch{setFullError(true);}};
 return <div ref={shell} className="managedFieldBasemapV1" data-basemap-status={status} data-basemap-reason={reason}>
  <div className="managedFieldBasemapControlsV1" aria-label={t('田块地图工具','Field map tools')}>
   <button type="button" aria-pressed={layer==='osm'} onClick={()=>switchTo('osm')}>{t('普通地图','Street map')}</button>
   <button type="button" aria-pressed={layer==='pdok'} onClick={()=>switchTo('pdok')}>{t('PDOK 航空影像','PDOK aerial imagery')}</button>
   <button type="button" aria-pressed={layer==='eox2016'} onClick={()=>switchTo('eox2016')}>{t('全球历史卫星图（2016）','Global historical imagery (2016)')}</button>
   <button type="button" aria-pressed={layer==='naip'} disabled={!allRings.every(ring=>ring.every(([lon,lat])=>naipWithin(lon,lat)))} onClick={()=>switchTo('naip')}>{t('美国高清航拍（NAIP）','US aerial imagery (NAIP)')}</button>
   <button type="button" onClick={reset} disabled={!mapReady}>{t('定位田块','Fit field')}</button>
   <button type="button" onClick={()=>void toggleFull()} disabled={!document.fullscreenEnabled}>{full?t('退出全屏','Exit fullscreen'):t('全屏','Fullscreen')}</button>
  </div>
  <div ref={canvas} className="managedFieldBasemapCanvasV1" aria-label={t('交互田块地图','Interactive field map')} style={status==='unavailable'?{position:'absolute',overflow:'hidden',visibility:'hidden',pointerEvents:'none'}:undefined}/>
  {status==='loading'&&<p role="status">{t('正在读取底图服务…','Loading basemap…')}</p>}
  {status==='unavailable'&&<div role="status"><p>{t('底图服务不可用，保留原生边界。可切换底图或重新尝试。','Basemap unavailable; native boundary retained. Switch layers or retry.')}</p>{fallback}</div>}
  {fullError&&<p role="status">{t('浏览器未允许全屏。','Fullscreen not allowed by the browser.')}</p>}
  <p className="managedFieldBasemapNoteV1">{t('边界来自原生 WGS84 GeoJSON；底图仅供地理参考，不用于精确测绘。瓦片服务会收到当前视图的瓦片位置与浏览器来源，不发送田块编号、完整边界或 GEOX 凭据。','Boundary: native WGS84 GeoJSON. Basemap for geographic reference, not surveying. Tile providers receive viewport tile coordinates and browser origin, not field ID, full boundary or GEOX credentials.')}</p>
  {layer==='naip'?<p className="managedFieldBasemapNoteV1"><a href="https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer" target="_blank" rel="noreferrer">USGS / USDA NAIP</a> · {t('美国本土公开正射影像，通常约0.3–0.6米，当前视图的实际影像年份及分辨率未核对；非实时或测绘证明。','Public-domain CONUS orthoimagery, typically 0.3–0.6 m. Actual acquisition date and resolution in this view are unverified; not live or a survey.')}</p>:layer==='eox2016'?<p className="managedFieldBasemapNoteV1"><a href="https://cloudless.eox.at" target="_blank" rel="noreferrer">EOxCloudless / EOX</a> · Copernicus Sentinel 2016 · CC BY 4.0 · {t('约10米历史参考，不代表当前田界或实测影像。','Approx. 10 m historical reference, not a current field boundary or observation.')}</p>:layer==='osm'?<p className="managedFieldBasemapNoteV1">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">{t('报告地图问题','Report a map issue')}</a></p>:<p className="managedFieldBasemapNoteV1"><a href="https://www.beeldmateriaal.nl/" target="_blank" rel="noreferrer">PDOK / Samenwerkingsverband Beeldmateriaal</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a> · {t('最新公开航拍图层，不代表实时影像。','Latest public aerial layer, not live imagery.')}</p>}
 </div>;
}


// First-boundary editor uses the same verified Leaflet distribution and fixed existing
// public basemap contracts. No geometry, source credential or customer ID is sent to tiles.
type DrawPoint=[number,number];
export function estimateDrawnAreaHaV1(points:DrawPoint[]):number|null{
 if(points.length<3)return null;
 const rad=Math.PI/180;let s=0;
 for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],d=b[0]-a[0];if(Math.abs(d)>180||Math.abs(a[1])>85.05112878)return null;s+=d*rad*(Math.sin(a[1]*rad)+Math.sin(b[1]*rad));}
 const ha=Math.abs(s)*6371008.8**2/2/10000;return Number.isFinite(ha)&&ha>0?ha:null;
}
export function FirstFieldMapV1({points,onPoints,disabled,onReady,onImportBoundary}:{points:DrawPoint[];onPoints:(p:DrawPoint[])=>void;disabled:boolean;onReady:(ready:boolean)=>void;onImportBoundary?:()=>void}){
 const canvas=React.useRef<HTMLDivElement>(null),map=React.useRef<LeafletMapV1|null>(null),api=React.useRef<Awaited<ReturnType<typeof loadLeafletV1>>|null>(null);
 const [ready,setReady]=React.useState(false),[layer,setLayer]=React.useState<Layer>('osm'),[status,setStatus]=React.useState<Status>('loading'),[zoom,setZoom]=React.useState(2),[retry,setRetry]=React.useState(0),[locating,setLocating]=React.useState(false),[notice,setNotice]=React.useState(''),[lat,setLat]=React.useState(''),[lon,setLon]=React.useState('');
 const current=React.useRef({points,onPoints,disabled,onReady});current.current={points,onPoints,disabled,onReady};
 const tileState=React.useRef<Status>('loading'),alive=React.useRef(false);
 const [placeProvider,setPlaceProvider]=React.useState<PlaceSearchProvider>('photon'),[placeQuery,setPlaceQuery]=React.useState(''),[places,setPlaces]=React.useState<PlaceSearchResult[]>([]),[placeBusy,setPlaceBusy]=React.useState(false),[placeNotice,setPlaceNotice]=React.useState('');
 const searchAbort=React.useRef<AbortController|null>(null),searchSeq=React.useRef(0);
 const clearSearch=()=>{++searchSeq.current;searchAbort.current?.abort();searchAbort.current=null;setPlaceBusy(false);setPlaces([]);setPlaceNotice('');};
 React.useEffect(()=>()=>{++searchSeq.current;searchAbort.current?.abort();},[]);
 const search=async()=>{if(placeBusy||disabled||!ready||placeQuery.trim().length<2)return;clearSearch();const ticket=++searchSeq.current,controller=new AbortController();searchAbort.current=controller;setPlaceBusy(true);
  const timeout=window.setTimeout(()=>controller.abort(),10000);
  try{const found=await searchPublicPlace(placeProvider,placeQuery,controller.signal);if(ticket===searchSeq.current){setPlaces(found);setPlaceNotice(found.length?'请选择地点，仅定位地图，不登记边界。':'未找到地点。请尝试附近村镇、城市或公共地标，也可定位当前位置。');}}
  catch{if(ticket===searchSeq.current)setPlaceNotice('地点搜索暂不可用（可能是网络或位置服务限制）。可以重试、定位当前位置，或导入已有测绘边界，无须知道坐标。');}
  finally{window.clearTimeout(timeout);if(ticket===searchSeq.current){setPlaceBusy(false);searchAbort.current=null;}}
 };
 const selectPlace=(p:PlaceSearchResult)=>{map.current?.setView([p.lat,p.lon],17,{animate:false});setPlaces([]);setPlaceNotice('已定位 '+p.label+'，请核对实际田块。');};
 const selectedLayer=React.useRef<Layer>('osm');selectedLayer.current=layer;
 const coordinate=(p:{lat:number;lng:number}):DrawPoint|null=>Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=85.05112878&&Math.abs(p.lng)<=180?[Math.round(p.lng*1e7)/1e7,Math.round(p.lat*1e7)/1e7]:null;
 const canEdit=()=>{const center=map.current?.getCenter();return !current.current.disabled&&selectedLayer.current!=='eox2016'&&(selectedLayer.current!=='naip'||!!center&&naipWithin(center.lng,center.lat))&&tileState.current==='ready'&&(map.current?.getZoom()??0)>=14;};
 const changeStatus=(value:Status)=>{tileState.current=value;setStatus(value);current.current.onReady(value==='ready'&&selectedLayer.current!=='eox2016');};
 React.useEffect(()=>{
  let active=true,m:LeafletMapV1|undefined,observer:ResizeObserver|undefined;alive.current=true;
  const click=(e:{latlng:{lat:number;lng:number}})=>{if(!canEdit())return;const p=coordinate(e.latlng),old=current.current.points;if(p&&(selectedLayer.current!=='naip'||naipWithin(p[0],p[1]))&&old.length<500&&!old.some(v=>v[0]===p[0]&&v[1]===p[1]))current.current.onPoints([...old,p]);};
  const move=()=>{if(m)setZoom(m.getZoom());};
  void (async()=>{try{const L=await loadLeafletV1();if(!active||!canvas.current)return;
   m=L.map(canvas.current,{minZoom:2,maxZoom:21,worldCopyJump:false,scrollWheelZoom:true,attributionControl:true});
   map.current=m;api.current=L;m.setView([0,0],2,{animate:false});m.on('click',click);m.on('zoomend',move);L.control.scale({imperial:false,metric:true}).addTo(m);
   observer=new ResizeObserver(()=>m?.invalidateSize({pan:false}));observer.observe(canvas.current);setReady(true);
  }catch{if(active){m?.remove();map.current=null;api.current=null;changeStatus('unavailable');setNotice('地图引擎暂不可用，可使用已有边界文件导入。');}}})();
  return()=>{active=false;alive.current=false;observer?.disconnect();m?.off('click',click);m?.off('zoomend',move);m?.remove();map.current=null;api.current=null;};
 },[]);
 React.useEffect(()=>{
  const m=map.current,L=api.current;if(!ready||!m||!L)return;
  let active=true,tiles:LeafletTileLayerV1|undefined,timer:number|undefined,loaded=0,errors=0;
  const abort=new AbortController();changeStatus('loading');setNotice('');
  const clear=()=>{if(timer!==undefined){window.clearTimeout(timer);timer=undefined;}};
  const fail=()=>{if(active){clear();changeStatus('unavailable');setNotice('当前底图未能加载或不在覆盖范围，请切换底图或重试。');}};
  const begin=()=>{if(!active)return;loaded=0;errors=0;changeStatus('loading');clear();timer=window.setTimeout(fail,15000);};
  const attach=(t:LeafletTileLayerV1)=>{if(!active)return;tiles=t;t.on('loading',begin);t.on('tileload',()=>{if(active)loaded++;});t.on('tileerror',()=>{if(active)errors++;});t.on('load',()=>{if(!active)return;clear();if(loaded>0&&errors===0){changeStatus('ready');setNotice('');}else fail();});t.addTo(m);};
  begin();
  void (async()=>{try{
   if(layer==='osm'){attach(L.tileLayer(OSM_TILES_V1,{maxNativeZoom:19,maxZoom:21,noWrap:true,keepBuffer:1,referrerPolicy:'origin',attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}));return;}
   if(layer==='eox2016'){attach(L.tileLayer(EOX_2016_TILES,{maxNativeZoom:14,maxZoom:21,noWrap:true,keepBuffer:1,referrerPolicy:'origin',attribution:EOX_2016_ATTR}));return;}
   if(layer==='naip'){const center=m.getCenter();if(!naipWithin(center.lng,center.lat)||m.getZoom()<14){fail();return;}attach(naipLayerV1(L));return;}
   const c=await loadPdokTileContractV1(abort.signal);if(!active)return;
   // Never turn the Dutch aerial layer into a purported global imagery service.
   const center=m.getCenter();if(!c.coverage||center.lng<c.coverage[0]||center.lat<c.coverage[1]||center.lng>c.coverage[2]||center.lat>c.coverage[3]){fail();return;}
   const t=L.tileLayer('',{minNativeZoom:c.minZoom,maxNativeZoom:c.maxZoom,maxZoom:21,noWrap:true,keepBuffer:1,referrerPolicy:'origin',attribution:'PDOK / Samenwerkingsverband Beeldmateriaal · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>'});
   t.getTileUrl=(p:LeafletCoordsV1)=>pdokTileUrlV1(c,p.z,p.x,p.y);attach(t);
  }catch{fail();}})();
  return()=>{active=false;abort.abort();clear();tileState.current='loading';if(tiles){tiles.off();if(m.hasLayer(tiles))m.removeLayer(tiles);}};
 },[ready,layer,retry]);
 React.useEffect(()=>{
  const m=map.current,L=api.current;if(!ready||!m||!L)return;
  const layers:{remove():unknown}[]=[],positions=points.map(([x,y]):[number,number]=>[y,x]);
  if(points.length>1)layers.push((points.length>=3?L.polygon(positions,{color:'#147d50',weight:3,fillOpacity:0.2,interactive:false}):L.polyline(positions,{color:'#147d50',weight:3,interactive:false})).addTo(m));
  positions.forEach((p,i)=>{const marker=L.marker(p,{draggable:!disabled&&layer!=='eox2016'&&status==='ready'&&zoom>=14,bubblingMouseEvents:false,icon:L.divIcon({className:'gxBoundaryVertex',html:'<span style="display:block;width:12px;height:12px;border:2px solid white;border-radius:50%;background:#147d50"></span>',iconSize:[16,16],iconAnchor:[8,8]})}).addTo(m);
   marker.on('dragend',()=>{const next=coordinate(marker.getLatLng()),old=current.current.points;if(!canEdit()||!next||selectedLayer.current==='naip'&&!naipWithin(next[0],next[1])||old.some((v,j)=>j!==i&&v[0]===next[0]&&v[1]===next[1])){current.current.onPoints([...old]);return;}current.current.onPoints(old.map((v,j)=>j===i?next:v));});layers.push(marker);});
  return()=>{layers.forEach(l=>l.remove());};
 },[ready,points,disabled,status,zoom,layer]);
 const locate=()=>{if(!navigator.geolocation){setNotice('浏览器不支持当前位置定位。可搜索附近地名或导入测绘边界。');return;}setLocating(true);navigator.geolocation.getCurrentPosition(p=>{if(!alive.current)return;setLocating(false);const next=coordinate({lat:p.coords.latitude,lng:p.coords.longitude});if(!next){setNotice('当前位置超出地图范围。');return;}map.current?.setView([next[1],next[0]],17,{animate:false});},()=>{if(alive.current){setLocating(false);setNotice('未能取得当前位置。可搜索附近地名、移动地图，或导入测绘边界。');}},{enableHighAccuracy:false,timeout:10000,maximumAge:60000});};
 const go=()=>{const p=lat.trim()&&lon.trim()?coordinate({lat:Number(lat),lng:Number(lon)}):null;if(!p){setNotice('请输入有效的纬度、经度。');return;}map.current?.setView([p[1],p[0]],17,{animate:false});};
 return <div className="managedFieldBasemapV1" data-basemap-status={status}>

  <p><strong>先找到田块的位置，再绘制边界。</strong> 不需要知道经纬度。已有测绘文件也可直接导入，无须使用底图。</p>
  <section className="gxPlaceSearch" aria-label="地图地址搜索"><div className="managedFieldBasemapControlsV1"><label>搜索范围<select aria-label="地点搜索范围" value={placeProvider} disabled={disabled} onChange={e=>{clearSearch();setPlaceProvider(e.target.value as PlaceSearchProvider);}}><option value="photon">全球公开地名/地址（测试）</option><option value="pdok">荷兰地址（PDOK）</option></select></label><label>公开地址或地名<input aria-label="公开地址或地名" value={placeQuery} maxLength={120} disabled={disabled} onChange={e=>{clearSearch();setPlaceQuery(e.target.value);}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void search();}}}/></label><button type="button" disabled={!ready||disabled||placeBusy||placeQuery.trim().length<2} onClick={()=>void search()}>搜索地点</button><button type="button" disabled={!ready||disabled||locating} onClick={locate}>定位当前位置</button>{onImportBoundary&&<button type="button" disabled={disabled} onClick={onImportBoundary}>导入测绘边界</button>}</div>
  {placeBusy&&<p role="status">正在搜索地点…</p>}{placeNotice&&<p role="status">{placeNotice}</p>}
  {places.length>0&&<ul>{places.map((p,i)=><li key={i}><button type="button" disabled={disabled} onClick={()=>selectPlace(p)}>{p.label}</button></li>)}</ul>}
  <p className="managedFieldBasemapNoteV1">仅在点击搜索时向所选服务发送公开地名或地址，请勿输入私人或保密地址。全球 Photon 测试服务无可用性保证，© OpenStreetMap contributors（ODbL）；荷兰来源 PDOK。搜索结果仅用于地图定位。</p></section>
  <div className="managedFieldBasemapControlsV1"><button type="button" disabled={!ready||disabled} aria-pressed={layer==='osm'} onClick={()=>{changeStatus('loading');setLayer('osm');setRetry(n=>n+1);}}>普通地图</button><button type="button" disabled={!ready||disabled} aria-pressed={layer==='pdok'} onClick={()=>{changeStatus('loading');setLayer('pdok');setRetry(n=>n+1);}}>荷兰航空影像（PDOK）</button><button type="button" disabled={!ready||disabled} aria-pressed={layer==='eox2016'} onClick={()=>{changeStatus('loading');setLayer('eox2016');setRetry(n=>n+1);}}>全球历史卫星图（2016）</button><button type="button" disabled={!ready||disabled} aria-pressed={layer==='naip'} onClick={()=>{changeStatus('loading');setLayer('naip');setRetry(n=>n+1);}}>美国高清航拍（NAIP）</button></div>
  <div ref={canvas} className="managedFieldBasemapCanvasV1" aria-label="首次田块绘制地图"/>
  <p role="status">{status==='ready'?layer==='eox2016'?'2016 年历史影像仅供定位参考，切换普通地图或适用航拍后绘制。':zoom>=14?'底图已加载，点击田块边缘绘制，拖动顶点可调整。':'请放大至田块附近后绘制。':status==='loading'?'正在读取底图…':'底图暂不可用，暂停绘制。你的田块登记仍保留，可稍后补充边界或直接导入已测绘文件。'}</p>
  {status==='unavailable'&&<div className="managedFieldBasemapControlsV1"><button type="button" disabled={!ready||disabled} onClick={()=>{changeStatus('loading');setRetry(n=>n+1);}}>重试底图</button>{onImportBoundary&&<button type="button" disabled={disabled} onClick={onImportBoundary}>使用边界文件</button>}</div>}{notice&&<p role="status">{notice}</p>}{layer==='naip'&&<p className="managedFieldBasemapNoteV1">USGS / USDA NAIP 仅美国本土；请先定位并放大至田块附近，核对实际影像及现地边界后绘制。典型约0.3–0.6米，当前视图实际采集时间及分辨率未核对，不代表实时或精确测绘。</p>}
  <details><summary>按坐标定位（可选）</summary><div className="managedFieldBasemapControlsV1"><label>纬度<input aria-label="地图定位纬度" value={lat} onChange={e=>setLat(e.target.value)}/></label><label>经度<input aria-label="地图定位经度" value={lon} onChange={e=>setLon(e.target.value)}/></label><button type="button" disabled={!ready||disabled} onClick={go}>定位地图</button></div></details>
  <p className="managedFieldBasemapNoteV1">拖动、缩放地图查找田块；底图只供位置参考，不是测绘或权属证明。瓦片服务收到视图位置及浏览器来源，不发送田块编号、完整边界或 GEOX 凭据。PDOK 航空影像仅覆盖适用地区，不代表实时卫星影像。</p>
 </div>;
}
