// FOP-only TEST_ONLY same-season bridge to the already guarded native B5
// simulation reader. It neither issues a Task nor changes the B-Line gate.
// This is a separate simulated operating evidence record, never a
// manager/season-operating/v1 actual/declared voucher or stock deduction.
import type {Pool,PoolClient} from 'pg';
import type {ManagerAuthorityV1} from '../../auth/manager_authority_v1.js';
import {readCurrentManagerProgramV1,listManagerProgramInputsV1} from './manager_field_program_v1.js';
import {digest} from '../field/soil_csv_p2_v1.js';
import {readActualManagerFdwP16CaseV0,readNativeFopSimulationEventV0,type AuthorizedFdwP16ReadV0} from '../../product_projection/customer/fop_fdW_p16_test_only_source_v0.js';
import {projectIrrigationOutcomeCaseV0,type FopCaseRefV0,type FopReadSourcesV0,type FopScopeV0} from '../../product_projection/customer/irrigation_outcome_case_v1.js';
import {isDeepStrictEqual} from 'node:util';
type ProgramScope=FopScopeV0&{season_id:string;program_id:string;program_fact_id:string};
type Comparison=Omit<NonNullable<FopReadSourcesV0['controlled_comparison']>,'scope'|'operation_plan_id'>;
export type NativeSimulatedOperatingPermitV1={
 purpose:'BIND_AND_READ_NATIVE_SIMULATED_OPERATING_TEST_ONLY';status:'ACTIVE';test_only:true;production_hold:true;physical_execution:false;
 scope:ProgramScope;owner_actor_id:string;approval_ref:string;valid_until_ms:number;
 case_ref:FopCaseRefV0;operation_plan_id:string;operation_plan_fact_id:string;comparison:Comparison;
};
type SourcePorts={
 readCurrentPermit:()=>NativeSimulatedOperatingPermitV1|null;
 assertCurrentAuthority:()=>void;
 readAuthorizedCase:AuthorizedFdwP16ReadV0;
 clock?:()=>number;
};
const scopeKeys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'] as const;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(v);
const sameScope=(a:ProgramScope,b:ProgramScope)=>scopeKeys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
function need(x:unknown,code='NATIVE_SIMULATED_OPERATING_HELD'):asserts x{if(!x)throw Error(code);}
const bindingSource='fop/autonomous/native-program-binding/test-only/v1',bindingType='fop_native_program_binding_test_only_v1';
const operatingSource='fop/autonomous/native-simulated-operating/test-only/v1',operatingType='fop_native_simulated_operating_test_only_v1';
const factScope=(s:ProgramScope)=>[s.tenant_id,s.project_id,s.group_id,s.field_id];
const bindingId=(p:NativeSimulatedOperatingPermitV1)=>'fop_sim_link_'+digest([...factScope(p.scope),p.operation_plan_id]);
const operationId=(s:ProgramScope,receipt:string)=>'fop_sim_operating_'+digest([...factScope(s),receipt]);
const fieldScope=(s:ProgramScope):FopScopeV0=>({tenant_id:s.tenant_id,project_id:s.project_id,group_id:s.group_id,field_id:s.field_id});
const privateGate=()=>{
 if(process.env.FOP_B6_SIMULATED_OPERATING_TEST_ONLY!=='1'||process.env.FOP_B5_NATIVE_READ_TEST_ONLY!=='1'||process.env.FOP_B4_AS_EXECUTED_TEST_ONLY!=='1'||process.env.FOP_B1_NATIVE_TEST_ONLY!=='1'||
   process.env.GEOX_RUNTIME_ENV!=='test'||process.env.NODE_ENV==='production'||process.env.P6_TEST_ONLY!=='1'||
   process.env.GITHUB_REPOSITORY!=='liyongshang44-max/farm-decision-workspace'||process.env.GITHUB_HEAD_REF!=='acceptance/fop01b-native-b1-private'||
   process.env.GITHUB_EVENT_NAME!=='pull_request'||process.env.RUNNER_ENVIRONMENT!=='github-hosted'||process.env.GITHUB_ACTIONS!=='true')
  throw Error('NATIVE_SIMULATED_OPERATING_PRIVATE_RUNTIME_ONLY');
};
const validComparison=(x:Comparison)=>x?.evidence_class==='TEST_ONLY'&&id(x.source_ref)&&
 [x.pre_fraction,x.post_fraction].every(v=>Number.isFinite(v)&&v>=0&&v<=1)&&Number.isFinite(x.depth_top_cm)&&Number.isFinite(x.depth_bottom_cm)&&x.depth_top_cm>=0&&x.depth_bottom_cm>x.depth_top_cm&&
 Number.isFinite(x.water_rate_eur_m3)&&x.water_rate_eur_m3>=0;
