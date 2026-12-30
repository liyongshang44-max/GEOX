import { createHash, randomUUID } from "node:crypto";
import {fieldProgramGoalProfileV1Schema as goals,programPriorityKeysV1,type FieldProgramV1} from "@geox/contracts";
import type { PoolClient } from "pg";
import { z } from "zod";
import type { ManagerAuthorityV1 } from "../../auth/manager_authority_v1.js";
import {validManagerPolygonV1} from "../field/manager_polygon_v1.js";
import {currentManagerCropSkillV1} from "./manager_crop_skill_v1.js";
import {builtinCropSkillV1,type CropSkillSnapshotV1} from "../../../../../packages/crop-skills/src/index.js";
import {loadManagerNativeReviewBasisV1} from "../../routes/manager_native_review_v1.js";

const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const amount = z.number().finite().nonnegative().nullable();
const yieldTargetBasis = z.object({product_type:id,moisture_pct:z.number().finite().min(0).lt(100).nullable(),semantics:z.literal("MANAGER_DECLARED_PRODUCTION_TARGET")}).strict();
const targets = z.object({yield_kg_per_ha: amount, seasonal_irrigation_mm: amount,planned_area_ha:z.number().finite().positive().max(1e9).nullable().optional(),yield_target_basis:yieldTargetBasis.optional()}).strict().superRefine((t,ctx)=>{
 if(t.yield_target_basis&&(t.yield_kg_per_ha===null||t.yield_kg_per_ha<=0||t.yield_kg_per_ha>1e9))ctx.addIssue({code:z.ZodIssueCode.custom,message:"PRODUCTION_TARGET_POSITIVE_YIELD_REQUIRED"});
});
function assertYieldTargetCrop(t:z.infer<typeof targets>,skill:Pick<CropSkillSnapshotV1,"products">|null,production:boolean){
 const basis=t.yield_target_basis;
 if(production&&!basis)throw new ProgramHoldV1(400,"PRODUCTION_TARGET_BASIS_REQUIRED");
 if(basis&&!skill?.products.some(p=>p.product_type===basis.product_type))throw new ProgramHoldV1(400,"PRODUCTION_TARGET_CROP_MISMATCH");
}
const constraints = z.object({
  forbid_pesticide_classes: z.array(id).max(100),
  forbid_fertilizer_types: z.array(id).max(100),
  max_irrigation_mm_per_day: amount,
  manual_approval_required_for: z.array(id).max(100),
  allow_night_irrigation: z.boolean(),
}).strict();
const budget = z.object({max_cost_total: amount, currency: z.string().regex(/^[A-Z]{3}$/)}).strict().nullable();
const editable = z.object({goal_profile: goals, targets, constraints, budget,variety_code:id.nullable().optional()}).strict();
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(x=>Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x);
const plannedPeriod=z.object({start_date:date,end_date:date}).strict().refine(x=>x.start_date<=x.end_date);
const managerReportedStage=z.string().trim().min(1).max(80).regex(/^[^\x00-\x1f\x7f]+$/u);
// Separate optional actual sowing declaration from the season period. A
// manager-reported date/range is not a verified agronomic observation.
const managerReportedSowingRange=z.object({earliest_date:date,latest_date:date}).strict().refine(x=>x.earliest_date<=x.latest_date);
const activeSeasonIntake=z.object({start_date:date,end_date:date,manager_reported_stage:managerReportedStage.optional(),manager_reported_sowing:managerReportedSowingRange.optional()}).strict().refine(x=>x.start_date<x.end_date&&(!x.manager_reported_sowing||(x.manager_reported_sowing.earliest_date>=x.start_date&&x.manager_reported_sowing.latest_date<=x.end_date)));
export const managerProgramCreateV1 = editable.extend({request_id:id, season_id:id, crop_code:id, name:z.string().trim().min(1).max(256),crop_review_id:id.optional(),create_planned_season:z.literal(true).optional(),planned_season_period:plannedPeriod.optional(),active_season_intake:activeSeasonIntake.optional(),selection_reason:z.string().trim().min(1).max(1000).optional(),business_objective:z.enum(["IMPROVE_PROFIT","ACHIEVE_PRODUCTION_TARGET"]).optional()}).strict();
export const managerProgramEditV1 = editable.extend({expected_fact_id:id,revision_reason:z.string().trim().min(1).max(1000).optional(),manager_reported_sowing:managerReportedSowingRange.nullable().optional()}).strict();
// Pending goals are not a field_program_v1 and have no season identifier.
// No raw program/decision/operating/worker consumer can treat them as a plan.
export const managerProgramIntentCreateV1=editable.extend({intent_only:z.literal(true),request_id:id,crop_code:id,name:z.string().trim().min(1).max(256)}).strict();
export const managerProgramIntentBindV1=z.object({bind_intent:z.literal(true),expected_fact_id:id,season_id:id,create_planned_season:z.literal(true).optional(),planned_season_period:plannedPeriod.optional(),active_season_intake:activeSeasonIntake.optional()}).strict();
type IntentCreate=z.infer<typeof managerProgramIntentCreateV1>;
type IntentBinding={program_id:string;expected_fact_id:string};
const intentSource="manager/field-program-intent/v1",intentType="field_program_intent_only_v1";
export type ManagerProgramIntentFactV1={fact_id:string;occurred_at:string;source:typeof intentSource;payload:Omit<IntentCreate,"intent_only">&{tenant_id:string;project_id:string;group_id:string;field_id:string;actor_id:string;program_id:string;status:"INTENT_ONLY";crop_skill_snapshot?:CropSkillSnapshotV1;action_authority:false;production_eligible:false;test_only:true;grant_source_ref:ManagerAuthorityV1["grant_source_ref"]}};


