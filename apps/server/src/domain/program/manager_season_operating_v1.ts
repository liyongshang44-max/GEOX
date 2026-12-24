// Manager-declared operating facts on the existing plan. No stock or execution writes.
import type {PoolClient} from "pg";
import {z} from "zod";
import type {ManagerAuthorityV1} from "../../auth/manager_authority_v1.js";
import {digest} from "../field/soil_csv_p2_v1.js";
import {operatingDate,recordedOperations,summarizeOperatingYearsV1,type RecordedOperationsV1} from "./manager_operating_summary_v1.js";
import {ProgramHoldV1,readCurrentManagerProgramV1} from "./manager_field_program_v1.js";

const source="manager/season-operating/v1",type="manager_season_operating_v1";
const id=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const intent=z.object({request_id:id,expected_fact_id:id.nullable(),records:recordedOperations.refine(x=>x.lines.every(l=>l.kind!=="SALE"))}).strict();
const values=(a:ManagerAuthorityV1)=>[a.tenant_id,a.project_id,a.group_id,a.field_id];
// One original COST line, manager-declared allocation, exact integer cents.
// A proof is created only by the bounded multi-plan transaction, never by an
// ordinary per-plan input. Original receipt identity is retained on every part.
const text=z.string().trim().min(1).max(160).refine(x=>!/[\x00-\x1f\x7f]/.test(x));
const money=z.number().int().safe().positive().max(1e12);
const allocationPart=z.object({field_id:id,season_id:id,program_id:id,program_fact_id:id,expected_fact_id:id.nullable(),amount_minor:money}).strict();
export const costAllocationInputV1=z.object({request_id:id,source_ref:text,line_ref:text,item:text,occurred_on:operatingDate,currency:z.enum(["CNY","EUR","USD","GBP"]),total_minor:money,parts:z.array(allocationPart).min(2).max(20)}).strict().superRefine((v,c)=>{
 if(new Set(v.parts.map(p=>p.field_id)).size!==v.parts.length||v.parts.reduce((n,p)=>n+p.amount_minor,0)!==v.total_minor)c.addIssue({code:z.ZodIssueCode.custom,message:"ALLOCATION_SUM_OR_SCOPE_INVALID"});
});
type AllocationInput=z.infer<typeof costAllocationInputV1>;
type AllocationPart=z.infer<typeof allocationPart>;
type Cost=Extract<RecordedOperationsV1["lines"][number],{kind:"COST"}>;
const refSchema=z.object({allocation_id:id,line_sha256:z.string().regex(/^[a-f0-9]{64}$/)}).strict();
type AllocationRef=z.infer<typeof refSchema>;
const refsSchema=z.array(refSchema).max(50).refine(v=>new Set(v.map(r=>r.allocation_id)).size===v.length&&new Set(v.map(r=>r.line_sha256)).size===v.length);
const groupSource="manager/cost-allocation/v1",groupType="manager_cost_allocation_v1";
const groupScope=(a:ManagerAuthorityV1)=>[a.tenant_id,a.project_id,a.group_id];
const canonicalAllocation=(x:AllocationInput):AllocationInput=>({...x,parts:[...x.parts].sort((a,b)=>a.field_id.localeCompare(b.field_id))});
const allocationId=(a:ManagerAuthorityV1,x:AllocationInput)=>"fop_cost_allocation_"+digest([...groupScope(a),x.source_ref,x.line_ref,x.occurred_on]);
const costLine=(x:AllocationInput,part:AllocationPart):Cost=>({kind:"COST",source_ref:x.source_ref,line_ref:x.line_ref,item:x.item,occurred_on:x.occurred_on,currency:x.currency,amount_minor:part.amount_minor});
const receiptKey=(x:RecordedOperationsV1["lines"][number])=>JSON.stringify([x.kind,x.source_ref,x.line_ref]);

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
 let prior:string|null=null,previousTime="",previousRefs:AllocationRef[]=[];
 return q.rows.map(row=>{
  const p=row.record_json?.payload,x=intent.safeParse(p?.intent);
  need(x.success&&x.data.records.program_id===program&&x.data.expected_fact_id===prior&&id.safeParse(p?.actor_id).success&&typeof p.recorded_at==="string"&&p.recorded_at>previousTime&&p.intent_sha256===digest(x.data)&&row.fact_id===fid(a,program,x.data.request_id)&&p.test_only===true&&p.action_authority===false&&p.production_eligible===false,"OPERATING_HISTORY_INTEGRITY");
  const parsed=refsSchema.safeParse(p?.allocation_refs??[]);
  need(parsed.success,"OPERATING_ALLOCATION_INTEGRITY");
  const refs=parsed.data;
  need((refs.length===0&&p?.allocation_refs===undefined||p?.allocation_refs_sha256===digest(refs))&&
   previousRefs.every(old=>refs.some(ref=>ref.allocation_id===old.allocation_id&&ref.line_sha256===old.line_sha256))&&
   refs.every(ref=>x.data.records.lines.some(l=>l.kind==="COST"&&digest(l)===ref.line_sha256)),"OPERATING_ALLOCATION_INTEGRITY");
  prior=String(row.fact_id);previousTime=p.recorded_at;previousRefs=refs;
  return {fact_id:prior,previous_fact_id:x.data.expected_fact_id,actor_id:p.actor_id as string,recorded_at:p.recorded_at as string,intent:x.data,refs};
 });
}
async function readAllocationGroup(c:PoolClient,a:ManagerAuthorityV1,groupId:string){
 const q=await c.query("SELECT record_json FROM public.facts WHERE fact_id=$1 AND source=$2 AND record_json->>'type'=$3",[groupId,groupSource,groupType]);
 if(!q.rows.length)return null;
 const p=q.rows[0].record_json?.payload,x=costAllocationInputV1.safeParse(p?.intent);
 need(x.success&&p.tenant_id===a.tenant_id&&p.project_id===a.project_id&&p.group_id===a.group_id&&id.safeParse(p.actor_id).success&&p.intent_sha256===digest(canonicalAllocation(x.data))&&allocationId(a,x.data)===groupId&&p.test_only===true&&p.action_authority===false&&p.production_eligible===false,"OPERATING_ALLOCATION_INTEGRITY");
 return {intent:canonicalAllocation(x.data),actor_id:p.actor_id as string};
}
// Output only an independently verified marker for this field's own cost
// line. Never disclose other fields, amounts, or names via this read.
async function allocationProofs(c:PoolClient,a:ManagerAuthorityV1,program:string,season:string,refs:AllocationRef[],records:RecordedOperationsV1){
 const result=new Map<string,{allocation_id:string;part_ref:string}>();
 for(const ref of refs){
  const group=await readAllocationGroup(c,a,ref.allocation_id);
  const part=group?.intent.parts.find(x=>x.field_id===a.field_id&&x.program_id===program&&x.season_id===season);
  need(group&&part&&digest(costLine(group.intent,part))===ref.line_sha256&&records.lines.some(l=>l.kind==="COST"&&digest(l)===ref.line_sha256),"OPERATING_ALLOCATION_INTEGRITY");
  result.set(ref.line_sha256,{allocation_id:ref.allocation_id,part_ref:digest([ref.allocation_id,...values(a),program,season])});
 }
 return result;
}
export async function readSeasonOperatingV1(c:PoolClient,a:ManagerAuthorityV1,program:string){
 const {fact,season,bound}=await scope(c,a,program,false),versions=await history(c,a,program,season),v=versions.at(-1);
 const proofs=v?await allocationProofs(c,a,program,season,v.refs,v.intent.records):new Map<string,{allocation_id:string;part_ref:string}>();
 const years=v?summarizeOperatingYearsV1(v.intent.records,null).map(y=>({...y,costs:y.costs.map(l=>{
  const allocation=proofs.get(digest(l));return allocation?{...l,allocation}:l;
 })})):[];
 return {field_id:a.field_id,season_id:season,season_status:bound.status,program_id:program,program_fact_id:fact.fact_id,
  current:v?{fact_id:v.fact_id,records:v.intent.records}:null,
  versions:versions.map((x,i)=>{const added=x.refs.filter(ref=>!versions[i-1]?.refs.some(old=>old.allocation_id===ref.allocation_id));return {fact_id:x.fact_id,previous_fact_id:x.previous_fact_id,recorded_at:x.recorded_at,request_id:x.intent.request_id,records:x.intent.records,...(added.length===1?{allocation_id:added[0].allocation_id}:{})};}),
  years,semantics:"MANAGER_DECLARED_OPERATING_LINES_ONLY" as const};
}
export async function saveSeasonOperatingV1(c:PoolClient,a:ManagerAuthorityV1,program:string,raw:unknown,check:()=>void,newRef?:AllocationRef){
 const x=intent.parse(raw);
 need(x.records.program_id===program,"OPERATING_PLAN_SCOPE_MISMATCH",400);
 const {fact,season,bound}=await scope(c,a,program,true),h=await history(c,a,program,season),f=fid(a,program,x.request_id);
 const old=h.find(v=>v.fact_id===f);
 if(old){need(old.actor_id===a.actor_id&&digest(old.intent)===digest(x),"OPERATING_REQUEST_CONFLICT");check();return {fact_id:f,idempotent_replay:true};}
 need((bound.status==="ACTIVE"||bound.status==="PLANNED")&&x.records.program_fact_id===fact.fact_id,"OPERATING_CURRENT_OPEN_PLAN_REQUIRED");
 const prev=h.at(-1);need(h.length<100&&x.expected_fact_id===(prev?.fact_id??null),"OPERATING_REVISION_CONFLICT");
 // Existing allocated lines are immutable through ordinary per-field edits.
 // A later revision can add or edit unrelated, non-allocated lines; no stale
 // split becomes independently editable or silently disappears.
 const refs=[...(prev?.refs??[]),...(newRef?[newRef]:[])];
 need(refsSchema.safeParse(refs).success&&refs.every(ref=>x.records.lines.some(l=>l.kind==="COST"&&digest(l)===ref.line_sha256)),"OPERATING_ALLOCATED_LINE_LOCKED");
 await allocationProofs(c,a,program,season,refs,x.records);
 const now=new Date((await c.query("SELECT clock_timestamp() AS now")).rows[0].now).toISOString();
 need(!prev||now>prev.recorded_at,"OPERATING_CLOCK_NOT_ADVANCING");
 need(x.records.lines.every(l=>l.occurred_on>=bound.start_date&&l.occurred_on<=bound.end_date&&l.occurred_on<=now.slice(0,10)),"OPERATING_LINE_DATE_INVALID",400);
 const payload={tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,season_id:season,program_id:program,actor_id:a.actor_id,grant_source_ref:a.grant_source_ref,recorded_at:now,intent:x,intent_sha256:digest(x),...(refs.length?{allocation_refs:refs,allocation_refs_sha256:digest(refs)}:{}),test_only:true,action_authority:false,production_eligible:false};
 check();
 const r=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",[f,now,source,JSON.stringify({type,payload})]);
 need(r.rowCount===1,"OPERATING_REQUEST_CONFLICT");check();return {fact_id:f,idempotent_replay:false};
}

