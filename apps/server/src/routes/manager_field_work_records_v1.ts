// Passive manager work declarations; explicitly composed TEST_ONLY only.
// Reuse existing field index, formal Manager authority and append-only facts.
// No Program, season, task, dispatch, device, scientific or allocation authority.
import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import type {Pool,PoolClient} from 'pg';
import {z} from 'zod';
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1,type ManagerAuthorityV1,type ManagerActionV1} from '../auth/manager_authority_v1.js';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
const id=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const text=z.string().trim().min(1).max(1000).refine(x=>!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(x));
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(x=>Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x);
const input=z.object({work_id:id,request_id:id,expected_fact_id:id.nullable(),correction_reason:text.nullable(),title:text,kind:z.enum(['INSPECTION','SAMPLING','MAINTENANCE','OTHER']),status:z.enum(['PLANNED','COMPLETED','CANCELLED']),planned_on:day.nullable(),actual_on:day.nullable(),responsible_label:text.nullable(),result:text.nullable()}).strict().superRefine((v,c)=>{
 if((v.expected_fact_id===null)!==(v.correction_reason===null)||(v.status==='COMPLETED'&&(v.actual_on===null||v.result===null))||(v.status!=='COMPLETED'&&v.actual_on!==null))c.addIssue({code:z.ZodIssueCode.custom,message:'WORK_DECLARATION_INVALID'});
});
type Input=z.infer<typeof input>;
const source='manager/field-work-record/v1',type='manager_field_work_record_v1';
const scope=(a:ManagerAuthorityV1)=>[a.tenant_id,a.project_id,a.group_id,a.field_id];
const factId=(a:ManagerAuthorityV1,v:Input)=>'field_work_'+digest([...scope(a),v.work_id,v.request_id]);
const sameIdentity=(a:ManagerAuthorityV1,b:ManagerAuthorityV1)=>digest([...scope(a),a.actor_id,a.credential_ref,a.mapping_version])===digest([...scope(b),b.actor_id,b.credential_ref,b.mapping_version]);
const sameGrant=(a:ManagerAuthorityV1,b:ManagerAuthorityV1)=>sameIdentity(a,b)&&a.action===b.action&&digest(a.grant_source_ref)===digest(b.grant_source_ref);
class Hold extends Error{constructor(readonly status:400|404|409,code:string){super(code);}}
function need(ok:unknown,code:string,status:400|404|409=409):asserts ok{if(!ok)throw new Hold(status,code);}
type Entry={fact_id:string,occurred_at:string,actor_id:string,intent:Input};
async function history(c:PoolClient,a:ManagerAuthorityV1){
 const q=await c.query("SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND record_json#>>'{payload,tenant_id}'=$3 AND record_json#>>'{payload,project_id}'=$4 AND record_json#>>'{payload,group_id}'=$5 AND record_json#>>'{payload,field_id}'=$6 ORDER BY occurred_at,fact_id LIMIT 201",[source,type,...scope(a)]);
 need(q.rows.length<=200,'FIELD_WORK_TEST_HISTORY_LIMIT');
 const last=new Map<string,Entry>();
 const entries:Entry[]=q.rows.map(row=>{
  const p=row.record_json?.payload,v=input.safeParse(p?.intent),at=new Date(row.occurred_at).toISOString();
  need(p&&v.success&&id.safeParse(p.actor_id).success&&p.recorded_at===at&&p.intent_sha256===digest(v.data)&&row.fact_id===factId(a,v.data)&&p.semantics==='MANAGER_DECLARED_PASSIVE_FIELD_WORK_ONLY'&&p.test_only===true&&p.action_authority===false&&p.production_eligible===false,'FIELD_WORK_INTEGRITY');
  const prev=last.get(v.data.work_id);
  need(v.data.expected_fact_id===(prev?.fact_id??null)&&(!prev||Date.parse(at)>Date.parse(prev.occurred_at)),'FIELD_WORK_CHAIN_INVALID');
  const entry={fact_id:String(row.fact_id),occurred_at:at,actor_id:p.actor_id as string,intent:v.data};last.set(v.data.work_id,entry);return entry;
 });
 return {entries,last};
}
export async function readCurrentCompletedInspectionsV1(c:PoolClient,a:ManagerAuthorityV1){
 if(a.action!=='READ_FIELD_WORK_RECORD')throw deniedInspection();
 return [...(await history(c,a)).last.values()].filter(r=>r.intent.kind==='INSPECTION'&&r.intent.status==='COMPLETED'&&r.intent.actual_on!==null)
  .map(r=>({id:r.fact_id,title:r.intent.title,actual_on:r.intent.actual_on!,recorded_at:r.occurred_at}));
}
const deniedInspection=()=>new ManagerAuthorityErrorV1(403,'MEASURE_REVIEW_INSPECTION_SCOPE_DENIED');
export function registerManagerFieldWorkRecordsV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1){
 const path='/api/v1/manager/fields/:field_id/work-records';
 const run=async(req:FastifyRequest,reply:FastifyReply,write:boolean)=>{
  reply.header('cache-control','no-store');
  const field=(req.params as {field_id:string}).field_id;
  if(!id.safeParse(field).success||Object.keys((req.query??{}) as object).length)return reply.code(400).send({ok:false,error:'INVALID_INPUT'});
  const token=/^Bearer ([^\s]+)$/i.exec(String(req.headers.authorization??''))?.[1];
  if(!token)return reply.code(401).send({ok:false,error:'MANAGER_CREDENTIAL_REQUIRED'});
  const action:ManagerActionV1=write?'WRITE_FIELD_WORK_RECORD':'READ_FIELD_WORK_RECORD';
  let c:PoolClient|undefined;
  try{
   const a=await authority.authorize(token,field,action);
   const read=write?await authority.authorize(token,field,'READ_FIELD_WORK_RECORD'):a;
   const check=()=>{authority.assertCurrent(a,field,action);authority.assertCurrent(read,field,'READ_FIELD_WORK_RECORD');if(!sameIdentity(a,read))throw new ManagerAuthorityErrorV1(403,'FIELD_WORK_GRANT_SCOPE_CHANGED');};
   const recheck=async()=>{check();const current=await authority.authorize(token,field,action);const currentRead=write?await authority.authorize(token,field,'READ_FIELD_WORK_RECORD'):current;if(!sameGrant(a,current)||!sameGrant(read,currentRead))throw new ManagerAuthorityErrorV1(403,'FIELD_WORK_GRANT_CHANGED');authority.assertCurrent(current,field,action);authority.assertCurrent(currentRead,field,'READ_FIELD_WORK_RECORD');check();};
   check();c=await pool.connect();await c.query(write?'BEGIN':'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await c.query("SET LOCAL lock_timeout='5s'");await c.query("SET LOCAL statement_timeout='15s'");
   const land=await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4'+(write?' FOR UPDATE':''),scope(a));
   need(land.rows.length===1,'NOT_FOUND',404);
   const h=await history(c,a);let item:unknown;
   if(write){
    const v=input.parse(req.body),fid=factId(a,v),old=h.entries.find(x=>x.fact_id===fid),prev=h.last.get(v.work_id);
    if(old){need(old.actor_id===a.actor_id&&digest(old.intent)===digest(v),'FIELD_WORK_REQUEST_CONFLICT');item={fact_id:fid,idempotent_replay:true};}
    else{
     need(h.entries.length<200,'FIELD_WORK_TEST_HISTORY_LIMIT');need((prev?.fact_id??null)===v.expected_fact_id,'FIELD_WORK_VERSION_CONFLICT');
     const now=new Date((await c.query('SELECT clock_timestamp() AS now')).rows[0].now).toISOString();
     need(!prev||Date.parse(now)>Date.parse(prev.occurred_at),'FIELD_WORK_CLOCK_NOT_ADVANCING');
     const payload={tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:field,actor_id:a.actor_id,grant_source_ref:a.grant_source_ref,recorded_at:now,intent:v,intent_sha256:digest(v),semantics:'MANAGER_DECLARED_PASSIVE_FIELD_WORK_ONLY',test_only:true,action_authority:false,production_eligible:false};
     await recheck();const saved=await c.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[fid,now,source,JSON.stringify({type,payload})]);need(saved.rowCount===1,'FIELD_WORK_REQUEST_CONFLICT');item={fact_id:fid,idempotent_replay:false};
    }
   }else item={field_id:field,current:[...h.last.values()],versions:h.entries,semantics:'MANAGER_DECLARED_PASSIVE_FIELD_WORK_ONLY',action_authority:false};
   await recheck();await c.query('COMMIT');c.release();c=undefined;if(!write)await recheck();
   return reply.send({ok:true,test_only:true,production_eligible:false,item});
  }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});if(e instanceof Hold||e instanceof ManagerAuthorityErrorV1)return reply.code(e.status).send({ok:false,error:e.message});if(e instanceof z.ZodError)return reply.code(400).send({ok:false,error:'INVALID_INPUT'});req.log.error({sqlstate:(e as {code?:string})?.code??null},'manager passive field work failed');return reply.code(503).send({ok:false,error:'FIELD_WORK_UNAVAILABLE'});}finally{c?.release();}
 };
 app.get(path,(req,reply)=>run(req,reply,false));app.post(path,{bodyLimit:8192},(req,reply)=>run(req,reply,true));
}