export class ProgramHoldV1 extends Error {
  constructor(readonly status: 400|404|409|503, code:string) { super(code); }
}
export type ProgramFactV1 = { fact_id:string; occurred_at:string; source:string; payload:FieldProgramV1["payload"] & {name?:string|null;intent_predecessor_fact_id?:string} };
const predicate = `record_json->>'type'='field_program_v1'
 AND record_json#>>'{payload,tenant_id}'=$1
 AND record_json#>>'{payload,project_id}'=$2
 AND record_json#>>'{payload,group_id}'=$3
 AND record_json#>>'{payload,field_id}'=$4
 AND record_json#>>'{payload,program_id}'=$5`;
const scope = (a:ManagerAuthorityV1) => [a.tenant_id,a.project_id,a.group_id,a.field_id];
const programIdentity=(a:ManagerAuthorityV1,request:string)=>"prg_r2_"+createHash("sha256").update(JSON.stringify([...scope(a),a.actor_id,request])).digest("hex");
const intentPredicate=predicate.replace("'field_program_v1'","'"+intentType+"'")+" AND source='"+intentSource+"'";
const anyProgramPredicate=predicate.replace("='field_program_v1'"," IN ('field_program_v1','"+intentType+"')");
function intentGoals(p:ManagerProgramIntentFactV1["payload"]):IntentCreate{
 return managerProgramIntentCreateV1.parse({intent_only:true,request_id:p.request_id,crop_code:p.crop_code,name:p.name,goal_profile:p.goal_profile,targets:p.targets,constraints:p.constraints,budget:p.budget,...(p.variety_code===undefined?{}:{variety_code:p.variety_code})});
}
function readIntentRow(row:any,a:ManagerAuthorityV1):ManagerProgramIntentFactV1{
 const p=row.record_json?.payload;
 if(row.record_json?.type!==intentType||row.source!==intentSource||!id.safeParse(row.fact_id).success||!p||
  ![p.tenant_id,p.project_id,p.group_id,p.field_id].every((x,i)=>x===scope(a)[i])||p.actor_id!==a.actor_id||
  p.status!=="INTENT_ONLY"||p.test_only!==true||p.action_authority!==false||p.production_eligible!==false||
  typeof p.request_id!=="string"||p.program_id!==programIdentity(a,p.request_id)||
  ["season_id","start_date","end_date","manager_reported_sowing","manager_reported_stage","execution_policy"].some(k=>Object.hasOwn(p,k)))throw new ProgramHoldV1(409,"PROGRAM_INTENT_FACT_INVALID");
 intentGoals(p);
 return {fact_id:row.fact_id,occurred_at:new Date(row.occurred_at).toISOString(),source:intentSource,payload:p};
}
async function readIntent(c:PoolClient,a:ManagerAuthorityV1,program:string,expected:string){
 const rows=(await c.query(`SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE ${intentPredicate} AND record_json#>>'{payload,actor_id}'=$6 ORDER BY occurred_at DESC,fact_id DESC LIMIT 2`,[...scope(a),program,a.actor_id])).rows;
 if(rows.length!==1)throw new ProgramHoldV1(rows.length?409:404,rows.length?"PROGRAM_INTENT_AMBIGUOUS":"NOT_FOUND");
 const item=readIntentRow(rows[0],a);if(item.fact_id!==expected)throw new ProgramHoldV1(409,"PROGRAM_INTENT_VERSION_CONFLICT");
 return item;
}
export async function listManagerPendingProgramIntentsV1(c:PoolClient,a:ManagerAuthorityV1){
 const rows=(await c.query(`SELECT i.fact_id,i.occurred_at,i.source,i.record_json FROM public.facts i WHERE i.source=$5 AND i.record_json->>'type'=$6
 AND i.record_json#>>'{payload,tenant_id}'=$1 AND i.record_json#>>'{payload,project_id}'=$2 AND i.record_json#>>'{payload,group_id}'=$3 AND i.record_json#>>'{payload,field_id}'=$4 AND i.record_json#>>'{payload,actor_id}'=$7
 AND NOT EXISTS(SELECT 1 FROM public.facts p WHERE p.record_json->>'type'='field_program_v1' AND p.record_json#>>'{payload,tenant_id}'=$1 AND p.record_json#>>'{payload,project_id}'=$2 AND p.record_json#>>'{payload,group_id}'=$3 AND p.record_json#>>'{payload,field_id}'=$4 AND p.record_json#>>'{payload,program_id}'=i.record_json#>>'{payload,program_id}')
 ORDER BY i.occurred_at DESC,i.fact_id DESC LIMIT 101`,[...scope(a),intentSource,intentType,a.actor_id])).rows;
 if(rows.length>100)throw new ProgramHoldV1(409,"PROGRAM_INTENT_LIST_LIMIT");
 const items=rows.map(r=>readIntentRow(r,a));
 if(new Set(items.map(r=>r.payload.program_id)).size!==items.length)throw new ProgramHoldV1(409,"PROGRAM_INTENT_AMBIGUOUS");
 return items;
}
export async function createManagerProgramIntentV1(c:PoolClient,a:ManagerAuthorityV1,input:IntentCreate,assertCurrent:()=>void){
 const b=managerProgramIntentCreateV1.parse(input);if(!a.field_id)throw new ProgramHoldV1(404,"NOT_FOUND");
 const skill=await currentManagerCropSkillV1(c,a,b.crop_code);assertYieldTargetCrop(b.targets,skill,false);
 await lockField(c,a);assertCurrent();
 const programId=programIdentity(a,b.request_id);
 if((await c.query(`SELECT fact_id FROM public.facts WHERE ${anyProgramPredicate} LIMIT 1`,[...scope(a),programId])).rows.length)throw new ProgramHoldV1(409,"PROGRAM_REQUEST_ALREADY_USED");
 const now=new Date((await c.query("SELECT clock_timestamp() AS now")).rows[0].now).toISOString(),fact_id=randomUUID();
 const {intent_only,...goals}=b;
 const payload:ManagerProgramIntentFactV1["payload"]={...goals,tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,actor_id:a.actor_id,program_id:programId,status:"INTENT_ONLY",...(skill?{crop_skill_snapshot:skill}:{}),action_authority:false,production_eligible:false,test_only:true,grant_source_ref:a.grant_source_ref};
 assertCurrent();
 const result=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) RETURNING fact_id",[fact_id,now,intentSource,JSON.stringify({type:intentType,payload})]);
 if(result.rowCount!==1)throw new ProgramHoldV1(409,"PROGRAM_INTENT_APPEND_FAILED");
 return {fact_id,occurred_at:now,source:intentSource,payload} satisfies ManagerProgramIntentFactV1;
}
export async function prepareManagerProgramIntentBindV1(c:PoolClient,a:ManagerAuthorityV1,program:string,body:z.infer<typeof managerProgramIntentBindV1>){
 const b=managerProgramIntentBindV1.parse(body);
 const intent=await readIntent(c,a,program,b.expected_fact_id),{intent_only,...goals}=intentGoals(intent.payload);
 const {bind_intent,expected_fact_id,...period}=b;
 return {input:managerProgramCreateV1.parse({...goals,...period}),binding:{program_id:program,expected_fact_id} satisfies IntentBinding};
}

