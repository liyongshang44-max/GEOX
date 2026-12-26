import type {PoolClient} from "pg";
import {z} from "zod";
import {digest} from "../field/soil_csv_p2_v1.js";
import {readPreseasonSoilWorkV1,SoilWorkHoldV1,type ManagerWorkPortsV1} from "./preseason_soil_work_store_v1.js";
import type {ProgramFactV1} from "./manager_field_program_v1.js";
type Scope=Parameters<typeof readPreseasonSoilWorkV1>[1];
type Work=Awaited<ReturnType<typeof readPreseasonSoilWorkV1>>[number];
const source="manager/field-program/production-measure-feedback/v1";
const id=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const label=z.string().min(1).max(1000).refine(v=>v===v.trim()&&!/[\x00-\x1f\x7f]/.test(v));
const schema=z.object({successor_work_fact_id:id,decision:z.enum(["REVISE","MAINTAIN"]),reason:label,manager_reported_result:label}).strict();
function need(ok:unknown,code:string,status:400|404|409=409):asserts ok{if(!ok)throw new SoilWorkHoldV1(status,code);}
const same=(a:unknown,b:unknown)=>digest(a)===digest(b);
const relevant=(w:Work)=>({measure:w.draft.production_measure,window:w.draft.declared_work_window??null,resources:w.draft.declared_resource_need??null,responsible_party:w.draft.responsible_party,resource_anchor_field_id:w.draft.resource_anchor_field_id??null,resource_source_fact_id:w.draft.resource_source_fact_id??null});
const decisionFields=(p:ProgramFactV1["payload"])=>({goal_profile:p.goal_profile,targets:p.targets??null,constraints:p.constraints,budget:p.budget??null,variety_code:p.variety_code??null});
export async function recordProductionMeasureFeedbackV1(c:PoolClient,a:Scope,program:string,workId:string,raw:unknown,ports:ManagerWorkPortsV1,write:boolean,knownWorks?:Work[]){
 ports.check();
 const scope=[a.tenant_id,a.project_id,a.group_id,a.field_id];
 if(write)need((await c.query("SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE",scope)).rowCount===1,"NOT_FOUND",404);
 const works=knownWorks??await readPreseasonSoilWorkV1(c,a,program,ports,"PRODUCTION");
 const old=works.find(w=>w.fact_id===workId);need(old&&old.draft.production_measure,"NOT_FOUND",404);
 const key="fop_measure_feedback_"+digest([...scope,a.actor_id,program,workId]);
 const rows=(await c.query("SELECT occurred_at,record_json FROM public.facts WHERE fact_id=$1 AND source=$2 AND record_json->>'type'='field_program_note_v1' AND record_json#>>'{payload,tenant_id}'=$3 AND record_json#>>'{payload,project_id}'=$4 AND record_json#>>'{payload,group_id}'=$5 AND record_json#>>'{payload,field_id}'=$6 AND record_json#>>'{payload,program_id}'=$7 AND record_json#>>'{payload,author_id}'=$8 LIMIT 2",[key,source,...scope,program,a.actor_id])).rows;
 need(rows.length<=1,"WORK_FEEDBACK_AMBIGUOUS");
 const stored=rows[0]?.record_json?.payload;
 if(!write&&!stored)return null;
 const parsed=schema.safeParse(write?raw:stored?.feedback_intent);need(parsed.success,"MEASURE_FEEDBACK_INVALID",write?400:409);
 const i=parsed.data;
 if(stored)need(same(i,stored.feedback_intent),"WORK_FEEDBACK_CONFLICT");
 const next=works.find(w=>w.fact_id===i.successor_work_fact_id);
 if(write)need(!old.draft.autonomous_creation&&!next?.draft.autonomous_creation,"AUTONOMOUS_REFERENCE_NOT_MANAGER_EXECUTION");
 need(next&&next.fact_id!==old.fact_id&&next.draft.production_measure?.kind===old.draft.production_measure.kind&&next.draft.season_id===old.draft.season_id&&Date.parse(next.created_at)>Date.parse(old.created_at),"MEASURE_FEEDBACK_SUCCESSOR_INVALID");
 const op=await ports.exact(program,old.draft.program_fact_id) as ProgramFactV1,np=await ports.exact(program,next.draft.program_fact_id) as ProgramFactV1;
 need(op.payload.season_id===np.payload.season_id&&op.payload.crop_code===np.payload.crop_code&&(op.fact_id===np.fact_id||(np.payload.revision?.previous_fact_id===op.fact_id&&np.payload.revision?.edited_by===a.actor_id)),"MEASURE_FEEDBACK_PROGRAM_MISMATCH");
 const changed=!same(relevant(old),relevant(next))||!same(decisionFields(op.payload),decisionFields(np.payload));
 need(i.decision===(changed?"REVISE":"MAINTAIN"),"WORK_FEEDBACK_DECISION_MISMATCH");
 const resourceReference=next.draft.resource_source_fact_id?{resource_anchor_field_id:next.draft.resource_anchor_field_id??null,resource_source_fact_id:next.draft.resource_source_fact_id}:{};
 const feedback={work_id:workId,successor_work_fact_id:next.fact_id,baseline_program_fact_id:op.fact_id,baseline_basis_fact_id:old.draft.basis_fact_id,successor_program_fact_id:np.fact_id,successor_basis_fact_id:next.draft.basis_fact_id,...resourceReference,decision:i.decision,reason:i.reason,manager_reported_result:i.manager_reported_result,status:"MANAGER_FEEDBACK_RECORDED",result_semantics:"MANAGER_DECLARATION_NOT_EXECUTION_ACCEPTANCE",execution:"NOT_ESTABLISHED",scientific_qualification:"NOT_ESTABLISHED",action_authority:false,test_only:true,production_eligible:false};
 if(stored){need(stored.note_id===key&&stored.season_id===old.draft.season_id&&stored.note===i.reason&&Date.parse(rows[0].occurred_at instanceof Date?rows[0].occurred_at.toISOString():rows[0].occurred_at)===stored.created_ts&&same(stored.feedback,feedback),"WORK_FEEDBACK_STORED_INTEGRITY");ports.check();return {fact_id:key,feedback,idempotent_replay:true};}
 need((await ports.current(program)).fact_id===np.fact_id,"WORK_FEEDBACK_SUCCESSOR_STALE");
 need(ports.assertCurrentMeasure,"WORK_MEASURE_CURRENT_CHECK_UNAVAILABLE");await ports.assertCurrentMeasure(next.draft);
 const now=new Date((await c.query("SELECT clock_timestamp() AS now")).rows[0].now);
 need(now.getTime()>=Date.parse(next.created_at),"WORK_FEEDBACK_CLOCK_INVALID");
 const record={type:"field_program_note_v1",payload:{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,program_id:program,season_id:old.draft.season_id,note_id:key,title:"Production measure management feedback",note:i.reason,tags:["production_measure_feedback"],author_id:a.actor_id,created_ts:now.getTime(),updated_ts:null,feedback_intent:i,feedback}};
 ports.check();const inserted=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",[key,now.toISOString(),source,JSON.stringify(record)]);
 need(inserted.rowCount===1,"WORK_FEEDBACK_CONFLICT");ports.check();return {fact_id:key,feedback,idempotent_replay:false};
}
