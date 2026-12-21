// Owner-authorized TEST_ONLY manager historical declarations. No crop state,
// receipt, scientific input, actual execution, or production authority is promoted.
import type {PoolClient} from "pg";
import {z} from "zod";
import type {ManagerAuthorityV1} from "../../auth/manager_authority_v1.js";
import {digest,sha256} from "../field/soil_csv_p2_v1.js";
import {recordedOperations,summarizeOperatingYearsV1} from "./manager_operating_summary_v1.js";
import {ProgramHoldV1,readExactManagerProgramV1,listManagerProgramInputsV1} from "./manager_field_program_v1.js";

const source="manager/historical-production/v1";
const type="manager_historical_production_v1";
const id=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(x=>Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x);
const text=z.string().trim().min(1).max(500).refine(x=>!(/[\x00-\x1f\x7f]/).test(x));
const amount=z.number().finite().min(0).max(1e12).nullable();
const original=z.string().max(87384).refine(x=>{try{const b=Buffer.from(x,"base64");return b.length>0&&b.length<=65536&&b.toString("base64")===x;}catch{return false;}});
const record=z.object({
 crop_code:id, variety_code:id.nullable(), product_label:text.nullable(),
 planting_date:date.nullable(), harvest_date:date.nullable(),
 planted_area_ha:amount, harvested_area_ha:amount,
 harvested_mass:amount, mass_unit:z.enum(["kg","t"]).nullable(), moisture_pct:z.number().finite().min(0).lt(100).nullable(),
 source_kind:z.enum(["MANAGER_TRANSCRIPTION","RETAINED_ORIGINAL"]),source_ref:text,source_date:date,
 original_name:text.nullable(),original_base64:original.nullable(), operating:recordedOperations.optional()
}).strict().superRefine((v,c)=>{
 const bad=(message:string)=>c.addIssue({code:z.ZodIssueCode.custom,message});
 if((v.harvested_mass===null)!==(v.mass_unit===null))bad("MASS_UNIT_REQUIRED");
 if(v.harvested_mass!==null&&(!v.harvest_date||!v.product_label))bad("HARVEST_IDENTITY_REQUIRED");
 if(v.planted_area_ha!==null&&v.harvested_area_ha!==null&&v.harvested_area_ha>v.planted_area_ha)bad("AREA_INCONSISTENT");
 if(v.planting_date&&v.harvest_date&&v.planting_date>v.harvest_date)bad("DATE_INCONSISTENT");
 if((v.original_name===null)!==(v.original_base64===null)||v.source_kind==="RETAINED_ORIGINAL"&&v.original_base64===null||v.source_kind==="MANAGER_TRANSCRIPTION"&&v.original_base64!==null)bad("SOURCE_KIND_MISMATCH");
 if([v.planting_date,v.harvest_date,v.planted_area_ha,v.harvested_area_ha,v.harvested_mass].every(x=>x===null)&&!v.operating)bad("PRODUCTION_FACT_REQUIRED");
});
const intent=z.object({request_id:id,expected_fact_id:id.nullable(),correction_reason:text.nullable(),record}).strict();
type Intent=z.infer<typeof intent>;
const keys=["tenant_id","project_id","group_id","field_id"] as const;
const args=(a:ManagerAuthorityV1)=>keys.map(k=>a[k]);
function need(ok:unknown,code:string,status:400|404|409=409):asserts ok{if(!ok)throw new ProgramHoldV1(status,code);}
async function season(c:PoolClient,a:ManagerAuthorityV1,s:string,lock:boolean){
 const field=await c.query("SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4"+(lock?" FOR UPDATE":""),args(a));
 need(field.rows.length===1,"NOT_FOUND",404);
 const q=await c.query("SELECT season_id,crop,start_date::text,end_date::text,status FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3"+(lock?" FOR SHARE":""),[a.tenant_id,a.field_id,s]);
 need(q.rows.length===1,"NOT_FOUND",404);
 const v=q.rows[0],today=new Date().toISOString().slice(0,10);
 need(v.status==="CLOSED"&&id.safeParse(v.crop).success&&date.safeParse(v.start_date).success&&date.safeParse(v.end_date).success&&v.start_date<=v.end_date&&v.end_date<today,"HISTORICAL_SEASON_NOT_CLOSED");
 return v as {season_id:string;crop:string;start_date:string;end_date:string;status:string};
}
const factId=(a:ManagerAuthorityV1,s:string,r:string)=>"fop_history_"+digest([...args(a),s,r]);
const recordHash=(v:Intent["record"])=>v.original_base64===null?null:sha256(Buffer.from(v.original_base64,"base64"));
function validateInput(v:Intent,bound:Awaited<ReturnType<typeof season>>){
 need(v.record.crop_code===bound.crop,"HISTORICAL_CROP_MISMATCH",400);
 for(const d of [v.record.planting_date,v.record.harvest_date])need(d===null||d>=bound.start_date&&d<=bound.end_date,"HISTORICAL_DATE_OUTSIDE_SEASON",400);
 need(v.record.source_date<=new Date().toISOString().slice(0,10),"HISTORICAL_SOURCE_DATE_INVALID",400);
 need(v.record.source_date>=(v.record.harvest_date??v.record.planting_date??bound.start_date),"HISTORICAL_SOURCE_DATE_INVALID",400);
 for(const line of v.record.operating?.lines??[]){
  need(line.occurred_on>=bound.start_date&&line.occurred_on<=v.record.source_date,"OPERATING_LINE_DATE_INVALID",400);
  if(line.kind==="CONSUMPTION")need(line.occurred_on<=bound.end_date,"OPERATING_CONSUMPTION_OUTSIDE_SEASON",400);
  if(line.kind==="SALE"&&v.record.harvest_date)need(line.occurred_on>=v.record.harvest_date,"OPERATING_SALE_BEFORE_HARVEST",400);
 }
 need((v.expected_fact_id===null)===(v.correction_reason===null),"HISTORICAL_CORRECTION_REASON_REQUIRED",400);
}
async function history(c:PoolClient,a:ManagerAuthorityV1,s:string,bound:Awaited<ReturnType<typeof season>>){
 const q=await c.query("SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND record_json#>>'{payload,tenant_id}'=$3 AND record_json#>>'{payload,project_id}'=$4 AND record_json#>>'{payload,group_id}'=$5 AND record_json#>>'{payload,field_id}'=$6 AND record_json#>>'{payload,season_id}'=$7 ORDER BY occurred_at,fact_id LIMIT 101",[source,type,...args(a),s]);
 need(q.rows.length<=100,"HISTORICAL_PRODUCTION_HISTORY_LIMIT");
 let prev:string|null=null,priorTime=-Infinity;
 return q.rows.map(row=>{
  const p=row.record_json?.payload,parsed=intent.safeParse(p?.intent),at=new Date(row.occurred_at).toISOString();
  need(p&&parsed.success&&id.safeParse(p.actor_id).success&&p.recorded_at===at&&Date.parse(at)>priorTime&&p.intent_sha256===digest(parsed.data)&&p.original_sha256===recordHash(parsed.data.record)&&p.previous_fact_id===prev&&parsed.data.expected_fact_id===prev&&row.fact_id===factId(a,s,parsed.data.request_id)&&p.test_only===true&&p.action_authority===false&&p.production_eligible===false&&p.semantics==="MANAGER_DECLARED_HISTORICAL_PRODUCTION_ONLY","HISTORICAL_PRODUCTION_INTEGRITY");
  validateInput(parsed.data,bound);
  prev=row.fact_id;priorTime=Date.parse(at);
  return {fact_id:String(row.fact_id),occurred_at:at,actor_id:p.actor_id as string,previous_fact_id:p.previous_fact_id as string|null,request_id:parsed.data.request_id,correction_reason:parsed.data.correction_reason,record:parsed.data.record,original_sha256:p.original_sha256 as string|null,semantics:"MANAGER_DECLARED_HISTORICAL_PRODUCTION_ONLY" as const};
 });
}
// Arithmetic of a retained declaration only. Do not normalize moisture, infer
// a product identity, compare against a target, or qualify actual production.
export function summarizeHistoricalHarvestV1(r:Pick<Intent["record"],"product_label"|"harvested_area_ha"|"harvested_mass"|"mass_unit"|"moisture_pct">){
 const area=r.harvested_area_ha,mass=r.harvested_mass;
 const raw=mass!==null&&r.mass_unit!==null&&area!==null&&area>0?(r.mass_unit==="kg"?mass/1000:mass)/area:null;
 const yield_t_per_harvested_ha=raw!==null&&Number.isFinite(raw)?raw:null;
 return {product_label:r.product_label,moisture_pct:r.moisture_pct,yield_t_per_harvested_ha,
  status:yield_t_per_harvested_ha===null?"UNKNOWN" as const:"CALCULATED_AS_RECORDED" as const,
  reason:yield_t_per_harvested_ha!==null?null:mass===null||r.mass_unit===null?"HARVEST_MASS_UNKNOWN":area===null?"HARVESTED_AREA_UNKNOWN":area<=0?"HARVESTED_AREA_NOT_POSITIVE":"YIELD_NOT_FINITE",
  semantics:"MANAGER_DECLARED_AS_RECORDED_NOT_MOISTURE_NORMALIZED" as const,
  target_comparability:"NOT_ESTABLISHED" as const};
}
export async function readHistoricalProductionV1(c:PoolClient,a:ManagerAuthorityV1,s:string){
 const bound=await season(c,a,s,false),versions=(await history(c,a,s,bound)).map(v=>({...v,harvest_summary:summarizeHistoricalHarvestV1(v.record),
  ...(v.record.operating?{operating_years:summarizeOperatingYearsV1(v.record.operating,v.record.harvest_date)}:{})}));
 return {field_id:a.field_id,season:bound,current:versions.at(-1)??null,versions,semantics:"MANAGER_DECLARED_HISTORICAL_PRODUCTION_ONLY",scientific_qualification:"NOT_ESTABLISHED",execution_authority:false};
}
export async function saveHistoricalProductionV1(c:PoolClient,a:ManagerAuthorityV1,s:string,raw:unknown,check:()=>void){
 const v=intent.parse(raw),bound=await season(c,a,s,true);validateInput(v,bound);
 if(v.record.operating){
  const p=await readExactManagerProgramV1(c,a,v.record.operating.program_id,v.record.operating.program_fact_id);
  need(p.payload.season_id===s&&p.payload.crop_code===bound.crop,"OPERATING_PLAN_SCOPE_MISMATCH");
 }
 const versions=await history(c,a,s,bound),fid=factId(a,s,v.request_id),old=versions.find(x=>x.fact_id===fid);
 if(old){need(old.actor_id===a.actor_id&&digest({request_id:old.request_id,expected_fact_id:old.previous_fact_id,correction_reason:old.correction_reason,record:old.record})===digest(v),"HISTORICAL_REQUEST_CONFLICT");check();return {fact_id:fid,idempotent_replay:true};}
 need(versions.length<100,"HISTORICAL_PRODUCTION_HISTORY_LIMIT");
 const prev=versions.at(-1);
 if(prev?.record.operating)need(v.record.operating?.program_id===prev.record.operating.program_id&&
  v.record.operating?.program_fact_id===prev.record.operating.program_fact_id,"OPERATING_PLAN_BINDING_MUST_BE_RETAINED");
 need((prev?.fact_id??null)===v.expected_fact_id,"HISTORICAL_VERSION_CONFLICT");
 const now=new Date((await c.query("SELECT clock_timestamp() AS now")).rows[0].now).toISOString();
 need(!prev||Date.parse(now)>Date.parse(prev.occurred_at),"HISTORICAL_CLOCK_NOT_ADVANCING");
 const payload={tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,season_id:s,actor_id:a.actor_id,grant_source_ref:a.grant_source_ref,recorded_at:now,previous_fact_id:v.expected_fact_id,intent:v,intent_sha256:digest(v),original_sha256:recordHash(v.record),semantics:"MANAGER_DECLARED_HISTORICAL_PRODUCTION_ONLY",test_only:true,action_authority:false,production_eligible:false};
 check();
 const saved=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",[fid,now,source,JSON.stringify({type,payload})]);
 need(saved.rowCount===1,"HISTORICAL_REQUEST_CONFLICT");check();return {fact_id:fid,idempotent_replay:false};
}

