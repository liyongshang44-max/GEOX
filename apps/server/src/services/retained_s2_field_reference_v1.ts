// Existing MCFT retained Owner TEST_ONLY acquisition receipts only. No provider call,
// credential, write, invented observation or source/display grant. The local composition
// pins original receipt bytes and separately selects the authorized display scope.
import {readFileSync,statSync} from 'node:fs';
import {dirname,isAbsolute,join} from 'node:path';
import {sha256} from '../domain/field/soil_csv_p2_v1.js';
import {validateRgb} from './cdse_s2_field_reference_v1.js';
type Scope={tenant_id:string;project_id:string;group_id:string;field_id:string};
export type RetainedS2RowV1={scene_id:string;sensing_time_utc:string;status:'SCENE_REFERENCE_AVAILABLE'|'NO_VALID_PIXELS'|'NO_SCENE_STATISTICS';ndvi:number|null;valid_coverage:number|null;valid_pixels:number|null;geometry_pixels:number|null;statistics_sha256:string;rgb_sha256:string|null;rgb_base64:string|null};
export type RetainedS2FieldReferenceV1={scope:Scope;source:'CDSE_SENTINEL_2_L2A';boundary_sha256:string;boundary_version:string;receipt_sha256s:string[];grid:{bbox:number[];crs:'EPSG:4326';width:number;height:number;nominal_resolution_m:10;resolution_basis:'APPROXIMATE_WGS84_GRID'};rows:RetainedS2RowV1[];test_only:true;field_measurement:false;scientific_qualification:'NOT_ESTABLISHED';action_authority:false};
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
