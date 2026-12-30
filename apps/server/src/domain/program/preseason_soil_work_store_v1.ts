import {isDeepStrictEqual} from "node:util";
import {preparePreseasonSoilWorkDraftV1,parseDeclaredSoilWorkDetailsV1,type DeclaredSoilWorkDetailsV1,type ManagerWorkLaneV1,type AutonomousWorkOriginV1,autonomousWorkOriginV1} from "./preseason_soil_work_draft_v1.js";

type Input=Parameters<typeof preparePreseasonSoilWorkDraftV1>[0];
type Draft=ReturnType<typeof preparePreseasonSoilWorkDraftV1>;
type Saved=Omit<Draft,"persisted"> & {persisted:true};
type Intent={request_id:string;expected_program_fact_id:string;basis_fact_id:string;reason:string;responsible_party:string|null}&DeclaredSoilWorkDetailsV1;
type Db={query:(sql:string,args?:any[])=>Promise<{rows:any[];rowCount:number|null}>};
export type ManagerWorkPortsV1={exact:(program:string,fact:string)=>Promise<Input["currentProgram"]>;current:(program:string)=>Promise<Input["currentProgram"]>;basis:(fact:string)=>Promise<Input["basis"]>;assertCurrentCandidate?:(draft:Saved)=>Promise<void>;assertCurrentMeasure?:(draft:Saved)=>Promise<void>;assertManualRequestCurrent?:(draft:Saved)=>Promise<void>;check:()=>void};
const sourceFor=(lane:ManagerWorkLaneV1)=>lane==="PRODUCTION"?"manager/field-program/production-measure/v1":"manager/field-program/soil-work/v1";
const id=(x:unknown):x is string=>typeof x==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(x);
const scopeKeys=["tenant_id","project_id","group_id","field_id"] as const;
export class SoilWorkHoldV1 extends Error {constructor(readonly status:400|404|409,code:string){super(code);}}
function fail(status:400|404|409,code:string):never{throw new SoilWorkHoldV1(status,code);}
function parse(raw:unknown,lane:ManagerWorkLaneV1):Intent{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return fail(400,"WORK_INTENT_INVALID");
 const x=raw as Record<string,unknown>;
 const label=(v:unknown,n:number):v is string=>typeof v==="string"&&v.length>0&&v.length<=n&&v===v.trim()&&!/[\x00-\x1f\x7f]/.test(v);
 if(Object.keys(x).some(k=>!["request_id","expected_program_fact_id","basis_fact_id","reason","responsible_party","declared_work_window","declared_resource_need","reference_candidate","production_measure","production_measure_template","planning_only","science_candidate_id","resource_anchor_field_id","resource_source_fact_id"].includes(k))||!id(x.request_id)||!id(x.expected_program_fact_id)||!id(x.basis_fact_id)||!label(x.reason,1000)||!(x.responsible_party===null||label(x.responsible_party,256)))return fail(400,"WORK_INTENT_INVALID");
 try{if((Object.hasOwn(x,"production_measure")||Object.hasOwn(x,"production_measure_template"))!==(lane==="PRODUCTION"))return fail(400,"WORK_INTENT_INVALID");return {request_id:x.request_id,expected_program_fact_id:x.expected_program_fact_id,basis_fact_id:x.basis_fact_id,reason:x.reason,responsible_party:x.responsible_party,...parseDeclaredSoilWorkDetailsV1(x)};}
 catch{return fail(400,"WORK_INTENT_INVALID");}
}
const scoped=(a:Input["scope"],program:string,lane:ManagerWorkLaneV1)=>[sourceFor(lane),...scopeKeys.map(k=>a[k]),program,a.actor_id];
const where=`source=$1 AND record_json->>'type'='field_program_note_v1' AND record_json#>>'{payload,tenant_id}'=$2 AND record_json#>>'{payload,project_id}'=$3 AND record_json#>>'{payload,group_id}'=$4 AND record_json#>>'{payload,field_id}'=$5 AND record_json#>>'{payload,program_id}'=$6 AND record_json#>>'{payload,author_id}'=$7`;
async function prepare(a:Input["scope"],program:string,i:Intent,ports:ManagerWorkPortsV1,lane:ManagerWorkLaneV1,autonomous_origin?:AutonomousWorkOriginV1):Promise<Saved>{
 const p=await ports.exact(program,i.expected_program_fact_id),b=await ports.basis(i.basis_fact_id);
 if(p.payload.program_id!==program)return fail(409,"WORK_PROGRAM_MISMATCH");
 try{return {...preparePreseasonSoilWorkDraftV1({scope:a,currentProgram:p,basis:b,intent:i,lane,autonomous_origin}),persisted:true};}
 catch(e){return fail(409,e instanceof Error?e.message:"WORK_INVALID");}
}
async function decode(row:any,a:Input["scope"],program:string,ports:ManagerWorkPortsV1,lane:ManagerWorkLaneV1){
 const p=row?.record_json?.payload;
 if(!p||!scopeKeys.every(k=>p[k]===a[k])||p.program_id!==program||p.author_id!==a.actor_id||p.note_id!==row.fact_id||!Number.isSafeInteger(p.created_ts)||p.created_ts<=0||new Date(row.occurred_at).getTime()!==p.created_ts)return fail(409,"WORK_STORED_IDENTITY_INVALID");
 let origin:AutonomousWorkOriginV1|undefined;
 if(p.autonomous_creation!==undefined){const parsed=autonomousWorkOriginV1.safeParse(p.autonomous_creation);if(!parsed.success||p.created_by_principal_kind!=="SERVICE_ACCOUNT"||p.created_by_service_subject!==parsed.data.service_subject)return fail(409,"WORK_AUTONOMOUS_ORIGIN_INVALID");origin=parsed.data;}
 else if(p.created_by_principal_kind!==undefined||p.created_by_service_subject!==undefined)return fail(409,"WORK_AUTONOMOUS_ORIGIN_INVALID");
 const i=parse(p.work_intent,lane),d=await prepare(a,program,i,ports,lane,origin);
 if(p.season_id!==d.season_id||p.note!==d.reason||d.work_id!==row.fact_id||!isDeepStrictEqual(p.work_draft,d))return fail(409,"WORK_STORED_INTEGRITY_INVALID");
 ports.check();return {fact_id:d.work_id,created_at:new Date(p.created_ts).toISOString(),draft:d};
}
// Existing facts table, existing Program Note envelope; no execution task or new schema/table.
// Caller owns the transaction and supplies authorized, exact Program/Basis readers.
export async function savePreseasonSoilWorkV1(c:Db,a:Input["scope"],program:string,raw:unknown,ports:ManagerWorkPortsV1,lane:ManagerWorkLaneV1="SOIL",autonomous_origin?:AutonomousWorkOriginV1){
 const i=parse(raw,lane);ports.check();
 const lock=await c.query("SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE",scopeKeys.map(k=>a[k]));
 if(lock.rows.length!==1)return fail(404,"NOT_FOUND");
 const d=await prepare(a,program,i,ports,lane,autonomous_origin);
 if(d.autonomous_creation?.manual_request){if(!ports.assertManualRequestCurrent)return fail(409,'MANUAL_REQUEST_CURRENT_PERMIT_REQUIRED');await ports.assertManualRequestCurrent(d);}
 const prior=await c.query(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE ${where} AND fact_id=$8 LIMIT 2`,[...scoped(a,program,lane),d.work_id]);
 if(prior.rows.length){
  if(prior.rows.length!==1)return fail(409,"WORK_STORED_IDENTITY_INVALID");
  const existing=await decode(prior.rows[0],a,program,ports,lane);
  if(!isDeepStrictEqual(existing.draft,d))return fail(409,"WORK_REQUEST_CONFLICT");
  return {...existing,idempotent_replay:true};
 }
 if((await ports.current(program)).fact_id!==i.expected_program_fact_id)return fail(409,"WORK_VERSION_CONFLICT");
 // Preserve exact receipt replay even after closing, but do not schedule new
 // planning work against a closed season. The field lock serializes closing.
 const season=await c.query("SELECT status FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3 FOR SHARE",[a.tenant_id,a.field_id,d.season_id]);
 if(season.rows.length!==1||!["PLANNED","ACTIVE"].includes(season.rows[0].status))return fail(409,"WORK_SEASON_NOT_OPEN");
 if(d.reference_candidate_binding){if(!ports.assertCurrentCandidate)return fail(409,"WORK_REFERENCE_CANDIDATE_CURRENT_CHECK_UNAVAILABLE");await ports.assertCurrentCandidate(d);}
 if(lane==="PRODUCTION"){if(!ports.assertCurrentMeasure)return fail(409,"WORK_MEASURE_CURRENT_CHECK_UNAVAILABLE");await ports.assertCurrentMeasure(d);}
 const now=new Date((await c.query("SELECT clock_timestamp() AS now")).rows[0]?.now),ts=now.getTime();
 if(!Number.isSafeInteger(ts)||ts<=0)return fail(409,"WORK_CLOCK_INVALID");
 const record={type:"field_program_note_v1",payload:{...d.scope,note_id:d.work_id,program_id:program,field_id:a.field_id,season_id:d.season_id,title:lane==="PRODUCTION"?"Production measure draft":"Soil survey and testing",note:d.reason,tags:[lane==="PRODUCTION"?"production_measure":"preseason_soil_work"],author_id:a.actor_id,created_ts:ts,updated_ts:null,work_intent:i,work_draft:d,...(d.autonomous_creation?{autonomous_creation:d.autonomous_creation,created_by_principal_kind:"SERVICE_ACCOUNT",created_by_service_subject:d.autonomous_creation.service_subject}:{})}};
 ports.check();
 const result=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",[d.work_id,now.toISOString(),sourceFor(lane),JSON.stringify(record)]);
 if(result.rowCount!==1)return fail(409,"WORK_REQUEST_CONFLICT");
 ports.check();return {fact_id:d.work_id,created_at:now.toISOString(),draft:d,idempotent_replay:false};
}
export async function readPreseasonSoilWorkV1(c:Db,a:Input["scope"],program:string,ports:ManagerWorkPortsV1,lane:ManagerWorkLaneV1="SOIL"){
 ports.check();
 const q=await c.query(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE ${where} ORDER BY occurred_at DESC,fact_id DESC LIMIT 101`,scoped(a,program,lane));
 if(q.rows.length>100)return fail(409,"WORK_LIST_LIMIT");
 const items:Awaited<ReturnType<typeof decode>>[]=[];for(const row of q.rows)items.push(await decode(row,a,program,ports,lane));
 ports.check();return items;
}
