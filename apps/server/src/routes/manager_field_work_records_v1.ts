// Passive manager work declarations; explicitly composed TEST_ONLY only.
// Reuse existing field index, formal Manager authority and append-only facts.
// No Program, season, task, dispatch, device, scientific or allocation authority.
import type {FastifyInstance,FastifyRequest,FastifyReply} from 'fastify';
import type {Pool,PoolClient} from 'pg';
import {z} from 'zod';
import {ManagerAuthorityErrorV1,type ManagerAuthorizerV1,type ManagerAuthorityV1,type ManagerActionV1} from '../auth/manager_authority_v1.js';
import {digest} from '../domain/field/soil_csv_p2_v1.js';
import {isIssuedManualWorkRequestLeaseV1,type createManagerManualWorkRequestAuthorityV1} from '../auth/manager_autonomous_draft_authority_v1.js';
import {readCurrentManagerProgramV1,type ProgramFactV1} from '../domain/program/manager_field_program_v1.js';
type Lease=Awaited<ReturnType<ReturnType<typeof createManagerManualWorkRequestAuthorityV1>['authorize']>>;
type NativeScope=Lease['permit']['scope'];
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'] as const;
const sameNative=(a:NativeScope,b:NativeScope)=>keys.every(k=>a?.[k]===b?.[k]&&typeof a?.[k]==='string');
const hex=z.string().regex(/^[a-f0-9]{64}$/);
const instant=z.string().datetime({offset:false});
const declaration=z.object({observed_at:instant,seedbed_fine:z.boolean(),unit:z.literal('BOOLEAN'),evidence_ref:z.string().min(1).max(256)}).strict();
const qualification=z.object({scope:z.object({tenant_id:z.string(),project_id:z.string(),group_id:z.string(),field_id:z.string(),season_id:z.string(),program_id:z.string(),program_fact_id:z.string()}).strict(),dependency_code:z.literal('SEEDBED_UNKNOWN'),kind:z.literal('INSPECTION'),method_ref:z.string().min(1).max(256),support_ref:z.string().min(1).max(256),support_sha256:hex,approval_ref:z.string().min(1).max(256),condition_fact_id:z.string().min(1).max(256),condition_source_sha256:hex,science_result_sha256:hex,valid_from_ms:z.number().int(),valid_until_ms:z.number().int(),qualification_sha256:hex,test_only:z.literal(true),production_hold:z.literal(true),physical_execution:z.literal(false),action_authority:z.literal(false)}).strict();
export type ObservationQualificationV1=z.infer<typeof qualification>;
export type ObservationWorkCurrentV1=(a:ManagerAuthorityV1,q:ObservationQualificationV1,tx:PoolClient)=>Promise<boolean>;