// All targets are independently checked by the calling route. One database
// transaction contains the original-line proof and every per-field version.
// Never report a partial save as complete. No stock/execution effects.
export async function saveOperatingAllocationV1(c:PoolClient,anchor:ManagerAuthorityV1,raw:unknown,grants:ReadonlyMap<string,ManagerAuthorityV1>,check:()=>void){
 const x=canonicalAllocation(costAllocationInputV1.parse(raw));
 need(anchor.field_id&&x.parts.some(p=>p.field_id===anchor.field_id)&&grants.size===x.parts.length,"ALLOCATION_SCOPE_MISMATCH",400);
 for(const t of x.parts){
  const a=grants.get(t.field_id);
  need(a&&a.action==="WRITE_FIELD_PROGRAM"&&a.field_id===t.field_id&&a.actor_id===anchor.actor_id&&a.credential_ref===anchor.credential_ref&&a.mapping_version===anchor.mapping_version&&groupScope(a).every((v,i)=>v===groupScope(anchor)[i]),"ALLOCATION_SCOPE_MISMATCH",400);
 }
 const groupId=allocationId(anchor,x);
 const receiptIds=()=>x.parts.map(t=>({field_id:t.field_id,season_id:t.season_id,program_id:t.program_id,fact_id:fid(grants.get(t.field_id)!,t.program_id,x.request_id)}));
 const verifyReplay=async(prior:Awaited<ReturnType<typeof readAllocationGroup>>)=>{
  need(prior&&prior.actor_id===anchor.actor_id&&digest(prior.intent)===digest(x),"ALLOCATION_ORIGINAL_LINE_CONFLICT");
  for(const t of x.parts){
   check();const a=grants.get(t.field_id)!,h=await history(c,a,t.program_id,t.season_id);
   const saved=h.find(v=>v.fact_id===fid(a,t.program_id,x.request_id));
   need(saved&&saved.actor_id===anchor.actor_id&&saved.refs.some(ref=>ref.allocation_id===groupId&&ref.line_sha256===digest(costLine(x,t))),"OPERATING_ALLOCATION_INTEGRITY");
  }
  check();return {allocation_id:groupId,parts:receiptIds(),idempotent_replay:true};
 };
 const existing=await readAllocationGroup(c,anchor,groupId);
 if(existing)return verifyReplay(existing);
 // Unique original-line identity also closes concurrent requests with a
 // different nonce or differently allocated amounts. Transactions retry via
 // exact same intent only; an ordinary per-field input does not create a proof.
 const at=new Date((await c.query("SELECT clock_timestamp() AS now")).rows[0].now).toISOString();
 check();
 const group={tenant_id:anchor.tenant_id,project_id:anchor.project_id,group_id:anchor.group_id,actor_id:anchor.actor_id,recorded_at:at,intent:x,intent_sha256:digest(x),test_only:true,action_authority:false,production_eligible:false};
 const created=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",[groupId,at,groupSource,JSON.stringify({type:groupType,payload:group})]);
 if(created.rowCount!==1)return verifyReplay(await readAllocationGroup(c,anchor,groupId));
 // stable order matches field row locks used by the original writer.
 for(const t of x.parts){
  check();const a=grants.get(t.field_id)!,scopeInfo=await scope(c,a,t.program_id,true);
  need(scopeInfo.season===t.season_id&&scopeInfo.fact.fact_id===t.program_fact_id,"OPERATING_CURRENT_OPEN_PLAN_REQUIRED");
  const h=await history(c,a,t.program_id,t.season_id),prev=h.at(-1),line=costLine(x,t);
  need((prev?.fact_id??null)===t.expected_fact_id,"OPERATING_REVISION_CONFLICT");
  const lines=prev?.intent.records.lines??[];
  need(!lines.some(l=>receiptKey(l)===receiptKey(line))&&!h.some(v=>v.intent.request_id===x.request_id),"ALLOCATION_ORIGINAL_LINE_CONFLICT");
  await saveSeasonOperatingV1(c,a,t.program_id,{request_id:x.request_id,expected_fact_id:t.expected_fact_id,records:{program_id:t.program_id,program_fact_id:t.program_fact_id,lines:[...lines,line]}},check,{allocation_id:groupId,line_sha256:digest(line)});
 }
 check();return {allocation_id:groupId,parts:receiptIds(),idempotent_replay:false};
}
