import {createHash} from 'node:crypto';
import {z} from 'zod';
import type {ExternalRefV1,ManagerAuthorityV1} from '../../auth/manager_authority_v1.js';
import type {EffectiveSowingDemandReaderV1,EffectiveSowingDemandV1} from './farm_confirmed_sowing_demand_v1.js';

const source='manager/field-program/sowing-adoption/v1', type='manager_sowing_adoption_v1';
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(v);
const qty=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const text=(v:unknown)=>typeof v==='string'&&v.length>0&&v.length<=512&&v===v.trim();
const ref=(v:ExternalRefV1|undefined)=>!!v&&text(v.issuer)&&text(v.id)&&text(v.version);
const refOnly=(r:ExternalRefV1)=>({issuer:r.issuer,id:r.id,version:r.version});
const digest=(x:unknown)=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
export class SowingAdoptionHoldV1 extends Error {}
const hold=(code:string)=>new SowingAdoptionHoldV1('SOWING_ADOPTION_'+code);

export const sowingExplanationV1=z.object({
 basis_fact_id:z.string().refine(id),source_name:z.string().min(1).max(160),source_version:z.string().min(1).max(160),
 source_locator:z.string().min(1).max(512).nullable(),source_range:z.tuple([z.number().positive(),z.number().positive()]),
 planning_range:z.tuple([z.number().positive(),z.number().positive()]),scenario_rate:z.number().positive(),area_ha:z.number().positive(),
 condition:z.enum(['CONDITIONAL_WINDOW_AVAILABLE','WAIT_OR_CHECK']),
}).strict().refine(x=>x.source_range[0]<=x.source_range[1]&&x.planning_range[0]<=x.planning_range[1]&&
 x.scenario_rate===(x.planning_range[0]+x.planning_range[1])/2);
export type SowingExplanationV1=z.infer<typeof sowingExplanationV1>;
const matchesSeeds=(x:SowingExplanationV1,n:number)=>Math.ceil(x.scenario_rate*x.area_ha)===n;

type Scope={tenant_id:string;project_id:string;group_id:string;field_id:string;season_id:string};
export type SowingFactSessionV1={query(sql:string,values?:unknown[]):Promise<{rows:any[];rowCount?:number|null}>};
export type StoredSowingComparisonV1=Scope & {
 id:string;program_id:string;program_fact_id:string;work_fact_id:string;
 expected_previous_fact_id:string|null;scope_ref:ExternalRefV1;season_scope_ref:ExternalRefV1;stock_ref:ExternalRefV1;
 warehouse_id:string;lot_id:string;required_seeds:number; actor_id:string; stock_net_at_decision?:number; science_explanation?:SowingExplanationV1;
};
type RecordV1=StoredSowingComparisonV1 & {
 fact_id:string;sequence:number;request_key:string;adopted_at:string;
 decision:'MANAGER_ADOPTED_SOWING';authority:'MANAGEMENT_ONLY';
};
type SowingAdoptionPortsV1={
 // These ports must be wired to the existing authorizer and server-owned
 // comparison store. The request carries IDs, never quantities or proof.
 assertWriteCurrent():Promise<void>;
 loadAndRecheckComparison(comparisonId:string):Promise<StoredSowingComparisonV1|null>;
};
const scopeValues=(s:Scope)=>[s.tenant_id,s.project_id,s.group_id,s.field_id,s.season_id];
const sameScope=(a:Scope,b:Scope)=>scopeValues(a).every((x,i)=>x===scopeValues(b)[i]);
function validSaved(p:StoredSowingComparisonV1){
 return !!p&&[...scopeValues(p),p.actor_id,p.id,p.program_id,p.program_fact_id,p.work_fact_id,p.warehouse_id,p.lot_id].every(id)&&
  (p.expected_previous_fact_id===null||id(p.expected_previous_fact_id))&&ref(p.scope_ref)&&ref(p.season_scope_ref)&&ref(p.stock_ref)&&qty(p.required_seeds)&&(p.stock_net_at_decision===undefined||qty(p.stock_net_at_decision))&&
  (p.science_explanation===undefined||sowingExplanationV1.safeParse(p.science_explanation).success&&matchesSeeds(p.science_explanation,p.required_seeds));
}
async function loadHistory(c:SowingFactSessionV1,s:Scope):Promise<RecordV1[]>{
 if(!scopeValues(s).every(id))throw hold('SCOPE_INVALID');
 const out=await c.query(`SELECT fact_id, occurred_at, record_json FROM public.facts WHERE source=$1 AND record_json->>'type'=$2
  AND record_json#>>'{payload,tenant_id}'=$3 AND record_json#>>'{payload,project_id}'=$4 AND record_json#>>'{payload,group_id}'=$5
  AND record_json#>>'{payload,field_id}'=$6 AND record_json#>>'{payload,season_id}'=$7
  ORDER BY occurred_at, fact_id LIMIT 201`,[source,type,...scopeValues(s)]);
 if(out.rows.length>200)throw hold('HISTORY_LIMIT');
 const history:RecordV1[]=[];
 for(const row of out.rows){
  const p=row.record_json?.payload as RecordV1;
  if(!validSaved(p)||!sameScope(s,p)||p.fact_id!==row.fact_id||!id(p.fact_id)||!id(p.request_key)||
     p.sequence!==history.length+1||p.expected_previous_fact_id!==(history.at(-1)?.fact_id??null)||
     p.decision!=='MANAGER_ADOPTED_SOWING'||p.authority!=='MANAGEMENT_ONLY'||
     !Number.isFinite(Date.parse(p.adopted_at))||Date.parse(p.adopted_at)!==new Date(row.occurred_at).getTime()||
     history.some(r=>r.request_key===p.request_key)||history.length>0&&p.adopted_at<=history.at(-1)!.adopted_at)throw hold('HISTORY_CONFLICT');
  history.push(p);
 }
 return history;
}
const comparable=(p:StoredSowingComparisonV1)=>[...scopeValues(p),p.id,p.actor_id,p.program_id,p.program_fact_id,p.work_fact_id,
 p.expected_previous_fact_id,refOnly(p.scope_ref),refOnly(p.season_scope_ref),refOnly(p.stock_ref),p.warehouse_id,p.lot_id,p.required_seeds,p.stock_net_at_decision??null,p.science_explanation??null];
