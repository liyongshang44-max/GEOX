import React from 'react';
import {loadLeafletV1,type LeafletMapV1,type LeafletBoundsV1,type LeafletTileLayerV1,type LeafletCoordsV1} from './leafletRuntimeV1';
import './ManagedFieldBasemapV1.css';
import type {Geometry} from '../../../api/managerWorkspaceV1';
import {useLocale} from '../../../lib/locale';
import {OSM_TILES_V1,loadPdokTileContractV1,pdokTileUrlV1} from './pdokBasemapContractV1';
type Layer='osm'|'pdok';
type Status='loading'|'ready'|'unavailable';
export default function ManagedFieldBasemapV1({geometry,fallback}:{geometry:Geometry;fallback:React.ReactNode}){
 const {text:t}=useLocale(),shell=React.useRef<HTMLDivElement>(null),canvas=React.useRef<HTMLDivElement>(null);
 const map=React.useRef<LeafletMapV1|null>(null),bounds=React.useRef<LeafletBoundsV1|null>(null),apiRef=React.useRef<Awaited<ReturnType<typeof loadLeafletV1>>|null>(null);
 const [layer,setLayer]=React.useState<Layer>('osm'),[status,setStatus]=React.useState<Status>('loading'),[reason,setReason]=React.useState(''),[retry,setRetry]=React.useState(0),[mapReady,setMapReady]=React.useState(false),[mapAttempt,setMapAttempt]=React.useState(0),[full,setFull]=React.useState(false),[fullError,setFullError]=React.useState(false);
 React.useEffect(()=>{
  let m:LeafletMapV1|undefined;let observer:ResizeObserver|undefined;let active=true;
  setMapReady(false);setStatus('loading');setReason('');
  void (async()=>{try{
   const L=await loadLeafletV1();if(!active)return;apiRef.current=L;
   if(!canvas.current||geometry.coordinates[0].some(p=>Math.abs(p[1])>85.05112878))throw Error('MAP_GEOMETRY_OUTSIDE_MERCATOR');
   m=L.map(canvas.current,{minZoom:0,maxZoom:21,worldCopyJump:false,scrollWheelZoom:true,attributionControl:true,zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false});
   // GeoJSON is already verified by the native land reader. Leaflet projects [lon,lat] itself.
   const overlay=L.geoJSON(geometry,{style:{color:'#ffffff',weight:5,opacity:0.9,fill:false,interactive:false}}).addTo(m);
   L.geoJSON(geometry,{style:{color:'#147d50',weight:3,fillColor:'#25a76a',fillOpacity:0.18,interactive:false}}).addTo(m);
   const b=overlay.getBounds();if(!b.isValid())throw Error('MAP_BOUNDS_INVALID');
   bounds.current=b;map.current=m;m.fitBounds(b,{padding:[24,24],maxZoom:19,animate:false});L.control.scale({imperial:false,metric:true}).addTo(m);
   observer=new ResizeObserver(()=>{if(active)m?.invalidateSize({pan:false});});observer.observe(canvas.current);setMapReady(true);
  }catch{m?.remove();map.current=null;bounds.current=null;apiRef.current=null;if(active){setMapReady(false);setReason('MAP_ENGINE_UNAVAILABLE');setStatus('unavailable');}}})();
  return()=>{active=false;observer?.disconnect();m?.stop();m?.remove();map.current=null;bounds.current=null;apiRef.current=null;};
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
   <button type="button" onClick={reset} disabled={!mapReady}>{t('定位田块','Fit field')}</button>
   <button type="button" onClick={()=>void toggleFull()} disabled={!document.fullscreenEnabled}>{full?t('退出全屏','Exit fullscreen'):t('全屏','Fullscreen')}</button>
  </div>
  <div ref={canvas} className="managedFieldBasemapCanvasV1" aria-label={t('交互田块地图','Interactive field map')} style={status==='unavailable'?{position:'absolute',overflow:'hidden',visibility:'hidden',pointerEvents:'none'}:undefined}/>
  {status==='loading'&&<p role="status">{t('正在读取底图服务…','Loading basemap…')}</p>}
  {status==='unavailable'&&<div role="status"><p>{t('底图服务不可用，保留原生边界。可切换底图或重新尝试。','Basemap unavailable; native boundary retained. Switch layers or retry.')}</p>{fallback}</div>}
  {fullError&&<p role="status">{t('浏览器未允许全屏。','Fullscreen not allowed by the browser.')}</p>}
  <p className="managedFieldBasemapNoteV1">{t('边界来自原生 WGS84 GeoJSON；底图仅供地理参考，不用于精确测绘。瓦片服务会收到当前视图的瓦片位置与浏览器来源，不发送田块编号、完整边界或 GEOX 凭据。','Boundary: native WGS84 GeoJSON. Basemap for geographic reference, not surveying. Tile providers receive viewport tile coordinates and browser origin, not field ID, full boundary or GEOX credentials.')}</p>
  {layer==='osm'?<p className="managedFieldBasemapNoteV1">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">{t('报告地图问题','Report a map issue')}</a></p>:<p className="managedFieldBasemapNoteV1"><a href="https://www.beeldmateriaal.nl/" target="_blank" rel="noreferrer">PDOK / Samenwerkingsverband Beeldmateriaal</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a> · {t('最新公开航拍图层，不代表实时影像。','Latest public aerial layer, not live imagery.')}</p>}
 </div>;
}