const id=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/);
const text=z.string().trim().min(1).max(1000).refine(x=>!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(x));
const day=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(x=>Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x);
const input=z.object({work_id:id,request_id:id,expected_fact_id:id.nullable(),correction_reason:text.nullable(),title:text,kind:z.enum(['INSPECTION','SAMPLING','MAINTENANCE','OTHER']),status:z.enum(['PLANNED','COMPLETED','CANCELLED']),planned_on:day.nullable(),actual_on:day.nullable(),responsible_label:text.nullable(),result:text.nullable(),observation_declaration:declaration.optional()}).strict().superRefine((v,c)=>{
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
type Entry={fact_id:string,occurred_at:string,actor_id:string,intent:Input,observation_request?:ObservationQualificationV1};
async function history(c:PoolClient,a:ManagerAuthorityV1){
 const q=await c.query("SELECT fact_id,occurred_at,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND record_json#>>'{payload,tenant_id}'=$3 AND record_json#>>'{payload,project_id}'=$4 AND record_json#>>'{payload,group_id}'=$5 AND record_json#>>'{payload,field_id}'=$6 ORDER BY occurred_at,fact_id LIMIT 201",[source,type,...scope(a)]);
 need(q.rows.length<=200,'FIELD_WORK_TEST_HISTORY_LIMIT');
 const last=new Map<string,Entry>();
 const entries:Entry[]=q.rows.map(row=>{
  const p=row.record_json?.payload,v=input.safeParse(p?.intent),at=new Date(row.occurred_at).toISOString();
  need(p&&v.success&&id.safeParse(p.actor_id).success&&p.recorded_at===at&&p.intent_sha256===digest(v.data)&&row.fact_id===factId(a,v.data)&&(p.semantics==='MANAGER_DECLARED_PASSIVE_FIELD_WORK_ONLY'&&!p.observation_request&&!v.data.observation_declaration||p.semantics==='SYSTEM_OBSERVATION_REQUEST_DECLARATION_ONLY_TEST_ONLY'&&qualification.safeParse(p.observation_request).success&&digest(p.observation_request)===p.observation_request_sha256&&v.data.kind==='INSPECTION'&&(v.data.status==='COMPLETED')===!!v.data.observation_declaration)&&p.test_only===true&&p.action_authority===false&&p.production_eligible===false,'FIELD_WORK_INTEGRITY');
  const prev=last.get(v.data.work_id);
  need(v.data.expected_fact_id===(prev?.fact_id??null)&&(!prev||Date.parse(at)>Date.parse(prev.occurred_at)),'FIELD_WORK_CHAIN_INVALID');
  need((!prev||digest(prev.observation_request??null)===digest(p.observation_request??null))&&(!p.observation_request||p.observation_request.scope.field_id===a.field_id&&scope(a).every((x,i)=>x===p.observation_request.scope[keys[i]])&&v.data.work_id===observationId(p.observation_request)),'FIELD_OBSERVATION_CHAIN_INVALID');
  const entry={fact_id:String(row.fact_id),occurred_at:at,actor_id:p.actor_id as string,intent:v.data,...(p.observation_request?{observation_request:p.observation_request}: {})};last.set(v.data.work_id,entry);return entry;
 });
 return {entries,last};
}
export async function readCurrentCompletedInspectionsV1(c:PoolClient,a:ManagerAuthorityV1){
 if(a.action!=='READ_FIELD_WORK_RECORD')throw deniedInspection();
 return [...(await history(c,a)).last.values()].filter(r=>!r.observation_request&&r.intent.kind==='INSPECTION'&&r.intent.status==='COMPLETED'&&r.intent.actual_on!==null)
  .map(r=>({id:r.fact_id,title:r.intent.title,actual_on:r.intent.actual_on!,recorded_at:r.occurred_at}));
}
const deniedInspection=()=>new ManagerAuthorityErrorV1(403,'MEASURE_REVIEW_INSPECTION_SCOPE_DENIED');
export function registerManagerFieldWorkRecordsV1(app:FastifyInstance,pool:Pool,authority:ManagerAuthorizerV1,observationCurrent?:ObservationWorkCurrentV1){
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
   const h=await history(c,a);let item:unknown,reportedObservation:ObservationQualificationV1|undefined;
   const checkObservation=async(q:ObservationQualificationV1)=>{
    if(!observationCurrent||Date.now()>=q.valid_until_ms||!scope(a).every((x,i)=>x===q.scope[keys[i]]))return false;
    const p=await authority.authorize(token,field,'READ_FIELD_PROGRAM');authority.assertCurrent(p,field,'READ_FIELD_PROGRAM');
    if(!sameIdentity(a,p))return false;
    const current=await readCurrentManagerProgramV1(c!,p,q.scope.program_id);
    return current.fact_id===q.scope.program_fact_id&&current.payload.season_id===q.scope.season_id&&current.payload.status==='DRAFT'&&await observationCurrent(a,q,c!);
   };
   if(write){
    const v=input.parse(req.body),fid=factId(a,v),old=h.entries.find(x=>x.fact_id===fid),prev=h.last.get(v.work_id);
    const obs=prev?.observation_request;
    if(obs){
     const d=v.observation_declaration,at=d?Date.parse(d.observed_at):NaN;
     need(await checkObservation(obs)&&prev.actor_id===a.actor_id&&v.status==='COMPLETED'&&!!d&&Number.isFinite(at)&&at>=obs.valid_from_ms&&at<=Date.now()&&at<obs.valid_until_ms&&v.actual_on===d.observed_at.slice(0,10)&&v.title===prev.intent.title&&v.kind===prev.intent.kind&&v.planned_on===prev.intent.planned_on&&v.responsible_label===prev.intent.responsible_label,'FIELD_OBSERVATION_CURRENT_REQUEST_REQUIRED');
     need(prev.intent.status==='PLANNED'||!!old,'FIELD_OBSERVATION_ALREADY_REPORTED');reportedObservation=obs;
    }else need(!v.observation_declaration,'FIELD_OBSERVATION_REQUEST_REQUIRED',400);
    if(old){need(old.actor_id===a.actor_id&&digest(old.intent)===digest(v),'FIELD_WORK_REQUEST_CONFLICT');item={fact_id:fid,idempotent_replay:true};}
    else{
     need(h.entries.length<200,'FIELD_WORK_TEST_HISTORY_LIMIT');need((prev?.fact_id??null)===v.expected_fact_id,'FIELD_WORK_VERSION_CONFLICT');
     const now=new Date((await c.query('SELECT clock_timestamp() AS now')).rows[0].now).toISOString();
     need(!prev||Date.parse(now)>Date.parse(prev.occurred_at),'FIELD_WORK_CLOCK_NOT_ADVANCING');
     const payload={tenant_id:a.tenant_id,project_id:a.project_id,group_id:a.group_id,field_id:field,actor_id:a.actor_id,grant_source_ref:a.grant_source_ref,recorded_at:now,intent:v,intent_sha256:digest(v),semantics:obs?'SYSTEM_OBSERVATION_REQUEST_DECLARATION_ONLY_TEST_ONLY':'MANAGER_DECLARED_PASSIVE_FIELD_WORK_ONLY',...(obs?{observation_request:obs,observation_request_sha256:digest(obs)}:{}),test_only:true,action_authority:false,production_eligible:false};
     await recheck();if(obs)need(await checkObservation(obs),'FIELD_OBSERVATION_CURRENT_REQUEST_REQUIRED');const saved=await c.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[fid,now,source,JSON.stringify({type,payload})]);need(saved.rowCount===1,'FIELD_WORK_REQUEST_CONFLICT');item={fact_id:fid,idempotent_replay:false};
    }
   }else{
    const current=await Promise.all([...h.last.values()].map(async r=>r.observation_request?{...r,observation_status:r.intent.status==='COMPLETED'?'MANAGER_DECLARED_UNVERIFIED':await checkObservation(r.observation_request)?'REQUEST_CURRENT':'REQUEST_NO_LONGER_CURRENT'}:r));
    item={field_id:field,current,versions:h.entries,semantics:'MANAGER_DECLARED_PASSIVE_FIELD_WORK_ONLY',action_authority:false};
   }
   await recheck();if(reportedObservation)need(await checkObservation(reportedObservation),'FIELD_OBSERVATION_CURRENT_REQUEST_REQUIRED');await c.query('COMMIT');c.release();c=undefined;if(!write)await recheck();
   return reply.send({ok:true,test_only:true,production_eligible:false,item});
  }catch(e){if(c)await c.query('ROLLBACK').catch(()=>{});if(e instanceof Hold||e instanceof ManagerAuthorityErrorV1)return reply.code(e.status).send({ok:false,error:e.message});if(e instanceof z.ZodError)return reply.code(400).send({ok:false,error:'INVALID_INPUT'});req.log.error({sqlstate:(e as {code?:string})?.code??null},'manager passive field work failed');return reply.code(503).send({ok:false,error:'FIELD_WORK_UNAVAILABLE'});}finally{c?.release();}
 };
 app.get(path,(req,reply)=>run(req,reply,false));app.post(path,{bodyLimit:8192},(req,reply)=>run(req,reply,true));
}

