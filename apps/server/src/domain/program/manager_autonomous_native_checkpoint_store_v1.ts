// Shared original FOP autonomous checkpoint persistence. Private TEST_ONLY
// background host only; not a public write API or a second planning model.
// The ordinary Program reader can show only an exact, sanitized last record.
import type {Pool,PoolClient} from 'pg';
import {digest} from '../field/soil_csv_p2_v1.js';
import type {ManagerAuthorityV1} from '../../auth/manager_authority_v1.js';
import type {ProgramFactV1} from './manager_field_program_v1.js';
import type {AutonomousVirtualIrrigationReceiptV1} from '../../services/manager_autonomous_virtual_irrigation_v1.js';
import type {AutonomousReferenceCheckpointV1 as Checkpoint} from '../../services/manager_autonomous_reference_loop_v1.js';
import {nativeAutonomousDispatchAdmissionV1} from '../../services/manager_autonomous_native_dispatch_v1.js';
type Scope=Checkpoint['scope']&{program_fact_id:string};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'] as const;
const source='fop/autonomous/native-checkpoint/test-only/v1',type='fop_autonomous_native_checkpoint_test_only_v1';
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(v);
function need(v:unknown,code='NATIVE_CHECKPOINT_INTEGRITY'):asserts v{if(!v)throw Error(code);}
const scopeMatch=(a:Checkpoint['scope'],b:Scope)=>keys.slice(0,6).every(k=>id(a?.[k as keyof Checkpoint['scope']])&&a[k as keyof Checkpoint['scope']]===b[k]);
const key=(scope:Scope,approval:string,rev:number)=>'fop_native_checkpoint_'+digest([keys.map(k=>scope[k]),approval,rev]);
type Stored={scope:Scope;approval_ref:string;valid_until_ms:number;checkpoint:Checkpoint;test_only:true;physical_execution:false;action_authority:false};
function validCheckpoint(x:Checkpoint,scope:Scope,approval:string,until:number){
 need(x&&scopeMatch(x.scope,scope)&&x.approval_ref===approval&&x.test_only===true&&x.production_hold===true&&x.physical_execution===false&&x.action_authority===false&&Number.isSafeInteger(x.revision)&&x.revision>0&&Number.isSafeInteger(x.checked_at_ms)&&x.checked_at_ms>0&&['WAIT','REVIEW_REQUIRED','AWAITING_AUTHORIZATION','STOPPED'].includes(x.state)&&/^[A-Z0-9_]{1,128}$/.test(x.reason)&&Array.isArray(x.candidate_ids)&&x.candidate_ids.length<=128&&x.candidate_ids.every(id)&&(x.source_event_ref===null||id(x.source_event_ref))&&(x.program_fact_id===null||x.program_fact_id===scope.program_fact_id));
 if(x.state==='STOPPED')need(x.next_check_at_ms===null&&!x.candidate_ids.length&&!x.plan_review&&!x.last_plan_review&&!x.draft_result,'NATIVE_CHECKPOINT_STOPPED_HAS_ACTION');
 else need(Number.isSafeInteger(x.next_check_at_ms)&&x.next_check_at_ms!>=x.checked_at_ms&&x.next_check_at_ms!<=until&&x.checked_at_ms<=until,'NATIVE_CHECKPOINT_WINDOW');
 for(const plan of [x.plan_review,x.last_plan_review])if(plan)need(scopeMatch(plan.scope,scope)&&plan.program_fact_id===scope.program_fact_id&&plan.test_only===true&&plan.production_hold===true&&plan.action_authority===false&&plan.physical_execution===false);
}
function decode(row:any,scope:Scope,approval?:string):Stored{
 const p=row?.record_json?.payload,b=p?.body as Stored|undefined;
 need(row?.source===source&&row.record_json?.type===type&&b&&p.body_sha256===digest(b)&&keys.every(k=>id(scope[k])&&b.scope?.[k]===scope[k]&&p[k]===scope[k])&&id(b.approval_ref)&&p.approval_ref===b.approval_ref&&(!approval||approval===b.approval_ref)&&Number.isSafeInteger(b.valid_until_ms)&&b.test_only===true&&b.action_authority===false&&b.physical_execution===false&&row.fact_id===key(scope,b.approval_ref,b.checkpoint?.revision));
 validCheckpoint(b.checkpoint,scope,b.approval_ref,b.valid_until_ms);return b;
}
const where="source=$1 AND record_json->>'type'=$2 AND record_json#>>'{payload,tenant_id}'=$3 AND record_json#>>'{payload,project_id}'=$4 AND record_json#>>'{payload,group_id}'=$5 AND record_json#>>'{payload,field_id}'=$6 AND record_json#>>'{payload,season_id}'=$7 AND record_json#>>'{payload,program_id}'=$8 AND record_json#>>'{payload,program_fact_id}'=$9";
const params=(scope:Scope)=>[source,type,...keys.map(k=>scope[k])];
async function readLatest(c:Pick<PoolClient,'query'>,scope:Scope,approval:string){
 const rows=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE "+where+" AND record_json#>>'{payload,approval_ref}'=$10 ORDER BY (record_json#>>'{payload,body,checkpoint,revision}')::int DESC LIMIT 2",[...params(scope),approval])).rows;
 if(!rows.length)return null;
 const current=decode(rows[0],scope,approval);if(rows.length>1)need(decode(rows[1],scope,approval).checkpoint.revision===current.checkpoint.revision-1,'NATIVE_CHECKPOINT_REVISION_CONFLICT');
 return current;
}
export function createNativeAutonomousCheckpointStoreV1(config:{pool:Pool;scope:Scope;approval_ref:string;valid_until_ms:number;grantCurrent:()=>Promise<boolean>;clock:()=>number}){
 // Preserve original native-only lane. No real customer, Windows, live source
 // or physical execution is ever admitted by this helper.
 need(nativeAutonomousDispatchAdmissionV1()&&process.env.FOP_B13_NATIVE_DURABLE_CHECKPOINT_TEST_ONLY==='1','NATIVE_CHECKPOINT_PRIVATE_RUNTIME_ONLY');
 const {pool,grantCurrent,clock}=config,scope=structuredClone(config.scope),approval=config.approval_ref,until=config.valid_until_ms;
 need(keys.every(k=>id(scope[k]))&&id(approval)&&Number.isSafeInteger(until)&&until>clock(),'NATIVE_CHECKPOINT_SCOPE_INVALID');
 async function transaction<T>(fn:(c:PoolClient)=>Promise<T>){
  const c=await pool.connect();
  try{
   const db=(await c.query("SELECT current_database() AS db,current_user AS principal,pg_catalog.has_schema_privilege(current_user,'public','CREATE') AS can_create")).rows[0];
   need(db?.db==='geox_p6_bc_native_test'&&db.principal==='geox_runtime_v1'&&db.can_create===false,'NATIVE_CHECKPOINT_DATABASE_DENIED');
   await c.query('BEGIN ISOLATION LEVEL READ COMMITTED');await c.query("SET LOCAL lock_timeout='5s'");await c.query("SET LOCAL statement_timeout='15s'");
   const value=await fn(c);await c.query('COMMIT');return value;
  }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
 }
 return Object.freeze({
  async readCheckpoint(){return transaction(async c=>{const latest=await readLatest(c,scope,approval);if(latest)need(latest.valid_until_ms===until,'NATIVE_CHECKPOINT_AUTHORIZATION_CONFLICT');return latest?.checkpoint??null;});},
  async persist(expected:number,next:Checkpoint){
   validCheckpoint(next,scope,approval,until);need(Number.isSafeInteger(expected)&&expected>=0&&next.revision===expected+1,'NATIVE_CHECKPOINT_CAS');
   if(next.state!=='STOPPED')need(clock()<until&&await grantCurrent(),'NATIVE_CHECKPOINT_GRANT_REVOKED');
   await transaction(async c=>{
    const lock=await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE',keys.slice(0,4).map(k=>scope[k]));
    need(lock.rows.length===1,'NATIVE_CHECKPOINT_FIELD_LOCK');
    const before=await readLatest(c,scope,approval);
    need((before?.checkpoint.revision??0)===expected&&(!before||before.valid_until_ms===until&&before.checkpoint.state!=='STOPPED'&&before.checkpoint.checked_at_ms<=next.checked_at_ms),'NATIVE_CHECKPOINT_CAS');
    const body:Stored={scope,approval_ref:approval,valid_until_ms:until,checkpoint:structuredClone(next),test_only:true,physical_execution:false,action_authority:false};
    if(next.state!=='STOPPED')need(clock()<until&&await grantCurrent(),'NATIVE_CHECKPOINT_GRANT_REVOKED');
    const q=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,clock_timestamp(),$2,$3::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",[key(scope,approval,next.revision),source,JSON.stringify({type,payload:{...scope,approval_ref:approval,body,body_sha256:digest(body)}})]);
    need(q.rowCount===1,'NATIVE_CHECKPOINT_CAS');
    if(next.state!=='STOPPED')need(clock()<until&&await grantCurrent(),'NATIVE_CHECKPOINT_GRANT_REVOKED');
   });
  }
 });
}
export type NativeAutonomousStatusV1={lane?:'NATIVE_SIMULATION_TEST_ONLY'|'ISOLATED_MODEL_TEST_ONLY';model_receipt?:{water_m3:number;estimated_cost:number;currency:'EUR'|'CNY';actual_cost:null;native_receipt:false};state:Checkpoint['state'];reason:string;checked_at_ms:number;next_check_at_ms:number|null;recorded_revision:number;freshness:'LAST_RECORDED'|'CHECK_OVERDUE'|'AUTHORIZATION_WINDOW_ENDED'|'STOPPED';test_only:true;action_authority:false;physical_execution:false};
export async function readNativeAutonomousStatusV1(c:Pick<PoolClient,'query'>,grant:ManagerAuthorityV1,p:ProgramFactV1,now=Date.now()):Promise<NativeAutonomousStatusV1|null>{
 const scope:Scope={tenant_id:p.payload.tenant_id,project_id:p.payload.project_id,group_id:p.payload.group_id,field_id:p.payload.field_id,season_id:p.payload.season_id,program_id:p.payload.program_id,program_fact_id:p.fact_id};
 need(grant.action==='READ_FIELD_PROGRAM'&&keys.slice(0,4).every(k=>grant[k as keyof ManagerAuthorityV1]===scope[k]),'NATIVE_CHECKPOINT_READ_SCOPE_DENIED');
 // This is historical status only. No service credential, delegation ref or
 // scientific candidate payload leaves the original Program read boundary.
 const rows=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE "+where+" ORDER BY occurred_at DESC,fact_id DESC LIMIT 2",params(scope))).rows;
 if(!rows.length)return null;
 try{
  const b=decode(rows[0],scope),x=b.checkpoint;
  if(rows.length===2){const prior=decode(rows[1],scope);need(prior.approval_ref!==b.approval_ref||prior.checkpoint.revision===x.revision-1,'NATIVE_CHECKPOINT_REVISION_CONFLICT');}
  const freshness=x.state==='STOPPED'?'STOPPED':now>=b.valid_until_ms?'AUTHORIZATION_WINDOW_ENDED':x.next_check_at_ms!==null&&now>x.next_check_at_ms+5000?'CHECK_OVERDUE':'LAST_RECORDED';
  return {lane:'NATIVE_SIMULATION_TEST_ONLY',state:x.state,reason:x.reason,checked_at_ms:x.checked_at_ms,next_check_at_ms:x.next_check_at_ms,recorded_revision:x.revision,freshness,test_only:true,action_authority:false,physical_execution:false};
 }catch{return null;}
}