const validPermit=(permit:NativeSimulatedOperatingPermitV1,now:number)=>permit?.purpose==='BIND_AND_READ_NATIVE_SIMULATED_OPERATING_TEST_ONLY'&&permit.status==='ACTIVE'&&permit.test_only===true&&permit.production_hold===true&&permit.physical_execution===false&&
 scopeKeys.every(k=>id(permit.scope?.[k]))&&id(permit.owner_actor_id)&&id(permit.approval_ref)&&id(permit.operation_plan_id)&&id(permit.operation_plan_fact_id)&&
 permit.case_ref?.kind==='CASE'&&id(permit.case_ref.id)&&Number.isSafeInteger(permit.case_ref.version)&&permit.case_ref.version>0&&/^sha256:[a-f0-9]{64}$/.test(permit.case_ref.content_hash)&&
 Number.isSafeInteger(permit.valid_until_ms)&&permit.valid_until_ms>now&&permit.valid_until_ms-now<=24*3600000&&validComparison(permit.comparison);
function currentPermit(a:ManagerAuthorityV1,raw:NativeSimulatedOperatingPermitV1,ports:SourcePorts){
 const now=ports.clock??Date.now,permit=structuredClone(raw);
 const check=()=>{
  ports.assertCurrentAuthority();const live=ports.readCurrentPermit();
  need(validPermit(permit,now())&&!!live&&validPermit(live,now())&&isDeepStrictEqual(live,permit)&&a.action==='READ_FIELD_PROGRAM'&&
   a.actor_id===permit.owner_actor_id&&a.valid_until_ms>now()&&Object.entries(fieldScope(permit.scope)).every(([k,v])=>a[k as keyof ManagerAuthorityV1]===v),'NATIVE_SIMULATED_OPERATING_PERMIT_DENIED');
 };
 check();return {permit,check};
}
async function transaction<T>(pool:Pool,fn:(c:PoolClient)=>Promise<T>,budgetLock=false){
 privateGate();const c=await pool.connect();
 try{
  const identity=(await c.query('SELECT current_database() AS db,current_user AS principal')).rows[0];
  need(identity?.db==='geox_p6_bc_native_test'&&identity?.principal==='geox_runtime_v1','NATIVE_SIMULATED_OPERATING_DATABASE_DENIED');
  await c.query(budgetLock?'BEGIN ISOLATION LEVEL READ COMMITTED':'BEGIN ISOLATION LEVEL REPEATABLE READ');await c.query("SET LOCAL lock_timeout='5s'");await c.query("SET LOCAL statement_timeout='15s'");
  const value=await fn(c);await c.query('COMMIT');return value;
 }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
}
async function program(c:PoolClient,a:ManagerAuthorityV1,s:ProgramScope){
 const fact=await readCurrentManagerProgramV1(c,a,s.program_id);
 need(fact.fact_id===s.program_fact_id&&fact.payload.season_id===s.season_id&&fact.source==='manager/field-program/v1'&&['DRAFT','ACTIVE'].includes(fact.payload.status),'NATIVE_SIMULATED_OPERATING_PROGRAM_MISMATCH');
 const catalog=await listManagerProgramInputsV1(c,a),season=catalog.seasons.find(x=>x.season_id===s.season_id);
 need(season&&season.crop===fact.payload.crop_code&&season.status!=='CLOSED'&&season.start_date&&season.end_date,'NATIVE_SIMULATED_OPERATING_SEASON_MISMATCH');
 return {fact,season};
}
async function readFact(c:PoolClient,id:string,source:string,type:string){
 const q=await c.query('SELECT fact_id,source,record_json FROM public.facts WHERE fact_id=$1 LIMIT 2',[id]);
 if(!q.rows.length)return null;
 need(q.rows.length===1&&q.rows[0].source===source&&q.rows[0].record_json?.type===type,'NATIVE_SIMULATED_OPERATING_FACT_CONFLICT');
 const p=q.rows[0].record_json.payload;need(p?.body&&p.body_sha256===digest(p.body)&&p.test_only===true&&p.production_eligible===false&&p.action_authority===false&&p.physical_execution===false&&scopeKeys.every(k=>p[k]===p.body.scope?.[k]),'NATIVE_SIMULATED_OPERATING_FACT_INTEGRITY');
 return p.body;
}
async function insertFact(c:PoolClient,factId:string,source:string,type:string,body:Record<string,unknown>){
 const before=await readFact(c,factId,source,type);
 if(before){need(isDeepStrictEqual(before,body),'NATIVE_SIMULATED_OPERATING_IDEMPOTENCY_CONFLICT');return true;}
 const scoped=body.scope as ProgramScope;need(scoped&&scopeKeys.every(k=>id(scoped[k])));
 const payload={...scoped,body,body_sha256:digest(body),test_only:true,production_eligible:false,action_authority:false,physical_execution:false};
 const q=await c.query("INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,clock_timestamp(),$2,$3::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id",[factId,source,JSON.stringify({type,payload})]);
 need(q.rowCount===1,'NATIVE_SIMULATED_OPERATING_CONCURRENT_RECHECK');
 return false;
}
const exactCaseReader=(permit:NativeSimulatedOperatingPermitV1,ports:SourcePorts):AuthorizedFdwP16ReadV0=>async request=>{
 const result=await ports.readAuthorizedCase(request);const r=result as {case?:{crop_cycle_id?:string}}|null;
 need(r?.case?.crop_cycle_id===permit.scope.season_id,'NATIVE_SIMULATED_OPERATING_CASE_SEASON_MISMATCH');return result;
};
function bindingBody(permit:NativeSimulatedOperatingPermitV1){
 return {scope:permit.scope,owner_actor_id:permit.owner_actor_id,approval_ref:permit.approval_ref,case_ref:permit.case_ref,operation_plan_id:permit.operation_plan_id,
  operation_plan_fact_id:permit.operation_plan_fact_id,comparison:permit.comparison,test_only:true,production_hold:true,physical_execution:false,action_authority:false};
}
// Bind the exact original native CREATED plan to the saved FOP Program before
// any native Task/Receipt exists. This is not dispatch authority. A duplicate
// link is okay; a different program for the same operation plan is not.
export async function bindNativeSimulatedOperatingProgramV1(pool:Pool,a:ManagerAuthorityV1,raw:NativeSimulatedOperatingPermitV1,ports:SourcePorts){
 privateGate();const {permit,check}=currentPermit(a,raw,ports),id=bindingId(permit),body=bindingBody(permit);
 return transaction(pool,async c=>{
  check();const savedProgram=await program(c,a,permit.scope);const before=await readFact(c,id,bindingSource,bindingType);
  if(before){need(isDeepStrictEqual(before,body),'NATIVE_SIMULATED_OPERATING_BINDING_CONFLICT');check();return {binding_fact_id:id,idempotent_replay:true};}
  const source=await readActualManagerFdwP16CaseV0(fieldScope(permit.scope),permit.case_ref.id,exactCaseReader(permit,ports));
  need(source.case_record.current===true&&source.case_record.decision==='APPROVE'&&isDeepStrictEqual(source.case_record.ref,permit.case_ref),'NATIVE_SIMULATED_OPERATING_CASE_MISMATCH');
  const p=(await c.query("SELECT record_json FROM public.facts WHERE fact_id=$1 AND record_json->>'type'='operation_plan_v1' LIMIT 2",[permit.operation_plan_fact_id])).rows;
  const plan=p[0]?.record_json?.payload;
  need(p.length===1&&plan?.source==='FOP_P16_BUSINESS_DECISION_TEST_ONLY'&&plan.status==='CREATED'&&plan.operation_plan_id===permit.operation_plan_id&&
   Object.entries(fieldScope(permit.scope)).every(([k,v])=>plan[k]===v)&&isDeepStrictEqual(plan.business_case_source?.case_ref,permit.case_ref),'NATIVE_SIMULATED_OPERATING_PLAN_MISMATCH');
  const amount=plan.parameters?.irrigation_mm,cap=savedProgram.fact.payload.constraints?.max_irrigation_mm_per_day;
  need(typeof amount==='number'&&Number.isFinite(amount)&&amount>0&&typeof cap==='number'&&Number.isFinite(cap)&&amount<=cap&&
   Number.isSafeInteger(plan.time_window?.start_ts)&&Number.isSafeInteger(plan.time_window?.end_ts)&&plan.time_window.start_ts<plan.time_window.end_ts&&
   new Date(plan.time_window.start_ts).toISOString().slice(0,10)>=savedProgram.season.start_date!&&new Date(plan.time_window.end_ts).toISOString().slice(0,10)<=savedProgram.season.end_date!,'NATIVE_SIMULATED_OPERATING_PLAN_CONSTRAINT_MISMATCH');
  const idx=(await c.query('SELECT source_fact_id,status,act_task_id,receipt_fact_id FROM public.operation_plan_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 AND operation_plan_id=$5',[...factScope(permit.scope),permit.operation_plan_id])).rows;
  need(idx.length===1&&idx[0].source_fact_id===permit.operation_plan_fact_id&&idx[0].status==='CREATED'&&idx[0].act_task_id===null&&idx[0].receipt_fact_id===null,'NATIVE_SIMULATED_OPERATING_BIND_BEFORE_TASK_REQUIRED');
  check();const replay=await insertFact(c,id,bindingSource,bindingType,body);check();return {binding_fact_id:id,idempotent_replay:replay};
 });
}
// Consume only the original native B5 readback, whose own private guard,
// actual native receipt/as-executed/acceptance chain and case checks remain
// mandatory. Its existing comparison calculation is reused; not actual cost.
export async function recordNativeSimulatedOperatingV1(pool:Pool,a:ManagerAuthorityV1,raw:NativeSimulatedOperatingPermitV1,ports:SourcePorts){
 privateGate();const {permit,check}=currentPermit(a,raw,ports),linkId=bindingId(permit);
 return transaction(pool,async c=>{
  check();await program(c,a,permit.scope);
  const binding=await readFact(c,linkId,bindingSource,bindingType);
  need(binding&&isDeepStrictEqual(binding,bindingBody(permit)),'NATIVE_SIMULATED_OPERATING_PREBOUND_PROGRAM_REQUIRED');
  // Same PG role/transaction and source guard; the original reader uses only
  // query() and still independently checks database identity.
  const source=await readNativeFopSimulationEventV0(c,fieldScope(permit.scope),permit.case_ref.id,exactCaseReader(permit,ports));
  need(source.case_record.current&&source.case_record.decision==='APPROVE'&&isDeepStrictEqual(source.case_record.ref,permit.case_ref)&&
   source.link_candidates.length===1&&source.link_candidates[0].operation_plan_id===permit.operation_plan_id&&source.link_candidates[0].operation_plan_fact_id===permit.operation_plan_fact_id,'NATIVE_SIMULATED_OPERATING_CHAIN_MISMATCH');
  source.controlled_comparison={...structuredClone(permit.comparison),scope:fieldScope(permit.scope),operation_plan_id:permit.operation_plan_id};
  const v=projectIrrigationOutcomeCaseV0(source,new Date((ports.clock??Date.now)()).toISOString()),cmp=v.controlled_comparison;
  need(v.case_link.status==='EXACT_VERIFIED'&&v.operation.operation_plan_id===permit.operation_plan_id&&id(v.operation.receipt_fact_id)&&id(v.operation.task_id)&&id(v.operation.as_executed_record_id)&&
   id(v.acceptance.source_fact_id)&&v.acceptance.verdict!=='PASS'&&v.execution.source_lane==='SIMULATED_DEV_ONLY'&&v.execution.actual_applied_amount===null&&
   v.cost.total_actual_cost===null&&v.cost.verified_partial_amount===null&&cmp?.evidence_class==='TEST_ONLY'&&cmp.actual_cost===null&&cmp.estimated_total_cost===null&&cmp.cost_basis==='SCENARIO_ESTIMATE_NOT_ACTUAL','NATIVE_SIMULATED_OPERATING_RECEIPT_OR_COST_UNVERIFIED');
  const reread=await readActualManagerFdwP16CaseV0(fieldScope(permit.scope),permit.case_ref.id,exactCaseReader(permit,ports));
  need(isDeepStrictEqual(reread.case_record.ref,source.case_record.ref)&&reread.case_record.decision==='APPROVE','NATIVE_SIMULATED_OPERATING_CASE_CHANGED');
  need(Number.isSafeInteger(Math.round(cmp.estimated_water_cost_eur*100)),'NATIVE_SIMULATED_OPERATING_COST_RANGE');
  const fid=operationId(permit.scope,v.operation.receipt_fact_id!);
  const body={scope:permit.scope,binding_fact_id:linkId,case_ref:permit.case_ref,operation_plan_id:permit.operation_plan_id,
   operation_plan_fact_id:permit.operation_plan_fact_id,task_id:v.operation.task_id,receipt_fact_id:v.operation.receipt_fact_id,as_executed_record_id:v.operation.as_executed_record_id,acceptance_fact_id:v.acceptance.source_fact_id,
   simulated_consumption:{quantity:cmp.simulated_volume_l/1000,unit:'m3',actual_quantity:null},
   simulated_water_cost:{estimated_amount_minor:Math.round(cmp.estimated_water_cost_eur*100),currency:'EUR',unit_price_eur_m3:cmp.water_rate_eur_m3,price_ref:cmp.source_ref,actual_cost:null},
   actual_operating_fact_written:false,semantics:'NATIVE_SIMULATION_OPERATING_REFERENCE_NOT_ACTUAL',test_only:true,production_hold:true,formal_eligible:false,physical_execution:false,action_authority:false};
  check();const replay=await insertFact(c,fid,operatingSource,operatingType,body);check();
  return {fact_id:fid,idempotent_replay:replay,item:body};
 });
}