// Only the exact issued original science result is supplied by the native
// reader. Missing forecast/source is NOT a human observation dependency.
function observationId(q:ObservationQualificationV1){return 'field_obs_'+digest([q.scope,q.approval_ref,q.dependency_code]);}
export function currentSeedbedObservationDependencyV1(science:unknown,q:ObservationQualificationV1,now:number,recheckOriginalCondition=false){
 try{
  const a=science as any,s=a?.results?.sowing,{result_sha256,...body}=a,{qualification_sha256,...qb}=q;
  if(!qualification.safeParse(q).success||qualification_sha256!==digest(qb)||!recheckOriginalCondition&&q.science_result_sha256!==result_sha256||digest(body)!==result_sha256||a.program_fact_id!==q.scope.program_fact_id||a.season_id!==q.scope.season_id||a.test_only!==true||a.action_authority!==false||a.production_eligible!==false||s?.status!=='REFERENCE_CANDIDATE'||s.sowing_readiness!=='WAIT_OR_CHECK'||s.program_fact_id!==q.scope.program_fact_id||s.season_id!==q.scope.season_id||!keys.slice(0,4).every(k=>s.scope?.[k]===q.scope[k])||s.test_only!==true||s.action_authority!==false||s.production_eligible!==false||now<q.valid_from_ms||now>=q.valid_until_ms)return false;
  const rows=s.condition_checks?.filter((r:any)=>r.fact_id===q.condition_fact_id);
  return rows?.length===1&&rows[0].source_sha256===q.condition_source_sha256&&rows[0].reasons?.includes(q.dependency_code)&&Date.parse(rows[0].end)>now&&q.valid_until_ms<=Date.parse(rows[0].end);
 }catch{return false;}
}
// Original field-work fact, same field lock, same versioned request. No new
// DB role/store/route. Observation is NOT a dose or independently verified effect.
export async function materializeManagerObservationRequestV1(c:PoolClient,{lease,readProgram,program,science,readCurrentQualifications,check,clock}:{lease:Lease;readProgram:ManagerAuthorityV1;program:ProgramFactV1;science:unknown;readCurrentQualifications:()=>Promise<readonly ObservationQualificationV1[]>;check:()=>void;clock:()=>number}){
 const scope=lease.permit.scope,hold=(reason:string)=>({status:'HOLD' as const,reason});
 if(!isIssuedManualWorkRequestLeaseV1(lease)||!lease.permit.allowed_observations?.length)return hold('OBSERVATION_PERMIT_REQUIRED');
 const live=async()=>{check();await lease.assertLive();};
 await live();
 const db=(await c.query("SELECT current_database() AS db,current_user AS principal,version() AS engine,pg_catalog.has_schema_privilege(current_user,'public','CREATE') AS can_create")).rows[0];
 need(db?.db===lease.permit.isolated_database_name&&db.principal===lease.permit.isolated_principal&&((/^geox_[a-z0-9_]*test[a-z0-9_]*$/.test(db.db)&&db.can_create===false)||db.db==='template1'&&/Emscripten/.test(db.engine))&&process.env.NODE_ENV!=='production','OBSERVATION_ISOLATION_REQUIRED');
 need(sameNative({...program.payload,program_fact_id:program.fact_id},scope)&&program.payload.status==='DRAFT'&&readProgram.action==='READ_FIELD_PROGRAM'&&readProgram.actor_id===lease.permit.owner_actor_id&&readProgram.credential_ref===lease.captureGrant.credential_ref&&readProgram.mapping_version===lease.captureGrant.mapping_version&&keys.slice(0,4).every(k=>readProgram[k as keyof ManagerAuthorityV1]===scope[k]),'OBSERVATION_SCOPE_MISMATCH');
 const current=async()=>{await live();const rows=await readCurrentQualifications();await live();if(rows.length!==1)return null;const q=rows[0],now=clock();return sameNative(q.scope,scope)&&q.approval_ref===lease.permit.approval_ref&&q.valid_until_ms<=lease.permit.valid_until_ms&&lease.permit.allowed_observations?.some(x=>x.dependency_code===q.dependency_code&&x.method_ref===q.method_ref&&x.kind===q.kind)&&currentSeedbedObservationDependencyV1(science,q,now)?q:null;};
 const q=await current();if(!q)return hold('OBSERVATION_DEPENDENCY_OR_QUALIFICATION_NOT_CURRENT');
 const lock=await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE',[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id]);
 need(lock.rows.length===1&&(await readCurrentManagerProgramV1(c,readProgram,scope.program_id)).fact_id===scope.program_fact_id,'OBSERVATION_PROGRAM_CHANGED');
 const h=await history(c,readProgram),work_id=observationId(q),prev=h.last.get(work_id);
 if(prev){if(prev.intent.status==='COMPLETED')return hold('OBSERVATION_DECLARED_UNVERIFIED_RECHECK');if(prev.observation_request?.condition_fact_id===q.condition_fact_id&&prev.observation_request?.condition_source_sha256===q.condition_source_sha256&&prev.observation_request?.method_ref===q.method_ref&&prev.observation_request?.support_ref===q.support_ref&&prev.observation_request?.support_sha256===q.support_sha256&&prev.observation_request?.valid_until_ms>clock())return {status:'OBSERVATION_REQUEST_REPLAY' as const,fact_id:prev.fact_id};return hold('OBSERVATION_PRIOR_REQUEST_RECONCILIATION_REQUIRED');}
 if(h.entries.length>=200)return hold('FIELD_WORK_TEST_HISTORY_LIMIT');
 const v=input.parse({work_id,request_id:'obs_'+digest([work_id,q.qualification_sha256]),expected_fact_id:null,correction_reason:null,title:'Inspect current seedbed condition',kind:'INSPECTION',status:'PLANNED',planned_on:new Date(clock()).toISOString().slice(0,10),actual_on:null,responsible_label:null,result:null});
 const at=new Date((await c.query('SELECT clock_timestamp() AS now')).rows[0].now).toISOString(),fid=factId(readProgram,v),again=await current();
 if(!again||digest(again)!==digest(q))return hold('OBSERVATION_QUALIFICATION_CHANGED');
 const payload={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,actor_id:lease.permit.owner_actor_id,grant_source_ref:lease.permit.grant_source_ref,recorded_at:at,intent:v,intent_sha256:digest(v),semantics:'SYSTEM_OBSERVATION_REQUEST_DECLARATION_ONLY_TEST_ONLY',observation_request:q,observation_request_sha256:digest(q),test_only:true,action_authority:false,production_eligible:false};
 const saved=await c.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,$2::timestamptz,$3,$4::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[fid,at,source,JSON.stringify({type,payload})]);need(saved.rowCount===1,'FIELD_OBSERVATION_REQUEST_CONFLICT');await live();
 return {status:'OBSERVATION_REQUEST_RECORDED' as const,fact_id:fid};
}
