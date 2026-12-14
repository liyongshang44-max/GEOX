// Bounded local retained-response preview. Not live authentication, a canonical
// binding, an authorized display grant, or a native source-fact writer.
import {createHash} from 'node:crypto';
import {validManagerPolygonV1,managerBoundaryDerivedAreaM2V1} from '../../../domain/field/manager_polygon_v1.js';
type Originals={receipt:Buffer;field:Buffer;boundaries:Buffer;fieldOperations:Buffer};
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
function need(ok:unknown,code:string):asserts ok{if(!ok)throw Error(code);}
const parse=(b:Buffer)=>{need(Buffer.isBuffer(b)&&b.length>0&&b.length<=1024*1024,'DEERE_PREVIEW_SIZE');return JSON.parse(b.toString('utf8').replace(/^\uFEFF/,''));};
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);
const timestamp=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const links=(o:any,rel:string,uri:string)=>Array.isArray(o?.links)&&o.links.filter((x:any)=>x?.rel===rel).length===1&&o.links.some((x:any)=>x.rel===rel&&x.uri===uri);
const area=(m:any)=>{need(m?.unit==='ha'&&typeof m.valueAsDouble==='number'&&Number.isFinite(m.valueAsDouble)&&m.valueAsDouble>=0,'DEERE_PREVIEW_AREA');return m.valueAsDouble as number;};
export function previewDeereOnlineFieldV1(o:Originals){
 const r=parse(o.receipt);
 need(r.schema==='geox.asset.deere.online-read.v1'&&r.environment==='SANDBOX_ENDPOINT'&&r.result==='ONLINE_FIELD_READ_PASS'&&r.error_code===null&&r.test_only===true&&r.production_hold===true&&r.originals_retained===true&&r.geox_db_written===false&&r.canonical_field_binding===null,'DEERE_PREVIEW_RECEIPT');
 need(typeof r.org_id==='string'&&/^\d{1,20}$/.test(r.org_id)&&uuid(r.field_id)&&timestamp(r.started_utc)&&timestamp(r.finished_utc)&&Date.parse(r.started_utc)<=Date.parse(r.finished_utc),'DEERE_PREVIEW_SCOPE');
 const root='/organizations/'+r.org_id+'/fields/'+r.field_id,host='https://sandboxapi.deere.com/platform',uri=host+root,org=host+'/organizations/'+r.org_id;
 need(Array.isArray(r.requests)&&r.requests.length===4,'DEERE_PREVIEW_REQUESTS');
 const entries=[['organizations','/organizations',null],['field',root,'field.json'],['boundaries',root+'/boundaries','boundaries.json'],['fieldOperations',root+'/fieldOperations','fieldOperations.json']] as const;
 let previous=Date.parse(r.started_utc);
 for(const [name,path,file] of entries){
  const matches=r.requests.filter((x:any)=>x?.name===name);need(matches.length===1,'DEERE_PREVIEW_REQUEST_ID');
  const x=matches[0];need(x.method==='GET'&&x.path===path&&x.http_status===200&&x.original_file===file&&timestamp(x.started_utc)&&timestamp(x.received_utc)&&Date.parse(x.started_utc)>=previous&&Date.parse(x.received_utc)>=Date.parse(x.started_utc)&&Date.parse(x.received_utc)<=Date.parse(r.finished_utc)&&typeof x.response_sha256==='string'&&/^[a-f0-9]{64}$/.test(x.response_sha256)&&Number.isSafeInteger(x.bytes)&&x.bytes>0,'DEERE_PREVIEW_REQUEST');
  previous=Date.parse(x.received_utc);
  if(name!=='organizations'){const bytes=o[name];need(Buffer.isBuffer(bytes)&&bytes.length===x.bytes&&sha(bytes)===x.response_sha256,'DEERE_PREVIEW_HASH');}
 }
 const f=parse(o.field),b=parse(o.boundaries),ops=parse(o.fieldOperations);
 need(f['@type']==='Field'&&f.id===r.field_id&&typeof f.name==='string'&&f.name.trim().length>0&&f.name.length<=300&&f.archived===false&&timestamp(f.lastModifiedTime)&&links(f,'self',uri)&&links(f,'owningOrganization',org)&&links(f,'boundaries',uri+'/boundaries')&&links(f,'fieldOperation',uri+'/fieldOperations'),'DEERE_PREVIEW_FIELD_IDENTITY');
 need(links(b,'self',uri+'/boundaries')&&b.total===1&&Array.isArray(b.values)&&b.values.length===1&&!b.links.some((x:any)=>x.rel==='next')&&r.boundary_page_count===1,'DEERE_PREVIEW_BOUNDARY_UNSUPPORTED');
 const v=b.values[0];need(v['@type']==='Boundary'&&uuid(v.id)&&v.active===true&&v.archived===false&&links(v,'field',uri)&&links(v,'owningOrganization',org)&&links(v,'self',uri+'/boundaries/'+v.id)&&links(f,'activeBoundary',uri+'/boundaries/'+v.id)&&timestamp(v.createdTime)&&timestamp(v.modifiedTime)&&Date.parse(v.createdTime)<=Date.parse(v.modifiedTime)&&typeof v.sourceType==='string'&&typeof v.irrigated==='boolean','DEERE_PREVIEW_BOUNDARY_IDENTITY');
 need(Array.isArray(v.multipolygons)&&v.multipolygons.length===1&&Array.isArray(v.multipolygons[0].rings)&&v.multipolygons[0].rings.length===1,'DEERE_PREVIEW_GEOMETRY_UNSUPPORTED');
 const ring=v.multipolygons[0].rings[0];need(ring.type==='exterior'&&Array.isArray(ring.points)&&ring.points.length>=4&&ring.points.length<=501,'DEERE_PREVIEW_GEOMETRY_UNSUPPORTED');
 const geometry={type:'Polygon' as const,coordinates:[ring.points.map((p:any)=>[p.lon,p.lat])]};
 need(validManagerPolygonV1(geometry),'DEERE_PREVIEW_GEOMETRY_INVALID');
 const derived=managerBoundaryDerivedAreaM2V1(geometry);need(derived!==null,'DEERE_PREVIEW_GEOMETRY_INVALID');
 const reported=area(v.area),workable=area(v.workableArea);need(workable<=reported,'DEERE_PREVIEW_AREA_INCONSISTENT');
 need(links(ops,'self',uri+'/fieldOperations')&&Number.isSafeInteger(ops.total)&&ops.total===0&&Array.isArray(ops.values)&&ops.values.length===0&&!ops.links.some((x:any)=>x.rel==='next')&&r.operations_page_count===0&&r.operations_reported_total===0&&r.operations_next_page_present===false,'DEERE_PREVIEW_OPERATIONS_UNSUPPORTED');
 return {provider:'JOHN_DEERE_OPERATIONS_CENTER',environment:r.environment,source:'OWNER_RETAINED_ONLINE_GET_RECEIPT',last_read_utc:r.finished_utc,receipt_sha256:sha(o.receipt),original_hashes:{field:sha(o.field),boundaries:sha(o.boundaries),fieldOperations:sha(o.fieldOperations)},external_identity:{organization_id:r.org_id,field_id:f.id,field_name:f.name,boundary_id:v.id},boundary:{geometry,source_type:v.sourceType,source_modified_at:v.modifiedTime,reported_area_ha:reported,reported_workable_area_ha:workable,derived_area_ha:derived/10000,reported_irrigated:v.irrigated,semantics:'PROVIDER_REPORTED_NOT_MANAGER_CONFIRMED'},operations:{returned_total:0,semantics:'CURRENT_QUERY_ONLY'},canonical_field_binding:null,source_fact_id:null,current_connection_health:'UNKNOWN',action_authority:false,scientific_qualification:'NOT_ESTABLISHED',test_only:true,production_hold:true};
}