// Read the exact prebound native plan and simulator binding for the original
// private background host. No new planner or dispatch permission is minted.
// Real resource authority stays with the applicable isolated adapter.
export async function readPreboundNativeSimulatedPlanV1(pool:Pool,a:ManagerAuthorityV1,raw:NativeSimulatedOperatingPermitV1,ports:SourcePorts,deviceId:string){
 privateGate();need(process.env.FOP_B8_NATIVE_AUTONOMOUS_DISPATCH_TEST_ONLY==='1'&&process.env.FOP_B7_NATIVE_AUTONOMOUS_TEST_ONLY==='1'&&id(deviceId),'NATIVE_AUTONOMOUS_PRIVATE_RUNTIME_REQUIRED');
 const {permit,check}=currentPermit(a,raw,ports),linkId=bindingId(permit);
 return transaction(pool,async c=>{
  check();const saved=await program(c,a,permit.scope);
  const binding=await readFact(c,linkId,bindingSource,bindingType);
  need(binding&&isDeepStrictEqual(binding,bindingBody(permit)),'NATIVE_SIMULATED_OPERATING_PREBOUND_PROGRAM_REQUIRED');
  const src=await readActualManagerFdwP16CaseV0(fieldScope(permit.scope),permit.case_ref.id,exactCaseReader(permit,ports));
  need(src.case_record.current&&src.case_record.decision==='APPROVE'&&isDeepStrictEqual(src.case_record.ref,permit.case_ref),'NATIVE_SIMULATED_OPERATING_CASE_MISMATCH');
  const rows=(await c.query("SELECT record_json FROM public.facts WHERE fact_id=$1 AND record_json->>'type'='operation_plan_v1' LIMIT 2",[permit.operation_plan_fact_id])).rows,plan=rows[0]?.record_json?.payload;
  need(rows.length===1&&plan?.source==='FOP_P16_BUSINESS_DECISION_TEST_ONLY'&&plan.status==='CREATED'&&plan.operation_plan_id===permit.operation_plan_id&&Object.entries(fieldScope(permit.scope)).every(([k,v])=>plan[k]===v)&&isDeepStrictEqual(plan.business_case_source?.case_ref,permit.case_ref),'NATIVE_SIMULATED_OPERATING_PLAN_MISMATCH');
  const idx=(await c.query('SELECT source_fact_id,status,act_task_id,receipt_fact_id FROM public.operation_plan_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 AND operation_plan_id=$5',[...factScope(permit.scope),permit.operation_plan_id])).rows;
  need(idx.length===1&&['CREATED','APPROVED','READY','DISPATCHED','SUCCEEDED'].includes(idx[0].status),'NATIVE_OPERATION_PLAN_STATE_DENIED');
  if(idx[0].status==='CREATED')need(idx[0].source_fact_id===permit.operation_plan_fact_id&&idx[0].act_task_id===null&&idx[0].receipt_fact_id===null,'NATIVE_CREATED_PLAN_MISMATCH');
  const device=(await c.query("SELECT d.device_id,d.device_mode,b.field_id,b.bound_ts_ms FROM public.device_index_v1 d JOIN public.device_binding_index_v1 b USING(tenant_id,device_id) WHERE d.tenant_id=$1 AND d.device_id=$2 AND b.field_id=$3",[permit.scope.tenant_id,deviceId,permit.scope.field_id])).rows;
  need(device.length===1&&device[0].device_mode==='simulator'&&device[0].field_id===permit.scope.field_id,'NATIVE_VIRTUAL_BINDING_REQUIRED');
  const amount=plan.parameters?.irrigation_mm,limit=saved.fact.payload.constraints?.max_irrigation_mm_per_day;
  need(typeof amount==='number'&&Number.isFinite(amount)&&amount>0&&typeof limit==='number'&&Number.isFinite(limit)&&amount<=limit&&Number.isSafeInteger(plan.time_window?.start_ts)&&Number.isSafeInteger(plan.time_window?.end_ts)&&plan.time_window.start_ts<plan.time_window.end_ts,'NATIVE_PLAN_RESOURCE_CONSTRAINT_MISMATCH');
  check();return {permit,binding_fact_id:linkId,plan_status:idx[0].status as 'CREATED'|'APPROVED'|'READY'|'DISPATCHED'|'SUCCEEDED',plan_gross_mm:amount,plan_daily_max_mm:limit,window_start_ms:plan.time_window.start_ts,window_end_ms:plan.time_window.end_ts,device_id:device[0].device_id as string,device_mode:'simulator' as const,bound_ts_ms:Number(device[0].bound_ts_ms),test_only:true as const,production_hold:true as const,physical_execution:false as const,actual_quantity:null};
 });
}