function summary(r:RecordV1){
 return {fact_id:r.fact_id,program_id:r.program_id,program_fact_id:r.program_fact_id,required_seeds:r.required_seeds,
   adopted_at:r.adopted_at,replaces_fact_id:r.expected_previous_fact_id,action_authority:false as const,
   ...(r.science_explanation?{science_explanation:r.science_explanation}:{})};
}
// The caller must supply an open write transaction via the existing Manager
// transaction runner. The field row lock serializes this stream; readers do
// not take a write lock, and selecting A never appends or edits B.
export async function recordSowingAdoptionV1(c:SowingFactSessionV1,a:ManagerAuthorityV1,
 input:{season_id:string;program_id:string;comparison_id:string;request_id:string},ports:SowingAdoptionPortsV1){
 if(a.action!=='WRITE_FIELD_PROGRAM'||!id(a.field_id)||!id(a.actor_id)||!id(input.season_id)||
    !id(input.program_id)||!id(input.comparison_id)||!id(input.request_id))throw hold('REQUEST_INVALID');
 const s={tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,season_id:input.season_id};
 if(!scopeValues(s).every(id))throw hold('SCOPE_INVALID');
 await ports.assertWriteCurrent();
 const locked=await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE',
  scopeValues(s).slice(0,4));
 if(locked.rows.length!==1)throw hold('FIELD_SCOPE_GONE');
 const history=await loadHistory(c,s);
 const key='sowing_req_'+digest([...scopeValues(s),a.actor_id,input.request_id]);
 const duplicate=history.find(r=>r.request_key===key);
 if(duplicate){
  if(duplicate.id!==input.comparison_id||duplicate.program_id!==input.program_id)throw hold('REQUEST_CONFLICT');
  await ports.assertWriteCurrent();
  return {...summary(duplicate),idempotent_replay:true};
 }
 if(history.length>=200)throw hold('HISTORY_LIMIT');
 const previous=history.at(-1)??null;
 if(previous&&previous.program_id!==input.program_id)throw hold('PROGRAM_CHANGED');
 const checked=async()=>{
  const r=await ports.loadAndRecheckComparison(input.comparison_id);
  if(!r||!validSaved(r)||!sameScope(s,r)||r.actor_id!==a.actor_id||r.id!==input.comparison_id||
    r.program_id!==input.program_id||r.expected_previous_fact_id!==(previous?.fact_id??null))throw hold('RECOMPUTE_REQUIRED');
  return r;
 };
 const preview=await checked(), binding=digest(comparable(preview));
 const clock=(await c.query('SELECT clock_timestamp() AS now')).rows[0]?.now;
 const now=new Date(clock);
 if(!Number.isFinite(now.getTime())||previous&&now.getTime()<=Date.parse(previous.adopted_at))throw hold('CLOCK_NOT_ADVANCING');
 const nextPreview=await checked();
 if(binding!==digest(comparable(nextPreview)))throw hold('RECOMPUTE_REQUIRED');
 // One scientific/manager candidate version can become effective only once.
 // Preserve the old decision even if a new comparison/transport ID was minted.
 if(previous&&previous.work_fact_id===nextPreview.work_fact_id&&previous.program_fact_id===nextPreview.program_fact_id&&
   previous.required_seeds===nextPreview.required_seeds&&previous.warehouse_id===nextPreview.warehouse_id&&previous.lot_id===nextPreview.lot_id){
   await ports.assertWriteCurrent();
   return {...summary(previous),idempotent_replay:true};
 }
 const item:RecordV1={...s,id:nextPreview.id,actor_id:a.actor_id,program_id:nextPreview.program_id,program_fact_id:nextPreview.program_fact_id,
  work_fact_id:nextPreview.work_fact_id,expected_previous_fact_id:previous?.fact_id??null,
  ...(nextPreview.stock_net_at_decision===undefined?{}:{stock_net_at_decision:nextPreview.stock_net_at_decision}),
  ...(nextPreview.science_explanation?{science_explanation:nextPreview.science_explanation}:{}),
  scope_ref:refOnly(nextPreview.scope_ref),season_scope_ref:refOnly(nextPreview.season_scope_ref),stock_ref:refOnly(nextPreview.stock_ref),
  warehouse_id:nextPreview.warehouse_id,lot_id:nextPreview.lot_id,required_seeds:nextPreview.required_seeds,
  fact_id:'sowing_adopt_'+digest([key,nextPreview.id]),sequence:history.length+1,request_key:key,
  adopted_at:now.toISOString(),decision:'MANAGER_ADOPTED_SOWING',authority:'MANAGEMENT_ONLY'};
 await ports.assertWriteCurrent();
 const inserted=await c.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',
  [item.fact_id,item.adopted_at,source,JSON.stringify({type,payload:item})]);
 if(inserted.rows.length!==1)throw hold('APPEND_CONFLICT');
 await ports.assertWriteCurrent(); // the transaction runner rolls back on denial
 return {...summary(item),idempotent_replay:false};
}
export function sowingEffectiveDemandReaderV1(c:SowingFactSessionV1):EffectiveSowingDemandReaderV1{
 return async q=>{
  const x=(await loadHistory(c,q)).at(-1);
  if(!x||q.program_id!==x.program_id||q.warehouse_id!==x.warehouse_id||q.lot_id!==x.lot_id)return [];
  const d:EffectiveSowingDemandV1={tenant_id:x.tenant_id,project_id:x.project_id,group_id:x.group_id,field_id:x.field_id,season_id:x.season_id,
   program_id:x.program_id,warehouse_id:x.warehouse_id,lot_id:x.lot_id,state:'EFFECTIVE',decision:x.decision,unit:'SEED',
   required_seeds:x.required_seeds,program_fact_id:x.program_fact_id,work_fact_id:x.work_fact_id,decision_ref:{issuer:'urn:geox:'+source,id:x.fact_id,version:String(x.sequence)}};
  return [d];
 };
}
export async function readSowingAdoptionHistoryV1(c:SowingFactSessionV1,a:ManagerAuthorityV1,season_id:string,assertCurrent:()=>void){
 if(a.action!=='READ_FIELD_PROGRAM'||!id(a.field_id))throw hold('READ_DENIED');
 assertCurrent();
 const rows=await loadHistory(c,{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,season_id});
 assertCurrent();
 return rows.map(r=>({...summary(r),...(r.stock_net_at_decision===undefined?{}:{stock_basis:{warehouse_id:r.warehouse_id,lot_id:r.lot_id,stock_ref:refOnly(r.stock_ref),net_available_seeds:r.stock_net_at_decision}})}));
}

export async function readLatestSowingConfirmationV1(c:SowingFactSessionV1,a:ManagerAuthorityV1,season_id:string){
 if(a.action!=='READ_FIELD_PROGRAM'&&a.action!=='WRITE_FIELD_PROGRAM'||!id(a.field_id))throw hold('READ_DENIED');
 const x=(await loadHistory(c,{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,season_id})).at(-1);
 return x?{...summary(x),warehouse_id:x.warehouse_id,lot_id:x.lot_id}:null;
}
export async function readCurrentConfirmedFieldSowingV1(c:SowingFactSessionV1,a:ManagerAuthorityV1,season_id:string,program_id:string){
 if(a.action!=='READ_FIELD_PROGRAM'&&a.action!=='WRITE_FIELD_PROGRAM'||!id(a.field_id))throw hold('READ_DENIED');
 const active=(await loadHistory(c,{tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:a.field_id,season_id})).at(-1);
 return active?.program_id===program_id?{required_seeds:active.required_seeds,warehouse_id:active.warehouse_id,lot_id:active.lot_id}:null;
}
