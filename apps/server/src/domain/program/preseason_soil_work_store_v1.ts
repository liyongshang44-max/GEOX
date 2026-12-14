import {isDeepStrictEqual} from "node:util";
import {preparePreseasonSoilWorkDraftV1,parseDeclaredSoilWorkDetailsV1,type DeclaredSoilWorkDetailsV1} from "./preseason_soil_work_draft_v1.js";

type Input=Parameters<typeof preparePreseasonSoilWorkDraftV1>[0];
type Draft=ReturnType<typeof preparePreseasonSoilWorkDraftV1>;
type Saved=Omit<Draft,"persisted"> & {persisted:true};
type Intent={request_id:string;expected_program_fact_id:string;basis_fact_id:string;reason:string;responsible_party:string|null}&DeclaredSoilWorkDetailsV1;
type Db={query:(sql:string,args?:any[])=>Promise<{rows:any[];rowCount:number|null}>};
type Ports={exact:(program:string,fact:string)=>Promise<Input["currentProgram"]>;current:(program:string)=>Promise<Input["currentProgram"]>;basis:(fact:string)=>Promise<Input["basis"]>;assertCurrentCandidate?:(draft:Saved)=>Promise<void>;check:()=>void};
const source="manager/field-program/soil-work/v1";
const id=(x:unknown):x is string=>typeof x==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const scopeKeys=["tenant_id","project_id","group_id","field_id"] as const;
export class SoilWorkHoldV1 extends Error {constructor(readonly status:400|404|409,code:string){super(code);}}
function fail(status:400|404|409,code:string):never{throw new SoilWorkHoldV1(status,code);}
function parse(raw:unknown):Intent{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return fail(400,"WORK_INTENT_INVALID");
 const x=raw as Record<string,unknown>;
 const label=(v:unknown,n:number):v is string=>typeof v==="string"&&v.length>0&&v.length<=n&&v===v.trim()&&!/[\x00-\x1f\x7f]/.test(v);
 if(Object.keys(x).some(k=>!["request_id","expected_program_fact_id","basis_fact_id","reason","responsible_party","declared_work_window","declared_resource_need","reference_candidate"].includes(k))||!id(x.request_id)||!id(x.expected_program_fact_id)||!id(x.basis_fact_id)||!label(x.reason,1000)||!(x.responsible_party===null||label(x.responsible_party,256)))return fail(400,"WORK_INTENT_INVALID");
 try{return {request_id:x.request_id,expected_program_fact_id:x.expected_program_fact_id,basis_fact_id:x.basis_fact_id,reason:x.reason,responsible_party:x.responsible_party,...parseDeclaredSoilWorkDetailsV1(x)};}
 catch{return fail(400,"WORK_INTENT_INVALID");}
}
const scoped=(a:Input["scope"],program:string)=>[source,...scopeKeys.map(k=>a[k]),program,a.actor_id];
const where=`source=$1 AND record_json->>'type'='field_program_note_v1' AND record_json#>>'{payload,tenant_id}'=$2 AND record_json#>>'{payload,project_id}'=$3 AND record_json#>>'{payload,group_id}'=$4 AND record_json#>>'{payload,field_id}'=$5 AND record_json#>>'{payload,program_id}'=$6 AND record_json#>>'{payload,author_id}'=$7`;
async function prepare(a:Input["scope"],program:string,i:Intent,ports:Ports):Promise<Saved>{
 const p=await ports.exact(program,i.expected_program_fact_id),b=await ports.basis(i.basis_fact_id);
 if(p.payload.program_id!==program)return fail(409,"WORK_PROGRAM_MISMATCH");
 try{return {...preparePreseasonSoilWorkDraftV1({scope:a,currentProgram:p,basis:b,intent:i}),persisted:true};}
 catch(e){return fail(409,e instanceof Error?e.message:"WORK_INVALID");}
}
async function decode(row:any,a:Input["scope"],program:string,ports:Ports){
 const p=row?.record_json?.payload;
 if(!p||!scopeKeys.every(k=>p[k]===a[k])||p.program_id!==program||p.author_id!==a.actor_id||p.note_id!==row.fact_id||!Number.isSafeInteger(p.created_ts)||p.created_ts<=0||new Date(row.occurred_at).getTime()!==p.created_ts)return fail(409,"WORK_STORED_IDENTITY_INVALID");
 const i=parse(p.work_intent),d=await prepare(a,program,i,ports);
 if(p.season_id!==d.season_id||p.note!==d.reason||d.work_id!==row.fact_id||!isDeepStrictEqual(p.work_draft,d))return fail(409,"WORK_STORED_INTEGRITY_INVALID");
 ports.check();return {fact_id:d.work_id,created_at:new Date(p.created_ts).toISOString(),draft:d};
}
// Existing facts table, existing Program Note envelope; no execution task or new schema/table.
// Caller owns the transaction and supplies authorized, exact Program/Basis readers.
export async function savePreseasonSoilWorkV1(c:Db,a:Input["scope"],program:string,raw:unknown,ports:Ports){
 const i=parse(raw);ports.check();
 const lock=await c.query("SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE",scopeKeys.map(k=>a[k]));
 if(lock.rows.length!==1)return fail(404,"NOT_FOUND");
 const d=await prepare(a,program,i,ports);
 const prior=await c.query(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE ${where} AND fact_id=$8 LIMIT 2`,[...scoped(a,program),d.work_id]);
 if(prior.rows.length){
  if(prior.rows.length!==1)return fail(409,"WORK_STORED_IDENTITY_INVALID");
  const existing=await decode(prior.rows[0],a,program,ports);
  if(!isDeepStrictEqual(existing.draft,d))return fail(409,"WORK_REQUEST_CONFLICT");
  return {...existing,idempotent_replay:true};
 }
 if((await ports.current(program)).fact_id!==i.expected_program_fact_id)return fail(409,"WORK_VERSION_CONFLICT");
 if(d.reference_candidate_binding){if(!ports.assertCurrentCandidate)return fail(409,"WORK_REFERENCE_CANDIDATE_CURRENT_CHECK_UNAVAILABLE");await ports.assertCurrentCandidate(d);}
 const now=new Date((await c.query("SELECT clock_timestamp() AS now")).rows[0]?.now),ts=now.getTime();
 if(!Number.isSafeInteger(ts)||ts<=0)return fail(409,"WORK_CLOCK_INVALID");
 const record={type:"field_program_note_v1",payload:{...d.scope,note_id:d.work_id,program_id:program,field_id:a.field_id,season_id:d.season_id,title:"Soil survey and testing",note:d.reason,tags:["preseason_soil_work"],author_id:a.actor_id,created_ts:ts,updated_ts:null,work_intent:i,work_draft:d}};
 ports.check();
 const result=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",[d.work_id,now.toISOString(),source,JSON.stringify(record)]);
 if(result.rowCount!==1)return fail(409,"WORK_REQUEST_CONFLICT");
 ports.check();return {fact_id:d.work_id,created_at:now.toISOString(),draft:d,idempotent_replay:false};
}
export async function readPreseasonSoilWorkV1(c:Db,a:Input["scope"],program:string,ports:Ports){
 ports.check();
 const q=await c.query(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE ${where} ORDER BY occurred_at DESC,fact_id DESC LIMIT 101`,scoped(a,program));
 if(q.rows.length>100)return fail(409,"WORK_LIST_LIMIT");
 const items:Awaited<ReturnType<typeof decode>>[]=[];for(const row of q.rows)items.push(await decode(row,a,program,ports));
 ports.check();return items;
}
