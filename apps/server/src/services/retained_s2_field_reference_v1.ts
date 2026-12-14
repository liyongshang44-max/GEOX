// Existing MCFT retained Owner TEST_ONLY acquisition receipts only. No provider call,
// credential, write, invented observation or source/display grant. The local composition
// pins original receipt bytes and separately selects the authorized display scope.
import {readFileSync,statSync} from 'node:fs';
import {dirname,isAbsolute,join} from 'node:path';
import {digest,sha256} from '../domain/field/soil_csv_p2_v1.js';
import {validateRgb,type S2FieldBoundaryV1} from './cdse_s2_field_reference_v1.js';
import {validManagerPolygonV1} from '../domain/field/manager_polygon_v1.js';
type Scope={tenant_id:string;project_id:string;group_id:string;field_id:string};
export type RetainedS2RowV1={scene_id:string;sensing_time_utc:string;status:'SCENE_REFERENCE_AVAILABLE'|'NO_VALID_PIXELS'|'NO_SCENE_STATISTICS';ndvi:number|null;valid_coverage:number|null;valid_pixels:number|null;geometry_pixels:number|null;statistics_sha256:string;rgb_sha256:string|null;rgb_base64:string|null};
export type S2SyncReferenceV1={last_status:string;last_checked_at:string|null;next_due_at:string;history_count:number;incremental_count:number;display_valid_until:string;schedule_verified:false};
export type RetainedS2FieldReferenceV1={scope:Scope;source:'CDSE_SENTINEL_2_L2A';boundary_sha256:string;boundary_version:string;receipt_sha256s:string[];grid:{bbox:number[];crs:'EPSG:4326';width:number;height:number;nominal_resolution_m:10;resolution_basis:'APPROXIMATE_WGS84_GRID'};rows:RetainedS2RowV1[];sync?:S2SyncReferenceV1;test_only:true;field_measurement:false;scientific_qualification:'NOT_ESTABLISHED';action_authority:false};
const hex=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const iso=(x:unknown):x is string=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const scene=(x:unknown):x is string=>typeof x==='string'&&/^S2[ABC]_MSIL2A_\d{8}T\d{6}_N\d{4}_R\d{3}_T[0-9A-Z]{5}_\d{8}T\d{6}(?:\.SAFE)?$/.test(x);
const count=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
function need(v:unknown):asserts v{if(!v)throw Error('S2_RETAINED_ORIGINAL_INVALID');}
const read=(file:string,max:number)=>{const s=statSync(file);need(s.isFile()&&s.size>0&&s.size<=max);return readFileSync(file);};
export function readRetainedS2FieldReferenceV1(entries:readonly {path:string;sha256:string}[],scope:Scope):RetainedS2FieldReferenceV1{
 need(Array.isArray(entries)&&entries.length>=1&&entries.length<=2&&entries.every(e=>isAbsolute(e.path)&&hex(e.sha256))&&new Set(entries.map(e=>e.sha256)).size===entries.length);
 let result:RetainedS2FieldReferenceV1|undefined;let rasterBytes=0;
 for(const e of entries){
  const raw=read(e.path,65536);need(sha256(raw)===e.sha256);
  const r=JSON.parse(raw.toString('utf8'));const dir=dirname(e.path);
  // Only read original MCFT Owner receipt family, with the original row and source fields.
  need(typeof r.schema_version==='string'&&/^GEOX_MCFT_S2_OWNER_TEST_ONLY_[A-Z0-9_]+_RECEIPT_V1$/.test(r.schema_version)&&r.subject_sha==='3fc19d092c3967f981e4827de6cc4ab3128aecbf'&&r.test_only===true&&r.production_authorized===false&&r.db_writes===0&&r.owner_confirmed_source_use===true&&Object.entries(scope).every(([k,v])=>r.scope?.[k]===v)&&hex(r.boundary_sha256)&&/^\d+$/.test(r.boundary_version)&&r.algorithm==='B08_MINUS_B04_OVER_SUM_SCL_4_5_6_POSITIVE_DENOMINATOR_NEAREST_V1');
  const g=r.grid;need(g?.crs==='EPSG:4326'&&g.nominal_resolution_m===10&&g.resolution_basis==='APPROXIMATE_WGS84_GRID'&&count(g.width)&&count(g.height)&&g.width>0&&g.height>0&&g.width<=512&&g.height<=512&&Array.isArray(g.bbox)&&g.bbox.length===4&&g.bbox.every((v:unknown)=>typeof v==='number'&&Number.isFinite(v))&&g.bbox[0]>=-180&&g.bbox[2]<=180&&g.bbox[1]>=-90&&g.bbox[3]<=90&&g.bbox[0]<g.bbox[2]&&g.bbox[1]<g.bbox[3]);
  const grid:RetainedS2FieldReferenceV1['grid']={bbox:g.bbox,crs:g.crs,width:g.width,height:g.height,nominal_resolution_m:10,resolution_basis:g.resolution_basis};
  if(!result)result={scope:{...scope},source:'CDSE_SENTINEL_2_L2A',boundary_sha256:r.boundary_sha256,boundary_version:r.boundary_version,receipt_sha256s:[],grid,rows:[],test_only:true,field_measurement:false,scientific_qualification:'NOT_ESTABLISHED',action_authority:false};
  need(result.boundary_sha256===r.boundary_sha256&&result.boundary_version===r.boundary_version&&JSON.stringify(result.grid)===JSON.stringify(grid));
  need(Array.isArray(r.provider_requests)&&r.provider_requests.length>=1&&r.provider_requests.length<=8&&Array.isArray(r.rows)&&r.rows.length>=1&&r.rows.length<=3);
  const assets=new Map<string,{path:string;bytes:Buffer}>();
  for(const p of r.provider_requests){need(p.http===200&&['/catalog/v1/search','/statistics/v1','/process/v1'].includes(p.path)&&hex(p.response_sha256)&&typeof p.asset==='string'&&/^provider-\d{2}\.(json|png)$/.test(p.asset)&&count(p.bytes)&&p.bytes>0);const bytes=read(join(dir,p.asset),p.path==='/process/v1'?196608:2000000);need(bytes.length===p.bytes&&sha256(bytes)===p.response_sha256);assets.set(p.response_sha256,{path:p.path,bytes});}
  const catalog=assets.get(r.series_catalog_sha256??r.catalog?.catalog_sha256);need(catalog?.path==='/catalog/v1/search');
  const cat=JSON.parse(catalog.bytes.toString('utf8'));need(cat.type==='FeatureCollection'&&Array.isArray(cat.features)&&cat.features.length<=100);
  for(const x of r.rows){
   need(scene(x.scene_id)&&iso(x.sensing_time_utc)&&Date.parse(x.sensing_time_utc)<=Date.now()&&hex(x.statistics_sha256)&&cat.features.filter((f:any)=>f.collection==='sentinel-2-l2a'&&f.id===x.scene_id&&Date.parse(f.properties?.datetime)===Date.parse(x.sensing_time_utc)).length===1);
   const s=assets.get(x.statistics_sha256);need(s?.path==='/statistics/v1');const st=JSON.parse(s.bytes.toString('utf8'));need(st.status==='OK'&&Array.isArray(st.data)&&st.data.length<=1);
   const entry=st.data[0];let row:RetainedS2RowV1={scene_id:x.scene_id,sensing_time_utc:x.sensing_time_utc,status:x.status,ndvi:null,valid_coverage:null,valid_pixels:null,geometry_pixels:null,statistics_sha256:x.statistics_sha256,rgb_sha256:null,rgb_base64:null};
   if(x.status==='NO_SCENE_STATISTICS'){need((!entry||entry.status==='NO_DATA')&&x.ndvi===null&&x.valid_coverage===null&&!x.rgb);}
   else{
    need(entry&&(!entry.status||entry.status==='OK')&&Date.parse(entry.interval?.from)===Date.parse(x.sensing_time_utc.slice(0,10)+'T00:00:00.000Z')&&Date.parse(entry.interval?.to)===Date.parse(entry.interval?.from)+86400000);
    const stats=entry.outputs?.ndvi?.bands?.B0?.stats,n=st.geometryPixelCount;need(count(stats?.sampleCount)&&stats.sampleCount===g.width*g.height&&count(stats.noDataCount)&&stats.noDataCount<=stats.sampleCount&&count(n)&&n>0&&n<=stats.sampleCount);
    const valid=stats.sampleCount-stats.noDataCount;need(valid<=n&&x.valid_coverage===valid/n);row={...row,valid_pixels:valid,geometry_pixels:n,valid_coverage:valid/n};
    if(x.status==='NO_VALID_PIXELS')need(valid===0&&x.ndvi===null&&!x.rgb);
    else{
     need(x.status==='SCENE_REFERENCE_AVAILABLE'&&valid>0&&typeof stats.mean==='number'&&Number.isFinite(stats.mean)&&Math.abs(stats.mean)<=1&&x.ndvi===stats.mean&&x.valid_pixels===valid&&x.geometry_pixels===n&&x.rgb_validation==='PNG_RGBA_DECODED_ALPHA_MATCH'&&hex(x.rgb?.sha256)&&typeof x.rgb.file==='string'&&/^S2-RGB-\d+\.png$/.test(x.rgb.file));
     const png=read(join(dir,x.rgb.file),196608),p=assets.get(x.rgb.sha256);need(p?.path==='/process/v1'&&png.length===x.rgb.bytes&&sha256(png)===x.rgb.sha256&&png.equals(p.bytes));
     validateRgb(png,g.width,g.height,valid);rasterBytes+=png.length;need(rasterBytes<=196608);
     row={...row,ndvi:stats.mean,rgb_sha256:x.rgb.sha256,rgb_base64:png.toString('base64')};
    }
   }
   need(!result.rows.some(y=>y.scene_id.replace(/\.SAFE$/,'')===row.scene_id.replace(/\.SAFE$/,'')||y.sensing_time_utc.slice(0,10)===row.sensing_time_utc.slice(0,10)));result.rows.push(row);
  }
  result.receipt_sha256s.push(e.sha256);
 }
 need(result);result.rows.sort((a,b)=>a.sensing_time_utc.localeCompare(b.sensing_time_utc));return result;
}

