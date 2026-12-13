// TEST_ONLY read adapter derived from #3144/#3150 Catalog/Statistics probes.
// Trusted composition supplies the exact authorized boundary, current source-use check and token.
// No route, scheduler, persistence, credential issuance or crop/stage authority.
import {validManagerPolygonV1} from '../domain/field/manager_polygon_v1.js';
import {digest,sha256} from '../domain/field/soil_csv_p2_v1.js';
const base='https://sh.dataspace.copernicus.eu';
const collection='sentinel-2-l2a';
const sceneId=/^S2[ABC]_MSIL2A_\d{8}T\d{6}_N\d{4}_R\d{3}_T[0-9A-Z]{5}_\d{8}T\d{6}(?:\.SAFE)?$/;
const canonicalId=(s:string)=>s.replace(/\.SAFE$/,'');
function need(ok:unknown,code:string):asserts ok{if(!ok)throw Error('S2_'+code);}
const iso=(s:string)=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const integer=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
export type S2FieldBoundaryV1={tenant_id:string;project_id:string;group_id:string;field_id:string;geometry:unknown;updated_ts_ms:string;boundary_sha256:string};
export type S2FieldRequestV1={boundary:S2FieldBoundaryV1;from:string;to:string;scene_id?:string};
export type S2FieldPortsV1={accessToken:string;assertCurrent:(boundary:Readonly<S2FieldBoundaryV1>)=>void|Promise<void>;fetch?:typeof fetch};
function evalscript(id:string,rgb:boolean){
 const output=rgb?'output:{bands:4,sampleType:"UINT8"}':'output:[{id:"ndvi",bands:1,sampleType:"FLOAT32"},{id:"dataMask",bands:1}]';
 const result=rgb?'return valid?[byte(2.5*s.B04),byte(2.5*s.B03),byte(2.5*s.B02),255]:[0,0,0,0];':'return {ndvi:[valid?(s.B08-s.B04)/d:0],dataMask:[valid?1:0]};';
 return `//VERSION=3
const target=${JSON.stringify(canonicalId(id))};
function setup(){return {input:["B02","B03","B04","B08","SCL","dataMask"],${output},mosaicking:"TILE"};}
function preProcessScenes(c){c.scenes.tiles=c.scenes.tiles.filter(t=>String(t.productId||t.sentinel2ProductId||"").replace(/\\.SAFE$/,"")===target);if(c.scenes.tiles.length>1)throw Error("S2_EXACT_PRODUCT_AMBIGUOUS");return c;}
function byte(v){return Math.round(255*Math.max(0,Math.min(1,v)));}
function evaluatePixel(samples){const s=samples[0]||{};const d=s.B08+s.B04;const valid=samples.length===1&&s.dataMask===1&&[4,5,6].includes(s.SCL)&&Number.isFinite(d)&&d>0&&s.B04>=0&&s.B08>=0&&Number.isFinite(s.B02)&&Number.isFinite(s.B03);${result}}`;
}
export async function readCdseS2FieldReferenceV1(request:S2FieldRequestV1,ports:S2FieldPortsV1){
 const q=structuredClone(request),b=q.boundary;
 need(b&&[b.tenant_id,b.project_id,b.group_id,b.field_id].every(s=>typeof s==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(s))&&validManagerPolygonV1(b.geometry)&&/^\d+$/.test(b.updated_ts_ms)&&digest({geometry:b.geometry,updated_ts_ms:b.updated_ts_ms})===b.boundary_sha256,'BOUNDARY_INVALID');
 need(iso(q.from)&&iso(q.to)&&Date.parse(q.from)<Date.parse(q.to)&&Date.parse(q.to)<=Date.now()&&Date.parse(q.to)-Date.parse(q.from)<=31*86400000,'WINDOW_INVALID');
 need(!q.scene_id||sceneId.test(q.scene_id),'SCENE_ID_INVALID');
 need(typeof ports.assertCurrent==='function','SOURCE_AUTHORITY_REQUIRED');
 need(typeof ports.accessToken==='string'&&ports.accessToken.length>40&&!/\s/.test(ports.accessToken),'TOKEN_REQUIRED');
 const ring=(b.geometry as {coordinates:number[][][]}).coordinates[0];
 const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]);
 const bbox=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
 const mid=(bbox[1]+bbox[3])/2;
 const width=Math.max(1,Math.ceil((bbox[2]-bbox[0])*111320*Math.cos(mid*Math.PI/180)/10));
 const height=Math.max(1,Math.ceil((bbox[3]-bbox[1])*110574/10));
 need(Math.abs(mid)<80&&width<=512&&height<=512,'AOI_GRID_LIMIT');
 const check=async()=>{await ports.assertCurrent(structuredClone(b));};
 async function post(path:string,body:unknown,format:string,max:number){
  await check();let response:Response;
  try{response=await (ports.fetch??fetch)(base+path,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{authorization:'Bearer '+ports.accessToken,'content-type':'application/json',accept:format},body:JSON.stringify(body)});}catch{throw Error('S2_PROVIDER_TRANSPORT');}
  need(response.ok,'HTTP_'+response.status);const mime=response.headers.get('content-type')?.split(';')[0];need(mime===format||(format==='application/geo+json'&&mime==='application/json'),'RESPONSE_FORMAT');
  const reader=response.body?.getReader();if(!reader)throw Error('S2_RESPONSE_EMPTY');const chunks:Buffer[]=[];let size=0;
  try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>max){await reader.cancel();throw Error('S2_RESPONSE_LIMIT');}chunks.push(Buffer.from(r.value));}}finally{reader.releaseLock();}
  await check();const bytes=Buffer.concat(chunks);need(bytes.length>0,'RESPONSE_EMPTY');return {bytes,sha256:sha256(bytes),request_sha256:digest(body),retrieved_at:new Date().toISOString()};
 }
 const catalog=await post('/catalog/v1/search',{intersects:b.geometry,datetime:q.from+'/'+q.to,collections:[collection],limit:100},'application/geo+json',2_000_000);
 const j=JSON.parse(catalog.bytes.toString('utf8'));
 need(j.type==='FeatureCollection'&&Array.isArray(j.features)&&j.features.length<=100,'CATALOG_INVALID');
 need(!j.context?.next&&!j.links?.some((l:any)=>l.rel==='next'),'CATALOG_PAGINATION_REQUIRED');
 const scenes:{scene_id:string;sensing_time_utc:string;scene_cloud_percent:number|null}[]=j.features.map((f:any)=>{const ms=Date.parse(f.properties?.datetime);need(typeof f.properties?.datetime==='string'&&f.collection===collection&&typeof f.id==='string'&&sceneId.test(f.id)&&Number.isFinite(ms)&&ms>=Date.parse(q.from)&&ms<=Date.parse(q.to),'CATALOG_SCENE_INVALID');const cc=f.properties?.['eo:cloud_cover'];return {scene_id:f.id as string,sensing_time_utc:new Date(ms).toISOString(),scene_cloud_percent:typeof cc==='number'&&Number.isFinite(cc)&&cc>=0&&cc<=100?cc:null};});
 need(new Set(scenes.map(s=>canonicalId(s.scene_id))).size===scenes.length,'CATALOG_DUPLICATE_SCENE');
 const meta={source:'CDSE_SENTINEL_2_L2A',scope:{tenant_id:b.tenant_id,project_id:b.project_id,group_id:b.group_id,field_id:b.field_id},boundary_sha256:b.boundary_sha256,boundary_version:b.updated_ts_ms,window:{from:q.from,to:q.to},scenes,grid:{bbox,crs:'EPSG:4326',width,height,nominal_resolution_m:10,resolution_basis:'APPROXIMATE_WGS84_GRID'},test_only:true,field_measurement:false,scientific_qualification:'NOT_ESTABLISHED',action_authority:false,algorithm:'B08_MINUS_B04_OVER_SUM_SCL_4_5_6_POSITIVE_DENOMINATOR_NEAREST_V1'} as const;
 if(!q.scene_id)return {status:scenes.length?'CATALOG_AVAILABLE' as const:'NO_SCENES' as const,...meta,catalog};
 const scene=scenes.find(s=>s.scene_id===q.scene_id);need(scene,'SCENE_NOT_IN_CATALOG');
 const from=scene.sensing_time_utc.slice(0,10)+'T00:00:00.000Z',to=new Date(Date.parse(from)+86400000).toISOString();
 const input={bounds:{geometry:b.geometry,bbox,properties:{crs:'http://www.opengis.net/def/crs/EPSG/0/4326'}},data:[{type:collection,dataFilter:{timeRange:{from,to},mosaickingOrder:'mostRecent'},processing:{upsampling:'NEAREST',downsampling:'NEAREST'}}]};
 const statScript=evalscript(scene.scene_id,false);
 const statistics=await post('/statistics/v1',{input,aggregation:{timeRange:{from,to},aggregationInterval:{of:'P1D'},evalscript:statScript,width,height}},'application/json',2_000_000);
 const st=JSON.parse(statistics.bytes.toString('utf8'));need(st.status==='OK'&&Array.isArray(st.data)&&st.data.length<=1,'STATISTICS_INVALID');
 const entry=st.data[0],n=st.geometryPixelCount;
 if(!entry||entry.status==='NO_DATA')return {status:'NO_SCENE_STATISTICS' as const,...meta,scene,catalog,statistics,ndvi:null,valid_coverage:null,rgb:null};
 need(!entry.status||entry.status==='OK','STATISTICS_ENTRY_FAILED');
 need(Date.parse(entry.interval?.from)===Date.parse(from)&&Date.parse(entry.interval?.to)===Date.parse(to),'STATISTICS_INTERVAL_MISMATCH');
 const s=entry.outputs?.ndvi?.bands?.B0?.stats;
 need(s&&integer(s.sampleCount)&&integer(s.noDataCount)&&s.noDataCount<=s.sampleCount&&s.sampleCount===width*height,'STATISTICS_COUNTS_INVALID');
 const valid=s.sampleCount-s.noDataCount;
 need(integer(n)&&n>0&&n<=s.sampleCount&&valid<=n,'GEOMETRY_PIXEL_COUNT_REQUIRED_OR_INVALID');
 if(!valid)return {status:'NO_VALID_PIXELS' as const,...meta,scene,catalog,statistics,ndvi:null,valid_coverage:0,rgb:null};
 need(typeof s.mean==='number'&&Number.isFinite(s.mean)&&Math.abs(s.mean)<=1,'NDVI_INVALID');
 const rgbScript=evalscript(scene.scene_id,true);
 const rgb=await post('/process/v1',{input,output:{width,height,responses:[{identifier:'default',format:{type:'image/png'}}]},evalscript:rgbScript},'image/png',4_000_000);
 need(rgb.bytes.length>=45&&rgb.bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&rgb.bytes.toString('ascii',12,16)==='IHDR'&&rgb.bytes.readUInt32BE(16)===width&&rgb.bytes.readUInt32BE(20)===height&&rgb.bytes[25]===6&&rgb.bytes.subarray(-12).toString('hex')==='0000000049454e44ae426082','RGB_RGBA_HEADER_INVALID');
 await check();return {status:'SCENE_REFERENCE_AVAILABLE' as const,...meta,scene,catalog,statistics,ndvi:s.mean,valid_coverage:valid/n,valid_pixels:valid,geometry_pixels:n,rgb,rgb_validation:'PNG_RGBA_HEADER_AND_IEND_ONLY' as const,evalscript_sha256:{statistics:sha256(statScript),rgb:sha256(rgbScript)},limitations:['REMOTE_SENSING_NOT_ROOT_ZONE_OR_YIELD','NO_CROP_STAGE_OR_DIAGNOSIS','RGB_DISPLAY_STRETCH_2_5','SINGLE_PRODUCT_ONLY_NO_MOSAIC']};
}
