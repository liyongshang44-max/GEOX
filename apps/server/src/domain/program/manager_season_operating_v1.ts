// Manager-declared operating facts on the existing plan. No stock or execution writes.
import type {PoolClient} from "pg";
import {z} from "zod";
import type {ManagerAuthorityV1} from "../../auth/manager_authority_v1.js";
import {digest} from "../field/soil_csv_p2_v1.js";
import {operatingDate,recordedOperations,summarizeOperatingYearsV1} from "./manager_operating_summary_v1.js";
import {ProgramHoldV1,readCurrentManagerProgramV1} from "./manager_field_program_v1.js";

const source="manager/season-operating/v1",type="manager_season_operating_v1";
const id=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const intent=z.object({request_id:id,expected_fact_id:id.nullable(),records:recordedOperations.refine(x=>x.lines.every(l=>l.kind!=="SALE"))}).strict();
const values=(a:ManagerAuthorityV1)=>[a.tenant_id,a.project_id,a.group_id,a.field_id];
function need(ok:unknown,code:string,status:400|404|409=409):asserts ok{if(!ok)throw new ProgramHoldV1(status,code);}
const fid=(a:ManagerAuthorityV1,program:string,r:string)=>"fop_season_operating_"+digest([...values(a),program,r]);
async function scope(c:PoolClient,a:ManagerAuthorityV1,program:string,write:boolean){
 if(write){
  const field=await c.query("SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE",values(a));
  need(field.rows.length===1,"NOT_FOUND",404);
 }
 const fact=await readCurrentManagerProgramV1(c,a,program),season=fact.payload.season_id;
 const s=await c.query("SELECT crop,start_date::text,end_date::text,status FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3"+(write?" FOR SHARE":""),[a.tenant_id,a.field_id,season]);
 const bound=s.rows[0];
 need(s.rows.length===1&&bound.crop===fact.payload.crop_code&&operatingDate.safeParse(bound.start_date).success&&operatingDate.safeParse(bound.end_date).success&&bound.start_date<=bound.end_date,"OPERATING_SEASON_SCOPE_MISMATCH");
 return {fact,season,bound:bound as {start_date:string;end_date:string;status:string}};
}
async function history(c:PoolClient,a:ManagerAuthorityV1,program:string,season:string){
 const q=await c.query("SELECT fact_id,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND record_json#>>'{payload,tenant_id}'=$3 AND record_json#>>'{payload,project_id}'=$4 AND record_json#>>'{payload,group_id}'=$5 AND record_json#>>'{payload,field_id}'=$6 AND record_json#>>'{payload,program_id}'=$7 AND record_json#>>'{payload,season_id}'=$8 ORDER BY occurred_at,fact_id LIMIT 101",[source,type,...values(a),program,season]);
 need(q.rows.length<=100,"OPERATING_HISTORY_LIMIT");
 let prior:string|null=null,previousTime="";
 return q.rows.map(row=>{
  const p=row.record_json?.payload,x=intent.safeParse(p?.intent);
  need(x.success&&x.data.records.program_id===program&&x.data.expected_fact_id===prior&&id.safeParse(p?.actor_id).success&&typeof p.recorded_at==="string"&&p.recorded_at>previousTime&&p.intent_sha256===digest(x.data)&&row.fact_id===fid(a,program,x.data.request_id)&&p.test_only===true&&p.action_authority===false&&p.production_eligible===false,"OPERATING_HISTORY_INTEGRITY");
  prior=String(row.fact_id);previousTime=p.recorded_at;
  return {fact_id:prior,previous_fact_id:x.data.expected_fact_id,actor_id:p.actor_id as string,recorded_at:p.recorded_at as string,intent:x.data};
 });
}
export async function readSeasonOperatingV1(c:PoolClient,a:ManagerAuthorityV1,program:string){
 const {fact,season,bound}=await scope(c,a,program,false),versions=await history(c,a,program,season),v=versions.at(-1);
 return {field_id:a.field_id,season_id:season,season_status:bound.status,program_id:program,program_fact_id:fact.fact_id,
  current:v?{fact_id:v.fact_id,records:v.intent.records}:null,
  versions:versions.map(x=>({fact_id:x.fact_id,previous_fact_id:x.previous_fact_id,recorded_at:x.recorded_at,request_id:x.intent.request_id,records:x.intent.records})),
  years:v?summarizeOperatingYearsV1(v.intent.records,null):[],semantics:"MANAGER_DECLARED_OPERATING_LINES_ONLY" as const};
}
export async function saveSeasonOperatingV1(c:PoolClient,a:ManagerAuthorityV1,program:string,raw:unknown,check:()=>void){
 const x=intent.parse(raw);
 need(x.records.program_id===program,"OPERATING_PLAN_SCOPE_MISMATCH",400);
 const {fact,season,bound}=await scope(c,a,program,true),h=await history(c,a,program,season),f=fid(a,program,x.request_id);
 const old=h.find(v=>v.fact_id===f);
 if(old){need(old.actor_id===a.actor_id&&digest(old.intent)===digest(x),"OPERATING_REQUEST_CONFLICT");check();return {fact_id:f,idempotent_replay:true};}
 need((bound.status==="ACTIVE"||bound.status==="PLANNED")&&x.records.program_fact_id===fact.fact_id,"OPERATING_CURRENT_OPEN_PLAN_REQUIRED");
 const prev=h.at(-1);need(h.length<100&&x.expected_fact_id===(prev?.fact_id??null),"OPERATING_REVISION_CONFLICT");
 const now=new Date((await c.query("SELECT clock_timestamp() AS now")).rows[0].now).toISOString();
 need(!prev||now>prev.recorded_at,"OPERATING_CLOCK_NOT_ADVANCING");
 need(x.records.lines.every(l=>l.occurred_on>=bound.start_date&&l.occurred_on<=bound.end_date&&l.occurred_on<=now.slice(0,10)),"OPERATING_LINE_DATE_INVALID",400);
 const payload={tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,season_id:season,program_id:program,actor_id:a.actor_id,grant_source_ref:a.grant_source_ref,recorded_at:now,intent:x,intent_sha256:digest(x),test_only:true,action_authority:false,production_eligible:false};
 check();
 const r=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",[f,now,source,JSON.stringify({type,payload})]);
 need(r.rowCount===1,"OPERATING_REQUEST_CONFLICT");check();return {fact_id:f,idempotent_replay:false};
}
