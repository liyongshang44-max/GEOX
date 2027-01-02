// Private native TEST_ONLY FOP reference draft materialization. The caller
// owns a single write transaction with separate live service/owner permission.
// Reuses existing Program, Basis, current-science checks and work-note store.
// No generic HTTP write grant, new plan, inventory deduction or executable Task.
import type {PoolClient} from 'pg';
import {assertDurableProductConsentV1} from '../../services/manager_autonomous_product_host_epoch_v1.js';
import {isDeepStrictEqual} from 'node:util';
import {autonomousNativeDraftAdmissionV1,isIssuedManualWorkRequestLeaseV1,type createManagerAutonomousDraftAuthorityV1,type createManagerManualWorkRequestAuthorityV1} from '../../auth/manager_autonomous_draft_authority_v1.js';
import type {ManagerAuthorityV1} from '../../auth/manager_authority_v1.js';
import {digest} from '../field/soil_csv_p2_v1.js';
import {readExactManagerProgramV1,readCurrentManagerProgramV1,type ProgramFactV1} from './manager_field_program_v1.js';
import {captureManagerDecisionTimeBasisV1,assertManagerProductionReferenceCurrentV1,readManagerDecisionTimeBasisV1,readLatestManagerProgramBasisV1,type ManagerBasisSourcesV1,type ManagerProductionEvidenceSelectionV1} from '../decision/manager_decision_time_basis_v1.js';
import type {ManagerSoilReportSelectionV1,ManagerSoilReportReaderV1} from '../field/manager_confirmed_soil_report_v1.js';
import {readPreseasonSoilWorkV1,savePreseasonSoilWorkV1,type ManagerWorkPortsV1} from './preseason_soil_work_store_v1.js';
import {listMeasureReviewsV1} from './manager_measure_review_v1.js';
import {readBoundWorkerManualCompletionV1,verifyManagerManualModeledEffectV1,type ManualModeledEffectPortsV1,type VerifiedManualModeledEffectV1} from './manager_manual_modeled_effect_v1.js';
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
 const origins=works.filter(w=>!!w.draft.autonomous_creation&&!w.draft.autonomous_creation.manual_request),result=new Map<string,AutonomousReferenceWorkReadV1>();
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

