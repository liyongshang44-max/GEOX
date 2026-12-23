// Browser-only, same-origin, exact official Leaflet 1.9.4 distribution.
// Small structural surface of the upstream API used by R1; not an alternative map engine.
import leafletJs from '../../../vendor/leaflet-1.9.4/leaflet.js?url';
import '../../../vendor/leaflet-1.9.4/leaflet.css';
import type {Geometry} from '../../../api/managerWorkspaceV1';
export type BasemapGeometryV1=Geometry|{type:'MultiPolygon';coordinates:number[][][][]};
export type LeafletBoundsV1={isValid():boolean;getWest():number;getEast():number;getSouth():number;getNorth():number};
export type LeafletPointV1={lat:number;lng:number};
export type LeafletMapV1={setView(p:[number,number],z:number,o?:Record<string,unknown>):unknown;getZoom():number;getCenter():LeafletPointV1;on(name:string,fn:(event:{latlng:LeafletPointV1})=>void):unknown;off(name:string,fn:(event:{latlng:LeafletPointV1})=>void):unknown;fitBounds(b:LeafletBoundsV1,o:Record<string,unknown>):unknown;invalidateSize(o:Record<string,unknown>):unknown;remove():unknown;hasLayer(layer:LeafletTileLayerV1):boolean;removeLayer(layer:LeafletTileLayerV1):unknown};
export type LeafletCoordsV1={x:number;y:number;z:number};
export type LeafletTileLayerV1={addTo(m:LeafletMapV1):unknown;on(name:string,fn:()=>void):unknown;off():unknown;getTileUrl(coords:LeafletCoordsV1):string};
type EditLayerV1={addTo(m:LeafletMapV1):EditLayerV1;remove():unknown};
type EditMarkerV1={addTo(m:LeafletMapV1):EditMarkerV1;remove():unknown;on(name:string,fn:()=>void):unknown;getLatLng():LeafletPointV1};
type Api={version:string;polyline(p:[number,number][],o:Record<string,unknown>):EditLayerV1;polygon(p:[number,number][],o:Record<string,unknown>):EditLayerV1;divIcon(o:Record<string,unknown>):unknown;marker(p:[number,number],o:Record<string,unknown>):EditMarkerV1;map(el:HTMLElement,o:Record<string,unknown>):LeafletMapV1;geoJSON(g:BasemapGeometryV1,o:Record<string,unknown>):{addTo(m:LeafletMapV1):{getBounds():LeafletBoundsV1}};tileLayer(url:string,o:Record<string,unknown>):LeafletTileLayerV1;control:{scale(o:Record<string,unknown>):{addTo(m:LeafletMapV1):unknown}}};
const jsHash='sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
let pending:Promise<Api>|null=null;
function localAsset(url:string){const u=new URL(url,window.location.href);if(u.origin!==window.location.origin||!['http:','https:'].includes(u.protocol)||u.search||u.hash)throw Error('LEAFLET_ASSET_NOT_SAME_ORIGIN');return u.href;}
function load(tag:HTMLLinkElement|HTMLScriptElement){return new Promise<void>((ok,fail)=>{
 const done=(success:boolean)=>{window.clearTimeout(timer);tag.onload=null;tag.onerror=null;if(success)ok();else{tag.remove();fail(Error('LEAFLET_VERIFIED_ASSET_UNAVAILABLE'));}};
 const timer=window.setTimeout(()=>done(false),12000);tag.onload=()=>done(true);tag.onerror=()=>done(false);document.head.appendChild(tag);
});}
export function loadLeafletV1():Promise<Api>{
 if(pending)return pending;
 pending=(async()=>{
  const win=window as unknown as {L?:Api};
  if(win.L!==undefined)throw Error('LEAFLET_EXISTING_GLOBAL_UNVERIFIED');
  const js=document.createElement('script');js.src=localAsset(leafletJs);js.integrity=jsHash;js.crossOrigin='anonymous';
  try{await load(js);const api=win.L as Api|undefined;if(!api||api.version!=='1.9.4'||typeof api.map!=='function'||typeof api.geoJSON!=='function'||typeof api.tileLayer!=='function'||typeof api.control?.scale!=='function')throw Error('LEAFLET_VERSION_OR_API_INVALID');return api;}
  catch(e){js.remove();throw e;}
 })().catch(e=>{pending=null;throw e;});
 return pending;
}