// Trusted, explicitly composed local synthetic product trial only. The
// checkpoint and virtual model receipt are read from the actual runtime's
// journal; this read adapter never makes a modeled receipt a native or real
// one and does not introduce a production write endpoint.
export type IsolatedAutonomousModelReadPortV1={
 mode:'TEST_ONLY';source_lane:'SIMULATED_DEV_ONLY';
 read:(input:{scope:Scope;actor_id:string})=>Promise<{scope:Scope;approval_ref:string;valid_until_ms:number;checkpoint:Checkpoint;receipt:AutonomousVirtualIrrigationReceiptV1|null;test_only:true;physical_execution:false}|null>;
};
export async function readIsolatedAutonomousModelStatusV1(port:IsolatedAutonomousModelReadPortV1,grant:ManagerAuthorityV1,p:ProgramFactV1,now=Date.now()):Promise<NativeAutonomousStatusV1|null>{
 if(port.mode!=='TEST_ONLY'||port.source_lane!=='SIMULATED_DEV_ONLY')return null;
 const scope:Scope={tenant_id:p.payload.tenant_id,project_id:p.payload.project_id,group_id:p.payload.group_id,field_id:p.payload.field_id,season_id:p.payload.season_id,program_id:p.payload.program_id,program_fact_id:p.fact_id};
 need(grant.action==='READ_FIELD_PROGRAM'&&keys.slice(0,4).every(k=>grant[k as keyof ManagerAuthorityV1]===scope[k]),'ISOLATED_MODEL_READ_SCOPE_DENIED');
 try{
  const b=await port.read({scope,actor_id:grant.actor_id});if(!b)return null;
  need(b.test_only===true&&b.physical_execution===false&&keys.every(k=>b.scope[k]===scope[k])&&id(b.approval_ref)&&Number.isSafeInteger(b.valid_until_ms),'ISOLATED_MODEL_SCOPE');
  const x=b.checkpoint;validCheckpoint(x,scope,b.approval_ref,b.valid_until_ms);
  let model_receipt:NativeAutonomousStatusV1['model_receipt'];
  if(b.receipt){
   const r=b.receipt,c=r.cost,m=r.simulation;
   need(r.test_only===true&&r.production_hold===true&&r.physical_execution===false&&r.formal_eligible===false&&r.native_receipt===false&&r.actual_consumption===false&&scopeMatch(r.scope,scope)&&r.program_fact_id===scope.program_fact_id&&r.approval_ref===b.approval_ref&&id(r.receipt_id)&&id(r.grant_ref)&&id(r.source_event_ref)&&r.receipt_id==='sim-'+digest([keys.slice(0,6).map(k=>scope[k]),r.approval_ref,r.grant_ref,p.fact_id,r.source_event_ref])&&m.status==='SIMULATED_MODEL_RESULT_TEST_ONLY'&&m.actual_metered_volume_l===null&&m.physical_execution===false&&c.actual_cost===null&&['EUR','CNY'].includes(c.currency)&&[c.modeled_water_m3,c.unit_price_per_m3,c.modeled_total].every(n=>Number.isFinite(n)&&n>=0)&&Math.abs(c.modeled_water_m3-m.simulated_calculated_volume_l/1000)<1e-9&&Math.round(c.modeled_water_m3*c.unit_price_per_m3*100)/100===c.modeled_total,'ISOLATED_MODEL_RECEIPT_INVALID');
   model_receipt={water_m3:c.modeled_water_m3,estimated_cost:c.modeled_total,currency:c.currency,actual_cost:null,native_receipt:false};
  }
  const freshness=x.state==='STOPPED'?'STOPPED':now>=b.valid_until_ms?'AUTHORIZATION_WINDOW_ENDED':x.next_check_at_ms!==null&&now>x.next_check_at_ms+5000?'CHECK_OVERDUE':'LAST_RECORDED';
  return {lane:'ISOLATED_MODEL_TEST_ONLY',state:x.state,reason:x.reason,checked_at_ms:x.checked_at_ms,next_check_at_ms:x.next_check_at_ms,recorded_revision:x.revision,freshness,test_only:true,action_authority:false,physical_execution:false,...(model_receipt?{model_receipt}:{})};
 }catch{return null;}
}
