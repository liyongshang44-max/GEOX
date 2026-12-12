import type {PoolClient} from "pg";
import type {ManagerAuthorityV1} from "../../auth/manager_authority_v1.js";
import {digest,sha256,parseSoilCsv} from "../field/soil_csv_p2_v1.js";
import {validManagerPolygonV1} from "../field/manager_polygon_v1.js";
import {readExactManagerProgramV1,readCurrentManagerProgramV1} from "./manager_field_program_v1.js";
import {readManagerDecisionTimeBasisV1,type ManagerBasisSourcesV1} from "../decision/manager_decision_time_basis_v1.js";
import {readPreseasonSoilWorkV1,SoilWorkHoldV1} from "./preseason_soil_work_store_v1.js";

const source="manager/field-program/soil-work-feedback/v1";
const id=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const hex=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const same=(a:unknown,b:unknown)=>digest(a)===digest(b);
const scopeKeys=["tenant_id","project_id","group_id","field_id"] as const;
type Intent={document_id:string;revision:number;candidate_sha256:string;successor_program_fact_id:string;successor_basis_fact_id:string;decision:"REVISE"|"MAINTAIN";reason:string};
type Grants={program:ManagerAuthorityV1;basis:ManagerAuthorityV1;soil:ManagerAuthorityV1;check:()=>void};
function need(ok:unknown,code:string,status:400|404|409=409):asserts ok{if(!ok)throw new SoilWorkHoldV1(status,code);}
function parse(raw:unknown):Intent{
 need(raw&&typeof raw==="object"&&!Array.isArray(raw),"WORK_FEEDBACK_INVALID",400);
 const x=raw as Record<string,unknown>;
 need(Object.keys(x).length===7&&id(x.document_id)&&typeof x.revision==="number"&&Number.isSafeInteger(x.revision)&&x.revision>0&&hex(x.candidate_sha256)&&id(x.successor_program_fact_id)&&id(x.successor_basis_fact_id)&&(x.decision==="REVISE"||x.decision==="MAINTAIN")&&typeof x.reason==="string"&&x.reason.length>0&&x.reason.length<=1000&&x.reason===x.reason.trim()&&!/[\x00-\x1f\x7f]/.test(x.reason),"WORK_FEEDBACK_INVALID",400);
 return {document_id:x.document_id,revision:x.revision,candidate_sha256:x.candidate_sha256,successor_program_fact_id:x.successor_program_fact_id,successor_basis_fact_id:x.successor_basis_fact_id,decision:x.decision,reason:x.reason};
}
function scoped(a:ManagerAuthorityV1){
 need(a.field_id&&scopeKeys.every(k=>id(a[k]))&&id(a.actor_id),"NOT_FOUND",404);
 return {tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,actor_id:a.actor_id};
}
const instant=(v:unknown)=>v instanceof Date?v.getTime():typeof v==="string"?Date.parse(v):NaN;
const reportWhere="tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4";
async function report(c:PoolClient,g:Grants,i:Intent,requireCurrent:boolean){
 const s=scopeKeys.map(k=>g.soil[k]);
 const r=(await c.query("SELECT document_id,revision,original_sha256,candidate_sha256,boundary_sha256,upload_fact_id,uploaded_at,original_bytes,candidates FROM geox_manager_v1.field_soil_document_revision_p2_v1 WHERE "+reportWhere+" AND document_id=$5 AND revision=$6 LIMIT 2",[...s,i.document_id,i.revision])).rows;
 need(r.length===1,"WORK_REPORT_NOT_FOUND",404);
 const d=r[0];
 const q=(await c.query("SELECT candidate_sha256,confirmation_fact_id,confirmed_at FROM geox_manager_v1.field_soil_document_confirmation_p2_v1 WHERE "+reportWhere+" AND document_id=$5 AND revision=$6 LIMIT 2",[...s,i.document_id,i.revision])).rows;
 need(q.length===1&&q[0].candidate_sha256===d.candidate_sha256&&id(q[0].confirmation_fact_id),"WORK_REPORT_NOT_CONFIRMED");
 const confirmed=q[0];
 need(d.candidate_sha256===i.candidate_sha256&&hex(d.original_sha256)&&hex(d.boundary_sha256)&&id(d.upload_fact_id)&&Buffer.isBuffer(d.original_bytes)&&sha256(d.original_bytes)===d.original_sha256&&digest(d.candidates)===d.candidate_sha256,"WORK_REPORT_INTEGRITY");
 need(Number.isFinite(instant(d.uploaded_at))&&Number.isFinite(instant(confirmed.confirmed_at))&&instant(confirmed.confirmed_at)>=instant(d.uploaded_at),"WORK_REPORT_TIME_INVALID");
 if(requireCurrent){
  const latest=(await c.query("SELECT revision FROM geox_manager_v1.field_soil_document_revision_p2_v1 WHERE "+reportWhere+" AND document_id=$5 ORDER BY revision DESC LIMIT 1",[...s,i.document_id])).rows[0];
  const b=(await c.query("SELECT polygon_geojson_json,updated_ts_ms FROM public.field_polygon_v1 WHERE tenant_id=$1 AND field_id=$2 FOR SHARE",[s[0],s[3]])).rows[0];
  need(latest?.revision===i.revision&&b&&validManagerPolygonV1(b.polygon_geojson_json)&&/^\d+$/.test(String(b.updated_ts_ms))&&digest({geometry:b.polygon_geojson_json,updated_ts_ms:String(b.updated_ts_ms)})===d.boundary_sha256,"WORK_REPORT_BASIS_CHANGED");
  try{need(digest(parseSoilCsv(d.original_bytes,b.polygon_geojson_json,new Date().toISOString().slice(0,10)))===d.candidate_sha256,"WORK_REPORT_INTEGRITY");}catch{throw new SoilWorkHoldV1(409,"WORK_REPORT_INTEGRITY");}
 }
 return {document_id:i.document_id,revision:i.revision,original_sha256:d.original_sha256,candidate_sha256:d.candidate_sha256,boundary_sha256:d.boundary_sha256,upload_fact_id:d.upload_fact_id,confirmation_fact_id:confirmed.confirmation_fact_id,uploaded_at:new Date(d.uploaded_at).toISOString(),confirmed_at:new Date(confirmed.confirmed_at).toISOString(),authority_ceiling:"MANAGER_CONFIRMED_REPORT_ASSERTION_ONLY" as const};
}
const decisionFields=(p:Awaited<ReturnType<typeof readExactManagerProgramV1>>["payload"])=>({goal_profile:p.goal_profile,targets:p.targets??null,constraints:p.constraints,budget:p.budget??null});
// This is a management feedback link, not proof of sampling execution or native science.
// The manager first saves a new Program revision and captures its ordinary basis using existing endpoints.
export async function recordPreseasonSoilFeedbackV1(c:PoolClient,g:Grants,program:string,workId:string,raw:unknown,config?:ManagerBasisSourcesV1,write=true){
 const a=scoped(g.program);g.check();
 const args=scopeKeys.map(k=>a[k]);
 if(write)need((await c.query("SELECT field_id FROM public.field_index_v1 WHERE "+reportWhere+" FOR UPDATE",args)).rowCount===1,"NOT_FOUND",404);
 const works=await readPreseasonSoilWorkV1(c,a,program,{exact:(p,f)=>readExactManagerProgramV1(c,g.program,p,f),current:p=>readCurrentManagerProgramV1(c,g.program,p),basis:f=>readManagerDecisionTimeBasisV1(c,g.basis,f,config),check:g.check});
 const work=works.find(w=>w.fact_id===workId);need(work,"NOT_FOUND",404);
 const key="fop_feedback_"+digest([...args,a.actor_id,program,workId]);
 const found=(await c.query("SELECT occurred_at,record_json FROM public.facts WHERE fact_id=$1 AND source=$2 AND record_json->>'type'='field_program_note_v1' AND record_json#>>'{payload,tenant_id}'=$3 AND record_json#>>'{payload,project_id}'=$4 AND record_json#>>'{payload,group_id}'=$5 AND record_json#>>'{payload,field_id}'=$6 AND record_json#>>'{payload,program_id}'=$7 AND record_json#>>'{payload,author_id}'=$8 LIMIT 2",[key,source,...args,program,a.actor_id])).rows;
 need(found.length<=1,"WORK_FEEDBACK_AMBIGUOUS");
 if(!write&&!found.length)return null;
 const saved=found[0]?.record_json?.payload;
 const i=parse(write?raw:saved?.feedback_intent);
 if(saved)need(same(saved.feedback_intent,i),"WORK_FEEDBACK_CONFLICT");
 const r=await report(c,g,i,!saved);
 const old=await readExactManagerProgramV1(c,g.program,program,work.draft.program_fact_id);
 const next=await readExactManagerProgramV1(c,g.program,program,i.successor_program_fact_id);
 const b=await readManagerDecisionTimeBasisV1(c,g.basis,i.successor_basis_fact_id,config);
 need(next.source==="manager/field-program/v1"&&next.payload.status==="DRAFT"&&next.payload.season_id===old.payload.season_id&&next.payload.crop_code===old.payload.crop_code&&next.payload.revision?.previous_fact_id===old.fact_id&&next.payload.revision?.edited_by===a.actor_id,"WORK_FEEDBACK_REVISION_MISMATCH");
 need(b.fact_id!==work.draft.basis_fact_id&&b.basis.program_id===program&&b.basis.program_fact_id===next.fact_id&&b.snapshot.scope.season_id===next.payload.season_id&&b.basis.status==="PARTIAL"&&b.basis.action_authority===false,"WORK_FEEDBACK_BASIS_MISMATCH");
 need(instant(r.uploaded_at)>instant(work.created_at)&&instant(next.occurred_at)>=instant(r.confirmed_at)&&instant(b.basis.decision_time)>=instant(next.occurred_at),"WORK_FEEDBACK_NEW_REPORT_CHRONOLOGY");
 need((same(decisionFields(old.payload),decisionFields(next.payload))?"MAINTAIN":"REVISE")===i.decision,"WORK_FEEDBACK_DECISION_MISMATCH");
 const result={work_id:workId,program_id:program,baseline_program_fact_id:old.fact_id,baseline_basis_fact_id:work.draft.basis_fact_id,successor_program_fact_id:next.fact_id,successor_basis_fact_id:b.fact_id,report:r,decision:i.decision,reason:i.reason,status:"MANAGER_FEEDBACK_RECORDED",sampling_execution:"NOT_ESTABLISHED",report_link_semantics:"MANAGER_LINKED_REPORT_NOT_SAMPLING_ACCEPTANCE",scientific_consumption:"NOT_ESTABLISHED",action_authority:false,test_only:true,production_eligible:false};
 if(saved){
  need(saved.note_id===key&&saved.season_id===old.payload.season_id&&saved.note===i.reason&&Number.isSafeInteger(saved.created_ts)&&instant(found[0].occurred_at)===saved.created_ts&&same(saved.feedback,result),"WORK_FEEDBACK_STORED_INTEGRITY");
  g.check();return {fact_id:key,feedback:result,idempotent_replay:true};
 }
 need((await readCurrentManagerProgramV1(c,g.program,program)).fact_id===next.fact_id,"WORK_FEEDBACK_SUCCESSOR_STALE");
 const now=new Date((await c.query("SELECT clock_timestamp() AS now")).rows[0].now);
 need(now.getTime()>=instant(b.basis.decision_time),"WORK_FEEDBACK_CLOCK_INVALID");
 const record={type:"field_program_note_v1",payload:{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,program_id:program,season_id:old.payload.season_id,note_id:key,title:"Soil report management feedback",note:i.reason,tags:["preseason_soil_feedback"],author_id:a.actor_id,created_ts:now.getTime(),updated_ts:null,feedback_intent:i,feedback:result}};
 g.check();
 const inserted=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",[key,now.toISOString(),source,JSON.stringify(record)]);
 need(inserted.rowCount===1,"WORK_FEEDBACK_CONFLICT");g.check();return {fact_id:key,feedback:result,idempotent_replay:false};
}