function rowProgram(row:any):ProgramFactV1 {
  const p=row.record_json?.payload;
  const timestamp = new Date(row.occurred_at).toISOString();
  if (!p || !id.safeParse(p.program_id).success || !id.safeParse(p.season_id).success || !id.safeParse(p.crop_code).success ||
      !goals.safeParse(p.goal_profile).success || !Number.isFinite(p.created_ts) || !Number.isFinite(p.updated_ts))
    throw new ProgramHoldV1(409,"PROGRAM_FACT_INVALID");
  return {fact_id:String(row.fact_id),occurred_at:timestamp,source:String(row.source),payload:p};
}
export async function readExactManagerProgramV1(c:PoolClient,a:ManagerAuthorityV1,programId:string,factId:string) {
  const q=await c.query(`SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE ${predicate} AND fact_id=$6 LIMIT 2`,[...scope(a),programId,factId]);
  if(q.rows.length!==1)throw new ProgramHoldV1(404,"NOT_FOUND");
  return rowProgram(q.rows[0]);
}
export async function readCurrentManagerProgramV1(c:PoolClient,a:ManagerAuthorityV1,programId:string) {
  const q=await c.query(`SELECT fact_id,occurred_at,source,record_json FROM public.facts WHERE ${predicate} ORDER BY occurred_at DESC, fact_id DESC LIMIT 2`,[...scope(a),programId]);
  if(!q.rows.length)throw new ProgramHoldV1(404,"NOT_FOUND");
  if(q.rows.length>1 && new Date(q.rows[0].occurred_at).getTime()===new Date(q.rows[1].occurred_at).getTime())
    throw new ProgramHoldV1(409,"PROGRAM_VERSION_AMBIGUOUS");
  return rowProgram(q.rows[0]);
}
export async function listManagerProgramInputsV1(c:PoolClient,a:ManagerAuthorityV1) {
  const fields=await c.query("SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4",scope(a));
  if(fields.rows.length!==1)throw new ProgramHoldV1(404,"NOT_FOUND");
  const seasons=await c.query("SELECT season_id,crop,start_date::text AS start_date,end_date::text AS end_date,status,updated_ts_ms::text AS updated_ts_ms FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 ORDER BY season_id LIMIT 101",[a.tenant_id,a.field_id]);
  if(seasons.rows.length>100)throw new ProgramHoldV1(409,"PROGRAM_SEASON_LIST_LIMIT");
  const rows=await c.query(`SELECT DISTINCT record_json#>>'{payload,program_id}' AS program_id FROM public.facts
    WHERE record_json->>'type'='field_program_v1' AND source='manager/field-program/v1'
    AND record_json#>>'{payload,tenant_id}'=$1 AND record_json#>>'{payload,project_id}'=$2
    AND record_json#>>'{payload,group_id}'=$3 AND record_json#>>'{payload,field_id}'=$4
    ORDER BY program_id LIMIT 101`,scope(a));
  if(rows.rows.length>100)throw new ProgramHoldV1(409,"PROGRAM_LIST_LIMIT");
  const programs:ProgramFactV1[]=[];
  for(const row of rows.rows){
    if(!id.safeParse(row.program_id).success)throw new ProgramHoldV1(409,"PROGRAM_FACT_INVALID");
    programs.push(await readCurrentManagerProgramV1(c,a,row.program_id));
  }
  return {field_id:a.field_id,seasons:seasons.rows,programs};
}

