import type {PoolClient} from "pg";
import type {ManagerAuthorityV1} from "../../auth/manager_authority_v1.js";
import {digest,sha256,parseSoilCsv} from "./soil_csv_p2_v1.js";
import {validManagerPolygonV1} from "./manager_polygon_v1.js";
import {SoilWorkHoldV1} from "../program/preseason_soil_work_store_v1.js";
import {z} from "zod";
const id=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const hex=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const scopeKeys=["tenant_id","project_id","group_id","field_id"] as const;
const reportWhere="tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4";
const instant=(v:unknown)=>v instanceof Date?v.getTime():typeof v==="string"?Date.parse(v):NaN;
function need(ok:unknown,code:string,status:400|404|409=409):asserts ok{if(!ok)throw new SoilWorkHoldV1(status,code);}
export const managerSoilReportSelectionV1=z.object({document_id:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/),revision:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),candidate_sha256:z.string().regex(/^[a-f0-9]{64}$/)}).strict();
export type ManagerSoilReportSelectionV1=z.infer<typeof managerSoilReportSelectionV1>;
// Internal exact row loader shared with Asset Line; never return its raw bytes/candidates from a route.
export async function loadManagerConfirmedSoilReportV1(c:PoolClient,a:ManagerAuthorityV1,i:ManagerSoilReportSelectionV1,requireCurrent:boolean,lockBoundary=true){
 need(a.action==="READ_SOIL_DOCUMENT"&&scopeKeys.every(k=>id(a[k])),"WORK_REPORT_AUTHORITY_REQUIRED",404);
 const s=scopeKeys.map(k=>a[k]);
 const r=(await c.query("SELECT document_id,revision,original_sha256,candidate_sha256,boundary_sha256,upload_fact_id,uploaded_at,original_bytes,candidates FROM geox_manager_v1.field_soil_document_revision_p2_v1 WHERE "+reportWhere+" AND document_id=$5 AND revision=$6 LIMIT 2",[...s,i.document_id,i.revision])).rows;
 need(r.length===1,"WORK_REPORT_NOT_FOUND",404);
 const d=r[0];
 const q=(await c.query("SELECT candidate_sha256,confirmation_fact_id,confirmed_at FROM geox_manager_v1.field_soil_document_confirmation_p2_v1 WHERE "+reportWhere+" AND document_id=$5 AND revision=$6 LIMIT 2",[...s,i.document_id,i.revision])).rows;
 need(q.length===1&&q[0].candidate_sha256===d.candidate_sha256&&id(q[0].confirmation_fact_id),"WORK_REPORT_NOT_CONFIRMED");
 const confirmed=q[0];
 need(d.candidate_sha256===i.candidate_sha256&&hex(d.original_sha256)&&hex(d.boundary_sha256)&&id(d.upload_fact_id)&&Buffer.isBuffer(d.original_bytes)&&sha256(d.original_bytes)===d.original_sha256&&Array.isArray(d.candidates)&&d.candidates.length>0&&d.candidates.length<=100&&digest(d.candidates)===d.candidate_sha256,"WORK_REPORT_INTEGRITY");
 need(Number.isFinite(instant(d.uploaded_at))&&Number.isFinite(instant(confirmed.confirmed_at))&&instant(confirmed.confirmed_at)>=instant(d.uploaded_at),"WORK_REPORT_TIME_INVALID");
 if(requireCurrent){
  const latest=(await c.query("SELECT revision FROM geox_manager_v1.field_soil_document_revision_p2_v1 WHERE "+reportWhere+" AND document_id=$5 ORDER BY revision DESC LIMIT 1",[...s,i.document_id])).rows[0];
  const b=(await c.query("SELECT polygon_geojson_json,updated_ts_ms FROM public.field_polygon_v1 WHERE tenant_id=$1 AND field_id=$2"+(lockBoundary?" FOR SHARE":""),[s[0],s[3]])).rows[0];
  need(latest?.revision===i.revision&&b&&validManagerPolygonV1(b.polygon_geojson_json)&&/^\d+$/.test(String(b.updated_ts_ms))&&digest({geometry:b.polygon_geojson_json,updated_ts_ms:String(b.updated_ts_ms)})===d.boundary_sha256,"WORK_REPORT_BASIS_CHANGED");
  try{need(digest(parseSoilCsv(d.original_bytes,b.polygon_geojson_json,new Date().toISOString().slice(0,10)))===d.candidate_sha256,"WORK_REPORT_INTEGRITY");}catch{throw new SoilWorkHoldV1(409,"WORK_REPORT_INTEGRITY");}
 }
 const metadata={document_id:i.document_id,revision:i.revision,original_sha256:String(d.original_sha256),candidate_sha256:String(d.candidate_sha256),boundary_sha256:String(d.boundary_sha256),upload_fact_id:String(d.upload_fact_id),confirmation_fact_id:confirmed.confirmation_fact_id as string,uploaded_at:new Date(d.uploaded_at).toISOString(),confirmed_at:new Date(confirmed.confirmed_at).toISOString(),authority_ceiling:"MANAGER_CONFIRMED_REPORT_ASSERTION_ONLY" as const};
 return {metadata,original_bytes:d.original_bytes as Buffer,candidates:d.candidates as ReturnType<typeof parseSoilCsv>};
}
// Basis/feedback readers expose only exact metadata, not original bytes or measurement rows.
export async function readManagerConfirmedSoilReportV1(c:PoolClient,a:ManagerAuthorityV1,i:ManagerSoilReportSelectionV1,requireCurrent:boolean){
 return (await loadManagerConfirmedSoilReportV1(c,a,i,requireCurrent)).metadata;
}
// Resolve current confirmations under the existing independent report read
// grant. Full original validation remains in the exact report loader.
export async function findCurrentManagerSoilReportSelectionsV1(c:PoolClient,a:ManagerAuthorityV1){
 need(a.action==="READ_SOIL_DOCUMENT"&&scopeKeys.every(k=>id(a[k])),"WORK_REPORT_AUTHORITY_REQUIRED",404);
 const s=scopeKeys.map(k=>a[k]);
 const b=(await c.query("SELECT p.polygon_geojson_json,p.updated_ts_ms FROM public.field_index_v1 f JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4",s)).rows;
 if(b.length!==1||!validManagerPolygonV1(b[0].polygon_geojson_json)||!/^\d+$/.test(String(b[0].updated_ts_ms)))return [];
 const boundary=digest({geometry:b[0].polygon_geojson_json,updated_ts_ms:String(b[0].updated_ts_ms)});
 const q=await c.query("SELECT r.document_id,r.revision,r.candidate_sha256 FROM geox_manager_v1.field_soil_document_revision_p2_v1 r JOIN geox_manager_v1.field_soil_document_confirmation_p2_v1 x USING(tenant_id,project_id,group_id,field_id,document_id,revision) WHERE r.tenant_id=$1 AND r.project_id=$2 AND r.group_id=$3 AND r.field_id=$4 AND r.boundary_sha256=$5 AND r.candidate_sha256=x.candidate_sha256 AND NOT EXISTS (SELECT 1 FROM geox_manager_v1.field_soil_document_revision_p2_v1 n WHERE n.tenant_id=r.tenant_id AND n.project_id=r.project_id AND n.group_id=r.group_id AND n.field_id=r.field_id AND n.document_id=r.document_id AND n.revision>r.revision) ORDER BY r.document_id LIMIT 101",[...s,boundary]);
 need(q.rows.length<=100,"WORK_REPORT_SELECTION_LIMIT");
 return q.rows.map(x=>managerSoilReportSelectionV1.parse({document_id:x.document_id,revision:x.revision,candidate_sha256:x.candidate_sha256}));
}
export type ManagerConfirmedSoilReportV1=Awaited<ReturnType<typeof readManagerConfirmedSoilReportV1>>;
export type ManagerConfirmedSoilReportRowV1=Awaited<ReturnType<typeof loadManagerConfirmedSoilReportV1>>;
export type ManagerSoilReportLoaderV1=(selection:ManagerSoilReportSelectionV1,requireCurrent:boolean)=>Promise<ManagerConfirmedSoilReportRowV1>;
export type ManagerSoilReportReaderV1=((selection:ManagerSoilReportSelectionV1,requireCurrent:boolean)=>Promise<ManagerConfirmedSoilReportV1>) & {load?:ManagerSoilReportLoaderV1;assertCurrent?:()=>void};
// Raw data remains internal to the independently authorized report reader.
export function managerSoilReportReaderV1(load:ManagerSoilReportLoaderV1,assertCurrent?:()=>void):ManagerSoilReportReaderV1{
 return Object.assign(async(selection:ManagerSoilReportSelectionV1,current:boolean)=>(await load(selection,current)).metadata,{load,assertCurrent});
}
