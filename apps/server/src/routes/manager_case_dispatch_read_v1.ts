// Product-side read of exact dispatch records. The source resolver owns FDW Case
// identity, the verified Case-to-task link and independent manager display rights.
import type {Pool} from 'pg';
import type {ManagerAuthorityV1} from '../auth/manager_authority_v1.js';
import {isDeepStrictEqual} from 'node:util';

const landKeys=['tenant_id','project_id','group_id','field_id'] as const;
type Land=Pick<ManagerAuthorityV1,typeof landKeys[number]>;
export interface CaseDispatchBinding {
  scope:Land;
  actor_id:string;
  credential_ref:string;
  approval_ref:string;
  case_id:string;
  case_version:number;
  case_hash:string;
  plan_id:string;
  task_id:string;
  task_fact_id:string;
  queue_id:string;
  outbox_fact_id:string;
  dispatch_fact_id:string;
  valid_until:string;
}
export type ResolveCaseDispatch=(authority:ManagerAuthorityV1)=>Promise<CaseDispatchBinding|null>;
const id=(x:unknown)=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
function valid(g:CaseDispatchBinding|null,a:ManagerAuthorityV1):g is CaseDispatchBinding {
  return !!g&&landKeys.every(k=>g.scope?.[k]===a[k])&&g.actor_id===a.actor_id&&g.credential_ref===a.credential_ref&&
    [g.case_id,g.approval_ref,g.plan_id,g.task_id,g.task_fact_id,g.queue_id,g.outbox_fact_id,g.dispatch_fact_id].every(id)&&
    Number.isSafeInteger(g.case_version)&&g.case_version>0&&/^(sha256:)?[0-9a-f]{64}$/.test(g.case_hash)&&
    Date.parse(g.valid_until)>Date.now()&&Date.parse(g.valid_until)<=Date.now()+60000;
}
const query=`SELECT q.command_id,q.state,q.dispatch_started,q.lease_expires_at,q.updated_at,
  d.record_json->'payload'->>'actor_id' AS dispatch_actor,d.occurred_at AS dispatch_recorded_at
 FROM public.dispatch_queue_v1 q
 JOIN public.facts t ON t.fact_id=q.task_fact_id
 JOIN public.facts o ON o.fact_id=q.outbox_fact_id
 JOIN public.facts d ON d.fact_id=$10 AND o.record_json->'payload'->>'dispatch_fact_id'=d.fact_id
 WHERE q.tenant_id=$1 AND q.project_id=$2 AND q.group_id=$3
 AND q.act_task_id=$5 AND q.task_fact_id=$6 AND q.queue_id=$7 AND q.outbox_fact_id=$8
 AND t.record_json->>'type' IN ('ao_act_task_v0','ao_act_task_v1')
 AND o.record_json->>'type'='ao_act_dispatch_outbox_v1' AND d.record_json->>'type'='ao_act_task_dispatched_v1'
 AND t.record_json->'payload'->>'field_id'=$4 AND t.record_json->'payload'->>'operation_plan_id'=$9
 AND o.record_json->'payload'->>'command_id'=q.command_id AND o.record_json->'payload'->>'task_fact_id'=q.task_fact_id
 AND NOT EXISTS (SELECT 1 FROM (VALUES(t.record_json->'payload'),(o.record_json->'payload'),(d.record_json->'payload')) AS records(p)
   WHERE (p->>'tenant_id',p->>'project_id',p->>'group_id',p->>'act_task_id') IS DISTINCT FROM
         (q.tenant_id,q.project_id,q.group_id,q.act_task_id)
     OR (p ? 'field_id' AND p->>'field_id' IS DISTINCT FROM $4)
     OR p->>'evidence_class'='TEST_ONLY' OR p->'meta'->>'evidence_class'='TEST_ONLY'
     OR p->>'physical_execution'='false' OR p->>'production'='false')`;

export async function readCaseDispatch(pool:Pool,a:ManagerAuthorityV1,current:()=>void,resolve?:ResolveCaseDispatch) {
  const unavailable=(reason_code:string)=>({status:'UNAVAILABLE' as const,reason_code,valid_until:null});
  if(!resolve)return unavailable('CASE_DISPATCH_SOURCE_NOT_BOUND');
  try {
    const g=structuredClone(await resolve(a));current();
    if(!valid(g,a))return unavailable('CASE_DISPATCH_DISPLAY_UNAVAILABLE');
    // One parameterized SELECT uses one PostgreSQL statement snapshot.
    const {rows}=await pool.query(query,[...landKeys.map(k=>a[k]),g.task_id,g.task_fact_id,g.queue_id,g.outbox_fact_id,g.plan_id,g.dispatch_fact_id]);
    current();
    const end=structuredClone(await resolve(a));current();
    if(!valid(g,a)||!valid(end,a)||!isDeepStrictEqual({...end,valid_until:g.valid_until},g))return unavailable('CASE_DISPATCH_DISPLAY_CHANGED');
    if(rows.length!==1)return unavailable('CASE_DISPATCH_EXACT_RECORD_UNAVAILABLE');
    const row=rows[0];
    if(!id(row.command_id)||!['CREATED','READY','DISPATCHED','ACKED','SUCCEEDED','FAILED'].includes(row.state)||
       ![null,true,false].includes(row.dispatch_started)||!id(row.dispatch_actor))return unavailable('CASE_DISPATCH_RECORD_INVALID');
    const iso=(x:Date|string)=>new Date(x).toISOString();
    return {status:'RECORDED' as const,case_id:g.case_id,case_version:g.case_version,case_hash:g.case_hash,plan_id:g.plan_id,
      task_id:g.task_id,task_fact_id:g.task_fact_id,queue_id:g.queue_id,outbox_fact_id:g.outbox_fact_id,dispatch_fact_id:g.dispatch_fact_id,
      command_id:row.command_id,queue_state:row.state,dispatch_started:row.dispatch_started,dispatch_actor:row.dispatch_actor,
      dispatch_recorded_at:iso(row.dispatch_recorded_at),queue_updated_at:iso(row.updated_at),
      lease_expires_at:row.lease_expires_at===null?null:iso(row.lease_expires_at),
      valid_until:iso(new Date(Math.min(a.valid_until_ms,Date.parse(g.valid_until),Date.parse(end.valid_until))))};
  } catch {current();return unavailable('CASE_DISPATCH_READ_UNAVAILABLE');}
}