// An intake declaration is display-only. Exact native season version and
// scoped fact must match; never project it into agronomic crop context.
export async function listManagerActiveSeasonThermalDeclarationsV1(c:PoolClient,a:ManagerAuthorityV1) {
  const rows=await c.query(`SELECT s.season_id,s.start_date::text AS start_date,s.end_date::text AS end_date,f.record_json#>>'{payload,manager_reported_stage}' AS stage,f.record_json#>'{payload,manager_reported_sowing}' AS sowing
    FROM public.field_season_index_v1 s JOIN public.facts f ON f.record_json#>>'{entity,season_id}'=s.season_id
    WHERE s.tenant_id=$1 AND s.field_id=$4 AND s.status='ACTIVE' AND f.source='control'
    AND f.record_json->>'type'='field_season_upserted_v1'
    AND f.record_json#>>'{entity,tenant_id}'=$1 AND f.record_json#>>'{entity,field_id}'=$4
    AND f.record_json#>>'{payload,project_id}'=$2 AND f.record_json#>>'{payload,group_id}'=$3
    AND f.record_json#>>'{payload,intake_semantics}'='TEST_ONLY_MANAGER_REPORTED_ACTIVE_SEASON'
    AND f.record_json#>>'{payload,status}'='ACTIVE'
    AND f.record_json#>>'{payload,crop}'=s.crop
    AND f.record_json#>>'{payload,start_date}'=s.start_date::text
    AND f.record_json#>>'{payload,end_date}'=s.end_date::text
    AND f.record_json#>>'{payload,updated_ts_ms}'=s.updated_ts_ms::text
    ORDER BY s.season_id,f.fact_id LIMIT 101`,scope(a));
  if(rows.rows.length>100)throw new ProgramHoldV1(409,"PROGRAM_SEASON_LIST_LIMIT");
  const ids=new Set<string>();const duplicates=new Set<string>();
  for(const r of rows.rows){if(ids.has(r.season_id))duplicates.add(r.season_id);ids.add(r.season_id);}
  const admitted=rows.rows.filter(r=>!duplicates.has(r.season_id)&&(r.stage===null||managerReportedStage.safeParse(r.stage).success));
  // Stage and sowing are separate optional manager declarations; neither
  // is scientific evidence. An absent stage must not discard a valid sow date.
  const stages=Object.fromEntries(admitted.filter(r=>managerReportedStage.safeParse(r.stage).success).map(r=>[r.season_id,r.stage])) as Record<string,string>;
  const sowing:Record<string,z.infer<typeof managerReportedSowingRange>>=Object.create(null);
  for(const r of admitted){
    const parsed=managerReportedSowingRange.safeParse(r.sowing);
    if(parsed.success&&parsed.data.earliest_date>=r.start_date&&parsed.data.latest_date<=r.end_date)sowing[r.season_id]=parsed.data;
  }
  return {stages,sowing};
}
// Preserve the existing display-only stage read contract.
export async function listManagerActiveSeasonDeclarationsV1(c:PoolClient,a:ManagerAuthorityV1){
  return (await listManagerActiveSeasonThermalDeclarationsV1(c,a)).stages;
}