// Separate private multi-operation reservation. Serialize by field and count
// all previously accepted claims, including unknown/failed execution outcomes;
// never release them by assuming zero applied. UTC-day is explicit TEST_ONLY
// policy and cross-day windows are held until a distinct authorized policy.
const budgetSource='fop/autonomous/native-daily-depth-reservation/test-only/v1',budgetType='fop_native_daily_depth_reservation_test_only_v1';
type BudgetReservation={scope:ProgramScope;day_utc:string;operation_plan_id:string;operation_plan_fact_id:string;binding_fact_id:string;reserved_micro_mm:number;cap_micro_mm:number;window_start_ms:number;window_end_ms:number;test_only:true;physical_execution:false;action_authority:false};
function micro(mm:number){const n=Math.round(mm*1e6);need(Number.isSafeInteger(n)&&n>0&&Math.abs(mm-n/1e6)<1e-10,'NATIVE_DAILY_DEPTH_UNIT_INVALID');return n;}
export function assessNativeDailyDepthBudgetV1(prior:readonly number[],requested:number,limit:number){
 const values=[...prior,requested,limit];need(values.every(n=>Number.isSafeInteger(n)&&n>0),'NATIVE_DAILY_DEPTH_UNIT_INVALID');
 const reserved=prior.reduce((sum,n)=>sum+n,0);need(Number.isSafeInteger(reserved)&&Number.isSafeInteger(reserved+requested),'NATIVE_DAILY_DEPTH_TOTAL_INVALID');
 return {admitted:reserved+requested<=limit,reserved_micro_mm:reserved,remaining_micro_mm:Math.max(0,limit-reserved)};
}
export async function reserveNativeDailyDepthV1(pool:Pool,a:ManagerAuthorityV1,raw:NativeSimulatedOperatingPermitV1,ports:SourcePorts,request:{
 key:string;binding_fact_id:string;plan_gross_mm:number;plan_daily_max_mm:number;window_start_ms:number;window_end_ms:number;
}):Promise<'CLAIMED'|'UNKNOWN'|'CAPACITY_DENIED'>{
 privateGate();need(process.env.FOP_B12_NATIVE_MULTI_OPERATION_TEST_ONLY==='1'&&process.env.FOP_B8_NATIVE_AUTONOMOUS_DISPATCH_TEST_ONLY==='1'&&process.env.FOP_B7_NATIVE_AUTONOMOUS_TEST_ONLY==='1','NATIVE_DAILY_DEPTH_PRIVATE_RUNTIME_REQUIRED');
 const {permit,check}=currentPermit(a,raw,ports),s=permit.scope,linkId=bindingId(permit);
 const expected='native-sim-plan-'+digest([scopeKeys.slice(0,6).map(k=>s[k]),s.program_fact_id,permit.operation_plan_id,permit.operation_plan_fact_id,linkId]);
 need(request.key===expected&&request.binding_fact_id===linkId,'NATIVE_DAILY_DEPTH_CLAIM_ID_MISMATCH');
 return transaction(pool,async c=>{
  check();
  // READ COMMITTED is intentional: after taking the existing field row lock,
  // a second concurrent transaction must see the first committed reservation.
  const lock=await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE',factScope(s));
  need(lock.rows.length===1,'NATIVE_DAILY_DEPTH_FIELD_LOCK_REQUIRED');
  const bound=await readFact(c,linkId,bindingSource,bindingType);need(bound&&isDeepStrictEqual(bound,bindingBody(permit)),'NATIVE_DAILY_DEPTH_BINDING_REQUIRED');
  const saved=await program(c,a,s),cap=saved.fact.payload.constraints?.max_irrigation_mm_per_day;
  const plans=(await c.query("SELECT record_json FROM public.facts WHERE fact_id=$1 AND record_json->>'type'='operation_plan_v1' LIMIT 2",[permit.operation_plan_fact_id])).rows,plan=plans[0]?.record_json?.payload;
  need(plans.length===1&&plan?.source==='FOP_P16_BUSINESS_DECISION_TEST_ONLY'&&plan.status==='CREATED'&&plan.operation_plan_id===permit.operation_plan_id&&Object.entries(fieldScope(s)).every(([k,v])=>plan[k]===v)&&isDeepStrictEqual(plan.business_case_source?.case_ref,permit.case_ref)&&plan.parameters?.irrigation_mm===request.plan_gross_mm&&cap===request.plan_daily_max_mm&&plan.time_window?.start_ts===request.window_start_ms&&plan.time_window?.end_ts===request.window_end_ms,'NATIVE_DAILY_DEPTH_PLAN_CONFLICT');
  const now=(ports.clock??Date.now)(),start=Math.max(now,request.window_start_ms),end=request.window_end_ms;
  need(Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start<end,'NATIVE_DAILY_DEPTH_WINDOW_INVALID');
  const day=new Date(start).toISOString().slice(0,10);
  if(day!==new Date(end-1).toISOString().slice(0,10))return 'CAPACITY_DENIED';
  const body:BudgetReservation={scope:s,day_utc:day,operation_plan_id:permit.operation_plan_id,operation_plan_fact_id:permit.operation_plan_fact_id,binding_fact_id:linkId,reserved_micro_mm:micro(request.plan_gross_mm),cap_micro_mm:micro(request.plan_daily_max_mm),window_start_ms:request.window_start_ms,window_end_ms:end,test_only:true,physical_execution:false,action_authority:false};
  const existing=await readFact(c,request.key,budgetSource,budgetType);
  if(existing){need(isDeepStrictEqual(existing,body),'NATIVE_DAILY_DEPTH_REPLAY_CONFLICT');check();return 'UNKNOWN';}
  const rows=(await c.query("SELECT fact_id FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND record_json#>>'{payload,tenant_id}'=$3 AND record_json#>>'{payload,project_id}'=$4 AND record_json#>>'{payload,group_id}'=$5 AND record_json#>>'{payload,field_id}'=$6 AND record_json#>>'{payload,body,day_utc}'=$7 LIMIT 1001",[budgetSource,budgetType,...factScope(s),day])).rows;
  need(rows.length<=1000,'NATIVE_DAILY_DEPTH_LIMIT');
  const amounts:number[]=[];
  for(const row of rows){const r=await readFact(c,row.fact_id,budgetSource,budgetType) as BudgetReservation|null;
   need(r&&r.day_utc===day&&Object.entries(fieldScope(s)).every(([k,v])=>r.scope[k as keyof ProgramScope]===v)&&r.test_only===true&&r.action_authority===false&&r.physical_execution===false&&id(r.operation_plan_id),'NATIVE_DAILY_DEPTH_RESERVATION_INTEGRITY');amounts.push(r.reserved_micro_mm);}
  if(!assessNativeDailyDepthBudgetV1(amounts,body.reserved_micro_mm,body.cap_micro_mm).admitted){check();return 'CAPACITY_DENIED';}
  check();const replay=await insertFact(c,request.key,budgetSource,budgetType,body);need(!replay,'NATIVE_DAILY_DEPTH_CONCURRENT_RECHECK');check();return 'CLAIMED';
 },true);
}
