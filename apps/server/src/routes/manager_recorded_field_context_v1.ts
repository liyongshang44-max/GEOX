// Read existing indexes only. Recorded assertions are not qualified current state,
// asset enrollment, alert clearance or evidence of execution.
import {readCaseDispatch,type ResolveCaseDispatch} from './manager_case_dispatch_read_v1.js';
import type {FastifyInstance} from 'fastify';
import type {Pool,PoolClient} from 'pg';
import {ManagerAuthorityErrorV1,type ManagerAuthorityV1,type ManagerAuthorizerV1} from '../auth/manager_authority_v1.js';
const kinds=['crop','devices','plans'] as const;
type Kind=typeof kinds[number];
const keys=['tenant_id','project_id','group_id','field_id'] as const;
type Scope=Record<typeof keys[number],string>;
type Display={scope:Scope;actor_id:string;credential_ref:string;kind:Kind;approval_ref:string;valid_until:string};
export type ManagerRecordedFieldContextConfigV1={
 // Reuse approved source composition; no default grant and no policy writer.
 resolveCaseDispatch?:ResolveCaseDispatch;
 resolveDisplay:(authority:ManagerAuthorityV1,kind:Kind)=>Promise<Display|null>;
};
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(x);
const valid=(g:Display|null,a:ManagerAuthorityV1,k:Kind):g is Display=>!!g&&!!g.scope&&keys.every(x=>g.scope[x]===a[x])&&g.actor_id===a.actor_id&&g.credential_ref===a.credential_ref&&g.kind===k&&id(g.approval_ref)&&Number.isFinite(Date.parse(g.valid_until))&&Date.parse(g.valid_until)>Date.now()&&Date.parse(g.valid_until)<=Date.now()+60000;
const queries:Record<Kind,string>={
 crop:'SELECT season_id,status,crop_code,variety_code,crop_stage,planting_date,source,updated_at FROM public.crop_context_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 ORDER BY season_id LIMIT 101',
 devices:`SELECT d.device_id,d.status,d.last_heartbeat_ts_ms,d.last_telemetry_ts_ms,d.updated_ts_ms FROM public.device_status_index_v1 d WHERE d.tenant_id=$1 AND d.project_id=$2 AND d.group_id=$3 AND d.field_id=$4 AND EXISTS (SELECT 1 FROM public.device_binding_index_v1 b WHERE b.tenant_id=d.tenant_id AND b.device_id=d.device_id AND b.field_id=d.field_id) AND NOT EXISTS (SELECT 1 FROM public.device_binding_index_v1 b WHERE b.tenant_id=d.tenant_id AND b.device_id=d.device_id AND b.field_id IS DISTINCT FROM d.field_id) AND NOT EXISTS (SELECT 1 FROM public.field_index_v1 f WHERE f.tenant_id=d.tenant_id AND f.field_id=d.field_id AND (f.project_id IS DISTINCT FROM d.project_id OR f.group_id IS DISTINCT FROM d.group_id)) ORDER BY d.device_id LIMIT 101`,
 plans:'SELECT operation_plan_id,status,season_id,act_task_id,receipt_fact_id,source_fact_id,updated_ts FROM public.operation_plan_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 ORDER BY updated_ts DESC,operation_plan_id LIMIT 101'
};
const unavailable=(reason_code:string)=>({status:'UNAVAILABLE' as const,reason_code,records:[],more:false,valid_until:null});
const text=(v:unknown)=>v==null?null:typeof v==='string'&&v.length<=256&&v.trim()===v&&!/[\x00-\x1f]/.test(v)?v:(()=>{throw Error('RECORD_TEXT_INVALID')})();
const timestamp=(v:unknown)=>{if(v==null)return null;const n=Number(v);if(!Number.isSafeInteger(n)||n<0||n>8640000000000000)throw Error('RECORD_TIME_INVALID');return new Date(n).toISOString();};
const iso=(v:unknown)=>{if(v==null)return null;const n=Date.parse(String(v));if(!Number.isFinite(n))throw Error('RECORD_TIME_INVALID');return new Date(n).toISOString();};
function project(k:Kind,r:Record<string,unknown>){
 if(k==='crop'){if(!id(r.season_id))throw Error('CROP_SEASON_INVALID');return {record_ref:r.season_id,status:text(r.status),crop_code:text(r.crop_code),variety_code:text(r.variety_code),recorded_stage:text(r.crop_stage),planting_date:iso(r.planting_date),source:text(r.source),updated_at:iso(r.updated_at)};}
 if(k==='devices'){if(!id(r.device_id))throw Error('DEVICE_ID_INVALID');return {record_ref:r.device_id,status:text(r.status),last_heartbeat_at:timestamp(r.last_heartbeat_ts_ms),last_telemetry_at:timestamp(r.last_telemetry_ts_ms),updated_at:timestamp(r.updated_ts_ms)};}
 if(!id(r.operation_plan_id))throw Error('PLAN_ID_INVALID');return {record_ref:r.operation_plan_id,status:text(r.status),season_id:text(r.season_id),act_task_ref:text(r.act_task_id),receipt_fact_ref:text(r.receipt_fact_id),source_fact_ref:text(r.source_fact_id),updated_at:timestamp(r.updated_ts)};
}
export function registerManagerRecordedFieldContextV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1,config?:ManagerRecordedFieldContextConfigV1){
 app.get('/api/v1/manager/fields/:field_id/recorded-context',async(req,reply)=>{
  reply.header('cache-control','no-store');
  const field_id=(req.params as {field_id:string}).field_id;
  if(!id(field_id)||Object.keys((req.query as object)??{}).length)return reply.code(400).send({ok:false,error:'RECORDED_CONTEXT_REQUEST_INVALID'});
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
  if(!token)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  try{
   const a=await authority.authorize(token,field_id,'READ_FIELD_GEOMETRY'),current=()=>authority.assertCurrent(a,field_id,'READ_FIELD_GEOMETRY');current();
   const read=async(k:Kind)=>{
    if(!config)return unavailable('DISPLAY_SOURCE_NOT_BOUND');
    let c:PoolClient|undefined;
    try{
     const g=structuredClone(await config.resolveDisplay(a,k));current();
     if(!valid(g,a,k))return unavailable('DISPLAY_NOT_ESTABLISHED');
     c=await pool.connect();await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await c.query("SET LOCAL statement_timeout='5s'");
     const rows=(await c.query(queries[k],keys.map(x=>a[x]))).rows;
     const records=rows.slice(0,100).map(row=>project(k,row));
     if(new Set(records.map(x=>x.record_ref)).size!==records.length)throw Error('AMBIGUOUS_RECORD');
     await c.query('COMMIT');current();
     const latest=await config.resolveDisplay(a,k);current();
     if(!valid(g,a,k)||!valid(latest,a,k)||g.approval_ref!==latest.approval_ref)return unavailable('DISPLAY_EXPIRED');
     return {status:'RECORDED' as const,reason_code:records.length?'RECORDED_INDEX_ONLY':'NO_MATCHING_RECORDS_IN_APPROVED_INDEX',records,more:rows.length>100,valid_until:new Date(Math.min(Date.parse(g.valid_until),Date.parse(latest.valid_until),a.valid_until_ms)).toISOString()};
    }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});if(e instanceof ManagerAuthorityErrorV1)throw e;current();return unavailable('SOURCE_READ_UNAVAILABLE');}finally{c?.release();}
   };
   const crop=await read('crop'),devices=await read('devices'),plans=await read('plans');current();
   const case_dispatch=await readCaseDispatch(pool,a,current,config?.resolveCaseDispatch);current();
   const fresh=<T extends {valid_until:string|null}>(x:T)=>x.valid_until&&Date.parse(x.valid_until)<=Date.now()?unavailable('DISPLAY_EXPIRED'):x;
   return reply.send({ok:true,field_id,action_authority:false,case_dispatch,crop:fresh(crop),devices:fresh(devices),plans:fresh(plans),biological_stage_authority:'NOT_ESTABLISHED',alerts:'NOT_ESTABLISHED',execution_evidence:'NOT_ESTABLISHED'});
  }catch(e){if(e instanceof ManagerAuthorityErrorV1)return reply.code(e.status).send({ok:false,error:e.message});return reply.code(503).send({ok:false,error:'RECORDED_CONTEXT_UNAVAILABLE'});}
 });
}