async function lockField(c:PoolClient,a:ManagerAuthorityV1) {
  const q=await c.query("SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE",scope(a));
  if(q.rows.length!==1)throw new ProgramHoldV1(404,"NOT_FOUND");
}
async function assertSeason(c:PoolClient,a:ManagerAuthorityV1,season:string,crop:string) {
  const q=await c.query("SELECT crop,status FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3 FOR SHARE",[a.tenant_id,a.field_id,season]);
  if(q.rows.length!==1 || q.rows[0].crop!==crop)throw new ProgramHoldV1(409,"PROGRAM_SEASON_CROP_NOT_BOUND");
  // Closing a season pins its original plan version for historical/operating
  // records. Ordinary planning cannot create or revise that historical plan.
  if(!["PLANNED","ACTIVE"].includes(q.rows[0].status))throw new ProgramHoldV1(409,"PROGRAM_SEASON_NOT_OPEN");
}
export async function additionalFieldFirstSeasonReadyV1(c:PoolClient,a:ManagerAuthorityV1){
  const q=await c.query(`SELECT f.geojson_json, p.polygon_geojson_json,
    EXISTS(SELECT 1 FROM public.field_season_index_v1 s WHERE s.tenant_id=f.tenant_id AND s.field_id=f.field_id) AS has_season,
    EXISTS(SELECT 1 FROM public.facts x WHERE x.source='manager/field-program/v1' AND x.record_json->>'type'='field_program_v1'
      AND x.record_json#>>'{payload,tenant_id}'=$1 AND x.record_json#>>'{payload,project_id}'=$2
      AND x.record_json#>>'{payload,group_id}'=$3 AND x.record_json#>>'{payload,field_id}'=$4) AS has_program
    FROM public.field_index_v1 f JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id
    WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4`,scope(a));
  if(q.rows.length!==1)return false;
  const r=q.rows[0];
  try{
    const parse=(v:unknown)=>typeof v==="string"?JSON.parse(v):v;
    const boundary=parse(r.polygon_geojson_json),index=parse(r.geojson_json);
    return !r.has_season&&!r.has_program&&validManagerPolygonV1(boundary)&&validManagerPolygonV1(index)&&
      boundary.type===index.type&&JSON.stringify(boundary.coordinates)===JSON.stringify(index.coordinates);
  }catch{return false;}
}
export async function additionalFieldNextSeasonReadyV1(c:PoolClient,a:ManagerAuthorityV1,prior:string){
 const q=await c.query(`SELECT f.geojson_json,p.polygon_geojson_json FROM public.field_index_v1 f JOIN public.field_polygon_v1 p ON p.tenant_id=f.tenant_id AND p.field_id=f.field_id
 WHERE f.tenant_id=$1 AND f.project_id=$2 AND f.group_id=$3 AND f.field_id=$4`,scope(a));
 if(q.rows.length!==1)return null;
 try{
  const parse=(v:unknown)=>typeof v==="string"?JSON.parse(v):v;
  const boundary=parse(q.rows[0].polygon_geojson_json),index=parse(q.rows[0].geojson_json);
  if(!validManagerPolygonV1(boundary)||!validManagerPolygonV1(index)||boundary.type!==index.type||JSON.stringify(boundary.coordinates)!==JSON.stringify(index.coordinates))return null;
 }catch{return null;}
 const rows=(await listManagerProgramInputsV1(c,a));
 if(!rows.seasons.length||rows.seasons.some(x=>x.status!=="CLOSED"||!x.start_date||!x.end_date||x.start_date>x.end_date))return null;
 const latest=[...rows.seasons].sort((a,b)=>b.end_date!.localeCompare(a.end_date!));
 const last=latest[0];
 if(last.season_id!==prior||latest[1]?.end_date===last.end_date||rows.programs.filter(x=>x.payload.season_id===prior).length!==1)return null;
 return last.end_date!;
}
async function assertAdditionalDraftSeason(c:PoolClient,a:ManagerAuthorityV1,season:string,crop:string,create:boolean){
 const row=await c.query("SELECT crop,status FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3 FOR SHARE",[a.tenant_id,a.field_id,season]);
 if(row.rows.length!==1||row.rows[0].crop!==crop||!["ACTIVE","PLANNED"].includes(row.rows[0].status))
   throw new ProgramHoldV1(409,"ADDITIONAL_FIELD_OPEN_SEASON_REQUIRED");
 if(create){
  const matches=(await listManagerProgramInputsV1(c,a)).programs.some(x=>x.payload.season_id===season);
  if(matches)throw new ProgramHoldV1(409,"ADDITIONAL_FIELD_SEASON_ALREADY_HAS_PLAN");
 }
}
async function append(c:PoolClient,a:ManagerAuthorityV1,p:ProgramFactV1["payload"],previous:string|null,assertCurrent:()=>void,revisionReason?:string):Promise<ProgramFactV1> {
  const clock=await c.query("SELECT clock_timestamp() AS now");
  const now=new Date(clock.rows[0].now);
  const ts=now.getTime(),fact_id=randomUUID();
  if(!Number.isFinite(ts) || (previous!==null && ts<=p.updated_ts))throw new ProgramHoldV1(409,"PROGRAM_CLOCK_NOT_ADVANCING");
  const payload={...p,created_ts:previous===null?ts:p.created_ts,updated_ts:ts,revision:{
    previous_fact_id:previous,edited_by:a.actor_id,edited_at:now.toISOString(),grant_source_ref:a.grant_source_ref,
    ...(revisionReason===undefined?{}:{reason:revisionReason}),
  }};
  assertCurrent();
  const q=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) RETURNING fact_id",
    [fact_id,now.toISOString(),"manager/field-program/v1",JSON.stringify({type:"field_program_v1",payload})]);
  if(q.rowCount!==1)throw new ProgramHoldV1(409,"PROGRAM_APPEND_FAILED");
  return {fact_id,occurred_at:now.toISOString(),source:"manager/field-program/v1",payload};
}
export async function createManagerProgramV1(c:PoolClient,a:ManagerAuthorityV1,input:z.infer<typeof managerProgramCreateV1>,assertCurrent:()=>void,assertReviewCurrent?:()=>void,assertSeasonCreateCurrent?:()=>void,seasonGrantSource?:ManagerAuthorityV1["grant_source_ref"],assertActiveIntakeCurrent?:()=>void,additionalDraftOnly=false,additionalFirstSeason=false,additionalNextSeason?:string,intentBinding?:IntentBinding) {
  if(!a.field_id)throw new ProgramHoldV1(404,"NOT_FOUND");
  const b=managerProgramCreateV1.parse(input);
  const intake=b.active_season_intake;
  if(intake&&(!assertActiveIntakeCurrent||b.create_planned_season||b.planned_season_period||b.crop_review_id))
    throw new ProgramHoldV1(400,"ACTIVE_SEASON_INTAKE_NOT_ADMITTED");
  assertActiveIntakeCurrent?.();
  const createsSeason=!!(b.create_planned_season||intake);
  if(b.planned_season_period&&(!b.create_planned_season||b.crop_review_id))throw new ProgramHoldV1(400,"PLANNED_SEASON_PERIOD_CONFLICT");
  if(b.create_planned_season&&!b.crop_review_id&&!b.planned_season_period)throw new ProgramHoldV1(400,"PLANNED_SEASON_PERIOD_REQUIRED");
  if((b.selection_reason||b.business_objective)&&!b.crop_review_id)throw new ProgramHoldV1(400,"CROP_SELECTION_REASON_REVIEW_REQUIRED");
  if(b.business_objective==="ACHIEVE_PRODUCTION_TARGET"&&!b.selection_reason)throw new ProgramHoldV1(400,"PRODUCTION_TARGET_REASON_REQUIRED");
  const skill=await currentManagerCropSkillV1(c,a,b.crop_code);
  assertYieldTargetCrop(b.targets,skill,b.business_objective==="ACHIEVE_PRODUCTION_TARGET");
  if(b.targets.yield_target_basis&&b.crop_review_id&&b.business_objective!=="ACHIEVE_PRODUCTION_TARGET")throw new ProgramHoldV1(400,"PRODUCTION_TARGET_OBJECTIVE_REQUIRED");
  await lockField(c,a);
  const programId=programIdentity(a,b.request_id);
  if(intentBinding){
    if(intentBinding.program_id!==programId||b.crop_review_id||b.selection_reason||b.business_objective)throw new ProgramHoldV1(409,"PROGRAM_INTENT_BINDING_INVALID");
    const retained=await readIntent(c,a,programId,intentBinding.expected_fact_id);
    // Re-read the exact previous immutable goals under the same field lock.
    const {intent_only,...goals}=intentGoals(retained.payload);
    if(JSON.stringify(managerProgramCreateV1.parse({...goals,season_id:b.season_id,...(b.create_planned_season?{create_planned_season:true}:{}),...(b.planned_season_period?{planned_season_period:b.planned_season_period}:{}),...(b.active_season_intake?{active_season_intake:b.active_season_intake}:{})}))!==JSON.stringify(b))throw new ProgramHoldV1(409,"PROGRAM_INTENT_GOALS_CHANGED");
    if(!createsSeason){
      const row=(await c.query("SELECT crop,status,start_date::text AS start_date,end_date::text AS end_date FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3 FOR SHARE",[a.tenant_id,a.field_id,b.season_id])).rows;
      if(row.length!==1||row[0].crop!==b.crop_code||!["PLANNED","ACTIVE"].includes(row[0].status)||!plannedPeriod.safeParse({start_date:row[0].start_date,end_date:row[0].end_date}).success)throw new ProgramHoldV1(409,"PROGRAM_INTENT_REQUIRES_REAL_SEASON_PERIOD");
      if((await listManagerProgramInputsV1(c,a)).programs.some(p=>p.payload.season_id===b.season_id))throw new ProgramHoldV1(409,"PROGRAM_INTENT_SEASON_ALREADY_HAS_PLAN");
    }
  }
  if(createsSeason&&(!assertSeasonCreateCurrent||!seasonGrantSource))throw new ProgramHoldV1(409,"PLANNED_SEASON_CREATE_AUTHORITY_REQUIRED");
  if(additionalFirstSeason){
    if(b.crop_review_id||(!intake&&!b.create_planned_season))
      throw new ProgramHoldV1(409,"ADDITIONAL_FIELD_FIRST_PLANNED_SEASON_ONLY");
    if(!await additionalFieldFirstSeasonReadyV1(c,a))throw new ProgramHoldV1(409,"ADDITIONAL_FIELD_FIRST_SEASON_REQUIRES_BOUNDARY_AND_EMPTY_FIELD");
  }else if(additionalNextSeason){
    if(intake||b.crop_review_id||!b.create_planned_season||!b.planned_season_period)throw new ProgramHoldV1(409,"ADDITIONAL_FIELD_NEXT_PLANNED_SEASON_ONLY");
    const priorEnd=await additionalFieldNextSeasonReadyV1(c,a,additionalNextSeason);
    if(!priorEnd||b.planned_season_period.start_date<=priorEnd)throw new ProgramHoldV1(409,"ADDITIONAL_FIELD_NEXT_SEASON_REQUIRES_CLOSED_PRIOR");
  }else if(additionalDraftOnly){
    if(createsSeason||b.crop_review_id)throw new ProgramHoldV1(409,"ADDITIONAL_FIELD_OPEN_SEASON_REQUIRED");
    await assertAdditionalDraftSeason(c,a,b.season_id,b.crop_code,true);
  }else if(!createsSeason)await assertSeason(c,a,b.season_id,b.crop_code);
  const createSeason=async(period:{start_date:string;end_date:string},reviewRef?:{id:string;hash:string})=>{
      // Explicit manager choice only. Use the existing season fact and index,
      // never replace an existing season or verify planting. Same transaction as Program.
      assertSeasonCreateCurrent!();
      const now=new Date((await c.query("SELECT clock_timestamp() AS now")).rows[0].now);
      const nowDay=now.toISOString().slice(0,10);
      if(intake&&!(period.start_date<nowDay&&nowDay<=period.end_date))
        throw new ProgramHoldV1(400,"ACTIVE_SEASON_INTAKE_REQUIRES_ONGOING_PERIOD");
      if(intake?.manager_reported_sowing&&intake.manager_reported_sowing.latest_date>nowDay)
        throw new ProgramHoldV1(400,"ACTIVE_SEASON_SOWING_DATE_IN_FUTURE");
      const occupied=await c.query("SELECT 1 FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND (season_id=$3 OR (status IN ('PLANNED','ACTIVE') AND (start_date IS NULL OR end_date IS NULL OR start_date>end_date OR (start_date<=$5 AND end_date>=$4)))) LIMIT 1",[a.tenant_id,a.field_id,b.season_id,period.start_date,period.end_date]);
      if(occupied.rowCount)throw new ProgramHoldV1(409,"PLANNED_SEASON_ALREADY_EXISTS_OR_OVERLAPS");
      const status=intake?"ACTIVE":"PLANNED";
      const ts=now.getTime();
      const name=b.name;
      const stable=createHash("sha256").update(`field_season_upsert_v1|${a.tenant_id}|${a.field_id}|${b.season_id}|${name}|${b.crop_code}|${period.start_date}|${period.end_date}|${status}`).digest("hex");
      const record={type:"field_season_upserted_v1",entity:{tenant_id:a.tenant_id,field_id:a.field_id,season_id:b.season_id},payload:{name,crop:b.crop_code,start_date:period.start_date,end_date:period.end_date,status,updated_ts_ms:ts,actor_id:a.actor_id,grant_source_ref:seasonGrantSource,...(intake?{project_id:a.project_id,group_id:a.group_id,intake_semantics:"TEST_ONLY_MANAGER_REPORTED_ACTIVE_SEASON",...(intake.manager_reported_stage===undefined?{}:{manager_reported_stage:intake.manager_reported_stage}),...(intake.manager_reported_sowing?{manager_reported_sowing:intake.manager_reported_sowing}:{}),science_authority:false,production_eligible:false}:reviewRef?{crop_review_id:reviewRef.id,crop_review_basis_sha256:reviewRef.hash}:{planning_semantics:"MANAGER_DECLARED_SINGLE_CROP_PLANNED_SEASON"})}};
      assertCurrent();assertReviewCurrent?.();assertSeasonCreateCurrent!();assertActiveIntakeCurrent?.();
      const fact=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",["fieldseason_"+stable,now.toISOString(),"control",JSON.stringify(record)]);
      if(fact.rowCount!==1)throw new ProgramHoldV1(409,"PLANNED_SEASON_FACT_CONFLICT");
      const index=await c.query("INSERT INTO public.field_season_index_v1(tenant_id,field_id,season_id,name,crop,start_date,end_date,status,created_ts_ms,updated_ts_ms) VALUES($1,$2,$3,$4,$5,$6,$7,$9,$8,$8) ON CONFLICT(tenant_id,field_id,season_id) DO NOTHING RETURNING season_id",[a.tenant_id,a.field_id,b.season_id,name,b.crop_code,period.start_date,period.end_date,ts,status]);
      if(index.rowCount!==1)throw new ProgramHoldV1(409,"PLANNED_SEASON_INDEX_CONFLICT");
  };
  let crop_selection:ProgramFactV1["payload"]["crop_selection"];
  if(b.crop_review_id){
    if(!assertReviewCurrent)throw new ProgramHoldV1(409,"CROP_REVIEW_READ_REQUIRED");
    assertReviewCurrent();
    let review;try{review=await loadManagerNativeReviewBasisV1(c,a,b.crop_review_id,b.create_planned_season===true);}
    catch{throw new ProgramHoldV1(409,"CROP_REVIEW_BASIS_UNAVAILABLE");}
    const intent=review.basis.intent;
    const selected=b.crop_code.toUpperCase()==="MAIZE"?"CORN":b.crop_code.toUpperCase();
    if(!Array.isArray(intent.crop_codes)||!intent.crop_codes.includes(selected))throw new ProgramHoldV1(409,"CROP_REVIEW_CANDIDATE_MISMATCH");
    if(b.create_planned_season){
      await createSeason({start_date:intent.target_start_date,end_date:intent.target_end_date},{id:b.crop_review_id,hash:review.result.basis_sha256});
    }else{
      const season=await c.query("SELECT start_date::text AS start_date,end_date::text AS end_date FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3",[a.tenant_id,a.field_id,b.season_id]);
      if(season.rowCount!==1||season.rows[0].start_date!==intent.target_start_date||season.rows[0].end_date!==intent.target_end_date)
        throw new ProgramHoldV1(409,"CROP_REVIEW_SEASON_INTERVAL_MISMATCH");
    }
    crop_selection={review_id:b.crop_review_id,review_basis_sha256:review.result.basis_sha256,selected_crop_code:selected,target_start_date:intent.target_start_date,target_end_date:intent.target_end_date,semantics:"MANAGER_SELECTED_CROP_FROM_REVIEW_INTENT_ONLY",...(b.selection_reason?{business_objective:b.business_objective??"IMPROVE_PROFIT",selection_reason:b.selection_reason}:{})};
    assertReviewCurrent();
  }
  if(b.create_planned_season&&!b.crop_review_id)await createSeason(b.planned_season_period!);
  if(intake)await createSeason(intake);
  const existing=await c.query(`SELECT fact_id FROM public.facts WHERE ${intentBinding?predicate:anyProgramPredicate} LIMIT 1`,[...scope(a),programId]);
  if(existing.rows.length)throw new ProgramHoldV1(409,"PROGRAM_REQUEST_ALREADY_USED");
  return append(c,a,{
    tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,
    program_id:programId,season_id:b.season_id,crop_code:b.crop_code,name:b.name,...(intentBinding?{intent_predecessor_fact_id:intentBinding.expected_fact_id}:{}),...(skill?{crop_skill_snapshot:skill}:{}),
    ...(b.variety_code===undefined?{}:{variety_code:b.variety_code}),...(intake?.manager_reported_sowing?{manager_reported_sowing:intake.manager_reported_sowing}:{}),goal_profile:b.goal_profile,targets:b.targets,constraints:b.constraints,budget:b.budget,...(crop_selection?{crop_selection}:{}),
    execution_policy:{mode:"approval_required",auto_execute_allowed_task_types:[]},status:"DRAFT",created_ts:0,updated_ts:0,
  },null,()=>{assertCurrent();if(crop_selection)assertReviewCurrent?.();if(createsSeason)assertSeasonCreateCurrent?.();assertActiveIntakeCurrent?.();});
}
export async function editManagerProgramV1(c:PoolClient,a:ManagerAuthorityV1,programId:string,input:z.infer<typeof managerProgramEditV1>,assertCurrent:()=>void,additionalDraftOnly=false,assertSowingCorrectionCurrent?:()=>void) {
  const b=managerProgramEditV1.parse(input);
  await lockField(c,a);
  const old=await readCurrentManagerProgramV1(c,a,programId);
  if(additionalDraftOnly)await assertAdditionalDraftSeason(c,a,old.payload.season_id,old.payload.crop_code,false);
  if(old.fact_id!==b.expected_fact_id)throw new ProgramHoldV1(409,"PROGRAM_VERSION_CONFLICT");
  // R2.1 edits only manager-created draft goals, never active execution policies or legacy ownership.
  if(old.source!=="manager/field-program/v1" || !old.payload.revision || old.payload.status!=="DRAFT" || old.payload.execution_policy?.mode!=="approval_required" ||
     old.payload.execution_policy?.auto_execute_allowed_task_types?.length!==0)
    throw new ProgramHoldV1(409,"PROGRAM_NOT_EDITABLE_IN_R2");
  const transitions=await c.query(`SELECT 1 FROM public.facts WHERE record_json->>'type'='field_program_transition_v1'
   AND record_json#>>'{payload,tenant_id}'=$1 AND record_json#>>'{payload,project_id}'=$2
   AND record_json#>>'{payload,group_id}'=$3 AND record_json#>>'{payload,program_id}'=$4 LIMIT 1`,[a.tenant_id,a.project_id,a.group_id,programId]);
  if(transitions.rows.length)throw new ProgramHoldV1(409,"PROGRAM_TRANSITION_PRESENT");
  const skill=await currentManagerCropSkillV1(c,a,old.payload.crop_code);
  // A historical descriptor does not authorize current science. Preserve the
  // exact previously declared commodity on ordinary management edits even if
  // its registration is disabled. A new commodity requires an active Skill.
  const sameProduct=b.targets.yield_target_basis?.product_type===old.payload.targets?.yield_target_basis?.product_type;
  const historical=old.payload.crop_skill_snapshot??builtinCropSkillV1(old.payload.crop_code);
  const declarationSkill=skill?.products.some(p=>p.product_type===b.targets.yield_target_basis?.product_type)?skill:sameProduct?historical:skill;
  assertYieldTargetCrop(b.targets,declarationSkill,old.payload.crop_selection?.business_objective==="ACHIEVE_PRODUCTION_TARGET"||!!old.payload.targets?.yield_target_basis);
  if(b.targets.yield_target_basis&&old.payload.crop_selection&&old.payload.crop_selection.business_objective!=="ACHIEVE_PRODUCTION_TARGET")throw new ProgramHoldV1(400,"PRODUCTION_TARGET_OBJECTIVE_REQUIRED");
  // Older clients that omit provenance cannot convert a new declaration into a
  // historical unknown or silently overwrite it. A current client must state intent.
  if(old.payload.goal_profile.manager_intent&&!b.goal_profile.manager_intent){
    if(programPriorityKeysV1.some(k=>b.goal_profile[k]!==old.payload.goal_profile[k]))throw new ProgramHoldV1(409,"PRIORITY_INTENT_REQUIRED");
    b.goal_profile=old.payload.goal_profile;
  }
  if(b.goal_profile.manager_intent&&programPriorityKeysV1.some(k=>b.goal_profile.manager_intent?.[k]==="LEGACY_UNKNOWN"&&(old.payload.goal_profile[k]!==b.goal_profile[k]||['DECLARED','UNSET'].includes(old.payload.goal_profile.manager_intent?.[k]??''))))throw new ProgramHoldV1(409,"PRIORITY_LEGACY_VALUE_MISMATCH");
  await assertSeason(c,a,old.payload.season_id,old.payload.crop_code);
  if(b.manager_reported_sowing!==undefined){
    if(!assertSowingCorrectionCurrent)throw new ProgramHoldV1(404,"SOWING_CORRECTION_NOT_ADMITTED");
    if(!b.revision_reason)throw new ProgramHoldV1(400,"SOWING_CORRECTION_REASON_REQUIRED");
    assertSowingCorrectionCurrent();
    const season=await c.query("SELECT crop,status,start_date::text AS start_date,end_date::text AS end_date FROM public.field_season_index_v1 WHERE tenant_id=$1 AND field_id=$2 AND season_id=$3 FOR SHARE",[a.tenant_id,a.field_id,old.payload.season_id]);
    const r=season.rows[0];
    if(season.rows.length!==1||r.crop!==old.payload.crop_code||r.status!=="ACTIVE"||!date.safeParse(r.start_date).success||!date.safeParse(r.end_date).success)throw new ProgramHoldV1(409,"SOWING_CORRECTION_ACTIVE_SEASON_REQUIRED");
    const matches=(await listManagerProgramInputsV1(c,a)).programs.filter(p=>p.payload.season_id===old.payload.season_id);
    if(matches.length!==1||matches[0].fact_id!==old.fact_id)throw new ProgramHoldV1(409,"SOWING_CORRECTION_PLAN_AMBIGUOUS");
    const nowDay=new Date((await c.query("SELECT clock_timestamp() AS now")).rows[0].now).toISOString().slice(0,10);
    const d=b.manager_reported_sowing;
    if(d&&(d.earliest_date<r.start_date||d.latest_date>r.end_date||d.latest_date>nowDay))throw new ProgramHoldV1(400,"SOWING_CORRECTION_DATE_OUTSIDE_ACTUAL_PERIOD");
  }
  return append(c,a,{...old.payload,...(skill&&(!b.targets.yield_target_basis||skill.products.some(p=>p.product_type===b.targets.yield_target_basis?.product_type))?{crop_skill_snapshot:skill}:{}),...(b.manager_reported_sowing===undefined?{}:{manager_reported_sowing:b.manager_reported_sowing}),...(b.variety_code===undefined?{}:{variety_code:b.variety_code}),goal_profile:b.goal_profile,targets:{...b.targets,...(b.targets.planned_area_ha===undefined&&old.payload.targets?.planned_area_ha!==undefined?{planned_area_ha:old.payload.targets.planned_area_ha}:{})},constraints:b.constraints,budget:b.budget},old.fact_id,()=>{assertCurrent();if(b.manager_reported_sowing!==undefined)assertSowingCorrectionCurrent!();},b.revision_reason);
}
