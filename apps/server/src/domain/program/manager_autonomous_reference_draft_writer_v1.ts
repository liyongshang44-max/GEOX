// Private native TEST_ONLY FOP reference draft materialization. The caller
// owns a single write transaction with separate live service/owner permission.
// Reuses existing Program, Basis, current-science checks and work-note store.
// No generic HTTP write grant, new plan, inventory deduction or executable Task.
import type {PoolClient} from 'pg';
import {isDeepStrictEqual} from 'node:util';
import {autonomousNativeDraftAdmissionV1,type createManagerAutonomousDraftAuthorityV1} from '../../auth/manager_autonomous_draft_authority_v1.js';
import type {ManagerAuthorityV1} from '../../auth/manager_authority_v1.js';
import {digest} from '../field/soil_csv_p2_v1.js';
import {readExactManagerProgramV1,readCurrentManagerProgramV1,type ProgramFactV1} from './manager_field_program_v1.js';
import {captureManagerDecisionTimeBasisV1,assertManagerProductionReferenceCurrentV1,readManagerDecisionTimeBasisV1,readLatestManagerProgramBasisV1,type ManagerBasisSourcesV1,type ManagerProductionEvidenceSelectionV1} from '../decision/manager_decision_time_basis_v1.js';
import type {ManagerSoilReportSelectionV1,ManagerSoilReportReaderV1} from '../field/manager_confirmed_soil_report_v1.js';
import {readPreseasonSoilWorkV1,savePreseasonSoilWorkV1,type ManagerWorkPortsV1} from './preseason_soil_work_store_v1.js';
import type {AutonomousWorkOriginV1} from './preseason_soil_work_draft_v1.js';
import type {AutonomousSeasonPlanReviewV1} from './manager_autonomous_season_plan_v1.js';
type Authority=ReturnType<typeof createManagerAutonomousDraftAuthorityV1>;
type Lease=Awaited<ReturnType<Authority['authorize']>>;
type Active={candidate_id:string;work_id:string;basis_fact_id:string;plan_revision:number};
type Revision={
 scope:Lease['permit']['scope'];revision:number;semantic_sha256:string;basis_fact_id:string|null;active:Active[];
 created_work_ids:string[];superseded_work_ids:string[];withdrawn_work_ids:string[];
 source_science_sha256:string;service_subject:string;delegation_ref:Lease['permit']['grant_source_ref'];approval_ref:string;
 test_only:true;production_hold:true;physical_execution:false;action_authority:false;actual_operating_fact_written:false;
};
const keys=['tenant_id','project_id','group_id','field_id','season_id','program_id','program_fact_id'] as const;
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,255}$/.test(v);
const hex=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const source='fop/autonomous/reference-work-revision/test-only/v1',type='fop_autonomous_reference_work_revision_test_only_v1';
const denied=(code='AUTONOMOUS_REFERENCE_DRAFT_HELD')=>new Error(code);
function need(v:unknown,code?:string):asserts v{if(!v)throw denied(code);}
const sameScope=(a:Revision['scope'],b:Revision['scope'])=>keys.every(k=>id(a?.[k])&&a[k]===b?.[k]);
const identity=(s:Revision['scope'],revision:number,hash:string)=>'fop_auto_work_rev_'+digest([keys.map(k=>s[k]),revision,hash]);
function checked(row:any,scope:Revision['scope']):Revision{
 const p=row?.record_json?.payload,b=p?.body;
 need(row?.record_json?.type===type&&row.source===source&&b&&p.body_sha256===digest(b)&&sameScope(b.scope,scope)&&keys.every(k=>p[k]===scope[k])&&
  b.test_only===true&&b.production_hold===true&&b.physical_execution===false&&b.action_authority===false&&b.actual_operating_fact_written===false&&Number.isSafeInteger(b.revision)&&b.revision>0&&hex(b.semantic_sha256)&&row.fact_id===identity(scope,b.revision,b.semantic_sha256)&&Array.isArray(b.active)&&
  new Set(b.active.map((x:Active)=>x.candidate_id)).size===b.active.length&&b.active.every((x:Active)=>id(x.candidate_id)&&id(x.work_id)&&id(x.basis_fact_id)&&Number.isSafeInteger(x.plan_revision)&&x.plan_revision<=b.revision),'AUTONOMOUS_WORK_REVISION_INTEGRITY');
 return b as Revision;
}
// Manager read projection: evidence of the last recorded reference, never a
// live execution grant. Work-note reader has already checked owner, Program,
// original Basis, and persisted source provenance. No new public read scope.
type ReferenceWork=Pick<Awaited<ReturnType<typeof readPreseasonSoilWorkV1>>[number],'fact_id'|'draft'>;
type ReferenceState='LATEST_RECORDED_REFERENCE'|'SUPERSEDED'|'WITHDRAWN'|'HISTORICAL_PROGRAM'|'UNVERIFIED';
export type AutonomousReferenceWorkReadV1={state:ReferenceState;candidate_id:string;plan_revision:number;latest_recorded_revision:number|null;reference_status:AutonomousWorkOriginV1['reference_status'];conditional_window:AutonomousWorkOriginV1['conditional_window'];test_only:true;action_authority:false;physical_execution:false};
export async function readAutonomousReferenceWorkStatesV1(c:Pick<PoolClient,'query'>,grant:ManagerAuthorityV1,program:ProgramFactV1,works:ReferenceWork[]):Promise<Map<string,AutonomousReferenceWorkReadV1>>{
 const origins=works.filter(w=>!!w.draft.autonomous_creation),result=new Map<string,AutonomousReferenceWorkReadV1>();
 if(!origins.length)return result;
 const p=program.payload,scope={tenant_id:p.tenant_id,project_id:p.project_id,group_id:p.group_id,field_id:p.field_id,season_id:p.season_id,program_id:p.program_id,program_fact_id:program.fact_id};
 need(grant.action==='READ_FIELD_PROGRAM'&&keys.slice(0,4).every(k=>grant[k as keyof ManagerAuthorityV1]===scope[k]),'AUTONOMOUS_WORK_READ_SCOPE_MISMATCH');
 const project=(w:ReferenceWork,state:ReferenceState,latest:number|null)=>{
  const o=w.draft.autonomous_creation!;
  return {state,candidate_id:o.candidate_id,plan_revision:o.plan_revision,latest_recorded_revision:latest,reference_status:o.reference_status,conditional_window:o.conditional_window,test_only:true as const,action_authority:false as const,physical_execution:false as const};
 };
 for(const w of origins)result.set(w.fact_id,project(w,w.draft.program_fact_id===program.fact_id?'UNVERIFIED':'HISTORICAL_PROGRAM',null));
 const current=origins.filter(w=>w.draft.program_fact_id===program.fact_id);
 if(!current.length)return result;
 const rows=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND record_json#>>'{payload,tenant_id}'=$3 AND record_json#>>'{payload,project_id}'=$4 AND record_json#>>'{payload,group_id}'=$5 AND record_json#>>'{payload,field_id}'=$6 AND record_json#>>'{payload,season_id}'=$7 AND record_json#>>'{payload,program_id}'=$8 AND record_json#>>'{payload,program_fact_id}'=$9 LIMIT 201",[source,type,...keys.map(k=>scope[k])])).rows;
 try{
  need(rows.length>0&&rows.length<=200,'AUTONOMOUS_WORK_REVISION_READ_LIMIT');
  const revisions=rows.map(r=>checked(r,scope)).sort((a,b)=>a.revision-b.revision);
  const byId=new Map(current.map(w=>[w.fact_id,w])),active=new Map<string,Active>(),states=new Map<string,ReferenceState>();
  for(const [i,r] of revisions.entries()){
   need(r.revision===i+1&&id(r.basis_fact_id)&&hex(r.source_science_sha256),'AUTONOMOUS_WORK_REVISION_GAP');
   const lists=[r.created_work_ids,r.superseded_work_ids,r.withdrawn_work_ids];
   need(lists.every(l=>Array.isArray(l)&&l.every(id)&&new Set(l).size===l.length)&&new Set(lists.flat()).size===lists.flat().length,'AUTONOMOUS_WORK_REVISION_ID_CONFLICT');
   for(const [list,state] of [[r.superseded_work_ids,'SUPERSEDED'],[r.withdrawn_work_ids,'WITHDRAWN']] as const)
    for(const workId of list){need(active.has(workId),'AUTONOMOUS_WORK_REVISION_REMOVAL_MISMATCH');active.delete(workId);states.set(workId,state);}
   for(const workId of r.created_work_ids){
    const w=byId.get(workId),o=w?.draft.autonomous_creation,link=r.active.find(a=>a.work_id===workId);
    need(o&&link&&!states.has(workId)&&o.program_fact_id===program.fact_id&&o.basis_fact_id===r.basis_fact_id&&w!.draft.basis_fact_id===r.basis_fact_id&&o.plan_revision===r.revision&&o.candidate_id===link.candidate_id&&link.basis_fact_id===o.basis_fact_id&&link.plan_revision===o.plan_revision&&o.plan_semantic_sha256===r.semantic_sha256&&o.source_science_sha256===r.source_science_sha256&&o.service_subject===r.service_subject&&o.approval_ref===r.approval_ref&&isDeepStrictEqual(o.delegation_ref,r.delegation_ref),'AUTONOMOUS_WORK_REVISION_ORIGIN_MISMATCH');
    if(o.supersedes_work_id)need(r.superseded_work_ids.includes(o.supersedes_work_id)&&byId.get(o.supersedes_work_id)?.draft.autonomous_creation?.candidate_id===o.candidate_id,'AUTONOMOUS_WORK_REVISION_SUPERSESSION_MISMATCH');
    active.set(workId,link);states.set(workId,'LATEST_RECORDED_REFERENCE');
   }
   need(r.superseded_work_ids.every(old=>r.created_work_ids.filter(next=>byId.get(next)?.draft.autonomous_creation?.supersedes_work_id===old).length===1),'AUTONOMOUS_WORK_MISSING_SUPERSEDING_NOTE');
   need(active.size===r.active.length&&r.active.every(l=>isDeepStrictEqual(active.get(l.work_id),l)),'AUTONOMOUS_WORK_ACTIVE_SET_MISMATCH');
  }
  need(states.size===byId.size,'AUTONOMOUS_WORK_REVISION_UNLINKED_NOTE');
  const latest=revisions.at(-1)!.revision;
  for(const w of current)result.set(w.fact_id,project(w,states.get(w.fact_id)!,latest));
 }catch{ // corrupt, missing, incomplete evidence stays UNVERIFIED/read-only
  return result;
 }
 return result;
}
export async function materializeAutonomousReferenceDraftRevisionV1(c:PoolClient,input:{
 lease:Lease;readProgram:ManagerAuthorityV1;readBasis:ManagerAuthorityV1;program:ProgramFactV1;plan:AutonomousSeasonPlanReviewV1;
 config:ManagerBasisSourcesV1;selection:ManagerProductionEvidenceSelectionV1;
 soilReader:ManagerSoilReportReaderV1;soilSelection?:ManagerSoilReportSelectionV1;check:()=>void;
}){
 need(autonomousNativeDraftAdmissionV1(),'AUTONOMOUS_REFERENCE_DRAFT_PRIVATE_RUNTIME_REQUIRED');
 const {lease,readProgram,readBasis,program,plan,config,selection,soilReader}=input,scope=lease.permit.scope;
 const check=()=>{input.check();lease.check();};check();await lease.assertLive();
 const db=(await c.query("SELECT current_database() AS db,current_user AS principal,pg_catalog.has_schema_privilege(current_user,'public','CREATE') AS can_create")).rows[0];
 need(db?.db==='geox_p6_bc_native_test'&&db.principal==='geox_runtime_v1'&&db.can_create===false,'AUTONOMOUS_REFERENCE_DRAFT_DATABASE_DENIED');
 const owner=lease.permit.owner_actor_id;
 need(plan.test_only&&plan.production_hold&&plan.physical_execution===false&&plan.action_authority===false&&plan.program_fact_id===scope.program_fact_id&&sameScope({...plan.scope,program_fact_id:plan.program_fact_id},scope)&&
  plan.status!=='SCIENCE_NOT_CURRENT'&&hex(plan.source_science_sha256)&&hex(plan.semantic_sha256)&&Number.isSafeInteger(plan.revision)&&plan.revision>0&&
  [readProgram,readBasis,lease.captureGrant].every(a=>a.actor_id===owner&&a.credential_ref===lease.captureGrant.credential_ref&&keys.slice(0,4).every(k=>a[k as keyof ManagerAuthorityV1]===scope[k]))&&
  readProgram.action==='READ_FIELD_PROGRAM'&&readBasis.action==='READ_DECISION_BASIS'&&lease.captureGrant.action==='CAPTURE_DECISION_BASIS'&&sameScope({...program.payload,program_fact_id:program.fact_id},scope)&&program.payload.status==='DRAFT','AUTONOMOUS_REFERENCE_DRAFT_SCOPE_MISMATCH');
 const lock=(await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE',[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id])).rows;
 need(lock.length===1,'AUTONOMOUS_REFERENCE_DRAFT_FIELD_LOCK_REQUIRED');
 need((await readCurrentManagerProgramV1(c,readProgram,scope.program_id)).fact_id===scope.program_fact_id,'AUTONOMOUS_REFERENCE_DRAFT_PROGRAM_CHANGED');
 const revId=identity(scope,plan.revision,plan.semantic_sha256);
 const priorRows=(await c.query("SELECT fact_id,source,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND record_json#>>'{payload,tenant_id}'=$3 AND record_json#>>'{payload,project_id}'=$4 AND record_json#>>'{payload,group_id}'=$5 AND record_json#>>'{payload,field_id}'=$6 AND record_json#>>'{payload,season_id}'=$7 AND record_json#>>'{payload,program_id}'=$8 AND record_json#>>'{payload,program_fact_id}'=$9 ORDER BY (record_json#>>'{payload,body,revision}')::int DESC LIMIT 2",[source,type,...keys.map(k=>scope[k])])).rows;
 const prior=priorRows.length?checked(priorRows[0],scope):null;
 if(priorRows.length>1)need(checked(priorRows[1],scope).revision<prior!.revision,'AUTONOMOUS_WORK_REVISION_CONFLICT');
 if(prior?.revision===plan.revision){
  need(prior.semantic_sha256===plan.semantic_sha256&&priorRows[0].fact_id===revId,'AUTONOMOUS_WORK_REVISION_CONFLICT');
  check();await lease.assertLive();return {status:'REFERENCE_DRAFT_REVISION_REPLAY' as const,revision_fact_id:revId,revision:prior,idempotent:true};
 }
 need(plan.revision===(prior?.revision??0)+1,'AUTONOMOUS_REFERENCE_DRAFT_REVISION_GAP');
 const active=new Map((prior?.active??[]).map(x=>[x.candidate_id,x])),created:string[]=[],superseded:string[]=[],withdrawn:string[]=[];
 const changes=plan.changes,lines=plan.lines;
 need(Array.isArray(changes)&&Array.isArray(lines)&&lines.length<=128&&new Set(lines.map(x=>x.candidate_id)).size===lines.length&&
  new Set(changes.map(x=>x.candidate_id)).size===changes.length,'AUTONOMOUS_WORK_PLAN_LINES_INVALID');
 for(const change of changes)need(id(change.candidate_id)&&['ADDED','UPDATED','REMOVED'].includes(change.kind),'AUTONOMOUS_WORK_CHANGE_INVALID');
 const toCreate=changes.flatMap(change=>{
  const line=lines.find(l=>l.candidate_id===change.candidate_id);
  if(change.kind==='REMOVED'){need(!line,'AUTONOMOUS_WORK_CHANGE_CONFLICT');return [];}
  need(line&&line.action_authority===false,'AUTONOMOUS_WORK_CHANGE_CONFLICT');
  return line.status==='NO_WORK_NEEDED'?[]:[line];
 });
 need(toCreate.length<=lease.permit.max_drafts_per_revision,'AUTONOMOUS_WORK_DRAFT_LIMIT');
 const soil=input.soilSelection?{selection:input.soilSelection,read:soilReader}:undefined;
 const captureId='fop_auto_basis_'+digest([revId,lease.permit.approval_ref]);
 // Every semantic revision has a fresh exact retained Basis; a held or
 // withdrawn measure is not an invented dose or a new executable plan.
 const captured=await captureManagerDecisionTimeBasisV1(c,lease.captureGrant,scope.program_id,scope.program_fact_id,captureId,check,config,soil,selection);
 const latest=await readManagerDecisionTimeBasisV1(c,readBasis,captured.fact_id,config,soilReader);
 need(latest.fact_id===captured.fact_id&&latest.basis.program_fact_id===scope.program_fact_id&&latest.basis.action_authority===false&&latest.basis.production_eligible===false&&latest.basis.manager_production_science?.result?.scientific_qualification==='NOT_ESTABLISHED','AUTONOMOUS_WORK_BASIS_CONFLICT');
 const currentCandidates=latest.basis.manager_production_science?.result?.candidates;
 need(Array.isArray(currentCandidates)&&currentCandidates.length===lines.length&&lines.every(l=>currentCandidates.filter((x:any)=>x.candidate_id===l.candidate_id&&x.action_authority===false&&isDeepStrictEqual(x.measure,l.measure)).length===1),'AUTONOMOUS_WORK_SCIENCE_CHANGED_DURING_CAPTURE');
 const workScope={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,actor_id:owner};
 const ports:ManagerWorkPortsV1={exact:(pr,f)=>readExactManagerProgramV1(c,readProgram,pr,f),current:pr=>readCurrentManagerProgramV1(c,readProgram,pr),basis:f=>readManagerDecisionTimeBasisV1(c,readBasis,f,config,soilReader),check,
  assertCurrentMeasure:async draft=>{
   check();const current=await readLatestManagerProgramBasisV1(c,readBasis,draft.program_id,draft.program_fact_id,config,soilReader);
   need(current?.fact_id===draft.basis_fact_id,'AUTONOMOUS_WORK_MEASURE_BASIS_CHANGED');
   await assertManagerProductionReferenceCurrentV1(readBasis,program,current,config,soilReader,check);
  }
 };
 // Previous active links must resolve through the existing scoped work-note
 // reader, not arbitrary ids asserted by a caller.
 if(active.size){const existing=await readPreseasonSoilWorkV1(c,workScope,scope.program_id,ports,'PRODUCTION');
  for(const [candidate,x] of active){const e=existing.find(z=>z.fact_id===x.work_id);
   need(e&&e.draft.autonomous_creation?.candidate_id===candidate&&e.draft.autonomous_creation.plan_revision===x.plan_revision&&e.draft.basis_fact_id===x.basis_fact_id,'AUTONOMOUS_WORK_ACTIVE_LINK_MISMATCH');}}
 for(const change of changes){
  const old=active.get(change.candidate_id),line=lines.find(l=>l.candidate_id===change.candidate_id);
  if(change.kind==='REMOVED'||line?.status==='NO_WORK_NEEDED'){if(old){withdrawn.push(old.work_id);active.delete(change.candidate_id);}continue;}
  need(line&&line.action_authority===false,'AUTONOMOUS_WORK_CHANGE_CONFLICT');
  const origin:AutonomousWorkOriginV1={principal_kind:'SERVICE_ACCOUNT',service_subject:lease.permit.service_subject,service_issuer:lease.permit.service_issuer,delegation_ref:lease.permit.grant_source_ref,approval_ref:lease.permit.approval_ref,
   program_fact_id:scope.program_fact_id,basis_fact_id:latest.fact_id,candidate_id:line.candidate_id,plan_revision:plan.revision,plan_semantic_sha256:plan.semantic_sha256,source_science_sha256:plan.source_science_sha256,
   resource_source_ref:plan.resource_source_ref,reference_status:line.status,conditional_window:line.proposed_window,supersedes_work_id:old?.work_id??null,test_only:true,production_hold:true,action_authority:false,physical_execution:false};
  const intent={request_id:'fop_auto_work_'+digest([revId,line.candidate_id]),expected_program_fact_id:scope.program_fact_id,basis_fact_id:latest.fact_id,
   reason:'TEST_ONLY autonomous reference: '+line.reason,responsible_party:null,production_measure_template:line.measure.kind,science_candidate_id:line.candidate_id};
  const saved=await savePreseasonSoilWorkV1(c,workScope,scope.program_id,intent,ports,'PRODUCTION',origin);
  need(saved.draft.need_source==='SCIENTIFIC_REFERENCE_CANDIDATE_AUTONOMOUS_DELEGATED'&&saved.draft.action_authority===false&&saved.draft.production_eligible===false&&saved.draft.autonomous_creation?.principal_kind==='SERVICE_ACCOUNT'&&isDeepStrictEqual(saved.draft.production_measure,line.measure),'AUTONOMOUS_REFERENCE_DRAFT_RESULT_INVALID');
  if(old)superseded.push(old.work_id);active.set(line.candidate_id,{candidate_id:line.candidate_id,work_id:saved.fact_id,basis_fact_id:latest.fact_id,plan_revision:plan.revision});created.push(saved.fact_id);
 }
 need(lines.filter(l=>l.status!=='NO_WORK_NEEDED').every(l=>active.has(l.candidate_id))&&[...active.keys()].every(k=>lines.some(l=>l.candidate_id===k&&l.status!=='NO_WORK_NEEDED')),'AUTONOMOUS_WORK_ACTIVE_SET_MISMATCH');
 check();await lease.assertLive();
 const revision:Revision={scope,revision:plan.revision,semantic_sha256:plan.semantic_sha256,basis_fact_id:latest.fact_id,active:[...active.values()].sort((a,b)=>a.candidate_id.localeCompare(b.candidate_id)),created_work_ids:created,superseded_work_ids:superseded,withdrawn_work_ids:withdrawn,source_science_sha256:plan.source_science_sha256,service_subject:lease.permit.service_subject,delegation_ref:lease.permit.grant_source_ref,approval_ref:lease.permit.approval_ref,test_only:true,production_hold:true,physical_execution:false,action_authority:false,actual_operating_fact_written:false};
 const row=await c.query('INSERT INTO public.facts(fact_id,occurred_at,source,record_json) VALUES($1,clock_timestamp(),$2,$3::jsonb) ON CONFLICT(fact_id) DO NOTHING RETURNING fact_id',[revId,source,JSON.stringify({type,payload:{...scope,body:revision,body_sha256:digest(revision)}})]);
 need(row.rowCount===1,'AUTONOMOUS_WORK_REVISION_CONCURRENT_RECHECK');check();return {status:'REFERENCE_DRAFT_REVISION_SAVED' as const,revision_fact_id:revId,revision,idempotent:false};
}