// Independently approved TEST_ONLY human work-request qualification. Original
// reference candidates (including old private drafts) are not this authority.
type ManualLease=Awaited<ReturnType<ReturnType<typeof createManagerManualWorkRequestAuthorityV1>['authorize']>>;
export type ManualWorkQualificationV1={
 scope:ManualLease['permit']['scope'];candidate_id:string;kind:'SOWING'|'BASE_FERTILIZATION'|'TOP_DRESSING'|'IRRIGATION';
 qualification_ref:string;source_ref:string;source_version:string;source_evidence_sha256:string;source_candidate_result_sha256:string;human_capability_ref:string;human_capability_sha256:string;resource_source_ref:string;
 plan_semantic_sha256:string;source_science_sha256:string;owner_request_approval_ref:string;quantity:number;quantity_unit:'SEEDS'|'KG_PRODUCT'|'M3_GROSS';
 window:{start_ms:number;end_ms:number};valid_until_ms:number;qualification_sha256:string;
 current_sowing_reference_sha256?:string;
 qualification:'INDEPENDENT_TEST_ONLY_MANUAL_REQUEST_QUALIFICATION';real_method_qualification:false;test_only:true;production_hold:true;physical_execution:false;action_authority:false;
};
export function validManualWorkQualificationV1(q:ManualWorkQualificationV1|undefined,plan:AutonomousSeasonPlanReviewV1,candidate_id:string,permit:ManualLease['permit'],now:number):q is ManualWorkQualificationV1{
 try{
  if(!q||!Number.isSafeInteger(now)||!sameScope(q.scope,permit.scope)||!sameScope({...plan.scope,program_fact_id:plan.program_fact_id},permit.scope)||plan.test_only!==true||plan.production_hold!==true||plan.action_authority!==false||plan.physical_execution!==false||plan.status!=='REFERENCE_ARRANGEMENT'||plan.resource_status!=='SIMULATED_RESOURCE_REFERENCE_CURRENT')return false;
  const line=plan.lines.filter(l=>l.candidate_id===candidate_id),l=line[0],allowed=permit.allowed_work.find(x=>x.kind===q.kind&&x.quantity_unit===q.quantity_unit),{qualification_sha256,...body}=q;
  return line.length===1&&l.status==='CONDITIONAL_SCHEDULE_REFERENCE'&&!l.engineering_qualification&&l.measure.kind===q.kind&&l.action_authority===false&&l.required_quantity===q.quantity&&l.quantity_unit===q.quantity_unit&&!!allowed&&Number.isFinite(q.quantity)&&q.quantity>0&&q.quantity<=allowed.max_quantity&&typeof l.resource_available_quantity==='number'&&l.resource_available_quantity>=q.quantity&&l.shortfall_quantity===0&&!!l.resource_ref&&!!l.proposed_window&&l.proposed_window.start_ms>=q.window.start_ms&&l.proposed_window.end_ms<=q.window.end_ms&&now>=l.proposed_window.start_ms&&now<l.proposed_window.end_ms&&Number.isSafeInteger(q.valid_until_ms)&&Number.isSafeInteger(q.window.start_ms)&&Number.isSafeInteger(q.window.end_ms)&&q.window.end_ms>q.window.start_ms&&q.valid_until_ms<=permit.valid_until_ms&&now<q.valid_until_ms&&l.proposed_window.end_ms<=q.valid_until_ms&&
   q.candidate_id===candidate_id&&q.owner_request_approval_ref===permit.approval_ref&&q.plan_semantic_sha256===plan.semantic_sha256&&q.source_science_sha256===plan.source_science_sha256&&q.resource_source_ref===plan.resource_source_ref&&[q.qualification_ref,q.source_ref,q.source_version,q.human_capability_ref,q.resource_source_ref].every(id)&&[q.plan_semantic_sha256,q.source_science_sha256,q.source_evidence_sha256,q.source_candidate_result_sha256,q.human_capability_sha256].every(hex)&&qualification_sha256===digest(body)&&(q.current_sowing_reference_sha256===undefined||q.kind==='SOWING'&&hex(q.current_sowing_reference_sha256))&&q.qualification==='INDEPENDENT_TEST_ONLY_MANUAL_REQUEST_QUALIFICATION'&&q.real_method_qualification===false&&q.test_only===true&&q.production_hold===true&&q.physical_execution===false&&q.action_authority===false;
 }catch{return false;}
}
// Current-observed release never changes the old forecast into a current
// result. The original retained Basis and original arrangement remain
// separately pinned; only the independent live ADR source may release it.
export type CurrentModeledSowingReferenceV1={
 scope:ManualLease['permit']['scope'];candidate_id:'SOWING_REFERENCE';kind:'SOWING';quantity:number;quantity_unit:'SEEDS';measure:unknown;
 original_arrangement_window:{start_ms:number;end_ms:number};original_plan_semantic_sha256:string;original_science_sha256:string;original_candidate_result_sha256:string;
 current_science_result_sha256:string;current_source_ref:string;current_source_sha256:string;seed_quality_source_ref:string;seed_quality_source_sha256:string;
 valid_until_ms:number;reference_sha256:string;test_only:true;production_hold:true;physical_execution:false;action_authority:false;real_method_qualification:false;scientific_qualification:'NOT_ESTABLISHED';
};
export type ManualCurrentSowingReleaseV1={prior_plan:AutonomousSeasonPlanReviewV1;prior_basis_fact_id:string;prior_checkpoint_revision:number;trial_approval_ref:string;trial_valid_until_ms:number;reference:CurrentModeledSowingReferenceV1};
function arrangementCaptureId(plan:AutonomousSeasonPlanReviewV1,permit:ManualLease['permit']){
 return 'fop_manual_arrangement_'+digest([permit.scope,permit.approval_ref,plan.semantic_sha256,plan.source_science_sha256]);
}
export function manualArrangementBasisIdV1(plan:AutonomousSeasonPlanReviewV1,permit:ManualLease['permit']){
 const s=permit.scope;return 'r2_basis_'+digest([s.tenant_id,s.project_id,s.group_id,s.field_id,permit.owner_actor_id,arrangementCaptureId(plan,permit)]);
}
function retainedArrangementMatches(b:Awaited<ReturnType<typeof readManagerDecisionTimeBasisV1>>,plan:AutonomousSeasonPlanReviewV1){
 const science=b.basis.manager_production_science?.result,line=plan.lines.filter(l=>l.candidate_id==='SOWING_REFERENCE'),candidate=science?.candidates.filter(c=>c.candidate_id==='SOWING_REFERENCE');
 return b.basis.program_fact_id===plan.program_fact_id&&b.basis.action_authority===false&&b.basis.production_eligible===false&&b.basis.manager_production_science?.input_sha256===plan.source_science_sha256&&!!science&&line.length===1&&candidate?.length===1&&candidate[0].action_authority===false&&isDeepStrictEqual(candidate[0].measure,line[0].measure);
}
export function validCurrentModeledSowingReleaseV1(r:ManualCurrentSowingReleaseV1|undefined,plan:AutonomousSeasonPlanReviewV1,permit:ManualLease['permit'],now:number):r is ManualCurrentSowingReleaseV1{
 try{
  if(!r||!id(r.trial_approval_ref)||!Number.isSafeInteger(r.prior_checkpoint_revision)||r.prior_checkpoint_revision<1||!Number.isSafeInteger(r.trial_valid_until_ms)||r.trial_valid_until_ms<=now||!isDeepStrictEqual(r.prior_plan,plan)||r.prior_basis_fact_id!==manualArrangementBasisIdV1(plan,permit))return false;
  const q=r.reference,{reference_sha256,...body}=q,l=plan.lines.filter(x=>x.candidate_id==='SOWING_REFERENCE');
  return l.length===1&&l[0].status==='CONDITIONAL_SCHEDULE_REFERENCE'&&l[0].proposed_window!==null&&sameScope(q.scope,permit.scope)&&sameScope({...plan.scope,program_fact_id:plan.program_fact_id},permit.scope)&&q.candidate_id==='SOWING_REFERENCE'&&q.kind==='SOWING'&&q.quantity_unit==='SEEDS'&&q.quantity===l[0].required_quantity&&isDeepStrictEqual(q.measure,l[0].measure)&&isDeepStrictEqual(q.original_arrangement_window,l[0].proposed_window)&&q.original_plan_semantic_sha256===plan.semantic_sha256&&[q.original_science_sha256,q.original_candidate_result_sha256,q.current_science_result_sha256,q.current_source_sha256,q.seed_quality_source_sha256,reference_sha256].every(hex)&&[q.current_source_ref,q.seed_quality_source_ref].every(id)&&q.test_only===true&&q.production_hold===true&&q.physical_execution===false&&q.action_authority===false&&q.real_method_qualification===false&&q.scientific_qualification==='NOT_ESTABLISHED'&&reference_sha256===digest(body)&&Number.isSafeInteger(now)&&Number.isSafeInteger(q.valid_until_ms)&&now>=l[0].proposed_window.start_ms&&now<q.valid_until_ms&&q.valid_until_ms===l[0].proposed_window.end_ms&&q.valid_until_ms<=permit.valid_until_ms;
 }catch{return false;}
}
async function assertRetainedManualSowingCheckpointV1(tx:PoolClient,r:ManualCurrentSowingReleaseV1,permit:ManualLease['permit'],now:number){
 const scope=permit.scope,approval=r.trial_approval_ref,consent=await assertDurableProductConsentV1(tx,{scope,approval_ref:approval,actor_id:permit.owner_actor_id,valid_until_ms:r.trial_valid_until_ms,now_ms:now});
 need(consent.manual_work_request_approval_ref===permit.approval_ref&&consent.reference_only===true&&consent.continuous_reference===true&&consent.max_model_operations===0&&consent.max_model_water_m3===0,'MANUAL_REQUEST_TRIAL_CONSENT_CHANGED');
 const rows=(await tx.query("SELECT fact_id,source,record_json FROM public.facts WHERE source=$1 AND record_json->>'type'=$2 AND "+keys.map((k,i)=>"record_json#>>'{payload,"+k+"}'=$"+(i+3)).join(' AND ')+" AND record_json#>>'{payload,approval_ref}'=$10 AND record_json#>>'{payload,kind}'='CHECKPOINT' AND (record_json#>>'{payload,body,event,checkpoint,checked_at_ms}')::bigint<$11 ORDER BY (record_json#>>'{payload,body,event,revision}')::int DESC LIMIT 1",['fop/autonomous/product-model/test-only/v1','fop_autonomous_product_model_test_only_v1',...keys.map(k=>scope[k]),approval,r.reference.original_arrangement_window.start_ms])).rows;
 const row=rows[0],p=row?.record_json?.payload,b=p?.body,e=b?.event,cp=e?.checkpoint,retained=cp?.draft_result?.retained_sowing_arrangement;
 need(rows.length===1&&p.body_sha256===digest(b)&&sameScope(b.scope,scope)&&b.approval_ref===approval&&p.approval_ref===approval&&b.test_only===true&&b.action_authority===false&&b.physical_execution===false&&e.kind==='CHECKPOINT'&&e.revision===r.prior_checkpoint_revision&&cp.revision===e.revision&&cp.approval_ref===approval&&cp.state!=='STOPPED'&&cp.checked_at_ms<r.reference.original_arrangement_window.start_ms&&row.fact_id==='fop_product_model_'+digest([keys.map(k=>scope[k]),approval,'CHECKPOINT',e.revision])&&isDeepStrictEqual(cp.plan_review,r.prior_plan)&&retained?.basis_fact_id===r.prior_basis_fact_id&&retained?.plan_semantic_sha256===r.prior_plan.semantic_sha256,'MANUAL_REQUEST_RETAINED_ARRANGEMENT_NOT_CURRENT');
}
// Same original Basis capture before a proposed sowing window. No work note,
// release or execution is created. Original science and Plan must reproduce
// exactly at the independently retained cutoff, otherwise this rolls back.
export async function retainManagerManualSowingArrangementV1(c:PoolClient,input:{lease:ManualLease;readProgram:ManagerAuthorityV1;readBasis:ManagerAuthorityV1;program:ProgramFactV1;plan:AutonomousSeasonPlanReviewV1;config:ManagerBasisSourcesV1;selection:ManagerProductionEvidenceSelectionV1;soilReader:ManagerSoilReportReaderV1;soilSelection?:ManagerSoilReportSelectionV1;check:()=>void;clock:()=>number}){
 const {lease,readProgram,readBasis,program,plan,config,selection,soilReader}=input,scope=lease.permit.scope;
 const check=()=>{need(isIssuedManualWorkRequestLeaseV1(lease),'MANUAL_REQUEST_INDEPENDENT_PERMIT_REQUIRED');input.check();lease.check();};
 check();await lease.assertLive();
 const db=(await c.query("SELECT current_database() AS db,current_user AS principal,version() AS engine,pg_catalog.has_schema_privilege(current_user,'public','CREATE') AS can_create")).rows[0];
 need(db?.db===lease.permit.isolated_database_name&&db.principal===lease.permit.isolated_principal&&((/^geox_[a-z0-9_]*test[a-z0-9_]*$/.test(db.db)&&db.can_create===false)||db.db==='template1'&&/Emscripten/.test(db.engine))&&process.env.NODE_ENV!=='production','MANUAL_REQUEST_ISOLATED_DATABASE_DENIED');
 const line=plan.lines.filter(l=>l.candidate_id==='SOWING_REFERENCE'),l=line[0];
 if(!sameScope({...plan.scope,program_fact_id:plan.program_fact_id},scope)||!sameScope({...program.payload,program_fact_id:program.fact_id},scope)||program.payload.status!=='DRAFT'||plan.status!=='REFERENCE_ARRANGEMENT'||plan.resource_status!=='SIMULATED_RESOURCE_REFERENCE_CURRENT'||plan.action_authority!==false||plan.test_only!==true||plan.production_hold!==true||plan.physical_execution!==false||line.length!==1||l.status!=='CONDITIONAL_SCHEDULE_REFERENCE'||l.measure.kind!=='SOWING'||l.quantity_unit!=='SEEDS'||!l.proposed_window||l.proposed_window.start_ms<=input.clock()||l.proposed_window.end_ms>lease.permit.valid_until_ms||!lease.permit.allowed_work.some(w=>w.kind==='SOWING'&&w.quantity_unit==='SEEDS'&&typeof l.required_quantity==='number'&&l.required_quantity>0&&l.required_quantity<=w.max_quantity))return null;
 need(readProgram.action==='READ_FIELD_PROGRAM'&&readBasis.action==='READ_DECISION_BASIS'&&[readProgram,readBasis,lease.captureGrant].every(a=>a.actor_id===lease.permit.owner_actor_id&&a.credential_ref===lease.captureGrant.credential_ref&&keys.slice(0,4).every(k=>a[k as keyof ManagerAuthorityV1]===scope[k])),'MANUAL_REQUEST_SCOPE_MISMATCH');
 const lock=(await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE',[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id])).rows;
 need(lock.length===1&&(await readCurrentManagerProgramV1(c,readProgram,scope.program_id)).fact_id===scope.program_fact_id,'MANUAL_REQUEST_PROGRAM_CHANGED');
 const basisId=manualArrangementBasisIdV1(plan,lease.permit),prior=(await c.query('SELECT fact_id FROM public.facts WHERE fact_id=$1 LIMIT 2',[basisId])).rows;
 if(!prior.length)await captureManagerDecisionTimeBasisV1(c,lease.captureGrant,scope.program_id,scope.program_fact_id,arrangementCaptureId(plan,lease.permit),check,config,input.soilSelection?{selection:input.soilSelection,read:soilReader}:undefined,selection);
 const basis=await readManagerDecisionTimeBasisV1(c,readBasis,basisId,config,soilReader);
 need(retainedArrangementMatches(basis,plan)&&input.clock()<l.proposed_window.start_ms,'MANUAL_REQUEST_ARRANGEMENT_BASIS_CHANGED');
 check();await lease.assertLive();return {basis_fact_id:basisId,plan_semantic_sha256:plan.semantic_sha256};
}
// A previous human report is retained evidence, not a second proposed
// operation. Reading it must not require sufficient resources/time to repeat
// the original operation. Exact current read/owner rights still apply.
export async function readManagerManualOccurrenceReviewHoldV1(c:PoolClient,input:{lease:ManualLease;readProgram:ManagerAuthorityV1;readBasis:ManagerAuthorityV1;program:ProgramFactV1;candidate_id:string;config:ManagerBasisSourcesV1;soilReader:ManagerSoilReportReaderV1;check:()=>void;effectPorts?:ManualModeledEffectPortsV1;onVerifiedEffect?:(e:VerifiedManualModeledEffectV1)=>void;clock?:()=>number}){
 const {lease,readProgram,readBasis,program,candidate_id,config,soilReader}=input,scope=lease.permit.scope,owner=lease.permit.owner_actor_id;
 const check=()=>{need(isIssuedManualWorkRequestLeaseV1(lease),'MANUAL_REQUEST_INDEPENDENT_PERMIT_REQUIRED');input.check();lease.check();};
 check();await lease.assertLive();
 need(sameScope({...program.payload,program_fact_id:program.fact_id},scope)&&program.payload.status==='DRAFT'&&readProgram.action==='READ_FIELD_PROGRAM'&&readBasis.action==='READ_DECISION_BASIS'&&[readProgram,readBasis,lease.captureGrant].every(a=>a.actor_id===owner&&a.credential_ref===lease.captureGrant.credential_ref&&keys.slice(0,4).every(k=>a[k as keyof ManagerAuthorityV1]===scope[k])),'MANUAL_REQUEST_SCOPE_MISMATCH');
 const lock=(await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE',[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id])).rows;
 need(lock.length===1&&(await readCurrentManagerProgramV1(c,readProgram,scope.program_id)).fact_id===scope.program_fact_id,'MANUAL_REQUEST_PROGRAM_CHANGED');
 const workScope={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,actor_id:owner};
 const ports:ManagerWorkPortsV1={exact:(pr,f)=>readExactManagerProgramV1(c,readProgram,pr,f),current:pr=>readCurrentManagerProgramV1(c,readProgram,pr),basis:f=>readManagerDecisionTimeBasisV1(c,readBasis,f,config,soilReader),check};
 const works=await readPreseasonSoilWorkV1(c,workScope,scope.program_id,ports,'PRODUCTION');
 const prior=works.filter(w=>w.draft.autonomous_creation?.manual_request&&w.draft.program_fact_id===scope.program_fact_id&&w.draft.autonomous_creation.candidate_id===candidate_id);
 let reason:string|null=null;
 if(prior.length){
  // Old approval or multiple occurrences must never turn into a new claim.
  if(prior.length!==1||prior[0].draft.autonomous_creation?.approval_ref!==lease.permit.approval_ref)reason='MANUAL_REQUEST_PRIOR_OCCURRENCE_RECONCILIATION_REQUIRED';
  else{
   const reviews=await listMeasureReviewsV1(c,workScope,scope.program_id),review=reviews.get(prior[0].fact_id),state=review?.state.status;
   const worker=candidate_id==='SOWING_REFERENCE'?await readBoundWorkerManualCompletionV1(c,scope,lease.permit,prior[0]):{status:'ABSENT' as const};
   // The original linked worker is the only reporter for that occurrence.
   // No manager declaration is synthesized, and two reports never merge.
   if(worker.status!=='ABSENT'&&review)reason='MANUAL_REQUEST_DECLARED_EFFECT_CONFLICT';
   else if(worker.status==='CONFLICT')reason='MANUAL_REQUEST_DECLARED_EFFECT_CONFLICT';
   else if(worker.status==='EXCEPTION'||state==='CANCELLED'||state==='REVIEW_REQUIRED')reason='MANUAL_REQUEST_EXCEPTION_RECHECK_REQUIRED';
   else if(worker.status==='PENDING')reason='MANUAL_REQUEST_PRIOR_OCCURRENCE_RECONCILIATION_REQUIRED';
   else if(worker.status==='COMPLETED'||state==='COMPLETED_REPORTED'){
    reason='MANUAL_REQUEST_COMPLETION_REPORTED_EFFECT_UNVERIFIED';
    const completion=worker.status==='COMPLETED'?worker.completion:review?.events.at(-1);
    if(input.effectPorts&&completion&&candidate_id==='SOWING_REFERENCE'){
     const retained=await ports.basis(prior[0].draft.basis_fact_id),evidence=(retained.basis.manager_production_evidence as {result?:{seed?:{lot_code?:string;original_sha256?:string}}}|undefined)?.result;
     if(evidence?.seed?.lot_code&&evidence.seed.original_sha256){
      const effect=await verifyManagerManualModeledEffectV1(c,{scope,owner_actor_id:owner,manualPermit:lease.permit,work:prior[0],completion,seed_lot_code:evidence.seed.lot_code,seed_label_sha256:evidence.seed.original_sha256,ports:input.effectPorts,clock:input.clock??Date.now,check});
      if(effect.status==='MODELED_EFFECT_VERIFIED_NOT_ACTUAL'){reason='MANUAL_REQUEST_MODELED_EFFECT_VERIFIED_NOT_ACTUAL';input.onVerifiedEffect?.(effect.effect);}
      else reason=effect.reason==='MANUAL_REQUEST_INDEPENDENT_EFFECT_CONFLICT'||effect.reason==='MANUAL_REQUEST_DECLARED_EFFECT_CONFLICT'?effect.reason:'MANUAL_REQUEST_COMPLETION_REPORTED_EFFECT_UNVERIFIED';
     }
    }
   }
  }
 }
 check();await lease.assertLive();return reason;
}
// One original candidate and exact original Plan. Caller already owns one
// isolated write transaction, and the independent qualification reader must
// re-read current source/rights/work window rather than select an operation.
export async function materializeManagerManualWorkRequestV1(c:PoolClient,input:{
 lease:ManualLease;readProgram:ManagerAuthorityV1;readBasis:ManagerAuthorityV1;program:ProgramFactV1;plan:AutonomousSeasonPlanReviewV1;candidate_id:string;
 config:ManagerBasisSourcesV1;selection:ManagerProductionEvidenceSelectionV1;soilReader:ManagerSoilReportReaderV1;soilSelection?:ManagerSoilReportSelectionV1;check:()=>void;
 readCurrentQualification:()=>Promise<readonly ManualWorkQualificationV1[]>;readCurrentRelease?:()=>Promise<ManualCurrentSowingReleaseV1|null>;clock:()=>number;
}){
 const {lease,readProgram,readBasis,program,plan,config,selection,soilReader,candidate_id}=input,scope=lease.permit.scope,owner=lease.permit.owner_actor_id;
 const check=()=>{need(isIssuedManualWorkRequestLeaseV1(lease),'MANUAL_REQUEST_INDEPENDENT_PERMIT_REQUIRED');input.check();lease.check();};
 const hold=(reason:string)=>({status:'HOLD' as const,reason,action_authority:false as const,physical_execution:false as const,test_only:true as const});
 need(isIssuedManualWorkRequestLeaseV1(lease)&&lease.permit.purpose==='AUTONOMOUS_MANUAL_WORK_REQUEST_TEST_ONLY','MANUAL_REQUEST_INDEPENDENT_PERMIT_REQUIRED');
 check();await lease.assertLive();
 const db=(await c.query("SELECT current_database() AS db,current_user AS principal,version() AS engine,pg_catalog.has_schema_privilege(current_user,'public','CREATE') AS can_create")).rows[0];
 need(db?.db===lease.permit.isolated_database_name&&db.principal===lease.permit.isolated_principal&&((/^geox_[a-z0-9_]*test[a-z0-9_]*$/.test(db.db)&&db.can_create===false)||db.db==='template1'&&/Emscripten/.test(db.engine))&&process.env.NODE_ENV!=='production','MANUAL_REQUEST_ISOLATED_DATABASE_DENIED');
 need(sameScope({...program.payload,program_fact_id:program.fact_id},scope)&&program.payload.status==='DRAFT'&&readProgram.action==='READ_FIELD_PROGRAM'&&readBasis.action==='READ_DECISION_BASIS'&&[readProgram,readBasis,lease.captureGrant].every(a=>a.actor_id===owner&&a.credential_ref===lease.captureGrant.credential_ref&&keys.slice(0,4).every(k=>a[k as keyof ManagerAuthorityV1]===scope[k])),'MANUAL_REQUEST_SCOPE_MISMATCH');
 const readCurrent=async()=>{
  check();await lease.assertLive();const rows=await input.readCurrentQualification(),now=input.clock();
  const selected=rows.filter(q=>q?.candidate_id===candidate_id);
  if(selected.length!==1||!validManualWorkQualificationV1(selected[0],plan,candidate_id,lease.permit,now))return null;
  check();await lease.assertLive();return structuredClone(selected[0]);
 };
 if(input.readCurrentRelease){const priorReview=await readManagerManualOccurrenceReviewHoldV1(c,input);if(priorReview)return hold(priorReview);}
 const release=await input.readCurrentRelease?.()??null;
 if(input.readCurrentRelease&&!validCurrentModeledSowingReleaseV1(release??undefined,plan,lease.permit,input.clock()))return hold('MANUAL_REQUEST_CURRENT_OBSERVATION_NOT_ESTABLISHED');
 if(release)await assertRetainedManualSowingCheckpointV1(c,release,lease.permit,input.clock());
 const q=await readCurrent();if(!q||q.current_sowing_reference_sha256!==(release?.reference.reference_sha256))return hold('MANUAL_REQUEST_QUALIFICATION_NOT_CURRENT');
 const lock=(await c.query('SELECT field_id FROM public.field_index_v1 WHERE tenant_id=$1 AND project_id=$2 AND group_id=$3 AND field_id=$4 FOR UPDATE',[scope.tenant_id,scope.project_id,scope.group_id,scope.field_id])).rows;
 need(lock.length===1&&(await readCurrentManagerProgramV1(c,readProgram,scope.program_id)).fact_id===scope.program_fact_id,'MANUAL_REQUEST_PROGRAM_CHANGED');
 const line=plan.lines.find(l=>l.candidate_id===candidate_id)!;
 const checkExact=async()=>{const current=await readCurrent();need(current&&digest(current)===digest(q),'MANUAL_REQUEST_QUALIFICATION_CHANGED');
  if(release){const observed=await input.readCurrentRelease!();need(validCurrentModeledSowingReleaseV1(observed??undefined,plan,lease.permit,input.clock())&&digest(observed)===digest(release),'MANUAL_REQUEST_CURRENT_OBSERVATION_CHANGED');await assertRetainedManualSowingCheckpointV1(c,release,lease.permit,input.clock());}
 };
 const workScope={tenant_id:scope.tenant_id,project_id:scope.project_id,group_id:scope.group_id,field_id:scope.field_id,actor_id:owner};
 const ports:ManagerWorkPortsV1={exact:(pr,f)=>readExactManagerProgramV1(c,readProgram,pr,f),current:pr=>readCurrentManagerProgramV1(c,readProgram,pr),basis:f=>readManagerDecisionTimeBasisV1(c,readBasis,f,config,soilReader),check,
  assertCurrentMeasure:async draft=>{check();const saved=await readLatestManagerProgramBasisV1(c,readBasis,draft.program_id,draft.program_fact_id,config,soilReader);need(saved?.fact_id===draft.basis_fact_id,'MANUAL_REQUEST_BASIS_CHANGED');if(release){need(retainedArrangementMatches(saved,plan)&&saved.fact_id===release.prior_basis_fact_id,'MANUAL_REQUEST_ARRANGEMENT_BASIS_CHANGED');await checkExact();}
   else await assertManagerProductionReferenceCurrentV1(readBasis,program,saved,config,soilReader,check);},
  assertManualRequestCurrent:async draft=>{need(draft.autonomous_creation?.manual_request?.qualification_sha256===q.qualification_sha256,'MANUAL_REQUEST_PROVENANCE_CHANGED');await checkExact();}
 };
 const works=await readPreseasonSoilWorkV1(c,workScope,scope.program_id,ports,'PRODUCTION');
 // No unresolved request is silently replaced after a source or plan change.
 // A new occurrence needs independently verified prior effect, not a human
 // declaration; the first narrow lane permits one request per candidate.
 const prior=works.filter(w=>w.draft.autonomous_creation?.manual_request&&w.draft.program_fact_id===scope.program_fact_id&&w.draft.autonomous_creation.candidate_id===candidate_id);
 if(prior.length){
  const reviews=await listMeasureReviewsV1(c,workScope,scope.program_id);
  if(prior.some(w=>reviews.get(w.fact_id)?.state.status==='COMPLETED_REPORTED'))return hold('MANUAL_REQUEST_COMPLETION_REPORTED_EFFECT_UNVERIFIED');
  if(prior.some(w=>reviews.get(w.fact_id)?.state.status==='CANCELLED'||reviews.get(w.fact_id)?.state.status==='REVIEW_REQUIRED'))return hold('MANUAL_REQUEST_EXCEPTION_RECHECK_REQUIRED');
  if(prior.length===1&&prior[0].draft.autonomous_creation?.manual_request?.qualification_sha256===q.qualification_sha256&&prior[0].draft.autonomous_creation.approval_ref===lease.permit.approval_ref){await checkExact();return {status:'MANUAL_WORK_REQUEST_REPLAY' as const,...prior[0],idempotent_replay:true};}
  return hold('MANUAL_REQUEST_PRIOR_OCCURRENCE_RECONCILIATION_REQUIRED');
 }
 if(works.filter(w=>w.draft.autonomous_creation?.manual_request&&w.draft.autonomous_creation.approval_ref===lease.permit.approval_ref).length>=lease.permit.max_drafts_per_revision)return hold('MANUAL_REQUEST_COUNT_LIMIT');
 const captureId='fop_manual_basis_'+digest([scope,lease.permit.approval_ref,q.qualification_sha256]);
 const captured=release?{fact_id:release.prior_basis_fact_id}:await captureManagerDecisionTimeBasisV1(c,lease.captureGrant,scope.program_id,scope.program_fact_id,captureId,check,config,input.soilSelection?{selection:input.soilSelection,read:soilReader}:undefined,selection);
 const latest=await readManagerDecisionTimeBasisV1(c,readBasis,captured.fact_id,config,soilReader),cand=latest.basis.manager_production_science?.result?.candidates.filter(x=>x.candidate_id===candidate_id)??[];
 need(latest.basis.program_fact_id===scope.program_fact_id&&latest.basis.action_authority===false&&latest.basis.production_eligible===false&&cand.length===1&&cand[0].action_authority===false&&cand[0].source_result_sha256===q.source_candidate_result_sha256&&isDeepStrictEqual(cand[0].measure,line.measure),'MANUAL_REQUEST_BASIS_CANDIDATE_CHANGED');
 if(release)need(retainedArrangementMatches(latest,plan)&&latest.basis.manager_production_science?.result?.result_sha256===release.reference.original_science_sha256&&q.source_candidate_result_sha256===release.reference.original_candidate_result_sha256,'MANUAL_REQUEST_ARRANGEMENT_BASIS_CHANGED');
 await checkExact();
 const releaseAt=input.clock();
 const origin:AutonomousWorkOriginV1={principal_kind:'SERVICE_ACCOUNT',service_subject:lease.permit.service_subject,service_issuer:lease.permit.service_issuer,delegation_ref:lease.permit.grant_source_ref,approval_ref:lease.permit.approval_ref,program_fact_id:scope.program_fact_id,basis_fact_id:latest.fact_id,candidate_id,plan_revision:plan.revision,plan_semantic_sha256:plan.semantic_sha256,source_science_sha256:plan.source_science_sha256!,resource_source_ref:plan.resource_source_ref,reference_status:'CONDITIONAL_SCHEDULE_REFERENCE',conditional_window:line.proposed_window,supersedes_work_id:null,manual_request:{semantics:'SYSTEM_REQUEST_FOR_HUMAN_EXECUTION_TEST_ONLY',qualification_ref:q.qualification_ref,qualification_sha256:q.qualification_sha256,human_capability_ref:q.human_capability_ref,source_ref:q.source_ref,...(release?{release:{semantics:'CURRENT_OBSERVED_TEST_ONLY' as const,released_at_ms:releaseAt,reference_sha256:release.reference.reference_sha256,current_source_ref:release.reference.current_source_ref,current_source_sha256:release.reference.current_source_sha256,current_science_result_sha256:release.reference.current_science_result_sha256,seed_quality_source_ref:release.reference.seed_quality_source_ref,seed_quality_source_sha256:release.reference.seed_quality_source_sha256}}:{}),requested_quantity:q.quantity,quantity_unit:q.quantity_unit,valid_until_ms:q.valid_until_ms,test_only:true,physical_execution:false,action_authority:false,real_method_qualification:false},test_only:true,production_hold:true,physical_execution:false,action_authority:false};
 const intent={request_id:'fop_manual_work_'+digest([scope,lease.permit.approval_ref,candidate_id]),expected_program_fact_id:scope.program_fact_id,basis_fact_id:latest.fact_id,reason:'TEST_ONLY system human-work request from current qualified source',responsible_party:null,production_measure_template:q.kind,science_candidate_id:candidate_id};
 const saved=await savePreseasonSoilWorkV1(c,workScope,scope.program_id,intent,ports,'PRODUCTION',origin);
 await checkExact();need(saved.draft.autonomous_creation?.manual_request?.qualification_sha256===q.qualification_sha256&&saved.draft.action_authority===false,'MANUAL_REQUEST_RESULT_INVALID');
 return {status:'MANUAL_WORK_REQUEST_RECORDED' as const,...saved};
}
