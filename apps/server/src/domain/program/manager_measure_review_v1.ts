import {z} from "zod";
import type {PoolClient} from "pg";
import {digest} from "../field/soil_csv_p2_v1.js";
import type {AutonomousWorkOriginV1} from './preseason_soil_work_draft_v1.js';
import {SoilWorkHoldV1} from "./preseason_soil_work_store_v1.js";

type Scope={tenant_id:string;project_id:string;group_id:string;field_id:string;actor_id:string};
const source="manager/field-program/production-measure-review/v1";
const id=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const word=z.string().trim().min(1).max(1000).refine(v=>!/[\x00-\x1f\x7f]/.test(v));
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(x=>Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x);
const instant=z.string().refine(x=>Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x);
const common={request_id:id,expected_event_id:id.nullable(),note:word};
export const reviewInputV1=z.discriminatedUnion("action",[
 z.object({...common,action:z.literal("OBSERVE"),inspection_id:id.nullable(),actual_on:day}).strict(),
 z.object({...common,action:z.literal("DEFER")}).strict(),
 z.object({...common,action:z.literal("RECHECK"),pause_id:id,inspection_id:id}).strict(),
 z.object({...common,action:z.literal("RESUME"),pause_id:id,recheck_id:id}).strict(),
 z.object({...common,action:z.literal("KEEP")}).strict(),
 z.object({...common,action:z.literal("REVISE"),successor_id:id,pause_id:id.optional(),recheck_id:id.optional()}).strict(),
 z.object({...common,action:z.literal("CANCEL")}).strict(),
 z.object({...common,action:z.literal("COMPLETE"),actual_on:day,manual_execution_evidence:z.object({actual_quantity:z.number().finite().positive(),quantity_unit:z.enum(["SEEDS","KG_PRODUCT","M3_GROSS"]),evidence_ref:word,completed_at:instant.optional()}).strict().optional()}).strict(),
]);
type Input=z.infer<typeof reviewInputV1>;
// A human report is a declaration only, even when it refers to a
// system-generated request. No receipt, effect or operating amount is inferred.
export function validManualRequestFeedbackV1(origin:AutonomousWorkOriginV1|undefined,input:Input,now:number):boolean{
 const manual=origin?.manual_request;
 if(!manual)return input.action!=='COMPLETE'||input.manual_execution_evidence===undefined;
 if(!origin?.conditional_window||!Number.isSafeInteger(now)||now>=manual.valid_until_ms)return false;
 if(input.action==='OBSERVE')return input.actual_on<=new Date(now).toISOString().slice(0,10);
 if(input.action==='CANCEL')return true;
 if(input.action!=='COMPLETE'||!input.manual_execution_evidence)return false;
 const e=input.manual_execution_evidence;
 // New current-observed release requires the exact UTC declaration. Legacy
 // date-only reports retain their existing semantics, not execution proof.
 if(manual.release){
  if(!e.completed_at)return false;
  const completed=Date.parse(e.completed_at);
  if(!Number.isSafeInteger(completed)||completed<manual.release.released_at_ms||completed<origin.conditional_window.start_ms||completed>=origin.conditional_window.end_ms||completed>now||input.actual_on!==e.completed_at.slice(0,10))return false;
 }else if(e.completed_at!==undefined)return false;
 const from=new Date(origin.conditional_window.start_ms).toISOString().slice(0,10),until=new Date(origin.conditional_window.end_ms-1).toISOString().slice(0,10);
 return input.actual_on>=from&&input.actual_on<=until&&input.actual_on<=new Date(now).toISOString().slice(0,10)&&e.quantity_unit===manual.quantity_unit&&e.actual_quantity<=manual.requested_quantity;
}
const inspection=z.object({id,actual_on:day,recorded_at:instant});
export type ReviewInspectionV1=z.infer<typeof inspection>;
const eventShape=z.object({id,work_id:id,season_id:id,program_fact_id:id,basis_fact_id:id,at:instant,input:reviewInputV1,inspection:inspection.nullable()}).strict();
export type MeasureReviewEventV1=z.infer<typeof eventShape>;
type Status="OPEN"|"REVIEW_REQUIRED"|"DEFERRED"|"SUPERSEDED"|"CANCELLED"|"COMPLETED_REPORTED";
type State={status:Status;last_id:string|null;pause_id:string|null;recheck_id:string|null;observation_on:string|null};
const blank=():State=>({status:"OPEN",last_id:null,pause_id:null,recheck_id:null,observation_on:null});
const need=(ok:unknown,code:string)=>{if(!ok)throw new SoilWorkHoldV1(409,code);};
function eligibleForRecheck(x:ReviewInspectionV1,pauseAt:string|null,observationOn:string|null,used:ReadonlySet<string>){
 return !!pauseAt&&x.recorded_at>pauseAt&&!!observationOn&&x.actual_on>=observationOn&&!used.has(x.id);
}
export function selectableRecheckInspectionsV1<T extends ReviewInspectionV1>(state:State,events:readonly MeasureReviewEventV1[],inspections:readonly T[]):T[]{
 if(state.status!=="DEFERRED")return [];
 const pause=events.find(e=>e.id===state.pause_id&&e.input.action==="DEFER");
 const used=new Set(events.flatMap(e=>e.input.action==="RECHECK"?[e.input.inspection_id]:[]));
 return inspections.filter(x=>eligibleForRecheck(x,pause?.at??null,state.observation_on,used));
}
export function reduceMeasureReviewV1(rows:readonly MeasureReviewEventV1[]):State{
 let s=blank(),pauseAt:string|null=null,checked:ReviewInspectionV1|null=null,rechecks=new Set<string>();
 for(const ev of rows){
  const i=ev.input,x=ev.inspection;
  need(i.expected_event_id===s.last_id,"MEASURE_REVIEW_VERSION_CHANGED");
  need(!["SUPERSEDED","CANCELLED","COMPLETED_REPORTED"].includes(s.status),"MEASURE_REVIEW_CLOSED");
  switch(i.action){
   case "OBSERVE":
    need(s.status!=="DEFERRED","MEASURE_REVIEW_USE_RECHECK");
    need(i.inspection_id===null?x===null:x?.id===i.inspection_id&&x.actual_on===i.actual_on,"MEASURE_REVIEW_INSPECTION_MISMATCH");
    s.status="REVIEW_REQUIRED";s.observation_on=s.observation_on&&s.observation_on>i.actual_on?s.observation_on:i.actual_on;break;
   case "DEFER":
    need(s.status==="REVIEW_REQUIRED"&&s.observation_on!==null,"MEASURE_REVIEW_OBSERVATION_REQUIRED");
    s.status="DEFERRED";s.pause_id=ev.id;s.recheck_id=null;checked=null;pauseAt=ev.at;break;
   case "RECHECK":
    need(s.status==="DEFERRED"&&i.pause_id===s.pause_id&&x?.id===i.inspection_id&&
      eligibleForRecheck(x!,pauseAt,s.observation_on,rechecks),"MEASURE_RECHECK_NOT_FOR_THIS_PAUSE");
    s.recheck_id=ev.id;checked=x;rechecks.add(i.inspection_id);break;
   case "RESUME":
    need(s.status==="DEFERRED"&&i.pause_id===s.pause_id&&i.recheck_id===s.recheck_id&&!!x&&checked?.id===x.id&&checked.actual_on===x.actual_on&&checked.recorded_at===x.recorded_at,"MEASURE_RECHECK_REQUIRED");
    s.status="OPEN";s.pause_id=s.recheck_id=null;s.observation_on=x!.actual_on;pauseAt=null;break;
   case "KEEP":need(s.status==="REVIEW_REQUIRED","MEASURE_REVIEW_OBSERVATION_REQUIRED");s.status="OPEN";break;
   case "REVISE":
    if(s.status==="DEFERRED"){
     need(!!i.pause_id&&i.pause_id===s.pause_id&&!!i.recheck_id&&i.recheck_id===s.recheck_id&&
       !!x&&checked?.id===x.id&&checked.actual_on===x.actual_on&&checked.recorded_at===x.recorded_at,"MEASURE_RECHECK_REQUIRED");
    }else need(s.status==="REVIEW_REQUIRED"&&!i.pause_id&&!i.recheck_id,"MEASURE_REVIEW_OBSERVATION_REQUIRED");
    s.status="SUPERSEDED";s.pause_id=s.recheck_id=null;break;
   case "CANCEL":s.status="CANCELLED";break;
   case "COMPLETE":need(s.status!=="DEFERRED","MEASURE_RECHECK_REQUIRED");s.status="COMPLETED_REPORTED";break;
  }
  s.last_id=ev.id;
 }
 return s;
}
const fields=(a:Scope)=>[a.tenant_id,a.project_id,a.group_id,a.field_id];
const eventId=(a:Scope,program:string,work:string,request:string)=>"measure_review_"+digest([...fields(a),a.actor_id,program,work,request]);
export async function listMeasureReviewsV1(c:PoolClient,a:Scope,program:string){
 const q=await c.query(`SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'='manager_measure_review_v1'
 AND record_json#>>'{payload,tenant_id}'=$2 AND record_json#>>'{payload,project_id}'=$3 AND record_json#>>'{payload,group_id}'=$4
 AND record_json#>>'{payload,field_id}'=$5 AND record_json#>>'{payload,program_id}'=$6 AND record_json#>>'{payload,actor_id}'=$7
 ORDER BY occurred_at,fact_id LIMIT 501`,[source,...fields(a),program,a.actor_id]);
 need(q.rows.length<=500,"MEASURE_REVIEW_HISTORY_LIMIT");
 const byWork=new Map<string,MeasureReviewEventV1[]>();
 for(const row of q.rows){
  const p=row.record_json?.payload;const e=eventShape.safeParse(p?.event);
  if(!e.success)throw new SoilWorkHoldV1(409,"MEASURE_REVIEW_HISTORY_INVALID");
  const x=e.data,h=byWork.get(x.work_id)??[];
  need(x.id===row.fact_id&&x.id===eventId(a,program,x.work_id,x.input.request_id)&&x.at===new Date(row.occurred_at).toISOString()&&
   p.intent_sha256===digest(x)&&(!h.length||h.at(-1)!.at<x.at),"MEASURE_REVIEW_HISTORY_INVALID");
  h.push(x);byWork.set(x.work_id,h);
 }
 const result=new Map<string,{events:MeasureReviewEventV1[];state:State}>();
 for(const [work,events] of byWork)result.set(work,{events,state:reduceMeasureReviewV1(events)});
 return result;
}
export async function saveMeasureReviewV1(c:PoolClient,a:Scope,program:string,ref:{work_id:string;season_id:string;program_fact_id:string;basis_fact_id:string},
 input:Input,history:MeasureReviewEventV1[],evidence:ReviewInspectionV1|null,check:()=>Promise<void>){
 const key=eventId(a,program,ref.work_id,input.request_id),same=history.find(x=>x.id===key);
 if(same){need(digest(same.input)===digest(input),"MEASURE_REVIEW_REQUEST_CONFLICT");await check();return same;}
 const now=new Date((await c.query("SELECT clock_timestamp() AS now")).rows[0]?.now).getTime(),prev=history.at(-1);
 need(Number.isSafeInteger(now)&&now>0,"MEASURE_REVIEW_CLOCK_INVALID");
 const e=eventShape.parse({...ref,id:key,at:new Date(Math.max(now,prev?Date.parse(prev.at)+1:now)).toISOString(),input,inspection:evidence});
 reduceMeasureReviewV1([...history,e]);await check();
 const result=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",
  [key,e.at,source,JSON.stringify({type:"manager_measure_review_v1",payload:{...a,program_id:program,event:e,intent_sha256:digest(e),action_authority:false}})]);
 need(result.rows.length===1,"MEASURE_REVIEW_REQUEST_CONFLICT");
 await check();return e;
}