// Read the existing #3863 private state and content-addressed originals. No cycle(),
// credentials, provider calls, storage writes or scheduler. Trusted composition must
// separately authorize this exact display and supply a read-only object client.
export async function readS2IncrementalFieldReferenceV1(prior:RetainedS2FieldReferenceV1,objects:{getObject:(key:string,allowedStatuses:readonly number[])=>Promise<{status:number;body:Buffer}>},displayValidUntil:string):Promise<RetainedS2FieldReferenceV1>{
 const algorithm='B08_MINUS_B04_OVER_SUM_SCL_4_5_6_POSITIVE_DENOMINATOR_NEAREST_V1';
 const key='mcft-s2-test-only-v1/'+digest(prior.scope)+'/'+prior.boundary_sha256+'/'+digest(algorithm);
 need(iso(displayValidUntil)&&Date.parse(displayValidUntil)>Date.now()&&hex(prior.boundary_sha256));
 const get=async(k:string,max:number)=>{const x=await objects.getObject(k,[200,404]);need(x.status===200&&Buffer.isBuffer(x.body)&&x.body.length>0&&x.body.length<=max);return x.body;};
 const raw=await get(key+'/state.json',1_000_000),s=JSON.parse(raw.toString('utf8'));
 const ref=(r:any,h:unknown)=>r&&hex(h)&&r.sha256===h&&hex(r.request_sha256)&&iso(r.retrieved_at)&&Date.parse(r.retrieved_at)<=Date.now();
 const statuses=['NOT_RUN','UPDATED','NO_NEW_SCENES','MORE_NEW_SCENES','RATE_LIMITED','SOURCE_OR_STORAGE_FAILURE'];
 need(s.schema==='S2_INCREMENTAL_TEST_ONLY_V1'&&digest(s.scope)===digest(prior.scope)&&s.boundary_sha256===prior.boundary_sha256&&s.boundary_version===prior.boundary_version&&s.algorithm===algorithm&&JSON.stringify(s.seed_receipts)===JSON.stringify(prior.receipt_sha256s)&&Array.isArray(s.rows)&&s.rows.length<=512&&count(s.next_due_ms)&&s.next_due_ms<=8640000000000000&&(s.last_checked_at===null||iso(s.last_checked_at)&&Date.parse(s.last_checked_at)<=Date.now())&&typeof s.last_status==='string'&&(statuses.includes(s.last_status)||/^S2_(?:INCREMENTAL_)?(?:OAUTH_HTTP_|HTTP_)\d{3}$/.test(s.last_status))&&(s.last_catalog===null||ref(s.last_catalog,s.last_catalog.sha256)));
 if(['UPDATED','NO_NEW_SCENES','MORE_NEW_SCENES'].includes(s.last_status))need(s.last_catalog&&s.last_checked_at===s.last_catalog.retrieved_at);
 const normalize=(x:string)=>x.replace(/\.SAFE$/,'');
 const seen=new Set(prior.rows.map(r=>normalize(r.scene_id)));
 for(const r of s.rows){
  need(scene(r.scene_id)&&iso(r.sensing_time_utc)&&Date.parse(r.sensing_time_utc)<=Date.now()&&!seen.has(normalize(r.scene_id))&&iso(r.available_at)&&Date.parse(r.available_at)<=Date.now()&&ref(r.originals?.catalog,r.catalog_sha256)&&ref(r.originals?.statistics,r.statistics_sha256)&&(r.rgb_sha256===null?r.originals.rgb===null:ref(r.originals.rgb,r.rgb_sha256)));
  need((r.status==='SCENE_REFERENCE_AVAILABLE'&&typeof r.ndvi==='number'&&Number.isFinite(r.ndvi)&&Math.abs(r.ndvi)<=1&&typeof r.valid_coverage==='number'&&r.valid_coverage>0&&r.valid_coverage<=1&&hex(r.rgb_sha256))||(r.status==='NO_VALID_PIXELS'&&r.ndvi===null&&r.valid_coverage===0&&r.rgb_sha256===null)||(r.status==='NO_SCENE_STATISTICS'&&r.ndvi===null&&r.valid_coverage===null&&r.rgb_sha256===null));
  seen.add(normalize(r.scene_id));
 }
 const cache=new Map<string,Buffer>();const original=async(h:string)=>{let b=cache.get(h);if(!b){need(hex(h));b=await get(key+'/raw/'+h,4_000_000);need(sha256(b)===h);cache.set(h,b);}return b;};
 if(s.last_catalog){const c=JSON.parse((await original(s.last_catalog.sha256)).toString('utf8'));need(c.type==='FeatureCollection'&&Array.isArray(c.features)&&c.features.length<=100);}
 const ordered=[...s.rows].sort((a,b)=>b.sensing_time_utc.localeCompare(a.sensing_time_utc)||a.scene_id.localeCompare(b.scene_id));
 // Preserve every seed map and a bounded recent history, including the latest
 // valid new scene even when a later run found only invalid observations.
 const recent=ordered.slice(0,6),lastValid=ordered.find(r=>r.status==='SCENE_REFERENCE_AVAILABLE');
 if(lastValid&&!recent.includes(lastValid))recent[recent.length-1]=lastValid;
 const rows=[...prior.rows];const g=prior.grid;let rasterBytes=rows.reduce((n,r)=>n+(r.rgb_base64?Buffer.from(r.rgb_base64,'base64').length:0),0);
 for(const r of recent){
  const cat=JSON.parse((await original(r.catalog_sha256)).toString('utf8'));need(cat.type==='FeatureCollection'&&Array.isArray(cat.features)&&cat.features.length<=100&&cat.features.filter((f:any)=>f.collection==='sentinel-2-l2a'&&f.id===r.scene_id&&Date.parse(f.properties?.datetime)===Date.parse(r.sensing_time_utc)).length===1);
  const st=JSON.parse((await original(r.statistics_sha256)).toString('utf8'));need(st.status==='OK'&&Array.isArray(st.data)&&st.data.length<=1);
  const entry=st.data[0];let row:RetainedS2RowV1={scene_id:r.scene_id,sensing_time_utc:r.sensing_time_utc,status:r.status,ndvi:null,valid_coverage:null,valid_pixels:null,geometry_pixels:null,statistics_sha256:r.statistics_sha256,rgb_sha256:null,rgb_base64:null};
  if(r.status==='NO_SCENE_STATISTICS')need(!entry||entry.status==='NO_DATA');
  else{
   need(entry&&(!entry.status||entry.status==='OK')&&Date.parse(entry.interval?.from)===Date.parse(r.sensing_time_utc.slice(0,10)+'T00:00:00.000Z')&&Date.parse(entry.interval?.to)===Date.parse(entry.interval?.from)+86400000);
   const stats=entry.outputs?.ndvi?.bands?.B0?.stats,n=st.geometryPixelCount;
   need(count(stats?.sampleCount)&&stats.sampleCount===g.width*g.height&&count(stats.noDataCount)&&stats.noDataCount<=stats.sampleCount&&count(n)&&n>0&&n<=stats.sampleCount);
   const valid=stats.sampleCount-stats.noDataCount;need(valid<=n&&r.valid_coverage===valid/n);
   row={...row,valid_pixels:valid,geometry_pixels:n,valid_coverage:valid/n};
   if(r.status==='NO_VALID_PIXELS')need(valid===0);
   else{need(valid>0&&r.ndvi===stats.mean);const png=await original(r.rgb_sha256);validateRgb(png,g.width,g.height,valid);rasterBytes+=png.length;need(rasterBytes<=393216);row={...row,ndvi:stats.mean,rgb_sha256:r.rgb_sha256,rgb_base64:png.toString('base64')};}
  }
  rows.push(row);
 }
 // Reject a concurrent state replacement; caller also rechecks manager scope/display.
 need((await get(key+'/state.json',1_000_000)).equals(raw)&&Date.parse(displayValidUntil)>Date.now());
 return {...prior,rows:rows.sort((a,b)=>a.sensing_time_utc.localeCompare(b.sensing_time_utc)||a.scene_id.localeCompare(b.scene_id)),sync:{last_status:s.last_status,last_checked_at:s.last_checked_at,next_due_at:new Date(s.next_due_ms).toISOString(),history_count:seen.size,incremental_count:s.rows.length,display_valid_until:displayValidUntil,schedule_verified:false}};
}