// Narrow, administrative close only. Lock the already registered season and its
// field under the same order as plan writes. Neither execution nor harvest is
// inferred. The current season row and exact original plan must agree.
const closeIntent=z.object({request_id:id,program_id:id,program_fact_id:id,
 expected_updated_ts_ms:z.string().regex(/^\d{1,19}$/),reason:text}).strict();
export async function closeManagerSeasonForRecordsV1(c:PoolClient,a:ManagerAuthorityV1,s:string,raw:unknown,check:()=>void){
 const v=closeIntent.parse(raw),field=await c.query("SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE",args(a));
 need(field.rows.length===1,"NOT_FOUND",404);
 const selected=[a.tenant_id,a.field_id,s],q=await c.query("SELECT season_id,name,crop,start_date::text,end_date::text,status,updated_ts_ms::text FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3 FOR UPDATE",selected);
 need(q.rows.length===1,"NOT_FOUND",404);const row=q.rows[0];
 const plans=(await listManagerProgramInputsV1(c,a)).programs.filter(x=>x.payload.season_id===s);
 need(plans.length===1&&plans[0].fact_id===v.program_fact_id&&plans[0].payload.program_id===v.program_id&&plans[0].payload.crop_code===row.crop,"SEASON_CLOSE_PLAN_VERSION_CONFLICT");
 const now=new Date((await c.query("SELECT clock_timestamp() AS now")).rows[0].now),ts=now.getTime();
 const fid="fieldseason_close_"+digest([...args(a),s,v.request_id]);
 const old=await c.query("SELECT record_json FROM public.facts WHERE fact_id=$1 AND source='control' LIMIT 1",[fid]);
 if(old.rows.length){const o=old.rows[0].record_json?.payload;
  need(row.status==="CLOSED"&&String(o?.updated_ts_ms)===row.updated_ts_ms&&o?.close_intent_hash===digest(v)&&o?.actor_id===a.actor_id,"SEASON_CLOSE_REQUEST_CONFLICT");
  check();return {fact_id:fid,season_id:s,status:"CLOSED",idempotent_replay:true};
 }
 need((row.status==="PLANNED"||row.status==="ACTIVE")&&row.updated_ts_ms===v.expected_updated_ts_ms&&
  date.safeParse(row.start_date).success&&date.safeParse(row.end_date).success&&row.start_date<=row.end_date&&row.end_date<now.toISOString().slice(0,10)&&
  Number.isSafeInteger(ts)&&Number(v.expected_updated_ts_ms)<ts,"SEASON_CLOSE_PRECONDITION_FAILED");
 const record={type:"field_season_upserted_v1",entity:{tenant_id:a.tenant_id,field_id:a.field_id,season_id:s},payload:{
  name:row.name,crop:row.crop,start_date:row.start_date,end_date:row.end_date,status:"CLOSED",updated_ts_ms:ts,
  actor_id:a.actor_id,grant_source_ref:a.grant_source_ref,close_intent_hash:digest(v),close_reason:v.reason,
  program_id:v.program_id,program_fact_id:v.program_fact_id,prior_season_updated_ts_ms:row.updated_ts_ms,
  semantics:"MANAGER_ADMINISTRATIVE_SEASON_CLOSE_TEST_ONLY",action_authority:false,execution_authority:false}};
 check();
 const fact=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,'control',$3::jsonb) ON CONFLICT DO NOTHING RETURNING fact_id",[fid,now.toISOString(),JSON.stringify(record)]);
 need(fact.rowCount===1,"SEASON_CLOSE_REQUEST_CONFLICT");
 const update=await c.query("UPDATE public.field_season_index_v1 SET status='CLOSED',updated_ts_ms=$4 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3 AND updated_ts_ms=$5::bigint AND status=$6 RETURNING season_id",[...selected,ts,row.updated_ts_ms,row.status]);
 need(update.rowCount===1,"SEASON_CLOSE_VERSION_CONFLICT");
 check();return {fact_id:fid,season_id:s,status:"CLOSED",idempotent_replay:false};
}
