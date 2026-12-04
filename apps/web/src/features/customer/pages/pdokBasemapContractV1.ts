// Fixed public source; no caller-provided URL, coordinates, access token or field ID.
export const PDOK_BASE_V1='https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0';
export const PDOK_CAPABILITIES_V1=PDOK_BASE_V1+'?request=GetCapabilities&service=WMTS';
export const OSM_TILES_V1='https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const layerId='Actueel_orthoHR',matrixSet='EPSG:3857';
const children=(e:Element,n:string)=>Array.from(e.children).filter(c=>c.localName===n);
const one=(e:Element,n:string)=>{const a=children(e,n);if(a.length!==1)throw Error('PDOK_CAPABILITY_CONTRACT');return a[0];};
const value=(e:Element,n:string)=>one(e,n).textContent?.trim()??'';
const close=(a:number,b:number,t:number)=>Number.isFinite(a)&&Math.abs(a-b)<=t;
export type PdokTileContractV1={template:string;matrixIds:Record<number,string>;minZoom:number;maxZoom:number;coverage:[number,number,number,number]|null};
export function parsePdokTileContractV1(xml:string):PdokTileContractV1{
 if(xml.length>4_000_000||/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('PDOK_CAPABILITIES_INVALID');
 const doc=new DOMParser().parseFromString(xml,'application/xml');
 const root=doc.documentElement;
 if(root.localName!=='Capabilities'||root.namespaceURI!=='http://www.opengis.net/wmts/1.0'||root.getAttribute('version')!=='1.0.0'||doc.getElementsByTagName('parsererror').length)throw Error('PDOK_CAPABILITIES_INVALID');
 const contents=one(root,'Contents');
 const layer=children(contents,'Layer').filter(e=>value(e,'Identifier')===layerId);
 const matrix=children(contents,'TileMatrixSet').filter(e=>value(e,'Identifier')===matrixSet);
 if(layer.length!==1||matrix.length!==1)throw Error('PDOK_LAYER_OR_GRID_UNAVAILABLE');
 const l=layer[0],m=matrix[0];
 if(!children(l,'TileMatrixSetLink').some(e=>value(e,'TileMatrixSet')===matrixSet)||!/(?:EPSG[:/]+(?:0\/)?3857)$/.test(value(m,'SupportedCRS')))throw Error('PDOK_GRID_MISMATCH');
 // Accept only the known official origin/path, with the exact advertised placeholders.
 const resources=children(l,'ResourceURL').filter(e=>e.getAttribute('resourceType')==='tile'&&['image/jpeg','image/png'].includes(e.getAttribute('format')??''));
 const prefix=PDOK_BASE_V1+'/'+layerId+'/'+matrixSet+'/';
 const templates=resources.map(e=>({format:e.getAttribute('format'),url:(e.getAttribute('template')??'').replace('{TileMatrixSet}',matrixSet).replace('{Style}','default').replace('/EPSG%3A3857/','/EPSG:3857/')}));
 const validTemplates=templates.filter(x=>{
  if(!x.url.startsWith(prefix))return false;
  const rest=x.url.slice(prefix.length),match=/^({TileMatrix}|{TileCol}|{TileRow})\/({TileMatrix}|{TileCol}|{TileRow})\/({TileMatrix}|{TileCol}|{TileRow})\.(jpeg|jpg|png)$/.exec(rest);
  return !!match&&new Set(match.slice(1,4)).size===3&&(x.format==='image/jpeg'?['jpeg','jpg'].includes(match[4]):match[4]==='png');
 });
 const expected=validTemplates.find(x=>x.format==='image/jpeg')?.url??validTemplates[0]?.url;
 if(!expected)throw Error('PDOK_TILE_TEMPLATE_NOT_ESTABLISHED');
 const matrixIds:Record<number,string>={};
 for(const e of children(m,'TileMatrix')){
  const n=Number(value(e,'MatrixWidth')),z=Math.log2(n),identifier=value(e,'Identifier');
  if(!Number.isInteger(z)||z<0||z>24||!/^[A-Za-z0-9_.:-]{1,40}$/.test(identifier)||Number(value(e,'MatrixHeight'))!==n||Number(value(e,'TileWidth'))!==256||Number(value(e,'TileHeight'))!==256)continue;
  const xy=value(e,'TopLeftCorner').split(/\s+/).map(Number);
  if(xy.length!==2||!close(xy[0],-20037508.342789244,1)||!close(xy[1],20037508.342789244,1)||!close(Number(value(e,'ScaleDenominator')),559082264.0287178/n,559082264.0287178/n*0.001))continue;
  if(matrixIds[z]!==undefined)throw Error('PDOK_MATRIX_AMBIGUOUS');
  matrixIds[z]=identifier;
 }
 const zooms=Object.keys(matrixIds).map(Number).sort((a,b)=>a-b);
 if(!zooms.length||zooms[zooms.length-1]<19||zooms.some((z,i)=>i>0&&z!==zooms[i-1]+1))throw Error('PDOK_MATRIX_RANGE_UNAVAILABLE');
 let coverage:PdokTileContractV1['coverage']=null;
 const boxes=children(l,'WGS84BoundingBox');
 if(boxes.length===1){const a=value(boxes[0],'LowerCorner').split(/\s+/).map(Number),b=value(boxes[0],'UpperCorner').split(/\s+/).map(Number);if(a.length===2&&b.length===2&&[...a,...b].every(Number.isFinite)&&a[0]<b[0]&&a[1]<b[1])coverage=[a[0],a[1],b[0],b[1]];}
 return {template:expected,matrixIds,minZoom:zooms[0],maxZoom:zooms[zooms.length-1],coverage};
}
export async function loadPdokTileContractV1(signal:AbortSignal){
 const response=await fetch(PDOK_CAPABILITIES_V1,{credentials:'omit',redirect:'error',referrerPolicy:'origin',signal});
 if(!response.ok)throw Error('PDOK_CAPABILITIES_HTTP');
 return parsePdokTileContractV1(await response.text());
}
export function pdokTileUrlV1(c:PdokTileContractV1,z:number,x:number,y:number){
 const n=2**z,id=c.matrixIds[z];if(!id||!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=n||y>=n)throw Error('PDOK_TILE_COORDINATES_INVALID');
 return c.template.replace('{TileMatrix}',encodeURIComponent(id)).replace('{TileCol}',String(x)).replace('{TileRow}',String(y));
}