// Independent field with no historical seed receipts. The trusted composition
// must first authorize the exact current boundary and its private read-only
// prefix; an empty seed list is NOT a grant or a fabricated acquisition receipt.
// Reuse the existing incremental reader and its original-byte verification.
export async function readS2UnseededIncrementalFieldReferenceV1(boundary:S2FieldBoundaryV1,objects:Parameters<typeof readS2IncrementalFieldReferenceV1>[1],displayValidUntil:string){
 const b=structuredClone(boundary),scope={tenant_id:b.tenant_id,project_id:b.project_id,group_id:b.group_id,field_id:b.field_id};
 need(Object.values(scope).every(s=>typeof s==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(s))&&validManagerPolygonV1(b.geometry)&&/^\d+$/.test(b.updated_ts_ms)&&hex(b.boundary_sha256)&&digest({geometry:b.geometry,updated_ts_ms:b.updated_ts_ms})===b.boundary_sha256);
 const ring=(b.geometry as {coordinates:number[][][]}).coordinates[0],xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]);
 const bbox=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],mid=(bbox[1]+bbox[3])/2;
 const width=Math.max(1,Math.ceil((bbox[2]-bbox[0])*111320*Math.cos(mid*Math.PI/180)/10)),height=Math.max(1,Math.ceil((bbox[3]-bbox[1])*110574/10));
 need(Math.abs(mid)<80&&width<=512&&height<=512);
 const prior:RetainedS2FieldReferenceV1={scope,source:'CDSE_SENTINEL_2_L2A',boundary_sha256:b.boundary_sha256,boundary_version:b.updated_ts_ms,receipt_sha256s:[],grid:{bbox,crs:'EPSG:4326',width,height,nominal_resolution_m:10,resolution_basis:'APPROXIMATE_WGS84_GRID'},rows:[],test_only:true,field_measurement:false,scientific_qualification:'NOT_ESTABLISHED',action_authority:false};
 return readS2IncrementalFieldReferenceV1(prior,objects,displayValidUntil);
}
